// Voorraad in het beheer: de stand per product, inkoop van Krokant inlezen, handmatig afboeken en het logboek.
// Verkopen boeken zichzelf af zodra een factuur betaald is (mark_invoice_paid, migratie 0015).
import { select, insert } from './supabase.js';
import { esc, layout, flash } from './adminUi.js';
import { fmtDateTime, amsterdamToday } from './adminFormat.js';
import { checkPost } from './adminAuth.js';
import { chrome, csrfField, redirect, withMsg, MESSAGES } from './adminOrders.js';
import { KIND_LABEL, OUT_KINDS, stockLevels, lowProducts, stockLimits, parseLimits, batchLevels, parseInkoop, parseAfboeken } from './stock.js';
import { update } from './supabase.js';
import { PRODUCTS, PRODUCT_KEYS } from './products.js';

const field = (name, label, v, attrs = '', hint = '') => `<div class="field"><label for="${name}">${label}</label><input class="input" id="${name}" name="${name}" value="${esc(v[name] ?? '')}" ${attrs}>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
const plural = (k, n) => (k === 'bitterbal' ? 'bitterballen' : 'kroketten') + (n === undefined ? '' : '');

export async function stockPage(env, request, user, url, { v = {}, error = null, which = '' } = {}) {
  const { csrf, counts } = await chrome(env, request);
  const msg = MESSAGES[url.searchParams.get('m')] || null;
  let moves;
  try {
    moves = await select(env, 'stock_movements', 'select=*&order=at.desc,id.desc&limit=5000');
  } catch (_) {
    return layout('Voorraad', '<p class="card card__pad error" role="alert">Kon de voorraad niet ophalen. Is de database bijgewerkt (migratie 0015)?</p>', { user, csrf, active: 'stock', counts, status: 500 });
  }
  const levels = stockLevels(moves);
  const limits = await stockLimits(env);
  const low = lowProducts(levels, limits);
  const sold = moves.filter((m) => m.kind === 'verkoop').reduce((n, m) => n - m.boxes, 0);
  const today = amsterdamToday();
  const lbl = (m) => PRODUCTS[m.product || 'bitterbal'].label;

  const kpis = PRODUCT_KEYS.map((k) => `<div class="kpi"><div class="kpi__label">${esc(PRODUCTS[k].label)}</div><div class="kpi__value${levels[k] < limits[k] ? ' kpi__value--low' : ''}">${levels[k]} ${levels[k] === 1 ? 'doos' : 'dozen'}</div><div class="kpi__sub">${PRODUCTS[k].perBox ? `${(levels[k] * PRODUCTS[k].perBox).toLocaleString('nl-NL')} stuks` : 'op voorraad'}${levels[k] < limits[k] ? ' · <strong>laag</strong>' : ''}</div></div>`).join('');
  const batches = PRODUCT_KEYS.flatMap((k) => batchLevels(moves, k).filter((b) => b.bought > 0 || b.level !== 0).map((b) => ({ ...b, k })));
  const log = moves.slice(0, 60).map((m) => `<tr><td class="c-main">${esc(KIND_LABEL[m.kind])} · ${esc(lbl(m))}<span class="cell-sub">${esc([m.supplier_ref && `factuur ${m.supplier_ref}`, m.batch && `batch ${m.batch}`, m.note].filter(Boolean).join(' · '))}</span></td>
<td class="c-wide" data-label="Wanneer:">${esc(fmtDateTime(m.at))}</td><td class="num tnum c-total${m.boxes > 0 ? ' pos' : ''}" data-label="Dozen:">${m.boxes > 0 ? '+' : '−'}${Math.abs(m.boxes)}</td></tr>`).join('');
  const inkoopV = which === 'inkoop' ? v : { date: today };
  const productInputs = PRODUCT_KEYS.map((k) => `<fieldset class="group"><legend>${esc(PRODUCTS[k].label)}</legend><div class="form-grid form-grid--3">${field(`boxes_${k}`, 'Dozen', inkoopV, 'type="number" min="0" max="20000" inputmode="numeric"')}${field(`batch_${k}`, 'Batchnummer', inkoopV, 'maxlength="60"')}${field(`cost_${k}`, 'Bedrag excl. btw', inkoopV, 'inputmode="decimal" maxlength="12" placeholder="2430,00"')}</div></fieldset>`).join('');

  const body = `<div class="page-head"><div><h1>Voorraad</h1><p>Dozen per product. Je krijgt een waarschuwing onder ${limits.bitterbal} dozen bitterballen of ${limits.kroket} dozen kroketten.</p></div></div>
