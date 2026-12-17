// Worker voor eetbuyt.nl: alleen /api/*. Alle andere paden komen uit de statische bestanden (env.ASSETS).
// Fase 1: bestelaanvragen (POST /api/order) en zakelijke aanvragen (POST /api/request) vastleggen in Supabase.
import baseCatalog from '../public/data/products.json';
import { currentCatalog } from './lib/sheetPrices.js';
import { validateOrder, formatEuro } from './lib/validate.js';
import { validateRequest, requestSummary } from './lib/requestForm.js';
import { isValidEmail, firstNameField } from './lib/input.js';
import { validateWaitlist } from './lib/waitlist.js';
import { verifyTurnstile } from './lib/turnstile.js';
import { rpc, insert, select, update, SupabaseError } from './lib/supabase.js';
import { sendPaidMails, sendReminders } from './lib/payMail.js';
import { canPayOnline, createPayment, getPayment, syncPayment, paymentStateFor, retryPayment } from './lib/mollie.js';
import { notifyOwner } from './lib/notify.js';
import { sendOrderConfirmation, sendBusinessRequestMail } from './lib/resend.js';
import { orderConfirmationEmail, orderInternalEmail } from './lib/emailTemplates.js';
import { upcomingDates } from './lib/delivery.js';
import { currentUserName, handleLogin, logoutResponse, redirectToLogin, setup2fa, csrfToken, checkPost } from './lib/adminAuth.js';
import { assetResponse, manifestResponse } from './lib/adminUi.js';
import { serveVideo, VIDEO_PATHS } from './lib/video.js';
import { homePage, ordersPage, searchOrders, orderDetailPage, postStatus, postNote, postInvoice } from './lib/adminOrders.js';
import { deliveryPage, postShare, postRevoke, postRoute, sharedList } from './lib/adminDelivery.js';
import { analyticsPage } from './lib/adminAnalytics.js';
import { particulierPage, particulierDetailPage, privateRequestsPage, businessPage, postRequestStatus, morePage } from './lib/adminPeople.js';
import { archivedPdfResponse } from './lib/pdfArchive.js';
import { archivePage, quotePage, invoicePage, copyPage, invoiceFormPage, postQuoteCreate, postInvoiceCreate, postDocAction } from './lib/adminDocs.js';
import { stockPage, postInkoop, postAfboeken, postGrens, postScan } from './lib/adminStock.js';
import { documentPage, syncInvoicePayment, syncOpenInvoices, remindOverdueInvoices } from './lib/invoicePay.js';
import { exportCsv } from './lib/adminExport.js';
import { insightsPage, agentSnapshot } from './lib/adminInsights.js';
import { handleInboundMail } from './lib/inboundMail.js';
import { suggestAddresses } from './lib/geocode.js';
import { manualRequestPage, postManualRequest, orderFormPage, postOrder, customersPage, newCustomerPage, customerPage, postCustomer, postWeekly, postPrice } from './lib/adminB2b.js';

// Verkoopschakelaar: SALES_OPEN staat in wrangler.jsonc. Staat die niet op "true", dan kunnen alleen
// ingelogde beheerders (/admin/login) bestellen. Dit is de echte afsluiting; de blur op de site is alleen de weergave.
const salesOpen = (env) => env.SALES_OPEN === 'true';
const isDeveloper = async (request, env) => Boolean(await currentUserName(request, env));

async function handleShopStatus(request, env) {
  const open = salesOpen(env);
  return json(200, { ok: true, open, dev: !open && (await isDeveloper(request, env)) });
}

const MAX_PER_SLOT = 5; // zelfde getal als in supabase/migrations/0004 (daar is het de echte grens)

const MAX_BODY_BYTES = 20 * 1024;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
const error = (status, code) => json(status, { ok: false, error: code });

const redirect = (request, path) => new Response(null, { status: 303, headers: { Location: new URL(path, request.url).toString() } });

