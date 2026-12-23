// Scatole elettriche italiane: placche, coperchi ciechi, prolunghe e scatole. Si aggancia al motore di geom.js tramite SPRECOLO_EXT.
// Coordinate di lavoro in mm, guardando il muro: x = destra, y = in alto, z = fuori dal muro (z = 0 è il filo della scatola).
(function (root) {
  // Misure dalla scheda tecnica BTicino BT00261 (scatole da incasso): W larghezza, H altezza, ix interasse viti in orizzontale,
  // iy distanza in verticale tra le due file di viti (0 = una fila sola), P profondità interna.
  // La 502E ha gli attacchi a 60 mm anche in verticale: qui si usano i due di lato. La 505 manca: nessun disegno quotato trovato.
  const SCATOLE = {
    502: { nome: '502 (2 moduli)', W: 70.8, H: 71, ix: 60, iy: 0, P: 48 },
    503: { nome: '503 (3 moduli)', W: 107, H: 74, ix: 83.5, iy: 0, P: 50 },
    504: { nome: '504 (4 moduli)', W: 132, H: 74, ix: 108.5, iy: 0, P: 50 },
    '506E': { nome: '506E (3+3 moduli)', W: 107, H: 120, ix: 83.5, iy: 46, P: 50 },
    '506L': { nome: '506L (6/7 moduli)', W: 186, H: 90, ix: 100, iy: 60, P: 50 },
  };
  root.SPSCATOLE = SCATOLE;

  // Placche per serie. Misure dell'aggancio, prese sul SUPPORTO (le stesse lettere del disegno nel pannello):
  //   dove = 'sopra' (feritoie sopra e sotto la finestra), 'lati' (feritoie a destra e a sinistra), 'bordo' (dentini sul bordo esterno, a destra e a sinistra)
  //   A distanza tra due feritoie opposte, sulla faccia verso la finestra (bordo: larghezza sui dentini); B luce della feritoia; C lunghezza; P passo; N quante per lato
  //   E sporgenza del supporto dal muro; F profondità del dentino dalla faccia del supporto
  // fonte: 'ufficiale' = aggancio letto dai disegni; 'disegno' = posizioni dai disegni del costruttore, profondità F stimata; 'stima' = solo l'ingombro della placca è del costruttore.
  // Vimar: DXF 14653/4/7, 14613, 19653, 19654, 19657, 19613, 21653, 21613. BTicino: Livinglight_dimensionali, IDP001512, F02847IT (posizioni misurate sul disegno in scala).
  const PLACCHE = {
    plana: { nome: 'Vimar Plana', fonte: 'ufficiale', H: 80, D: 9, finH: 45.1, dove: 'sopra', A: 51, B: 1.55, C: 7.4, P: 22.5, E: 5.2, F: 3.6,
      moduli: { 3: { W: 120, fin: 67.7, sup: ['14613', 114, 74] }, 4: { W: 142.5, fin: 90, sup: ['14614', 136.9, 74.3] }, 7: { W: 206, fin: 157.7, sup: ['14617', 199.9, 73.8] } } },
    arke: { nome: 'Vimar Arké', fonte: 'disegno', H: 90, D: 8.6, finH: 45.6, dove: 'bordo', A: 114, B: 1.5, C: 6, P: 34, N: 2, E: 4.5, F: 2.3,
      moduli: { 3: { W: 122, fin: 68.2, sup: ['19613', 112, 73] }, 4: { W: 144.5, fin: 90.7, A: 136.5, sup: ['19614', 134.5, 73] }, 7: { W: 210, fin: 158.2, A: 199, sup: ['19617', 197, 73] } } },
    // evo: 9,9 mm del catalogo comprendono le linguette (1,7); libero = i ganci del supporto escono 1,6 mm oltre la sua faccia
    evo: { nome: 'Vimar Eikon Evo', fonte: 'ufficiale', H: 105.3, D: 8.2, finH: 45.2, dove: 'sopra', A: 51, B: 1.55, C: 7.4, P: 22.5, E: 2, F: 3, libero: 1.8,
      moduli: { 3: { W: 117.3, fin: 67.8, sup: ['21613', 107, 73] } } },
    eikon: { nome: 'Vimar Eikon (classica)', fonte: 'stima', H: 84.8, D: 9, finH: 45.2, dove: 'sopra', A: 51, B: 1.55, C: 7.4, P: 22.5, E: 2, F: 3, libero: 1.8,
      moduli: { 3: { W: 119.8, fin: 67.8, sup: ['20613', 112, 73] } } },
    living: { nome: 'BTicino Living Light', stimate: 'Finestra', fonte: 'disegno', H: 86, D: 9.2, finH: 45, dove: 'lati', A: 70.3, B: 4.4, C: 8.3, P: 34.9, N: 2, E: 4, F: 3.6,
      moduli: { 3: { W: 120, fin: 67, sup: ['LN4703', 106, 71] }, 4: { W: 142, fin: 89, A: 92.3, sup: ['LN4704', 128, 71] }, 7: { W: 208, fin: 155, A: 158.3, sup: ['LN4707', 194, 71] } } },
    now: { nome: 'BTicino Living Now', stimate: 'Spessore totale e finestra', fonte: 'disegno', H: 86, D: 8, finH: 45, dove: 'lati', A: 72.6, B: 1.7, C: 7.7, P: 32.6, N: 2, E: 2, F: 3.6,
      moduli: { 3: { W: 125, fin: 67.7, sup: ['K4703', 113, 72] }, 4: { W: 147.5, fin: 90.2, A: 95.1, sup: ['K4704', 135.5, 72] } } },
    matix: { nome: 'BTicino Matix', stimate: 'Finestra', fonte: 'stima', H: 84, D: 8, finH: 45, dove: 'lati', A: 70.3, B: 2, C: 8, P: 34, N: 2, E: 4, F: 3.6,
      moduli: { 3: { W: 120, fin: 67, sup: ['503SA', 116, 70] }, 4: { W: 143.7, fin: 89, A: 92.3, sup: ['504SA', 138, 70] } } },
    magic: { nome: 'BTicino Magic', stimate: 'Spessore totale e finestra', fonte: 'stima', H: 80, D: 7, finH: 45, dove: 'lati', A: 70.3, B: 2, C: 8, P: 34, N: 2, E: 4, F: 3,
      moduli: { 3: { W: 118, fin: 67, sup: ['503SA', 114, 70] } } },
    mia: { nome: 'Altra marca (misure mie)', fonte: 'mia', H: 80, D: 9, finH: 45.1, dove: 'sopra', A: 51, B: 1.55, C: 7.4, P: 22.5, E: 5, F: 3.6,
      moduli: { 2: { W: 97.5, fin: 45.2 }, 3: { W: 120, fin: 67.7 }, 4: { W: 142.5, fin: 90 }, 7: { W: 210, fin: 157.7 } } },
  };
  // valori del pannello per una serie e un numero di moduli
  root.SPPLACCA = (marca, n) => {
    const s = PLACCHE[marca] || PLACCHE.plana, k = s.moduli[n] ? n : Object.keys(s.moduli)[0], q = s.moduli[k], g = (x) => (q[x] !== undefined ? q[x] : s[x]);
    return { nmod: String(k), plW: q.W, plH: s.H, plD: s.D, finW: q.fin, finA: s.finH, agDove: s.dove, agLato: 'finestra', agA: g('A'), agB: g('B'), agC: g('C'), agP: g('P'), agN: s.N || +k, agE: g('E'), agF: g('F') };
  };
  root.SPPLACCHE = PLACCHE;

  (root.SPRECOLO_EXT = root.SPRECOLO_EXT || []).push(function elettrico(H) {
    const { Manifold, CrossSection, reg, union, sub, box, fmt } = H;
    const RCOL = 4;           // raggio delle colonnine delle viti: più grandi toccherebbero i supporti da 7 moduli
    const SICURO = 'PLA e PETG comuni bruciano e il pezzo non è certificato: ';

    // ---- strumenti ----
    const ext = (c, z0, z1) => reg(reg(c.extrude(z1 - z0)).translate([0, 0, z0]));
    function rrect(w, h, r) {                                                         // rettangolo ad angoli tondi centrato
      r = Math.max(0, Math.min(r, w / 2 - 0.01, h / 2 - 0.01));
      if (r < 0.05) return reg(CrossSection.square([w, h], true));
      return reg(reg(CrossSection.square([w - 2 * r, h - 2 * r], true)).offset(r, 'Round', 2, 64));
    }
    const circ = (x, y, r) => reg(reg(CrossSection.circle(r, 48)).translate([x, y]));
    const cone = (x, y, z0, z1, r0, r1) => reg(reg(Manifold.cylinder(z1 - z0, r0, r1, 48)).translate([x, y, z0]));
    const viti = (s) => (s.iy ? [-1, 1].flatMap(a => [-1, 1].map(b => [a * s.ix / 2, b * s.iy / 2])) : [-1, 1].map(a => [a * s.ix / 2, 0]));
    // solido svasato tra due contorni ad angoli tondi (convessi)
    const loft = (a, za, b, zb) => reg(Manifold.hull([ext(a, za, za + 0.001), ext(b, zb - 0.001, zb)]));
    // colonnine delle viti, attaccate alla parete più vicina (w, h = vano interno)
    function colonne(s, w, h) {
      return viti(s).map(([x, y]) => {
        const dx = w / 2 - Math.abs(x), dy = h / 2 - Math.abs(y), sx = Math.sign(x), sy = Math.sign(y) || 1;
        const far = dx <= dy ? [x + sx * (dx + 0.5), y] : [x, y + sy * (dy + 0.5)];
        const lato = dx <= dy ? [[far[0], y - RCOL], [far[0], y + RCOL]] : [[x - RCOL, far[1]], [x + RCOL, far[1]]];
        return reg(CrossSection.hull([circ(x, y, RCOL), ...lato.map(q => circ(q[0], q[1], 0.05))]));
      });
    }
    // foro orizzontale per il cavo nel piano (u, v), v = verso l'alto di stampa: tondo intero con il tetto piatto e corto, senza supporti
    function passaggio(r) {
      const k = r * Math.tan(Math.PI / 8), q = r * Math.SQRT1_2;
      return reg(CrossSection.union([circ(0, 0, r), reg(CrossSection.ofPolygons([[[-q, q], [0, 0], [q, q], [k, r], [-k, r]]], 'NonZero'))]));
    }
    const inUso = (m) => reg(m.rotate([90, 0, 0]));                                   // x a destra, z in alto, davanti verso -y
    const aFaccia = (m) => reg(m.rotate([180, 0, 0]));                                // faccia davanti sul piatto
    const size = (m) => { const b = m.boundingBox(); return b.max.map((v, i) => v - b.min[i]); };
    const dims = (m) => size(m).map(v => fmt(v)).join(' × ') + ' mm';
    const righeStd = (s) => ['Scatola', `${s.nome}: ${fmt(s.W)} × ${fmt(s.H)} mm, viti a ${fmt(s.ix)} mm${s.iy ? ` e ${fmt(s.iy)} mm in verticale` : ''} (scheda BTicino)`];
    const scatolaDi = (p) => SCATOLE[p.scatola] || SCATOLE[503];
    // scatola murata d'esempio, dietro il filo del muro
    const esempio = (s) => sub(ext(rrect(s.W, s.H, 3), -s.P - 2, 0), ext(rrect(s.W - 4, s.H - 4, 2), -s.P, 1));

    // ================= COPERCHIO CIECO =================
    function coperchioEl(p) {
      const s = scatolaDi(p), notes = [], T = p.spessore, W = s.W + 2 * p.bordo, Hh = s.H + 2 * p.bordo;
      const sm = Math.min(p.smusso, T - 1), piena = rrect(W, Hh, p.raggio);
      let m = sm > 0.05
        ? union([ext(piena, 0, T - sm), loft(piena, T - sm, rrect(W - 2 * sm, Hh - 2 * sm, Math.max(0, p.raggio - sm)), T)])
        : ext(piena, 0, T);
      // viti: asola orizzontale per regolare, svasatura davanti
      const r = p.vite / 2 + 0.2, rt = p.vite + 0.2, hc = Math.min(rt - r, T - 0.8), a = p.asola / 2;
      const tagli = viti(s).flatMap(([x, y]) => [
        reg(Manifold.hull([-a, a].map(d => cone(x + d, y, -1, T + 1, r, r)))),
        ...(p.svasati ? [reg(Manifold.hull([-a, a].map(d => cone(x + d, y, T - hc, T + 0.01, rt - hc, rt))))] : [])]);
      const ingV = p.svasati ? rt : r;
      if (p.foro !== 'no') {
        const fw = p.foro === 'tondo' ? p.diametro : p.foroL, fh = p.foro === 'tondo' ? p.diametro : p.foroA;
        const tocca = viti(s).some(([x, y]) => (p.foro === 'tondo'
          ? Math.hypot(Math.max(0, Math.abs(x) - a), y) < fw / 2 + ingV + 1.5
          : Math.abs(x) - a < fw / 2 + ingV + 1.5 && Math.abs(y) < fh / 2 + ingV + 1.5));
        if (tocca || fw > W - 8 || fh > Hh - 8) notes.push('Il foro al centro arriva alle viti o al bordo: non è stato fatto. Riduci le sue misure.');
        else {
          tagli.push(ext(p.foro === 'tondo' ? circ(0, 0, fw / 2) : rrect(fw, fh, 1), -1, T + 1));
          if (fw > s.W - 8 || fh > s.H - 8) notes.push('Il foro è quasi grande come la scatola: controlla che non si veda il muro.');
        }
      }
      m = sub(m, union(tagli));
      const info = [righeStd(s), ['Coperchio', `${dims(m)}, copre ${fmt(p.bordo)} mm di muro per lato`],
        ['Viti', `${viti(s).length} da Ø${fmt(p.vite)} mm${p.asola > 0 ? `, con ${fmt(p.asola)} mm di regolazione` : ''}`],
        ['Stampa', 'con la faccia davanti sul piatto: viene liscia, niente supporti'],
        ['Sicurezza', SICURO + 'sopra fili a 230 V usa un filamento autoestinguente V0 e stacca la corrente prima di aprire.']];
      for (const n of notes) info.push(['Nota', n]);
      return { parts: [{ name: 'Coperchio ' + p.scatola, m: inUso(m), role: 'body', print: aFaccia(m) }, { name: 'esempio', m: inUso(esempio(s)), role: 'ghost' }], info, view: [0.5, -1, 0.4] };
    }

    // ================= PROLUNGA =================
    function prolungaEl(p) {
      const s = scatolaDi(p), h = p.altezza, sp = p.parete, W = s.W - 2 * p.gioco, Hh = s.H - 2 * p.gioco, wi = W - 2 * sp, hi = Hh - 2 * sp;
      const fuori = rrect(W, Hh, 3), anello = reg(fuori.subtract(rrect(wi, hi, Math.max(0.5, 3 - sp))));
      const pianta = reg(reg(CrossSection.union([anello, ...colonne(s, wi, hi)])).intersect(fuori));
      const m = ext(reg(pianta.subtract(reg(CrossSection.union(viti(s).map(([x, y]) => circ(x, y, p.vite / 2 + 0.25)))))), 0, h);
      const info = [righeStd(s), ['Prolunga', `${dims(m)}, parete ${fmt(sp)} mm`],
        ['Viti', `passano attraverso la prolunga e prendono nella scatola murata: servono ${fmt(h)} mm più lunghe di quelle che hai`],
        ['Stampa', 'appoggiata di piatto, niente supporti'],
        ['Sicurezza', SICURO + 'solo per bassa tensione (sensori, ESP, rete). Per la 230 V usa prolunghe certificate.']];
      return { parts: [{ name: 'Prolunga ' + p.scatola, m: inUso(m), role: 'body', print: m }, { name: 'esempio', m: inUso(esempio(s)), role: 'ghost' }], info, view: [0.5, -1, 0.4] };
    }

    // ================= SCATOLA =================
    function scatolaEl(p) {
      const s = scatolaDi(p), est = p.tipo === 'esterno', notes = [], sp = p.parete, F = p.fondo, P = p.profondita, Z = P + F;
      const e = est ? p.largo : 0, W = s.W + 2 * e, Hh = s.H + 2 * e, wi = W - 2 * sp, hi = Hh - 2 * sp, R = est ? p.raggio : 3;
      const fuori = rrect(W, Hh, R), dentro = rrect(wi, hi, Math.max(0.5, R - sp));
      // vano; se la scatola è più larga dello standard, in cima il bordo rientra a 45° così il supporto dei frutti ha dove appoggiare
      const wb = s.W - 2 * sp, hb = s.H - 2 * sp, giro = Math.min(e, P - 5);
      const vano = giro > 0.1
        ? union([ext(dentro, F, Z - giro - 1.2), loft(dentro, Z - giro - 1.2 - 0.001, rrect(wi - 2 * giro, hi - 2 * giro, 1.5), Z - 1.2), ext(rrect(wi - 2 * giro, hi - 2 * giro, 1.5), Z - 1.2 - 0.001, Z + 1)])
        : ext(dentro, F, Z + 1);
      const col = reg(reg(CrossSection.union(colonne(s, wi, hi))).intersect(fuori));
      let m = union([sub(ext(fuori, 0, Z), vano), ext(col, F - 0.5, Z)]);
      const tagli = [], prof = Math.min(P - 2, 28);
      for (const [x, y] of viti(s)) tagli.push(cone(x, y, Z - prof, Z + 1, p.vite * 0.41, p.vite * 0.41));
      // ingressi dei cavi, vicino al fondo; a destra e a sinistra si spostano se in mezzo c'è la colonnina
      const r = p.dCavo / 2, zc = F + r + 2, alto = zc + r > Z - giro - 3, lat = [];
      const yl = s.iy ? 0 : -(RCOL + hi / 2) / 2;
      const spazioLat = s.iy ? (s.ix / 2 + 20 > wi / 2 ? s.iy / 2 - RCOL : hi / 2) : (hi / 2 - RCOL) / 2;
      const spazioSop = s.iy && s.ix / 2 < wi / 2 - 20 ? s.ix / 2 - RCOL : wi / 2 - 2;
      for (const [k, on] of [['sopra', p.cSopra], ['sotto', p.cSotto], ['sinistra', p.cSin], ['destra', p.cDes]]) {
        if (!on) continue;
        const vert = k === 'sopra' || k === 'sotto';
        if (alto || r + 1 > (vert ? spazioSop : spazioLat)) { notes.push(`Il foro del cavo ${vert ? k : 'a ' + k} non ci sta: riduci il diametro o aumenta la profondità.`); continue; }
        // il profilo (u, v) diventa (x, z) oppure (y, z)
        let t = reg(reg(passaggio(r).extrude(sp + 6)).rotate([90, 0, 0]));                                     // lungo -y, da 0 a -(sp+6)
        if (vert) t = reg(t.translate([0, k === 'sopra' ? Hh / 2 + 3 : -Hh / 2 + sp + 3, zc]));
        else t = reg(reg(t.rotate([0, 0, 90])).translate([k === 'destra' ? W / 2 - sp - 3 : -W / 2 - 3, yl, zc]));
        tagli.push(t); lat.push(k);
      }
      const rf = p.cFondo ? r : 0;
      if (p.cFondo) { tagli.push(cone(0, 0, -1, F + 1, r, r)); lat.push('nel fondo'); }
      let muro = '';
      if (est) {
        const rv = p.viteMuro / 2 + 0.25, xm = s.ix / 2 - RCOL - p.viteMuro - 0.5 - 3;       // la testa della vite passa accanto alle colonnine
        if (rf > 0 && rf + rv + 3 + 1.5 > xm) notes.push('Il foro nel fondo tocca quelli per il muro: riduci il diametro del cavo.');
        // uno in orizzontale e uno in verticale, per mettere la scatola dritta
        tagli.push(reg(Manifold.hull([-3, 3].map(d => cone(-xm + d, 0, -1, F + 1, rv, rv)))), reg(Manifold.hull([-3, 3].map(d => cone(xm, d, -1, F + 1, rv, rv)))));
        muro = `due asole Ø${fmt(p.viteMuro)} mm a ${fmt(2 * xm)} mm, una orizzontale e una verticale per raddrizzarla`;
      }
      m = sub(m, union(tagli));
      const info = [righeStd(s), ['Ingombro', `${dims(m)}, profondità dentro ${fmt(P)} mm (originale ${fmt(s.P)})`],
        ['Viti del supporto', `${viti(s).length} fori da Ø${fmt(p.vite * 0.82)} mm: le viti da ${fmt(p.vite)} si avvitano nella plastica, fino a ${fmt(prof)} mm`]];
      if (muro) info.push(['Al muro', muro]);
      info.push(['Ingressi cavo', lat.length ? `Ø${fmt(p.dCavo)} mm: ${lat.join(', ')}` : 'nessuno'], ['Stampa', 'sul fondo, niente supporti'],
        ['Sicurezza', SICURO + 'solo per bassa tensione (sensori, ESP, rete). Per la 230 V usa una scatola certificata.']);
      for (const n of notes) info.push(['Nota', n]);
      return { parts: [{ name: 'Scatola ' + p.scatola, m: inUso(m), role: 'body', print: m }], info, view: [0.5, -1, 0.4] };
    }

    // ================= PLACCA =================
    // centri delle linguette su un lato, e mano: ogni linguetta è definita lungo (u = in fuori dalla finestra, z = profondità dalla faccia davanti)
    const centri = (p) => Array.from({ length: p.agN }, (_, i) => (i - (p.agN - 1) / 2) * p.agP);
    // supporto semplificato (telaio con finestra e feritoie, o dentini sul bordo), per l'esempio e per il controllo degli incastri
    function supporto(p, q) {
      const S = p.agE, sopra = p.agDove === 'sopra', h = (q.sup && q.sup[2]) || p.plH - 8, a = p.agA / 2, F0 = S - p.agF;
      const w = p.agDove === 'bordo' ? p.agA - 2 : (q.sup && q.sup[1]) || p.plW - 8;
      const fuori = rrect(Math.min(w, p.plW - 5), Math.min(h, p.plH - 5), 6), vuoti = [rrect(p.finW + 0.6, p.finA + 0.6, 0.5)];
      const g = p.agLato === 'fuori' ? [0, 0.6] : [0.6, 0];                                        // il dentino elastico si scansa: qui la feritoia è disegnata già aperta
      if (p.agDove !== 'bordo') for (const c of centri(p)) for (const k of [-1, 1]) {
        const u = k * (a + p.agB / 2 + (g[1] - g[0]) / 2), l = p.agB + g[0] + g[1], len = p.agC + 0.4;
        vuoti.push(reg(reg(CrossSection.square(sopra ? [len, l] : [l, len], true)).translate(sopra ? [c, u] : [u, c])));
      }
      const m = ext(reg(fuori.subtract(reg(CrossSection.union(vuoti)))), 0, S);
      if (p.agDove !== 'bordo') return m;
      return union([m, ...centri(p).flatMap(c => [-1, 1].map(k => box(Math.min(k * (a - 1.5), k * a), c - p.agC / 2, Math.max(0, F0), Math.max(k * (a - 1.5), k * a), c + p.agC / 2, Math.max(0, F0) + 0.6)))]);
    }
    function placca(p) {
      const s = PLACCHE[p.marca] || PLACCHE.plana, q = s.moduli[p.nmod] || Object.values(s.moduli)[0], notes = [];
      const D = p.plD, W = p.plW, Hh = p.plH, bordo = p.agDove === 'bordo', sopra = p.agDove === 'sopra';
      const zs = D - p.agE, Tmax = Math.max(1.2, zs - Math.max(0.2, s.libero || 0)), T = Math.min(p.faccia, Tmax);            // la faccia non deve toccare il supporto
      if (zs < 1.4) notes.push(`Il supporto sporge ${fmt(p.agE)} mm e la placca è spessa ${fmt(D)}: resta troppo poco per la faccia, la placca non arriva al muro. Aumenta lo spessore totale.`);
      else if (T < p.faccia - 0.01) notes.push(`Faccia ridotta a ${fmt(T)} mm, sennò tocca il supporto.`);
      const g = p.giocoFin, fw = p.finW + 2 * g, fh = p.finA + 2 * g, sm = Math.min(p.smusso, T), R = p.raggio, piena = rrect(W, Hh, R), zd = (z) => D - z;
      let m = sm > 0.05 ? union([ext(piena, 0, D - sm), loft(piena, D - sm, rrect(W - 2 * sm, Hh - 2 * sm, Math.max(0, R - sm)), D)]) : ext(piena, 0, D);
      // vano dietro, con il posto per le alette del supporto a metà dei lati corti (e la tacca verso il muro)
      m = sub(m, union([ext(rrect(W - 4, Hh - 4, Math.max(1, R - 2)), -1, zd(T)), box(-W / 2 + 0.8, -4.2, -1, W / 2 - 0.8, 4.2, zd(T)), box(-W, -4.2, -1, W, 4.2, 2)]));
      const add = [m], a = p.agA / 2, pr = p.presaT, t = p.denti, zf = zs + p.agF, zr = Math.max(T, zs - Math.max(0.2, s.libero || 0));
      // cornice attorno alla finestra fino al supporto: nasconde lo spazio dietro e porta le linguette
      const est = bordo ? 0 : a + p.agB + 0.95, bx = Math.min(W / 2 - 2, sopra ? p.finW / 2 + 3.5 : Math.max(p.finW / 2 + 3.5, est)), by = Math.min(Hh / 2 - 2, sopra ? Math.max(p.finA / 2 + 3.5, est) : p.finA / 2 + 3.5);
      const byL = !sopra && !bordo ? Math.min(Hh / 2 - 2, Math.max(by, (p.agN - 1) * p.agP / 2 + p.agC / 2 + 1)) : by;
      if (zr > T + 0.01) add.push(ext(rrect(2 * bx, 2 * byL, 2), zd(zr), zd(T) + 0.01));
      // profilo di una linguetta (u, z)
      const profilo = (denti) => {
        if (bordo) {                                                                                // braccio fuori dal dentino, con l'uncino che lo scavalca verso il muro
          const ui = a + 0.2, uo = ui + 1.2, uh = a - pr;
          return [[uo, T - 0.5], [uo, zf + 1.6], [ui, zf + 1.6], [uh, zf + 0.1 + (ui - uh)], [uh, zf + 0.1 + (ui - uh) * 0.999], [ui, zf + 0.1], [ui, T - 0.5]];
        }
        const sp = Math.min(p.agB - 0.35 + pr, 2), v = p.agLato === 'fuori' ? -1 : 1;              // v = verso della linguetta dal dentino
        const u0 = p.agLato === 'fuori' ? a + p.agB + pr : a - pr, uo = u0 + v * sp, tip = zf + 0.8, c = [[uo, T - 0.5], [uo, tip - 0.5], [uo - v * Math.min(0.4, sp / 3), tip]];
        if (denti && t > 0.01) {
          c.push([u0 + v * 0.25, tip]);
          for (const z of [zf + 0.5, zf, zf - 0.5]) c.push([u0, z + 0.18], [u0, z + 0.12], [u0 + v * Math.min(t, sp / 2), z]);
          c.push([u0, zf - 0.9]);
        } else c.push([u0 + v * 0.25, tip], [u0, tip - 0.5]);
        c.push([u0, T - 0.5]);
        return c;
      };
      const cs = centri(p), len = Math.max(1.5, p.agC - 0.4), sottile = p.agB - 0.35 + pr < 0.8 && !bordo;
      if (sottile) notes.push('Con questa luce B la linguetta viene più sottile di 0,8 mm: si spezza. Ricontrolla la misura.');
      cs.forEach((c, i) => {
        // sopra e sotto: dentini solo sulle linguette alle estremità (e al centro da 5 in su), come nella Plana
        const d = !sopra || i === 0 || i === cs.length - 1 || (cs.length > 4 && i === (cs.length - 1) / 2);
        const base = reg(reg(CrossSection.ofPolygons([profilo(d).map(([u, z]) => [u, zd(z)])], 'EvenOdd')).extrude(len));
        const l = reg(reg(base.rotate([90, 0, 0])).translate([0, len / 2, 0]));                    // u lungo x, lunghezza lungo y
        for (const k of [0, 180]) {
          if (sopra) add.push(reg(reg(l.rotate([0, 0, 90 + k])).translate([c, 0, 0])));
          else add.push(reg(reg(l.rotate([0, 0, k])).translate([0, c, 0])));
        }
      });
      m = union(add);
      if (!p.chiusa) m = sub(m, ext(rrect(fw, fh, 0.6), -D, D + 1));
      const linFuori = bordo ? a + 1.4 : p.agLato === 'fuori' ? a + p.agB + pr : a + p.agB;
      if (linFuori > (sopra ? Hh : W) / 2 - 2) notes.push('Le linguette finiscono nel bordo della placca: ricontrolla la misura A.');
      if (!bordo && a - pr < (sopra ? fh : fw) / 2 + 0.3 && !p.chiusa) notes.push('Le linguette arrivano dentro la finestra: ricontrolla la misura A o la finestra.');
      if (p.prova) {
        const x = bordo ? Math.min(W / 2 - 2.05, a + 2.2) : bx, y = bordo ? Math.max(by, (p.agN - 1) * p.agP / 2 + p.agC / 2 + 2) : byL;
        m = reg(m.intersect(box(-x, -y, -D, x, y, D + 1)));
      }
      const fonte = { ufficiale: 'letto dai disegni ufficiali del costruttore', disegno: 'posizioni prese dai disegni del costruttore; profondità F stimata', stima: 'STIMATO: per questa serie non ci sono disegni', mia: 'misure tue' }[s.fonte];
      const dove = { sopra: 'sopra e sotto la finestra', lati: 'a destra e a sinistra della finestra', bordo: 'sul bordo del supporto, a destra e a sinistra' }[p.agDove];
      const std = root.SPPLACCA(p.marca, p.nmod), toccate = Object.keys(std).filter(k => /^ag[ABCPEF]$|^agDove$/.test(k) && std[k] !== p[k]).length;
      const info = [['Placca', `${s.nome}, ${p.nmod} moduli: ${p.prova ? 'solo il pezzo di prova, ' : ''}${dims(m)}`],
        ...(q.sup ? [['Va su', `supporto originale ${q.sup[0]}`]] : []),
        ['Finestra', p.chiusa ? 'chiusa' : `${fmt(fw)} × ${fmt(fh)} mm`],
        ['Aggancio', `${2 * p.agN} linguette ${dove}; ${toccate ? 'con le tue misure' : fonte}`],
        ['Stampa', 'con la faccia davanti sul piatto, niente supporti; strati da 0,16 mm o meno per i dentini'],
        ['Sicurezza', SICURO + 'su impianti a 230 V usa un filamento autoestinguente V0 e stacca la corrente prima di montarla.']];
      // avviso con le lettere ancora stimate, cioè quelle che non sono state cambiate
      const st = (s.fonte === 'stima' ? ['A', 'B', 'C', 'P', 'E', 'F'] : s.fonte === 'disegno' ? ['F'] : []).filter(k => std['ag' + k] === p['ag' + k] && !(k === 'B' && bordo) && !(k === 'P' && p.agN < 2));
      if (st.length) notes.unshift(`Ancora stimate: ${st.join(', ')}. Misurale sul supporto (sezione Aggancio), poi stampa prima il pezzo di prova.`);
      if (s.stimate && ['plD', 'finW', 'finA'].every(k => std[k] === p[k])) notes.push(`${s.stimate}: misure stimate, non trovate nei disegni BTicino. Controllale con il calibro.`);
      if (p.smusso > sm + 0.01) notes.push(`Smusso ridotto a ${fmt(sm)} mm: non può superare lo spessore della faccia.`);
      for (const n of notes) info.push(['Nota', n]);
      return { parts: [{ name: p.prova ? 'Prova agganci' : 'Placca', m: inUso(m), role: 'body', print: aFaccia(m) }, { name: 'esempio', m: inUso(supporto(p, q)), role: 'ghost' }], info, view: [0.5, -1, 0.4] };
    }

    return { placca, coperchioEl, prolungaEl, scatolaEl };
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
