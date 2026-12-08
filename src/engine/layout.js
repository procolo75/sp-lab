// Orienta i pezzi per la stampa e li distribuisce sui piatti (scaffali, primo piatto in cui ci sta).
(function (root) {
  const SS = root.SS;
  const { basis, mulRR, rotZ, transformMesh, meshBounds } = SS;

  // rotazione che porta "u" verso l'alto, poi la rotazione attorno a z con l'ingombro più piccolo (meglio se entra nel piatto)
  function orientForPrint(mesh, u, bed) {
    const R0 = basis(u);
    const m0 = transformMesh(mesh, R0);
    let best = null;
    for (let a = 0; a < 90; a += 3) {
      const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const p = m0.pos;
      for (let i = 0; i < p.length; i += 3) { const x = c * p[i] - s * p[i + 1], y = s * p[i] + c * p[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      let w = x1 - x0, d = y1 - y0, rot = a;
      if (w < d) { const t = w; w = d; d = t; rot = a + 90; }   // lato lungo su x
      const fits = (w <= bed.w - 2 * bed.margin && d <= bed.d - 2 * bed.margin) || (d <= bed.w - 2 * bed.margin && w <= bed.d - 2 * bed.margin);
      const score = (fits ? 0 : 1e9) + w * d;
      if (!best || score < best.score) best = { score, rot, fits };
    }
    const R = mulRR(rotZ(best.rot), R0);
    const pm = transformMesh(mesh, R), b = meshBounds(pm);
    // mesh di stampa: angolo dell'ingombro in (0,0), fondo a z = 0
    const t = [-b.min[0], -b.min[1], -b.min[2]];
    const out = transformMesh(mesh, R, t);
    return { mesh: out, R, t, w: b.max[0] - b.min[0], d: b.max[1] - b.min[1], h: b.max[2] - b.min[2], fits: best.fits };
  }

  // impacchetta i rettangoli (w × d) in piatti bed.w × bed.d; ritorna per ogni elemento piatto e posizione
  function pack(items, bed) {
    const m = bed.margin, g = bed.gap, W = bed.w - 2 * m, D = bed.d - 2 * m;
    const order = items.map((it, i) => i).sort((a, b) => (items[b].d - items[a].d) || (items[b].w - items[a].w));
    const plates = [];
    const tryPlace = (pl, w, d) => {
      for (const sh of pl.shelves) if (d <= sh.h + 1e-6 && sh.x + w <= W + 1e-6) { const pos = [sh.x, sh.y]; sh.x += w + g; return pos; }
      if (pl.usedY + d <= D + 1e-6 && w <= W + 1e-6) { const sh = { y: pl.usedY, h: d, x: w + g }; pl.shelves.push(sh); pl.usedY += d + g; return [0, sh.y]; }
      return null;
    };
    for (const i of order) {
      const it = items[i];
      let placed = false;
      for (const [w, d, turned] of [[it.w, it.d, false], [it.d, it.w, true]]) {
        for (let p = 0; p < plates.length && !placed; p++) {
          const pos = tryPlace(plates[p], w, d);
          if (pos) { Object.assign(it, { plate: p, x: pos[0], y: pos[1], turned }); placed = true; }
        }
        if (placed) break;
      }
      if (!placed) {
        const pl = { shelves: [], usedY: 0 }; plates.push(pl);
        let pos = tryPlace(pl, it.w, it.d), turned = false;
        if (!pos) { pos = tryPlace(pl, it.d, it.w); turned = !!pos; }
        if (!pos) { pos = [0, 0]; it.oversize = true; pl.usedY = D + 1; }   // più grande del piatto: da solo
        Object.assign(it, { plate: plates.length - 1, x: pos[0], y: pos[1], turned });
      }
    }
    // centra il contenuto di ogni piatto
    for (let p = 0; p < plates.length; p++) {
      const its = items.filter(it => it.plate === p);
      let x1 = 0, y1 = 0;
      for (const it of its) { const [w, d] = it.turned ? [it.d, it.w] : [it.w, it.d]; x1 = Math.max(x1, it.x + w); y1 = Math.max(y1, it.y + d); }
      const ox = m + Math.max(0, (W - x1) / 2), oy = m + Math.max(0, (D - y1) / 2);
      for (const it of its) { it.x += ox; it.y += oy; }
    }
    return plates.length;
  }

  // come Bambu Studio / Anycubic Slicer Next / Orca dispongono i piatti nella scena
  function plateCols(n) { const v = Math.sqrt(n), r = Math.round(v); return v > r ? r + 1 : r; }
  function plateOrigin(i, n, bed) { const cols = plateCols(n); return [(i % cols) * bed.w * 1.2, -Math.floor(i / cols) * bed.d * 1.2]; }

  // posiziona un mesh di stampa (angolo in 0,0) nel piatto, ruotandolo di 90° se serve
  function placeMesh(pm, it) {
    if (!it.turned) return SS.transformMesh(pm.mesh, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [it.x, it.y, 0]);
    return SS.transformMesh(pm.mesh, [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [it.x + pm.d, it.y, 0]);
  }

  Object.assign(SS, { orientForPrint, pack, plateCols, plateOrigin, placeMesh });
})(typeof globalThis !== 'undefined' ? globalThis : this);
