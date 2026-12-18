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
import { scanInvoice } from './scanInvoice.js';

const MAX_UPLOAD = 14 * 1024 * 1024; // een foto of PDF van hooguit ~12 MB plus formuliervelden

const field = (name, label, v, attrs = '', hint = '', doubt = false) => `<div class="field${doubt ? ' field--doubt' : ''}"><label for="${name}">${label}</label><input class="input" id="${name}" name="${name}" value="${esc(v[name] ?? '')}" ${attrs}${doubt ? ` aria-describedby="${name}-d"` : ''}>${doubt ? `<p class="hint" id="${name}-d"><span class="doubt">Controleer</span></p>` : ''}${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
const plural = (k, n) => (k === 'bitterbal' ? 'bitterballen' : 'kroketten') + (n === undefined ? '' : '');

export async function stockPage(env, request, user, url, { v = {}, error = null, which = '', scan = null } = {}) {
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
  const inkoopV = scan ? scan.values : which === 'inkoop' ? v : { date: today };
  const d = (n) => Boolean(scan?.doubt.has(n));
  const productInputs = PRODUCT_KEYS.map((k) => `<fieldset class="group"><legend>${esc(PRODUCTS[k].label)}</legend><div class="form-grid form-grid--3">${field(`boxes_${k}`, 'Dozen', inkoopV, 'type="number" min="0" max="20000" inputmode="numeric"', '', d(`boxes_${k}`))}${field(`batch_${k}`, 'Batchnummer', inkoopV, 'maxlength="60"', '', d(`batch_${k}`))}${field(`cost_${k}`, 'Bedrag excl. btw', inkoopV, 'inputmode="decimal" maxlength="12" placeholder="2430,00"', '', d(`cost_${k}`))}</div></fieldset>`).join('');
  const scanCard = scan
    ? `<section class="card card__pad scanres"><div class="scanres__top"><h2>Controleer wat er is gelezen</h2><a class="btn btn--sm" href="/admin/voorraad">Opnieuw scannen</a></div>
<p class="hint hint--gap">Er is nog niets opgeslagen. Vergelijk elk veld met de factuur; bij <span class="doubt">Controleer</span> was de factuur onduidelijk. Pas aan wat niet klopt en bevestig onderaan.</p>
${scan.warnings.length ? `<ul class="audit__list scanres__warn">${scan.warnings.map((w) => `<li class="audit__item audit__item--warn">${esc(w)}</li>`).join('')}</ul>` : ''}
${scan.preview ? `<img class="scanres__img" src="${scan.preview}" alt="De gescande inkoopfactuur">` : `<p class="hint">${scan.pdf ? 'Dit was een PDF: houd het bestand ernaast om te vergelijken.' : 'De foto is te groot om hier terug te laten zien: houd hem ernaast om te vergelijken.'}</p>`}</section>`
    : `<section class="card card__pad scan"><h2>Inkoopfactuur scannen</h2><p class="hint hint--gap">Maak een foto van de factuur of kies de PDF van Krokant. BUYT leest hem uit en jij controleert het resultaat, voordat er iets wordt opgeslagen.</p>
<form method="post" action="/admin/voorraad/scan" enctype="multipart/form-data" data-once data-scan class="scan__form">${csrfField(csrf)}
<label class="btn btn--primary scan__pick scan__cam" for="scan-cam">Foto maken<input class="scan__in" id="scan-cam" type="file" name="file" accept="image/*" capture="environment"></label>
<label class="btn scan__pick scan__file" for="scan-file">Foto of PDF kiezen<input class="scan__in" id="scan-file" type="file" name="file" accept="image/*,application/pdf"></label>
<button class="btn btn--sm scan__go" type="submit">Uitlezen</button>
<p class="scan__busy hint" role="status" aria-live="polite" hidden>Factuur wordt gelezen. Dit duurt even.</p></form></section>`;

  const body = `<div class="page-head"><div><h1>Voorraad</h1><p>Dozen per product. Je krijgt een waarschuwing onder ${limits.bitterbal} dozen bitterballen of ${limits.kroket} dozen kroketten.</p></div></div>
