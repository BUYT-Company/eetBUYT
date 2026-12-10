// Gedeelde invoercontrole voor alles wat uit een formulier komt.
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Stuurtekens (behalve tab en regeleinde) worden verwijderd.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

export const clean = (value, max) => (typeof value === 'string' ? value.replace(CONTROL, '').trim() : '').slice(0, max);
// Nederlandse postcode als "1012 LG", of null als het er geen is.
export function normPostcode(value) {
  const m = /^\s*([1-9]\d{3})\s?([a-z]{2})\s*$/i.exec(typeof value === 'string' ? value : '');
  return m ? `${m[1]} ${m[2].toUpperCase()}` : null;
}
// Optionele voornaam (nieuwsbrief): één regel, hooguit 60 tekens; leeg wordt null.
export const firstNameField = (value) => clean(value, 60).replace(/\s+/g, ' ') || null;
export const isValidEmail = (value) => typeof value === 'string' && value.length <= 200 && EMAIL.test(value);
