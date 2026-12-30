// Perno a scatto con testa: solidi validi, Ø della testa come richiesto, testa svasata a filo e senza compenetrazioni nella piastrina
import { createRequire } from 'module';
import { loadSS } from './load.mjs';
const require = createRequire(import.meta.url);
const { createGeom } = require('../src/geom.js');
const { wasm } = await loadSS();
const G = createGeom(wasm), { Manifold, Mesh } = wasm;
const solido = (q) => { const m = new Mesh({ numProp: 3, vertProperties: q.pos, triVerts: q.tri }); m.merge(); return Manifold.ofMesh(m); };
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('   ✗', m); } };
const DEF = { tipo: 'scatto', estremita: 'testa', base: 'piatta', formaTesta: 'cilindrica', testaDiam: 14.8, spessoreBase: 2.4, diam: 8, presa: 6, tolleranza: 0.15, prova: true };
for (const base of ['piatta', 'tonda']) for (const formaTesta of ['cilindrica', 'svasata']) for (const [diam, presa, testaDiam] of [[8, 6, 14.8], [8, 6, 12], [8, 6, 40], [3, 3, 6], [3, 1, 4], [20, 10, 14.8], [30, 60, 80]]) {
  const p = { ...DEF, base, formaTesta, diam, presa, testaDiam }, id = `${base} ${formaTesta} Ø${diam} presa ${presa} testa ${testaDiam}`;
  const r = G.build('perno', p); if (r.error || !r.parts) { ok(false, id + ': ' + r.error); continue; }
  const [perno, pl] = r.parts, note = r.info.filter(i => i[0] === 'Nota' && i[1].startsWith('~')), P = solido(perno.mesh), S = solido(pl.mesh);
  ok(P.status() === 'NoError' || P.status() === 0 || P.status().value === 0, id + ' stato'); ok(P.decompose().length === 1, id + ' più pezzi');
  const largo = perno.mesh.max[0] - perno.mesh.min[0];
  if (!note.length) ok(Math.abs(largo - testaDiam) < 0.05 || largo > testaDiam && testaDiam < diam * 1.12 + 1, `${id}: testa ${largo.toFixed(2)}`);
  const sv = formaTesta === 'svasata';
  ok(Math.abs(perno.mesh.min[2]) < 1e-3, id + ' z');
  const v = P.translate([0, 0, sv ? 0 : -p.spessoreBase]).intersect(S.translate([0, 0, 0])).volume();   // la piastrina torna attorno al perno
  // il dentino appoggia sulla faccia z = presa, dove il foro ha lo smusso
  ok(v < 0.02, `${id}: compenetrazione ${v.toFixed(3)}`);
  console.log(id, '→', largo.toFixed(1), note.map(n => n[1]).join(' '), 'stampa z', (perno.printMesh || perno.mesh).min[2].toFixed(2), (pl.printMesh || pl.mesh).min[2].toFixed(2));
}
const d = G.build('perno', { ...DEF, estremita: 'doppio' }); ok(d.parts.length === 3 && !d.info.some(i => i[0] === 'Testa'), 'doppio');
console.log(fail ? `${fail} controlli falliti` : 'tutto ok');
process.exit(fail ? 1 : 0);
