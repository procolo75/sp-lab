import { loadSS } from './load.mjs';
import fs from 'fs';
const { SS, wasm } = await loadSS();
const { Manifold } = wasm;
const opts = { bed: { w: 250, d: 250, h: 250 }, overhang: { angle: 45, bridge: 5 }, pins: { on: true, stampa: true, diam: 4, gioco: 0.25, lunghezza: 12 }, maxCuts: 4, timeLimit: 30 };
const models = {
  T: Manifold.union([Manifold.cube([20, 20, 60]).translate([40, 0, 0]), Manifold.cube([100, 20, 15]).translate([0, 0, 60])]),
  fungo: Manifold.union([Manifold.cylinder(40, 8, 8, 48), Manifold.cylinder(12, 35, 35, 96).translate([0, 0, 40])]),
  arco: Manifold.cube([100, 20, 50]).subtract(Manifold.cylinder(30, 30, 30, 96).rotate([90, 0, 0]).translate([50, 25, 0])),
  sfera: Manifold.sphere(30, 96),
  croce: Manifold.union([Manifold.cube([80, 16, 16], true), Manifold.cube([16, 80, 16], true), Manifold.cube([16, 16, 80], true)]),
  sedia: Manifold.union([Manifold.cube([50, 50, 6]).translate([0, 0, 45]), ...[[0, 0], [44, 0], [0, 44], [44, 44]].map(([x, y]) => Manifold.cube([6, 6, 45]).translate([x, y, 0])), Manifold.cube([50, 6, 50]).translate([0, 44, 51])]),
  toro: Manifold.cylinder(10, 40, 40, 96).subtract(Manifold.cylinder(10, 28, 28, 96)).rotate([90, 0, 0]).add(Manifold.cube([30, 30, 30], true).translate([0, 0, 50])),
  ponte: Manifold.union([Manifold.cube([15, 15, 50]), Manifold.cube([15, 15, 50]).translate([85, 0, 0]), Manifold.cube([100, 15, 12]).translate([0, 0, 50])]),
};
let fail = 0;
// lo zip dei piatti contiene file .3mf (non .model)
async function unzipAll(u8) { return Object.entries(globalThis.fflate.unzipSync(u8)); }
const check = (c, msg) => { if (!c) { fail++; console.log('   ✗', msg); } };
fs.mkdirSync(new URL('./out', import.meta.url), { recursive: true });
for (const [name, m] of Object.entries(models)) {
  const t0 = Date.now();
  const P = SS.prep(SS.toMesh(m));
  const asIs = SS.analyze(P, [0, 0, 1], opts.overhang), best0 = SS.bestOrientation(m, P, opts.overhang);
  const s = SS.search(m, { ...opts, ...opts.overhang }, () => {});
  const res = SS.process(m, s.cuts, opts);
  const volP = res.pieces.reduce((a, p) => a + p.vol, 0);
  console.log(`${name}: sbalzo così ${asIs.bad.toFixed(0)} mm², orientato ${best0.bad.toFixed(0)} → ${s.cuts.length} tagli, ${res.pieces.length} pezzi, sbalzo residuo ${res.pieces.map(p => p.bad.toFixed(0)).join('/')} mm², perni ${res.pins.length}, piatti ${res.nPlates}, vol ${(volP / m.volume() * 100).toFixed(1)}%, ${s.evals} prove, ${Date.now() - t0} ms`);
  res.warnings.forEach(w => console.log('   !', w));
  check(res.pieces.every(p => p.bad <= 1), 'pezzi con sbalzo');
  check(volP <= m.volume() + 1e-3 && volP > m.volume() * 0.97, 'volume');
  check(res.items.every(it => it.oversize !== true), 'piatto');
  for (const it of res.items) { const b = SS.meshBounds(it.mesh); check(b.min[0] >= -0.01 && b.min[1] >= -0.01 && b.max[0] <= 250.01 && b.max[1] <= 250.01 && Math.abs(b.min[2]) < 1e-3, `${it.name} fuori dal piatto`); }
  for (const [fn, data] of SS.exportFiles(res, 'plates', name)) fs.writeFileSync(new URL('./out/' + fn, import.meta.url), data);
  for (const [fn, data] of SS.exportFiles(res, 'plain', name)) fs.writeFileSync(new URL('./out/' + fn, import.meta.url), data);
  // rilettura del 3MF prodotto
  const back = await SS.loadModel(name + '.3mf', SS.exportFiles(res, 'plates', name)[0][1]);
  // i 3MF semplici per piatto si rileggono e insieme hanno lo stesso volume
  let volPlain = 0;
  const plainZip = SS.exportFiles(res, 'plain', name)[0][1];
  for (const [fn, data] of await unzipAll(plainZip)) volPlain += (await SS.loadModel(fn, data)).m.volume();
  check(Math.abs(volPlain - back.m.volume()) < 1, 'volume dei 3MF per piatto');
  check(Math.abs(back.m.volume() - (volP + (res.pins.length ? res.items.filter(i => i.pin).length * 0 : 0))) / volP < 0.2, 'rilettura 3MF');
}
console.log(fail ? `${fail} controlli falliti` : 'tutto ok');
process.exit(fail ? 1 : 0);
