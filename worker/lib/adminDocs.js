// Offertes en facturen in het beheer: het archief (met bevroren kopieën), de offerte- en factuurpagina, het factuurformulier en de acties.
// Opmaak en bedragen: docs.js. Betalen en versturen: invoicePay.js. Voorraad: adminStock.js.
import { select, update, rpc } from './supabase.js';
import { esc, layout, flash, ICON } from './adminUi.js';
import { eur, fmtDateTime, fmtLongDay, amsterdamToday, isYmd, isUuid } from './adminFormat.js';
import { parsePrice, priceValue } from './b2b.js';
import { checkPost } from './adminAuth.js';
import { chrome, csrfField, redirect, withMsg, MESSAGES } from './adminOrders.js';
import { quoteSnapshot, invoiceSnapshot, renderInvoice, renderQuote, auditInvoice, DEFAULT_DELIVERY_CENTS } from './docs.js';
import { acceptQuote } from './quoteFlow.js';
import { PRODUCTS, PRODUCT_KEYS, orderProducts, orderSummary } from './products.js';
import { docBadge } from './adminDocUi.js';
import { newToken } from './shareToken.js';
import { sendDocument, settleInvoice } from './invoicePay.js';
import { siteOrigin } from './payMail.js';
import { stockLevels, lastBatches } from './stock.js';
import { clean } from './input.js';

const ORDER_COLUMNS = 'select=*,order_lines(*)';
const errPage = (user, csrf, counts, status = 500) => layout('Fout', '<p class="card card__pad error" role="alert">Dit lukte niet. Is de database bijgewerkt (migratie 0015)? Probeer het anders later opnieuw.</p>', { user, csrf, active: 'invoices', counts, status });
const log = (env, number, user, note) => rpc(env, 'add_order_event', { p_order_number: Number(number), p_type: 'note', p_actor: user, p_source: 'handmatig', p_note: note }).catch(() => {});
const orderOf = async (env, number) => {
  const [o] = await select(env, 'orders', `${ORDER_COLUMNS}&order_number=eq.${number}&channel=eq.zakelijk`);
  if (!o) return {};
  const [c] = o.customer_id ? await select(env, 'customers', `select=*&id=eq.${o.customer_id}`) : [];
  return { o, c };
};

