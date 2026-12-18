// Zakelijke regels zonder HTML en database (daardoor goed te testen): factuurstand, formulieren en de cijfers op Home.
import { clean, EMAIL, normPostcode } from './input.js';

export const PAY_DAYS = 7; // betaaltermijn uit de algemene voorwaarden
export const BOXES_PER = 54;

export const INVOICE_LABEL = {
  te_factureren: 'Nog te factureren',
  open: 'Factuur open',
  te_laat: 'Factuur te laat',
  betaald: 'Betaald',
  nvt: 'Proefdoos'
};

export const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const dueDate = (invoicedOn) => addDays(invoicedOn, PAY_DAYS);
// Facturen van vóór deze dag zijn vandaag te laat.
export const payBefore = (today) => addDays(today, -PAY_DAYS);

export function invoiceState(o, today) {
  if (o.is_sample) return 'nvt';
  if (o.invoice_paid_on) return 'betaald';
  if (o.invoiced_on) return dueDate(o.invoiced_on) < today ? 'te_laat' : 'open';
  return o.status === 'geannuleerd' ? null : 'te_factureren';
}

export const boxesOf = (o) => (o.order_lines || []).reduce((n, l) => n + l.qty, 0);
export const boxesText = (n) => `${n} ${n === 1 ? 'doos' : 'dozen'}`;

// "45", "45,5" of "€ 45,50" naar centen. Leeg = null (prijs nog niet bekend); onzin = NaN.
export function parsePrice(value) {
  const s = String(value ?? '').replace(/[€\s]/g, '');
  if (!s) return null;
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s.replace(',', '.')) * 100);
}
export const priceValue = (cents) => (cents == null ? '' : (cents / 100).toFixed(2).replace('.', ','));

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;

// Twee tijdvelden (van, tot) naar "10:00-12:00"; beide leeg = nog geen tijd; half of omgekeerd = null.
function windowOf(from, to) {
  if (!from && !to) return '';
  const t = /^([01]\d|2[0-3]):[0-5]\d$/;
  return t.test(from) && t.test(to) && from < to ? `${from}-${to}` : null;
}

const fields = (form) => (key, max = 200) => clean(form.get(key) ?? '', max);

// Het bestelformulier in het beheer. newCustomer: er is nog geen klant, dus bedrijf en e-mail zijn verplicht.
export function parseOrderForm(form, { newCustomer = false } = {}) {
  const f = fields(form);
  const boxes = f('boxes', 6);
  const kroketBoxes = f('kroket_boxes', 6);
  const price = parsePrice(f('price', 20));
  const kroketPrice = parsePrice(f('kroket_price', 20));
  const date = f('date', 10);
  const window = windowOf(f('from', 5), f('to', 5));
  const n = Number(boxes || 0);
  const k = Number(kroketBoxes || 0);
  const value = {
    boxes: n,
    unit_price_cents: price,
    lines: [n > 0 && { product: 'bitterbal', qty: n, unit_price_cents: price }, k > 0 && { product: 'kroket', qty: k, unit_price_cents: kroketPrice }].filter(Boolean),
    is_sample: form.get('sample') === 'on',
    delivery_date: date,
    delivery_window: window || '',
    street: f('street', 160),
    postcode: normPostcode(form.get('postcode')) || '',
    city: f('city', 100),
    contact_name: f('contact_name', 120),
    phone: f('phone', 40),
    note: f('note', 1000)
  };
  if (!/^\d{0,4}$/.test(boxes) || !/^\d{0,4}$/.test(kroketBoxes) || n > 2000 || k > 2000 || n + k < 1) return { ok: false, error: 'Vul een aantal dozen in van 1 tot 2000.' };
  if (Number.isNaN(kroketPrice)) return { ok: false, error: 'De prijs van de kroket klopt niet. Schrijf hem bijvoorbeeld als 45,50.' };
  if (Number.isNaN(price)) return { ok: false, error: 'De prijs klopt niet. Schrijf hem bijvoorbeeld als 45,50.' };
  if (date && !isDate(date)) return { ok: false, error: 'De bezorgdag klopt niet.' };
  if (window === null) return { ok: false, error: 'Vul bij de bezorgtijd zowel een begin als een later eind in, of laat beide leeg.' };
  if (!value.street || !value.postcode || !value.city) return { ok: false, error: 'Vul het bezorgadres volledig in, met een postcode als 1012 LG.' };
  if (newCustomer) {
    const priv = form.get('customer_type') === 'particulier';
    value.customer = { company: f('company', 120), contact_name: value.contact_name, email: f('email'), phone: value.phone, business_type: priv ? '' : f('business_type', 60) };
    value.customer_type = priv ? 'particulier' : 'zakelijk';
    if (!value.customer.company || !EMAIL.test(value.customer.email)) return { ok: false, error: priv ? 'Vul een naam en een geldig e-mailadres in.' : 'Vul een bedrijfsnaam en een geldig e-mailadres in.' };
  }
  return { ok: true, value };
}

