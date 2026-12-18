// Zakelijk (aanvragen van de website), Meer, en de bewaarde particuliere kant (/admin/particulier: oude klanten en berichten).
import { select, rpc, SupabaseError } from './supabase.js';
import { esc, layout, flash, ICON } from './adminUi.js';
import { eur, fmtDateTime, isUuid } from './adminFormat.js';
import { groupCustomers } from './customers.js';
import { REQUEST_LABEL, canSet, isOpen } from './requestStatus.js';
import { KIND_LABEL } from './requestForm.js';
import { boxesText } from './b2b.js';
import { checkPost } from './adminAuth.js';
import { chrome, csrfField, redirect, withMsg, MESSAGES } from './adminOrders.js';

const requestBadge = (status) => `<span class="badge badge--r-${esc(status)}">${esc(REQUEST_LABEL[status] || status)}</span>`;
const mailto = (email, subject) => `mailto:${esc(email)}?subject=${encodeURIComponent(subject)}`;

// ---------------------------------------------------------------------------------------------
// Klanten
// ---------------------------------------------------------------------------------------------
export async function particulierPage(env, request, user, url) {
  const msg = MESSAGES[url.searchParams.get('m')] || null;
  const { csrf, counts } = await chrome(env, request);
  let body = `<div class="page-head"><div><h1>Particulier</h1><p>De bewaarde kant van de oude webshop. <a href="/admin/orders?kanaal=particulier&amp;tab=alle">Bestellingen</a> · <a href="/admin/delivery?kanaal=particulier">Bezorging</a> · <a href="/admin/particulier-aanvragen">Aanvragen en berichten</a></p></div></div>`;
  if (msg) body += flash(msg[1], msg[0]);

  {
    let orders = [];
    let failed = false;
    try {
      orders = await select(env, 'orders', 'select=order_number,customer_name,email,phone,city,status,created_at,total_estimate_cents,total_final_cents&channel=eq.particulier&order=created_at.desc&limit=5000');
    } catch (_) {
      failed = true;
    }
    const list = groupCustomers(orders);
    if (failed) {
      body += '<p class="card card__pad error" role="alert">Kon de klanten niet ophalen. Probeer het later opnieuw.</p>';
    } else if (!list.length) {
      body += '<div class="card empty"><h2>Nog geen klanten</h2><p>Zodra iemand bestelt, staat de klant hier. Dezelfde klant wordt herkend aan het e-mailadres of het telefoonnummer.</p></div>';
    } else {
      body += `<div class="card table-wrap"><table class="table"><thead><tr><th scope="col">Klant</th><th scope="col">Plaats</th><th scope="col" class="num">Bestellingen</th><th scope="col" class="num">Besteed</th><th scope="col">Laatste bestelling</th><th scope="col">Soort</th></tr></thead><tbody>${list.map((c) => `<tr>
<td class="c-main"><a class="row-link" href="/admin/particulier/${c.key}">${esc(c.name)}</a><span class="cell-sub">${esc(c.email)}</span></td>
<td class="c-wide" data-label="Plaats:">${esc(c.city)}</td>
<td class="num tnum c-wide" data-label="Bestellingen:">${c.orders}</td>
<td class="num tnum c-wide" data-label="Besteed:">${esc(eur(c.totalCents))}</td>
<td class="c-wide" data-label="Laatste:">${esc(fmtDateTime(c.lastAt))}</td>
<td class="c-status"><span class="badge badge--${c.returning ? 'c-ret' : 'c-new'}">${c.returning ? 'Terugkerend' : 'Nieuw'}</span></td>
</tr>`).join('')}</tbody></table></div>`;
    }
  }
  return layout('Particulier', body, { user, csrf, active: 'particulier', counts, up: ['/admin/more', 'Meer'] });
}

