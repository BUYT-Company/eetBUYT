// Offerte en factuur: bedragen, bevroren inhoud (snapshot) en de opmaak volgens het sjabloon van 17 dec 2026.
// Zonder database en zonder netwerk, zodat de bedragen goed te testen zijn. De opmaak komt altijd uit de snapshot:
// wat eenmaal is uitgegeven verandert dus niet, ook niet als de bestelling of de klant later wijzigt.
import logo from './docLogo.js';
import { qrSvg } from './qr.js';
import { PAY_DAYS } from './b2b.js';
import { PRODUCTS, PRODUCT_KEYS, orderProducts } from './products.js';
import { EMAIL } from './input.js';

export const VAT_RATE = 9; // ganzenbitterballen en bezorging: 9% (zoals in het sjabloon)
export const QUOTE_DAYS = 14;
export const DEFAULT_DELIVERY_CENTS = 600; // indicatie TringTring uit het sjabloon, per factuur aan te passen
export const SELLER = {
  name: 'BUYT', legal: 'eetBUYT VOF', street: 'Vondelstraat 130, 1054 GS Amsterdam', mail: 'orders@eetbuyt.nl', site: 'eetbuyt.nl',
  kvk: '42196561', vat: 'NL870134735B01', iban: 'NL52 INGB 0121 9785 24', ibanName: 'eetBUYT'
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const eur = (cents) => `€ ${(cents / 100).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const longDate = (ymd) => new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd}T12:00:00Z`));
export const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Bedragen: per regel afgerond op centen, btw over het subtotaal (zoals in het sjabloon: 96,00 → 8,64).
export function totals(lines) {
  const subtotal = lines.reduce((n, l) => n + (l.amount_cents || 0), 0);
  const vat = Math.round((subtotal * VAT_RATE) / 100);
  return { subtotal_cents: subtotal, vat_cents: vat, total_cents: subtotal + vat };
}

const customerOf = (o, c) => ({
  company: o.customer_name, contact: o.contact_name || '', street: c?.invoice_address ? '' : o.street, postcode: c?.invoice_address ? '' : o.postcode,
  city: c?.invoice_address ? '' : o.city, address: c?.invoice_address || '', kvk: c?.kvk || '', email: c?.invoice_email || o.email,
  ...(c?.customer_type === 'particulier' ? { private: true } : {})
});

// De bestelling (met regels) → de inhoud van een offerte. Eén regel per product (bitterbal, kroket); bezorging volgt op de factuur.
const priced = (order) => {
  const have = orderProducts(order);
  const keys = PRODUCT_KEYS.filter((k) => have[k]);
  if (!keys.length || keys.some((k) => have[k].unit == null)) throw new Error('needs_price');
  return keys.map((k) => ({ k, qty: have[k].qty, unit: have[k].unit }));
};
const boxCount = (lines) => lines.filter((l) => l.product).reduce((n, l) => n + l.qty, 0);

export function quoteSnapshot(order, customer, { today, requestedOn = '', delivery = true }) {
  const lines = priced(order).map(({ k, qty, unit }) => ({ product: k, desc: PRODUCTS[k].doc, sub: PRODUCTS[k].sub, qty, unit_cents: unit, amount_cents: qty * unit }));
  if (delivery) lines.push({ desc: 'Bezorgkosten via TringTring', sub: `Afhankelijk van route en moment; indicatie ca. ${eur(DEFAULT_DELIVERY_CENTS)} excl. btw`, qty: 1, unit_cents: null, amount_cents: null });
  return {
    delivery_fee: delivery, kind: 'offerte', date: today, valid_until: addDays(today, QUOTE_DAYS), requested_on: requestedOn, customer: customerOf(order, customer),
    order_number: order.order_number, boxes: boxCount(lines), lines, ...totals(lines)
  };
}

