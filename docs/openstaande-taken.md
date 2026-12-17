# Openstaande taken (stand 6 december 2026)

Wat al klaar is staat onderaan. Vink af en verwijder wat klaar is.

## Ganzenbitterbal (live sinds 7 december 2026)
De site is omgebouwd naar één product voor zakelijke afnemers; migratie 0013 is uitgevoerd. Verkoop start in de week van 14 december. Nog te doen:
- [ ] **Na het uitrollen:** standaard dozenprijs invullen onder Beheer > Klanten, en de drie formulieren op de echte site testen (Turnstile, mail, pushmelding).
- [x] **Voorwaarden en privacyverklaring van 8 december 2026** staan op de site (artikel 7: gewenste dag, BUYT bevestigt).
- [ ] **Voorraad (fase 2)** en daarna de **TringTring-koppeling (fase 3)**, zie [ontwerp-beheerportaal.md](ontwerp-beheerportaal.md) §11.
- [x] **Ingrediëntenlijst** (concept, 8 dec 2026) op `public/ingredientenlijst.html`, met pdf in `public/assets/legal/`. De pdf is de pagina zelf, afgedrukt met `chrome --headless=new --no-pdf-header-footer --print-to-pdf=...`: na elke wijziging opnieuw afdrukken.
- [ ] **Vóór verkoop: lijst definitief maken.** De verwerker moet "kan sporen bevatten van" invullen; daarna "Concept" en `noindex` weghalen, pagina in `sitemap.xml`, pdf opnieuw.
- [ ] **FAQ "Wat zit er in de bitterbal?"** op de homepage noemt ganzenborst, gekarameliseerde ui, salie, jeneverbes en gerookt zeezout; dat volgt niet uit de ingrediëntenlijst. Eigenaar controleert.
- [ ] **Foto's en video's van de bitterbal**; nu een tijdelijke foto (`assets/bitterbal-*.jpg`) en de bestaande herovideo.
- [ ] **Levertijd van TringTring** invullen (stappen en FAQ op de homepage, `levering-verzending.html`).
- [ ] **Prijs:** op de site "prijs op aanvraag" (de voorwaarden van 8 dec gaan uit van een prijsvoorstel). De eigenaar komt later met de prijs per doos.
- [ ] **Privacyverklaring: boekhoudpakket** (GoDutch of Moneybird) toevoegen zodra gekozen; de zin staat nu niet online (HTML-opmerking in `privacy.html`).
- [ ] **Verwerkingsregister** bijwerken; de verklaring zegt dat er verwerkersovereenkomsten zijn, dus die van Supabase, Cloudflare, Resend en TransIP vastleggen.

De onderdelen hieronder over Mollie, de webshop en `zakelijk-bestellen.html` gelden niet meer zolang er alleen zakelijk verkocht wordt.

## Aanvraagmail en facturen via orders@ (10 december 2026)
Route: [ontwerp-beheerportaal.md](ontwerp-beheerportaal.md) §11, "Mail en factuur".
- [ ] **Toegang tot `orders@eetbuyt.nl`** (TransIP) voor alle drie de oprichters: de mailbox toevoegen in hun mailprogramma, ook om vanaf dat adres te versturen. Controleer dat `skip@`, `timme@` en `hidde@` bestaan.
- [ ] **Na het uitrollen:** testen (ook in de spammap kijken): een zakelijke en een particuliere bestelaanvraag moeten op `orders@` aankomen, een contactvraag op `zakelijk@`; "Beantwoorden" moet naar de aanvrager gaan.
- [ ] **`zakelijk@eetbuyt.nl`:** oude bestelaanvragen daarin nalopen.
- [ ] **Boekhoudpakket kiezen** en instellen dat facturen vanaf `orders@eetbuyt.nl` gaan (of de pdf met de hand vanuit die mailbox versturen).

