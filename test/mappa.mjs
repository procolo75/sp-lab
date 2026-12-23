// Quadro mappa: geometria sulla città d'esempio, conversione dei dati e linee di costa. Con un file .json di Overpass:
//   node test/mappa.mjs dati.json lat lon lato
import Module from 'manifold-3d';
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
const src = fs.readFileSync(new URL('../build.py', import.meta.url), 'utf8');
const files = [...src.matchAll(/rd\('(src\/[a-z-]+\.js|dati\/[a-z-]+\.js)'\)/g)].map(m => m[1]).filter(f => !/workbench|profilo|tool-|app\.js|geom\.js/.test(f));
for (const f of files) (0, eval)(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const { createGeom } = require('../src/geom.js');
const wasm = await Module(); wasm.setup();
const G = createGeom(wasm), S = globalThis.SPMAPPA;
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('   ✗', m); } };

const DEF = { luogo: null, latoM: 800, modo: 'strati', forma: 'rett', larghezza: 200, altezza: 200, base: 1.6, foglio: 0.8, gioco: 0.2, piatto: 250, strade: 'vie', larghMin: 1.2, verde: true, acqua: true, palazzi: true, hStd: 10, exagP: 1.5, colP: 'terreno', rilievo: false, exagT: 1.5,
  cornice: true, largCornice: 14, gancio: true, targhetta: true, titolo: '', sotto: '', coord: true, altTesto: 8, carattere: 'tondo', nord: true, segnaposto: 'cuore', dimSegna: 10, posSegna: [0, 0], colBase: '#f2efe6', colAcqua: '#3f7fb5', colVerde: '#6a9a55', colTerreno: '#d9cfb8', colStrade: '#3b3f45', colCornice: '#2b2b2b', colSegna: '#c8322b' };
