// Zakelijke klanten en het bestelformulier (nieuw, goedkeuren van een aanvraag, herhalen en wijzigen).
// Opslaan van een bestelling gebeurt in één databasestap (save_b2b_order, migratie 0013).
import { select, insert, update, rpc } from './supabase.js';
import { esc, layout, badge, moneyBadge, flash, ICON } from './adminUi.js';
import { eur, fmtDateTime, fmtDeliveryShort, fmtLongDay, orderTotal, amsterdamToday, isUuid, isYmd } from './adminFormat.js';
import { orderProducts, KROKET_PRICE_CENTS } from './products.js';
import { VAT_RATE } from './docs.js';
import { addDays, parseOrderForm, parseCustomerForm, parseWeeklyForm, parsePrice, priceValue, boxesOf, boxesText } from './b2b.js';
import { checkPost } from './adminAuth.js';
import { clean, normPostcode, EMAIL } from './input.js';
import { chrome, csrfField, redirect, withMsg, MESSAGES } from './adminOrders.js';

const TYPES = ['Restaurant', 'Café', 'Hotel', 'Catering', 'Evenement', 'Anders'];

const input = (name, label, v, attrs = '', hint = '', extra = '') => `<div class="field"${extra}><label for="${name}">${label}</label><input class="input" id="${name}" name="${name}" value="${esc(v[name] ?? '')}" ${attrs}>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
const textarea = (name, label, v, max) => `<div class="field"><label for="${name}">${label}</label><textarea id="${name}" name="${name}" rows="2" maxlength="${max}">${esc(v[name] ?? '')}</textarea></div>`;
const typeSelect = (v) => `<div class="field" data-biz><label for="business_type">Type onderneming</label><select id="business_type" name="business_type"><option value="">Onbekend</option>${[...new Set([...TYPES, v.business_type].filter(Boolean))].map((t) => `<option${t === v.business_type ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const kindSwitch = (v) => `<fieldset class="seg"><legend class="sr">Soort klant</legend>${[['zakelijk', 'Zakelijk'], ['particulier', 'Particulier']].map(([k, t]) => `<label><input type="radio" name="customer_type" value="${k}"${(v.customer_type || 'zakelijk') === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
const timeFields = (v) => `${input('from', 'Tijd van', v, 'type="time"')}${input('to', 'Tijd tot', v, 'type="time"')}`;
const addressFields = (v, required) => `${input('street', 'Straat en huisnummer', v, `maxlength="160" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="next" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="street-list" ${required}`, 'Begin te typen en kies het adres; postcode en plaats worden dan ingevuld.')}
<div class="form-grid form-grid--pair">${input('postcode', 'Postcode', v, `maxlength="9" ${required}`)}${input('city', 'Plaats', v, `maxlength="100" ${required}`)}</div>`;
const splitWindow = (w) => { const [from = '', to = ''] = String(w || '').split('-'); return { from, to }; };

const notFound = (user, csrf, counts, what, active) => layout(what, `<div class="card empty"><h2>${esc(what)} niet gevonden</h2></div>`, { user, csrf, active, counts, status: 404 });
const failedPage = (user, csrf, counts, active) => layout('Fout', '<p class="card card__pad error" role="alert">Kon de gegevens niet ophalen. Is de database bijgewerkt (migratie 0017)? Probeer het anders later opnieuw.</p>', { user, csrf, active, counts, status: 500 });

// Standaardprijzen: zakelijk en particulier (migratie 0017). Een klant erft de prijs van zijn soort, tenzij hij een eigen prijs heeft.
const settingsRow = async (env) => (await select(env, 'settings', 'select=box_price_cents,private_box_price_cents'))[0] || {};
const standardFor = (s, c) => (c?.customer_type === 'particulier' ? s.private_box_price_cents : s.box_price_cents) ?? null;
// Voor een particulier kost een doos kroketten hetzelfde als een doos bitterballen (dezelfde particuliere standaardprijs).
const kroketFor = (s, c) => (c?.customer_type === 'particulier' && s.private_box_price_cents != null ? s.private_box_price_cents : KROKET_PRICE_CENTS);
const inclVat = (cents) => cents + Math.round((cents * VAT_RATE) / 100);

// ---------------------------------------------------------------------------------------------
// Bestelformulier
// ---------------------------------------------------------------------------------------------
function renderOrderForm({ user, csrf, counts }, { v, number, intro, newCustomer, locked, error, status = 200 }) {
  const title = number ? `BUYT-${number} wijzigen` : v.request_id ? 'Aanvraag goedkeuren' : 'Nieuwe bestelling';
  const action = number ? `/admin/orders/${number}/edit` : '/admin/orders/new';
  const hidden = ['client_request_id', 'request_id', 'customer_id'].map((k) => `<input type="hidden" name="${k}" value="${esc(v[k] ?? '')}">`).join('');
  const body = `<div class="page-head"><div><h1>${title}</h1>${intro ? `<p>${intro}</p>` : ''}</div></div>
${error ? flash(error, 'err') : ''}
<form method="post" action="${action}" data-once class="card card__pad card--narrow stack${newCustomer ? ' cform' : ''}">${csrfField(csrf)}${hidden}
${newCustomer ? `<h2>Klant</h2>${kindSwitch(v)}${input('company', '<span data-biz>Bedrijfsnaam</span><span data-priv>Naam</span>', v, 'maxlength="120" required')}
<div class="form-grid">${input('email', 'E-mailadres', v, 'type="email" maxlength="200" required')}${typeSelect(v)}</div>` : ''}
<h2>Bestelling</h2>
${locked ? `<input type="hidden" name="boxes" value="${esc(v.boxes)}"><input type="hidden" name="price" value="${esc(v.price)}"><input type="hidden" name="kroket_boxes" value="${esc(v.kroket_boxes)}"><input type="hidden" name="kroket_price" value="${esc(v.kroket_price)}">${v.sample ? '<input type="hidden" name="sample" value="on">' : ''}<p class="hint">De factuur is al verstuurd, dus aantal en prijs liggen vast. Klopt de factuur niet, wis dan eerst de factuurgegevens.</p>` : `<div class="form-grid">${input('boxes', 'Dozen bitterballen', v, 'type="number" min="0" max="2000" inputmode="numeric" data-step', '1 doos = 54 bitterballen')}${input('price', 'Prijs per doos bitterballen (excl. btw)', v, `inputmode="decimal" maxlength="12" placeholder="45,00"${newCustomer && v.price_biz != null ? ` data-biz-price="${esc(v.price_biz)}" data-priv-price="${esc(v.price_priv)}"` : ''}`, 'Leeg laten als de prijs nog niet vaststaat.')}</div>
<div class="form-grid">${input('kroket_boxes', 'Dozen kroketten', v, 'type="number" min="0" max="2000" inputmode="numeric" data-step', 'Leeg of 0 = geen kroketten.')}${input('kroket_price', 'Prijs per doos kroketten (excl. btw)', v, `inputmode="decimal" maxlength="12"${newCustomer && v.kroket_price_biz != null ? ` data-biz-price="${esc(v.kroket_price_biz)}" data-priv-price="${esc(v.kroket_price_priv)}"` : ''}`, 'Leeg laten als de prijs nog niet vaststaat.')}</div>
<label class="check"><input type="checkbox" name="sample"${v.sample ? ' checked' : ''}> Proefdoos: gratis, geen factuur</label>`}
<h2>Bezorging</h2>
<div class="form-grid form-grid--3">${input('date', 'Bezorgdag', v, 'type="date"', 'Leeg = nog in te plannen. Een dag in het verleden mag, voor een bestelling die al geleverd is.')}${timeFields(v)}</div>
${number || locked ? '' : `<label class="check"><input type="checkbox" name="weekly"${v.weekly ? ' checked' : ''}> Elke week op deze dag: zet de bitterballen ook als vaste weekbestelling klaar (volgende bezorging 7 dagen later)</label>`}
${addressFields(v, 'required')}
<div class="form-grid">${input('contact_name', 'Contactpersoon', v, 'maxlength="120"')}${input('phone', 'Telefoon', v, 'type="tel" maxlength="40"')}</div>
${textarea('note', 'Opmerking voor de bezorger', v, 1000)}
<div class="dock"><button class="btn btn--primary" type="submit">${v.request_id ? 'Goedkeuren als bestelling' : 'Bestelling opslaan'}</button></div>
</form>`;
  return layout(title, body, { user, csrf, active: 'orders', counts, status, back: [number ? `/admin/orders/${number}` : v.request_id ? '/admin/business' : '/admin/orders', 'Terug'] });
}

// Wat het formulier laat zien, afgeleid van de aanvraag, de klant of de bestaande bestelling.
async function orderFormData(env, { number, requestId, customerId, boxes }) {
  if (number) {
    const [o] = await select(env, 'orders', `select=*,order_lines(*)&order_number=eq.${number}&channel=eq.zakelijk`);
    if (!o || o.status === 'bezorgd' || o.status === 'geannuleerd') return null;
    const have = orderProducts(o);
    const line = { qty: have.bitterbal?.qty, unit_price_cents: have.bitterbal?.unit };
    return {
      number, locked: Boolean(o.invoiced_on), newCustomer: false, intro: esc(o.customer_name),
      v: { ...o, boxes: line.qty || '', price: o.is_sample || line.qty == null ? '' : priceValue(line.unit_price_cents), kroket_boxes: have.kroket?.qty || '', kroket_price: o.is_sample || !have.kroket ? '' : priceValue(have.kroket.unit), sample: o.is_sample, date: o.delivery_date || '', ...splitWindow(o.delivery_window) }
    };
  }
  const std = await settingsRow(env);
  if (requestId) {
    const [q] = await select(env, 'business_requests', `select=*&id=eq.${requestId}`);
    if (!q || q.order_number) return null;
    const [c] = await select(env, 'customers', `select=*&email=ilike.${encodeURIComponent(q.email.replace(/[\\%_*]/g, '\\$&'))}&limit=1`);
    return {
      newCustomer: !c,
      intro: `${esc(q.company || q.name)}${q.wanted_day ? ` · gewenste dag: <strong>${esc(q.wanted_day)}</strong>` : ''}${c ? ` · wordt gekoppeld aan bestaande klant <strong>${esc(c.company)}</strong>` : ''}`,
      v: {
        weekly: /^elke week/i.test(q.wanted_day || '') ? 'on' : '',
        client_request_id: q.id, request_id: q.id, customer_id: c?.id || '', company: q.company || q.name, email: q.email, business_type: q.business_type,
        boxes: q.boxes || (q.kroket_boxes ? '' : 1), price: priceValue(c?.box_price_cents ?? standardFor(std, c)), kroket_boxes: q.kroket_boxes || '', kroket_price: priceValue(kroketFor(std, c)), street: q.street, postcode: q.postcode, city: q.city,
        contact_name: q.name, phone: q.phone, note: ''
      }
    };
  }
  const base = { client_request_id: crypto.randomUUID(), boxes: boxes || 1, price: priceValue(std.box_price_cents), kroket_price: priceValue(KROKET_PRICE_CENTS) };
  if (customerId) {
    const [c] = await select(env, 'customers', `select=*&id=eq.${customerId}`);
    if (!c) return null;
    return {
      newCustomer: false, intro: esc(c.company),
      v: { ...base, kroket_price: priceValue(kroketFor(std, c)), customer_id: c.id, price: priceValue(c.box_price_cents ?? standardFor(std, c)), street: c.street, postcode: c.postcode, city: c.city, contact_name: c.contact_name, phone: c.phone }
    };
  }
  const priv = { customer_type: 'particulier' };
  const priceBiz = priceValue(std.box_price_cents);
  const priceKrBiz = priceValue(KROKET_PRICE_CENTS);
  return {
    newCustomer: true, intro: 'Voor een bedrijf of particulier die nog geen klant is. Kies bij een bestaande klant op de klantpagina "Nieuwe bestelling".',
    v: { ...base, price_biz: priceBiz, price_priv: priceValue(std.private_box_price_cents ?? std.box_price_cents), kroket_price_biz: priceKrBiz, kroket_price_priv: priceValue(kroketFor(std, priv)) }
  };
}

export async function orderFormPage(env, request, user, url, number = null) {
  const shell = { user, ...(await chrome(env, request)) };
  const id = (key) => (isUuid(url.searchParams.get(key)) ? url.searchParams.get(key) : null);
  const boxes = /^[1-9]\d{0,3}$/.test(url.searchParams.get('dozen') || '') ? url.searchParams.get('dozen') : null;
  let data;
  try {
    data = await orderFormData(env, { number, requestId: id('aanvraag'), customerId: id('klant'), boxes });
  } catch (_) {
    return failedPage(user, shell.csrf, shell.counts, 'orders');
  }
  if (!data) return notFound(user, shell.csrf, shell.counts, 'Aanvraag of bestelling', 'orders');
  return renderOrderForm(shell, data);
}

export async function postOrder(env, request, user, form, number = null) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/orders');
  const requestId = isUuid(form.get('request_id')) ? form.get('request_id') : null;
  const customerId = isUuid(form.get('customer_id')) ? form.get('customer_id') : null;
  const clientId = form.get('client_request_id');
  const newCustomer = !number && !customerId;
  const parsed = parseOrderForm(form, { newCustomer });

  const retry = async (error) => renderOrderForm({ user, ...(await chrome(env, request)) }, {
    v: { ...Object.fromEntries(form), sample: form.get('sample') === 'on' }, number, newCustomer, error, status: 400
  });
  if (!number && !isUuid(clientId)) return redirect('/admin/orders');
  if (!parsed.ok) return retry(parsed.error);

  const weekly = !number && form.get('weekly') === 'on' && !parsed.value.is_sample;
  if (weekly && !(parsed.value.delivery_date && parsed.value.boxes > 0)) return retry('Kies een bezorgdag en vul dozen bitterballen in om een vaste weekbestelling in te stellen.');

  const startedAt = new Date(Date.now() - 5000).toISOString();
  let saved;
  try {
    saved = await rpc(env, 'save_b2b_order', {
      p: { ...parsed.value, ...(number ? { order_number: Number(number) } : { client_request_id: clientId, request_id: requestId, customer_id: customerId }) }
    });
  } catch (e) {
    const code = e.detail?.message;
    if (code === 'request_done') return retry('Deze aanvraag is al goedgekeurd.');
    if (code === 'locked') return retry('Deze bestelling is al bezorgd of geannuleerd en kan niet meer worden gewijzigd.');
    return retry('Het opslaan is niet gelukt. Probeer het opnieuw.');
  }
  // De opslagfunctie kent alleen bedrijven: een nieuwe particulier krijgt zijn soort er daarna op.
  if (newCustomer && parsed.value.customer_type === 'particulier') {
    try {
      const [o] = await select(env, 'orders', `select=customer_id&order_number=eq.${saved}`);
      // Alleen een zojuist aangemaakte klant: hoort het e-mailadres bij een bestaande klant, dan blijft die zoals hij is.
      await update(env, 'customers', `id=eq.${o.customer_id}&created_at=gte.${startedAt}`, { customer_type: 'particulier' });
    } catch (_) { /* de bestelling staat er; soort aanpassen kan op de klantpagina */ }
  }
  if (weekly) {
    try {
      const [o] = await select(env, 'orders', `select=customer_id&order_number=eq.${saved}`);
      await rpc(env, 'set_weekly', { p_customer: o.customer_id, p_boxes: parsed.value.boxes, p_next: addDays(parsed.value.delivery_date, 7), p_window: parsed.value.delivery_window, p_actor: user });
    } catch (_) {
      return redirect(withMsg(`/admin/orders/${saved}`, 'vast_mislukt'));
    }
    return redirect(withMsg(`/admin/orders/${saved}`, 'bestelling_vast'));
  }
  return redirect(withMsg(`/admin/orders/${saved}`, 'bestelling'));
}

// ---------------------------------------------------------------------------------------------
// Klanten
// ---------------------------------------------------------------------------------------------
export async function customersPage(env, request, user, url) {
  const msg = MESSAGES[url.searchParams.get('m')] || null;
  const { csrf, counts } = await chrome(env, request);
  let customers;
  let orders;
  let prices;
  try {
    [customers, orders, prices] = await Promise.all([
      select(env, 'customers', 'select=*&order=company.asc&limit=1000'),
      select(env, 'orders', 'select=customer_id,status,created_at,order_lines(qty)&channel=eq.zakelijk&status=neq.geannuleerd&order=created_at.desc&limit=5000'),
      settingsRow(env)
    ]);
  } catch (_) {
    return failedPage(user, csrf, counts, 'customers');
  }
  const stats = new Map();
  for (const o of orders) {
    const s = stats.get(o.customer_id) || { boxes: 0, orders: 0, last: o.created_at };
    s.boxes += boxesOf(o);
    s.orders += 1;
    stats.set(o.customer_id, s);
  }

  const rows = customers.map((c) => {
    const s = stats.get(c.id) || { boxes: 0, orders: 0, last: null };
    return `<tr><td class="c-main"><a class="row-link" href="/admin/customers/${esc(c.id)}">${esc(c.company)}</a><span class="cell-sub">${esc([c.customer_type === 'particulier' && 'Particulier', c.contact_name, c.city].filter(Boolean).join(' · '))}</span></td>
<td class="c-status">${c.weekly_boxes ? `<span class="badge badge--c-ret">${boxesText(c.weekly_boxes)} per week</span>` : ''}</td>
<td class="num tnum c-wide" data-label="Dozen:">${s.boxes}</td>
<td class="c-wide${s.last ? '' : ' c-empty'}" data-label="Laatste bestelling:">${s.last ? esc(fmtDateTime(s.last)) : '–'}</td>
<td class="c-wide${c.next_action_date ? '' : ' c-empty'}" data-label="Volgende actie:">${c.next_action_date ? `${esc(fmtDeliveryShort(c.next_action_date))}${c.next_action ? `<span class="cell-sub">${esc(c.next_action)}</span>` : ''}` : '–'}</td></tr>`;
  }).join('');

  const body = `<div class="page-head"><div><h1>Klanten</h1><p>De bedrijven en particulieren die bij jullie bestellen.</p></div><a class="btn btn--primary" href="/admin/customers/new" data-fab><span class="only-m">${ICON.plus}</span>Nieuwe klant</a></div>
${msg ? flash(msg[1], msg[0]) : ''}
${customers.length
    ? `<div class="card table-wrap"><table class="table"><thead><tr><th scope="col">Klant</th><th scope="col">Vaste bestelling</th><th scope="col" class="num">Dozen totaal</th><th scope="col">Laatste bestelling</th><th scope="col">Volgende actie</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : '<div class="card empty"><h2>Nog geen klanten</h2><p>Keur een bestelaanvraag goed of voeg zelf een klant toe.</p></div>'}
<section class="card card__pad card--narrow card--apart stack"><h2>Standaardprijs per doos</h2>
<form method="post" action="/admin/settings/price" data-once class="field">${csrfField(csrf)}<label for="price">Zakelijk, exclusief btw</label><div class="toolbar toolbar--flat"><input class="input" id="price" name="price" inputmode="decimal" maxlength="12" placeholder="45,00" value="${esc(priceValue(prices.box_price_cents))}"><button class="btn" type="submit">Opslaan</button></div></form>
<form method="post" action="/admin/settings/price" data-once class="field">${csrfField(csrf)}<input type="hidden" name="kind" value="particulier"><label for="price_private">Particulier, exclusief btw</label><div class="toolbar toolbar--flat"><input class="input" id="price_private" name="price" inputmode="decimal" maxlength="12" placeholder="27,52" value="${esc(priceValue(prices.private_box_price_cents))}"><button class="btn" type="submit">Opslaan</button></div>${prices.private_box_price_cents != null ? `<p class="hint">Dat is ${esc(eur(inclVat(prices.private_box_price_cents)))} inclusief btw.</p>` : ''}</form>
<p class="note">Niet zichtbaar op de website. Per klant kun je een eigen prijs instellen. Bestaande bestellingen veranderen niet.</p></section>`;
  return layout('Klanten', body, { user, csrf, active: 'customers', counts, up: ['/admin/more', 'Meer'] });
}

const customerFields = (v) => `<div class="stack cform">
<fieldset class="seg"><legend class="sr">Soort klant</legend>${[['zakelijk', 'Zakelijk'], ['particulier', 'Particulier']].map(([k, t]) => `<label><input type="radio" name="customer_type" value="${k}"${(v.customer_type || 'zakelijk') === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>
${input('company', '<span data-biz>Bedrijfsnaam</span><span data-priv>Naam</span>', v, 'maxlength="120" required')}
<div class="form-grid">${input('contact_name', 'Contactpersoon', v, 'maxlength="120"')}${typeSelect(v)}
${input('email', 'E-mailadres', v, 'type="email" maxlength="200" required')}${input('phone', 'Telefoon', v, 'type="tel" maxlength="40"')}</div>
<h2>Bezorgadres</h2>${addressFields(v, '')}
<h2>Facturen en prijs</h2>
<div class="form-grid">${input('invoice_email', 'E-mail voor facturen', v, 'type="email" maxlength="200"', 'Leeg = het gewone e-mailadres.')}${input('kvk', 'KvK-nummer', v, 'maxlength="20" inputmode="numeric"', '', ' data-biz')}</div>
${input('invoice_address', 'Factuuradres', v, 'maxlength="300"', 'Leeg = het bezorgadres.', ' data-biz')}
${input('price', 'Eigen prijs per doos (excl. btw)', v, 'inputmode="decimal" maxlength="12"', 'Leeg = de standaardprijs van dit soort klant.')}
<h2>Opvolgen</h2>
<div class="form-grid">${input('next_action', 'Volgende actie', v, 'maxlength="200" placeholder="Bellen over de eerste week"')}${input('next_action_date', 'Op', v, 'type="date"', 'Staat vanaf die dag op Home.')}</div>
${textarea('note', 'Notities', v, 2000)}</div>`;

const formValues = (c) => ({ ...c, price: priceValue(c.box_price_cents) });

function customerFormHtml(csrf, action, v, button, dock = false) {
  return `<form method="post" action="${action}" data-once class="stack">${csrfField(csrf)}${customerFields(v)}${dock ? `<div class="dock"><button class="btn btn--primary" type="submit">${button}</button></div>` : `<button class="btn btn--start" type="submit">${button}</button>`}</form>`;
}

export async function newCustomerPage(env, request, user, v = {}, error = null) {
  const { csrf, counts } = await chrome(env, request);
  const body = `<div class="page-head"><div><h1>Nieuwe klant</h1></div></div>
${error ? flash(error, 'err') : ''}<section class="card card__pad card--narrow">${customerFormHtml(csrf, '/admin/customers/new', v, 'Klant opslaan', true)}</section>`;
  return layout('Nieuwe klant', body, { user, csrf, active: 'customers', counts, back: ['/admin/customers', 'Alle klanten'], status: error ? 400 : 200 });
}

export async function customerPage(env, request, user, id, url, v = null, error = null) {
  const { csrf, counts } = await chrome(env, request);
  let c;
  let orders = [];
  try {
    [c] = await select(env, 'customers', `select=*&id=eq.${id}`);
    if (c) orders = await select(env, 'orders', `select=order_number,channel,status,created_at,delivery_date,delivery_window,total_estimate_cents,has_unpriced,is_sample,invoiced_on,invoice_paid_on,order_lines(qty)&customer_id=eq.${id}&order=created_at.desc&limit=200`);
  } catch (_) {
    return failedPage(user, csrf, counts, 'customers');
  }
  if (!c) return notFound(user, csrf, counts, 'Klant', 'customers');
  const msg = MESSAGES[url?.searchParams.get('m')] || null;
  const today = amsterdamToday();
  const last = orders.find((o) => o.status !== 'geannuleerd');
  const open = orders.filter((o) => !o.invoice_paid_on && o.invoiced_on).reduce((n, o) => n + o.total_estimate_cents, 0);

  const rows = orders.map((o) => `<tr><td class="c-main"><a class="row-link" href="/admin/orders/${o.order_number}">BUYT-${o.order_number}</a><span class="cell-sub">${boxesText(boxesOf(o))}</span></td>
<td class="c-status">${badge(o.status)}${moneyBadge(o, today)}</td>
<td class="c-wide c-del" data-label="Bezorging:">${esc(fmtDeliveryShort(o.delivery_date, o.delivery_window))}</td>
<td class="num tnum c-wide c-total" data-label="Totaal:">${esc(orderTotal(o))}</td></tr>`).join('');

  const w = { boxes: c.weekly_boxes ?? (last ? boxesOf(last) : 1), next: c.weekly_next || '', ...splitWindow(c.weekly_window) };
  const weekly = `<section class="card card__pad"><h2>Vaste weekbestelling</h2>
${c.weekly_boxes ? `<p>${boxesText(c.weekly_boxes)} per week. Volgende die wordt klaargezet: ${esc(fmtLongDay(c.weekly_next))}.</p>` : '<p class="muted">Nog geen vaste bestelling.</p>'}
<form method="post" action="/admin/customers/${esc(c.id)}/weekly" data-once class="stack stack--top">${csrfField(csrf)}
<div class="form-grid">${input('boxes', 'Dozen per week', w, 'type="number" min="1" max="999" inputmode="numeric" data-step required')}${input('next', 'Eerstvolgende bezorgdag', w, `type="date" min="${today}" required`)}${timeFields(w)}</div>
<button class="btn btn--sm btn--start" type="submit">${c.weekly_boxes ? 'Wijzigen' : 'Instellen'}</button></form>
${c.weekly_boxes ? `<form method="post" action="/admin/customers/${esc(c.id)}/weekly" data-once class="stack--top">${csrfField(csrf)}<input type="hidden" name="stop" value="1"><button class="linklike" type="submit">Vaste bestelling stoppen</button></form>` : ''}
<p class="note">De bestelling staat een week vooruit klaar. Eén week anders? Wijzig dan die ene bestelling.</p></section>`;

  const body = `<div class="page-head"><div><h1>${esc(c.company)}</h1><p>${esc([c.customer_type === 'particulier' ? 'Particulier' : c.business_type, c.city].filter(Boolean).join(' · '))}${open ? ` · openstaand ${esc(eur(open))}` : ''}</p></div>
<div class="actions dock">${c.phone ? `<a class="btn" href="tel:${esc(c.phone)}">Bellen</a>` : ''}<a class="btn" href="mailto:${esc(c.email)}">Mailen</a><a class="btn btn--primary" href="/admin/orders/new?klant=${esc(c.id)}${last ? `&amp;dozen=${boxesOf(last)}` : ''}">Nieuwe bestelling</a></div></div>
${error ? flash(error, 'err') : ''}${msg ? flash(msg[1], msg[0]) : ''}
<div class="detail"><div class="stack">
${orders.length ? `<section class="card table-wrap"><table class="table table--mini"><thead><tr><th scope="col">Bestelling</th><th scope="col">Status</th><th scope="col">Bezorging</th><th scope="col" class="num">Totaal</th></tr></thead><tbody>${rows}</tbody></table></section>` : '<div class="card empty"><h2>Nog geen bestellingen</h2></div>'}
<section class="card card__pad"><h2>Gegevens</h2>${customerFormHtml(csrf, `/admin/customers/${esc(c.id)}`, v || formValues(c), 'Wijzigingen opslaan')}</section>
</div><div class="stack">${c.customer_type === 'particulier' ? '' : weekly}</div></div>`;
  return layout(c.company, body, { user, csrf, active: 'customers', counts, back: ['/admin/customers', 'Alle klanten'], status: error ? 400 : 200 });
}

export async function postCustomer(env, request, user, form, id = null) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/customers');
  const parsed = parseCustomerForm(form);
  const again = (error) => (id ? customerPage(env, request, user, id, null, Object.fromEntries(form), error) : newCustomerPage(env, request, user, Object.fromEntries(form), error));
  if (!parsed.ok) return again(parsed.error);
  const target = id || crypto.randomUUID();
  try {
    if (id) await update(env, 'customers', `id=eq.${id}`, { ...parsed.value, updated_at: new Date().toISOString() });
    else await insert(env, 'customers', { id: target, ...parsed.value });
  } catch (_) {
    return again('Het opslaan is niet gelukt. Probeer het opnieuw.');
  }
  return redirect(withMsg(`/admin/customers/${target}`, 'klant'));
}

export async function postWeekly(env, request, user, id, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/customers');
  const back = `/admin/customers/${id}`;
  const parsed = parseWeeklyForm(form, amsterdamToday());
  if (!parsed.ok) return customerPage(env, request, user, id, null, null, parsed.error);
  const { boxes, next, window } = parsed.value;
  try {
    const [c] = await select(env, 'customers', `select=street,postcode,city&id=eq.${id}`);
    if (!c) return redirect('/admin/customers');
    if (boxes && !(c.street && c.postcode && c.city)) return redirect(withMsg(back, 'vast_adres'));
    await rpc(env, 'set_weekly', { p_customer: id, p_boxes: boxes, p_next: next, p_window: window, p_actor: user });
  } catch (_) {
    return redirect(withMsg(back, 'mislukt'));
  }
  return redirect(withMsg(back, boxes ? 'vast' : 'vast_gestopt'));
}

export async function postPrice(env, request, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/customers');
  const price = parsePrice(form.get('price'));
  if (Number.isNaN(price)) return redirect(withMsg('/admin/customers', 'prijs_fout'));
  try {
    await update(env, 'settings', 'id=eq.1', { [form.get('kind') === 'particulier' ? 'private_box_price_cents' : 'box_price_cents']: price });
  } catch (_) {
    return redirect(withMsg('/admin/customers', 'mislukt'));
  }
  return redirect(withMsg('/admin/customers', 'prijs'));
}

// ---------------------------------------------------------------------------------------------
// Zakelijke aanvraag handmatig aanmaken (telefoon, app, markt): komt in dezelfde lijst als de aanvragen van de website
// ---------------------------------------------------------------------------------------------
function renderManualRequest({ user, csrf, counts }, v = {}, error = null) {
  const body = `<div class="page-head"><div><h1>Aanvraag toevoegen</h1><p>Voor een bedrijf dat niet via de website aanvroeg. Daarna beoordeel je hem zoals elke aanvraag en volgt de offerte.</p></div></div>
${error ? flash(error, 'err') : ''}
<form method="post" action="/admin/business/new" data-once class="card card__pad card--narrow stack">${csrfField(csrf)}
<h2>Bedrijf</h2>
${input('company', 'Bedrijfsnaam', v, 'maxlength="120" required')}
<div class="form-grid">${input('name', 'Contactpersoon', v, 'maxlength="120" required')}${input('email', 'E-mailadres', v, 'type="email" maxlength="200" required', 'Hierop komen de offerte en de factuur.')}</div>
<div class="form-grid">${input('phone', 'Telefoon', v, 'type="tel" maxlength="40"')}${typeSelect(v)}</div>
<h2>Bezorgadres</h2>${addressFields(v, 'required')}
<h2>Wat ze willen</h2>
<div class="form-grid">${input('boxes', 'Dozen bitterballen', v, 'type="number" min="0" max="999" inputmode="numeric" data-step', '1 doos = 54 bitterballen')}${input('kroket_boxes', 'Dozen kroketten', v, 'type="number" min="0" max="999" inputmode="numeric" data-step')}</div>
${input('wanted_date', 'Gewenste dag', v, 'type="date"', 'Kies de dag in de kalender. Leeg = nog niet bekend. Een dag in het verleden mag, voor een bestelling die al geleverd is.')}
<label class="check"><input type="checkbox" name="weekly"${v.weekly ? ' checked' : ''}> Elke week op deze dag (vaste afname)</label>
${textarea('message', 'Opmerking', v, 3000)}
<div class="dock"><button class="btn btn--primary" type="submit">Aanvraag opslaan</button></div></form>`;
  return layout('Aanvraag toevoegen', body, { user, csrf, active: 'business', counts, back: ['/admin/business', 'Zakelijk'], status: error ? 400 : 200 });
}

export async function manualRequestPage(env, request, user) {
  return renderManualRequest({ user, ...(await chrome(env, request)) });
}

export async function postManualRequest(env, request, user, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/business');
  const f = (k, n = 200) => clean(form.get(k) ?? '', n);
  const n = Number(f('boxes', 4) || 0);
  const k = Number(f('kroket_boxes', 4) || 0);
  const postcode = normPostcode(f('postcode', 9));
  const retry = async (error) => renderManualRequest({ user, ...(await chrome(env, request)) }, Object.fromEntries(form), error);
  if (!f('company', 120) || !f('name', 120) || !EMAIL.test(f('email'))) return retry('Vul een bedrijfsnaam, een contactpersoon en een geldig e-mailadres in.');
  if (!f('street', 160) || !postcode || !f('city', 100)) return retry('Het bezorgadres is niet compleet (straat, postcode en plaats).');
  if (!(Number.isInteger(n) && Number.isInteger(k) && n >= 0 && k >= 0 && n <= 999 && k <= 999 && n + k >= 1)) return retry('Vul bij minstens één product het aantal dozen in.');
  const day = f('wanted_date', 10);
  const weekly = form.get('weekly') === 'on';
  if (day && !isYmd(day)) return retry('De gewenste dag klopt niet.');
  if (day && day < amsterdamToday()) return retry('De gewenste dag ligt al in het verleden. Kies vandaag of een dag later.');
  if (weekly && !day) return retry('Kies de eerste dag van de vaste afname in de kalender.');
  const long = day && new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${day}T12:00:00`));
  const wantedDay = !day ? '' : weekly ? `elke week op ${long.split(' ')[0]}, vanaf ${long.slice(long.indexOf(' ') + 1)}` : long;
  const id = crypto.randomUUID();
  try {
    await insert(env, 'business_requests', {
      id, type: 'zakelijk', kind: 'bestelling', source: 'handmatig', status: 'in_gesprek', handled_by: user,
      name: f('name', 120), email: f('email'), company: f('company', 120), phone: f('phone', 40), business_type: f('business_type', 60),
      street: f('street', 160), postcode, city: f('city', 100), boxes: n || null, kroket_boxes: k || null, wanted_day: wantedDay,
      message: f('message', 3000)
    });
  } catch (_) { return retry('Opslaan is niet gelukt. Is de database bijgewerkt (migratie 0015)?'); }
  return redirect(withMsg(`/admin/orders/new?aanvraag=${id}`, 'aanvraag_gemaakt'));
}