const formPage = (status, text) =>
  new Response(`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BUYT</title><p style="font:16px/1.5 system-ui;max-width:32rem;margin:3rem auto;padding:0 1rem">${text} <a href="/">Terug naar de site</a></p>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });

// Alleen verzoeken vanaf de eigen site (als de browser een Origin meestuurt).
function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
}

// Leest de aanvraag als JSON of (voor bezoekers zonder JavaScript) als gewoon formulier.
async function readBody(request) {
  const declared = Number(request.headers.get('Content-Length'));
  if (declared > MAX_BODY_BYTES) return { tooLarge: true };
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { tooLarge: true };

  const type = request.headers.get('Content-Type') || '';
  if (type.includes('application/json')) {
    try { return { data: JSON.parse(text), form: false }; } catch (_) { return { bad: true }; }
  }
  if (type.includes('application/x-www-form-urlencoded')) {
    return { data: Object.fromEntries(new URLSearchParams(text)), form: true };
  }
  return { bad: true };
}

const turnstileToken = (data) => data.turnstile ?? data['cf-turnstile-response'];

// Dataminimalisatie (art. 5 lid 1 sub c AVG): de pushmelding bevat alleen bestelnummer en bedrag,
// geen naam, plaats, e-mailadres, producten of berichttekst. De details staan achter de link
// (beheer), in Supabase en in de mail naar orders@eetbuyt.nl.
function orderMessage(order, result, origin) {
  const total = order.has_unpriced && order.total_estimate_cents === 0 ? 'volgt' : (order.is_indicative ? 'ca. ' : '') + formatEuro(order.total_estimate_cents);
  return {
    title: 'Nieuwe bestelling',
    message: `Nieuwe bestelling #${result.order_number} – ${total}`,
    url: `${origin}/admin/orders/${result.order_number}`,
    urlTitle: 'Bekijk bestelling'
  };
}

// De prijslijst zoals deze aanvrager hem krijgt. Ontwikkelmodus: is de winkel dicht en is de beheerder ingelogd, dan staat
// online betalen aan zodra MOLLIE_API_KEY er is (met de test_-sleutel), ook als "paymentsLive" nog uit staat.
// Bezoekers merken daar niets van; voor hen beslist alleen "paymentsLive" in products.json.
async function effectiveCatalog(request, env) {
  const catalog = await currentCatalog(env, baseCatalog);
  if (!salesOpen(env) && env.MOLLIE_API_KEY && (await isDeveloper(request, env))) return { ...catalog, paymentsLive: true, devPayments: true };
  return catalog;
}

async function handleOrder(request, env, ctx) {
  if (!salesOpen(env) && !(await isDeveloper(request, env))) return error(403, 'sales_closed');

  const body = await readBody(request);
  if (body.tooLarge) return error(413, 'invalid_input');
  if (body.bad || body.form) return error(400, 'invalid_input');
  const data = body.data;
  if (!data || typeof data !== 'object') return error(400, 'invalid_input');

  if (data['bot-field']) return error(400, 'invalid_input');
  if (!(await verifyTurnstile(env, turnstileToken(data), request.headers.get('CF-Connecting-IP')))) return error(400, 'turnstile_failed');

  const catalog = await effectiveCatalog(request, env);
  const checked = validateOrder(data, catalog);
  if (!checked.ok) return error(400, 'invalid_input');
  const order = checked.value;

  let result;
  try {
    result = await rpc(env, 'create_order', { payload: order });
  } catch (e) {
    if (e instanceof SupabaseError && e.detail?.message === 'rate_limited') return error(429, 'rate_limited');
    if (e instanceof SupabaseError && e.detail?.message === 'slot_full') return error(409, 'slot_full');
    console.error('create_order_failed', e instanceof SupabaseError ? e.status : 'unknown');
    return error(500, 'server_error');
  }

  // De pushmelding gaat meteen, alleen de eerste keer; een herhaald verzoek (dubbelklik) geeft dezelfde bestelling terug.
  const origin = new URL(request.url).origin;
  if (!result.existing) ctx.waitUntil(notifyOwner(env, orderMessage(order, result, origin)));

  // Online betalen (Mollie): maak een betaling en stuur de klant naar de betaalpagina. Lukt dat niet, dan blijft de
  // bestelling gewoon als aanvraag staan en nemen we contact op.
  let checkoutUrl = null;
  if (canPayOnline(env, catalog, order)) {
    try {
      const origin = new URL(request.url).origin;
      const [row] = await select(env, 'orders', `select=mollie_status,mollie_payment_id&order_number=eq.${result.order_number}`);
      if (row?.mollie_status === 'paid') return json(200, { ok: true, order_number: result.order_number, token: result.lookup_token, paid: true });
      const existing = row?.mollie_payment_id ? await getPayment(env, row.mollie_payment_id) : null;
      if (existing?.status === 'open' && existing._links?.checkout?.href) {
        checkoutUrl = existing._links.checkout.href;
      } else {
        const payment = await createPayment(env, { orderNumber: result.order_number, token: result.lookup_token, cents: order.total_estimate_cents, origin });
        await update(env, 'orders', `order_number=eq.${result.order_number}`, { mollie_payment_id: payment.id, mollie_status: 'open' });
        checkoutUrl = payment.checkoutUrl;
      }
    } catch (e) {
      console.error('mollie_create_failed', e instanceof Error ? e.message : 'unknown');
    }
  }

  // De mails: bij online betalen pas na de betaling (sendPaidMails, vanuit de webhook). Zonder online betaling
  // (of als de betaling niet kon worden aangemaakt) gaan ze nu, als bevestiging dat de bestelling binnen is.
  if (!result.existing && !checkoutUrl) {
    ctx.waitUntil(sendOrderConfirmation(env, orderConfirmationEmail(order, result, origin)));
    ctx.waitUntil(sendOrderConfirmation(env, orderInternalEmail(order, result, origin)));
  }

  return json(200, { ok: true, order_number: result.order_number, token: result.lookup_token, ...(checkoutUrl ? { checkoutUrl } : {}) });
}

