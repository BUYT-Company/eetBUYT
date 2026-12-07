/* Vinkanimatie van de inschrijfknoppen (homepage en /nieuwsbrief): de knop vult zich van links naar rechts met limoen
   en er popt een vinkje in. De eindtoestand staat in CSS (.vink.is-done), de animaties zijn alleen de weg ernaartoe. */
window.buytVink = async (button) => {
  button.classList.add('is-done');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof button.animate !== 'function') {
    await new Promise((r) => setTimeout(r, 700));
    return;
  }
  const fill = button.querySelector('.vink__fill');
  const check = button.querySelector('.vink__check');

  button.querySelectorAll('.btn__label, .btn__arrow').forEach((el) => el.animate(
    [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(10px)' }],
    { duration: 220, easing: 'ease-in', fill: 'backwards' }
  ));
  fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 560, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'backwards' });
  check.animate(
    [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.18)', offset: .65 }, { opacity: 1, transform: 'scale(1)' }],
    { duration: 520, delay: 480, easing: 'cubic-bezier(.34, 1.56, .64, 1)', fill: 'backwards' }
  );
  check.querySelector('path').animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 340, delay: 600, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
  await button.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.035)', offset: .4 }, { transform: 'scale(1)' }],
    { duration: 420, delay: 500, easing: 'ease-out' }
  ).finished.catch(() => {});
};
