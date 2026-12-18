// Beheer lokaal bekijken met verzonnen gegevens: node --watch worker/test/beheer-lokaal.mjs (poort 8130).
// Geen echte database, geen login en geen mail: alle aanroepen naar buiten worden hier opgevangen.
import { registerHooks } from 'node:module';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

registerHooks({
  load: (url, ctx, next) => next(url, url.endsWith('.json') ? { ...ctx, importAttributes: { type: 'json' } } : ctx)
});
const worker = (await import('../index.js')).default;
const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const COMPANIES = [['Café Voorbeeld', 'Amsterdam', 'Sam de Test'], ['Restaurant De Proefpolder', 'Amsterdam', 'Robin Testers'], ['Hotel Fictief aan de Amstel', 'Amsterdam', 'Alex Proef'], ['Cateraar Verzonnen & Zonen', 'Haarlem', 'Kim Demo'], ['Festival Nergenshuizen', 'Utrecht', 'Noa Voorbeeld']];
const customers = COMPANIES.map(([company, city, contact_name], i) => ({
  id: uuid(i + 1), company, city, contact_name, email: `info${i}@example.com`, phone: '+31 20 000 00 0' + i, business_type: ['Café', 'Restaurant', 'Hotel', 'Catering', 'Evenement'][i],
  street: `Teststraat ${i + 10}`, postcode: '1012 AB', invoice_email: '', invoice_address: '', kvk: '', box_price_cents: null, note: '',
  next_action: i === 1 ? 'Bellen over de eerste week' : '', next_action_date: i === 1 ? day(-2) : null,
  customer_type: i === 4 ? 'particulier' : 'zakelijk', weekly_boxes: i === 0 ? 4 : null, weekly_next: i === 0 ? day(9) : null, weekly_window: i === 0 ? '10:00-12:00' : ''
}));
const STATUSES = ['nieuw', 'nieuw', 'klaargemaakt', 'klaargemaakt', 'onderweg', 'bezorgd', 'bezorgd', 'bezorgd', 'geannuleerd', 'nieuw', 'bezorgd', 'bezorgd'];
const orders = STATUSES.map((status, i) => {
  const c = customers[i % 5];
  const qty = [3, 12, 1, 6, 2][i % 5];
  return {
    id: uuid(100 + i), order_number: 1040 + i, channel: 'zakelijk', customer_id: c.id, customer_name: c.company, contact_name: c.contact_name, email: c.email, phone: c.phone,
    street: c.street, postcode: c.postcode, city: c.city, status, total_estimate_cents: qty * 4500, total_final_cents: null, is_indicative: false, has_unpriced: i === 1,
    delivery_date: i === 9 ? null : status === 'bezorgd' ? day(-3 - i) : day(i < 3 ? 0 : 2), delivery_window: i % 2 ? '10:00-12:00' : '14:00-16:00',
    created_at: new Date(Date.now() - (i * 1.4 + 0.1) * 86400000).toISOString(), is_sample: i === 2, weekly: i === 0, mollie_status: null, mollie_payment_id: null,
    invoiced_on: i === 5 ? day(-12) : i === 6 ? day(-3) : i === 7 ? day(-20) : null, invoice_paid_on: i === 7 ? day(-15) : null, invoice_number: i > 4 && i < 8 ? `2026-0${i}` : '',
    note: i === 0 ? 'Leveren via de achterdeur, bel even aan bij de keuken.' : '', lat: null, lng: null,
    order_lines: [{ qty, name: 'Ganzenbitterbal', product_id: 'ganzenbitterbal', unit_price_cents: i === 1 ? null : 4500, price_label: '' }, ...(i === 3 ? [{ qty: 4, name: 'Ganzenkroket', product_id: 'ganzenkroket', unit_price_cents: 4000, price_label: '' }] : [])]
  };
});
const ask = (n, kind, status, extra) => ({ id: uuid(200 + n), type: 'zakelijk', kind, status, created_at: new Date(Date.now() - n * 7e6).toISOString(), name: 'Jo Testpersoon', email: 'jo@example.com', phone: '+31 20 000 00 99', company: '', street: '', postcode: '', city: '', message: '', boxes: null, wanted_day: '', business_type: '', order_number: null, handled_by: '', ...extra });
const business_requests = [
  ask(1, 'bestelling', 'nieuw', { company: 'Bistro Bestaat Niet', boxes: 5, street: 'Proefplein 1', postcode: '1017 AA', city: 'Amsterdam', wanted_day: 'Donderdag', business_type: 'Restaurant', message: 'Graag voor 11 uur, dan is de keuken nog rustig.' }),
  ask(2, 'samenwerken', 'nieuw', { message: 'Ik beheer een stuk polder en wil graag meedenken over wat er met de ganzen gebeurt.' }),
  ask(3, 'vraag', 'in_gesprek', { company: 'Lunchroom Fantasie', message: 'Kunnen de bitterballen ook in de airfryer?', handled_by: 'Skip' }),
  ask(4, 'bestelling', 'nieuw', { type: 'particulier', phone: '', name: 'Sam Verzonnen', email: 'sam@example.com', boxes: 3, message: 'Verjaardagsborrel op 14 maart in Amsterdam, zo\'n 60 gasten.' })
];
const db = {
  quotes: [], invoices: [], stock_movements: [{ id: uuid(901), product: 'kroket', at: new Date(Date.now() - 9 * 86400000).toISOString(), kind: 'inkoop', boxes: 32, batch: 'KR-2612-K', supplier_ref: 'KR-2026-0412', cost_cents: 128000, note: '', invoice_id: null, actor: 'Skip' }, { id: uuid(900), product: 'bitterbal', at: new Date(Date.now() - 9 * 86400000).toISOString(), kind: 'inkoop', boxes: 140, batch: 'KR-2612-A', supplier_ref: 'KR-2026-0412', cost_cents: 243000, note: '', invoice_id: null, actor: 'Skip' }],
  customers, orders, business_requests, settings: [{ id: 1, box_price_cents: 4500, private_box_price_cents: 2752 }], delivery_shares: [{ id: uuid(300), delivery_date: day(0), created_by: 'Skip', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 6e7).toISOString(), revoked_at: null, opened_count: 2 }],
  order_events: [{ id: 1, at: new Date().toISOString(), type: 'note', actor: 'Skip', source: 'handmatig', note: 'Klant belde: graag een uur later.' }, { id: 2, at: new Date().toISOString(), type: 'status', from_status: 'nieuw', to_status: 'klaargemaakt', actor: 'Skip', source: 'handmatig', note: '' }]
};
// Een verstuurde factuur van de particuliere klant, om de betaallink te bekijken.
{
  const o = orders.find((x) => x.customer_id === uuid(5));
  const lines = [{ product: 'bitterbal', desc: 'Ganzenbitterbal', sub: 'Doos van 54', batch: 'KR-2612-A', qty: 1, unit_cents: 2752, amount_cents: 2752 }];
  db.invoices.push({ id: uuid(700), number: '2026-0099', order_id: o.id, quote_id: null, token: 'testtoken0123456789abcdef', status: 'verstuurd', snapshot: { kind: 'factuur', number: '2026-0099', date: day(0), delivered_on: day(0), due_on: day(7), customer: { company: o.customer_name, contact: o.contact_name, email: o.email, street: o.street, postcode: o.postcode, city: o.city, private: true }, order_number: o.order_number, boxes: 1, lines, subtotal_cents: 2752, vat_cents: 248, total_cents: 3000 }, html: '', boxes: 1, total_cents: 3000, issued_on: day(0), due_on: day(7), created_at: new Date().toISOString(), sent_at: new Date().toISOString(), mollie_payment_id: null, mollie_status: null, paid_at: null, paid_method: null, paid_mail_sent_at: null });
}
const test = (value, op, want) => ({ in: want.slice(1, -1).split(',').includes(String(value)),  eq: String(value) === want, neq: String(value) !== want, gte: value != null && value >= want, lte: value != null && value <= want, lt: value != null && value < want, is: want === 'null' ? value == null : String(value) === want, in: want.slice(1, -1).split(',').includes(String(value)), ilike: String(value).includes(want) }[op]);
const query = (table, params) => db[table].filter((row) => [...params].every(([k, v]) => {
  if (!(k in row)) return true;
  const [, op, want] = /^([a-z]+)\.(.*)$/s.exec(v) || [];
  return !op || test(row[k], op, want);
}));
const RPC = {
  set_order_status: (p) => { const o = orders.find((x) => x.order_number === p.p_order_number); const from = o.status; o.status = p.p_to; return { changed: true, from }; },
  set_request_status: (p) => { business_requests.find((x) => x.id === p.p_id).status = p.p_to; return null; },
  save_b2b_order: () => orders[0].order_number,
  set_weekly: (p) => { console.log('SET_WEEKLY', JSON.stringify(p)); return null; },
  issue_quote: ({ p }) => { db.quotes.forEach((q) => { if (q.order_id === p.order_id && q.status !== 'akkoord') q.status = 'vervallen'; }); const number = 'OF-2026-' + String(db.quotes.length + 1).padStart(4, '0'); const id = randomUUID(); db.quotes.push({ id, number, order_id: p.order_id, token: p.token, status: 'concept', snapshot: { ...p.snapshot, number }, html: '', created_at: new Date().toISOString(), sent_at: null, accepted_at: null }); return { id, number }; },
  issue_invoice: ({ p }) => { const number = '2026-' + String(db.invoices.length + 1).padStart(4, '0'); const id = randomUUID(); db.invoices.push({ id, number, order_id: p.order_id, quote_id: p.quote_id || null, token: p.token, status: 'concept', snapshot: { ...p.snapshot, number }, html: '', boxes: p.boxes, total_cents: p.total_cents, issued_on: p.issued_on, due_on: p.due_on, created_at: new Date().toISOString(), sent_at: null, mollie_payment_id: null, mollie_status: null, paid_at: null, paid_method: null, paid_mail_sent_at: null }); return { id, number }; },
  mark_invoice_paid: (p) => { const i = db.invoices.find((x) => x.id === p.p_invoice && x.status === 'verstuurd'); if (!i) return { changed: false }; i.status = 'betaald'; i.paid_at = p.p_paid_at || new Date().toISOString(); i.paid_method = p.p_method; i.snapshot.lines.filter((l) => l.product).forEach((l) => db.stock_movements.unshift({ id: randomUUID(), product: l.product, at: i.paid_at, kind: 'verkoop', boxes: -l.qty, batch: l.batch || '', supplier_ref: '', cost_cents: null, note: 'Factuur ' + i.number, invoice_id: i.id, actor: p.p_actor })); return { changed: true }; },
  delivery_share_create: () => ({ expires_at: new Date(Date.now() + 8e7).toISOString(), revoked: 1 }),
  delivery_share_open: () => day(0)
};
let molliePaid = false;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.hostname === 'api.pdok.nl') { // adreszoeken: vaste, verzonnen antwoorden
    const doc = (straatnaam, huisnummer, postcode, woonplaatsnaam) => ({ weergavenaam: `${straatnaam} ${huisnummer}, ${postcode} ${woonplaatsnaam}`, straatnaam, huisnummer, postcode, woonplaatsnaam });
    return Response.json({ response: { docs: [doc('Dam', 1, '1012JS', 'Amsterdam'), doc('Dam', 1, '4461HV', 'Goes'), doc('Damstraat', 1, '3511JD', 'Utrecht')] } });
  }
  if (u.hostname === 'api.mollie.com') {
    const inv = db.invoices.find((i) => i.mollie_payment_id === 'tr_nep12345');
    return Response.json({ id: 'tr_nep12345', status: molliePaid ? 'paid' : 'open', method: 'ideal', paidAt: new Date().toISOString(), amount: { currency: 'EUR', value: ((inv?.total_cents || 0) / 100).toFixed(2) }, _links: { checkout: { href: 'http://localhost:8130/mollie-nep' } } });
  }
  if (u.hostname === 'api.anthropic.com') {
    // Verzonnen uitlezing van een inkoopfactuur, met één onduidelijk veld, om de controlepagina te kunnen zien.
    const day = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const out = { is_invoice: true, supplier: 'Krokant B.V.', invoice_number: 'KR-2026-0431', invoice_date: day, total_excl_vat_cents: 333900, unsure_header: [], lines: [
      { description: 'Ganzenbitterbal doos 54 stuks', product: 'bitterbal', boxes: 90, batch: 'KR-2612-B', amount_excl_vat_cents: 218700, unsure: [] },
      { description: 'Ganzenkroket doos', product: 'kroket', boxes: 36, batch: '', amount_excl_vat_cents: 115200, unsure: ['batch'] }] };
    return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(out) }] });
  }
  if (u.hostname === 'api.resend.com') { console.log('MAIL', JSON.parse(init.body).subject, '->', JSON.parse(init.body).to); return Response.json({ id: 'x' }); }
  if (u.hostname !== 'nep.test') throw new Error(`geen verkeer naar buiten: ${u.hostname}`);
  const name = u.pathname.replace('/rest/v1/', '');
  if (name.startsWith('rpc/')) return Response.json((RPC[name.slice(4)] || (() => null))(JSON.parse(init.body)));
  if (init.method === 'PATCH') return Response.json(query(name, u.searchParams).map((r) => Object.assign(r, JSON.parse(init.body))));
  if (init.method === 'POST') { db[name].push({ ...customers[0], id: randomUUID(), at: new Date().toISOString(), ...JSON.parse(init.body) }); return Response.json(null); }
  return Response.json(query(name, u.searchParams).slice(0, Number(u.searchParams.get('limit') || 5000)).map((r) => (name === 'quotes' || name === 'invoices' ? { ...r, orders: orders.find((o) => o.id === r.order_id) } : r)));
};

