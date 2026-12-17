// Prognoses uit wat het systeem al weet: voorraad, verkoop van de afgelopen weken, vaste bestellingen en open bestellingen.
// Puur rekenwerk zonder database. Het is een schatting uit het verleden, geen voorspelling: weinig geschiedenis betekent een grove schatting.
import { PRODUCT_KEYS } from './products.js';
import { addDays } from './docs.js';

export const WINDOW_DAYS = 28; // zo ver kijken we terug voor het tempo
export const COVER_WEEKS = 6; // zo lang moet een bestelling bij Krokant de voorraad dekken (aanname, nog niet met Krokant afgestemd)
const OUT = new Set(['verkoop', 'proef', 'promotie']);
const dayOf = (at) => String(at).slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// moves: stock_movements (at, kind, boxes, product); weeklyFloor: { bitterbal: n } uit vaste wekelijkse bestellingen (ondergrens voor het tempo);
// committed: { bitterbal: n, kroket: n } dozen die besteld zijn maar nog niet van de voorraad af zijn (betaling volgt).
export function forecastStock({ levels, moves, weeklyFloor = {}, committed = {}, today, coverWeeks = COVER_WEEKS }) {
  const out = {};
  for (const k of PRODUCT_KEYS) {
    const mine = moves.filter((m) => (m.product || 'bitterbal') === k);
    const since = addDays(today, -WINDOW_DAYS);
    const used = mine.filter((m) => OUT.has(m.kind) && m.boxes < 0 && dayOf(m.at) > since).reduce((n, m) => n - m.boxes, 0);
    const first = mine.length ? mine.map((m) => dayOf(m.at)).sort()[0] : today;
    const weeks = Math.max(1, Math.min(WINDOW_DAYS, daysBetween(first, today))) / 7;
    const historyRate = used / weeks;
    const rate = Math.max(historyRate, weeklyFloor[k] || 0);
    const level = levels[k] ?? 0;
    const open = committed[k] || 0;
    const available = level - open;
    const weeksLeft = rate > 0 ? Math.max(0, available) / rate : null;
    const status = rate === 0 && open === 0 ? 'geen_data' : available <= 0 ? 'op' : weeksLeft !== null && weeksLeft < 2 ? 'kritiek' : weeksLeft !== null && weeksLeft < 4 ? 'let_op' : 'ok';
    out[k] = {
      level, committed: open, available, rate_per_week: Math.round(rate * 10) / 10, history_weeks: Math.round(weeks * 10) / 10,
      weeks_left: weeksLeft === null ? null : Math.round(weeksLeft * 10) / 10,
      runs_out_on: rate > 0 ? addDays(today, Math.floor(Math.max(0, weeksLeft) * 7)) : null,
      reorder_boxes: rate > 0 ? Math.max(0, Math.ceil(rate * coverWeeks - available)) : 0, status
    };
  }
  return out;
}

// Verkoop en verbruik per week (nieuwste laatst), zodat een agent of een grafiek er zelf mee kan rekenen.
export function weeklySeries(moves, today, weeks = 12) {
  const out = {};
  for (const k of PRODUCT_KEYS) {
    const series = Array(weeks).fill(0);
    for (const m of moves) {
      if ((m.product || 'bitterbal') !== k || !OUT.has(m.kind) || m.boxes >= 0) continue;
      const ago = Math.floor(daysBetween(dayOf(m.at), today) / 7);
      if (ago >= 0 && ago < weeks) series[weeks - 1 - ago] -= m.boxes;
    }
    out[k] = series;
  }
  return out;
}

// Geld: wat er openstaat, wat te laat is en wat er binnen een week verwacht wordt. invoices: status, total_cents, due_on, paid_at.
export function cashFigures(invoices, today) {
  const open = invoices.filter((i) => i.status === 'verstuurd');
  const sum = (a) => a.reduce((n, i) => n + i.total_cents, 0);
  const overdue = open.filter((i) => i.due_on < today);
  const soon = open.filter((i) => i.due_on >= today && i.due_on <= addDays(today, 7));
  const paid = (from, to) => invoices.filter((i) => i.status === 'betaald' && dayOf(i.paid_at) > from && dayOf(i.paid_at) <= to);
  return {
    open_cents: sum(open), open_count: open.length, overdue_cents: sum(overdue), overdue_count: overdue.length,
    due_within_7_days_cents: sum(soon), paid_last_30_days_cents: sum(paid(addDays(today, -30), today)), paid_previous_30_days_cents: sum(paid(addDays(today, -60), addDays(today, -30)))
  };
}

const NAME = { bitterbal: 'bitterballen', kroket: 'kroketten' };
// Aandachtspunten in gewone taal, op volgorde van belang.
export function attentionPoints({ stock, cash, toCheck = 0, staleQuotes = 0 }) {
  const out = [];
  for (const k of PRODUCT_KEYS) {
    const s = stock[k];
    if (s.status === 'op') out.push({ level: 'hoog', text: `Voorraad ${NAME[k]} is op zodra de openstaande bestellingen zijn geleverd (${s.available} dozen over). Bestel ${s.reorder_boxes || 'bij'} dozen bij Krokant.` });
    else if (s.status === 'kritiek') out.push({ level: 'hoog', text: `${NAME[k]}: nog ca. ${s.weeks_left} weken voorraad (tot ${s.runs_out_on}). Bestel ongeveer ${s.reorder_boxes} dozen bij.` });
    else if (s.status === 'let_op') out.push({ level: 'midden', text: `${NAME[k]}: nog ca. ${s.weeks_left} weken voorraad. Overweeg bij te bestellen (ongeveer ${s.reorder_boxes} dozen).` });
  }
  if (cash.overdue_count) out.push({ level: 'hoog', text: `${cash.overdue_count} ${cash.overdue_count === 1 ? 'factuur is' : 'facturen zijn'} te laat betaald.` });
  if (toCheck) out.push({ level: 'midden', text: `${toCheck} ${toCheck === 1 ? 'factuur wacht' : 'facturen wachten'} op de laatste controle.` });
  if (staleQuotes) out.push({ level: 'laag', text: `${staleQuotes} ${staleQuotes === 1 ? 'offerte staat' : 'offertes staan'} al meer dan 5 dagen open zonder akkoord; even nabellen?` });
  return out;
}