// De offerte → de inhoud van de factuur. batches: { bitterbal: 'KR-1', kroket: 'KR-2' } (batchnummers van Krokant per product).
export function invoiceSnapshot(order, customer, quote, { today, deliveredOn, deliveryCents, batches = {} }) {
  const lines = priced(order).map(({ k, qty, unit }) => ({
    product: k, desc: PRODUCTS[k].doc, sub: `${PRODUCTS[k].sub} · bezorging ${order.street}, ${order.city}`, batch: batches[k] || '', qty, unit_cents: unit, amount_cents: qty * unit
  }));
  if (deliveryCents > 0) lines.push({ desc: 'Bezorgkosten via TringTring', sub: `Levering ${longDate(deliveredOn)}`, qty: 1, unit_cents: deliveryCents, amount_cents: deliveryCents });
  return {
    kind: 'factuur', date: today, delivered_on: deliveredOn, due_on: addDays(today, PAY_DAYS), quote_number: quote?.number || quote?.snapshot?.number || '', customer: customerOf(order, customer),
    order_number: order.order_number, boxes: boxCount(lines), lines, ...totals(lines)
  };
}

// De laatste controle voordat een factuur de deur uit gaat. blockers: niet versturen; warnings: mag, maar kijk even.
// levels: { bitterbal: 134, kroket: 20 } (voorraad nu); quote: de offerte waar de factuur op volgt (of null).
export function auditInvoice({ snapshot: s, order, quote, levels, today }) {
  const blockers = [];
  const warnings = [];
  const c = s.customer || {};
  if (!EMAIL.test(c.email || '')) blockers.push('Het e-mailadres van de klant klopt niet.');
  if (!(c.address || (c.street && c.postcode && c.city))) blockers.push('Het factuuradres is niet compleet.');
  if (!(s.total_cents > 0)) blockers.push('Het totaalbedrag is nul.');
  if (!s.delivered_on) blockers.push('De leverdatum ontbreekt.');
  for (const l of s.lines.filter((x) => x.product)) {
    if (!l.batch) blockers.push(`Het batchnummer van de ${PRODUCTS[l.product].label.toLowerCase()} ontbreekt.`);
    if ((levels?.[l.product] ?? 0) < l.qty) warnings.push(`Voorraad ${PRODUCTS[l.product].label.toLowerCase()}: ${levels?.[l.product] ?? 0} dozen, deze factuur is voor ${l.qty}.`);
  }
  if (!quote) { if (!c.private) warnings.push('Er is geen offerte aan deze factuur gekoppeld.'); }
  else if (quote.status !== 'akkoord') warnings.push('De offerte staat nog niet op akkoord.');
  // De factuur gaat direct na akkoord uit (cashflow), dus een leverdatum in de toekomst is normaal; alleen een ontbrekende afspraak is het melden waard.
  if (order && !order.delivery_date) warnings.push('Er is nog geen bezorgdag afgesproken; de factuur noemt alleen de factuurdatum als leverdatum.');
  if (!s.lines.some((l) => !l.product) && quote?.snapshot?.delivery_fee !== false) warnings.push('Er staan geen bezorgkosten op de factuur.');
  return { blockers, warnings };
}

