-- 0016: archief voor de PDF's van offertes en facturen zoals ze naar de klant gingen.
-- Een privé-opslag (bucket "documenten"): alleen de Worker (service-rol) komt erbij, nooit de browser.
-- Bestanden: offertes/OF-2026-0001.pdf, facturen/2026-0001.pdf, facturen/2026-0001-betaald.pdf. Een bestand wordt niet overschreven.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documenten', 'documenten', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

commit;
