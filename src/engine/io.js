// Import di STL (binario e ASCII) e 3MF (anche quelli di Bambu Studio / Anycubic Slicer Next / Orca,
// con gli oggetti in file separati). Risultato: un solo manifold con tutto il modello.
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
      if (!/\.model$/i.test(name)) continue;          // servono solo i modelli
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

  function parseModelFile(txt) {
    const objects = new Map();
    const reObj = /<object\b([^>]*)>([\s\S]*?)<\/object>/g; let m;
    while ((m = reObj.exec(txt))) {
      const a = attrs(m[1]), body = m[2], o = { id: a.id, name: a.name || '', type: a.type || 'model' };
      if (/<mesh\b/.test(body)) {
        const v = [], t = []; let k;
        const reV = /<vertex\b([^>]*?)\/?>/g; while ((k = reV.exec(body))) { const va = attrs(k[1]); v.push(+va.x, +va.y, +va.z); }
        const reT = /<triangle\b([^>]*?)\/?>/g; while ((k = reT.exec(body))) { const ta = attrs(k[1]); t.push(+ta.v1, +ta.v2, +ta.v3); }
        o.mesh = { v, t };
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

  function parse3MF(files) {
    const dec = new TextDecoder();
    const parsed = new Map();
    const get = (path) => { if (!parsed.has(path)) { const f = files.get(path); parsed.set(path, f ? parseModelFile(dec.decode(f)) : null); } return parsed.get(path); };
    const rootPath = [...files.keys()].find(k => /^3D\/3dmodel\.model$/i.test(k)) || [...files.keys()].find(k => /\.model$/i.test(k));
    if (!rootPath) throw new Error('Nel 3MF non c\'è nessun modello');
    const rootM = get(rootPath), out = [], names = [];
    const emit = (path, id, T, depth) => {
      const f = get(path); const o = f && f.objects.get(id);
      if (!o || depth > 8 || o.type === 'support' || o.type === 'solidsupport' || o.type === 'other') return;
      if (o.mesh) {
        const { v, t } = o.mesh;
        for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) {
          const j = t[i + k] * 3, x = v[j], y = v[j + 1], z = v[j + 2];
          out.push(x * T[0] + y * T[3] + z * T[6] + T[9], x * T[1] + y * T[4] + z * T[7] + T[10], x * T[2] + y * T[5] + z * T[8] + T[11]);
        }
      }
      for (const c of o.components) emit(c.path || path, c.objectid, compose(c.T, T), depth + 1);
    };
    for (const it of rootM.items) {
      const o = rootM.objects.get(it.objectid); if (o && o.name) names.push(o.name);
      emit(rootPath, it.objectid, it.T, 0);
    }
    const s = rootM.unit, soup = Float32Array.from(out);
    if (s !== 1) for (let i = 0; i < soup.length; i++) soup[i] *= s;
    return { soup, names };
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

  async function loadModel(name, u8, opts = {}) {
    let soup, names = [];
    if (/\.3mf$/i.test(name) || (u8[0] === 0x50 && u8[1] === 0x4b)) ({ soup, names } = parse3MF(await unzip(u8)));
    else soup = parseSTL(u8);
    const triangles = soup.length / 9;
    let { m } = manifoldFromSoup(soup);
    soup = null;
    // modelli enormi (texture a maglia, scansioni): si alleggeriscono con uno scarto che in stampa non si vede,
    // se no il motore finisce la memoria durante tagli e ricerca
    let simplified = 0;
    for (const tol of [0.01, 0.02, 0.03, 0.05]) {
      if (m.numTri() <= (opts.maxTri ?? 1000000)) break;
      const s = m.simplify(tol); SS.free(m); m = s; simplified = tol;
    }
    return { m, names, triangles: triangles, finalTriangles: m.numTri(), simplified };
  }

  Object.assign(SS, { parseSTL, unzip, parse3MF, weld, manifoldFromSoup, loadModel });
})(typeof globalThis !== 'undefined' ? globalThis : this);