// De betaling is net binnengekomen (dit gebeurt precies één keer per bestelling): pushmelding en de mails.
function onJustPaid(env, ctx, request, synced) {
  ctx.waitUntil(notifyOwner(env, {
    title: 'Betaling ontvangen',
    message: `Bestelling #${synced.orderNumber} is betaald`,
    url: `${new URL(request.url).origin}/admin/orders/${synced.orderNumber}`,
    urlTitle: 'Bekijk bestelling'
  }));
  ctx.waitUntil(sendPaidMails(env, synced.orderNumber, synced.method));
}

// Mollie meldt hier dat een betaling is veranderd: alleen een ID, de echte status halen we zelf bij Mollie op.
async function handleMollieWebhook(request, env, ctx) {
  const text = await request.text();
  const id = text.length <= 200 ? new URLSearchParams(text).get('id') : null;
  try {
    const synced = await syncPayment(env, id);
    if (synced?.justPaid) onJustPaid(env, ctx, request, synced);
    // Geen bestelling met dit ID: dan is het een factuurbetaling (bevestiging, voorraad en melding volgen vanzelf).
    if (!synced) await syncInvoicePayment(env, id);
  } catch (e) {
    // Een fout geven we door aan Mollie (niet-200), dan probeert Mollie het later opnieuw.
    console.error('mollie_webhook_failed', e instanceof Error ? e.message : 'unknown');
    return new Response('error', { status: 500 });
  }
  return new Response('ok', { status: 200 });
}

// "Opnieuw betalen" op de bedankpagina: een nieuwe betaling voor dezelfde bestelling, zonder het formulier opnieuw in te vullen.
async function handleOrderRetry(request, env) {
  const token = new URL(request.url).searchParams.get('t') || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token) || !env.MOLLIE_API_KEY) return error(400, 'invalid_input');
  try {
    const result = await retryPayment(env, token, new URL(request.url).origin);
    if (!result?.checkoutUrl) return error(409, 'not_retryable');
    return json(200, { ok: true, checkoutUrl: result.checkoutUrl });
  } catch (e) {
    console.error('order_retry_failed', e instanceof Error ? e.message : 'unknown');
    return error(500, 'server_error');
  }
}

// De bedankpagina vraagt hier de betaalstatus op met het geheime token uit de redirect. Staat de bestelling nog
// op "wacht op betaling", dan vragen we Mollie meteen (de webhook kan later zijn dan de klant).
async function handleOrderStatus(request, env, ctx) {
  const token = new URL(request.url).searchParams.get('t') || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return error(400, 'invalid_input');
  try {
    const [row] = await select(env, 'orders', `select=mollie_status,mollie_payment_id&lookup_token=eq.${token}`);
    if (!row) return error(404, 'not_found');
    let status = paymentStateFor(row.mollie_status);
    let checkoutUrl = null;
    if (status === 'wacht_op_betaling' && row.mollie_payment_id) {
      const synced = await syncPayment(env, row.mollie_payment_id);
      if (synced) { status = synced.status; checkoutUrl = synced.checkoutUrl; }
      if (synced?.justPaid) onJustPaid(env, ctx, request, synced);
    }
    return json(200, { ok: true, status, ...(checkoutUrl ? { checkoutUrl } : {}) });
  } catch (e) {
    console.error('order_status_failed', e instanceof Error ? e.message : 'unknown');
    return error(500, 'server_error');
  }
}