const TYPES = { '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html' };
const ASSETS = { async fetch(r) {
  const path = normalize(join(PUBLIC, decodeURIComponent(new URL(r.url).pathname)));
  if (!path.startsWith(normalize(PUBLIC))) return new Response('', { status: 404 });
  try { return new Response(await readFile(path), { headers: { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' } }); } catch { return new Response('', { status: 404 }); }
} };
const secret = randomUUID();
const payload = `${Date.now() + 864e5}|Skip`;
const cookie = `buyt_admin=${btoa(payload)}.${createHmac('sha256', secret).update(payload).digest('hex')}`;
const env = { SUPABASE_URL: 'https://nep.test', SUPABASE_SERVICE_ROLE_KEY: 'nep', ADMIN_SESSION_SECRET: secret, ADMIN_ACCOUNTS: '[]', ASSETS, MOLLIE_API_KEY: 'test_nep', ANTHROPIC_API_KEY: 'nep', RESEND_API_KEY: 'nep', SITE_URL: 'http://localhost:8130' };

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (req.url === '/__betaald') { molliePaid = true; const hook = await worker.fetch(new Request('http://localhost:8130/api/mollie-webhook', { method: 'POST', body: 'id=tr_nep12345' }), env, { waitUntil() {} }); res.end('webhook: ' + hook.status); return; }
  const headers = { ...req.headers, cookie };
  if (req.url.startsWith('/admin/login')) delete headers.cookie;
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const out = await worker.fetch(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body }), env, { waitUntil() {} });
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(8130, () => console.log('http://localhost:8130/admin'));
