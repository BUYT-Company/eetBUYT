import test from 'node:test';
import assert from 'node:assert/strict';
import { sniff, toForm, readInvoice, scanInvoice } from '../lib/scanInvoice.js';
import { parseInkoop } from '../lib/stock.js';

const today = '2026-12-17';
const good = {
  is_invoice: true, supplier: 'Krokant B.V.', invoice_number: 'F-2026-0412', invoice_date: '2026-12-15', total_excl_vat_cents: 340000, unsure_header: [],
  lines: [
    { description: 'Ganzenbitterbal doos 54 stuks', product: 'bitterbal', boxes: 100, batch: 'L26-114', amount_excl_vat_cents: 243000, unsure: [] },
    { description: 'Ganzenkroket doos', product: 'kroket', boxes: 40, batch: 'L26-120', amount_excl_vat_cents: 97000, unsure: [] }
  ]
};
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const file = (bytes) => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), size: bytes.length });
const reply = (obj, extra = {}) => async () => new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(obj) }], ...extra }), { status: 200 });

test('bestandstype volgt uit de bytes, niet uit de naam', () => {
  assert.equal(sniff(PDF), 'application/pdf');
  assert.equal(sniff(JPG), 'image/jpeg');
  assert.equal(sniff(new Uint8Array([1, 2, 3, 4])), null);
});

test('een duidelijke factuur wordt zonder twijfelvelden overgenomen en past in het inkoopformulier', () => {
  const out = toForm(good, { today });
  assert.equal(out.ok, true);
  assert.equal(out.doubt.size, 0);
  assert.deepEqual(out.warnings, []);
  assert.equal(out.values.cost_bitterbal, '2430,00');
  const parsed = parseInkoop(new Map(Object.entries(out.values)), today);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.values.map((v) => [v.product, v.boxes, v.batch, v.cost_cents]), [['bitterbal', 100, 'L26-114', 243000], ['kroket', 40, 'L26-120', 97000]]);
});

test('ontbrekend of onzeker wordt gemarkeerd en nooit geraden', () => {
  const out = toForm({ ...good, invoice_date: '', unsure_header: ['invoice_number'], lines: [{ ...good.lines[0], batch: '', boxes: 0, unsure: ['batch'] }] }, { today });
  for (const f of ['date', 'supplier_ref', 'boxes_bitterbal', 'batch_bitterbal']) assert.ok(out.doubt.has(f), f);
  assert.equal(out.values.date, '');
  assert.equal(out.values.boxes_bitterbal, '');
});

test('regels samen ongelijk aan het totaal geeft een waarschuwing en markeert de bedragen', () => {
  const out = toForm({ ...good, total_excl_vat_cents: 350000 }, { today });
  assert.ok(out.warnings.some((w) => /totaal/.test(w)));
  assert.ok(out.doubt.has('cost_bitterbal') && out.doubt.has('cost_kroket'));
});

test('twee batches van één product, vreemde leverancier en overige regels worden gemeld', () => {
  const out = toForm({ ...good, supplier: 'Anders BV', lines: [...good.lines, { description: 'Verzendkosten', product: 'other', boxes: 0, batch: '', amount_excl_vat_cents: 1500, unsure: [] }, { ...good.lines[0], boxes: 10, batch: 'L26-115', amount_excl_vat_cents: 1000 }] }, { today });
  assert.equal(out.values.boxes_bitterbal, '110');
  assert.ok(out.doubt.has('batch_bitterbal'));
  assert.ok(out.warnings.some((w) => /L26-114, L26-115/.test(w)));
  assert.ok(out.warnings.some((w) => /Verzendkosten/.test(w)));
  assert.ok(out.warnings.some((w) => /geen factuur van Krokant/.test(w)));
});

test('geen factuur wordt geweigerd; een datum ver in het verleden wordt gemarkeerd', () => {
  assert.equal(toForm({ ...good, is_invoice: false }, { today }).ok, false);
  assert.ok(toForm({ ...good, invoice_date: '2019-01-01' }, { today }).doubt.has('date'));
});

test('zonder sleutel, bij een fout of bij onzin van de leesdienst komt een nette melding terug', async () => {
  assert.match((await readInvoice({}, JPG, 'image/jpeg')).error, /ANTHROPIC_API_KEY/);
  const env = { ANTHROPIC_API_KEY: 'x' };
  assert.equal((await readInvoice(env, JPG, 'image/jpeg', async () => new Response('nee', { status: 500 }))).ok, false);
  assert.equal((await readInvoice(env, JPG, 'image/jpeg', reply('geen json{', {}))).ok, true); // een JSON-string telt als geldig JSON; toForm vangt de rest op
  assert.equal((await readInvoice(env, JPG, 'image/jpeg', async () => new Response(JSON.stringify({ stop_reason: 'refusal', content: [] })))).ok, false);
  assert.equal(toForm('geen json{', { today }).ok, true); // een ongeldig antwoord geeft een leeg formulier met waarschuwing, geen crash
});

test('de hele stap stuurt een PDF als document en een foto als afbeelding, en geeft een voorbeeld terug voor foto\'s', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push(JSON.parse(init.body)); return reply(good)(); };
  const env = { ANTHROPIC_API_KEY: 'x' };
  const pdf = await scanInvoice(env, file(PDF), { today, fetchImpl });
  const jpg = await scanInvoice(env, file(JPG), { today, fetchImpl });
  assert.equal(seen[0].messages[0].content[0].type, 'document');
  assert.equal(seen[1].messages[0].content[0].type, 'image');
  assert.equal(seen[0].model, 'claude-opus-5-5');
  assert.equal(pdf.preview, null);
  assert.match(jpg.preview, /^data:image\/jpeg;base64,/);
  assert.equal((await scanInvoice(env, file(new Uint8Array([1, 2, 3])), { today, fetchImpl })).ok, false);
});

import { suggestAddresses } from '../lib/geocode.js';

test('adressuggesties: PDOK-antwoord wordt straat, postcode en plaats; korte invoer en fouten geven niets', async () => {
  const doc = { weergavenaam: 'Dam 1, 1012JS Amsterdam', straatnaam: 'Dam', huisnummer: 1, huisletter: 'A', huisnummertoevoeging: '2', postcode: '1012JS', woonplaatsnaam: 'Amsterdam' };
  const ok = async () => ({ ok: true, json: async () => ({ response: { docs: [doc, { weergavenaam: 'zonder postcode' }] } }) });
  assert.deepEqual(await suggestAddresses('Dam 1', ok), [{ label: 'Dam 1, 1012JS Amsterdam', street: 'Dam 1A-2', postcode: '1012 JS', city: 'Amsterdam' }]);
  let asked = '';
  await suggestAddresses('Dam 1', async (u) => { asked = u; return { ok: true, json: async () => ({}) }; });
  assert.ok(asked.includes('fq=postcode:*'), 'alleen adressen met postcode (PDOK geeft ook units zonder)');
  assert.deepEqual(await suggestAddresses('Da', ok), []);
  assert.deepEqual(await suggestAddresses('Dam 1', async () => { throw new Error('netwerk'); }), []);
  assert.deepEqual(await suggestAddresses('Dam 1', async () => ({ ok: false })), []);
});
