-- Zakelijk (december 2026): aanvragen met eigen kolommen, klanten, zakelijke bestellingen met factuurstand en
-- wekelijkse herhaling. Uitvoeren in de Supabase SQL Editor VOORDAT de nieuwe Worker live gaat. De oude site
-- blijft ermee werken: er komen alleen kolommen en tabellen bij. Veilig om opnieuw uit te voeren.
-- Nodig: migraties 0001 t/m 0010.

begin;

-- 1. Aanvragen: velden die eerder als tekst bovenaan het bericht stonden ----------------------------
alter table public.business_requests
  add column if not exists kind              text not null default 'vraag',
  add column if not exists company           text not null default '',
  add column if not exists phone             text not null default '',
  add column if not exists business_type     text not null default '',
  add column if not exists street            text not null default '',
  add column if not exists postcode          text not null default '',
  add column if not exists city              text not null default '',
  add column if not exists boxes             integer check (boxes between 1 and 999),
  add column if not exists wanted_day        text not null default '',
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists order_number      bigint;

alter table public.business_requests drop constraint if exists business_requests_kind_check;
alter table public.business_requests add constraint business_requests_kind_check
  check (kind in ('bestelling', 'samenwerken', 'vraag', 'wachtlijst'));

-- Zakelijke aanvragen mogen nu ook "beantwoord" (= afgehandeld) worden, zodat vragen kunnen worden afgesloten.
create or replace function public.set_request_status(p_id uuid, p_to text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_from text; v_type text;
begin
  if p_to not in ('nieuw', 'beantwoord', 'in_gesprek', 'offerte_verstuurd', 'gewonnen', 'verloren') then
    raise exception 'invalid_status';
  end if;
  select status, type into v_from, v_type from public.business_requests where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if v_type = 'particulier' and p_to not in ('nieuw', 'beantwoord') then raise exception 'invalid_status'; end if;
  if v_from = p_to then return jsonb_build_object('changed', false, 'from', v_from, 'to', p_to); end if;
  update public.business_requests
     set status = p_to, updated_at = now(), handled_by = left(coalesce(nullif(p_actor, ''), 'systeem'), 60)
   where id = p_id;
  return jsonb_build_object('changed', true, 'from', v_from, 'to', p_to);
end $$;

-- 2. Klanten (bedrijven) en de standaardprijs ------------------------------------------------------
create table if not exists public.customers (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  company          text not null check (char_length(company) between 1 and 120),
  contact_name     text not null default '' check (char_length(contact_name) <= 120),
  email            text not null check (char_length(email) between 3 and 200),
  phone            text not null default '' check (char_length(phone) <= 40),
  business_type    text not null default '' check (char_length(business_type) <= 60),
  street           text not null default '' check (char_length(street) <= 160),
  postcode         text not null default '' check (char_length(postcode) <= 7),
  city             text not null default '' check (char_length(city) <= 100),
  invoice_email    text not null default '' check (char_length(invoice_email) <= 200),
  invoice_address  text not null default '' check (char_length(invoice_address) <= 300),
  kvk              text not null default '' check (char_length(kvk) <= 20),
  box_price_cents  integer check (box_price_cents >= 0),          -- leeg = standaardprijs
  note             text not null default '' check (char_length(note) <= 2000),
  next_action      text not null default '' check (char_length(next_action) <= 200),
  next_action_date date,
  weekly_boxes     integer check (weekly_boxes between 1 and 999), -- leeg = geen vaste bestelling
  weekly_next      date,                                           -- eerstvolgende bezorgdag die nog moet worden aangemaakt
  weekly_window    text not null default ''
);

create table if not exists public.settings (
  id              integer primary key default 1 check (id = 1),
  box_price_cents integer check (box_price_cents >= 0)  -- standaardprijs per doos, exclusief btw
);
insert into public.settings (id) values (1) on conflict do nothing;

alter table public.customers enable row level security;
alter table public.settings  enable row level security;
revoke all on public.customers, public.settings from anon, authenticated;
grant select, insert, update, delete on public.customers to service_role;
grant select, update on public.settings to service_role;

-- 3. Bestellingen: zakelijke kant in dezelfde tabel (zelfde statussen, tijdlijn en bezorglijst) -----
alter table public.orders
  add column if not exists channel         text not null default 'particulier',
  add column if not exists customer_id     uuid references public.customers (id) on delete set null,
  add column if not exists contact_name    text not null default '',
  add column if not exists is_sample       boolean not null default false,
  add column if not exists weekly          boolean not null default false,
  add column if not exists invoice_number  text not null default '',
  add column if not exists invoiced_on     date,
  add column if not exists invoice_paid_on date;

alter table public.orders drop constraint if exists orders_channel_check;
alter table public.orders add constraint orders_channel_check check (channel in ('particulier', 'zakelijk'));
create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);