// Particuliere aanvragen (formulier in de FAQ op de homepage), samen met de oude berichten van particulieren.
export async function privateRequestsPage(env, request, user, url) {
  const msg = MESSAGES[url.searchParams.get('m')] || null;
  const { csrf, counts } = await chrome(env, request);
  let body = '<div class="page-head"><div><h1>Particuliere aanvragen</h1><p>Feesten, borrels en andere gelegenheden: aanvragen van particulieren via de FAQ op de website.</p></div></div>';
  if (msg) body += flash(msg[1], msg[0]);
  let rows = [];
  let failed = false;
  try {
    rows = await select(env, 'business_requests', 'select=id,created_at,type,kind,name,email,boxes,message,status,handled_by&type=eq.particulier&order=created_at.desc&limit=200');
  } catch (_) {
    failed = true;
  }
  if (failed) body += '<p class="card card__pad error" role="alert">Kon de aanvragen niet ophalen. Probeer het later opnieuw.</p>';
  else if (!rows.length) body += '<div class="card empty"><h2>Nog geen particuliere aanvragen</h2><p>Aanvragen uit het formulier bij &ldquo;Kan ik als particulier bestellen?&rdquo; staan hier, met een knop om te antwoorden.</p></div>';
  else body += `<div class="stack">${rows.map((q) => requestCard(q, csrf, '/admin/particulier-aanvragen')).join('')}</div>`;
  return layout('Particuliere aanvragen', body, { user, csrf, active: 'private', counts, up: ['/admin/more', 'Meer'], fresh: true });
}

export async function particulierDetailPage(env, request, user, key) {
  const { csrf, counts } = await chrome(env, request);
  const back = ['/admin/particulier', 'Particuliere klanten'];
  let orders = [];
  try {
    orders = await select(env, 'orders', 'select=order_number,customer_name,email,phone,street,postcode,city,status,created_at,total_estimate_cents,total_final_cents,is_indicative,has_unpriced&channel=eq.particulier&order=created_at.desc&limit=5000');
  } catch (_) {
    return layout('Klant', `<p class="card card__pad error" role="alert">Kon de klant niet ophalen. Probeer het later opnieuw.</p>`, { user, csrf, active: 'particulier', counts, back, status: 500 });
  }
  const customer = groupCustomers(orders).find((c) => c.orderNumbers.includes(Number(key)));
  if (!customer) return layout('Klant', `<div class="card empty"><h2>Klant niet gevonden</h2></div>`, { user, csrf, active: 'particulier', counts, back, status: 404 });
  const mine = orders.filter((o) => customer.orderNumbers.includes(Number(o.order_number)) || (o.status === 'geannuleerd' && o.email && o.email.toLowerCase() === String(customer.email).toLowerCase()));
  const latest = mine[0];
  const rows = mine.map((o) => `<tr><td class="c-main"><a class="row-link" href="/admin/orders/${o.order_number}">BUYT-${o.order_number}</a><span class="cell-sub">${esc(fmtDateTime(o.created_at))}</span></td><td class="c-status"><span class="badge badge--${esc(o.status)}">${esc({ nieuw: 'Nieuw', klaargemaakt: 'Klaargemaakt', onderweg: 'Onderweg', bezorgd: 'Bezorgd', geannuleerd: 'Geannuleerd' }[o.status] || o.status)}</span></td><td class="num tnum c-wide c-total" data-label="Totaal:">${esc(eur(o.total_final_cents ?? o.total_estimate_cents))}</td></tr>`).join('');
  const body = `<div class="page-head"><div><h1>${esc(customer.name)} <span class="badge badge--${customer.returning ? 'c-ret' : 'c-new'}">${customer.returning ? 'Terugkerend' : 'Nieuw'}</span></h1><p>Eerste bestelling ${esc(fmtDateTime(customer.firstAt))}</p></div></div>
<div class="detail"><div class="stack"><section class="card table-wrap"><table class="table table--mini"><thead><tr><th scope="col">Bestelling</th><th scope="col">Status</th><th scope="col" class="num">Totaal</th></tr></thead><tbody>${rows}</tbody></table></section></div>
<div class="stack"><section class="card card__pad"><h2>Gegevens</h2><dl class="dl">
<dt>E-mail</dt><dd><a href="mailto:${esc(customer.email)}">${esc(customer.email)}</a></dd>
${customer.phone ? `<dt>Telefoon</dt><dd><a href="tel:${esc(customer.phone)}">${esc(customer.phone)}</a></dd>` : ''}
${latest ? `<dt>Adres</dt><dd>${esc(latest.street)}<br>${esc(latest.postcode)} ${esc(latest.city)}</dd>` : ''}
<dt>Bestellingen</dt><dd class="tnum">${customer.orders}</dd>
<dt>Besteed</dt><dd class="tnum">${esc(eur(customer.totalCents))}</dd>
</dl></section></div></div>`;
  return layout(customer.name, body, { user, csrf, active: 'particulier', counts, back });
}

