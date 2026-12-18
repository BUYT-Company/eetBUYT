// De kaarten "Offerte" en "Factuur" op een zakelijke bestelling in het beheer. Alleen opmaak, zonder database.
import { esc, eur } from './adminFormat.js';
import { orderSummary } from './products.js';

export const DOC_STATE = {
  concept: ['Ter controle', 'te_factureren'], verstuurd: ['Verstuurd', 'open'], akkoord: ['Akkoord', 'betaald'],
  betaald: ['Betaald', 'betaald'], vervallen: ['Vervallen', 'nvt']
};
export const docBadge = (status, late = false) => {
  const [label, cls] = DOC_STATE[status] || [status, 'nvt'];
  return `<span class="badge badge--inv-${late ? 'te_laat' : cls}">${esc(late ? 'Te laat' : label)}</span>`;
};

const live = (docs) => (docs || []).find((d) => d.status !== 'vervallen') || null;
const post = (csrf, action, label, cls = 'btn btn--sm') => `<form method="post" action="${action}" data-once>${csrf}<button class="${cls}" type="submit">${label}</button></form>`;

// legacy: het oude formulier om een factuur buiten het systeem vast te leggen (blijft beschikbaar, achter een uitklapper).
export function docCards(o, quotes, invoices, csrfHtml, { legacy, today, price, isPrivate = false }) {
  const q = live(quotes);
  const inv = live(invoices);
  const act = `/admin/orders/${o.order_number}`;
  const needsPrice = price == null || o.has_unpriced;

  const quote = isPrivate && !q
    ? '<p class="muted">Particuliere klant: geen offerte, alleen een factuur.</p>'
    : q
    ? `<dl class="dl dl--gap"><dt>Nummer</dt><dd>${esc(q.number)} ${docBadge(q.status)}</dd><dt>Geldig tot</dt><dd>${esc(q.snapshot?.valid_until || '')}</dd>
<dt>Bedrag</dt><dd>${esc(eur(q.snapshot?.total_cents))} incl. btw</dd></dl><div class="actions"><a class="btn btn--sm" href="/admin/offertes/${esc(q.id)}">Bekijk offerte</a></div>`
    : needsPrice
      ? '<p class="muted">Vul eerst de prijs per doos in (Wijzigen), dan kun je de offerte opmaken.</p>'
      : `<p class="hint hint--gap">Opgemaakt met de gegevens van de bestelling: ${esc(orderSummary(o))}.</p><form method="post" action="${act}/offerte" data-once class="stack">${csrfHtml}<input type="hidden" name="delivery_form" value="1"><label class="check"><input type="checkbox" name="delivery" checked> Bezorgkosten via TringTring vermelden</label><div class="actions"><button class="btn btn--sm btn--start" type="submit">Offerte opmaken</button></div></form>`;

  let invoice;
  if (inv) {
    invoice = `<dl class="dl dl--gap"><dt>Nummer</dt><dd>${esc(inv.number)} ${docBadge(inv.status, inv.status === 'verstuurd' && inv.due_on < today)}</dd>
<dt>${inv.status === 'betaald' ? 'Betaald op' : 'Uiterlijk'}</dt><dd>${esc((inv.status === 'betaald' ? inv.paid_at : inv.due_on) || '').slice(0, 10)}</dd>
<dt>Bedrag</dt><dd>${esc(eur(inv.total_cents))} incl. btw</dd></dl><div class="actions"><a class="btn btn--sm" href="/admin/facturen/${esc(inv.id)}">Bekijk factuur</a></div>`;
  } else if (o.invoice_number) {
    invoice = legacy; // handmatig vastgelegd voordat het systeem er was
  } else if (needsPrice) {
    invoice = '<p class="muted">Vul eerst de prijs per doos in (Wijzigen).</p>';
  } else {
    invoice = `<p class="hint hint--gap">${isPrivate ? 'Particuliere klant: de factuur gaat direct uit, zonder offerte.' : q ? (q.status !== 'akkoord' ? 'De offerte is nog niet als akkoord gemarkeerd. ' : '') + 'De factuur wordt klaargezet zodra de klant akkoord is.' : 'Al geleverd of afgesproken? Dan kun je de factuur direct opmaken, een offerte is niet nodig.'} Een beheerder controleert hem en verstuurt hem met één klik.</p>
<a class="btn btn--sm btn--start" href="${act}/factuur">Factuur opmaken</a>
<details class="more more--inline"><summary>Factuur buiten het systeem vastleggen</summary><div class="more__body">${legacy}</div></details>`;
  }
  return `<section class="card card__pad"><h2>Offerte</h2>${quote}</section><section class="card card__pad"><h2>Factuur</h2>${invoice}</section>`;
}
