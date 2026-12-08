// Import di STL (binario e ASCII) e 3MF (anche quelli di Bambu Studio / Anycubic Slicer Next / Orca,
// con gli oggetti in file separati). Risultato: un solo manifold con tutto il modello e, se il 3MF è a colori
// (parti con filamenti diversi), anche un solido per ogni colore.
(function (root) {
  const SS = root.SS;

  // ---- STL: triangoli "sciolti" (9 float per triangolo) ----
  function parseSTL(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (u8.length >= 84) {
      const n = dv.getUint32(80, true);
      if (84 + n * 50 === u8.length) {
        const soup = new Float32Array(n * 9);
        for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let k = 0; k < 9; k++) soup[i * 9 + k] = dv.getFloat32(o + k * 4, true); }
        return soup;
      }
    }
    const txt = new TextDecoder().decode(u8);
    const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g; const v = []; let m;
    while ((m = re.exec(txt))) v.push(+m[1], +m[2], +m[3]);
    if (!v.length || v.length % 9) throw new Error('STL non leggibile');
    return Float32Array.from(v);
  }

  // ---- ZIP (store e deflate) ----
  async function inflateRaw(data) {
    // fflate (JavaScript puro): Safari con la pagina aperta dal disco non legge gli stream di DecompressionStream
    if (root.fflate) return root.fflate.inflateSync(data);
    const ds = new DecompressionStream('deflate-raw');
    const out = new Response(new Blob([data]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  }
  async function unzip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('3MF non valido (non è uno zip)');
    let n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true);
    const files = new Map(), dec = new TextDecoder();
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
      const nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true);
      const name = dec.decode(u8.subarray(off + 46, off + 46 + nl));
      off += 46 + nl + xl + cl;
      const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const raw = u8.subarray(start, start + csize);
      if (!/\.model$|(model|project)_settings\.config$/i.test(name)) continue;   // servono i modelli e i colori delle parti
      files.set(name.replace(/^\/+/, ''), method === 0 ? raw : await inflateRaw(raw));
    }
    return files;
  }

  // ---- 3MF ----
  const attrs = (s) => { const o = {}; const re = /([\w:]+)\s*=\s*"([^"]*)"/g; let m; while ((m = re.exec(s))) o[m[1]] = m[2]; return o; };
  // matrice 3MF (12 numeri, vettore riga) -> funzione su punto, e composizione
  const IDT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const parseT = (s) => (s ? s.trim().split(/\s+/).map(Number) : IDT);
  const compose = (a, b) => {   // prima a, poi b
    const r = new Array(12);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      r[i * 3 + j] = (i < 3 ? 0 : b[9 + j]) + a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    }
    return r;
  };
  const UNITS = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };

  // colore dipinto a pennello di un triangolo (formato di PrusaSlicer/Bambu Studio: cifre esadecimali lette dalla fine;
  // ogni nodo ha 2 bit di suddivisione e 2 di stato, stato 3 = "leggi la cifra dopo e aggiungi 3"). Se il triangolo è
  // suddiviso vince il colore che ne copre di più. 0 = non dipinto, 1..n = filamento.
  const paintMemo = new Map();
  function paintState(str) {
    let r = paintMemo.get(str); if (r !== undefined) return r;
    let i = str.length - 1; const w = new Map();
    const nib = () => (i >= 0 ? parseInt(str[i--], 16) : 0);
    const node = (wt, depth) => {
      const c = nib(), split = c & 3, up = c >> 2;
      if (split && depth < 12) { for (let k = 0; k <= split; k++) node(wt / (split + 1), depth + 1); return; }
      const st = up === 3 ? nib() + 3 : up;
      w.set(st, (w.get(st) || 0) + wt);
    };
    try { node(1, 0); } catch (e) {}
    r = 0; let best = -1; for (const [st, x] of w) if (x > best) { best = x; r = st; }
    if (paintMemo.size < 100000) paintMemo.set(str, r);
    return r;
  }

  function parseModelFile(txt) {
    const objects = new Map();
    const reObj = /<object\b([^>]*)>([\s\S]*?)<\/object>/g; let m;
    while ((m = reObj.exec(txt))) {
      const a = attrs(m[1]), body = m[2], o = { id: a.id, name: a.name || '', type: a.type || 'model' };
      if (/<mesh\b/.test(body)) {
        const v = [], t = []; let k;
        const reV = /<vertex\b([^>]*?)\/?>/g; while ((k = reV.exec(body))) { const va = attrs(k[1]); v.push(+va.x, +va.y, +va.z); }
        const pc = []; let anyPaint = false;
        const reT = /<triangle\b([^>]*?)\/?>/g; while ((k = reT.exec(body))) {
          const ta = attrs(k[1]); t.push(+ta.v1, +ta.v2, +ta.v3);
          const pt = ta.paint_color || ta['slic3rpe:mmu_segmentation'];
          const st = pt ? paintState(pt) : 0; pc.push(st); if (st) anyPaint = true;
        }
        o.mesh = { v, t, paint: anyPaint ? Uint8Array.from(pc) : null };
      }
      o.components = [];
      const reC = /<component\b([^>]*?)\/?>/g; let c;
      while ((c = reC.exec(body))) { const ca = attrs(c[1]); o.components.push({ objectid: ca.objectid, path: (ca['p:path'] || '').replace(/^\/+/, ''), T: parseT(ca.transform) }); }
      objects.set(a.id, o);
    }
    const unit = UNITS[(attrs((txt.match(/<model\b([^>]*)>/) || ['', ''])[1]).unit || 'millimeter')] || 1;
    const items = []; const build = (txt.match(/<build\b[^>]*>([\s\S]*?)<\/build>/) || ['', ''])[1];
    const reI = /<item\b([^>]*?)\/?>/g; let it;
    while ((it = reI.exec(build))) { const ia = attrs(it[1]); if (ia.printable !== '0') items.push({ objectid: ia.objectid, T: parseT(ia.transform) }); }
    return { objects, items, unit };
  }

  // colori delle parti (formato di Bambu Studio, Anycubic Slicer Next e OrcaSlicer):
  // in Metadata/model_settings.config ogni oggetto ha il suo filamento ("extruder") e ogni parte può cambiarlo;
  // le parti hanno un tipo: normale, negativa (toglie materiale) o modificatore/blocco supporti (non è materiale)
  function readColorConfig(files) {
    const dec = new TextDecoder(), cfg = new Map(), colors = [];
    const f = [...files.keys()].find(k => /model_settings\.config$/i.test(k));
    if (f) {
      const txt = dec.decode(files.get(f)), reO = /<object\b([^>]*)>([\s\S]*?)<\/object>/g; let m;
      while ((m = reO.exec(txt))) {
        const body = m[2], head = body.split(/<part\b/)[0];
        const ext = +((head.match(/key="extruder"\s+value="(\d+)"/) || [])[1] || 0);
        const parts = new Map(), reP = /<part\b([^>]*)>([\s\S]*?)<\/part>/g; let p;
        while ((p = reP.exec(body))) {
          const pa = attrs(p[1]);
          parts.set(pa.id, { ext: +((p[2].match(/key="extruder"\s+value="(\d+)"/) || [])[1] || 0), subtype: pa.subtype || 'normal_part', name: (p[2].match(/key="name"\s+value="([^"]*)"/) || [])[1] || '' });
        }
        cfg.set(attrs(m[1]).id, { ext, parts });
      }
    }
    const ps = [...files.keys()].find(k => /project_settings\.config$/i.test(k));
    if (ps) {
      try { const j = JSON.parse(dec.decode(files.get(ps))); if (Array.isArray(j.filament_colour)) colors.push(...j.filament_colour.map(c => String(c).slice(0, 7))); } catch (e) {}
    }
    return { cfg, colors };
  }

  function parse3MF(files) {
    const dec = new TextDecoder();
    const parsed = new Map();
    let painted = false;
    const get = (path) => {
      if (!parsed.has(path)) {
        const f = files.get(path); let txt = f ? dec.decode(f) : null;
        if (txt && /paint_color="|slic3rpe:mmu_segmentation="/.test(txt)) painted = true;
        parsed.set(path, txt ? parseModelFile(txt) : null);
      }
      return parsed.get(path);
    };
    const rootPath = [...files.keys()].find(k => /^3D\/3dmodel\.model$/i.test(k)) || [...files.keys()].find(k => /\.model$/i.test(k));
    if (!rootPath) throw new Error('Nel 3MF non c\'è nessun modello');
    const { cfg, colors } = readColorConfig(files);
    const rootM = get(rootPath), out = [], names = [], parts = [];
    // part: la parte (componente di primo livello dell'oggetto) a cui vanno i triangoli
    const emit = (path, id, T, depth, part) => {
      const f = get(path); const o = f && f.objects.get(id);
      if (!o || depth > 8 || o.type === 'support' || o.type === 'solidsupport' || o.type === 'other') return;
      if (o.mesh) {
        const { v, t, paint } = o.mesh, dst = part.subtype === 'normal_part' ? out : null;
        for (let i = 0; i < t.length; i += 3) part.tc.push((paint && paint[i / 3]) || 0);
        for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) {
          const j = t[i + k] * 3, x = v[j], y = v[j + 1], z = v[j + 2];
          const X = x * T[0] + y * T[3] + z * T[6] + T[9], Y = x * T[1] + y * T[4] + z * T[7] + T[10], Z = x * T[2] + y * T[5] + z * T[8] + T[11];
          part.soup.push(X, Y, Z); if (dst) dst.push(X, Y, Z);
        }
      }
      for (const c of o.components) {
        let p = part;
        if (depth === 0) {   // ogni componente dell'oggetto è una parte, col suo colore
          const oc = cfg.get(id), pc = oc && oc.parts.get(c.objectid);
          p = { ext: (pc && pc.ext) || part.ext, subtype: pc ? pc.subtype : 'normal_part', name: (pc && pc.name) || part.name, soup: [], tc: [] };
          parts.push(p);
        }
        emit(c.path || path, c.objectid, compose(c.T, T), depth + 1, p);
      }
    };
    for (const it of rootM.items) {
      const o = rootM.objects.get(it.objectid); if (o && o.name) names.push(o.name);
      const oc = cfg.get(it.objectid), part = { ext: (oc && oc.ext) || 1, subtype: 'normal_part', name: (o && o.name) || '', soup: [], tc: [] };
      parts.push(part);
      emit(rootPath, it.objectid, it.T, 0, part);
    }
    const s = rootM.unit, soup = Float32Array.from(out);
    if (s !== 1) for (let i = 0; i < soup.length; i++) soup[i] *= s;
    const keep = parts.filter(p => p.soup.length && p.subtype !== 'modifier_part' && p.subtype !== 'support_blocker' && p.subtype !== 'support_enforcer')
      .map(p => { const f = Float32Array.from(p.soup); if (s !== 1) for (let i = 0; i < f.length; i++) f[i] *= s; const ext = p.ext || 1; return { ext, negative: p.subtype === 'negative_part', name: p.name, soup: f, tc: Uint8Array.from(p.tc, c => c || ext) }; });
    return { soup, names, parts: keep, colors, painted };
  }

  // ---- saldatura dei vertici: triangoli sciolti -> mesh indicizzata ----
  function weld(soup, tol) {
    const map = new Map(), pos = [], tri = new Uint32Array(soup.length / 3);
    const q = 1 / tol;
    for (let i = 0, n = soup.length / 3; i < n; i++) {
      const x = soup[i * 3], y = soup[i * 3 + 1], z = soup[i * 3 + 2];
      const key = Math.round(x * q) + ',' + Math.round(y * q) + ',' + Math.round(z * q);
      let id = map.get(key);
      if (id === undefined) { id = pos.length / 3; map.set(key, id); pos.push(x, y, z); }
      tri[i] = id;
    }
    // via i triangoli degeneri (due vertici uguali dopo la saldatura)
    const keep = [];
    for (let i = 0; i < tri.length; i += 3) { const a = tri[i], b = tri[i + 1], c = tri[i + 2]; if (a !== b && b !== c && a !== c) keep.push(a, b, c); }
    return { pos: Float32Array.from(pos), tri: Uint32Array.from(keep) };
  }

  function manifoldFromSoup(soup) {
    if (!soup.length) throw new Error('Il file non contiene triangoli');
    if (!SS.W) throw new Error('Il motore geometrico non è ancora pronto');
    let size = 0; for (let i = 0; i < soup.length; i++) size = Math.max(size, Math.abs(soup[i]));
    let lastErr;
    for (const tol of [1e-5, 1e-4, 1e-3, 5e-3]) {
      const mesh = weld(soup, Math.max(tol, size * 1e-7));
      try {
        let m = SS.fromMesh(mesh);
        if (m.status && m.status() !== 'NoError' && m.status().value !== 0) { SS.free(m); throw new Error('non manifold'); }
        if (m.isEmpty()) { SS.free(m); throw new Error('vuoto'); }
        if (m.volume() < 0) {   // triangoli girati al contrario
          SS.free(m);
          const t = mesh.tri; for (let i = 0; i < t.length; i += 3) { const x = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = x; }
          m = SS.fromMesh(mesh);
        }
        return { m, weldTol: tol };
      } catch (e) { lastErr = e; }
    }
    throw new Error('Il modello non è un solido chiuso (mesh non manifold: buchi o facce che si incrociano). Riparalo prima, per esempio con "Ripara" nello slicer, poi riprova.' + (lastErr ? ' [' + (lastErr.message || lastErr) + ']' : ''));
  }

  // dalle parti colorate ai solidi per colore: dove due parti si sovrappongono vince la più piccola (occhi, bottoni, scritte)
  function colorSolids(parts) {
    const { Manifold } = SS.W;
    const neg = parts.filter(p => p.negative), pos = parts.filter(p => !p.negative);
    const made = pos.map(p => {
      try { return { ext: p.ext, m: manifoldFromSoup(p.soup).m }; }
      catch (e) { throw new Error(`La parte "${p.name || 'senza nome'}" non è un solido chiuso: riparala nello slicer e riprova.`); }
    });
    const negM = neg.length ? Manifold.union(neg.map(p => manifoldFromSoup(p.soup).m)) : null;
    made.sort((a, b) => a.m.volume() - b.m.volume());
    let taken = null; const byExt = new Map();
    for (const p of made) {
      let m = p.m;
      if (taken) { const r = m.subtract(taken); const t = Manifold.union([taken, m]); SS.free(taken); taken = t; m = r; SS.free(p.m); }
      else taken = Manifold.union([m]);
      if (negM) { const r = m.subtract(negM); SS.free(m); m = r; }
      if (m.isEmpty() || m.volume() < 0.5) { SS.free(m); continue; }
      (byExt.get(p.ext) || byExt.set(p.ext, []).get(p.ext)).push(m);
    }
    SS.free(taken, negM);
    return [...byExt].sort((a, b) => a[0] - b[0]).map(([ext, ms]) => { const m = Manifold.union(ms); SS.free(...ms); return { ext, m }; });
  }

  // ---- colori dipinti a pennello: dalla pelle colorata ai solidi per colore ----
  // Come fa lo slicer, ogni punto interno prende il colore della superficie dipinta più vicina: su una griglia si calcola
  // la distanza da ogni colore (trasformata di distanza esatta), il confine tra due colori è dove le distanze si uguagliano.
  // Il solido di un colore è il modello intersecato con la sua zona: fuori la superficie resta quella originale.
  const BIG = 1e20;
  // distanza al quadrato dal punto "pieno" più vicino lungo una riga (Felzenszwalb–Huttenlocher), solo sui punti pieni
  function edt1(f, n, d, v, z) {
    let k = -1;
    for (let q = 0; q < n; q++) {
      if (f[q] >= BIG) continue;
      if (k < 0) { k = 0; v[0] = q; z[0] = -BIG; z[1] = BIG; continue; }
      let s;
      while (true) { const r = v[k]; s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); if (k > 0 && s <= z[k]) { k--; continue; } break; }
      k++; v[k] = q; z[k] = s; z[k + 1] = BIG;
    }
    if (k < 0) { for (let q = 0; q < n; q++) d[q] = BIG; return; }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
  }
  function edt3(F, nx, ny, nz) {
    const n = Math.max(nx, ny, nz), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const pass = (len, count, idx) => {
      for (let a = 0; a < count; a++) {
        for (let q = 0; q < len; q++) f[q] = F[idx(a, q)];
        edt1(f, len, d, v, z);
        for (let q = 0; q < len; q++) F[idx(a, q)] = d[q];
      }
    };
    pass(nx, ny * nz, (a, q) => a * nx + q);
    pass(ny, nx * nz, (a, q) => { const x = a % nx, zz = (a / nx) | 0; return x + nx * (q + ny * zz); });
    pass(nz, nx * ny, (a, q) => a + nx * ny * q);
  }
  function paintSolids(m, parts, progress = () => {}) {
    const { Manifold } = SS.W;
    const bb = m.boundingBox(), size = [0, 1, 2].map(k => bb.max[k] - bb.min[k]);
    let h = Math.max(Math.max(...size) / 170, 0.25);
    const pad = 3, dimsOf = () => size.map(v => Math.ceil(v / h) + 2 * pad + 1);
    let [nx, ny, nz] = dimsOf();
    while (nx * ny * nz > 6e6) { h *= 1.08; [nx, ny, nz] = dimsOf(); }
    const o = bb.min.map(v => v - pad * h), N = nx * ny * nz;
    const area = new Map(), fields = new Map();
    const field = (c) => { let F = fields.get(c); if (!F) { F = new Float32Array(N).fill(BIG); fields.set(c, F); area.set(c, 0); } return F; };
    const seed = (F, x, y, z) => {
      const i = Math.round((x - o[0]) / h), j = Math.round((y - o[1]) / h), k = Math.round((z - o[2]) / h);
      if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) F[i + nx * (j + ny * k)] = 0;
    };
    for (const p of parts) {
      const S = p.soup, tc = p.tc;
      for (let t = 0; t < tc.length; t++) {
        const F = field(tc[t]), b = t * 9;
        const ax = S[b], ay = S[b + 1], az = S[b + 2], ux = S[b + 3] - ax, uy = S[b + 4] - ay, uz = S[b + 5] - az, vx = S[b + 6] - ax, vy = S[b + 7] - ay, vz = S[b + 8] - az;
        const A = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
        area.set(tc[t], area.get(tc[t]) + A);
        const L = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz));
        const n = Math.min(64, Math.max(1, Math.ceil(L / h)));
        for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) {
          const u = (i + 1 / 3) / n, w = (j + 1 / 3) / n;
          seed(F, ax + u * ux + w * vx, ay + u * uy + w * vy, az + u * uz + w * vz);
        }
      }
    }
    const colors = [...fields.keys()];
    if (colors.length < 2) return null;
    colors.forEach((c, i) => { progress({ fase: 'colori', passo: i + 1, di: colors.length * 2 }); const F = fields.get(c); edt3(F, nx, ny, nz); for (let q = 0; q < N; q++) F[q] = Math.sqrt(F[q]) * h; });
    const interp = (F, p) => {
      let gx = (p[0] - o[0]) / h, gy = (p[1] - o[1]) / h, gz = (p[2] - o[2]) / h;
      gx = Math.min(Math.max(gx, 0), nx - 1.001); gy = Math.min(Math.max(gy, 0), ny - 1.001); gz = Math.min(Math.max(gz, 0), nz - 1.001);
      const i = gx | 0, j = gy | 0, k = gz | 0, fx = gx - i, fy = gy - j, fz = gz - k, b = i + nx * (j + ny * k), sy = nx, sz = nx * ny;
      const c00 = F[b] + (F[b + 1] - F[b]) * fx, c10 = F[b + sy] + (F[b + sy + 1] - F[b + sy]) * fx;
      const c01 = F[b + sz] + (F[b + sz + 1] - F[b + sz]) * fx, c11 = F[b + sy + sz] + (F[b + sy + sz + 1] - F[b + sy + sz]) * fx;
      const c0 = c00 + (c10 - c00) * fy, c1 = c01 + (c11 - c01) * fy;
      return c0 + (c1 - c0) * fz;
    };
    // i colori più piccoli si ritagliano per primi; il più grande è quello che resta
    const order = colors.sort((a, b) => area.get(a) - area.get(b));
    const out = []; let taken = null;
    order.slice(0, -1).forEach((c, idx) => {
      progress({ fase: 'colori', passo: colors.length + idx + 1, di: colors.length * 2 });
      const Fc = fields.get(c), others = order.filter(k => k !== c).map(k => fields.get(k));
      const sdf = (p) => { const dc = interp(Fc, p); let dm = BIG; for (const F of others) { const d = interp(F, p); if (d < dm) dm = d; } return dm - dc; };
      const zone = Manifold.levelSet(sdf, { min: bb.min.map(v => v - h), max: bb.max.map(v => v + h) }, h, 0);
      let r = m.intersect(zone); SS.free(zone);
      if (taken) { const r2 = r.subtract(taken), t2 = Manifold.union([taken, r]); SS.free(r, taken); r = r2; taken = t2; }
      else taken = Manifold.union([r]);
      if (!r.isEmpty()) out.push({ ext: c, m: r }); else SS.free(r);
    });
    const last = taken ? m.subtract(taken) : Manifold.union([m]);
    SS.free(taken);
    out.push({ ext: order[order.length - 1], m: last });
    return absorbCrumbs(out).sort((a, b) => a.ext - b.ext);
  }
  // briciole (pochi mm³, nate sui bordi tra due colori): vanno al colore che toccano, così non restano buchi né pezzetti
  function absorbCrumbs(sol, minVol = 5) {
    const { Manifold } = SS.W;
    const keep = [], crumbs = [];
    for (const c of sol) {
      const comps = c.m.decompose(); SS.free(c.m);
      const big = comps.filter(m => m.volume() >= minVol), small = comps.filter(m => m.volume() < minVol);
      keep.push({ ext: c.ext, parts: big }); crumbs.push(...small.map(m => ({ ext: c.ext, m })));
    }
    // va al pezzo di un altro colore il cui ingombro contiene la briciola (il più piccolo, cioè il più vicino); niente misure
    // di distanza esatte: con centinaia di briciole costerebbero decine di secondi
    const targets = keep.flatMap(k => k.parts.map(m => ({ k, b: m.boundingBox() })));
    const vol = (b) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
    for (const cr of crumbs) {
      const cb = cr.m.boundingBox(), c = [0, 1, 2].map(i => (cb.min[i] + cb.max[i]) / 2);
      let best = null, bv = Infinity;
      for (const t of targets) {
        if (t.k.ext === cr.ext) continue;
        if (![0, 1, 2].every(i => c[i] >= t.b.min[i] - 0.5 && c[i] <= t.b.max[i] + 0.5)) continue;
        const v = vol(t.b); if (v < bv) { bv = v; best = t.k; }
      }
      if (best) best.parts.push(cr.m); else SS.free(cr.m);   // isolata e minuscola: si butta
    }
    return keep.filter(k => k.parts.length).map(k => { const m = Manifold.union(k.parts); SS.free(...k.parts); return { ext: k.ext, m }; });
  }

  // modelli enormi (texture a maglia, scansioni, file dipinti da 100 MB): si alleggeriscono finché i triangoli
  // stanno sotto maxTri, con lo scarto più piccolo che basta; se no il motore finisce la memoria durante tagli e ricerca
  const TOLS = [0.01, 0.02, 0.03, 0.05, 0.08, 0.12, 0.2];
  function lighten(ms, maxTri) {
    let tol = 0;
    const tri = () => ms.reduce((n, m) => n + m.numTri(), 0);
    for (const t of TOLS) {
      if (tri() <= maxTri) break;
      ms = ms.map(m => { const r = m.simplify(t); SS.free(m); return r; }); tol = t;
    }
    return { ms, tol };
  }

  async function loadModel(name, u8, opts = {}) {
    const say = (frac, testo) => opts.progress && opts.progress({ fase: 'apertura', frac, testo });
    const maxTri = opts.maxTri ?? 1000000;
    let soup, names = [], colorParts = null, painted = false, colors = [], simplified = 0, m;
    say(0.02, 'Leggo il file');
    if (/\.3mf$/i.test(name) || (u8[0] === 0x50 && u8[1] === 0x4b)) {
      const r = parse3MF(await unzip(u8));
      ({ soup, names, painted, colors } = r);
      const pos = r.parts.filter(p => !p.negative), exts = new Set(pos.map(p => p.ext));
      say(0.15, 'Costruisco il solido');
      // dipinto a pennello: almeno una parte ha triangoli di colori diversi
      const brushed = opts.colors !== false && pos.some(p => p.tc.some(c => c !== p.tc[0]));
      if (brushed) {
        const whole = r.parts.length > 1 ? colorSolids(r.parts.map(p => ({ ...p, ext: 1 }))) : [{ m: manifoldFromSoup(r.soup).m }];
        let solid = whole.length > 1 ? SS.W.Manifold.union(whole.map(c => c.m)) : whole[0].m;
        if (whole.length > 1) SS.free(...whole.map(c => c.m));
        say(0.25, 'Alleggerisco il modello');
        ({ ms: [solid], tol: simplified } = lighten([solid], maxTri));
        colorParts = paintSolids(solid, pos, (p) => say(0.3 + 0.6 * p.passo / p.di, 'Divido i colori dipinti')) || [{ ext: 1, m: solid }];
        if (colorParts[0].m !== solid) SS.free(solid);
        painted = false;
      }
      else if (opts.colors !== false && exts.size > 1) colorParts = colorSolids(r.parts);
      else if (r.parts.some(p => p.negative)) colorParts = colorSolids(r.parts.map(p => ({ ...p, ext: 1 })));   // parti negative: vanno tolte anche con un colore
    }
    else soup = parseSTL(u8);
    const triangles = soup.length / 9;
    if (colorParts) {
      if (!simplified) { say(0.6, 'Alleggerisco il modello'); const l = lighten(colorParts.map(c => c.m), maxTri); l.ms.forEach((x, i) => { colorParts[i].m = x; }); simplified = l.tol; }
      m = SS.W.Manifold.union(colorParts.map(c => c.m));
      if (colorParts.length < 2) { SS.free(...colorParts.map(c => c.m)); colorParts = null; }
      else colorParts.forEach(c => { c.hex = colors[c.ext - 1] || null; });
    } else {
      ({ m } = manifoldFromSoup(soup));
      if (m.numTri() > maxTri) say(0.5, 'Alleggerisco il modello');
      ({ ms: [m], tol: simplified } = lighten([m], maxTri));
    }
    soup = null;
    say(0.92, 'Controllo gli sbalzi');
    return { m, names, triangles: triangles, finalTriangles: m.numTri(), simplified, colorParts, painted: painted && !colorParts, colors };
  }

  Object.assign(SS, { parseSTL, unzip, parse3MF, weld, manifoldFromSoup, colorSolids, paintSolids, paintState, loadModel });
})(typeof globalThis !== 'undefined' ? globalThis : this);