// ---------------------------------------------------------------------------------------------
// Aanvragen (zelfde kaart voor zakelijk en de oude particuliere berichten)
// ---------------------------------------------------------------------------------------------
const statusForm = (q, csrf, back, to, label, cls) => `<form method="post" action="/admin/requests/${esc(q.id)}/status" data-once>${csrfField(csrf)}<input type="hidden" name="to" value="${to}"><input type="hidden" name="back" value="${esc(back)}"><button class="${cls}" type="submit">${label}</button></form>`;

function requestCard(q, csrf, back) {
  const business = q.type === 'zakelijk';
  const order = q.kind === 'bestelling';
  const title = business && q.company ? q.company : q.name;
  const contact = [business ? `<strong>${esc(KIND_LABEL[q.kind] || KIND_LABEL.vraag)}</strong>` : '', business && q.company ? esc(q.name) : '', `<a href="mailto:${esc(q.email)}">${esc(q.email)}</a>`, q.phone ? `<a href="tel:${esc(q.phone)}">${esc(q.phone)}</a>` : '', esc(fmtDateTime(q.created_at))].filter(Boolean).join(' · ');
  const facts = [
    [q.type === 'particulier' ? 'Geschat aantal' : 'Bitterballen', q.boxes && boxesText(q.boxes)],
    ['Kroketten', q.kroket_boxes && boxesText(q.kroket_boxes)],
    ['Aangemaakt', q.source === 'handmatig' && 'handmatig in het beheer'],
    ['Adres', q.street && `${q.street}, ${q.postcode} ${q.city}`],
    ['Gewenste dag', q.wanted_day],
    ['Type onderneming', q.business_type]
  ].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');

  const actions = [`<a class="btn btn--sm" href="${mailto(q.email, order || q.kind === 'samenwerken' ? 'Je aanvraag bij BUYT' : 'Je vraag aan BUYT')}">Antwoorden via e-mail</a>`];
  if (!business) {
    actions.push(q.status === 'nieuw' ? statusForm(q, csrf, back, 'beantwoord', 'Markeer als beantwoord', 'btn btn--sm') : statusForm(q, csrf, back, 'nieuw', 'Terugzetten naar nieuw', 'linklike'));
  } else if (isOpen(q.status)) {
    if (order) actions.unshift(`<a class="btn btn--sm btn--primary" href="/admin/orders/new?aanvraag=${esc(q.id)}">Goedkeuren</a>`);
    if (q.status === 'nieuw') actions.push(statusForm(q, csrf, back, 'in_gesprek', 'In gesprek', 'btn btn--sm'));
    if (!order) actions.push(statusForm(q, csrf, back, 'beantwoord', 'Afgehandeld', 'btn btn--sm'));
    actions.push(statusForm(q, csrf, back, 'verloren', 'Afwijzen', 'btn btn--sm btn--ghost'));
  } else if (q.order_number) {
    actions.unshift(`<a class="btn btn--sm" href="/admin/orders/${Number(q.order_number)}">Bekijk BUYT-${Number(q.order_number)}</a>`);
  } else {
    actions.push(statusForm(q, csrf, back, 'in_gesprek', 'Weer openen', 'linklike'));
  }

  return `<article class="card card__pad req">
<header class="req__head"><div><h2>${esc(title)}</h2><p class="muted">${contact}</p></div>${requestBadge(q.status)}</header>
${facts ? `<dl class="dl dl--gap">${facts}</dl>` : ''}
${q.message ? `<p class="req__body">${esc(q.message)}</p>` : ''}
<div class="actions">${actions.join('')}</div>
${q.handled_by && q.status !== 'nieuw' ? `<p class="note">Laatst bijgewerkt door ${esc(q.handled_by)}</p>` : ''}
</article>`;
}

