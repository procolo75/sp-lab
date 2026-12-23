// Dati del Quadro mappa: ricerca del luogo, scarico da OpenStreetMap e conversione in una mappa compatta in metri.
// La rete si usa solo quando l'utente preme Cerca o Scarica: qui niente parte da solo.
// Mappa: { v, id, nome, lat, lon, lato, data, palazzi: [{ h, r }], verde: [r], acqua: [r], strade: [{ w, k, l }], piazze: [r], quote }
//   coordinate in metri dal centro, x = est, y = nord; r = lista di anelli (pieni e vuoti alternati), l = spezzata; h = altezza in metri o null;
//   k = 1 strade principali, 2 vie, 3 vialetti e sentieri; quote = { n, z } griglia n × n da sud-ovest, a righe verso nord, metri sul mare
(function (root) {
  // z e lz4 sono le due macchine dietro overpass-api.de: spesso una è piena e l'altra no, e il browser resta sempre sulla stessa
  const OVERPASS = ['https://z.overpass-api.de/api/interpreter', 'https://lz4.overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
  const TERRAIN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
  const RAD = Math.PI / 180, NQ = 65;

  // ---------- luogo scritto dall'utente ----------
  // coordinate scritte a mano o dentro un link di una mappa web; null se è un indirizzo
  function coordinate(t) {
    t = String(t || '').trim();
    // gradi, minuti e secondi: 41°53'55.0"N 12°28'36.8"E
    const g = t.match(/^(\d{1,3})°\s*(\d{1,2})['′’]\s*(\d{1,2}(?:[.,]\d+)?)["″”]\s*([NS])[\s,;]*(\d{1,3})°\s*(\d{1,2})['′’]\s*(\d{1,2}(?:[.,]\d+)?)["″”]\s*([EWO])$/i);
    if (g) {
      const v = (a, b, c, neg) => +((+a + b / 60 + c.replace(',', '.') / 3600) * (neg ? -1 : 1)).toFixed(6), lat = v(g[1], g[2], g[3], /s/i.test(g[4])), lon = v(g[5], g[6], g[7], /[wo]/i.test(g[8]));
      return Math.abs(lat) <= 84 && Math.abs(lon) <= 180 ? { lat, lon } : null;
    }
    const N = '(-?\\d{1,3}(?:\\.\\d+)?)';
    const pats = [new RegExp(`!3d${N}!4d${N}`), new RegExp(`#map=[\\d.]+/${N}/${N}`), new RegExp(`mlat=${N}&mlon=${N}`), new RegExp(`@${N},${N}`), new RegExp(`[?&](?:q|query|ll|center|destination)=(?:loc:)?${N}(?:,|%2C)\\+?${N}`, 'i')];
    let m = null;
    if (/^https?:/i.test(t)) { for (const p of pats) if ((m = t.match(p))) break; }
    else m = t.match(new RegExp(`^\\(?\\s*${N}\\s*°?\\s*[,; ]\\s*${N}\\s*°?\\s*\\)?$`)) || (t.match(/^(-?\d{1,3}),(\d+)\s*[;, ]\s*(-?\d{1,3}),(\d+)$/) || []).reduce((a, x, i) => (i === 0 ? [x] : i === 1 ? [a[0], x] : i === 2 ? [a[0], a[1] + '.' + x] : i === 3 ? [...a, x] : [a[0], a[1], a[2] + '.' + x]), null);
    if (!m) return null;
    const lat = +m[1], lon = +m[2];
    return isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 84 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }

  async function chiedi(url, opt, sec) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), sec * 1000);
    try {
      const r = await fetch(url, Object.assign({ signal: ac.signal, credentials: 'omit' }, opt));
      if (!r.ok) throw new Error('risposta ' + r.status);
      return opt && opt.blob ? await r.blob() : await r.json();
    } finally { clearTimeout(t); }
  }
  async function cerca(testo) {
    const c = coordinate(testo);
    if (c) return [{ nome: '', lat: c.lat, lon: c.lon }];
    if (/^https?:/i.test(String(testo).trim())) throw new Error('nel link non ci sono coordinate: apri il link nel browser e copia l\'indirizzo lungo, oppure le coordinate');
    let r;
    try { r = await chiedi(`${NOMINATIM}?format=jsonv2&limit=5&accept-language=it&q=${encodeURIComponent(testo)}`, {}, 20); }
    catch (e) { throw new Error('la ricerca non risponde: controlla la connessione o scrivi le coordinate'); }
    return r.map(q => ({ nome: String(q.name || q.display_name.split(',')[0]), lungo: String(q.display_name), lat: +q.lat, lon: +q.lon }));
  }

  // ---------- geometria piana ----------
  // Douglas-Peucker (iterativo) su una spezzata
  function semplifica(pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, L2 = dx * dx + dy * dy;
      let best = tol * tol, at = -1;
      for (let i = a + 1; i < b; i++) {
        const px = pts[i][0] - ax, py = pts[i][1] - ay, t = L2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / L2)) : 0;
        const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
        if (d > best) { best = d; at = i; }
      }
      if (at > 0) { keep[at] = 1; st.push([a, at], [at, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  const areaDi = (q) => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return a / 2; };
  // anello semplificato: parte dal punto più lontano dal primo, così la chiusura non pesa
  function semplificaAnello(r, tol) {
    let far = 0, bd = -1;
    for (let i = 1; i < r.length; i++) { const d = (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2; if (d > bd) { bd = d; far = i; } }
    if (!far) return r;
    return [...semplifica(r.slice(0, far + 1), tol).slice(0, -1), ...semplifica([...r.slice(far), r[0]], tol).slice(0, -1)];
  }
  // ritaglio di un anello sul quadrato ±H (Sutherland-Hodgman)
  function ritaglia(r, H) {
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
      const out = [], inn = (p) => p[ax] * s <= H;
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length], ia = inn(a), ib = inn(b);
        if (ia) out.push(a);
        if (ia !== ib) { const t = (H * s - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
      }
      r = out; if (r.length < 3) return null;
    }
    return r;
  }
  // tratti di spezzata dentro il quadrato ±H
  function ritagliaLinea(l, H) {
    const out = []; let cur = null;
    for (let i = 0; i + 1 < l.length; i++) {
      const a = l[i], b = l[i + 1]; let t0 = 0, t1 = 1, ok = true;
      for (const ax of [0, 1]) {
        const d = b[ax] - a[ax];
        if (Math.abs(d) < 1e-9) { if (Math.abs(a[ax]) > H) ok = false; continue; }
        const u = (-H - a[ax]) / d, v = (H - a[ax]) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      }
      if (!ok || t0 >= t1) { cur = null; continue; }
      const at = (t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      if (!cur || t0 > 0) { cur = [t0 > 0 ? at(t0) : a]; out.push(cur); }
      cur.push(t1 < 1 ? at(t1) : b);
      if (t1 < 1) cur = null;
    }
    return out;
  }
  const stesso = (a, b) => Math.abs(a[0] - b[0]) < 0.02 && Math.abs(a[1] - b[1]) < 0.02;
  // unisce spezzate per gli estremi; verso = true: solo fine con inizio (le linee di costa hanno un verso)
  function catene(ways, verso) {
    const left = ways.filter(w => w.length > 1).map(w => w.slice()), out = [];
    while (left.length) {
      let c = left.pop(), go = true;
      while (go && !(c.length > 3 && stesso(c[0], c[c.length - 1]))) {
        go = false;
        for (let i = 0; i < left.length; i++) {
          const w = left[i], e = c[c.length - 1], s = c[0];
          if (stesso(e, w[0])) c = c.concat(w.slice(1));
          else if (stesso(s, w[w.length - 1])) c = w.concat(c.slice(1));
          else if (!verso && stesso(e, w[w.length - 1])) c = c.concat(w.slice().reverse().slice(1));
          else if (!verso && stesso(s, w[0])) c = w.slice().reverse().concat(c.slice(1));
          else continue;
          left.splice(i, 1); go = true; break;
        }
      }
      out.push(c);
    }
    return out;
  }
  // mare dalle linee di costa: la terra sta a sinistra del verso della linea, l'acqua a destra. Anelli da leggere pari-dispari, o null
  function mare(coste, H) {
    if (!coste.length) return null;
    const box = [[-H, -H], [H, -H], [H, H], [-H, H]], rings = [], isole = [], tratti = [];
    for (const c of catene(coste, true)) {
      const chiusa = stesso(c[0], c[c.length - 1]), dentro = c.every(p => Math.abs(p[0]) < H && Math.abs(p[1]) < H);
      if (chiusa && dentro) { (areaDi(c) > 0 ? isole : rings).push(c.slice(0, -1)); continue; }
      const t = ritagliaLinea(c, H);
      // una linea chiusa tagliata dal bordo può cominciare a metà di un tratto: ricucio fine e inizio
      if (chiusa && t.length > 1 && stesso(t[0][0], t[t.length - 1][t[t.length - 1].length - 1])) t[0] = t.pop().concat(t[0].slice(1));
      tratti.push(...t);
    }
    // posizione lungo il bordo in senso orario partendo dall'angolo in basso a sinistra; -1 se il punto non è sul bordo
    const pos = ([x, y]) => (Math.abs(x + H) < 0.01 ? y + H : Math.abs(y - H) < 0.01 ? 2 * H + x + H : Math.abs(x - H) < 0.01 ? 4 * H + H - y : Math.abs(y + H) < 0.01 ? 6 * H + H - x : -1);
    const P = 8 * H, corner = [[2 * H, [-H, H]], [4 * H, [H, H]], [6 * H, [H, -H]], [8 * H, [-H, -H]]];
    const seg = tratti.map(l => ({ l, a: pos(l[0]), b: pos(l[l.length - 1]) })).filter(s => s.a >= 0 && s.b >= 0);   // quelle spezzate a metà (dati incompleti) si saltano
    const used = new Set();
    for (const s0 of seg) {
      if (used.has(s0)) continue;
      const ring = []; let s = s0;
      for (;;) {
        used.add(s); ring.push(...s.l);
        // dalla fine del tratto seguo il bordo in senso orario (acqua a destra) fino al prossimo inizio
        let best = null, bd = Infinity;
        for (const q of seg) { if (used.has(q) && q !== s0) continue; const d = (q.a - s.b + P) % P; if (d < bd) { bd = d; best = q; } }
        const cs = corner.map(([k, p]) => [(k - s.b + P) % P, p]).filter(([d]) => d > 1e-6 && d < bd).sort((a, b) => a[0] - b[0]);
        for (const [, p] of cs) ring.push(p);
        if (!best || best === s0) break;
        s = best;
      }
      rings.push(ring);
    }
    if (!rings.length) { if (!isole.length) return null; rings.push(box); }
    return rings.concat(isole);
  }

  // ---------- da OpenStreetMap alla mappa ----------
  const LARGHE = { motorway: [16, 1], trunk: [14, 1], primary: [12, 1], secondary: [10, 1], tertiary: [8.5, 1], motorway_link: [7, 1], trunk_link: [7, 1], primary_link: [7, 1], secondary_link: [7, 1], tertiary_link: [6, 1],
    unclassified: [6.5, 2], residential: [6.5, 2], living_street: [6, 2], pedestrian: [5, 2], road: [6, 2], service: [4, 3], footway: [2.5, 3], path: [2.5, 3], cycleway: [2.5, 3], steps: [2.5, 3], track: [3, 3], bridleway: [2.5, 3] };
  const VERDE = { leisure: /^(park|garden|golf_course|playground|dog_park|common)$/, landuse: /^(grass|forest|meadow|recreation_ground|village_green|cemetery|orchard|vineyard|allotments|flowerbed|greenfield)$/, natural: /^(wood|scrub|grassland|heath|shrubbery)$/ };
  const FIUMI = { river: 14, canal: 8, stream: 3 };
  function query(b) {
    const q = `(${b.map(v => v.toFixed(6)).join(',')})`, tags = ['["building"]', '["building:part"]', '["leisure"~"^(park|garden|golf_course|playground|dog_park|common)$"]',
      '["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|cemetery|orchard|vineyard|allotments|flowerbed|greenfield|basin|reservoir)$"]', '["natural"~"^(wood|scrub|grassland|heath|shrubbery|water)$"]', '["waterway"~"^(riverbank|dock)$"]', '["highway"="pedestrian"]'];
    return `[out:json][timeout:50];(${tags.map(t => `way${t}${q};relation["type"="multipolygon"]${t}${q};`).join('')}way["highway"]${q};way["waterway"~"^(river|canal|stream)$"]${q};way["natural"="coastline"]${q};);out geom;`;
  }
  const metri = (s) => { const m = String(s || '').replace(',', '.').match(/^\s*(\d+(?:\.\d+)?)\s*(m|ft|')?/); return m ? +m[1] * (m[2] && m[2] !== 'm' ? 0.3048 : 1) : null; };
  function altezza(t) {
    const h = metri(t.height) || metri(t['building:height']);
    if (h) return h;
    const l = parseFloat(t['building:levels']);
    if (isFinite(l) && l > 0) return l * 3.1 + (parseFloat(t['roof:levels']) || 0) * 2;
    return /^(garage|garages|shed|hut|kiosk|carport|roof|greenhouse)$/.test(t.building) ? 3 : null;
  }
  const quadro = (lat, lon, lato) => { const dy = lato / 2 / 111320, dx = dy / Math.cos(lat * RAD); return [lat - dy, lon - dx, lat + dy, lon + dx]; };
  function converti(els, lat, lon, lato) {
    const H = lato / 2 * 1.01, tol = lato / 4000, kx = 111320 * Math.cos(lat * RAD), P = (g) => [(g.lon - lon) * kx, (g.lat - lat) * 111320];
    const r1 = (l) => l.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    const linea = (g) => (g || []).filter(Boolean).map(P);
    const anelli = (e) => {
      let rs;
      if (e.type === 'relation') rs = catene((e.members || []).filter(m => m.type === 'way' && m.geometry && m.role !== 'outline').map(m => linea(m.geometry))).filter(c => c.length > 3 && stesso(c[0], c[c.length - 1]));
      else { const l = linea(e.geometry); if (l.length < 4 || !stesso(l[0], l[l.length - 1])) return null; rs = [l]; }
      rs = rs.map(r => ritaglia(r.slice(0, -1), H)).filter(Boolean).map(r => r1(semplificaAnello(r, tol))).filter(r => r.length > 2 && Math.abs(areaDi(r)) > 1);
      return rs.length ? rs : null;
    };
    const M = { palazzi: [], verde: [], acqua: [], strade: [] }, coste = [], visti = new Set(), sagome = [], parti = [];
    for (const e of els) {
      const t = e.tags || {}, id = e.type + e.id;
      if (visti.has(id)) continue; visti.add(id);
      if (t.natural === 'coastline') coste.push(linea(e.geometry));
      else if (t['building:part'] && t['building:part'] !== 'no' || t.building && t.building !== 'no') {
        if (t.location === 'underground' || +t.layer < 0 && !t.height) continue;
        const r = anelli(e); if (r) (t['building:part'] && !t.building ? parti : sagome).push({ h: altezza(t), r });
      } else if (t.highway) {
        const c = LARGHE[t.highway];
        // piazze e aree pedonali: disegnate piene, non come il loro contorno
        if (/^(pedestrian|footway|living_street|service)$/.test(t.highway) && (t.area === 'yes' || e.type === 'relation') && !(t.tunnel && t.tunnel !== 'no') && t.indoor !== 'yes') { const r = anelli(e); if (r) (M.piazze ||= []).push(r); continue; }
        if (!c || e.type !== 'way' || (t.tunnel && t.tunnel !== 'no') || t.area === 'yes' || t.indoor === 'yes' || /^(sidewalk|crossing)$/.test(t.footway || '')) continue;
        for (const l of ritagliaLinea(linea(e.geometry), H)) M.strade.push({ w: c[0], k: c[1], l: r1(semplifica(l, tol)) });
      } else if (t.natural === 'water' || /^(riverbank|dock)$/.test(t.waterway || '') || /^(basin|reservoir)$/.test(t.landuse || '')) { const r = anelli(e); if (r) M.acqua.push(r); }
      else if (FIUMI[t.waterway]) {
        if (t.tunnel && t.tunnel !== 'no') continue;
        const w = Math.min(60, metri(t.width) || FIUMI[t.waterway]);
        for (const l of ritagliaLinea(linea(e.geometry), H)) (M.fiumi ||= []).push({ w, l: r1(semplifica(l, tol)) });
      } else if (Object.keys(VERDE).some(k => VERDE[k].test(t[k] || ''))) { const r = anelli(e); if (r) M.verde.push(r); }
    }
    // palazzi disegnati a parti: le parti sostituiscono la sagoma, se la coprono quasi tutta; sennò si tengono tutte e due
    const bb = (r) => { let a = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of r[0]) a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; return a; };
    const pb = parti.map(q => { const b = bb(q.r); return { b, c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], a: Math.abs(areaDi(q.r[0])) }; });
    for (const s of sagome) {
      const b = bb(s.r); let cov = 0;
      for (const q of pb) if (q.c[0] > b[0] && q.c[0] < b[2] && q.c[1] > b[1] && q.c[1] < b[3]) cov += q.a;
      if (cov < 0.7 * Math.abs(areaDi(s.r[0]))) M.palazzi.push(s);
    }
    M.palazzi.push(...parti);
    const sea = mare(coste, H);
    if (sea) M.acqua.push(sea.map(r => r1(semplificaAnello(r, tol))).filter(r => r.length > 2));
    return M;
  }

  // ---------- quote del terreno ----------
  async function scaricaQuote(lat, lon, lato) {
    const z = lato > 2000 ? 13 : 14, n = 2 ** z, px = (lo) => (lo + 180) / 360 * n * 256, py = (la) => (1 - Math.asinh(Math.tan(la * RAD)) / Math.PI) / 2 * n * 256;
    const [s, w, nn, e] = quadro(lat, lon, lato), x0 = px(w), x1 = px(e), y0 = py(nn), y1 = py(s);
    const tx0 = Math.floor((x0 - 1) / 256), tx1 = Math.floor((x1 + 1) / 256), ty0 = Math.floor((y0 - 1) / 256), ty1 = Math.floor((y1 + 1) / 256), tiles = new Map(), jobs = [];
    for (let i = tx0; i <= tx1; i++) for (let j = ty0; j <= ty1; j++) jobs.push((async () => {
      const b = await chiedi(`${TERRAIN}/${z}/${((i % n) + n) % n}/${j}.png`, { blob: true }, 25);
      const im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
      tiles.set(i + ',' + j, cx.getImageData(0, 0, 256, 256).data);
    })());
    await Promise.all(jobs);
    const at = (x, y) => { const d = tiles.get(Math.floor(x / 256) + ',' + Math.floor(y / 256)), k = ((((y % 256) + 256) % 256) * 256 + (((x % 256) + 256) % 256)) * 4; return d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768; };
    const out = [];
    for (let j = 0; j < NQ; j++) for (let i = 0; i < NQ; i++) {
      const x = x0 + (x1 - x0) * i / (NQ - 1) - 0.5, y = y1 + (y0 - y1) * j / (NQ - 1) - 0.5, fx = Math.floor(x), fy = Math.floor(y), u = x - fx, v = y - fy;
      out.push((at(fx, fy) * (1 - u) + at(fx + 1, fy) * u) * (1 - v) + (at(fx, fy + 1) * (1 - u) + at(fx + 1, fy + 1) * u) * v);
    }
    return { n: NQ, z: liscia(out, NQ).map(v => Math.round(Math.max(-5, v) * 10) / 10) };
  }
  // due passate di media 3 × 3: toglie i gradini dei dati
  function liscia(z, n) {
    for (let p = 0; p < 2; p++) z = z.map((_, k) => { const i = k % n, j = (k - i) / n; let s = 0, c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < n && y < n) { s += z[y * n + x]; c++; } } return s / c; });
    return z;
  }

  // ---------- mappe salvate nel browser ----------
  const MEM = new Map();
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('splab-mappe', 1); r.onupgradeneeded = () => r.result.createObjectStore('mappe', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const fai = async (modo, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('mappe', modo), r = f(t.objectStore('mappe')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
  async function salva(m) {
    MEM.set(m.id, m);
    try { await fai('readwrite', s => s.put(m)); return true; } catch (e) { console.warn('mappa non salvata', e); return false; }
  }
  async function carica(id) {
    if (MEM.has(id)) return MEM.get(id);
    try { const m = await fai('readonly', s => s.get(id)); if (m) MEM.set(id, m); return m || null; } catch (e) { return null; }
  }

  // scarica un'area; dice(testo) aggiorna la barra di stato. Restituisce { rif, avvisi }
  async function scarica(luogo, lato, dice) {
    const lat = +(+luogo.lat).toFixed(6), lon = +(+luogo.lon).toFixed(6), body = 'data=' + encodeURIComponent(query(quadro(lat, lon, lato * 1.02)));
    let els = null; const avvisi = [];
    dice('Scarico la mappa…');
    // [server, secondi di attesa prima]: se sono tutti pieni si riprova con attese crescenti, come chiedono i server
    const giro = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 5], [1, 0], [0, 15], [1, 0]];
    for (let i = 0; i < giro.length && !els; i++) {
      const [k, sec] = giro[i];
      if (i) { dice(`Il server della mappa è occupato: riprovo (${i + 1} di ${giro.length})…`); if (sec) await new Promise(r => setTimeout(r, sec * 1000)); }
      try {
        const r = await chiedi(OVERPASS[k], { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 60);
        if (r.remark && /error/i.test(r.remark)) throw new Error(r.remark);
        els = r.elements;
      } catch (e) { console.warn(OVERPASS[k], e); }
    }
    if (!els) throw new Error('i server della mappa non rispondono o sono occupati: controlla la connessione e riprova tra un minuto');
    if (!els.length) throw new Error('in questo punto la mappa è vuota: controlla le coordinate');
    dice('Preparo la mappa…');
    const m = converti(els, lat, lon, lato);
    dice('Scarico le quote del terreno…');
    try { m.quote = await scaricaQuote(lat, lon, lato); } catch (e) { console.warn(e); avvisi.push('quote del terreno non disponibili'); }
    Object.assign(m, { v: 1, id: `${lat}_${lon}_${lato}_${Date.now().toString(36)}`, nome: luogo.nome || '', lat, lon, lato, data: new Date().toISOString().slice(0, 10) });
    if (!(await salva(m))) avvisi.push('il browser non la salva: resta fino a quando chiudi la pagina');
    return { rif: { id: m.id, nome: m.nome, lat, lon, lato, data: m.data }, avvisi };
  }

  // ---------- città inventata, per l'anteprima senza rete ----------
  function esempio() {
    if (MEM.has('esempio')) return MEM.get('esempio');
    const M = { v: 1, id: 'esempio', nome: 'Città d\'esempio', lat: 41.9, lon: 12.5, lato: 800, palazzi: [], verde: [], acqua: [], strade: [] };
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const fiume = (x) => -150 + 70 * Math.sin(x / 170) + x * 0.12, su = [], giu = [];
    for (let x = -410; x <= 410; x += 20) { su.push([x, fiume(x) + 26]); giu.unshift([x, fiume(x) - 26]); }
    M.acqua.push([[...giu.reverse(), ...su.reverse()]]);
    const xs = [-400, -285, -180, -70, 45, 160, 275, 400], ys = [-400, -300, -210, -20, 75, 165, 260, 400];
    xs.slice(1, -1).forEach((x, i) => M.strade.push({ w: i === 2 ? 14 : 7, k: i === 2 || i % 2 ? 1 : 2, l: [[x, -405], [x + 12, 405]] }));
    ys.slice(1, -1).forEach((y, i) => M.strade.push({ w: i === 3 ? 13 : 7, k: 1, l: [[-405, y], [405, y + 10]] }));
    M.strade.push({ w: 10, k: 1, l: [[-405, 330], [-70, 75], [160, -20], [405, -120]] });
    M.verde.push([[[62, 92], [150, 92], [154, 160], [66, 158]]], [[[-270, 180], [-190, 178], [-186, 250], [-268, 252]]], [[[290, -395], [395, -395], [395, -310], [290, -310]]]);
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const x0 = xs[i] + 16, x1 = xs[i + 1] - 8, y0 = ys[j] + 16, y1 = ys[j + 1] - 8, nx = 3, ny = Math.max(2, Math.round((y1 - y0) / 34));
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (M.verde.some(([r]) => mx > r[0][0] - 20 && mx < r[1][0] + 20 && my > r[0][1] - 20 && my < r[2][1] + 20)) continue;
      for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
        if (rnd() < 0.12) continue;
        const w = (x1 - x0) / nx, d = (y1 - y0) / ny, ax = x0 + a * w, ay = y0 + b * d, bx = ax + w * (0.72 + 0.2 * rnd()), by = ay + d * (0.7 + 0.22 * rnd());
        if ([[ax, ay], [bx, ay], [ax, by], [bx, by]].some(([x, y]) => Math.abs(y - fiume(x)) < 36)) continue;
        M.palazzi.push({ h: 9 + 34 * rnd() ** 2 * (1 - Math.hypot(mx, my) / 700), r: [[[ax, ay], [bx, ay], [bx, by], [ax, by]]] });
      }
    }
    const z = []; for (let j = 0; j < 33; j++) for (let i = 0; i < 33; i++) { const x = (i / 32 - 0.5) * 800, y = (j / 32 - 0.5) * 800; z.push(20 + 45 * Math.exp(-((x + 200) ** 2 + (y - 220) ** 2) / 50000) + 25 * Math.exp(-((x - 280) ** 2 + (y - 150) ** 2) / 40000)); }
    M.quote = { n: 33, z };
    MEM.set('esempio', M); return M;
  }

  const api = { coordinate, cerca, scarica, carica, salva, esempio, get: (id) => MEM.get(id), converti, query, quadro, mare, areaDi, util: { ritaglia, ritagliaLinea, semplifica, semplificaAnello, areaDi, r1: (l) => l.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]) } };
  root.SPMAPPA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
