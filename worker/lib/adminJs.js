// Klein beetje JavaScript voor het beheer, uitgeleverd op /admin/admin.js (geen inline script, zodat de
// Content-Security-Policy strikt blijft). Alles werkt ook zonder dit bestand.
export default `
(() => {
  const phone = window.matchMedia('(max-width: 899px)');
  const html = document.documentElement;

  // Schermovergang op telefoon: dieper het beheer in schuift van rechts in (push), terug schuift weg (pop).
  const depth = (path) => {
    if (/\\/edit$/.test(path)) return 3;
    if (/^\\/admin\\/(orders|customers|particulier)\\/./.test(path)) return 2;
    return /^\\/admin\\/(customers|analytics|particulier|setup-2fa)/.test(path) ? 1 : 0;
  };
  const from = sessionStorage.getItem('buyt-diepte');
  sessionStorage.setItem('buyt-diepte', depth(location.pathname));
  window.addEventListener('pagereveal', (e) => {
    const step = depth(location.pathname) - Number(from);
    if (e.viewTransition && e.viewTransition.types && from !== null && step) e.viewTransition.types.add(step > 0 ? 'push' : 'pop');
  });

  // De balk bovenaan krijgt de titel zodra de grote titel eronder verdwijnt.
  const h1 = document.querySelector('.main h1');
  if (h1) new IntersectionObserver(([e]) => document.body.classList.toggle('is-scrolled', !e.isIntersecting && e.boundingClientRect.top < 60), { rootMargin: '-52px 0px 0px' }).observe(h1);

  // Laadstreepje: als app is er geen adresbalk die laat zien dat er iets gebeurt. Een tab kleurt meteen bij het tikken.
  const loading = () => html.classList.add('is-loading');
  document.addEventListener('click', (e) => {
    const a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.origin !== location.origin || a.getAttribute('href').startsWith('#')) return;
    const tab = a.closest('.tabbar');
    // Tik op de tab waar je al bent: eerst naar boven, daarna vernieuwen.
    if (tab && a.pathname === location.pathname && !location.search && window.scrollY > 4) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    if (tab) {
      tab.querySelectorAll('[aria-current]').forEach((x) => x.removeAttribute('aria-current'));
      a.setAttribute('aria-current', 'page');
    }
    loading();
  });
  document.addEventListener('submit', (e) => { if (!e.defaultPrevented) loading(); });
  // Nieuwe bestelling: bij Zakelijk/Particulier wisselt de standaardprijs mee, maar alleen als de prijs nog niet met de hand is aangepast.
  document.addEventListener('change', (e) => {
    const r = e.target;
    if (!r.matches || !r.matches('input[name="customer_type"]') || !r.form) return;
    const from = r.value === 'particulier' ? 'biz' : 'priv';
    const to = r.value === 'particulier' ? 'priv' : 'biz';
    r.form.querySelectorAll('input[data-biz-price]').forEach((i) => {
      if (i.value === i.dataset[from + 'Price']) i.value = i.dataset[to + 'Price'];
    });
  });
  window.addEventListener('pageshow', (e) => {
    html.classList.remove('is-loading');
    if (!e.persisted) return;
    sessionStorage.setItem('buyt-diepte', depth(location.pathname));
    // Terug uit het geheugen van de browser: verstuurde formulieren weer vrijgeven.
    document.querySelectorAll('form[data-sent]').forEach((f) => {
      delete f.dataset.sent;
      f.querySelectorAll('[aria-disabled]').forEach((b) => b.removeAttribute('aria-disabled'));
    });
  });

  // Melding: één keer tonen (niet opnieuw na vernieuwen); op telefoon verdwijnt hij vanzelf of met een tik.
  const here = new URL(location.href);
  if (here.searchParams.has('m')) { here.searchParams.delete('m'); history.replaceState(null, '', here); }
  if (phone.matches) document.querySelectorAll('.flash:not(.flash--err)').forEach((f) => {
    const gone = () => f.classList.add('is-gone');
    f.addEventListener('click', gone);
    setTimeout(gone, 5000);
  });

  // Het gekozen tabblad of filter in beeld schuiven.
  document.querySelectorAll('.tabs [aria-current], .filters [aria-current]').forEach((a) => {
    const row = a.parentElement;
    const r = row.getBoundingClientRect();
    const t = a.getBoundingClientRect();
    row.scrollLeft += t.left - r.left - (r.width - t.width) / 2;
  });

  // Aantal dozen met min en plus (alleen telefoon; op de laptop blijft het een gewoon veld).
  if (phone.matches) document.querySelectorAll('input[data-step]').forEach((input) => {
    const box = document.createElement('div');
    box.className = 'step';
    input.replaceWith(box);
    const btn = (d, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.d = d;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => { input.value = Math.min(Number(input.max), Math.max(Number(input.min), (Number(input.value) || 0) + d)); });
      return b;
    };
    box.append(btn(-1, 'Een doos minder'), input, btn(1, 'Een doos meer'));
  });

  // De app na meer dan een minuut weer openen: lijsten vernieuwen, tenzij je iets aan het invullen bent.
  let left = 0;
  let dirty = false;
  document.addEventListener('input', () => { dirty = true; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); return; }
    if (phone.matches && 'fresh' in document.body.dataset && left && Date.now() - left > 60000 && !dirty) location.reload();
  });

  // Authenticatiecode: alleen cijfers, maximaal 6. Ook bij plakken ("123 456" wordt "123456").
  document.querySelectorAll('input[data-otp]').forEach((input) => {
    const clean = () => {
      const v = input.value.replace(/\\D/g, '').slice(0, 6);
      if (v !== input.value) input.value = v;
      // Zesde cijfer: meteen inloggen. Alleen als de rest ook is ingevuld; data-once houdt een tweede verzending (zelfde code) tegen.
      if (v.length === 6 && input.form && input.form.checkValidity()) input.form.requestSubmit();
    };
    input.addEventListener('input', clean);
    input.addEventListener('paste', () => setTimeout(clean, 0));
  });

  // Een formulier maar één keer versturen (voorkomt dubbel klikken op een statusknop).
  document.querySelectorAll('form[data-once]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      if (form.dataset.sent) { e.preventDefault(); return; }
      form.dataset.sent = '1';
      form.querySelectorAll('button[type="submit"]').forEach((b) => { b.setAttribute('aria-disabled', 'true'); });
    });
  });

  // Kalender in huisstijl bij elk datumveld (alleen met muis: de telefoon houdt de eigen, vertrouwde kalender).
  // Het veld blijft een gewoon datumveld (typen werkt, de waarde blijft jjjj-mm-dd); dit is alleen de keuzehulp.
  if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
    const pad = (n) => String(n).padStart(2, '0');
    const iso = (d) => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    const at = (y, m, d) => new Date(Date.UTC(y, m, d, 12));
    const t0 = new Date();
    const today = iso(at(t0.getFullYear(), t0.getMonth(), t0.getDate()));
    const monthName = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const longDay = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const isIso = (s) => typeof s === 'string' && s.length === 10 && s[4] === '-' && s[7] === '-' && !Number.isNaN(Date.parse(s));
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    document.querySelectorAll('input[type="date"]').forEach((input) => {
      const wrap = mk('span', 'cal');
      input.parentNode.insertBefore(wrap, input);
      const min = input.min || (input.hasAttribute('data-future') ? today : ''); // dagen voor de minimumdatum zijn niet te kiezen
      // Het zichtbare veld is gewone tekst (dd-mm-jjjj), zodat elke browser hetzelfde veld en geen eigen kalendericoon toont.
      // Het oorspronkelijke veld wordt verborgen en houdt de waarde jjjj-mm-dd voor het formulier.
      const shown = mk('input', input.className + ' has-cal');
      shown.type = 'text'; shown.id = input.id; shown.setAttribute('inputmode', 'numeric'); shown.setAttribute('autocomplete', 'off'); shown.placeholder = 'dd-mm-jjjj'; shown.maxLength = 10; shown.required = input.required;
      input.removeAttribute('id'); input.removeAttribute('required'); input.removeAttribute('min'); input.type = 'hidden';
      wrap.append(shown, input);
      const putText = (v) => { shown.value = isIso(v) ? v.slice(8) + '-' + v.slice(5, 7) + '-' + v.slice(0, 4) : ''; };
      const parse = (t) => {
        const p = t.trim().split(/[-/. ]+/);
        if (p.length !== 3) return '';
        const d = Number(p[0]); const mo = Number(p[1]); const yy = Number(p[2]) + (p[2].length === 2 ? 2000 : 0);
        if (!(d >= 1 && mo >= 1 && mo <= 12 && yy >= 1000 && yy <= 9999)) return '';
        const dt = at(yy, mo - 1, d);
        return dt.getUTCMonth() === mo - 1 ? iso(dt) : '';
      };
      const sync = () => {
        const t = shown.value.trim(); const v = parse(t); input.value = v;
        shown.setCustomValidity(t && !v ? 'Schrijf de datum als dd-mm-jjjj.' : v && min && v < min ? 'Kies vandaag of een dag later.' : '');
      };
      shown.addEventListener('input', sync);
      shown.addEventListener('blur', () => { if (input.value) putText(input.value); });
      putText(input.value);
      const btn = mk('button', 'cal__btn'); btn.type = 'button'; btn.setAttribute('aria-label', 'Kies in de kalender'); btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
      const panel = mk('div', 'cal__panel'); panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Kalender');
      wrap.append(btn, panel);
      let y; let m;
      const close = (back) => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
      const pick = (v) => { input.value = v; putText(v); sync(); shown.dispatchEvent(new Event('change', { bubbles: true })); close(true); };
      const focusDay = (v) => { const b = panel.querySelector('[data-d="' + v + '"]'); if (b) b.focus(); };
      const go = (n) => { const d = at(y, m + n, 1); y = d.getUTCFullYear(); m = d.getUTCMonth(); render(); };
      function render() {
        panel.textContent = '';
        const head = mk('div', 'cal__head');
        const prev = mk('button', 'cal__nav cal__nav--prev'); prev.type = 'button'; prev.setAttribute('aria-label', 'Vorige maand');
        const next = mk('button', 'cal__nav cal__nav--next'); next.type = 'button'; next.setAttribute('aria-label', 'Volgende maand');
        if (min && iso(at(y, m, 0)) < min) prev.disabled = true; // geen maand die helemaal voorbij is
        prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
        const title = mk('strong', 'cal__title', monthName.format(at(y, m, 1))); title.setAttribute('aria-live', 'polite');
        head.append(prev, title, next);
        const grid = mk('div', 'cal__grid'); grid.setAttribute('role', 'grid');
        ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].forEach((w) => grid.appendChild(mk('span', 'cal__dow', w)));
        const lead = (at(y, m, 1).getUTCDay() + 6) % 7;
        for (let i = 0; i < 42; i += 1) {
          const d = at(y, m, 1 - lead + i); const v = iso(d);
          const b = mk('button', 'cal__day' + (d.getUTCMonth() !== m ? ' is-out' : '') + (v === today ? ' is-today' : '') + (v === input.value ? ' is-sel' : ''), String(d.getUTCDate()));
          b.type = 'button'; b.dataset.d = v; b.setAttribute('aria-label', longDay.format(d)); b.setAttribute('aria-pressed', String(v === input.value));
          if (min && v < min) b.disabled = true; else b.addEventListener('click', () => pick(v));
          grid.appendChild(b);
        }
        const foot = mk('div', 'cal__foot');
        const t = mk('button', 'cal__link', 'Vandaag'); t.type = 'button'; if (min && today < min) t.disabled = true; else t.addEventListener('click', () => pick(today));
        const c = mk('button', 'cal__link', 'Wissen'); c.type = 'button'; c.addEventListener('click', () => pick(''));
        foot.append(t, c);
        panel.append(head, grid, foot);
      }
      const show = () => {
        const base = isIso(input.value) ? input.value : today;
        y = Number(base.slice(0, 4)); m = Number(base.slice(5, 7)) - 1;
        render(); panel.hidden = false; btn.setAttribute('aria-expanded', 'true');
        focusDay(isIso(input.value) ? input.value : today);
      };
      btn.addEventListener('click', () => { if (panel.hidden) show(); else close(true); });
      panel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
        const cur = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.d;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (!cur || !step) return;
        e.preventDefault();
        const n = new Date(Date.parse(cur + 'T12:00:00Z') + step * 86400000); const v = iso(n);
        if (min && v < min) return;
        if (n.getUTCMonth() !== m || n.getUTCFullYear() !== y) { y = n.getUTCFullYear(); m = n.getUTCMonth(); render(); }
        focusDay(v);
      });
      document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !wrap.contains(e.target)) close(false); });
    });

    // Tijdkiezer in dezelfde stijl: tekstveld uu:mm met uren en minuten om uit te kiezen. Verborgen veld houdt uu:mm voor het formulier.
    document.querySelectorAll('input[type="time"]').forEach((input) => {
      const wrap = mk('span', 'cal');
      input.parentNode.insertBefore(wrap, input);
      const shown = mk('input', input.className + ' has-cal');
      shown.type = 'text'; shown.id = input.id; shown.setAttribute('inputmode', 'numeric'); shown.setAttribute('autocomplete', 'off'); shown.placeholder = 'uu:mm'; shown.maxLength = 5; shown.required = input.required;
      input.removeAttribute('id'); input.removeAttribute('required'); input.type = 'hidden';
      wrap.append(shown, input);
      const btn = mk('button', 'cal__btn cal__btn--time'); btn.type = 'button'; btn.setAttribute('aria-label', 'Kies een tijd'); btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
      const panel = mk('div', 'cal__panel cal__panel--time'); panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Tijd kiezen');
      wrap.append(btn, panel);
      const parse = (t) => {
        const s = t.trim(); const p = s.split(/[: .]+/); let h; let mi;
        if (p.length === 2 && p[0] !== '' && p[1] !== '') { h = Number(p[0]); mi = Number(p[1]); }
        else if (p.length === 1 && s.length >= 3 && s.length <= 4) { h = Number(s.slice(0, s.length - 2)); mi = Number(s.slice(-2)); }
        else return '';
        return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 ? pad(h) + ':' + pad(mi) : '';
      };
      const sync = () => { const t = shown.value.trim(); const v = parse(t); input.value = v; shown.setCustomValidity(t && !v ? 'Schrijf de tijd als uu:mm, bijvoorbeeld 09:30.' : ''); };
      const putText = (v) => { shown.value = v || ''; };
      shown.addEventListener('input', sync);
      shown.addEventListener('blur', () => { if (input.value) putText(input.value); });
      putText(input.value);
      const close = (back) => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
      const set = (h, mi, done) => { input.value = pad(h) + ':' + pad(mi); putText(input.value); sync(); shown.dispatchEvent(new Event('change', { bubbles: true })); if (done) close(true); else render(); };
      function render() {
        const cur = input.value || ''; const ch = cur ? Number(cur.slice(0, 2)) : -1; const cm = cur ? Number(cur.slice(3, 5)) : -1;
        panel.textContent = '';
        const cols = mk('div', 'tp');
        const col = (label, items, sel, onPick) => {
          const c = mk('div', 'tp__col'); c.setAttribute('role', 'listbox'); c.setAttribute('aria-label', label);
          items.forEach((n) => {
            const b = mk('button', 'tp__item' + (n === sel ? ' is-sel' : ''), pad(n)); b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(n === sel)); b.dataset.n = String(n);
            b.addEventListener('click', () => onPick(n)); c.appendChild(b);
          });
          const w = mk('div', 'tp__wrap'); w.append(mk('span', 'cal__dow', label), c); return w;
        };
        const hours = Array.from({ length: 24 }, (_, i) => i);
        const mins = Array.from({ length: 12 }, (_, i) => i * 5); if (cm >= 0 && cm % 5) { mins.push(cm); mins.sort((a, b) => a - b); }
        cols.append(col('Uur', hours, ch, (h) => set(h, cm >= 0 ? cm : 0, false)), col('Minuut', mins, cm, (mi) => set(ch >= 0 ? ch : 9, mi, true)));
        const foot = mk('div', 'cal__foot');
        const c = mk('button', 'cal__link', 'Wissen'); c.type = 'button'; c.addEventListener('click', () => { input.value = ''; putText(''); sync(); close(true); });
        foot.appendChild(c);
        panel.append(cols, foot);
        panel.querySelectorAll('.tp__col').forEach((el) => { const s = el.querySelector('.is-sel'); el.scrollTop = s ? s.offsetTop - el.clientHeight / 2 + s.offsetHeight / 2 : 0; });
      }
      btn.addEventListener('click', () => {
        if (!panel.hidden) { close(true); return; }
        render(); panel.hidden = false; btn.setAttribute('aria-expanded', 'true');
        panel.querySelectorAll('.tp__col').forEach((el) => { const s = el.querySelector('.is-sel'); el.scrollTop = s ? s.offsetTop - el.clientHeight / 2 + s.offsetHeight / 2 : 0; });
        const f = panel.querySelector('.is-sel') || panel.querySelector('.tp__item'); if (f) f.focus({ preventScroll: true });
      });
      panel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
        const a = document.activeElement; if (!a || !a.classList.contains('tp__item')) return;
        const list = Array.from(a.parentNode.children); const i = list.indexOf(a);
        if (e.key === 'ArrowDown' && list[i + 1]) { e.preventDefault(); list[i + 1].focus(); }
        else if (e.key === 'ArrowUp' && list[i - 1]) { e.preventDefault(); list[i - 1].focus(); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const cols2 = panel.querySelectorAll('.tp__col'); const other = cols2[e.key === 'ArrowRight' ? 1 : 0]; if (other && other !== a.parentNode) { e.preventDefault(); (other.querySelector('.is-sel') || other.firstChild).focus(); }
        }
      });
      document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !wrap.contains(e.target)) close(false); });
    });

    // Keuzelijst in huisstijl bij elke <select> (alleen met muis; de telefoon houdt de eigen keuzewieltjes). De echte select blijft
    // in het formulier staan (onzichtbaar, met zijn waarde); de lijst wordt bij het openen opgebouwd, dus gekoppelde lijsten kloppen.
    document.querySelectorAll('select:not([multiple])').forEach((select) => {
      const wrap = mk('span', 'dd');
      select.parentNode.insertBefore(wrap, select);
      const btn = mk('button', 'input dd__btn'); btn.type = 'button'; btn.id = select.id; btn.disabled = select.disabled;
      btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
      const label = mk('span', 'dd__label'); btn.appendChild(label);
      const list = mk('ul', 'dd__list'); list.hidden = true; list.setAttribute('role', 'listbox');
      select.removeAttribute('id'); select.classList.add('dd__native'); select.tabIndex = -1; select.setAttribute('aria-hidden', 'true');
      wrap.append(btn, select, list);
      const refresh = () => { const o = select.options[select.selectedIndex]; label.textContent = o ? o.textContent : ''; label.classList.toggle('is-empty', !o || !o.value); };
      const rows = () => Array.from(list.children);
      const mark = (i) => {
        const r = rows(); if (!r.length) return;
        const n = Math.max(0, Math.min(r.length - 1, i));
        r.forEach((x, k) => x.classList.toggle('is-hl', k === n));
        btn.setAttribute('aria-activedescendant', r[n].id); r[n].scrollIntoView({ block: 'nearest' });
      };
      const marked = () => rows().findIndex((x) => x.classList.contains('is-hl'));
      const open = () => {
        list.textContent = '';
        Array.from(select.options).filter((o) => (!o.hidden && !o.disabled) || o.selected).forEach((o, n) => {
          const li = mk('li', 'dd__opt' + (o.selected ? ' is-sel' : ''), o.textContent);
          li.id = (btn.id || 'dd') + '-o' + n; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', String(o.selected)); li._o = o;
          list.appendChild(li);
        });
        list.hidden = false; btn.setAttribute('aria-expanded', 'true');
        mark(Math.max(0, rows().findIndex((x) => x._o.selected)));
      };
      const close = (back) => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); if (back) btn.focus(); };
      const pick = (o) => { if (select.selectedIndex !== o.index) { select.selectedIndex = o.index; select.dispatchEvent(new Event('change', { bubbles: true })); } refresh(); close(true); };
      let typed = ''; let typedAt = 0;
      btn.addEventListener('click', () => { if (list.hidden) open(); else close(false); });
      btn.addEventListener('keydown', (e) => {
        const isOpen = !list.hidden;
        if (e.key === 'Escape' && isOpen) { e.preventDefault(); close(true); return; }
        if (e.key === 'Tab') { if (isOpen) close(false); return; }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(e.key)) {
          e.preventDefault();
          if (!isOpen) { open(); return; }
          if (e.key === 'ArrowDown') mark(marked() + 1);
          else if (e.key === 'ArrowUp') mark(marked() - 1);
          else if (e.key === 'Home') mark(0);
          else if (e.key === 'End') mark(rows().length - 1);
          else { const r = rows()[marked()]; if (r) pick(r._o); }
          return;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { // typen springt naar de eerste optie die zo begint
          if (list.hidden) open();
          const now = Date.now(); typed = (now - typedAt > 700 ? '' : typed) + e.key.toLowerCase(); typedAt = now;
          const hit = rows().findIndex((x) => x.textContent.toLowerCase().startsWith(typed)); if (hit >= 0) mark(hit);
        }
      });
      list.addEventListener('pointerdown', (e) => e.preventDefault()); // de focus blijft op de knop
      list.addEventListener('pointermove', (e) => { const r = e.target.closest ? e.target.closest('.dd__opt') : null; if (r) mark(rows().indexOf(r)); });
      list.addEventListener('click', (e) => { const r = e.target.closest ? e.target.closest('.dd__opt') : null; if (r) pick(r._o); });
      document.addEventListener('pointerdown', (e) => { if (!list.hidden && !wrap.contains(e.target)) close(false); });
      select.addEventListener('change', refresh);
      refresh();
    });
  }

  // Gekoppelde keuzelijst: opties met data-product horen bij één waarde van het veld dat in data-follows staat
  // (bij afboeken: alleen de batches van het gekozen product). Zonder JavaScript staan alle batches in de lijst, met productnaam.
  document.querySelectorAll('select[data-follows]').forEach((dep) => {
    const src = dep.form && dep.form.querySelector('select[name="' + dep.dataset.follows + '"]');
    if (!src) return;
    const apply = () => {
      let drop = false;
      Array.from(dep.options).forEach((o) => { const off = Boolean(o.dataset.product) && o.dataset.product !== src.value; o.hidden = off; o.disabled = off; if (off && o.selected) drop = true; });
      if (drop) dep.selectedIndex = 0;
      dep.dispatchEvent(new Event('change', { bubbles: true }));
    };
    src.addEventListener('change', apply);
    apply();
  });

  // Adres zoeken: bij het typen van straat en huisnummer suggesties van PDOK (via /admin/adres), kiezen vult postcode en plaats in.
  const street = document.getElementById('street');
  if (street) {
    const list = document.createElement('ul');
    list.id = 'street-list'; list.className = 'suggest'; list.setAttribute('role', 'listbox'); list.hidden = true;
    street.parentNode.insertBefore(list, street.nextSibling);
    let timer; let seq = 0; let items = []; let active = -1;
    const close = () => { list.hidden = true; street.setAttribute('aria-expanded', 'false'); active = -1; };
    const mark = (i) => {
      active = i;
      Array.from(list.children).forEach((li, n) => { li.setAttribute('aria-selected', String(n === i)); });
      if (i >= 0) street.setAttribute('aria-activedescendant', 'street-opt-' + i); else street.removeAttribute('aria-activedescendant');
    };
    const pick = (a) => {
      street.value = a.street;
      const pc = document.getElementById('postcode'); const city = document.getElementById('city');
      if (pc) pc.value = a.postcode;
      if (city) city.value = a.city;
      close();
    };
    const show = () => {
      list.textContent = '';
      items.forEach((a, i) => {
        const li = document.createElement('li');
        li.id = 'street-opt-' + i; li.setAttribute('role', 'option'); li.textContent = a.label;
        li.addEventListener('mousedown', (e) => { e.preventDefault(); });
        li.addEventListener('pointerup', (e) => { e.preventDefault(); pick(a); });
        list.appendChild(li);
      });
      list.hidden = !items.length; street.setAttribute('aria-expanded', String(items.length > 0)); mark(-1);
      if (items.length) list.scrollIntoView({ block: 'nearest' }); // op een telefoon niet achter het toetsenbord laten staan
    };
    street.addEventListener('input', () => {
      clearTimeout(timer);
      const q = street.value.trim();
      if (q.length < 3) { items = []; show(); return; }
      timer = setTimeout(async () => {
        const mine = ++seq;
        const city = document.getElementById('city');
        try {
          const res = await fetch('/admin/adres?q=' + encodeURIComponent(q + (city && city.value ? ' ' + city.value : '')), { credentials: 'same-origin' });
          if (!res.ok || mine !== seq) return;
          items = await res.json(); show();
        } catch (_) { /* zonder suggesties typt de beheerder het adres zelf */ }
      }, 250);
    });
    street.addEventListener('keydown', (e) => {
      if (list.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); mark((active + 1) % items.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark((active - 1 + items.length) % items.length); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(items[active]); }
      else if (e.key === 'Escape') close();
    });
    street.addEventListener('blur', () => setTimeout(close, 200));
  }

  // Factuur scannen: een telefoonfoto is al snel 8 MB en de leesdienst neemt er maximaal 5, dus eerst verkleinen en dan meteen versturen.
  document.querySelectorAll('form[data-scan]').forEach((form) => {
    form.classList.add('is-js');
    const busy = form.querySelector('.scan__busy');
    const shrink = async (file) => {
      if (!/^image\\//.test(file.type) || !window.createImageBitmap) return file;
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * k);
        c.height = Math.round(bmp.height * k);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.82));
        return blob ? new File([blob], 'factuur.jpg', { type: 'image/jpeg' }) : file;
      } catch (_) { return file; }
    };
    form.addEventListener('change', async (e) => {
      const input = e.target;
      if (!input.files || !input.files[0]) return;
      form.querySelectorAll('input[type="file"]').forEach((other) => { if (other !== input) other.value = ''; });
      form.classList.add('is-busy');
      busy.hidden = false;
      const small = await shrink(input.files[0]);
      if (small !== input.files[0]) { const dt = new DataTransfer(); dt.items.add(small); input.files = dt.files; }
      form.requestSubmit();
    });
  });

  // Kopieer-knop (bijvoorbeeld voor de gedeelde link) en veld dat zichzelf selecteert
  document.querySelectorAll('input[data-select]').forEach((input) => input.addEventListener('focus', () => input.select()));
  document.querySelectorAll('button[data-copy]').forEach((btn) => btn.addEventListener('click', async () => {
    const field = document.getElementById(btn.dataset.copy);
    if (!field) return;
    field.select();
    try { await navigator.clipboard.writeText(field.value); btn.textContent = 'Gekopieerd'; } catch (_) { document.execCommand('copy'); btn.textContent = 'Gekopieerd'; }
  }));

  // Grafieken: bij aanwijzen (muis), klikken of tikken (telefoon) of toetsenbordfocus op een kolom staat het aantal groot
  // boven de staaf. Tikken naast de grafiek of scrollen sluit het weer.
  const tip = document.createElement('div');
  tip.className = 'charttip';
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  document.body.appendChild(tip);
  let active = null;
  const part = (cls, text) => { const el = document.createElement('div'); el.className = cls; el.textContent = text; return el; };
  const hideTip = () => { tip.hidden = true; if (active) active.classList.remove('is-active'); active = null; };
  const showTip = (col) => {
    if (active && active !== col) active.classList.remove('is-active');
    active = col;
    col.classList.add('is-active');
    tip.textContent = '';
    tip.appendChild(part('charttip__date', col.dataset.d));
    tip.appendChild(part('charttip__value', col.dataset.v));
    if (col.dataset.p) tip.appendChild(part('charttip__prev', 'Vorige periode: ' + col.dataset.p));
    tip.hidden = false;
    const bar = col.querySelector('.chart__bar').getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.min(Math.max(8, bar.left + bar.width / 2 - w / 2), window.innerWidth - w - 8);
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, bar.top - h - 8) + 'px';
  };
  const colOf = (e) => (e.target.closest ? e.target.closest('.chart__col') : null);
  document.addEventListener('pointerover', (e) => { const col = colOf(e); if (col && e.pointerType === 'mouse') showTip(col); });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && colOf(e) && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.chart__col'))) hideTip(); });
  document.addEventListener('click', (e) => { const col = colOf(e); if (col) showTip(col); else hideTip(); });
  document.addEventListener('focusin', (e) => { const col = colOf(e); if (col) showTip(col); });
  document.addEventListener('focusout', (e) => { if (colOf(e)) hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

  // Betaallink van een factuur: kopiëren (met terugval voor oudere browsers) en het deelmenu van de telefoon.
  document.querySelectorAll('[data-share]').forEach((b) => { if (navigator.share) b.hidden = false; });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest ? e.target.closest('[data-copy],[data-share]') : null;
    const box = b && b.closest('.paylink-card');
    if (!box) return;
    const field = box.querySelector('.paylink');
    if (b.hasAttribute('data-share')) { try { await navigator.share({ text: box.dataset.text }); } catch (_) { /* geannuleerd */ } return; }
    const say = (text) => { const t = b.textContent; b.textContent = text; setTimeout(() => { b.textContent = t; }, 2000); };
    try { await navigator.clipboard.writeText(field.value); say('Gekopieerd'); } catch (_) { field.focus(); field.select(); say(document.execCommand('copy') ? 'Gekopieerd' : 'Geselecteerd, kopieer zelf'); }
  });

  // QR-code voor de 2FA-instelpagina
  const qr = document.getElementById('qr');
  if (qr && window.QRCode && qr.dataset.text) new window.QRCode(qr, { text: qr.dataset.text, width: 200, height: 200 });
})();
`;