// ---------------------------------------------------------------------------------------------
// Zakelijk
// ---------------------------------------------------------------------------------------------
const BIZ_TABS = { open: 'Open', gewonnen: 'Goedgekeurd', beantwoord: 'Afgehandeld', verloren: 'Afgewezen' };
const BIZ_KINDS = { alle: 'Alles', bestelling: 'Bestelaanvragen', samenwerken: 'Samenwerken', vraag: 'Vragen' };
const pick = (map, key, fallback) => (Object.prototype.hasOwnProperty.call(map, key) ? key : fallback);
const inTab = (q, tab) => (tab === 'open' ? isOpen(q.status) : q.status === tab);

export async function businessPage(env, request, user, url) {
  const tab = pick(BIZ_TABS, url.searchParams.get('tab'), 'open');
  const kind = pick(BIZ_KINDS, url.searchParams.get('soort'), 'alle');
  const msg = MESSAGES[url.searchParams.get('m')] || null;
  const { csrf, counts } = await chrome(env, request);
  let rows = [];
  let failed = false;
  try {
    rows = await select(env, 'business_requests', 'select=*&type=eq.zakelijk&order=created_at.desc&limit=500');
  } catch (_) {
    failed = true;
  }
  // De wachtlijst hoort bij de vragen.
  const ofKind = rows.filter((q) => kind === 'alle' || (kind === 'vraag' ? q.kind !== 'bestelling' && q.kind !== 'samenwerken' : q.kind === kind));
  const suffix = kind === 'alle' ? '' : `&amp;soort=${kind}`;
  const tabsHtml = Object.entries(BIZ_TABS).map(([t, label]) => `<a href="/admin/business?tab=${t}${suffix}"${t === tab ? ' aria-current="page"' : ''}>${label}<span class="n">${ofKind.filter((q) => inTab(q, t)).length}</span></a>`).join('');
  const kindsHtml = Object.entries(BIZ_KINDS).map(([k, label]) => `<a href="/admin/business?tab=${tab}${k === 'alle' ? '' : `&amp;soort=${k}`}"${k === kind ? ' aria-current="true"' : ''}>${label}</a>`).join('');
  const shown = ofKind.filter((q) => inTab(q, tab));

  let body = `<div class="page-head"><div><h1>Zakelijk</h1><p>Wat er via de website binnenkomt: bestellingen, samenwerken en vragen.</p></div><a class="btn btn--primary" href="/admin/business/new" data-fab><span class="only-m">${ICON.plus}</span>Aanvraag toevoegen</a></div>`;
  if (msg) body += flash(msg[1], msg[0]);
  body += `<nav class="tabs" aria-label="Verloop">${tabsHtml}</nav><div class="filters" role="group" aria-label="Soort">${kindsHtml}</div>`;
  if (failed) body += '<p class="card card__pad error" role="alert">Kon de aanvragen niet ophalen. Probeer het later opnieuw.</p>';
  else if (shown.length) {
    const back = `/admin/business?tab=${tab}${kind === 'alle' ? '' : `&soort=${kind}`}`;
    body += `<div class="stack">${shown.map((q) => requestCard(q, csrf, back)).join('')}</div>`;
  } else body += `<div class="card empty"><h2>${tab === 'open' ? 'Geen open aanvragen' : 'Niets in deze lijst'}</h2><p>Aanvragen van de formulieren op de website staan hier.</p></div>`;
  return layout('Zakelijk', body, { user, csrf, active: 'business', counts, fresh: true });
}