## Nieuwsbrief en Brevo (10 december 2026)
- [x] **Migratie `0014_nieuwsbrief_voornaam.sql`** gedraaid (10 dec 2026); terugval in `handleNewsletter` weggehaald.
- [ ] **Inschrijvingen naar Brevo:** export uit `newsletter_signups` (email, first_name) importeren in Brevo en `first_name` koppelen aan het voornaamveld (`FIRSTNAME`).
- [ ] **Verwerkersovereenkomst Brevo** controleren (zit in hun voorwaarden) en Brevo opnemen in `intern/verwerkingsregister.xlsx`. De privacyverklaring noemt Brevo al.
- [ ] **Bestaande inschrijvers zonder voornaam:** in een volgende nieuwsbrief vragen "Hoe mogen we je noemen?" met het Brevo-formulier voor profiel bijwerken.

## SEO (7 december 2026)
- [ ] Na livegang: `/seo audit https://eetbuyt.nl` draaien (snelheid, indexatie; kan niet op localhost)
- [ ] Kop bitterbalpagina: "De bitterbal op je kaart." -> "De ganzenbitterbal op je kaart." (eigenaar beslist)
- [ ] Product-gegevens (schema) op de bitterbalpagina zodra de prijs openbaar mag
- [ ] Grote foto's naar WebP (team, samenwerken, impact: ca. 400 kB per stuk)
- [ ] Google Bedrijfsprofiel aanmaken of bijwerken

## Vandaag (27 oktober 2026)
- [x] **Bevestigingsmail** ontworpen (Claude Design) en gebouwd (27 okt 2026): bevestiging pas na betaling, herinnering voor wie niet afrondt. Nog doen: migratie `0012_betaalherinnering.sql` uitvoeren, testen in Gmail, Outlook en Apple Mail (licht en donker), en de bezorgkosten toevoegen zodra ze vaststaan. De drie statusmails (onderweg, bezorgd, geannuleerd) zitten in dezelfde reeks. **Nog te doen: de illustratie van de inpakkende gans aanleveren** (PNG; instructie in [mollie-koppelen.md](mollie-koppelen.md), "Uiterlijk van de mails") en alle vijf de mails controleren in Gmail, Outlook en Apple Mail.
- [ ] **Mollie koppelen**: sleutel in Cloudflare, testbetaling, zie [mollie-koppelen.md](mollie-koppelen.md).

## Vóór de verkoop opengaat
Volg daarvoor [verkoop-openzetten.md](verkoop-openzetten.md), met de standaardprompt en de volledige checklist.

