// Gedeelde indeling van het beheer: navigatie links (laptop) of tabbalk onderaan (telefoon), kop, en
// de beveiligingskoppen. De stijl komt uit adminCss.js, het beetje JavaScript uit adminJs.js.
import { esc, paymentState, PAY_LABEL } from './adminFormat.js';
import { STATUS_LABEL } from './orderStatus.js';
import { invoiceState, INVOICE_LABEL } from './b2b.js';
import baseCss from './adminCss.js';
import mobileCss from './adminMobielCss.js';
import js from './adminJs.js';
import mapJs from './adminMapJs.js';

export { esc };

// Korte vingerafdruk van de bestanden, zodat een nieuwe versie niet uit de browsercache komt.
const hash = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};
const css = baseCss + mobileCss;
const CSS_V = hash(css);
const JS_V = hash(js);
const MAP_V = hash(mapJs);

// Maakt van het beheer een app op het beginscherm van de telefoon (zonder adresbalk).
const ICON_512 = { src: '/assets/beheer-512.png', sizes: '512x512', type: 'image/png' };
const manifest = JSON.stringify({
  id: '/admin', name: 'BUYT Beheer', short_name: 'BUYT Beheer', lang: 'nl', start_url: '/admin', scope: '/admin', display: 'standalone',
  background_color: '#F1F5F2', theme_color: '#F1F5F2', icons: [{ ...ICON_512, purpose: 'any' }, { ...ICON_512, purpose: 'maskable' }]
});
export const manifestResponse = () => new Response(manifest, { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });

export const assetResponse = (kind) =>
  new Response(kind === 'css' ? css : kind === 'map' ? mapJs : js, {
    headers: {
      'Content-Type': kind === 'css' ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff'
    }
  });

