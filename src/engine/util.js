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

  Object.assign(SS, { dot, cross, norm, add, scale, basis, mat4, mulR, transpose, mulRR, rotZ, dirFromAngles, anglesFromDir, toMesh, fromMesh, free, transformMesh, meshBounds, fmt });
})(typeof globalThis !== 'undefined' ? globalThis : this);
