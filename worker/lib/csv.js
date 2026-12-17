// CSV voor Excel in Nederland: puntkomma als scheiding, komma als decimaalteken, UTF-8 met BOM.
// Tekst die met = + - @ begint krijgt een apostrof ervoor, zodat Excel er geen formule van maakt.
const text = (v) => { const s = String(v ?? ''); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export const money = (cents) => (cents == null ? '' : (cents / 100).toFixed(2).replace('.', ','));
export const toCsv = (header, rows) => `\uFEFF${[header, ...rows].map((r) => r.map((c) => (typeof c === 'number' ? String(c) : text(c))).join(';')).join('\r\n')}\r\n`;
