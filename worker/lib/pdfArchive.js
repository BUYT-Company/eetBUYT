// PDF-archief: de PDF zoals hij naar de klant ging, in de privé-bucket "documenten" van Supabase Storage (migratie 0016).
// Alleen de Worker komt erbij. Een bestaand bestand wordt nooit overschreven. Faalt nooit hardop: de mail gaat voor.
import { authHeaders } from './supabase.js';

const base = (env) => `${env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/documenten`;
const PATH = /^(offertes|facturen)\/[A-Za-z0-9-]{1,40}\.pdf$/;

export async function archivePdf(env, path, base64) {
  if (!PATH.test(path)) return false;
  try {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const res = await fetch(`${base(env)}/${path}`, { method: 'POST', headers: { ...authHeaders(env), 'Content-Type': 'application/pdf', 'x-upsert': 'false' }, body: bytes });
    // 400/409 met "already exists": het archief had hem al, dat is goed.
    if (!res.ok && res.status !== 409 && res.status !== 400) console.error('pdf_archive_failed', res.status);
    return res.ok;
  } catch (_) {
    console.error('pdf_archive_failed');
    return false;
  }
}

// Download voor de beheerder: het bewaarde bestand, of een nette 404.
export async function archivedPdfResponse(env, kind, name) {
  const path = `${kind}/${name}.pdf`;
  if (!PATH.test(path)) return new Response('Niet gevonden', { status: 404 });
  try {
    const res = await fetch(`${base(env)}/${path}`, { headers: authHeaders(env) });
    if (!res.ok) return new Response('Voor dit document is geen PDF bewaard (alleen van na invoering van het archief).', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    return new Response(res.body, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}.pdf"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (_) {
    return new Response('Het archief is nu niet bereikbaar.', { status: 502 });
  }
}
