// Motivi delle texture: altezza h in [0, 1] (1 = in rilievo).
// I motivi "2d" ricevono (u, v) in periodi (1 = una ripetizione); quelli "3d" ricevono la posizione in unità di motivo
// e non hanno bisogno di mappatura (niente cuciture). Usato dal worker (rilievo) e dalla pagina (miniature).
(function (root) {
  if (root.SPTEX) return;
  const fract = (x) => x - Math.floor(x);
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const bump = (d) => (d >= 1 ? 0 : Math.sqrt(1 - d * d));         // profilo tondo: 1 al centro, 0 al bordo

  // ---- rumore: hash intero, rumore a valori in 3D, fbm, Worley (F1, F2)
  function hash3(x, y, z) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const L = (a, b, t) => a + (b - a) * t;
    const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
  }
  function fbm(x, y, z, oct) {
    let s = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; }
    return s / n;
  }
  function worley(x, y, z, jit) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let f1 = 9, f2 = 9, id = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const cx = xi + dx, cy = yi + dy, cz = zi + dz;
      const px = cx + 0.5 + (hash3(cx, cy, cz) - 0.5) * jit, py = cy + 0.5 + (hash3(cy, cz, cx) - 0.5) * jit, pz = cz + 0.5 + (hash3(cz, cx, cy) - 0.5) * jit;
      const d = Math.hypot(px - x, py - y, pz - z);
      if (d < f1) { f2 = f1; f1 = d; id = hash3(cx, cz, cy); } else if (d < f2) f2 = d;
    }
    return [f1, f2, id];
  }

  // ---- motivi 2d (periodo 1 in u e v); w = spessore delle righe (0,05..0,6)
  // maglia: colonne di punti a V, ogni gamba è un'asola inclinata
  function knitLeg(u, v, s) {
    const lx = fract(u) - 0.5, ly = fract(v + s * lx * 0.55) - 0.5;
    return bump(Math.hypot(lx / 0.47, ly / 0.62));
  }
  const maglia = (u, v) => { const k = Math.floor(u * 2), s = (k & 1) ? 1 : -1; return knitLeg(u * 2, v, s) * 0.85 + 0.15 * bump(Math.abs(fract(u * 2) - 0.5) * 2); };
  // maglia doppia: due colonne di V e un solco di punti rovesci (coste 2/1)
  const magliaDoppia = (u, v) => {
    const k = Math.floor(u * 3), c = ((k % 3) + 3) % 3;
    if (c === 0) { const lx = fract(u * 3) - 0.5, ly = fract(v * 2) - 0.5; return 0.38 * bump(Math.hypot(lx / 0.45, ly / 0.32)); }
    return knitLeg(u * 3, v, c === 1 ? -1 : 1);
  };
  // nido d'ape: pareti esagonali in rilievo
  function hexEdge(u, v) {
    // griglia esagonale: distanza dal bordo della cella (0 sul bordo, 0,5 al centro)
    const q = u * 1.1547, r = v;                                     // lato orizzontale: esagoni a punta in alto
    const ax = q, ay = r - q * 0.5;
    let best = 9, bx = 0, by = 0;
    const rx = Math.round(ax), ry = Math.round(ay);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = rx + i, cy = ry + j, px = cx / 1.1547, py = cy + cx * 0.5;
      const d = Math.hypot(u - px, v - py);
      if (d < best) { best = d; bx = px; by = py; }
    }
    // distanza esagonale dal centro (3 direzioni)
    const dx = u - bx, dy = v - by;
    const h = Math.max(Math.abs(dy), Math.abs(dy * 0.5 + dx * 0.866), Math.abs(dy * 0.5 - dx * 0.866));
    return 0.5 - h;
  }
  const nido = (u, v, w) => 1 - sstep(w * 0.18, w * 0.18 + 0.06, hexEdge(u, v));
  const rigato = (u, v, w) => { const t = Math.abs(fract(u) - 0.5) * 2, ww = Math.max(0.08, Math.min(1, w * 1.6)); return bump(t / ww); };
  const diamanti = (u, v) => { const a = fract(u + v) - 0.5, b = fract(u - v) - 0.5; return clamp01(1 - 2 * Math.max(Math.abs(a), Math.abs(b))); };
  // puntini a quinconce
  const puntini = (u, v, w) => {
    const r = Math.max(0.08, Math.min(0.48, w * 0.8));
    let d = Math.hypot(fract(u) - 0.5, fract(v) - 0.5);
    d = Math.min(d, Math.hypot(fract(u + 0.5) - 0.5, fract(v + 0.5) - 0.5));
    return bump(d / r);
  };
  // intreccio di cesto: blocchi 2×2 alterni di tre trecce orizzontali e verticali
  const intreccio = (u, v) => {
    const i = Math.floor(u * 2), j = Math.floor(v * 2), fu = fract(u * 2), fv = fract(v * 2);
    const hor = ((i + j) & 1) === 0, a = hor ? fv : fu, b = hor ? fu : fv;
    const strand = bump(Math.abs(fract(a * 3) - 0.5) * 2 / 0.92);
    return strand * (0.55 + 0.45 * Math.sin(Math.PI * b));
  };
  // fibra di carbonio: twill 2×2 con fasci larghi e piatti
  const carbonio = (u, v) => {
    const n = 4, i = Math.floor(u * n), j = Math.floor(v * n), fu = fract(u * n), fv = fract(v * n);
    const over = (((i + j) % 4) + 4) % 4 < 2;
    const across = over ? fv : fu, along = over ? fu : fv;
    return (0.55 + 0.45 * bump(Math.abs(across - 0.5) * 2 / 1.05)) * (0.75 + 0.25 * Math.sin(Math.PI * along)) * (over ? 1 : 0.82);
  };

  // ---- motivi 3d (x, y, z in unità di motivo)
  const fuzzy = (x, y, z) => clamp01((fbm(x * 3, y * 3, z * 3, 3) - 0.5) * 1.8 + 0.5 + (hash3(Math.floor(x * 12), Math.floor(y * 12), Math.floor(z * 12)) - 0.5) * 0.35);
  const pietra = (x, y, z, w) => {
    const [f1, f2, id] = worley(x, y, z, 0.9);
    const edge = sstep(0.02, 0.02 + Math.max(0.05, w * 0.35), f2 - f1);
    return clamp01(edge * (0.78 + 0.22 * id) - (1 - edge) * 0 + (fbm(x * 4, y * 4, z * 4, 2) - 0.5) * 0.18 * edge);
  };
  const lunare = (x, y, z) => {
    let h = 0.55 + (fbm(x * 2, y * 2, z * 2, 3) - 0.5) * 0.35;
    for (const [s, a] of [[1, 1], [2.3, 0.5]]) {
      const [f1, , id] = worley(x * s, y * s, z * s, 1);
      const r = 0.22 + 0.22 * id, c = f1 / r;
      h += a * (c < 1 ? (c * c - 1) * 0.55 : 0) + a * 0.22 * Math.exp(-(((c - 1) / 0.18) ** 2));
    }
    return clamp01(h);
  };
  const legno = (x, y, z) => {
    const r = Math.hypot(x, y) + 0.35 * fbm(x * 0.8, y * 0.8, z * 0.25, 3);
    const ring = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * r), 3);
    const grain = noise3(x * 9, y * 9, z * 0.6);
    return clamp01(0.75 * ring + 0.25 * grain);
  };

  // ---- immagine come rilievo: { w, h, data: Uint8Array grigi } ripetuta; invert, contrasto
  function imageSampler(img, invert, contrast) {
    if (!img || !img.data) return () => 0.5;
    const W = img.w, H = img.h, D = img.data, k = contrast || 1;
    return (u, v) => {
      const x = fract(u) * W - 0.5, y = (1 - fract(v)) * H - 0.5;
      const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
      const g = (i, j) => D[(((j % H) + H) % H) * W + (((i % W) + W) % W)] / 255;
      let val = (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty;
      if (invert) val = 1 - val;
      return clamp01((val - 0.5) * k + 0.5);
    };
  }

  // id, nome, tipo, funzione; righe: usa lo spessore delle righe
  const LIST = [
    { id: 'maglia', label: 'Maglia', kind: '2d', fn: maglia, aspect: 0.8 },
    { id: 'magliadoppia', label: 'Maglia doppia', kind: '2d', fn: magliaDoppia, aspect: 1.2 },
    { id: 'fuzzy', label: 'Fuzzy', kind: '3d', fn: fuzzy },
    { id: 'pietra', label: 'Pietra', kind: '3d', fn: pietra, righe: true },
    { id: 'nido', label: "Nido d'ape", kind: '2d', fn: nido, righe: true },
    { id: 'rigato', label: 'Rigato', kind: '2d', fn: rigato, righe: true },
    { id: 'diamanti', label: 'Diamanti', kind: '2d', fn: diamanti },
    { id: 'puntini', label: 'Puntini', kind: '2d', fn: puntini, righe: true },
    { id: 'intreccio', label: 'Intreccio', kind: '2d', fn: intreccio },
    { id: 'lunare', label: 'Suolo lunare', kind: '3d', fn: lunare },
    { id: 'carbonio', label: 'Fibra di carbonio', kind: '2d', fn: carbonio },
    { id: 'legno', label: 'Legno', kind: '3d', fn: legno },
    { id: 'immagine', label: 'Immagine', kind: '2d', fn: null },
  ];
  const byId = Object.fromEntries(LIST.map(p => [p.id, p]));

  // miniatura in scala di grigi (per la pagina): size × size, 2 ripetizioni
  function swatch(id, size, img) {
    const p = byId[id], out = new Uint8ClampedArray(size * size * 4);
    const f = p.id === 'immagine' ? imageSampler(img, false, 1) : p.fn;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const u = (i / size) * 2, v = (1 - j / size) * 2;
      let h = p.kind === '3d' ? f(u, v, 0.37, 0.3) : f(u, v, 0.3);
      // luce radente per far leggere il rilievo
      const k = (j * size + i) * 4, g = 70 + h * 170;
      out[k] = g; out[k + 1] = g; out[k + 2] = g; out[k + 3] = 255;
    }
    return out;
  }

  root.SPTEX = { LIST, byId, imageSampler, swatch, noise3, fbm, worley, sstep, clamp01 };
})(typeof globalThis !== 'undefined' ? globalThis : this);