const CSS = `:root{--green:#004C3B;--ink:#111;--muted:#555;--line:#d9d9d9;--soft:#f4f4f4}*{box-sizing:border-box}
body{margin:0;background:#e9e9e9;font-family:Arial,Helvetica,sans-serif;color:var(--ink);font-size:10pt;line-height:1.4}
.page{width:210mm;min-height:297mm;margin:12mm auto;padding:18mm 18mm 16mm;background:#fff;position:relative;display:flex;flex-direction:column}
header.top{display:flex;justify-content:space-between;align-items:flex-start;gap:8mm}.logo-svg{height:56px;width:auto;display:block}
.sender{text-align:right;font-size:8.5pt;color:var(--muted);line-height:1.5}.sender strong{color:var(--ink);font-size:9.5pt}
h1{font-size:20pt;margin:14mm 0 8mm;letter-spacing:1px}.addr-meta{display:flex;justify-content:space-between;gap:10mm;margin-bottom:9mm}
.label{font-size:7.5pt;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin-bottom:2px}.client{line-height:1.5}
table.meta{border-collapse:collapse;font-size:9.5pt}table.meta td{padding:1.5px 0}table.meta td:first-child{color:var(--muted);padding-right:8mm}
p.intro{margin:0 0 6mm}table.lines{width:100%;border-collapse:collapse}
table.lines th{text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);font-weight:normal;border-bottom:1.5px solid var(--ink);padding:0 0 5px}
table.lines td{padding:8px 0;border-bottom:1px solid var(--line);vertical-align:top}table.lines .num{text-align:right;white-space:nowrap;padding-left:7mm}
table.lines th:first-child,table.lines td:first-child{width:52%}table.lines .sub{color:var(--muted);font-size:8.5pt}
.totals{margin-left:auto;width:75mm;margin-top:5mm;border-collapse:collapse}.totals td{padding:3px 0}.totals td:last-child{text-align:right}
.totals tr.grand td{border-top:1.5px solid var(--ink);padding-top:6px;font-weight:bold;font-size:11.5pt}.totals .fine{font-size:8pt;color:var(--muted);padding-top:4px}
.box{margin-top:9mm;padding:5mm 6mm;background:var(--soft)}.box p{margin:0 0 2mm}.box p:last-child{margin:0}
.pay{display:flex;gap:6mm;align-items:center}.pay>div{flex:1}.pay figure{margin:0;text-align:center;font-size:7pt;color:var(--muted)}
.qr{width:30mm;height:30mm;display:block;background:#fff}.qr svg{width:100%;height:100%;display:block}.paybtn{display:inline-block;margin:2mm 0 4mm;padding:2.5mm 5mm;background:var(--green);color:#fff;text-decoration:none;border-radius:2mm;font-weight:bold}
.vink{position:relative;overflow:hidden;isolation:isolate}.vink .btn__label{position:relative;z-index:1}.vink__fill{position:absolute;inset:0;z-index:0;border-radius:inherit;background:#D8ED36;transform:scaleX(0);transform-origin:left center;pointer-events:none}.vink__check{position:absolute;inset:0;z-index:2;display:grid;place-items:center;color:#123326;opacity:0;pointer-events:none}.vink__check svg{width:22px;height:22px}.vink__check path{stroke-dasharray:1;stroke-dashoffset:1}.vink.is-done{pointer-events:none}.vink.is-done .btn__label{opacity:0}.vink.is-done .vink__fill{transform:none}.vink.is-done .vink__check{opacity:1}.vink.is-done .vink__check path{stroke-dashoffset:0}@media (prefers-reduced-motion:reduce){.vink,.vink *{transition:none}}
.acceptbtn{display:inline-block;margin:2mm 0;padding:3mm 6mm;background:var(--green);color:#fff;border:0;border-radius:2mm;font:bold 11pt Arial,Helvetica,sans-serif;cursor:pointer}.stamp{display:inline-block;border:2px solid var(--green);color:var(--green);padding:1mm 4mm;font-weight:bold;letter-spacing:1px;text-transform:uppercase}
footer.bottom{margin-top:auto;padding-top:6mm;border-top:1px solid var(--line);font-size:7.5pt;color:var(--muted);display:flex;justify-content:space-between}
.note{width:210mm;max-width:100%;margin:12mm auto 0;font-size:9pt;color:#444}
@page{size:A4;margin:0}@media print{body{background:#fff}.page{margin:0}.note,.paybtn,.acceptbtn{display:none}}
@media screen and (max-width:760px){.page{width:auto;min-height:0;margin:0;padding:6mm 5mm}.addr-meta,.pay,header.top{flex-direction:column}.sender{text-align:left}.totals{width:100%}.note{padding:0 4mm}table.lines .num{padding-left:3mm}}`;

