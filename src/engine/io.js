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

  function parseModelFile(txt) {
    const objects = new Map();
    const reObj = /<object\b([^>]*)>([\s\S]*?)<\/object>/g; let m;
    while ((m = reObj.exec(txt))) {
      const a = attrs(m[1]), body = m[2], o = { id: a.id, name: a.name || '', type: a.type || 'model' };
      if (/<mesh\b/.test(body)) {
        const v = [], t = []; let k;
        const reV = /<vertex\b([^>]*?)\/?>/g; while ((k = reV.exec(body))) { const va = attrs(k[1]); v.push(+va.x, +va.y, +va.z); }
        const paint = new Map();   // colori dipinti a pennello: indice del triangolo -> codice
        const reT = /<triangle\b([^>]*?)\/?>/g; while ((k = reT.exec(body))) {
          const ta = attrs(k[1]), pc = ta.paint_color || ta['slic3rpe:mmu_segmentation'];
          if (pc) paint.set(t.length / 3, pc);
          t.push(+ta.v1, +ta.v2, +ta.v3);
        }
        o.mesh = { v, t, paint: paint.size ? paint : null };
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

  // codice di pittura di un triangolo (Bambu Studio / PrusaSlicer / Orca): albero di suddivisioni scritto in esadecimale
  // al contrario; ogni foglia ha uno stato (0 = colore dell'oggetto, n = filamento n). Ritorna { stato: quota dell'area }.
  function paintShares(code) {
    const bits = [];
    for (let i = code.length - 1; i >= 0; i--) { const v = parseInt(code[i], 16); if (!(v >= 0)) continue; for (let b = 0; b < 4; b++) bits.push((v >> b) & 1); }
    let p = 0; const out = {};
    const rd = (n) => { let v = 0; for (let k = 0; k < n; k++) v |= (bits[p++] || 0) << k; return v; };
    const rec = (w, depth) => {
      if (p >= bits.length || depth > 12) return;
      const split = rd(2);
      if (split) { rd(2); for (let c = 0; c <= split; c++) rec(w / (split + 1), depth + 1); }
      else { let st = rd(2); if (st === 3) st = 3 + rd(4); out[st] = (out[st] || 0) + w; }
    };
    rec(1, 0);
    return out;
  }

  // parte dipinta a pennello -> una parte per colore, ma solo a corpi interi: ogni corpo (guscio chiuso) prende il colore
  // che copre quasi tutta la sua superficie. Se un corpo è dipinto di più colori (una sciarpa dipinta su un corpo unico)
  // non si divide: si tornerebbe ai gusci senza incastri, bocciati. Ritorna null se non si può.
  function splitPaintedPart(part) {
    const soup = part.soup, nT = soup.length / 9, paint = part.paint;
    let size = 0; for (let i = 0; i < soup.length; i++) size = Math.max(size, Math.abs(soup[i]));
    const q = 1 / Math.max(1e-4, size * 1e-7), ids = new Map(), vid = new Int32Array(nT * 3);
    for (let i = 0; i < nT * 3; i++) {
      const key = Math.round(soup[i * 3] * q) + ',' + Math.round(soup[i * 3 + 1] * q) + ',' + Math.round(soup[i * 3 + 2] * q);
      let id = ids.get(key); if (id === undefined) { id = ids.size; ids.set(key, id); } vid[i] = id;
    }
    const par = new Int32Array(ids.size).map((_, i) => i);
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let t = 0; t < nT; t++) { const a = find(vid[t * 3]); par[find(vid[t * 3 + 1])] = a; par[find(vid[t * 3 + 2])] = a; }
    const shells = new Map();   // radice -> { area, per colore, triangoli }
    let total = 0;
    for (let t = 0; t < nT; t++) {
      const o = t * 9, ux = soup[o + 3] - soup[o], uy = soup[o + 4] - soup[o + 1], uz = soup[o + 5] - soup[o + 2];
      const vx = soup[o + 6] - soup[o], vy = soup[o + 7] - soup[o + 1], vz = soup[o + 8] - soup[o + 2];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      const r = find(vid[t * 3]); let sh = shells.get(r);
      if (!sh) { sh = { area: 0, by: new Map(), tris: [] }; shells.set(r, sh); }
      sh.area += area; sh.tris.push(t); total += area;
      const code = paint.get(t), shares = code ? paintShares(code) : { 0: 1 };
      for (const k in shares) { const ext = +k || part.ext; sh.by.set(ext, (sh.by.get(ext) || 0) + area * shares[k]); }
    }
    // la faccia nascosta dove un corpo appoggia su un altro resta spesso del colore di base (il gancio sulla palla):
    // basta che il colore prevalente copra il 60% del corpo; il resto si segnala (mixed)
    const byExt = new Map(); let mixed = 0;
    for (const sh of shells.values()) {
      const [ext, a] = [...sh.by].sort((x, y) => y[1] - x[1])[0];
      if (sh.area > total * 0.002) {
        if (a < sh.area * 0.6) return null;   // corpo dipinto di più colori
        mixed += sh.area - a;
      }
      (byExt.get(ext) || byExt.set(ext, []).get(ext)).push(sh);
    }
    if (byExt.size < 2) return null;
    const res = [...byExt].map(([ext, shs]) => {
      const n = shs.reduce((s, sh) => s + sh.tris.length, 0), f = new Float32Array(n * 9); let w = 0;
      for (const sh of shs) for (const t of sh.tris) { f.set(soup.subarray(t * 9, t * 9 + 9), w); w += 9; }
      return { ...part, paint: null, ext, soup: f, name: part.name };
    });
    res.mixed = mixed / total;
    return res;
  }

  function parse3MF(files) {
    const dec = new TextDecoder();
    const parsed = new Map();
    let painted = false, paintMixed = 0;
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
        if (paint) { part.paint = part.paint || new Map(); const t0 = part.soup.length / 9; for (const [i, c] of paint) part.paint.set(t0 + i, c); }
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
          p = { ext: (pc && pc.ext) || part.ext, subtype: pc ? pc.subtype : 'normal_part', name: (pc && pc.name) || part.name, soup: [] };
          parts.push(p);
        }
        emit(c.path || path, c.objectid, compose(c.T, T), depth + 1, p);
      }
    };
    for (const it of rootM.items) {
      const o = rootM.objects.get(it.objectid); if (o && o.name) names.push(o.name);
      const oc = cfg.get(it.objectid), part = { ext: (oc && oc.ext) || 1, subtype: 'normal_part', name: (o && o.name) || '', soup: [] };
      parts.push(part);
      emit(rootPath, it.objectid, it.T, 0, part);
    }
    const s = rootM.unit, soup = Float32Array.from(out);
    if (s !== 1) for (let i = 0; i < soup.length; i++) soup[i] *= s;
    const keep = parts.filter(p => p.soup.length && p.subtype !== 'modifier_part' && p.subtype !== 'support_blocker' && p.subtype !== 'support_enforcer')
      .map(p => { const f = Float32Array.from(p.soup); if (s !== 1) for (let i = 0; i < f.length; i++) f[i] *= s; return { ext: p.ext || 1, negative: p.subtype === 'negative_part', name: p.name, soup: f, paint: p.paint || null }; });
    // dipinti a pennello: si dividono solo se ogni corpo è di un colore solo (painted: 'corpi'); se no restano di un colore
    const nParts = keep.length;
    if (painted) {
      const split = keep.map(p => (p.paint && !p.negative ? splitPaintedPart(p) : null));
      if (split.some(x => x) && keep.every((p, i) => split[i] || !p.paint || p.negative)) {
        const out2 = []; keep.forEach((p, i) => { if (split[i]) out2.push(...split[i]); else out2.push(p); });
        keep.length = 0; keep.push(...out2); painted = 'corpi';
        paintMixed = Math.max(0, ...split.filter(x => x).map(x => x.mixed));
      }
    }
    for (const p of keep) delete p.paint;
    return { soup, names, parts: keep, nParts, colors, painted, paintMixed };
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
  // objs (facoltativo): riceve anche un solido per ogni parte/oggetto, col suo nome, per la divisione per oggetti
  function colorSolids(parts, objs) {
    const { Manifold } = SS.W;
    const neg = parts.filter(p => p.negative), pos = parts.filter(p => !p.negative);
    const made = pos.map(p => {
      try { return { ext: p.ext, name: p.name, m: manifoldFromSoup(p.soup).m }; }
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
      if (objs) objs.push({ ext: p.ext, name: p.name, m: Manifold.union([m]) });
      (byExt.get(p.ext) || byExt.set(p.ext, []).get(p.ext)).push(m);
    }
    SS.free(taken, negM);
    return [...byExt].sort((a, b) => a[0] - b[0]).map(([ext, ms]) => { const m = Manifold.union(ms); SS.free(...ms); return { ext, m }; });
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
    let soup, names = [], colorParts = null, objects = null, painted = false, paintMixed = 0, colors = [], simplified = 0, m;
    say(0.02, 'Leggo il file');
    if (/\.3mf$/i.test(name) || (u8[0] === 0x50 && u8[1] === 0x4b)) {
      const r = parse3MF(await unzip(u8));
      ({ soup, names, painted, colors, paintMixed } = r);
      const pos = r.parts.filter(p => !p.negative), exts = new Set(pos.map(p => p.ext));
      say(0.15, 'Costruisco il solido');
      const objs = opts.colors !== false && pos.length > 1 && r.nParts > 1 ? [] : null;   // i colori dipinti non sono oggetti del file
      if (opts.colors !== false && exts.size > 1) colorParts = colorSolids(r.parts, objs);
      // parti che si sovrappongono (scritte, anelli…) o negative: si uniscono come solidi, non come un'unica maglia
      // (se una parte da sola non è chiusa si torna alla maglia unica, come prima)
      else if (r.parts.length > 1 || r.parts.some(p => p.negative)) {
        try { colorParts = colorSolids(r.parts.map(p => ({ ...p, ext: 1 })), objs); } catch (e) { if (r.parts.some(p => p.negative)) throw e; }
      }
      if (objs && objs.length > 1) objects = objs; else if (objs) SS.free(...objs.map(o => o.m));
    }
    else soup = parseSTL(u8);
    const triangles = soup.length / 9;
    if (colorParts) {
      if (!simplified) { say(0.6, 'Alleggerisco il modello'); const l = lighten(colorParts.map(c => c.m), maxTri); l.ms.forEach((x, i) => { colorParts[i].m = x; }); simplified = l.tol; }
      if (objects && simplified) objects.forEach(o => { const t = o.m.simplify(simplified); SS.free(o.m); o.m = t; });
      m = SS.W.Manifold.union(colorParts.map(c => c.m));
      if (colorParts.length < 2) { SS.free(...colorParts.map(c => c.m)); colorParts = null; }
      else colorParts.forEach(c => { c.hex = colors[c.ext - 1] || null; });
      if (objects) objects.forEach(o => { o.hex = colors[o.ext - 1] || null; });
    } else {
      ({ m } = manifoldFromSoup(soup));
      if (m.numTri() > maxTri) say(0.5, 'Alleggerisco il modello');
      ({ ms: [m], tol: simplified } = lighten([m], maxTri));
    }
    soup = null;
    say(0.92, 'Controllo gli sbalzi');
    return { m, names, triangles: triangles, finalTriangles: m.numTri(), simplified, colorParts, objects, painted, paintMixed, colors };
  }

  Object.assign(SS, { parseSTL, unzip, parse3MF, paintShares, weld, manifoldFromSoup, colorSolids, loadModel });
})(typeof globalThis !== 'undefined' ? globalThis : this);
