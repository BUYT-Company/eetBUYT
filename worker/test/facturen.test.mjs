import test from 'node:test';
import assert from 'node:assert/strict';
import { totals, quoteSnapshot, invoiceSnapshot, renderInvoice, renderQuote, addDays } from '../lib/docs.js';
import { stockLevel, stockLevels, lowProducts, batchLevels, parseInkoop, parseAfboeken } from '../lib/stock.js';
import { auditInvoice } from '../lib/docs.js';
import { parseReply, verifyWebhook } from '../lib/inboundMail.js';
import { acceptQuote } from '../lib/quoteFlow.js';
import { documentPage } from '../lib/invoicePay.js';
import { qrMatrix, qrSvg } from '../lib/qr.js';
import { syncInvoicePayment } from '../lib/invoicePay.js';
import { documentEmail } from '../lib/emailTemplates.js';

const order = { order_number: 1041, customer_name: 'Youse', contact_name: 'M.A. Albers', email: 'm@example.com', street: 'Wijsmullerstraat 24', postcode: '1058 JJ', city: 'Amsterdam', order_lines: [{ qty: 2, unit_price_cents: 4500 }] };
const form = (o) => new Map(Object.entries(o));

test('bedragen kloppen met het sjabloon (96,00 + 9% = 104,64)', () => {
  assert.deepEqual(totals([{ amount_cents: 9000 }, { amount_cents: 600 }]), { subtotal_cents: 9600, vat_cents: 864, total_cents: 10464 });
  assert.deepEqual(totals([{ amount_cents: 9000 }, { amount_cents: null }]), { subtotal_cents: 9000, vat_cents: 810, total_cents: 9810 });
});

test('offerte: bezorging blijft n.t.b. en zonder prijs kan er geen offerte komen', () => {
  const q = quoteSnapshot(order, null, { today: '2026-12-14', requestedOn: '2026-12-09' });
  assert.equal(q.total_cents, 9810);
  assert.equal(q.valid_until, '2026-12-28');
  assert.equal(q.lines[1].amount_cents, null);
  assert.throws(() => quoteSnapshot({ ...order, order_lines: [{ qty: 2, unit_price_cents: null }] }, null, { today: '2026-12-14' }), /price/);
});

test('factuur: bezorgkosten, batch en vervaldatum na 7 dagen', () => {
  const s = invoiceSnapshot(order, null, { snapshot: { number: 'OF-2026-0001' } }, { today: '2026-12-18', deliveredOn: '2026-12-18', deliveryCents: 600, batches: { bitterbal: 'K-2611' } });
  assert.equal(s.total_cents, 10464);
  assert.equal(s.due_on, '2026-12-25');
  assert.equal(s.quote_number, 'OF-2026-0001');
  assert.equal(invoiceSnapshot(order, null, null, { today: '2026-12-18', deliveredOn: '2026-12-18', deliveryCents: 0, batches: {} }).lines.length, 1);
  assert.equal(addDays('2026-12-30', 7), '2027-01-06');
});

test('opmaak: klantgegevens worden afgeschermd, QR alleen zolang er te betalen valt', () => {
  const s = { ...invoiceSnapshot({ ...order, customer_name: '<script>x</script>' }, null, null, { today: '2026-12-18', deliveredOn: '2026-12-18', deliveryCents: 600, batches: { bitterbal: 'K-1' } }), number: '2026-0001' };
  const open = renderInvoice(s, { url: 'https://eetbuyt.nl/factuur/abc/betaal' });
  assert.doesNotMatch(open, /<script>x/);
  assert.match(open, /<svg[^>]*aria-label="QR-code om de factuur te betalen"/);
  assert.match(open, /Batch: K-1/);
  const paid = renderInvoice(s, { paidAt: '2026-12-19T10:00:00Z', method: 'iDEAL' });
  assert.match(paid, /Betaald/);
  assert.doesNotMatch(paid, /QR-code om/);
  assert.match(renderQuote({ ...quoteSnapshot(order, null, { today: '2026-12-14' }), number: 'OF-2026-0001' }), /OFFERTE/);
});

