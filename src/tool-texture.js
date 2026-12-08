// Strumento "Texture": rilievo sulla superficie di un STL/3MF (maglia, pietra, legno, la tua immagine…), con fondo e sopra
// lisci e un pennello per scegliere dove metterla. Il rilievo è geometria vera, quindi arriva così com'è nello slicer.
// Il calcolo gira nel motore (src/engine/texture.js, nel worker); qui pannello, anteprima e pennello.
(function (root) {
  (root.SPLAB_TOOLS = root.SPLAB_TOOLS || {}).tex = function (V) {
    const { THREE, esc } = V, TX = root.SPTEX;
    const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('it-IT', { maximumFractionDigits: d });

    // ================= IMPOSTAZIONI =================
    const DEF = { pattern: 'maglia', sx: 6, sy: 6, linked: true, depth: 0.8, rot: 0, dir: 'out', map: 'tri', planeAxis: 'y', righe: 0.3,
      protBottom: true, angBottom: 30, margin: 1, protTop: false, angTop: 30, brushMode: 'protect', radius: 6, invert: false, contrast: 1, detail: '1000000' };
    const KEY = 'splab.texture.v1';
    let P = { ...DEF };
    try { Object.assign(P, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
    if (!TX.byId[P.pattern]) P.pattern = DEF.pattern;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
    const opts = () => ({ ...P });

    // ================= STATO =================
    let model = null, img = null, imgName = '', dabs = [], preview = null, busy = false, dirty = false, timer = null;
    let brushOn = false, erasing = false, stroke = false, lastDab = null;
    const hist = new V.History(100);
    const snap = () => ({ P: { ...P }, dabs: dabs.slice() });
    const remember = (key) => hist.push(snap(), key);
    function restore(s) { P = { ...s.P }; dabs = s.dabs; save(); showSettings(); changed(0); }

    // ================= PANNELLO =================
    const pane = document.getElementById('texPane'), ui = V.ui;
    pane.innerHTML = `<div class="tool-file">
        <label class="drop" id="texDrop"><b>Apri un modello STL o 3MF</b><br>clic qui o trascinalo nella finestra</label>
        <div class="fstats" id="texStats">Il motivo diventa rilievo vero sulla superficie: nello slicer arriva già fatto, senza impostazioni speciali.</div>
      </div>`;
    const dz = pane.querySelector('#texDrop');
    dz.addEventListener('click', (e) => { e.preventDefault(); V.meshInput.click(); });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); open(e.dataTransfer.files[0]); });

    const sM = ui.section('Motivo'), sD = ui.section('Dimensione e rilievo'), sP = ui.section('Mappatura', false), sZ = ui.section('Zone lisce'), sB = ui.section('Pennello'), sE = ui.section('Scarica');
    pane.append(sM, sD, sP, sZ, sB, sE);
    const set = (k, v, soft) => { remember('P:' + k); P[k] = v; save(); showSettings(); changed(soft ? 350 : 120); };

    // ---- motivi: miniature
    const sw = document.createElement('div'); sw.className = 'swatches'; sw.setAttribute('role', 'radiogroup'); sw.setAttribute('aria-label', 'Motivo');
    sw.innerHTML = TX.LIST.map(p => `<button type="button" class="swatch" role="radio" data-p="${p.id}" title="${esc(p.label)}"><canvas width="64" height="64"></canvas><span>${esc(p.label)}</span></button>`).join('');
    sw.addEventListener('click', (e) => { const b = e.target.closest('.swatch'); if (!b) return; set('pattern', b.dataset.p); if (b.dataset.p === 'immagine' && !img) imgIn.click(); });
    function drawSwatch(id) {
      const c = sw.querySelector(`[data-p="${id}"] canvas`), g = c.getContext('2d');
      if (id === 'immagine' && !img) { g.fillStyle = '#8a9490'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.font = '600 28px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', 32, 33); return; }
      g.putImageData(new ImageData(TX.swatch(id, 64, img), 64, 64), 0, 0);
    }
    requestAnimationFrame(() => TX.LIST.forEach(p => drawSwatch(p.id)));
    const imgIn = document.createElement('input'); imgIn.type = 'file'; imgIn.accept = 'image/png,image/jpeg,image/webp'; imgIn.hidden = true;
    imgIn.addEventListener('change', () => { const f = imgIn.files && imgIn.files[0]; imgIn.value = ''; if (f) loadImage(f); });
    const imgRow = document.createElement('div'); imgRow.className = 'btnrow';
    imgRow.innerHTML = '<button class="btn" type="button">Scegli immagine…</button><span class="note" style="align-self:center"></span>';
    imgRow.querySelector('button').addEventListener('click', () => imgIn.click());
    const R = {};
    R.invert = ui.bool({ label: 'Inverti (scuro in rilievo)', value: P.invert, on: (v) => set('invert', v) });
    R.contrast = ui.num({ label: 'Contrasto', unit: '×', min: 0.2, max: 4, step: 0.1, value: P.contrast, on: (v, soft) => set('contrast', v, soft) });
    const imgHelp = document.createElement('p'); imgHelp.className = 'note'; imgHelp.textContent = 'PNG, JPG o WebP: i chiari vanno in rilievo, gli scuri in basso. L\'immagine si ripete come una piastrella.';
    sM.rows.append(sw, imgIn, imgRow, R.invert, R.contrast, imgHelp);

    // ---- dimensione e rilievo
    R.sx = ui.num({ label: 'Dimensione del motivo', unit: 'mm', min: 0.5, max: 100, step: 0.5, value: P.sx, help: 'Quanto è grande una ripetizione. Sotto i 2–3 mm il dettaglio si perde con un ugello da 0,4.', on: (v, soft) => set('sx', v, soft) });
    R.linked = ui.bool({ label: 'Proporzioni collegate', value: P.linked, on: (v) => set('linked', v) });
    R.sy = ui.num({ label: 'Altezza del motivo', unit: 'mm', min: 0.5, max: 100, step: 0.5, value: P.sy, on: (v, soft) => set('sy', v, soft) });
    R.depth = ui.num({ label: 'Profondità', unit: 'mm', min: 0.1, max: 6, step: 0.05, value: P.depth, help: 'Quanto sporge il rilievo. Per cominciare 0,5–1 mm; troppo fondo su pareti sottili le buca.', on: (v, soft) => set('depth', v, soft) });
    R.righe = ui.num({ label: 'Spessore delle righe', unit: '%', min: 5, max: 60, step: 1, value: Math.round(P.righe * 100), on: (v, soft) => set('righe', v / 100, soft) });
    R.rot = ui.num({ label: 'Rotazione', unit: '°', min: -180, max: 180, step: 5, value: P.rot, on: (v, soft) => set('rot', v, soft) });
    R.dir = ui.seg({ label: 'Verso', value: P.dir, options: [['out', 'Fuori', 'Il rilievo si aggiunge: il pezzo diventa un po\' più grande'], ['mid', 'A metà', 'Metà fuori e metà dentro'], ['in', 'Dentro', 'Il rilievo si scava: le misure esterne restano quelle']], on: (v) => set('dir', v) });
    sD.rows.append(R.sx, R.linked, R.sy, R.depth, R.righe, R.rot, R.dir);

    // ---- mappatura
    R.map = ui.select({ label: 'Come si avvolge', wide: true, value: P.map, options: [['tri', 'Automatica (da tre lati, va bene quasi sempre)'], ['cyl', 'Cilindrica (vasi, bicchieri, tubi)'], ['sph', 'Sferica (palle, cupole)'], ['plane', 'Proiettata da un lato']], on: (v) => set('map', v) });
    R.planeAxis = ui.select({ label: 'Proiettata da', value: P.planeAxis, options: [['y', 'davanti'], ['x', 'il lato'], ['z', 'sopra']], on: (v) => set('planeAxis', v) });
    const mapNote = document.createElement('p'); mapNote.className = 'note';
    sP.rows.append(R.map, R.planeAxis, mapNote);

    // ---- zone lisce
    R.protBottom = ui.bool({ label: 'Fondo liscio', value: P.protBottom, help: 'Le facce rivolte in giù restano lisce: il pezzo appoggia bene sul piatto e gli sbalzi non si riempiono di rilievo.', on: (v) => set('protBottom', v) });
    R.angBottom = ui.num({ label: 'fino a', unit: '° da sotto', min: 1, max: 89, step: 1, value: P.angBottom, on: (v, soft) => set('angBottom', v, soft) });
    R.margin = ui.num({ label: 'fascia liscia sopra il piatto', unit: 'mm', min: 0, max: 20, step: 0.2, value: P.margin, on: (v, soft) => set('margin', v, soft) });
    R.protTop = ui.bool({ label: 'Sopra liscio', value: P.protTop, help: 'Le facce rivolte in su restano lisce (coperchi, piani d\'appoggio).', on: (v) => set('protTop', v) });
    R.angTop = ui.num({ label: 'fino a', unit: '° da sopra', min: 1, max: 89, step: 1, value: P.angTop, on: (v, soft) => set('angTop', v, soft) });
    sZ.rows.append(R.protBottom, R.angBottom, R.margin, R.protTop, R.angTop);

    // ---- pennello
    const bb = document.createElement('div'); bb.className = 'btnrow';
    bb.innerHTML = '<button class="btn" type="button" data-cmd="texBrush">Dipingi sul modello</button><button class="btn" type="button" data-cmd="texClear">Cancella tutto</button>';
    R.brushMode = ui.seg({ label: 'Il pennello', value: P.brushMode, options: [['protect', 'Lascia liscio', 'Dove dipingi la superficie resta liscia (occhi, scritte, incastri)'], ['apply', 'Mette la texture', 'La texture va solo dove dipingi']], on: (v) => set('brushMode', v) });
    R.radius = ui.num({ label: 'Raggio', unit: 'mm', min: 0.5, max: 60, step: 0.5, value: P.radius, on: (v) => { P.radius = v; save(); updateCursor(); } });
    const bNote = document.createElement('p'); bNote.className = 'note';
    bNote.textContent = 'Col pennello acceso trascina sul modello per dipingere, fuori dal modello per girare la vista. Tieni premuto Alt (⌥) per cancellare; [ e ] cambiano il raggio.';
    sB.rows.append(bb, R.brushMode, R.radius, bNote);

    // ---- scarica
    R.detail = ui.select({ label: 'Dettaglio del file', value: P.detail, options: [['500000', 'leggero (500 mila triangoli)'], ['1000000', 'normale (1 milione)'], ['2000000', 'alto (2 milioni)']], on: (v) => { P.detail = v; save(); } });
    const eb = document.createElement('div'); eb.className = 'btnrow';
    eb.innerHTML = '<button class="btn primary" type="button" data-cmd="export3mf">Scarica 3MF</button><button class="btn" type="button" data-cmd="exportStl">Scarica STL</button>';
    const eNote = document.createElement('p'); eNote.className = 'note'; eNote.textContent = 'L\'anteprima usa una maglia più leggera: il file si ricalcola con tutto il dettaglio.';
    sE.rows.append(R.detail, eb, eNote);

    function showSettings() {
      for (const k of ['sx', 'sy', 'depth', 'rot', 'angBottom', 'margin', 'angTop', 'radius', 'contrast']) R[k].set(P[k]);
      R.righe.set(Math.round(P.righe * 100));
      for (const k of ['linked', 'protBottom', 'protTop', 'invert']) R[k].set(P[k]);
      R.dir.set(P.dir); R.map.set(P.map); R.planeAxis.set(P.planeAxis); R.brushMode.set(P.brushMode); R.detail.set(P.detail);
      const pat = TX.byId[P.pattern];
      sw.querySelectorAll('.swatch').forEach(b => { const on = b.dataset.p === P.pattern; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      const isImg = P.pattern === 'immagine';
      imgRow.hidden = R.invert.hidden = R.contrast.hidden = imgHelp.hidden = !isImg;
      imgRow.querySelector('.note').textContent = imgName || 'nessuna immagine';
      R.sy.hidden = P.linked || pat.kind === '3d'; R.linked.hidden = pat.kind === '3d';
      R.righe.hidden = !pat.righe;
      R.angBottom.hidden = R.margin.hidden = !P.protBottom; R.angTop.hidden = !P.protTop;
      R.map.hidden = pat.kind === '3d'; R.planeAxis.hidden = pat.kind === '3d' || P.map !== 'plane';
      mapNote.textContent = pat.kind === '3d' ? 'Questo motivo si adatta da solo alla forma: niente cuciture.' : P.map === 'cyl' ? 'Il motivo gira intorno all\'asse verticale con un numero intero di ripetizioni: nessuna cucitura.' : P.map === 'tri' ? 'Ogni faccia prende il motivo dal lato verso cui guarda; sugli spigoli a 45° i motivi si fondono.' : '';
      V.refresh();
    }
    showSettings();

    // ================= IMMAGINE =================
    async function loadImage(f) {
      try {
        const url = URL.createObjectURL(f), im = new Image();
        await new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error('Immagine non leggibile')); im.src = url; });
        const k = Math.min(1, 512 / Math.max(im.width, im.height)), w = Math.max(2, Math.round(im.width * k)), h = Math.max(2, Math.round(im.height * k));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h); URL.revokeObjectURL(url);
        const d = g.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) data[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
        img = { w, h, data }; imgName = f.name;
        await V.call('texImage', { img });
        drawSwatch('immagine');
        // proporzioni dell'immagine: l'altezza segue la larghezza
        remember(null); P.pattern = 'immagine'; P.sy = +(P.sx * h / w).toFixed(1); if (Math.abs(h / w - 1) > 0.02) P.linked = false; save(); showSettings(); changed(0);
      } catch (e) { V.setStatus(e.message || String(e), 'err'); }
    }

    // ================= VISTA 3D =================
    const group = new THREE.Group(); group.visible = false; V.scene.add(group);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
    let mesh = null, colors = null, box = null;
    const cursor = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    cursor.renderOrder = 999; cursor.visible = false; group.add(cursor);
    const cursorIn = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12, depthTest: false, side: THREE.DoubleSide }));
    cursorIn.renderOrder = 998; cursor.add(cursorIn);
    function updateCursor() { cursor.scale.setScalar(P.radius); cursor.material.color.set(erasing ? '#ffcf5a' : '#ffffff'); }
    updateCursor();
    function tint() {
      if (!preview || !colors) return;
      const base = new THREE.Color(V.cssVar('--model-1') || '#d7dad3'), acc = new THREE.Color(V.cssVar('--accent') || '#1f5fbf'), w = preview.w;
      const k = brushOn ? 0.6 : 0.35;
      for (let i = 0; i < w.length; i++) { const t = (1 - w[i]) * k; colors[i * 3] = base.r + (acc.r - base.r) * t; colors[i * 3 + 1] = base.g + (acc.g - base.g) * t; colors[i * 3 + 2] = base.b + (acc.b - base.b) * t; }
      mesh.geometry.attributes.color.needsUpdate = true;
    }
    function showMesh(pos, tri) {
      if (mesh) { group.remove(mesh); mesh.geometry.dispose(); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(tri, 1));
      colors = new Float32Array(pos.length); g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
      mesh = new THREE.Mesh(g, mat); group.add(mesh);
      box = g.boundingBox.clone();
      const base = new THREE.Color(V.cssVar('--model-1') || '#d7dad3'); for (let i = 0; i < colors.length; i += 3) { colors[i] = base.r; colors[i + 1] = base.g; colors[i + 2] = base.b; }
      tint();
      V.grid(box); V.dims(); V.sectionChanged();
    }

    // ---- pennello: tocchi sulla superficie (raggio in mm), in ordine; Alt cancella
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    function hit(e) {
      if (!mesh) return null;
      const r = V.dom.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, V.camera);
      return ray.intersectObject(mesh, false)[0] || null;
    }
    function placeCursor(h) {
      cursor.visible = !!h && brushOn;
      if (!h) return;
      const n = h.face.normal.clone().transformDirection(mesh.matrixWorld);
      cursor.position.copy(h.point).addScaledVector(n, 0.05); cursor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    }
    // tratto continuo anche con pochi eventi del mouse: tocchi intermedi ogni 0,3 raggi (solo per salti brevi)
    function addDab(p) {
      const r = P.radius;
      if (lastDab) {
        const d = lastDab.distanceTo(p);
        if (d < r * 0.3) return;
        if (d < r * 6) { const n = Math.floor(d / (r * 0.3)); const a = lastDab.clone(); for (let k = 1; k < n; k++) dab(a.clone().lerp(p, k / n), r); }
      }
      dab(p, r); lastDab = p.clone(); tint();
    }
    function dab(p, r) {
      dabs.push(p.x, p.y, p.z, r, erasing ? 0 : 1);
      // colore subito, senza aspettare il calcolo
      if (preview) {
        const pos = mesh.geometry.attributes.position.array, w = preview.w, apply = P.brushMode === 'apply';
        for (let i = 0; i < w.length; i++) {
          const d = Math.hypot(pos[i * 3] - p.x, pos[i * 3 + 1] - p.y, pos[i * 3 + 2] - p.z); if (d >= r) continue;
          const f = 1 - V.THREE.MathUtils.smoothstep(d, r * 0.6, r);
          const paintTo = erasing ? 0 : 1, target = apply ? paintTo : 1 - paintTo;
          w[i] = w[i] + (target - w[i]) * f;
        }
      }
    }
    let hoverT = 0;
    V.dom.addEventListener('pointerdown', (e) => {
      if (!V.active('tex') || !brushOn || e.button !== 0) return;
      const h = hit(e); if (!h) return;                 // fuori dal modello: si gira la vista
      V.controls.enabled = false; stroke = true; lastDab = null; erasing = e.altKey; updateCursor();
      remember(null); addDab(h.point);
      V.dom.setPointerCapture && V.dom.setPointerCapture(e.pointerId);
    }, { capture: true });
    V.dom.addEventListener('pointermove', (e) => {
      if (!V.active('tex') || !brushOn) return;
      const now = performance.now(); if (!stroke && now - hoverT < 30) return; hoverT = now;
      const h = hit(e); placeCursor(h);
      if (stroke && h) { erasing = e.altKey; updateCursor(); addDab(h.point); }
    });
    const endStroke = () => { if (!stroke) return; stroke = false; V.controls.enabled = true; changed(0); };
    V.dom.addEventListener('pointerup', endStroke);
    V.dom.addEventListener('pointercancel', endStroke);
    V.dom.addEventListener('pointerleave', () => { cursor.visible = false; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Alt' && brushOn) { erasing = true; updateCursor(); } });
    document.addEventListener('keyup', (e) => { if (e.key === 'Alt') { erasing = false; updateCursor(); } });
    function setBrush(on) {
      brushOn = on; document.getElementById('view').classList.toggle('painting', on && V.active('tex'));
      if (!on) cursor.visible = false;
      tint(); V.refresh();
      if (on) V.setStatus(P.brushMode === 'protect' ? 'Pennello: dipingi dove la superficie deve restare liscia (Alt cancella).' : 'Pennello: dipingi dove vuoi la texture (Alt cancella).', 'ok');
    }

    // ================= CARICAMENTO =================
    async function open(file) {
      if (!file) return;
      if (!/\.(stl|3mf)$/i.test(file.name)) { V.setStatus('Serve un file .stl o .3mf', 'err'); return; }
      V.setStatus(`Apro ${file.name}…`, 'busy');
      try {
        const bytes = await V.readBytes(file);
        const r = await V.call('texLoad', { name: file.name, bytes }, null, [bytes]);
        if (img) await V.call('texImage', { img });
        const s = r.stats, dim = [0, 1, 2].map(k => fmt(s.max[k] - s.min[k], 1)).join(' × ');
        model = { name: file.name, stats: s, min: s.min, max: s.max };
        dabs = []; hist.clear(); preview = null;
        dz.innerHTML = `<b>${esc(file.name)}</b><br>clic per aprirne un altro`;
        pane.querySelector('#texStats').innerHTML = `<b>${dim}</b> mm · ${fmt(s.volume / 1000, 1)} cm³ · superficie ${fmt(s.area / 100, 0)} cm² · ${s.triangles.toLocaleString('it-IT')} triangoli`
          + (s.simplified ? `<br>Alleggerito a ${s.finalTriangles.toLocaleString('it-IT')} triangoli` : '');
        showMesh(r.mesh.pos, r.mesh.tri);
        V.fit(s.min, s.max);
        V.setInfo(`${esc(file.name)} · ${dim} mm`);
        await runPreview();
      } catch (e) { console.error(e); V.setStatus(e.message || String(e), 'err'); }
    }

    // ================= CALCOLO =================
    function changed(ms) { if (!model) return; clearTimeout(timer); timer = setTimeout(runPreview, ms ?? 250); }
    async function runPreview() {
      if (!model) return;
      if (P.pattern === 'immagine' && !img) { V.setStatus('Scegli un\'immagine per il rilievo (Motivo › Scegli immagine…)', 'err'); return; }
      if (busy) { dirty = true; return; }
      busy = true; dirty = false; V.refresh();
      V.setStatus('Calcolo il rilievo…', 'busy');
      try {
        const t0 = performance.now();
        const r = await V.call('texPreview', { opts: opts(), dabs: dabs.length ? new Float32Array(dabs) : null, cap: 250000 });
        preview = { w: r.w, L: r.L, wanted: r.wanted, triangles: r.triangles };
        if (!stroke) showMesh(r.pos, r.tri);
        const coarse = r.L > r.wanted * 1.05;
        V.setStatus(`Anteprima: ${r.triangles.toLocaleString('it-IT')} triangoli in ${fmt((performance.now() - t0) / 1000, 1)} s${coarse ? ' (più leggera del file: il dettaglio fine si vede nel file scaricato)' : ''}`, 'ok');
        V.setInfo(`${esc(model.name)} · ${TX.byId[P.pattern].label} ${fmt(P.sx, 1)} mm · rilievo ${fmt(P.depth, 2)} mm`);
      } catch (e) { console.error(e); V.setStatus(e.message || String(e), 'err'); }
      busy = false; V.refresh();
      if (dirty) runPreview();
    }

    // ================= EXPORT =================
    const baseName = () => (model ? model.name.replace(/\.[^.]+$/, '') : 'modello') + '_texture-' + P.pattern;
    async function exportKind(kind) {
      if (!model) return;
      if (P.pattern === 'immagine' && !img) { V.setStatus('Scegli prima un\'immagine', 'err'); return; }
      V.setStatus('Calcolo il file con tutto il dettaglio…', 'busy'); busy = true; V.refresh();
      try {
        const r = await V.call('texExport', { opts: opts(), dabs: dabs.length ? new Float32Array(dabs) : null, kind, title: baseName(), cap: +P.detail });
        for (const [name, data] of r.files) await V.deliver(name, data);
        const notes = [];
        if (r.L > r.wanted * 1.05) notes.push(`dettaglio ridotto per stare in ${(+P.detail).toLocaleString('it-IT')} triangoli: lati di ${fmt(r.L, 2)} mm invece di ${fmt(r.wanted, 2)}; prova "alto" o un motivo più grande`);
        if (!r.ok) notes.push('la superficie si tocca da sola in qualche punto (rilievo molto fondo in zone strette): gli slicer di solito la stampano lo stesso');
        if (notes.length) V.setStatus('File pronto, ma ' + notes.join('; '), 'err');
      } catch (e) { V.setStatus(e.message || String(e), 'err'); }
      busy = false; V.refresh();
    }

    // ================= COMANDI =================
    const C = SPWB.add, act = () => V.active('tex');
    C('texBrush', { label: 'Pennello', key: 'B', checked: () => brushOn, enabled: () => act() && !!model, run: () => setBrush(!brushOn) });
    C('texBrushSmaller', { label: 'Pennello più piccolo', key: '[', enabled: () => act(), run: () => { P.radius = Math.max(0.5, +(P.radius / 1.25).toFixed(1)); R.radius.set(P.radius); save(); updateCursor(); } });
    C('texBrushBigger', { label: 'Pennello più grande', key: ']', enabled: () => act(), run: () => { P.radius = Math.min(60, +(P.radius * 1.25).toFixed(1)); R.radius.set(P.radius); save(); updateCursor(); } });
    C('texClear', { label: 'Cancella le zone dipinte', enabled: () => act() && dabs.length > 0, run: () => { remember(null); dabs = []; changed(0); } });
    C('texImage', { label: 'Usa un\'immagine come rilievo…', enabled: act, run: () => imgIn.click() });

    return {
      menu: { label: 'Texture', items: ['texBrush', 'texBrushSmaller', 'texBrushBigger', 'texClear', '-', 'texImage'] },
      activate() {
        group.visible = true; setBrush(brushOn && !!model);
        if (box) { V.grid(box); }
        if (!model) V.setStatus('Apri un modello STL o 3MF a cui dare la texture (File › Apri o trascinalo qui).', 'ok');
        else V.setInfo(`${esc(model.name)} · ${TX.byId[P.pattern].label}`);
        document.getElementById('hint').textContent = 'B accende il pennello · Alt cancella · trascina fuori dal modello per ruotare';
      },
      deactivate() { group.visible = false; cursor.visible = false; document.getElementById('view').classList.remove('painting'); V.controls.enabled = true; document.getElementById('hint').textContent = 'Trascina per ruotare · rotella per zoom · tasto destro per spostare'; },
      box: () => box,
      fit: () => { if (box) V.fit(box.min.toArray(), box.max.toArray()); },
      open, openDialog: () => V.meshInput.click(),
      canExport: () => !!model && !busy,
      export3mf: () => exportKind('3mf'), exportStl: () => exportKind('stl'),
      canUndo: () => hist.canUndo, canRedo: () => hist.canRedo,
      undo: () => { const s = hist.undo(snap()); if (s) restore(s); }, redo: () => { const s = hist.redo(snap()); if (s) restore(s); },
      get state() { return { model, P, dabs, preview }; },
    };
  };
})(window);
