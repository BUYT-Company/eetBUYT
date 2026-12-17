# CLAUDE.md: eetBUYT (eetbuyt.nl)

Elke nieuwe chat begint hier. Lees dit bestand en de gelinkte documenten voordat je iets voorstelt of bouwt. De eigenaar (Skip) spreekt Nederlands: antwoord in het Nederlands.

## Wat is dit
BUYT brengt de wilde gans terug op het bord ("van polder naar bord"). Sinds december 2026 draait de site om één product: de **ganzenbitterbal**, alleen voor zakelijke afnemers (horeca, cateraars, evenementen). Bestellen is een aanvraag via het formulier op `/#bestellen`; daarna bevestigt BUYT en volgt een factuur. Merk, doelgroepen, bevestigde feiten en wat nog open staat: @PRODUCT.md

## Harde regels
1. **Nooit zelf committen of pushen.** Vraag eerst en wacht op een duidelijk ja. Een eerder ja geldt niet voor latere wijzigingen. Pushes naar `cloudflare-supabase` gaan direct live.
2. **Alleen waar is.** Gebruik op de site alleen feiten uit "Bevestigde feiten" in PRODUCT.md. Verzin geen testimonials, cijfers, leverbeloftes of recensies. Open beslissingen blijven zichtbaar open in de bron.
3. **Cijfers over ganzen:** alleen citeerbare cijfers met bron (>330.000 gedood in 2022, door afschot en ruivangst, Dierenbescherming feb. 2024). Op de site staat overal "gedood", niet "geschoten" (besluit eigenaar, 16 nov 2026), en "elk jaar zo'n 330.000 wilde ganzen", niet "meer dan" (besluit eigenaar, 9 dec 2026). Op de site staat geen percentage voor onbenut vlees: gebruik daar "een te groot deel" (besluit eigenaar, 23 okt 2026; eerder "het overgrote deel"). "~70%" is alleen een eigen berekening. **Nooit "95%" of "80%".** Zie het bronnenoverzicht hieronder.
4. **Geen geheimen in bestanden of chat.** Sleutels en secrets staan in Cloudflare (Workers & Pages, buyt-website, Settings, Variables and Secrets). De repository is openbaar: `intern/verwerkingsregister.xlsx` staat bewust niet in git.
5. **Geen wapens, bloed of jachtbeeld** op de site. Dat de gans gedood is, wordt feitelijk benoemd waar relevant.
6. **Geen online verkoop aan consumenten.** De webshop (producten, mandje, afrekenen) is in december 2026 van de site gehaald. De code in de Worker slaapt; `SALES_OPEN` blijft `"false"`.