test('mails: offerte, factuur en betaalbevestiging', () => {
  const s = { ...invoiceSnapshot(order, null, null, { today: '2026-12-18', deliveredOn: '2026-12-18', deliveryCents: 600, batches: {} }), number: '2026-0001' };
  const paid = documentEmail('paid', s, 'https://eetbuyt.nl/factuur/x', 'https://eetbuyt.nl', { to: 'm@example.com', method: 'ideal', paidAt: '2026-12-19T10:00:00Z' });
  assert.match(paid.subject, /Betaling ontvangen: factuur 2026-0001/);
  assert.match(paid.html, /iDEAL/);
  assert.match(paid.html, /€ 104,64/);
  const inv = documentEmail('invoice', s, 'https://eetbuyt.nl/factuur/x/betaal', 'https://eetbuyt.nl', { to: 'm@example.com' });
  assert.match(inv.html, /Nu betalen/);
});

test('voorraad: per product, inkoop met beide producten en waarschuwing onder 30 dozen', () => {
  const moves = [
    { product: 'bitterbal', kind: 'inkoop', boxes: 140, batch: 'K-1', at: '2026-12-01' }, { product: 'kroket', kind: 'inkoop', boxes: 35, batch: 'K-2', at: '2026-12-01' },
    { product: 'bitterbal', kind: 'verkoop', boxes: -2, batch: 'K-1', at: '2026-12-18' }, { kind: 'proef', boxes: -3, batch: '', at: '2026-12-19' }, { product: 'kroket', kind: 'verkoop', boxes: -6, batch: 'K-2', at: '2026-12-20' }
  ];
  assert.deepEqual(stockLevels(moves), { bitterbal: 135, kroket: 29 }); // een mutatie zonder product telt als bitterbal
  assert.deepEqual(lowProducts(stockLevels(moves)), ['kroket']);
  assert.equal(lowProducts({ bitterbal: 30, kroket: 30 }).length, 0); // precies 30 is nog niet laag
  assert.equal(batchLevels(moves, 'bitterbal').find((b) => b.batch === 'K-1').level, 138);
  const ok = parseInkoop(form({ supplier_ref: 'KR-1', boxes_bitterbal: '140', batch_bitterbal: 'K-1', cost_bitterbal: '2430,00', boxes_kroket: '35', batch_kroket: 'K-2' }), '2026-12-01');
  assert.deepEqual(ok.values.map((v) => [v.product, v.boxes]), [['bitterbal', 140], ['kroket', 35]]);
  assert.equal(ok.values[0].cost_cents, 243000);
  assert.equal(parseInkoop(form({ supplier_ref: 'KR-1', boxes_bitterbal: '0', boxes_kroket: '' }), '2026-12-01').ok, false);
  assert.equal(parseInkoop(form({ supplier_ref: 'KR-1', boxes_kroket: '5', batch_kroket: '' }), '2026-12-01').ok, false);
  assert.equal(parseInkoop(form({ supplier_ref: '', boxes_kroket: '5', batch_kroket: 'x' }), '2026-12-01').ok, false);
  assert.deepEqual(parseAfboeken(form({ product: 'kroket', kind: 'promotie', boxes: '2', note: 'Proeverij' })).value, { product: 'kroket', kind: 'promotie', boxes: -2, note: 'Proeverij', batch: '' });
  assert.equal(parseAfboeken(form({ product: 'bitterbal', kind: 'correctie', boxes: '+3', note: 'Telling' })).value.boxes, 3);
  assert.equal(parseAfboeken(form({ product: 'bitterbal', kind: 'correctie', boxes: '−2', note: 'Telling' })).value.boxes, -2);
  assert.equal(parseAfboeken(form({ product: 'bitterbal', kind: 'proef', boxes: '-2', note: 'x' })).ok, false);
  assert.equal(parseAfboeken(form({ product: 'bitterbal', kind: 'proef', boxes: '2', note: '' })).ok, false);
  assert.equal(parseAfboeken(form({ product: 'worst', kind: 'proef', boxes: '2', note: 'x' })).ok, false);
});

const both = { ...order, status: 'bezorgd', order_lines: [{ qty: 2, unit_price_cents: 4500, product_id: 'ganzenbitterbal' }, { qty: 3, unit_price_cents: 4000, product_id: 'ganzenkroket' }] };