const sender = (withIban) => `<div class="sender"><strong>${SELLER.name}</strong>, handelsnaam van ${SELLER.legal}<br>${esc(SELLER.street)}<br>${SELLER.mail} · ${SELLER.site}<br>KvK ${SELLER.kvk} · btw ${SELLER.vat}${withIban ? `<br>IBAN ${SELLER.iban} t.n.v. ${SELLER.ibanName}` : ''}</div>`;
const client = (c, label) => `<div class="client"><div class="label">${label}</div><strong>${esc(c.company)}</strong><br>${c.contact ? `t.a.v. ${esc(c.contact)}<br>` : ''}${c.address ? `${esc(c.address)}` : `${esc(c.street)}<br>${esc(c.postcode)} ${esc(c.city)}`}${c.kvk ? `<br>KvK ${esc(c.kvk)}` : ''}</div>`;
const meta = (rows) => `<table class="meta">${rows.filter(Boolean).map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</table>`;

function table(s, priceLabel) {
  const body = s.lines.map((l) => `<tr><td>${esc(l.desc)}<div class="sub">${esc(l.sub)}${l.batch ? `<br>Batch: ${esc(l.batch)} (${l.qty} ${l.qty === 1 ? 'doos' : 'dozen'})` : ''}</div></td>
<td class="num">${l.qty}</td><td class="num">${l.unit_cents == null ? 'n.t.b.' : eur(l.unit_cents)}</td><td class="num">${VAT_RATE}%</td><td class="num">${l.amount_cents == null ? 'n.t.b.' : eur(l.amount_cents)}</td></tr>`).join('');
  return `<table class="lines"><thead><tr><th>Omschrijving</th><th class="num">Aantal</th><th class="num">${priceLabel}</th><th class="num">Btw</th><th class="num">Bedrag</th></tr></thead><tbody>${body}</tbody></table>`;
}
const HAIL = '<p><strong>Let op</strong> — Ondanks zorgvuldige controle met magneetdetectie kan een bitterbal in zeldzame gevallen een hagelkorrel bevatten.</p>';
const TERMS = '<a href="https://eetbuyt.nl/voorwaarden" style="color:inherit">eetbuyt.nl/voorwaarden</a>';
const page = (title, inner, note) => `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>${CSS}</style></head><body>${note ? `<div class="note">${note}</div>` : ''}<section class="page">${inner}</section></body></html>`;
const head = (s, withIban) => `<header class="top"><div class="logo">${logo}</div>${sender(withIban)}</header>`;

const acceptBox = ({ acceptUrl, acceptedAt } = {}) => acceptedAt
  ? `<p><span class="stamp">Akkoord</span> &nbsp;Dank je wel! Je bent akkoord gegaan op ${longDate(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date(acceptedAt)))}. Wij controleren de factuur en sturen hem je met een betaallink; daarna plannen we de bezorging met je in.</p>`
  : acceptUrl
    ? `<p><strong>Akkoord?</strong> Klik op de knop; ondertekenen hoeft niet. Je kunt ook gewoon antwoorden op de e-mail met "akkoord". Daarna controleren wij de factuur en sturen we hem je met een betaallink; ook plannen we de bezorging in.</p><form method="post" action="${esc(acceptUrl)}"><button class="acceptbtn vink" type="submit"><span class="vink__fill" aria-hidden="true"></span><span class="btn__label">Akkoord met deze offerte</span><span class="vink__check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1"/></svg></span></button></form><script src="/js/vink.js"></script><script src="/js/akkoord.js"></script>`
    : '<p><strong>Akkoord?</strong> Klik op de knop op de offertepagina of antwoord op de e-mail met "akkoord"; ondertekenen hoeft niet. Daarna controleren wij de factuur en sturen we hem je met een betaallink; ook plannen we de bezorging in.</p>';

