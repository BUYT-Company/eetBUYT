import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, bare, manifestResponse } from '../lib/adminUi.js';

test('het beheer is een app: manifest, kijkvenster en CSP', async () => {
  const m = JSON.parse(await manifestResponse().text());
  assert.equal(m.display, 'standalone');
  assert.equal(m.scope, '/admin');
  const res = layout('Home', '<h1>Home</h1>', { user: 'x', csrf: 'y' });
  const html = await res.text();
  assert.match(html, /rel="manifest"/);
  assert.match(html, /viewport-fit=cover/);
  assert.doesNotMatch(html, /user-scalable|maximum-scale/);
  assert.match(res.headers.get('Content-Security-Policy'), /manifest-src 'self'/);
});

test('de gedeelde bezorglijst is geen app', async () => {
  assert.doesNotMatch(await bare('Bezorglijst', '', { brand: 'BUYT' }).text(), /rel="manifest"/);
});

test('terugknop: back overal, up alleen op telefoon; actiebalk vervangt de tabbalk', async () => {
  const back = await layout('A', '<div class="actions dock"></div>', { user: 'x', csrf: 'y', back: ['/admin/orders', 'Alle'] }).text();
  assert.match(back, /class="has-back has-dock"/);
  assert.match(back, /class="back" href="\/admin\/orders"/);
  const up = await layout('A', '', { user: 'x', csrf: 'y', up: ['/admin/more', 'Meer'] }).text();
  assert.match(up, /class="top__back"/);
  assert.doesNotMatch(up, /class="back"/);
});
