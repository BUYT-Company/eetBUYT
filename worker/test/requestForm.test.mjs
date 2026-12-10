import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRequest, requestSummary } from '../lib/requestForm.js';
import { sendBusinessRequestMail } from '../lib/resend.js';

const order = { soort: 'bestelling', naam: 'Jan', email: 'jan@cafe.nl', bedrijf: 'Café Jan', straat: 'Damrak 1', postcode: '1012lg', plaats: 'Amsterdam', dozen: '2', akkoord: 'ja' };

test('aanvraag: elk veld krijgt een eigen kolom, het bericht blijft het bericht', () => {
  const r = validateRequest({ ...order, telefoon: '0612345678', bericht: 'Graag voor 12 uur.' });
  assert.equal(r.ok, true);
  const v = r.value;
  assert.deepEqual([v.kind, v.company, v.phone, v.street, v.postcode, v.city, v.boxes, v.message], ['bestelling', 'Café Jan', '0612345678', 'Damrak 1', '1012 LG', 'Amsterdam', 2, 'Graag voor 12 uur.']);
  assert.ok(v.terms_accepted_at);
  assert.match(requestSummary(v), /Bezorgadres: Damrak 1, 1012 LG Amsterdam\nAantal dozen: 2/);
});

test('aanvraag: bestelling zonder bedrijf, adres, akkoord of geldig aantal wordt geweigerd', () => {
  for (const key of ['bedrijf', 'straat', 'postcode', 'plaats', 'akkoord', 'dozen']) assert.equal(validateRequest({ ...order, [key]: '' }).ok, false);
  for (const dozen of ['0', '-1', '1,5', '1000', 'veel']) assert.equal(validateRequest({ ...order, dozen }).ok, false);
});

test('aanvraag: gewoon bericht heeft alleen naam en e-mail nodig', () => {
  assert.equal(validateRequest({ naam: 'Jan', email: 'jan@cafe.nl', bericht: 'Hoi' }).value.message, 'Hoi');
  assert.equal(validateRequest({ naam: 'Jan', email: 'jan@cafe.nl' }).value.kind, 'vraag');
  assert.equal(validateRequest({ naam: 'Jan', email: 'jan@cafe.nl', soort: 'samenwerken' }).value.kind, 'samenwerken');
  assert.equal(validateRequest({ naam: 'Jan', email: 'geen-adres' }).ok, false);
  assert.equal(validateRequest({ email: 'jan@cafe.nl' }).ok, false);
  assert.equal(validateRequest(null).ok, false);
});

test('aanvraag: particulier heeft naam, e-mail en een bericht nodig en wordt geen zakelijke aanvraag', () => {
  const r = validateRequest({ soort: 'particulier', naam: 'Sam', email: 'sam@voorbeeld.nl', dozen: '3', bericht: 'Borrel voor 60 gasten', bedrijf: 'X' });
  assert.deepEqual(r, { ok: true, value: { name: 'Sam', email: 'sam@voorbeeld.nl', type: 'particulier', kind: 'bestelling', boxes: 3, message: 'Borrel voor 60 gasten' } });
  assert.equal(validateRequest({ soort: 'particulier', naam: 'Sam', email: 'sam@voorbeeld.nl', dozen: '3' }).ok, false);
  assert.equal(validateRequest({ soort: 'particulier', naam: 'Sam', email: 'sam@voorbeeld.nl', bericht: 'x', dozen: '0' }).ok, false);
  assert.match(requestSummary(r.value), /^Soort aanvraag: Particuliere aanvraag\nGeschat aantal dozen: 3/);
});

test('aanvraagmail: bestellingen naar orders@, samenwerken en vragen naar zakelijk@, antwoorden naar de aanvrager', async (t) => {
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (_, init) => { sent.push(JSON.parse(init.body)); return { ok: true }; });
  for (const [type, kind] of [['zakelijk', 'bestelling'], ['particulier', 'bestelling'], ['zakelijk', 'samenwerken'], ['zakelijk', 'vraag']]) {
    await sendBusinessRequestMail({ RESEND_API_KEY: 'test' }, { name: 'Sam', email: 'sam@voorbeeld.nl', kind, type, message: 'x' });
  }
  assert.deepEqual(sent.map((m) => m.to), ['orders@eetbuyt.nl', 'orders@eetbuyt.nl', 'zakelijk@eetbuyt.nl', 'zakelijk@eetbuyt.nl']);
  assert.ok(sent.every((m) => m.reply_to === 'sam@voorbeeld.nl'));
});
