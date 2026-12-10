/* Nieuwsbrief-pop-up op de homepage. Na de intro (en zodra de herovideo speelt) verschijnt een grote limoen melding die
   de kleine knop "Nieuwsbrief" in wordt gezogen (telefoon en tablet: in de navigatiebalk, groot scherm: linkerrand).
   Een tik opent het formulier midden in beeld. De melding speelt alleen als de intro speelde (eens per sessie).
   Versturen gaat via main.js. Wie ingeschreven is, ziet niets meer. */
(() => {
  const tab = document.querySelector('.nbtab');
  const pop = document.querySelector('.nbpop');
  if (!tab || !pop || !pop.showModal) return;
  const signedUp = () => { try { return localStorage.getItem('buyt-nieuwsbrief') === 'ingeschreven'; } catch (_) { return false; } };
  if (signedUp()) return;

  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 900px)');
  const header = document.querySelector('.site-header');
  const tools = header.querySelector('.header__tools');
  const place = () => (small.matches ? tools.before(tab) : header.after(tab));
  place();
  small.addEventListener('change', place);

  const EASE_OUT = 'cubic-bezier(.23, 1, .32, 1)';
  const EASE_DRAWER = 'cubic-bezier(.32, .72, 0, 1)';
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const mix = (a, b, p) => a + (b - a) * p;
  const smooth = (p) => p * p * (3 - 2 * p);

  /* Zuigeffect: de vorm van de melding als veelhoek, van rechthoek (from) naar knop (to). De voorkant is er het eerst,
     de zijkanten knijpen als een trechter samen en de achterkant schiet er versneld achteraan.
     up = omhoog (telefoon), anders naar links. a loopt in de vliegrichting, c staat daar dwars op. */
  const suckFrames = (from, to, up, corner = 12) => {
    const box = (r) => (up ? [r.top, r.bottom, r.left, r.right] : [r.left, r.right, r.top, r.bottom]);
    const [a0, a1, c0, c1] = box(from);
    const [b0, b1, d0, d1] = box(to);
    const POINTS = 28;
    return Array.from({ length: 41 }, (_, step) => {
      const t = step / 40;
      const lead = smooth(clamp(t / .72));
      const lo = mix(a0, b0, lead);
      const hi = mix(a1, b1, clamp((t - .2) / .8) ** 2.4);
      const funnel = smooth(clamp(t / .38));
      const radius = Math.min(mix(corner, 12, lead), (hi - lo) / 2);
      const near = [];
      const far = [];
      for (let i = 0; i <= POINTS; i++) {
        const a = lo + (hi - lo) * (1 - Math.cos(Math.PI * i / POINTS)) / 2;
        const g = funnel * smooth(clamp((a1 - a) / (a1 - b1)));
        const d = Math.min(a - lo, hi - a);
        const round = d < radius ? radius - Math.sqrt(radius ** 2 - (radius - d) ** 2) : 0;
        const point = (c) => (up ? `${c.toFixed(1)}px ${a.toFixed(1)}px` : `${a.toFixed(1)}px ${c.toFixed(1)}px`);
        near.push(point(mix(c0, d0, g) + round));
        far.unshift(point(mix(c1, d1, g) - round));
      }
      return { clipPath: `polygon(${near.concat(far).join(',')})` };
    });
  };

  const fresh = root.classList.contains('intro-on');
  let fly;
  /* De melding is binnen: knop tonen met een korte "slik" */
  const land = (gulp) => {
    if (!fly) return;
    fly.remove();
    fly = null;
    tab.style.opacity = '';
    if (!gulp) return;
    /* Knop floept uit de opening: eerst klein, dan even te groot en terug */
    const hit = small.matches ? ['.6 .8', '1.14 .9', '.97 1.04'] : ['.7 .85', '.93 1.22', '1.03 .95'];
    tab.animate([...hit.map((scale) => ({ scale })), { scale: '1 1' }], { duration: 480, easing: EASE_OUT });
    tab.querySelector('svg').animate([{ rotate: '0deg' }, { rotate: '-16deg' }, { rotate: '12deg' }, { rotate: '-6deg' }, { rotate: '0deg' }], { duration: 600, delay: 160 });
  };

  /* Losse limoen laag met icoon en tekst op (x, y), die daarna de knop in gezogen wordt */
  const makeFly = (x, y, text) => {
    tab.style.opacity = '0';
    fly = document.createElement('div');
    fly.className = 'nbfly';
    fly.setAttribute('aria-hidden', 'true');
    fly.innerHTML = `<div class="nbfly__shape"></div><span class="nbfly__label">${tab.querySelector('svg').outerHTML}${text}</span>`;
    document.body.appendChild(fly);
    const [shape, label] = fly.children;
    label.style.left = `${x}px`;
    label.style.top = `${y}px`;
    return [shape, label];
  };

  const suck = (shape, label, from, x, y, delay, corner) => {
    /* Alles verdwijnt in een smalle opening in het midden van de knop: dat geeft het zuigende gevoel */
    const to = tab.getBoundingClientRect();
    const cx = to.left + to.width / 2;
    const cy = to.top + to.height / 2;
    const mouth = small.matches
      ? { left: cx - 14, right: cx + 14, top: cy - 10, bottom: cy + 10 }
      : { left: 0, right: 16, top: cy - 12, bottom: cy + 12 };
    label.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate(${(cx - x) * .35}px, ${(cy - y) * .35}px) scale(.4)` }],
      { delay, duration: 240, easing: EASE_OUT, fill: 'forwards' }
    );
    shape.animate(suckFrames(from, mouth, small.matches, corner), { delay, duration: 720, fill: 'both' }).onfinish = () => land(true);
    shape.addEventListener('click', open);
  };

  const appear = () => {
    tab.hidden = false;
    if (!fresh || still || window.scrollY > 120) return;
    const x = innerWidth / 2;
    const y = innerHeight * .45;
    const [shape, label] = makeFly(x, y, 'Inschrijven voor de nieuwsbrief');
    const w = Math.min(innerWidth - 16, label.offsetWidth + 48);
    const h = 64;
    fly.style.transformOrigin = `${x}px ${y}px`;
    fly.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
    suck(shape, label, { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 }, x, y, 1200);
  };

  const afterIntro = () => new Promise((resolve) => {
    if (!root.classList.contains('intro-on')) { resolve(); return; }
    new MutationObserver((_, observer) => {
      if (root.classList.contains('intro-on')) return;
      observer.disconnect();
      resolve();
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
  });
  const videoPlaying = () => new Promise((resolve) => {
    const video = document.querySelector('.hero__video');
    if (still || !video || !video.paused) { resolve(); return; }
    video.addEventListener('playing', resolve, { once: true });
    setTimeout(resolve, 2500); // de telefoon kan automatisch afspelen weigeren
  });
  afterIntro().then(videoPlaying).then(() => setTimeout(appear, fresh ? 700 : 0));

  /* Het venster groeit uit de knop */
  const atTab = () => {
    const t = tab.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    const x = t.width ? t.left + t.width / 2 - p.left - p.width / 2 : 0;
    const y = t.width ? t.top + t.height / 2 - p.top - p.height / 2 : 0;
    return { transform: `translate(${x}px, ${y}px) scale(.18)`, opacity: 0 };
  };
  const shown = { transform: 'none', opacity: 1 };

  const turnstileBox = pop.querySelector('[data-sitekey]');
  const open = () => {
    land(false);
    pop.showModal();
    /* Spamcheck pas bij openen: in een gesloten venster kan Turnstile niet renderen */
    if (!turnstileBox.classList.contains('cf-turnstile')) {
      turnstileBox.classList.add('cf-turnstile');
      if (window.turnstile) window.turnstile.render(turnstileBox, { sitekey: turnstileBox.dataset.sitekey, language: 'nl', theme: 'light', appearance: 'interaction-only', size: 'flexible' });
    }
    /* Weinig beweging gewenst: alleen een korte vervaging */
    if (still) { pop.animate([{ opacity: 0 }, { opacity: 1 }], 200); return; }
    pop.animate([atTab(), shown], { duration: 420, easing: EASE_DRAWER });
    pop.querySelectorAll('.nbpop__head > *, .nbpop__form > *').forEach((el, i) => el.animate(
      [{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }],
      { duration: 300, delay: 90 + i * 30, easing: EASE_OUT, fill: 'backwards' }
    ));
  };

  /* Sluiten: het venster kleurt limoen en wordt de knop in gezogen. Na inschrijven is er geen knop meer: rustig vervagen. */
  let closing = false;
  const close = async () => {
    if (closing || !pop.open) return;
    closing = true;
    const done = signedUp();
    if (done) tab.hidden = true;
    if (still) {
      pop.close();
    } else if (done) {
      pop.classList.add('is-closing');
      const out = pop.animate([shown, { transform: 'scale(.95)', opacity: 0 }], { duration: 280, easing: EASE_OUT, fill: 'forwards' });
      await out.finished.catch(() => {});
      pop.close();
      out.cancel();
      pop.classList.remove('is-closing');
    } else {
      const from = pop.getBoundingClientRect();
      const turn = [
        pop.animate([{ backgroundColor: 'var(--sand)' }, { backgroundColor: 'var(--lime)' }], { duration: 260, easing: 'ease', fill: 'forwards' }),
        ...[...pop.children].map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }))
      ];
      await turn[0].finished.catch(() => {});
      const x = from.left + from.width / 2;
      const y = from.top + from.height / 2;
      const [shape, label] = makeFly(x, y, 'Nieuwsbrief');
      const veil = document.createElement('div');
      veil.className = 'nbfly__veil';
      fly.prepend(veil);
      pop.close();
      turn.forEach((a) => a.cancel());
      veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease', fill: 'forwards' });
      label.animate([{ opacity: 0 }, { opacity: 1 }], 160);
      suck(shape, label, from, x, y, 180, 30);
    }
    closing = false;
  };

  tab.addEventListener('click', open);
  pop.querySelector('.nbpop__close').addEventListener('click', close);
  pop.addEventListener('click', (e) => { if (e.target === pop) close(); });
  pop.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
})();
