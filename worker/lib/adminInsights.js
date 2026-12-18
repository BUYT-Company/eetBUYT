// Inzichten: voorraadprognose, geld en aandachtspunten. Alleen lezen. Dezelfde gegevens gaan (zonder persoonsgegevens) naar de agent-koppeling.
import { select } from './supabase.js';
import { esc, layout } from './adminUi.js';
import { eur, fmtLongDay, amsterdamToday } from './adminFormat.js';
import { chrome } from './adminOrders.js';
import { PRODUCTS, PRODUCT_KEYS, NAME } from './products.js';
import { stockLevels, stockLimits } from './stock.js';
import { forecastStock, weeklySeries, cashFigures, attentionPoints, COVER_WEEKS, WINDOW_DAYS } from './forecast.js';
import { addDays } from './docs.js';

const OPEN_ORDER = 'in.(nieuw,klaargemaakt,onderweg)';

// Alles wat de prognoses nodig hebben, in één keer. Geen namen, adressen of e-mailadressen.
export async function loadInsights(env, today = amsterdamToday()) {
  const [moves, customers, invoices, orders, quotes] = await Promise.all([
    select(env, 'stock_movements', 'select=at,kind,boxes,product&order=at.desc&limit=5000'),
    select(env, 'customers', 'select=weekly_boxes&weekly_boxes=not.is.null'),
    select(env, 'invoices', 'select=id,order_id,number,status,total_cents,due_on,paid_at,snapshot&status=in.(concept,verstuurd,betaald)&order=created_at.desc&limit=1000'),
    select(env, 'orders', `select=id,is_sample,invoice_paid_on,order_lines(qty,product_id)&channel=eq.zakelijk&status=${OPEN_ORDER}&limit=1000`),
    select(env, 'quotes', 'select=status,sent_at,snapshot&status=eq.verstuurd&limit=500')
  ]);
  const levels = stockLevels(moves);
  const committed = { bitterbal: 0, kroket: 0 };
  const add = (k, qty) => { committed[k] += qty; };
  const openIds = new Set();
  for (const o of orders.filter((x) => !x.is_sample && !x.invoice_paid_on)) {
    openIds.add(o.id);
    for (const l of o.order_lines || []) add(l.product_id === 'ganzenkroket' ? 'kroket' : 'bitterbal', l.qty);
  }
  for (const i of invoices.filter((x) => x.status === 'verstuurd' && !openIds.has(x.order_id))) {
    for (const l of (i.snapshot?.lines || []).filter((x) => x.product)) add(l.product, l.qty);
  }
  const weeklyFloor = { bitterbal: customers.reduce((n, c) => n + (c.weekly_boxes || 0), 0) };
  const stock = forecastStock({ levels, moves, weeklyFloor, committed, today });
  const cash = cashFigures(invoices, today);
  const staleQuotes = quotes.filter((q) => q.sent_at && q.sent_at.slice(0, 10) <= addDays(today, -5)).length;
  const toCheck = invoices.filter((i) => i.status === 'concept').length;
  return {
    generated_on: today, assumptions: { window_days: WINDOW_DAYS, cover_weeks: COVER_WEEKS, weekly_floor: weeklyFloor },
    limits: await stockLimits(env), stock, weekly_outflow: weeklySeries(moves, today), cash,
    pipeline: { quotes_open: quotes.length, quotes_open_cents: quotes.reduce((n, q) => n + (q.snapshot?.total_cents || 0), 0), invoices_to_check: toCheck },
    attention: attentionPoints({ stock, cash, toCheck, staleQuotes })
  };
}

const STATUS_TEXT = { op: ['Op', 'hoog'], kritiek: ['Bijna op', 'hoog'], let_op: ['Let op', 'midden'], ok: ['Genoeg', 'ok'], geen_data: ['Nog geen verkoop', 'ok'] };
// Elke week is een kolom die de gedeelde grafiektip van adminJs.js opent (data-d, data-v): hover, tik of toetsenbord.
const weekLabel = (ago) => (ago === 0 ? 'Deze week' : ago === 1 ? 'Vorige week' : `${ago} weken geleden`);
const spark = (series) => { const max = Math.max(1, ...series); const n = series.length; return `<svg class="spark" viewBox="0 0 ${n * 10} 28" role="group" aria-label="Verbruik per week, laatste ${n} weken">${series.map((v, i) => { const h = Math.round((v / max) * 26) + 1; const t = `${v} ${v === 1 ? 'doos' : 'dozen'}`; return `<g class="chart__col" tabindex="0" role="img" aria-label="${weekLabel(n - 1 - i)}: ${t}" data-d="${weekLabel(n - 1 - i)}" data-v="${t}"><rect class="chart__hit" x="${i * 10}" y="0" width="10" height="28"/><rect class="chart__bar" x="${i * 10 + 1}" y="${28 - h}" width="8" height="${h}" rx="1.5"/></g>`; }).join('')}</svg>`; };