async function handleRequest(request, env, ctx) {
  const body = await readBody(request);
  const wantsRedirect = body.form === true;
  const reject = (status, code, text) => (wantsRedirect ? formPage(status, text) : error(status, code));

  if (body.tooLarge) return reject(413, 'invalid_input', 'Je bericht is te groot.');
  if (body.bad || !body.data || typeof body.data !== 'object') return reject(400, 'invalid_input', 'Je bericht kon niet worden verwerkt.');
  const data = body.data;

  if (data['bot-field']) return reject(400, 'invalid_input', 'Je bericht kon niet worden verwerkt.');
  if (!(await verifyTurnstile(env, turnstileToken(data), request.headers.get('CF-Connecting-IP')))) {
    return reject(400, 'turnstile_failed', 'We konden niet controleren dat je geen robot bent. Probeer het opnieuw.');
  }

  const checked = validateRequest(data);
  if (!checked.ok) return reject(400, 'invalid_input', 'Controleer de verplichte velden en probeer het opnieuw.');

  try {
    await insert(env, 'business_requests', checked.value);
  } catch (e) {
    console.error('business_request_failed', e instanceof SupabaseError ? e.status : 'unknown');
    return reject(500, 'server_error', 'Je bericht is niet verstuurd. Probeer het later opnieuw.');
  }

  ctx.waitUntil(sendBusinessRequestMail(env, { ...checked.value, message: requestSummary(checked.value) }));
  ctx.waitUntil(notifyOwner(env, {
    // Geen naam, e-mailadres of berichttekst in de melding (dataminimalisatie).
    title: checked.value.type === 'particulier' ? 'Nieuwe particuliere aanvraag' : checked.value.kind === 'vraag' ? 'Nieuwe vraag' : 'Nieuwe aanvraag',
    message: `Nieuwe ${checked.value.type === 'particulier' ? 'particuliere aanvraag' : checked.value.kind === 'vraag' ? 'vraag' : 'aanvraag'} via de website binnen`,
    url: `${new URL(request.url).origin}/admin/${checked.value.type === 'particulier' ? 'particulier-aanvragen' : 'business'}`,
    urlTitle: 'Bekijk in het beheer'
  }));

  return wantsRedirect ? redirect(request, '/bedankt.html') : json(200, { ok: true });
}

// Bronnen die een inschrijving mag meegeven; alles anders telt als 'website'.
// 'instagram' komt van de losse pagina /nieuwsbrief (link in de Instagram-story).
const NEWSLETTER_SOURCES = new Set(['website', 'instagram']);

async function handleNewsletter(request, env) {
  const body = await readBody(request);
  // Zonder JavaScript post de pagina /nieuwsbrief een gewoon formulier: dan sturen we terug naar die pagina.
  const wantsRedirect = body.form === true;
  const reject = (status, code, text) => (wantsRedirect ? formPage(status, text) : error(status, code));

  if (body.tooLarge || body.bad || !body.data || typeof body.data !== 'object') return reject(400, 'invalid_input', 'Je inschrijving kon niet worden verwerkt.');
  const data = body.data;

  if (data['bot-field']) return reject(400, 'invalid_input', 'Je inschrijving kon niet worden verwerkt.');
  if (!(await verifyTurnstile(env, turnstileToken(data), request.headers.get('CF-Connecting-IP')))) {
    return reject(400, 'turnstile_failed', 'De controle tegen spam is niet gelukt. Probeer het opnieuw.');
  }

  const email = typeof data.email === 'string' ? data.email.trim() : '';
  if (!isValidEmail(email)) return reject(400, 'invalid_input', 'Dit e-mailadres klopt niet. Probeer het opnieuw.');
  const source = NEWSLETTER_SOURCES.has(data.source) ? data.source : 'website';
  const first_name = firstNameField(data.first_name);

  try {
    await insert(env, 'newsletter_signups', { email, source, first_name });
  } catch (e) {
    // 409 = dit adres stond er al in: voor de bezoeker is dat hetzelfde als net ingeschreven. Geeft hij nu een voornaam,
    // dan vullen we die aan, maar alleen als er nog geen stond.
    if (e instanceof SupabaseError && e.status === 409 && first_name) {
      await update(env, 'newsletter_signups', `email=eq.${encodeURIComponent(email)}&first_name=is.null`, { first_name }).catch(() => {});
    }
    if (!(e instanceof SupabaseError && e.status === 409)) {
      console.error('newsletter_failed', e instanceof SupabaseError ? e.status : 'unknown');
      return reject(500, 'server_error', 'Je inschrijving is niet gelukt. Probeer het later opnieuw.');
    }
  }

  return wantsRedirect ? redirect(request, '/nieuwsbrief?ingeschreven=1') : json(200, { ok: true });
}