${msg ? flash(msg[1], msg[0]) : ''}${error ? flash(error, 'err') : ''}
${low.length ? flash(`Voorraad laag: ${low.map((k) => `${levels[k]} dozen ${plural(k)}`).join(' en ')}. Bestel bij Krokant bij.`, 'err') : ''}
<section class="card kpis">${kpis}<div class="kpi"><div class="kpi__label">Verkocht (betaald)</div><div class="kpi__value">${sold}</div><div class="kpi__sub">dozen in totaal</div></div></section>
<div class="detail"><div class="stack">
<section class="card card__pad"><h2>Inkoopfactuur Krokant inlezen</h2><p class="hint hint--gap">Eén factuur kan bitterballen én kroketten bevatten. Vul alleen in wat er is geleverd.</p>
<form method="post" action="/admin/voorraad/inkoop" data-once class="stack">${csrfField(csrf)}
<div class="form-grid">${field('supplier_ref', 'Factuurnummer Krokant', inkoopV, 'maxlength="60" required')}${field('date', 'Factuurdatum', inkoopV, 'type="date" required')}</div>
${productInputs}
<button class="btn btn--primary" type="submit">Inkoop opslaan</button></form></section>
<section class="card card__pad"><h2>Waarschuwingsgrens</h2><form method="post" action="/admin/voorraad/grens" data-once class="stack">${csrfField(csrf)}<div class="form-grid">${PRODUCT_KEYS.map((k) => field(`limit_${k}`, `${PRODUCTS[k].label}, onder (dozen)`, { [`limit_${k}`]: limits[k] }, 'inputmode="numeric" maxlength="5" required')).join('')}</div><button class="btn btn--sm" type="submit">Opslaan</button></form></section>
<section class="card card__pad"><h2>Dozen afboeken</h2><p class="hint hint--gap">Voor een proef, promotie of beschadigde dozen. Verkopen gaan vanzelf eraf zodra de factuur is betaald.</p>
<form method="post" action="/admin/voorraad/afboeken" data-once class="stack">${csrfField(csrf)}
<div class="form-grid"><div class="field"><label for="product">Product</label><select id="product" name="product">${PRODUCT_KEYS.map((k) => `<option value="${k}"${which === 'uit' && v.product === k ? ' selected' : ''}>${esc(PRODUCTS[k].label)}</option>`).join('')}</select></div>
<div class="field"><label for="kind">Reden</label><select id="kind" name="kind">${OUT_KINDS.map((k) => `<option value="${k}"${which === 'uit' && v.kind === k ? ' selected' : ''}>${esc(KIND_LABEL[k])}</option>`).join('')}</select></div></div>
${field('boxes', 'Aantal dozen', which === 'uit' ? v : {}, 'inputmode="numeric" maxlength="7" required', 'Bij een telling mag je +3 of −2 invullen.')}
${field('note', 'Waarvoor', which === 'uit' ? v : {}, 'maxlength="300" required placeholder="Proeverij bij Café Voorbeeld"')}
<button class="btn" type="submit">Afboeken</button></form></section></div>
<div class="stack">
${batches.length ? `<section class="card"><div class="card__pad card__pad--head"><h2>Per batch</h2></div><table class="table table--mini"><thead><tr><th scope="col">Batch</th><th scope="col" class="num">Ingekocht</th><th scope="col" class="num">Nu</th></tr></thead><tbody>${batches.map((b) => `<tr><td>${esc(b.batch || 'Zonder batch')}<span class="cell-sub">${esc(PRODUCTS[b.k].label)}</span></td><td class="num tnum">${b.bought}</td><td class="num tnum">${b.level}</td></tr>`).join('')}</tbody></table></section>` : ''}
<section class="card"><div class="card__pad card__pad--head"><h2>Logboek</h2><a class="btn btn--sm" href="/admin/export/voorraad.csv">Exporteren (Excel)</a></div>${moves.length ? `<div class="table-wrap"><table class="table table--mini"><thead><tr><th scope="col">Mutatie</th><th scope="col">Wanneer</th><th scope="col" class="num">Dozen</th></tr></thead><tbody>${log}</tbody></table></div>` : '<p class="todo__empty">Nog geen mutaties. Lees de eerste inkoopfactuur in.</p>'}</section>
</div></div>`;
  return layout('Voorraad', body, { user, csrf, active: 'stock', counts, up: ['/admin/more', 'Meer'], status: error ? 400 : 200 });
}

export async function postInkoop(env, request, user, url, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/voorraad');
  const parsed = parseInkoop(form, amsterdamToday());
  if (!parsed.ok) return stockPage(env, request, user, url, { v: Object.fromEntries(form), error: parsed.error, which: 'inkoop' });
  try { for (const row of parsed.values) await insert(env, 'stock_movements', { ...row, actor: user }); } catch (_) { return redirect(withMsg('/admin/voorraad', 'mislukt')); }
  return redirect(withMsg('/admin/voorraad', 'voorraad_in'));
}

export async function postAfboeken(env, request, user, url, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/voorraad');
  const parsed = parseAfboeken(form);
  if (!parsed.ok) return stockPage(env, request, user, url, { v: Object.fromEntries(form), error: parsed.error, which: 'uit' });
  try { await insert(env, 'stock_movements', { ...parsed.value, actor: user }); } catch (_) { return redirect(withMsg('/admin/voorraad', 'mislukt')); }
  return redirect(withMsg('/admin/voorraad', 'voorraad_uit'));
}

export async function postGrens(env, request, user, url, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/voorraad');
  const parsed = parseLimits(form);
  if (!parsed.ok) return stockPage(env, request, user, url, { error: parsed.error });
  try { await update(env, 'settings', 'id=eq.1', { low_stock_bitterbal: parsed.value.bitterbal, low_stock_kroket: parsed.value.kroket }); } catch (_) { return redirect(withMsg('/admin/voorraad', 'mislukt')); }
  return redirect(withMsg('/admin/voorraad', 'grens_opgeslagen'));
}
