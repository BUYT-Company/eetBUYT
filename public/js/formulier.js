// Bestelformulier: eigen uitklaplijst voor "Type onderneming" en adressuggesties bij het bezorgadres.
// Beide zijn een uitbreiding: zonder dit script werken de gewone select en de gewone invoervelden gewoon.
(() => {
  const mk = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };

  // 1. Uitklaplijst. De echte select blijft in het formulier staan (waarde, no-JS) maar is verborgen.
  document.querySelectorAll('.zb-form .field select').forEach((select) => {
    const wrap = mk('div', 'csel');
    select.parentNode.insertBefore(wrap, select);
    const btn = mk('button', 'csel__btn'); btn.type = 'button'; btn.id = select.id; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    const label = mk('span', 'csel__label'); btn.appendChild(label);
    const list = mk('ul', 'csel__list'); list.setAttribute('role', 'listbox'); list.tabIndex = -1; list.hidden = true;
    select.removeAttribute('id'); select.hidden = true; select.tabIndex = -1;
    wrap.append(btn, list, select);
    const opts = Array.from(select.options).map((o, i) => {
      const li = mk('li', 'csel__opt', o.textContent); li.setAttribute('role', 'option'); li.id = (btn.id || 'csel') + '-opt-' + i; li.dataset.i = String(i);
      list.appendChild(li); return li;
    });
    let active = -1;
    const sync = () => {
      const i = select.selectedIndex; label.textContent = select.options[i].textContent;
      btn.classList.toggle('is-empty', !select.value);
      opts.forEach((li, n) => li.setAttribute('aria-selected', String(n === i)));
    };
    const mark = (i) => {
      active = Math.max(0, Math.min(opts.length - 1, i));
      opts.forEach((li, n) => li.classList.toggle('is-active', n === active));
      btn.setAttribute('aria-activedescendant', opts[active].id);
      opts[active].scrollIntoView({ block: 'nearest' });
    };
    const close = () => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); };
    const open = () => { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); mark(select.selectedIndex); list.scrollIntoView({ block: 'nearest' }); };
    const pick = (i) => { select.selectedIndex = i; sync(); close(); select.dispatchEvent(new Event('change', { bubbles: true })); };
    btn.addEventListener('click', () => { if (list.hidden) open(); else close(); });
    list.addEventListener('mousedown', (e) => e.preventDefault()); // focus blijft op de knop
    list.addEventListener('click', (e) => { const li = e.target.closest('.csel__opt'); if (li) { pick(Number(li.dataset.i)); btn.focus(); } });
    btn.addEventListener('keydown', (e) => {
      const k = e.key;
      if (list.hidden) { if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); open(); } return; }
      if (k === 'ArrowDown') { e.preventDefault(); mark(active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); mark(active - 1); }
      else if (k === 'Home') { e.preventDefault(); mark(0); }
      else if (k === 'End') { e.preventDefault(); mark(opts.length - 1); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(active); }
      else if (k === 'Escape') { e.preventDefault(); close(); }
      else if (k === 'Tab') close();
    });
    btn.addEventListener('blur', close);
    document.addEventListener('pointerdown', (e) => { if (!list.hidden && !wrap.contains(e.target)) close(); }); // iOS geeft een knop bij een tik geen focus, dus blur alleen is niet genoeg
    sync();
  });

  // 2. Adressuggesties van PDOK via /api/adres: kiezen vult straat, postcode en plaats in.
  const street = document.getElementById('f-straat');
  if (!street) return;
  const field = street.parentNode; field.classList.add('field--sug');
  const list = mk('ul', 'suggest'); list.id = 'f-straat-lijst'; list.setAttribute('role', 'listbox'); list.hidden = true;
  field.appendChild(list);
  street.setAttribute('autocomplete', 'off'); street.setAttribute('role', 'combobox'); street.setAttribute('aria-autocomplete', 'list');
  street.setAttribute('aria-expanded', 'false'); street.setAttribute('aria-controls', list.id); street.setAttribute('autocorrect', 'off'); street.setAttribute('spellcheck', 'false');
  let timer; let seq = 0; let items = []; let active = -1;
  const close = () => { list.hidden = true; street.setAttribute('aria-expanded', 'false'); active = -1; street.removeAttribute('aria-activedescendant'); };
  const mark = (i) => {
    active = i;
    Array.from(list.children).forEach((li, n) => li.setAttribute('aria-selected', String(n === i)));
    if (i >= 0) street.setAttribute('aria-activedescendant', 'f-straat-opt-' + i); else street.removeAttribute('aria-activedescendant');
  };
  const pick = (a) => {
    street.value = a.street;
    const pc = document.getElementById('f-postcode'); const city = document.getElementById('f-plaats');
    if (pc) pc.value = a.postcode;
    if (city) city.value = a.city;
    close();
  };
  const show = () => {
    list.textContent = '';
    items.forEach((a, i) => {
      const li = mk('li', '', a.label); li.id = 'f-straat-opt-' + i; li.setAttribute('role', 'option');
      li.addEventListener('mousedown', (e) => e.preventDefault());
      li.addEventListener('pointerup', (e) => { e.preventDefault(); pick(a); });
      list.appendChild(li);
    });
    list.hidden = !items.length; street.setAttribute('aria-expanded', String(items.length > 0)); mark(-1);
    if (items.length) list.scrollIntoView({ block: 'nearest' }); // niet achter het toetsenbord laten staan
  };
  street.addEventListener('input', () => {
    clearTimeout(timer);
    const q = street.value.trim();
    if (q.length < 3) { items = []; show(); return; }
    timer = setTimeout(async () => {
      const mine = ++seq;
      const city = document.getElementById('f-plaats');
      try {
        const res = await fetch('/api/adres?q=' + encodeURIComponent(q + (city && city.value ? ' ' + city.value : '')));
        if (!res.ok || mine !== seq) return;
        items = await res.json(); show();
      } catch (_) { /* zonder suggesties typt de bezoeker het adres zelf */ }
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
})();