## Techniek en deploy
- Site: statische HTML/CSS/JS in `public/`, geen buildstap, geen npm voor de site. Vanilla animaties (WAAPI, CSS, IntersectionObserver), geen GSAP of Lenis. Respecteer `prefers-reduced-motion` en no-JS-fallbacks.
- **Telefoon (max. 720px):** alle regels staan in `public/css/mobiel.css`, dat elke pagina ná `style.css` laadt. Nieuwe telefoonregels daar, niet in `style.css`.
- Herovideo: loopt via `worker/lib/video.js` (deelverzoeken, nodig voor iPhone). Een nieuwe videonaam ook in `run_worker_first` (`wrangler.jsonc`) zetten. De video in de intro nooit pauzeren of terugspoelen.
- Backend: Cloudflare Worker `buyt-website` (`worker/index.js`, `worker/lib/*`), config in `wrangler.jsonc`. Alleen `public/` wordt geserveerd. Supabase (EU, project "BUYT Website Database", ID `hfaaufsdonsitjfwzvrk`, het enige project) bewaart bestellingen: de browser praat nooit met Supabase, alleen de Worker (gewone `fetch` naar PostgREST, geen SDK). Migraties in `supabase/migrations/`.
- **Live staat op Cloudflare, branch `cloudflare-supabase`.** Netlify is helemaal weg (map `netlify/` en `netlify.toml` zijn verwijderd) en `main` is achterhaald: stel niets voor voor Netlify. De Mollie- en bestelcode in de Worker slaapt sinds de overstap naar de bitterbal.
- `public/data/products.json` en `worker/lib/sheetPrices.js` horen bij de slapende webshop: niet weghalen, de Worker importeert ze.
- Formulieren (bestellen, contact, samenwerken) posten naar `/api/request`; `worker/lib/requestForm.js` controleert ze en zet extra velden als regels in het bericht. Bestelaanvragen (zakelijk en particulier) gaan als mail naar `orders@eetbuyt.nl`, samenwerken en contactvragen naar `zakelijk@eetbuyt.nl`; een oprichter pakt hem op en de factuur gaat met de hand vanaf `orders@` (docs/ontwerp-beheerportaal.md §11). Oude adressen worden doorgestuurd via `public/_redirects`.
- Beheerportaal onder `/admin` (wachtwoord plus code), ingericht op zakelijke verkoop: aanvragen, bestellingen met factuurstatus, klanten (CRM, vaste wekelijkse bestellingen), bezorging, analytics. Particuliere aanvragen (knop in de FAQ "Kan ik als particulier bestellen?" naar de losse pagina `/particulier`, `soort=particulier`, besluit eigenaar 10 dec 2026) staan onder `/admin/particulier-aanvragen`; verder blijven alle zakelijke teksten op de site staan. De oude particuliere kant is bewaard onder `/admin/particulier`. Op telefoon is het een app (te installeren op het beginscherm): alle telefoonregels staan in `worker/lib/adminMobielCss.js` (tot 899px). Lokaal bekijken met verzonnen gegevens: `node --watch worker/test/beheer-lokaal.mjs` (poort 8130). Voorraad en de TringTring-koppeling zijn nog niet gebouwd. Zie [docs/ontwerp-beheerportaal.md](docs/ontwerp-beheerportaal.md) §11.
- **Offerte, factuur en voorraad (17 dec 2026):** in beheer onder Facturen en Voorraad. Offerte en factuur worden opgemaakt uit de bestelling (`worker/lib/docs.js`, sjabloon van 17 dec), de factuur krijgt een Mollie-betaallink en QR-code (`worker/lib/invoicePay.js`, klantpagina `/factuur/<code>`, webhook `/api/mollie-webhook`). Betaald zetten (Mollie of met de hand) boekt de voorraad af en mailt de klant, één keer (`mark_invoice_paid`). Inkoop van Krokant lees je in (`worker/lib/adminStock.js`): met de hand, of door een foto of PDF van de factuur te uploaden onder Voorraad (`worker/lib/scanInvoice.js`, Claude leest hem uit, `ANTHROPIC_API_KEY`): de beheerder controleert het resultaat (twijfelvelden gemarkeerd) en bevestigt, pas dan wordt er iets opgeslagen; dezelfde factuurnummer twee keer inlezen kan niet. Het bestand zelf wordt niet bewaard. **Aanvulling (17 dec 2026, avond):** voorraad en documenten zijn per product (bitterbal én kroket, `worker/lib/products.js`; de kroket staat alleen in beheer en documenten, niet op de site, en een kroketdoos bevat 21 stuks (opgave eigenaar, 17 dec 2026)). Akkoord op een offerte kan via de knop op `/offerte/<code>`, via een antwoord per mail (`worker/lib/inboundMail.js`, Resend inbound, `RESEND_WEBHOOK_SECRET` en `INBOUND_DOMAIN`) of met de hand; daarna zet `worker/lib/quoteFlow.js` de factuur klaar als concept met een controlepaneel ("Ter controle", `auditInvoice` in `docs.js`) en verstuurt één beheerder hem met één klik. Zakelijke aanvragen kun je ook handmatig toevoegen (`/admin/business/new`). Bij de gewenste dag kies je een datum in de kalender, eventueel met "Elke week"; bij het goedkeuren staat dat vinkje dan al aan en zet het de bitterballen als vaste weekbestelling klaar (`set_weekly`, volgende bezorging 7 dagen na de eerste; kroketten niet). Het bezorgadres in die formulieren zoekt mee bij het typen (PDOK, `suggestAddresses` in `geocode.js`, route `/admin/adres`, vult postcode en plaats in). Voorraad onder de instelbare grens (standaard 30 dozen per product, onder Voorraad) geeft een melding op Home, Voorraad en een pushbericht. De factuur gaat direct na akkoord uit (cashflow), niet pas na levering. **Inzichten** (`/admin/inzichten`, `worker/lib/adminInsights.js`, rekenwerk in `forecast.js`): voorraadprognose, geld en aandachtspunten, alleen lezen. De leesalleen agent-koppeling `GET /api/agent/snapshot` (Bearer `AGENT_TOKEN`, minimaal 32 tekens, geen persoonsgegevens, alleen GET) levert dezelfde cijfers aan een agent of geplande routine. Een betaalherinnering gaat één keer de dag na de vervaldatum (cron, `remindOverdueInvoices`). CSV-export voor de boekhouder via de knoppen op Facturen en Voorraad. Migratie `0015_offerte_factuur_voorraad.sql` moet eerst in Supabase draaien. De Mollie-sleutel (`MOLLIE_API_KEY`) is nu ook nodig voor facturen; `SALES_OPEN` blijft `"false"` (die schakelaar gaat alleen over de webshop).
- **PDF-bijlage (17 dec 2026):** offerte, factuur en betaalbevestiging gaan als PDF mee (`worker/lib/pdf.js`: dezelfde opgemaakte pagina als `docs.js`, via Cloudflare Browser Run REST, geen npm). Nodig: `CF_ACCOUNT_ID` in `wrangler.jsonc` (geen geheim) en secret `CF_BROWSER_TOKEN` in Cloudflare (token met recht Account, Browser Rendering, Edit). Zonder die twee of bij een fout gaat de mail zonder bijlage uit. Gratis plan: 10 minuten browsertijd per dag.
- Tests: `node --test worker/test/*.test.mjs` (131 tests, allemaal geslaagd op 17 dec 2026).
- Lokaal bekijken: `.claude/launch.json` heeft `buyt-public` (poort 8124, map `public`). Let op: de Browser-pane toont verkeerde screenshots na echt scrollen; scroll met `document.body.style.marginTop = -Ypx` en wacht een paar seconden.

