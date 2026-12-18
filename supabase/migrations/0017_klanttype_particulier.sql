-- 0017: klanttype (zakelijk of particulier) en een eigen standaardprijs voor particulieren.
-- Een particulier krijgt geen offerte, alleen een factuur. 2752 cent excl. 9% btw geeft precies € 30,00 incl. btw.
-- Bestaande klanten blijven zakelijk. De prijs staat los van de zakelijke standaardprijs.
begin;

alter table public.customers
  add column if not exists customer_type text not null default 'zakelijk' check (customer_type in ('zakelijk', 'particulier'));

alter table public.settings
  add column if not exists private_box_price_cents integer check (private_box_price_cents >= 0);

update public.settings set private_box_price_cents = 2752 where id = 1 and private_box_price_cents is null;

commit;
