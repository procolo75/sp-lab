// Analisi degli sbalzi e scelta dell'orientamento di stampa.
// Una faccia è a sbalzo quando guarda verso il basso più dell'angolo massimo (misurato dalla verticale).
// Le facce a sbalzo vicine formano zone; una zona stretta (fori orizzontali, piccoli ponti) si stampa lo stesso.
(function (root) {
  const SS = root.SS;
  const { dot, norm } = SS;

  // dati per triangolo: normale, area, vicini lungo i lati
  function prep(mesh) {
    const { pos, tri } = mesh, T = tri.length / 3;
    const nrm = new Float32Array(T * 3), area = new Float32Array(T), nb = new Int32Array(T * 3).fill(-1);
    const edges = new Map(), nv = pos.length / 3;
    for (let t = 0; t < T; t++) {
      const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      area[t] = l / 2; if (l > 0) { nrm[t * 3] = nx / l; nrm[t * 3 + 1] = ny / l; nrm[t * 3 + 2] = nz / l; }
      for (let k = 0; k < 3; k++) {
        const p = tri[t * 3 + k], q = tri[t * 3 + (k + 1) % 3];
        const key = p < q ? p * nv + q : q * nv + p, o = edges.get(key);
        if (o === undefined) edges.set(key, t * 3 + k);
        else { nb[t * 3 + k] = (o / 3) | 0; nb[o] = t; }
      }
    }
    return { mesh, nrm, area, nb, T };
  }

  // Zone a sbalzo misurate su una griglia nel piano del piatto: le facce a sbalzo si proiettano, le celle coperte
  // formano zone, e la larghezza di una zona è il diametro del cerchio più grande che ci sta dentro.
  // Non dipende da come è fatta la mesh (triangoli minuscoli, superfici irregolari, modelli semplificati).
  let GRID = new Uint8Array(0), DIST = new Uint16Array(0), COMP = new Int32Array(0);
  function zones(P, u, strict, flags, bridge, minArea, island, h) {
    const { mesh: { pos, tri }, nrm, area, nb } = P;
    const [e1, e2] = SS.basis(u);
    const n = strict.length, X = new Float32Array(n * 6);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const t = strict[i];
      for (let k = 0; k < 3; k++) {
        const v = tri[t * 3 + k] * 3, x = pos[v] * e1[0] + pos[v + 1] * e1[1] + pos[v + 2] * e1[2], y = pos[v] * e2[0] + pos[v + 1] * e2[1] + pos[v + 2] * e2[2];
        X[i * 6 + k * 2] = x; X[i * 6 + k * 2 + 1] = y;
      }
    }
    // limiti sui valori già arrotondati a Float32, se no un vertice sul bordo cade fuori dalla griglia
    for (let k = 0; k < n * 6; k += 2) {
      const x = X[k], y = X[k + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const ext = Math.max(x1 - x0, y1 - y0);
    const cs = Math.max(ext / 600, Math.min(0.5, Math.max(0.15, bridge / 8)));
    const W = Math.ceil((x1 - x0) / cs) + 3, H = Math.ceil((y1 - y0) / cs) + 3, N = W * H;
    if (GRID.length < N) { GRID = new Uint8Array(N); DIST = new Uint16Array(N); COMP = new Int32Array(N); }
    const g = GRID, dist = DIST, comp = COMP;
    g.fill(0, 0, N);
    const cell = (x, y) => (Math.floor((y - y0) / cs) + 1) * W + Math.floor((x - x0) / cs) + 1;
    const centroidCell = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const ax = X[i * 6], ay = X[i * 6 + 1], bx = X[i * 6 + 2], by = X[i * 6 + 3], cx = X[i * 6 + 4], cy = X[i * 6 + 5];
      const cc = cell((ax + bx + cx) / 3, (ay + by + cy) / 3); centroidCell[i] = cc;
      g[cc] = 1; g[cell(ax, ay)] = 1; g[cell(bx, by)] = 1; g[cell(cx, cy)] = 1;
      const i0 = Math.floor((Math.min(ax, bx, cx) - x0) / cs) + 1, i1 = Math.floor((Math.max(ax, bx, cx) - x0) / cs) + 1;
      const j0 = Math.floor((Math.min(ay, by, cy) - y0) / cs) + 1, j1 = Math.floor((Math.max(ay, by, cy) - y0) / cs) + 1;
      if (i1 - i0 < 1 && j1 - j0 < 1) continue;
      const d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(d) < 1e-12) continue;
      const sg = d > 0 ? 1 : -1, eps = -1e-9;
      for (let j = j0; j <= j1; j++) {
        const py = y0 + (j - 1 + 0.5) * cs;
        for (let ii = i0; ii <= i1; ii++) {
          const px = x0 + (ii - 1 + 0.5) * cs;
          const w0 = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) * sg, w1 = ((cx - bx) * (py - by) - (cy - by) * (px - bx)) * sg, w2 = ((ax - cx) * (py - cy) - (ay - cy) * (px - cx)) * sg;
          if (w0 >= eps && w1 >= eps && w2 >= eps) g[j * W + ii] = 1;
        }
      }
    }
    // distanza dal bordo (chamfer 3-4) e zone collegate (8 vicini)
    const BIG = 65000;
    for (let k = 0; k < N; k++) dist[k] = g[k] ? BIG : 0;
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (!dist[k]) continue; dist[k] = Math.min(dist[k], dist[k - 1] + 3, dist[k - W] + 3, dist[k - W - 1] + 4, dist[k - W + 1] + 4); }
    for (let j = H - 2; j >= 1; j--) for (let i = W - 2; i >= 1; i--) { const k = j * W + i; if (!dist[k]) continue; dist[k] = Math.min(dist[k], dist[k + 1] + 3, dist[k + W] + 3, dist[k + W + 1] + 4, dist[k + W - 1] + 4); }
    comp.fill(-1, 0, N);
    const cmax = [], stack = [];
    for (let k = 0; k < N; k++) {
      if (!g[k] || comp[k] >= 0) continue;
      const id = cmax.length; let mx = 0; comp[k] = id; stack.push(k);
      while (stack.length) {
        const q = stack.pop(); if (dist[q] > mx) mx = dist[q];
        for (const o of [q - 1, q + 1, q - W, q + W, q - W - 1, q - W + 1, q + W - 1, q + W + 1]) if (g[o] && comp[o] < 0) { comp[o] = id; stack.push(o); }
      }
      cmax.push(mx);
    }
    const carea = new Float64Array(cmax.length);
    for (let i = 0; i < n; i++) { const t = strict[i], c = -(nrm[t * 3] * u[0] + nrm[t * 3 + 1] * u[1] + nrm[t * 3 + 2] * u[2]); carea[comp[centroidCell[i]]] += area[t] * c; }
    // una zona che contiene un punto più basso di tutto quello che ha intorno comincia nel vuoto: non è un ponte, vuole i supporti
    const forced = new Uint8Array(cmax.length);
    if (island) for (let i = 0; i < n; i++) { const t = strict[i]; if (island[tri[t * 3]] || island[tri[t * 3 + 1]] || island[tri[t * 3 + 2]]) forced[comp[centroidCell[i]]] = 1; }
    // ponte o mensola? Lungo il bordo della zona si guarda dove va la superficie accanto: in un ponte (soffitto di un foro,
    // trave tra due appoggi) scende verso il materiale sotto da tutti e due i lati; in una mensola (palco, coda, orecchio)
    // da un lato risale: lì sotto c'è il vuoto. Solo i ponti si stampano senza supporti.
    const inStrict = new Uint8Array(P.T); for (let i = 0; i < n; i++) inStrict[strict[i]] = 1;
    const upL = new Float64Array(cmax.length), allL = new Float64Array(cmax.length);
    for (let i = 0; i < n; i++) {
      const t = strict[i], id = comp[centroidCell[i]];
      for (let k = 0; k < 3; k++) {
        const g = nb[t * 3 + k]; if (g < 0 || inStrict[g]) continue;
        const a = tri[t * 3 + k], b = tri[t * 3 + (k + 1) % 3];
        let o = tri[g * 3]; if (o === a || o === b) o = tri[g * 3 + 1]; if (o === a || o === b) o = tri[g * 3 + 2];
        const L = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
        allL[id] += L; if (h[o] > (h[a] + h[b]) / 2) upL[id] += L;
      }
    }
    const isBridge = (id) => allL[id] > 0 && upL[id] < allL[id] * 0.25;
    const okC = cmax.map((mx, id) => carea[id] < minArea || (!forced[id] && isBridge(id) && Math.max(1, 2 * mx / 3 - 1) * cs <= bridge));
    let bad = 0, tolerated = 0;
    for (let i = 0; i < n; i++) {
      const t = strict[i], id = comp[centroidCell[i]], a = area[t] * -(nrm[t * 3] * u[0] + nrm[t * 3 + 1] * u[1] + nrm[t * 3 + 2] * u[2]);
      if (okC[id]) { flags[t] = 1; tolerated += a; } else { flags[t] = 2; bad += a; }
    }
    return { bad, tolerated };
  }

  // vertici da cui il pezzo comincia a mezz'aria: più bassi di tutti i vicini (anche come pianoro di vertici alla stessa
  // altezza), con le facce intorno che guardano in giù, e sopra il primo strato. Una fossetta su una faccia che guarda in su
  // è più bassa dei vicini ma ha il materiale sotto: non conta.
  function islands(P, u, h, hBed) {
    const { mesh: { tri }, nrm, area, T } = P, nv = h.length, eps = 1e-3;
    const low = new Uint8Array(nv), vn = new Float32Array(nv), par = new Int32Array(nv);
    for (let i = 0; i < nv; i++) par[i] = i;
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let t = 0; t < T; t++) {
      const c = (nrm[t * 3] * u[0] + nrm[t * 3 + 1] * u[1] + nrm[t * 3 + 2] * u[2]) * area[t];
      for (let k = 0; k < 3; k++) {
        const a = tri[t * 3 + k], b = tri[t * 3 + (k + 1) % 3];
        vn[a] += c;
        if (h[b] < h[a] - eps) low[a] = 1; else if (h[a] < h[b] - eps) low[b] = 1; else { const ra = find(a), rb = find(b); if (ra !== rb) par[ra] = rb; }
      }
    }
    const plLow = new Uint8Array(nv), plDown = new Float32Array(nv);
    for (let i = 0; i < nv; i++) { const r = find(i); if (low[i]) plLow[r] = 1; plDown[r] += vn[i]; }
    let out = null;
    for (let i = 0; i < nv; i++) {
      const r = find(i);
      if (plLow[r] || h[i] <= hBed || plDown[r] >= 0) continue;
      (out || (out = new Uint8Array(nv)))[i] = 1;
    }
    return out;
  }

  // flags per triangolo: 0 normale, 1 sbalzo tollerato, 2 sbalzo che vuole i supporti, 3 sul piatto
  function analyze(P, u, opts = {}) {
    const angle = opts.angle ?? 45, bridge = opts.bridge ?? 5, layer0 = opts.layer0 ?? 0.4;
    const { mesh: { pos, tri }, nrm, area, nb, T } = P;
    u = norm(u);
    const nv = pos.length / 3, h = new Float32Array(nv);
    let hmin = Infinity, hmax = -Infinity;
    for (let i = 0; i < nv; i++) { const v = pos[i * 3] * u[0] + pos[i * 3 + 1] * u[1] + pos[i * 3 + 2] * u[2]; h[i] = v; if (v < hmin) hmin = v; if (v > hmax) hmax = v; }
    const lim = -Math.sin(angle * Math.PI / 180);
    const flags = new Uint8Array(T), strict = [];
    let contact = 0;
    for (let t = 0; t < T; t++) {
      const c = nrm[t * 3] * u[0] + nrm[t * 3 + 1] * u[1] + nrm[t * 3 + 2] * u[2];
      const top = Math.max(h[tri[t * 3]], h[tri[t * 3 + 1]], h[tri[t * 3 + 2]]);
      if (c < -0.999 && top < hmin + 0.05) { flags[t] = 3; contact += area[t]; continue; }
      if (c < lim) { if (top < hmin + layer0) flags[t] = 1; else strict.push(t); }
    }
    const island = islands(P, u, h, hmin + layer0);
    let bad = 0, tolerated = 0;
    if (strict.length) ({ bad, tolerated } = zones(P, u, strict, flags, bridge, opts.minArea ?? 2, island, h));
    // punte che scendono nel vuoto con le pareti meno ripide dell'angolo (coni, gocce): cominciano a mezz'aria lo stesso
    if (island) for (let t = 0; t < T; t++) {
      if (flags[t]) continue;
      if (island[tri[t * 3]] || island[tri[t * 3 + 1]] || island[tri[t * 3 + 2]]) { flags[t] = 2; bad += area[t]; }
    }
    return { u, bad, tolerated, contact, height: hmax - hmin, flags };
  }

  // maxFace: la faccia piana più grande su cui il pezzo può appoggiare; senza appoggio il pezzo non si stampa
  function cost(r, opts = {}, maxFace = Infinity) {
    const minContact = Math.min(opts.minContact ?? 25, maxFace * 0.3), bedH = opts.bedH ?? 250;
    return r.bad * 10 + (r.contact < minContact ? 1e5 + (minContact - r.contact) * 50 : 0) + r.height * 0.3 - Math.min(r.contact, 5000) * 0.002 + (r.height > bedH ? 1e5 : 0);
  }

  // orientamenti candidati: le facce dell'inviluppo convesso (su cui il pezzo può appoggiare) più i 6 assi
  function candidates(m, extra = []) {
    const hull = m.hull(), hm = SS.toMesh(hull); SS.free(hull);
    const H = prep(hm), groups = [];
    for (let t = 0; t < H.T; t++) {
      if (H.area[t] <= 0) continue;
      const n = [H.nrm[t * 3], H.nrm[t * 3 + 1], H.nrm[t * 3 + 2]];
      let g = groups.find(g => dot(g.n, n) > 0.9995);
      if (!g) { g = { n, a: 0 }; groups.push(g); }
      g.a += H.area[t];
    }
    groups.sort((a, b) => b.a - a.a);
    const out = []; out.maxFace = groups.length ? groups[0].a : 0;
    const push = (u) => { u = norm(u); if (!out.some(o => dot(o, u) > 0.9995)) out.push(u); };
    for (const u of extra) push(u);
    for (const g of groups.slice(0, 14)) push([-g.n[0], -g.n[1], -g.n[2]]);
    for (const u of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]) push(u);
    return out;
  }

  // miglior orientamento: u = direzione del modello che va verso l'alto in stampa
  function bestOrientation(m, P, opts = {}, extra = []) {
    let best = null;
    const cs = candidates(m, extra);
    for (const u of cs) {
      const r = analyze(P, u, opts); r.cost = cost(r, opts, cs.maxFace);
      if (!best || r.cost < best.cost) best = r;
    }
    return best;
  }

  Object.assign(SS, { prep, analyze, cost, candidates, bestOrientation });
})(typeof globalThis !== 'undefined' ? globalThis : this);
