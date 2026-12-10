(() => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /* Tekst splitsen in woorden en letters, met behoud van <em> e.d. Het label blijft leesbaar voor screenreaders. */
  const splitChars = (el, cls) => {
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    let i = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
            const word = document.createElement('span');
            word.className = 'w';
            word.setAttribute('aria-hidden', 'true');
            Array.from(tok).forEach((ch) => {
              const c = document.createElement('span');
              c.className = cls;
              c.style.setProperty('--i', i++);
              c.textContent = ch;
              word.appendChild(c);
            });
            frag.appendChild(word);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) {
          walk(child);
        }
      });
    };
    walk(el);
    el.style.setProperty('--step', `${clamp(Math.round(650 / Math.max(i, 1)), 14, 30)}ms`);
    return i;
  };

  const wrapWords = (el, cls) => {
    const words = [];
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.className = cls;
            w.textContent = tok;
            words.push(w);
            frag.appendChild(w);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) {
          walk(child);
        }
      });
    };
    walk(el);
    return words;
  };

  $$('[data-split]').forEach((el) => splitChars(el, 'c'));
  $$('.btn__label').forEach((label) => {
    const btn = label.closest('.btn');
    if (btn) btn.setAttribute('aria-label', label.textContent.replace(/\s+/g, ' ').trim());
    splitChars(label, 'ch');
    label.removeAttribute('aria-label');
  });
  const mark = $('[data-mark]');
  if (mark) splitChars(mark, 'ch');

  /* Scroll-handlers gebundeld in één rAF */
  const scrollTasks = [];
  let scrollQueued = false;
  const runScroll = () => { scrollQueued = false; scrollTasks.forEach((fn) => fn()); };
  window.addEventListener('scroll', () => {
    if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(runScroll); }
  }, { passive: true });
  window.addEventListener('resize', () => scrollTasks.forEach((fn) => fn()));

  const header = $('.site-header');
  scrollTasks.push(() => header.classList.toggle('is-scrolled', window.scrollY > 8));

  const burger = $('.burger');
  const nav = document.getElementById('nav');
  let menuY = 0;
  const setMenu = (open) => {
    if (open) menuY = window.scrollY;
    nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
  };
  burger.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  /* Doorscrollen klapt het open menu weer in, met dezelfde animatie als bij het sluiten met de knop */
  scrollTasks.push(() => { if (nav.classList.contains('open') && window.scrollY - menuY > 40) setMenu(false); });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  /* Zachte anker-scroll: ease-in-out, duur naar afstand, koraallijn onder de header als voortgang,
     */
  const line = document.createElement('span');
  line.className = 'scroll-line';
  line.setAttribute('aria-hidden', 'true');
  header.appendChild(line);
  let glide = null;
  const stopGlide = () => { if (glide) { cancelAnimationFrame(glide); glide = null; line.classList.remove('on'); } };
  const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const glideTo = (target, hash) => {
    stopGlide();
    const pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const from = window.scrollY;
    /* Voetnoot: scroll naar het hele blok, zodat de kop "Bronnen" niet achter de navigatiebalk valt */
    const top = (target.closest('.sources') || target).getBoundingClientRect().top;
    const to = Math.max(0, Math.min(max, top + from - pad));
    const dist = Math.abs(to - from);
    const land = () => {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };
    if (hash && location.hash !== hash) history.pushState(null, '', hash);
    if (reduceMotion || dist < 4) { window.scrollTo(0, to); land(); return; }
    const dur = Math.min(1400, 520 + dist * 0.16);
    const t0 = performance.now();
    line.classList.add('on');
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + (to - from) * ease(p));
      line.style.setProperty('--p', p);
      if (p < 1) glide = requestAnimationFrame(step);
      else { glide = null; line.classList.remove('on'); land(); }
    };
    glide = requestAnimationFrame(step);
  };
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, stopGlide, { passive: true }));
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const hash = a.getAttribute('href');
    if (hash.length < 2) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!target) return;
    e.preventDefault();
    glideTo(target, hash);
  });
  /* Een link naar een uitklapblok (bijvoorbeeld #samenwerken) klapt het meteen open */
  const openFromHash = () => {
    const t = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (t && t.tagName === 'DETAILS') { t.open = true; t.scrollIntoView(); }
  };
  window.addEventListener('hashchange', openFromHash);
  openFromHash();

  /* Intro: logo, dan een groene golf. Eén keer per sessie, overslaan met een klik of toets. */
  const ready = () => {
    setTimeout(loadTurnstile, 6000); // pas na de nieuwsbriefanimatie (popup.js); invullen laadt hem direct
    root.classList.add('is-ready');
    $$('.hero [data-split]').forEach((el) => el.classList.add('in'));
  };
  /* Weigert de telefoon het automatisch afspelen (bijv. energiebesparing), dan start de video bij de eerste aanraking. */
  const heroVideo = reduceMotion ? null : $('.hero__video');
  const playHero = () => { if (heroVideo && heroVideo.paused) heroVideo.play().catch(() => {}); };
  /* Niet "once": een aanraking die een scroll afsluit telt op iOS niet als gebaar, dus blijf proberen tot hij speelt. */
  if (heroVideo) {
    ['touchend', 'click'].forEach((t) => window.addEventListener(t, playHero, { passive: true }));
    heroVideo.addEventListener('playing', () => ['touchend', 'click'].forEach((t) => window.removeEventListener(t, playHero)), { once: true });
  }
  /* Turnstile (spamcheck) pas laden na de intro of bij het eerste invullen: het script is zwaar en liet de intro haperen. */
  const loadTurnstile = () => {
    if (!$('.cf-turnstile') || $('script[src*="challenges.cloudflare.com/turnstile"]')) return;
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true;
    document.head.appendChild(s);
  };
  document.addEventListener('focusin', loadTurnstile, { once: true });
  const runIntro = () => {
    const intro = $('.intro');
    if (!intro || !root.classList.contains('intro-on')) { ready(); return; }
    const bg = $('.intro__bg', intro);
    const logo = $('.intro__logo', intro);
    const wave = $('.intro__wave', intro);
    /* De hero-video speelt al onzichtbaar; de golf onthult hem bij het omhoog schuiven als een gordijn.
       Niet pauzeren of terugspoelen: daar loopt hij op de telefoon op vast. */
    let videoStarted = false;
    const startVideo = (instant) => {
      if (!heroVideo || videoStarted) return;
      videoStarted = true;
      if (instant) heroVideo.style.transition = 'none';
      heroVideo.style.opacity = '1';
      playHero();
    };
    const timers = [];
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      startVideo(false);
      root.classList.remove('intro-on');
      try { sessionStorage.setItem('buyt-intro', '1'); } catch (_) {}
      ready();
    };
    /* Vangnet: blijft de animatie hangen (bijv. tabblad op de achtergrond), rond dan netjes af vóór het noodnet in index.html (9 s). */
    setTimeout(finish, 8000);
    intro.addEventListener('pointerdown', finish);
    window.addEventListener('keydown', finish, { once: true });

    /* Het logo animeert zichzelf (SVG, 1,25 s). De golf start pas als die klaar is. */
    const LOGO_MS = 1250;
    const HOLD_MS = 350;
    let started = false;
    const begin = () => {
      if (started || finished) return;
      started = true;
      /* De golf stopt net boven beeld (zijn golvende bovenrand is maximaal 9vh): anders schemert de video er bovenlangs doorheen. */
      const COVER = 'translateY(-10vh)';
      const rise = wave.animate(
        [{ transform: 'translateY(100vh)' }, { transform: COVER }],
        { duration: 560, delay: LOGO_MS + HOLD_MS, easing: 'cubic-bezier(.55, 0, .35, 1)', fill: 'both' }
      );
      rise.onfinish = () => {
        if (finished) return;
        startVideo(true);
        bg.style.opacity = '0';
        logo.style.visibility = 'hidden';
        const out = wave.animate(
          [{ transform: COVER }, { transform: 'translateY(-215vh)' }],
          { duration: 800, delay: 140, easing: 'cubic-bezier(.6, .05, .3, 1)', fill: 'forwards' }
        );
        timers.push(setTimeout(ready, 470));
        out.onfinish = finish;
      };
    };
    const img = $('img', logo);
    img.addEventListener('load', begin, { once: true });
    img.addEventListener('error', begin, { once: true });
    timers.push(setTimeout(begin, 2500));
    img.src = img.dataset.src;
  };
  runIntro();

  /* Onthullen bij scrollen */
  const io = 'IntersectionObserver' in window && !reduceMotion
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' })
    : null;
  $$('[data-split]').filter((el) => !el.closest('.hero')).forEach((el) => {
    if (io) io.observe(el);
    else el.classList.add('in');
  });
  if (!io) $$('.hero [data-split]').forEach((el) => el.classList.add('in'));

  /* Tellers */
  const nf = new Intl.NumberFormat('nl-NL');
  const counters = $$('[data-count]');
  const runCounter = (el) => {
    const target = Number(el.dataset.count);
    const start = performance.now();
    const duration = 1600;
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      el.textContent = nf.format(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window && !reduceMotion) {
    const co = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          runCounter(entry.target);
          co.unobserve(entry.target);
        }
      });
    }, { threshold: 0.6 });
    counters.forEach((el) => { el.textContent = '0'; co.observe(el); });
  }

  /* Missie: woorden kleuren in terwijl je scrolt */
  $$('[data-fill]').forEach((el) => {
    const words = wrapWords(el, 'fw');
    if (reduceMotion) { words.forEach((w) => w.classList.add('on')); return; }
    const update = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = clamp((vh * 0.85 - r.top) / (vh * 0.3 + r.height), 0, 1);
      const n = Math.round(p * words.length);
      words.forEach((w, i) => w.classList.toggle('on', i < n));
    };
    scrollTasks.push(update);
    update();
  });

  /* Cursor-gans in het videoblok */
  const stage = $('[data-goose-stage]');
  const goose = stage && $('.cursor-goose', stage);
  if (goose && finePointer && !reduceMotion) {
    let tx = 0, ty = 0, x = 0, y = 0, dir = 1, active = false;
    const loop = () => {
      if (!active) return;
      const dx = tx - x;
      x += dx * 0.12;
      y += (ty - y) * 0.12;
      if (Math.abs(dx) > 2) dir = dx > 0 ? 1 : -1;
      const bob = Math.sin(performance.now() / 200) * 5;
      goose.style.transform = `translate(${x - 44}px, ${y - 46 + bob}px) scaleX(${dir})`;
      requestAnimationFrame(loop);
    };
    stage.addEventListener('pointermove', (e) => {
      const r = stage.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (!active) {
        x = tx; y = ty; active = true;
        goose.classList.add('on');
        requestAnimationFrame(loop);
      }
    });
    stage.addEventListener('pointerleave', () => {
      active = false;
      goose.classList.remove('on');
    });
  }

  const video = $('.video');
  const playBtn = video && $('.video__play', video);
  if (playBtn) {
    playBtn.addEventListener('click', () => {
      const src = video.dataset.videoSrc;
      if (!src) {
        const note = $('.video__note', video);
        note.hidden = false;
        setTimeout(() => { note.hidden = true; }, 3000);
        return;
      }
      const frame = document.createElement('iframe');
      frame.src = src;
      frame.title = 'Video over BUYT';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      video.appendChild(frame);
      playBtn.hidden = true;
    });
  }

  /* Alle formulieren: versturen zonder de pagina te verlaten. De velden zelf controleert de Worker. */
  const wireForm = (form, onSuccess) => {
    const ok = $('.form__msg--ok', form);
    const err = $('.form__msg--err', form);
    const button = $('button[type="submit"]', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (button.classList.contains('is-done')) return;
      ok.hidden = true;
      err.hidden = true;
      button.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form));
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...data, turnstile: data['cf-turnstile-response'] })
        });
        if (!res.ok) throw new Error(String(res.status));
        form.reset();
        onSuccess(data);
        if (button.classList.contains('vink')) await window.buytVink(button);
        ok.hidden = false;
      } catch (_) {
        err.hidden = false;
      }
      button.disabled = false;
      /* Een Turnstile-token werkt maar één keer */
      if (window.turnstile) window.turnstile.reset($('.cf-turnstile', form));
    });
  };
  const track = (name, params) => { if (window.buytTrack) window.buytTrack(name, params); };
  $$('form[action="/api/request"]').forEach((f) => wireForm(f, (data) => track('generate_lead', { form: data.soort || 'contact' })));
  $$('form[action="/api/newsletter"]').forEach((f) => wireForm(f, () => {
    try { localStorage.setItem('buyt-nieuwsbrief', 'ingeschreven'); } catch (_) {}
    track('sign_up', { method: 'nieuwsbrief' });
  }));

  // FAQ: vragen en koppen rollen uit en weer in (zonder JS klapt <details> gewoon open)
  if (!reduceMotion) document.querySelectorAll('.faq__item, .faq__group').forEach((el) => {
    const head = el.querySelector(':scope > summary');
    const body = head.nextElementSibling;
    let anim;
    head.addEventListener('click', (e) => {
      e.preventDefault();
      const opening = !el.open || el.classList.contains('is-closing');
      const from = el.open ? body.offsetHeight : 0;
      if (anim) anim.cancel();
      el.open = true;
      el.classList.toggle('is-closing', !opening);
      const pad = getComputedStyle(body).paddingBottom;
      const shut = { height: '0px', paddingBottom: '0px', opacity: 0, overflow: 'clip' };
      const now = { height: `${from}px`, paddingBottom: from ? pad : '0px', opacity: from ? 1 : 0, overflow: 'clip' };
      const full = { height: `${body.offsetHeight}px`, paddingBottom: pad, opacity: 1, overflow: 'clip' };
      anim = body.animate([now, opening ? full : shut], { duration: opening ? 480 : 340, easing: 'cubic-bezier(.25, .8, .25, 1)' });
      anim.onfinish = () => { el.open = opening; el.classList.remove('is-closing'); };
    });
  });

  /* Bestelblok: aantal dozen met plus en min, en een menukaart die meetypt met de zaak */
  const dozen = $('#f-dozen');
  if (dozen) {
    const form = dozen.form;
    const hint = $('#f-dozen-hint');
    const aantal = () => clamp(parseInt(dozen.value, 10) || 0, 0, 999);
    const update = () => {
      const n = aantal();
      hint.textContent = `${n} ${n === 1 ? 'doos' : 'dozen'} = ${(n * 54).toLocaleString('nl-NL')} bitterballen`;
    };
    dozen.addEventListener('input', update);
    $$('[data-stap]', form).forEach((knop) => knop.addEventListener('click', () => {
      dozen.value = clamp(aantal() + Number(knop.dataset.stap), 1, 999);
      update();
    }));

    const zaak = $('.kaart__zaak');
    const soort = $('.kaart__soort');
    const kaartBij = () => {
      const naam = form.elements.bedrijf.value.trim() || 'Jouw zaak';
      zaak.textContent = naam;
      zaak.classList.toggle('is-lang', naam.length > 16);
      soort.textContent = form.elements.zaak.value;
      soort.hidden = !form.elements.zaak.value || form.elements.zaak.value === 'Anders';
    };
    form.elements.bedrijf.addEventListener('input', () => {
      kaartBij();
      if (!reduceMotion) zaak.animate?.([{ scale: 1.06 }, { scale: 1 }], { duration: 250, easing: 'ease-out' });
    });
    form.elements.zaak.addEventListener('change', kaartBij);
    form.addEventListener('reset', () => setTimeout(() => { update(); kaartBij(); }));
    update();
    kaartBij(); // de browser kan velden al hebben ingevuld
  }

  /* Bestelroute (homepage, met gans) en bakroute (bitterbalpagina, met rollende bitterbal): de vliegroute tekent zich zo ver als je gescrold bent, de iconen lichten op als de lijn ze bereikt */
  const route = $('.zb-steps__list--four');
  if (route && !reduceMotion) {
    route.classList.add('is-live');
    const stops = $$('li', route);
    const icons = stops.map((li) => $('.zb-steps__icon', li));
    const box_ = route.parentElement;
    const goose = document.createElement('span');
    const ball = route.classList.contains('zb-steps__list--bal');
    goose.className = ball ? 'route-bal' : 'route-goose';
    goose.setAttribute('aria-hidden', 'true');
    goose.innerHTML = ball ? '<i></i>' : '<i></i><i></i>';
    box_.append(goose);

    // Zet de gans op dezelfde golflijn als in de CSS, zodat de volle lijn precies achter hem ligt.
    const fly = (p) => {
      const centre = (i) => ({
        x: stops[i].offsetLeft + icons[i].offsetLeft + icons[i].offsetWidth / 2,
        y: stops[i].offsetTop + icons[i].offsetTop + icons[i].offsetHeight / 2,
      });
      const vertical = Math.abs(centre(1).x - centre(0).x) < 1;
      const last = stops.length - 1;
      // Onder elkaar (mobiel) begint en landt de gans tussen de rondjes, anders zit hij op het icoon.
      const at = vertical ? Math.min(last - 0.45, Math.max(0.45, p * last)) : p * last;
      const k = Math.min(last - 1, Math.floor(at));
      const t = at - k;
      const a = centre(k);
      const b = centre(k + 1);
      const wrap = b.x - a.x < -1; // tabletraster: rechts het beeld uit, links op de volgende rij terug
      const bend = wrap ? 0 : (k === 1 ? -1 : 1) * (vertical ? 43.2 : -72);
      const wave = bend * t * (1 - t);
      const slope = bend * (1 - 2 * t);
      // Bij een rondje gaat de lijn eronder; daar wipt de gans eroverheen.
      const near = Math.max(0, 1 - Math.min(t, 1 - t) / 0.35);
      const hop = vertical ? 0 : icons[0].offsetWidth * 0.55 * near * near * (3 - 2 * near);
      let x = a.x + (b.x - a.x) * t + (vertical ? wave : 0);
      let y = a.y + (b.y - a.y) * t + (vertical ? 0 : wave) - hop;
      if (wrap) {
        const from = t < 0.5 ? a : b;
        x = from.x + (t < 0.5 ? t : t - 1) * 160;
        y = from.y - hop;
      }
      // slope is de helling van de golf; onder elkaar kijkt de gans schuin omlaag.
      const tilt = vertical ? 55 : wrap ? 0 : Math.atan2(b.y - a.y + slope, b.x - a.x) * 180 / Math.PI;
      goose.style.opacity = wrap ? Math.abs(1 - 2 * t) : 1;
      goose.style.translate = `${x}px ${y}px`;
      // de bal helt niet maar rolt: draaihoek = afgelegde weg / straal
      if (ball) goose.firstChild.style.rotate = `${(vertical ? y : x) / (goose.firstChild.offsetWidth * 0.435) * 180 / Math.PI}deg`;
      else goose.style.rotate = `${tilt}deg`;
    };
    scrollTasks.push(() => {
      const box = route.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * 0.8 - box.top) / Math.max(innerHeight * 0.45, box.height * 0.9)));
      route.style.setProperty('--p', p);
      fly(p);
      goose.classList.toggle('is-flying', p > 0.01 && p < 0.99); // bij stap 1 en 4 zit hij stil
      stops.forEach((li, i) => li.classList.toggle('is-reached', p > 0 && p * (stops.length - 1) >= i - 0.02));
    });
  }

  scrollTasks.forEach((fn) => fn());
})();
