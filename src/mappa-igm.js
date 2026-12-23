// Dati IGM per il Quadro mappa: legge il file provinciale del DBSN (Database di Sintesi Nazionale, licenza ODbL) scaricato dall'utente,
// senza passare dalla rete. È uno zip con dentro un File Geodatabase di Esri: qui c'è un lettore minimo, solo per quello che serve.
(function (root) {
  const RAD = Math.PI / 180, td = new TextDecoder(), t16 = new TextDecoder('utf-16le');
  // data dell'ultima versione per provincia: per le altre vale DATA
  const DATA = '2025-07-28', DATE = { FR: '2025-09-02', LT: '2025-09-02', RI: '2025-09-02', RM: '2025-09-02', VT: '2025-09-02' };
  const PROVINCE = 'AG AL AN AO AP AQ AR AT AV BA BG BI BL BN BO BR BS BT BZ CA CB CE CH CL CN CO CR CS CT CZ EN FC FE FG FI FM FR GE GO GR IM IS KR LC LE LI LO LT LU MB MC ME MI MN MO MR MS MT NA NO NU OR PA PC PD PE PG PI PN PO PR PT PU PV PZ RA RC RE RG RI RM RN RO SA SI SO SP SR SS SU SV TA TE TN TO TP TR TS TV UD VA VB VC VE VI VR VT VV'.split(' ');
  const indirizzo = (sigla) => `https://igmi.esercito.difesa.it/porta-magna/data/dbsn/${sigla}_dbsn_${DATE[sigla] || DATA}.zip`;

  // ---------- zip: si leggono solo le parti che servono ----------
  async function apriZip(file) {
    const buf = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
    const n = file.size, coda = await buf(Math.max(0, n - 66000), n), dv = new DataView(coda.buffer);
    let e = coda.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('il file non è uno zip');
    const cd = await buf(dv.getUint32(e + 16, true), dv.getUint32(e + 16, true) + dv.getUint32(e + 12, true)), d = new DataView(cd.buffer), voci = new Map();
    for (let p = 0; p + 46 <= cd.length && d.getUint32(p, true) === 0x02014b50;) {
      const ln = d.getUint16(p + 28, true), nome = td.decode(cd.subarray(p + 46, p + 46 + ln));
      voci.set(nome.split('/').pop().toLowerCase(), { m: d.getUint16(p + 10, true), c: d.getUint32(p + 20, true), u: d.getUint32(p + 24, true), o: d.getUint32(p + 42, true) });
      p += 46 + ln + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return {
      ha: (nome) => voci.has(nome),
      async leggi(nome) {
        const v = voci.get(nome); if (!v) return null;
        const h = new DataView((await buf(v.o, v.o + 30)).buffer), a = v.o + 30 + h.getUint16(26, true) + h.getUint16(28, true), q = await buf(a, a + v.c);
        if (v.m === 0) return q;
        if (v.m !== 8) throw new Error('compressione dello zip non prevista');
        if (typeof DecompressionStream === 'undefined') throw new Error('questo browser è troppo vecchio per aprire lo zip: aggiornalo');
        return new Uint8Array(await new Response(new Blob([q]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      },
    };
  }

  // ---------- tabelle del geodatabase ----------
  const tab = (n) => 'a' + n.toString(16).padStart(8, '0');
  // chiama riga(campi, geometria) per ogni riga; campi solo quelli in vuole; geometria = funzione che la decodifica se tocca il riquadro box
  async function tabella(zip, n, vuole, riga) {
    const T = await zip.leggi(tab(n) + '.gdbtable'), X = await zip.leggi(tab(n) + '.gdbtablx');
    if (!T || !X) throw new Error('nel file manca una tabella');
    const dv = new DataView(T.buffer, T.byteOffset, T.byteLength), dx = new DataView(X.buffer, X.byteOffset, X.byteLength);
    let p = Number(dv.getBigUint64(32, true)); p += 4;
    if (dv.getInt32(p, true) !== 4 && dv.getInt32(p, true) !== 6) throw new Error('versione del geodatabase non prevista');
    p += 4; const flag = dv.getUint32(p, true); p += 4; const nf = dv.getInt16(p, true); p += 2;
    const hasZ = flag >>> 31, hasM = (flag >>> 30) & 1, utf8 = (flag >>> 8) & 1, F = [];
    const vu = () => { let v = 0, s = 1, b; do { b = T[p++]; v += (b & 127) * s; s *= 128; } while (b & 128); return v; };
    const f64 = () => { const v = dv.getFloat64(p, true); p += 8; return v; };
    let G = null;
    for (let i = 0; i < nf; i++) {
      const c = {}; let l = T[p++]; c.nome = t16.decode(T.subarray(p, p + 2 * l)).toLowerCase(); p += 2 * l; l = T[p++]; p += 2 * l; c.t = T[p++];
      if (c.t === 6) { p += 2; c.oid = true; }
      else if (c.t === 7) {
        p++; c.nul = T[p++] & 1; l = dv.getInt16(p, true); p += 2; G = { wkt: t16.decode(T.subarray(p, p + l)) }; p += l;
        const m = T[p++], M = m & 2, Z = m & 4;
        G.x0 = f64(); G.y0 = f64(); G.s = f64(); if (M) p += 16; if (Z) p += 16; p += 8; if (M) p += 8; if (Z) p += 8; p += 32;
        if (hasZ) p += 16; if (hasM) p += 16;
        p++; l = dv.getInt32(p, true); p += 4 + 8 * l;
      } else if (c.t === 4) { p += 4; const fl = T[p++]; c.nul = fl & 1; l = vu(); if (fl & 4) p += l; }
      else if (c.t === 8 || c.t === 10 || c.t === 11 || c.t === 12) { p++; c.nul = T[p++] & 1; }
      else if (c.t <= 5 || c.t >= 13) { p++; const fl = T[p++]; c.nul = fl & 1; l = T[p++]; if (fl & 4) p += l; }
      else throw new Error('campo del geodatabase non previsto');
      F.push(c);
    }
    const FIX = { 0: 2, 1: 4, 2: 4, 3: 8, 5: 8, 10: 16, 11: 16, 13: 8, 14: 8, 15: 8, 16: 10 }, nn = F.filter(c => c.nul).length;
    const blocchi = dx.getInt32(4, true), so = dx.getInt32(12, true), righe = Math.min(blocchi * 1024, Math.floor((X.length - 16) / so));
    const vi = () => { let b = T[p++], neg = b & 64, v = b & 63, s = 64; while (b & 128) { b = T[p++]; v += (b & 127) * s; s *= 128; } return neg ? -v : v; };
    for (let r = 0; r < righe; r++) {
      let o = 0; for (let k = so - 1; k >= 0; k--) o = o * 256 + X[16 + r * so + k];
      if (!o) continue;
      p = o + 4; const nb = p; p += Math.ceil(nn / 8);
      const v = {}; let ig = 0, gp = -1;
      for (const c of F) {
        if (c.oid) continue;
        if (c.nul) { const nullo = T[nb + (ig >> 3)] >> (ig & 7) & 1; ig++; if (nullo) continue; }
        if (c.t === 7) { const l = vu(); gp = p; p += l; }
        else if (c.t === 4 || c.t === 12) { const l = vu(); if (vuole.includes(c.nome)) v[c.nome] = utf8 || c.t === 12 ? td.decode(T.subarray(p, p + l)) : t16.decode(T.subarray(p, p + l)); p += l; }
        else if (c.t === 8) { const l = vu(); p += l; }
        else { if (vuole.includes(c.nome)) v[c.nome] = c.t === 3 ? dv.getFloat64(p, true) : c.t === 2 ? dv.getFloat32(p, true) : c.t === 1 ? dv.getInt32(p, true) : c.t === 0 ? dv.getInt16(p, true) : null; p += FIX[c.t]; }
      }
      // linee e poligoni: lista di parti; le curve (rare) si leggono come segmenti
      const geo = (box) => {
        if (gp < 0) return null; p = gp;
        const ty = vu(), np = vu(); if (!np) return null;
        const np2 = vu(); if (ty >= 0x20000000 && Math.floor(ty / 0x20000000) % 2) vu();
        const bx = vu() / G.s + G.x0, by = vu() / G.s + G.y0, bX = bx + vu() / G.s, bY = by + vu() / G.s;
        if (box && (bx > box[2] || bX < box[0] || by > box[3] || bY < box[1])) return null;
        const q = []; let tot = 0; for (let i = 0; i < np2 - 1; i++) { const l = vu(); q.push(l); tot += l; } q.push(np - tot);
        let x = 0, y = 0;
        return q.map(l => { const a = new Array(l); for (let i = 0; i < l; i++) { x += vi(); y += vi(); a[i] = [x / G.s + G.x0, y / G.s + G.y0]; } return a; });
      };
      riga(v, geo);
    }
    return G;
  }
  async function catalogo(file) {
    const zip = await apriZip(file); if (!zip.ha('a00000001.gdbtable')) throw new Error('questo zip non contiene i dati IGM: serve il file SIGLA_dbsn_data.zip così com\'è');
    const nomi = new Map(), T = await zip.leggi('a00000001.gdbtablx');
    // il numero della tabella è quello della riga: si ricava dall'indice, saltando le righe cancellate
    const so = new DataView(T.buffer, T.byteOffset).getInt32(12, true), vive = [];
    for (let r = 0; 16 + (r + 1) * so <= T.length && r < new DataView(T.buffer, T.byteOffset).getInt32(4, true) * 1024; r++) { let o = 0; for (let k = 0; k < so; k++) o |= T[16 + r * so + k]; if (o) vive.push(r + 1); }
    let i = 0; await tabella(zip, 1, ['name'], (v) => { nomi.set(String(v.name || '').toLowerCase(), vive[i++]); });
    return { zip, nomi };
  }

  // ---------- proiezione: Mercatore trasversa coi parametri scritti nel file, o gradi ----------
  function proiezione(wkt) {
    if (!/PROJCS/i.test(wkt)) return (lat, lon) => [lon, lat];
    if (!/Transverse_Mercator|Gauss/i.test(wkt)) throw new Error('proiezione del file non prevista');
    const P = (n, d) => { const m = wkt.match(new RegExp(`PARAMETER\\["${n}",\\s*([-\\d.eE+]+)`, 'i')); return m ? +m[1] : d; };
    const m = wkt.match(/SPHEROID\["[^"]*",\s*([\d.]+),\s*([\d.]+)/i), a = m ? +m[1] : 6378137, f = 1 / (m ? +m[2] : 298.257222101), e2 = f * (2 - f), ep = e2 / (1 - e2);
    const k0 = P('Scale_Factor', 1), l0 = P('Central_Meridian', 0), FE = P('False_Easting', 0), FN = P('False_Northing', 0), f0 = P('Latitude_Of_Origin', 0);
    const arco = (q) => a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * q - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * q) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * q) - 35 * e2 ** 3 / 3072 * Math.sin(6 * q));
    return (lat, lon) => {
      const q = lat * RAD, s = Math.sin(q), c = Math.cos(q), N = a / Math.sqrt(1 - e2 * s * s), T = (s / c) ** 2, C = ep * c * c, A = (lon - l0) * RAD * c;
      return [FE + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5 / 120),
        FN + k0 * (arco(q) - arco(f0 * RAD) + N * s / c * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6 / 720))];
    };
  }

  // ---------- estrazione dell'area di una mappa già scaricata ----------
  const STR = { '01': [16, 1], '02': [14, 1], '03': [11, 1], '04': [10, 1], '05': [6.5, 2], '06': [5, 2] };
  async function estrai(file, M, dice) {
    const U = root.SPMAPPA.util, { zip, nomi } = await catalogo(file), H = M.lato / 2 * 1.01, tol = M.lato / 4000;
    const out = { palazzi: [], verde: [], acqua: [], strade: [], file: file.name || '', t: Date.now() };
    const pausa = () => new Promise(r => setTimeout(r, 0));
    let conv = null, box = null, toccate = 0;
    const prepara = (wkt) => {
      // da coordinate del file a metri dal centro: sull'area basta una trasformazione lineare
      const p = proiezione(wkt), dy = 1000 / 111320, dx = dy / Math.cos(M.lat * RAD), o = p(M.lat, M.lon), ex = p(M.lat, M.lon + dx), wx = p(M.lat, M.lon - dx), ny = p(M.lat + dy, M.lon), sy = p(M.lat - dy, M.lon);
      const a = (ex[0] - wx[0]) / 2000, c = (ex[1] - wx[1]) / 2000, b = (ny[0] - sy[0]) / 2000, d = (ny[1] - sy[1]) / 2000, det = a * d - b * c;
      conv = ([x, y]) => { const u = x - o[0], v = y - o[1]; return [(d * u - b * v) / det, (a * v - c * u) / det]; };
      const an = [[-H, -H], [H, -H], [H, H], [-H, H]].map(([x, y]) => [o[0] + a * x + b * y, o[1] + c * x + d * y]);
      box = [Math.min(...an.map(q => q[0])), Math.min(...an.map(q => q[1])), Math.max(...an.map(q => q[0])), Math.max(...an.map(q => q[1]))];
    };
    const leggi = async (nome, campi, f) => {
      if (!nomi.has(nome)) return; dice(`Leggo i dati IGM: ${nome}…`); await pausa();
      const n = nomi.get(nome);
      if (!conv) { let w = ''; const G = await tabella(zip, n, [], () => {}); w = G && G.wkt || ''; prepara(w); }
      await tabella(zip, n, campi, (v, geo) => { const g = geo(box); if (g) { toccate++; f(v, g); } });
    };
    const anelli = (g) => { const r = g.map(l => U.ritaglia(l.slice(0, -1).map(conv), H)).filter(Boolean).map(l => U.r1(U.semplificaAnello(l, tol))).filter(l => l.length > 2 && Math.abs(U.areaDi(l)) > 1); return r.length ? r : null; };
    const area = (dove) => (v, g) => { const r = anelli(g); if (r) dove.push(r); };
    const linee = (g, w, k) => { for (const l of g) for (const q of U.ritagliaLinea(l.map(conv), H)) out.strade.push({ w, k, l: U.r1(U.semplifica(q, tol)) }); };
    await leggi('ar_vrd', [], area(out.verde));
    await leggi('tr_str', ['tr_str_cf', 'tr_str_ty', 'tr_str_liv'], (v, g) => {
      if (v.tr_str_liv === '01') return;   // sotto terra
      const [w, k] = v.tr_str_ty === '02' ? [2.5, 3] : v.tr_str_ty === '04' ? [7, 1] : STR[v.tr_str_cf] || [6, 2]; linee(g, w, k);
    });
    await leggi('el_vms', ['el_vms_ty', 'el_vms_liv'], (v, g) => { if (v.el_vms_liv !== '01') linee(g, v.el_vms_ty === '05' || v.el_vms_ty === '07' ? 2.5 : 3.5, 3); });
    for (const n of ['bosco', 'cl_agr']) await leggi(n, [], area(out.verde));
    await leggi('ps_inc', ['ps_inc_ty'], (v, g) => { if (/^0[14]/.test(v.ps_inc_ty || '04')) area(out.verde)(v, g); });
    for (const n of ['invaso', 'ab_cda', 'sp_acq', 'ar_mar']) await leggi(n, [], area(out.acqua));
    const alt = (x) => (isFinite(x) && x > 1.5 ? x : null);
    await leggi('edifc', ['edifc_at', 'edifc_sot'], (v, g) => { if (v.edifc_sot === '02') return; const r = anelli(g); if (r) out.palazzi.push({ h: alt(v.edifc_at), r }); });
    await leggi('edi_min', ['edi_min_at'], (v, g) => { const r = anelli(g); if (r) out.palazzi.push({ h: alt(v.edi_min_at) || 3, r }); });
    if (!out.palazzi.length && !out.strade.length) throw new Error('in quest\'area il file non ha dati: forse è di un\'altra provincia');
    return out;
  }

  // ---------- le due fonti insieme ----------
  // si parte da OpenStreetMap e si aggiunge quello che manca: tutto il verde, i palazzi e i tratti di strada che non ci sono
  function unisci(M, I) {
    const dentro = (r, x, y) => { let c = false; for (const q of r) for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [a, b] = q[i], [d, e] = q[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
    const G = 25, griglia = new Map(), k = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G), metti = (kk, v) => { const l = griglia.get(kk); if (l) l.push(v); else griglia.set(kk, [v]); };
    const bb = (r) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of r[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
    for (const p of M.palazzi) { const b = bb(p.r); for (let i = Math.floor(b[0] / G); i <= Math.floor(b[2] / G); i++) for (let j = Math.floor(b[1] / G); j <= Math.floor(b[3] / G); j++) metti(i + ',' + j, p); }
    // un palazzo IGM si aggiunge se quasi nessuno dei suoi punti di prova cade in un palazzo di OSM
    const palazzi = M.palazzi.concat(I.palazzi.filter(p => {
      const b = bb(p.r); let n = 0, si = 0;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const x = b[0] + (b[2] - b[0]) * (i + 0.5) / 6, y = b[1] + (b[3] - b[1]) * (j + 0.5) / 6; if (!dentro(p.r, x, y)) continue; n++; if ((griglia.get(k(x, y)) || []).some(q => dentro(q.r, x, y))) si++; }
      return n > 0 && si / n < 0.2;
    }));
    // strade: punti ogni 4 m; resta ciò che dista più di 10 m da una strada di OSM, con un po' di coda per agganciarsi
    const passo = (l, s) => { const o = [l[0]]; for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], [c, d] = l[i], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / s)); for (let t = 1; t <= n; t++) o.push([a + (c - a) * t / n, b + (d - b) * t / n]); } return o; };
    const sg = new Map(), R = 10;
    for (const s of M.strade) for (const p of passo(s.l, 4)) { const kk = Math.floor(p[0] / R) + ',' + Math.floor(p[1] / R), l = sg.get(kk); if (l) l.push(p); else sg.set(kk, [p]); }
    const vicina = ([x, y]) => { const i = Math.floor(x / R), j = Math.floor(y / R); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of sg.get((i + a) + ',' + (j + b)) || []) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < R * R) return true; return false; };
    const strade = M.strade.slice(), U = root.SPMAPPA.util;
    for (const s of I.strade) {
      const l = passo(s.l, 4), v = l.map(vicina);
      for (let i = 0; i < l.length; i++) {
        if (v[i]) continue; let j = i; while (j + 1 < l.length && !v[j + 1]) j++;
        if ((j - i) * 4 >= 12) strade.push({ w: s.w, k: s.k, l: U.r1(U.semplifica(l.slice(Math.max(0, i - 3), j + 4), 0.3)) });
        i = j;
      }
    }
    return { palazzi, strade, verde: M.verde.concat(I.verde), acqua: M.acqua.concat(I.acqua) };
  }
  // la mappa vista con la fonte scelta: 'osm', 'igm' o 'insieme'
  const viste = new WeakMap();
  function vista(M, fonte) {
    if (!M.igm || fonte === 'osm') return M;
    let v = viste.get(M.igm); if (!v) viste.set(M.igm, v = {});
    return v[fonte] ||= Object.assign({}, M, fonte === 'igm' ? { palazzi: M.igm.palazzi, strade: M.igm.strade, verde: M.igm.verde, acqua: M.igm.acqua.length ? M.igm.acqua : M.acqua, piazze: [] } : unisci(M, M.igm), { id: `${M.id}|${fonte}|${M.igm.t || 0}` });
  }
  // quanto c'è in una mappa, per confrontare le fonti
  function conta(M) {
    const U = root.SPMAPPA.util, H = M.lato / 2; let m = 0, a = 0;
    for (const s of M.strade) for (let i = 1; i < s.l.length; i++) m += Math.hypot(s.l[i][0] - s.l[i - 1][0], s.l[i][1] - s.l[i - 1][1]);
    // verde: a punti, perché le aree si sovrappongono
    const N = 100, g = new Uint8Array(N * N);
    for (const r of M.verde) {
      const righe = Array.from({ length: N }, () => []);
      for (const q of r) for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
        const [x0, y0] = q[j], [x1, y1] = q[i], lo = Math.min(y0, y1), hi = Math.max(y0, y1);
        for (let k = Math.max(0, Math.ceil((lo / H + 1) * N / 2 - 0.5)); k < N; k++) { const y = ((k + 0.5) * 2 / N - 1) * H; if (y >= hi) break; if (y >= lo && y1 !== y0) righe[k].push(x0 + (y - y0) / (y1 - y0) * (x1 - x0)); }
      }
      righe.forEach((xs, k) => { xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.max(0, Math.ceil((xs[i] / H + 1) * N / 2 - 0.5)); c < N && ((c + 0.5) * 2 / N - 1) * H < xs[i + 1]; c++) g[k * N + c] = 1; });
    }
    for (const x of g) a += x;
    return { strade: m / 1000, verde: a * (M.lato / N) ** 2 / 1e4, palazzi: M.palazzi.length };
  }
  root.SPIGM = { PROVINCE, estrai, vista, conta, indirizzo, _tabella: tabella, _catalogo: catalogo, _proiezione: proiezione };
})(typeof globalThis !== 'undefined' ? globalThis : this);
