-- Nieuwsbrief: optionele voornaam voor de aanhef ("Hoi Skip,"). Leeg blijft null; de mail zegt dan "Hoi daar,".
-- Toepassen in het Supabase-project via SQL Editor, zie supabase/README.md.

alter table public.newsletter_signups
  add column first_name text check (first_name is null or char_length(first_name) between 1 and 60);

-- De Worker vult een voornaam aan bij een adres dat al ingeschreven stond.
grant update (first_name) on public.newsletter_signups to service_role;
