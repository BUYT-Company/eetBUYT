// Antwoorden van klanten op een offerte (Resend inbound): het antwoord gaat naar offerte-<nummer>@<INBOUND_DOMAIN>, Resend
// meldt dat hier (webhook), en staat er "akkoord" in, dan wordt de offerte akkoord. Elk antwoord wordt ook doorgestuurd naar
// orders@, zodat er nooit iets verloren gaat. De afzender moet het e-mailadres van de klant zijn; anders alleen doorsturen.
import { select } from './supabase.js';
import { acceptQuote } from './quoteFlow.js';
import { sendOrderConfirmation } from './resend.js';
import { escapeHtml } from './emailTemplates.js';

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const timingSafe = (a, b) => a.length === b.length && [...a].reduce((n, ch, i) => n | (ch.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

// Resend tekent webhooks met Svix: HMAC-SHA256 over "<id>.<tijd>.<body>" met de sleutel uit RESEND_WEBHOOK_SECRET ("whsec_...").
export async function verifyWebhook(secret, headers, body, now = Date.now()) {
  const id = headers.get('svix-id'); const ts = headers.get('svix-timestamp'); const sigs = headers.get('svix-signature');
  if (!secret || !id || !ts || !sigs || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, '')), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = b64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  return sigs.split(' ').some((s) => s.startsWith('v1,') && timingSafe(s.slice(3), expected));
}

// Alleen wat de klant zelf schreef (voor de eerste geciteerde regel), in kleine letters. "niet akkoord" en twijfel tellen niet.
export function parseReply(text) {
  const own = String(text || '').split(/\r?\n/).filter((l) => !l.trim().startsWith('>'));
  const cut = own.findIndex((l) => /^(on .+ wrote:|op .+ schreef.*|-{2,}\s*(original|oorspronkelijk|forwarded).*|van:|from:)/i.test(l.trim()));
  const mine = (cut >= 0 ? own.slice(0, cut) : own).join(' ').toLowerCase().slice(0, 1500);
  if (/\b(niet|geen)\s+(helemaal\s+)?akkoord\b|\bnog\s+niet\b|\bbezwaar\b|\bwijzig|\baanpassen\b|\?/.test(mine)) return 'twijfel';
  return /\bakkoord\b|\bga akkoord\b/.test(mine) ? 'akkoord' : 'overig';
}

const addressOf = (from) => (/<([^>]+)>/.exec(from || '')?.[1] || String(from || '')).trim().toLowerCase();

export async function handleInboundMail(request, env, ctx) {
  const body = await request.text();
  if (body.length > 200000 || !(await verifyWebhook(env.RESEND_WEBHOOK_SECRET, request.headers, body))) return new Response('forbidden', { status: 401 });
  let event;
  try { event = JSON.parse(body); } catch { return new Response('bad', { status: 400 }); }
  if (event.type !== 'email.received') return new Response('ignored', { status: 200 });
  const d = event.data || {};
  const to = [].concat(d.to || []).map((x) => String(x).toLowerCase());
  const number = /offerte-(of-\d{4}-\d{4})@/.exec(to.join(' '))?.[1]?.toUpperCase();
  if (!number) return new Response('ignored', { status: 200 });

  ctx.waitUntil((async () => {
    try {
      let text = d.text;
      if (text == null && d.email_id) {
        const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(d.email_id)}`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
        if (res.ok) text = (await res.json()).text;
      }
      const [quote] = await select(env, 'quotes', `select=*&number=eq.${number}`);
      const from = addressOf(d.from);
      const known = quote && from === String(quote.snapshot.customer.email).toLowerCase();
      const verdict = parseReply(text);
      let result = 'niet automatisch verwerkt';
      if (quote && known && verdict === 'akkoord') result = (await acceptQuote(env, quote, 'mail', 'klant')).changed ? 'herkend als akkoord, offerte staat op akkoord' : 'herkend als akkoord, maar de offerte stond al niet meer open';
      else if (quote && !known) result = 'afzender is niet het e-mailadres van de klant, daarom niet automatisch';
      else if (verdict === 'twijfel') result = 'klinkt als vraag of voorbehoud, daarom niet automatisch';
      await sendOrderConfirmation(env, {
        to: 'orders@eetbuyt.nl', subject: `Antwoord op offerte ${number}: ${result}`,
        html: `<p><strong>${escapeHtml(result)}</strong></p><p>Van: ${escapeHtml(d.from || '')}<br>Onderwerp: ${escapeHtml(d.subject || '')}</p><pre style="white-space:pre-wrap;font:14px Arial">${escapeHtml(String(text || '').slice(0, 5000))}</pre>`,
        text: `${result}\n\nVan: ${d.from}\nOnderwerp: ${d.subject}\n\n${String(text || '').slice(0, 5000)}`
      });
    } catch (e) { console.error('inbound_failed', e instanceof Error ? e.message : 'unknown'); }
  })());
  return new Response('ok', { status: 200 });
}
