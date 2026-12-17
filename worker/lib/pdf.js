// Offerte en factuur als PDF-bijlage: de opgemaakte pagina (docs.js) gaat naar Cloudflare Browser Run (REST, geen npm) en komt
// als PDF terug. Zonder CF_ACCOUNT_ID en CF_BROWSER_TOKEN, of bij een fout, gaat de mail gewoon zonder bijlage uit.
import { archivePdf } from './pdfArchive.js';

const toBase64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

// Geeft de PDF als base64 (voor een Resend-bijlage) of null.
export async function htmlToPdf(env, html) {
  if (!env.CF_ACCOUNT_ID || !env.CF_BROWSER_TOKEN) return null;
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/browser-rendering/pdf`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.CF_BROWSER_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ html, pdfOptions: { format: 'a4', printBackground: true, margin: { top: '0', right: '0', bottom: '0', left: '0' } } }),
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) { console.error('pdf_failed', res.status); return null; }
    const buf = await res.arrayBuffer();
    return buf.byteLength > 1000 ? toBase64(buf) : null;
  } catch (_) {
    console.error('pdf_failed');
    return null;
  }
}

// De bijlage voor een mail: [{ filename, content }] of undefined (dan gaat er geen bijlage mee).
export async function pdfAttachment(env, html, filename, archivePath) {
  const content = await htmlToPdf(env, html);
  if (!content) return undefined;
  if (archivePath) await archivePdf(env, archivePath, content);
  return [{ filename, content }];
}
