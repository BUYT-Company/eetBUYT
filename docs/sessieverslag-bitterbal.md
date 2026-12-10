# Sessieverslag herbouw ganzenbitterbal (bijgewerkt 7 dec 2026, contactblok en bronnen)

Startpunt voor een nieuwe chat. Feiten en merk staan in `CLAUDE.md` en `PRODUCT.md`, open punten in `docs/openstaande-taken.md`; hier staan de werkafspraken en ontwerpbesluiten.

## Waar we staan
- Worktree `.claude/worktrees/bitterbal`, branch `bitterbal-herbouw`. **Niets gecommit, niets live.** Niet in de hoofdmap werken.
- De site is omgebouwd naar één product (ganzenbitterbal, alleen zakelijk). Bronnen: `C:\Users\hrski\OneDrive\Documenten\Zakelijk\BUYT\Website herbouwen\` (PDF websiteronde, `Legal\` voorwaarden 24-11-2026, `Herovideo\`).
- De eigenaar loopt de **homepage** blok voor blok na. Klaar t/m de FAQ; contactblok en bronnen zijn aangepast maar nog niet door de eigenaar nagekeken. Daarna de andere pagina's.
- Preview: server `buyt-bitterbal`, http://localhost:8125/

## Werkafspraken (besluit eigenaar)
- **Gebruik bij elke ontwerpkeuze de skill `/impeccable`**, zonder dat erom gevraagd wordt: visueel sterker, geen "AI slop". Merk en eerdere keuzes gaan voor. Controleer desktop, tablet en mobiel. Soms vraagt de eigenaar daarnaast `/ui-ux-pro-max`.
- SEO meenemen bij elke tekst- of paginawijziging (`/seo`; weigert localhost).
- Code netjes, simpel en georganiseerd (plugin ponytail).
- Nooit committen of pushen zonder duidelijk ja.
- Cache-versie ophogen bij elke wijziging in CSS of JS, in alle HTML-pagina's (nu `style.css?v=20270127`, `mobiel.css?v=4`, `main.js?v=20270103`). Anders ziet de eigenaar de oude versie.

## Ontwerpbesluiten
**Vorm**
- **Radiussen hangen samen:** buitenradius = binnenradius + tussenruimte. Bestelformulier (besluit eigenaar, 7 dec): kaart 18px, velden 8px. Geldt voor alle knoppen en kaders, ook bij hover (niets mag scheef uitsteken).
- Afstanden tussen secties overal gelijk; koppen, kaarten en kolommen strak uitlijnen.

**Kleur**
- Koraalknoppen houden fel koraal, met **wijnrode** tekst `#3A0B05` (alleen voor knoptekst). Bij hover limoen met donkergroene tekst.
- Op limoen altijd donkergroene tekst, nooit room.
- Open/dicht-knoppen en gekozen opties: limoen, niet rood.

**Tekst**
- Geen losse labeltjes boven koppen, op geen enkele pagina.
- Bakstappen op `bitterbal.html`: zelfde scrollroute als de gans op de homepage, maar met een rollende geschetste bitterbal (`assets/sky/bitterbal.svg`, in code getekend).
- Teamblok "Liever direct praten?" staat op `verhaal.html` (vóór "Wild op de borrelplank?"), niet meer op de bitterbalpagina. Impactblok "Elke gans verdient een plek op tafel" staat op `hidden` tot de ganzenteller aan de verkoop hangt.
- Hero van `bitterbal.html`: eigen foto van drie bitterballen op bord (`assets/hero-bitterbal-*.jpg`), gekleurd naar de foto bij "Onze ganzenbitterbal".
- Het partnerblok (met het formulier "Wil jij de volgende zijn?", `#samenwerken`) staat op `verhaal.html` na "Wie is BUYT?".
- "wilde gans." en "BUYT-bitterballen"; "Een ragout met diepe smaak van wilde gans, in een krokant jasje."
- Keuzekaarten: koppen uitgelijnd, niet in hoofdletters.
- Blokkop "Bestellen"; de knoppen heten "Doos aanvragen" (sinds 9 dec 2026, eerder "Doos bestellen") en linken naar `#bestelformulier` (niet naar de stappen `#bestellen`).

**Pijlen en knoppen**
- Pijlen in ronde knoppen delen één stijl (`.arrow`). In tekstknoppen blijft de gewone `&rarr;`.
- Nieuwsbriefknop groeit bij hover met evenredige witruimte; bij succes een vinkje-animatie (`js/vink.js`).

**Illustraties en beweging**
- Speels mag. Wolken en ganzen wisselen bij het scrollen af tussen links en rechts, in verhouding tot het blok, niet half buiten het vlak, wolken weinig overlappend.
- Gebruik de gans die de eigenaar mooi vindt (`gans-b`, tekenstijl Murre), niet `gans-e`. Op desktop in het groene blok de V-formatie; op mobiel en tablet de enkele gans, iets kleiner.
- Bestelstappen: stippel-vliegroute die meetekent met scrollen, met een klapwiekende gans die stilstaat bij stap 1 en 4. Eigenaar: "helemaal top".
- Herovideo gecomprimeerd, **geen** donkere sluier.
- Alles respecteert `prefers-reduced-motion` en werkt zonder JS.