// Getekende pictogrammen, één lijndikte en stijl.
const ico = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
export const ICON = {
  home: ico('<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10.5V19h12v-8.5"/><path d="M10 19v-5h4v5"/>'),
  orders: ico('<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7z"/><path d="M4 8.5 12 13l8-4.5"/><path d="M12 13v7"/>'),
  delivery: ico('<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>'),
  people: ico('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M16 6.2a3 3 0 0 1 0 5.6"/><path d="M17.5 14.3c1.8.5 3 2.1 3.5 4.7"/>'),
  business: ico('<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5"/><path d="M3.5 12.5h17"/>'),
  chart: ico('<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 16v-4"/><path d="M12 16V8"/><path d="M16 16v-6"/>'),
  more: ico('<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>'),
  check: ico('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  chevron: ico('<path d="m9 6 6 6-6 6"/>'),
  plus: ico('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  phone: ico('<path d="M8.2 3.8 6 3.7A2.4 2.4 0 0 0 3.7 6.2 15 15 0 0 0 17.8 20.3a2.4 2.4 0 0 0 2.5-2.3v-2.2a1.5 1.5 0 0 0-1.3-1.5l-3-.4a1.5 1.5 0 0 0-1.5.7l-.8 1.3a11.6 11.6 0 0 1-5.2-5.2l1.3-.8a1.5 1.5 0 0 0 .7-1.5l-.4-3a1.5 1.5 0 0 0-1.4-1.3z"/>'),
  mail: ico('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7.5 8 6 8-6"/>'),
  pin: ico('<path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
  key: ico('<circle cx="8" cy="14.5" r="4"/><path d="m11 11.5 8-8"/><path d="m16 6.5 2.5 2.5"/>'),
  archive: ico('<rect x="3.5" y="4.5" width="17" height="4.5" rx="1"/><path d="M5 9v9.5h14V9"/><path d="M10 13h4"/>'),
  invoice: ico('<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M15 3.5V7h3.5"/><path d="M9 12h6"/><path d="M9 15.5h6"/>'),
  insight: ico('<path d="M12 3.5a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-.6c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z"/><path d="M10 20h4"/>'),
  stock: ico('<path d="M4 9.5 12 5l8 4.5V18l-8 3-8-3z"/><path d="M4 9.5 12 14l8-4.5"/><path d="M12 14v7"/>'),
  logout: ico('<path d="M14 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/>')
};

// Zijbalk (laptop) en tabbalk (telefoon). Op telefoon passen vijf tabs: Klanten en Analytics staan onder Meer.
const NAV = [
  { key: 'home', href: '/admin', label: 'Home', icon: ICON.home },
  { key: 'business', href: '/admin/business', label: 'Zakelijk', icon: ICON.business, count: 'newBusiness' },
  { key: 'private', href: '/admin/particulier-aanvragen', label: 'Particuliere aanvragen', icon: ICON.people, count: 'newPrivate' },
  { key: 'orders', href: '/admin/orders', label: 'Bestellingen', icon: ICON.orders, count: 'newOrders' },
  { key: 'customers', href: '/admin/customers', label: 'Klanten', icon: ICON.people },
  { key: 'invoices', href: '/admin/facturen', label: 'Facturen', icon: ICON.invoice },
  { key: 'stock', href: '/admin/voorraad', label: 'Voorraad', icon: ICON.stock },
  { key: 'insights', href: '/admin/inzichten', label: 'Inzichten', icon: ICON.insight },
  { key: 'delivery', href: '/admin/delivery', label: 'Bezorging', icon: ICON.delivery },
  { key: 'analytics', href: '/admin/analytics', label: 'Analytics', icon: ICON.chart }
];
const TABS = [
  ...['home', 'business', 'orders', 'delivery'].map((k) => NAV.find((n) => n.key === k)),
  { key: 'more', href: '/admin/more', label: 'Meer', icon: ICON.more }
];

// Zakelijk toont de factuurstand, de oude particuliere bestellingen de online betaling.
export const moneyBadge = (o, today) => {
  if (o.channel !== 'zakelijk') return payBadge(o);
  const s = invoiceState(o, today);
  return s ? `<span class="badge badge--inv-${s}">${esc(INVOICE_LABEL[s])}</span>` : '';
};

// Betaallabel naast de status. Bij een geannuleerde bestelling niet (daar is betalen niet meer van belang).
export const payBadge = (o) => {
  if (o.status === 'geannuleerd') return '';
  const p = paymentState(o);
  return `<span class="badge badge--pay-${p}">${esc(PAY_LABEL[p])}</span>`;
};

export const badge = (status) => `<span class="badge badge--${esc(status)}">${esc(STATUS_LABEL[status] || status)}</span>`;

export const flash = (msg, kind = 'ok') => (msg ? `<p class="flash${kind === 'err' ? ' flash--err' : ''}" role="${kind === 'err' ? 'alert' : 'status'}">${esc(msg)}</p>` : '');

// Beveiligingskoppen voor elke beheerpagina. Geen inline script of stijl; de QR-pagina mag daarnaast
// de bekende qrcode-bibliotheek van cdnjs laden.
function headers(extraScript = '', maps = false) {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': maps
      // Google Maps heeft een paar extra bronnen nodig (alleen op de pagina met de kaart): scripts, kaartbeelden, lettertypen en inline stijl.
      ? "default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' https://maps.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com; connect-src https://*.googleapis.com https://*.google.com https://*.gstatic.com data: blob:; manifest-src 'self'; worker-src blob:; child-src blob:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
      : `default-src 'none'; style-src 'self'; script-src 'self'${extraScript}; font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
  };
}

// De app-onderdelen horen bij het beheer, niet bij de gedeelde bezorglijst (die heeft een ander merk in de titel).
const APP_HEAD = '<link rel="manifest" href="/admin/manifest.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="/assets/beheer-180.png"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="BUYT Beheer">';
// Het script laadt vóór de eerste weergave (blocking=render), anders mist de schermovergang zijn richting.
const script = `<script src="/admin/admin.js?v=${JS_V}" defer blocking="render"></script>`;
const head = (title, brand = 'BUYT Beheer') => `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"><meta name="robots" content="noindex"><meta name="color-scheme" content="light"><meta name="theme-color" content="#F1F5F2"><title>${esc(title)} · ${esc(brand)}</title><link rel="icon" href="${brand === 'BUYT Beheer' ? '/assets/beheer-tab.png" type="image/png' : '/assets/favicon.svg" type="image/svg+xml'}"><link rel="stylesheet" href="/admin/admin.css?v=${CSS_V}">${brand === 'BUYT Beheer' ? APP_HEAD : ''}${script}</head>`;

// Pagina zonder navigatie (inloggen).
export function bare(title, body, { qr = false, brand = 'BUYT Beheer' } = {}) {
  const scripts = `${qr ? '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>' : ''}`;
  return new Response(`${head(title, brand)}<body>${body}${scripts}</body></html>`, { headers: headers(qr ? ' https://cdnjs.cloudflare.com' : '') });
}

// Pagina met navigatie. `user` is de naam van de ingelogde beheerder, `csrf` het token voor formulieren.
// `back` ([adres, naam]) is het scherm erboven; `up` hetzelfde, maar alleen op telefoon (schermen onder Meer). `fresh`: op
// telefoon vernieuwt de pagina zichzelf als je de app na een tijdje weer opent.
export function layout(title, body, { user, csrf, active = '', counts = {}, status = 200, qr = false, maps = null, back = null, up = back, fresh = false } = {}) {
  const cls = [up && 'has-back', /class="[^"]*\bdock\b/.test(body) && 'has-dock', body.includes('data-fab') && 'has-fab'].filter(Boolean).join(' ');
  const link = (n, cls = '', aliases = []) => {
    const c = n.count && counts[n.count] > 0 ? `<span class="count" aria-label="${counts[n.count]} nieuw">${counts[n.count]}</span>` : '';
    return `<a href="${n.href}"${active === n.key || aliases.includes(active) ? ' aria-current="page"' : ''}${cls}>${n.icon}<span>${esc(n.label)}</span>${c}</a>`;
  };
  const logout = `<form method="post" action="/admin/logout"><input type="hidden" name="_csrf" value="${esc(csrf)}"><button class="linklike" type="submit">Uitloggen</button></form>`;
  const logo = `<a class="brand" href="/admin"><img src="/assets/logo-still.svg" alt="" width="52" height="49"><span>BUYT <small>Beheer</small></span></a>`;
  const html = `${head(title)}<body class="${cls}"${fresh ? ' data-fresh' : ''}><a class="skip" href="#main">Naar de inhoud</a>
<div class="app">
<aside class="side" aria-label="Hoofdmenu">${logo}<nav class="nav">${NAV.map((n) => link(n)).join('')}</nav>
<div class="side__foot"><span class="who">${esc(user)}</span><a href="/admin/particulier" class="linklike">Particuliere kant</a><a href="/admin/setup-2fa" class="linklike">2FA-sleutel maken</a>${logout}</div></aside>
<header class="top${up ? '' : ' top--root'}">${up ? `<a class="top__back" href="${up[0]}" aria-label="Terug naar ${esc(up[1])}">${ICON.chevron}</a>` : ''}<span class="top__title" aria-hidden="true">${esc(title)}</span></header><div class="loadbar" aria-hidden="true"></div>
<main id="main" class="main">${back ? `<a class="back" href="${back[0]}">← ${esc(back[1])}</a>` : ''}${body}</main>
<nav class="tabbar" aria-label="Hoofdmenu">${TABS.map((n) => link(n, '', n.key === 'more' ? ['customers', 'analytics', 'particulier', 'private', 'invoices', 'stock', 'insights'] : [])).join('')}</nav>
</div>${qr ? '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>' : ''}${maps ? `<script src="/admin/map.js?v=${MAP_V}"></script><script async defer src="https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(maps.key)}&amp;callback=initBuytMap&amp;loading=async&amp;v=weekly"></script>` : ''}</body></html>`;
  return new Response(html, { status, headers: headers(qr ? ' https://cdnjs.cloudflare.com' : '', Boolean(maps)) });
}