// ---------------------------------------------------------------------------------------------
// Status van een bericht of aanvraag wijzigen
// ---------------------------------------------------------------------------------------------
const backTo = (back) => {
  if (back === '/admin/particulier-aanvragen') return back;
  const m = /^\/admin\/business\?tab=([a-z]+)(?:&soort=([a-z]+))?$/.exec(back || '');
  return m && pick(BIZ_TABS, m[1], '') && (!m[2] || pick(BIZ_KINDS, m[2], '')) ? back : '/admin/business';
};

export async function postRequestStatus(env, request, user, id, form) {
  const back = backTo(form.get('back'));
  if (!isUuid(id) || !(await checkPost(request, env, form))) return redirect(back);
  const to = form.get('to') || '';
  let row;
  try {
    [row] = await select(env, 'business_requests', `select=type,status&id=eq.${id}`);
  } catch (_) {
    return redirect(withMsg(back, 'mislukt'));
  }
  if (!row || !canSet(row.type, to)) return redirect(withMsg(back, 'geen_wijziging'));
  try {
    await rpc(env, 'set_request_status', { p_id: id, p_to: to, p_actor: user });
  } catch (e) {
    return redirect(withMsg(back, e instanceof SupabaseError && e.status === 404 ? 'geen_tabel' : 'mislukt'));
  }
  return redirect(withMsg(back, 'aanvraag'));
}

// ---------------------------------------------------------------------------------------------
// Meer (telefoon): wat niet in de tabbalk past
// ---------------------------------------------------------------------------------------------
export async function morePage(env, request, user) {
  const { csrf, counts } = await chrome(env, request);
  const body = `<div class="page-head"><div><h1>Meer</h1></div></div>
<section class="card"><ul class="todo">
<li><a href="/admin/particulier-aanvragen"><i class="todo__icon">${ICON.people}</i><span>Particuliere aanvragen</span>${counts.newPrivate ? `<span class="count">${counts.newPrivate}</span>` : ''}${ICON.chevron}</a></li>
<li><a href="/admin/facturen"><i class="todo__icon">${ICON.invoice}</i><span>Facturen en offertes</span>${ICON.chevron}</a></li>
<li><a href="/admin/inzichten"><i class="todo__icon">${ICON.insight}</i><span>Inzichten</span>${ICON.chevron}</a></li>
<li><a href="/admin/voorraad"><i class="todo__icon">${ICON.stock}</i><span>Voorraad</span>${ICON.chevron}</a></li>
<li><a href="/admin/customers"><i class="todo__icon">${ICON.people}</i><span>Klanten</span>${ICON.chevron}</a></li>
<li><a href="/admin/analytics"><i class="todo__icon">${ICON.chart}</i><span>Analytics</span>${ICON.chevron}</a></li>
<li><a href="/admin/particulier"><i class="todo__icon">${ICON.archive}</i><span>Particuliere kant</span>${ICON.chevron}</a></li>
<li><a href="/admin/setup-2fa"><i class="todo__icon">${ICON.key}</i><span>2FA-sleutel maken</span>${ICON.chevron}</a></li>
</ul></section>
<form method="post" action="/admin/logout" class="more-out">${csrfField(csrf)}<button class="btn btn--block" type="submit">Uitloggen (${esc(user)})</button></form>`;
  return layout('Meer', body, { user, csrf, active: 'more', counts });
}