test('offerte en factuur met bitterballen én kroketten: een regel per product', () => {
  const q = quoteSnapshot(both, null, { today: '2026-12-14' });
  assert.deepEqual(q.lines.filter((l) => l.product).map((l) => [l.product, l.qty, l.amount_cents]), [['bitterbal', 2, 9000], ['kroket', 3, 12000]]);
  assert.equal(q.boxes, 5);
  assert.equal(q.lines.find((l) => l.product === 'kroket').sub, 'Doos à 21 stuks, diepvries');
  const s = invoiceSnapshot(both, null, null, { today: '2026-12-18', deliveredOn: '2026-12-18', deliveryCents: 600, batches: { bitterbal: 'K-1', kroket: 'K-2' } });
  assert.equal(s.total_cents, Math.round((9000 + 12000 + 600) * 1.09));
  assert.throws(() => quoteSnapshot({ ...both, order_lines: [...both.order_lines, { qty: 1, unit_price_cents: null, product_id: 'ganzenkroket' }] }, null, { today: '2026-12-14' }), /price/);
});

test('controle: blokkades houden de factuur tegen, waarschuwingen niet', () => {
  const customer = { company: 'Youse', email: 'm@example.com', address: 'Wijsmullerstraat 24, 1058 JJ Amsterdam' };
  const snap = (extra = {}, batches = { bitterbal: 'K-1', kroket: 'K-2' }) => ({ ...invoiceSnapshot(both, customer, null, { today: '2026-12-18', deliveredOn: '2026-12-18', deliveryCents: 600, batches }), ...extra });
  const args = { order: { status: 'bezorgd', delivery_date: '2026-12-19' }, quote: { status: 'akkoord' }, levels: { bitterbal: 50, kroket: 50 }, today: '2026-12-18' };
  assert.deepEqual(auditInvoice({ snapshot: snap(), ...args }), { blockers: [], warnings: [] });
  const bad = auditInvoice({ snapshot: snap({ customer: { ...customer, email: 'geen-mail' } }, { bitterbal: 'K-1' }), ...args });
  assert.equal(bad.blockers.length, 2); // mail en batch kroket
  const warn = auditInvoice({ snapshot: snap(), ...args, levels: { bitterbal: 1, kroket: 50 }, quote: { status: 'verstuurd' }, order: { status: 'nieuw', delivery_date: '' } });
  assert.equal(warn.blockers.length, 0);
  assert.equal(warn.warnings.length, 3); // voorraad, offerte niet akkoord, geen bezorgdag
  assert.equal(auditInvoice({ snapshot: snap({ delivered_on: '2027-01-05' }), ...args }).warnings.length, 0); // leverdatum in de toekomst is normaal
});

test('antwoord per mail: alleen een duidelijk akkoord telt', () => {
  assert.equal(parseReply('Akkoord, graag leveren op vrijdag.\n\nOp ma 14 dec schreef BUYT:\n> kunnen we akkoord krijgen?'), 'akkoord');
  assert.equal(parseReply('Ja, ga akkoord met de offerte'), 'akkoord');
  assert.equal(parseReply('Niet akkoord, het is te duur'), 'twijfel');
  assert.equal(parseReply('Nog niet akkoord, ik bel nog'), 'twijfel');
  assert.equal(parseReply('Kunnen we het bedrag nog aanpassen?'), 'twijfel');
  assert.equal(parseReply('Bedankt!\n> Klik op akkoord'), 'overig'); // "akkoord" alleen in het geciteerde stuk
});

test('mailwebhook: handtekening wordt gecontroleerd', async () => {
  const secret = 'whsec_' + btoa('geheim-geheim-geheim');
  const body = '{"type":"email.received"}';
  const now = Date.now();
  const ts = String(Math.floor(now / 1000));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('geheim-geheim-geheim'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`msg_1.${ts}.${body}`)))));
  const headers = (sg, t = ts) => new Headers({ 'svix-id': 'msg_1', 'svix-timestamp': t, 'svix-signature': sg });
  assert.equal(await verifyWebhook(secret, headers('v1,' + sig), body, now), true);
  assert.equal(await verifyWebhook(secret, headers('v1,' + sig), body + ' ', now), false);
  assert.equal(await verifyWebhook(secret, headers('v1,AAAA'), body, now), false);
  assert.equal(await verifyWebhook(secret, headers('v1,' + sig, String(Number(ts) - 3600)), body, now), false); // te oud
  assert.equal(await verifyWebhook('', headers('v1,' + sig), body, now), false);
});

