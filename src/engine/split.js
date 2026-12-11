// Tagli: applicazione (con i fori dei perni) e ricerca automatica (beam search sui piani candidati).
// Un taglio è { n: normale unitaria, d: distanza dall'origine, seed: punto sul piano dentro la sezione | null }.
// Con seed il taglio divide solo il pezzo che contiene quel punto; senza seed divide tutti i pezzi che attraversa.
(function (root) {
  const SS = root.SS;
  const { dot, norm, basis, free, section, interiorPoint, toWorld, inside } = SS;

  function extent(m, n) {
    const b = m.boundingBox(); let lo = Infinity, hi = -Infinity;
    for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) { const v = x * n[0] + y * n[1] + z * n[2]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return [lo, hi];
  }
  // range preciso lungo n (sui vertici)
  function meshExtent(mesh, n) {
    let lo = Infinity, hi = -Infinity; const p = mesh.pos;
    for (let i = 0; i < p.length; i += 3) { const v = p[i] * n[0] + p[i + 1] * n[1] + p[i + 2] * n[2]; if (v < lo) lo = v; if (v > hi) hi = v; }
    return [lo, hi];
  }

  // quali pezzi taglia questo taglio
  function targets(pieces, cut) {
    const crossing = pieces.filter(p => { const [lo, hi] = extent(p.m, cut.n); return lo < cut.d && hi > cut.d; });
    if (!cut.seed || crossing.length <= 1) return crossing;
    const [e1, e2] = basis(cut.n), sx = dot(e1, cut.seed), sy = dot(e2, cut.seed);
    let best = null, bestD = Infinity;
    for (const p of crossing) {
      const cs = section(p.m, cut.n, cut.d);
      if (!cs.isEmpty()) {
        if (inside(cs.toPolygons(), sx, sy)) { free(cs); return [p]; }
        const b = cs.bounds(), dx = Math.max(b.min[0] - sx, 0, sx - b.max[0]), dy = Math.max(b.min[1] - sy, 0, sy - b.max[1]), dd = Math.hypot(dx, dy);
        if (dd < bestD) { bestD = dd; best = p; }
      }
      free(cs);
    }
    return best ? [best] : [];
  }

  // corpi che si toccano o stanno a meno di gap mm (snodi stampati già montati: maglie, cerniere, mani nella palla)
  // restano un pezzo solo: separati non si rimontano. Ritorna [{ m, n: quanti corpi }]; i manifold passati sono consumati.
  const JOINT_GAP = 0.6;
  function groupBodies(ms, gap = JOINT_GAP) {
    if (ms.length < 2) return ms.map(m => ({ m, n: 1 }));
    const bb = ms.map(m => m.boundingBox()), par = ms.map((_, i) => i);
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const a = bb[i], b = bb[j];
      if ([0, 1, 2].some(k => a.min[k] > b.max[k] + gap || b.min[k] > a.max[k] + gap)) continue;
      if (find(i) !== find(j) && ms[i].minGap(ms[j], gap) < gap) par[find(j)] = find(i);
    }
    const groups = new Map();
    ms.forEach((m, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(m); });
    return [...groups.values()].map(g => {
      if (g.length === 1) return { m: g[0], n: 1 };
      const m = SS.W.Manifold.compose(g); free(...g);
      return { m, n: g.length };
    });
  }
  // gruppo di corpi (snodato): si stampa come nel file, senza girarlo e senza tagli automatici
  const isGroup = (p) => (p.n || 1) > 1;

  // pezzi di partenza: i corpi del modello o, se è a colori, i corpi di ogni colore (ext = filamento)
  function rootPieces(base, parts) {
    // le briciole sotto mezzo mm³ (resti del modello o dell'alleggerimento) non sono pezzi
    if (!parts) {
      const all = base.decompose(), big = all.filter(m => m.volume() > 0.5), keep = big.length ? big : all;
      free(...all.filter(m => !keep.includes(m)));
      return groupBodies(keep).map(g => ({ m: g.m, n: g.n, ext: 0, name: '' }));
    }
    return parts.flatMap((p, src) => groupBodies(p.m.decompose().filter(m => { const ok = m.volume() > 0.5; if (!ok) free(m); return ok; })).map(g => ({ m: g.m, n: g.n, ext: p.ext, name: p.name || '', src })));
  }

  // ---------------- incastri tra pezzi che si toccano (colori o parti diverse) ----------------
  // facce piane di un pezzo, raggruppate per piano: [{ n (verso fuori), d, area }]
  function planarFaces(m) {
    const P = SS.prep(SS.toMesh(m)), { mesh: { pos, tri }, nrm, area, T } = P, groups = new Map();
    for (let t = 0; t < T; t++) {
      if (!(area[t] > 0)) continue;
      const n = [nrm[t * 3], nrm[t * 3 + 1], nrm[t * 3 + 2]], i = tri[t * 3] * 3, d = n[0] * pos[i] + n[1] * pos[i + 1] + n[2] * pos[i + 2];
      const key = n.map(v => Math.round(v * 200)).join(',') + ',' + Math.round(d * 10);
      let g = groups.get(key); if (!g) { g = { n, d, area: 0 }; groups.set(key, g); }
      g.area += area[t];
    }
    return [...groups.values()].sort((a, b) => b.area - a.area);
  }
  // due pezzi di colori (o parti) diversi che si toccano su una faccia piana: perno attaccato a uno, foro nell'altro.
  // Il perno va sul pezzo che in stampa ha quella faccia più rivolta in su (così il perno cresce dritto senza supporti);
  // il foro sull'altro, anche se è la faccia che appoggia sul piatto. Ritorna l'elenco degli incastri fatti.
  function contactJoints(pieces, opts) {
    const o = opts.pins, out = [];
    if (!o || !o.on || pieces.length < 2) return out;
    const { Manifold } = SS.W, ov = opts.overhang || {};
    const rHole = (o.diam + o.gioco) / 2 * SS.HEX, wall = o.parete ?? 1.2;
    const bb = pieces.map(p => p.m.boundingBox()), ups = new Map();
    const upOf = (p) => { if (!ups.has(p)) ups.set(p, orientPiece(p.m, SS.prep(SS.toMesh(p.m)), ov, p.n).u); return ups.get(p); };
    const label = (p) => (p.name ? p.name.replace(/\.(stl|obj|3mf)$/i, '') + ' ' : '') + (p.ext ? `colore ${p.ext}` : '');
    for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
      const A = pieces[i], B = pieces[j];
      if (A.src === B.src || A.src === undefined) continue;
      if ([0, 1, 2].some(k => bb[i].min[k] > bb[j].max[k] + 0.3 || bb[j].min[k] > bb[i].max[k] + 0.3)) continue;
      if (A.m.minGap(B.m, 0.3) >= 0.3) continue;
      const [S, L] = A.m.volume() <= B.m.volume() ? [A, B] : [B, A];
      let done = null;
      for (const pl of planarFaces(S.m).filter(g => g.area >= 15).slice(0, 8)) {
        const cS = section(S.m, pl.n, pl.d - 0.2), cL = section(L.m, pl.n, pl.d + 0.2), cs = cS.intersect(cL), area = cs.area();
        free(cS, cL);
        if (area < 15) { free(cs); continue; }
        // pl.n esce da S ed entra in L
        const upS = dot(pl.n, upOf(S)), upL = -dot(pl.n, upOf(L));
        const peg = upS > upL + 0.1 ? S : L, hole = peg === S ? L : S, nIn = peg === S ? pl.n : pl.n.map(v => -v);
        const want = o.numero > 0 ? o.numero : area > 3000 ? 3 : area > 500 ? 2 : 1;
        // il foro (più 0,4 mm in fondo) deve stare tutto dentro il pezzo, con la parete intorno
        const depths = [o.lunghezza / 2, o.lunghezza * 0.375, o.lunghezza / 4].filter(v => v >= 2.5);
        const test = (x, y) => {
          const c = SS.toWorld(pl.n, pl.d, x, y), dep = SS.holeDepth(hole.m, c, nIn, rHole, wall, depths.map(v => v + 0.4));
          return dep ? { c, depth: dep - 0.4 } : null;
        };
        const pts = [];
        for (const ci of cs.decompose()) { if (ci.area() >= 10) pts.push(...SS.placePoints(ci, rHole, wall, want, test)); free(ci); }
        free(cs);
        const RT = SS.transpose(SS.basis(nIn)), pegs = [], holes = [];
        let len = 0;
        for (const p of pts) {
          holes.push(Manifold.cylinder(p.depth + 0.6, rHole, rHole, 6).translate([0, 0, -0.2]).transform(SS.mat4(RT, p.c)));
          pegs.push(SS.pegSolid(o, p.c, nIn, p.depth)); len = Math.max(len, p.depth);
        }
        if (!pegs.length) { done = { a: label(S), b: label(L), area, pins: 0, warn: 'si toccano ma il pezzo è troppo sottile per il foro: va incollato' }; break; }
        const H = Manifold.union(holes), Pg = Manifold.union(pegs);
        const hm = hole.m.subtract(H), pm = peg.m.add(Pg);
        free(H, Pg, hole.m, peg.m, ...holes, ...pegs); hole.m = hm; peg.m = pm;
        done = { a: label(peg), b: label(hole), area, pins: pegs.length, length: len, warn: o.numero > 0 && pegs.length < want ? `${want} perni chiesti, ne stanno ${pegs.length}` : '' };
        break;
      }
      out.push(done || { a: label(S), b: label(L), area: 0, pins: 0, warn: 'si toccano su una superficie curva: niente incastro, va incollato' });
    }
    return out;
  }

  // applica i tagli in ordine; ritorna i pezzi e, per ogni taglio, la sezione e i perni messi
  function applyCuts(base, cuts, opts = {}) {
    const minVol = opts.minVol ?? 1;
    let pieces = rootPieces(base, opts.parts);
    const contacts = contactJoints(pieces, opts);
    const joints = [];
    cuts.forEach((cut0, ci) => {
      const cut = { ...cut0, n: norm(cut0.n) };
      const joint = { cut: ci, area: 0, pins: [], pieces: 0, warn: '' };
      for (const P of targets(pieces, cut)) {
        const cs = section(P.m, cut.n, cut.d), area = cs.area();
        if (area < 1e-3) { free(cs); continue; }
        joint.area += area;
        let m = P.m, holes = null;
        if (opts.pins && opts.pins.on) {
          const r = SS.makePins(P.m, cs, cut.n, cut.d, opts.pins);
          holes = r.solid; joint.pins.push(...r.pins); joint.want = (joint.want || 0) + r.want; joint.islands = (joint.islands || []).concat(r.islands);
          if (holes) m = P.m.subtract(holes);
        }
        free(cs, holes);
        const [a, b] = m.splitByPlane(cut.n, cut.d);
        const comps = [...a.decompose(), ...b.decompose()];
        free(a, b); if (m !== P.m) free(m);
        const keep0 = comps.filter(c => { const ok = c.volume() > minVol; if (!ok) free(c); return ok; });
        if (keep0.length < 2) { free(...keep0); continue; }
        // un taglio a mano su un pezzo snodato: le maglie che restano insieme restano un gruppo
        const keep = isGroup(P) ? groupBodies(keep0) : keep0.map(m => ({ m, n: 1 }));
        free(P.m);
        pieces = pieces.filter(p => p !== P).concat(keep.map(c => ({ m: c.m, n: c.n, ext: P.ext, name: P.name, src: P.src })));
        joint.pieces++;
      }
      if (!joint.pieces) joint.warn = 'non taglia nessun pezzo';
      else if (opts.pins && opts.pins.on && !joint.pins.length) joint.warn = 'sezione troppo piccola o sottile per i perni: va incollato';
      else if (opts.pins && opts.pins.on && opts.pins.numero > 0 && joint.pins.length < joint.want) {
        const is = joint.islands, k = opts.pins.numero;
        joint.warn = is.length > 1
          ? `il taglio passa per ${is.length} parti separate: perni ${is.map(i => i.got).join(' + ')} (ne hai chiesti ${k} per parte); dove sono meno la sezione è troppo piccola o sottile`
          : `${k} perni chiesti, ne stanno ${joint.pins.length}: il resto della sezione è troppo sottile o troppo vicino al bordo`;
      }
      joints.push(joint);
    });
    return { pieces, joints, contacts };
  }

  // ---------------- ricerca automatica ----------------
  // orientamento di stampa: il migliore, ma i gruppi snodati restano come nel file (i giochi degli snodi sono pensati in Z)
  function orientPiece(m, P, opts, n) {
    if ((n || 1) <= 1) return SS.bestOrientation(m, P, opts);
    const r = SS.analyze(P, [0, 0, 1], opts); r.cost = SS.cost(r, opts); return r;
  }
  function evalPiece(m, opts, n = 1) {
    const mesh = SS.toMesh(m), P = SS.prep(mesh);
    return { m, n, P, best: orientPiece(m, P, opts, n), vol: m.volume() };
  }
  function stateScore(pieces, cuts, opts) {
    let s = 0;
    for (const p of pieces) s += p.best.bad * 10 + p.best.cost * 0.01;
    s += (pieces.length - 1) * (opts.piecePenalty ?? 150);
    for (const c of cuts) if (c.area < (opts.minSection ?? 60)) s += 200;    // taglio piccolo: incastro debole
    return s;
  }

  // gruppi di normali delle facce che vogliono i supporti (pesati per area)
  function badNormals(p, k = 2) {
    const { nrm, area, T } = p.P, f = p.best.flags, groups = [];
    for (let t = 0; t < T; t++) {
      if (f[t] !== 2) continue;
      const n = [nrm[t * 3], nrm[t * 3 + 1], nrm[t * 3 + 2]];
      let g = groups.find(g => dot(g.n, n) > 0.97);
      if (!g) { g = { n, a: 0 }; groups.push(g); }
      g.a += area[t];
    }
    return groups.sort((a, b) => b.a - a.a).slice(0, k).map(g => g.n);
  }
  // livelli lungo n dove stanno le facce a sbalzo: tagliare lì stacca la parte a sbalzo
  function badLevels(p, n, k = 3) {
    const { mesh: { pos, tri }, area, T } = p.P, f = p.best.flags, lv = [];
    for (let t = 0; t < T; t++) {
      if (f[t] !== 2) continue;
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < 3; j++) { const i = tri[t * 3 + j] * 3, v = pos[i] * n[0] + pos[i + 1] * n[1] + pos[i + 2] * n[2]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      lv.push({ lo, hi, a: area[t] });
    }
    lv.sort((a, b) => a.lo - b.lo);
    const cl = [];
    for (const l of lv) { const c = cl[cl.length - 1]; if (c && l.lo <= c.hi + 1) { c.hi = Math.max(c.hi, l.hi); c.a += l.a; } else cl.push({ ...l }); }
    return cl.sort((a, b) => b.a - a.a).slice(0, k).flatMap(c => [c.lo, c.hi]);
  }
  function candidatePlanes(p, opts) {
    const ns = [];
    const push = (n) => { n = norm(n); if (n[0] + n[1] + n[2] < 0) n = [-n[0], -n[1], -n[2]]; if (!ns.some(o => Math.abs(dot(o, n)) > 0.985)) ns.push(n); };
    [[1, 0, 0], [0, 1, 0], [0, 0, 1], p.best.u, ...badNormals(p)].forEach(push);
    const S = opts.samples ?? 8, out = [];
    for (const n of ns) {
      const [lo, hi] = meshExtent(p.P.mesh, n), span = hi - lo;
      if (span < 4) continue;
      const ds = [];
      for (let k = 1; k <= S; k++) ds.push(lo + span * k / (S + 1));
      for (const v of badLevels(p, n)) ds.push(v, v - 0.3, v + 0.3);
      const seen = [];
      for (const d of ds) if (d > lo + 1.5 && d < hi - 1.5 && !seen.some(s => Math.abs(s - d) < 0.25)) { seen.push(d); out.push({ n, d }); }
    }
    return out;
  }

  function search(base, opts = {}, progress = () => {}) {
    const t0 = Date.now(), limit = (opts.timeLimit ?? 60) * 1000;
    const maxCuts = opts.maxCuts ?? 4, beamW = opts.beam ?? 3, tolBad = opts.tolBad ?? 1;
    // per la ricerca basta un modello semplificato
    // per la ricerca basta un modello più leggero, ma con tolleranza bassa: semplificando troppo cambiano gli sbalzi
    // e lo si usa solo se vede gli stessi sbalzi dell'originale (semplificando, una superficie può spezzarsi in strisce che sembrano stampabili)
    const badOf = (m) => { let b = 0; for (const c of m.decompose()) { if (c.volume() > 1) b += SS.bestOrientation(c, SS.prep(SS.toMesh(c)), opts).bad; free(c); } return b; };
    let proxy = base;
    if (!opts.parts && base.numTri() > 150000 && base.simplify) {
      const ref = badOf(base);
      for (const tol of [0.04, 0.02, 0.06, 0.01]) {
        const s = base.simplify(tol), b = badOf(s);
        if (s.numTri() < base.numTri() * 0.8 && Math.abs(b - ref) <= Math.max(10, ref * 0.1)) { proxy = s; break; }
        free(s);
      }
    }
    const total = proxy.volume(), minVol = Math.max(opts.minPieceVol ?? 300, total * 0.003);
    const created = new Set();
    // a colori: si alleggeriscono i pezzi pesanti uno per uno (come il modello intero qui sopra)
    const lighter = (m) => {
      if (!m.simplify) return m;
      for (const tol of [0.02, 0.05, 0.1, 0.2]) { if (m.numTri() <= 60000) break; const t = m.simplify(tol); free(m); m = t; }
      return m;
    };
    const roots = (opts.parts ? rootPieces(base, opts.parts).map(p => ({ m: lighter(p.m), n: p.n })) : groupBodies(proxy.decompose().filter(m => { const ok = m.volume() > 0.5; if (!ok) free(m); return ok; })))
      .filter(p => { const ok = p.m.volume() > 1; if (!ok) free(p.m); return ok; }).map(p => { created.add(p.m); return evalPiece(p.m, opts, p.n); });
    const root = { pieces: roots, cuts: [] }; root.score = stateScore(root.pieces, root.cuts, opts);
    let best = root, beam = [root], evals = 0, stoppedForTime = false;
    const totalWork = maxCuts;

    for (let depth = 0; depth < maxCuts; depth++) {
      const children = [];
      for (const s of beam) {
        const worst = s.pieces.filter(p => !isGroup(p) && p.best.bad > tolBad).sort((a, b) => b.best.bad - a.best.bad).slice(0, 2);
        for (const p of worst) {
          for (const pl of candidatePlanes(p, opts)) {
            if (Date.now() - t0 > limit) { stoppedForTime = true; break; }
            const cs = section(p.m, pl.n, pl.d), area = cs.area();
            if (area < 5) { free(cs); continue; }
            const [sx, sy] = interiorPoint(cs); free(cs);
            const [a, b] = p.m.splitByPlane(pl.n, pl.d);
            const comps = [...a.decompose(), ...b.decompose()]; free(a, b);
            // servono almeno due pezzi veri; qualche frammento in più (capita con i pezzi colorati) conta solo come pezzo in più
            const vols = comps.map(c => c.volume()).sort((x, y) => y - x);
            if (comps.length < 2 || vols[1] < minVol || vols.slice(2).reduce((a, v) => a + v, 0) > vols[1] * 0.5) { free(...comps); continue; }
            // niente fette: un pezzo vero più sottile di minThick lungo il taglio non regge i perni e non si incolla bene
            const minThick = opts.minThick ?? 8;
            if (comps.some(c => { const v = c.volume(); if (v < vols[1] * 0.999) return false; const [lo, hi] = extent(c, pl.n); return hi - lo < minThick; })) { free(...comps); continue; }
            comps.forEach(c => created.add(c));
            const np = comps.map(c => evalPiece(c, opts)); evals++;
            const cut = { n: pl.n, d: pl.d, seed: toWorld(pl.n, pl.d, sx, sy), area };
            const st = { pieces: s.pieces.filter(q => q !== p).concat(np), cuts: s.cuts.concat([cut]) };
            st.score = stateScore(st.pieces, st.cuts, opts); st.fresh = np;
            children.push(st);
            // tiene in memoria solo le prove migliori: le altre si liberano subito (i modelli pesanti finirebbero la memoria)
            if (children.length > beamW * 4) {
              children.sort((x, y) => x.score - y.score);
              for (const c of children.splice(beamW * 2)) for (const q of c.fresh) { free(q.m); created.delete(q.m); }
            }
          }
          progress({ fase: 'ricerca', taglio: depth + 1, di: totalWork, prove: evals, migliore: best.score, frac: Math.min(0.97, Math.max(depth / totalWork, (Date.now() - t0) / limit)) });
        }
      }
      if (!children.length) break;
      children.sort((a, b) => a.score - b.score);
      // beam: i migliori, evitando doppioni quasi uguali
      const nb = [];
      for (const c of children) { if (nb.length >= beamW) break; if (!nb.some(o => Math.abs(o.score - c.score) < 1e-6)) nb.push(c); }
      beam = nb;
      if (beam[0].score < best.score) best = beam[0];
      // libera i manifold che non servono più
      const alive = new Set();
      for (const s of beam.concat([best])) for (const p of s.pieces) alive.add(p.m);
      for (const m of created) if (!alive.has(m)) { free(m); created.delete(m); }
      if (stoppedForTime || !beam.some(s => s.pieces.some(p => !isGroup(p) && p.best.bad > tolBad))) break;
    }
    const result = {
      cuts: best.cuts.map(c => ({ n: c.n, d: c.d, seed: c.seed })),
      score: best.score, pieces: best.pieces.length,
      // lo sbalzo dei pezzi snodati non conta: si stampano come li ha pensati chi li ha disegnati
      bad: best.pieces.reduce((s, p) => s + (isGroup(p) ? 0 : p.best.bad), 0), rootBad: root.pieces.reduce((s, p) => s + (isGroup(p) ? 0 : p.best.bad), 0),
      groups: root.pieces.filter(isGroup).length,
      evals, stoppedForTime, ms: Date.now() - t0,
    };
    for (const m of created) free(m);
    if (proxy !== base) free(proxy);
    return result;
  }

  // ---------------- taglio con un clic ----------------
  // p: punto cliccato sulla superficie, ns: normale della superficie lì. Fra i piani che passano dal punto e "entrano" nel
  // pezzo (cioè contengono più o meno la normale) sceglie quello con la sezione più piccola, misurata solo sul tratto di
  // sezione che contiene il punto: cliccando alla base di un cappello o su un collo taglia di traverso nella strozzatura.
  function cutAt(m, p, ns, progress = () => {}) {
    ns = norm(ns);
    const pin = [p[0] - ns[0] * 0.4, p[1] - ns[1] * 0.4, p[2] - ns[2] * 0.4];
    const [a, b] = basis(ns);
    const measure = (n) => {
      const d = dot(n, pin), cs = section(m, n, d);
      if (cs.isEmpty()) { free(cs); return Infinity; }
      const [e1, e2] = basis(n), x = dot(e1, pin), y = dot(e2, pin);
      let area = Infinity;
      for (const c of cs.decompose()) { if (area === Infinity && inside(c.toPolygons(), x, y)) area = c.area(); free(c); }
      free(cs);
      return area;
    };
    const dir = (th, tl) => { const t = th * Math.PI / 180, l = tl * Math.PI / 180; return norm([0, 1, 2].map(k => Math.cos(l) * (Math.cos(t) * a[k] + Math.sin(t) * b[k]) + Math.sin(l) * ns[k])); };
    let best = { area: Infinity, th: 0, tl: 0 }, done = 0;
    const tries = [];
    for (let th = 0; th < 180; th += 7.5) for (const tl of [0, 20, -20]) tries.push([th, tl]);
    for (const [th, tl] of tries) {
      const ar = measure(dir(th, tl)); if (ar < best.area) best = { area: ar, th, tl };
      if (++done % 8 === 0) progress({ fase: 'clic', frac: done / (tries.length + 25) });
    }
    if (best.area === Infinity) return null;
    // ritocco intorno al migliore
    for (let k = 0, step = [3.75, 10]; k < 2; k++, step = [step[0] / 2, step[1] / 2])
      for (const dth of [-step[0], 0, step[0]]) for (const dtl of [-step[1], 0, step[1]]) {
        if (!dth && !dtl) continue;
        const th = best.th + dth, tl = Math.max(-60, Math.min(60, best.tl + dtl)), ar = measure(dir(th, tl));
        if (ar < best.area) best = { area: ar, th, tl };
        done++;
      }
    let n = dir(best.th, best.tl); if (n[0] + n[1] + n[2] < 0) n = n.map(v => -v);
    return { n, d: dot(n, pin), seed: pin, area: best.area };
  }

  Object.assign(SS, { contactJoints, planarFaces, cutAt, extent, meshExtent, targets, groupBodies, isGroup, orientPiece, rootPieces, applyCuts, evalPiece, candidatePlanes, search });
})(typeof globalThis !== 'undefined' ? globalThis : this);
