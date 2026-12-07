import test from 'node:test';
import assert from 'node:assert/strict';
import { invoiceState, payBefore, parsePrice, parseOrderForm, parseWeeklyForm, parseCustomerForm, periodFigures } from '../lib/b2b.js';

const form = (o) => new URLSearchParams(o);
const base = { boxes: '3', price: '45,50', street: 'Damrak 1', postcode: '1012lg', city: 'Amsterdam' };

test('factuurstand: te factureren, open, na 7 dagen te laat, betaald', () => {
  const today = '2026-12-20';
  assert.equal(invoiceState({ status: 'nieuw' }, today), 'te_factureren');
  assert.equal(invoiceState({ status: 'geannuleerd' }, today), null);
  assert.equal(invoiceState({ is_sample: true }, today), 'nvt');
  assert.equal(invoiceState({ invoiced_on: '2026-12-13' }, today), 'open');
  assert.equal(invoiceState({ invoiced_on: '2026-12-12' }, today), 'te_laat');
  assert.equal(invoiceState({ invoiced_on: '2026-12-01', invoice_paid_on: '2026-12-02' }, today), 'betaald');
  assert.equal(payBefore(today), '2026-12-13');
});

test('prijs: komma of punt, leeg is onbekend, onzin wordt geweigerd', () => {
  assert.equal(parsePrice('€ 45,50'), 4550);
  assert.equal(parsePrice('45.5'), 4550);
  assert.equal(parsePrice(''), null);
  assert.ok(Number.isNaN(parsePrice('-1')));
  assert.ok(Number.isNaN(parsePrice('1.234,00')));
});

test('bestelformulier: adres, aantal, tijdvak en klantgegevens', () => {
  const ok = parseOrderForm(form({ ...base, from: '09:30', to: '11:00', date: '2027-01-07' }));
  assert.deepEqual([ok.value.postcode, ok.value.unit_price_cents, ok.value.delivery_window], ['1012 LG', 4550, '09:30-11:00']);
  for (const bad of [{ boxes: '0' }, { boxes: '2001' }, { price: 'veel' }, { from: '10:00' }, { from: '12:00', to: '10:00' }, { date: '2027-02-30' }, { postcode: '1012' }]) {
    assert.equal(parseOrderForm(form({ ...base, ...bad })).ok, false, JSON.stringify(bad));
  }
  assert.equal(parseOrderForm(form(base), { newCustomer: true }).ok, false);
  assert.equal(parseOrderForm(form({ ...base, company: 'Café', email: 'a@b.nl' }), { newCustomer: true }).value.customer.company, 'Café');
});

test('klant en vaste bestelling', () => {
  assert.equal(parseCustomerForm(form({ company: 'Café', email: 'a@b.nl' })).value.postcode, '');
  assert.equal(parseCustomerForm(form({ company: 'Café', email: 'a@b.nl', postcode: 'xx' })).ok, false);
  assert.deepEqual(parseWeeklyForm(form({ stop: '1' }), '2026-12-07').value, { boxes: null, next: null, window: '' });
  assert.equal(parseWeeklyForm(form({ boxes: '4', next: '2026-12-06' }), '2026-12-07').ok, false);
  assert.equal(parseWeeklyForm(form({ boxes: '4', next: '2026-12-10' }), '2026-12-07').value.boxes, 4);
});

test('cijfers: deze en vorige periode, zonder geannuleerd en proefdozen', () => {
  const o = (day, boxes, extra = {}) => ({ created_at: day, status: 'nieuw', total_estimate_cents: boxes * 100, order_lines: [{ qty: boxes }], ...extra });
  const r = periodFigures([o('2026-12-07', 2), o('2026-12-01', 3), o('2026-11-30', 5), o('2026-12-06', 9, { status: 'geannuleerd' }), o('2026-12-06', 1, { is_sample: true })], 7, '2026-12-07', (d) => d);
  assert.deepEqual([r.current.orders, r.current.boxes, r.current.cents, r.previous.boxes], [2, 5, 500, 5]);
});
