// Home en Bestellingen van het beheer (ronde 1, zie docs/ontwerp-beheerportaal.md). Alle pagina's zijn
// gewone HTML van de Worker; wijzigingen gaan via formulieren (POST) met een CSRF-token. Statusregels
// staan in orderStatus.js, de wijziging zelf gebeurt in één databasestap (set_order_status).
import { select, rpc, update } from './supabase.js';
import { esc, layout, badge, moneyBadge, flash, ICON } from './adminUi.js';
import {
  paymentState, PAY_LABEL, eur, fmtDateTime, fmtDelivery, fmtDeliveryShort, orderTotal, delta, PERIODS, periodOr, TABS, tabOr,
  PAGE_SIZE, pageOr, cleanQuery, greeting, amsterdamToday, channelOf, isYmd, fmtLongDay, mapsUrl
} from './adminFormat.js';
import { invoiceState, dueDate, payBefore, boxesOf, boxesText, periodFigures, INVOICE_LABEL } from './b2b.js';
import {
  STATUS_LABEL, SOURCE_LABEL, nextStep, previousSteps, canCancel, canChange, isBackward, mailFor
} from './orderStatus.js';
import { csrfToken, checkPost } from './adminAuth.js';
import { docCards } from './adminDocUi.js';
import { PRODUCTS, NAME, productOfLine, orderSummary } from './products.js';
import { stockLevels, lowProducts, stockLimits } from './stock.js';
import { sendOrderConfirmation } from './resend.js';
import { orderOnTheWayEmail, orderDeliveredEmail, orderCancelledEmail } from './emailTemplates.js';

const LIST_COLUMNS = 'order_number,channel,customer_name,city,status,total_estimate_cents,total_final_cents,is_indicative,has_unpriced,delivery_date,delivery_window,created_at,mollie_status,is_sample,weekly,invoiced_on,invoice_paid_on,order_lines(qty)';

export const MESSAGES = {
  status: ['ok', 'Status bijgewerkt.'],
  route: ['ok', 'Route gestart.'],
  geen_route: ['err', 'Er zijn geen klaargemaakte bestellingen in dit tijdvak.'],
  ingetrokken: ['ok', 'De link is ingetrokken.'],
  aanvraag: ['ok', 'Aanvraag bijgewerkt.'],
  geen_tabel: ['err', 'Dit onderdeel werkt pas nadat de database is bijgewerkt (migratie 0007).'],
  bestelling: ['ok', 'Bestelling opgeslagen.'],
  bestelling_vast: ['ok', 'Bestelling opgeslagen en de vaste weekbestelling staat aan. Je ziet hem bij de klant.'],
  vast_mislukt: ['err', 'Bestelling opgeslagen, maar de vaste weekbestelling lukte niet. Stel hem in op de klantpagina.'],
  factuur: ['ok', 'Factuur bijgewerkt.'],
  factuur_leeg: ['err', 'Vul het factuurnummer en de factuurdatum in.'],
  klant: ['ok', 'Klant opgeslagen.'],
  vast: ['ok', 'Vaste bestelling opgeslagen. Bestellingen die binnen 7 dagen vallen staan klaar.'],
  vast_gestopt: ['ok', 'Vaste bestelling gestopt. Klaargezette weekbestellingen zijn geannuleerd.'],
  vast_adres: ['err', 'Vul eerst het bezorgadres van deze klant in.'],
  prijs: ['ok', 'Standaardprijs opgeslagen.'],
  prijs_fout: ['err', 'De prijs klopt niet. Schrijf hem bijvoorbeeld als 45,50.'],
  note: ['ok', 'Notitie opgeslagen.'],
  geen_wijziging: ['err', 'Die wijziging is niet mogelijk voor deze bestelling.'],
  reden: ['err', 'Vul een korte reden in om te annuleren.'],
  notitie_leeg: ['err', 'Schrijf eerst een notitie.'],
  offerte_gemaakt: ['ok', 'Offerte opgemaakt. Controleer hem en verstuur hem naar de klant.'],
  offerte_verstuurd: ['ok', 'Offerte verstuurd naar de klant.'],
  controle_blokkade: ['err', 'De factuur is nog niet in orde; los eerst de punten onder Ter controle op.'],
  offerte_akkoord_factuur: ['ok', 'Offerte op akkoord. De factuur staat klaar ter controle.'],
  aanvraag_gemaakt: ['ok', 'Aanvraag aangemaakt. Beoordeel hem hieronder.'],
  grens_opgeslagen: ['ok', 'Waarschuwingsgrens opgeslagen.'],
  offerte_akkoord: ['ok', 'Offerte staat op akkoord. Plan de bezorging in en maak de factuur op.'],
  factuur_gemaakt: ['ok', 'Factuur opgemaakt. Controleer hem en verstuur hem naar de klant.'],
  factuur_verstuurd: ['ok', 'Factuur verstuurd, met betaallink en QR-code.'],
  factuur_betaald: ['ok', 'Factuur staat op betaald; de voorraad is bijgewerkt en de klant krijgt een bevestiging.'],
  factuur_bestaat: ['err', 'Er is al een factuur voor deze bestelling.'],
  mail_mislukt: ['err', 'De mail kon niet worden verstuurd. Er is niets gewijzigd; probeer het opnieuw.'],
  geen_offerte_particulier: ['err', 'Een particuliere klant krijgt geen offerte, alleen een factuur.'],
  geen_prijs: ['err', 'Vul eerst de prijs per doos in via Wijzigen.'],
  voorraad_in: ['ok', 'Inkoop opgeslagen; de voorraad is bijgewerkt.'],
  voorraad_uit: ['ok', 'Afgeboekt; de voorraad is bijgewerkt.'],
  mislukt: ['err', 'Het opslaan is niet gelukt. Probeer het opnieuw.']
};

