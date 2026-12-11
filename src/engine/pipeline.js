// Dal modello e dai tagli al risultato: pezzi con orientamento, perni, piatti.
(function (root) {
  const SS = root.SS;

  function process(base, cuts, opts) {
    const bed = { w: opts.bed.w, d: opts.bed.d, h: opts.bed.h, margin: 5, gap: 5 };
    const ov = { ...opts.overhang, bedH: bed.h };
    const say = (frac, testo) => opts.progress && opts.progress({ fase: 'pezzi', frac, testo });
    say(0.05, 'Taglio i pezzi e faccio i fori dei perni');
    const { pieces, joints, contacts } = SS.applyCuts(base, cuts, opts);
    // a colori se le parti hanno filamenti diversi (con la divisione per oggetti possono essere tutte dello stesso)
    const colored = !!opts.parts && new Set(opts.parts.map(c => c.ext)).size > 1, hexOf = new Map((opts.parts || []).map(c => [c.ext, c.hex]));
    for (const p of pieces) if (p.name) p.name = p.name.replace(/\.(stl|obj|3mf|step|stp)$/i, '');
    const nameCount = new Map(); for (const p of pieces) if (p.name) nameCount.set(p.name, (nameCount.get(p.name) || 0) + 1);
    const nameSeen = new Map();
    pieces.sort((a, b) => (colored ? a.ext - b.ext : 0) || (b.m.volume() - a.m.volume()));
    const out = pieces.map((p, i) => {
      say(0.3 + 0.6 * i / pieces.length, `Giro i pezzi per la stampa (${i + 1} di ${pieces.length})`);
      // facce di taglio e zone alleggerite senza ventagli di triangoloni
      const mesh = SS.tidyMesh(SS.toMesh(p.m)), P = SS.prep(mesh);
      const best = SS.orientPiece(p.m, P, ov, p.n);
      const pm = SS.orientForPrint(mesh, best.u, bed);
      let nm = `Pezzo ${i + 1}`;
      if (p.name) { const k = (nameSeen.get(p.name) || 0) + 1; nameSeen.set(p.name, k); nm = nameCount.get(p.name) > 1 ? `${p.name} ${k}` : p.name; }
      const r = { name: nm + (colored ? ` (colore ${p.ext})` : ''), ext: p.ext || 1, bodies: p.n || 1, hex: hexOf.get(p.ext) || null, mesh, flags: best.flags, bad: best.bad, tolerated: best.tolerated, contact: best.contact, u: best.u, vol: p.m.volume(), pm };
      SS.free(p.m);
      return r;
    });
    const pins = joints.flatMap(j => j.pins);
    const items = out.map((p, i) => ({ name: p.name, piece: i, ext: p.ext, w: p.pm.w, d: p.pm.d, pm: p.pm }));
    if (opts.pins && opts.pins.on && opts.pins.stampa && pins.length) {
      const byLen = new Map();
      for (const pin of pins) byLen.set(pin.length, (byLen.get(pin.length) || 0) + 1);
      for (const [len, count] of byLen) {
        const pm = SS.orientForPrint(SS.pinMesh(opts.pins, len), [0, 0, 1], bed);
        for (let k = 0; k < count; k++) items.push({ name: `Perno esagonale ${SS.fmt(opts.pins.diam, 2)}×${SS.fmt(len)}`, pin: true, ext: 0, w: pm.w, d: pm.d, pm });
      }
    }
    say(0.93, 'Metto i pezzi sui piatti');
    // a colori: piatti separati per ogni colore (un solo filamento per piatto); i perni col colore che ha più pezzi
    let nPlates = 0;
    if (colored) {
      const count = new Map(); for (const it of items) if (!it.pin) count.set(it.ext, (count.get(it.ext) || 0) + 1);
      const pinExt = [...count].sort((a, b) => b[1] - a[1])[0][0];
      for (const it of items) if (it.pin) it.ext = pinExt;
      for (const ext of [...count.keys()].sort((a, b) => a - b)) {
        const grp = items.filter(it => it.ext === ext), n = SS.pack(grp, bed);
        for (const it of grp) it.plate += nPlates;
        nPlates += n;
      }
    } else nPlates = SS.pack(items, bed);
    for (const it of items) it.mesh = SS.placeMesh(it.pm, it);
    const plateNames = Array.from({ length: nPlates }, (_, p) => {
      const its = items.filter(it => it.plate === p), names = its.filter(it => !it.pin).map(it => it.name);
      if (colored) return `Colore ${its[0].ext}` + (names.length ? ` – ${names.length} ${names.length === 1 ? 'pezzo' : 'pezzi'}` : ' – perni');
      return names.length ? names.join(', ') : 'Perni';
    });
    const warnings = [];
    out.forEach(p => {
      if (p.bodies > 1) warnings.push(`${p.name}: ${p.bodies} corpi snodati (stampati già montati), restano insieme e si stampano come nel file`);
      else if (p.bad > (opts.tolBad ?? 1)) warnings.push(`${p.name}: restano ${SS.fmt(p.bad, 0)} mm² di sbalzo che vogliono i supporti`);
    });
    items.forEach(it => { if (it.oversize) warnings.push(`${it.name}: non entra nel piatto (${SS.fmt(it.w, 0)} × ${SS.fmt(it.d, 0)} mm)`); });
    out.forEach(p => { if (p.pm.h > bed.h) warnings.push(`${p.name}: è più alto della stampante (${SS.fmt(p.pm.h, 0)} mm)`); });
    if (colored) {
      const tiny = out.filter(p => p.vol < 50).length;
      if (tiny > 10) warnings.push(`${tiny} pezzi colorati sono molto piccoli (sotto 0,05 cm³): il modello è pensato per una stampa a più colori, così sono tanti pezzetti da incollare`);
    }
    joints.forEach((j, i) => { if (j.warn) warnings.push(`Taglio ${i + 1}: ${j.warn}`); });
    contacts.forEach(c => { if (c.warn) warnings.push(`${c.a} e ${c.b}: ${c.warn}`); });
    return { pieces: out, joints, contacts, pins, items, nPlates, plateNames, bed, warnings, colored };
  }

  // tutto quello che serve ai file da scaricare
  function exportFiles(res, kind, title) {
    const items = res.items.map(it => ({ name: it.name + (res.nPlates > 1 ? ` (piatto ${it.plate + 1})` : ''), plate: it.plate, mesh: it.mesh, ext: res.colored ? it.ext : 1 }));
    if (kind === 'plates') return [[title + '.3mf', SS.build3MFPlates(items, res.nPlates, res.bed, title, res.plateNames)]];
    const files = [];
    for (let p = 0; p < res.nPlates; p++) {
      const its = items.filter(it => it.plate === p);
      const tag = res.colored && its.length ? `_colore-${its[0].ext}` : '';
      if (kind === 'plain') files.push([`${title}_piatto-${p + 1}${tag}.3mf`, SS.build3MFPlain(its, `${title} piatto ${p + 1}`)]);
      else files.push([`${title}_piatto-${p + 1}${tag}.stl`, SS.buildSTL(its.map(it => it.mesh))]);
    }
    return [[`${title}_${kind === 'plain' ? '3mf' : 'stl'}-per-piatto.zip`, SS.zip(files)]];
  }

  Object.assign(SS, { process, exportFiles });
})(typeof globalThis !== 'undefined' ? globalThis : this);