// ------------------------------------------------------------------------------------------ archief
export async function archivePage(env, request, user, url) {
  const { csrf, counts } = await chrome(env, request);
  const quotesTab = url.searchParams.get('soort') === 'offertes';
  const msg = MESSAGES[url.searchParams.get('m')] || null;
  const today = amsterdamToday();
  let rows;
  try {
    rows = await select(env, quotesTab ? 'quotes' : 'invoices', `select=*,orders(order_number,customer_name)&order=created_at.desc&limit=300`);
  } catch (_) {
    return errPage(user, csrf, counts);
  }
  const link = quotesTab ? 'offertes' : 'facturen';
  const tr = rows.map((d) => {
    const cents = d.total_cents ?? d.snapshot?.total_cents ?? 0;
    const late = !quotesTab && d.status === 'verstuurd' && d.due_on < today;
    return `<tr><td class="c-main"><a class="row-link" href="/admin/${link}/${esc(d.id)}">${esc(d.number)}</a><span class="cell-sub">${esc(d.snapshot?.customer?.company || d.orders?.customer_name || '')}</span></td>
<td class="c-status">${docBadge(d.status, late)}</td>
<td class="c-wide" data-label="Datum:">${esc(fmtDateTime(d.created_at))}</td>
<td class="num tnum c-total" data-label="Bedrag:">${esc(eur(cents))}</td></tr>`;
  }).join('');
  const open = quotesTab ? null : rows.filter((d) => d.status === 'verstuurd');
  const paidMonth = quotesTab ? null : rows.filter((d) => d.status === 'betaald' && (d.paid_at || '').slice(0, 7) === today.slice(0, 7));
  const sum = (a) => a.reduce((n, d) => n + d.total_cents, 0);
  const body = `<div class="page-head"><div><h1>Facturen</h1><p>Alle offertes en facturen, met de kopie zoals de klant ze kreeg.</p></div>
<div class="actions page-head__tools"><a class="btn btn--sm" href="/admin/export/facturen.csv" title="Bestand voor Excel (CSV)">Facturen exporteren</a><a class="btn btn--sm" href="/admin/export/inkoop.csv">Inkoop exporteren</a></div></div>
${msg ? flash(msg[1], msg[0]) : ''}
<nav class="tabs" aria-label="Soort"><a href="/admin/facturen"${quotesTab ? '' : ' aria-current="page"'}>Facturen</a><a href="/admin/facturen?soort=offertes"${quotesTab ? ' aria-current="page"' : ''}>Offertes</a></nav>
${open ? `<section class="card kpis"><div class="kpi"><div class="kpi__label">Openstaand</div><div class="kpi__value">${esc(eur(sum(open)))}</div><div class="kpi__sub">${open.length} ${open.length === 1 ? 'factuur' : 'facturen'}</div></div>
<div class="kpi"><div class="kpi__label">Betaald deze maand</div><div class="kpi__value">${esc(eur(sum(paidMonth)))}</div><div class="kpi__sub">${paidMonth.length} ${paidMonth.length === 1 ? 'factuur' : 'facturen'}</div></div></section>` : ''}
${rows.length ? `<div class="card table-wrap"><table class="table"><thead><tr><th scope="col">${quotesTab ? 'Offerte' : 'Factuur'}</th><th scope="col">Status</th><th scope="col">Opgemaakt</th><th scope="col" class="num">Bedrag incl. btw</th></tr></thead><tbody>${tr}</tbody></table></div>`
    : `<div class="card empty"><h2>Nog geen ${quotesTab ? 'offertes' : 'facturen'}</h2><p>Maak ze op vanaf een zakelijke bestelling.</p></div>`}`;
  return layout('Facturen', body, { user, csrf, active: 'invoices', counts, up: ['/admin/more', 'Meer'] });
}

