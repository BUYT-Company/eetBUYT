-- Offertes, facturen (met bevroren kopie) en voorraad voor het beheer (december 2026).
-- Uitvoeren in de Supabase SQL Editor VOORDAT de nieuwe Worker live gaat. Er komen alleen tabellen en functies bij;
-- de bestaande site en het beheer blijven werken. Veilig om opnieuw uit te voeren. Nodig: migratie 0013.

begin;

-- 1. Doorlopende nummers (offerte OF-2026-0001, factuur 2026-0001): per soort en jaar, zonder gaten ----
create table if not exists public.doc_counters (
  kind text not null check (kind in ('offerte', 'factuur')),
  year integer not null,
  last integer not null default 0,
  primary key (kind, year)
);

create or replace function public.next_doc_number(p_kind text) returns text
language plpgsql security definer set search_path = public as $$
declare v_year integer := extract(year from (now() at time zone 'Europe/Amsterdam'))::integer; v_n integer;
begin
  insert into public.doc_counters (kind, year, last) values (p_kind, v_year, 1)
  on conflict (kind, year) do update set last = public.doc_counters.last + 1
  returning last into v_n;
  return case when p_kind = 'offerte' then 'OF-' else '' end || v_year || '-' || lpad(v_n::text, 4, '0');
end $$;

-- 2. Offertes ---------------------------------------------------------------------------------------
create table if not exists public.quotes (
  id          uuid primary key default gen_random_uuid(),
  number      text not null unique,
  order_id    uuid not null references public.orders (id) on delete cascade,
  token       text not null unique,                 -- geheime link voor de klant
  status      text not null default 'concept' check (status in ('concept', 'verstuurd', 'akkoord', 'vervallen')),
  snapshot    jsonb not null,                       -- de bevroren inhoud: klant, regels, bedragen, data
  html        text not null default '',             -- de bevroren kopie zoals de klant hem ziet
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  accepted_at timestamptz,
  accepted_via text check (accepted_via in ('knop', 'mail', 'beheer'))
);
create index if not exists quotes_order_idx on public.quotes (order_id, created_at desc);

-- 3. Facturen: een eenmaal uitgegeven factuur verandert niet meer (alleen betaalstand en mailstand) --------
create table if not exists public.invoices (
  id                  uuid primary key default gen_random_uuid(),
  number              text not null unique,
  order_id            uuid not null references public.orders (id) on delete restrict,
  quote_id            uuid references public.quotes (id) on delete set null,
  token               text not null unique,
  status              text not null default 'concept' check (status in ('concept', 'verstuurd', 'betaald', 'vervallen')),
  snapshot            jsonb not null,
  html                text not null default '',
  boxes               integer not null check (boxes > 0),
  total_cents         integer not null check (total_cents > 0),
  issued_on           date not null,
  due_on              date not null,
  created_at          timestamptz not null default now(),
  sent_at             timestamptz,
  mollie_payment_id   text,
  mollie_status       text,
  paid_at             timestamptz,
  paid_method         text,
  paid_mail_sent_at   timestamptz,
  sent_by             text                     -- de beheerder die na controle op versturen klikte
);
create index if not exists invoices_order_idx on public.invoices (order_id, created_at desc);
create index if not exists invoices_open_idx on public.invoices (status) where status = 'verstuurd';
create unique index if not exists invoices_payment_idx on public.invoices (mollie_payment_id) where mollie_payment_id is not null;

-- 4. Voorraad: een logboek van mutaties; de stand is de som. Positief = erbij, negatief = eraf ------------
create table if not exists public.stock_movements (
  id           uuid primary key default gen_random_uuid(),
  at           timestamptz not null default now(),
  product      text not null default 'bitterbal' check (product in ('bitterbal', 'kroket')),
  kind         text not null check (kind in ('inkoop', 'verkoop', 'proef', 'promotie', 'afgekeurd', 'correctie')),
  boxes        integer not null check (boxes <> 0),
  batch        text not null default '' check (char_length(batch) <= 60),
  supplier_ref text not null default '' check (char_length(supplier_ref) <= 60),  -- factuurnummer van Krokant
  cost_cents   integer check (cost_cents >= 0),                                   -- inkoopbedrag excl. btw
  note         text not null default '' check (char_length(note) <= 300),
  invoice_id   uuid references public.invoices (id) on delete restrict,
  actor        text not null default '',
  check ((kind = 'inkoop' and boxes > 0) or (kind <> 'inkoop' and (kind = 'correctie' or boxes < 0)))
);
-- Een factuur boekt de voorraad maximaal één keer af, wat er ook gebeurt (dubbele melding, handmatig en automatisch).
create unique index if not exists stock_one_sale_per_invoice on public.stock_movements (invoice_id, product) where kind = 'verkoop';