// Wachtlijst: een e-mailadres (en thuis of zakelijk) in waitlist_signups. Staat het nieuwsbriefvakje aan, dan komt het adres
// ook in newsletter_signups (source 'wachtlijst'). Een zakelijke aanmelding komt ook binnen als zakelijke aanvraag.
async function handleWaitlist(request, env, ctx) {
  const body = await readBody(request);
  if (body.tooLarge || body.bad || !body.data || typeof body.data !== 'object') return error(400, 'invalid_input');
  const data = body.data;

  if (data['bot-field']) return error(400, 'invalid_input');
  if (!(await verifyTurnstile(env, turnstileToken(data), request.headers.get('CF-Connecting-IP')))) {
    return error(400, 'turnstile_failed');
  }

  const checked = validateWaitlist(data);
  if (!checked.ok) return error(400, 'invalid_input');
  const { email, segment, newsletter } = checked.value;

  let isNew = true;
  try {
    await insert(env, 'waitlist_signups', { email, segment, newsletter });
  } catch (e) {
    // 409 = dit adres stond er al in: voor de bezoeker is dat hetzelfde als net aangemeld.
    if (e instanceof SupabaseError && e.status === 409) isNew = false;
    else {
      console.error('waitlist_failed', e instanceof SupabaseError ? e.status : 'unknown');
      return error(500, 'server_error');
    }
  }

  if (newsletter) {
    try {
      await insert(env, 'newsletter_signups', { email, source: 'wachtlijst' });
    } catch (e) {
      if (!(e instanceof SupabaseError && e.status === 409)) console.error('waitlist_newsletter_failed', e instanceof SupabaseError ? e.status : 'unknown');
    }
  }

  if (isNew && segment === 'zakelijk') {
    try {
      await insert(env, 'business_requests', {
        name: 'Wachtlijst (zakelijk)',
        email,
        type: 'zakelijk',
        kind: 'wachtlijst',
        message: 'Aangemeld via de wachtlijst op de homepage. Geen bericht.'
      });
    } catch (e) {
      console.error('waitlist_business_failed', e instanceof SupabaseError ? e.status : 'unknown');
    }
  }

  if (isNew) {
    ctx.waitUntil(notifyOwner(env, {
      title: segment === 'zakelijk' ? 'Wachtlijst: zakelijk' : 'Wachtlijst: nieuwe aanmelding',
      // Geen e-mailadres in de melding (dataminimalisatie).
      message: segment === 'zakelijk' ? 'Nieuwe zakelijke aanmelding op de wachtlijst' : 'Nieuwe aanmelding op de wachtlijst',
      url: `${new URL(request.url).origin}/admin/business`,
      urlTitle: 'Bekijk in het beheer'
    }));
  }

  return json(200, { ok: true });
}