// ------------------------------------------------------------------------------------------ één offerte of factuur
// 06 12345678 of +31 6 12345678 → 31612345678 (wa.me wil cijfers met landnummer); onbekend of leeg → '' (WhatsApp vraagt dan om een contact).
export const waNumber = (p) => {
  let n = String(p || '').replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1); else if (n.startsWith('00')) n = n.slice(2); else if (n.startsWith('0')) n = `31${n.slice(1)}`;
  return /^\d{9,15}$/.test(n) ? n : '';
};
async function docPage(env, request, user, id, kind, url) {
  const table = kind === 'quote' ? 'quotes' : 'invoices';
  const { csrf, counts } = await chrome(env, request);
  const back = [`/admin/facturen${kind === 'quote' ? '?soort=offertes' : ''}`, 'Alle facturen'];
  let d;
  try { [d] = await select(env, table, `select=*,orders(order_number,customer_name,invoice_number,phone)&id=eq.${id}`); } catch (_) { return errPage(user, csrf, counts); }
  if (!d) return layout('Niet gevonden', '<div class="card empty"><h2>Niet gevonden</h2></div>', { user, csrf, active: 'invoices', counts, back, status: 404 });

  const msg = MESSAGES[url.searchParams.get('m')] || null;
  const s = d.snapshot;
  // Ter controle: een conceptfactuur krijgt eerst de laatste controle; blokkades schakelen versturen uit.
  let audit = null;
  if (kind === 'invoice' && d.status === 'concept') {
    try {
      const { o } = await orderOf(env, d.orders.order_number);
      const [quote] = d.quote_id ? await select(env, 'quotes', `select=status,snapshot&id=eq.${d.quote_id}`) : [];
      const moves = await select(env, 'stock_movements', 'select=product,boxes&limit=5000');
      audit = auditInvoice({ snapshot: s, order: o, quote, levels: stockLevels(moves), today: amsterdamToday() });
    } catch (_) { audit = { blockers: ['De controle kon niet worden uitgevoerd. Probeer het opnieuw.'], warnings: [] }; }
  }
  const act = `/admin/${kind === 'quote' ? 'offertes' : 'facturen'}/${d.id}`;
  const form = (path, label, cls = 'btn') => `<form method="post" action="${act}/${path}" data-once>${csrfField(csrf)}<button class="${cls}" type="submit">${label}</button></form>`;
  const orderNo = d.orders?.order_number;
  const publicUrl = `${siteOrigin(env)}/${kind === 'quote' ? 'offerte' : 'factuur'}/${d.token}`;
  const actions = [];
  if (kind === 'quote') {
    if (d.status === 'concept') actions.push(form('send', 'Versturen naar klant', 'btn btn--primary'));
    if (d.status === 'verstuurd') actions.push(form('akkoord', 'Klant is akkoord', 'btn btn--primary'), form('send', 'Opnieuw versturen'));
    if (d.status === 'akkoord') actions.push(`<a class="btn btn--primary" href="/admin/orders/${orderNo}/factuur">Factuur opmaken</a>`);
  } else {
    if (d.status === 'concept') actions.push(audit.blockers.length ? '<span class="btn btn--primary" aria-disabled="true">Eerst de blokkades oplossen</span>' : form('send', 'Gecontroleerd: versturen naar klant', 'btn btn--primary'));
    if (d.status === 'verstuurd') actions.push(form('paid', 'Markeer als betaald', 'btn btn--primary'), form('send', 'Opnieuw versturen'));
  }
  // Betaallink om direct te delen (kopiëren, WhatsApp, deelmenu van de telefoon): de klant betaalt sneller dan via de mail.
  let payCard = '';
  if (kind === 'invoice' && d.status === 'verstuurd') {
    const payUrl = `${siteOrigin(env)}/factuur/${d.token}/betaal`;
    const first = String(s.customer.contact || '').split(' ')[0];
    const text = `Hoi${first ? ` ${first}` : ''}, hierbij de betaallink voor factuur ${d.number} van BUYT (${eur(s.total_cents)} incl. btw): ${payUrl}`;
    payCard = `<section class="card card__pad paylink-card" data-text="${esc(text)}"><h2>Betaallink</h2><p class="hint hint--gap">Stuur de klant de link, dan kan hij meteen betalen. De factuurmail en de betaalbevestiging gaan gewoon mee.</p>
<input class="input paylink" readonly value="${esc(payUrl)}" aria-label="Betaallink" autocomplete="off">
<div class="actions actions--top"><button class="btn btn--sm btn--primary" type="button" data-copy>Kopieer link</button><a class="btn btn--sm" href="https://wa.me/${waNumber(d.orders?.phone)}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">WhatsApp</a><button class="btn btn--sm" type="button" data-share hidden>Delen</button></div></section>`;
  }
  const rows = s.lines.map((l) => `<tr><td><strong class="tnum">${l.qty}×</strong> ${esc(l.desc)}<span class="cell-sub">${esc(l.sub)}${l.batch ? ` · batch ${esc(l.batch)}` : ''}</span></td><td class="r tnum">${l.amount_cents == null ? 'n.t.b.' : esc(eur(l.amount_cents))}</td></tr>`).join('');
  const body = `<div class="page-head"><div><h1>${kind === 'quote' ? 'Offerte' : 'Factuur'} ${esc(d.number)} ${docBadge(d.status, kind === 'invoice' && d.status === 'verstuurd' && d.due_on < amsterdamToday())}</h1><p>${esc(s.customer.company)} · opgemaakt op ${esc(fmtDateTime(d.created_at))}</p></div>${actions.length ? `<div class="actions dock">${actions.join('')}</div>` : ''}</div>
${msg ? flash(msg[1], msg[0]) : ''}
${audit ? auditPanel(audit, s) : ''}
<div class="detail"><div class="stack">${payCard}<section class="card card__pad"><h2>Inhoud</h2><table class="lines"><tbody>${rows}</tbody></table>
<div class="total"><span>Subtotaal excl. btw</span><span class="tnum">${esc(eur(s.subtotal_cents))}</span></div><div class="total"><span>Btw 9%</span><span class="tnum">${esc(eur(s.vat_cents))}</span></div><div class="total"><span>Totaal incl. btw</span><span class="tnum">${esc(eur(s.total_cents))}</span></div>
<div class="actions actions--top"><a class="btn btn--sm" href="${act}/kopie" target="_blank" rel="noopener">Bekijk kopie</a>${d.status !== 'concept' && d.status !== 'vervallen' ? `<a class="btn btn--sm" href="/admin/documenten/${kind === 'quote' ? 'offertes' : 'facturen'}/${esc(d.number)}.pdf">Download PDF</a>` : ''}${kind === 'invoice' && d.status === 'betaald' ? `<a class="btn btn--sm" href="/admin/documenten/facturen/${esc(d.number)}-betaald.pdf">Download PDF (betaald)</a>` : ''}${orderNo ? `<a class="btn btn--sm" href="/admin/orders/${orderNo}">Naar bestelling BUYT-${orderNo}</a>` : ''}</div></section></div>
<div class="stack"><section class="card card__pad"><h2>Gegevens</h2><dl class="dl">
<dt>Klant</dt><dd>${esc(s.customer.company)}<span class="cell-sub">${esc(s.customer.email)}</span></dd>
${d.sent_at ? `<dt>Verstuurd</dt><dd>${esc(fmtDateTime(d.sent_at))}</dd>` : '<dt>Verstuurd</dt><dd>Nog niet</dd>'}
${kind === 'quote' ? `<dt>Geldig tot</dt><dd>${esc(fmtLongDay(s.valid_until))}</dd>${d.accepted_at ? `<dt>Akkoord</dt><dd>${esc(fmtDateTime(d.accepted_at))}${d.accepted_via ? `<span class="cell-sub">${{ knop: 'via de knop op de offertepagina', mail: 'per mail beantwoord', beheer: 'handmatig in het beheer gezet' }[d.accepted_via]}</span>` : ''}</dd>` : ''}`
    : `<dt>Leverdatum</dt><dd>${esc(fmtLongDay(s.delivered_on))}</dd><dt>Uiterlijk</dt><dd>${esc(fmtLongDay(d.due_on))}</dd>${d.sent_by ? `<dt>Gecontroleerd door</dt><dd>${esc(d.sent_by)}</dd>` : ''}
${d.status === 'betaald' ? `<dt>Betaald op</dt><dd>${esc(fmtDateTime(d.paid_at))}${d.paid_method ? ` · ${esc(d.paid_method)}` : ''}<span class="cell-sub">${d.paid_mail_sent_at ? 'Bevestiging naar de klant verstuurd' : 'Geen bevestiging verstuurd'}</span></dd>` : ''}`}
${d.status !== 'concept' ? `<dt>Link voor de klant</dt><dd><a href="${esc(publicUrl)}">${esc(publicUrl.replace('https://', ''))}</a>${kind === 'invoice' && d.status === 'verstuurd' ? '<span class="cell-sub">De QR-code op de factuur opent deze link.</span>' : ''}</dd>` : ''}
</dl></section>
${kind === 'quote' && d.status === 'concept' && orderNo ? `<section class="card card__pad"><h2>Bezorgkosten</h2><form method="post" action="/admin/orders/${orderNo}/offerte" data-once class="stack">${csrfField(csrf)}<input type="hidden" name="delivery_form" value="1"><label class="check"><input type="checkbox" name="delivery"${s.delivery_fee !== false ? ' checked' : ''}> Bezorgkosten via TringTring vermelden</label><p class="hint">Uit: de offerte en de factuur noemen dan geen bezorgkosten. De offerte wordt opnieuw opgemaakt; deze versie vervalt.</p><button class="btn btn--sm" type="submit">Opnieuw opmaken</button></form></section>` : ''}
${kind === 'invoice' && d.status === 'concept' ? `<details class="more"><summary>Concept verwijderen</summary><div class="more__body">${form('void', 'Concept laten vervallen', 'btn btn--danger')}<p class="hint">Het nummer blijft in de lijst staan als vervallen, zodat de nummering doorloopt.</p></div></details>` : ''}</div></div>`;
  return layout(`${kind === 'quote' ? 'Offerte' : 'Factuur'} ${d.number}`, body, { user, csrf, active: 'invoices', counts, back });
}
export const quotePage = (env, request, user, id, url) => docPage(env, request, user, id, 'quote', url);
export const invoicePage = (env, request, user, id, url) => docPage(env, request, user, id, 'invoice', url);