export async function insightsPage(env, request, user) {
  const { csrf, counts } = await chrome(env, request);
  let d;
  try { d = await loadInsights(env); } catch (_) {
    return layout('Inzichten', '<p class="card card__pad error" role="alert">Kon de inzichten niet ophalen. Is de database bijgewerkt (migratie 0015)?</p>', { user, csrf, active: 'insights', counts, status: 500 });
  }
  const cards = PRODUCT_KEYS.map((k) => {
    const s = d.stock[k]; const [label, tone] = STATUS_TEXT[s.status];
    return `<article class="card card__pad fc"><header><h2>${esc(PRODUCTS[k].label)}</h2><span class="badge fc__${tone}">${label}</span></header>
<p class="fc__big">${s.weeks_left === null ? '–' : `ca. ${String(s.weeks_left).replace('.', ',')} weken`}</p>
<p class="muted">${s.runs_out_on && s.weeks_left !== null ? `Op rond ${esc(fmtLongDay(s.runs_out_on))}` : 'Nog geen verkoop om op te rekenen'}</p>
<dl class="dl dl--gap"><dt>Op voorraad</dt><dd>${s.level} dozen</dd><dt>Al besteld, nog niet afgeboekt</dt><dd>${s.committed} dozen</dd><dt>Tempo</dt><dd>${String(s.rate_per_week).replace('.', ',')} dozen per week</dd>
<dt>Bijbestellen (${COVER_WEEKS} weken dekking)</dt><dd><strong>${s.reorder_boxes} dozen</strong></dd></dl>${spark(d.weekly_outflow[k])}<p class="hint">Verbruik per week, laatste 12 weken.</p></article>`;
  }).join('');
  const c = d.cash;
  const attention = d.attention.length ? `<ul class="todo">${d.attention.map((a) => `<li><span class="todo__static"><span class="dot dot--${a.level === 'hoog' ? 'coral' : 'new'}"></span> ${esc(a.text)}</span></li>`).join('')}</ul>` : '<p class="todo__empty">Niets bijzonders. Alles ziet er gezond uit.</p>';
  const body = `<div class="page-head"><div><h1>Inzichten</h1><p>Wat de cijfers zeggen over voorraad en geld. Alleen lezen; er verandert hier niets.</p></div></div>
<section class="card" aria-labelledby="att-h"><div class="card__pad card__pad--head"><h2 id="att-h">Aandachtspunten</h2></div>${attention}</section>
<div class="page-head page-head--section"><h2>Voorraadprognose</h2></div><div class="fc-grid">${cards}</div>
<p class="hint hint--gap">Een schatting op basis van de verkoop van de laatste ${WINDOW_DAYS} dagen en de vaste wekelijkse bestellingen, minus wat al besteld is. Met weinig geschiedenis is hij grof. De dekking van ${COVER_WEEKS} weken is een aanname; stem hem af met Krokant.</p>
<div class="page-head page-head--section"><h2>Geld</h2></div>
<section class="card kpis"><div class="kpi"><div class="kpi__label">Openstaand</div><div class="kpi__value">${esc(eur(c.open_cents))}</div><div class="kpi__sub">${c.open_count} ${c.open_count === 1 ? 'factuur' : 'facturen'}</div></div>
<div class="kpi"><div class="kpi__label">Te laat</div><div class="kpi__value${c.overdue_count ? ' kpi__value--low' : ''}">${esc(eur(c.overdue_cents))}</div><div class="kpi__sub">${c.overdue_count} ${c.overdue_count === 1 ? 'factuur' : 'facturen'}</div></div>
<div class="kpi"><div class="kpi__label">Verwacht binnen 7 dagen</div><div class="kpi__value">${esc(eur(c.due_within_7_days_cents))}</div><div class="kpi__sub">vervalt in die week</div></div>
<div class="kpi"><div class="kpi__label">Betaald, laatste 30 dagen</div><div class="kpi__value">${esc(eur(c.paid_last_30_days_cents))}</div><div class="kpi__sub">daarvoor: ${esc(eur(c.paid_previous_30_days_cents))}</div></div></section>
<p class="hint hint--gap">Offertes open: ${d.pipeline.quotes_open} (${esc(eur(d.pipeline.quotes_open_cents))} incl. btw). Facturen ter controle: ${d.pipeline.invoices_to_check}.</p>`;
  return layout('Inzichten', body, { user, csrf, active: 'insights', counts, up: ['/admin/more', 'Meer'] });
}

// Leesalleen koppeling voor een agent (bijv. een geplande routine): GET /api/agent/snapshot met "Authorization: Bearer <AGENT_TOKEN>".
// Alleen GET, alleen samengevatte cijfers, geen namen, adressen of e-mailadressen, en niets dat iets wijzigt.
const same = (a, b) => a.length === b.length && [...a].reduce((n, ch, i) => n | (ch.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
export async function agentSnapshot(request, env) {
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!env.AGENT_TOKEN || env.AGENT_TOKEN.length < 32 || !same(given, env.AGENT_TOKEN)) return new Response('Unauthorized', { status: 401 });
  try {
    return new Response(JSON.stringify(await loadInsights(env), null, 1), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('agent_snapshot_failed', e instanceof Error ? e.message : 'unknown');
    return new Response('Server error', { status: 500 });
  }
}
