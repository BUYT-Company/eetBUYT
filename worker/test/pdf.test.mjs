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