test('akkoord: eerste keer zet de factuur klaar, tweede keer doet niets', async () => {
  const calls = [];
  const real = globalThis.fetch;
  const patched = [[{ id: 'q1' }], []];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url); const m = init.method || 'GET';
    calls.push(`${m} ${u.replace(/\?.*/, '').split('/').slice(-1)[0]}`);
    if (m === 'PATCH') return Response.json(patched.shift() ?? []);
    if (u.includes('/rpc/issue_invoice')) return Response.json({ id: 'inv1', number: '2026-0001' });
    if (u.includes('/rest/v1/orders')) return Response.json([{ ...both, id: 'o1', customer_id: null }]);
    return Response.json([]);
  };
  const quote = { id: 'q1', number: 'OF-2026-0001', snapshot: { order_number: 1041, customer: { company: 'Youse' } } };
  try {
    const first = await acceptQuote(env, quote, 'knop', 'klant');
    assert.equal(first.changed, true);
    assert.equal(first.invoice.number, '2026-0001');
    assert.equal(calls.filter((c) => c.includes('issue_invoice')).length, 1);
    assert.equal((await acceptQuote(env, quote, 'mail', 'klant')).changed, false);
    assert.equal(calls.filter((c) => c.includes('issue_invoice')).length, 1);
  } finally { globalThis.fetch = real; }
});

test('publieke offertepagina: knop alleen bij een open offerte; POST naar een factuur of zonder token werkt niet', async () => {
  const q = { id: 'q1', number: 'OF-2026-0001', token: 'q'.repeat(43), status: 'verstuurd', snapshot: { ...quoteSnapshot(both, null, { today: '2026-12-14' }), number: 'OF-2026-0001' } };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => (String(url).includes('/rest/v1/quotes') && (init.method || 'GET') === 'GET' ? Response.json([q]) : Response.json([]));
  const e = { ...env, SITE_URL: 'https://eetbuyt.nl' };
  try {
    const page = await documentPage(new Request(`https://eetbuyt.nl/offerte/${q.token}`), e, new URL(`https://eetbuyt.nl/offerte/${q.token}`));
    const html = await page.text();
    assert.match(html, /Akkoord met deze offerte/);
    assert.match(page.headers.get('Content-Security-Policy'), /form-action 'self'/);
    for (const [method, path] of [['POST', `/factuur/${q.token}/akkoord`], ['GET', `/offerte/${q.token}/akkoord`], ['POST', '/offerte/kort/akkoord']]) {
      const res = await documentPage(new Request(`https://eetbuyt.nl${path}`, { method }), e, new URL(`https://eetbuyt.nl${path}`));
      assert.equal(res.status, 404, `${method} ${path}`);
    }
  } finally { globalThis.fetch = real; }
});

test('QR: vaste vorm, SVG en een te lange tekst wordt geweigerd', () => {
  const m = qrMatrix('https://eetbuyt.nl/factuur/' + 'a'.repeat(43) + '/betaal');
  assert.equal(m.length % 4, 1);
  assert.ok(m[0][0] && m[0][6] && m[6][0] && !m[1][1] && m[2][2]); // zoekvierkant linksboven
  assert.match(qrSvg('x'), /^<svg[^>]+viewBox="0 0 29 29"/); // versie 1 = 21 modules + stille rand
  assert.throws(() => qrMatrix('x'.repeat(400)), /qr_too_long/);
});

