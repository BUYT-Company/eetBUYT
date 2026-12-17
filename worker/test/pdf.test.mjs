import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToPdf, pdfAttachment } from '../lib/pdf.js';
import { sendOrderConfirmation } from '../lib/resend.js';

const env = { CF_ACCOUNT_ID: 'abc123', CF_BROWSER_TOKEN: 'tok' };
const withFetch = async (impl, fn) => { const old = globalThis.fetch; globalThis.fetch = impl; try { return await fn(); } finally { globalThis.fetch = old; } };

test('pdf: zonder instellingen geen bijlage en geen verzoek', async () => {
  await withFetch(() => { throw new Error('mag niet bellen'); }, async () => {
    assert.equal(await htmlToPdf({}, '<p>x</p>'), null);
    assert.equal(await pdfAttachment({ CF_ACCOUNT_ID: 'a' }, '<p>x</p>', 'a.pdf'), undefined);
  });
});

test('pdf: stuurt de pagina naar Browser Run en geeft base64 terug', async () => {
  const bytes = new Uint8Array(2000).fill(65);
  let call;
  await withFetch(async (url, init) => { call = { url, init }; return new Response(bytes, { status: 200 }); }, async () => {
    const att = await pdfAttachment(env, '<p>factuur</p>', 'Factuur 1.pdf');
    assert.equal(att[0].filename, 'Factuur 1.pdf');
    assert.equal(att[0].content, btoa('A'.repeat(2000)));
  });
  assert.match(call.url, /accounts\/abc123\/browser-rendering\/pdf$/);
  assert.equal(call.init.headers.Authorization, 'Bearer tok');
  const body = JSON.parse(call.init.body);
  assert.equal(body.html, '<p>factuur</p>');
  assert.equal(body.pdfOptions.printBackground, true);
});

test('pdf: een fout van Cloudflare geeft null, de mail gaat dan zonder bijlage', async () => {
  await withFetch(async () => new Response('nee', { status: 429 }), async () => assert.equal(await htmlToPdf(env, '<p>x</p>'), null));
  await withFetch(async () => { throw new Error('netwerk'); }, async () => assert.equal(await htmlToPdf(env, '<p>x</p>'), null));
});

test('resend: bijlagen gaan mee, zonder bijlage blijft de mail zoals hij was', async () => {
  const bodies = [];
  await withFetch(async (u, init) => { bodies.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); }, async () => {
    const e = { RESEND_API_KEY: 'k' };
    await sendOrderConfirmation(e, { to: 'a@b.nl', subject: 's', html: 'h', text: 't', attachments: [{ filename: 'f.pdf', content: 'QQ==' }] });
    await sendOrderConfirmation(e, { to: 'a@b.nl', subject: 's', html: 'h', text: 't' });
  });
  assert.deepEqual(bodies[0].attachments, [{ filename: 'f.pdf', content: 'QQ==' }]);
  assert.equal('attachments' in bodies[1], false);
});

import { archivePdf, archivedPdfResponse } from '../lib/pdfArchive.js';
const sb = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_abc' };

test('archief: schrijft naar de privé-bucket zonder te overschrijven, en weigert vreemde paden', async () => {
  let call;
  await withFetch(async (url, init) => { call = { url, init }; return new Response('{}', { status: 200 }); }, async () => {
    assert.equal(await archivePdf(sb, 'facturen/2026-0002-betaald.pdf', btoa('PDF!')), true);
    assert.equal(await archivePdf(sb, '../geheim.pdf', btoa('x')), false);
    assert.equal(await archivePdf(sb, 'facturen/a/b.pdf', btoa('x')), false);
  });
  assert.equal(call.url, 'https://x.supabase.co/storage/v1/object/documenten/facturen/2026-0002-betaald.pdf');
  assert.equal(call.init.headers['x-upsert'], 'false');
  assert.equal(call.init.headers['Content-Type'], 'application/pdf');
  assert.equal(new TextDecoder().decode(call.init.body), 'PDF!');
});

test('archief: pdfAttachment bewaart de PDF en een mislukte opslag houdt de bijlage niet tegen', async () => {
  const urls = [];
  await withFetch(async (url) => { urls.push(String(url)); return String(url).includes('storage') ? new Response('nee', { status: 500 }) : new Response(new Uint8Array(2000).fill(66)); }, async () => {
    const att = await pdfAttachment({ ...env, ...sb }, '<p>x</p>', 'Offerte.pdf', 'offertes/OF-2026-0003.pdf');
    assert.equal(att[0].filename, 'Offerte.pdf');
  });
  assert.ok(urls.some((u) => u.endsWith('/documenten/offertes/OF-2026-0003.pdf')));
});

test('archief: download geeft de PDF, of een nette 404 als hij er niet is', async () => {
  await withFetch(async () => new Response('%PDF', { status: 200 }), async () => {
    const r = await archivedPdfResponse(sb, 'facturen', '2026-0002');
    assert.equal(r.headers.get('Content-Type'), 'application/pdf');
    assert.match(r.headers.get('Content-Disposition'), /2026-0002\.pdf/);
  });
  await withFetch(async () => new Response('x', { status: 404 }), async () => assert.equal((await archivedPdfResponse(sb, 'facturen', '2026-0009')).status, 404));
  assert.equal((await archivedPdfResponse(sb, 'facturen', '../x')).status, 404);
});