**Bestelblok**
- Groen vlak, links een menukaart "Borrelkaart" die de bedrijfsnaam meetypt, met polderrand en stempel "Daar word je wild van!". Rechts het formulier met plus/min voor dozen (1 doos = 54) en een eigen keuzelijst "Type zaak".
- De eerdere versie met pizzadozen is vervangen (kopie in de tijdelijke map van de oude chat, kan weg zijn).

- "Verstuur aanvraag" is zo breed als zijn tekst (op telefoon volle breedte) en heeft bij succes dezelfde vink-animatie als de nieuwsbriefknop.

- Geen vaste knop "Doos aanvragen" meer onderin op telefoon (besluit eigenaar, 7 dec 2026); bestellen kan via de knoppen op de pagina en het menu.

**Telefoon (besluit eigenaar, 8 dec 2026; `css/mobiel.css`)**
- Zijmarge 20px, 56px tussen blokken, koppen links, hoofdknoppen over de volle breedte. Foto's en kleurvlakken van rand tot rand.
- Homepage: hero met alleen kop en knoppen, het 330.000-verhaal eronder; product vóór de nieuwsbrief (limoen, na het bestelformulier); formulier vóór de borrelkaart.
- Ons verhaal: regels in plaats van kaarten, partnertekst onder de foto, stappen als veegrij, videoblok verborgen tot er een video is.
- Cookiemelding: beide keuzes even zwaar.
- Skill `mobile-native` toegepast: hover alleen bij een muis (`@media (hover: hover) and (pointer: fine)`), invoervelden minstens 16px, veilige randen via `env()`. Verversen door omlaag te trekken blijft bewust werken.

**FAQ**
- Rustig, inhoud voorop. Koppen en vragen klappen uit en in met een rolanimatie; + draait naar een limoen −. "Bestellen" staat standaard open.

- Eén kaart: groene kopkolom links, vragen op wit. Zakelijk en rustig, want het is belangrijke informatie. Een spreekballon met gans is afgewezen.

**Contactblok en bronnen**
- Links kop, mail, telefoon, WhatsApp en een gans; rechts het formulier in een zandkleurige kaart. "Verstuur" blijft donker, zodat "Doos aanvragen" de enige koraalknop is.
- Bronnen blijven rustig, met een dunne lijn erboven.

## Nog open
- Bevestigen: "6 stuks" op de menukaart is een voorbeeldportie, geen vaststaand feit.
- Ingrediëntenblok staat niet meer op de pagina (alleen nog de pdf-link; de pdf bestaat nog niet). Voorlopige lijst voor in de pdf: ganzenborst, water, bouillon, **tarwe**bloem, margarine, gekarameliseerde ui, maïszetmeel, methylcellulose, gelatine, verse peterselie, salie, jeneverbes, nootmuskaat, zwarte peper, zout, Vikingzout en gerookt Maldon-zeezout.
- Homepage: blok "BUYT in het nieuws" (`#in-het-nieuws`, tussen Waarom gans en de bestelstappen) staat er met drie voorbeeldkaarten (volle breedte, radius 12px, nieuwste kaart groot, geïnspireerd op justdiggit.org/news-media; werkt met elk aantal kaarten; zonder "Bekijk alle": er is nog geen overzichtspagina). Eerste externe artikel komt vrijdag 11 dec 2026: link, medium, datum, kop en foto invullen. Het blok staat nu op `hidden` (7 dec 2026): voorbeelden weghalen en dan pas `hidden` weghalen.
- Definitieve ingrediënten en allergenen, echte productfoto (nu een shot uit de video), levertijd TringTring, prijs tegenover artikel 4.5 van de voorwaarden.
- Onduidelijke PDF-notities: "Zet dit" (p.14) en "geschiedenispagina" (p.5). Privacytekst nalopen.
- Kop `bitterbal.html` is nu "De wildbitterbal, op jouw kaart." (keuze eigenaar).
- Niet getest: echt verzenden van de formulieren (Turnstile), `_redirects`, Safari en echte iPhone.
- 7 dec 2026: de ingrediëntenlinks gaan nu naar `public/ingredientenlijst.html` ("onderweg"). Zodra de echte lijst er is: die op deze pagina zetten (wettelijk nodig vóór verkoop).
- 7 dec 2026 (eigenaar): proefdoos langsbrengen geldt in de Randstad (formuliertekst en FAQ op de homepage). Levering blijft volgens de site in Amsterdam.
- 7 dec 2026: telefoons (rechtop, max 600px) krijgen `assets/hero-video-mobiel.{webm,mp4}` (0,85 / 1,3 MB). Ingrediëntenlijst komt 8 dec; verkoop start pas week van 14 dec.