-- 5. Factuur uitgeven: nummer en rij in één stap, zodat er nooit een gat in de nummers valt -------------------
-- p: order_id, quote_id (mag leeg), token, snapshot, boxes, total_cents, issued_on, due_on
create or replace function public.issue_invoice(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_number text; v_id uuid;
begin
  if exists (select 1 from public.invoices where order_id = (p ->> 'order_id')::uuid and status <> 'vervallen') then
    raise exception 'invoice_exists';
  end if;
  v_number := public.next_doc_number('factuur');
  insert into public.invoices (number, order_id, quote_id, token, status, snapshot, boxes, total_cents, issued_on, due_on)
  values (v_number, (p ->> 'order_id')::uuid, nullif(p ->> 'quote_id', '')::uuid, p ->> 'token', 'concept',
          (p -> 'snapshot') || jsonb_build_object('number', v_number), (p ->> 'boxes')::integer, (p ->> 'total_cents')::integer,
          (p ->> 'issued_on')::date, (p ->> 'due_on')::date)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'number', v_number);
end $$;

create or replace function public.issue_quote(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_number text; v_id uuid;
begin
  update public.quotes set status = 'vervallen' where order_id = (p ->> 'order_id')::uuid and status in ('concept', 'verstuurd');
  v_number := public.next_doc_number('offerte');
  insert into public.quotes (number, order_id, token, snapshot)
  values (v_number, (p ->> 'order_id')::uuid, p ->> 'token', (p -> 'snapshot') || jsonb_build_object('number', v_number))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'number', v_number);
end $$;

