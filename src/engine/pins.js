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

  // sceglie fino a "want" punti nella sezione dove test(x, y) riesce (test ritorna un oggetto o null):
  // parte dal punto più interno e poi prende ogni volta il punto più lontano da quelli già messi; se un punto
  // non va (il pezzo lì è sottile) prova il successivo, finché arriva al numero chiesto o finiscono i candidati
  function placePoints(cs, rHole, wall, want, test, maxTests = 60) {
    const er = cs.offset(-(rHole + wall), 'Round', 2, 24);
    let s = samples(er, 34); free(er);
    if (!s.length) return [];
    s.sort((a, b) => b.d - a.d);
    const minSep = 2 * rHole + wall + 0.5, got = []; let tests = 0;   // tra due fori la stessa parete che verso il bordo
    const tryP = (p) => { if (tests >= maxTests) return null; tests++; const r = test(p.x, p.y); return r ? { ...r, x: p.x, y: p.y } : null; };
    // primo: il più interno che va
    for (const p of s.slice(0, 12)) { const r = tryP(p); if (r) { got.push(r); break; } }
    if (!got.length) return [];
    const bad = new Set();
    while (got.length < want && tests < maxTests) {
      const cand = s.filter(p => !bad.has(p)).map(p => ({ p, dd: Math.min(...got.map(g => Math.hypot(p.x - g.x, p.y - g.y))) })).filter(c => c.dd >= minSep).sort((a, b) => b.dd - a.dd);
      if (!cand.length) break;
      let ok = false;
      for (const c of cand.slice(0, 8)) { const r = tryP(c.p); if (r) { got.push(r); ok = true; break; } bad.add(c.p); }
      if (!ok && cand.length <= 8) break;
    }
    // con due perni: il primo si sposta al punto più lontano dal secondo (così si allargano in modo simmetrico)
    if (want === 2 && got.length === 2) {
      const far = s.map(p => ({ p, dd: Math.hypot(p.x - got[1].x, p.y - got[1].y) })).sort((a, b) => b.dd - a.dd).slice(0, 4);
      for (const c of far) { if (c.dd <= Math.hypot(got[0].x - got[1].x, got[0].y - got[1].y) + 0.5) break; const r = tryP(c.p); if (r) { got[0] = r; break; } }
    }
    return got;
  }

  // quanto può entrare un foro dal piano verso +dir: la profondità più lunga fra quelle provate che sta tutta nel pezzo
  function holeDepth(m, c, dir, rHole, wall, depths) {
    const { Manifold } = SS.W, RT = transpose(basis(dir));
    for (const depth of depths) {
      const probe = Manifold.cylinder(depth + wall, rHole + wall, rHole + wall, 24).transform(mat4(RT, c));
      const inter = m.intersect(probe), ok = inter.volume() >= probe.volume() * 0.995;
      free(probe, inter);
      if (ok) return depth;
    }
    return 0;
  }

  // fori dei perni per un taglio: ritorna il solido da sottrarre e i perni messi. Il perno entra in ognuno dei due pezzi
  // quanto quel pezzo permette (se da una parte è sottile, lì entra meno e dall'altra di più)
  const HEX = 1 / Math.cos(Math.PI / 6);   // da metà larghezza tra le facce al raggio dei vertici
  function makePins(m, cs, n, d, o) {
    const { Manifold } = SS.W;
    const rHole = (o.diam + o.gioco) / 2 * HEX, wall = o.parete ?? 1.2, half = o.lunghezza / 2 + 0.5;
    const depths = [half * 1.5, half * 1.25, half, half * 0.75, half * 0.5, 2.5].filter(v => v >= 2.5), nn = n.map(v => -v);
    const test = (x, y) => {
      const c = toWorld(n, d, x, y);
      const a = holeDepth(m, c, n, rHole, wall, depths.filter(v => v <= half * 1.5)); if (!a) return null;
      const b = holeDepth(m, c, nn, rHole, wall, depths); if (!b) return null;
      // in tutto non più lungo del perno chiesto (o di poco, se un lato compensa l'altro)
      let da = Math.min(a, half), db = Math.min(b, half);
      if (a < half) db = Math.min(b, 2 * half - a); else if (b < half) da = Math.min(a, 2 * half - b);
      return da + db >= 6 ? { c, da, db } : null;
    };
    // un taglio può passare per più parti separate (due colli, le gambe di un arco): i perni si contano per ogni parte.
    // numero: quanti perni vuole l'utente per parte (0 o niente = automatico, 2 o 3 secondo la grandezza)
    const pts = [], islands = [];
    const isl = cs.decompose().sort((a, b) => b.area() - a.area());
    for (const c of isl) {
      const area = c.area();
      if (area >= 10) {
        const want = o.numero > 0 ? o.numero : area > 3000 ? 3 : 2;
        const got = placePoints(c, rHole, wall, want, test);
        pts.push(...got); islands.push({ area, want, got: got.length });
      }
      free(c);
    }
    const want = islands.reduce((a, i) => a + i.want, 0);
    const RT = transpose(basis(n)), holes = [], pins = [];
    for (const p of pts) {
      holes.push(Manifold.cylinder(p.da + p.db, rHole, rHole, 6).translate([0, 0, -p.db]).transform(mat4(RT, p.c)));
      const mid = add(p.c, scale(n, (p.da - p.db) / 2));
      pins.push({ c: mid, n, depth: Math.min(p.da, p.db), length: Math.round((p.da + p.db - 1) * 10) / 10 });
    }
    const solid = holes.length ? Manifold.union(holes) : null;
    free(...holes);
    return { solid, pins, want, islands };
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

  Object.assign(SS, { section, toWorld, inside, samples, interiorPoint, pinPoints, placePoints, holeDepth, makePins, pinMesh, pegSolid, HEX });
})(typeof globalThis !== 'undefined' ? globalThis : this);
