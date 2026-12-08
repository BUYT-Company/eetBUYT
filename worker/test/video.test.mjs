import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveVideo, VIDEO_PATHS } from '../lib/video.js';

const env = { ASSETS: { fetch: async () => new Response('0123456789', { headers: { ETag: '"a"', 'Content-Length': '10', 'Content-Type': 'video/mp4' } }) } };
const get = (headers = {}) => serveVideo(new Request('https://eetbuyt.nl/assets/hero-video.mp4?v=1', { headers }), env);

test('video: deelverzoeken krijgen 206 met het juiste stuk', async () => {
  for (const [range, body, cr] of [
    ['bytes=0-1', '01', '0-1'], ['bytes=4-', '456789', '4-9'], ['bytes=-3', '789', '7-9'], ['bytes=8-99', '89', '8-9']
  ]) {
    const r = await get({ Range: range });
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('Content-Range'), `bytes ${cr}/10`);
    assert.equal(r.headers.get('Content-Length'), String(body.length));
    assert.equal(r.headers.get('Content-Type'), 'video/mp4');
    assert.equal(await r.text(), body);
  }
});

test('video: zonder (geldig) deelverzoek het hele bestand, buiten het bestand 416', async () => {
  for (const h of [{}, { Range: 'bytes=-' }, { Range: 'onzin' }, { Range: 'bytes=0-1', 'If-Range': '"oud"' }]) {
    const r = await get(h);
    assert.equal(r.status, 200);
    assert.equal(await r.text(), '0123456789');
  }
  assert.equal((await get({ Range: 'bytes=10-' })).status, 416);
});

test('video: elke video staat ook in run_worker_first', () => {
  const config = readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8');
  for (const p of VIDEO_PATHS) assert.ok(config.includes(`"${p}"`), p);
});
