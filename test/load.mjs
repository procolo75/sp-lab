// carica manifold e i sorgenti in globalThis.SS (come nel worker)
import Module from 'manifold-3d';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
export async function loadSS() {
  const wasm = await Module(); wasm.setup();
  globalThis.fflate = require('fflate');
  for (const f of ['util', 'io', 'overhang', 'pins', 'split', 'layout', 'export3mf', 'pipeline', 'patterns', 'texture', 'worker']) require(`../src/engine/${f}.js`);
  globalThis.SS.init(wasm);
  return { SS: globalThis.SS, wasm };
}