// Openbare, alleen-lezen lijst met de eerstvolgende boekbare bezorgmomenten en hun vrije plekken.
// Geen persoonsgegevens, dus geen Turnstile/honeypot nodig voor dit ene, informatieve endpoint.
async function handleDeliverySlots(request, env) {
  const dates = upcomingDates();
  if (!dates.length) return json(200, { slots: [] });

  const from = dates[0].date;
  let counts = [];
  try {
    counts = await select(
      env,
      'orders',
      `select=delivery_date,delivery_window&delivery_date=gte.${from}&status=neq.geannuleerd`
    );
  } catch (e) {
    console.error('delivery_slots_failed', e instanceof SupabaseError ? e.status : 'unknown');
    return error(500, 'server_error');
  }

  const taken = new Map();
  for (const row of counts) {
    const key = `${row.delivery_date}|${row.delivery_window}`;
    taken.set(key, (taken.get(key) || 0) + 1);
  }

  const slots = dates.flatMap((d) =>
    d.windows.map((window) => ({
      date: d.date,
      weekday: d.weekday,
      window,
      remaining: Math.max(0, MAX_PER_SLOT - (taken.get(`${d.date}|${window}`) || 0))
    }))
  );
  return json(200, { slots });
}

// De winkel (mandje en productkaarten) leest de prijzen hier. Zonder koppeling met het sheet is dit gewoon products.json.
async function handleProducts(request, env) {
  const catalog = await effectiveCatalog(request, env);
  const res = json(200, catalog);
  // Voor een ontwikkelaar (winkel dicht, beheerder ingelogd) staat online betalen aan; dat antwoord mag nooit gedeeld worden.
  res.headers.set('Cache-Control', catalog.devPayments ? 'private, no-store' : 'public, max-age=60');
  return res;
}

