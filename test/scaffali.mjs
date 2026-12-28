// Scaffale: solidi validi, pezzi nel piatto, niente compenetrazioni da montato, niente sbalzi in stampa
import { createRequire } from 'module';
import { loadSS } from './load.mjs';
const require = createRequire(import.meta.url);
require('../src/mensole.js'); require('../src/scaffali.js');
const { createGeom } = require('../src/geom.js');
const { SS, wasm } = await loadSS();
const G = createGeom(wasm);
const { Manifold, Mesh, CrossSection } = wasm;
// a strati: ogni parte di strato che sporge da quello sotto più di quanto concede l'angolo deve essere un ponte corto,
// cioè stare tra appoggi da due lati (l'inviluppo dei punti d'appoggio la copre) ed essere larga al massimo "ponte"
function strati(mesh, ponte = 6, h = 0.2) {
  const mm = new Mesh({ numProp: 3, vertProperties: mesh.pos, triVerts: mesh.tri }); mm.merge();
  const m = Manifold.ofMesh(mm), male = []; let sotto = m.slice(h / 2);
  for (let z = h * 1.5; z < mesh.max[2]; z += h) {
    const c = m.slice(z), sp = c.subtract(sotto.offset(h * 1.04, 'Miter', 4)).offset(0.1, 'Miter', 4).offset(-0.1, 'Miter', 4);   // riunisce le due metà della cima di un foro
    if (sp.area() > 0.05) for (const q of sp.decompose()) {
      if (q.area() < 0.3 || q.subtract(sotto.offset(0.8, 'Miter', 4)).area() < 0.05) continue;   // meno di due righe di ugello: la cima di un foro tondo
      const app = q.offset(0.45, 'Miter', 4).intersect(sotto), inv = app.isEmpty() ? null : app.hull();
      const fuori = inv ? q.subtract(inv.offset(0.05, 'Miter', 4)).area() : q.area(), largo = !q.offset(-(ponte / 2 + 0.05), 'Miter', 4).isEmpty();
      if (fuori > 0.15 * q.area() || largo) { const b = q.bounds(); male.push(`z ${z.toFixed(1)} ${largo ? 'ponte largo' : 'senza appoggio'} ${q.area().toFixed(1)} mm² a ${[...b.min, ...b.max].map(v => v.toFixed(1))}`); }
    }
    sotto = c;
  }
  return male;
}
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('   ✗', m); } };
export const DEF = { larghezza: 400, profondita: 160, ripiani: 3, uguali: true, distanza: 190, primo: 80, spessore: 1.6, bordo: 16, superficie: 'piena', montante: 18, aggancio: 'viti', vite: 'M3', esagono: 6, gioco: 0.15, squadrette: true, muro: true, piatto: 250, materiale: 'pla', cosa: 'tutto' };
const casi = { base: {}, basso: { distanza: 100, primo: 60 }, alto: { distanza: 450, larghezza: 230, ripiani: 2 }, griglia: { superficie: 'griglia' }, minimo: { larghezza: 100, profondita: 80, ripiani: 2, distanza: 130, primo: 50 }, fondo: { profondita: 240, distanza: 320, larghezza: 230 }, grande: { larghezza: 1000, ripiani: 5, distanza: 280 }, grosso: { vite: 'M5', esagono: 10 }, medio: { vite: 'M4', esagono: 8 }, senza: { squadrette: false, muro: false }, stretto: { vite: 'M5', esagono: 10, profondita: 80, montante: 40, bordo: 30, spessore: 4 }, modulo: { cosa: 'modulo' }, prova: { cosa: 'prova' }, provaChiusa: { cosa: 'prova', superficie: 'piena' }, soloRipiani: { cosa: 'ripiani' }, soloFianchi: { cosa: 'fianchi' }, piccoli: { cosa: 'piccoli' } };
// node test/scaffali.mjs [viti|esagono]: senza argomento li prova tutti e due
for (const aggancio of process.argv[2] ? [process.argv[2]] : ['viti', 'esagono']) for (const [nome, o] of Object.entries(casi)) {
  const t0 = Date.now(), p = { ...DEF, ...o, aggancio, __check: true }, r = G.build('scaffale', p);
  console.log(`${aggancio} ${nome}: ${r.parts.length} pezzi, ${Date.now() - t0} ms · ${r.info.filter(x => /Filam|Viti|Perni|Carico|Nota/.test(x[0])).map(x => x[1]).join(' · ')}`);
  ok(r.parts.some(q => q.role === 'body' || q.role === 'pin'), 'niente da stampare');
  if (nome === 'prova') ok(r.parts.filter(q => q.role === 'body').length === 3, 'prova: ' + r.parts.map(q => q.name));
  const visti = new Set();
  for (const q of r.parts) {
    ok(q.mesh.status === 'NoError' && q.mesh.volume > 1, `${q.name}: ${q.mesh.status}`);
    if (q.role === 'ghost') continue;
    const d = [0, 1, 2].map(i => q.printMesh.max[i] - q.printMesh.min[i]);
    ok(Math.max(d[0], d[1]) <= p.piatto - 5, `${q.name} fuori dal piatto: ${d.map(x => x.toFixed(1))}`);
    if (d[2] > p.piatto) ok(false, `${q.name} troppo alto`);
    const k = q.tipo + d.map(x => x.toFixed(2)) + q.printMesh.volume.toFixed(0); if (visti.has(k)) continue; visti.add(k);
    if (q.role !== 'pin') { const mm = new Mesh({ numProp: 3, vertProperties: q.printMesh.pos, triVerts: q.printMesh.tri }); mm.merge(); const nc = Manifold.ofMesh(mm).decompose().length; ok(nc === 1, `${q.name}: ${nc} corpi staccati`); }
    const ml = strati(q.printMesh); ok(!ml.length, `${q.name}: ${ml.length} sbalzi, ${ml.slice(0, 4).join(' | ')}`);
  }
  // modulare: con distanze uguali i pezzi in mezzo sono identici, e uno scaffale con un ripiano in più ha la stessa base e la stessa cima
  if (nome === 'base') {
    const im = (r) => r.parts.filter(q => q.role === 'body').map(q => ({ n: q.name, v: q.printMesh.volume, d: [0, 1, 2].map(i => +(q.printMesh.max[i] - q.printMesh.min[i]).toFixed(2)).join() }));
    const r4 = im(G.build('scaffale', { ...p, ripiani: 4, __check: false })), r3 = im(r), av = r4.slice();
    for (const q of r3) { const i = av.findIndex(w => w.d === q.d && Math.abs(w.v - q.v) < 1); ok(i >= 0, `${q.n}: con un ripiano in più andrebbe ristampato`); if (i >= 0) av.splice(i, 1); }
    console.log('  modulo in più:', av.map(q => q.n).join(', '));
  }
  for (const [x, y, v] of r.check) ok(v < 0.5, `${x} e ${y} si toccano: ${v} mm³`);
}
console.log(fail ? `${fail} controlli falliti` : 'scaffali ok');
process.exit(fail ? 1 : 0);