export function parseCustomerForm(form) {
  const f = fields(form);
  const price = parsePrice(f('price', 20));
  const postcode = f('postcode', 20);
  const date = f('next_action_date', 10);
  const priv = form.get('customer_type') === 'particulier';
  const value = {
    customer_type: priv ? 'particulier' : 'zakelijk',
    company: f('company', 120),
    contact_name: f('contact_name', 120),
    email: f('email'),
    phone: f('phone', 40),
    // Een particulier heeft geen type onderneming, KvK of apart factuuradres.
    business_type: priv ? '' : f('business_type', 60),
    street: f('street', 160),
    postcode: postcode ? normPostcode(postcode) : '',
    city: f('city', 100),
    invoice_email: f('invoice_email'),
    invoice_address: priv ? '' : f('invoice_address', 300),
    kvk: priv ? '' : f('kvk', 20),
    box_price_cents: price,
    note: f('note', 2000),
    next_action: f('next_action', 200),
    next_action_date: date || null
  };
  if (!value.company || !EMAIL.test(value.email)) return { ok: false, error: priv ? 'Vul een naam en een geldig e-mailadres in.' : 'Vul een bedrijfsnaam en een geldig e-mailadres in.' };
  if (value.invoice_email && !EMAIL.test(value.invoice_email)) return { ok: false, error: 'Het e-mailadres voor facturen klopt niet.' };
  if (value.postcode === null) return { ok: false, error: 'De postcode klopt niet. Schrijf hem als 1012 LG.' };
  if (Number.isNaN(price)) return { ok: false, error: 'De prijs klopt niet. Schrijf hem bijvoorbeeld als 45,50.' };
  if (date && !isDate(date)) return { ok: false, error: 'De datum van de volgende actie klopt niet.' };
  return { ok: true, value };
}

export function parseWeeklyForm(form, today) {
  if (form.get('stop') === '1') return { ok: true, value: { boxes: null, next: null, window: '' } };
  const f = fields(form);
  const boxes = f('boxes', 6);
  const next = f('next', 10);
  const window = windowOf(f('from', 5), f('to', 5));
  if (!/^[1-9]\d{0,2}$/.test(boxes)) return { ok: false, error: 'Vul een aantal dozen in van 1 tot 999.' };
  if (!isDate(next) || next < today) return { ok: false, error: 'Kies een eerstvolgende bezorgdag vanaf vandaag.' };
  if (window === null) return { ok: false, error: 'Vul bij de bezorgtijd zowel een begin als een later eind in, of laat beide leeg.' };
  return { ok: true, value: { boxes: Number(boxes), next, window } };
}

// Omzet, dozen en bestellingen in deze en de vorige periode (op besteldatum; geannuleerd en proefdozen tellen niet).
export function periodFigures(orders, days, today, dayOf) {
  const start = addDays(today, 1 - days);
  const prevStart = addDays(start, -days);
  const sum = () => ({ orders: 0, boxes: 0, cents: 0, unpriced: false });
  const current = sum();
  const previous = sum();
  for (const o of orders) {
    if (o.status === 'geannuleerd' || o.is_sample) continue;
    const day = dayOf(o.created_at);
    const bucket = day >= start && day <= today ? current : day >= prevStart && day < start ? previous : null;
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.boxes += boxesOf(o);
    bucket.cents += o.total_estimate_cents || 0;
    bucket.unpriced ||= Boolean(o.has_unpriced);
  }
  return { current, previous };
}