// Adressuggesties voor het bestelformulier op de site (PDOK, geen persoonsgegevens: alleen wat er getypt is).
// Cache-Control public: Cloudflare houdt dezelfde zoekopdracht een uur vast, dat beperkt het aantal PDOK-aanvragen.
async function handleAddress(request) {
  const q = new URL(request.url).searchParams.get('q');
  return new Response(JSON.stringify(await suggestAddresses(q)), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

const routes = {
  '/api/adres': { GET: handleAddress },
  '/api/products': { GET: handleProducts },
  '/api/order': { POST: handleOrder },
  '/api/order-status': { GET: handleOrderStatus },
  '/api/mollie-webhook': { POST: handleMollieWebhook },
  '/api/inbound-mail': { POST: handleInboundMail },
  '/api/agent/snapshot': { GET: agentSnapshot },
  '/api/order-retry': { POST: handleOrderRetry },
  '/api/request': { POST: handleRequest },
  '/api/newsletter': { POST: handleNewsletter },
  '/api/waitlist': { POST: handleWaitlist },
  '/api/delivery-slots': { GET: handleDeliverySlots },
  '/api/shop-status': { GET: handleShopStatus }
};

// Beheer: /admin/* (zie docs/ontwerp-beheerportaal.md). Alleen /admin/login en de stijl/script zijn open;
// al het andere vraagt een geldige sessie. POST-verzoeken dragen een CSRF-token (adminAuth.checkPost).
async function readForm(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  return new URLSearchParams(text);
}

async function handleAdmin(request, env, ctx, url) {
  const { pathname } = url;
  const method = request.method;

  if (pathname === '/admin/admin.css' && method === 'GET') return assetResponse('css');
  if (pathname === '/admin/admin.js' && method === 'GET') return assetResponse('js');
  if (pathname === '/admin/map.js' && method === 'GET') return assetResponse('map');
  if (pathname === '/admin/manifest.webmanifest' && method === 'GET') return manifestResponse();
  if (pathname === '/admin/login') {
    if (method === 'GET' || method === 'POST') return handleLogin(request, env);
    return error(405, 'method_not_allowed');
  }

  const user = await currentUserName(request, env);
  if (!user) return redirectToLogin(pathname);

  if (pathname === '/admin/logout') {
    if (method !== 'POST') return redirect(request, '/admin');
    const form = await readForm(request);
    if (!form || !(await checkPost(request, env, form))) return error(403, 'forbidden');
    return logoutResponse();
  }

  if (method === 'GET') {
    if (pathname === '/admin' || pathname === '/admin/') return homePage(env, request, user, url);
    if (pathname === '/admin/orders') return ordersPage(env, request, user, url);
    if (pathname === '/admin/setup-2fa') return setup2fa(url, user, await csrfToken(request, env));
    if (pathname === '/admin/delivery') return deliveryPage(env, request, user, url);
    if (pathname === '/admin/customers') return customersPage(env, request, user, url);
    if (pathname === '/admin/business') return businessPage(env, request, user, url);
    if (pathname === '/admin/business/new') return manualRequestPage(env, request, user);
    if (pathname === '/admin/inzichten') return insightsPage(env, request, user);
    if (pathname === '/admin/adres') return new Response(JSON.stringify(await suggestAddresses(url.searchParams.get('q'))), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    const ex = /^\/admin\/export\/(facturen|inkoop|voorraad)\.csv$/.exec(pathname);
    if (ex) return exportCsv(env, ex[1], url);
    if (pathname === '/admin/more') return morePage(env, request, user);
    if (pathname === '/admin/analytics') return analyticsPage(env, request, user, url);
    if (pathname === '/admin/orders/new') return orderFormPage(env, request, user, url);
    if (pathname === '/admin/facturen') return archivePage(env, request, user, url);
    if (pathname === '/admin/voorraad') return stockPage(env, request, user, url);
    const pdfm = /^\/admin\/documenten\/(offertes|facturen)\/([A-Za-z0-9-]{1,40})\.pdf$/.exec(pathname);
    if (pdfm) return archivedPdfResponse(env, pdfm[1], pdfm[2]);
    const df = /^\/admin\/(offertes|facturen)\/([0-9a-f-]{36})(\/kopie)?$/.exec(pathname);
    if (df) return df[3] ? copyPage(env, df[2], df[1] === 'offertes' ? 'quote' : 'invoice') : df[1] === 'offertes' ? quotePage(env, request, user, df[2], url) : invoicePage(env, request, user, df[2], url);
    const invf = /^\/admin\/orders\/(\d{1,12})\/factuur$/.exec(pathname);
    if (invf) return invoiceFormPage(env, request, user, invf[1]);
    const edit = /^\/admin\/orders\/(\d{1,12})\/edit$/.exec(pathname);
    if (edit) return orderFormPage(env, request, user, url, edit[1]);
    if (pathname === '/admin/customers/new') return newCustomerPage(env, request, user);
    const c = /^\/admin\/customers\/([0-9a-f-]{36})$/.exec(pathname);
    if (c) return customerPage(env, request, user, c[1], url);
    if (pathname === '/admin/particulier') return particulierPage(env, request, user, url);
    if (pathname === '/admin/particulier-aanvragen') return privateRequestsPage(env, request, user, url);
    const old = /^\/admin\/particulier\/(\d+)$/.exec(pathname);
    if (old) return particulierDetailPage(env, request, user, old[1]);
    const m = /^\/admin\/orders\/(\d+)$/.exec(pathname);
    if (m) return orderDetailPage(env, request, user, m[1], url);
    return error(404, 'not_found');
  }

  if (method === 'POST') {
    if (pathname === '/admin/voorraad/scan') return postScan(env, request, user, url); // bestandsupload: geen readForm
    const form = await readForm(request);
    if (!form) return error(413, 'invalid_input');
    if (pathname === '/admin/orders') return searchOrders(env, request, user, form);
    if (pathname === '/admin/delivery/share') return postShare(env, request, user, form);
    if (pathname === '/admin/delivery/revoke') return postRevoke(env, request, form);
    if (pathname === '/admin/delivery/route') return postRoute(env, ctx, request, user, form);
    const q = /^\/admin\/requests\/([0-9a-f-]{36})\/status$/.exec(pathname);
    if (q) return postRequestStatus(env, request, user, q[1], form);
    if (pathname === '/admin/orders/new') return postOrder(env, request, user, form);
    if (pathname === '/admin/business/new') return postManualRequest(env, request, user, form);
    if (pathname === '/admin/voorraad/grens') return postGrens(env, request, user, url, form);
    const edit = /^\/admin\/orders\/(\d{1,12})\/edit$/.exec(pathname);
    if (edit) return postOrder(env, request, user, form, edit[1]);
    const inv = /^\/admin\/orders\/(\d{1,12})\/invoice$/.exec(pathname);
    if (inv) return postInvoice(env, request, user, inv[1], form);
    if (pathname === '/admin/customers/new') return postCustomer(env, request, user, form);
    const cust = /^\/admin\/customers\/([0-9a-f-]{36})(\/weekly)?$/.exec(pathname);
    if (cust) return cust[2] ? postWeekly(env, request, user, cust[1], form) : postCustomer(env, request, user, form, cust[1]);
    if (pathname === '/admin/settings/price') return postPrice(env, request, form);
    if (pathname === '/admin/voorraad/inkoop') return postInkoop(env, request, user, url, form);
    if (pathname === '/admin/voorraad/afboeken') return postAfboeken(env, request, user, url, form);
    const oq = /^\/admin\/orders\/(\d{1,12})\/(offerte|factuur)$/.exec(pathname);
    if (oq) return oq[2] === 'offerte' ? postQuoteCreate(env, request, user, oq[1], form) : postInvoiceCreate(env, request, user, oq[1], form);
    const da = /^\/admin\/(offertes|facturen)\/([0-9a-f-]{36})\/(send|akkoord|paid|void)$/.exec(pathname);
    if (da) return postDocAction(env, request, user, da[1] === 'offertes' ? 'quote' : 'invoice', da[2], da[3], form);
    const s = /^\/admin\/orders\/(\d+)\/(status|note)$/.exec(pathname);
    if (s) return s[2] === 'status' ? postStatus(env, ctx, request, user, s[1], form) : postNote(env, request, user, s[1], form);
    return error(404, 'not_found');
  }
  return error(405, 'method_not_allowed');
}

// Tabbladen krijgen het ronde icoon (diepgroene cirkel, crème logo; sinds 30 nov 2026); zoekmachines (Google, Bing, DuckDuckGo, Yandex, Baidu, enz.; herkend aan de user-agent) krijgen op dezelfde adressen het donkergroene icoon uit /assets/google/.
// Alleen de iconen worden zo geserveerd; zie wrangler.jsonc (run_worker_first) voor de paden.
const SEARCH_BOT = /bot|crawl|spider|slurp|google|bing|duckduck|yandex|baidu|seznam|qwant|ecosia|favicon/i;
const FAVICON_PATHS = new Set(['/favicon.ico', '/assets/favicon-32.png', '/assets/favicon-48.png', '/assets/favicon-96.png', '/assets/favicon-192.png']);

async function serveFavicon(request, env, url) {
  const forSearch = SEARCH_BOT.test(request.headers.get('User-Agent') || '');
  const target = forSearch ? new URL(`/assets/google/${url.pathname.split('/').pop()}`, url) : url;
  const res = await env.ASSETS.fetch(forSearch ? new Request(target, request) : request);
  const out = new Response(res.body, res);
  out.headers.set('Vary', 'User-Agent');
  return out;
}

export default {
  // Elke 15 minuten (wrangler.jsonc, triggers): betaalherinneringen en de vaste weekbestellingen.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(sendReminders(env));
    ctx.waitUntil(syncOpenInvoices(env).then(() => remindOverdueInvoices(env)));
    ctx.waitUntil(rpc(env, 'create_weekly_orders', {}).catch(() => console.error('weekly_orders_failed')));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    // Gedeelde bezorglijst voor de bezorgdienst: geen login, wel een code die niet te raden is (adminDelivery.js).
    const share = /^\/bezorging\/([A-Za-z0-9_-]{1,64})$/.exec(pathname);
    if (share && request.method === 'GET') return sharedList(env, share[1]);

    if (pathname === '/admin' || pathname.startsWith('/admin/')) return handleAdmin(request, env, ctx, url);
    if (pathname.startsWith('/offerte/') || pathname.startsWith('/factuur/')) return documentPage(request, env, url);

    if (FAVICON_PATHS.has(pathname) && (request.method === 'GET' || request.method === 'HEAD')) return serveFavicon(request, env, url);

    if (VIDEO_PATHS.has(pathname)) return serveVideo(request, env);

    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    const route = routes[pathname];
    if (!route) return error(404, 'not_found');
    const handler = route[request.method];
    if (!handler) return new Response(JSON.stringify({ ok: false, error: 'method_not_allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: Object.keys(route).join(', '), 'Cache-Control': 'no-store' }
    });
    if (request.method === 'POST' && !sameOrigin(request)) return error(403, 'forbidden');

    try {
      return await handler(request, env, ctx);
    } catch (_) {
      console.error('unhandled_error');
      return error(500, 'server_error');
    }
  }
};
