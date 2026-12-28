// Scaffale con montanti: fianchi a scaletta (due montanti e una traversa sotto ogni ripiano) e ripiani che poggiano sulle traverse.
// Si aggancia al motore di geom.js tramite SPRECOLO_EXT. Coordinate in mm: x lungo il muro, y verso la stanza (0 = muro), z in alto.
// Tutto si stampa senza supporti:
// - i fianchi sdraiati: la forma è un profilo (y, z) estruso lungo x, gli strati seguono il montante;
// - i ripiani capovolti, con la faccia di sopra sul piatto e bordi e nervature in su;
// - le squadrette piatte, i perni esagonali in piedi.
// Agganci: viti con dado infilato in una fessura, oppure perni esagonali stampati a parte (fori con un lato piatto in alto).
(function (root) {
  (root.SPRECOLO_EXT = root.SPRECOLO_EXT || []).push(function scaffali(H) {
    const { Manifold, CrossSection, reg, union, sub, box, fmt } = H;
    const R2 = (c) => reg(c), P2 = (pts) => R2(CrossSection.ofPolygons([pts], 'NonZero'));
    const RECT = (x0, y0, x1, y1) => P2([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    const EXTX = (c, x0, x1) => reg(reg(reg(c.extrude(x1 - x0)).rotate([90, 0, 90])).translate([x0, 0, 0]));   // c nel piano (y, z)
    const cut = (m, l) => (l.length ? sub(m, union(l)) : m);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    // porta un pezzo dalle coordinate locali a quelle vere: ez = dove guarda la testa (o la punta del perno), ex = verso della fessura del dado
    const put = (m, o, ez, ex) => { const ey = cross(ez, ex); return reg(m.transform([...ex, 0, ...ey, 0, ...ez, 0, ...o, 1])); };
    const SQ3 = Math.sqrt(3);
    const hex = (s, z0, z1, a0) => reg(reg(P2(Array.from({ length: 6 }, (_, i) => { const a = (a0 + 60 * i) * Math.PI / 180; return [s / SQ3 * Math.cos(a), s / SQ3 * Math.sin(a)]; })).extrude(z1 - z0)).translate([0, 0, z0]));
    const VITE = { M3: { d: 3, s: 5.5, m: 2.4, dk: 6 }, M4: { d: 4, s: 7, m: 3.2, dk: 8 }, M5: { d: 5, s: 8, m: 4.7, dk: 10 } };
    const LUNGH = [10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 60];

    const DENS = { pla: 1.24, petg: 1.27, abs: 1.05, placf: 1.22, petgcf: 1.26, pacf: 1.15 };

    function scaffale(p0) {
      // "un ripiano in più": il modulo in mezzo di uno scaffale a tre ripiani, uguale per qualunque scaffale con le stesse misure
      const cosa = p0.cosa || 'tutto', p = cosa === 'modulo' ? Object.assign({}, p0, { ripiani: 3, uguali: true }) : p0;
      const notes = [], info = [], parts = [];
      const bed = +p.piatto, U = bed - 10, conViti = p.aggancio === 'viti', g = +p.gioco;
      const V = VITE[p.vite] || VITE.M4, e = +p.esagono;
      const L = +p.larghezza, D = Math.min(+p.profondita, U), n = Math.max(2, p.ripiani | 0);
      const aMin = conViti ? { 3: 18, 4: 22, 5: 28 }[V.d] : e + 10, a = Math.max(aMin, Math.min(+p.montante, Math.floor((D - 24) / 2))), t = Math.max(14, conViti ? V.s + 6 : e + 6);
      const nb = Math.max(1, Math.ceil(L / U)), t2 = Math.max(20, 2 * (conViti ? V.dk + 4 : e + 4));
      const s = +p.spessore, B = Math.max(+p.bordo, s + 12), hr = 18, tq = 3, hq = 60, OV = conViti && V.d > 3 ? 30 : 24, rac = Math.min(6, (D - 2 * a) / 4), w = 1.6;   // w = pareti: 4 righe da 0,4

      if (D < +p.profondita) notes.push(`Profondità ridotta a ${fmt(D)} mm: i fianchi si stampano interi e devono stare nel piatto`);
      if (a !== +p.montante) notes.push(`Montanti larghi ${fmt(a)} mm invece di ${fmt(+p.montante)}: ${a > +p.montante ? (conViti ? `con le viti M${V.d} servono almeno ${aMin} mm` : `con perni da ${fmt(e)} mm servono almeno ${aMin} mm`) : 'di più non ci stanno con questa profondità'}`);

      // ---- quote: faccia di sopra di ogni ripiano ----
      const z = [Math.max(+p.primo, B + hr)];
      for (let i = 1; i < n; i++) z.push(z[i - 1] + Math.max(100, p.uguali ? +p.distanza : +p['dist' + i] || +p.distanza));
      const zTop = z[n - 1] - B, lq = Math.min(45, Math.floor((L / nb - (nb > 1 ? t2 / 2 + Math.max(t, t2 / 2) : 2 * t)) / 2 - (p.muro ? 17.5 : 3)));   // squadretta: quanto va sotto il ripiano
      const sqOk = !!p.squadrette && lq >= 24, sq = z.map((v, i) => sqOk && v >= hq + 6 && (i === 0 || i === n - 1)), qx = [lq - 11];   // solo in basso e in cima
      if (p.squadrette && !sqOk) notes.push(`Campata troppo stretta per le squadrette${p.muro ? ' insieme al foro per il muro' : ''}: non ci sono`);
      else if (p.squadrette && !sq[0]) notes.push(`Il primo ripiano è troppo basso per le squadrette: servono almeno ${hq + 6} mm da terra`);

      // ---- fianchi: posizione lungo x ----
      const fi = Array.from({ length: nb + 1 }, (_, i) => { const c = L * i / nb; return i === 0 ? [0, t] : i === nb ? [L - t, L] : [c - t2 / 2, c + t2 / 2]; });

      // ---- moduli: il montante si divide appena sopra ogni ripiano tranne l'ultimo ----
      // base (fino al primo ripiano), un modulo uguale per ogni ripiano in mezzo, cima. Per aggiungere un ripiano si stacca la cima
      // da un giunto, si infila un altro modulo e si rimette la cima: niente da ristampare.
      const zone = z.map((v, i) => [v - (sq[i] ? Math.max(hq + 1, B + hr + rac + 1) : B + hr + rac + 1) - OV / 2, v + 5 + OV / 2]);
      const libero = (c) => c > OV && !zone.some(([q0, q1]) => c > q0 && c < q1), maxSeg = U - OV;
      const nodi = [0, ...z.slice(0, -1).map(v => v + 5 + OV / 2), zTop], tagli = [];
      let troppo = false;
      for (let i = 1; i < nodi.length; i++) {
        // un modulo più alto del piatto si divide ancora, in parti più uguali possibile
        const z0 = nodi[i - 1], z1 = nodi[i], k = Math.ceil((z1 - z0) / maxSeg);
        let prev = z0;
        for (let q = 1; q < k; q++) {
          const lo = Math.max(prev + OV + 5, z1 - (k - q) * maxSeg), hi = prev + maxSeg, m = z0 + (z1 - z0) * q / k; let best = null;
          for (let c = Math.ceil(lo); c <= hi; c++) if (libero(c) && (best === null || Math.abs(c - m) < Math.abs(best - m))) best = c;
          if (best === null) { troppo = true; break; }
          tagli.push(best); prev = best;
        }
        if (i < nodi.length - 1) tagli.push(z1);
      }
      if (troppo) notes.push('Un pezzo di montante non sta nel piatto: cambia le distanze tra i ripiani');

      // ---- viti e perni ----
      const lungo = (min) => LUNGH.find(v => v >= min) || 60, conta = {};
      const ferri = [], perni = [];
      let liv = 0;   // modulo a cui appartengono viti e perni che si stanno mettendo
      const usa = (nome) => { (conta[liv] ||= {})[nome] = (conta[liv][nome] || 0) + 1; };
      // foro per vite: testa svasata a z = 0, gambo verso il basso, fessura del dado verso +x lunga sl (0 = incavo esagonale da dietro)
      const foroVite = (Lv, sl, fondo = 0) => {
        const r = V.d / 2 + 0.2, rk = V.dk / 2 + 0.2, zn = -(Lv - 0.5), w = V.s + 0.3;
        const l = [H.cylZ(r, -(fondo || Lv + 2), 0.01, 0, 0, 32), H.coneZ(r, rk, -(rk - r), 0.01), H.cylZ(rk, 0, 1, 0, 0, 48)];
        if (sl) l.push(hex(w, zn - 0.2, zn + V.m + 0.2, 0), box(0, -w / 2, zn - 0.2, sl, w / 2, zn + V.m + 0.2));
        else l.push(hex(w, -(fondo + 1), zn + V.m, 30));
        return union(l);
      };
      const vite3 = (Lv, giro) => union([H.cylZ(V.d / 2 - 0.05, -Lv, -0.1, 0, 0, 24), H.coneZ(V.d / 2 - 0.05, V.dk / 2 - 0.1, -V.d / 2 - 0.1, -0.1), hex(V.s - 0.1, -(Lv - 0.5), -(Lv - 0.5) + V.m, giro)]);
      const metti = (o, ez, ex, Lv, sl, fondo) => { ferri.push({ liv, m: put(vite3(Lv, sl ? 0 : 30), o, ez, ex) }); usa(`viti M${V.d} × ${Lv} svasate`); return put(foroVite(Lv, sl, fondo), o, ez, ex); };
      // foro per perno esagonale: profondo q da tutte e due le parti del punto o, un lato piatto verso ex
      const dp = Math.min(14, B - 4), dps = 9;
      const foroEsa = (o, ez, ex, q0, q1) => put(hex(e + 2 * g, -q0, q1, 30), o, ez, ex);
      const metteP = (o, ez, ex, q0, q1) => { perni.push({ liv, q0, q1, m: put(hex(e, -q0 + 0.5, q1 - 0.5, 30), o, ez, ex) }); usa(`perni ${fmt(e)} × ${fmt(q0 + q1 - 1)} mm`); };

      const fori = [];         // tolti da fianchi e ripiani
      const foriSq = [];       // tolti dalle squadrette
      const yF = (() => { const q = a + Math.max(conViti ? V.s / 2 + 5 : e / 2 + 5, Math.min(18, (D - 2 * a) / 4)); return D - 2 * q > (conViti ? V.s : e) + 6 ? [q, D - q] : [D / 2]; })();
      const LvR = lungo(B + 6 + V.m), LvS = V.d === 3 ? 12 : 16, LvM = [...LUNGH].reverse().find(v => v <= a - 1);
      // appoggi dei ripiani sulle traverse: [x del foro, verso della fessura, lunghezza fessura]
      const app = [];
      fi.forEach(([x0, x1], i) => {
        if (i === 0) app.push([i, x0 + t / 2, 1, t / 2 + 1]);
        else if (i === nb) app.push([i, x1 - t / 2, -1, t / 2 + 1]);
        else app.push([i, x0 + t2 / 4, -1, t2 / 4 + 1], [i, x1 - t2 / 4, 1, t2 / 4 + 1]);
      });
      for (const [iz, zi] of z.entries()) for (const [, x, dir, sl] of app) for (const y of yF) {
        liv = iz;
        if (conViti) fori.push(metti([x, y, zi], [0, 0, 1], [dir, 0, 0], LvR, sl));
        else { fori.push(foroEsa([x, y, zi - B], [0, 0, 1], [1, 0, 0], dp, dp)); metteP([x, y, zi - B], [0, 0, 1], [1, 0, 0], dp, dp); }
      }

      // ---- fianchi ----
      const prof = (() => {
        const l = [RECT(0, 0, a, zTop), RECT(D - a, 0, D, zTop)];
        for (const zi of z) {
          const zb = zi - B - hr; l.push(RECT(a - 1, zb, D - a + 1, zi - B));
          // raccordi sotto la traversa
          if (rac > 1) for (const [y0, d] of [[a, 1], [D - a, -1]]) { const q = [[y0 - d, zb + 1], [y0 - d, zb - rac]]; for (let i = 0; i <= 12; i++) { const an = Math.PI - Math.PI / 2 * i / 12; q.push([y0 + d * (rac + rac * Math.cos(an)), zb - rac + rac * Math.sin(an)]); } q.push([y0 + d * rac, zb + 1]); l.push(P2(d > 0 ? q.reverse() : q)); }
        }
        let c = R2(CrossSection.union(l));
        for (let i = 0; i < n; i++) if (sq[i]) c = R2(c.subtract(RECT(-1, z[i] - hq - 0.2, tq + 0.2, z[i] - s + 0.2)));   // sede della squadretta
        return c;
      })();
      // parte vuota: il fianco è un canale aperto verso l'alto in stampa, pieno solo intorno a viti, perni e giunti, con nervature
      const pienoF = [], rz = 1.2;
      for (const zi of z) for (const y of yF) { const q = (conViti ? V.s : e) / 2 + 2.2; pienoF.push(RECT(y - q, zi - B - (conViti ? LvR - B + 3 : dp + 2), y + q, zi - B)); }
      // le nervature partono da ogni modulo, non da terra: così moduli e cima restano uguali quando si aggiunge un ripiano
      for (const c of tagli) pienoF.push(RECT(-1, c - Math.max(OV / 2, conViti ? 0 : dp) - 2, D + 1, c + Math.max(OV / 2, conViti ? 0 : dp) + 2));
      for (let i = 0; i < n; i++) if (sq[i]) for (const zz of [z[i] - B - hr / 2, z[i] - hq + 7]) pienoF.push(RECT(-1, zz - V.s / 2 - 2.5, a, zz + V.s / 2 + 2.5));
      for (let i = 1; i < nodi.length; i++) for (let q = nodi[i - 1] + 40; q < nodi[i] - 8; q += 40) pienoF.push(RECT(-1, q - rz / 2, a, q + rz / 2), RECT(D - a, q - rz / 2, D + 1, q + rz / 2));
      const nt = Math.max(1, Math.round((D - 2 * a) / 26)); for (let q = 0; q <= nt; q++) { const y = a + (D - 2 * a) * q / nt; for (const zi of z) pienoF.push(RECT(y - rz / 2, zi - B - hr, y + rz / 2, zi - B)); }
      const canale = R2(R2(R2(R2(prof.offset(-w, 'Miter', 4)).subtract(R2(CrossSection.union(pienoF)))).offset(-1.2, 'Miter', 4)).offset(1.2, 'Miter', 4));
      const quote = [0, ...tagli, zTop], livDi = (zz) => { let i = 0; while (i < n - 1 && zz >= nodi[i + 1] - 0.01) i++; return i; };   // livello di una quota: un giunto è del modulo che ci poggia sopra
      const pezzo = (i) => {   // profilo del pezzo i: mezzo incastro (viti) o taglio dritto (esagoni)
        const z0 = quote[i], z1 = quote[i + 1], h = OV / 2, sotto = i > 0, sopra = i < quote.length - 2;
        if (!conViti) return R2(prof.intersect(RECT(-1, z0, D + 1, z1)));
        let m = RECT(-1, z0 - (sotto ? h : 0), D + 1, z1 + (sopra ? h : 0));
        // il pezzo di sotto sale con la metà interna, quello di sopra scende con la metà esterna e ci poggia sopra
        const int = (q0, q1, gg) => R2(CrossSection.union([RECT(a / 2 - gg, q0, a + 1, q1), RECT(D - a - 1, q0, D - a / 2 + gg, q1)]));
        const est = (q0, q1, gg) => R2(CrossSection.union([RECT(-2, q0, a / 2 + gg, q1), RECT(D - a / 2 - gg, q0, D + 2, q1)]));
        if (sotto) m = R2(m.subtract(int(z0 - h - 1, z0 + h + 0.3, 0.1)));
        if (sopra) m = R2(m.subtract(est(z1 - h, z1 + h + 1, 0.1)));
        return R2(prof.intersect(m));
      };
      const pz = Array.from({ length: quote.length - 1 }, (_, i) => pezzo(i));
      fi.forEach(([x0, x1], j) => {
        const xc = (x0 + x1) / 2, up = j === nb ? -1 : 1, mie = [];
        for (const c of tagli) for (const [yo, dir] of [[0, -1], [D, 1]]) {
          liv = livDi(c);
          if (conViti) for (const dz of [-OV / 4, OV / 4]) mie.push(metti([xc, yo, c + dz], [0, dir, 0], [1, 0, 0], LvM, 0, a));
          else { const o = [xc, yo - dir * a / 2, c]; mie.push(foroEsa(o, [0, 0, 1], [1, 0, 0], dp, dp)); metteP(o, [0, 0, 1], [1, 0, 0], dp, dp); }
        }
        // squadrette
        for (let i = 0; i < n; i++) if (sq[i]) {
          liv = i;
          const zi = z[i], sx = [...(j < nb ? [1] : []), ...(j > 0 ? [-1] : [])], punti = [];
          for (const zz of [zi - B - hr / 2, zi - hq + 7]) punti.push([xc, zz, [up, 0, 0], (x1 - x0) / 2 + 1]);
          for (const d of sx) for (const q of qx) punti.push([(d > 0 ? x1 : x0) + d * q, zi - s - (B - s) / 2, [0, 0, -1], (B - s) / 2 + 1]);
          for (const [x, zz, ex, sl] of punti) {
            let f;
            if (conViti) f = metti([x, 0, zz], [0, -1, 0], ex, LvS, sl);
            else { f = foroEsa([x, tq, zz], [0, -1, 0], ex, dps, tq + 1); metteP([x, tq, zz], [0, -1, 0], ex, dps, tq + 0.5); }
            fori.push(f); foriSq.push(f);
          }
          const zs = zi - s, zb = zi - hq, zf = zi - B, pts = [[x0, zb]];
          pts.push([x1, zb]); if (sx.includes(1)) pts.push([x1 + lq, zf], [x1 + lq, zs]); else pts.push([x1, zs]);
          if (sx.includes(-1)) pts.push([x0 - lq, zs], [x0 - lq, zf]); else pts.push([x0, zs]);
          const m0 = reg(reg(reg(P2(pts).extrude(tq)).rotate([90, 0, 0])).translate([0, tq, 0]));
          parts.push({ tipo: 'squadretta', liv: i, name: `Squadretta ${i + 1}.${j + 1}`, m0, giro: [90, 0, 0] });
        }
        pz.forEach((c, i) => {
          const m = cut(EXTX(c, x0, x1), [EXTX(canale, up > 0 ? x0 + w : x0 - 1, up > 0 ? x1 + 1 : x1 - w), ...mie]), lv = livDi(quote[i]), stessi = quote.slice(0, -1).filter(v => livDi(v) === lv);
          const nome = `Fianco ${j + 1}, ${lv === 0 ? 'base' : lv === n - 1 ? 'cima' : 'modulo ' + lv}${stessi.length > 1 ? `, parte ${stessi.indexOf(quote[i]) + 1}` : ''}`;
          const cc = m.decompose().map(reg);
          cc.forEach((q, w) => parts.push({ tipo: 'fianco', liv: lv, name: nome + (cc.length > 1 ? (w ? ' (davanti)' : ' (dietro)') : ''), m0: q, giro: [0, up > 0 ? -90 : 90, 0] }));
        });
      });

      // ---- ripiani: capovolti sul piatto ----
      const gi = 0.2, rb = (conViti ? V.dk : e / SQ3 * 2) / 2 + 2, bq = LvS + 3;
      for (let i = 0; i < n; i++) for (let b = 0; b < nb; b++) {
        const cima = i === n - 1, zi = z[i], zb = zi - B, x0 = b ? L * b / nb + gi / 2 : 0, x1 = b < nb - 1 ? L * (b + 1) / nb - gi / 2 : L, i0 = fi[b][1] + gi, i1 = fi[b + 1][0] - gi;
        const y0 = cima ? 0 : a + gi, y1 = cima ? D : D - a - gi;
        // pianta: corpo tra i fianchi e linguette sopra le traverse (in cima copre anche i montanti)
        const pianta = R2(CrossSection.union([RECT(i0, 0, i1, D), RECT(x0, y0, x1, y1)]));
        // pieno solo intorno alle viti; una parete chiude il vano sopra le traverse
        const blocchi = [RECT(i0 - w, 0, i0, D), RECT(i1, 0, i1 + w, D)];
        for (const [q, x] of app) if ((q === b && x > x0) || (q === b + 1 && x < x1)) for (const y of yF) blocchi.push(R2(R2(CrossSection.circle(rb, 40)).translate([x, y])), q === b ? RECT(x0, y - 1.2, i0, y + 1.2) : RECT(i1, y - 1.2, x1, y + 1.2));   // legato alle due pareti
        if (sq[i]) for (const [xa, xb, xv] of [[x0, i0 + lq + w, fi[b][1] + qx[0]], [i1 - lq - w, x1, fi[b + 1][0] - qx[0]]]) blocchi.push(RECT(xa, 0, xb, tq + w + 0.2), RECT(xv - V.s / 2 - 2.5, 0, xv + V.s / 2 + 2.5, bq));
        if (cima && p.muro) blocchi.push(RECT((i0 + i1) / 2 - 12, 0, (i0 + i1) / 2 + 12, 6));
        const bordo = R2(pianta.subtract(R2(pianta.offset(-w, 'Miter', 4))));
        const alte = [], tele = [], ly = D - 2 * w, lx = i1 - i0, grig = p.superficie === 'griglia', hg = s + 2;
        // nervature alte da fianco a fianco (portano il peso), basse di traverso; nella griglia le maglie sono basse
        const nn = Math.max(1, Math.round(ly / 40)), ng = grig ? nn * Math.max(1, Math.round(ly / nn / 22)) : nn, nx = Math.max(1, Math.round(lx / (grig ? 22 : 60)));
        for (let q = 1; q < ng; q++) { const y = w + ly * q / ng; const bassa = q % (ng / nn), h = bassa ? 0.6 : 0.8; (bassa ? tele : alte).push(RECT(x0, y - h, x1, y + h)); }
        for (let q = 1; q < nx; q++) { const x = i0 + lx * q / nx; tele.push(RECT(x - 0.6, 0.5, x + 0.6, D - 0.5)); }
        const alta = R2(R2(CrossSection.union([bordo, ...blocchi, ...alte])).intersect(pianta));
        const bassa = R2(R2(CrossSection.union([alta, ...tele])).intersect(pianta));
        const l = [reg(reg(bassa.extrude(hg)).translate([0, 0, zi - hg])), ...(grig ? [] : [reg(reg(pianta.extrude(s)).translate([0, 0, zi - s]))]), reg(reg(alta.extrude(B - 0.5)).translate([0, 0, zb]))];
        // linguetta per la vite al muro: sotto il bordo dietro del ripiano in cima, il cacciavite passa da davanti
        const fm = [];
        if (cima && p.muro) {
          const xm = (i0 + i1) / 2; l.push(box(xm - 12, 0, zb - 22, xm + 12, 6, zi - 0.5));
          fm.push(put(union([H.cylZ(2.7, -10, 1, 0, 0, 32), H.coneZ(2.7, 5.2, -2.5, 0.01), H.cylZ(5.2, 0, 1, 0, 0, 48)]), [xm, 6, zb - 11], [0, 1, 0], [1, 0, 0]));
        }
        if (sq[i]) { const y2 = tq + 0.2, zq = zi - s + 0.01, za = zb - 1; fm.push(box(x0 - 1, -1, za, i0 + lq + 0.3, y2, zq), box(i1 - lq - 0.3, -1, za, x1 + 1, y2, zq)); }
        parts.push({ tipo: 'ripiano', liv: i, name: `Ripiano ${i + 1}${nb > 1 ? ', campata ' + (b + 1) : ''}`, m0: cut(union(l), fm), giro: [180, 0, 0] });
      }

      // ---- fori: ogni pezzo riceve solo quelli che lo toccano ----
      const urta = (A, C) => [0, 1, 2].every(q => A.min[q] < C.max[q] && C.min[q] < A.max[q]);
      const bf = fori.map(f => [f, f.boundingBox()]);
      const appoggia = (m) => { const b = m.boundingBox(); return reg(m.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]])); };
      let out = [];
      for (const q of parts) {
        if (cosa === 'modulo' && q.liv !== 1) continue;
        if (cosa === 'prova' && !(q.tipo === 'ripiano' && q.liv === 0) && !(q.tipo === 'fianco' && q.liv < 2)) continue;
        const bb = q.m0.boundingBox(), m = cut(q.m0, bf.filter(([, b]) => urta(bb, b)).map(([f]) => f));
        out.push({ name: q.name, tipo: q.tipo, m, role: 'body', print: appoggia(reg(m.rotate(q.giro))), giro: q.giro });
      }
      let mieiPerni = perni, mieiFerri = ferri, livOk = () => true;
      if (cosa === 'prova') {
        // angolo dietro a sinistra intorno al primo giunto: un montante in due pezzi, un tratto di traversa e l'angolo del ripiano
        const c = nodi[1], b0 = [0, 0, z[0] - B - hr - rac - 1], b1 = [fi[0][1] + 14, yF[0] + 9, c + OV / 2 + 14];
        const zona = box(b0[0] - 1, b0[1] - 1, b0[2], b1[0], b1[1], b1[2]), dentro = (m) => { const q = m.boundingBox(); return [0, 1, 2].every(k => (q.min[k] + q.max[k]) / 2 > b0[k] - 1 && (q.min[k] + q.max[k]) / 2 < b1[k]); };
        const nomi = { ripiano: 'Prova, ripiano', 0: 'Prova, montante sotto', 1: 'Prova, montante sopra' };
        out = out.map((q) => {
          const pezzi = reg(q.m.intersect(zona)).decompose().map(reg).sort((x, y) => y.volume() - x.volume()), m = pezzi[0];
          if (!m || m.volume() < 200) return null;
          return { ...q, name: q.tipo === 'ripiano' ? nomi.ripiano : nomi[/base/.test(q.name) ? 0 : 1], m, print: appoggia(reg(m.rotate(q.giro))) };
        }).filter(Boolean);
        mieiPerni = perni.filter(q => dentro(q.m)); mieiFerri = ferri.filter(q => dentro(q.m));
      } else if (cosa === 'modulo') { livOk = (l) => l === 1; mieiPerni = perni.filter(q => q.liv === 1); mieiFerri = ferri.filter(q => q.liv === 1); }
      if (mieiPerni.length) {
        const cols = Math.ceil(Math.sqrt(mieiPerni.length)), pas = e * 1.2 + 4;
        out.push({ name: `Perni (${mieiPerni.length})`, tipo: 'perni', role: 'pin', m: union(mieiPerni.map(q => q.m)), print: union(mieiPerni.map((q, i) => reg(hex(e, 0, q.q0 + q.q1 - 1, 30).translate([(i % cols) * pas, Math.floor(i / cols) * pas, 0])))) });
      }
      // si stampa solo una parte: il resto si vede in trasparenza e non finisce nel file
      const scelti = { ripiani: ['ripiano'], fianchi: ['fianco'], piccoli: ['squadretta', 'perni'] }[cosa];
      if (scelti) {
        if (out.some(q => scelti.includes(q.tipo))) for (const q of out) { if (!scelti.includes(q.tipo)) q.role = 'ghost'; }
        else notes.push('Con queste scelte non ci sono squadrette né perni: ecco tutto lo scaffale');
      }
      if (mieiFerri.length) out.push({ name: 'viti e dadi', tipo: 'ferri', role: 'ghost', m: union(mieiFerri.map(q => q.m)) });

      // ---- peso: tre pareti (1,2 mm) piene e il resto al 20% ----
      const { MAT, PIENO } = H.carico, mat = MAT[p.materiale] || MAT.pla, dens = DENS[p.materiale] || DENS.pla;
      const pesoDi = (m) => { const v = m.volume(), sh = Math.min(v * 0.95, m.surfaceArea() * 1.2); return (sh + 0.2 * (v - sh)) * dens / 1000; };
      const pesi = {}; let peso = 0;
      for (const q of out) if (q.role !== 'ghost') { const g1 = pesoDi(q.print); pesi[q.tipo] = (pesi[q.tipo] || 0) + g1; peso += g1; }
      const gr = (v) => (v >= 995 ? `${(v / 1000).toFixed(2).replace('.', ',')} kg` : `${Math.max(1, Math.round(v))} g`);

      // ---- carico per ripiano di una campata: ripiano e traverse come travi appoggiate, montanti a carico di punta ----
      const sa = mat.s * mat.lt * PIENO, El = mat.E * 0.5, grig = p.superficie === 'griglia', lb = L / nb;
      const sez = (rr) => { let A = 0, S = 0; for (const [b, h, z0] of rr) { A += b * h; S += b * h * (z0 + h / 2); } const zc = S / A; let I = 0, zM = 0; for (const [b, h, z0] of rr) { I += b * h * h * h / 12 + b * h * (z0 + h / 2 - zc) ** 2; zM = Math.max(zM, z0 + h); } return { A, I, W: I / Math.max(zc, zM - zc) }; };
      const nn = Math.max(1, Math.round((D - 2 * w) / 40)), rip = sez([[2 * w + (nn - 1) * 1.6, B, 0], grig ? [nn * (Math.max(1, Math.round((D - 2 * w) / nn / 22)) - 1) * 1.2, s + 2, B - s - 2] : [D - 2 * w, s, B - s]]);
      const trave = (S, l, fr) => Math.min(8 * sa * S.W / l, 384 * El * S.I / (5 * l * l * l) * l / fr);
      const trav = (tx) => trave(sez([[w, hr, 0], [tx - w, w, 0], [tx - w, w, hr - w]]), D - a, 200);
      const dMax = Math.max(z[0], ...z.slice(1).map((v, i) => v - z[i]));
      const mont = (tx) => { const S = sez([[a, w, 0], [2 * w, tx - w, w]]); return Math.min(sa * S.A, Math.PI ** 2 * El * S.I / (dMax * dMax)) / 3; };   // due montanti per fianco, un terzo del carico critico
      const lim = [[trave(rip, lb - t, 200), 'il ripiano che si piega'], [2 * trav(t), 'la traversa del fianco'], [2 * 2 * mont(t) / n, 'i montanti']];
      if (nb > 1) lim.push([trav(t2), 'la traversa del fianco in mezzo'], [2 * mont(t2) / n, 'i montanti in mezzo']);
      lim.sort((x, y) => x[0] - y[0]);
      const kg = Math.max(0.5, Math.floor(lim[0][0] / 9.81 * 2) / 2);

      // ---- scheda ----
      const tot = {}; if (cosa !== 'prova') for (const [l, c] of Object.entries(conta)) if (livOk(+l)) for (const [k, v] of Object.entries(c)) tot[k] = (tot[k] || 0) + v;
      const elenco = Object.entries(tot).map(([k, v]) => `${v} ${k}`).join(', '), nDadi = Object.values(tot).reduce((x, y) => x + y, 0);
      if (cosa === 'modulo') info.push(['Un ripiano in più', `alza lo scaffale di ${fmt(z[1] - z[0])} mm. Stacca la cima, infila questo modulo e rimetti la cima: non si ristampa niente. Larghezza, profondità, montanti e aggancio devono essere quelli dello scaffale che hai`]);
      else if (cosa === 'prova') info.push(['Pezzo di prova', `un angolo dello scaffale: montante in due pezzi, un tratto di traversa e l'angolo del ripiano. Serve a provare ${conViti ? 'viti e dadi' : 'il gioco dei perni'} prima di stampare tutto`]);
      else {
        info.push(['Scaffale', `${fmt(L)} × ${fmt(D)} × ${fmt(z[n - 1])} mm, ${n} ripiani${nb > 1 ? ` in ${nb} campate da ${fmt(Math.round(lb))} mm, un fianco sotto ogni giunto` : ''}`]);
        info.push(['Altezza dei ripiani', z.map(v => fmt(v)).join(', ') + ' mm da terra']);
      }
      const nomiP = { fianco: 'fianchi', ripiano: 'ripiani', squadretta: 'squadrette', perni: 'perni' };
      info.push(['Filamento', `circa ${gr(peso)} di ${mat.name}${Object.keys(pesi).length > 1 && cosa !== 'prova' ? ` (${Object.entries(pesi).map(([k, v]) => `${nomiP[k]} ${gr(v)}`).join(', ')})` : ''}, con 3 pareti e riempimento al 20%`]);
      if (cosa === 'prova') info.push([conViti ? 'Viti e dadi' : 'Perni', `${conViti ? mieiFerri.length : mieiPerni.length}, uguali a quelli dello scaffale`]);
      else if (nDadi) info.push([conViti ? 'Viti' : 'Perni', elenco + (conViti ? `, e ${nDadi} dadi M${V.d}` : '. Si stampano in piedi')]);
      if (cosa !== 'prova') info.push(['Carico', `circa ${fmt(kg)} kg ben distribuiti su ogni ripiano${nb > 1 ? ' di una campata' : ''}, stima per carichi che restano anni. Cede prima ${lim[0][1]}`]);
      if (cosa !== 'modulo' && cosa !== 'prova') info.push(['Aggiungere ripiani', 'stacchi la cima e infili un modulo: scegli "Un ripiano in più" in Cosa stampare']);
      if (!conViti && cosa !== 'prova') info.push(['Colla', 'solo sulle squadrette. Non incollare i montanti se vuoi aggiungere ripiani; per spostarlo non sollevarlo dalla cima']);
      info.push(['Stampa', 'senza supporti: fianchi sdraiati, ripiani capovolti con la faccia bella sul piatto, squadrette piatte']);
      if (z[n - 1] > 600 && cosa !== 'modulo' && cosa !== 'prova') notes.push(p.muro ? 'È alto: fissalo al muro con i fori della cima. Se aggiungi un ripiano i fori salgono con lei' : 'È alto e può ribaltarsi: accendi i fori per il muro');
      for (const q of notes) info.push(['Nota', q]);
      // nell'app il davanti guarda verso -y: giro lo scaffale montato, così "Fronte" mostra il davanti
      return { parts: out.map(({ giro, ...q }) => ({ ...q, m: reg(q.m.rotate([0, 0, 180]).translate([L, D, 0])) })), info, view: [-0.8, -1, 0.5], bed, tagli, montato: true };
    }
    return { scaffale };
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
