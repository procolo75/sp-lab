// Prova delle texture: per ogni motivo e mappatura su cubo, cilindro e sfera
// la superficie resta chiusa, il fondo protetto resta fermo sul piano e i triangoli stanno sotto il tetto.
import { loadSS } from './load.mjs';
const { SS, wasm } = await loadSS();
const { Manifold } = wasm;
const shapes = {
  cubo: Manifold.cube([30, 30, 30], true).translate([0, 0, 15]),
  cilindro: Manifold.cylinder(40, 18, 18, 96),
  sfera: Manifold.sphere(18, 64).translate([0, 0, 18]),
};
let fails = 0;
const fail = (m) => { fails++; console.log('   ! ' + m); };
for (const [nm, base] of Object.entries(shapes)) {
  const t0 = Date.now();
  for (const p of globalThis.SPTEX.LIST) {
    if (p.id === 'immagine') continue;
    for (const map of nm === 'cilindro' ? ['tri', 'cyl'] : nm === 'sfera' ? ['tri', 'sph'] : ['tri', 'plane']) {
      const o = { pattern: p.id, sx: 6, sy: 6, linked: true, depth: 0.8, rot: 15, dir: 'out', map, righe: 0.3, protBottom: true, angBottom: 30, margin: 1, protTop: false, brushMode: 'protect' };
      const cap = 120000, P = SS.tex.prepare(base, SS.tex.wantedL(o), cap);
      if (P.nT > cap * 1.2) fail(`${nm}/${p.id}: ${P.nT} triangoli oltre il tetto ${cap}`);
      const r = SS.tex.displace(P, o, null, null);
      for (let i = 0; i < r.pos.length; i++) if (!isFinite(r.pos[i])) { fail(`${nm}/${p.id}: posizione non valida`); break; }
      // fondo: nessun vertice sotto il piano e quelli del fondo fermi
      let zmin = Infinity, moved = 0;
      for (let i = 0; i < P.nV; i++) { zmin = Math.min(zmin, r.pos[i * 3 + 2]); if (P.pos[i * 3 + 2] < P.min[2] + 1e-4 && Math.abs(r.pos[i * 3 + 2] - P.pos[i * 3 + 2]) > 1e-4) moved++; }
      if (zmin < P.min[2] - 1e-3) fail(`${nm}/${p.id}/${map}: sotto il piano di ${(P.min[2] - zmin).toFixed(3)} mm`);
      if (nm !== 'sfera' && moved) fail(`${nm}/${p.id}/${map}: ${moved} vertici del fondo spostati`);
      // rilievo vero: qualche vertice si è mosso
      let mx = 0; for (let i = 0; i < r.pos.length; i++) mx = Math.max(mx, Math.abs(r.pos[i] - P.pos[i]));
      if (mx < 0.2) fail(`${nm}/${p.id}/${map}: rilievo quasi nullo (${mx.toFixed(2)} mm)`);
      const f = SS.tex.finalize(r.pos, P.tri);
      if (!f.ok) fail(`${nm}/${p.id}/${map}: superficie non chiusa`);
      const v0 = base.volume();
      if (!(f.vol > v0 * 0.97 && f.vol < v0 * 1.25)) fail(`${nm}/${p.id}/${map}: volume ${f.vol.toFixed(0)} contro ${v0.toFixed(0)}`);
    }
  }
  console.log(`${nm}: ${globalThis.SPTEX.LIST.length - 1} motivi provati in ${Date.now() - t0} ms`);
}
// pennello: dove si dipinge con "proteggi" il rilievo sparisce
{
  const base = shapes.cubo, o = { pattern: 'diamanti', sx: 5, sy: 5, linked: true, depth: 1, dir: 'out', map: 'tri', protBottom: false, brushMode: 'protect' };
  const P = SS.tex.prepare(base, SS.tex.wantedL(o), 80000);
  const dabs = new Float32Array([15, 0, 15, 6, 1]);
  const w = SS.tex.weights(P, o, dabs);
  let inside = 0, bad = 0;
  for (let i = 0; i < P.nV; i++) if (Math.hypot(P.pos[i * 3] - 15, P.pos[i * 3 + 1], P.pos[i * 3 + 2] - 15) < 3) { inside++; if (w[i] > 0.01) bad++; }
  if (!inside || bad) fail(`pennello: ${bad} vertici su ${inside} ancora con texture`);
  const w2 = SS.tex.weights(P, { ...o, brushMode: 'apply' }, dabs);
  let far = 0; for (let i = 0; i < P.nV; i++) if (P.pos[i * 3] < -10 && w2[i] > 0) far++;
  if (far) fail(`pennello "solo dove dipingo": ${far} vertici lontani con texture`);
  // cancella dopo dipingi
  const w3 = SS.tex.weights(P, o, new Float32Array([15, 0, 15, 6, 1, 15, 0, 15, 6, 0]));
  let back = 0; for (let i = 0; i < P.nV; i++) if (Math.hypot(P.pos[i * 3] - 15, P.pos[i * 3 + 1], P.pos[i * 3 + 2] - 15) < 3 && w3[i] < 0.99) back++;
  if (back) fail(`pennello cancella: ${back} vertici ancora protetti`);
  console.log('pennello: ok');
}
// immagine come rilievo
{
  const img = { w: 4, h: 4, data: new Uint8Array([0, 255, 0, 255, 255, 0, 255, 0, 0, 255, 0, 255, 255, 0, 255, 0]) };
  const o = { pattern: 'immagine', sx: 8, sy: 8, linked: false, depth: 0.6, dir: 'out', map: 'tri', protBottom: true, angBottom: 30, margin: 0.6, contrast: 1 };
  const P = SS.tex.prepare(shapes.cubo, SS.tex.wantedL(o), 150000), r = SS.tex.displace(P, o, null, img);
  if (!SS.tex.finalize(r.pos, P.tri).ok) fail('immagine: superficie non chiusa');
  console.log('immagine: ok');
}
// il worker risponde alle richieste della texture
{
  const H = globalThis.SSWorker.handle, out = [];
  const stl = SS.buildSTL([SS.toMesh(shapes.cilindro)]);
  await H({ id: 1, type: 'texLoad', name: 'c.stl', bytes: stl.buffer }, (d) => out.push(d));
  const o = { pattern: 'maglia', sx: 5, sy: 5, linked: true, depth: 0.6, dir: 'out', map: 'cyl', protBottom: true, angBottom: 30, margin: 1, protTop: true, angTop: 30, brushMode: 'protect' };
  await H({ id: 2, type: 'texPreview', opts: o, dabs: null, cap: 60000 }, (d) => out.push(d));
  await H({ id: 3, type: 'texExport', opts: o, dabs: null, kind: '3mf', title: 'prova', cap: 300000 }, (d) => out.push(d));
  const ex = out.find(d => d.id === 3);
  if (!ex || !ex.ok || !ex.files[0][1].length) fail('worker: export texture non riuscito');
  console.log(`worker: anteprima ${out.find(d => d.id === 2).triangles} triangoli, export ${ex.triangles} triangoli, lati ${ex.L.toFixed(2)} mm`);
}
console.log(fails ? `${fails} problemi` : 'texture: tutto ok');
process.exit(fails ? 1 : 0);