-- 6. Betaald zetten: factuur, bestelling en voorraad in één stap, en maar één keer ------------------------
-- Geeft { changed: true } alleen bij de eerste keer; elke volgende melding verandert niets (ook de voorraad niet).
create or replace function public.mark_invoice_paid(p_invoice uuid, p_paid_at timestamptz, p_method text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.invoices%rowtype;
begin
  update public.invoices
     set status = 'betaald', paid_at = coalesce(p_paid_at, now()), paid_method = p_method
   where id = p_invoice and status = 'verstuurd'
   returning * into v;
  if not found then return jsonb_build_object('changed', false); end if;

  update public.orders set invoice_paid_on = (v.paid_at at time zone 'Europe/Amsterdam')::date where id = v.order_id;
  insert into public.stock_movements (product, kind, boxes, note, invoice_id, actor, batch)
  select l ->> 'product', 'verkoop', -(l ->> 'qty')::integer, 'Factuur ' || v.number, v.id, p_actor, coalesce(l ->> 'batch', '')
    from jsonb_array_elements(v.snapshot -> 'lines') l
   where l ->> 'product' in ('bitterbal', 'kroket')
  on conflict do nothing;
  return jsonb_build_object('changed', true, 'number', v.number, 'order_id', v.order_id);
end $$;

-- 7. Aanvragen: ook handmatig aan te maken (telefoon, mail, markt) en met kroketten --------------------------
alter table public.business_requests
  add column if not exists source        text not null default 'website' check (source in ('website', 'handmatig')),
  add column if not exists kroket_boxes  integer check (kroket_boxes between 1 and 999);

-- 7b. Instelbare voorraadgrens per product en een betaalherinnering per factuur --------------------------
alter table public.settings
  add column if not exists low_stock_bitterbal integer not null default 30 check (low_stock_bitterbal between 0 and 99999),
  add column if not exists low_stock_kroket    integer not null default 30 check (low_stock_kroket between 0 and 99999);
alter table public.invoices add column if not exists reminder_sent_at timestamptz;

-- 8. Zakelijke bestelling opslaan met meerdere productregels (vervangt de versie uit 0013) ------------------
-- p: als in 0013, maar met lines: [{ product: 'bitterbal' | 'kroket', qty, unit_price_cents (mag leeg) }] in plaats van boxes en unit_price_cents.
create or replace function public.save_b2b_order(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_order    public.orders%rowtype;
  v_customer public.customers%rowtype;
  v_c        jsonb := p -> 'customer';
  v_sample   boolean := coalesce((p ->> 'is_sample')::boolean, false);
  v_request  uuid := nullif(p ->> 'request_id', '')::uuid;
  v_id       uuid;
  v_number   bigint;
  v_total    integer;
  v_unpriced boolean;
begin
  if p ->> 'order_number' is not null then
    select * into v_order from public.orders
      where order_number = (p ->> 'order_number')::bigint and channel = 'zakelijk' for update;
    if not found then raise exception 'not_found'; end if;
    if v_order.status in ('bezorgd', 'geannuleerd') then raise exception 'locked'; end if;
    v_id := v_order.id;
    v_number := v_order.order_number;
    update public.orders set
      delivery_date = nullif(p ->> 'delivery_date', '')::date,
      delivery_window = nullif(p ->> 'delivery_window', ''),
      street = p ->> 'street', postcode = p ->> 'postcode', city = p ->> 'city',
      contact_name = coalesce(p ->> 'contact_name', ''), phone = coalesce(p ->> 'phone', ''),
      note = coalesce(p ->> 'note', ''),
      geocoded_at = case when street = p ->> 'street' and postcode = p ->> 'postcode' then geocoded_at end
    where id = v_id;
    if v_order.invoiced_on is not null or exists (select 1 from public.invoices where order_id = v_id and status <> 'vervallen') then return v_number; end if;
  else
    select order_number into v_number from public.orders where client_request_id = (p ->> 'client_request_id')::uuid;
    if found then return v_number; end if;

    if v_request is not null then
      perform 1 from public.business_requests where id = v_request and order_number is null for update;
      if not found then raise exception 'request_done'; end if;
    end if;

    if nullif(p ->> 'customer_id', '') is not null then
      select * into v_customer from public.customers where id = (p ->> 'customer_id')::uuid;
      if not found then raise exception 'not_found'; end if;
    else
      select * into v_customer from public.customers where lower(email) = lower(v_c ->> 'email') order by created_at limit 1;
      if not found then
        insert into public.customers (company, contact_name, email, phone, business_type, street, postcode, city)
        values (v_c ->> 'company', coalesce(v_c ->> 'contact_name', ''), v_c ->> 'email', coalesce(v_c ->> 'phone', ''),
                coalesce(v_c ->> 'business_type', ''), p ->> 'street', p ->> 'postcode', p ->> 'city')
        returning * into v_customer;
      end if;
    end if;

    insert into public.orders (
      client_request_id, channel, customer_id, customer_name, contact_name, email, phone,
      street, postcode, city, note, delivery_date, delivery_window, weekly, total_estimate_cents, terms_accepted_at
    ) values (
      (p ->> 'client_request_id')::uuid, 'zakelijk', v_customer.id, v_customer.company,
      coalesce(p ->> 'contact_name', v_customer.contact_name), v_customer.email, coalesce(p ->> 'phone', v_customer.phone),
      p ->> 'street', p ->> 'postcode', p ->> 'city', coalesce(p ->> 'note', ''),
      nullif(p ->> 'delivery_date', '')::date, nullif(p ->> 'delivery_window', ''),
      coalesce((p ->> 'weekly')::boolean, false), 0,
      (select terms_accepted_at from public.business_requests where id = v_request)
    ) returning id, order_number into v_id, v_number;

    if v_request is not null then
      update public.business_requests set status = 'gewonnen', order_number = v_number, updated_at = now()
      where id = v_request;
    end if;
  end if;

  delete from public.order_lines where order_id = v_id;
  insert into public.order_lines (order_id, product_id, name, pack, qty, unit_price_cents, price_label)
  select v_id,
         case l ->> 'product' when 'kroket' then 'ganzenkroket' else 'ganzenbitterbal' end,
         case l ->> 'product' when 'kroket' then 'Ganzenkroket' else 'Ganzenbitterbal' end,
         case l ->> 'product' when 'kroket' then 'doos' else 'doos van 54 stuks' end,
         (l ->> 'qty')::integer,
         case when v_sample then 0 else (l ->> 'unit_price_cents')::integer end,
         case when v_sample then 'proefdoos' when (l ->> 'unit_price_cents') is null then 'prijs volgt'
              else replace(to_char((l ->> 'qty')::integer * (l ->> 'unit_price_cents')::integer / 100.0, 'FM999999990.00'), '.', ',') end
    from jsonb_array_elements(p -> 'lines') l;
  select coalesce(sum(qty * unit_price_cents), 0), coalesce(bool_or(unit_price_cents is null), false)
    into v_total, v_unpriced from public.order_lines where order_id = v_id;
  update public.orders set is_sample = v_sample, total_estimate_cents = v_total, has_unpriced = v_unpriced where id = v_id;
  return v_number;
end $$;

-- 9. Rechten: alleen de Worker (service-rol), nooit de browser --------------------------------------------
alter table public.doc_counters   enable row level security;
alter table public.quotes         enable row level security;
alter table public.invoices       enable row level security;
alter table public.stock_movements enable row level security;
revoke all on public.doc_counters, public.quotes, public.invoices, public.stock_movements from anon, authenticated;
grant select, insert, update on public.quotes, public.invoices to service_role;
grant select, insert on public.stock_movements to service_role;
grant select on public.doc_counters to service_role;
revoke all on function public.next_doc_number(text), public.issue_invoice(jsonb), public.issue_quote(jsonb),
  public.mark_invoice_paid(uuid, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.next_doc_number(text), public.issue_invoice(jsonb), public.issue_quote(jsonb),
  public.mark_invoice_paid(uuid, timestamptz, text, text) to service_role;

commit;
