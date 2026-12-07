// Verloop van berichten en zakelijke aanvragen (tabel business_requests).
// Zakelijk: nieuw, in gesprek, en dan goedgekeurd (wordt een bestelling), afgehandeld of afgewezen.
// Goedkeuren gebeurt in de database tegelijk met het maken van de bestelling (save_b2b_order, migratie 0013),
// niet met een losse statusknop. Particuliere berichten: nieuw, beantwoord.
export const REQUEST_LABEL = {
  nieuw: 'Nieuw',
  in_gesprek: 'In gesprek',
  offerte_verstuurd: 'Offerte verstuurd',
  gewonnen: 'Goedgekeurd',
  beantwoord: 'Afgehandeld',
  verloren: 'Afgewezen'
};

const SETTABLE = {
  zakelijk: ['nieuw', 'in_gesprek', 'beantwoord', 'verloren'],
  particulier: ['nieuw', 'beantwoord']
};
export const canSet = (type, to) => (SETTABLE[type] || []).includes(to);

export const isOpen = (status) => status === 'nieuw' || status === 'in_gesprek' || status === 'offerte_verstuurd';
