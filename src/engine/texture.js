// Texture in rilievo: il modello si rimaglia fine (refineToLength) e ogni vertice si sposta lungo la normale
// di profondità × motivo × peso (le zone protette e il pennello abbassano il peso). Lo spostamento dipende solo
// dalla posizione del vertice, quindi la superficie resta chiusa come prima.
(function (root) {
  const SS = root.SS, TX = () => root.SPTEX;

  // risoluzione: lati dei triangoli ≈ dimensione del motivo / RES (i motivi fitti ne vogliono di più)
  const RES = { maglia: 14, magliadoppia: 18, fuzzy: 24, pietra: 10, nido: 12, rigato: 10, diamanti: 10, puntini: 12, intreccio: 24, lunare: 14, carbonio: 24, legno: 12, immagine: 32 };

  // ---- maglia fine con normali per vertice e angoli delle facce, in cache per lunghezza dei lati
  function prepare(base, L, cap) {
    const A = base.surfaceArea(), nTri0 = base.numTri();
    let len = Math.max(L, Math.sqrt(2.31 * A / cap)), m = null;
    for (let k = 0; k < 4; k++) {
      m = base.refineToLength(len);
      if (m.numTri() <= cap * 1.15 || m.numTri() <= nTri0 * 1.05) break;
      const f = Math.sqrt(m.numTri() / cap) * 1.05; m.delete(); m = null; len *= f;
    }
    const mesh = SS.toMesh(m); m.delete();
    const { pos, tri } = mesh, nV = pos.length / 3, nT = tri.length / 3;
    const nrm = new Float32Array(nV * 3), fz = new Float32Array(nT);
    for (let t = 0; t < nT; t++) {
      const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;   // lungo 2 × area: pesa per area
      for (const v of [a, b, c]) { nrm[v] += nx; nrm[v + 1] += ny; nrm[v + 2] += nz; }
      fz[t] = nz / (Math.hypot(nx, ny, nz) || 1);
    }
    for (let i = 0; i < nV; i++) { const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1; nrm[i * 3] /= l; nrm[i * 3 + 1] /= l; nrm[i * 3 + 2] /= l; }
    const b = SS.meshBounds(mesh);
    return { L: len, wanted: L, pos, tri, nrm, fz, min: b.min, max: b.max, nV, nT };
  }

  // peso del motivo su ogni vertice: 1 = texture piena, 0 = liscio
  function weights(P, o, dabs) {
    const { pos, tri, fz, nV, nT, min } = P, w = new Float32Array(nV).fill(1);
    // facce protette per angolo: tutti i loro vertici restano fermi (la faccia resta piana)
    const cb = Math.cos((o.angBottom ?? 30) * Math.PI / 180), ct = Math.cos((o.angTop ?? 30) * Math.PI / 180);
    if (o.protBottom || o.protTop) for (let t = 0; t < nT; t++) {
      const z = fz[t];
      if ((o.protBottom && z < -cb) || (o.protTop && z > ct)) { w[tri[t * 3]] = 0; w[tri[t * 3 + 1]] = 0; w[tri[t * 3 + 2]] = 0; }
    }
    // fascia liscia sopra il piatto: il primo strato resta pulito
    if (o.protBottom && o.margin > 0) {
      const z0 = min[2] + o.margin, z1 = z0 + Math.max(0.4, o.margin);
      for (let i = 0; i < nV; i++) { const z = pos[i * 3 + 2]; if (z < z1) w[i] *= z <= z0 ? 0 : SPTEXs(z0, z1, z); }
    }
    // pennello: tocchi in ordine (dipingi / cancella), con bordo sfumato
    if (dabs && dabs.length) {
      const N = dabs.length / 5;
      let rmax = 0; for (let k = 0; k < N; k++) rmax = Math.max(rmax, dabs[k * 5 + 3]);
      const cs = Math.max(0.5, rmax), grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
      for (let k = 0; k < N; k++) {
        const gx = Math.floor(dabs[k * 5] / cs), gy = Math.floor(dabs[k * 5 + 1] / cs), gz = Math.floor(dabs[k * 5 + 2] / cs), kk = key(gx, gy, gz);
        (grid.get(kk) || grid.set(kk, []).get(kk)).push(k);
      }
      const apply = o.brushMode === 'apply', cand = [];
      for (let i = 0; i < nV; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], gx = Math.floor(x / cs), gy = Math.floor(y / cs), gz = Math.floor(z / cs);
        cand.length = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const l = grid.get(key(gx + a, gy + b, gz + c)); if (l) for (const k of l) cand.push(k); }
        let paint = 0;
        if (cand.length) {
          cand.sort((p, q) => p - q);
          for (const k of cand) {
            const r = dabs[k * 5 + 3], d = Math.hypot(x - dabs[k * 5], y - dabs[k * 5 + 1], z - dabs[k * 5 + 2]);
            if (d >= r) continue;
            const f = 1 - SPTEXs(r * 0.6, r, d);
            paint = dabs[k * 5 + 4] > 0 ? paint + (1 - paint) * f : paint * (1 - f);
          }
        }
        w[i] *= apply ? paint : 1 - paint;
      }
    } else if (o.brushMode === 'apply') w.fill(0);
    return w;
  }
  function SPTEXs(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  // altezza del motivo per ogni vertice, secondo la mappatura
  function heights(P, o, img) {
    const T = TX(), pat = T.byId[o.pattern] || T.byId.maglia;
    const { pos, nrm, nV, min, max } = P, h = new Float32Array(nV);
    const sx = Math.max(0.2, o.sx), sy = Math.max(0.2, o.linked ? o.sx * (pat.aspect || 1) : o.sy);
    const cx = (min[0] + max[0]) / 2, cy = (min[1] + max[1]) / 2, cz = (min[2] + max[2]) / 2;
    const ang = (o.rot || 0) * Math.PI / 180, cr = Math.cos(ang), sr = Math.sin(ang), wl = o.righe ?? 0.3;
    const f2 = pat.id === 'immagine' ? T.imageSampler(img, o.invert, o.contrast) : pat.fn;
    const s2 = (a, b) => { const ra = a * cr - b * sr, rb = a * sr + b * cr; return f2(ra / sx, rb / sy, wl); };
    if (pat.kind === '3d') {
      for (let i = 0; i < nV; i++) {
        const x = pos[i * 3] - cx, y = pos[i * 3 + 1] - cy, z = pos[i * 3 + 2] - cz;
        h[i] = pat.fn((x * cr - y * sr) / sx, (x * sr + y * cr) / sx, z / sy, wl);
      }
      return h;
    }
    const map = o.map || 'tri';
    // raggio medio per cilindro e sfera: le ripetizioni intorno diventano un numero intero (niente cucitura)
    let R = 0;
    if (map === 'cyl' || map === 'sph') {
      let n = 0;
      for (let i = 0; i < nV; i += 7) { const x = pos[i * 3] - cx, y = pos[i * 3 + 1] - cy, z = map === 'sph' ? pos[i * 3 + 2] - cz : 0; R += Math.hypot(x, y, z); n++; }
      R = Math.max(1, R / Math.max(1, n));
    }
    const nrep = Math.max(1, Math.round(2 * Math.PI * R / sx)), arc = nrep * sx;
    for (let i = 0; i < nV; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
      if (map === 'plane') {
        const ax = o.planeAxis || 'y';
        h[i] = ax === 'z' ? s2(x - cx, y - cy) : ax === 'x' ? s2(y - cy, z - min[2]) : s2(x - cx, z - min[2]);
      } else if (map === 'cyl' || map === 'sph') {
        const th = Math.atan2(y - cy, x - cx), a = (th / (2 * Math.PI) + 0.5) * arc;
        const b = map === 'cyl' ? z - min[2] : Math.atan2(z - cz, Math.hypot(x - cx, y - cy)) * R;
        let v = s2(a, b);
        if (map === 'cyl') { const wc = SPTEXs(0.6, 0.85, Math.abs(nz)); if (wc > 0) v = v * (1 - wc) + s2(x - cx, y - cy) * wc; }
        h[i] = v;
      } else {
        // triplanare: tre proiezioni fuse secondo la normale (esponente alto = poche zone sfumate)
        let wx = nx * nx * nx * nx, wy = ny * ny * ny * ny, wz = nz * nz * nz * nz; wx *= wx; wy *= wy; wz *= wz;
        const s = wx + wy + wz || 1; wx /= s; wy /= s; wz /= s;
        let v = 0;
        if (wx > 0.01) v += wx * s2(y - cy, z - min[2]);
        if (wy > 0.01) v += wy * s2(x - cx, z - min[2]);
        if (wz > 0.01) v += wz * s2(x - cx, y - cy);
        h[i] = v / ((wx > 0.01 ? wx : 0) + (wy > 0.01 ? wy : 0) + (wz > 0.01 ? wz : 0) || 1);
      }
    }
    return h;
  }

  // posizioni spostate + pesi (per colorare le zone protette nell'anteprima)
  function displace(P, o, dabs, img) {
    const h = heights(P, o, img), w = weights(P, o, dabs), { pos, nrm, nV } = P;
    const out = new Float32Array(pos.length), dep = o.depth || 0, off = o.dir === 'in' ? 1 : o.dir === 'mid' ? 0.5 : 0;
    for (let i = 0; i < nV; i++) {
      const d = dep * (h[i] - off) * w[i];
      out[i * 3] = pos[i * 3] + nrm[i * 3] * d; out[i * 3 + 1] = pos[i * 3 + 1] + nrm[i * 3 + 1] * d; out[i * 3 + 2] = pos[i * 3 + 2] + nrm[i * 3 + 2] * d;
    }
    return { pos: out, w };
  }

  // lunghezza dei lati voluta per il motivo scelto
  const wantedL = (o) => { const sx = Math.max(0.2, o.sx), sy = o.linked ? sx : Math.max(0.2, o.sy); return Math.max(0.12, Math.min(sx, sy) / (RES[o.pattern] || 12)); };

  // controllo finale: solido chiuso con manifold, appoggiato sul piano
  function finalize(pos, tri) {
    const { Manifold, Mesh } = SS.W;
    let m = null, ok = false, vol = 0;
    try { m = new Manifold(new Mesh({ numProp: 3, vertProperties: pos, triVerts: tri })); ok = m.status && m.status() === 'NoError' || (m.status && m.status().value === 0); vol = m.volume(); } catch (e) { ok = false; }
    if (m) m.delete();
    let zmin = Infinity; for (let i = 2; i < pos.length; i += 3) if (pos[i] < zmin) zmin = pos[i];
    const p2 = new Float32Array(pos); for (let i = 2; i < p2.length; i += 3) p2[i] -= zmin;
    return { mesh: { pos: p2, tri }, ok, vol };
  }

  Object.assign(SS, { tex: { prepare, weights, heights, displace, wantedL, finalize, RES } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
