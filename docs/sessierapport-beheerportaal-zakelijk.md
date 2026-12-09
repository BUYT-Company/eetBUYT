# Sessierapport: beheerportaal zakelijk inrichten (7 december 2026)

> **Bijgewerkt 7 december 2026:** fase 1 is gebouwd en live. Actuele stand: [ontwerp-beheerportaal.md](ontwerp-beheerportaal.md) §11 en [openstaande-taken.md](openstaande-taken.md). Hieronder staat de uitgangssituatie.

Startpunt voor een nieuwe chat. Lees daarna `CLAUDE.md`, `PRODUCT.md` en `docs/ontwerp-beheerportaal.md`.
Ontwerpbesluiten van de publieke site staan in `docs/sessieverslag-bitterbal.md`.

## Doel van de nieuwe chat
Het beheerportaal (`/admin`) inrichten voor de zakelijke verkoop. BUYT verkoopt nu alleen de ganzenbitterbal, alleen aan bedrijven.
**Wat het portaal precies moet kunnen is nog niet besproken: vraag dat eerst aan de eigenaar, bouw niet op aannames.**

## Waar de code staat
- Werk in `C:\Users\hrski\OneDrive\Documenten\Zakelijk\BUYT\Website BUYT\.claude\worktrees\bitterbal` (branch `bitterbal-herbouw`). Niet in de hoofdmap.
- **De herbouw is nog niet gecommit en niet live** (ruim 60 gewijzigde bestanden). Commit nooit zonder duidelijk ja; alleen GitHub-account eetBUYT.
- Live draait branch `cloudflare-supabase` met de oude webshop en het bestaande beheerportaal. Een push daarheen gaat direct live.
- Verkoop start in de week van 14 december 2026. `SALES_OPEN` staat op `"false"`.
- Tests: `node --test worker/test/*.test.mjs` (83 geslaagd op 7 dec 2026).
- Preview van de publieke site: http://localhost:8125/ (server `buyt-bitterbal`). Die serveert alleen bestanden: `/admin` en `/api` werken daar niet.

## Hoe een aanvraag nu binnenkomt
| Formulier | Plek | `soort` | Velden |
|---|---|---|---|
| Doos aanvragen | `index.html#bestelformulier` | `bestelling` | bedrijf, naam, zaak, email, telefoon, adres, dozen, dag, bericht, akkoord |
| Contact | `index.html#vragen` | geen | naam, email, bericht |
| Samenwerken | `verhaal.html#samenwerken` | `samenwerken` | naam, bedrijf, email, telefoon, bericht |

Alles gaat naar `POST /api/request` (`worker/lib/requestForm.js`) en komt in Supabase-tabel `business_requests` als `type = 'zakelijk'`.
De tabel heeft alleen `name, email, type, message, status, updated_at, handled_by`: **alle andere velden staan als tekstregels bovenaan `message`** (maximaal 3000 tekens).
Daarna: mail via `sendBusinessRequestMail` (`worker/lib/resend.js`) en een pushmelding.

## Wat het portaal nu heeft
- Pagina's: Home, Bestellingen, Bezorging, Klanten (met Berichten), Zakelijk, Analytics. Code in `worker/lib/admin*.js`, routes in `worker/index.js`.
- **Zakelijk** (`worker/lib/adminPeople.js`): lijst van aanvragen met verloop Nieuw, In gesprek, Offerte verstuurd, Gewonnen, Verloren (`requestStatus.js`, database-functie `set_request_status`), plus een tabblad Contacten.
- Home, Bestellingen, Bezorging en Klanten draaien op de tabel `orders` van de oude webshop. De nieuwe site maakt geen orders meer aan, dus die pagina's blijven leeg.
- Ontwerpbesluit van oktober: een gewonnen deal wordt niet automatisch een bestelling. Opnieuw bespreken nu alles zakelijk is.

## Gevonden problemen (nog niet opgelost)
1. **Bedrijf en telefoon worden niet meer herkend.** `parseRequestMessage` verwacht "Bedrijf:" of "Telefoon:" op de eerste regel, maar bij bestelling en samenwerken staat daar "Soort aanvraag:". In Zakelijk staat daardoor de persoonsnaam als titel, ontbreekt de belknop en is de kolom Bedrijf leeg. Nagetest op 7 dec.
2. **Zakelijke aanvragen worden nooit opgeruimd.** `retention_run` (migratie 0010) verwijdert alleen status `beantwoord`, die zakelijke aanvragen niet kunnen krijgen. Controleer wat de privacyverklaring belooft (12 maanden) en pas dat gelijk.
3. **Contactvragen tellen als zakelijke aanvraag.** Het tabblad Berichten blijft leeg.
4. **De pushmelding linkt naar het Supabase-dashboard**, niet naar `/admin/business`.
5. **Dozen, adres en gewenste dag zijn alleen tekst**, dus niet te tellen, plannen of op een bezorglijst te zetten.

## Nog uitzoeken
- Welke migraties in de live Supabase-database zijn uitgevoerd (project `hfaaufsdonsitjfwzvrk`). Niet gecontroleerd.
- Of de bevestigingsmail van een aanvraag klopt met het nieuwe aanbod.
- Het echt versturen van de formulieren (Turnstile) is niet getest.

## Vragen voor de eigenaar
- Wat wil je na een aanvraag doen: offerte, factuur, bezorging plannen, herhaalbestelling?
- Moet een gewonnen aanvraag een bestelling worden met dozen, bezorgdag en status?
- Wil je klanten (zaken) apart bijhouden, met hun vaste leveringen en prijs?
- Wat gebeurt er met Bestellingen, Bezorging en Klanten van de webshop: ombouwen of verbergen?
- Komen de gegevens voor TringTring uit het portaal (de bestaande gedeelde bezorglijst)?

## Regels die blijven gelden
- Nederlands. Nooit zelf committen of pushen. Geen geheimen in bestanden of chat.
- Alleen bevestigde feiten (`PRODUCT.md`); prijs is nog niet openbaar.
- Stijl van het beheer staat in `docs/ontwerp-beheerportaal.md` §5 (wit, DM Sans, limoen voor de hoofdknop). Gebruik `/impeccable` bij ontwerpkeuzes en controleer telefoon en laptop.
- Maak vóór een migratie met echte data een back-up of Supabase-branch.
- Persoonsgegevens niet in webadressen, logboeken of pushmeldingen.
