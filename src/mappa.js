// Quadro mappa: un pezzo di città da appendere, dai dati di OpenStreetMap (src/mappa-dati.js).
// Si aggancia al motore di geom.js tramite SPRECOLO_EXT. Coordinate in mm: x = destra (est), y = in alto (nord), z = verso chi guarda.
// Due modi:
// - strati da incollare: un foglio per colore. I palazzi stanno tutti sulla lastra di fondo e passano dai fori dei fogli sopra
//   (acqua, verde, terreno, strade), che così si allineano da soli. Ogni foglio è aperto dove si deve vedere quello sotto;
// - multicolore: un oggetto solo con quattro filamenti, anche con il rilievo del terreno.
(function (root) {
  (root.SPRECOLO_EXT = root.SPRECOLO_EXT || []).push(function mappaExt(H) {
    const { Manifold, Mesh, CrossSection, reg, union, sub, box, fmt } = H;
    const S = root.SPMAPPA;

    // ---------- strumenti 2D ----------
    const cs = (polys, rule = 'NonZero') => (polys && polys.length ? reg(CrossSection.ofPolygons(polys, rule)) : null);
    const vuoto = (c) => !c || c.isEmpty() || c.area() < 0.05;
    const U = (...l) => { l = l.flat().filter(c => c && !c.isEmpty()); return !l.length ? null : l.length === 1 ? l[0] : reg(CrossSection.union(l)); };
    const D = (a, b) => (!a || !b ? a : reg(a.subtract(b)));
    const I = (a, b) => (!a || !b ? null : reg(a.intersect(b)));
    const OFF = (c, d, j = 'Miter') => (!c || !d ? c : reg(c.offset(d, j, 2, 24)));
    const pulisci = (c) => (c ? reg(c.simplify(0.02)) : c);
    const apri = (c, r) => (vuoto(c) ? null : pulisci(I(OFF(OFF(c, -r), r * 1.02), c)));      // toglie quello che è più stretto di 2r
    const chiudi = (c, r) => (vuoto(c) ? null : OFF(OFF(c, r), -r));                          // unisce quello che dista meno di 2r
    const cerchio = (x, y, r, n = 48) => reg(reg(CrossSection.circle(r, n)).translate([x, y]));
    const RECT = (x0, y0, x1, y1) => cs([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
    const EXT = (c, z0, z1) => (vuoto(c) || z1 - z0 < 1e-6 ? null : reg(reg(c.extrude(z1 - z0)).translate([0, 0, z0])));
    const bnd = (c) => { const b = c.bounds(); return { x0: b.min[0], y0: b.min[1], x1: b.max[0], y1: b.max[1], w: b.max[0] - b.min[0], h: b.max[1] - b.min[1] }; };
    const SU = (l) => { l = l.filter(Boolean); return l.length ? union(l) : null; };
    // scritta traforata (centrata in y = 0, alta h): un ponticello per ogni occhiello, verso l'esterno, così anche l'8 resta leggibile
    function ponti(c, h) {
      const br = [];
      for (const q of c.toPolygons()) {
        if (S.areaDi(q) >= 0) continue;
        const b = bnd(cs([q.slice().reverse()])), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, w = Math.max(0.8, h * 0.09) / 2;
        br.push(cy >= -0.02 * h ? RECT(cx - w, cy, cx + w, b.y1 + 0.4 * h) : RECT(cx - w, b.y0 - 0.4 * h, cx + w, cy));
      }
      return br.length ? D(c, U(br)) : c;
    }
    // pezzi staccati: si buttano i più piccoli di amin, il più grande resta sempre
    function pezzi(c, amin) {
      if (vuoto(c)) return { c: null, n: 0 };
      const l = c.decompose().map(reg).map(q => ({ q, a: q.area() })).sort((a, b) => b.a - a.a), ok = l.filter((x, i) => i === 0 || x.a >= amin);
      return { c: ok.length === l.length ? c : ok.length === 1 ? ok[0].q : reg(CrossSection.compose(ok.map(x => x.q))), n: ok.length };
    }

    // ---------- dalla mappa alle aree in mm ----------
    // anelli (pieni e vuoti alternati) di una lista di elementi
    function aree(list, T, win) {
      const semplici = [], altre = [];
      for (const r of list) {
        const q = r.map(a => a.map(T));
        if (!q[0].some(([x, y]) => x > win.x0 - 60 && x < win.x1 + 60 && y > win.y0 - 60 && y < win.y1 + 60) && S.areaDi(q[0]) ** 2 < 1e4) continue;   // piccole e lontane
        if (q.length === 1) semplici.push(S.areaDi(q[0]) < 0 ? q[0].reverse() : q[0]); else altre.push(cs(q, 'EvenOdd'));
      }
      return U(cs(semplici), ...altre);
    }
    // spezzate con la loro larghezza: un rettangolo per tratto e un tondo per vertice, uniti in un colpo solo
    function tratti(list, T, largo) {
      const polys = [];
      for (const s of list) {
        const r = largo(s) / 2, l = s.l.map(T), n = r > 2 ? 24 : 12;
        l.forEach(([x, y], i) => {
          polys.push(Array.from({ length: n }, (_, k) => [x + r * Math.cos(2 * Math.PI * k / n), y + r * Math.sin(2 * Math.PI * k / n)]));
          if (!i) return;
          const [a, b] = l[i - 1], dx = x - a, dy = y - b, d = Math.hypot(dx, dy); if (d < 1e-6) return;
          const u = -dy / d * r, v = dx / d * r;
          polys.push([[a - u, b - v], [x - u, y - v], [x + u, y + v], [a + u, b + v]]);
        });
      }
      return cs(polys);
    }

    // aree già pulite dell'ultimo quadro: cambiare uno spessore o un colore non le rifà
    let memo = { key: '', v: null };
    const salvaCS = (c) => (c ? c.toPolygons() : null), apriCS = (q) => (q && q.length ? cs(q) : null);
    function prepara(M, p, g) {
      const key = JSON.stringify([M.id, g, p.strade, p.larghMin, p.verde, p.acqua, p.palazzi, p.hStd, p.exagP]);
      if (memo.key !== key) memo = { key, v: calcola(M, p, g) };
      const v = memo.v;
      return { R: apriCS(v.R), W: apriCS(v.W), V: apriCS(v.V), C: apriCS(v.C), CF: apriCS(v.CF), liv: v.liv.map(l => ({ h: l.h, c: apriCS(l.c) })), nP: v.nP, senza: v.senza };
    }
    function calcola(M, p, g) {
      const { s, xc, yc, c, livelli } = g, A = sagoma(g), win = bnd(A), T = ([x, y]) => [x * s + xc, y * s + yc];
      const dentro = OFF(A, -g.bordo), mappa0 = g.hb ? D(dentro, RECT(win.x0 - 1, win.y0 - 1, win.x1 + 1, win.y0 + g.hb)) : dentro, mappa = D(mappa0, bollo(g));
      // strade, col bordo tutto intorno (e la fascia della targhetta) che le tiene unite
      const kMax = { nessuna: 0, principali: 1, vie: 2, tutte: 3 }[p.strade] ?? 2, wm = +p.larghMin, cornice = D(A, mappa);
      let R = kMax ? [tratti(M.strade.filter(q => q.k <= kMax), T, q => Math.max(q.w * s, wm * [1.3, 1, 0.8][q.k - 1], 0.8)), kMax > 1 ? aree(M.piazze || [], T, win) : null] : null;
      R = pezzi(apri(U(I(U(R || []), A), cornice), 0.35), 15).c;
      const Rc = OFF(R, c ? c + 0.1 : 0);
      // acqua e verde
      let W = p.acqua ? U(aree(M.acqua, T, win), tratti(M.fiumi || [], T, q => Math.max(q.w * s, 0.9))) : null;
      W = pezzi(apri(I(W, mappa), 0.4), 4).c;
      let V = p.verde ? D(I(aree(M.verde, T, win), mappa), W) : null;
      V = pezzi(apri(V, 0.4), 4).c;
      // palazzi: per altezza, dal più alto; ogni livello comprende quelli sopra, così non ci sono sbalzi
      let C = null, CF = null, liv = [], nP = 0, senza = 0;
      if (p.palazzi) {
        const gruppi = new Map(), hs = M.palazzi.map(q => Math.min(80, Math.max(0.8, (q.h || +p.hStd) * s * +p.exagP))), top = Math.max(0.8, ...hs), passo = Math.max(0.4, Math.ceil(top / livelli / 0.2) * 0.2);
        const limite = D(mappa, Rc), base = bnd(mappa);
        M.palazzi.forEach((q, i) => {
          const [x, y] = T(q.r[0][0]);
          if (x > base.x0 && x < base.x1 && y > base.y0 && y < base.y1) { nP++; if (!q.h) senza++; }
          const h = Math.max(0.8, Math.round(hs[i] / passo) * passo).toFixed(2);
          if (!gruppi.has(h)) gruppi.set(h, []); gruppi.get(h).push(q.r);
        });
        let acc = null;
        for (const h of [...gruppi.keys()].sort((a, b) => b - a)) {
          acc = U(acc, aree(gruppi.get(h), T, win)); if (!acc) continue;
          const q = apri(I(chiudi(acc, 0.3), limite), 0.4);
          if (!vuoto(q)) liv.push({ h: +h, c: q });
        }
        if (liv.length) {
          C = liv[liv.length - 1].c;
          // cortili chiusi: nei fogli sarebbero pezzetti staccati, quindi il fondo sale fino al terreno
          const cort = C.toPolygons().filter(q => { const a = S.areaDi(q); return a < 0 && a > -150; }).map(q => q.slice().reverse());
          CF = apri(D(D(U(C, cs(cort)), Rc), c ? W : null), 0.4);
          CF = U(CF, C);
        }
      }
      return { R: salvaCS(R), W: salvaCS(W), V: salvaCS(V), C: salvaCS(C), CF: salvaCS(CF), liv: liv.map(l => ({ h: l.h, c: salvaCS(l.c) })), nP, senza };
    }
    const sagoma = (g) => (g.tondo ? cerchio(0, 0, g.W / 2, 180) : RECT(-g.W / 2, -g.Hq / 2, g.W / 2, g.Hq / 2));

    // nord: un angolo del colore delle strade (in alto a destra; nel tondo in cima) con la freccia e la N traforate
    function bollo(g) {
      if (!g.nord) return null;
      const { x, y, r } = g.nord, X = g.W / 2 + 1, Y = g.Hq / 2 + 1;
      return U(cerchio(x, y, r), ...(g.tondo ? [RECT(x - r, y, x + r, Y)] : [RECT(x, y - r, X, Y), RECT(x - r, y, X, Y)]));
    }
    function freccia(g) {
      const { x, y, r } = g.nord, N = H.decor.textCS(['N'], 'tondo', r * 0.66);
      return U(cs([[[x, y + r * 0.82], [x - r * 0.42, y], [x, y + r * 0.2], [x + r * 0.42, y]]]), reg(N.translate([x, y - r * 0.46])));
    }

    // terreno: solido da z = 0 alla quota di ogni punto; dz lo alza tutto
    function rilievo(M, g, alt) {
      const q = M.quote, L = M.lato * 1, N = 72, x0 = -g.W / 2 - 1, y0 = -g.Hq / 2 - 1, w = g.W + 2, h = g.Hq + 2;
      const at = (x, y) => {
        const cl = (v) => Math.max(0, Math.min(q.n - 1.0001, v)), u = cl(((x - g.xc) / g.s / L + 0.5) * (q.n - 1)), v = cl(((y - g.yc) / g.s / L + 0.5) * (q.n - 1)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, z = (m, n) => q.z[n * q.n + m];
        return (z(i, j) * (1 - a) + z(i + 1, j) * a) * (1 - b) + (z(i, j + 1) * (1 - a) + z(i + 1, j + 1) * a) * b;
      };
      const hs = [];
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) hs.push(at(x0 + w * i / N, y0 + h * j / N));
      const lo = Math.min(...hs), hi = Math.max(...hs), k = g.s * alt, n1 = N + 1;
      const solido = (dz) => {
        const v = [], t = [];
        for (const top of [0, 1]) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) v.push(x0 + w * i / N, y0 + h * j / N, top ? dz + (hs[j * n1 + i] - lo) * k : 0);
        const B = (i, j) => j * n1 + i, Tt = (i, j) => n1 * n1 + B(i, j);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { t.push(Tt(i, j), Tt(i + 1, j), Tt(i + 1, j + 1), Tt(i, j), Tt(i + 1, j + 1), Tt(i, j + 1)); t.push(B(i, j), B(i + 1, j + 1), B(i + 1, j), B(i, j), B(i, j + 1), B(i + 1, j + 1)); }
        const lato = (a, b, c, d) => t.push(a, b, d, a, d, c);   // a, b sotto; c, d sopra
        for (let i = 0; i < N; i++) { lato(B(i, 0), B(i + 1, 0), Tt(i, 0), Tt(i + 1, 0)); lato(B(i + 1, N), B(i, N), Tt(i + 1, N), Tt(i, N)); lato(B(0, i + 1), B(0, i), Tt(0, i + 1), Tt(0, i)); lato(B(N, i), B(N, i + 1), Tt(N, i), Tt(N, i + 1)); }
        return reg(new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(v), triVerts: new Uint32Array(t) })));
      };
      return { solido, dis: (hi - lo), alto: (hi - lo) * k };
    }

    function mappa(p) {
      const parts = [], info = [], notes = [], T = H.decor;
      const MO = (p.luogo && S.get(p.luogo.id)) || S.esempio(), finta = MO.id === 'esempio', igm = !!MO.igm && p.fonte !== 'osm', soloIgm = igm && p.fonte === 'igm';
      const M = root.SPIGM ? root.SPIGM.vista(MO, p.fonte || 'insieme') : MO;
      const strati = p.modo !== 'multi', tondo = p.forma === 'tondo', W = +p.larghezza, Hq = tondo ? W : +p.altezza, bed = +p.piatto, t = +p.foglio, tb = +p.base, c = strati ? +p.gioco : 0;
      const ril = !strati && p.rilievo && !!M.quote;
      if (!strati && p.rilievo && !M.quote) notes.push('Le quote del terreno di questa mappa non ci sono: il quadro è piatto. Riscarica la mappa per averle');

      // ---- targhetta: fascia in basso, del colore delle strade, con le scritte del colore del terreno ----
      let hb = 0, testo = null;
      const bordo = p.cornice ? 4 : 3;
      if (p.targhetta) {
        const gradi = (v, a, b) => `${Math.abs(v).toFixed(4).replace('.', ',')}° ${v >= 0 ? a : b}`;
        const r1 = String(p.titolo || '').trim() || (finta ? 'La mia città' : M.nome), r2 = [String(p.sotto || '').trim(), p.coord ? `${gradi(M.lat, 'N', 'S')}  ${gradi(M.lon, 'E', 'O')}` : ''].filter(Boolean).join('  -  ');
        const cap = +p.altTesto;
        // ogni riga coi suoi ponticelli: nei fogli la scritta è traforata e si vede il terreno sotto; nel multicolore è a filo
        const riga = (r, h, y) => { const q = r && T.textCS([r], p.carattere, h); return q ? reg((strati ? ponti(q, h) : q).translate([0, y])) : null; };
        const mk = (k) => { const c1 = r1 ? cap * k : 0, c2 = r2 ? Math.max(5.5, cap * 0.6) * k : 0; return U(riga(r1, c1, 0), riga(r2, c2, r1 ? -0.75 * (c1 + c2) - 0.5 : 0)); };
        let q = r1 || r2 ? mk(1) : null;
        if (q) {
          const posto = (h) => { const cy = tondo ? -W / 2 + W * 0.09 + bordo + h / 2 : -Hq / 2 + bordo + 2 + h / 2, giu = cy - h / 2, largo = tondo ? 2 * Math.sqrt(Math.max(0, (W / 2 - bordo - 1) ** 2 - giu * giu)) : W - 2 * bordo - 6; return { cy, largo }; };
          let b = bnd(q), o = posto(b.h);
          if (b.w > o.largo) { q = mk(o.largo / b.w * 0.97); b = bnd(q); o = posto(b.h); if (b.w > o.largo) { const f = o.largo / b.w; q = reg(q.scale([f, f])); b = bnd(q); } notes.push('~Scritta della targhetta rimpicciolita per farla stare'); }
          hb = o.cy + b.h / 2 + 2.5 + Hq / 2;
          testo = reg(q.translate([-(b.x0 + b.x1) / 2, o.cy - (b.y0 + b.y1) / 2]));
        }
      }

      // ---- scala: il lato lungo della parte con la mappa copre il lato dell'area ----
      const L = Math.min(+p.latoM, M.lato), hm = Hq - hb, s = (tondo ? W : Math.max(W, hm)) / L;
      if (+p.latoM > M.lato + 0.5 && !finta) notes.push(`La mappa scaricata è di ${fmt(M.lato)} m: per ${fmt(+p.latoM)} m premi di nuovo Scarica mappa`);
      const g = { W, Hq, tondo, s, xc: 0, yc: tondo ? 0 : hb / 2, hb, bordo, c, livelli: ril ? 8 : 24 };
      if (p.nord) { const r = Math.max(7, Math.min(12, W * 0.035)); g.nord = tondo ? { x: 0, y: W / 2 - bordo - r, r } : { x: W / 2 - bordo - r, y: Hq / 2 - bordo - r, r }; testo = U(testo, freccia(g)); }
      const A = sagoma(g), Z = prepara(M, p, g), { R, W: acqua, V: verde, C, CF, liv } = Z;
      const cAcqua = !vuoto(acqua), cVerde = !vuoto(verde);

      // ---- tessere, quando il quadro non sta nel piatto ----
      const M0 = 6, nx = W > bed - M0 ? Math.ceil(W / (bed - M0 - 12)) : 1, ny = Hq > bed - M0 ? Math.ceil(Hq / (bed - M0 - 12)) : 1, nT = nx * ny;
      // dispari: i fogli alternati hanno i tagli spostati di 12 mm, così ogni giunto è coperto dal foglio sopra
      const dividi = (m, dispari) => {
        if (nT === 1) return [{ m, n: '' }];
        const out = [], sp = dispari === null ? 0 : dispari ? 6 : -6, taglio = (i, n, l) => (i === 0 ? -l / 2 - 5 : i === n ? l / 2 + 5 : -l / 2 + l * i / n + sp);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const q = reg(m.intersect(box(taglio(i, nx, W) + (i ? 0.05 : 0), taglio(j, ny, Hq) + (j ? 0.05 : 0), -5, taglio(i + 1, nx, W) - (i + 1 < nx ? 0.05 : 0), taglio(j + 1, ny, Hq) - (j + 1 < ny ? 0.05 : 0), 500)));
          if (!q.isEmpty()) out.push({ m: q, n: ` ${'ABCDEFGH'[i]}${ny - j}` });
        }
        return out;
      };
      // fonte dei dati, incisa dietro
      const firma = (m) => {
        const q0 = T.textCS([soloIgm ? 'Mappa (C) IGM - DBSN' : 'Mappa (C) OpenStreetMap contributors' + (igm ? ', IGM' : '')], 'tondo', 4); if (!q0 || finta) return m;
        const larg = Math.min(W / nx, tondo ? W * 0.7 : W) - 14, b = bnd(q0), f = Math.min(1, larg / b.w), cx = nx % 2 ? 0 : W / nx / 2, cy = ny % 2 ? 0 : -Hq / ny / 2;
        return sub(m, EXT(reg(reg(q0.scale([-f, f])).translate([cx, cy])), -1, 0.3));
      };

      const col = { base: p.colBase, acqua: p.colAcqua, verde: p.colVerde, terreno: p.colTerreno, strade: p.colStrade };
      let ztop, tutto = [], fogli = [], staccati = 0;     // tutto: solidi montati, per appoggiare il segnaposto
      if (strati) {
        // dall'alto in basso: i pezzetti staccati di un foglio non si incollano a mano, salgono dal fondo come i palazzi
        // (e bucano i fogli sotto). Quelli delle strade si tolgono: sotto c'è il terreno.
        const PICCOLO = 400, def = [];
        if (cAcqua) def.push(['Acqua', col.acqua, A]);
        if (cVerde) def.push(['Verde', col.verde, D(A, D(acqua, R))]);
        def.push(['Terreno', col.terreno, D(A, D(U(acqua, verde), R))], ['Strade', col.strade, R]);
        const sopra = [], colonne = [];
        let pieno = CF;
        for (let i = def.length - 1; i >= 0; i--) {
          const [nome, colore, area] = def[i], q = apri(D(area, OFF(pieno, c)), 0.4);
          if (vuoto(q)) { sopra.unshift(null); continue; }
          const l = q.decompose().map(reg).map(k => ({ k, a: k.area() })).sort((x, y) => y.a - x.a), tieni = l.filter((x, j) => !j || x.a >= PICCOLO), via = l.filter((x, j) => j && x.a < PICCOLO && x.a >= 1);
          if (via.length && nome !== 'Strade') { const u = reg(CrossSection.compose(via.map(x => x.k))); colonne.push({ i, c: u }); pieno = U(pieno, u); }
          staccati += tieni.length - 1;
          sopra.unshift({ nome, colore, c: tieni.length === 1 ? tieni[0].k : reg(CrossSection.compose(tieni.map(x => x.k))) });
        }
        if (sopra.some(q => !q)) throw new Error('un foglio resta vuoto: allarga il quadro o riduci l\'area');
        const zt = tb + (sopra.length - 1) * t;
        ztop = tb + sopra.length * t;
        const base = [EXT(A, 0, tb), EXT(CF, tb, zt), ...colonne.map(q => EXT(q.c, tb, tb + (q.i + 1) * t))];
        // dal livello più basso in su; ognuno parte da quello sotto
        let z = tb;
        for (const l of liv.slice().reverse()) { base.push(EXT(l.c, z, ztop + l.h)); z = ztop + l.h; }
        const fondo = firma(SU(base));
        tutto.push(fondo);
        for (const q of dividi(fondo, false)) parts.push({ name: 'Foglio 1 Fondo e palazzi' + q.n, m: q.m, role: 'body', color: col.base });
        sopra.forEach((f, i) => {
          const m = EXT(i === sopra.length - 1 && testo ? D(f.c, testo) : f.c, tb + i * t, tb + (i + 1) * t);
          tutto.push(m); fogli.push(f.nome.toLowerCase());
          for (const q of dividi(m, i % 2 === 0)) parts.push({ name: `Foglio ${i + 2} ${f.nome}${q.n}`, m: q.m, role: 'body', color: f.colore });
        });
        if (staccati) notes.push(`~${staccati === 1 ? 'Un pezzo dei fogli è staccato' : staccati + ' pezzi dei fogli sono staccati'} dal resto (isole tra strade, acqua o verde): si ${staccati === 1 ? 'incolla' : 'incollano'} a parte, guardando l'anteprima`);
      } else {
        const colP = p.colP === 'strade' ? 'strade' : 'terreno';
        const CT = U(C, liv.map(l => l.c)), areaR = D(D(R, CT), testo), areaW = D(D(acqua, R), CT), areaV = D(D(D(verde, R), acqua), CT), aree4 = { strade: areaR, acqua: areaW, verde: areaV }, sol = {};
        ztop = tb + t;
        if (ril) {
          const E = rilievo(M, g, +p.exagT), Zm = tb + E.alto + 200, Ta = reg(E.solido(tb).intersect(EXT(A, 0, Zm))), Tt = reg(E.solido(tb + t).intersect(EXT(A, 0, Zm))), pelle = sub(Tt, Ta);
          for (const [k, a] of Object.entries(aree4)) if (!vuoto(a)) sol[k] = reg(pelle.intersect(EXT(a, 0, Zm)));
          const tolte = SU([...Object.values(sol)]);
          sol.terreno = tolte ? sub(Tt, tolte) : Tt;
          const B = SU(liv.map(l => reg(E.solido(tb + t + l.h).intersect(EXT(l.c, 0, Zm)))));
          if (B) { if (colP === 'terreno') sol.terreno = SU([sol.terreno, B]); else { sol.terreno = sub(sol.terreno, B); sol.strade = SU([sol.strade, sub(B, Ta)]); sol.terreno = SU([sol.terreno, Ta]); } }
          info.push(['Rilievo', `${fmt(E.dis)} m di dislivello, ${fmt(E.alto)} mm nel quadro (× ${fmt(+p.exagT)})`]);
          if (E.alto > 60) notes.push('Il rilievo supera i 60 mm: abbassa l\'esagerazione del terreno');
          if (E.alto < 1) notes.push('~Qui il terreno è quasi piatto: il rilievo si vede appena');
        } else {
          for (const [k, a] of Object.entries(aree4)) if (!vuoto(a)) sol[k] = EXT(a, tb, ztop);
          const resto = D(A, U(areaR, areaW, areaV, CT)), B = [];
          let z = tb;
          for (const l of liv.slice().reverse()) { B.push(EXT(l.c, z, ztop + l.h)); z = ztop + l.h; }
          sol.terreno = SU([EXT(A, 0, tb), EXT(resto, tb, ztop), ...(colP === 'terreno' ? B : [])]);
          if (colP === 'strade' && B.length) sol.strade = SU([sol.strade, ...B]);
        }
        sol.terreno = firma(sol.terreno);
        const nomi = { terreno: colP === 'terreno' ? 'Terreno e palazzi' : 'Terreno', strade: colP === 'strade' ? 'Strade e palazzi' : 'Strade', verde: 'Verde', acqua: 'Acqua' };
        for (const k of ['terreno', 'strade', 'verde', 'acqua']) {
          if (!sol[k] || sol[k].isEmpty()) continue;
          tutto.push(sol[k]); fogli.push(nomi[k].toLowerCase());
          for (const q of dividi(sol[k], null)) parts.push({ name: nomi[k] + q.n, m: q.m, role: 'body', color: col[k], group: 'Quadro' + q.n });
        }
      }

      // ---- segnaposto: appoggiato in alto, sopra i palazzi vicini, con un gambo fino al punto ----
      const colX = strati ? p.colSegna : col.strade, colC = strati ? p.colCornice : col.strade;
      if (p.segnaposto && p.segnaposto !== 'nessuno') {
        const d = +p.dimSegna, o = Array.isArray(p.posSegna) ? p.posSegna : [0, 0], x = g.xc + (+o[0] || 0), y = g.yc + (+o[1] || 0);
        // sotto i 10 mm si assottigliano anche gambo, punta e spessore, se no il gambo sporge dalla figura
        const rg = Math.min(1.5, Math.max(0.5, d * 0.15)), sp = Math.min(2, Math.max(0.8, d * 0.3));
        const icona = p.segnaposto === 'cuore'
          ? cs([Array.from({ length: 72 }, (_, i) => { const a = 2 * Math.PI * i / 72; return [16 * Math.sin(a) ** 3 * d / 32, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2) * d / 32]; }).reverse()])
          : D(reg(CrossSection.hull([cerchio(0, 0, rg + 0.2 * Math.min(1, d / 10), 24), cerchio(0, d * 0.62, d * 0.36)])), d >= 5 ? cerchio(0, d * 0.62, d * 0.14) : null);
        const qui = reg(icona.translate([x, y]));
        if (vuoto(D(OFF(cerchio(x, y, 2), 0.5), A))) {
          const alto = (area, se) => { const col3 = EXT(area, 0, 500); let z = se; for (const m of tutto) { const q = reg(m.intersect(col3)); if (!q.isEmpty()) z = Math.max(z, q.boundingBox().max[2]); } return z; };
          const zp = alto(cerchio(x, y, rg, 24), ztop), zi = Math.max(zp, alto(OFF(qui, 0.4), zp)), gambo = zi - zp > 0.3;
          const m = SU([EXT(qui, zi, zi + sp), gambo ? EXT(cerchio(x, y, rg, 24), zp, zi + 0.5) : null]);
          parts.push({ name: 'Segnaposto', m, print: reg(m.rotate([180, 0, 0])), role: 'body', color: colX });
          info.push(['Segnaposto', gambo ? `con un gambo di ${fmt(zi - zp)} mm: si incolla nel punto e resta sopra i palazzi vicini` : 'si incolla piatto nel punto']);
        } else notes.push('Il segnaposto è fuori dal quadro: riportalo dentro con le frecce');
      }

      // ---- cornice ----
      if (p.cornice) {
        const wc = +p.largCornice, tasca = OFF(A, 0.3), fuori = OFF(tasca, wc, tondo ? 'Round' : 'Miter'), zb = ril ? -1.6 : 0, zf = ril ? tb + t + 2 : Math.max(ztop + 1.8, 5.2);
        let m = ril ? SU([EXT(D(fuori, tasca), zb, zf), EXT(D(fuori, OFF(A, -4)), zb, -0.1)]) : SU([EXT(D(fuori, tasca), zb, zf), EXT(D(fuori, OFF(A, -2)), ztop + 0.2, zf)]);
        const gancio = p.gancio && wc >= 14, yg = Hq / 2 + 0.3 + (wc - 11.2) / 2 + 3.9, xg = tondo ? [0] : [-W / 4, W / 4];
        if (gancio) for (const x of xg) {
          const e = cerchio(x, yg, 3.9), su = (r) => reg(CrossSection.hull([cerchio(x, yg, r), cerchio(x, yg + 3.4, r)]));
          m = sub(m, SU([EXT(e, zb - 1, zb + 4.2), EXT(su(2.2), zb - 1, zb + 4.2), EXT(su(3.9), zb + 1.4, zb + 4.2)]));
        }
        const est = bnd(fuori), gira = (q) => (ril ? q : reg(q.rotate([180, 0, 0]))), agg = (q, n, r = 0) => { if (!q.isEmpty()) parts.push({ name: 'Cornice' + n, m: q, print: gira(r ? reg(q.rotate([0, 0, r])) : q), role: 'body', color: colC }); };
        let nC = 1;
        if (est.w <= bed - M0 && est.h <= bed - M0) agg(m, '');
        else if (tondo) {
          // spicchi centrati in alto (il gancio sta in mezzo al primo), girati con la corda in orizzontale
          const r = est.w / 2; nC = 4; while (2 * r * Math.sin(Math.PI / nC) > bed - 12) nC++;
          for (let k = 0; k < nC; k++) {
            const a = Math.PI / 2 + 2 * Math.PI * k / nC, h = Math.PI / nC - 0.05 / r, F = 2 * r;
            agg(reg(m.intersect(EXT(cs([[[0, 0], [F * Math.cos(a - h), F * Math.sin(a - h)], [F * Math.cos(a + h), F * Math.sin(a + h)]]]), -5, 100))), ` ${k + 1}`, 90 - a * 180 / Math.PI);
          }
        } else {
          // quattro lati tagliati a 45°, divisi ancora se più lunghi del piatto
          nC = 0;
          const X = est.x1, Y = est.y1, k = wc + 5, g2 = 0.05;
          const lati = [['sopra', [[-X, Y], [-X + k, Y - k], [X - k, Y - k], [X, Y]], 0], ['sotto', [[-X, -Y], [X, -Y], [X - k, -Y + k], [-X + k, -Y + k]], 0], ['sinistra', [[-X, -Y], [-X + k, -Y + k], [-X + k, Y - k], [-X, Y]], 1], ['destra', [[X, -Y], [X, Y], [X - k, Y - k], [X - k, -Y + k]], 1]];
          for (const [n, poly, ax] of lati) {
            const a = S.areaDi(poly) < 0 ? poly.reverse() : poly, len = ax ? 2 * Y : 2 * X, q = Math.ceil(len / (bed - 12)), pezzo = OFF(cs([a]), -g2);
            for (let i = 0; i < q; i++) {
              const u0 = -len / 2 + len * i / q + g2, u1 = -len / 2 + len * (i + 1) / q - g2, w = ax ? RECT(-X - 9, u0, X + 9, u1) : RECT(u0, -Y - 9, u1, Y + 9);
              agg(reg(m.intersect(EXT(I(pezzo, w), -5, 100))), ` ${n}${q > 1 ? ' ' + (i + 1) : ''}`); nC++;
            }
          }
        }
        info.push(['Cornice', `${fmt(est.w)} × ${fmt(est.h)} mm, ${nC === 1 ? 'un pezzo' : nC + ' pezzi da incollare'}; ${ril ? 'il quadro si appoggia da davanti' : 'il quadro entra da dietro'}${gancio ? `. ${tondo ? 'Un\'asola' : `Due asole a ${fmt(W / 2)} mm tra loro`} dietro per viti con testa fino a 7 mm e gambo fino a 4 mm` : ''}`]);
        if (p.gancio && !gancio) notes.push('Per le asole la cornice deve essere larga almeno 14 mm: non le ho messe');
      }

      // ---- scheda ----
      const alt = Math.max(ztop, ...tutto.map(m => m.boundingBox().max[2]));
      const testa = [];
      testa.push(['Luogo', finta ? 'città inventata, solo d\'esempio: cerca un luogo e scarica la sua mappa' : `${M.nome || 'coordinate'} (${M.lat.toFixed(5)}, ${M.lon.toFixed(5)}), dati del ${M.data.split('-').reverse().join('/')}`]);
      testa.push(['Quadro', `${tondo ? 'Ø ' + fmt(W) : fmt(W) + ' × ' + fmt(Hq)} mm, alto ${fmt(alt)} mm; ${fmt(L)} m di città, scala 1:${Math.round(1000 / s / 10) * 10}`]);
      if (p.palazzi) testa.push(['Palazzi', Z.nP ? `${Z.nP}${Z.senza ? `; ${Z.senza} senza altezza nei dati, messi a ${fmt(+p.hStd)} m` : ''}` : 'nessuno in quest\'area']);
      if (strati) {
        testa.push(['Ordine di montaggio', `dal basso: ${['fondo con i palazzi', ...fogli].map((f, i) => `${i + 1} ${f}`).join(' → ')}`]);
        testa.push(['Come si monta', `foglio 1 sul tavolo coi palazzi in su; gli altri si infilano dall'alto, in ordine di numero, finché toccano quello sotto. Prova tutto a secco, poi un velo di colla.${p.segnaposto && p.segnaposto !== 'nessuno' ? ' Poi il segnaposto.' : ''}${p.cornice ? ' Per ultima la cornice: si cala da davanti e il quadro resta nella sua battuta' : ''}`]);
        testa.push(['Spessori', `fondo ${fmt(tb)} mm, fogli ${fmt(t)} mm l'uno; un colore per foglio, ognuno su un piatto suo (gioco dei fori ${String(c).replace('.', ',')} mm per lato)`]);
      } else testa.push(['Filamenti', `${fogli.length}: ${fogli.join(' · ')} (una parte per filamento nel 3MF)`], ['Stampa', 'serve una stampante multicolore (AMS, MMU…)']);
      if (nT > 1) testa.push(['Tessere', `${nT} (${nx} × ${ny})${strati ? ', con i giunti dei fogli sfalsati di 12 mm: ogni foglio tiene unite le tessere di quello sotto' : ', da incollare di fianco'}. A1 è in alto a sinistra`]);
      const manca = [p.acqua && !cAcqua && 'acqua', p.verde && !cVerde && 'verde'].filter(Boolean);
      if (manca.length) notes.push(`~In quest'area non c'è ${manca.join(' né ')}: ${strati ? 'niente foglio' : 'colore non usato'}`);
      if (s * 6.5 < 0.8 && p.strade !== 'nessuna' && p.strade !== 'principali') notes.push('~A questa scala le vie sono più larghe del vero e mangiano i palazzi: prova solo le strade principali o un\'area più piccola');
      if (!finta) info.push(['Dati', `© ${[soloIgm ? '' : 'OpenStreetMap contributors', igm ? 'IGM (DBSN)' : ''].filter(Boolean).join(' e ')}, licenza ODbL (inciso dietro)`]);
      for (const n of notes) info.push(['Nota', n]);
      return { parts, info: testa.concat(info), view: [-0.25, -0.8, 1], bed, piattiColore: true };
    }
    return { mappa };
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
