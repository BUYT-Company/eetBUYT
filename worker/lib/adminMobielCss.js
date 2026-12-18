// Beheer als app op telefoon en tablet (tot 899px): hangt achter adminCss.js, dus alles hier wint. Het beheer op
// de laptop verandert niet door dit bestand. Beweging tussen schermen: zie ook adminJs.js (push en pop).
export default `
.only-m, .todo__icon, .chart--phone { display: none; }
@media (max-width: 599px) {
  .chart { display: none; }
  .chart--phone { display: block; }
  .chart--phone .chart__label { font-size: 12px; }
}

@media (max-width: 899px) {
  :root {
    --page: #F1F5F2;
    --bar: 52px;
    --safe-t: env(safe-area-inset-top, 0px);
    --safe-b: env(safe-area-inset-bottom, 0px);
    --gut: 16px;
    --slide: cubic-bezier(.32, .72, 0, 1);
  }
  html { -webkit-tap-highlight-color: transparent; background: var(--page); scroll-padding: calc(var(--safe-t) + var(--bar) + 12px) 0 calc(var(--safe-b) + 90px); }
  body { --bottom: calc(60px + var(--safe-b)); background: var(--page); font-size: 16px; } /* --bottom: hoogte van de tabbalk of de actiebalk */
  .app, .auth { min-height: 100dvh; }
  a, button, summary, select, label { touch-action: manipulation; }
  .btn, .tabbar, .tabs, .filters, .period, .todo, .quick, .top, summary, .check-btn, .step button { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .only-m { display: revert; }
  .back { display: none; }

  /* Balk bovenaan: op een hoofdscherm pas als de grote titel uit beeld schuift, op een vervolgscherm altijd met terug */
  .top { position: fixed; inset: 0 0 auto 0; z-index: 30; display: grid; grid-template-columns: 52px minmax(0, 1fr) 52px; align-items: center; height: calc(var(--safe-t) + var(--bar)); padding: var(--safe-t) max(4px, env(safe-area-inset-right, 0px)) 0 max(4px, env(safe-area-inset-left, 0px)); background: var(--page); border-bottom: 1px solid transparent; view-transition-name: top; }
  .top__title { grid-column: 2; text-align: center; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0; transform: translateY(6px); transition: opacity .18s ease-out, transform .18s ease-out; }
  .top__back { grid-column: 1; grid-row: 1; display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; color: var(--green); }
  .top__back:active { background: var(--green-50); }
  .top__back svg { width: 26px; height: 26px; transform: rotate(180deg); }
  .top--root { visibility: hidden; }
  .is-scrolled .top { visibility: visible; border-bottom-color: var(--line); }
  .is-scrolled .top__title { opacity: 1; transform: none; }
  .loadbar { position: fixed; z-index: 70; inset: var(--safe-t) 0 auto 0; height: 3px; background: var(--green); transform: scaleX(0); transform-origin: left; opacity: 0; pointer-events: none; }
  .is-loading .loadbar { opacity: 1; transform: scaleX(.9); transition: transform 6s cubic-bezier(.1, .8, .2, 1), opacity .15s linear .2s; }

  .main { padding: calc(var(--safe-t) + 20px) max(var(--gut), env(safe-area-inset-right, 0px)) calc(var(--bottom) + 28px) max(var(--gut), env(safe-area-inset-left, 0px)); max-width: 720px; margin-inline: auto; }
  .has-back .main { padding-top: calc(var(--safe-t) + var(--bar) + 4px); }
  h1 { font-size: 1.75rem; font-weight: 600; letter-spacing: -.025em; }
  h2 { font-size: 1.125rem; font-weight: 600; }
  .page-head { margin-bottom: 16px; }
  .page-head h1 .badge { vertical-align: middle; letter-spacing: 0; }
  .page-head p, .hello p { font-size: .9375rem; }
  .hello { display: grid; grid-template-columns: 1fr auto; align-items: center; margin-bottom: 20px; }
  .hello h1, .hello p { grid-column: 1; }
  .hello__logo { grid-column: 2; grid-row: 1 / span 2; width: 56px; height: auto; }

  /* Tabbalk */
  .tabbar { height: var(--bottom); padding: 0 env(safe-area-inset-right, 0px) var(--safe-b) env(safe-area-inset-left, 0px); z-index: 30; view-transition-name: tabbar; }
  .tabbar a { align-content: center; gap: 3px; min-height: 0; padding: 0; font-size: .6875rem; }
  .tabbar svg { width: 24px; height: 24px; transition: transform .16s ease-out; }
  .tabbar a[aria-current="page"] { font-weight: 700; }
  .tabbar a[aria-current="page"] svg { fill: #CDE6D9; }
  .tabbar a:active svg { transform: scale(.86); }
  .tabbar .count { top: 5px; min-width: 18px; padding: 0 5px; font-size: .6875rem; line-height: 18px; box-shadow: 0 0 0 2px #fff; }
  .has-dock .tabbar { display: none; }

  /* Actiebalk onderaan: de hoofdactie onder de duim */
  .dock { position: fixed; inset: auto 0 0 0; z-index: 30; display: flex; flex-wrap: nowrap; gap: 8px; padding: 10px max(var(--gut), env(safe-area-inset-right, 0px)) calc(10px + var(--safe-b)) max(var(--gut), env(safe-area-inset-left, 0px)); background: #fff; border-top: 1px solid var(--line); view-transition-name: dock; }
  body.has-dock { --bottom: calc(71px + var(--safe-b)); }
  .dock > form, .dock .btn--primary { flex: 1; width: 100%; }
  .dock .btn { min-height: 50px; padding-inline: 14px; white-space: nowrap; }
  .dock .btn--primary { font-size: 1rem; }
  /* twee knoppen in de dock (Direct bezorgd + volgende stap): de tweede krijgt de ruimte, de eerste past zich aan zijn tekst aan */
  .dock > form:not(:last-child) { flex: 0 0 auto; width: auto; }
  .dock > form:not(:last-child) ~ form .btn--primary, .dock > form:not(:last-child) .btn { padding-inline: 12px; font-size: .94rem; }
  .dock > form { min-width: 0; }
  .page-head > .btn--primary { position: fixed; z-index: 25; right: max(var(--gut), env(safe-area-inset-right, 0px)); bottom: calc(var(--bottom) + 14px); min-height: 52px; padding: 0 20px 0 16px; box-shadow: 0 2px 4px rgba(18, 51, 38, .12), 0 10px 24px rgba(18, 51, 38, .2); }
  .page-head > .btn--primary .only-m { display: grid; }
  .page-head > .btn--primary svg { width: 22px; height: 22px; stroke-width: 2.2; }
  .has-fab .main { padding-bottom: calc(var(--bottom) + 92px); }

  /* Alles wat je aantikt reageert meteen */
  .btn { min-height: 48px; transition: transform .12s ease-out, background-color .12s ease-out; }
  .btn:active { transform: scale(.97); background: var(--wash); }
  .btn--primary:active { background: var(--lime-600); }
  .btn--sm { min-height: 44px; padding-inline: 16px; font-size: .9375rem; }
  .linklike { min-height: 44px; padding-inline: 4px; }
  .todo a:active, .table tbody tr:has(.row-link:active), .quick a:active, details.more summary:active { background: var(--green-50); }
  .check-btn { width: 48px; height: 48px; }
  button.check-btn:active { background: var(--green); border-color: var(--green); color: #fff; transform: scale(.92); }

  /* Kaarten: wit op een zachte ondergrond, zonder rand */
  .card { border: 0; }
  .card__pad { padding: 18px var(--gut); }
  .card__pad--head { padding-bottom: 4px; }
  .card h2 { margin-bottom: 12px; }
  .empty { padding: 40px 24px; }
  .todo { overflow: hidden; border-radius: 0 0 var(--radius) var(--radius); }
  .todo:first-child { border-radius: var(--radius); }
  .todo a { min-height: 56px; padding: 12px var(--gut); }
  .todo a > span:not(.count) { flex: 1; }
  .todo .count { flex: none; }
  .todo__icon { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 10px; background: var(--green-50); color: var(--green); }
  .todo .todo__icon svg { width: 21px; height: 21px; color: inherit; }
  .todo__empty { padding: 8px var(--gut) 18px; }
  .page-head--section { margin: 28px 0 12px; }
  .dl { gap: 10px 16px; }
  .dl dd a { display: inline-block; padding-block: 10px; margin-block: -10px; }
  .note { padding-inline: 2px; }

  /* Tabbladen blijven onder de balk staan; filters schuiven opzij in plaats van over meer regels */
  .tabs { position: sticky; top: calc(var(--safe-t) + var(--bar)); z-index: 20; margin: 0 calc(-1 * var(--gut)) 14px; padding-inline: 8px; background: var(--page); overscroll-behavior-x: contain; }
  .tabs a { min-height: 48px; padding-inline: 12px; margin-bottom: 0; }
  .tabs a[aria-current="page"] { font-weight: 600; }
  .page-head__tools { flex: 1 0 100%; }
  .page-head__tools .btn { flex: 1 1 0; white-space: nowrap; padding-inline: 10px; justify-content: center; text-align: center; min-height: 44px; }
  .filters { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; margin: 0 calc(-1 * var(--gut)) 14px; padding-inline: var(--gut); }
  .filters::-webkit-scrollbar { display: none; }
  .filters a { flex: none; align-items: center; min-height: 44px; padding: 0 15px; background: #fff; }
  .filters a:active, .filters a[aria-current="true"] { background: var(--green-50); }
  .period { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; width: 100%; padding: 3px; border: 0; background: #E2E9E4; }
  .period a { display: grid; place-items: center; min-height: 44px; padding: 0 8px; text-align: center; }
  .period a[aria-current="page"] { background: #fff; color: var(--green); font-weight: 600; box-shadow: 0 1px 3px rgba(18, 51, 38, .16); }
  .page-head .period, .chartbox__head .period { flex: 1 0 100%; }

  /* Zoeken: het veld is genoeg, de zoektoets zit op het toetsenbord */
  .toolbar[role="search"] { position: relative; margin-bottom: 6px; }
  .toolbar[role="search"] .input { max-width: none; border: 0; padding-left: 44px; background: #E2E9E4 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%234D6456' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='6.5'/%3E%3Cpath d='m16 16 4 4'/%3E%3C/svg%3E") 12px 50% / 22px no-repeat; }
  .toolbar[role="search"] .input::placeholder { color: var(--muted); opacity: 1; }
  .toolbar[role="search"] .btn { position: absolute; width: 1px; height: 1px; min-height: 0; padding: 0; overflow: hidden; clip-path: inset(50%); }

  /* Lijsten: de hele rij opent de bestelling of klant */
  .table-wrap { overflow: hidden; }
  .table tr { position: relative; padding: 14px var(--gut); gap: 3px 12px; transition: background-color .12s ease-out; }
  .table .row-link::after { content: ""; position: absolute; inset: 0; }
  .table .row-link { color: var(--ink); font-size: 1.0625rem; }
  .table td.c-empty { display: none; }
  .table td.c-act { position: relative; z-index: 1; margin-top: 10px; }
  .table td.c-act:not(:has(form)) { display: none; }
  .row-actions .btn { background: var(--green-50); border-color: transparent; color: var(--green-700); font-weight: 600; }
  .table td.c-status { display: flex; flex-wrap: wrap; gap: 6px; width: auto; align-items: flex-start; }
  .table td.c-status::before { display: none; }
  .c-status .badge + .badge, .stop__top .badge + .badge { margin-left: 0; }
  .table--orders tr { grid-template-areas: "cust total" "nr nr" "del del" "stat stat" "act act"; }
  .table--orders td.c-nr { grid-area: nr; color: var(--muted); font-size: .875rem; }
  .table--orders td.c-nr .row-link { color: inherit; font: inherit; }
  .table--orders td.c-nr .cell-sub { display: inline; font-size: inherit; }
  .table--orders td.c-nr .cell-sub::before { content: " · "; }
  .table--orders td.c-cust { grid-area: cust; font-weight: 600; font-size: 1.0625rem; line-height: 1.3; }
  .table--orders td.c-cust .cell-sub { font-weight: 400; font-size: .9375rem; color: var(--ink); margin-top: 2px; }
  .table--orders td.c-del { grid-area: del; font-size: .9375rem; }
  .table--orders td.c-total { grid-area: total; font-weight: 600; white-space: nowrap; }
  .table--orders td.c-status { grid-area: stat; justify-self: start; margin-top: 8px; }
  .table--orders td.c-act { grid-area: act; }
  .table--orders td.c-total::before, .table--mini td.c-total::before { display: none; }
  .table--mini td.c-status { grid-column: 1 / -1; grid-row: auto; justify-self: start; margin-top: 4px; }
  .table--mini td.c-total { grid-column: 2; grid-row: 1; width: auto; font-weight: 600; }
  .table--metrics tr { display: flex; flex-wrap: wrap; gap: 2px 14px; }
  .table--metrics td { width: auto; font-size: .9375rem; }
  .table--metrics td.c-main { flex: 0 0 100%; font-weight: 600; font-size: 1rem; }
  .pager a { display: inline-flex; align-items: center; min-height: 44px; }

  /* Cijfers naast elkaar in plaats van drie schermvullende blokken */
  .kpis { grid-template-columns: 1fr 1fr; }
  .kpi { padding: 16px var(--gut); }
  .kpi + .kpi { border-top: 1px solid var(--line); border-left: 0; }
  .kpi:first-child { grid-column: 1 / -1; }
  .kpi + .kpi + .kpi { border-left: 1px solid var(--line); }
  .kpi:nth-child(2):last-child { border-top: 0; border-left: 1px solid var(--line); } /* twee cijfers naast elkaar */
  .kpi__value { font-size: 1.5rem; font-weight: 600; margin: 2px 0 4px; }
  .kpi:first-child .kpi__value { font-size: 2rem; }
  .kpi:first-child:nth-last-child(2) { grid-column: auto; }
  .kpi:first-child:nth-last-child(2) .kpi__value { font-size: 1.5rem; }
  .delta { display: block; line-height: 1.35; }

  /* Bestelling en klant: bellen, route en mailen in één tik */
  .quick { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; margin-bottom: 16px; }
  .quick a { display: grid; justify-items: center; align-content: center; gap: 4px; min-height: 68px; border-radius: var(--radius); background: #fff; color: var(--green); text-decoration: none; font-size: .875rem; font-weight: 600; transition: background-color .12s ease-out; }
  .quick svg { width: 24px; height: 24px; }
  .total { font-size: 1.0625rem; }
  details.more { border: 0; border-radius: var(--radius); background: #fff; }
  details.more summary { min-height: 52px; padding: 0 var(--gut); border-radius: inherit; }
  details.more .more__body { padding: 4px var(--gut) var(--gut); }
  .card .actions .btn--sm { flex: 1 1 auto; }
  .stack > .btn--start { justify-self: stretch; }

  .req .req__head h2 { font-size: 1.1875rem; }
  .req .actions { display: grid; grid-template-columns: 1fr 1fr; }
  .req .actions .btn { width: 100%; padding-inline: 8px; }
  .req .actions > .btn--primary { grid-column: 1 / -1; min-height: 50px; font-size: 1rem; }
  .req .req__head { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; }
  .req__head > div { display: contents; }
  .req__head p { grid-column: 1 / -1; grid-row: 2; }
  .req .actions > form:last-of-type:nth-of-type(odd) { grid-column: 1 / -1; }
  .req .actions > a.btn { grid-column: 1 / -1; }
  .req__head p a { display: inline-block; padding-block: 8px; margin-block: -8px; }

  /* Bezorging: adres en telefoon zijn knoppen */
  .day__head { padding: 16px var(--gut); }
  .card .day__head h2 { margin-bottom: 2px; }
  .slot__head { padding: 16px var(--gut) 6px; }
  .slot__head .btn { white-space: nowrap; }
  .stops { padding: 0 var(--gut) 8px; }
  .stop { padding: 14px 0; }
  .stop__top .row-link { font-weight: 600; font-size: 1.0625rem; color: var(--ink); text-decoration: none; padding-block: 10px; margin-block: -10px; }
  .stop__line .sep { display: none; }
  .stop__line a { display: flex; align-items: center; min-height: 44px; margin-top: 6px; padding: 8px 14px; border-radius: 12px; background: var(--green-50); color: var(--green-700); text-decoration: none; font-weight: 500; line-height: 1.3; }
  .stop__line a:active { background: #D3E9DD; }
  .stop__line a[href^="tel:"] { font-variant-numeric: tabular-nums; }
  .stop__line.muted { margin-top: 8px; }
  .share, .share form, .share form .btn { width: 100%; }
  .share { justify-items: stretch; }
  .share__list form, .share__list form .linklike { width: auto; }
  .share__list li { align-items: center; }
  .shared { padding: calc(var(--safe-t) + 20px) var(--gut) calc(var(--safe-b) + 40px); }
  .shared .slot { background: #fff; border: 0; border-radius: var(--radius); }

  /* Formulieren */
  label { font-size: .9375rem; }
  .input, select, textarea { min-height: 50px; font-size: 16px; min-width: 0; }
  input[type="date"], input[type="time"] { -webkit-appearance: none; appearance: none; }
  input[type="date"]::-webkit-date-and-time-value, input[type="time"]::-webkit-date-and-time-value { text-align: left; }
  select { -webkit-appearance: none; appearance: none; padding-right: 40px; background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%234D6456' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m7 10 5 5 5-5'/%3E%3C/svg%3E") right 12px center / 20px no-repeat; }
  .input.otp { font-size: 1.5rem; }
  .check { align-items: flex-start; min-height: 44px; padding-block: 10px; }
  .check input { margin-top: 0; }
  /* Adressuggesties: grote, aanraakbare regels; scrollen in de lijst schuift de pagina niet mee en tikken geeft meteen kleur */
  .suggest { max-height: 40dvh; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
  .suggest li { min-height: 52px; padding-inline: 14px; touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .suggest li:active { background: var(--green-50); color: var(--green); }
  .check input { width: 24px; height: 24px; margin: 0; flex: none; }
  .form-grid--pair, .form-grid--3 { grid-template-columns: 1fr 1fr; gap: 12px; }
  .form-grid--3 > .field:first-child { grid-column: 1 / -1; }
  .step { display: grid; grid-template-columns: 50px 1fr 50px; border: 1px solid var(--line-strong); border-radius: 12px; background: #fff; overflow: hidden; }
  .step:focus-within { outline: 2px solid var(--green); border-color: var(--green); }
  .step .input, .step .input:focus { border: 0; border-radius: 0; outline: 0; text-align: center; font-weight: 600; font-size: 1.125rem; padding-inline: 4px; -moz-appearance: textfield; appearance: textfield; }
  .step .input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .step button { border: 0; background: none; display: grid; place-items: center; color: var(--green); }
  .step button:active { background: var(--green-50); }
  .step button::before { content: ""; width: 18px; height: 18px; background: linear-gradient(currentColor, currentColor) 50% / 18px 2px no-repeat; }
  .step button[data-d="1"]::before { background: linear-gradient(currentColor, currentColor) 50% / 18px 2px no-repeat, linear-gradient(currentColor, currentColor) 50% / 2px 18px no-repeat; }

  /* Gelukt-melding als toast boven de balk; een fout blijft gewoon op de pagina staan */
  .flash { border-radius: 14px; }
  .flash:not(.flash--err) { position: fixed; z-index: 50; left: var(--gut); right: var(--gut); bottom: calc(var(--bottom) + 12px); margin: 0 auto; max-width: 480px; padding: 14px 18px; background: var(--ink); color: #fff; box-shadow: 0 10px 28px rgba(18, 51, 38, .28); animation: toast-in .32s var(--slide); transition: opacity .2s ease-out, transform .2s ease-out; }
  .flash.is-gone { opacity: 0; transform: translateY(8px); pointer-events: none; }
  .has-fab .flash:not(.flash--err) { bottom: calc(var(--bottom) + 78px); }

  /* Factuur scannen: grote knoppen onder de duim, onder elkaar */
  .scan__pick, .scan__go { flex: 1 1 100%; min-height: 52px; justify-content: center; }
  .scanres__img { max-height: 38dvh; }

  .auth { padding: calc(var(--safe-t) + 24px) 20px calc(var(--safe-b) + 24px); }
  .auth .btn { min-height: 52px; }

  /* Beweging: filters en tabs reageren bij het indrukken, de zwevende knop blijft staan tussen schermen */
  .filters a, .tabs a { transition: background-color .12s var(--ease-out), color .12s var(--ease-out), border-color .12s var(--ease-out), transform .12s var(--ease-out); }
  .filters a:active { transform: scale(.96); background: var(--green-50); }
  .tabs a:active { background: var(--green-50); }
  .tabbar a { transition: color .15s var(--ease-out); }
  .tabbar svg { transition: transform .16s var(--ease-out), fill .15s var(--ease-out); }
  .page-head > .btn--primary[data-fab] { view-transition-name: fab; }
}

@keyframes toast-in { from { opacity: 0; transform: translateY(16px); } }
@keyframes from-right { from { transform: translateX(100%); } }
@keyframes from-left { from { transform: translateX(-28%); } }
@keyframes to-left { to { transform: translateX(-28%); } }
@keyframes to-right { to { transform: translateX(100%); } }

/* Van scherm naar scherm zoals in een app: dieper schuift van rechts in, terug schuift weg; de balken blijven staan */
@media (max-width: 899px) and (prefers-reduced-motion: no-preference) {
  @view-transition { navigation: auto; }
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: .16s; }
  ::view-transition-group(top), ::view-transition-group(tabbar), ::view-transition-group(dock) { z-index: 5; }
  html:active-view-transition-type(push)::view-transition-old(root) { animation: to-left .34s cubic-bezier(.32, .72, 0, 1) both; mix-blend-mode: normal; }
  html:active-view-transition-type(push)::view-transition-new(root) { animation: from-right .34s cubic-bezier(.32, .72, 0, 1) both; mix-blend-mode: normal; }
  html:active-view-transition-type(pop)::view-transition-old(root) { animation: to-right .3s cubic-bezier(.32, .72, 0, 1) both; mix-blend-mode: normal; z-index: 2; }
  html:active-view-transition-type(pop)::view-transition-new(root) { animation: from-left .3s cubic-bezier(.32, .72, 0, 1) both; mix-blend-mode: normal; }
}
@media (prefers-reduced-motion: reduce) { .flash { animation: none !important; } }
`;
