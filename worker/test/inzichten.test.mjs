import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastStock, weeklySeries, cashFigures, attentionPoints } from '../lib/forecast.js';
import { toCsv, money } from '../lib/csv.js';
import { agentSnapshot } from '../lib/adminInsights.js';
import { remindOverdueInvoices } from '../lib/invoicePay.js';
import { parseLimits, lowProducts } from '../lib/stock.js';

const today = '2026-12-17';
const moves = [
  { product: 'bitterbal', kind: 'inkoop', boxes: 100, at: '2026-11-19T12:00:00Z' },
  { product: 'bitterbal', kind: 'verkoop', boxes: -28, at: '2026-12-10T12:00:00Z' }, // 28 dozen in 4 weken = 7 per week
  { product: 'kroket', kind: 'inkoop', boxes: 20, at: '2026-12-01T12:00:00Z' }
];

test('prognose: tempo, weken over, bijbestellen en status', () => {
  const f = forecastStock({ levels: { bitterbal: 72, kroket: 20 }, moves, committed: { bitterbal: 2 }, today });
  assert.equal(f.bitterbal.rate_per_week, 7);
  assert.equal(f.bitterbal.available, 70);
  assert.equal(f.bitterbal.weeks_left, 10);
  assert.equal(f.bitterbal.reorder_boxes, 0); // 6 weken x 7 = 42, er is 70
  assert.equal(f.bitterbal.status, 'ok');
  assert.equal(f.kroket.status, 'geen_data'); // nog niets verkocht
  const low = forecastStock({ levels: { bitterbal: 10 }, moves, committed: { bitterbal: 0 }, today });
  assert.equal(low.bitterbal.status, 'kritiek'); // 10 / 7 = 1,4 weken
  assert.equal(low.bitterbal.reorder_boxes, 32); // 42 - 10
  assert.equal(forecastStock({ levels: { bitterbal: 5 }, moves, committed: { bitterbal: 8 }, today }).bitterbal.status, 'op');
});

test('prognose: vaste wekelijkse bestellingen zijn een ondergrens voor het tempo; wekelijkse reeks', () => {
  const f = forecastStock({ levels: { bitterbal: 40 }, moves: [], weeklyFloor: { bitterbal: 10 }, committed: {}, today });
  assert.equal(f.bitterbal.rate_per_week, 10);
  assert.equal(f.bitterbal.weeks_left, 4);
  assert.equal(f.bitterbal.status, 'ok'); // precies 4 weken is nog niet "let op"
  assert.deepEqual(weeklySeries(moves, today, 4).bitterbal, [0, 0, 28, 0]);
});

test('geld: open, te laat en verwacht', () => {
  const inv = [
    { status: 'verstuurd', total_cents: 10000, due_on: '2026-12-10' }, { status: 'verstuurd', total_cents: 5000, due_on: '2026-12-20' },
    { status: 'betaald', total_cents: 7000, paid_at: '2026-12-01T10:00:00Z' }, { status: 'betaald', total_cents: 3000, paid_at: '2026-10-20T10:00:00Z' }
  ];
  assert.deepEqual(cashFigures(inv, today), { open_cents: 15000, open_count: 2, overdue_cents: 10000, overdue_count: 1, due_within_7_days_cents: 5000, paid_last_30_days_cents: 7000, paid_previous_30_days_cents: 3000 });
  const stock = forecastStock({ levels: { bitterbal: 10 }, moves, committed: {}, today });
  const pts = attentionPoints({ stock, cash: cashFigures(inv, today), toCheck: 1, staleQuotes: 2 });
  assert.ok(pts.some((p) => /te laat/.test(p.text)) && pts.some((p) => /bitterballen/.test(p.text)) && pts.some((p) => /nabellen/.test(p.text)));
});

