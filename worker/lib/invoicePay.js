// Facturen betalen met Mollie: een betaling per factuur, de melding van Mollie (webhook) en de openbare pagina's voor de klant.
// De klant krijgt een geheime link (/factuur/<code>); de QR-code op de factuur wijst daarnaartoe en maakt pas bij het openen
// een verse Mollie-betaling aan (iDEAL-betalingen verlopen snel, de QR-code op papier niet). De betaalstand komt altijd
// van Mollie zelf; de voorraad en de bevestigingsmail volgen in één stap uit mark_invoice_paid (migratie 0015).
import { select, update, rpc } from './supabase.js';
import { amountValue, getPayment } from './mollie.js';
import { siteOrigin } from './payMail.js';
import { isTokenShape } from './shareToken.js';
import { renderInvoice, renderQuote, addDays } from './docs.js';
import { documentEmail } from './emailTemplates.js';
import { sendOrderConfirmation } from './resend.js';
import { pdfAttachment } from './pdf.js';
import { notifyOwner } from './notify.js';
import { acceptQuote } from './quoteFlow.js';
import { stockLevels, stockLimits } from './stock.js';
import { PRODUCTS, PRODUCT_KEYS } from './products.js';

const API = 'https://api.mollie.com/v2';
const PAYMENT_ID = /^tr_[A-Za-z0-9]{3,40}$/;
const METHODS = { ideal: 'iDEAL', creditcard: 'creditcard', applepay: 'Apple Pay', bancontact: 'Bancontact', banktransfer: 'overboeking' };