const auditPanel = ({ blockers, warnings }, s) => `<section class="card card__pad audit" aria-labelledby="audit-h"><h2 id="audit-h">Ter controle</h2>
<p class="hint hint--gap">Laatste controle voordat de factuur naar ${esc(s.customer.email)} gaat. Eén beheerder klikt daarna op versturen.</p>
<ul class="audit__list">${blockers.map((b) => `<li class="audit__item audit__item--block"><strong>Oplossen:</strong> ${esc(b)}</li>`).join('')}${warnings.map((w) => `<li class="audit__item audit__item--warn"><strong>Let op:</strong> ${esc(w)}</li>`).join('')}${!blockers.length && !warnings.length ? '<li class="audit__item audit__item--ok">Alles klopt: adres, bedrag, batch, voorraad en offerte.</li>' : ''}</ul></section>`;

// De kopie zoals de klant hem ziet: de bewaarde versie als die er is, anders opnieuw opgemaakt uit de bevroren inhoud.
export async function copyPage(env, id, kind) {
  const [d] = await select(env, kind === 'quote' ? 'quotes' : 'invoices', `select=*&id=eq.${id}`).catch(() => []);
  if (!d) return new Response('Niet gevonden', { status: 404 });
  const snap = { ...d.snapshot, number: d.number };
  const origin = siteOrigin(env);
  const html = d.html || (kind === 'quote' ? renderQuote(snap) : renderInvoice(snap, d.status === 'betaald' ? { paidAt: d.paid_at } : { url: `${origin}/factuur/${d.token}/betaal` }));
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'" } });
}