- [x] **KvK-nummer** 42196561 staat sinds 19 oktober 2026 in `public/privacy.html`. Nog invullen in `intern/verwerkingsregister.xlsx` (blad Algemeen, B7) en eventueel in de footer.
- [ ] **Verwerkersovereenkomsten (DPA's)** controleren en vastleggen: Supabase, Cloudflare, Resend, Google (Analytics). De privacyverklaring zegt dat die er zijn.
- [ ] **Algemene voorwaarden, herroepingsrecht, allergeneninformatie** online zetten. De footer linkt sinds 19 okt 2026 naar `voorwaarden.html`, `levering-verzending.html` en `retourbeleid.html`; dat zijn nu paginaatjes met "komt binnenkort" en `noindex`. Vul de teksten in en haal `noindex` weg, voeg ze dan toe aan `sitemap.xml`.
- [ ] **Zakelijke rekening** openen, daarna Mollie instellen (`MOLLIE_API_KEY`).
- [ ] **Bezorgdienst** kiezen. Zodra die vaststaat: privacyverklaring bijwerken.
- [ ] **Prijzen, verzendkosten en bezorggebied** definitief maken (`public/data/products.json`).
- [ ] **Verkoop openzetten** (`SALES_OPEN` op `"true"`) pas als logistiek en supply chain staan.

## Google Analytics (GA4)
Property `eetbuyt.nl`, Meetwaarde-ID `G-6250HQTQH2`. De bewaartermijn staat op 14 maanden.

- [ ] **Eigen IP-adressen uitsluiten** (thuis en kantoor): Google-tag → Alle instellingen weergeven → Intern verkeer definiëren. Daarna in Beheer → Gegevensinstellingen → Gegevensfilters het filter "Intern verkeer" van Testen op Actief zetten.
- [ ] **Juiste e-mailadres als Beheerder** toevoegen in Analytics (Beheer → Toegangsbeheer voor account) en daarna het verkeerde adres verwijderen. Dubbelcheck dat het juiste adres Beheerder is voor je het oude verwijdert.
- [ ] **Sleutelgebeurtenissen**: zodra `purchase` en `generate_lead` voor het eerst binnenkomen, markeren als sleutelgebeurtenis (Beheer → Gebeurtenissen).
- [ ] **Search Console-rapporten zichtbaar maken**: Rapporten → Bibliotheek → collectie "Search Console" toevoegen. Verschijnt pas na ongeveer een dag met zoekverkeer.
- [ ] **Realtime-test** op `https://eetbuyt.nl`: privévenster, Accepteren, kijken of je verschijnt. En Weigeren: dan mag er niets verschijnen.

### Analytics en privacy: wat je zelf in Google moet controleren
De privacyverklaring (`/privacy`) zegt dat Google als verwerker werkt en geen gegevens voor eigen doeleinden gebruikt. Dat moet in je account ook zo staan:
- [x] **Gegevensverwerkingsvoorwaarden geaccepteerd** (6 okt 2026 gecontroleerd: geaccepteerd op 5 oktober 2026).
- [x] **Instellingen voor gegevens delen:** alle vier de vinkjes uit (gecontroleerd 6 okt 2026).
- [x] **Google-signalen uit** (knop "Aanzetten" niet gebruikt), **advertentiepersonalisatie uit** voor alle regio's (0 van 307), en de "Erkenning van verzameling van gebruikersgegevens" is bewust niet bevestigd (gecontroleerd 6 okt 2026). Laat dat zo, tenzij we later Google-signalen of advertenties gaan gebruiken; dan eerst de privacyverklaring en de banner aanpassen.
- [ ] **Verzameling van gedetailleerde locatie- en apparaatgegevens** staat aan; dat klopt met de verklaring ("globale locatie (stad)"). Zet je het uit, pas dan de verklaring aan.
- [x] **Bewaring 14 maanden** voor gebeurtenis- en gebruikersgegevens, met "Resetten bij nieuwe gebruikersactiviteit" **uit**, zodat 14 maanden een harde grens is (ingesteld 6 okt 2026; gaat na 24 uur in).
- [x] **Verwerkingsregister** (art. 30 AVG) opgesteld op 6 okt 2026: `intern/verwerkingsregister.xlsx` is de hoofdversie (staat bewust **niet** in git, want de repository is openbaar); Word en PDF zijn kopieën. Zet een kopie op een gedeelde plek voor de drie vennoten en herzie het jaarlijks en bij elke wijziging.
- [x] **TransIP** staat in de privacyverklaring (mailhost van `@eetbuyt.nl`).
- [ ] **Verwerkersovereenkomsten vastleggen** voor Supabase, Cloudflare en Resend (DPA in het dashboard), en controleren of het al in de voorwaarden van TransIP en Mollie zit (Google is al geaccepteerd). Bewaar per partij een kopie of screenshot en noteer de datum in het register. Pushover hoeft niet meer: de melding bevat sinds 15 okt 2026 geen persoonsgegevens meer (alleen bestelnummer en bedrag).
- [x] **Bewaartermijnen** (migratie `0010_bewaartermijnen.sql`): uitgevoerd en getest op 15 okt 2026 (testorder geanonimiseerd, taak `bewaartermijnen` staat nachtelijk aan). Bestellingen worden 2 jaar na de bezorgdatum geanonimiseerd, afgehandelde aanvragen na 12 maanden verwijderd. Uitkomst per nacht: `select * from public.retention_log;`.
- [ ] **Register van verwerkingen bijwerken** (`intern/verwerkingsregister.xlsx`, ook adres Vondelstraat 130, 1054 GS Amsterdam en KvK 42196561 in Algemeen B7): Pushover eruit, bewaartermijn bestellingen gesplitst (7 jaar factuur / 2 jaar rest), nieuw adres, doorgiftemechanisme per partij.
- [ ] **Cookiekeuze en bewaartermijn horen bij elkaar:** de banner onthoudt de keuze 12 maanden en vraagt daarna opnieuw; de verklaring zegt hetzelfde. Wijzig je het één, pas dan het ander aan (`public/js/consent.js`, `MAX_AGE`, en de alinea Cookies in `public/privacy.html`).

## Search Console
Domein-eigenschap `eetbuyt.nl` is geverifieerd (DNS-record in Cloudflare, niet verwijderen). Gekoppeld aan GA4.

- [x] **Sitemap**: `https://eetbuyt.nl/sitemap.xml` staat in Search Console op "Succesvol", 7 pagina's ontdekt (laatst gelezen 9 dec 2026, gecontroleerd 14 dec).
- [x] **Sitelinks** (14 dec 2026): de juridische pagina's (privacy, voorwaarden, levering-verzending, retourbeleid) staan op `noindex` en uit de sitemap, zodat Google ze niet onder het zoekresultaat zet. Niet terugzetten.
- [ ] **Indexering aanvragen** voor `https://eetbuyt.nl/` via de URL-inspectie (optioneel, versnelt het).
- [ ] Zorg dat het **juiste e-mailadres Eigenaar** is (Instellingen → Gebruikers en rechten), net als bij Analytics.

## Overige
- [ ] **Bron voor "Schieten mag alleen met een ontheffing van de provincie"** opzoeken (staat op `verhaal.html` en in de homepage, o.a. in het blok "Met toestemming"). Daarna een voetnoot 2 toevoegen op beide pagina's, met een regel in het blok "Bronnen" onderaan (zelfde opzet als voetnoot 1) en een link naar de bron. Nu staat er bewust nog geen voetnoot.
- [ ] **Voetnoot 1 (330.000)**: het pdf-bestand van de Dierenbescherming staat nu in `public/assets/bronnen/`. Controleer of de titel van het factsheet klopt en of we de pdf zelf mogen hosten; anders linken naar de originele pagina van de Dierenbescherming.
- [ ] **Wachtlijst (homepage-wachtlijst)**: migratie `supabase/migrations/0011_waitlist.sql` uitvoeren, privacytekst voor de wachtlijst nalezen, de bevestigingsmail na aanmelding vormgeven (volgende stap) en de zakelijke pagina's (`zakelijk-bestellen.html` e.d.) nalopen op Bestel nu/mandje zolang de winkel dicht is.
- [ ] **Partnerpagina (15 okt 2026)**: `zakelijk-bestellen.html` heeft nu twee ingangen (afnemen en samenwerken, ankers `#afnemen` en `#samenwerken`) en één formulier met keuze. De homepagebanner toont twee fotoblokken. Nog invullen: **naam, portretfoto en een eigen zin van de jager** in het blok "Jager Jasper" (portret staat er; nog een eigen zin van hem; eerder: nu staat er een poldergrond en een algemene tekst; geen jachtbeeld, zie `PRODUCT.md`). Voeg later meer partners toe als losse blokken in `.zb-cases`; bij drie of meer partners is een aparte casepagina zinvol. Aanvragen komen als type `zakelijk` binnen met de regel "Soort aanvraag: afnemen/samenwerken" bovenaan het bericht.
- [ ] **BIMI-certificaat** (CMC of VMC) voor Gmail en Apple Mail: bewust uitgesteld, zie [bimi-instellen.md](bimi-instellen.md).
- [ ] **Privacyverklaring** bijwerken zodra er iets verandert aan partijen of gegevens (bezorgdienst, Mollie, nieuwsbriefprogramma).
- [ ] **Pagina `zakelijk-bestellen.html`**: eerste versie staat er (offerteaanvraag, 5 producten, 3 stappen, Timme/Skip/Hidde met e-mail, formulier). Nog te doen: echte portretfoto's in plaats van de uitsneden uit de teamfoto (`public/assets/team/`), controleren of de namen bij de juiste gezichten staan, zakelijke prijzen/afname/levering invullen zodra ze vaststaan, een FAQ zodra de antwoorden er zijn. De worker moet opnieuw uitgerold worden (`validate.js` voegt nu de bedrijfsnaam toe aan het bericht).

## Ontwerp en bouw (later)
- [ ] **BUYT Beheer, ronde 1 uitrollen** (gebouwd op 6 okt 2026, zie [ontwerp-beheerportaal.md](ontwerp-beheerportaal.md)). Volgorde is belangrijk:
  1. Voer `supabase/migrations/0006_beheer_ronde1.sql` uit in Supabase (SQL Editor). Pas daarna uitrollen, anders kan niemand inloggen (de login gebruikt de nieuwe tabellen).
  2. Push de branch; wacht tot Cloudflare klaar is.
  3. Controleer: inloggen met wachtwoord en code, Home, een testbestelling plaatsen (als beheerder) en doorzetten naar Onderweg en Bezorgd, controleer de twee mails en de tijdlijn.
  4. Controleer of de oude statussen in Supabase netjes zijn omgezet (`select status, count(*) from orders group by 1`).
- [ ] **BUYT Beheer, ronde 2 uitrollen** (gebouwd op 6 okt 2026: Bezorging met gedeelde link, Klanten met Berichten, Zakelijk). Volgorde:
  1. Voer `supabase/migrations/0007_beheer_ronde2.sql` uit in Supabase (SQL Editor). Opnieuw uitvoeren kan zonder schade.
  2. Push de branch; wacht tot Cloudflare klaar is.
  3. Controleer: Bezorging toont de dagen en tijdvakken; afvinken zet een bestelling op Bezorgd; "Start route" zet klaargemaakte bestellingen op Onderweg; **Delen met bezorgdienst** geeft een link die je in een privévenster opent (zonder login) en die na intrekken niet meer werkt; Klanten en Berichten; Zakelijk met een testaanvraag via het formulier.
  4. Voordat je de link echt met een bezorgdienst deelt: verwerkersovereenkomst en bijgewerkte privacyverklaring (zie hierboven).
- [ ] **BUYT Beheer, ronde 3 (Analytics) koppelen**: de pagina is gebouwd (6 okt 2026). Volg [analytics-koppelen.md](analytics-koppelen.md): Google Cloud-project, twee API's aan, serviceaccount met JSON-sleutel, toegang in Analytics (Kijker) en Search Console (Beperkt), geheim `GOOGLE_SA_JSON` in de Worker en het Property-ID in `wrangler.jsonc` (`GA4_PROPERTY_ID`). Daarna pushen.
- [ ] **Kaart van bestellingen (Analytics) activeren**: gebouwd op 7 okt 2026, zie [kaart-bestellingen.md](kaart-bestellingen.md). Eerst migratie `0009_bestelkaart.sql` uitvoeren in Supabase, dan een Google Maps-sleutel maken (Maps JavaScript API aan, betaalrekening koppelen, sleutel beperken tot `eetbuyt.nl`) en in `wrangler.jsonc` bij `GOOGLE_MAPS_KEY` zetten.
- [ ] **Privacyverklaring** aanvullen met PDOK (Kadaster) voor het opzoeken van adressen, en met Google Maps zodra het op de publieke afrekenpagina komt.
- [ ] **Bezorggebied als postcodes** vastleggen zodra TringTring definitief is, en dan de cirkel op de kaart en de controle bij het bestellen daarop baseren (nu: een ruwe cirkel om de zes steden). De afrekenpagina controleert het bezorggebied nu nog niet.
- [ ] **Instagram-bezoek meetbaar maken**: zet in het Instagram-profiel de link `https://eetbuyt.nl/?utm_source=instagram&utm_medium=bio`, dan zie je Instagram als bron bij Analytics.
- [ ] **Later: echte socials-cijfers** (volgers, bereik) via Meta. Het Instagram-account is al zakelijk en gekoppeld aan een Facebook-pagina.
- [ ] **E-mail "Bedankt voor je bestelling"** opnieuw ontwerpen. De huidige template staat in `worker/lib/emailTemplates.js` (`orderConfirmationEmail` voor de klant, `orderInternalEmail` voor jullie zelf), verstuurd via Resend (`worker/lib/resend.js`). Denk aan huisstijl, een duidelijke samenvatting, bezorgmoment en contactgegevens, en test in Gmail, Outlook en Apple Mail, zowel licht als donker. De huidige mail zegt niets over een nog openstaande betaling (zie hierboven bij Vandaag).
- [ ] **Later (na het beheer):** definitieve prijzen zonder "circa" en definitieve productfoto's (ook op de publieke site); voorraad gekoppeld aan inkoop en verkoop; Mollie; echte socials-cijfers via Meta; koppeling met de bezorgdienst (waarschijnlijk Tring Tring). Zie sectie 10 van het beheerontwerp.

## Klaar
- [x] Domein `eetbuyt.nl` en `www.eetbuyt.nl` op Cloudflare; `www` stuurt door naar `eetbuyt.nl`, `http` naar `https`.
- [x] Verkoopschakelaar (`SALES_OPEN`): productenblok geblurd, bestellen dicht voor bezoekers, beheerders kunnen doorwerken.
- [x] Cookiebanner met Consent Mode v2; GA4 laadt alleen na toestemming.
- [x] Privacyverklaring online (`/privacy`), gelinkt in de banner en de footer.
- [x] Search Console geverifieerd en gekoppeld aan GA4; `robots.txt`, `sitemap.xml` en canonical-tags staan.
- [x] Turnstile werkt op `eetbuyt.nl` (nieuwsbriefaanmelding getest).
- [x] BIMI-records wijzen naar `https://eetbuyt.nl/assets/bimi-logo.svg`; DMARC staat streng.


## Offerte, factuur en voorraad (17 dec 2026)
- [ ] Migratie `supabase/migrations/0015_offerte_factuur_voorraad.sql` uitvoeren in de Supabase SQL Editor, vóór de nieuwe Worker live gaat.
- [x] Mollie live (17 dec 2026): live-sleutel in `MOLLIE_API_KEY`, proefbetaling van € 0,01 geslaagd (factuur vanzelf betaald, voorraad afgeboekt, betaalbevestiging met PDF). Kaarten en Klarna zijn in Mollie uitgezet (17 dec 2026), alleen iDEAL | Wero staat aan. Mollie beoordeelt het account ("In beoordeling"): de inbox in de gaten houden voor een verzoek om gegevens.
- [ ] Factuur scannen (Voorraad): `ANTHROPIC_API_KEY` als secret in Cloudflare zetten (sleutel uit console.anthropic.com, met een maandlimiet), daarna de eerste echte Krokant-factuur scannen met een foto en met een PDF en de velden vergelijken. Het uitlezen draait op Claude Opus 5.5 en kost naar schatting een paar cent per factuur; de factuur gaat daarvoor naar Anthropic (leverancier-factuur, geen klantgegevens). Het bestand wordt niet bewaard. Nog niet gebouwd: het origineel archiveren (Supabase Storage).
- [x] Mollie-webhook bereikt de Worker (bewezen met de live proefbetaling; hoeft in Mollie niet apart ingesteld).
- [ ] Eerste inkoopfactuur van Krokant inlezen onder Voorraad (aantal dozen, batchnummer, factuurnummer).
- [ ] Bezorgkosten TringTring: standaard € 6,00 (indicatie uit het sjabloon) is per factuur aan te passen; vastleggen wat het echt is.
- [ ] **Antwoord op een offerte per mail herkennen** (optioneel; de knop op de offertepagina en de knop in beheer werken zonder dit): in Resend inbound aanzetten voor een subdomein (bijv. `antwoord.eetbuyt.nl`: MX-record), webhook `https://eetbuyt.nl/api/inbound-mail` met gebeurtenis `email.received`, en in Cloudflare de variabele `INBOUND_DOMAIN` (dat subdomein) en het secret `RESEND_WEBHOOK_SECRET` zetten. Daarna met een echte testmail controleren of het akkoord herkend wordt (de veldnamen van Resend zijn niet met een echte mail getest). Zonder `INBOUND_DOMAIN` gaat een antwoord gewoon naar orders@.
- [ ] Kroketten: stuks per doos, ingrediënten en prijs vastleggen voordat ze op de site of in een offerte met stuks genoemd worden.
- [x] **Agent-koppeling**: `AGENT_TOKEN` staat sinds 17 dec 2026 in Cloudflare. De geplande routine "BUYT bedrijfsstand" (cloudroutine `trig_01KDMWt51bVGvWm2jF24oRG4`, claude.ai/code/routines) haalt de snapshot elke maandag 07:15 (Amsterdam) op en mailt een samenvatting naar Hidde, Skip en Timme (Resend, van dagbrief@mail.eetbuyt.nl, model Sonnet 5.5, alleen Bash/curl). De token staat daar als Network secret (host eetbuyt.nl, header Authorization, prefix Bearer) in de eigen cloud-omgeving "BUYT bedrijfsstand" (netwerk beperkt tot eetbuyt.nl); de routine stuurt zelf geen token mee. Testrun 17 dec 2026 geslaagd (mail aan alleen Skip); eerste echte run maandag 21 dec 2026, controleer of de mail er is (een run telt ook als geslaagd zonder mail). Oorspronkelijke opzet: het secret `AGENT_TOKEN` zetten (een lang willekeurig geheim, minimaal 32 tekens) en daarmee een geplande routine laten lezen: `GET https://eetbuyt.nl/api/agent/snapshot` met header `Authorization: Bearer <AGENT_TOKEN>`. De routine mag alleen lezen en rapporteren.
- [ ] Voorraadprognose: de dekking van 6 weken (`COVER_WEEKS` in `forecast.js`) afstemmen met Krokant (levertijd, minimale afname).
- [x] PDF-bijlage bij offerte, factuur en betaalbevestiging (`CF_BROWSER_TOKEN`) en PDF-archief in de privé-bucket `documenten` (migratie `0016_pdf_archief.sql`, gedaan en gecontroleerd op 17 dec 2026).
- [ ] Later: creditnota (nodig als een verstuurde factuur fout blijkt), bankafstemming, het bewaren van de gescande Krokant-inkoopfactuur, herinnering voor facturen na de vervaldatum, voorraadgrens per product instelbaar (nu 30 dozen vast in `stock.js`).

## Livegang eerste klant (17 dec 2026)
- [x] Eerste echte factuur (2026-0001, Sjiek Amsterdam, zonder offerte) verstuurd, per iDEAL betaald, PDF's in het archief.
- [ ] Testdata opruimen blijft handwerk: eerst `stock_movements`, dan `invoices`, dan `orders`, `business_requests` en `customers` op de naam, daarna `doc_counters` terugzetten; PDF's ook uit de bucket `documenten` verwijderen (anders blokkeert een oud bestand de echte PDF met hetzelfde nummer, want het archief overschrijft niet).
- [ ] Boekhouder vragen: bewaarplicht 7 jaar en of de PDF's in het archief volstaan als bewaarkopie van de verstuurde facturen.
- [ ] Voorraadgrens kroketten (30 dozen) is voor de huidige kleine voorraad te hoog: tuning onder Voorraad.