// ---- betaling via Mollie: één keer afboeken, afwijkend bedrag nooit betaald ---------------------------------
function fakeServer({ invoice, payment, changed = [true] }) {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push(`${init.method || 'GET'} ${u.replace(/\?.*/, '').split('/').slice(-2).join('/')}`);
    if (u.includes('api.mollie.com')) return Response.json(payment);
    if (u.includes('/rpc/mark_invoice_paid')) return Response.json({ changed: changed.shift() ?? false });
    if (u.includes('/rest/v1/invoices') && (init.method || 'GET') === 'GET') return Response.json(invoice ? [invoice] : []);
    return Response.json([{}]);
  };
  return { calls, restore: () => { globalThis.fetch = real; } };
}
const env = { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x', MOLLIE_API_KEY: 'test_x' };
const inv = { id: 'i1', number: '2026-0001', token: 't'.repeat(43), status: 'verstuurd', total_cents: 10464, mollie_status: 'open', snapshot: { customer: { company: 'Youse', email: 'm@example.com' }, lines: [], total_cents: 10464 } };

test('Mollie "paid" zet de factuur één keer op betaald', async () => {
  const s = fakeServer({ invoice: inv, payment: { status: 'paid', amount: { currency: 'EUR', value: '104.64' }, method: 'ideal', paidAt: '2026-12-19T10:00:00Z' }, changed: [true, false] });
  try {
    assert.equal((await syncInvoicePayment(env, 'tr_abc123')).justPaid, true);
    assert.equal((await syncInvoicePayment(env, 'tr_abc123')).justPaid, false); // dubbele melding: niets extra's
    assert.equal(s.calls.filter((c) => c.includes('mark_invoice_paid')).length, 2);
  } finally { s.restore(); }
});

test('afwijkend bedrag, onbekend ID en ongeldig ID worden nooit betaald', async () => {
  let s = fakeServer({ invoice: inv, payment: { status: 'paid', amount: { currency: 'EUR', value: '1.00' } } });
  try { await assert.rejects(() => syncInvoicePayment(env, 'tr_abc123'), /mismatch/); assert.ok(!s.calls.some((c) => c.includes('mark_invoice_paid'))); } finally { s.restore(); }
  s = fakeServer({ invoice: null, payment: {} });
  try { assert.equal(await syncInvoicePayment(env, 'tr_abc123'), null); assert.equal(await syncInvoicePayment(env, '../x'), null); } finally { s.restore(); }
});

test('particulier: €27,52 excl. is precies €30,00 incl. btw, de factuur noemt geen ontbrekende offerte', () => {
  assert.equal(totals([{ amount_cents: 2752 }]).total_cents, 3000);
  const priv = { customer_type: 'particulier' };
  const snap = invoiceSnapshot({ ...order, order_lines: [{ qty: 1, unit_price_cents: 2752 }] }, priv, null, { today: '2026-12-18', deliveredOn: '2026-12-19', deliveryCents: 0, batches: { bitterbal: 'K-1' } });
  assert.equal(snap.customer.private, true);
  assert.equal(snap.total_cents, 3000);
  const out = auditInvoice({ snapshot: snap, order, quote: null, levels: { bitterbal: 5 }, today: '2026-12-18' });
  assert.deepEqual(out.blockers, []);
  assert.ok(!out.warnings.some((w) => /offerte/i.test(w)));
  assert.ok(auditInvoice({ snapshot: { ...snap, customer: { ...snap.customer, private: false } }, order, quote: null, levels: { bitterbal: 5 }, today: '2026-12-18' }).warnings.some((w) => /offerte/i.test(w)));
  assert.equal(quoteSnapshot(order, null, { today: '2026-12-14' }).customer.private, undefined);
});

test('WhatsApp-nummer: 06, +31 en 0031 worden 31…, rommel wordt leeg', async () => {
  const { waNumber } = await import('../lib/adminDocs.js');
  assert.equal(waNumber('06 12 34 56 78'), '31612345678');
  assert.equal(waNumber('+31 6 12345678'), '31612345678');
  assert.equal(waNumber('0031612345678'), '31612345678');
  assert.equal(waNumber(''), '');
  assert.equal(waNumber('abc'), '');
});

test('afboeken: batchnummer is optioneel en gaat mee naar de mutatie', () => {
  const f = (o) => new URLSearchParams({ product: 'bitterbal', kind: 'proef', boxes: '2', note: 'Proeverij', ...o });
  assert.equal(parseAfboeken(f({ batch: ' KR-2612-A ' })).value.batch, 'KR-2612-A');
  assert.equal(parseAfboeken(f({})).value.batch, '');
});