**Elke aanpassing aan het beheerportaal (besluit eigenaar, 17 dec 2026):** altijd met de design-skills (`/impeccable`, ui-ux, `mobile-native`, de `animate`-skill voor beweging en elke andere skill die van toepassing is) en op desktop én telefoon (375 px) bekijken, ook zonder dat erom gevraagd wordt.

## Merk (bindend)
Bron: `C:\Users\hrski\OneDrive\Documenten\Zakelijk\BUYT\Inspiratie website\BUYT-huisstijlvoorstel-herzien3.pdf` (actuele versie; de oudere `buyt-huisstijlvoorstel.html` staat in dezelfde map). Tokens staan in `:root` van `public/css/style.css`.
- Kleuren: Poldergroen #007F4F, Lentelimoen #D8ED36, Paprikakoraal #FF6652, Room #FFF8E8, Diepgroen #123326.
- Lettertypes: Bricolage Grotesque 700-800 (koppen), DM Sans 400-700 (tekst en knoppen), zelf gehost.
- Regels: groene hero, roomkleurige panelen, koraal knoppen met wijnrode tekst (#3A0B05, alleen voor knoptekst, besluit eigenaar 7 dec 2026), limoen alleen voor korte labels, grote tekst en campagneblokken, nooit roomkleurige tekst op koraal, maximaal één accentkleur per blok.
- Contrast: diepgroen op koraal (4,76:1), room op groen (4,78:1) en diepgroen op limoen zijn goed; roomwitte tekst op koraal (2,73:1) is te laag; limoen op poldergroen alleen voor grote tekst of decoratie.
- Toon (herzien3): warm en helder, uitnodigend en verbindend, niet confronterend of activistisch (BUYT is "De Ontdekker" met "De Zorger" eronder). Woorden als ontdekken, herkomst, benutten, delen. De slogan is **"Daar word je wild van!"** (volgens de eigenaar, 21 okt 2026; het huisstijl-PDF noemt "Wild van hier. Met zorg op tafel." en vervangt daarmee de oude slogan "Van prullenbak naar bord", die niet meer gebruikt wordt). Onderbouw duurzaamheidsclaims; leg herkomst en verantwoord gebruik concreet uit.
- Logo altijd één kleur (groen op room, room op groen, donker op limoen). Bestanden `public/assets/logo-animatie.svg` en `logo-still.svg` blijven enkelkleurig poldergroen.
- Verdienprincipe: wat geld oplevert ("Doos aanvragen") zo hoog mogelijk op de pagina, aanvragen in zo min mogelijk klikken. Alle aanvraagknoppen wijzen naar hetzelfde formulier.
- **Knoptekst "Doos aanvragen", niet "Doos bestellen"** (besluit eigenaar, 9 dec 2026): het is zakelijk en een aanvraag, geen webshop waar je direct afrekent. De site wordt later verder omgebouwd naar "aanvragen".

## Merkidee, doelgroep en kanalen
Bron: `C:\Users\hrski\OneDrive\Documenten\Zakelijk\BUYT\Inspiratie website\BUYT-merkidee-doelgroep-en-kanalen.pdf` (strategisch voorstel, 3 pagina's).
- **Idee:** wilde gans uit de Noord-Hollandse polder krijgt een plek aan tafel. Een onbekend product dat je kunt ontdekken via herkenbare producten en gerechten. Smaak opent de deur, transparantie en zorg geven vertrouwen. Belofte: bijzonder vlees, dichtbij en begrijpelijk.
- **Doelgroep:** de bewuste vleeseter. Eet vlees, wil weten waar het vandaan komt, heeft ruimte om anders te kiezen en betaalt meer voor kwaliteit en duidelijke herkomst. Remmers: onbekende smaak, bereiding en prijs. Dus: proeven, herkenbare producten (burger, shoarma, pastrami), behapbare porties, een heldere prijs per maaltijd en een eenvoudig recept. Premium, maar toegankelijk.
- **Golden Circle (volgorde in het merkverhaal: eerst waarom):** WHY waarde geven aan wat de polder biedt, met respect voor dier, natuur en de mensen in de keten. HOW herkomst, zorg en smaak: educatie, samenwerken met jagers en wildverwerkers, de route van polder naar bord inzichtelijk maken, laten proeven, bereidingstips. WHAT producten van wilde gans voor thuis en horeca, plus recepten, proeverijen, diners, interviews en een mini-docu. Bij een eerste proefmoment mag smaak de opening zijn.
- **Kanalen:** verkoop (horeca, consumenten via de eigen website, marktverkoop), eigen media (social voor nieuwsgierigheid, website voor verdieping en houvast; elk bericht krijgt één concrete vervolgstap) en beleving (diners, interviews, mini-docu, bijvoorbeeld met Daan van der Lecq).
- **Route:** ontdekken via verhalen en educatie, dan vertrouwen door herkomst, proeven, kopen, opnieuw kiezen.
- De PDF noemt ganzenburgers en verkoop aan consumenten; de site verkoopt nu alleen de ganzenbitterbal aan bedrijven. Gebruik de PDF voor toon en richting, niet als productlijst.

## Waar staat wat
| Onderwerp | Plek |
|---|---|
| **Sessieverslag herbouw: werkafspraken en ontwerpbesluiten (lees eerst; elke ontwerpkeuze met `/impeccable`)** | [docs/sessieverslag-bitterbal.md](docs/sessieverslag-bitterbal.md) |
| Producten, feiten, merk | [PRODUCT.md](PRODUCT.md) |
| Openstaande taken (juridisch, analytics, beheer, mail) | [docs/openstaande-taken.md](docs/openstaande-taken.md) |
| Verkoop openzetten (checklist) | [docs/verkoop-openzetten.md](docs/verkoop-openzetten.md) |
| Architectuur Cloudflare plus Supabase | [docs/ontwerp-cloudflare-supabase.md](docs/ontwerp-cloudflare-supabase.md) |
| Beheerportaal | [docs/ontwerp-beheerportaal.md](docs/ontwerp-beheerportaal.md) |
| Google Analytics en Search Console koppelen | [docs/analytics-koppelen.md](docs/analytics-koppelen.md) |
| Kaart van bestellingen | [docs/kaart-bestellingen.md](docs/kaart-bestellingen.md) |
| Prijzen uit Google Sheet | [docs/prijzen-sheet-koppelen.md](docs/prijzen-sheet-koppelen.md) |
| Zakelijke pagina (briefing) | [docs/zakelijk-pagina-brief.md](docs/zakelijk-pagina-brief.md) |
| Nieuwsbriefpagina voor Instagram-story (eetbuyt.nl/nieuwsbrief, inschrijvingen met source `instagram`) | `public/nieuwsbrief.html`, `public/js/nieuwsbrief.js` |
| Particuliere aanvraag (eetbuyt.nl/particulier, zelfde stijl en script als de nieuwsbriefpagina, naar `/api/request`) | `public/particulier.html`, `public/js/nieuwsbrief.js` |
| Nieuwsbrief-pop-up op de homepage (limoen knop: telefoon en tablet in de navigatiebalk, web aan de linkerrand; vlucht alleen na de intro; weg na inschrijven) | `public/js/popup.js`, blok `.nbtab`/`.nbpop` in `style.css` en `mobiel.css` |
| BIMI (mailbeeldmerk) | [docs/bimi-instellen.md](docs/bimi-instellen.md) |
| Supabase-opzet en migraties | [supabase/README.md](supabase/README.md) |
| Privacy en verwerkingsregister (niet in git) | `intern/verwerkingsregister.xlsx` |

## Onderzoek en bronnen (buiten de repo)
Map `C:\Users\hrski\OneDrive\Documenten\Zakelijk\Onderzoek\`:
- `Buyt-Bronnenoverzicht-Ganzencijfers.pdf`: welke cijfers hard/citeerbaar zijn (22 sept 2026). Lees dit voordat je een ganzencijfer op de site of social zet.
- `minor eindverslag.docx`: Hanze-minorproject "Eet de oplossing" (juni 2026). Conclusie: de vraag is er (lokale pilot: 150 kopers, vanaf €20/kg), de drempels zijn onbekendheid, bereidingskennis en regelgeving. Bruikbaar als inspiratie (bereidingskaart, verwerkte producten), niet letterlijk overnemen. Opmerking uit de bijlage: rosé serveren alleen bij betrouwbare herkomst.
- `FBE Ganzenonderzoek 138.pdf` en `Factsheet-Schade-door-ganzen-in-landelijk-gebied-Dierenbescherming-feb-24.pdf`: onderliggende bronnen.

## Bijhouden
- **SEO (besluit eigenaar, 7 dec 2026):** houd bij elke tekst- of paginawijziging rekening met SEO (title, meta description, koppen, alt-teksten, interne links, sitemap). Hulpmiddel: de globale skill `/seo` (claude-seo); die weigert localhost, dus een volledige audit kan pas op de live site.
- Verandert er iets aan de feiten, prijzen, planning of werkwijze, werk dan PRODUCT.md, dit bestand of het juiste document in `docs/` bij, zodat de volgende chat het weet.
- Afgeronde taken afvinken in [docs/openstaande-taken.md](docs/openstaande-taken.md).
