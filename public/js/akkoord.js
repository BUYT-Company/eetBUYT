/* Akkoord op de offertepagina: de knop vult zich met limoen en er popt een vinkje in (js/vink.js, zoals bij de nieuwsbrief),
   daarna laadt de pagina opnieuw met de akkoordstempel. Zonder JavaScript of bij een fout post het formulier gewoon. */
(() => {
  const form = document.querySelector('form[action$="/akkoord"]');
  const button = form && form.querySelector('button');
  if (!button || !window.buytVink) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.classList.contains('is-done')) return;
    button.disabled = true;
    try {
      const res = await fetch(form.action, { method: 'POST', redirect: 'manual' });
      if (!res.ok && res.type !== 'opaqueredirect') throw new Error(String(res.status));
    } catch (_) {
      form.submit();
      return;
    }
    await window.buytVink(button);
    await new Promise((r) => setTimeout(r, 450));
    location.reload();
  });
})();
