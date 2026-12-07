/* Losse nieuwsbriefpagina (eetbuyt.nl/nieuwsbrief, link in Instagram-story).
   Stuurt hetzelfde naar /api/newsletter als het blok op de homepage, met source 'instagram'.
   Zonder JavaScript post het formulier gewoon naar /api/newsletter en komt de bezoeker terug op ?ingeschreven=1.
   Bij succes: de knop vult zich van links naar rechts met limoen, er popt een vinkje in, daarna verschijnt de bevestiging. */
(() => {
  const form = document.querySelector('form[name="nieuwsbrief-pagina"]');
  if (!form) return;
  const done = document.querySelector('.news__done');
  const err = form.querySelector('.form__msg--err');
  const email = form.elements.email;
  const button = form.querySelector('button[type="submit"]');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = !reduceMotion && typeof button.animate === 'function';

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
    if (!email.checkValidity()) {
      err.hidden = false;
      email.focus();
      return;
    }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    let ok = false;
    try {
      const data = Object.fromEntries(new FormData(form));
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: data.email,
          source: 'instagram',
          'bot-field': data['bot-field'],
          turnstile: data['cf-turnstile-response']
        })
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
    try { localStorage.setItem('buyt-nieuwsbrief', 'ingeschreven'); } catch (_) {}
    if (window.buytTrack) window.buytTrack('sign_up', { method: 'nieuwsbrief-instagram' });
    celebrate();
  });
})();
