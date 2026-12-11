// Web Worker di SP Lab per gli strumenti Taglia e Texture: tutta la geometria pesante gira qui, la pagina resta reattiva.
// Messaggi: init; Taglia: load, search, process, export; Texture: texLoad, texImage, texPreview, texExport.
// Ogni risposta riporta l'id della richiesta. Se il worker non parte (Safari da file://) lo stesso codice gira nella pagina.
(function (root) {
  const SS = root.SS;
  let base = null, parts = null, objects = null, last = null;     // Taglia (parts: un solido per colore, se il 3MF è a colori)
  const T = { base: null, preps: [], img: null };  // Texture

  const meshMsg = (m) => ({ pos: m.pos, tri: m.tri });
  // come si divide il modello: per colore (un solido per filamento), per parti (gli oggetti del file; senza oggetti,
  // i corpi separati) o per geometria (solo la forma: colori e oggetti ignorati)
  const partsFor = (o) => {
    const d = o.divide || (o.byObject ? 'parti' : 'colore');
    if (d === 'parti') return objects || null;
    if (d === 'geometria') return null;
    return parts;
  };
  // maglia fine per la texture: le ultime due restano in memoria (anteprima ed export)
  function prepFor(L, cap) {
    let p = T.preps.find(x => x.wanted === L && x.cap === cap);
    if (!p) { p = SS.tex.prepare(T.base, L, cap); p.cap = cap; T.preps.unshift(p); T.preps.length = Math.min(T.preps.length, 2); }
    return p;
  }

  async function handle(msg, post) {
    const reply = (data, transfer) => post({ id: msg.id, ...data }, transfer);
    switch (msg.type) {
      case 'init': {
        const wasm = await root.ManifoldModule({ wasmBinary: msg.wasm });
        wasm.setup(); SS.init(wasm);
        return reply({ type: 'ready' });
      }
      case 'load': {
        if (base) SS.free(base); if (parts) SS.free(...parts.map(p => p.m)); if (objects) SS.free(...objects.map(p => p.m)); base = null; parts = null; objects = null; last = null;
        const r = await SS.loadModel(msg.name, new Uint8Array(msg.bytes), { maxTri: 300000, progress: (p) => post({ id: msg.id, type: 'progress', ...p }) });
        base = r.m; parts = r.colorParts; objects = r.objects;
        const mesh = SS.toMesh(base), P = SS.prep(mesh), ov = msg.overhang;
        const asIs = SS.analyze(P, [0, 0, 1], ov);
        const comps = SS.rootPieces(base, parts); let bestBad = 0, bodies = 0; const groups = [];
        for (const c of comps) {
          bodies += c.n;
          if (c.n > 1) groups.push(c.n); else bestBad += SS.bestOrientation(c.m, SS.prep(SS.toMesh(c.m)), ov).bad;
          SS.free(c.m);
        }
        const colorInfo = parts ? parts.map(p => ({ ext: p.ext, hex: p.hex, vol: p.m.volume() })) : null;
        const bb = base.boundingBox();
        return reply({ type: 'loaded', mesh: meshMsg(mesh), flags: asIs.flags, stats: { triangles: r.triangles, finalTriangles: r.finalTriangles, simplified: r.simplified, volume: base.volume(), bodies, groups, colors: colorInfo, objects: objects ? objects.map(o => ({ name: o.name, ext: o.ext, vol: o.m.volume() })) : null, painted: r.painted, paintMixed: r.paintMixed, badAsIs: asIs.bad, badBest: bestBad, min: bb.min, max: bb.max, names: r.names } }, [mesh.pos.buffer, mesh.tri.buffer, asIs.flags.buffer]);
      }
      case 'search': {
        if (!base) throw new Error('Prima apri un modello');
        const s = SS.search(base, { ...msg.opts, parts: partsFor(msg.opts) }, (p) => post({ id: msg.id, type: 'progress', ...p }));
        return reply({ type: 'cuts', cuts: s.cuts, info: { pieces: s.pieces, bad: s.bad, rootBad: s.rootBad, groups: s.groups, evals: s.evals, ms: s.ms, stoppedForTime: s.stoppedForTime } });
      }
      case 'cutAt': {
        if (!base) throw new Error('Prima apri un modello');
        const c = SS.cutAt(base, msg.p, msg.n, (p) => post({ id: msg.id, type: 'progress', ...p }));
        return reply({ type: 'cut', cut: c });
      }
      case 'process': {
        if (!base) throw new Error('Prima apri un modello');
        last = SS.process(base, msg.cuts, { ...msg.opts, parts: partsFor(msg.opts), progress: (p) => post({ id: msg.id, type: 'progress', ...p }) });
        const pieces = last.pieces.map(p => ({ name: p.name, ext: p.ext, hex: p.hex, mesh: { pos: p.mesh.pos, tri: p.mesh.tri }, flags: p.flags, bad: p.bad, bodies: p.bodies, tolerated: p.tolerated, vol: p.vol, u: p.u, h: p.pm.h, w: p.pm.w, d: p.pm.d }));
        const items = last.items.map(it => ({ name: it.name, ext: it.ext, piece: it.piece, pin: !!it.pin, plate: it.plate, oversize: !!it.oversize, mesh: { pos: it.mesh.pos.slice(), tri: it.mesh.tri } }));
        return reply({ type: 'result', pieces, items, colored: last.colored, nPlates: last.nPlates, plateNames: last.plateNames, bed: last.bed, contacts: last.contacts, joints: last.joints.map(j => ({ area: j.area, warn: j.warn, pieces: j.pieces, pins: j.pins.map(p => ({ c: p.c, n: p.n, depth: p.depth, length: p.length })) })), warnings: last.warnings });
      }
      case 'export': {
        if (!last) throw new Error('Niente da esportare');
        const files = SS.exportFiles(last, msg.kind, msg.title);
        return reply({ type: 'files', files }, files.map(f => f[1].buffer));
      }

      // ---------- Texture ----------
      case 'texLoad': {
        if (T.base) SS.free(T.base); T.base = null; T.preps = [];
        const r = await SS.loadModel(msg.name, new Uint8Array(msg.bytes), { colors: false });
        T.base = r.m;
        const mesh = SS.toMesh(T.base), bb = T.base.boundingBox();
        return reply({ type: 'loaded', mesh: meshMsg(mesh), stats: { triangles: r.triangles, finalTriangles: r.finalTriangles, simplified: r.simplified, volume: T.base.volume(), area: T.base.surfaceArea(), min: bb.min, max: bb.max } }, [mesh.pos.buffer, mesh.tri.buffer]);
      }
      case 'texImage': { T.img = msg.img; return reply({ type: 'ok' }); }
      case 'texPreview': {
        if (!T.base) throw new Error('Prima apri un modello');
        const o = msg.opts, L = SS.tex.wantedL(o), P = prepFor(L, msg.cap || 250000);
        const r = SS.tex.displace(P, o, msg.dabs, T.img);
        const tri = P.tri.slice();
        return reply({ type: 'preview', pos: r.pos, tri, w: r.w, L: P.L, wanted: L, triangles: P.nT }, [r.pos.buffer, tri.buffer, r.w.buffer]);
      }
      case 'texExport': {
        if (!T.base) throw new Error('Prima apri un modello');
        const o = msg.opts, L = SS.tex.wantedL(o), P = prepFor(L, msg.cap || 1000000);
        const r = SS.tex.displace(P, o, msg.dabs, T.img), f = SS.tex.finalize(r.pos, P.tri);
        const item = { name: msg.title, mesh: f.mesh, plate: 0 };
        const files = msg.kind === 'stl' ? [[msg.title + '.stl', SS.buildSTL([f.mesh])]] : [[msg.title + '.3mf', SS.build3MFPlain([item], msg.title)]];
        return reply({ type: 'files', files, ok: f.ok, triangles: P.nT, L: P.L, wanted: L }, files.map(x => x[1].buffer));
      }
    }
    throw new Error('Richiesta sconosciuta: ' + msg.type);
  }

  root.SSWorker = { handle };
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    root.onmessage = async (e) => {
      try { await handle(e.data, (d, t) => root.postMessage(d, t || [])); }
      catch (err) { root.postMessage({ id: e.data.id, type: 'error', message: (err && err.message) || String(err) }); }
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