// ------------------------------------------------------------------------------------------ factuurformulier
const input = (name, label, v, attrs = '', hint = '') => `<div class="field"><label for="${name}">${label}</label><input class="input" id="${name}" name="${name}" value="${esc(v[name] ?? '')}" ${attrs}>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;

export async function invoiceFormPage(env, request, user, number, v = null, error = null) {
  const { csrf, counts } = await chrome(env, request);
  let o; let moves;
  try {
    ({ o } = await orderOf(env, number));
    moves = await select(env, 'stock_movements', 'select=at,kind,boxes,batch,product&order=at.desc&limit=5000');
  } catch (_) { return errPage(user, csrf, counts); }
  if (!o || o.is_sample || o.status === 'geannuleerd') return layout('Niet gevonden', '<div class="card empty"><h2>Bestelling niet gevonden</h2></div>', { user, csrf, active: 'orders', counts, status: 404 });
  const today = amsterdamToday();
  const have = orderProducts(o);
  const levels = stockLevels(moves);
  const last = lastBatches(moves);
  const val = v || { date: today, delivered: o.delivery_date && o.delivery_date <= today ? o.delivery_date : today, delivery: priceValue(DEFAULT_DELIVERY_CENTS), ...Object.fromEntries(PRODUCT_KEYS.map((k) => [`batch_${k}`, last[k]])) };
  const short = PRODUCT_KEYS.filter((k) => have[k] && levels[k] < have[k].qty);
  const body = `<div class="page-head"><div><h1>Factuur opmaken</h1><p>BUYT-${o.order_number} · ${esc(o.customer_name)} · ${esc(orderSummary(o))}</p></div></div>
