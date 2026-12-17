// Offerte akkoord: de gedeelde route voor de knop op de offertepagina, het antwoord per mail en de knop in het beheer.
// Na akkoord zet het systeem de factuur klaar als concept; een beheerder controleert hem en klikt op versturen (adminDocs.js).
import { select, update, rpc } from './supabase.js';
import { invoiceSnapshot, DEFAULT_DELIVERY_CENTS } from './docs.js';
import { lastBatches } from './stock.js';
import { newToken } from './shareToken.js';
import { notifyOwner } from './notify.js';
import { siteOrigin } from './payMail.js';

const dayOf = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(d);
const log = (env, number, actor, note) => rpc(env, 'add_order_event', { p_order_number: Number(number), p_type: 'note', p_actor: actor, p_source: 'automatisch', p_note: note }).catch(() => {});

export async function loadOrder(env, orderNumber) {
  const [o] = await select(env, 'orders', `select=*,order_lines(*)&order_number=eq.${orderNumber}&channel=eq.zakelijk`);
  if (!o) return {};
  const [c] = o.customer_id ? await select(env, 'customers', `select=*&id=eq.${o.customer_id}`) : [];
  return { o, c };
}

// De factuur als concept klaarzetten met verstandige standaardwaarden: leverdatum uit de bestelling, laatste batch per
// product, bezorgkosten uit het sjabloon. Alles blijft aan te passen tijdens de controle? Nee: de controle toont het resultaat;
// klopt iets niet, dan laat je het concept vervallen en maak je hem opnieuw via het formulier.
export async function prepareInvoice(env, order, customer, quote, { today = dayOf() } = {}) {
  const moves = await select(env, 'stock_movements', 'select=at,kind,boxes,batch,product&kind=eq.inkoop&order=at.desc&limit=200').catch(() => []);
  const snapshot = invoiceSnapshot(order, customer, quote, {
    today, deliveredOn: order.delivery_date || today, deliveryCents: quote?.snapshot?.delivery_fee === false ? 0 : DEFAULT_DELIVERY_CENTS, batches: lastBatches(moves)
  });
  return rpc(env, 'issue_invoice', { p: { order_id: order.id, quote_id: quote?.id || '', token: newToken(), snapshot, boxes: snapshot.boxes, total_cents: snapshot.total_cents, issued_on: snapshot.date, due_on: snapshot.due_on } });
}

// via: 'knop' | 'mail' | 'beheer'. Geeft { changed } (false = al akkoord of niet meer te accepteren) en het concept (als dat kon).
export async function acceptQuote(env, quote, via, actor) {
  const rows = await update(env, 'quotes', `id=eq.${quote.id}&status=eq.verstuurd`, { status: 'akkoord', accepted_at: new Date().toISOString(), accepted_via: via });
  if (!rows?.length) return { changed: false };
  const number = quote.snapshot.order_number;
  const label = { knop: 'via de knop op de offertepagina', mail: 'per mail', beheer: `door ${actor} in het beheer` }[via];
  await log(env, number, actor, `Offerte ${quote.number}: klant is akkoord (${label})`);
  let invoice = null;
  try {
    const { o, c } = await loadOrder(env, number);
    const [existing] = o ? await select(env, 'invoices', `select=id&order_id=eq.${o.id}&status=neq.vervallen&limit=1`) : [];
    if (o && !existing) invoice = await prepareInvoice(env, o, c, quote);
  } catch (e) {
    console.error('prepare_invoice_failed', e instanceof Error ? e.message : 'unknown');
  }
  await notifyOwner(env, {
    title: 'Offerte akkoord', message: `${quote.snapshot.customer.company} is akkoord met ${quote.number}.${invoice ? ' De factuur staat klaar ter controle.' : ''}`,
    url: `${siteOrigin(env)}/admin/${invoice ? `facturen/${invoice.id}` : `offertes/${quote.id}`}`, urlTitle: invoice ? 'Controleer factuur' : 'Bekijk offerte'
  });
  return { changed: true, invoice };
}