// opts.acceptUrl: toont de akkoordknop (alleen op de echte offertepagina, niet in de bewaarde kopie); opts.acceptedAt: al akkoord.
export function renderQuote(s, opts = {}) {
  const inner = `${head(s, false)}<h1>OFFERTE</h1>
<div class="addr-meta">${client(s.customer, 'Offerte voor')}${meta([['Offertenummer', s.number], ['Datum', longDate(s.date)], ['Geldig tot', longDate(s.valid_until)], s.requested_on && ['Uw aanvraag', longDate(s.requested_on)]])}</div>
<p class="intro">Bedankt voor je aanvraag! Hieronder vind je onze offerte.</p>${table(s, 'Prijs per doos')}
<table class="totals"><tr><td>Subtotaal excl. btw</td><td>${eur(s.subtotal_cents)}</td></tr><tr><td>Btw ${VAT_RATE}%</td><td>${eur(s.vat_cents)}</td></tr><tr class="grand"><td>Totaal incl. btw</td><td>${eur(s.total_cents)}</td></tr><tr><td colspan="2" class="fine">Exclusief bezorgkosten; die staan op de factuur.</td></tr></table>
<div class="box"><p><strong>Voorwaarden</strong> — Prijzen zijn exclusief btw. Deze offerte is geldig tot en met ${longDate(s.valid_until)}. Op deze offerte zijn de algemene voorwaarden van BUYT van toepassing: ${TERMS}.</p>${HAIL}
${acceptBox(opts)}</div>
<footer class="bottom"><span>${SELLER.legal} · offerte ${esc(s.number)}</span><span>Pagina 1 van 1</span></footer>`;
  return page(`Offerte ${s.number} – BUYT`, inner, 'Afdrukken als PDF: Ctrl/Cmd+P → "Opslaan als PDF".');
}

// pay: { url, paidAt (ISO), method } — paidAt gevuld = betaald; url zonder paidAt = QR en knop om te betalen.
export function renderInvoice(s, pay = {}) {
  const paid = Boolean(pay.paidAt);
  const paidDay = paid ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date(pay.paidAt)) : '';
  const payBox = paid
    ? `<p><span class="stamp">Betaald</span> &nbsp;Dank je wel! We hebben je betaling van ${eur(s.total_cents)} ontvangen op ${longDate(paidDay)}${pay.method ? ` (${esc(pay.method)})` : ''}.</p>`
    : `<div class="pay"><div><p><strong>Betaling</strong> — Graag ${eur(s.total_cents)} vóór ${longDate(s.due_on)} (${PAY_DAYS} dagen na factuurdatum) betalen met iDEAL | Wero: scan de QR-code of gebruik de knop. Liever overmaken? Dat kan op ${SELLER.iban} t.n.v. ${SELLER.ibanName}, onder vermelding van factuurnummer ${esc(s.number)}.</p>${pay.url ? `<a class="paybtn" href="${esc(pay.url)}">Nu betalen</a>` : ''}</div>${pay.url ? `<figure><div class="qr">${qrSvg(pay.url, { label: 'QR-code om de factuur te betalen' })}</div><figcaption>Scan met de camera van je telefoon</figcaption></figure>` : ''}</div>`;
  const inner = `${head(s, true)}<h1>FACTUUR</h1>
<div class="addr-meta">${client(s.customer, 'Factuur aan')}${meta([['Factuurnummer', s.number], ['Factuurdatum', longDate(s.date)], ['Leverdatum', longDate(s.delivered_on)], ['Vervaldatum', longDate(s.due_on)], s.quote_number && ['Op basis van', `Offerte ${s.quote_number}`]])}</div>
${table(s, 'Prijs per doos')}
<table class="totals"><tr><td>Subtotaal excl. btw</td><td>${eur(s.subtotal_cents)}</td></tr><tr><td>Btw ${VAT_RATE}% over ${eur(s.subtotal_cents)}</td><td>${eur(s.vat_cents)}</td></tr><tr class="grand"><td>${paid ? 'Betaald' : 'Te betalen'}</td><td>${eur(s.total_cents)}</td></tr></table>
<div class="box">${payBox}${HAIL}<p>Op deze levering zijn de algemene voorwaarden van BUYT van toepassing: ${TERMS}. Vragen over deze factuur? Mail naar ${SELLER.mail}.</p></div>
<footer class="bottom"><span>${SELLER.legal} · factuur ${esc(s.number)}</span><span>Pagina 1 van 1</span></footer>`;
  return page(`Factuur ${s.number} – BUYT`, inner, 'Afdrukken als PDF: Ctrl/Cmd+P → "Opslaan als PDF".');
}
