// Fori per i perni sulle facce di taglio. I perni sono esagonali (stampati a parte) ed entrano metà per pezzo.
// La misura del perno è la larghezza tra due facce opposte; il foro è lo stesso esagono più il gioco.
(function (root) {
  const SS = root.SS;
  const { basis, mat4, transpose, add, scale, free } = SS;

  // sezione del pezzo sul piano n·p = d, in coordinate del piano (e1, e2)
  function section(m, n, d) {
    const R = basis(n), t = m.transform(mat4(R, [0, 0, -d])), cs = t.slice(0);
    free(t);
    return cs;
  }
  const toWorld = (n, d, x, y) => { const [e1, e2, nn] = basis(n); return add(add(scale(e1, x), scale(e2, y)), scale(nn, d)); };

  function inside(polys, x, y) {
    let c = false;
    for (const poly of polys) for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function distToEdges(polys, x, y) {
    let best = Infinity;
    for (const poly of polys) for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      const d = Math.hypot(ax + t * dx - x, ay + t * dy - y); if (d < best) best = d;
    }
    return best;
  }
  // punti campione dentro una sezione, con la distanza dal bordo
  function samples(cs, N = 28) {
    if (cs.isEmpty()) return [];
    const polys = cs.toPolygons(), b = cs.bounds();
    const sx = b.max[0] - b.min[0], sy = b.max[1] - b.min[1], step = Math.max(sx, sy) / N;
    if (!(step > 0)) return [];
    const out = [];
    for (let x = b.min[0] + step / 2; x < b.max[0]; x += step) for (let y = b.min[1] + step / 2; y < b.max[1]; y += step)
      if (inside(polys, x, y)) out.push({ x, y, d: distToEdges(polys, x, y) });
    return out;
  }
  // il punto più interno di una sezione (serve a riconoscere il pezzo da tagliare)
  function interiorPoint(cs) {
    const s = samples(cs, 24); if (!s.length) { const b = cs.bounds(); return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2]; }
    let best = s[0]; for (const p of s) if (p.d > best.d) best = p;
    return [best.x, best.y];
  }

  // dove mettere i perni: fino a maxPins punti nella sezione erosa, il più distanti possibile tra loro
  function pinPoints(cs, rHole, wall, maxPins = 2) {
    const er = cs.offset(-(rHole + wall), 'Round', 2, 24);
    let s = samples(er, 30); free(er);
    if (!s.length) return [];
    let p1 = s[0]; for (const p of s) if (p.d > p1.d) p1 = p;
    // solo la parte interna della sezione: vicino al bordo il pezzo di solito si assottiglia
    s = s.filter(p => p.d >= p1.d * 0.45);
    const pts = [p1], minSep = 4 * rHole + 2 * wall;
    if (maxPins >= 2) {
      let p2 = null, dd = minSep;
      for (const p of s) { const d = Math.hypot(p.x - p1.x, p.y - p1.y); if (d >= dd) { dd = d; p2 = p; } }
      if (p2) {
        // con due perni li allarga in modo simmetrico: il secondo è lontano dal primo, il primo diventa il più lontano dal secondo
        let q = p1, dq = 0; for (const p of s) { const d = Math.hypot(p.x - p2.x, p.y - p2.y); if (d > dq) { dq = d; q = p; } }
        pts[0] = q; pts.push(p2);
        // dal terzo in poi: ogni volta il punto più lontano da quelli già messi
        while (pts.length < maxPins) {
          let pk = null, dk = minSep;
          for (const p of s) { const d = Math.min(...pts.map(o => Math.hypot(p.x - o.x, p.y - o.y))); if (d >= dk) { dk = d; pk = p; } }
          if (!pk) break;
          pts.push(pk);
        }
      }
    }
    return pts.map(p => [p.x, p.y]);
  }

  // fori dei perni per un taglio: ritorna il solido da sottrarre e i perni messi
  const HEX = 1 / Math.cos(Math.PI / 6);   // da metà larghezza tra le facce al raggio dei vertici
  function makePins(m, cs, n, d, o) {
    const { Manifold } = SS.W;
    const rHole = (o.diam + o.gioco) / 2 * HEX, wall = o.parete ?? 1.2, depth0 = o.lunghezza / 2 + 0.5;
    // numero: quanti perni vuole l'utente (0 o niente = automatico, 2 o 3 secondo la sezione)
    const maxPins = o.numero > 0 ? o.numero : cs.area() > 3000 ? 3 : 2;
    const pts = pinPoints(cs, rHole, wall, maxPins).map(p => ({ p, spare: false }));
    if (pts.length > 1) pts.push(...pinPoints(cs, rHole, wall, 1).map(p => ({ p, spare: true })));   // riserva: il punto più interno, se gli altri non vanno
    const RT = transpose(basis(n)), holes = [], pins = [];
    for (const { p: [x, y], spare } of pts) {
      if (spare && pins.length) continue;
      const c = toWorld(n, d, x, y);
      let ok = 0;
      // profondità piena, poi più corta se il pezzo è sottile; sotto i 3 mm per lato il perno non serve
      for (const depth of [depth0, depth0 * 0.75, depth0 * 0.5].filter(v => v >= 3)) {
        const probe = Manifold.cylinder(2 * depth + 2 * wall, rHole + wall, rHole + wall, 24, true).transform(mat4(RT, c));
        const inter = m.intersect(probe), full = probe.volume(), got = inter.volume();
        free(probe, inter);
        if (got >= full * 0.995) { ok = depth; break; }
      }
      if (!ok) continue;
      holes.push(Manifold.cylinder(2 * ok, rHole, rHole, 6, true).transform(mat4(RT, c)));
      pins.push({ c, n, depth: ok, length: Math.round((2 * ok - 1) * 10) / 10 });
    }
    const solid = holes.length ? Manifold.union(holes) : null;
    free(...holes);
    return { solid, pins };
  }

  // perno da stampare: prisma esagonale sdraiato lungo x, appoggiato su una faccia, con le punte smussate
  function pinMesh(o, length) {
    const { Manifold } = SS.W;
    const r = o.diam / 2 * HEX, ch = Math.min(0.4, o.diam * 0.15);
    const body = Manifold.cylinder(length - 2 * ch, r, r, 6, true);
    const t1 = Manifold.cylinder(ch, r, r - ch, 6).translate([0, 0, (length - 2 * ch) / 2]);
    const t2 = Manifold.cylinder(ch, r - ch, r, 6).translate([0, 0, -(length - 2 * ch) / 2 - ch]);
    const u = Manifold.union([body, t1, t2]);
    // ruotato di 30° la faccia (non lo spigolo) finisce sotto quando si sdraia
    const lying = u.rotate([0, 0, 30]).rotate([0, 90, 0]);
    const mesh = SS.toMesh(lying);
    free(body, t1, t2, u, lying);
    return mesh;
  }

  // perno attaccato (maschio) per incastrare due pezzi che si toccano: prisma esagonale dal piano n·p = d verso +n,
  // lungo len, con la punta smussata e 0,6 mm che entrano nel pezzo che lo porta (così si fonde col pezzo)
  function pegSolid(o, c, n, len) {
    const { Manifold } = SS.W;
    const r = o.diam / 2 * HEX, ch = Math.min(0.5, o.diam * 0.15), base = 0.6;
    const body = Manifold.cylinder(len - ch + base, r, r, 6).translate([0, 0, -base]);
    const tip = Manifold.cylinder(ch, r, r - ch, 6).translate([0, 0, len - ch]);
    const u = Manifold.union([body, tip]), out = u.transform(mat4(transpose(basis(n)), c));
    free(body, tip, u);
    return out;
  }

  Object.assign(SS, { section, toWorld, inside, samples, interiorPoint, pinPoints, makePins, pinMesh, pegSolid, HEX });
})(typeof globalThis !== 'undefined' ? globalThis : this);