function prova(nome, o, check = true) {
  const t0 = Date.now(), p = { ...DEF, ...o, __check: check }, r = G.build('mappa', p), ms = Date.now() - t0;
  console.log(`${nome}: ${r.parts.length} pezzi, ${ms} ms, ${Math.round(r.parts.reduce((a, q) => a + q.mesh.tri.length / 3, 0) / 1000)}k triangoli`);
  for (const q of r.parts) {
    ok(q.mesh.status === 'NoError' && q.mesh.volume > 0.5, `${q.name}: ${q.mesh.status} ${q.mesh.volume}`);
    const d = [0, 1].map(i => q.printMesh.max[i] - q.printMesh.min[i]);
    ok(Math.max(...d) <= p.piatto - 4, `${q.name} più grande del piatto: ${d.map(x => x.toFixed(1))}`);
  }
  for (const [a, b, v] of r.check || []) ok(v < 1, `${a} e ${b} si toccano: ${v} mm³`);
  if (p.modo === 'multi') ok(new Set(r.parts.map(q => q.color)).size <= 4, 'più di 4 colori');
  if (process.env.INFO) for (const [k, v] of r.info) console.log('     ', k + ':', v);
  return r;
}
const area = (r) => r.reduce((a, q) => a + S.areaDi(q), 0);
if (process.argv[2]) {
  const [, , f, lat, lon, lato] = process.argv, M = S.converti(JSON.parse(fs.readFileSync(f)).elements, +lat, +lon, +lato);
  Object.assign(M, { id: 'prova', nome: 'Prova', lat: +lat, lon: +lon, lato: +lato, data: '2026-01-01', quote: S.esempio().quote });
  S.salva(M).catch(() => {});
  const L = { luogo: { id: 'prova' }, latoM: +lato };
  globalThis.RIS = { strati: prova('strati', L), multi: prova('multi', { ...L, modo: 'multi' }), rilievo: prova('rilievo', { ...L, modo: 'multi', rilievo: true }) };
} else {
  // costa: l'acqua sta a destra del verso della linea
  ok(Math.abs(Math.abs(area(S.mare([[[0, 200], [0, -200]]], 100))) - 20000) < 1 && S.mare([[[0, 200], [0, -200]]], 100)[0].every(q => q[0] <= 0), 'costa verso sud: mare a ovest');
  ok(S.mare([[[0, -200], [0, 200]]], 100)[0].every(q => q[0] >= 0), 'costa verso nord: mare a est');
  ok(S.mare([[[10, 10], [20, 10], [20, 20], [10, 10]]], 100).length === 2, 'isola');
  ok(S.mare([[[-200, 50], [0, 50]], [[0, 50], [0, -50], [-200, -50]]], 100).length === 1, 'baia in due pezzi');
  for (const [t, a] of [['41.89, 12.49', 41.89], ['41,89; 12,49', 41.89], ['https://x.it/maps/@41.89,12.49,15z', 41.89], ['https://x.it/#map=15/41.89/12.49', 41.89], [`41°53'24.0"N 12°29'24.0"E`, 41.89], ['41.89; 12.49', 41.89], ['Via Roma 3', null], ['Roma, 00184', null]]) ok((S.coordinate(t) || { lat: null }).lat === a, 'coordinate: ' + t);
  // conversione: piani, parti, galleria, isolato con cortile
  const q = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => ({ lat: 41 + y / 111320, lon: 12 + x / (111320 * Math.cos(41 * Math.PI / 180)) }));
  const m = S.converti([
    { type: 'way', id: 1, tags: { building: 'yes', 'building:levels': '4' }, geometry: q(0, 0, 20, 20) }, { type: 'way', id: 2, tags: { building: 'yes', height: '30 m' }, geometry: q(40, 0, 60, 20) },
    { type: 'way', id: 3, tags: { 'building:part': 'yes', height: '12' }, geometry: q(40, 0, 60, 20) }, { type: 'way', id: 4, tags: { highway: 'residential', tunnel: 'yes' }, geometry: q(0, 40, 50, 60) }, { type: 'way', id: 6, tags: { highway: 'pedestrian', area: 'yes' }, geometry: q(80, 80, 120, 120) },
    { type: 'relation', id: 5, tags: { building: 'yes' }, members: [{ type: 'way', role: 'outer', geometry: q(-60, -60, -20, -20).slice(0, 3) }, { type: 'way', role: 'outer', geometry: q(-60, -60, -20, -20).slice(2) }, { type: 'way', role: 'inner', geometry: q(-50, -50, -30, -30) }] },
  ], 41, 12, 400);
  ok(m.palazzi.length === 3 && m.strade.length === 0 && m.piazze.length === 1, 'conversione'); ok(Math.abs(m.palazzi[0].h - 12.4) < 0.01, 'piani');
  ok(m.palazzi.some(x => x.r.length === 2) && m.palazzi.some(x => x.h === 12) && !m.palazzi.some(x => x.h === 30), 'cortile e parti');
  // dati IGM: proiezione (valore di riferimento di PROJ) e unione delle fonti
  const I = globalThis.SPIGM, w = 'PROJCS["RDN2008_Italy_zone",GEOGCS["G",DATUM["D",SPHEROID["GRS_1980",6378137.0,298.257222101]]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",7000000.0],PARAMETER["Central_Meridian",12.0],PARAMETER["Scale_Factor",0.9985]]';
  const [ex, ey] = I._proiezione(w)(40.8, 14.08); ok(Math.hypot(ex - 7175271.511359, ey - 4513664.655594) < 0.01, 'proiezione IGM');
  const qq = (a, b, c, d) => [[[a, b], [c, b], [c, d], [a, d]]], B = { id: 'x', lato: 400, lat: 41, lon: 12, palazzi: [{ h: 9, r: qq(0, 0, 20, 20) }], strade: [{ w: 5, k: 2, l: [[-100, 0], [100, 0]] }], verde: [], acqua: [],
    igm: { palazzi: [{ h: null, r: qq(1, 1, 21, 21) }, { h: null, r: qq(50, 50, 70, 70) }], strade: [{ w: 5, k: 2, l: [[-100, 3], [100, 3]] }, { w: 5, k: 2, l: [[0, 0], [0, 100]] }], verde: [qq(-100, -100, 0, 0)], acqua: [] } };
  const mix = I.vista(B, 'insieme'); ok(mix.palazzi.length === 2 && mix.strade.length === 2 && mix.verde.length === 1, 'unione IGM');
  ok(I.vista(B, 'osm') === B && I.vista(B, 'igm').palazzi.length === 2 && Math.abs(I.conta(mix).verde - 1) < 0.05, 'fonti e conteggi');
  prova('strati', {});
  prova('senza freccia del nord', { nord: false });
  prova('nord, quadro piccolo senza targhetta', { larghezza: 80, altezza: 80, targhetta: false });
  prova('strati, foglio fine', { foglio: 1, gioco: 0.3, targhetta: false, cornice: false });
  for (const segnaposto of ['cuore', 'spilla']) for (const dimSegna of [2, 4, 10]) {
    const s = prova(`${segnaposto} da ${dimSegna} mm`, { segnaposto, dimSegna }).parts.find(x => x.name === 'Segnaposto').mesh;
    ok(s.max[0] - s.min[0] <= dimSegna * 1.02, `${segnaposto} ${dimSegna}: largo ${s.max[0] - s.min[0]}`);
  }
  prova('tondo', { forma: 'tondo' });
  prova('senza acqua e verde', { acqua: false, verde: false });
  prova('multicolore', { modo: 'multi' });
  prova('multicolore, palazzi come le strade', { modo: 'multi', colP: 'strade' });
  prova('rilievo', { modo: 'multi', rilievo: true });
  prova('rilievo, palazzi come le strade', { modo: 'multi', rilievo: true, colP: 'strade' });
  const t = prova('tessere', { larghezza: 480, altezza: 300 });
  ok(t.parts.some(x => / A1$/.test(x.name)) && t.parts.filter(x => /^Cornice/.test(x.name)).length >= 6, 'tessere e cornice divise');
  prova('tondo a tessere', { forma: 'tondo', larghezza: 400 });
  prova('multicolore a tessere', { modo: 'multi', larghezza: 400, altezza: 260 });
}
console.log(fail ? `${fail} controlli falliti` : 'tutto ok');
if (!globalThis.RIS || !process.env.KEEP) process.exit(fail ? 1 : 0);