${msg ? flash(msg[1], msg[0]) : ''}${error ? flash(error, 'err') : ''}
${low.length ? flash(`Voorraad laag: ${low.map((k) => `${levels[k]} dozen ${plural(k)}`).join(' en ')}. Bestel bij Krokant bij.`, 'err') : ''}
<section class="card kpis">${kpis}<div class="kpi"><div class="kpi__label">Verkocht (betaald)</div><div class="kpi__value">${sold}</div><div class="kpi__sub">dozen in totaal</div></div></section>
<div class="detail"><div class="stack">
${scanCard}
<section class="card card__pad"><h2>${scan ? 'Gelezen gegevens' : 'Of met de hand invullen'}</h2><p class="hint hint--gap">Eén factuur kan bitterballen én kroketten bevatten. Vul alleen in wat er is geleverd.</p>
<form method="post" action="/admin/voorraad/inkoop" data-once class="stack">${csrfField(csrf)}
<div class="form-grid">${field('supplier_ref', 'Factuurnummer Krokant', inkoopV, 'maxlength="60" required', '', d('supplier_ref'))}${field('date', 'Factuurdatum', inkoopV, 'type="date" required', '', d('date'))}</div>
${productInputs}
<button class="btn btn--primary" type="submit">${scan ? 'Klopt, inkoop opslaan' : 'Inkoop opslaan'}</button></form></section>
<section class="card card__pad"><h2>Waarschuwingsgrens</h2><form method="post" action="/admin/voorraad/grens" data-once class="stack">${csrfField(csrf)}<div class="form-grid">${PRODUCT_KEYS.map((k) => field(`limit_${k}`, `${PRODUCTS[k].label}, onder (dozen)`, { [`limit_${k}`]: limits[k] }, 'inputmode="numeric" maxlength="5" required')).join('')}</div><button class="btn btn--sm" type="submit">Opslaan</button></form></section>
<section class="card card__pad"><h2>Dozen afboeken</h2><p class="hint hint--gap">Voor een proef, promotie of beschadigde dozen. Verkopen gaan vanzelf eraf zodra de factuur is betaald.</p>
<form method="post" action="/admin/voorraad/afboeken" data-once class="stack">${csrfField(csrf)}
<div class="form-grid"><div class="field"><label for="product">Product</label><select id="product" name="product">${PRODUCT_KEYS.map((k) => `<option value="${k}"${which === 'uit' && v.product === k ? ' selected' : ''}>${esc(PRODUCTS[k].label)}</option>`).join('')}</select></div>
<div class="field"><label for="kind">Reden</label><select id="kind" name="kind">${OUT_KINDS.map((k) => `<option value="${k}"${which === 'uit' && v.kind === k ? ' selected' : ''}>${esc(KIND_LABEL[k])}</option>`).join('')}</select></div></div>
${field('boxes', 'Aantal dozen', which === 'uit' ? v : {}, 'inputmode="numeric" maxlength="7" required', 'Bij een telling mag je +3 of −2 invullen.')}
<div class="field"><label for="batch">Batchnummer (optioneel)</label><select id="batch" name="batch" data-follows="product"><option value="">Geen batch</option>${batches.filter((b) => b.batch && b.level > 0).map((b) => `<option value="${esc(b.batch)}" data-product="${b.k}"${which === 'uit' && v.batch === b.batch ? ' selected' : ''}>${esc(b.batch)} · ${esc(PRODUCTS[b.k].label)} · ${b.level} ${b.level === 1 ? 'doos' : 'dozen'} over</option>`).join('')}</select><p class="hint">Kies de batch waar de dozen uit komen. Laat op Geen batch staan als het niet bij één batch hoort.</p></div>
${field('note', 'Waarvoor', which === 'uit' ? v : {}, 'maxlength="300" required placeholder="Proeverij bij Café Voorbeeld"')}
<button class="btn" type="submit">Afboeken</button></form></section></div>
<div class="stack">
${batches.length ? `<section class="card"><div class="card__pad card__pad--head"><h2>Per batch</h2></div><table class="table table--mini"><thead><tr><th scope="col">Batch</th><th scope="col" class="num">Ingekocht</th><th scope="col" class="num">Nu</th></tr></thead><tbody>${batches.map((b) => `<tr><td>${esc(b.batch || 'Zonder batch')}<span class="cell-sub">${esc(PRODUCTS[b.k].label)}</span></td><td class="num tnum">${b.bought}</td><td class="num tnum">${b.level}</td></tr>`).join('')}</tbody></table></section>` : ''}
<section class="card"><div class="card__pad card__pad--head"><h2>Logboek</h2><a class="btn btn--sm" href="/admin/export/voorraad.csv">Exporteren (Excel)</a></div>${moves.length ? `<div class="table-wrap"><table class="table table--mini"><thead><tr><th scope="col">Mutatie</th><th scope="col">Wanneer</th><th scope="col" class="num">Dozen</th></tr></thead><tbody>${log}</tbody></table></div>` : '<p class="todo__empty">Nog geen mutaties. Lees de eerste inkoopfactuur in.</p>'}</section>
</div></div>`;
  return layout('Voorraad', body, { user, csrf, active: 'stock', counts, up: ['/admin/more', 'Meer'], status: error ? 400 : 200 });
}

// Dezelfde factuur twee keer inlezen zou de voorraad dubbel tellen.
const alreadyBooked = async (env, ref) => {
  try { return (await select(env, 'stock_movements', `select=id&kind=eq.inkoop&supplier_ref=eq.${encodeURIComponent(ref)}&limit=1`)).length > 0; } catch (_) { return false; }
};

// Foto of PDF van de inkoopfactuur: uitlezen en terugtonen ter controle. Slaat niets op.
export async function postScan(env, request, user, url) {
  if (Number(request.headers.get('content-length') || 0) > MAX_UPLOAD) return stockPage(env, request, user, url, { error: 'Het bestand is te groot. Maak een nieuwe foto of kies een kleinere PDF.' });
  let form;
  try { form = await request.formData(); } catch (_) { return stockPage(env, request, user, url, { error: 'Het bestand kwam niet goed aan. Probeer het opnieuw.' }); }
  if (!(await checkPost(request, env, form))) return redirect('/admin/voorraad');
  const file = form.getAll('file').find((f) => f && typeof f !== 'string' && f.size > 0);
  if (!file) return stockPage(env, request, user, url, { error: 'Kies eerst een foto of PDF van de factuur.' });
  const scan = await scanInvoice(env, file, { today: amsterdamToday() });
  if (!scan.ok) return stockPage(env, request, user, url, { error: scan.error });
  if (scan.values.supplier_ref && (await alreadyBooked(env, scan.values.supplier_ref))) scan.warnings.unshift(`Factuur ${scan.values.supplier_ref} is al ingelezen. Opslaan telt de dozen dubbel, dus dat kan niet.`);
  return stockPage(env, request, user, url, { scan });
}

export async function postInkoop(env, request, user, url, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/voorraad');
  const parsed = parseInkoop(form, amsterdamToday());
  if (!parsed.ok) return stockPage(env, request, user, url, { v: Object.fromEntries(form), error: parsed.error, which: 'inkoop' });
  if (await alreadyBooked(env, parsed.values[0].supplier_ref)) return stockPage(env, request, user, url, { v: Object.fromEntries(form), error: `Factuur ${parsed.values[0].supplier_ref} is al ingelezen. Opnieuw opslaan telt de dozen dubbel.`, which: 'inkoop' });
  try { for (const row of parsed.values) await insert(env, 'stock_movements', { ...row, actor: user }); } catch (_) { return redirect(withMsg('/admin/voorraad', 'mislukt')); }
  return redirect(withMsg('/admin/voorraad', 'voorraad_in'));
}

export async function postAfboeken(env, request, user, url, form) {
  if (!(await checkPost(request, env, form))) return redirect('/admin/voorraad');
  const parsed = parseAfboeken(form);
  if (!parsed.ok) return stockPage(env, request, user, url, { v: Object.fromEntries(form), error: parsed.error, which: 'uit' });
  // Een batch moet bij dit product bestaan (voorkomt tikfouten); de schrijfwijze van de inkoop wint.
  if (parsed.value.batch) {
    let moves;
    try { moves = await select(env, 'stock_movements', 'select=product,boxes,batch,kind,at&limit=5000'); } catch (_) { return redirect(withMsg('/admin/voorraad', 'mislukt')); }
    const known = batchLevels(moves, parsed.value.product).find((b) => b.batch && b.batch.toLowerCase() === parsed.value.batch.toLowerCase());
    if (!known) return stockPage(env, request, user, url, { v: Object.fromEntries(form), error: `Batch ${parsed.value.batch} staat niet bij ${PRODUCTS[parsed.value.product].label}. Kies een batch uit de lijst of laat het veld leeg.`, which: 'uit' });
    parsed.value.batch = known.batch;
  }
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