export const redirect = (path) => new Response(null, { status: 303, headers: { Location: path } });
const valid = (n) => /^\d{1,12}$/.test(String(n));

// Wat elke pagina nodig heeft: CSRF-token en de getallen in de navigatie.
export async function chrome(env, request) {
  const csrf = await csrfToken(request, env);
  const counts = { newOrders: 0, newBusiness: 0, newQuestions: 0, newPrivate: 0 };
  // Elke teller staat op zichzelf: faalt de ene, dan blijft de andere werken.
  const [orders, requests] = await Promise.allSettled([
    select(env, 'orders', 'select=order_number&channel=eq.zakelijk&status=eq.nieuw&limit=100'),
    select(env, 'business_requests', 'select=id,kind,type&type=in.(zakelijk,particulier)&status=eq.nieuw&limit=200')
  ]);
  if (orders.status === 'fulfilled') counts.newOrders = orders.value.length;
  if (requests.status === 'fulfilled') {
    const biz = requests.value.filter((q) => q.type === 'zakelijk');
    counts.newBusiness = biz.length;
    counts.newPrivate = requests.value.length - biz.length;
    // Een vraag is geen aanvraag; de wachtlijst telt bij de vragen.
    counts.newQuestions = biz.filter((q) => q.kind !== 'bestelling' && q.kind !== 'samenwerken').length;
  }
  return { csrf, counts };
}

export const csrfField = (csrf) => `<input type="hidden" name="_csrf" value="${esc(csrf)}">`;

// ---------------------------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------------------------
function deltaHtml(d) {
  return `<span class="delta delta--${d.dir}">${d.dir === 'up' ? '▲ ' : d.dir === 'down' ? '▼ ' : ''}${esc(d.text)}</span>`;
}

function kpiHtml(label, value, d) {
  return `<div class="kpi"><div class="kpi__label">${esc(label)}</div><div class="kpi__value">${value}</div>${deltaHtml(d)}</div>`;
}

const PERIOD_DAYS = { dag: 1, '7d': 7, '30d': 30 };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const todoItem = (href, html) => `<li><a href="${href}"><span>${html}</span>${ICON.chevron}</a></li>`;

