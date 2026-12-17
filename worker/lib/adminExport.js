// Exportbestanden voor de boekhouder: facturen, inkoop en het voorraadlogboek, per jaar. Alleen voor ingelogde beheerders.
import { select } from './supabase.js';
import { amsterdamToday } from './adminFormat.js';
import { toCsv, money } from './csv.js';
import { KIND_LABEL } from './stock.js';
import { PRODUCTS } from './products.js';

const file = (name, body) => new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } });

export async function exportCsv(env, kind, url) {
  const year = /^\d{4}$/.test(url.searchParams.get('jaar') || '') ? url.searchParams.get('jaar') : amsterdamToday().slice(0, 4);
  const inYear = (d) => String(d || '').slice(0, 4) === year;
  if (kind === 'facturen') {
    const rows = (await select(env, 'invoices', 'select=number,status,issued_on,due_on,paid_at,paid_method,total_cents,snapshot&status=in.(verstuurd,betaald)&order=issued_on.asc&limit=5000')).filter((i) => inYear(i.issued_on));
    return file(`facturen-${year}.csv`, toCsv(['Factuurnummer', 'Factuurdatum', 'Vervaldatum', 'Klant', 'Offerte', 'Excl. btw', 'Btw', 'Incl. btw', 'Status', 'Betaald op', 'Betaalmethode'],
      rows.map((i) => [i.number, i.issued_on, i.due_on, i.snapshot.customer.company, i.snapshot.quote_number || '', money(i.snapshot.subtotal_cents), money(i.snapshot.vat_cents), money(i.total_cents), i.status === 'betaald' ? 'Betaald' : 'Open', String(i.paid_at || '').slice(0, 10), i.paid_method || ''])));
  }
  const moves = (await select(env, 'stock_movements', 'select=at,kind,boxes,product,batch,supplier_ref,cost_cents,note,actor&order=at.asc&limit=20000')).filter((m) => inYear(m.at));
  const name = (m) => PRODUCTS[m.product || 'bitterbal'].label;
  if (kind === 'inkoop') {
    return file(`inkoop-${year}.csv`, toCsv(['Datum', 'Factuurnummer Krokant', 'Product', 'Dozen', 'Batch', 'Excl. btw'],
      moves.filter((m) => m.kind === 'inkoop').map((m) => [String(m.at).slice(0, 10), m.supplier_ref, name(m), m.boxes, m.batch, money(m.cost_cents)])));
  }
  if (kind === 'voorraad') {
    return file(`voorraad-${year}.csv`, toCsv(['Datum', 'Soort', 'Product', 'Dozen', 'Batch', 'Omschrijving', 'Door'],
      moves.map((m) => [String(m.at).slice(0, 10), KIND_LABEL[m.kind] || m.kind, name(m), m.boxes, m.batch, [m.supplier_ref && `factuur ${m.supplier_ref}`, m.note].filter(Boolean).join(' · '), m.actor || ''])));
  }
  return new Response('Niet gevonden', { status: 404 });
}
