// De producten die BUYT zakelijk levert (alleen in beheer, offertes en facturen; de website noemt alleen de bitterbal).
// Eén doos per product. shortcut: stuks per doos van de kroket is nog niet vastgelegd, dus daar staat geen aantal bij.
export const PRODUCT_KEYS = ['bitterbal', 'kroket'];
export const PRODUCTS = {
  bitterbal: { id: 'ganzenbitterbal', label: 'Ganzenbitterbal', doc: 'Bitterballen van wilde gans', sub: 'Doos à 54 stuks, diepvries', perBox: 54 },
  kroket: { id: 'ganzenkroket', label: 'Ganzenkroket', doc: 'Kroketten van wilde gans', sub: 'Doos', perBox: null }
};
export const productOfLine = (line) => (line?.product_id === 'ganzenkroket' || line?.product === 'kroket' ? 'kroket' : 'bitterbal');
// De regels van een bestelling per product: { bitterbal: { qty, unit }, kroket: { qty, unit } } (alleen wat besteld is).
export function orderProducts(order) {
  const out = {};
  for (const l of order.order_lines || []) out[productOfLine(l)] = { qty: (out[productOfLine(l)]?.qty || 0) + l.qty, unit: l.unit_price_cents };
  return out;
}
// "3 dozen ganzenbitterballen en 2 dozen ganzenkroketten", voor mails en samenvattingen.
export const NAME = { bitterbal: 'ganzenbitterballen', kroket: 'ganzenkroketten' };
export const orderSummary = (order) => {
  const have = orderProducts(order);
  return PRODUCT_KEYS.filter((k) => have[k]).map((k) => `${have[k].qty} ${have[k].qty === 1 ? 'doos' : 'dozen'} ${NAME[k]}`).join(' en ');
};
