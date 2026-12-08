// Dal modello e dai tagli al risultato: pezzi con orientamento, perni, piatti.
(function (root) {
  const SS = root.SS;

  function process(base, cuts, opts) {
    const bed = { w: opts.bed.w, d: opts.bed.d, h: opts.bed.h, margin: 5, gap: 5 };
    const ov = { ...opts.overhang, bedH: bed.h };
    const { pieces, joints } = SS.applyCuts(base, cuts, opts);
    pieces.sort((a, b) => b.m.volume() - a.m.volume());
    const out = pieces.map((p, i) => {
      const mesh = SS.toMesh(p.m), P = SS.prep(mesh);
      const best = SS.bestOrientation(p.m, P, ov);
      const pm = SS.orientForPrint(mesh, best.u, bed);
      const r = { name: `Pezzo ${i + 1}`, mesh, flags: best.flags, bad: best.bad, tolerated: best.tolerated, contact: best.contact, u: best.u, vol: p.m.volume(), pm };
      SS.free(p.m);
      return r;
    });
    const pins = joints.flatMap(j => j.pins);
    const items = out.map((p, i) => ({ name: p.name, piece: i, w: p.pm.w, d: p.pm.d, pm: p.pm }));
    if (opts.pins && opts.pins.on && opts.pins.stampa && pins.length) {
      const byLen = new Map();
      for (const pin of pins) byLen.set(pin.length, (byLen.get(pin.length) || 0) + 1);
      for (const [len, count] of byLen) {
        const pm = SS.orientForPrint(SS.pinMesh(opts.pins, len), [0, 0, 1], bed);
        for (let k = 0; k < count; k++) items.push({ name: `Perno esagonale ${SS.fmt(opts.pins.diam, 2)}×${SS.fmt(len)}`, pin: true, w: pm.w, d: pm.d, pm });
      }
    }
    const nPlates = SS.pack(items, bed);
    for (const it of items) it.mesh = SS.placeMesh(it.pm, it);
    const plateNames = Array.from({ length: nPlates }, (_, p) => {
      const names = items.filter(it => it.plate === p && !it.pin).map(it => it.name);
      return names.length ? names.join(', ') : 'Perni';
    });
    const warnings = [];
    out.forEach(p => { if (p.bad > (opts.tolBad ?? 1)) warnings.push(`${p.name}: restano ${SS.fmt(p.bad, 0)} mm² di sbalzo che vogliono i supporti`); });
    items.forEach(it => { if (it.oversize) warnings.push(`${it.name}: non entra nel piatto (${SS.fmt(it.w, 0)} × ${SS.fmt(it.d, 0)} mm)`); });
    out.forEach(p => { if (p.pm.h > bed.h) warnings.push(`${p.name}: è più alto della stampante (${SS.fmt(p.pm.h, 0)} mm)`); });
    joints.forEach((j, i) => { if (j.warn) warnings.push(`Taglio ${i + 1}: ${j.warn}`); });
    return { pieces: out, joints, pins, items, nPlates, plateNames, bed, warnings };
  }

  // tutto quello che serve ai file da scaricare
  function exportFiles(res, kind, title) {
    const items = res.items.map(it => ({ name: it.name + (res.nPlates > 1 ? ` (piatto ${it.plate + 1})` : ''), plate: it.plate, mesh: it.mesh }));
    if (kind === 'plates') return [[title + '.3mf', SS.build3MFPlates(items, res.nPlates, res.bed, title, res.plateNames)]];
    const files = [];
    for (let p = 0; p < res.nPlates; p++) {
      const its = items.filter(it => it.plate === p);
      if (kind === 'plain') files.push([`${title}_piatto-${p + 1}.3mf`, SS.build3MFPlain(its, `${title} piatto ${p + 1}`)]);
      else files.push([`${title}_piatto-${p + 1}.stl`, SS.buildSTL(its.map(it => it.mesh))]);
    }
    return [[`${title}_${kind === 'plain' ? '3mf' : 'stl'}-per-piatto.zip`, SS.zip(files)]];
  }

  Object.assign(SS, { process, exportFiles });
})(typeof globalThis !== 'undefined' ? globalThis : this);
