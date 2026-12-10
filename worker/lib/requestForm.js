// Invoercontrole voor de formulieren die naar /api/request gaan: doos aanvragen, contact en samenwerken.
import { EMAIL, clean, normPostcode } from './input.js';

export const KIND_LABEL = { bestelling: 'Bestelaanvraag', samenwerken: 'Samenwerken', vraag: 'Vraag', wachtlijst: 'Wachtlijst' };

export function validateRequest(data) {
  if (!data || typeof data !== 'object') return { ok: false };
  const name = clean(data.naam, 120);
  const email = clean(data.email, 200);
  if (!name || !EMAIL.test(email)) return { ok: false };

  // Particuliere aanvraag (FAQ op de homepage): naam, e-mail en een bericht over de gelegenheid.
  if (data.soort === 'particulier') {
    const message = clean(data.bericht, 3000);
    const boxes = clean(data.dozen, 10);
    if (!message || !/^[1-9][0-9]{0,2}$/.test(boxes)) return { ok: false };
    return { ok: true, value: { name, email, type: 'particulier', kind: 'bestelling', boxes: Number(boxes), message } };
  }

  const kind = data.soort === 'bestelling' || data.soort === 'samenwerken' ? data.soort : 'vraag';
  const value = {
    name,
    email,
    type: 'zakelijk',
    kind,
    company: clean(data.bedrijf, 120),
    phone: clean(data.telefoon, 40),
    business_type: clean(data.zaak, 60),
    street: '',
    postcode: '',
    city: '',
    boxes: null,
    wanted_day: '',
    terms_accepted_at: null,
    message: clean(data.bericht, 3000)
  };

  if (kind === 'bestelling') {
    value.street = clean(data.straat, 160);
    value.postcode = normPostcode(data.postcode) || '';
    value.city = clean(data.plaats, 100);
    value.wanted_day = clean(data.dag, 100);
    const boxes = clean(data.dozen, 10);
    if (!value.company || !value.street || !value.postcode || !value.city || !data.akkoord) return { ok: false };
    if (!/^[1-9][0-9]{0,2}$/.test(boxes)) return { ok: false };
    value.boxes = Number(boxes);
    value.terms_accepted_at = new Date().toISOString();
  }
  return { ok: true, value };
}

// Leesbare tekst voor de mail naar de mailbox (orders@ of zakelijk@, zie resend.js).
export function requestSummary(v) {
  const lines = [
    ['Soort aanvraag', v.type === 'particulier' ? 'Particuliere aanvraag' : KIND_LABEL[v.kind]],
    ['Bedrijf', v.company],
    ['Telefoon', v.phone],
    ['Type onderneming', v.business_type],
    ['Bezorgadres', v.street && `${v.street}, ${v.postcode} ${v.city}`],
    [v.type === 'particulier' ? 'Geschat aantal dozen' : 'Aantal dozen', v.boxes],
    ['Gewenste dag', v.wanted_day],
    ['Akkoord met algemene voorwaarden', v.terms_accepted_at && 'ja']
  ].filter(([, val]) => val).map(([label, val]) => `${label}: ${val}`);
  return [lines.join('\n'), v.message].filter(Boolean).join('\n\n');
}