-- Zakelijk spreken we elk tijdvak af (de vaste tijdvakken van de oude winkel gelden alleen daar) en
-- gaan er meer dan 50 dozen op een bestelling.
alter table public.orders drop constraint if exists orders_delivery_window_check;
alter table public.orders add constraint orders_delivery_window_check
  check (delivery_window is null or delivery_window ~ '^\d{2}:\d{2}-\d{2}:\d{2}$');
alter table public.order_lines drop constraint if exists order_lines_qty_check;
alter table public.order_lines add constraint order_lines_qty_check check (qty between 1 and 2000);

-- 4. Zakelijke bestelling maken of wijzigen in één stap ---------------------------------------------
-- p: order_number (alleen bij wijzigen), client_request_id, customer_id of customer{...}, request_id,
--    boxes, unit_price_cents (mag leeg), is_sample, weekly, delivery_date, delivery_window,
--    street, postcode, city, contact_name, phone, note
-- Na factureren liggen aantal en prijs vast; bezorgd of geannuleerd kan niet meer worden gewijzigd.
create or replace function public.save_b2b_order(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_order    public.orders%rowtype;
  v_customer public.customers%rowtype;
  v_c        jsonb := p -> 'customer';
  v_boxes    integer := (p ->> 'boxes')::integer;
  v_sample   boolean := coalesce((p ->> 'is_sample')::boolean, false);
  v_price    integer := (p ->> 'unit_price_cents')::integer;
  v_request  uuid := nullif(p ->> 'request_id', '')::uuid;
  v_id       uuid;
  v_number   bigint;
begin
  if v_sample then v_price := 0; end if;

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
    if v_order.invoiced_on is not null then return v_number; end if;
  else
    -- Dubbel versturen (of dezelfde aanvraag nog eens goedkeuren) geeft de bestaande bestelling terug.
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

  update public.orders set
    is_sample = v_sample,
    total_estimate_cents = v_boxes * coalesce(v_price, 0),
    has_unpriced = v_price is null
  where id = v_id;
  delete from public.order_lines where order_id = v_id;
  insert into public.order_lines (order_id, product_id, name, pack, qty, unit_price_cents, price_label)
  values (v_id, 'ganzenbitterbal', 'Ganzenbitterbal', 'doos van 54 stuks', v_boxes, v_price,
          case when v_price is null then 'prijs volgt' else replace(to_char(v_boxes * v_price / 100.0, 'FM999999990.00'), '.', ',') end);
  return v_number;
end $$;

-- 5. Vaste weekbestellingen -------------------------------------------------------------------------
-- Maakt voor elke klant met een vaste bestelling de bestellingen aan die binnen 7 dagen vallen, zodat ze
-- op tijd zichtbaar en aanpasbaar zijn. Gemiste weken worden niet ingehaald.
create or replace function public.create_weekly_orders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  c       public.customers%rowtype;
  v_today date := (now() at time zone 'Europe/Amsterdam')::date;
  v_day   date;
  v_price integer;
  v_made  integer := 0;
begin
  for c in
    select * from public.customers
    where weekly_boxes is not null and weekly_next is not null and weekly_next <= v_today + 7
      and street <> '' and postcode <> '' and city <> ''
    for update skip locked
  loop
    v_day := c.weekly_next;
    while v_day < v_today loop v_day := v_day + 7; end loop;
    select coalesce(c.box_price_cents, box_price_cents) into v_price from public.settings where id = 1;
    while v_day <= v_today + 7 loop
      if not exists (select 1 from public.orders
          where customer_id = c.id and weekly and delivery_date = v_day and status <> 'geannuleerd') then
        perform public.save_b2b_order(jsonb_build_object(
          'client_request_id', gen_random_uuid(), 'customer_id', c.id,
          'boxes', c.weekly_boxes, 'unit_price_cents', v_price, 'weekly', true,
          'delivery_date', v_day, 'delivery_window', c.weekly_window,
          'street', c.street, 'postcode', c.postcode, 'city', c.city));
        v_made := v_made + 1;
      end if;
      v_day := v_day + 7;
    end loop;
    update public.customers set weekly_next = v_day where id = c.id;
  end loop;
  return v_made;
end $$;

-- Vaste bestelling instellen, wijzigen of stoppen (p_boxes leeg). Al klaargezette weekbestellingen die nog niet
-- zijn klaargemaakt of gefactureerd, krijgen het nieuwe aantal (een week die je zelf hebt aangepast blijft zo);
-- bij stoppen worden ze geannuleerd.
create or replace function public.set_weekly(p_customer uuid, p_boxes integer, p_next date, p_window text, p_actor text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o     record;
  v_old integer;
begin
  select weekly_boxes into v_old from public.customers where id = p_customer for update;
  update public.customers
     set weekly_boxes = p_boxes, weekly_next = case when p_boxes is not null then p_next end,
         weekly_window = coalesce(p_window, ''), updated_at = now()
   where id = p_customer;
  if not found then raise exception 'not_found'; end if;

  for o in
    select id, order_number, has_unpriced from public.orders
    where customer_id = p_customer and weekly and status = 'nieuw' and invoiced_on is null
      and delivery_date >= (now() at time zone 'Europe/Amsterdam')::date
  loop
    if p_boxes is null then
      perform public.set_order_status(o.order_number, 'geannuleerd', p_actor, 'handmatig', 'Vaste bestelling gestopt');
    elsif exists (select 1 from public.order_lines where order_id = o.id and qty = v_old) then
      update public.order_lines set qty = p_boxes,
        price_label = case when unit_price_cents is null then 'prijs volgt'
          else replace(to_char(p_boxes * unit_price_cents / 100.0, 'FM999999990.00'), '.', ',') end
      where order_id = o.id;
      update public.orders set total_estimate_cents =
        (select qty * coalesce(unit_price_cents, 0) from public.order_lines where order_id = o.id limit 1)
      where id = o.id;
    end if;
  end loop;
  perform public.create_weekly_orders();
end $$;

-- 6. Bewaartermijnen: ook zakelijke aanvragen en klanten (zie public/privacy.html) -------------------
create or replace function public.retention_preview() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'orders_to_anonymize', (
      select count(*) from public.orders
      where anonymized_at is null and coalesce(delivery_date, created_at::date) < current_date - interval '2 years'),
    'requests_to_delete', (
      select count(*) from public.business_requests
      where (status in ('beantwoord', 'verloren') and updated_at < now() - interval '12 months')
         or (status = 'gewonnen' and updated_at < now() - interval '2 years'))
  );
$$;

create or replace function public.retention_run() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_orders   int;
  v_requests int;
begin
  with todo as (
    select id from public.orders
    where anonymized_at is null
      and coalesce(delivery_date, created_at::date) < current_date - interval '2 years'
    for update
  ), ev as (
    update public.order_events e set note = ''
    where e.order_id in (select id from todo) and e.note <> ''
    returning 1
  ), upd as (
    update public.orders o set
      customer_name = 'verwijderd', contact_name = '', customer_id = null,
      email = 'verwijderd-' || o.order_number || '@invalid',
      phone = '', street = 'verwijderd', postcode = '000000', city = 'verwijderd', note = '',
      lat = null, lng = null, geocoded_at = coalesce(o.geocoded_at, now()),
      lookup_token = gen_random_uuid(), anonymized_at = now()
    where o.id in (select id from todo)
    returning 1
  )
  select count(*) into v_orders from upd;

  -- Geen bestelling geworden: 12 maanden na afhandeling. Wel een bestelling: 2 jaar.
  with del as (
    delete from public.business_requests
    where (status in ('beantwoord', 'verloren') and updated_at < now() - interval '12 months')
       or (status = 'gewonnen' and updated_at < now() - interval '2 years')
    returning 1
  )
  select count(*) into v_requests from del;

  -- Klanten zonder bestelling of wijziging in de afgelopen 2 jaar.
  delete from public.customers c
  where c.weekly_boxes is null and c.updated_at < now() - interval '2 years'
    and not exists (select 1 from public.orders o where o.customer_id = c.id);

  insert into public.retention_log (orders_anonymized, requests_deleted) values (v_orders, v_requests);
  return jsonb_build_object('orders_anonymized', v_orders, 'requests_deleted', v_requests);
end $$;

revoke all on function public.save_b2b_order(jsonb) from public, anon, authenticated;
revoke all on function public.create_weekly_orders() from public, anon, authenticated;
revoke all on function public.set_weekly(uuid, integer, date, text, text) from public, anon, authenticated;
grant execute on function public.save_b2b_order(jsonb) to service_role;
grant execute on function public.create_weekly_orders() to service_role;
grant execute on function public.set_weekly(uuid, integer, date, text, text) to service_role;

commit;