async function mollie(env, path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${env.MOLLIE_API_KEY}`, 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error(`mollie_${res.status}`);
  return res.json();
}

// Een nieuwe Mollie-betaling voor deze factuur en de link om te betalen.
export async function createInvoicePayment(env, inv, origin) {
  const body = {
    amount: { currency: 'EUR', value: amountValue(inv.total_cents) },
    description: `BUYT factuur ${inv.number}`,
    redirectUrl: `${origin}/factuur/${inv.token}`,
    locale: 'nl_NL',
    metadata: { invoice: inv.number }
  };
  // Mollie kan localhost niet bereiken; lokaal testen gaat dus zonder webhook.
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)/.test(origin)) body.webhookUrl = `${origin}/api/mollie-webhook`;
  const payment = await mollie(env, '/payments', { method: 'POST', body: JSON.stringify(body) });
  return { id: payment.id, checkoutUrl: payment._links?.checkout?.href || null };
}

// De link waar de klant naartoe gaat: de openstaande betaling als die er nog is, anders een nieuwe.
export async function checkoutFor(env, inv, origin) {
  if (inv.mollie_payment_id) {
    const existing = await getPayment(env, inv.mollie_payment_id);
    if (existing.status === 'paid') return null;
    if (existing.status === 'open' && existing._links?.checkout?.href) return existing._links.checkout.href;
  }
  const payment = await createInvoicePayment(env, inv, origin);
  await update(env, 'invoices', `id=eq.${inv.id}&status=eq.verstuurd`, { mollie_payment_id: payment.id, mollie_status: 'open' });
  return payment.checkoutUrl;
}

// Na een verkoop: zakt een product onder de grens, dan meteen een pushmelding (alleen op het moment dat het zakt).
async function warnLowStock(env, snap) {
  try {
    const levels = stockLevels(await select(env, 'stock_movements', 'select=product,boxes&limit=5000'));
    const limits = await stockLimits(env);
    for (const l of snap.lines.filter((x) => x.product)) {
      const now = levels[l.product];
      if (PRODUCT_KEYS.includes(l.product) && now < limits[l.product] && now + l.qty >= limits[l.product]) {
        await notifyOwner(env, { title: 'Voorraad laag', message: `Nog ${now} dozen ${PRODUCTS[l.product].label.toLowerCase()}. Bestel bij Krokant bij.`, url: `${siteOrigin(env)}/admin/voorraad`, urlTitle: 'Naar voorraad' });
      }
    }
  } catch (e) { console.error('low_stock_check_failed', e instanceof Error ? e.message : 'unknown'); }
}

const snapOf = (inv) => ({ ...inv.snapshot, number: inv.number });

// Na de allereerste "betaald": bevroren kopie met "Betaald", bevestigingsmail naar de klant en een melding voor jullie.
async function afterPaid(env, inv, paidAt, method) {
  const origin = siteOrigin(env);
  const snap = snapOf(inv);
  const methodLabel = METHODS[method] || '';
  const paidHtml = renderInvoice(snap, { paidAt, method: methodLabel });
  await update(env, 'invoices', `id=eq.${inv.id}`, { html: paidHtml }).catch(() => console.error('invoice_copy_failed'));
  const mail = { ...documentEmail('paid', snap, `${origin}/factuur/${inv.token}`, origin, { to: inv.snapshot.customer.email, method, paidAt }), attachments: await pdfAttachment(env, paidHtml, `Factuur ${snap.number} (betaald).pdf`, `facturen/${snap.number}-betaald.pdf`) };
  const { sent } = await sendOrderConfirmation(env, mail);
  if (sent) await update(env, 'invoices', `id=eq.${inv.id}`, { paid_mail_sent_at: new Date().toISOString() }).catch(() => {});
  await warnLowStock(env, snap);
  await notifyOwner(env, { title: 'Factuur betaald', message: `Factuur ${inv.number} is betaald (${snap.customer.company})`, url: `${origin}/admin/facturen/${inv.id}`, urlTitle: 'Bekijk factuur' });
}

// Betaald zetten (door Mollie of met de hand): alleen de eerste keer doet iets. Geeft true als dit de eerste keer was.
export async function settleInvoice(env, inv, { paidAt, method, actor }) {
  const res = await rpc(env, 'mark_invoice_paid', { p_invoice: inv.id, p_paid_at: paidAt || null, p_method: method || null, p_actor: actor });
  if (!res?.changed) return false;
  await afterPaid(env, inv, paidAt || new Date().toISOString(), method).catch((e) => console.error('invoice_paid_followup_failed', e instanceof Error ? e.message : 'unknown'));
  return true;
}

// Haalt de betaling op bij Mollie (de enige bron van waarheid) en past de factuur aan. null = geen factuurbetaling.
export async function syncInvoicePayment(env, paymentId) {
  if (typeof paymentId !== 'string' || !PAYMENT_ID.test(paymentId)) return null;
  const [inv] = await select(env, 'invoices', `select=*&mollie_payment_id=eq.${paymentId}`);
  if (!inv) return null;
  const payment = await getPayment(env, paymentId);
  // Het bedrag moet kloppen met de factuur; een afwijkende betaling wordt nooit "betaald".
  if (payment.amount?.currency !== 'EUR' || payment.amount?.value !== amountValue(inv.total_cents)) throw new Error('mollie_amount_mismatch');
  if (payment.status !== 'paid') {
    if (inv.status === 'verstuurd' && payment.status !== inv.mollie_status) await update(env, 'invoices', `id=eq.${inv.id}`, { mollie_status: payment.status });
    return { justPaid: false, status: payment.status };
  }
  const justPaid = await settleInvoice(env, inv, { paidAt: payment.paidAt, method: payment.method, actor: 'Mollie' });
  return { justPaid, status: 'paid', invoice: inv.number };
}

// Elke 15 minuten: open facturen nalopen voor het geval een melding is gemist.
export async function syncOpenInvoices(env) {
  if (!env.MOLLIE_API_KEY) return 0;
  let rows;
  try { rows = await select(env, 'invoices', 'select=mollie_payment_id&status=eq.verstuurd&mollie_payment_id=not.is.null&order=sent_at.desc&limit=20'); } catch { return 0; }
  let n = 0;
  for (const r of rows || []) {
    try { if ((await syncInvoicePayment(env, r.mollie_payment_id))?.justPaid) n += 1; } catch (e) { console.error('invoice_sync_failed', e instanceof Error ? e.message : 'unknown'); }
  }
  return n;
}

// Eén vriendelijke herinnering per factuur, de dag nadat de betaaltermijn is verstreken (cron, elke 15 minuten).
// Eerst bij Mollie nakijken of er niet net betaald is, dan de herinnering "claimen" (nooit twee keer), dan mailen.
export async function remindOverdueInvoices(env, today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date())) {
  if (!env.RESEND_API_KEY) return 0;
  let rows;
  try { rows = await select(env, 'invoices', `select=*,orders(order_number)&status=eq.verstuurd&reminder_sent_at=is.null&due_on=lt.${today}&due_on=gte.${addDays(today, -30)}&limit=10`); } catch { return 0; }
  const origin = siteOrigin(env);
  let sent = 0;
  for (const inv of rows || []) {
    try {
      if (inv.mollie_payment_id && env.MOLLIE_API_KEY) await syncInvoicePayment(env, inv.mollie_payment_id).catch(() => null);
      const [fresh] = await select(env, 'invoices', `select=status&id=eq.${inv.id}`);
      if (fresh?.status !== 'verstuurd') continue;
      const claimed = await update(env, 'invoices', `id=eq.${inv.id}&reminder_sent_at=is.null&status=eq.verstuurd`, { reminder_sent_at: new Date().toISOString() });
      if (!claimed?.length) continue;
      const mail = documentEmail('reminder', snapOf(inv), `${origin}/factuur/${inv.token}/betaal`, origin, { to: inv.snapshot.customer.email });
      if ((await sendOrderConfirmation(env, mail)).sent) {
        sent += 1;
        await rpc(env, 'add_order_event', { p_order_number: Number(inv.orders?.order_number), p_type: 'note', p_actor: 'systeem', p_source: 'automatisch', p_note: `Betaalherinnering voor factuur ${inv.number} verstuurd` }).catch(() => {});
        await notifyOwner(env, { title: 'Betaalherinnering verstuurd', message: `Factuur ${inv.number} was niet op tijd betaald; de klant kreeg een herinnering.`, url: `${origin}/admin/facturen/${inv.id}`, urlTitle: 'Bekijk factuur' });
      } else await update(env, 'invoices', `id=eq.${inv.id}`, { reminder_sent_at: null }).catch(() => {});
    } catch (e) { console.error('invoice_reminder_failed', e instanceof Error ? e.message : 'unknown'); }
  }
  return sent;
}

// Versturen naar de klant. Geeft false als de mail niet weg kon; dan blijft het een concept.
export async function sendDocument(env, kind, doc, actor = '') {
  const origin = siteOrigin(env);
  const snap = snapOf(doc);
  const url = `${origin}/${kind === 'quote' ? 'offerte' : 'factuur'}/${doc.token}`;
  // Met INBOUND_DOMAIN (Resend inbound) gaat het antwoord op een offerte naar het systeem in plaats van naar een mailbox.
  const replyTo = kind === 'quote' && env.INBOUND_DOMAIN ? `offerte-${doc.number.toLowerCase()}@${env.INBOUND_DOMAIN}` : undefined;
  const html = kind === 'quote' ? renderQuote(snap) : renderInvoice(snap, { url: `${url}/betaal` });
  const mail = { ...documentEmail(kind === 'quote' ? 'quote' : 'invoice', snap, kind === 'quote' ? url : `${url}/betaal`, origin, { to: doc.snapshot.customer.email }), replyTo, attachments: await pdfAttachment(env, html, `${kind === 'quote' ? 'Offerte' : 'Factuur'} ${snap.number}.pdf`, `${kind === 'quote' ? 'offertes' : 'facturen'}/${snap.number}.pdf`) };
  const { sent } = await sendOrderConfirmation(env, mail);
  if (!sent) return false;
  await update(env, kind === 'quote' ? 'quotes' : 'invoices', `id=eq.${doc.id}`, { status: 'verstuurd', sent_at: new Date().toISOString(), html, ...(kind === 'invoice' && actor ? { sent_by: actor } : {}) });
  return true;
}

// ------------------------------------------------------------------------------------------ openbare pagina's
const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
};
const gone = () => new Response('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Niet gevonden</title><p style="font:16px Arial;padding:2rem">Deze link werkt niet (meer). Mail orders@eetbuyt.nl als je een kopie nodig hebt.</p>', { status: 404, headers: HEADERS });

// /offerte/<code>, /factuur/<code> en /factuur/<code>/betaal
export async function documentPage(request, env, url) {
  const m = /^\/(offerte|factuur)\/([^/]+)(\/betaal|\/akkoord)?$/.exec(url.pathname);
  const post = request.method === 'POST' && m?.[1] === 'offerte' && m[3] === '/akkoord';
  const get = request.method === 'GET' && m && (m[1] === 'offerte' ? !m[3] : m[3] !== '/akkoord');
  if (!m || !(post || get) || !isTokenShape(m[2])) return gone();
  const origin = siteOrigin(env);
  try {
    if (m[1] === 'offerte') {
      let [q] = await select(env, 'quotes', `select=*&token=eq.${m[2]}&status=in.(verstuurd,akkoord)`);
      if (!q) return gone();
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
      if (post) {
        if (q.status === 'verstuurd' && q.snapshot.valid_until >= today) await acceptQuote(env, q, 'knop', 'klant');
        return Response.redirect(`${origin}/offerte/${q.token}`, 303);
      }
      const open = q.status === 'verstuurd' && q.snapshot.valid_until >= today;
      return new Response(renderQuote(snapOf(q), q.status === 'akkoord' ? { acceptedAt: q.accepted_at } : open ? { acceptUrl: `${origin}/offerte/${q.token}/akkoord` } : {}), { headers: HEADERS });
    }
    let [inv] = await select(env, 'invoices', `select=*&token=eq.${m[2]}&status=in.(verstuurd,betaald)`);
    if (!inv) return gone();
    // Net terug van Mollie en de melding is er nog niet: eerst even bijwerken zodat de pagina klopt.
    if (inv.status === 'verstuurd' && inv.mollie_payment_id && env.MOLLIE_API_KEY) {
      await syncInvoicePayment(env, inv.mollie_payment_id).catch(() => {});
      [inv] = await select(env, 'invoices', `select=*&id=eq.${inv.id}`);
    }
    if (m[3]) {
      if (inv.status === 'betaald' || !env.MOLLIE_API_KEY) return Response.redirect(`${origin}/factuur/${inv.token}`, 303);
      const checkout = await checkoutFor(env, inv, origin);
      return Response.redirect(checkout || `${origin}/factuur/${inv.token}`, 303);
    }
    const snap = snapOf(inv);
    return new Response(renderInvoice(snap, inv.status === 'betaald' ? { paidAt: inv.paid_at, method: METHODS[inv.paid_method] || '' } : { url: `${origin}/factuur/${inv.token}/betaal` }), { headers: HEADERS });
  } catch (e) {
    console.error('document_page_failed', e instanceof Error ? e.message : 'unknown');
    return new Response('<!doctype html><meta charset="utf-8"><title>Even geduld</title><p style="font:16px Arial;padding:2rem">Er ging iets mis. Probeer het zo nog eens, of mail orders@eetbuyt.nl.</p>', { status: 500, headers: HEADERS });
  }
}