export async function homePage(env, request, user, url) {
  const period = periodOr(url.searchParams.get('periode'));
  const { csrf, counts } = await chrome(env, request);
  const today = amsterdamToday();
  let orders = [];
  let followUps = [];
  let price = null;
  let toCheck = 0;
  let lowStock = [];
  let failed = false;
  try {
    let settings;
    [orders, followUps, settings] = await Promise.all([
      select(env, 'orders', `select=${LIST_COLUMNS}&channel=eq.zakelijk&order=created_at.desc&limit=5000`),
      select(env, 'customers', `select=id,company,next_action,next_action_date&next_action_date=lte.${today}&order=next_action_date.asc&limit=20`),
      select(env, 'settings', 'select=box_price_cents')
    ]);
    price = settings[0]?.box_price_cents ?? null;
  } catch (_) {
    failed = true;
  }
  // Facturen ter controle en lage voorraad: pas na migratie 0015 beschikbaar, de rest van de pagina werkt ook zonder.
  try {
    const [concepts, moves] = await Promise.all([select(env, 'invoices', 'select=id&status=eq.concept&limit=100'), select(env, 'stock_movements', 'select=product,boxes&limit=5000')]);
    toCheck = concepts.length;
    const levels = stockLevels(moves);
    lowStock = lowProducts(levels, await stockLimits(env)).map((k) => `${levels[k]} dozen ${NAME[k]}`);
  } catch (_) { /* migratie 0015 nog niet gedraaid */ }

  const day = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' }).format(new Date());
  let body = `<div class="hello"><h1>${esc(greeting())}, ${esc(user)}</h1><p>${esc(day)}</p><img class="hello__logo only-m" src="/assets/logo-still.svg" alt="" width="56" height="53"></div>`;

  if (failed) {
    body += flash('De cijfers konden niet worden opgehaald. Is de database bijgewerkt (migratie 0013)?', 'err');
  } else {
    // Te doen
    const items = [];
    const live = orders.filter((o) => o.status !== 'geannuleerd');
    const inState = (state) => orders.filter((o) => invoiceState(o, today) === state);
    const newRequests = counts.newBusiness - counts.newQuestions;
    if (newRequests) items.push(todoItem('/admin/business', `<strong>${plural(newRequests, 'nieuwe aanvraag', 'nieuwe aanvragen')}</strong> om te beoordelen`));
    if (counts.newQuestions) items.push(todoItem('/admin/business?soort=vraag', `<strong>${plural(counts.newQuestions, 'nieuwe vraag', 'nieuwe vragen')}</strong> om te beantwoorden`));
    if (toCheck) items.unshift(todoItem('/admin/facturen', `<strong>${plural(toCheck, 'factuur', 'facturen')}</strong> ter controle, daarna versturen`));
    if (lowStock.length) items.unshift(todoItem('/admin/voorraad', `<strong>Voorraad laag:</strong> ${esc(lowStock.join(' en '))}`));
    const late = inState('te_laat');
    if (late.length) items.push(todoItem('/admin/orders?tab=alle&amp;factuur=te_laat', `<strong>${plural(late.length, 'factuur', 'facturen')} te laat</strong> betaald`));
    const toInvoice = inState('te_factureren');
    if (toInvoice.length) items.push(todoItem('/admin/orders?tab=alle&amp;factuur=te_factureren', `<strong>${plural(toInvoice.length, 'bestelling', 'bestellingen')}</strong> nog te factureren`));
    const unplanned = live.filter((o) => o.status !== 'bezorgd' && !o.delivery_date);
    if (unplanned.length) items.push(todoItem('/admin/delivery', `<strong>${plural(unplanned.length, 'bestelling', 'bestellingen')}</strong> zonder bezorgdag`));
    for (const f of followUps) items.push(todoItem(`/admin/customers/${esc(f.id)}`, `<strong>${esc(f.company)}:</strong> ${esc(f.next_action || 'contact opnemen')}${f.next_action_date < today ? ` (sinds ${esc(fmtLongDay(f.next_action_date))})` : ''}`));
    const upcoming = live.filter((o) => o.status !== 'bezorgd' && o.delivery_date >= today).sort((a, b) => a.delivery_date.localeCompare(b.delivery_date));
    if (upcoming.length) {
      const first = upcoming.filter((o) => o.delivery_date === upcoming[0].delivery_date);
      items.push(todoItem('/admin/delivery', `Volgende bezorging: <strong>${esc(fmtLongDay(first[0].delivery_date))}</strong> · ${boxesText(first.reduce((n, o) => n + boxesOf(o), 0))}`));
    }
    if (price === null) items.push(todoItem('/admin/customers', 'Stel de <strong>standaardprijs per doos</strong> in'));
    body += `<section class="card" aria-labelledby="todo-h"><div class="card__pad card__pad--head"><h2 id="todo-h">Te doen</h2></div>${
      items.length ? `<ul class="todo">${items.join('')}</ul>` : '<p class="todo__empty">Niets te doen. Alles is verwerkt.</p>'
    }</section>`;

    // Cijfers
    const { current, previous } = periodFigures(orders, PERIOD_DAYS[period], today, (at) => amsterdamToday(new Date(at)));
    const tabs = Object.entries(PERIODS).map(([k, label]) => `<a href="/admin?periode=${k}"${k === period ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');
    const open = [...inState('open'), ...late].reduce((n, o) => n + o.total_estimate_cents, 0);
    body += `<div class="page-head page-head--section"><h2>Cijfers</h2><nav class="period" aria-label="Periode">${tabs}</nav></div>
<section class="card"><div class="kpis">
${kpiHtml('Omzet excl. btw', eur(current.cents), delta(current.cents, previous.cents, previous.orders))}
${kpiHtml('Dozen', String(current.boxes), delta(current.boxes, previous.boxes, previous.orders))}
${kpiHtml('Bestellingen', String(current.orders), delta(current.orders, previous.orders, previous.orders))}
</div></section>
<p class="note">Op besteldatum. Geannuleerde bestellingen en proefdozen tellen niet mee.${current.unpriced ? ' Bestellingen zonder prijs tellen als € 0.' : ''}${open ? ` Openstaand op facturen: ${esc(eur(open))}.` : ''}</p>`;
  }
  return layout('Home', body, { user, csrf, active: 'home', counts, fresh: true });
}

// ---------------------------------------------------------------------------------------------
// Bestellingenlijst
// ---------------------------------------------------------------------------------------------
function rowHtml(o, csrf, back, today) {
  const next = nextStep(o.status);
  const action = next
    ? `<form method="post" action="/admin/orders/${o.order_number}/status" data-once>${csrfField(csrf)}<input type="hidden" name="to" value="${next.to}"><input type="hidden" name="back" value="${esc(back)}"><button class="btn btn--sm" type="submit">${esc(next.label)}</button></form>`
    : '';
  const business = o.channel === 'zakelijk';
  return `<tr>
<td class="c-main c-nr"><a class="row-link" href="/admin/orders/${o.order_number}">BUYT-${o.order_number}</a><span class="cell-sub">${esc(fmtDateTime(o.created_at))}${o.weekly ? ' · vaste bestelling' : ''}</span></td>
<td class="c-status" data-label="">${badge(o.status)}${moneyBadge(o, today)}</td>
<td class="c-wide c-cust">${esc(o.customer_name)}<span class="cell-sub">${business ? `${boxesText(boxesOf(o))} · ` : ''}${esc(o.city)}</span></td>
<td class="c-wide c-del" data-label="Bezorging:">${esc(fmtDeliveryShort(o.delivery_date, o.delivery_window))}</td>
<td class="num tnum c-wide c-total" data-label="Totaal:">${esc(orderTotal(o))}</td>
<td class="c-act"><div class="row-actions">${action}</div></td>
</tr>`;
}

function tableHtml(rows, csrf, back) {
  const today = amsterdamToday();
  return `<div class="card table-wrap"><table class="table table--orders"><thead><tr><th scope="col">Bestelling</th><th scope="col">Status</th><th scope="col">Klant</th><th scope="col">Bezorging</th><th scope="col" class="num">Totaal</th><th scope="col"><span class="sr">Actie</span></th></tr></thead><tbody>${rows.map((o) => rowHtml(o, csrf, back, today)).join('')}</tbody></table></div>`;
}

const EMPTY = {
  nieuw: ['Geen nieuwe bestellingen', 'Keur je een aanvraag goed, dan staat de bestelling hier.'],
  klaargemaakt: ['Niets klaargemaakt', 'Bestellingen die klaarstaan, staan hier tot ze onderweg gaan.'],
  onderweg: ['Niets onderweg', 'Bestellingen die onderweg zijn, staan hier tot ze bezorgd zijn.'],
  bezorgd: ['Nog niets bezorgd', 'Bezorgde bestellingen komen hier te staan.'],
  alle: ['Geen bestellingen', 'Keur een aanvraag goed of maak een bestelling bij een klant.']
};

const searchForm = (csrf, q = '') => `<form class="toolbar" method="post" action="/admin/orders" role="search">${csrfField(csrf)}<label class="sr" for="q">Zoek een bestelling</label><input class="input" id="q" name="q" type="search" enterkeyhint="search" value="${esc(q)}" placeholder="Zoek op bedrijf, plaats of nummer" autocomplete="off" maxlength="60"><button class="btn" type="submit">Zoeken</button></form>`;

// Factuurfilters op de lijst; "open" en "te laat" verschillen alleen in de betaaltermijn.
const INVOICE_FILTERS = {
  te_factureren: () => '&invoiced_on=is.null&is_sample=is.false&status=neq.geannuleerd',
  open: (today) => `&invoiced_on=gte.${payBefore(today)}&invoice_paid_on=is.null`,
  te_laat: (today) => `&invoiced_on=lt.${payBefore(today)}&invoice_paid_on=is.null`
};

export async function ordersPage(env, request, user, url) {
  const msg = MESSAGES[url.searchParams.get('m')] || null;
  const channel = channelOf(url);
  const wanted = url.searchParams.get('factuur');
  const invoice = channel === 'zakelijk' && Object.prototype.hasOwnProperty.call(INVOICE_FILTERS, wanted) ? wanted : null;
  const tab = tabOr(url.searchParams.get('tab'));
  const page = pageOr(url.searchParams.get('pagina'));
  const { csrf, counts } = await chrome(env, request);
  const today = amsterdamToday();

  let rows = [];
  const tally = {};
  let failed = false;
  try {
    let q = `select=${LIST_COLUMNS}&channel=eq.${channel}&order=created_at.desc&limit=${PAGE_SIZE + 1}&offset=${(page - 1) * PAGE_SIZE}`;
    if (tab !== 'alle') q += `&status=eq.${tab}`;
    if (invoice) q += INVOICE_FILTERS[invoice](today);
    const [list, statuses] = await Promise.all([select(env, 'orders', q), select(env, 'orders', `select=status&channel=eq.${channel}&limit=5000`)]);
    rows = list;
    for (const s of statuses) tally[s.status] = (tally[s.status] || 0) + 1;
  } catch (_) {
    failed = true;
  }

  const hasNext = rows.length > PAGE_SIZE;
  rows = rows.slice(0, PAGE_SIZE);
  const total = Object.values(tally).reduce((a, b) => a + b, 0);
  const base = (channel === 'particulier' ? '&amp;kanaal=particulier' : '') + (invoice ? `&amp;factuur=${invoice}` : '');
  const filterHtml = channel === 'zakelijk'
    ? `<div class="filters" role="group" aria-label="Factuur">${Object.keys(INVOICE_FILTERS).map((k) => `<a href="/admin/orders?tab=alle${k === invoice ? '' : `&amp;factuur=${k}`}"${k === invoice ? ' aria-current="true"' : ''}>${esc(INVOICE_LABEL[k])}</a>`).join('')}</div>`
    : '';
  const tabsHtml = TABS.map((t) => {
    const n = t === 'alle' ? total : tally[t] || 0;
    return `<a href="/admin/orders?tab=${t}${base}"${t === tab ? ' aria-current="page"' : ''}>${esc(t === 'alle' ? 'Alle' : STATUS_LABEL[t])}<span class="n">${n}</span></a>`;
  }).join('');

  let body = `<div class="page-head"><div><h1>Bestellingen</h1>${channel === 'particulier' ? '<p>De oude particuliere bestellingen. <a href="/admin/orders">Terug naar zakelijk</a></p>' : ''}</div>${channel === 'zakelijk' ? `<a class="btn btn--primary" href="/admin/orders/new" data-fab><span class="only-m">${ICON.plus}</span>Nieuwe bestelling</a>` : ''}</div>`;
  if (msg) body += flash(msg[1], msg[0]);
  body += `${searchForm(csrf)}<nav class="tabs" aria-label="Status">${tabsHtml}</nav>${filterHtml}`;

  if (failed) {
    body += '<p class="card card__pad error" role="alert">Kon de bestellingen niet ophalen. Probeer het later opnieuw.</p>';
  } else if (!rows.length) {
    const [h, p] = invoice ? ['Niets in deze lijst', 'Er zijn geen bestellingen met deze factuurstand.'] : EMPTY[tab];
    body += `<div class="card empty"><h2>${esc(h)}</h2><p>${esc(p)}</p></div>`;
  } else {
    body += tableHtml(rows, csrf, tab);
    if (page > 1 || hasNext) {
      const prev = page > 1 ? `<a href="/admin/orders?tab=${tab}${base}&amp;pagina=${page - 1}">← Vorige</a>` : '<span></span>';
      const next = hasNext ? `<a href="/admin/orders?tab=${tab}${base}&amp;pagina=${page + 1}">Volgende →</a>` : '<span></span>';
      body += `<div class="pager">${prev}<span>Pagina ${page}</span>${next}</div>`;
    }
  }
  return layout('Bestellingen', body, { user, csrf, active: 'orders', counts, fresh: true });
}

// Zoeken gaat met een formulier (POST) zodat namen en e-mailadressen niet in het webadres terechtkomen.
export async function searchOrders(env, request, user, form) {
  const { csrf, counts } = await chrome(env, request);
  if (!(await checkPost(request, env, form))) return redirect('/admin/orders');
  const q = cleanQuery(form.get('q'));
  let rows = [];
  let failed = false;
  if (q) {
    try {
      const enc = encodeURIComponent(q);
      const number = /^(buyt-)?(\d{1,12})$/i.exec(q);
      const filters = ['customer_name', 'contact_name', 'email', 'city', 'phone', 'invoice_number'].map((col) => `${col}.ilike.*${enc}*`);
      if (number) filters.unshift(`order_number.eq.${number[2]}`);
      rows = await select(env, 'orders', `select=${LIST_COLUMNS}&or=(${filters.join(',')})&order=created_at.desc&limit=50`);
    } catch (_) {
      failed = true;
    }
  }
  let body = `<div class="page-head"><div><h1>Bestellingen</h1><p>${q ? `Zoekresultaten voor “${esc(q)}”` : 'Vul een zoekterm in.'} · <a href="/admin/orders">Alle bestellingen</a></p></div></div>${searchForm(csrf, q)}`;
  if (failed) body += '<p class="card card__pad error" role="alert">Zoeken is niet gelukt. Probeer het opnieuw.</p>';
  else if (!rows.length) body += '<div class="card empty"><h2>Niets gevonden</h2><p>Probeer een ander deel van de bedrijfsnaam, het factuurnummer of het bestelnummer.</p></div>';
  else body += tableHtml(rows, csrf, 'alle');
  return layout('Zoeken', body, { user, csrf, active: 'orders', counts });
}

// ---------------------------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------------------------
function timelineHtml(order, events) {
  const items = events.map((e) => {
    const by = `<span class="by">door ${esc(e.actor)} · ${esc(SOURCE_LABEL[e.source] || e.source)}</span>`;
    const when = `<span class="when">${esc(fmtDateTime(e.at))}</span>`;
    if (e.type === 'status') {
      const text = `${esc(STATUS_LABEL[e.from_status] || e.from_status)} → <strong>${esc(STATUS_LABEL[e.to_status] || e.to_status)}</strong>`;
      return `<li class="t-status">${when}<span>${text}</span> ${by}${e.note ? `<div class="tnote">${esc(e.note)}</div>` : ''}</li>`;
    }
    if (e.type === 'note') return `<li>${when}<span>Notitie</span> ${by}<div class="tnote">${esc(e.note)}</div></li>`;
    return `<li>${when}<span>${esc(e.note)}</span></li>`;
  });
  items.push(`<li class="t-status"><span class="when">${esc(fmtDateTime(order.created_at))}</span><span>Bestelling geplaatst</span></li>`);
  return `<ol class="timeline" reversed>${items.join('')}</ol>`;
}

export async function orderDetailPage(env, request, user, number, url) {
  const { csrf, counts } = await chrome(env, request);
  const back = ['/admin/orders', 'Alle bestellingen'];
  if (!valid(number)) return layout('Bestelling', `<div class="card empty"><h2>Bestelling niet gevonden</h2></div>`, { user, csrf, active: 'orders', counts, back, status: 404 });

  let o;
  let events = [];
  let customer = null;
  let quotes = [];
  let invoices = [];
  try {
    const rows = await select(env, 'orders', `select=*,order_lines(*)&order_number=eq.${number}`);
    o = rows[0];
    if (o) events = await select(env, 'order_events', `select=*&order_id=eq.${o.id}&order=at.desc,id.desc`);
    if (o?.customer_id) [customer] = await select(env, 'customers', `select=id,company,invoice_email,invoice_address,kvk,customer_type&id=eq.${o.customer_id}`);
    // Offertes en facturen horen bij migratie 0015; ontbreken ze nog, dan werkt de rest van de pagina gewoon.
    if (o?.channel === 'zakelijk') {
      quotes = await select(env, 'quotes', `select=id,number,status,snapshot&order_id=eq.${o.id}&order=created_at.desc`).catch(() => []);
      invoices = await select(env, 'invoices', `select=id,number,status,due_on,paid_at,total_cents&order_id=eq.${o.id}&order=created_at.desc`).catch(() => []);
    }
  } catch (_) {
    return layout('Bestelling', `<p class="card card__pad error" role="alert">Kon de bestelling niet ophalen. Probeer het later opnieuw.</p>`, { user, csrf, active: 'orders', counts, back, status: 500 });
  }
  if (!o) return layout('Bestelling', `<div class="card empty"><h2>Bestelling niet gevonden</h2><p>Deze bestelling bestaat niet (meer).</p></div>`, { user, csrf, active: 'orders', counts, back, status: 404 });

  const msgKey = url.searchParams.get('m');
  const msg = MESSAGES[msgKey] || null;
  const action = `/admin/orders/${o.order_number}`;
  const next = nextStep(o.status);
  const prevs = previousSteps(o.status);

  const primary = next
    ? `<form method="post" action="${action}/status" data-once>${csrfField(csrf)}<input type="hidden" name="to" value="${next.to}"><input type="hidden" name="back" value="detail"><button class="btn btn--primary" type="submit">${esc(next.label)}</button></form>`
    : '';
  // Zakelijk en al geleverd: in één klik naar Bezorgd, zonder tussenstappen. Zakelijke bestellingen krijgen nooit een statusmail.
  const direct = next && next.to !== 'bezorgd' && o.channel === 'zakelijk'
    ? `<form method="post" action="${action}/status" data-once>${csrfField(csrf)}<input type="hidden" name="to" value="bezorgd"><input type="hidden" name="back" value="detail"><button class="btn" type="submit">Direct bezorgd</button></form>`
    : '';

  const mailHint = (kind) => ({ onderweg: 'De klant krijgt een korte mail dat de bestelling onderweg is.', bezorgd: 'De klant krijgt een mail dat de bestelling bezorgd is.' }[kind] || '');
  const business = o.channel === 'zakelijk';
  const today = amsterdamToday();
  const nextMail = next && !business ? mailHint(mailFor(o.status, next.to)) : '';

  const more = [];
  if (prevs.length) {
    more.push(`<details class="more"><summary>Status terugzetten</summary><div class="more__body"><form method="post" action="${action}/status" data-once class="stack">${csrfField(csrf)}<input type="hidden" name="back" value="detail">
<div class="field"><label for="to">Terug naar</label><select id="to" name="to">${prevs.map((s) => `<option value="${s}">${esc(STATUS_LABEL[s])}</option>`).join('')}</select></div>
<div class="field"><label for="why">Reden (optioneel)</label><textarea id="why" name="note" maxlength="500" rows="2"></textarea></div>
<p class="hint">Er wordt geen mail gestuurd bij terugzetten.</p>
<button class="btn" type="submit">Terugzetten</button></form></div></details>`);
  }
  if (canCancel(o.status)) {
    more.push(`<details class="more"><summary>Bestelling annuleren</summary><div class="more__body"><form method="post" action="${action}/status" data-once class="stack">${csrfField(csrf)}<input type="hidden" name="to" value="geannuleerd"><input type="hidden" name="back" value="detail">
<div class="field"><label for="reason">Reden</label><textarea id="reason" name="note" maxlength="500" rows="2" required></textarea></div>
${business ? '' : '<label class="check"><input type="checkbox" name="mail"> Stuur de klant een mail dat de bestelling is geannuleerd</label>'}
<p class="hint">Een geannuleerde bestelling kan niet worden heropend.</p>
<button class="btn btn--danger" type="submit">Annuleren</button></form></div></details>`);
  }

  const lines = (o.order_lines || []).map((l) => `<tr><td><strong class="tnum">${l.qty}×</strong> ${esc(l.name)}${l.pack ? `<span class="cell-sub">${esc(l.pack)}</span>` : ''}</td><td class="r tnum">${esc(l.price_label)}</td></tr>`).join('');

  const main = business ? businessSections(o, customer, csrf, today, quotes, invoices) : `
<section class="card card__pad"><h2>Producten</h2><table class="lines"><tbody>${lines || '<tr><td>Geen regels gevonden</td><td></td></tr>'}</tbody></table>
<div class="total"><span>Totaal</span><span class="tnum">${esc(orderTotal(o))}</span></div>
<dl class="dl dl--pay"><dt>Betaling</dt><dd>${esc(PAY_LABEL[paymentState(o)])}${o.paid_at ? ` op ${esc(fmtDateTime(o.paid_at))}` : ''}${o.mollie_payment_id ? `<span class="cell-sub">Mollie-betaling ${esc(o.mollie_payment_id)}</span>` : ''}${o.reminder_sent_at ? `<span class="cell-sub">Herinnering verstuurd op ${esc(fmtDateTime(o.reminder_sent_at))}</span>` : ''}</dd></dl>${o.has_unpriced ? '<p class="note">Sommige producten worden op gewicht berekend; het definitieve bedrag volgt na het wegen.</p>' : ''}</section>
<section class="card card__pad"><h2>Klant</h2><dl class="dl">
<dt>Naam</dt><dd>${esc(o.customer_name)}</dd>
<dt>E-mail</dt><dd><a href="mailto:${esc(o.email)}">${esc(o.email)}</a></dd>
${o.phone ? `<dt>Telefoon</dt><dd><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd>` : ''}
<dt>Adres</dt><dd>${esc(o.street)}<br>${esc(o.postcode)} ${esc(o.city)}</dd>
${o.note ? `<dt>Opmerking</dt><dd>${esc(o.note)}</dd>` : ''}
</dl></section>
<section class="card card__pad"><h2>Bezorging</h2><dl class="dl"><dt>Wanneer</dt><dd>${esc(fmtDelivery(o.delivery_date, o.delivery_window))}</dd></dl></section>`;

  const side = `
<section class="card card__pad"><h2>Tijdlijn</h2>
<form method="post" action="${action}/note" class="stack stack--note">${csrfField(csrf)}<div class="field"><label for="note">Notitie toevoegen</label><textarea id="note" name="note" maxlength="1000" rows="2" required></textarea></div><button class="btn btn--sm btn--start" type="submit">Opslaan</button></form>
${timelineHtml(o, events)}</section>`;

  const body = `<div class="page-head"><div><h1>BUYT-${o.order_number} ${badge(o.status)}${moneyBadge(o, today)}</h1><p>${business ? `${esc(o.customer_name)} · aangemaakt` : 'Geplaatst'} op ${esc(fmtDateTime(o.created_at))}${o.weekly ? ' · vaste bestelling' : ''}</p></div>
${primary ? `<div class="actions dock">${direct}${primary}</div>` : ''}</div>
<nav class="quick only-m" aria-label="Contact">${o.phone ? `<a href="tel:${esc(o.phone)}">${ICON.phone}Bellen</a>` : ''}<a href="${esc(mapsUrl(o))}" target="_blank" rel="noopener noreferrer">${ICON.pin}Route</a><a href="mailto:${esc(o.email)}">${ICON.mail}Mailen</a></nav>
${msg ? flash(msg[1], msg[0]) : ''}
${nextMail ? `<p class="note note--tight">${esc(nextMail)}</p>` : ''}
<div class="detail"><div class="stack">${main}</div><div class="stack">${side}${more.length ? `<div class="stack">${more.join('')}</div>` : ''}</div></div>`;
  return layout(`BUYT-${o.order_number}`, body, { user, csrf, active: 'orders', counts, back });
}

// De zakelijke bestelling: wat er besteld is, de factuur, de klant en de bezorging.
function businessSections(o, customer, csrf, today, quotes, invoices) {
  const action = `/admin/orders/${o.order_number}`;
  const boxes = boxesOf(o);
  const orderLines = o.order_lines || [];
  const price = orderLines.length && !orderLines.some((l) => l.unit_price_cents == null) ? orderLines[0].unit_price_cents : null; // null = er ontbreekt een prijs
  const state = invoiceState(o, today);
  const closed = o.status === 'bezorgd' || o.status === 'geannuleerd';
  const confirm = `mailto:${esc(o.email)}?subject=${encodeURIComponent(`Bevestiging bestelling BUYT-${o.order_number}`)}&amp;body=${encodeURIComponent(
    `Beste ${o.contact_name || o.customer_name},\n\nWe bevestigen je bestelling BUYT-${o.order_number}: ${orderSummary(o)}${o.is_sample ? ' (proefdoos)' : ''}.\nBezorging: ${o.delivery_date ? fmtDelivery(o.delivery_date, o.delivery_window) : 'het moment spreken we nog met je af'}.\nAdres: ${o.street}, ${o.postcode} ${o.city}.\n\nGroet,\nBUYT`)}`;

  const invoiceForm = (step, inner, label, cls) => `<form method="post" action="${action}/invoice" data-once class="stack">${csrfField(csrf)}<input type="hidden" name="step" value="${step}">${inner}<button class="${cls}" type="submit">${label}</button></form>`;
  let invoice;
  if (state === 'nvt') invoice = '<p class="muted">Proefdoos: er is geen factuur nodig.</p>';
  else if (state === 'te_factureren') {
    invoice = `<dl class="dl dl--gap"><dt>Aan</dt><dd>${esc(o.customer_name)}${customer?.kvk ? `<span class="cell-sub">KvK ${esc(customer.kvk)}</span>` : ''}</dd>
<dt>Adres</dt><dd>${esc(customer?.invoice_address || `${o.street}, ${o.postcode} ${o.city}`)}</dd>
<dt>E-mail</dt><dd>${esc(customer?.invoice_email || o.email)}</dd>
<dt>Regel</dt><dd>${esc(orderSummary(o))}${price == null ? ' (prijs nog invullen via Wijzigen)' : ''}</dd></dl>
<p class="hint hint--gap">Maak de factuur in je boekhoudpakket, verstuur hem vanaf orders@eetbuyt.nl en leg hier het nummer vast.</p>
${invoiceForm('sent', `<div class="form-grid"><div class="field"><label for="number">Factuurnummer</label><input class="input" id="number" name="number" maxlength="40" required></div><div class="field"><label for="date">Factuurdatum</label><input class="input" type="date" id="date" name="date" value="${today}" required></div></div>`, 'Factuur verstuurd', 'btn btn--sm btn--start')}`;
  } else if (state) {
    invoice = `<dl class="dl dl--gap"><dt>Nummer</dt><dd>${esc(o.invoice_number)}</dd><dt>Verstuurd</dt><dd>${esc(fmtLongDay(o.invoiced_on))}</dd>
<dt>${o.invoice_paid_on ? 'Betaald op' : 'Uiterlijk'}</dt><dd>${esc(fmtLongDay(o.invoice_paid_on || dueDate(o.invoiced_on)))}</dd></dl>
<div class="actions">${o.invoice_paid_on ? '' : invoiceForm('paid', '', 'Markeer als betaald', 'btn btn--sm')}${invoiceForm('reset', '', 'Factuurgegevens wissen', 'linklike')}</div>`;
  } else invoice = '<p class="muted">Geannuleerd: er is geen factuur nodig.</p>';

  return `
<section class="card card__pad"><h2>Bestelling</h2><table class="lines"><tbody>${orderLines.map((l) => { const p = PRODUCTS[productOfLine(l)]; return `<tr><td><strong class="tnum">${l.qty}×</strong> ${esc(p.label)}<span class="cell-sub">${p.perBox ? `doos van ${p.perBox} stuks · ${(l.qty * p.perBox).toLocaleString('nl-NL')} stuks` : 'doos'}</span></td><td class="r tnum">${l.unit_price_cents == null ? 'prijs volgt' : `${esc(eur(l.unit_price_cents))} per doos`}</td></tr>`; }).join('')}</tbody></table>
<div class="total"><span>Totaal excl. btw</span><span class="tnum">${esc(o.has_unpriced ? 'Volgt' : eur(o.total_estimate_cents))}</span></div>
<div class="actions actions--top">${closed ? '' : `<a class="btn btn--sm" href="${action}/edit">Wijzigen</a>`}${o.customer_id ? `<a class="btn btn--sm" href="/admin/orders/new?klant=${esc(o.customer_id)}&amp;dozen=${boxes}">Herhaal bestelling</a>` : ''}<a class="btn btn--sm" href="${confirm}">Bevestig per e-mail</a></div></section>
${state === 'nvt' || !state ? `<section class="card card__pad"><h2>Factuur</h2>${invoice}</section>` : docCards(o, quotes, invoices, csrfField(csrf), { legacy: invoice, today, price, isPrivate: customer?.customer_type === 'particulier' })}
<section class="card card__pad"><h2>Klant en bezorging</h2><dl class="dl">
<dt>Bedrijf</dt><dd>${o.customer_id ? `<a href="/admin/customers/${esc(o.customer_id)}">${esc(o.customer_name)}</a>` : esc(o.customer_name)}</dd>
${o.contact_name ? `<dt>Contact</dt><dd>${esc(o.contact_name)}</dd>` : ''}
<dt>E-mail</dt><dd><a href="mailto:${esc(o.email)}">${esc(o.email)}</a></dd>
${o.phone ? `<dt>Telefoon</dt><dd><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd>` : ''}
<dt>Adres</dt><dd>${esc(o.street)}<br>${esc(o.postcode)} ${esc(o.city)}</dd>
<dt>Wanneer</dt><dd>${o.delivery_date ? esc(fmtDelivery(o.delivery_date, o.delivery_window)) : 'Nog in te plannen'}</dd>
${o.note ? `<dt>Opmerking</dt><dd>${esc(o.note)}</dd>` : ''}
</dl></section>`;
}

// Factuur vastleggen: verstuurd (nummer en datum), betaald, of wissen als er iets fout is gegaan.
export async function postInvoice(env, request, user, number, form) {
  if (!valid(number) || !(await checkPost(request, env, form))) return redirect('/admin/orders');
  const back = `/admin/orders/${number}`;
  const step = form.get('step');
  const nr = (form.get('number') || '').trim().slice(0, 40);
  const date = form.get('date') || '';
  let patch;
  let note;
  if (step === 'sent') {
    if (!nr || !isYmd(date)) return redirect(withMsg(back, 'factuur_leeg'));
    patch = { invoice_number: nr, invoiced_on: date };
    note = `Factuur ${nr} verstuurd`;
  } else if (step === 'paid') {
    patch = { invoice_paid_on: amsterdamToday() };
    note = 'Factuur betaald';
  } else if (step === 'reset') {
    patch = { invoice_number: '', invoiced_on: null, invoice_paid_on: null };
    note = 'Factuurgegevens gewist';
  } else return redirect(back);
  try {
    const rows = await update(env, 'orders', `order_number=eq.${number}&channel=eq.zakelijk`, patch);
    if (!rows?.length) return redirect(withMsg(back, 'geen_wijziging'));
  } catch (_) {
    return redirect(withMsg(back, 'mislukt'));
  }
  try {
    await rpc(env, 'add_order_event', { p_order_number: Number(number), p_type: 'note', p_actor: user, p_source: 'handmatig', p_note: note });
  } catch (_) { /* tijdlijn is aanvullend */ }
  return redirect(withMsg(back, 'factuur'));
}

// ---------------------------------------------------------------------------------------------
// Wijzigingen (POST)
// ---------------------------------------------------------------------------------------------
const backPath = (back, number) => {
  if (back === 'detail') return `/admin/orders/${number}`;
  if (back === 'bezorging') return '/admin/delivery';
  return `/admin/orders?tab=${tabOr(back)}`;
};
export const withMsg = (path, key) => `${path}${path.includes('?') ? '&' : '?'}m=${key}`;

const MAIL_BUILDERS = { onderweg: orderOnTheWayEmail, bezorgd: orderDeliveredEmail, geannuleerd: orderCancelledEmail };
const MAIL_NAME = { onderweg: 'Onderweg-mail', bezorgd: 'Bezorgd-mail', geannuleerd: 'Annuleringsmail' };

// Verstuurt de statusmail en zet het resultaat in de tijdlijn. Een mislukte mail laat de statuswijziging
// nooit mislukken.
export async function sendStatusMail(env, order, kind, actor, origin) {
  let sent = false;
  try {
    const mail = MAIL_BUILDERS[kind](order, origin);
    ({ sent } = await sendOrderConfirmation(env, mail));
  } catch (_) {
    sent = false;
  }
  try {
    await rpc(env, 'add_order_event', {
      p_order_number: order.order_number, p_type: 'mail', p_actor: actor, p_source: 'systeem',
      p_note: sent ? `${MAIL_NAME[kind]} verstuurd naar de klant` : `${MAIL_NAME[kind]} kon niet worden verstuurd`
    });
  } catch (_) { /* tijdlijn is aanvullend */ }
}

export async function postStatus(env, ctx, request, user, number, form) {
  if (!valid(number)) return redirect('/admin/orders');
  const back = backPath(form.get('back'), number);
  if (!(await checkPost(request, env, form))) return redirect('/admin/orders');

  let order;
  try {
    [order] = await select(env, 'orders', `select=*,order_lines(*)&order_number=eq.${number}`);
  } catch (_) {
    return redirect(withMsg(back, 'mislukt'));
  }
  if (!order) return redirect('/admin/orders');

  const to = form.get('to') || '';
  const note = (form.get('note') || '').trim().slice(0, 500);
  if (!canChange(order.status, to)) return redirect(withMsg(back, 'geen_wijziging'));
  if (to === 'geannuleerd' && !note) return redirect(withMsg(back, 'reden'));

  let result;
  try {
    // Afvinken op de bezorglijst is hetzelfde als bezorgd zetten, maar staat zo in de tijdlijn.
    const source = form.get('src') === 'afvinklijst' ? 'afvinklijst' : 'handmatig';
    result = await rpc(env, 'set_order_status', { p_order_number: Number(number), p_to: to, p_actor: user, p_source: source, p_note: note });
  } catch (_) {
    return redirect(withMsg(back, 'mislukt'));
  }

  if (result && result.changed) {
    const kind = mailFor(result.from, to, { sendCancelMail: form.get('mail') === 'on' });
    if (kind && !isBackward(result.from, to) && order.channel !== 'zakelijk') {
      ctx.waitUntil(sendStatusMail(env, order, kind, user, new URL(request.url).origin));
    }
  }
  return redirect(withMsg(back, 'status'));
}

export async function postNote(env, request, user, number, form) {
  if (!valid(number)) return redirect('/admin/orders');
  const back = `/admin/orders/${number}`;
  if (!(await checkPost(request, env, form))) return redirect('/admin/orders');
  const note = (form.get('note') || '').trim().slice(0, 1000);
  if (!note) return redirect(withMsg(back, 'notitie_leeg'));
  try {
    await rpc(env, 'add_order_event', { p_order_number: Number(number), p_type: 'note', p_actor: user, p_source: 'handmatig', p_note: note });
  } catch (_) {
    return redirect(withMsg(back, 'mislukt'));
  }
  return redirect(withMsg(back, 'note'));
}
