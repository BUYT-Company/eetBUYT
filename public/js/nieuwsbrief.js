/* Losse formulierpagina's in dezelfde stijl: de nieuwsbrief (eetbuyt.nl/nieuwsbrief, link in Instagram-story, naar
   /api/newsletter met source 'instagram') en de particuliere aanvraag (eetbuyt.nl/particulier, naar /api/request).
   Het formulier post naar zijn eigen action, met alle velden. Zonder JavaScript post het gewoon (nieuwsbrief: terug op ?ingeschreven=1).
   Bij succes: de knop vult zich van links naar rechts met limoen, er popt een vinkje in, daarna verschijnt de bevestiging. */
(() => {
  const form = document.querySelector('form.news__form');
  if (!form) return;
  const done = document.querySelector('.news__done');
  const err = form.querySelector('.form__msg--err');
  const button = form.querySelector('button[type="submit"]');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = !reduceMotion && typeof button.animate === 'function';

  /* Teller voor het aantal dozen (particuliere aanvraag), zoals in het bestelformulier op de homepage */
  const dozen = form.elements.dozen;
  if (dozen) {
    const hint = document.getElementById('p-dozen-hint');
    const aantal = () => Math.min(999, Math.max(0, parseInt(dozen.value, 10) || 0));
    const update = () => {
      const n = aantal();
      hint.textContent = `${n} ${n === 1 ? 'doos' : 'dozen'} = ${(n * 54).toLocaleString('nl-NL')} bitterballen`;
    };
    dozen.addEventListener('input', update);
    form.querySelectorAll('[data-stap]').forEach((knop) => knop.addEventListener('click', () => {
      dozen.value = Math.min(999, Math.max(1, aantal() + Number(knop.dataset.stap)));
      update();
    }));
  }

  const showDone = () => {
    form.hidden = true;
    done.hidden = false;
    const title = done.querySelector('h2');
    title.setAttribute('tabindex', '-1');
    title.focus({ preventScroll: true });
    if (canAnimate) {
      done.animate(
        [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
        { duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)' }
      );
    }
  };

  /* Terug van een inschrijving zonder JavaScript */
  if (new URLSearchParams(location.search).has('ingeschreven')) {
    form.hidden = true;
    done.hidden = false;
  }

  /* Eerst het vinkje in de knop (vink.js), daarna maakt het formulier plaats voor de bevestiging */
  const celebrate = async () => {
    await window.buytVink(button);
    if (canAnimate) {
      await new Promise((r) => setTimeout(r, 650));
      await form.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    }
    showDone();
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.classList.contains('is-done')) return;
    err.hidden = true;
    const invalid = form.querySelector(':invalid');
    if (invalid) {
      err.hidden = false;
      invalid.focus();
      return;
    }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    let ok = false;
    try {
      const data = Object.fromEntries(new FormData(form));
      const res = await fetch(form.getAttribute('action'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, turnstile: data['cf-turnstile-response'] })
      });
      if (!res.ok) throw new Error(String(res.status));
      ok = true;
    } catch (_) {
      err.hidden = false;
      /* Een Turnstile-token werkt maar één keer */
      if (window.turnstile) window.turnstile.reset();
    }
    button.removeAttribute('aria-busy');
    if (!ok) {
      button.disabled = false;
      return;
    }
    const lead = form.getAttribute('action') === '/api/request';
    if (!lead) try { localStorage.setItem('buyt-nieuwsbrief', 'ingeschreven'); } catch (_) {}
    if (window.buytTrack) window.buytTrack(lead ? 'generate_lead' : 'sign_up', lead ? { form: 'particulier' } : { method: 'nieuwsbrief-instagram' });
    celebrate();
  });
})();
