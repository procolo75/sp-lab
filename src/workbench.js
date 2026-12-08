// Guscio "da app desktop" di SP Lab: registro dei comandi (menu, barra e tastiera usano gli stessi),
// barra dei menu navigabile da tastiera, scorciatoie, annulla/ripeti, finestrelle e righe di controlli.
(function (root) {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const esc = (s) => String(s ?? '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  // ================= COMANDI =================
  // { label, key: 'Mod+Shift+Z' | 'Alt+1' | 'F' | 'Delete', run, enabled(), checked(), inFields }
  const cmds = new Map();
  function add(id, c) { cmds.set(id, Object.assign({ id }, c)); return c; }
  function run(id, ...a) { const c = cmds.get(id); if (!c || (c.enabled && !c.enabled())) return false; c.run(...a); refresh(); return true; }
  const isOn = (id) => { const c = cmds.get(id); return !!(c && (!c.enabled || c.enabled())); };

  function keyLabel(k) {
    if (!k) return '';
    return k.split('+').map(p => ({ Mod: isMac ? '⌘' : 'Ctrl+', Shift: isMac ? '⇧' : 'Maiusc+', Alt: isMac ? '⌥' : 'Alt+', Delete: isMac ? '⌫' : 'Canc', Enter: '↵', Escape: 'Esc', Slash: '?' }[p] ?? p.toUpperCase())).join('');
  }
  function matches(spec, e) {
    const parts = spec.split('+'), key = parts.pop();
    const mod = parts.includes('Mod'), sh = parts.includes('Shift'), alt = parts.includes('Alt');
    if (mod !== (isMac ? e.metaKey : e.ctrlKey) || (isMac && e.ctrlKey) || alt !== e.altKey) return false;
    if (/^\d$/.test(key)) return e.code === 'Digit' + key && sh === e.shiftKey;
    if (key === 'Delete') return e.key === 'Delete' || e.key === 'Backspace';
    if (key === 'Slash') return e.key === '?';
    if (key.length === 1 && !/[a-z]/i.test(key)) return e.key === key;   // [ ] e simili: la tastiera decide se serve Maiusc
    return e.key.toLowerCase() === key.toLowerCase() && sh === e.shiftKey;
  }
  const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !['checkbox', 'radio', 'range', 'button'].includes(el.type));
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (menuOpen() && handleMenuKey(e)) return;
    for (const c of cmds.values()) {
      for (const k of [c.key, ...(c.alt || [])].filter(Boolean)) {
        if (!matches(k, e)) continue;
        const plain = !/Mod|Alt/.test(k);
        // nei campi di testo: niente tasti semplici e Annulla/Ripeti restano quelli del campo
        if (typing(e.target) && (plain || c.inFields === false)) return;
        if (c.enabled && !c.enabled()) return;
        e.preventDefault(); run(c.id); return;
      }
    }
  });

  // ================= BARRA DEI MENU =================
  // menus: [{ label, items: [cmdId | '-' | { label, items }] , visible() }]
  let bar = null, menus = [], openIdx = -1;
  const menuOpen = () => openIdx >= 0;
  function menubar(el, list) {
    bar = el; menus = list;
    el.setAttribute('role', 'menubar');
    renderBar();
    document.addEventListener('pointerdown', (e) => { if (menuOpen() && !e.target.closest('.menubar')) close(); });
    window.addEventListener('blur', () => close());
  }
  function renderBar() {
    const vis = menus.map((m, i) => [m, i]).filter(([m]) => !m.visible || m.visible());
    bar.innerHTML = vis.map(([m, i]) => `<div class="mb-item" data-i="${i}"><button type="button" class="mb-btn" role="menuitem" aria-haspopup="menu" aria-expanded="false">${esc(m.label)}</button></div>`).join('');
    bar.querySelectorAll('.mb-btn').forEach(b => {
      const i = +b.parentElement.dataset.i;
      b.addEventListener('click', () => (openIdx === i ? close() : open(i)));
      b.addEventListener('pointerenter', () => { if (menuOpen() && openIdx !== i) open(i); });
    });
  }
  function itemsOf(m) { return m.items.filter(it => it === '-' || typeof it === 'object' || cmds.has(it)).filter(it => typeof it !== 'string' || it === '-' || !cmds.get(it).hidden || !cmds.get(it).hidden()); }
  function open(i, focusFirst) {
    close();
    const host = bar.querySelector(`.mb-item[data-i="${i}"]`); if (!host) return;
    openIdx = i;
    const btn = host.querySelector('.mb-btn'); btn.setAttribute('aria-expanded', 'true'); btn.classList.add('on');
    const ul = document.createElement('ul'); ul.className = 'mb-list'; ul.setAttribute('role', 'menu');
    let prevSep = true;
    for (const it of itemsOf(menus[i])) {
      if (it === '-') { if (!prevSep) { ul.insertAdjacentHTML('beforeend', '<li class="sep" role="separator"></li>'); prevSep = true; } continue; }
      const c = cmds.get(it); prevSep = false;
      const dis = c.enabled && !c.enabled(), chk = c.checked ? c.checked() : null;
      const li = document.createElement('li'); li.setAttribute('role', 'none');
      li.innerHTML = `<button type="button" role="${chk === null ? 'menuitem' : 'menuitemcheckbox'}"${chk !== null ? ` aria-checked="${!!chk}"` : ''}${dis ? ' disabled' : ''} data-cmd="${esc(it)}"><span class="ck">${chk ? '✓' : ''}</span><span class="lb">${esc(typeof c.label === 'function' ? c.label() : c.label)}</span><kbd>${esc(keyLabel(c.key))}</kbd></button>`;
      li.querySelector('button').addEventListener('click', () => { close(); run(it); });
      ul.appendChild(li);
    }
    if (ul.lastChild && ul.lastChild.classList.contains('sep')) ul.lastChild.remove();
    host.appendChild(ul);
    if (focusFirst) { const f = ul.querySelector('button:not(:disabled)'); f && f.focus(); }
  }
  function close() {
    if (!bar) return;
    bar.querySelectorAll('.mb-list').forEach(x => x.remove());
    bar.querySelectorAll('.mb-btn').forEach(b => { b.setAttribute('aria-expanded', 'false'); b.classList.remove('on'); });
    openIdx = -1;
  }
  function handleMenuKey(e) {
    const ul = bar.querySelector('.mb-list'), items = ul ? [...ul.querySelectorAll('button:not(:disabled)')] : [];
    const at = items.indexOf(document.activeElement), vis = [...bar.querySelectorAll('.mb-item')].map(x => +x.dataset.i), vi = vis.indexOf(openIdx);
    if (e.key === 'Escape') { const b = bar.querySelector(`.mb-item[data-i="${openIdx}"] .mb-btn`); close(); b && b.focus(); }
    else if (e.key === 'ArrowDown') items.length && items[(at + 1) % items.length].focus();
    else if (e.key === 'ArrowUp') items.length && items[(at - 1 + items.length) % items.length].focus();
    else if (e.key === 'ArrowRight') open(vis[(vi + 1) % vis.length], true);
    else if (e.key === 'ArrowLeft') open(vis[(vi - 1 + vis.length) % vis.length], true);
    else if (e.key === 'Tab') close();
    else return false;
    e.preventDefault(); return true;
  }
  // stato dei pulsanti della barra degli strumenti legati ai comandi (data-cmd): attivi, premuti
  function refresh() {
    document.querySelectorAll('[data-cmd]:not(.mb-list [data-cmd])').forEach(b => {
      const c = cmds.get(b.dataset.cmd); if (!c) return;
      b.disabled = !!(c.enabled && !c.enabled());
      if (c.checked) b.setAttribute('aria-pressed', !!c.checked());
      if (c.hidden) b.hidden = !!c.hidden();
      if (!b.title && c.label) b.title = (typeof c.label === 'function' ? c.label() : c.label) + (c.key ? ` (${keyLabel(c.key)})` : '');
    });
    if (bar && !menuOpen()) renderBar();
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b && !b.closest('.mb-list')) { e.preventDefault(); run(b.dataset.cmd); } });

  // ================= ANNULLA / RIPETI =================
  // si salva la situazione PRIMA di ogni modifica; le modifiche di fila sullo stesso controllo (entro 1 s) fanno un passo solo
  class History {
    constructor(limit) { this.limit = limit || 100; this.u = []; this.r = []; this.k = null; this.t = 0; }
    push(snap, key) {
      const now = Date.now();
      if (key && key === this.k && now - this.t < 1000) { this.t = now; return; }
      this.u.push(snap); if (this.u.length > this.limit) this.u.shift();
      this.r = []; this.k = key || null; this.t = now; refreshSoon();
    }
    undo(cur) { if (!this.u.length) return undefined; this.r.push(cur); this.k = null; refreshSoon(); return this.u.pop(); }
    redo(cur) { if (!this.r.length) return undefined; this.u.push(cur); this.k = null; refreshSoon(); return this.r.pop(); }
    clear() { this.u = []; this.r = []; this.k = null; refreshSoon(); }
    get canUndo() { return this.u.length > 0; }
    get canRedo() { return this.r.length > 0; }
  }
  let rq = 0; function refreshSoon() { if (!rq) rq = requestAnimationFrame(() => { rq = 0; refresh(); }); }

  // ================= FINESTRELLE =================
  // ask(titolo, testo html, [[valore, etichetta, primario?]]) → valore scelto (null se chiusa)
  function ask(title, html, buttons) {
    return new Promise((res) => {
      const d = document.createElement('dialog'); d.className = 'fm-dlg wb-dlg';
      d.innerHTML = `<form method="dialog"><strong>${esc(title)}</strong><div class="wb-body">${html}</div><div class="fm-btns">${buttons.map(([v, l, p]) => `<button class="btn${p ? ' primary' : ''}" value="${esc(v)}">${esc(l)}</button>`).join('')}</div></form>`;
      document.body.appendChild(d);
      d.addEventListener('close', () => { res(d.returnValue || null); d.remove(); });
      d.showModal();
    });
  }
  function shortcutsHTML(groups) {
    return groups.map(([title, ids]) => `<h4>${esc(title)}</h4><dl class="wb-keys">${ids.filter(id => cmds.has(id) && cmds.get(id).key).map(id => { const c = cmds.get(id); return `<dt>${esc(typeof c.label === 'function' ? c.label() : c.label)}</dt><dd><kbd>${esc(keyLabel(c.key))}</kbd></dd>`; }).join('')}</dl>`).join('');
  }

  // ================= RIGHE DI CONTROLLI (stesso aspetto dei parametri dei generatori) =================
  let uid = 0;
  const ui = {
    section(title, open) { const d = document.createElement('details'); d.className = 'sec'; d.open = open !== false; d.innerHTML = `<summary>${esc(title)}</summary><div class="rows"></div>`; d.rows = d.querySelector('.rows'); return d; },
    // numero con − e +; on(val, soft) a ogni cambio
    num(o) {
      const id = 'wb' + (++uid), row = document.createElement('div'); row.className = 'row';
      const st = o.step || 1, dec = st < 1 ? (String(st).split('.')[1] || '').length : 0, show = (n) => Number(n).toFixed(dec);
      row.innerHTML = `<label for="${id}">${esc(o.label)}</label><div class="num"><button type="button" class="dec" aria-label="Diminuisci ${esc(o.label)}">−</button><input id="${id}" type="number" inputmode="decimal" min="${o.min}" max="${o.max}" step="${st}" value="${show(o.value)}"><button type="button" class="inc" aria-label="Aumenta ${esc(o.label)}">+</button></div><span class="unit">${esc(o.unit || '')}</span>`;
      const inp = row.querySelector('input');
      const commit = (n, soft) => { if (!isFinite(n)) n = o.value; n = Math.min(o.max, Math.max(o.min, Math.round(n / st) * st)); n = +n.toFixed(4); if (!soft) inp.value = show(n); o.value = n; o.on(n, soft); };
      inp.addEventListener('change', () => commit(parseFloat(String(inp.value).replace(',', '.'))));
      inp.addEventListener('input', () => { const n = parseFloat(inp.value); if (isFinite(n) && n >= o.min && n <= o.max) commit(n, true); });
      row.querySelector('.dec').addEventListener('click', () => commit(o.value - st));
      row.querySelector('.inc').addEventListener('click', () => commit(o.value + st));
      row.set = (n) => { o.value = n; inp.value = show(n); };
      row.input = inp;
      if (o.help) ui.help(row, o.help);
      return row;
    },
    bool(o) {
      const id = 'wb' + (++uid), row = document.createElement('div'); row.className = 'row bool';
      row.innerHTML = `<label for="${id}">${esc(o.label)}</label><input type="checkbox" role="switch" id="${id}"${o.value ? ' checked' : ''}>`;
      const inp = row.querySelector('input'); inp.addEventListener('change', () => o.on(inp.checked));
      row.set = (v) => { inp.checked = !!v; }; row.input = inp;
      if (o.help) ui.help(row, o.help);
      return row;
    },
    select(o) {
      const id = 'wb' + (++uid), row = document.createElement('div'); row.className = 'row ' + (o.wide ? 'sel' : 'pick');
      row.innerHTML = `<label for="${id}">${esc(o.label)}</label><select class="txt" id="${id}">${o.options.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(o.value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      const s = row.querySelector('select'); s.addEventListener('change', () => o.on(s.value));
      row.set = (v) => { s.value = v; }; row.input = s;
      if (o.help) ui.help(row, o.help);
      return row;
    },
    // pulsanti a scelta singola (segmenti)
    seg(o) {
      const row = document.createElement('div'); row.className = 'row seg-row';
      row.innerHTML = `<label>${esc(o.label)}</label><div class="seg" role="radiogroup" aria-label="${esc(o.label)}">${o.options.map(([k, l, t]) => `<button type="button" role="radio" data-v="${esc(k)}"${t ? ` title="${esc(t)}"` : ''}>${esc(l)}</button>`).join('')}</div>`;
      const mark = (v) => row.querySelectorAll('.seg button').forEach(b => { const on = b.dataset.v === String(v); b.setAttribute('aria-checked', on); b.classList.toggle('on', on); });
      row.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { mark(b.dataset.v); o.on(b.dataset.v); }));
      mark(o.value); row.set = mark;
      if (o.help) ui.help(row, o.help);
      return row;
    },
    help(row, text) { const h = document.createElement('p'); h.className = 'help'; h.textContent = text; row.appendChild(h); },
  };

  root.SPWB = { isMac, esc, add, run, isOn, cmds, keyLabel, menubar, close, refresh, History, ask, shortcutsHTML, ui };
})(window);
