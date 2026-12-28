// Mensole tipo IKEA MOSSLANDA: piano, schienale che sale sopra il piano con i fori delle viti in alto (restano dietro i quadri),
// labbro davanti con la scanalatura per le cornici. Oppure piatta, da appoggiare sui reggimensola (generatore Reggimensola).
// Si aggancia al motore di geom.js tramite SPRECOLO_EXT. Coordinate in mm: x lungo il muro, y verso la stanza (0 = muro), z in alto.
// - la pianta può essere dritta, con gli angoli tondi, col davanti ad arco, ad angolo (L su due muri) o a quarto di cerchio;
// - se è più grande del piatto si divide in pezzi, ognuno con le sue viti, uniti da perni tondi stampati a parte;
// - il carico massimo si calcola da misure e materiale: piegatura del piano e dello schienale, viti e tasselli, freccia;
//   per la piatta, trave sui reggimensola (con i giunti come cerniere).
(function (root) {
  (root.SPRECOLO_EXT = root.SPRECOLO_EXT || []).push(function mensole(H) {
    const { Manifold, CrossSection, reg, union, sub, box, fmt } = H;
    const R2 = (c) => reg(c);
    const P2 = (pts) => R2(CrossSection.ofPolygons([pts], 'NonZero'));
    const RECT = (x0, y0, x1, y1) => P2([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    const C2 = (x, y, r, seg = 64) => R2(R2(CrossSection.circle(r, seg)).translate([x, y]));
    const U = (l) => { l = l.filter(c => c && !c.isEmpty()); return !l.length ? null : l.length === 1 ? l[0] : R2(CrossSection.union(l)); };
    const D = (a, b) => (!a ? null : !b ? a : R2(a.subtract(b)));
    const I = (a, b) => (!a || !b ? null : R2(a.intersect(b)));
    const OFF = (c, d) => (c ? R2(c.offset(d, 'Round', 2, 48)) : null);
    const empty = (c) => !c || c.isEmpty() || c.area() < 0.5;
    const EXTZ = (c, z0, z1) => (empty(c) ? null : reg(reg(c.extrude(z1 - z0)).translate([0, 0, z0])));
    const EXTX = (c, x0, x1) => reg(reg(reg(c.extrude(x1 - x0)).rotate([90, 0, 90])).translate([x0, 0, 0]));   // c nel piano (y, z)
    const SWAP = (m) => (m ? reg(m.mirror([1, -1, 0])) : null);                                           // scambia x e y (muro di sinistra)
    const U3 = (l) => { l = l.filter(Boolean); return !l.length ? null : l.length === 1 ? l[0] : union(l); };
    const kg = (N) => Math.max(0, Math.floor(N / 9.81 * 2) / 2);
    const kgs = (N) => fmt(kg(N)).replace(/,0$/, '');

    // materiali stampati (resistenza a trazione lungo gli strati, modulo), quota per carichi lunghi (scorrimento), resistenza tra gli strati
    const MAT = {
      pla: { name: 'PLA', s: 50, E: 3300, lt: 0.25, z: 0.55 },
      petg: { name: 'PETG', s: 45, E: 2000, lt: 0.3, z: 0.65 },
      abs: { name: 'ABS / ASA', s: 38, E: 2100, lt: 0.35, z: 0.5 },
      placf: { name: 'PLA-CF', s: 45, E: 4500, lt: 0.25, z: 0.5 },
      petgcf: { name: 'PETG-CF', s: 50, E: 3500, lt: 0.3, z: 0.55 },
      pacf: { name: 'Nylon PA-CF', s: 70, E: 5000, lt: 0.35, z: 0.5 },
    };
    // quanto regge ogni vite col suo tassello, di progetto (già con il margine), in N
    const MURO = { cemento: ['cemento o mattone pieno', 300], forato: ['mattone forato', 150], legno: ['legno', 250], cartongesso: ['cartongesso (tasselli a farfalla)', 80] };
    const PIENO = 0.85;   // pareti di 4 perimetri e riempimento ≥ 40%: quasi piene

    H.carico = { MAT, PIENO };   // materiali, usati anche dallo scaffale

    // ---------- pianta ----------
    function plan(p) {
      const L = +p.lunghezza, Dp = +p.profondita, f = p.forma;
      if (f === 'tonda') {
        const r = Math.max(1, Math.min(+p.raggioAngoli, Dp - 1, L / 2 - 1));
        return { cs: U([RECT(0, 0, L, Dp - r), RECT(r, 0, L - r, Dp), C2(r, Dp - r, r), C2(L - r, Dp - r, r)]), X: L, Y: Dp, walls: [['x', L]], ends: [['x0', 0, Dp - r], ['x1', L, Dp - r]], arms: [{ len: L, depth: Dp }], depthAvg: Dp - r * r * (1 - Math.PI / 4) * 2 / L, depthMax: Dp };
      }
      if (f === 'curva') {
        const De = Math.max(15, Math.min(+p.profLati, Dp - 1));
        // arco per tre punti: (0, De), (L/2, Dp), (L, De)
        const s = Dp - De, R = (L * L / 4 + s * s) / (2 * s), cy = Dp - R, a0 = Math.atan2(De - cy, L / 2), n = 96, pts = [[0, 0], [L, 0]];
        for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI - 2 * a0) * i / n; pts.push([L / 2 + R * Math.cos(a), cy + R * Math.sin(a)]); }
        return { cs: P2(pts), X: L, Y: Dp, walls: [['x', L]], ends: [['x0', 0, De], ['x1', L, De]], arms: [{ len: L, depth: De }], depthAvg: P2(pts).area() / L, depthMax: Dp };
      }
      if (f === 'angolare') {
        const L2 = +p.lunghezza2, r = Math.min(15, Dp / 3);
        const cs = U([RECT(0, 0, L, Dp), RECT(0, 0, Dp, L2), D(RECT(Dp - 0.01, Dp - 0.01, Dp + r, Dp + r), C2(Dp + r, Dp + r, r))]);
        return { cs, X: L, Y: L2, walls: [['x', L], ['y', L2]], ends: [['x1', L, Dp], ['y1', L2, Dp]], arms: [{ len: L, depth: Dp }, { len: L2, depth: Dp }], depthAvg: Dp, depthMax: Dp };
      }
      if (f === 'quarto') {
        const cs = I(C2(0, 0, L, 192), RECT(0, 0, L + 1, L + 1));
        return { cs, X: L, Y: L, walls: [['x', L], ['y', L]], ends: [], arms: [{ len: L, depth: L / 2 }, { len: L, depth: L / 2 }], depthAvg: 0.6 * L, depthMax: L, reach: L * Math.SQRT1_2, quarter: true };   // poggia su due muri: il punto più lontano da un muro è a 45°
      }
      return { cs: RECT(0, 0, L, Dp), X: L, Y: Dp, walls: [['x', L]], ends: [['x0', 0, Dp], ['x1', L, Dp]], rect: true, arms: [{ len: L, depth: Dp }], depthAvg: Dp, depthMax: Dp };
    }

    // ---------- trave sui reggimensola: elementi finiti, giunti tra i pezzi come cerniere ----------
    // carico distribuito q = 1 N/mm, EI = 1: momento massimo e freccia (da dividere per EI)
    function beam(len, supports, hinges) {
      const step = Math.max(4, len / 160);
      const xs = new Set([0, len, ...supports, ...hinges]);
      for (let x = step; x < len; x += step) xs.add(+x.toFixed(3));
      const X = [...xs].map(v => +(+v).toFixed(3)).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
      const isH = (x) => hinges.some(h => Math.abs(h - x) < 1e-3), isS = (x) => supports.some(s => Math.abs(s - x) < 1e-3);
      // gradi di libertà: v e θ (a sinistra e, se cerniera, un altro a destra)
      let n = 0; const dof = X.map(x => { const v = n++, tl = n++, tr = isH(x) ? n++ : tl; return { v, tl, tr }; });
      const K = Array.from({ length: n }, () => new Float64Array(n)), F = new Float64Array(n);
      const els = [];
      for (let e = 0; e < X.length - 1; e++) {
        const l = X[e + 1] - X[e], a = dof[e], b = dof[e + 1], ids = [a.v, a.tr, b.v, b.tl];
        const k = [[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l], [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]].map(r => r.map(v => v / (l * l * l)));
        const fe = [l / 2, l * l / 12, l / 2, -l * l / 12];
        for (let i = 0; i < 4; i++) { F[ids[i]] += fe[i]; for (let j = 0; j < 4; j++) K[ids[i]][ids[j]] += k[i][j]; }
        els.push({ ids, k, fe });
      }
      const fixed = new Set(X.map((x, i) => (isS(x) ? dof[i].v : -1)).filter(v => v >= 0));
      const free = [...Array(n).keys()].filter(i => !fixed.has(i)), m = free.length;
      const A = free.map(i => Float64Array.from(free.map(j => K[i][j]))), bvec = Float64Array.from(free.map(i => F[i]));
      // Gauss con pivot: se un pezzo non è sostenuto la matrice è singolare
      let scale = 0; for (let i = 0; i < m; i++) scale = Math.max(scale, Math.abs(A[i][i]));
      for (let c = 0; c < m; c++) {
        let piv = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
        if (Math.abs(A[piv][c]) < scale * 1e-11) return null;
        [A[c], A[piv]] = [A[piv], A[c]]; [bvec[c], bvec[piv]] = [bvec[piv], bvec[c]];
        for (let r = c + 1; r < m; r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let j = c; j < m; j++) A[r][j] -= f * A[c][j]; bvec[r] -= f * bvec[c]; }
      }
      const xsol = new Float64Array(m); for (let r = m - 1; r >= 0; r--) { let s = bvec[r]; for (let j = r + 1; j < m; j++) s -= A[r][j] * xsol[j]; xsol[r] = s / A[r][r]; }
      const d = new Float64Array(n); free.forEach((i, k) => { d[i] = xsol[k]; });
      let M = 0, v = 0;
      for (const el of els) {
        const de = el.ids.map(i => d[i]), f = el.k.map((row, i) => row.reduce((s, kij, j) => s + kij * de[j], 0) - el.fe[i]);
        const Ml = -f[1], Mr = f[3], Lel = Math.cbrt(12 / el.k[0][0]);
        M = Math.max(M, Math.abs(Ml), Math.abs(Mr), Math.abs((Ml + Mr) / 2 + Lel * Lel / 8));
        v = Math.max(v, Math.abs(de[0]), Math.abs(de[2]));
      }
      return { M, v };
    }

    // ---------- perni: punti della faccia di taglio abbastanza lontani dai bordi ----------
    function pinSpots(sec, rr, want) {
      const er = OFF(sec, -(rr + 1.4));
      if (empty(er)) return [];
      const polys = er.toPolygons(), bb = er.bounds(), cand = [];
      const inside = (x, y) => { let c = false; for (const pg of polys) for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) { const [xi, yi] = pg[i], [xj, yj] = pg[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
      for (let x = bb.min[0]; x <= bb.max[0]; x += 0.5) for (let y = bb.min[1]; y <= bb.max[1]; y += 0.5) if (inside(x, y)) cand.push([x, y]);
      if (!cand.length) return [];
      // il primo nel punto più "dentro", poi sempre il più lontano dai già scelti (almeno 18 mm)
      const deep = OFF(sec, -(rr + 3)); let first = cand[0];
      if (!empty(deep)) { const dp = deep.toPolygons(); const inD = (x, y) => { let c = false; for (const pg of dp) for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) { const [xi, yi] = pg[i], [xj, yj] = pg[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }; const c2 = cand.filter(q => inD(q[0], q[1])); if (c2.length) { const cx = c2.reduce((s, q) => s + q[0], 0) / c2.length, cy = c2.reduce((s, q) => s + q[1], 0) / c2.length; first = c2.reduce((b, q) => (Math.hypot(q[0] - cx, q[1] - cy) < Math.hypot(b[0] - cx, b[1] - cy) ? q : b)); } }
      const out = [first], dmin = cand.map(q => Math.hypot(q[0] - first[0], q[1] - first[1]));
      while (out.length < want) {
        let bi = -1, bd = 18; for (let i = 0; i < cand.length; i++) if (dmin[i] > bd) { bd = dmin[i]; bi = i; }
        if (bi < 0) break;
        const q = cand[bi]; out.push(q); for (let i = 0; i < cand.length; i++) dmin[i] = Math.min(dmin[i], Math.hypot(cand[i][0] - q[0], cand[i][1] - q[1]));
      }
      return out;
    }

    function ripiano(p) {
      const notes = [], info = [];
      const sch = p.tipo !== 'piatta', malm = p.tipo === 'malmback';
      const pl = plan(p), L = pl.X;
      const tp = +p.spessore, mat = MAT[p.materiale] || MAT.pla;
      const tb = sch ? +p.spessoreSch : 0, hS = sch ? +p.altezzaSch : 0, rf = sch ? Math.min(+p.raccordo, hS - 2) : 0;
      const hl = +p.labbro, lt = Math.min(+p.spessoreLabbro, pl.depthMax / 3), bed = +p.piatto;
      const piedi = sch && p.forma === 'dritta' && p.stampa === 'piedi';
      if (p.stampa === 'piedi' && !piedi) notes.push('~In piedi si stampa solo la mensola dritta con lo schienale: questa si stampa sdraiata');

      // ---- forma 2D: labbro e scanalatura lungo i bordi liberi ----
      const wallZone = U(pl.walls.map(([ax, len]) => (ax === 'x' ? RECT(-1, -1, len + 1, tb + 0.01) : RECT(-1, -1, tb + 0.01, len + 1))));
      // estremità senza sponde: il labbro di lato no, quello davanti arriva fino in fondo
      const endZone = p.sponde ? null : U(pl.ends.map(([k, v, lim]) => (k === 'x0' ? RECT(-1, -1, lt + 0.01, lim - lt) : k === 'x1' ? RECT(v - lt - 0.01, -1, v + 1, lim - lt) : RECT(-1, v - lt - 0.01, lim - lt, v + 1))));
      let lip = null, groove = null;
      if (hl > 0) {
        lip = D(D(D(pl.cs, OFF(pl.cs, -lt)), wallZone), endZone);
        // contro il muro niente labbro (la piatta non ha schienale: si toglie la fascia del labbro)
        if (!sch) lip = D(lip, U(pl.walls.map(([ax, len]) => (ax === 'x' ? RECT(-1, -1, len + 1, lt + 0.01) : RECT(-1, -1, lt + 0.01, len + 1)))));
        if (p.scanalatura && !malm) {
          const a = lt + +p.distScan, w = +p.larghScan;
          if (pl.rect && !p.sponde) groove = RECT(-1, pl.Y - a - w, pl.X + 1, pl.Y - a);
          else {
            groove = D(OFF(pl.cs, -a), OFF(pl.cs, -(a + w)));
            groove = I(groove, OFF(lip, a + w + 0.5));
            groove = D(D(groove, OFF(wallZone, rf + 3)), endZone && OFF(endZone, a + w + 0.5));
          }
          if (empty(groove)) groove = null;
        }
      }
      const gd = Math.min(+p.profScan, tp - 3);

      // ---- solido intero ----
      // MALMBÄCK: il labbro si piega in fuori (come la lamiera), inclinato di inclLabbro gradi dalla verticale
      const lean = malm && hl > 0 ? Math.tan(Math.max(0, Math.min(45, +p.inclLabbro || 0)) * Math.PI / 180) : 0;
      let lipM = lip && EXTZ(lip, tp - 0.01, tp + hl);
      if (lipM && lean > 1e-4) {
        // bordi del contorno su cui sta il labbro (non i muri, non le estremità senza sponde), con la normale verso fuori
        const segs = [];
        const onWall = (mx, my, dx, dy) => pl.walls.some(([ax]) => (ax === 'x' ? Math.abs(my) < 0.5 && Math.abs(dy) < 1e-6 : Math.abs(mx) < 0.5 && Math.abs(dx) < 1e-6));
        const onEnd = (mx, my, dx, dy) => !p.sponde && pl.ends.some(([k, v]) => (k === 'x0' ? Math.abs(mx) < 0.5 && Math.abs(dx) < 1e-6 : k === 'x1' ? Math.abs(mx - v) < 0.5 && Math.abs(dx) < 1e-6 : Math.abs(my - v) < 0.5 && Math.abs(dy) < 1e-6));
        for (const pg of pl.cs.toPolygons()) {
          let ar = 0; for (let i = 0; i < pg.length; i++) { const a = pg[i], b = pg[(i + 1) % pg.length]; ar += a[0] * b[1] - b[0] * a[1]; }
          const sg = ar > 0 ? 1 : -1;
          for (let i = 0; i < pg.length; i++) {
            const a = pg[i], b = pg[(i + 1) % pg.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
            if (l < 1e-9) continue;
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            if (onWall(mx, my, dx, dy) || onEnd(mx, my, dx, dy)) continue;
            segs.push({ a, dx, dy, l, n: [sg * dy / l, -sg * dx / l] });
          }
        }
        const dist = (sgm, x, y) => { const t = Math.max(0, Math.min(1, ((x - sgm.a[0]) * sgm.dx + (y - sgm.a[1]) * sgm.dy) / (sgm.l * sgm.l))); return Math.hypot(x - sgm.a[0] - t * sgm.dx, y - sgm.a[1] - t * sgm.dy); };
        lipM = reg(lipM.warp((v) => {
          const h = v[2] - tp; if (h < 1e-3) return;
          const near = segs.map(sgm => [dist(sgm, v[0], v[1]), sgm]).filter(([dd]) => dd <= lt * 1.5 + 0.5).sort((x, y) => x[0] - y[0]);
          if (!near.length) return;
          let n = near[0][1].n;
          // angolo vivo (labbro anche ai lati): spostamento a mitra lungo le due normali
          const other = near.find(([, sgm]) => sgm.n[0] * n[0] + sgm.n[1] * n[1] < 0.94);
          if (other) { const m = other[1].n, c = 1 + n[0] * m[0] + n[1] * m[1]; n = [(n[0] + m[0]) / c, (n[1] + m[1]) / c]; }
          v[0] += n[0] * h * lean; v[1] += n[1] * h * lean;
        }));
      }
      const parts3 = [EXTZ(pl.cs, 0, tp)];
      if (sch) {
        for (const [ax, len] of pl.walls) {
          const back = I(RECT(0, 0, len, tb), ax === 'x' ? pl.cs : R2(RECT(0, 0, len, tb)));
          const bm = EXTZ(back, 0, tp + hS);
          let fil = null;
          if (rf > 0.5) {
            const pts = [[tb - 0.01, tp - 0.01], [tb + rf, tp - 0.01]];
            for (let i = 0; i <= 16; i++) { const a = 1.5 * Math.PI - Math.PI / 2 * i / 16; pts.push([tb + rf + rf * Math.cos(a), tp + rf + rf * Math.sin(a)]); }
            pts.push([tb - 0.01, tp + rf]);
            fil = EXTX(P2(pts), 0, len);
          }
          parts3.push(ax === 'x' ? bm : SWAP(bm), ax === 'x' ? fil : SWAP(fil));
        }
      }
      let whole = U3(parts3);
      whole = reg(whole.intersect(EXTZ(pl.cs, -1, tp + Math.max(hS, hl) + 1)));
      if (lipM) whole = union([whole, lipM]);
      if (groove) whole = sub(whole, EXTZ(groove, tp - gd, tp + 1));
      // ---- tagli: pezzi che stanno nel piatto ----
      const u = bed - 10, Ztot = tp + Math.max(hS, hl);
      let cutsX = [], cutsY = [];
      const out = hl * lean, nX = Math.ceil((pl.X + (p.sponde ? 2 * out : 0)) / (piedi ? bed - 4 : u)), nY = Math.ceil((pl.Y + out) / u);
      for (let i = 1; i < nX; i++) cutsX.push(pl.X * i / nX);
      for (let i = 1; i < nY; i++) cutsY.push(pl.Y * i / nY);
      if (piedi && (pl.Y > u || Ztot > u)) notes.push('~La sezione non sta nel piatto in piedi: stampala sdraiata');
      if (!sch && pl.Y > u && p.forma !== 'angolare' && p.forma !== 'quarto') notes.push('~Profonda più del piatto: divisa anche in profondità. Il giunto deve stare sopra i reggimensola');

      // piatta: un reggimensola sotto ogni giunto e uno vicino a ogni estremità; se ne chiedi di più si aggiungono nei tratti più lunghi,
      // altrimenti uno in mezzo ai tratti più lunghi di 450 mm
      const supportsOf = (len, cuts) => {
        const e = Math.min(60, len * 0.08), nWant = p.reggi | 0;
        const s = [e, ...cuts, len - e];
        if (nWant >= 2 && nWant < s.length && !notes.some(t => t.includes('Servono almeno'))) notes.push(`~Servono almeno ${s.length} reggimensola per ${s.length - 2 ? 'avere un reggimensola sotto ogni giunto tra i pezzi' : 'questa mensola'}`);
        const more = () => { let k = 0; for (let i = 1; i < s.length - 1; i++) if (s[i + 1] - s[i] > s[k + 1] - s[k]) k = i; s.splice(k + 1, 0, (s[k] + s[k + 1]) / 2); };
        if (nWant >= 2) while (s.length < nWant) more();
        else for (let k = 0; k < s.length - 1; k++) if (s[k + 1] - s[k] > 450) { const nn = Math.ceil((s[k + 1] - s[k]) / 450); const add = []; for (let i = 1; i < nn; i++) add.push(s[k] + (s[k + 1] - s[k]) * i / nn); s.splice(k + 1, 0, ...add); k += add.length; }
        return s.sort((x, y) => x - y).map(v => +v.toFixed(1));
      };
      let supX = null, supY = null;
      if (!sch) { supX = supportsOf(pl.X, cutsX); if (pl.walls.length > 1 || pl.quarter) supY = supportsOf(pl.Y, cutsY); }

      // passacavi: foro (o asola lungo il muro) che attraversa il piano dall'alto in basso, al centro della lunghezza,
      // subito davanti allo schienale (o a metà profondità): il filo sale da sotto la mensola
      let cable = null;
      if (p.passacavi) {
        const r = +p.dFili / 2, sl = Math.max(0, +p.asola || 0), Dw = pl.arms[0].depth;
        const yMin = (sch ? tb : 0) + r + 2;
        const yc = p.posFili === 'centro' ? Math.max(yMin, Dw / 2) : yMin;
        // a metà dei pezzi (mai su un giunto) e lontano dai reggimensola: uno al centro, uno per pezzo o su un pezzo a scelta
        const Lw = pl.walls[0][1], ed = [0, ...cutsX.filter(c => c < Lw), Lw], mids = ed.slice(1).map((e, i) => (ed[i] + e) / 2);
        let xcs;
        if (mids.length > 1 && p.fiDove === 'tutti') xcs = mids;
        else if (mids.length > 1 && p.fiDove === 'pezzo') xcs = [mids[Math.min(mids.length, Math.max(1, +p.fiPezzo || 1)) - 1]];
        else xcs = [Lw / 2];   // proprio a metà: se lì c'è un giunto, mezzo foro per pezzo
        // la piatta ha un reggimensola sotto ogni giunto: il foro si sposta di lato quanto basta per non finirci sopra
        const clr = r + sl / 2 + 20;
        let moved = false;
        xcs = xcs.map(xc => { for (const sx of supX || []) if (Math.abs(sx - xc) < clr) { xc = sx + (xc >= sx ? clr : -clr); moved = true; } return xc; });
        if (moved) notes.push(`~Passacavi spostato di lato: sotto c'è un reggimensola che chiuderebbe il foro`);
        if (yc + r > Dw - (hl > 0 ? lt : 0) - 2) notes.push('Mensola troppo poco profonda per il passacavi: riduci il diametro');
        else {
          cable = { xs: xcs, y: yc, r, sl };
          for (const xc of xcs) {
            const sh = sl > 0 ? R2(CrossSection.hull([C2(xc - sl / 2, yc, r, 48), C2(xc + sl / 2, yc, r, 48)])) : C2(xc, yc, r, 48);
            whole = sub(whole, EXTZ(sh, -1, tp + rf + 2));
          }
        }
      }

      // celle della griglia di tagli → pezzi
      const xs = [-1000, ...cutsX, pl.X + 1000], ys = [-1000, ...cutsY, pl.Y + 1000], cells = [];
      for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
        const m = reg(whole.intersect(box(xs[i], ys[j], -2, xs[i + 1], ys[j + 1], Ztot + 2)));
        if (m.volume() > 50) cells.push({ m, x0: Math.max(0, xs[i]), x1: Math.min(pl.X, xs[i + 1]), y0: Math.max(0, ys[j]), y1: Math.min(pl.Y, ys[j + 1]) });
      }

      // ---- perni sui tagli ----
      const dp = tp >= 12 && tb !== 0 && (tb >= 10 || !sch) ? 5 : tp >= 8 ? 4 : 3, gp = +p.gioco, rr = dp / 2 + gp, dep = Math.min(9, Math.max(6, dp * 2));
      const pins = [];   // { o: [x,y,z], ax: 'x'|'y' }
      for (const c of cutsX) {
        const sec = R2(reg(whole.rotate([0, -90, 0])).slice(c));            // (u, v) = (-z, y)
        for (const [uu, vv] of pinSpots(sec, rr, 4)) pins.push({ o: [c, vv, -uu], ax: 'x' });
      }
      for (const c of cutsY) {
        const sec = R2(reg(whole.rotate([90, 0, 0])).slice(c));             // (u, v) = (x, -z)
        for (const [uu, vv] of pinSpots(sec, rr, 4)) pins.push({ o: [uu, c, -vv], ax: 'y' });
      }
      const holeOf = (pn, r, h) => {
        const cyl = reg(reg(Manifold.cylinder(2 * h, r, r, 32)).translate([0, 0, -h]));
        return reg((pn.ax === 'x' ? reg(cyl.rotate([0, 90, 0])) : reg(cyl.rotate([-90, 0, 0]))).translate(pn.o));
      };
      const pinHoles = pins.length ? union(pins.map(pn => holeOf(pn, rr, dep + 0.5))) : null;
      // pezzi tagliati in cui il perno non sta (il taglio passa per un pezzo senza materiale)
      const cutsWithout = [...cutsX.map(c => ['x', c]), ...cutsY.map(c => ['y', c])].filter(([a, c]) => !pins.some(pn => pn.ax === a && Math.abs(pn.o[a === 'x' ? 0 : 1] - c) < 1e-6));
      if (cutsWithout.length) notes.push('Su un taglio non c\'è spazio per i perni: piano e schienale troppo sottili. Incolla i pezzi o ingrossali');

      // ---- viti nello schienale, in alto ----
      const d = +p.vite, dk = 2 * d, hc = (dk - d) / 2, rv = d / 2 + 0.2;
      let zs = tp + hS * 0.6;
      const zLo = tp + rf + dk / 2 + 1.5, zHi = tp + hS - dk / 2 - 2;
      if (sch) {
        if (zHi < zLo) { notes.push(`Schienale troppo basso per le viti: deve salire almeno ${fmt(Math.ceil(rf + dk + 4))} mm sopra il piano`); zs = Math.max(tp + dk / 2 + 1, tp + hS / 2); }
        else zs = Math.min(zHi, Math.max(zLo, zs));
      }
      const screwX = (x) => {
        const h = reg(reg(reg(Manifold.cylinder(tb + 2, rv, rv, 32)).rotate([-90, 0, 0])).translate([x, -1, zs]));
        if (!p.svasati) return h;
        return union([h, reg(reg(reg(Manifold.cylinder(hc + 0.02, rv, dk / 2 + 0.2, 32)).rotate([-90, 0, 0])).translate([x, tb - hc, zs]))]);
      };
      const nV = Math.max(1, p.viti | 0);
      let nScrews = 0;
      const pieces = cells.map((cell, idx) => {
        let m = pinHoles ? sub(cell.m, pinHoles) : cell.m;
        const scr = [];
        if (sch) for (const [ax, len] of pl.walls) {
          const a0 = ax === 'x' ? cell.x0 : cell.y0, a1 = Math.min(len, ax === 'x' ? cell.x1 : cell.y1);
          // la cella tocca questo muro?
          const touches = ax === 'x' ? cell.y0 <= 0 : cell.x0 <= 0;
          if (!touches || a1 - a0 < 15) continue;
          const nearCut = (v) => (ax === 'x' ? cutsX : cutsY).some(c => Math.abs(c - v) < 14);
          const seg = a1 - a0, k = seg < 70 ? 1 : nV, e = Math.min(30, seg / 4);
          let lo = a0 + e, hi = a1 - e;
          if (pl.quarter || p.forma === 'angolare') lo = Math.max(lo, tb + rf + dk);   // lontano dall'angolo
          const at = k === 1 ? [(lo + hi) / 2] : Array.from({ length: k }, (_, i) => lo + (hi - lo) * i / (k - 1));
          for (let v of at) {
            if (!nearCut(v) || k === 1) scr.push(ax === 'x' ? screwX(v) : SWAP(screwX(v)));
          }
        }
        if (scr.length) m = sub(m, union(scr));
        nScrews += scr.length;
        return { ...cell, m, nScr: scr.length, idx };
      });

      // ---- carico massimo ----
      const sa = mat.s * mat.lt * PIENO, El = mat.E * 0.5;
      const loadLines = [];
      let Qmax = 0, why = '', qmm = 0;
      if (sch) {
        const a = pl.depthAvg / 2, Dm = pl.reach || pl.depthMax;
        const Kt = rf >= tp / 2 ? 1.15 : rf > 0 ? 1.3 : 1.6;
        const lim = [];
        // piano all'attacco con lo schienale (piega lungo gli strati sia sdraiata sia in piedi)
        lim.push([sa * tp * tp / 6 / Kt / a, 'il piano all\'attacco con lo schienale']);
        // schienale sopra il piano: piegato dalle viti; sdraiata la piega apre gli strati
        const mb = (zs - tp) / zs;
        lim.push([sa * (piedi ? 1 : mat.z) * tb * tb / 6 / Kt / (a * mb), piedi ? 'lo schienale' : 'lo schienale (la piega apre gli strati: in piedi regge di più)']);
        // viti e tasselli: trazione (leva a/zs) e peso, pezzo per pezzo; ogni pezzo ha le sue viti
        const [mName, Fw] = MURO[p.muro] || MURO.forato;
        const Fp = 0.6 * sa * Math.PI * dk * Math.max(1, tb - hc);   // la testa che sfonda la plastica
        const Fs = Math.min(Fw, Fp), comb = Math.hypot(a / zs, 1);
        let qScr = Infinity;
        // i pezzi che non toccano il muro (solo nelle mensole ad angolo grandi) pesano su quelli vicini, tramite perni e colla
        const shareOf = (pc) => { const ar = I(pl.cs, RECT(pc.x0, pc.y0, pc.x1, pc.y1)); return ar ? ar.area() / pl.cs.area() : 0; };
        const onWall = pieces.filter(pc => pc.nScr), wallShare = onWall.reduce((s, pc) => s + shareOf(pc), 0);
        const floating = pieces.filter(pc => !pc.nScr && shareOf(pc) > 0.02);
        if (floating.length) notes.push(`${floating.length === 1 ? `Il pezzo ${floating[0].idx + 1} non tocca il muro` : `I pezzi ${floating.map(pc => pc.idx + 1).join(', ')} non toccano il muro`}: incollalo ai vicini oltre ai perni. Nel calcolo il suo peso va sui pezzi avvitati`);
        for (const pc of onWall) {
          const share = shareOf(pc) / Math.max(1e-6, wallShare);
          // carico del pezzo = q × lunghezza di muro equivalente (quota della superficie)
          const Lp = share * (pl.cs.area() / pl.depthAvg);
          qScr = Math.min(qScr, pc.nScr * Fs / (comb * Lp));
        }
        lim.push([qScr, Fp < Fw ? 'le teste delle viti che sfondano lo schienale' : `le viti nel muro (${mName})`]);
        // freccia della punta: al massimo 1/100 della profondità
        lim.push([(Dm / 100) * El * tp * tp * tp / (1.5 * Dm * Dm * Dm), 'la freccia (la punta si abbassa più di 1/100)']);
        lim.sort((x, y) => x[0] - y[0]);
        qmm = lim[0][0]; why = lim[0][1];
        const Ltot = pl.cs.area() / pl.depthAvg;
        Qmax = qmm * Ltot;
        // una cornice o un oggetto pesante in punta su un solo pezzo
        const pc0 = pieces.reduce((b, pc) => (pc.nScr && (!b || pc.nScr < b.nScr) ? pc : b), null);
        if (pc0) {
          const w = Math.min(pc0.x1 - pc0.x0, 4 * Dm);
          const Pp = Math.min(pc0.nScr * Fs / Math.hypot(Dm / zs, 1), sa * w * tp * tp / 6 / Kt / Dm, sa * (piedi ? 1 : mat.z) * w * tb * tb / 6 / Kt / (Dm * mb), (Dm / 100) * 3 * El * w * tp * tp * tp / 12 / (Dm * Dm * Dm));
          loadLines.push(['Peso in un punto', `${kgs(Pp)} kg tutto sul bordo davanti di un pezzo`]);
        }
        loadLines.push(['Tasselli', `a carico massimo ogni vite tira ${fmt(Math.round(qmm * Ltot * comb / Math.max(1, nScrews)))} N (${kgs(qmm * Ltot * comb / Math.max(1, nScrews))} kg): ${mName}, ${fmt(Fw)} N per vite`]);
      } else {
        // trave lungo il muro sui reggimensola; sezione: piano + labbro − scanalatura
        const rects = [];
        const arms = pl.arms;
        let qmin = Infinity;
        for (let k = 0; k < arms.length; k++) {
          const De = arms[k].depth;
          rects.length = 0;
          rects.push([0, De, 0, tp]);
          if (hl > 0) rects.push([De - lt, De, tp, tp + hl]);
          let A = 0, Sz = 0; for (const [y0, y1, z0, z1] of rects) { const ar = (y1 - y0) * (z1 - z0); A += ar; Sz += ar * (z0 + z1) / 2; }
          if (groove) { const ar = -(+p.larghScan) * gd; A += ar; Sz += ar * (tp - gd / 2); }
          const zc = Sz / A; let Iy = 0;
          for (const [y0, y1, z0, z1] of rects) { const b = y1 - y0, h = z1 - z0; Iy += b * h * h * h / 12 + b * h * ((z0 + z1) / 2 - zc) ** 2; }
          if (groove) { const b = +p.larghScan, h = gd; Iy -= b * h * h * h / 12 + b * h * (tp - gd / 2 - zc) ** 2; }
          const c = Math.max(zc, tp + (hl > 0 ? hl : 0) - zc), W = Iy / c;
          const len = arms[k].len, sup = k === 0 ? supX : supY, cuts = k === 0 ? cutsX : cutsY;
          const r = beam(len, sup.filter(v => v >= 0 && v <= len), cuts);
          if (!r) { qmin = 0; why = 'un pezzo non poggia su due reggimensola: aggiungine'; break; }
          const sp = [...sup].sort((x, y) => x - y), span = Math.max(...sp.slice(1).map((v, i) => v - sp[i]), 2 * sp[0], 2 * (len - sp[sp.length - 1]));
          const qs = sa * W / r.M, qd = (span / 200) * El * Iy / r.v;
          if (qs < qmin) { qmin = qs; why = 'il piano che si piega tra i reggimensola'; }
          if (qd < qmin) { qmin = qd; why = 'la freccia tra i reggimensola (più di 1/200)'; }
        }
        qmm = qmin; Qmax = qmm * arms.reduce((s, a) => s + a.len, 0);
        // quanto pesa su ogni reggimensola: metà del tratto fino ai vicini (fino all'estremo per quelli in fondo)
        const trib = (sup, len) => { const sp = [...sup].sort((x, y) => x - y); return Math.max(...sp.map((v, i) => ((i ? v - sp[i - 1] : 2 * v) + (i < sp.length - 1 ? sp[i + 1] - v : 2 * (len - v))) / 2)); };
        const Rmax = qmm * Math.max(trib(supX, arms[0].len), supY ? trib(supY, arms[1].len) : 0);
        loadLines.push(['Reggimensola', `${supX.length}${supY ? ' + ' + supY.length : ''}, a ${supX.map(v => fmt(v)).join(', ')} mm dall'estremo sinistro${supY ? `; sull'altro muro a ${supY.map(v => fmt(v)).join(', ')} mm` : ''}. A carico massimo ognuno porta fino a ${kgs(Rmax)} kg: loro e i loro tasselli devono reggerli`]);
      }

      // ---- parti: in uso montate, in stampa già girate ----
      // in anteprima la piatta sta sopra i reggimensola d'esempio, che poggiano sulla griglia
      const LIFT = sch ? 0 : 110, up = (m) => (LIFT ? reg(m.translate([0, 0, LIFT])) : m);
      const parts = [];
      pieces.forEach((pc, i) => {
        let print = pc.m;
        if (piedi) print = reg(pc.m.rotate([0, -90, 0]));
        const bb = print.boundingBox();
        print = reg(print.translate([-(bb.min[0] + bb.max[0]) / 2, -(bb.min[1] + bb.max[1]) / 2, -bb.min[2]]));
        parts.push({ name: pieces.length > 1 ? `Mensola pezzo ${i + 1}` : 'Mensola', m: up(pc.m), role: 'body', print });
      });
      if (pins.length) {
        const Lp = 2 * dep - 1, ch = Math.min(0.6, dp / 6);
        const one = union([reg(Manifold.cylinder(ch, dp / 2 - ch, dp / 2, 32)), reg(reg(Manifold.cylinder(Lp - 2 * ch, dp / 2, dp / 2, 32)).translate([0, 0, ch])), reg(reg(Manifold.cylinder(ch, dp / 2, dp / 2 - ch, 32)).translate([0, 0, Lp - ch]))]);
        const placed = union(pins.map(pn => { const c = reg(one.translate([0, 0, -Lp / 2])); return reg((pn.ax === 'x' ? reg(c.rotate([0, 90, 0])) : reg(c.rotate([-90, 0, 0]))).translate(pn.o)); }));
        const cols = Math.ceil(Math.sqrt(pins.length)), sp = dp + 4;
        const grid = union(pins.map((_, i) => reg(one.translate([(i % cols) * sp, Math.floor(i / cols) * sp, 0]))));
        parts.push({ name: `Perni (${pins.length})`, m: up(placed), role: 'pin', print: grid });
      }
      // muro e reggimensola d'esempio
      const Zg = Ztot + 120;
      const ghosts = [box(-40, -12, 0, pl.X + 40, -0.3, Zg + LIFT)];
      if (pl.walls.length > 1) ghosts.push(box(-12, -40, 0, -0.3, pl.Y + 40, Zg + LIFT));
      if (!sch) {
        const bracket = (len) => reg(union([box(-12.5, 0, -0.3 - 7, 12.5, len, -0.3), box(-12.5, 0, -110, 12.5, 7, -0.3), reg(reg(reg(CrossSection.ofPolygons([[[7, -7.3], [7, -90], [len * 0.7, -7.3]]]).extrude(25)).rotate([90, 0, 90])).translate([-12.5, 0, 0]))]).translate([0, 0, LIFT]));
        for (const x of supX) ghosts.push(reg(bracket(Math.min(pl.arms[0].depth, 250) * 0.8).translate([x, 0, 0])));
        if (supY) for (const y of supY) ghosts.push(SWAP(reg(bracket(Math.min(pl.arms[1].depth, 250) * 0.8).translate([y, 0, 0]))));
      }
      parts.push({ name: 'esempio', m: union(ghosts), role: 'ghost' });

      // ---- scheda ----
      const formaN = { dritta: 'dritta', tonda: 'angoli tondi', curva: 'davanti ad arco', angolare: 'ad angolo', quarto: 'quarto di cerchio' }[p.forma] || 'dritta';
      info.push(['Mensola', `${p.tipo === 'malmback' ? 'tipo MALMBÄCK, ' : p.tipo === 'schienale' ? 'tipo MOSSLANDA, ' : ''}${formaN}, ${p.forma === 'angolare' ? `${fmt(L)} + ${fmt(+p.lunghezza2)} mm sui due muri` : p.forma === 'quarto' ? `${fmt(L)} mm per lato` : `lunga ${fmt(L)} mm`}, profonda ${fmt(pl.depthMax)} mm, piano ${fmt(tp)} mm${hl > 0 ? `, labbro ${fmt(hl)} mm${groove ? ' con scanalatura' : ''}${lean > 1e-4 ? `, piegato in fuori di ${fmt(+p.inclLabbro)}° (sporge ${fmt(hl * lean)} mm)` : ''}` : ''}`]);
      if (sch) info.push(['Schienale', `sale ${fmt(hS)} mm sopra il piano, spesso ${fmt(tb)} mm; ${nScrews} viti Ø ${fmt(d)} mm${p.svasati ? ' a testa svasata' : ''}, a ${fmt(zs - tp)} mm sopra il piano: le copre quello che appoggi`]);
      else info.push(['Montaggio', 'appoggiata sui reggimensola (generatore Reggimensola). Le loro viti sotto la mensola entrano nel piano: usa viti corte, al massimo ' + fmt(tp - 2) + ' mm dentro']);
      if (cable) info.push(['Passacavi', `${cable.xs.length > 1 ? cable.xs.length + ' ' : ''}${cable.sl > 0 ? `asol${cable.xs.length > 1 ? 'e' : 'a'} ${fmt(cable.sl + 2 * cable.r)} × ${fmt(2 * cable.r)} mm` : `for${cable.xs.length > 1 ? 'i' : 'o'} Ø ${fmt(2 * cable.r)} mm`} nel piano${cable.xs.length > 1 ? ', uno per pezzo,' : ''} a ${cable.xs.map(x => fmt(x)).join(', ')} mm dall'estremo sinistro, ${p.posFili === 'centro' ? 'a metà profondità' : 'subito davanti allo schienale'}: il filo sale da sotto la mensola`]);
      info.push(['Carico massimo', `${kgs(Qmax)} kg distribuiti su tutta la mensola (${kgs(qmm * 1000)} kg al metro), in ${mat.name}. Cede prima ${why}`]);
      for (const l of loadLines) info.push(l);
      info.push(['Calcolo', `per carichi che restano anni: resistenza del ${mat.name} ridotta a ${fmt(sa)} MPa (scorrimento), stampata con 4 perimetri e riempimento al 40% o più`]);
      if (pieces.length > 1) info.push(['Pezzi', `${pieces.length}, il piatto è di ${fmt(bed)} mm; ${pins.length} perni Ø ${fmt(dp)} × ${fmt(2 * dep - 1)} mm (fori con ${String(gp).replace('.', ',')} mm di gioco per lato). ${sch ? 'Ogni pezzo ha le sue viti: i perni allineano, la colla non serve' : 'I giunti stanno sui reggimensola: i perni allineano, una goccia di colla se vuoi'}`]);
      else info.push(['Pezzi', `1, sta nel piatto da ${fmt(bed)} mm`]);
      info.push(['Stampa', piedi ? 'in piedi, sulla faccia di taglio: gli strati seguono il profilo ed è la più robusta. Brim di 5 mm, i pezzi sono alti' : `sdraiata, piano sul piatto: niente supporti${sch ? '. In piedi (solo la dritta) lo schienale regge di più' : ''}`]);
      if (tp < 6) notes.push('Piano sottile: va bene per cornici e oggetti leggeri');
      for (const n of notes) info.push(['Nota', n]);
      return { parts, info, view: [0.6, 1, 0.75], bed };
    }

    return { ripiano };
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
