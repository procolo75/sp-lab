// Uso: node test/cli.mjs modello.stl|3mf [cartella-uscita]
// stesso motore della pagina: proposta dei tagli, perni, piatti, 3MF con i piatti
import { loadSS } from './load.mjs';
import fs from 'fs'; import path from 'path';
const { SS } = await loadSS();
const file = process.argv[2], outDir = process.argv[3] || path.dirname(file);
const B = +(process.env.BED || 250);
const opts = { bed: { w: B, d: B, h: 250 }, overhang: { angle: 45, bridge: 5 }, pins: { on: true, stampa: true, diam: 4, gioco: 0.25, lunghezza: 12 }, maxCuts: 4, timeLimit: 60 };
let t = Date.now();
const { m, triangles } = await SS.loadModel(file, new Uint8Array(fs.readFileSync(file)));
const P = SS.prep(SS.toMesh(m)), b0 = SS.bestOrientation(m, P, opts.overhang);
console.log(`${path.basename(file)}: ${triangles} triangoli, caricato in ${Date.now() - t} ms; miglior orientamento intero: ${b0.bad.toFixed(0)} mm² da sostenere`);
t = Date.now();
const s = SS.search(m, { ...opts, ...opts.overhang }, (p) => process.stdout.write(`\r  ricerca: taglio ${p.taglio}/${p.di}, ${p.prove} prove   `));
console.log(`\n  ${s.cuts.length} tagli in ${s.ms} ms (${s.evals} prove${s.stoppedForTime ? ', tempo scaduto' : ''}), sbalzo ${s.rootBad.toFixed(0)} → ${s.bad.toFixed(0)} mm² (modello semplificato)`);
t = Date.now();
const res = SS.process(m, s.cuts, opts);
console.log(`  applicati in ${Date.now() - t} ms: ${res.pieces.length} pezzi (sbalzo ${res.pieces.map(p => p.bad.toFixed(0)).join('/')} mm²), ${res.pins.length} perni, ${res.nPlates} piatti`);
res.warnings.forEach(w => console.log('  !', w));
const title = path.basename(file).replace(/\.[^.]+$/, '') + '_senza-supporti';
for (const [fn, data] of SS.exportFiles(res, 'plates', title)) { fs.writeFileSync(path.join(outDir, fn), data); console.log('  →', path.join(outDir, fn)); }
