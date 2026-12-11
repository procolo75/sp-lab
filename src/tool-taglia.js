// Strumento "Taglia senza supporti": divide un STL/3MF in pezzi che si stampano senza supporti, con i fori per i perni,
// e li mette sui piatti (3MF con i piatti per Anycubic Slicer Next, Bambu Studio e OrcaSlicer; 3MF e STL per gli altri).
// La geometria gira nel motore (src/engine/*, nel worker); qui pannello, vista 3D, selezione e gizmo dei tagli.
(function (root) {
  (root.SPLAB_TOOLS = root.SPLAB_TOOLS || {}).cut = function (V) {
    const { THREE, esc } = V;
    const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('it-IT', { maximumFractionDigits: d });

    // ================= IMPOSTAZIONI =================
    const PRINTERS = [
      ['kobra-s1', 'Anycubic Kobra S1', 250, 250, 250], ['kobra-3', 'Anycubic Kobra 3', 250, 250, 260], ['kobra-2-neo', 'Anycubic Kobra 2 Neo', 220, 220, 250],
      ['bambu-a1', 'Bambu Lab A1', 256, 256, 256], ['bambu-a1-mini', 'Bambu Lab A1 mini', 180, 180, 180], ['bambu-p1s', 'Bambu Lab P1S / X1C', 256, 256, 256],
      ['prusa-mk4', 'Prusa MK4', 250, 210, 220], ['prusa-mini', 'Prusa MINI', 180, 180, 180], ['ender3-v3', 'Creality Ender 3 V3', 220, 220, 250], ['custom', 'Personalizzata', 0, 0, 0],
    ];
    const DEF = { printer: 'kobra-s1', bedW: 250, bedD: 250, bedH: 250, angle: 45, bridge: 5, pinsOn: true, pinDiam: 4, pinLen: 12, pinGap: 0.25, pinPrint: true, pinCount: 0, pref: '150', divide: 'colore' };
    const KEY = 'splab.taglia.v1';
    let S = { ...DEF };
    try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || localStorage.getItem('senzaSupporti.v1') || '{}')); } catch (e) {}
    if (!S.divide) S.divide = S.byObject ? 'parti' : 'colore'; delete S.byObject;
    // modi di dividere che il modello aperto permette: per colore se è a colori, per parti se ha più oggetti o più corpi
    const canDivide = (d) => !model || d === 'geometria' || (d === 'colore' ? !!model.stats.colors : !!(model.stats.objects || model.stats.bodies > 1));
    const divide = () => canDivide(S.divide) ? S.divide : ['colore', 'parti', 'geometria'].find(canDivide);
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
    const overhang = () => ({ angle: S.angle, bridge: S.bridge });
    const procOpts = () => ({ bed: { w: S.bedW, d: S.bedD, h: S.bedH }, overhang: overhang(), pins: { on: S.pinsOn, stampa: S.pinPrint, diam: S.pinDiam, gioco: S.pinGap, lunghezza: S.pinLen, numero: +S.pinCount || 0 }, tolBad: 1, divide: divide() });
    const searchOpts = () => ({ ...overhang(), bedH: S.bedH, maxCuts: 4, piecePenalty: +S.pref, timeLimit: 90, beam: 3, divide: divide() });

    // ================= STATO =================
    let model = null, cuts = [], result = null, selCut = -1, selPiece = -1, view = 'model', explode = 0.25, showPlanes = true;
    let busy = false, searching = false, dirty = false, timer = null, gizmoMode = 'translate', clickMode = false;
    const hist = new V.History(100);
    const snap = () => ({ S: { ...S }, cuts: cuts.map(c => ({ n: [...c.n], d: c.d, seed: c.seed ? [...c.seed] : null })), selCut });
    const remember = (key) => hist.push(snap(), key);
    function restore(s) { S = { ...s.S }; cuts = s.cuts; selCut = Math.min(s.selCut, cuts.length - 1); save(); showSettings(); renderCuts(); render3D(false); changed(0); }

    // ================= PANNELLO =================
    const pane = document.getElementById('cutPane'), ui = V.ui;
    pane.innerHTML = `<div class="tool-file">
        <label class="drop" id="cutDrop"><b>Apri un modello STL o 3MF</b><br>clic qui o trascinalo nella finestra</label>
        <div class="fstats" id="cutStats">Le parti in rosso vorrebbero i supporti: il programma cerca dove tagliare perché ogni pezzo, girato sul lato giusto, si stampi senza.</div>
        <div class="legend"><span><i style="background:#d23a2c"></i>vuole i supporti</span><span><i style="background:#e8b43a"></i>sbalzo piccolo, regge</span></div>
      </div>`;
    pane.querySelector('#cutDrop').addEventListener('click', (e) => { e.preventDefault(); openDialog(); });
    const dz = pane.querySelector('#cutDrop');
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); open(e.dataTransfer.files[0]); });

    const s1 = ui.section('Stampante e sbalzi'), s2 = ui.section('Perni', false), s3 = ui.section('Tagli'), s4 = ui.section('Pezzi e piatti');
    pane.append(s1, s2, s3, s4);
    const R = {};
    const setS = (k, v, rerun = true) => { remember('S:' + k); S[k] = v; save(); showSettings(); if (rerun) changed(); };
    R.printer = ui.select({ label: 'Stampante', wide: true, value: S.printer, options: PRINTERS.map(([k, n, w, d, h]) => [k, n + (w ? ` (${w}×${d}×${h})` : '')]), on: (v) => {
      remember('S:printer'); const p = PRINTERS.find(x => x[0] === v); S.printer = v; if (p && p[2]) { S.bedW = p[2]; S.bedD = p[3]; S.bedH = p[4]; } save(); showSettings(); changed();
    } });
    const bedNum = (k, label) => ui.num({ label, unit: 'mm', min: 50, max: 1000, step: 1, value: S[k], on: (v, soft) => { if (soft) return; remember('S:' + k); S[k] = v; S.printer = 'custom'; save(); showSettings(); changed(); } });
    R.bedW = bedNum('bedW', 'Piatto, larghezza'); R.bedD = bedNum('bedD', 'Piatto, profondità'); R.bedH = bedNum('bedH', 'Altezza massima');
    R.angle = ui.num({ label: 'Sbalzo massimo', unit: '°', min: 20, max: 80, step: 1, value: S.angle, help: 'Pendenza che la stampante regge senza supporti, misurata dalla verticale. Di solito 45°.', on: (v, soft) => !soft && setS('angle', v) });
    R.bridge = ui.num({ label: 'Ponti fino a', unit: 'mm', min: 0, max: 40, step: 0.5, value: S.bridge, help: 'Le zone a sbalzo strette fino a questa misura si stampano a ponte e non contano come errore.', on: (v, soft) => !soft && setS('bridge', v) });
    s1.rows.append(R.printer, R.bedW, R.bedD, R.bedH, R.angle, R.bridge);
    R.pinsOn = ui.bool({ label: 'Perni e incastri', value: S.pinsOn, help: 'Sui tagli: fori per perni esagonali stampati a parte. Tra pezzi di colori (o parti) diversi che si toccano su una faccia piana: un perno attaccato a un pezzo e il foro nell\'altro, per incastrarli e incollarli dritti.', on: (v) => setS('pinsOn', v) });
    R.pinCount = ui.select({ label: 'Quanti perni', value: String(S.pinCount || 0), options: [['0', 'automatico'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], help: 'Per ogni taglio o incastro. Automatico: secondo la grandezza della faccia. Se non ci stanno tutti ne metto quanti ci stanno.', on: (v) => setS('pinCount', +v) });
    R.pinPreset = ui.select({ label: 'Perni da', value: '', options: [['', 'misura mia'], ['3', 'esagono 3 mm'], ['4', 'esagono 4 mm'], ['5', 'esagono 5 mm'], ['6', 'esagono 6 mm']], on: (v) => { if (!v) return; remember('S:pin'); S.pinDiam = +v; save(); showSettings(); changed(); } });
    R.pinDiam = ui.num({ label: 'Larghezza', unit: 'mm', min: 2, max: 12, step: 0.05, value: S.pinDiam, help: 'Perni esagonali: misura tra due facce opposte. Un tondino dello stesso diametro entra lo stesso.', on: (v, soft) => !soft && setS('pinDiam', v) });
    R.pinLen = ui.num({ label: 'Lunghezza', unit: 'mm', min: 4, max: 60, step: 1, value: S.pinLen, help: 'Si accorcia da sola dove il pezzo è sottile.', on: (v, soft) => !soft && setS('pinLen', v) });
    R.pinGap = ui.num({ label: 'Gioco del foro', unit: 'mm', min: 0, max: 1, step: 0.05, value: S.pinGap, on: (v, soft) => !soft && setS('pinGap', v) });
    R.pinPrint = ui.bool({ label: 'Stampa anche i perni', value: S.pinPrint, on: (v) => setS('pinPrint', v) });
    s2.rows.append(R.pinsOn, R.pinCount, R.pinPreset, R.pinDiam, R.pinLen, R.pinGap, R.pinPrint);
    const DIVIDE_HELP = {
      colore: 'Un pezzo per ogni colore, ognuno sul suo piatto. Anche i colori dipinti a pennello, se ogni corpo è di un colore solo.',
      parti: 'Ogni oggetto del file (cappello, sciarpa, corpo…) è un pezzo a sé; se il file ha un oggetto solo, i suoi corpi separati. Dove due oggetti si sovrappongono vince il più piccolo.',
      geometria: 'Conta solo la forma: colori e oggetti ignorati, i tagli servono solo a stampare senza supporti.',
    };
    R.divide = ui.seg({ label: 'Dividi', value: S.divide, options: [['colore', 'per colore'], ['parti', 'per parti'], ['geometria', 'per geometria']], help: DIVIDE_HELP[S.divide], on: (v) => { setS('divide', v); } });
    const divNote = document.createElement('p'); divNote.className = 'note'; divNote.textContent = 'I corpi che si toccano o sono a meno di 0,6 mm (snodi stampati già montati) restano sempre insieme: non li taglio e non li giro.';
    R.pref = ui.select({ label: 'Preferisci', value: S.pref, options: [['400', 'meno pezzi'], ['150', 'via di mezzo'], ['40', 'meno sbalzi']], on: (v) => setS('pref', v, false) });
    const btns = document.createElement('div'); btns.className = 'btnrow';
    btns.innerHTML = '<button class="btn primary" type="button" data-cmd="cutPropose">Proponi i tagli</button><button class="btn" type="button" data-cmd="cutAdd">+ Taglio a mano</button><button class="btn" type="button" data-cmd="cutClick" id="cutClickBtn">✂ Taglio con un clic</button>';
    const cutsBox = document.createElement('div'); cutsBox.id = 'cuts';
    s3.rows.append(R.divide, divNote, R.pref, btns, cutsBox);
    const resBox = document.createElement('div'); resBox.className = 'note'; resBox.textContent = 'Apri un modello per vedere i pezzi.';
    const exBtns = document.createElement('div'); exBtns.className = 'btnrow';
    exBtns.innerHTML = '<button class="btn primary" type="button" data-cmd="export3mf">Esporta 3MF</button>';
    const exHelp = document.createElement('p'); exHelp.className = 'note'; exHelp.textContent = 'Si apre in Anycubic Slicer Next (anche Bambu Studio e OrcaSlicer) con i pezzi già sui piatti. Per altri slicer: File › STL o 3MF, uno per piatto.';
    s4.rows.append(resBox, exBtns, exHelp);
    function showSettings() {
      for (const k of ['bedW', 'bedD', 'bedH', 'angle', 'bridge', 'pinDiam', 'pinLen', 'pinGap']) R[k].set(S[k]);
      R.printer.set(S.printer);
      const dv = divide(); R.divide.set(dv); R.divide.querySelectorAll('.seg button').forEach(b => { b.hidden = !canDivide(b.dataset.v); });
      R.divide.hidden = !model; R.divide.querySelector('.help').textContent = DIVIDE_HELP[dv]; divNote.hidden = !(model && model.stats.groups && model.stats.groups.length); R.pinsOn.set(S.pinsOn); R.pinPrint.set(S.pinPrint); R.pref.set(S.pref);
      R.pinCount.set(String(S.pinCount || 0)); R.pinPreset.set(['3', '4', '5', '6'].includes(String(S.pinDiam)) ? String(S.pinDiam) : '');
      for (const k of ['pinCount', 'pinDiam', 'pinLen', 'pinGap', 'pinPrint', 'pinPreset']) R[k].hidden = !S.pinsOn;
    }
    showSettings();

    // ================= VISTA 3D =================
    const group = new THREE.Group(); group.visible = false; V.scene.add(group);
    const COLORS = ['#6f9fd6', '#e39b54', '#79b779', '#c58ac8', '#d6c05a', '#5fbfbf', '#de7f7f', '#9a8fd8', '#b7a47a', '#8cb7dd', '#e0a6c4', '#a3c96b'];
    // colore di un pezzo: quello del filamento se il 3MF è a colori, se no uno della tavolozza
    const pieceColor = (i) => { const p = result && result.pieces[i]; return p && result.colored ? (p.hex || COLORS[(p.ext - 1) % COLORS.length]) : COLORS[i % COLORS.length]; };
    const BAD = new THREE.Color('#d23a2c'), TOL = new THREE.Color('#e8b43a');
    let pieceObjs = [], planeObjs = [], hover = null;
    function geom(mesh, flags, color, offset) {
      const { pos, tri } = mesh, n = tri.length;
      const p = new Float32Array(n * 3), c = new Float32Array(n * 3), base = new THREE.Color(color);
      const ox = offset ? offset[0] : 0, oy = offset ? offset[1] : 0, oz = offset ? offset[2] : 0;
      for (let i = 0; i < n; i++) {
        const v = tri[i] * 3; p[i * 3] = pos[v] + ox; p[i * 3 + 1] = pos[v + 1] + oy; p[i * 3 + 2] = pos[v + 2] + oz;
        const f = flags ? flags[(i / 3) | 0] : 0, col = f === 2 ? BAD : f === 1 ? TOL : base;
        c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      g.computeVertexNormals(); g.computeBoundingSphere();
      return g;
    }
    const pieceMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, flatShading: true });
    function clearGroup() {
      tc && tc.detach();
      for (const o of [...group.children]) { group.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); } }); }
      pieceObjs = []; planeObjs = []; hover = null;
    }
    const centerOf = (mesh) => { const b = mesh.min ? mesh : boundsOf(mesh); return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2]; };
    function boundsOf(mesh) {
      const p = mesh.pos, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { if (p[i + k] < min[k]) min[k] = p[i + k]; if (p[i + k] > max[k]) max[k] = p[i + k]; }
      return { min, max };
    }
    function label(text, at, h) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
      g.font = '600 54px system-ui, sans-serif'; g.fillStyle = V.cssVar('--muted') || '#5b6662'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 48);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      sp.scale.set(h * 512 / 96, h, 1); sp.position.set(...at); return sp;
    }
    let lastBox = null;
    function render3D(fit) {
      clearGroup();
      if (!model) { lastBox = null; V.grid(null); V.dims(); return; }
      const box = new THREE.Box3();
      if (view === 'model') {
        if (result) {
          result.pieces.forEach((p, i) => {
            const c = centerOf(p.mesh), dir = [c[0] - model.center[0], c[1] - model.center[1], c[2] - model.center[2]];
            const off = dir.map(v => v * explode * 0.8);
            const m = new THREE.Mesh(geom(p.mesh, p.flags, pieceColor(i), off), pieceMat());
            m.userData.piece = i; m.userData.off = off; group.add(m); pieceObjs.push(m);
          });
          const pinMat = new THREE.MeshStandardMaterial({ color: '#3a3f3d', roughness: 0.5 });
          for (const j of result.joints) for (const pin of j.pins) {
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(S.pinDiam / Math.sqrt(3), S.pinDiam / Math.sqrt(3), pin.length, 6), pinMat.clone());
            cyl.position.set(pin.c[0], pin.c[1], pin.c[2]);
            cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(pin.n[0], pin.n[1], pin.n[2]));
            group.add(cyl);
          }
          pinMat.dispose();
        } else { const m = new THREE.Mesh(geom(model.mesh, model.flags, '#b9bdb6'), pieceMat()); group.add(m); pieceObjs.push(m); }
        if (showPlanes) cuts.forEach((c, i) => { const o = planeObj(c, i === selCut); o.userData.cut = i; group.add(o); planeObjs.push(o); });
        box.set(new THREE.Vector3(...model.bmin), new THREE.Vector3(...model.bmax));
        V.grid(box);
        if (tc && selCut >= 0 && planeObjs[selCut] && !searching) { tc.attach(planeObjs[selCut]); setGizmo(); }
        if (fit) V.fit(model.bmin, model.bmax);
      } else if (result) {
        V.grid(null);
        const bed = result.bed, n = result.nPlates;
        for (let p = 0; p < n; p++) {
          const [ox, oy] = plateOrigin(p, n, bed);
          const plate = new THREE.Mesh(new THREE.PlaneGeometry(bed.w, bed.d), new THREE.MeshStandardMaterial({ color: '#8a9490', transparent: true, opacity: 0.28, roughness: 1 }));
          plate.position.set(ox + bed.w / 2, oy + bed.d / 2, -0.05); group.add(plate);
          const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(bed.w, bed.d)), new THREE.LineBasicMaterial({ color: '#5b6662' }));
          edge.position.copy(plate.position); group.add(edge);
          group.add(label(result.colored ? `Piatto ${p + 1} · ${result.plateNames[p].split(' – ')[0].toLowerCase()}` : `Piatto ${p + 1}`, [ox + bed.w / 2, oy + bed.d + bed.d * 0.06, 0], bed.d * 0.07));
          box.expandByPoint(new THREE.Vector3(ox, oy, 0)); box.expandByPoint(new THREE.Vector3(ox + bed.w, oy + bed.d, 0));
        }
        let maxH = 10;
        for (const it of result.items) {
          const [ox, oy] = plateOrigin(it.plate, n, bed);
          const flags = it.pin ? null : result.pieces[it.piece].flags;
          const m = new THREE.Mesh(geom(it.mesh, flags, it.pin ? '#7d8581' : pieceColor(it.piece), [ox, oy, 0]), pieceMat());
          if (!it.pin) { m.userData.piece = it.piece; pieceObjs.push(m); }
          group.add(m);
          maxH = Math.max(maxH, boundsOf(it.mesh).max[2]);
        }
        box.max.z = maxH;
        if (fit) V.fit(box.min.toArray(), box.max.toArray(), [0.2, -1, 1.1]);
      }
      lastBox = box;
      markPiece();
      V.dims(); V.sectionChanged();
    }
    function plateOrigin(i, n, bed) { const v = Math.sqrt(n), r = Math.round(v), cols = v > r ? r + 1 : r; return [(i % cols) * bed.w * 1.2, -Math.floor(i / cols) * bed.d * 1.2]; }
    function planeObj(c, sel) {
      const size = model.diag * 0.8, accent = V.cssVar('--accent') || '#1f5fbf';
      const g = new THREE.Group();
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: sel ? 0.24 : 0.09, side: THREE.DoubleSide, depthWrite: false }));
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(size, size)), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: sel ? 0.95 : 0.45 }));
      pl.userData.cutPlane = true; g.add(pl, edge);
      g.position.copy(new THREE.Vector3(...pivotOf(c))); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...c.n));
      return g;
    }

    // ---- gizmo: frecce per spostare il taglio lungo la sua normale, anelli per inclinarlo
    let tc = null, dragging = false;
    if (THREE.TransformControls && !V.noGL) {
      tc = new THREE.TransformControls(V.camera, V.dom);
      tc.setSpace('local'); tc.setSize(0.9);
      tc.addEventListener('dragging-changed', (e) => {
        V.controls.enabled = !e.value; dragging = e.value;
        if (e.value) remember(null);
        else { renderCuts(); render3D(false); changed(0); }
      });
      tc.addEventListener('objectChange', () => {
        const o = tc.object, c = cuts[selCut]; if (!o || !c) return;
        const n = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion).normalize();
        c.n = n.toArray(); c.d = n.dot(o.position); if (c.seed) c.seed = o.position.toArray();
        updateCard(selCut);
      });
      V.scene.add(tc); tc.visible = false;
    }
    function setGizmo() {
      if (!tc) return;
      tc.setMode(gizmoMode);
      tc.showX = gizmoMode === 'rotate'; tc.showY = gizmoMode === 'rotate'; tc.showZ = gizmoMode === 'translate';
      tc.visible = !!tc.object;
    }

    // ---- selezione con un clic (piano di taglio o pezzo) ed evidenziazione al passaggio
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let down = null;
    function pick(e) {
      const r = V.dom.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, V.camera);
      const hp = ray.intersectObjects(pieceObjs, false)[0];
      const planes = planeObjs.map(g => g.children[0]), hc = ray.intersectObjects(planes, false)[0];
      return { piece: hp, cut: hc && (!hp || hc.distance < hp.distance + 0.5) ? hc : null };
    }
    V.dom.addEventListener('pointerdown', (e) => { if (V.active('cut')) down = [e.clientX, e.clientY]; });
    V.dom.addEventListener('pointerup', (e) => {
      if (!V.active('cut') || !down || dragging) return;
      const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
      if (moved > 4 || !model) return;
      if (clickMode) { clickCut(e); return; }
      const h = pick(e);
      if (h.cut) { const i = planeObjs.indexOf(h.cut.object.parent); if (i >= 0) selectCut(i); return; }
      if (h.piece) { selPiece = h.piece.object.userData.piece ?? -1; markPiece(); return; }
      if (selPiece >= 0 || selCut >= 0) { selPiece = -1; selectCut(-1); markPiece(); }
    });
    let hoverT = 0;
    V.dom.addEventListener('pointermove', (e) => {
      if (!V.active('cut') || dragging || e.buttons) return;
      if (clickMode) { V.dom.style.cursor = 'crosshair'; return; }
      const now = performance.now(); if (now - hoverT < 40) return; hoverT = now;
      const h = pick(e), o = h.cut ? h.cut.object : h.piece ? h.piece.object : null;
      if (o === hover) return;
      setHover(hover, false); hover = o; setHover(o, true);
      V.dom.style.cursor = o ? 'pointer' : '';
    });
    function setHover(o, on) {
      if (!o || !o.material) return;
      if (o.userData.cutPlane) o.material.opacity = on ? 0.3 : (planeObjs[selCut] && planeObjs[selCut].children[0] === o ? 0.24 : 0.09);
      else if (o.material.emissive) o.material.emissive.set(on || o.userData.piece === selPiece ? 0x222a33 : 0x000000);
    }
    function markPiece() {
      for (const o of pieceObjs) if (o.material.emissive) o.material.emissive.set(o.userData.piece === selPiece && selPiece >= 0 ? 0x2a3a55 : 0x000000);
      resBox.querySelectorAll('tr[data-i]').forEach(tr => tr.classList.toggle('sel', +tr.dataset.i === selPiece));
    }
    function selectCut(i) {
      selCut = i;
      cutsBox.querySelectorAll('.cut').forEach(x => x.classList.toggle('sel', +x.dataset.i === i));
      render3D(false); V.refresh();
      const card = cutsBox.querySelector(`.cut[data-i="${i}"]`); if (card) card.scrollIntoView({ block: 'nearest' });
    }

    // ================= CARICAMENTO =================
    function openDialog() { V.meshInput.click(); }
    async function open(file) {
      if (!file) return;
      if (!/\.(stl|3mf)$/i.test(file.name)) { V.setStatus('Serve un file .stl o .3mf', 'err'); return; }
      V.setStatus(`Apro ${file.name}…`, 'busy');
      try {
        const bytes = await V.readBytes(file);
        V.setProgress(0.01);
        const r = await V.call('load', { name: file.name, bytes, overhang: overhang() }, (p) => { if (p.testo) V.setStatus(`Apro ${file.name}: ${p.testo.toLowerCase()}…`, 'busy'); if (p.frac != null) V.setProgress(p.frac); }, [bytes]);
        const b = { min: r.stats.min, max: r.stats.max };
        model = { name: file.name, mesh: r.mesh, flags: r.flags, stats: r.stats, bmin: b.min, bmax: b.max,
          center: [0, 1, 2].map(k => (b.min[k] + b.max[k]) / 2), diag: Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) };
        cuts = []; result = null; selCut = -1; selPiece = -1; hist.clear(); showSettings(); setClickMode(false);
        const s = r.stats, dim = [0, 1, 2].map(k => fmt(s.max[k] - s.min[k], 1)).join(' × ');
        dz.innerHTML = `<b>${esc(file.name)}</b><br>clic per aprirne un altro`;
        pane.querySelector('#cutStats').innerHTML = `<b>${dim}</b> mm · ${fmt(s.volume / 1000, 1)} cm³ · ${s.triangles.toLocaleString('it-IT')} triangoli${s.bodies > 1 ? ` · ${s.bodies} corpi` : ''}<br>`
          + (s.objects ? `${s.objects.length} oggetti: ${s.objects.map(o => esc(o.name || 'senza nome')).join(', ')}<br>` : '')
          + (s.colors ? `A colori: ${s.colors.map(c => `<span class="sw" style="background:${c.hex || '#999'}"></span>${c.ext}`).join(' ')} · ogni pezzo esce di un colore solo, un piatto per colore<br>` : '')
          + (s.painted === 'corpi' ? `Colori dipinti a pennello: ogni corpo ha il suo colore, li divido a corpi interi${s.paintMixed > 0.02 ? ` (qualche faccia di un altro colore, per esempio dove un corpo appoggia sull'altro, prende il colore del suo corpo)` : ''}<br>` : '')
          + (s.painted === true ? `<span class="bad">Colori dipinti a pennello sopra un corpo unico: dividerli per colore non si può fare. Il modello si taglia come un colore solo; per i colori stampalo intero con più filamenti.</span><br>` : '')
          + (s.groups && s.groups.length ? `Snodato: ${s.groups.length === 1 ? `${s.groups[0]} corpi stampati già montati restano un pezzo solo` : `${s.groups.length} gruppi di corpi stampati già montati (${s.groups.join(', ')} corpi) restano interi`}, come nel file<br>` : '')
          + (s.simplified ? `<b>Alleggerito</b> da ${s.triangles.toLocaleString('it-IT')} a ${s.finalTriangles.toLocaleString('it-IT')} triangoli (scarto massimo ${fmt(s.simplified, 2)} mm, in stampa non si vede)<br>` : '')
          + `Sbalzo da sostenere: <b class="${s.badAsIs > 1 ? 'bad' : ''}">${fmt(s.badAsIs / 100, 1)} cm²</b> così com'è, <b class="${s.badBest > 1 ? 'bad' : ''}">${fmt(s.badBest / 100, 1)} cm²</b> girato nel modo migliore`;
        view = 'model'; renderBar();
        render3D(true); renderCuts(); V.refresh();
        V.setInfo(`${esc(file.name)} · ${dim} mm`);
        const light = s.simplified ? ` Alleggerito da ${s.triangles.toLocaleString('it-IT')} a ${s.finalTriangles.toLocaleString('it-IT')} triangoli (scarto massimo ${fmt(s.simplified, 2)} mm).` : '';
        V.setStatus((s.badBest <= 1 ? 'Basta girarlo per stamparlo senza supporti: guarda la vista Piatti.' : 'Modello aperto: in rosso le zone che vogliono i supporti. Prova "Proponi i tagli".') + light, 'ok');
        await runProcess();
      } catch (e) { console.error(e); V.setStatus(e.message || String(e), 'err'); }
    }

    // ================= TAGLI =================
    async function propose() {
      if (!model || busy) return;
      remember(null);
      busy = searching = true; V.refresh(); tc && tc.detach();
      V.setStatus('Cerco i tagli…', 'busy'); V.setProgress(0.01);
      try {
        const r = await V.call('search', { opts: searchOpts() }, (p) => { V.setStatus(`Cerco i tagli… livello ${p.taglio} di ${p.di}, ${p.prove} prove`, 'busy'); if (p.frac != null) V.setProgress(p.frac); });
        cuts = r.cuts; selCut = cuts.length ? 0 : -1;
        const i = r.info;
        busy = searching = false;
        if (!cuts.length) V.setStatus(i.rootBad <= 1 ? (i.groups ? 'Non serve tagliare: le parti snodate si stampano come nel file, le altre basta girarle (vista Piatti).' : 'Non serve tagliare: basta girarlo (vista Piatti).') : 'Non ho trovato tagli che aiutano: prova ad aggiungerne uno a mano.', i.rootBad <= 1 ? 'ok' : 'err');
        else V.setStatus(`${cuts.length} ${cuts.length === 1 ? 'taglio' : 'tagli'} in ${fmt(i.ms / 1000, 1)} s${i.stoppedForTime ? ' (tempo scaduto)' : ''}. Ricalcolo i pezzi…`, 'busy');
        renderCuts(); render3D(false);
        await runProcess();
      } catch (e) { busy = searching = false; V.setStatus(e.message, 'err'); }
      V.refresh();
    }
    function addCut() {
      if (!model) return;
      remember(null);
      cuts.push({ n: [0, 0, 1], d: model.center[2], seed: null }); selCut = cuts.length - 1;
      renderCuts(); render3D(false); changed();
    }
    // taglio con un clic: il programma sceglie il piano più stretto che passa dal punto cliccato
    function setClickMode(on) {
      clickMode = on && !!model;
      const b = pane.querySelector('#cutClickBtn'); if (b) b.classList.toggle('primary', clickMode);
      V.dom.style.cursor = clickMode ? 'crosshair' : '';
      if (clickMode) { if (view !== 'model') { view = 'model'; renderBar(); render3D(false); } tc && tc.detach(); V.setStatus('Clicca sul modello dove vuoi tagliare (alla base del cappello, sul collo…): scelgo io il taglio più stretto lì. Esc per finire.', 'ok'); }
      V.refresh();
    }
    async function clickCut(e) {
      if (busy) return;
      const r = V.dom.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, V.camera);
      const hit = ray.intersectObjects(pieceObjs, false)[0];
      if (!hit || !hit.face) { V.setStatus('Clicca proprio sul modello.', 'err'); return; }
      const off = hit.object.userData.off || [0, 0, 0];
      const p = [hit.point.x - off[0], hit.point.y - off[1], hit.point.z - off[2]], n = [hit.face.normal.x, hit.face.normal.y, hit.face.normal.z];
      busy = true; V.refresh(); V.setStatus('Cerco il taglio più stretto in quel punto…', 'busy'); V.setProgress(0.02);
      try {
        const res = await V.call('cutAt', { p, n }, (q) => { if (q.frac != null) V.setProgress(q.frac); });
        busy = false;
        if (!res.cut) { V.setStatus('Lì non trovo un taglio: prova un punto un po\' più dentro la strozzatura.', 'err'); V.refresh(); return; }
        remember(null);
        cuts.push({ n: res.cut.n, d: res.cut.d, seed: res.cut.seed }); selCut = cuts.length - 1;
        renderCuts(); render3D(false);
        V.setStatus(`Taglio ${cuts.length}: sezione di ${fmt(res.cut.area / 100, 1)} cm². Puoi spostarlo o ruotarlo; clicca altrove per un altro taglio, Esc per finire.`, 'ok');
        await runProcess();
      } catch (err) { busy = false; V.setStatus(err.message, 'err'); }
      V.refresh();
    }
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && clickMode && V.active('cut')) setClickMode(false); });
    function delCut(i = selCut) {
      if (i < 0 || !cuts[i]) return;
      remember(null);
      cuts.splice(i, 1); selCut = Math.min(selCut, cuts.length - 1);
      renderCuts(); render3D(false); changed();
    }
    function rangeAlong(n) {
      const p = model.mesh.pos; let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < p.length; i += 3) { const v = p[i] * n[0] + p[i + 1] * n[1] + p[i + 2] * n[2]; if (v < lo) lo = v; if (v > hi) hi = v; }
      return [lo, hi];
    }
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
    const pivotOf = (c) => c.seed || (() => { const mc = model.center, k = dot(c.n, mc) - c.d; return [mc[0] - k * c.n[0], mc[1] - k * c.n[1], mc[2] - k * c.n[2]]; })();
    function setNormal(c, n) { const pv = pivotOf(c); c.n = norm(n); c.d = dot(c.n, pv); if (c.seed) c.seed = pv; }
    function setOffset(c, d) { const dd = d - c.d; if (c.seed) c.seed = c.seed.map((v, k) => v + dd * c.n[k]); c.d = d; }
    // angoli: rotazione intorno a Z (az) e inclinazione (el), in gradi
    const angles = (n) => ({ az: ((Math.atan2(n[1], n[0]) * 180 / Math.PI) + 360) % 360, el: Math.asin(Math.max(-1, Math.min(1, n[2]))) * 180 / Math.PI });
    const fromAngles = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]; };

    function cardHTML(c, i) {
      const a = angles(c.n), [lo, hi] = rangeAlong(c.n), j = result && result.joints[i];
      const info = j ? (j.warn ? `<div class="warn">${esc(j.warn)}</div>` : `<div class="info">sezione ${fmt(j.area / 100, 1)} cm² · ${j.pins.length ? j.pins.length + (j.pins.length === 1 ? ' perno' : ' perni') : 'senza perni'}</div>`) : '';
      return `<div class="cut${i === selCut ? ' sel' : ''}" data-i="${i}">
        <div class="head"><b data-act="sel">Taglio ${i + 1}</b>
          <label title="Acceso: taglia solo il pezzo su cui è stato messo. Spento: taglia tutti i pezzi che attraversa." style="font-size:12px;color:var(--muted)"><input type="checkbox" data-act="one"${c.seed ? ' checked' : ''}> un pezzo solo</label>
          <button class="btn small" type="button" data-act="del" title="Togli il taglio">✕</button></div>
        <div class="axes">Direzione <button class="btn small" type="button" data-act="ax" data-v="1,0,0">X</button><button class="btn small" type="button" data-act="ax" data-v="0,1,0">Y</button><button class="btn small" type="button" data-act="ax" data-v="0,0,1">Z</button></div>
        <div class="sl"><span>Posizione</span><input type="range" data-act="d" min="${lo.toFixed(2)}" max="${hi.toFixed(2)}" step="0.1" value="${c.d.toFixed(2)}"><input type="number" data-act="dn" step="0.1" value="${c.d.toFixed(1)}"></div>
        <div class="sl"><span>Rotazione</span><input type="range" data-act="az" min="0" max="360" step="1" value="${a.az.toFixed(0)}"><input type="number" data-act="azn" step="1" value="${a.az.toFixed(0)}"></div>
        <div class="sl"><span>Inclinazione</span><input type="range" data-act="el" min="-90" max="90" step="1" value="${a.el.toFixed(0)}"><input type="number" data-act="eln" step="1" value="${a.el.toFixed(0)}"></div>
        ${info}</div>`;
    }
    function renderCuts() {
      if (!model) { cutsBox.innerHTML = ''; return; }
      renderBar();
      cutsBox.innerHTML = cuts.length ? cuts.map(cardHTML).join('') : '<p class="note">Nessun taglio. "Proponi i tagli" li cerca da solo; con "+ Taglio a mano" ne metti uno tu e lo sposti col cursore o con le frecce nella vista.</p>';
    }
    // aggiorna i numeri di una scheda mentre si trascina il gizmo, senza ridisegnarla
    function updateCard(i) {
      const card = cutsBox.querySelector(`.cut[data-i="${i}"]`), c = cuts[i]; if (!card || !c) return;
      const a = angles(c.n), q = (k) => card.querySelector(`[data-act=${k}]`);
      q('d').value = c.d; q('dn').value = c.d.toFixed(1); q('az').value = a.az.toFixed(0); q('azn').value = a.az.toFixed(0); q('el').value = a.el.toFixed(0); q('eln').value = a.el.toFixed(0);
    }
    cutsBox.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]'), card = e.target.closest('.cut'); if (!card) return;
      const i = +card.dataset.i, c = cuts[i];
      if (selCut !== i) selectCut(i);
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'del') delCut(i);
      else if (act === 'ax') { remember(null); setNormal(c, el.dataset.v.split(',').map(Number)); renderCuts(); render3D(false); changed(); }
    });
    cutsBox.addEventListener('input', (e) => {
      const el = e.target, card = el.closest('.cut'); if (!card || !el.dataset.act) return;
      const i = +card.dataset.i, c = cuts[i], act = el.dataset.act, v = parseFloat(String(el.value).replace(',', '.'));
      remember('cut:' + i + ':' + act.slice(0, 2));
      if (act === 'one') { c.seed = el.checked ? pivotOf(c) : null; changed(); return; }
      if (!isFinite(v)) return;
      if (act === 'd' || act === 'dn') { setOffset(c, v); card.querySelector(act === 'd' ? '[data-act=dn]' : '[data-act=d]').value = act === 'd' ? v.toFixed(1) : v; }
      else {
        const a = angles(c.n), az = act.startsWith('az') ? v : a.az, elv = act.startsWith('el') ? v : a.el;
        setNormal(c, fromAngles(az, elv));
        card.querySelector(act.length > 2 ? `[data-act=${act.slice(0, 2)}]` : `[data-act=${act}n]`).value = v;
        const [lo, hi] = rangeAlong(c.n), r = card.querySelector('[data-act=d]'); r.min = lo.toFixed(2); r.max = hi.toFixed(2); r.value = c.d; card.querySelector('[data-act=dn]').value = c.d.toFixed(1);
      }
      render3D(false); changed();
    });

    // ================= CALCOLO =================
    function changed(ms) { if (!model) return; clearTimeout(timer); timer = setTimeout(runProcess, ms ?? 300); }
    async function runProcess() {
      if (!model) return;
      if (busy) { dirty = true; return; }
      busy = true; dirty = false; V.refresh();
      V.setStatus('Calcolo pezzi, perni e piatti…', 'busy');
      try {
        V.setProgress(true);
        result = await V.call('process', { cuts: cuts.map(c => ({ n: c.n, d: c.d, seed: c.seed })), opts: procOpts() }, (p) => { if (p.testo) V.setStatus(p.testo + '…', 'busy'); if (p.frac != null) V.setProgress(p.frac); });
        if (selPiece >= result.pieces.length) selPiece = -1;
        renderResult(); renderCuts(); if (!dragging) render3D(false);
        const bad = result.pieces.reduce((s, p) => s + (p.bodies > 1 ? 0 : p.bad), 0);
        V.setStatus(bad > 1 ? `Restano ${fmt(bad / 100, 1)} cm² di sbalzo da sostenere: aggiungi o sposta un taglio.` : `${result.pieces.length} ${result.pieces.length === 1 ? 'pezzo' : 'pezzi'} su ${result.nPlates} ${result.nPlates === 1 ? 'piatto' : 'piatti'}, tutti senza supporti.`, bad > 1 ? 'err' : 'ok');
        V.setInfo(`${esc(model.name)} · ${result.pieces.length} pezzi · ${result.nPlates} ${result.nPlates === 1 ? 'piatto' : 'piatti'}`);
      } catch (e) { console.error(e); V.setStatus(e.message || String(e), 'err'); }
      busy = false; V.refresh();
      if (dirty) runProcess();
    }
    function renderResult() {
      const r = result;
      const pinsBy = new Map(); for (const j of r.joints) for (const p of j.pins) pinsBy.set(p.length, (pinsBy.get(p.length) || 0) + 1);
      const plateOf = new Map(r.items.filter(it => !it.pin).map(it => [it.piece, it.plate]));
      const rows = r.pieces.map((p, i) => `<tr data-i="${i}"><td><span class="sw" style="background:${pieceColor(i)}"></span>${esc(p.name)}</td><td>${fmt(p.vol / 1000, 1)} cm³</td><td>h ${fmt(p.h, 0)}</td><td class="${p.bad > 1 && p.bodies < 2 ? 'bad' : ''}">${p.bodies > 1 ? 'snodato, come nel file' : p.bad > 1 ? fmt(p.bad, 0) + ' mm² a sbalzo' : 'ok'}</td><td>piatto ${(plateOf.get(i) ?? 0) + 1}</td></tr>`).join('');
      const pins = [...pinsBy].map(([l, n]) => `${n} esagonali ${fmt(S.pinDiam, 2)} × ${fmt(l)} mm`).join(', ');
      const inc = (r.contacts || []).filter(c => c.pins).map(c => `${esc(c.a)} → ${esc(c.b)}: ${c.pins} ${c.pins === 1 ? 'perno' : 'perni'} ${fmt(S.pinDiam, 2)} mm sporgenti ${fmt(c.length, 1)} mm`);
      resBox.className = '';
      resBox.innerHTML = `<table class="pieces">${rows}</table>`
        + (inc.length ? `<p class="note">Incastri (perno attaccato al primo, foro nel secondo): ${inc.join('; ')}.</p>` : '')
        + (pins ? `<p class="note">Perni: ${pins}${S.pinPrint ? ' (stampati sul piatto ' + [...new Set(r.items.filter(it => it.pin).map(it => it.plate + 1))].join(', ') + ')' : ' (da procurare)'}.</p>` : '')
        + (r.warnings.length ? `<ul class="warns">${r.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : '');
      resBox.querySelectorAll('tr[data-i]').forEach(tr => tr.addEventListener('click', () => { selPiece = +tr.dataset.i; markPiece(); }));
      markPiece();
    }

    // ================= EXPORT =================
    const baseName = () => (model ? model.name.replace(/\.[^.]+$/, '') : 'modello') + '_senza-supporti';
    async function exportKind(kind) {
      if (!result) return;
      V.setStatus('Preparo il file…', 'busy');
      try {
        const r = await V.call('export', { kind, title: baseName() });
        for (const [name, data] of r.files) await V.deliver(name, data);
      } catch (e) { V.setStatus(e.message, 'err'); }
    }

    // ================= BARRA DELLA VISTA =================
    function renderBar() {
      if (!V.active('cut')) return;
      V.toolBar.innerHTML = `<span class="vbar"><button class="btn" type="button" data-cmd="cutViewModel">Modello</button><button class="btn" type="button" data-cmd="cutViewPlates">Piatti</button></span>
        <label class="open-wrap" ${view === 'model' && result && result.pieces.length > 1 ? '' : 'hidden'}>Esploso <input type="range" min="0" max="1" step="0.01" value="${explode}" id="cutExplode"></label>
        <span class="vbar"${view === 'model' && cuts.length ? '' : ' hidden'}><button class="btn" type="button" data-cmd="cutMove">Sposta</button><button class="btn" type="button" data-cmd="cutRotate">Ruota</button><button class="btn" type="button" data-cmd="cutPlanes">Piani</button></span>`;
      const ex = V.toolBar.querySelector('#cutExplode'); if (ex) ex.addEventListener('input', () => { explode = +ex.value; render3D(false); });
      V.refresh();
    }

    // ================= COMANDI =================
    const C = SPWB.add, act = () => V.active('cut');
    C('cutPropose', { label: 'Proponi i tagli', key: 'P', enabled: () => act() && !!model && !busy, run: propose });
    C('cutClick', { label: 'Taglio con un clic sul modello', key: 'K', checked: () => clickMode, enabled: () => act() && !!model, run: () => setClickMode(!clickMode) });
    C('cutAdd', { label: 'Aggiungi un taglio a mano', key: 'N', enabled: () => act() && !!model, run: addCut });
    C('cutDelete', { label: 'Elimina il taglio scelto', key: 'Delete', hidden: () => !act(), enabled: () => act() && selCut >= 0, run: () => delCut() });
    C('cutExportPlain', { label: 'Esporta 3MF, uno per piatto (zip)', hidden: () => !act(), enabled: () => act() && !!result && !busy, run: () => exportKind('plain') });
    C('cutViewModel', { label: 'Mostra il modello tagliato', checked: () => view === 'model', enabled: () => act() && !!model, run: () => { view = 'model'; renderBar(); render3D(true); } });
    C('cutViewPlates', { label: 'Mostra i piatti', checked: () => view === 'plates', enabled: () => act() && !!result, run: () => { view = 'plates'; tc && tc.detach(); renderBar(); render3D(true); } });
    C('cutMove', { label: 'Gizmo: sposta il taglio', key: 'W', checked: () => gizmoMode === 'translate', enabled: () => act() && selCut >= 0, run: () => { gizmoMode = 'translate'; setGizmo(); } });
    C('cutRotate', { label: 'Gizmo: inclina il taglio', key: 'E', checked: () => gizmoMode === 'rotate', enabled: () => act() && selCut >= 0, run: () => { gizmoMode = 'rotate'; setGizmo(); } });
    C('cutPlanes', { label: 'Mostra i piani di taglio', checked: () => showPlanes, enabled: () => act() && !!model, run: () => { showPlanes = !showPlanes; render3D(false); } });

    return {
      menu: { label: 'Taglio', items: ['cutPropose', 'cutAdd', 'cutClick', 'cutDelete', '-', 'cutViewModel', 'cutViewPlates', '-', 'cutMove', 'cutRotate', 'cutPlanes'] },
      activate() { group.visible = true; if (tc) tc.visible = !!tc.object; renderBar(); render3D(!model ? false : false); if (!model) V.setStatus('Apri un modello STL o 3MF da tagliare (File › Apri o trascinalo qui).', 'ok'); else if (result) V.setInfo(`${esc(model.name)} · ${result.pieces.length} pezzi · ${result.nPlates} piatti`); document.getElementById('hint').textContent = 'Clic su un piano per sceglierlo · frecce per spostarlo · trascina per ruotare la vista'; },
      deactivate() { group.visible = false; if (tc) { tc.detach(); tc.visible = false; } V.dom.style.cursor = ''; document.getElementById('hint').textContent = 'Trascina per ruotare · rotella per zoom · tasto destro per spostare'; },
      box: () => lastBox,
      fit: () => render3D(true),
      open, openDialog,
      canExport: () => !!result && !busy,
      export3mf: () => exportKind('plates'), exportStl: () => exportKind('stl'),
      canUndo: () => hist.canUndo, canRedo: () => hist.canRedo,
      undo: () => { const s = hist.undo(snap()); if (s) restore(s); }, redo: () => { const s = hist.redo(snap()); if (s) restore(s); },
      get state() { return { model, cuts, result }; },
    };
  };
})(window);
