// Voorraad in dozen per product (bitterbal en kroket): een logboek van mutaties (migratie 0015); de stand is de som.
// Zonder database, dus goed te testen.
import { clean } from './input.js';
import { parsePrice } from './b2b.js';
import { PRODUCT_KEYS } from './products.js';
import { select } from './supabase.js';

export const KIND_LABEL = { inkoop: 'Inkoop Krokant', verkoop: 'Verkocht', proef: 'Proefdoos', promotie: 'Promotie', afgekeurd: 'Afgekeurd of beschadigd', correctie: 'Telling gecorrigeerd' };
// Handmatig af te boeken (alles behalve inkoop en verkoop, die hebben een eigen route).
export const OUT_KINDS = ['proef', 'promotie', 'afgekeurd', 'correctie'];
export const LOW_STOCK = 30; // onder dit aantal dozen (per product) waarschuwt het beheer

const productOf = (m) => m.product || 'bitterbal';
export const stockLevel = (moves, product) => moves.filter((m) => !product || productOf(m) === product).reduce((n, m) => n + m.boxes, 0);
export const stockLevels = (moves) => Object.fromEntries(PRODUCT_KEYS.map((k) => [k, stockLevel(moves, k)]));
// limits: { bitterbal: 30, kroket: 30 } (instelbaar onder Voorraad); zonder opgave geldt LOW_STOCK.
export const lowProducts = (levels, limits = {}) => PRODUCT_KEYS.filter((k) => levels[k] < (limits[k] ?? LOW_STOCK));
export async function stockLimits(env) {
  try {
    const [s] = await select(env, 'settings', 'select=low_stock_bitterbal,low_stock_kroket');
    return { bitterbal: s?.low_stock_bitterbal ?? LOW_STOCK, kroket: s?.low_stock_kroket ?? LOW_STOCK };
  } catch (_) { return { bitterbal: LOW_STOCK, kroket: LOW_STOCK }; }
}
export const parseLimits = (form) => {
  const v = (k) => String(form.get(k) ?? '').trim();
  const out = {};
  for (const k of PRODUCT_KEYS) { if (!/^\d{1,5}$/.test(v(`limit_${k}`))) return { ok: false, error: 'Vul bij allebei de producten een geheel aantal dozen in.' }; out[k] = Number(v(`limit_${k}`)); }
  return { ok: true, value: out };
};

// Per batch wat er nog is, voor het overzicht van één product.
export function batchLevels(moves, product) {
  const map = new Map();
  for (const m of moves.filter((x) => productOf(x) === product)) {
    const key = m.batch || '';
    const b = map.get(key) || { batch: key, bought: 0, level: 0, last: m.at };
    b.level += m.boxes;
    if (m.kind === 'inkoop') b.bought += m.boxes;
    if (m.at > b.last) b.last = m.at;
    map.set(key, b);
  }
  return [...map.values()].sort((a, b) => (a.last < b.last ? 1 : -1));
}

// Het batchnummer van de laatste inkoop per product, om het factuurformulier voor te vullen.
export const lastBatches = (moves) => Object.fromEntries(PRODUCT_KEYS.map((k) => [k, moves.find((m) => m.kind === 'inkoop' && productOf(m) === k)?.batch || '']));

const whole = (s) => (/^-?\d{1,5}$/.test(s) ? Number(s) : NaN);

// Inkoopfactuur van Krokant: per product (bitterbal, kroket) dozen, batch en bedrag; één factuurnummer en datum.
// Geeft één mutatie per product met dozen terug.
export function parseInkoop(form, today) {
  const f = (k, n = 60) => clean(form.get(k) ?? '', n);
  const date = f('date', 10) || today;
  const ref = f('supplier_ref');
  if (!ref) return { ok: false, error: 'Vul het factuurnummer van Krokant in.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { ok: false, error: 'De datum klopt niet.' };
  const values = [];
  for (const k of PRODUCT_KEYS) {
    const raw = f(`boxes_${k}`, 6);
    if (!raw || raw === '0') continue;
    const boxes = whole(raw);
    const cost = parsePrice(f(`cost_${k}`, 20));
    const batch = f(`batch_${k}`);
    const label = k === 'bitterbal' ? 'bitterballen' : 'kroketten';
    if (!(boxes > 0 && boxes <= 20000)) return { ok: false, error: `Het aantal dozen ${label} klopt niet.` };
    if (!batch) return { ok: false, error: `Vul het batchnummer van de ${label} in; dat komt op de factuur aan de klant.` };
    if (Number.isNaN(cost)) return { ok: false, error: `Het bedrag van de ${label} klopt niet. Schrijf het bijvoorbeeld als 2430,00.` };
    values.push({ product: k, kind: 'inkoop', boxes, batch, supplier_ref: ref, cost_cents: cost, note: f('note', 300), at: `${date}T12:00:00Z` });
  }
  if (!values.length) return { ok: false, error: 'Vul bij minstens één product het aantal dozen in dat er is geleverd.' };
  return { ok: true, values };
}

// Afboeken voor een proef, promotie of beschadiging; een telling mag ook omhoog (+3) of omlaag (-2).
export function parseAfboeken(form) {
  const f = (k, n = 300) => clean(form.get(k) ?? '', n);
  const kind = f('kind', 20);
  const product = PRODUCT_KEYS.includes(f('product', 20)) ? f('product', 20) : null;
  const n = whole(f('boxes', 7).replace(/^\+/, '').replace('−', '-'));
  const note = f('note');
  if (!product) return { ok: false, error: 'Kies een product.' };
  if (!OUT_KINDS.includes(kind)) return { ok: false, error: 'Kies een reden.' };
  if (!Number.isInteger(n) || n === 0 || Math.abs(n) > 20000) return { ok: false, error: 'Vul een aantal dozen in.' };
  if (kind !== 'correctie' && n < 0) return { ok: false, error: 'Vul het aantal als gewoon getal in, bijvoorbeeld 2.' };
  if (!note) return { ok: false, error: 'Vul kort in waarvoor deze dozen zijn gebruikt, bijvoorbeeld "proeverij bij Café Voorbeeld".' };
  return { ok: true, value: { product, kind, boxes: kind === 'correctie' ? n : -Math.abs(n), note, batch: f('batch', 60) } };
}
