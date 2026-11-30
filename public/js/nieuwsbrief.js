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

  /* De knop wordt een vinkje. De eindtoestand staat in CSS (.is-done), de animaties zijn alleen de weg ernaartoe. */
  const celebrate = async () => {
    button.classList.add('is-done');
    if (!canAnimate) {
      await new Promise((r) => setTimeout(r, reduceMotion ? 700 : 0));
      showDone();
      return;
    }
    const ease = 'cubic-bezier(.65, 0, .35, 1)';
    const pop = 'cubic-bezier(.34, 1.56, .64, 1)';
    const fill = button.querySelector('.news__fill');
    const check = button.querySelector('.news__check');
    const path = check.querySelector('path');
    const content = button.querySelectorAll('.btn__label, .btn__arrow');

    content.forEach((el) => el.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(10px)' }],
      { duration: 220, easing: 'ease-in', fill: 'backwards' }
    ));
    fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 560, easing: ease, fill: 'backwards' });
    check.animate(
      [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.18)', offset: .65 }, { opacity: 1, transform: 'scale(1)' }],
      { duration: 520, delay: 480, easing: pop, fill: 'backwards' }
    );
    path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 340, delay: 600, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
    const bump = button.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.035)', offset: .4 }, { transform: 'scale(1)' }],
      { duration: 420, delay: 500, easing: 'ease-out' }
    );
    await bump.finished.catch(() => {});
    await new Promise((r) => setTimeout(r, 650));
    await form.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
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