${error ? flash(error, 'err') : ''}
${short.length ? flash(`Let op: ${short.map((k) => `${levels[k]} dozen ${PRODUCTS[k].label.toLowerCase()} op voorraad, deze factuur is voor ${have[k].qty}`).join('; ')}. Lees eerst de inkoopfactuur van Krokant in onder Voorraad.`, 'err') : ''}
<form method="post" action="/admin/orders/${o.order_number}/factuur" data-once class="card card__pad card--narrow stack">${csrfField(csrf)}
<div class="form-grid">${input('date', 'Factuurdatum', val, 'type="date" required')}${input('delivered', 'Leverdatum', val, 'type="date" required')}</div>
<div class="form-grid">${input('delivery', 'Bezorgkosten TringTring (excl. btw)', val, 'inputmode="decimal" maxlength="12" placeholder="6,00"', 'Leeg of 0 = geen bezorgkosten op de factuur.')}</div>
<div class="form-grid">${PRODUCT_KEYS.filter((k) => have[k]).map((k) => input(`batch_${k}`, `Batchnummer ${PRODUCTS[k].label.toLowerCase()}`, val, 'maxlength="60"', 'Komt op de factuur. Voorgevuld met de laatste inkoop.')).join('')}</div>
<p class="hint">De factuur krijgt een betaallink en QR-code voor iDEAL | Wero. Je ziet hem eerst als concept en verstuurt hem daarna.</p>
<div class="dock"><button class="btn btn--primary" type="submit">Factuur opmaken</button></div></form>`;
  return layout('Factuur opmaken', body, { user, csrf, active: 'orders', counts, back: [`/admin/orders/${o.order_number}`, 'Terug'], status: error ? 400 : 200 });
}

// ------------------------------------------------------------------------------------------ acties
const toOrders = () => redirect('/admin/orders');

export async function postQuoteCreate(env, request, user, number, form) {
  if (!(await checkPost(request, env, form))) return toOrders();
  const back = `/admin/orders/${number}`;
  try {
    const { o, c } = await orderOf(env, number);
    if (!o || o.is_sample || o.status === 'geannuleerd') return redirect(withMsg(back, 'geen_wijziging'));
    if (c?.customer_type === 'particulier') return redirect(withMsg(back, 'geen_offerte_particulier'));
    const [req] = await select(env, 'business_requests', `select=created_at&order_number=eq.${number}`);
    let snapshot;
    try { snapshot = quoteSnapshot(o, c, { delivery: form.get('delivery_form') ? form.get('delivery') === 'on' : true, today: amsterdamToday(), requestedOn: req ? amsterdamToday(new Date(req.created_at)) : '' }); } catch (_) { return redirect(withMsg(back, 'geen_prijs')); }
    const made = await rpc(env, 'issue_quote', { p: { order_id: o.id, token: newToken(), snapshot } });
    await log(env, number, user, `Offerte ${made.number} opgemaakt`);
    return redirect(withMsg(`/admin/offertes/${made.id}`, 'offerte_gemaakt'));
  } catch (_) { return redirect(withMsg(back, 'mislukt')); }
}

export async function postInvoiceCreate(env, request, user, number, form) {
  if (!(await checkPost(request, env, form))) return toOrders();
  const f = (k, n = 60) => clean(form.get(k) ?? '', n);
  const redo = (error) => invoiceFormPage(env, request, user, number, { date: f('date', 10), delivered: f('delivered', 10), delivery: f('delivery', 12), ...Object.fromEntries(PRODUCT_KEYS.map((k) => [`batch_${k}`, f(`batch_${k}`)])) }, error);
  const delivery = parsePrice(f('delivery', 12));
  if (!isYmd(f('date', 10)) || !isYmd(f('delivered', 10))) return redo('Vul een factuurdatum en een leverdatum in.');
  if (Number.isNaN(delivery)) return redo('De bezorgkosten kloppen niet. Schrijf ze bijvoorbeeld als 6,00.');
  try {
    const { o, c } = await orderOf(env, number);
    if (!o || o.is_sample || o.status === 'geannuleerd') return toOrders();
    const [quote] = await select(env, 'quotes', `select=*&order_id=eq.${o.id}&status=in.(akkoord,verstuurd,concept)&order=created_at.desc&limit=1`);
    const snapshot = invoiceSnapshot(o, c, quote, { today: f('date', 10), deliveredOn: f('delivered', 10), deliveryCents: delivery || 0, batches: Object.fromEntries(PRODUCT_KEYS.map((k) => [k, f(`batch_${k}`)])) });
    const made = await rpc(env, 'issue_invoice', { p: { order_id: o.id, quote_id: quote?.id || '', token: newToken(), snapshot, boxes: snapshot.boxes, total_cents: snapshot.total_cents, issued_on: snapshot.date, due_on: snapshot.due_on } });
    await log(env, number, user, `Factuur ${made.number} opgemaakt`);
    return redirect(withMsg(`/admin/facturen/${made.id}`, 'factuur_gemaakt'));
  } catch (e) {
    if (e.detail?.message === 'invoice_exists') return redirect(withMsg(`/admin/orders/${number}`, 'factuur_bestaat'));
    if (/needs_price/.test(e.message)) return redirect(withMsg(`/admin/orders/${number}`, 'geen_prijs'));
    return redo('Het opmaken is niet gelukt. Probeer het opnieuw.');
  }
}

// Eén dispatcher voor de knoppen op de offerte- en factuurpagina (verstuur, akkoord, betaald, laten vervallen).
export async function postDocAction(env, request, user, kind, id, action, form) {
  if (!(await checkPost(request, env, form)) || !isUuid(id)) return toOrders();
  const table = kind === 'quote' ? 'quotes' : 'invoices';
  const base = `/admin/${kind === 'quote' ? 'offertes' : 'facturen'}/${id}`;
  try {
    const [d] = await select(env, table, `select=*,orders(order_number)&id=eq.${id}`);
    if (!d) return toOrders();
    const n = d.orders?.order_number;
    if (action === 'send' && ['concept', 'verstuurd'].includes(d.status)) {
      if (kind === 'invoice' && d.status === 'concept') {
        // De laatste controle staat op de server, niet alleen op het scherm: met blokkades gaat er niets uit.
        const [o] = await select(env, 'orders', `select=status&id=eq.${d.order_id}`);
        const [q] = d.quote_id ? await select(env, 'quotes', `select=status,snapshot&id=eq.${d.quote_id}`) : [];
        const moves = await select(env, 'stock_movements', 'select=product,boxes&limit=5000');
        if (auditInvoice({ snapshot: d.snapshot, order: o, quote: q, levels: stockLevels(moves), today: amsterdamToday() }).blockers.length) return redirect(withMsg(base, 'controle_blokkade'));
      }
      if (!(await sendDocument(env, kind, d, user))) return redirect(withMsg(base, 'mail_mislukt'));
      if (kind === 'invoice') await update(env, 'orders', `id=eq.${d.order_id}`, { invoice_number: d.number, invoiced_on: d.issued_on });
      await log(env, n, user, `${kind === 'quote' ? 'Offerte' : 'Factuur'} ${d.number} verstuurd naar ${d.snapshot.customer.email}`);
      return redirect(withMsg(base, kind === 'quote' ? 'offerte_verstuurd' : 'factuur_verstuurd'));
    }
    if (action === 'akkoord' && kind === 'quote' && d.status === 'verstuurd') {
      const { invoice } = await acceptQuote(env, d, 'beheer', user);
      return redirect(withMsg(invoice ? `/admin/facturen/${invoice.id}` : base, invoice ? 'offerte_akkoord_factuur' : 'offerte_akkoord'));
    }
    if (action === 'paid' && kind === 'invoice' && d.status === 'verstuurd') {
      await settleInvoice(env, d, { method: 'banktransfer', actor: user });
      await log(env, n, user, `Factuur ${d.number} met de hand als betaald gemarkeerd`);
      return redirect(withMsg(base, 'factuur_betaald'));
    }
    if (action === 'void' && kind === 'invoice' && d.status === 'concept') {
      await update(env, 'invoices', `id=eq.${id}&status=eq.concept`, { status: 'vervallen' });
      return redirect(withMsg(`/admin/orders/${n}`, 'factuur'));
    }
  } catch (_) { return redirect(withMsg(base, 'mislukt')); }
  return redirect(base);
}

