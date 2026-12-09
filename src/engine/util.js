// Senza Supporti: funzioni comuni. Ogni file aggiunge le sue funzioni a globalThis.SS,
// così lo stesso codice gira nel Web Worker della pagina e in node (test).
(function (root) {
  const SS = root.SS = root.SS || {};
  SS.init = (wasm) => { SS.W = wasm; };

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

  // base ortonormale (e1, e2, n) di un piano con normale n: righe della rotazione che porta n su +Z
  function basis(n) {
    n = norm(n);
    const a = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const e1 = norm(cross(a, n)), e2 = cross(n, e1);
    return [e1, e2, n];
  }
  // Mat4 di manifold (colonne) da una rotazione R (righe) e una traslazione t: p' = R p + t
  const mat4 = (R, t = [0, 0, 0]) => [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1];
  const mulR = (R, p) => [dot(R[0], p), dot(R[1], p), dot(R[2], p)];
  const transpose = (R) => [[R[0][0], R[1][0], R[2][0]], [R[0][1], R[1][1], R[2][1]], [R[0][2], R[1][2], R[2][2]]];
  const mulRR = (A, B) => { const Bt = transpose(B); return A.map(r => Bt.map(c => dot(r, c))); };
  const rotZ = (deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };

  // normale da azimut/elevazione in gradi e ritorno
  const dirFromAngles = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]; };
  const anglesFromDir = (n) => { n = norm(n); return { az: ((Math.atan2(n[1], n[0]) * 180 / Math.PI) + 360) % 360, el: Math.asin(Math.max(-1, Math.min(1, n[2]))) * 180 / Math.PI }; };

  // manifold -> {pos, tri} e ritorno
  function toMesh(m) {
    const g = m.getMesh(), np = g.numProp, vp = g.vertProperties;
    let pos;
    if (np === 3) pos = Float32Array.from(vp);
    else { const nv = vp.length / np; pos = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { pos[i * 3] = vp[i * np]; pos[i * 3 + 1] = vp[i * np + 1]; pos[i * 3 + 2] = vp[i * np + 2]; } }
    return { pos, tri: Uint32Array.from(g.triVerts) };
  }
  function fromMesh(mesh) {
    const { Mesh, Manifold } = SS.W;
    const M = new Mesh({ numProp: 3, vertProperties: mesh.pos instanceof Float32Array ? mesh.pos : Float32Array.from(mesh.pos), triVerts: mesh.tri instanceof Uint32Array ? mesh.tri : Uint32Array.from(mesh.tri) });
    M.merge();
    return new Manifold(M);
  }
  // libera i manifold temporanei
  const free = (...ms) => { for (const m of ms) if (m && m.delete) { try { m.delete(); } catch (e) {} } };

  // trasforma un mesh con R e t (copia)
  function transformMesh(mesh, R, t = [0, 0, 0]) {
    const p = mesh.pos, out = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      out[i] = R[0][0] * x + R[0][1] * y + R[0][2] * z + t[0];
      out[i + 1] = R[1][0] * x + R[1][1] * y + R[1][2] * z + t[1];
      out[i + 2] = R[2][0] * x + R[2][1] * y + R[2][2] * z + t[2];
    }
    return { pos: out, tri: mesh.tri };
  }
  function meshBounds(mesh) {
    const p = mesh.pos, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
    return { min, max };
  }

  const fmt = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toString().replace('.', ',');

  // Facce piatte pulite: le sezioni di taglio e le zone alleggerite escono a ventagli di triangoli lunghi
  // e sottilissimi (anche 50 mm), che nello slicer si vedono come triangoloni. Qui: (1) i lati più lunghi di maxLen
  // si dividono a metà (anche nel triangolo vicino, così il solido resta chiuso); (2) sulle facce piane si girano
  // le diagonali finché i triangoli sono di Delaunay (belli larghi). La forma non cambia: i punti nuovi stanno sui
  // lati e i giri si fanno solo tra triangoli nello stesso piano.
  function tidyMesh(mesh, maxLen = 3, planeTol = 2e-3) {
    const P = Array.from(mesh.pos), T = Array.from(mesh.tri), E = new Map();
    const K = 2 ** 26, key = (a, b) => (a < b ? a * K + b : b * K + a);
    const addE = (a, b, t) => { const k = key(a, b), v = E.get(k); if (v) v.push(t); else E.set(k, [t]); };
    const delE = (a, b, t) => { const k = key(a, b), v = E.get(k); if (!v) return; const i = v.indexOf(t); if (i >= 0) v.splice(i, 1); if (!v.length) E.delete(k); };
    const other = (a, b, t) => { const v = E.get(key(a, b)); if (!v || v.length !== 2) return -1; return v[0] === t ? v[1] : v[0]; };
    const setT = (t, a, b, c) => { T[3 * t] = a; T[3 * t + 1] = b; T[3 * t + 2] = c; addE(a, b, t); addE(b, c, t); addE(c, a, t); };
    const clrT = (t) => { const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2]; delE(a, b, t); delE(b, c, t); delE(c, a, t); };
    for (let t = 0; t < T.length / 3; t++) { addE(T[3 * t], T[3 * t + 1], t); addE(T[3 * t + 1], T[3 * t + 2], t); addE(T[3 * t + 2], T[3 * t], t); }
    const d2 = (a, b) => { const x = P[3 * a] - P[3 * b], y = P[3 * a + 1] - P[3 * b + 1], z = P[3 * a + 2] - P[3 * b + 2]; return x * x + y * y + z * z; };
    const nrm = (a, b, c) => { const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2], vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    const vtx = (t, i) => T[3 * t + ((i % 3) + 3) % 3];

    // diagonali di Delaunay sulle facce piane
    const ang = (p, a, b) => { // angolo in p del triangolo p,a,b
      const ux = P[3 * a] - P[3 * p], uy = P[3 * a + 1] - P[3 * p + 1], uz = P[3 * a + 2] - P[3 * p + 2], vx = P[3 * b] - P[3 * p], vy = P[3 * b + 1] - P[3 * p + 1], vz = P[3 * b + 2] - P[3 * p + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      return Math.atan2(Math.hypot(cx, cy, cz), ux * vx + uy * vy + uz * vz);
    };
    function flip() {
      const edges = [...E.keys()];
      let guard = 0;
      while (edges.length && guard++ < 1e7) {
        const k = edges.pop(), v = E.get(k);
        if (!v || v.length !== 2) continue;
        const [t, u] = v;
        // lato a->b in t, b->a in u
        let i = 0; while (i < 3 && key(vtx(t, i), vtx(t, i + 1)) !== k) i++;
        const a = vtx(t, i), b = vtx(t, i + 1), c = vtx(t, i + 2);
        let j = 0; while (j < 3 && !(vtx(u, j) === b && vtx(u, j + 1) === a)) j++;
        if (j === 3) continue;
        const d = vtx(u, j + 2);
        if (c === d || E.has(key(c, d))) continue;
        const n1 = nrm(a, b, c), n2 = nrm(b, a, d), m1 = nrm(c, a, d), m2 = nrm(c, d, b);
        const n = [n1[0] + n2[0], n1[1] + n2[1], n1[2] + n2[2]], ln = Math.hypot(...n);
        if (ln < 1e-12) continue;
        // stesso piano: altezza del tetraedro a,b,c,d sulla sua faccia più grande (stabile anche coi triangoli sottili)
        const vol6 = Math.abs(n1[0] * (P[3 * d] - P[3 * a]) + n1[1] * (P[3 * d + 1] - P[3 * a + 1]) + n1[2] * (P[3 * d + 2] - P[3 * a + 2]));
        const big = Math.max(Math.hypot(...n1), Math.hypot(...n2), Math.hypot(...m1), Math.hypot(...m2));
        if (vol6 > planeTol * big) continue;
        // i due nuovi triangoli devono restare dritti
        const eps = 1e-9 * ln;
        if (m1[0] * n[0] + m1[1] * n[1] + m1[2] * n[2] <= eps || m2[0] * n[0] + m2[1] * n[1] + m2[2] * n[2] <= eps) continue;
        if (ang(c, a, b) + ang(d, b, a) <= Math.PI + 1e-9) continue;
        clrT(t); clrT(u); setT(t, c, a, d); setT(u, c, d, b);
        edges.push(key(a, c), key(c, b), key(b, d), key(d, a));
      }
    }

    // lati lunghi divisi a metà (anche nel triangolo vicino)
    function split() {
      const L2 = maxLen * maxLen;
      const stack = []; for (let t = 0; t < T.length / 3; t++) stack.push(t);
      let guard = 0;
      while (stack.length && guard++ < 4e6) {
        const t = stack.pop();
        let i = -1, best = L2;
        for (let k = 0; k < 3; k++) { const l = d2(vtx(t, k), vtx(t, k + 1)); if (l > best) { best = l; i = k; } }
        if (i < 0) continue;
        const a = vtx(t, i), b = vtx(t, i + 1), c = vtx(t, i + 2), u = other(a, b, t);
        if (u < 0) continue;
        let j = 0; while (j < 3 && !(vtx(u, j) === b && vtx(u, j + 1) === a)) j++;
        if (j === 3) continue;
        const d = vtx(u, j + 2), m = P.length / 3;
        P.push((P[3 * a] + P[3 * b]) / 2, (P[3 * a + 1] + P[3 * b + 1]) / 2, (P[3 * a + 2] + P[3 * b + 2]) / 2);
        const t2 = T.length / 3, u2 = t2 + 1;
        clrT(t); clrT(u);
        setT(t, a, m, c); setT(t2, m, b, c); setT(u, b, m, d); setT(u2, m, a, d);
        stack.push(t, t2, u, u2);
      }
    }

    // prima Delaunay (i ventagli diventano triangoli larghi), poi i lati lunghi divisi, poi di nuovo Delaunay
    flip(); split(); flip();

    return { pos: Float32Array.from(P), tri: Uint32Array.from(T) };
  }

  Object.assign(SS, { tidyMesh, dot, cross, norm, add, scale, basis, mat4, mulR, transpose, mulRR, rotZ, dirFromAngles, anglesFromDir, toMesh, fromMesh, free, transformMesh, meshBounds, fmt });
})(typeof globalThis !== 'undefined' ? globalThis : this);