test('grens per product en CSV (Excel: puntkomma, decimaalkomma, geen formules)', () => {
  assert.deepEqual(lowProducts({ bitterbal: 40, kroket: 25 }, { bitterbal: 50, kroket: 20 }), ['bitterbal']);
  assert.equal(parseLimits(new Map([['limit_bitterbal', '40'], ['limit_kroket', '15']])).value.kroket, 15);
  assert.equal(parseLimits(new Map([['limit_bitterbal', '40'], ['limit_kroket', '']])).ok, false);
  assert.equal(money(10464), '104,64');
  const csv = toCsv(['Klant', 'Dozen'], [['Café "De Gans"; Zoon', -3], ['=SOM(A1)', 2]]);
  assert.ok(csv.startsWith('\uFEFFKlant;Dozen\r\n'));
  assert.match(csv, /"Café ""De Gans""; Zoon";-3/);
  assert.match(csv, /'=SOM\(A1\);2/);
});

test('agent-koppeling: zonder juiste sleutel geen gegevens', async () => {
  const env = { AGENT_TOKEN: 'x'.repeat(40) };
  const req = (h) => new Request('https://eetbuyt.nl/api/agent/snapshot', { headers: h });
  assert.equal((await agentSnapshot(req({}), env)).status, 401);
  assert.equal((await agentSnapshot(req({ Authorization: 'Bearer fout' }), env)).status, 401);
  assert.equal((await agentSnapshot(req({ Authorization: `Bearer ${env.AGENT_TOKEN}` }), { ...env, SUPABASE_URL: 'http://127.0.0.1:1' })).status, 500); // geldig, maar de database is er niet
  assert.equal((await agentSnapshot(req({ Authorization: 'Bearer kort' }), { AGENT_TOKEN: 'kort' })).status, 401); // te korte sleutel wordt nooit geaccepteerd
});

test('herinnering: één keer, niet bij een factuur die net is betaald', async () => {
  const sent = []; const claimed = []; const real = globalThis.fetch;
  const inv = { id: 'i1', number: '2026-0001', token: 't'.repeat(43), status: 'verstuurd', total_cents: 10464, due_on: '2026-12-10', mollie_payment_id: null, orders: { order_number: 1041 }, snapshot: { customer: { company: 'Youse', email: 'm@example.com' }, lines: [], total_cents: 10464, vat_cents: 864 } };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url); const m = init.method || 'GET';
    if (u.includes('api.resend.com')) { sent.push(JSON.parse(init.body).subject); return Response.json({ id: 'x' }); }
    if (m === 'PATCH') { claimed.push(u); return Response.json(claimed.length === 1 ? [{ id: 'i1' }] : []); }
    if (u.includes('select=status')) return Response.json([{ status: 'verstuurd' }]);
    if (u.includes('/rest/v1/invoices')) return Response.json([inv]);
    return Response.json([]);
  };
  const env = { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x', RESEND_API_KEY: 're_x', SITE_URL: 'https://eetbuyt.nl' };
  try {
    assert.equal(await remindOverdueInvoices(env, today), 1);
    assert.match(sent[0], /Herinnering: factuur 2026-0001/);
    assert.equal(await remindOverdueInvoices(env, today), 0); // tweede keer: al geclaimd
  } finally { globalThis.fetch = real; }
});

test('export: inkoop per jaar als Excel-bestand', async () => {
  const { exportCsv } = await import('../lib/adminExport.js');
  const real = globalThis.fetch;
  globalThis.fetch = async () => Response.json([
    { at: '2026-12-01T12:00:00Z', kind: 'inkoop', boxes: 140, product: 'bitterbal', batch: 'K-1', supplier_ref: 'KR-1', cost_cents: 243000 },
    { at: '2025-12-01T12:00:00Z', kind: 'inkoop', boxes: 5, product: 'kroket', batch: 'Z', supplier_ref: 'OUD', cost_cents: 100 },
    { at: '2026-12-02T12:00:00Z', kind: 'verkoop', boxes: -2, product: 'bitterbal', batch: 'K-1', supplier_ref: '', cost_cents: null }
  ]);
  try {
    const res = await exportCsv({ SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_ROLE_KEY: 'k' }, 'inkoop', new URL('https://x.test/?jaar=2026'));
    assert.match(res.headers.get('Content-Disposition'), /inkoop-2026\.csv/);
    const t = await res.text();
    assert.match(t, /2026-12-01;KR-1;Ganzenbitterbal;140;K-1;2430,00/);
    assert.doesNotMatch(t, /OUD|Verkocht/);
  } finally { globalThis.fetch = real; }
});
