// Stijl van het beheer (zie docs/ontwerp-beheerportaal.md §5): wit, rustig en ruim, Poldergroen als
// hoofdkleur, Lentelimoen alleen voor de ene hoofdactie per scherm, DM Sans overal. Wordt door de
// Worker uitgeleverd op /admin/admin.css (geen inline stijl, zodat de Content-Security-Policy strikt kan zijn).
export default `
@font-face { font-family: "DM Sans"; src: url("/assets/fonts/dm-sans-latin.woff2") format("woff2"); font-weight: 100 1000; font-style: normal; font-display: swap; }

:root {
  --green: #007F4F;
  --green-700: #066441;
  --green-50: #EAF4EE;
  --lime: #D8ED36;
  --lime-600: #C8DE22;
  --coral: #FF6652;
  --ink: #123326;
  --muted: #4D6456;
  --line: #E3E8E4;
  --line-strong: #C7D0CA;
  --wash: #F6F8F6;
  --danger: #B3261E;
  --radius: 16px;
  --side-w: 236px;
  --font: "DM Sans", system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: #fff; color: var(--ink); font: 400 15px/1.5 var(--font); }
a { color: var(--green); text-underline-offset: 3px; }
@media (hover: hover) and (pointer: fine) { a:hover { color: var(--green-700); } }
h1, h2, h3 { margin: 0; font-weight: 500; letter-spacing: -.015em; line-height: 1.2; text-wrap: balance; }
h1 { font-size: 1.625rem; }
h2 { font-size: 1.0625rem; }
p { margin: 0; text-wrap: pretty; }
small, .muted { color: var(--muted); }
:focus-visible { outline: 2px solid var(--green); outline-offset: 2px; border-radius: 6px; }
::selection { background: var(--lime); color: var(--ink); }
.skip { position: absolute; left: -9999px; top: 8px; background: var(--ink); color: #fff; padding: 8px 14px; border-radius: 999px; z-index: 100; }
.skip:focus { left: 8px; }
.tnum { font-variant-numeric: tabular-nums; }
.sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

/* Indeling: vaste balk links op laptop, tabbalk onderaan op telefoon */
.app { min-height: 100vh; }
.side { position: fixed; inset: 0 auto 0 0; width: var(--side-w); display: none; flex-direction: column; padding: 22px 14px 18px; border-right: 1px solid var(--line); background: #fff; }
.brand { display: flex; align-items: center; gap: 12px; padding: 0 10px 22px; text-decoration: none; color: var(--ink); font-weight: 600; letter-spacing: -.02em; font-size: 1.05rem; }
.brand img { width: 52px; height: auto; display: block; flex: none; }
.brand small { font-weight: 400; letter-spacing: 0; }
.nav { display: grid; gap: 2px; }
.nav a { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 12px; color: var(--muted); text-decoration: none; font-weight: 500; }
@media (hover: hover) and (pointer: fine) { .nav a:hover { background: var(--wash); color: var(--ink); } }
.nav a[aria-current="page"] { background: var(--green-50); color: var(--green); }
.nav svg { width: 20px; height: 20px; flex: none; }
.count { margin-left: auto; min-width: 22px; padding: 1px 7px; border-radius: 999px; background: var(--coral); color: var(--ink); font-size: .75rem; font-weight: 700; text-align: center; }
.side__foot { margin-top: auto; padding: 14px 10px 0; border-top: 1px solid var(--line); display: grid; gap: 8px; font-size: .875rem; }
.side__foot .who { font-weight: 500; }
.linklike { appearance: none; background: none; border: 0; padding: 0; font: inherit; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; text-align: left; }
@media (hover: hover) and (pointer: fine) { .linklike:hover { color: var(--ink); } }

.top { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--line); position: sticky; top: 0; background: #fff; z-index: 20; }
.top .brand { padding: 0; }
.top .brand img { width: 42px; }
.tabbar { position: fixed; inset: auto 0 0 0; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; background: #fff; border-top: 1px solid var(--line); z-index: 20; padding-bottom: env(safe-area-inset-bottom); }
.tabbar a { display: grid; justify-items: center; gap: 2px; padding: 8px 4px 9px; min-height: 56px; color: var(--muted); text-decoration: none; font-size: .75rem; font-weight: 500; position: relative; }
.tabbar a[aria-current="page"] { color: var(--green); }
.tabbar svg { width: 22px; height: 22px; }
.tabbar .count { position: absolute; top: 4px; left: calc(50% + 6px); margin: 0; }

.main { padding: 22px 16px 96px; max-width: 1180px; }
.page-head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px 24px; margin-bottom: 22px; }
.page-head p { color: var(--muted); margin-top: 4px; }
.back { display: inline-flex; margin-bottom: 14px; color: var(--muted); font-size: .875rem; text-decoration: none; }
@media (hover: hover) and (pointer: fine) { .back:hover { color: var(--ink); } }

@media (min-width: 900px) {
  .side { display: flex; }
  .top, .tabbar { display: none; }
  /* Maximaal 1180px breed en gecentreerd in de ruimte rechts van het menu (procenten in een marge verwijzen naar de breedte van de pagina). */
  .main { margin-left: calc(var(--side-w) + max(0px, (100% - var(--side-w) - 1180px) / 2)); padding: 40px clamp(28px, 4vw, 56px) 80px; }
}

/* Knoppen: één limoenknop per scherm, de rest rustig */
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 20px; border-radius: 999px; border: 1px solid var(--line-strong); background: #fff; color: var(--ink); font: 500 .9375rem/1 var(--font); text-decoration: none; cursor: pointer; transition: background-color .18s ease, border-color .18s ease, transform .18s ease; }
@media (hover: hover) and (pointer: fine) { .btn:hover { background: var(--wash); border-color: var(--ink); color: var(--ink); } }
.btn:active { transform: translateY(1px); }
.btn--primary { background: var(--lime); border-color: var(--lime); font-weight: 600; }
@media (hover: hover) and (pointer: fine) { .btn--primary:hover { background: var(--lime-600); border-color: var(--lime-600); } }
.btn--sm { min-height: 36px; padding: 0 14px; font-size: .875rem; }
.btn--block { width: 100%; }
.btn[disabled], .btn[aria-disabled="true"] { opacity: .45; cursor: not-allowed; pointer-events: none; }
.btn--danger { color: var(--danger); border-color: #E7C4C1; }
@media (hover: hover) and (pointer: fine) { .btn--danger:hover { background: #FDF3F2; border-color: var(--danger); color: var(--danger); } }

/* Formulieren */
label { display: block; font-weight: 500; font-size: .875rem; margin-bottom: 6px; }
.input, select, textarea { width: 100%; min-height: 44px; padding: 10px 14px; border: 1px solid var(--line-strong); border-radius: 12px; background: #fff; color: var(--ink); font: inherit; }
textarea { min-height: 88px; resize: vertical; }
@media (hover: hover) and (pointer: fine) { .input:hover, select:hover, textarea:hover { border-color: var(--muted); } }
.input:focus, select:focus, textarea:focus { outline: 2px solid var(--green); outline-offset: 0; border-color: var(--green); }
.field { display: grid; gap: 0; }
.hint { color: var(--muted); font-size: .8125rem; margin-top: 6px; }
.error { color: var(--danger); font-size: .875rem; font-weight: 500; }
.check { display: flex; gap: 10px; align-items: flex-start; font-weight: 400; margin: 0; }
.check input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--green); }
/* Soort klant: zakelijk of particulier. De velden die alleen bij een bedrijf horen verdwijnen zonder JavaScript (:has). */
.seg { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; margin: 0; min-width: 0; border: 1px solid var(--line-strong); border-radius: 14px; background: #fff; }
.seg label { position: relative; margin: 0; font-weight: 600; }
.seg input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.seg span { display: grid; place-items: center; min-height: 44px; border-radius: 10px; color: var(--muted); transition: background-color .15s ease, color .15s ease, transform .1s ease; }
.seg { position: relative; }
.seg::before { content: ""; position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc(50% - 6px); border-radius: 10px; background: var(--green); transition: transform .24s var(--ease-in-out); }
.seg:has(label:last-of-type input:checked)::before { transform: translateX(calc(100% + 4px)); }
.seg label { z-index: 1; }
.seg input:checked + span { color: #fff; }
.seg input:active + span { transform: scale(.98); }
.seg input:focus-visible + span { outline: 2px solid var(--green); outline-offset: 2px; }
.cform:has(input[name="customer_type"][value="particulier"]:checked) [data-biz], .cform:not(:has(input[name="customer_type"][value="particulier"]:checked)) [data-priv] { display: none; }
@media (prefers-reduced-motion: reduce) { .seg span, .seg::before { transition: none; } .seg input:active + span { transform: none; } }
.paylink { text-overflow: ellipsis; }
.btn[hidden] { display: none; }

/* Kaarten en lijsten */
.card { border: 1px solid var(--line); border-radius: var(--radius); background: #fff; }
.card__pad { padding: 20px 22px; }
.card + .card { margin-top: 16px; }
.grid-2 > .card + .card, .stack > .card + .card { margin-top: 0; }
.card h2 { margin-bottom: 14px; }
.stack { display: grid; gap: 16px; }
.dl { display: grid; grid-template-columns: minmax(96px, auto) 1fr; gap: 8px 18px; margin: 0; }
.dl dt { color: var(--muted); }
.dl dd { margin: 0; overflow-wrap: anywhere; }

/* Statuslabels: kleur is nooit het enige signaal, de tekst staat er altijd bij */
.badge { display: inline-flex; align-items: center; gap: 7px; padding: 3px 11px 3px 9px; border-radius: 999px; background: var(--wash); border: 1px solid var(--line); font-size: .8125rem; font-weight: 500; white-space: nowrap; }
.badge::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--line-strong); }
.badge--nieuw::before { background: var(--coral); }
.badge--klaargemaakt::before { background: #8A9A90; }
.badge--onderweg::before { background: var(--lime); box-shadow: 0 0 0 1px #A9BC10; }
.badge--bezorgd::before { background: var(--green); }
.badge--geannuleerd { color: var(--muted); text-decoration: line-through; }
.badge--geannuleerd::before { background: var(--line-strong); }
.badge--pay-betaald::before { background: var(--green); }
.badge--pay-open::before { background: var(--lime); box-shadow: 0 0 0 1px #A9BC10; }
.badge--pay-mislukt { border-color: var(--coral); }
.badge--pay-mislukt::before { background: var(--coral); }
.badge--pay-geen { color: var(--muted); }
.c-status .badge + .badge, .stop__top .badge + .badge, .page-head h1 .badge + .badge { margin-left: 6px; }
.filters { display: flex; flex-wrap: wrap; gap: 8px; margin: -6px 0 16px; }
.filters a { display: inline-flex; padding: 5px 12px; border: 1px solid var(--line); border-radius: 999px; color: var(--muted); text-decoration: none; font-size: .875rem; font-weight: 500; }
@media (hover: hover) and (pointer: fine) { .filters a:hover { color: var(--ink); } }
.filters a[aria-current="true"] { color: var(--green); border-color: var(--green); background: var(--wash); }

/* Tabbladen */
.tabs { display: flex; gap: 4px; overflow-x: auto; border-bottom: 1px solid var(--line); margin-bottom: 18px; scrollbar-width: none; }
.tabs::-webkit-scrollbar { display: none; }
.tabs a { display: inline-flex; align-items: center; gap: 7px; padding: 10px 14px; color: var(--muted); text-decoration: none; font-weight: 500; white-space: nowrap; border-bottom: 2px solid transparent; margin-bottom: -1px; }
@media (hover: hover) and (pointer: fine) { .tabs a:hover { color: var(--ink); } }
.tabs a[aria-current="page"] { color: var(--green); border-bottom-color: var(--green); }
.tabs .n { color: var(--muted); font-weight: 400; font-size: .8125rem; }

.toolbar { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
.toolbar .input { flex: 1 1 240px; max-width: 420px; }

/* Tabel op laptop, kaarten op telefoon */
.table { width: 100%; border-collapse: collapse; }
.table th { text-align: left; font-weight: 500; font-size: .8125rem; color: var(--muted); padding: 12px 16px; border-bottom: 1px solid var(--line); background: #fff; }
.table td { padding: 14px 16px; border-bottom: 1px solid var(--line); vertical-align: middle; }
.table tr:last-child td { border-bottom: 0; }
@media (hover: hover) and (pointer: fine) { .table tbody tr:hover td { background: var(--wash); } }
.table a.row-link { font-weight: 600; text-decoration: none; }
.table a.row-link[href^="/admin/orders/"] { white-space: nowrap; }
.table .num { text-align: right; }
.cell-sub { display: block; color: var(--muted); font-size: .8125rem; }
.row-actions { display: flex; justify-content: flex-end; }
.table-wrap { overflow: hidden; }
@media (max-width: 899px) {
  .table, .table tbody, .table tr, .table td { display: block; width: 100%; }
  .table thead { position: absolute; left: -9999px; }
  .table tr { padding: 14px 16px; border-bottom: 1px solid var(--line); display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; }
  .table tr:last-child { border-bottom: 0; }
  .table td { padding: 0; border: 0; }
  .table td[data-label]::before { content: attr(data-label) " "; color: var(--muted); font-size: .8125rem; }
  .table td.c-main { grid-column: 1 / 2; }
  .table td.c-status { grid-column: 2 / 3; grid-row: 1; justify-self: end; }
  .table td.c-wide { grid-column: 1 / -1; }
  .table td.c-act { grid-column: 1 / -1; margin-top: 8px; }
  .table td.num { text-align: left; }
  .row-actions { justify-content: stretch; }
  .row-actions form, .row-actions .btn { width: 100%; }
}

/* Kleine hulpklassen (geen inline stijl: dat laat de Content-Security-Policy niet toe) */
.card__pad--head { padding-bottom: 6px; }
.page-head--section { margin-top: 34px; margin-bottom: 14px; }
.grid-2--gap { margin-top: 16px; }
.stack--note { margin-bottom: 20px; }
.btn--start { justify-self: start; }
.note--tight { margin: -8px 0 18px; }
.card--narrow { max-width: 640px; }
.field--section { margin-bottom: 22px; }
.toolbar--flat { margin: 0; }
.toolbar--flat .input { flex: 1 1 200px; }
.key--gap { margin: 8px 0 18px; }

/* Home */
.hello { margin-bottom: 26px; }
.hello p { color: var(--muted); margin-top: 4px; }
.todo { list-style: none; margin: 0; padding: 0; }
.todo li + li { border-top: 1px solid var(--line); }
.todo a { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 15px 22px; color: var(--ink); text-decoration: none; }
@media (hover: hover) and (pointer: fine) { .todo a:hover { background: var(--wash); } }
.todo svg { width: 18px; height: 18px; color: var(--muted); flex: none; }
.todo strong { font-weight: 600; }
.todo__empty { padding: 18px 22px; color: var(--muted); }
.period { display: inline-flex; padding: 3px; border: 1px solid var(--line); border-radius: 999px; background: #fff; }
.period a { padding: 6px 14px; border-radius: 999px; color: var(--muted); text-decoration: none; font-weight: 500; font-size: .875rem; }
@media (hover: hover) and (pointer: fine) { .period a:hover { color: var(--ink); } }
.period a[aria-current="page"] { background: var(--green); color: #fff; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.kpi { padding: 20px 22px; }
.kpi + .kpi { border-top: 1px solid var(--line); }
@media (min-width: 700px) { .kpi + .kpi { border-top: 0; border-left: 1px solid var(--line); } }
.kpi__label { color: var(--muted); font-size: .875rem; }
.kpi__value { font-size: 1.75rem; font-weight: 500; letter-spacing: -.02em; margin: 4px 0 6px; font-variant-numeric: tabular-nums; color: var(--green); }
.delta { font-size: .8125rem; font-weight: 500; font-variant-numeric: tabular-nums; }
.delta--up { color: var(--green-700); }
.delta--down { color: var(--danger); }
.delta--flat, .delta--none { color: var(--muted); font-weight: 400; }
.grid-2 { display: grid; gap: 16px; align-items: start; }
@media (min-width: 900px) { .grid-2 { grid-template-columns: 1fr 1fr; } }
.rank { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.rank li { display: grid; gap: 6px; }
.rank__row { display: flex; justify-content: space-between; gap: 12px; }
.bar { appearance: none; -webkit-appearance: none; display: block; width: 100%; height: 6px; border: 0; border-radius: 999px; overflow: hidden; background: var(--green-50); color: var(--green); }
.bar::-webkit-progress-bar { background: var(--green-50); border-radius: 999px; }
.bar::-webkit-progress-value { background: var(--green); border-radius: 999px; }
.bar::-moz-progress-bar { background: var(--green); border-radius: 999px; }
.bar--split { height: 10px; margin: 12px 0 10px; background: var(--lime); }
.bar--split::-webkit-progress-bar { background: var(--lime); }
.dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 8px; }
.dot--new { background: var(--green); }
.dot--ret { background: var(--lime); box-shadow: 0 0 0 1px #A9BC10; }
.legend { display: flex; flex-wrap: wrap; gap: 8px 22px; font-size: .875rem; }
.note { color: var(--muted); font-size: .8125rem; margin-top: 12px; }

/* Bezorging */
.day { margin-bottom: 18px; overflow: hidden; }
.day__head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px 24px; padding: 18px 22px; border-bottom: 1px solid var(--line); }
.day__head h2 { margin: 0 0 2px; font-size: 1.125rem; }
.day__head h2::first-letter { text-transform: uppercase; }
.slot { padding: 0 0 6px; }
.slot + .slot { border-top: 1px solid var(--line); }
.slot__head { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 16px 22px 8px; }
.slot__head h3 { margin: 0; font-size: 1rem; font-weight: 600; }
.stops { list-style: none; margin: 0; padding: 0 22px 8px; }
.stop { display: flex; gap: 14px; padding: 12px 0; border-top: 1px solid var(--line); }
.stop:first-child { border-top: 0; }
.stop__main { min-width: 0; flex: 1; }
.stop__top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.stop__line { overflow-wrap: anywhere; }
.stop__line a { color: var(--ink); text-decoration-color: var(--line-strong); }
@media (hover: hover) and (pointer: fine) { .stop__line a:hover { color: var(--green); } }
.stop__note { margin-top: 6px; padding: 8px 12px; border-radius: 10px; background: var(--wash); }
.stop--done .stop__main { opacity: .6; }
.check-btn { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; border: 1.5px solid var(--line-strong); background: #fff; color: var(--line-strong); cursor: pointer; padding: 0; transition: background-color .18s ease, border-color .18s ease, color .18s ease; }
@media (hover: hover) and (pointer: fine) { .check-btn:hover { border-color: var(--green); color: var(--green); background: var(--green-50); } }
.check-btn svg { width: 22px; height: 22px; }
.check-btn--done { background: var(--green); border-color: var(--green); color: #fff; cursor: default; }
.share { display: grid; gap: 8px; justify-items: end; }
.share__list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: .8125rem; color: var(--muted); }
.share__list li { display: flex; gap: 12px; justify-content: flex-end; align-items: baseline; flex-wrap: wrap; }
.shared { max-width: 640px; margin: 0 auto; padding: 28px 18px 60px; }
.shared h1 { margin-bottom: 6px; }
@media (max-width: 899px) { .share { justify-items: start; } .share__list li { justify-content: flex-start; } }

/* Klanten, Berichten en Zakelijk */
.badge--c-new::before { background: var(--green); }
.badge--c-ret::before { background: var(--lime); box-shadow: 0 0 0 1px #A9BC10; }
.badge--r-nieuw::before { background: var(--coral); }
.badge--r-in_gesprek::before { background: #8A9A90; }
.badge--r-offerte_verstuurd::before { background: var(--lime); box-shadow: 0 0 0 1px #A9BC10; }
.badge--r-gewonnen::before, .badge--r-beantwoord::before { background: var(--green); }
.badge--r-verloren { color: var(--muted); }
.badge--r-verloren::before { background: var(--line-strong); }
.req__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 10px; }
.req__head h2 { margin: 0 0 2px; }
.req__body { white-space: pre-line; margin-bottom: 14px; overflow-wrap: anywhere; }
.btn--ghost { border-color: transparent; color: var(--muted); }
@media (hover: hover) and (pointer: fine) { .btn--ghost:hover { background: var(--wash); border-color: var(--line-strong); } }
.more-out { margin-top: 18px; }

/* Analytics */
.section-h { margin: 34px 0 14px; font-size: 1.0625rem; }
.section-h:first-of-type { margin-top: 8px; }
.map { height: 440px; border-radius: 12px; background: var(--wash); overflow: hidden; }
.map__msg { margin: 0; padding: 24px; color: var(--muted); }
.dot--lime { background: var(--lime); box-shadow: 0 0 0 1px #6F8200; }
.dot--coral { background: var(--coral); box-shadow: 0 0 0 1px #B73A2A; }
.key-circle { display: inline-block; width: 18px; height: 12px; border: 2px solid var(--green); border-radius: 50%; background: rgba(0, 127, 79, .3); margin-right: 8px; vertical-align: middle; }
@media (max-width: 899px) { .map { height: 340px; } }
.chartbox { margin: 0; }
.subhead { margin: 0 0 4px; font-size: .9375rem; font-weight: 600; }
.note--top { margin: 0 0 12px; }
.cities__sum { margin: 0 0 18px; }
.period--small a { padding: 4px 12px; font-size: .8125rem; }
.rank__zero .rank__row { color: var(--muted); }
.chartbox__head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 6px 18px; margin-bottom: 12px; }
.chartbox__head h2 { margin: 0; }
.chart { display: block; width: 100%; height: auto; max-height: 340px; }
.chart--compact .chart__label { font-size: 15px; }
.chart__prev { fill: none; stroke: #8FA297; stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; opacity: .85; }
.key-line { display: inline-block; width: 18px; height: 0; border-top: 2.5px solid #8FA297; margin-right: 8px; vertical-align: middle; }
.chart__bar { fill: var(--green); }
.chart__hit { fill: transparent; }
.chart__col { cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent; }
@media (hover: hover) and (pointer: fine) { .chart__col:hover .chart__bar { fill: var(--green-700); } }
.chart__col.is-active .chart__bar { fill: var(--green-700); }
.chart__col:focus-visible .chart__hit { stroke: var(--green); stroke-width: 2; }
.charttip { position: fixed; z-index: 60; pointer-events: none; min-width: 96px; padding: 8px 14px 10px; border-radius: 12px; background: var(--ink); color: #fff; text-align: center; box-shadow: 0 6px 18px rgba(18, 51, 38, .28); font-variant-numeric: tabular-nums; }
.charttip[hidden] { display: none; }
.charttip__date { font-size: .8125rem; opacity: .8; }
.charttip__value { font-size: 1.5rem; font-weight: 700; line-height: 1.2; }
.charttip__prev { margin-top: 2px; font-size: .75rem; opacity: .75; }
.chart__grid { stroke: var(--line); stroke-width: 1; }
.chart__axis { stroke: var(--line-strong); stroke-width: 1; }
.chart__label { fill: var(--muted); font: 400 11px var(--font); font-variant-numeric: tabular-nums; }
.steps { margin: 12px 0; padding-left: 1.2em; display: grid; gap: 8px; }
code { background: var(--wash); padding: 1px 6px; border-radius: 6px; font-size: .875em; }

/* Bestelling: detail */
.detail { display: grid; gap: 16px; align-items: start; }
.kpis + * { margin-top: 16px; } /* zelfde ruimte onder de cijferstrook als tussen de kaarten */
@media (min-width: 1000px) { .detail { grid-template-columns: minmax(0, 1fr) 340px; } }
.actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.lines { width: 100%; border-collapse: collapse; }
.lines td { padding: 11px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
.lines tr:last-child td { border-bottom: 0; }
.lines .r { text-align: right; white-space: nowrap; }
.total { display: flex; justify-content: space-between; gap: 12px; padding-top: 14px; margin-top: 4px; border-top: 1px solid var(--line-strong); font-weight: 600; }
details.more { border: 1px solid var(--line); border-radius: 12px; }
details.more summary { cursor: pointer; padding: 12px 16px; font-weight: 500; list-style: none; display: flex; justify-content: space-between; align-items: center; }
details.more summary::-webkit-details-marker { display: none; }
details.more summary::after { content: "+"; color: var(--muted); font-size: 1.2rem; line-height: 1; }
details.more[open] summary::after { content: "\\2212"; }
details.more .more__body { padding: 4px 16px 16px; display: grid; gap: 12px; }
.timeline { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
.timeline li { position: relative; padding: 0 0 18px 22px; }
.timeline li::before { content: ""; position: absolute; left: 4px; top: 8px; bottom: -2px; width: 1px; background: var(--line); }
.timeline li:last-child { padding-bottom: 0; }
.timeline li:last-child::before { display: none; }
.timeline li::after { content: ""; position: absolute; left: 0; top: 6px; width: 9px; height: 9px; border-radius: 50%; background: #fff; border: 2px solid var(--line-strong); }
.timeline li.t-status::after { border-color: var(--green); }
.timeline .when { color: var(--muted); font-size: .8125rem; display: block; }
.timeline .by { color: var(--muted); }
.timeline .tnote { margin-top: 2px; background: var(--wash); border-radius: 10px; padding: 8px 12px; }

.flash { padding: 12px 16px; border-radius: 12px; background: var(--green-50); color: var(--green-700); font-weight: 500; margin-bottom: 18px; }
.flash--err { background: #FDF3F2; color: var(--danger); }

.empty { padding: 44px 24px; text-align: center; color: var(--muted); }
.empty h2 { color: var(--ink); margin-bottom: 6px; }

.pager { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-top: 1px solid var(--line); color: var(--muted); font-size: .875rem; }

/* Inloggen: wit, rustig, één kolom */
.auth { min-height: 100vh; display: grid; place-items: center; padding: 32px 20px; }
.auth__box { width: 100%; max-width: 380px; }
.auth__logo { display: flex; align-items: center; gap: 12px; margin-bottom: 36px; text-decoration: none; color: var(--ink); font-weight: 600; font-size: 1.25rem; letter-spacing: -.02em; }
.auth__logo img { width: 44px; height: auto; }
.auth h1 { font-size: 1.75rem; margin-bottom: 8px; }
.auth__lead { color: var(--muted); margin-bottom: 26px; }
.auth form { display: grid; gap: 18px; }
.otp { font-size: 1.5rem; letter-spacing: .5em; text-align: center; font-variant-numeric: tabular-nums; padding-left: calc(14px + .5em); }
.auth__foot { margin-top: 26px; color: var(--muted); font-size: .8125rem; }
.qr { width: 200px; height: 200px; margin: 6px 0 18px; }
.key { font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; font-size: 1.05rem; letter-spacing: .06em; word-break: break-all; background: var(--wash); padding: 10px 12px; border-radius: 10px; display: block; }
pre.code { background: var(--wash); border-radius: 12px; padding: 12px 14px; font-size: .8125rem; overflow-x: auto; margin: 8px 0 0; }

/* Zakelijk: formulieren in kolommen en de factuurstand */
.form-grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); align-items: start; }
.form-grid--3 { grid-template-columns: repeat(auto-fit, minmax(min(160px, 100%), 1fr)); }
.stack > h2, .stack > .field + h2 { margin: 8px 0 -4px; }
.stack--top { margin-top: 14px; }
.card--apart { margin-top: 28px; }
.card + .card--apart { margin-top: 28px; }
.actions--top { margin-top: 18px; }
.dl--gap { margin-bottom: 14px; }
.hint--gap { margin: 0 0 14px; }
.stops--solo { padding-top: 4px; }
.req__head strong { color: var(--green); font-weight: 600; }
.badge--inv-te_factureren::before { background: var(--coral); }
.badge--inv-open::before { background: var(--lime); box-shadow: 0 0 0 1px #A9BC10; }
.badge--inv-te_laat { border-color: var(--coral); }
.badge--inv-te_laat::before { background: var(--danger); }
.badge--inv-betaald::before { background: var(--green); }
.badge--inv-nvt { color: var(--muted); }

/* Inkoopfactuur scannen en controleren */
.scan__form { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.scan__pick { position: relative; cursor: pointer; touch-action: manipulation; }
.scan__in { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 16px; }
.scan__pick:focus-within { outline: 2px solid var(--green); outline-offset: 2px; }
.suggest { margin: 6px 0 0; padding: 6px; list-style: none; background: #fff; border: 1px solid var(--line-strong); border-radius: 14px; max-height: 260px; overflow-y: auto; }
.suggest li { padding: 11px 12px; border-radius: 9px; cursor: pointer; min-height: 44px; display: flex; align-items: center; }
.suggest li[aria-selected="true"] { background: var(--wash); color: var(--green); }
@media (hover: hover) and (pointer: fine) { .suggest li:hover { background: var(--wash); } }
.cal { position: relative; display: block; }
/* Het eigen icoon ligt met witte achtergrond over de plek waar de browser zijn eigen icoon tekent, zodat dat nooit zichtbaar is, wat de browser ook doet. */
.cal .input.has-cal { padding-right: 56px; }
.cal__btn { position: absolute; top: 1px; right: 1px; width: 52px; height: calc(100% - 2px); min-height: 42px; border: 0; background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23007F4F' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='5' width='18' height='16' rx='3'/%3E%3Cpath d='M8 3v4M16 3v4M3 10h18'/%3E%3C/svg%3E") center / 22px no-repeat; cursor: pointer; border-radius: 0 11px 11px 0; }
.cal__btn:focus-visible, .cal__nav:focus-visible, .cal__day:focus-visible, .cal__link:focus-visible { outline: 2px solid var(--green); outline-offset: 2px; }
.cal__panel { position: absolute; z-index: 40; top: calc(100% + 6px); left: 0; width: 320px; padding: 10px; background: #fff; border: 1px solid var(--line-strong); border-radius: 18px; box-shadow: 0 12px 32px rgba(18, 51, 38, .16), 0 2px 6px rgba(18, 51, 38, .08); }
@keyframes cal-in { from { opacity: 0; transform: translateY(-4px) scale(.97); } to { opacity: 1; transform: none; } }
.cal__panel:not([hidden]) { transform-origin: top left; animation: cal-in 150ms cubic-bezier(.23, 1, .32, 1); }
.cal__day, .cal__nav, .cal__link { transition: background-color 120ms ease-out, transform 120ms ease-out; }
.cal__day:active { transform: scale(.94); }
@media (prefers-reduced-motion: reduce) { .cal__panel:not([hidden]) { animation: none; } .cal__day, .cal__nav, .cal__link { transition: none; } .cal__day:active { transform: none; } }
.cal__btn--time { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23007F4F' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='9'/%3E%3Cpath d='M12 7v5l3 2'/%3E%3C/svg%3E"); }
.cal__panel--time { width: 224px; }
.tp { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.tp__col { display: flex; flex-direction: column; gap: 2px; max-height: 228px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 2px; }
.tp__item { min-height: 38px; border: 0; border-radius: 10px; background: transparent; color: var(--ink); font: inherit; font-size: .9375rem; font-variant-numeric: tabular-nums; cursor: pointer; flex: none; transition: background-color 120ms ease-out, transform 120ms ease-out; }
.tp__item.is-sel { background: var(--green); color: #fff; font-weight: 600; }
.tp__item:active { transform: scale(.95); }
.tp__item:focus-visible { outline: 2px solid var(--green); outline-offset: -2px; }
@media (hover: hover) and (pointer: fine) { .tp__item:hover:not(.is-sel) { background-color: var(--wash); } }
@media (prefers-reduced-motion: reduce) { .tp__item { transition: none; } .tp__item:active { transform: none; } }
.cal__head { display: flex; align-items: center; justify-content: space-between; padding: 2px 2px 8px; }
.cal__title { font-size: 1rem; font-weight: 600; text-transform: capitalize; color: var(--ink); }
.cal__nav { width: 38px; height: 38px; border: 0; border-radius: 10px; background: transparent center / 20px no-repeat; cursor: pointer; }
.cal__nav--prev { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23123326' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M15 6l-6 6 6 6'/%3E%3C/svg%3E"); }
.cal__nav--next { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23123326' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M9 6l6 6-6 6'/%3E%3C/svg%3E"); }
.cal__grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
.cal__dow { text-align: center; font-size: .75rem; font-weight: 600; color: var(--muted); padding: 4px 0 6px; text-transform: lowercase; }
.cal__day { aspect-ratio: 1; min-height: 38px; border: 0; border-radius: 10px; background: transparent; color: var(--ink); font: inherit; font-size: .9375rem; font-variant-numeric: tabular-nums; cursor: pointer; }
.cal__day:disabled { color: var(--muted); opacity: .35; cursor: not-allowed; text-decoration: line-through; text-decoration-thickness: 1px; }
.cal__nav:disabled { opacity: .3; cursor: not-allowed; }
.cal__day.is-out { color: var(--muted); opacity: .55; }
.cal__day.is-today { box-shadow: inset 0 0 0 1.5px var(--green); font-weight: 600; }
.cal__day.is-sel { background: var(--green); color: #fff; opacity: 1; font-weight: 600; }
@media (hover: hover) and (pointer: fine) { .cal__day:hover:not(.is-sel), .cal__nav:hover { background-color: var(--wash); } .cal__link:hover { text-decoration: underline; } }
.cal__foot { display: flex; justify-content: space-between; padding: 8px 4px 2px; margin-top: 6px; border-top: 1px solid var(--line); }
.cal__link { border: 0; background: transparent; color: var(--green); font: inherit; font-size: .875rem; font-weight: 600; padding: 6px 8px; border-radius: 8px; cursor: pointer; }
.scan__form.is-js .scan__go { display: none; }
.scan__form.is-busy .scan__pick { opacity: .5; pointer-events: none; }
.scan__busy { flex-basis: 100%; margin: 0; }
@media (pointer: fine) { .scan__cam { display: none; } .scan__file { background: var(--lime); border-color: var(--lime); font-weight: 600; } }
.doubt { display: inline-block; margin: 0; padding: 1px 8px; border-radius: 999px; border: 1px solid #C9A227; background: #FFF6D6; color: var(--ink); font-size: .75rem; font-weight: 600; letter-spacing: 0; }
.field--doubt .input { border-color: #C9A227; background: #FFFBEA; }
.scanres__top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.scanres__top h2 { margin: 0; }
.scanres__warn { margin: 0 0 14px; }
.scanres__img { display: block; width: 100%; max-height: 300px; object-fit: contain; border: 1px solid var(--line-strong); border-radius: 12px; background: #fff; }

/* Facturen en voorraad (december 2026) */
.kpi__sub { color: var(--muted); font-size: .8125rem; }
.tnum.pos { color: var(--green); }
.fc-grid > .card { margin: 0; }
.fc-grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); margin-bottom: 8px; }
.fc header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.fc__big { font-size: 1.75rem; font-weight: 500; letter-spacing: -.02em; margin: 8px 0 2px; color: var(--green); }
.fc__hoog { background: #FDF3F2; color: var(--danger); } .fc__midden { background: #FFF6D6; color: var(--ink); } .fc__ok { background: #EAF5EE; color: var(--green); }
.spark { width: 100%; height: 36px; margin-top: 10px; fill: var(--green); }
.todo__static { display: flex; gap: 10px; align-items: center; padding: 14px 20px; line-height: 1.4; }
.kpi__value--low { color: var(--danger); }
.group { border: 1px solid var(--line, #dfd8c4); border-radius: 12px; padding: 12px 14px 14px; margin: 0; }
.group legend { padding: 0 6px; font-weight: 600; font-size: .875rem; }
.audit__list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.audit__item { padding: 10px 12px; border-radius: 10px; font-size: .9375rem; line-height: 1.4; }
.audit__item--block { background: #FDF3F2; color: var(--danger); }
.audit__item--warn { background: #FFF6D6; color: var(--ink); }
.audit__item--ok { background: #EAF5EE; color: var(--green); }
.btn[aria-disabled="true"] { opacity: .55; cursor: not-allowed; pointer-events: none; }
details.more--inline { margin-top: 14px; }
details.more--inline .more__body { padding: 0 16px 16px; }

/* Beweging (18 dec 2026): kort en rustig. Alleen transform en opacity, kleur bij hover. Het beheer gebruik je tientallen keren per dag,
   dus niets dat de blik vasthoudt: 120 tot 240 ms, ease-out voor binnenkomen en indrukken, ease-in-out voor wat over het scherm beweegt. */
:root { --ease-out: cubic-bezier(.23, 1, .32, 1); --ease-in-out: cubic-bezier(.77, 0, .175, 1); interpolate-size: allow-keywords; }
.btn { transition: background-color .15s var(--ease-out), border-color .15s var(--ease-out), color .15s var(--ease-out), opacity .15s var(--ease-out), transform .12s var(--ease-out); }
.btn:active { transform: scale(.97); }
.nav a, .filters a, .tabs a, .todo a, .table td, details.more summary { transition: background-color .15s var(--ease-out), color .15s var(--ease-out), border-color .15s var(--ease-out); }
.input, select, textarea { transition: border-color .15s var(--ease-out), background-color .15s var(--ease-out); }
/* Uitklappers (Concept verwijderen, Meer opties): zacht open en dicht waar de browser het kan, anders direct */
details.more::details-content { block-size: 0; overflow: clip; transition: block-size .2s var(--ease-out), content-visibility .2s allow-discrete; }
details.more[open]::details-content { block-size: auto; }
/* Melding na het opslaan: zacht van boven */
@keyframes flash-in { from { opacity: 0; transform: translateY(-6px); } }
@keyframes fade-in { from { opacity: 0; } }
.flash { animation: flash-in .24s var(--ease-out); }
/* Laadstreepje bovenaan, pas na 200 ms zichtbaar zodat een snelle pagina niet flitst */
.loadbar { position: fixed; z-index: 70; inset: 0 0 auto 0; height: 2px; background: var(--green); transform: scaleX(0); transform-origin: left; opacity: 0; pointer-events: none; transition: opacity .15s linear; }
.is-loading .loadbar { opacity: 1; transform: scaleX(.9); transition: transform 6s cubic-bezier(.1, .8, .2, 1), opacity .15s linear .2s; }
/* Van pagina naar pagina op de laptop: korte overgang; de zijbalk blijft staan, alleen de markering wisselt */
@media (prefers-reduced-motion: no-preference) {
  @view-transition { navigation: auto; }
  ::view-transition-group(root) { animation-duration: .14s; }
  .side { view-transition-name: side; }
}
/* Keuzelijst (select) in huisstijl, alleen met muis; de telefoon houdt de eigen wieltjes. Radius 16 om 4 + 12 = concentrisch met de items. */
.dd { position: relative; display: block; }
.dd__btn { display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left; cursor: pointer; padding-right: 12px; }
.dd__btn::after { content: ""; flex: none; width: 20px; height: 20px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%234D6456' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m7 10 5 5 5-5'/%3E%3C/svg%3E") center / 20px no-repeat; transition: transform .2s var(--ease-out); }
.dd__btn[aria-expanded="true"] { border-color: var(--green); }
.dd__btn[aria-expanded="true"]::after { transform: rotate(180deg); }
.dd__label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dd__label.is-empty { color: var(--muted); }
.dd__native { position: absolute; left: 0; right: 0; bottom: 0; height: 1px; opacity: 0; pointer-events: none; }
.dd__list { position: absolute; z-index: 40; top: calc(100% + 6px); left: 0; right: 0; margin: 0; padding: 4px; list-style: none; max-height: 280px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; background: #fff; border: 1px solid var(--line-strong); border-radius: 16px; box-shadow: 0 12px 32px rgba(18, 51, 38, .16), 0 2px 6px rgba(18, 51, 38, .08); transform-origin: top center; }
.dd__list:not([hidden]) { animation: dd-in .15s var(--ease-out); }
@keyframes dd-in { from { opacity: 0; transform: translateY(-4px) scale(.97); } }
.dd__opt { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; padding: 8px 12px; border-radius: 12px; font-size: .9375rem; cursor: pointer; }
.dd__opt.is-hl { background: var(--wash); }
.dd__opt.is-sel { color: var(--green); font-weight: 600; background: var(--green-50); }
.dd__opt.is-sel::after { content: ""; flex: none; width: 18px; height: 18px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23007F4F' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E") center / 18px no-repeat; }
@media (prefers-reduced-motion: reduce) { .dd__list:not([hidden]) { animation-name: fade-in; } .dd__btn::after { transition: none; } }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } .flash { animation-name: fade-in; } }
@media print { .side, .top, .tabbar { display: none; } .main { margin: 0; padding: 0; } }
`;
