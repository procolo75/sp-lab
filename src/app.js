(function () {
  'use strict';
  // ================= PARAMETRI =================
  const common = [
    { sec: 'Incastri e magneti', id: 'tolleranza', label: 'Gioco per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', help: 'Gioco degli incastri, per lato: fori dei magneti, perni, vaso interno. I cassetti scorrono con 0,15 mm in più. Se i pezzi entrano duri aumentalo di 0,05, se ballano diminuiscilo.' },
    { sec: 'Incastri e magneti', id: 'magneti', label: 'Fori per magneti', type: 'bool', def: false },
    { sec: 'Incastri e magneti', id: 'magDiam', label: 'Diametro magnete', type: 'num', min: 3, max: 10, step: 0.5, def: 6, unit: 'mm', show: p => p.magneti },
    { sec: 'Incastri e magneti', id: 'magAlt', label: 'Altezza magnete', type: 'num', min: 1, max: 5, step: 0.1, def: 2, unit: 'mm', show: p => p.magneti },
    { sec: 'Incastri e magneti', id: 'viti', label: 'Fori per viti M3', type: 'bool', def: false },
  ];
  const grid = (defX, defY, defU, withU = true) => [
    { sec: 'Dimensioni', id: 'gridX', label: 'Larghezza', type: 'int', min: 1, max: 10, def: defX, unit: '× 42 mm' },
    { sec: 'Dimensioni', id: 'gridY', label: 'Profondità', type: 'int', min: 1, max: 10, def: defY, unit: '× 42 mm' },
    ...(withU ? [{ sec: 'Dimensioni', id: 'altU', label: 'Altezza', type: 'int', min: 2, max: 30, def: defU, unit: '× 7 mm' }] : []),
  ];

  // ---- viteria ----
  const SIZES = ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M16', 'M20', 'M24', 'M30'];
  const threadP = (defL) => [
    { sec: 'Misura', id: 'misura', label: 'Filetto metrico', type: 'select', def: 'M8', options: [...SIZES.map(s => [s, s]), ['custom', 'Altro']], help: 'Passo grosso ISO. Con "Altro" scegli diametro e passo.', onSet: (k, v) => headFill(k, v) },
    { sec: 'Misura', id: 'diam', label: 'Diametro', type: 'num', min: 3, max: 60, step: 0.5, def: 8, unit: 'mm', show: p => p.misura === 'custom' },
    { sec: 'Misura', id: 'passo', label: 'Passo', type: 'num', min: 0.35, max: 6, step: 0.05, def: 1.25, unit: 'mm', show: p => p.misura === 'custom', help: 'Distanza tra due creste del filetto.' },
    { sec: 'Misura', id: 'lunghezza', label: 'Lunghezza', type: 'num', min: 4, max: 300, step: 1, def: defL, unit: 'mm', help: 'Misurata sotto la testa, come per le viti vere. Per la svasata comprende la testa.' },
    { sec: 'Misura', id: 'filettata', label: 'Lunghezza filettata', type: 'num', min: 0, max: 300, step: 1, def: 0, unit: 'mm', help: '0 = filettata tutta. Il resto del gambo resta liscio.' },
  ];
  // a "Su misura" acceso (o cambiando testa/filetto) i campi ripartono dalle misure standard
  const headFill = (_, v) => (v.testaSu && G && v.testa !== 'nessuna') ? (({ w, h }) => ({ testaL: +w.toFixed(1), testaH: +h.toFixed(1) }))(G.headStd(v, v.testa)) : null;
  const headP = (opts, def) => [
    { sec: 'Testa', id: 'testa', label: 'Testa', type: 'select', def, options: opts, onSet: headFill },
    { sec: 'Testa', id: 'testaSu', label: 'Misure testa su misura', type: 'bool', def: false, show: p => p.testa !== 'nessuna', onSet: headFill, help: 'Spento = misure standard ISO. Acceso parti da quelle e le cambi.' },
    { sec: 'Testa', id: 'testaL', label: 'Larghezza testa', type: 'num', min: 3, max: 120, step: 0.5, def: 13, unit: 'mm', show: p => p.testaSu && p.testa !== 'nessuna', help: 'Esagonale: misura della chiave. Le altre: diametro.' },
    { sec: 'Testa', id: 'testaH', label: 'Altezza testa', type: 'num', min: 1, max: 60, step: 0.5, def: 5.5, unit: 'mm', show: p => p.testaSu && !['nessuna', 'svasata'].includes(p.testa), },
    { sec: 'Testa', id: 'impronta', label: 'Impronta', type: 'select', def: 'brugola', options: [['brugola', 'Esagono incassato'], ['taglio', 'Taglio'], ['nessuna', 'Nessuna']], show: p => ['cilindrica', 'svasata', 'nessuna'].includes(p.testa) },
  ];
  const HEAD_OPTS = [['esagonale', 'Esagonale'], ['cilindrica', 'Cilindrica'], ['svasata', 'Svasata'], ['zigrinata', 'Zigrinata a mano']];
  const threadTail = (printOpts) => [
    { sec: 'Filetto', id: 'gioco', label: 'Gioco filetto per lato', type: 'num', min: 0, max: 0.8, step: 0.05, def: 0.15, unit: 'mm', help: 'Spazio su ogni fianco tra vite e dado. Se il dado è duro aumentalo di 0,05, se balla riducilo.' },
    { sec: 'Filetto', id: 'sinistro', label: 'Filetto sinistro', type: 'bool', def: false, help: 'Si avvita in senso antiorario.' },
    { sec: 'Stampa', id: 'stampa', label: 'Orientamento vite', type: 'select', def: 'piedi', options: printOpts, help: 'In piedi il filetto viene più preciso. Sdraiata (con un lato piatto) la vite è molto più resistente a trazione e flessione.' },
  ];
  const SCREW_PRINT = [['piedi', 'In piedi'], ['sdraiata', 'Sdraiata']];

  // ---- Natale ----
  const PALETTES = {
    rossoro: { col1: '#b3202a', col2: '#e3b341', col3: '#ffffff', col4: '#1f6b3a' },
    verde: { col1: '#1f6b3a', col2: '#c62828', col3: '#ffffff', col4: '#e3b341' },
    bianco: { col1: '#f4f4f2', col2: '#b8bcc2', col3: '#c62828', col4: '#1f6b3a' },
    blu: { col1: '#1d4e89', col2: '#c9ced6', col3: '#ffffff', col4: '#e3b341' },
    legno: { col1: '#c8a36a', col2: '#7a4a24', col3: '#2b2b2b', col4: '#ffffff' },
    sport: { col1: '#d4e33b', col2: '#1b1b1b', col3: '#ffffff', col4: '#1d4e89' },
  };
  // disegni: Fluent Emoji (libreria) e SVG caricati dall'utente
  const EMOJI = window.SPLAB_EMOJI || [], EMO_BY = Object.fromEntries(EMOJI.map(e => [e.id, e]));
  const isArtId = (k) => k === 'svg' || !!EMO_BY[k];
  // colori di un SVG caricato (null se non ci sono forme), con o senza lo sfondo
  const svgPal = (text, noBg) => { try { const pk = window.SPLAB_SVG.pack(window.SPLAB_SVG.parse(text, { noBg })); return pk && pk.pal; } catch (e) { return null; } };
  // i 4 colori del disegno scelto (per l'abbinamento "Colori del disegno")
  const artPal = (v, key = 'forma') => {
    const k = v[key];
    const pal = k === 'svg' ? (v.svg && v.svg.pal) : EMO_BY[k] && EMO_BY[k].pal;
    if (!pal || !pal.length) return null;
    // sui coperchi e sulle cover un disegno di un solo colore non cambia i colori scelti: va comunque su un colore diverso dal pezzo (vedi artSlots)
    if (key === 'disegno' && pal.length === 1) return {};
    // con più colori vanno sui colori 2–4: il colore 1 resta quello del pezzo (sennò il colore principale del disegno diventa il pezzo e sparisce)
    // i colori del disegno uguali al pezzo (lo sfondo nero di un logo su una cover nera) restano del pezzo: non occupano un filamento
    if (key === 'disegno') { const o2 = {}, S = window.SPLAB_SVG, c1 = v.col1; pal.filter(c => !(c1 && S && S.dist(c, c1) < 8)).slice(0, 3).forEach((c, i) => { o2['col' + (i + 2)] = c; }); return o2; }
    const out = {}; pal.slice(0, 4).forEach((c, i) => { out['col' + (i + 1)] = c; });
    return out;
  };
  // sport = true: c'è anche (ed è il predefinito) l'abbinamento giallo pallina e nero
  const colorsP = (labels, art, sport) => [
    { sec: 'Colori', id: 'tavolozza', label: 'Abbinamenti pronti', type: 'select', def: art ? 'disegno' : sport ? 'sport' : 'rossoro',
      options: [...(art ? [['disegno', 'Colori del disegno']] : []), ...(sport ? [['sport', 'Giallo pallina e nero']] : []), ['rossoro', 'Rosso e oro'], ['verde', 'Verde e rosso'], ['bianco', 'Bianco e argento'], ['blu', 'Blu e argento'], ['legno', 'Legno']],
      onSet: (k, v) => (k === 'disegno' ? artPal(v, art) : PALETTES[k]),
      help: art ? 'Al massimo 4 filamenti: il colore 1 è il pezzo. Ogni colore del disegno va sul filamento più simile; quelli uguali al colore 1 restano del colore del pezzo. "Colori del disegno" riduce i colori originali a 4.'
        : 'Nel 3MF ogni colore è una parte separata dello stesso oggetto: nello slicer dai un filamento a ciascuna.' },
    ...labels.map((l, i) => ({ sec: 'Colori', id: 'col' + (i + 1), label: l, type: 'color', def: PALETTES[sport ? 'sport' : 'rossoro']['col' + (i + 1)] })),
  ];
  // spessori allineati agli strati: multipli di 0,2 e di 0,28 (primo strato a 0,28)
  const LAYER_STOPS = (() => { const v = new Set(); for (const h of [0.2, 0.28]) for (let k = 1; k * h <= 12.01; k++) v.add(+(k * h).toFixed(2)); return [...v].sort((a, b) => a - b); })();
  const layerP = (o) => Object.assign({ type: 'num', stops: LAYER_STOPS.filter(x => x >= o.min - 1e-6 && x <= o.max + 1e-6), step: 0.01, unit: 'mm' }, o);
  // loghi dentro le scritte: {viso} e {visoNatale}; il logo SP è il marchio a parte (markP). L'ugello decide quanto si ingrossano
  // le linee quando il logo è piccolo, e la misura del marchio
  const hasLogo = (p) => !!p.marchio || ['scritta', 'scritta2', 'scritta3', 'scritta4', 'testo1', 'testo2', 'testo3', 'testo4'].some(k => /\{(visonatale|viso)\}/i.test(String(p[k] || '')));
  const nozzleP = (sec, show) => ({ sec, id: 'ugello', label: 'Ugello', type: 'select', def: '0.4', options: [['0.2', '0,2'], ['0.4', '0,4'], ['0.6', '0,6'], ['0.8', '0,8']], unit: 'mm',
    show: p => (!show || show(p)) && (hasLogo(p) || isArtId(p.forma) || (p.figura && p.figura !== 'nessuna')), help: 'Diametro dell\'ugello della stampante. Se il logo è piccolo le sue linee vengono ingrossate fino a questa larghezza, così si stampano.' });
  const FONT_OPTS = [['tondo', 'Tondo'], ['corsivo', 'Corsivo'], ['natalizio', 'Natalizio']];
  // due righe di scritta, ognuna con la sua altezza e la sua posizione (frecce per spostarla, il centro la rimette al centro)
  const linesP = (sec, d1, d2, cap, show, max = 40, help = 'Altezza delle maiuscole (i loghi sono alti 1,35 volte). Se la scritta non ci sta viene ridotta da sola.') => {
    const on = (p) => !show || show(p), has = (k) => (p) => on(p) && String(p[k] || '').trim() !== '';
    return [
      { sec, id: 'scritta', label: 'Riga 1', type: 'text', def: d1, placeholder: 'es. un nome', show, logos: true },
      { sec, id: 'altTesto', label: 'Altezza riga 1', type: 'num', min: 3, max, step: 0.5, def: cap, unit: 'mm', help, show },
      { sec, id: 'pos1', label: 'Posizione riga 1', type: 'pad', def: [0, 0], show: has('scritta') },
      { sec, id: 'scritta2', label: 'Riga 2', type: 'text', def: d2, placeholder: 'facoltativa', show, logos: true },
      { sec, id: 'altTesto2', label: 'Altezza riga 2', type: 'num', min: 3, max, step: 0.5, def: cap, unit: 'mm', show: has('scritta2') },
      { sec, id: 'pos2', label: 'Posizione riga 2', type: 'pad', def: [0, 0], show: has('scritta2') },
    ];
  };
  // righe con la loro rotazione (coperchio del Powerbank): "Rotazione riga N" subito dopo "Posizione riga N"
  const withRot = (list) => list.flatMap(q => (q.id === 'pos1' || q.id === 'pos2') ? [q, { sec: q.sec, id: q.id === 'pos1' ? 'rotTesto' : 'rotTesto2', label: q.id === 'pos1' ? 'Rotazione riga 1' : 'Rotazione riga 2', type: 'int', min: 0, max: 345, step: 15, def: 0, unit: '°', wrap: true, show: q.show,
    help: q.id === 'pos1' ? 'Gira la riga attorno al suo centro, 15° a clic. Le frecce la spostano sempre a destra/sinistra e su/giù del coperchio.' : undefined }] : [q]);
  // una sola riga di scritta (antivibrazione): stili tra rilievo, a filo colorata e incisa
  const oneTextP = (d, cap, styles) => [
    ...linesP('Scritta', d, '', cap, undefined, 20).filter(q => !['scritta2', 'altTesto2', 'pos2'].includes(q.id))
      .map(q => Object.assign({}, q, { label: { scritta: 'Scritta', altTesto: 'Altezza lettere', pos1: 'Posizione' }[q.id] })),
    { sec: 'Scritta', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS },
    nozzleP('Scritta'),
    { sec: 'Scritta', id: 'stileTesto', label: 'Stile', type: 'select', def: styles[0][0], options: styles, show: p => String(p.scritta || '').trim() !== '',
      help: 'A filo: le lettere sono di un altro colore ma non sporgono, non si consumano e non si staccano.' },
    { sec: 'Scritta', id: 'rilievoTesto', label: 'Spessore scritta', type: 'num', min: 0.4, max: 1.2, step: 0.2, def: 0.6, unit: 'mm', show: p => String(p.scritta || '').trim() !== '' || (isArtId(p.forma) && p.coloriDisegno !== false), help: 'In rilievo: quanto sporge. A filo o incisa: quanto è profonda. Vale anche per i colori del disegno.' },
  ];
  // marchio SP: piccolo, alla misura che l'ugello stampa pulita con margine; stesso stile e colore della scritta.
  // corner: pezzi con una faccia piatta, dove si sceglie l'angolo in basso; negli altri sta dietro, in basso
  const markP = (corner, show, extra = []) => {
    const on = (p) => (!show || show(p)) && p.marchio;
    return [
      { sec: 'Logo SP', id: 'marchio', label: 'Aggiungi logo SP', type: 'bool', def: false, show,
        help: `Il marchio SP piccolo ${corner ? 'nell\'angolo in basso' : 'dietro'}, alla misura che l'ugello stampa pulita con margine (linee larghe 3 volte l'ugello: con 0,4 circa 9 × 6 mm), solo su una superficie piatta. Stesso stile e colore della scritta.` },
      ...extra.map(q => Object.assign({ sec: 'Logo SP' }, q, { show: (p) => on(p) && (!q.show || q.show(p)) })),
      { sec: 'Logo SP', id: 'colMarchio', label: 'Colore', type: 'select', def: 'scritta', options: [['scritta', 'Come la scritta'], ['2', '2'], ['3', '3'], ['4', '4']], show: on,
        help: 'Il filamento del logo (vale a filo e in rilievo; inciso o traforato non ha colore). Il colore 1 è il pezzo: lì il logo non si vedrebbe.' },
      ...(corner ? [{ sec: 'Logo SP', id: 'latoMarchio', label: 'Angolo', type: 'select', def: 'dx', options: [['dx', 'In basso a destra'], ['sx', 'In basso a sinistra']], show: on }] : []),
      { sec: 'Logo SP', id: 'posMarchio', label: 'Posizione', type: 'pad', def: [0, 0], show: on,
        text: (v) => { const [x, y] = v.posMarchio || [0, 0], f = (n) => String(+Math.abs(n).toFixed(1)).replace('.', ','), t = [];
          if (Math.abs(x) > 0.01) t.push(`${x > 0 ? 'destra' : 'sinistra'} ${f(x)}`); if (Math.abs(y) > 0.01) t.push(`${y > 0 ? 'su' : 'giù'} ${f(y)}`);
          return t.length ? t.join(' · ') + ' mm' : (corner ? 'nell\'angolo' : 'al suo posto'); } },
    ];
  };
  // colori che il pezzo non ha (fino al 4) ma che servono al logo SP se glieli dai: compaiono solo allora
  const markColorsP = (have) => [3, 4].filter(k => k > have).map(k => ({ sec: 'Colori', id: 'col' + k, label: `Colore ${k} · logo SP`, type: 'color', def: PALETTES.rossoro['col' + k], show: p => p.marchio && p.colMarchio === String(k) }));
  const textP = (d1, d2, font, cap, show) => [
    ...linesP('Scritta', d1, d2, cap, show),
    { sec: 'Scritta', id: 'carattere', label: 'Carattere', type: 'select', def: font, options: FONT_OPTS, show },
    nozzleP('Scritta', show),
    { sec: 'Scritta', id: 'rilievoTesto', label: 'Rilievo scritta', type: 'num', min: 0.4, max: 4, step: 0.2, def: 1.4, unit: 'mm', show: p => (!show || show(p)) && (p.stile === undefined || p.stile === 'rilievo') && p.stileTesto !== 'traforata' },
  ];
  // pallina: fino a quattro scritte, ognuna con testo, lato, altezza e dimensione
  const ballTextP = (defs) => defs.flatMap(([txt, lato, quota, cap], k) => {
    const i = k + 1, sec = `Scritta ${i}`, has = (p) => String(p[i === 1 ? 'scritta' : 'scritta' + i] || '').trim() !== '';
    return [
      { sec, id: i === 1 ? 'scritta' : 'scritta' + i, label: 'Testo', type: 'text', def: txt, placeholder: i === 1 ? 'es. un nome' : 'facoltativa', logos: true },
      { sec, id: 'lato' + i, label: 'Lato', type: 'int', min: 0, max: 345, step: 15, def: lato, unit: '°', show: has, wrap: true, help: i === 1 ? '0° davanti, 90° a destra, 180° dietro, 270° a sinistra.' : undefined },
      { sec, id: 'quota' + i, label: 'Altezza', type: 'int', min: -85, max: 85, step: 5, def: quota, unit: '%', show: has, help: i === 1 ? '0 = a metà pallina, valori positivi verso l\'alto, negativi verso il basso.' : undefined },
      { sec, id: i === 1 ? 'altTesto' : 'altTesto' + i, label: 'Altezza lettere', type: 'num', min: 3, max: 40, step: 0.5, def: cap, unit: 'mm', show: has },
      // sulla sfera le frecce girano la scritta (15° a clic) e la alzano o abbassano (5% a clic); il centro la porta a metà altezza
      { sec, id: 'pos' + i, label: 'Posizione', type: 'pad', def: [0, 0], show: has,
        move: (v, dx, dy) => ({ ['lato' + i]: (((Math.round(v['lato' + i] / 15) + dx) * 15) % 360 + 360) % 360, ['quota' + i]: Math.max(-85, Math.min(85, Math.round(v['quota' + i] / 5) * 5 + 5 * dy)) }),
        center: () => ({ ['quota' + i]: 0 }), text: (v) => `lato ${v['lato' + i]}° · altezza ${v['quota' + i]}%` },
    ];
  });
  // motivi delle decorazioni piatte, divisi per gruppo nel menu
  const SHAPE_OPTS = [
    ['nome', 'Solo il nome', 'Con il nome'], ['medaglione', 'Medaglione', 'Con il nome'], ['targhetta', 'Targhetta', 'Con il nome'],
    ...EMOJI.map(e => [e.id, e.it, e.g]),
    ['stella', 'Stella a punte', 'Forme'], ['cuore', 'Cuore semplice', 'Forme'],
    ['svg', 'Il tuo SVG (caricalo qui sopra)', 'Il tuo disegno'],
  ];
  // forme degli antivibrazione: geometriche, i disegni (prima quelli sportivi) e il tuo SVG
  const DAMP_OPTS = [
    ...[['tondo', 'Tondo'], ['ovale', 'Ovale'], ['esagono', 'Esagono'], ['ottagono', 'Ottagono'], ['quadrato', 'Quadrato'], ['scudo', 'Scudo'],
      ['goccia', 'Goccia'], ['stella', 'Stella'], ['cuore', 'Cuore'], ['fiore', 'Fiore']].map(([k, l]) => [k, l, 'Forme']),
    ...EMOJI.filter(e => e.g === 'Sport').map(e => [e.id, e.it, e.g]),
    ...EMOJI.filter(e => e.g !== 'Sport').map(e => [e.id, e.it, e.g]),
    ['svg', 'Il tuo SVG (caricalo qui sopra)', 'Il tuo disegno'],
  ];
  const dampShapeP = (label, show) => [
    { sec: 'Modello', id: 'svg', label: 'Il tuo disegno', type: 'svg', palKey: 'forma', use: { forma: 'svg' }, unuse: { forma: 'tondo' }, using: p => p.forma === 'svg', show },
    { sec: 'Modello', id: 'forma', label, type: 'select', menu: true, def: 'tondo', options: DAMP_OPTS, show,
      help: 'Forme semplici, i disegni Fluent Emoji (licenza MIT) o il tuo SVG: la sagoma del disegno diventa la forma. Se la forma non copre bene le corde viene allargata.' },
    { sec: 'Modello', id: 'coloriDisegno', label: 'Colori del disegno sulla faccia', type: 'bool', def: true, show: p => (!show || show(p)) && isArtId(p.forma),
      help: 'I colori del disegno a filo sulla faccia, sui filamenti 2–4 più simili. Spento resta solo la sagoma.' },
  ];
  // colori degli antivibrazione: il 3 e il 4 servono solo ai colori del disegno
  const dampColorsP = (show) => colorsP(['Colore 1 · antivibrazione', 'Colore 2 · scritta', 'Colore 3 · disegno', 'Colore 4 · disegno'], false, true)
    .map(q => (q.id === 'col3' || q.id === 'col4' ? Object.assign(q, { show: p => (show(p) && isArtId(p.forma) && p.coloriDisegno !== false) || (p.marchio && p.colMarchio === q.id.slice(3)) }) : q));
  // disegni della palla piatta
  const PALLA_OPTS = [
    ['fiocchi', 'Fiocchi di neve', 'Sfondi'], ['stelle', 'Stelle', 'Sfondi'], ['cuori', 'Cuori', 'Sfondi'], ['pois', 'Pois', 'Sfondi'],
    ['righe', 'Righe a bastoncino', 'Sfondi'], ['spicchi', 'Spicchi', 'Sfondi'], ['onde', 'Onde', 'Sfondi'], ['zigzag', 'Zig-zag', 'Sfondi'], ['nordico', 'Maglione nordico', 'Sfondi'],
    ['ghirlanda', 'Ghirlanda sul bordo', 'Natura'],
    ['cielo', 'Cielo stellato con luna', 'Scene'], ['bosco', 'Bosco innevato', 'Scene'], ['paese', 'Paesino con casette', 'Scene'], ['slitta', 'Luna con la slitta', 'Scene'], ['regali', 'Regali', 'Scene'],
    ['nessuno', 'Nessuno sfondo', 'Nessuno'],
  ];
  // figura grande sopra il nome nella palla piatta: i disegni Fluent e il proprio SVG
  const FIG_OPTS = [['nessuna', 'Nessuna figura', 'Nessuna'], ...EMOJI.map(e => [e.id, e.it, e.g]), ['svg', 'Il tuo SVG (caricalo qui sopra)', 'Il tuo disegno']];
  // stile e spessore di un gruppo di disegni (sfondo, figura…)
  const STYLE_OPTS = [['uguale', 'Come la scritta'], ['rilievo', 'In rilievo'], ['filo', 'A filo'], ['inciso', 'Inciso'], ['traforata', 'Traforato']];
  const decoStyleP = (sec, idS, idH, show) => [
    { sec, id: idS, label: 'Stile', type: 'select', def: 'uguale', options: STYLE_OPTS, show,
      help: 'Inciso: scavato nella superficie. Traforato: buchi passanti, con una cornice lungo il bordo e ponticelli dove servono.' },
    layerP({ sec, id: idH, label: 'Spessore', min: 0.2, max: 8, def: 0.8, show,
      help: 'In rilievo: quanto sporge. A filo e inciso: quanto entra nel pezzo (a filo, se è pari allo spessore della palla, passa da parte a parte).' }),
  ];
  const shapeP = (sec, defH) => [
    { sec, id: 'svg', label: 'Il tuo disegno', type: 'svg', palKey: 'forma', use: { forma: 'svg' }, unuse: { forma: 'christmas-tree' }, using: p => p.forma === 'svg' },
    { sec, id: 'forma', label: 'Motivo', type: 'select', menu: true, def: 'christmas-tree', options: SHAPE_OPTS, onSet: (k, v) => (v.tavolozza === 'disegno' && v.col1 !== undefined ? artPal(Object.assign({}, v, { forma: k })) : null),
      help: 'Disegni Fluent Emoji di Microsoft (licenza MIT). Con "Solo il nome" la decorazione è la scritta stessa. Il tuo disegno SVG si carica nel riquadro qui sopra.' },
    { sec, id: 'punte', label: 'Punte', type: 'int', min: 4, max: 12, def: 5, show: p => p.forma === 'stella' },
    { sec, id: 'altezza', label: 'Altezza', type: 'num', min: 25, max: 250, step: 1, def: defH, unit: 'mm', show: p => p.forma !== 'nome' },
    { sec, id: 'contorno', label: 'Contorno', type: 'num', min: 0, max: 8, step: 0.2, def: 1.6, unit: 'mm', show: p => isArtId(p.forma),
      help: 'Margine attorno alla sagoma del disegno: tiene unite le parti vicine e rende il bordo più robusto.' },
  ];
  // pallina a spirale: un lato per ogni scritta o simbolo
  const SPIR_SYM = [['stella', 'Stella'], ['cuore', 'Cuore'], ['fiocco', 'Fiocco di neve'], ['albero', 'Albero'], ['campana', 'Campana'], ['luna', 'Luna'],
    ['pupazzo', 'Pupazzo di neve'], ['regalo', 'Regalo'], ['cometa', 'Stella cometa'], ['candela', 'Candela'], ['renna', 'Renna']];
  const spirSideP = (defs) => defs.flatMap(([sec, kind, txt, sym], k) => {
    const i = k + 1, on = (p) => p.fascia !== 'nessuna';
    return [
      { sec, id: 'lato' + i, label: 'Cosa mettere', type: 'select', def: kind, options: [['nessuno', 'Niente'], ['scritta', 'Scritta'], ['simbolo', 'Simbolo']], show: on },
      { sec, id: 'testo' + i, label: 'Testo', type: 'text', def: txt, placeholder: 'es. un nome', logos: true, show: p => on(p) && p['lato' + i] === 'scritta' },
      { sec, id: i === 1 ? 'altTesto' : 'altTesto' + i, label: 'Altezza lettere', type: 'num', min: 4, max: 30, step: 0.5, def: 10, unit: 'mm', show: p => on(p) && p['lato' + i] === 'scritta',
        help: i === 1 ? 'Se non ci stanno nella fascia vengono ridotte da sole.' : undefined },
      { sec, id: 'pos' + i, label: 'Posizione', type: 'pad', def: [0, 0], show: p => on(p) && p['lato' + i] === 'scritta', help: i === 1 ? 'In su e in giù solo finché resta nella fascia liscia.' : undefined },
      { sec, id: 'simbolo' + i, label: 'Simbolo', type: 'select', def: sym, options: SPIR_SYM, show: p => on(p) && p['lato' + i] === 'simbolo' },
    ];
  });
  // cover: i telefoni del database (src/telefoni.js), raggruppati per serie, più le misure scritte a mano
  const PHONES = window.SP_TELEFONI || [];
  const serie = (t) => (/Air/.test(t.nome) ? '17' : (t.nome.match(/iPhone (\d+)/) || [0, ''])[1]);
  const gruppo = (t) => (t.marca ? t.marca : serie(t) === '17' ? 'iPhone 17 e Air' : 'iPhone ' + serie(t));
  const PHONE_OPTS = [...PHONES.map(t => [t.id, t.nome, gruppo(t)]), ['misure', 'Misure mie', 'Altro']];
  const mine = (p) => p.modello === 'misure';
  // telefoni con una cover già fatta (src/gusci.js): pareti, bordo, fotocamera e aperture vengono dal file, non si scelgono
  const gus = (p) => !mine(p) && !!(window.SP_GUSCI || {})[p.modello];
  const calc = (p) => !gus(p);
  const lensCap = (p) => (gus(p) ? p.protezioneG !== 'nessuna' : p.protezione === 'cornice');
  const PHONE_FIELDS = [
    { id: 'larghezza', label: 'Larghezza', min: 40, max: 120, def: 71.63 },
    { id: 'altezza', label: 'Altezza', min: 90, max: 220, def: 147.64 },
    { id: 'spessore', label: 'Spessore', min: 4, max: 15, def: 7.81 },
    { id: 'raggioAngoli', label: 'Raggio angoli', min: 1, max: 30, def: 12.85, help: 'Gli angoli del telefono visto di fronte.' },
    { id: 'raggioBordo', label: 'Raggio bordo', min: 0.2, max: 6, def: 1.22, help: 'Quanto è arrotondato il bordo tra fianco e schermo.' },
    { id: 'tastiSx', label: 'Tasti a sinistra', type: 'text', def: '34.08/6.9, 48.23/11.2, 62.43/11.2', placeholder: 'centro/lunghezza, …', unit: undefined, help: 'Guardando lo schermo: distanza del centro di ogni tasto dalla cima e sua lunghezza, separati da virgole.' },
    { id: 'tastiDx', label: 'Tasti a destra', type: 'text', def: '55.33/17.7, 96.23/17.1', placeholder: 'centro/lunghezza, …', unit: undefined },
    { id: 'tastiA', label: 'Altezza tasti', min: 1, max: 6, def: 2.66 },
    { id: 'camX', label: 'Fotocamera: dal bordo', min: 0, max: 80, def: 1.09, help: 'Guardando il retro, con la fotocamera in alto a sinistra: distanza dal bordo sinistro.' },
    { id: 'camY', label: 'Fotocamera: dalla cima', min: 0, max: 80, def: 1.25 },
    { id: 'camL', label: 'Fotocamera: larghezza', min: 5, max: 90, def: 32.06 },
    { id: 'camA', label: 'Fotocamera: altezza', min: 5, max: 90, def: 42.47 },
    { id: 'camR', label: 'Fotocamera: raggio', min: 0, max: 30, def: 12.53 },
    { id: 'camH', label: 'Sporgenza del rialzo', min: 0, max: 6, def: 1.85 },
    { id: 'camV', label: 'Sporgenza delle lenti', min: 0, max: 8, def: 3.48, help: 'Dal retro del telefono al vetro delle lenti.' },
    { id: 'camTutto', label: 'Rialzo largo quanto il telefono', type: 'bool', def: false, unit: undefined },
    { id: 'camFine', label: 'Fine del rialzo dalla cima', min: 10, max: 90, def: 48, show: p => mine(p) && p.camTutto },
    { id: 'usbL', label: 'Connettore: larghezza', min: 5, max: 25, def: 12.45 },
    { id: 'usbA', label: 'Connettore: altezza', min: 2, max: 12, def: 6.6 },
    { id: 'fondoL', label: 'Fori sul fondo: larghezza', min: 10, max: 90, def: 43.15, help: 'Apertura per altoparlanti e microfoni, centrata.' },
  ];
  // misure del modello scelto nei campi "Misure mie": così si parte da un telefono vero
  const r2 = (v) => Math.round(v * 100) / 100;
  function phoneFields(id) {
    const t = PHONES.find(q => q.id === id);
    if (!t) return null;
    // raggio del cerchio che taglia l'angolo come la curva del disegno (alla diagonale)
    let dg = t.a[0][1] * 0.29;
    for (let i = 0; i < t.a.length - 1; i++) { const [x0, y0] = t.a[i], [x1, y1] = t.a[i + 1]; if (x0 <= y0 && x1 >= y1) { const k = (y0 - x0) / ((y0 - x0) - (y1 - x1)); dg = x0 + k * (x1 - x0); break; } }
    const pf = t.pf[t.pf.length - 1], c = t.cam;
    let r = c.tutto ? c.f : c.r;
    if (c.fori) for (const [x, y, d] of c.fori) r = [Math.min(r[0], x - d / 2), Math.min(r[1], y - d / 2), Math.max(r[2], x + d / 2), Math.max(r[3], y + d / 2), r[4]];
    const half = t.W / 2, sp = t.sp || [half - 20, half + 20];
    return { larghezza: t.W, altezza: t.L, spessore: t.T, raggioAngoli: r2(dg / (1 - Math.SQRT1_2)), raggioBordo: r2(pf[1] + 3 * Math.max(0, t.T / 2 - pf[0])),
      tastiSx: t.sx.map(([cc, l]) => `${cc}/${r2(l)}`).join(', '), tastiDx: t.dx.map(([cc, l]) => `${cc}/${r2(l)}`).join(', '), tastiA: t.w,
      camX: r2(r[0]), camY: r2(r[1]), camL: r2(r[2] - r[0]), camA: r2(r[3] - r[1]), camR: r[4], camH: c.h, camV: c.v, camTutto: !!c.tutto, camFine: c.tutto ? c.r[3] : 48,
      usbL: t.usb[1], usbA: t.usb[2], fondoL: r2(2 * Math.max(Math.abs(sp[0] - half), Math.abs(sp[1] - half)) + 2) };
  }

  // processori e moduli (misure in dati/schede-misure.js)
  const SCHEDE_DB = (window.SCHEDE_MISURE && window.SCHEDE_MISURE.SCHEDE) || {};
  // tubi e guarnizioni: tabelle in raccordi.js (TUBI_DATI)
  const TUBI = window.TUBI_DATI || { IN: 25.4, AS568: {}, BSP: {} };
  const mm2 = (v) => (Math.round(v * 100) / 100).toString().replace('.', ',');
  const tubiAs568 = () => Object.entries(TUBI.AS568).sort((x, y) => +x[0] - +y[0]).map(([k, [id, cs]]) => [k, `${k} · ${mm2(id * TUBI.IN)} × ${mm2(cs * TUBI.IN)} mm`]);
  const tubiBsp = () => Object.entries(TUBI.BSP).map(([k, b]) => [k, `${b[4]} · Ø ${mm2(b[0])} mm, ${b[1]} filetti/pollice`]);
  const racUscite = (p) => (p.forma === 'tappo' ? ['A'] : p.forma === 't' || p.forma === 'y' ? ['A', 'B', 'C'] : ['A', 'B']);   // uscite attive del raccordo
  const TUBI_GOMMA = [['4', '4 mm · silicone 4/6, aria dell\'acquario'], ['6', '6 mm · silicone 6/8'], ['8', '8 mm · silicone 8/12'], ['10', '10 mm · silicone 10/14'], ['12', '12 mm · silicone 12/16, pompe da fontana'],
    ['13', '13 mm · tubo da giardino 1/2"'], ['15', '15 mm · tubo da giardino 5/8"'], ['16', '16 mm · silicone 16/22'], ['19', '19 mm · tubo da giardino 3/4", silicone 19/25'], ['25', '25 mm · tubo 1"'], ['mio', 'Misura mia']];
  const schedeOpts = (ruolo) => Object.entries(SCHEDE_DB).filter(([, v]) => v.ruolo === ruolo).map(([k, v]) => [k, `${v.nome} · ${String(v.L).replace('.', ',')} × ${String(v.W).replace('.', ',')} mm`]);
  // pezzi lungo il muro in cui si divide la mensola: stessa regola di mensole.js (piatto meno 10 mm, in piedi meno 4)
  const mensolaPezzi = (v) => { const bed = +v.piatto, piedi = v.tipo !== 'piatta' && v.forma === 'dritta' && v.stampa === 'piedi'; return Math.max(1, Math.ceil(+v.lunghezza / (piedi ? bed - 4 : bed - 10))); };
  // disegno quotato dell'aggancio delle placche (elettrico.js): il supporto visto da davanti e in sezione, con le stesse lettere dei campi
  function figAggancio(v) {
    const n = (x) => String(+(+x).toFixed(2)).replace('.', ','), d = v.agDove, bordo = d === 'bordo';
    const L = (x1, y1, x2, y2, c = 'q') => `<path class="${c}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
    const Q = (x1, y1, x2, y2) => `<path class="q" marker-start="url(#fa)" marker-end="url(#fa)" d="M${x1} ${y1}L${x2} ${y2}"/>`;
    const T = (x, y, k, val, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}"><tspan class="k">${k}</tspan> ${n(val)}</text>`;
    const R = (x, y, w, h, c, r = 0) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
    const S = (x, y, s, a = 'middle') => `<text class="t" x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
    let s = S(4, 12, 'Il supporto, da davanti', 'start') + R(52, 34, 180, 108, 'sup', 14) + R(92, 58, 100, 60, 'vuoto', 1);
    if (d === 'sopra') {
      for (const x of [109, 142, 175]) s += R(x - 9, 47, 18, 6, 'fer', 1) + R(x - 9, 123, 18, 6, 'fer', 1);
      s += L(100, 53, 24, 53) + L(100, 123, 24, 123) + Q(30, 53, 30, 123) + T(26, 138, 'A', v.agA)
        + L(133, 47, 133, 24) + L(151, 47, 151, 24) + Q(133, 28, 151, 28) + T(156, 27, 'C', v.agC, 'start');
      if (v.agN > 1) s += L(109, 129, 109, 154) + L(142, 129, 142, 154) + Q(109, 150, 142, 150) + T(125, 166, 'P', v.agP);
    } else if (d === 'lati') {
      for (const y of [70, 106]) s += R(80, y - 9, 6, 18, 'fer', 1) + R(198, y - 9, 6, 18, 'fer', 1);
      s += L(86, 115, 86, 156) + L(198, 115, 198, 156) + Q(86, 152, 198, 152) + T(142, 167, 'A', v.agA)
        + L(204, 61, 248, 61) + L(204, 79, 248, 79) + Q(244, 61, 244, 79) + T(249, 74, 'C', v.agC, 'start');
      if (v.agN > 1) s += L(80, 70, 30, 70) + L(80, 106, 30, 106) + Q(36, 70, 36, 106) + T(26, 121, 'P', v.agP);
    } else {
      for (const y of [70, 106]) s += R(46, y - 8, 7, 16, 'fer', 1) + R(231, y - 8, 7, 16, 'fer', 1);
      s += L(46, 114, 46, 156) + L(238, 114, 238, 156) + Q(46, 152, 238, 152) + T(142, 167, 'A', v.agA)
        + L(238, 62, 262, 62) + L(238, 78, 262, 78) + Q(258, 62, 258, 78) + T(262, 54, 'C', v.agC);
      if (v.agN > 1) s += L(46, 70, 20, 70) + L(46, 106, 20, 106) + Q(25, 70, 25, 106) + T(23, 124, 'P', v.agP);
    }
    // sezione: muro in basso, il supporto sporge verso l'alto; la linguetta della placca (tratteggiata) scende
    const fuori = v.agLato === 'fuori';
    s += S(4, 190, bordo ? 'Taglio sul bordo del supporto' : 'Taglio su una feritoia', 'start') + R(20, 288, 260, 14, 'muro') + S(276, 299, 'muro', 'end');
    if (bordo) {
      s += '<path class="sup" d="M20 218H150V252L164 258V264H150V288H20Z"/><path class="lin" d="M168 200H180V282H168L160 272L168 266Z"/>'
        + S(186, 214, 'linguetta', 'start') + S(186, 226, 'della placca', 'start')
        + Q(40, 218, 40, 288) + T(46, 257, 'E', v.agE, 'start') + L(164, 264, 142, 264, 'q') + L(120, 264, 150, 264) + Q(126, 218, 126, 264) + T(121, 245, 'F', v.agF, 'end')
        + S(20, 212, 'verso la finestra', 'start');
    } else {
      const dn = fuori ? 'M178 288V218H280V288Z' : 'M178 288V218H280V288Z';
      s += `<path class="sup" d="M20 288V218H${fuori ? '130V288' : '118V252L130 258V266H118V288'}Z"/><path class="sup" d="${fuori ? 'M190 288V266H178V258L190 252V218H280V288Z' : dn}"/>`
        + `<path class="lin" d="M${fuori ? '152 200H172V282H152Z' : '136 200H156V282H136Z'}"/>` + S(fuori ? 178 : 162, 206, 'linguetta della placca', 'start')
        + Q(40, 218, 40, 288) + T(46, 257, 'E', v.agE, 'start')
        + (fuori ? L(190, 262, 226, 262) + Q(222, 218, 222, 262) + T(227, 244, 'F', v.agF, 'start') : L(130, 262, 92, 262) + Q(98, 218, 98, 262) + T(93, 244, 'F', v.agF, 'end'))
        + L(130, 262, 130, 318) + L(178, 262, 178, 318) + Q(130, 313, 178, 313) + T(184, 318, 'B', v.agB, 'start')
        + S(20, 212, 'verso la finestra', 'start') + (fuori ? S(196, 281, 'dentino', 'start') : S(125, 317, 'dentino', 'end'));
    }
    return `<svg class="figag" viewBox="0 0 296 324" role="img" aria-label="Cosa misurare sul supporto: ${bordo ? 'A, C, P, E, F' : 'A, B, C, P, E, F'}"><defs><marker id="fa" viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="fr" d="M0 .8L8 4L0 7.2Z"/></marker></defs>${s}</svg><p class="help">Misura il <b>supporto</b> fissato al muro, non la placca, con un calibro e la corrente staccata. In arancio dove si aggancia, tratteggiata la linguetta stampata. Il disegno non è in scala.</p>`;
  }
  const SCATOLE_EL = ['502', '503', '504', '506E', '506L'].map(k => [k, SPSCATOLE[k].nome]);   // scatole elettriche (elettrico.js)
  const MODES = {
    bin: {
      label: 'Contenitore',
      params: [
        ...grid(2, 1, 6),
        { sec: 'Dimensioni', id: 'bordo', label: 'Bordo impilabile', type: 'bool', def: true, help: 'Permette di impilare un contenitore sopra l\'altro.' },
        { sec: 'Struttura', id: 'pareti', label: 'Spessore pareti', type: 'num', min: 0.4, max: 2.4, step: 0.4, def: 1.2, unit: 'mm', help: 'Meglio un multiplo dell\'ugello (0,4 → 0,8 · 1,2 · 1,6).' },
        { sec: 'Struttura', id: 'fondo', label: 'Spessore fondo', type: 'num', min: 0.6, max: 5, step: 0.2, def: 1.2, unit: 'mm' },
        { sec: 'Divisori', id: 'divX', label: 'Vani in larghezza', type: 'int', min: 1, max: 12, def: 2 },
        { sec: 'Divisori', id: 'divY', label: 'Vani in profondità', type: 'int', min: 1, max: 12, def: 1 },
        { sec: 'Divisori', id: 'spDiv', label: 'Spessore divisori', type: 'num', min: 0.4, max: 3, step: 0.4, def: 1.2, unit: 'mm' },
        { sec: 'Divisori', id: 'scoop', label: 'Raccordo frontale', type: 'bool', def: true, help: 'Fondo curvo sul davanti per prendere facilmente i pezzi piccoli.' },
        { sec: 'Divisori', id: 'scoopR', label: 'Raggio raccordo', type: 'num', min: 2, max: 25, step: 1, def: 8, unit: 'mm', show: p => p.scoop },
        { sec: 'Divisori', id: 'etichetta', label: 'Ripiano etichetta', type: 'bool', def: true },
        { sec: 'Divisori', id: 'etiProf', label: 'Profondità etichetta', type: 'num', min: 6, max: 20, step: 1, def: 12, unit: 'mm', show: p => p.etichetta },
        ...common,
      ],
    },
    cab: {
      label: 'Cassettiera',
      params: [
        ...grid(2, 3, 8),
        { sec: 'Dimensioni', id: 'bordo', label: 'Bordo impilabile', type: 'bool', def: true, help: 'Sopra la cassettiera puoi impilare contenitori o un\'altra cassettiera.' },
        { sec: 'Cassetti', id: 'righe', label: 'Cassetti in altezza', type: 'int', min: 1, max: 12, def: 3 },
        { sec: 'Cassetti', id: 'colonne', label: 'Cassetti in larghezza', type: 'int', min: 1, max: 8, def: 1 },
        { sec: 'Cassetti', id: 'maniglia', label: 'Maniglia', type: 'select', def: 'tacca', options: [['tacca', 'Tacca'], ['aletta', 'Aletta'], ['pomello', 'Pomello'], ['nessuna', 'Nessuna']] },
        { sec: 'Cassetti', id: 'cDivX', label: 'Vani in larghezza', type: 'int', min: 1, max: 12, def: 1 },
        { sec: 'Cassetti', id: 'cDivY', label: 'Vani in profondità', type: 'int', min: 1, max: 12, def: 2 },
        { sec: 'Cassetti', id: 'spDiv', label: 'Spessore divisori', type: 'num', min: 0.4, max: 3, step: 0.4, def: 0.8, unit: 'mm' },
        { sec: 'Cassetti', id: 'cPareti', label: 'Pareti cassetto', type: 'num', min: 0.8, max: 2.4, step: 0.4, def: 1.2, unit: 'mm' },
        { sec: 'Cassetti', id: 'cFondo', label: 'Fondo cassetto', type: 'num', min: 0.6, max: 3, step: 0.2, def: 1, unit: 'mm' },
        { sec: 'Struttura', id: 'pareti', label: 'Pareti mobile', type: 'num', min: 0.8, max: 4, step: 0.4, def: 1.6, unit: 'mm' },
        { sec: 'Struttura', id: 'spRipiani', label: 'Spessore ripiani', type: 'num', min: 0.8, max: 4, step: 0.4, def: 1.6, unit: 'mm' },
        { sec: 'Struttura', id: 'fondo', label: 'Spessore fondo', type: 'num', min: 0.6, max: 5, step: 0.2, def: 1.2, unit: 'mm' },
        { sec: 'Struttura', id: 'cielo', label: 'Spessore cielo', type: 'num', min: 0.8, max: 5, step: 0.2, def: 1.6, unit: 'mm' },
        ...common,
      ],
    },
    lego: {
      label: 'Cassetti modulari',
      params: [
        { sec: 'Dimensioni', id: 'unita', label: 'Unità della griglia', type: 'num', min: 30, max: 70, step: 1, def: 50, unit: 'mm', help: 'Il passo dei mattoncini (un bottoncino per unità): tutti i moduli da incastrare fra loro devono avere la stessa unità.' },
        { sec: 'Dimensioni', id: 'larghezza', label: 'Larghezza', type: 'int', min: 1, max: 6, def: 4, unit: 'unità' },
        { sec: 'Dimensioni', id: 'profondita', label: 'Profondità', type: 'int', min: 1, max: 6, def: 2, unit: 'unità' },
        { sec: 'Dimensioni', id: 'altezza', label: 'Altezza', type: 'num', min: 40, max: 150, step: 1, def: 60, unit: 'mm', help: 'Vaschetta con il coperchio, senza i bottoncini. Il cassetto è più basso di fondo e coperchio (circa 5 mm con i valori iniziali): in cima i fianchi sono smussati e salgono sotto il battente.' },
        { sec: 'Bottoncini', id: 'diamBott', label: 'Diametro bottoncini', type: 'num', min: 12, max: 50, step: 0.5, def: 30, unit: 'mm', help: 'Stampati sul coperchio. Entrano nei fori del fondo del modulo di sopra.' },
        { sec: 'Bottoncini', id: 'altBott', label: 'Altezza bottoncini', type: 'num', min: 1.2, max: 4, step: 0.2, def: 2, unit: 'mm', help: 'Il fondo della vaschetta deve essere spesso almeno 0,4 mm in più, così i bottoncini del modulo sotto entrano nei fori senza toccare il cassetto: se lo alzi, il fondo cresce da solo quando serve.' },
        { sec: 'Bottoncini', id: 'giocoIncastro', label: 'Gioco dell\'incastro per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', help: 'Quanto i fori del fondo sono più larghi dei bottoncini, per lato; i bottoncini non cambiano. Se balla diminuiscilo, se entra duro aumentalo.' },
        { sec: 'Cassetto', id: 'maniglia', label: 'Maniglia', type: 'select', def: 'tacca', options: [['tacca', 'Tacca per le dita'], ['nessuna', 'Nessuna']] },
        { sec: 'Cassetto', id: 'taccaProf', label: 'Profondità tacca', type: 'num', min: 5, max: 40, step: 1, def: 10, unit: 'mm', show: p => p.maniglia === 'tacca', help: 'Quanto scende dal bordo del frontale.' },
        { sec: 'Cassetto', id: 'guide', label: 'Guide', type: 'select', def: 'no', options: [['no', 'Senza guide'], ['si', 'Guide sui fianchi']], help: 'Senza guide il cassetto scorre sul pavimento: meno plastica. Con le guide non si inclina quando lo tiri fuori, ma i fianchi sono più spessi.' },
        { sec: 'Cassetto', id: 'cPareti', label: 'Pareti cassetto', type: 'num', min: 1.2, max: 4, step: 0.2, def: 1.4, unit: 'mm', help: 'Con le guide i fianchi del cassetto diventano più spessi, perché dentro hanno la scanalatura dove scorre la guida (circa 1,35 mm in più).' },
        { sec: 'Cassetto', id: 'cFondo', label: 'Fondo cassetto', type: 'num', min: 1.2, max: 4, step: 0.2, def: 1.4, unit: 'mm' },
        { sec: 'Cassetto', id: 'raccordo', label: 'Raccordo interno', type: 'num', min: 1, max: 15, step: 0.5, def: 5, unit: 'mm', help: 'Angoli interni arrotondati: le cose si prendono meglio.' },
        { sec: 'Cassetto', id: 'giocoCassetto', label: 'Gioco nel vano per lato', type: 'num', min: 0.3, max: 1.5, step: 0.05, def: 0.75, unit: 'mm', help: 'Spazio fra cassetto e modulo, per lato.' },
        { sec: 'Separatori', id: 'separatori', label: 'Separatori', type: 'select', def: 'estraibili', options: [['estraibili', 'Estraibili'], ['fissi', 'Fissi nel cassetto'], ['nessuno', 'Nessuno']], help: 'Gli estraibili sono lamine stampate in piano che scorrono nelle scanalature del cassetto: li sposti quando vuoi.' },
        { sec: 'Separatori', id: 'sepTrasv', label: 'Trasversali', type: 'int', min: 0, max: 10, def: 1, help: 'Paralleli al frontale.', show: p => p.separatori !== 'nessuno' },
        { sec: 'Separatori', id: 'sepLong', label: 'Longitudinali', type: 'int', min: 0, max: 10, def: 2, help: 'Dal frontale al fondo.', show: p => p.separatori !== 'nessuno' },
        { sec: 'Separatori', id: 'spDiv', label: 'Spessore', type: 'num', min: 0.8, max: 2.4, step: 0.4, def: 1.2, unit: 'mm', show: p => p.separatori !== 'nessuno' },
        { sec: 'Separatori', id: 'passo', label: 'Passo scanalature', type: 'num', min: 10, max: 60, step: 1, def: 20, unit: 'mm', show: p => p.separatori === 'estraibili', help: 'Ogni quanti millimetri c\'è una scanalatura dove infilare un separatore.' },
        { sec: 'Struttura', id: 'fondoVasc', label: 'Fondo vaschetta', type: 'num', min: 1.6, max: 8, step: 0.2, def: 2.4, unit: 'mm', help: 'Minimo: altezza dei bottoncini + 0,4 mm. I fori del fondo sono passanti e il bottoncino del modulo sotto ci entra dentro: se il fondo fosse più sottile sporgerebbe nel vano e il cassetto ci sbatterebbe. Gli 0,4 in più lo tengono appena sotto il pavimento. Se metti meno, viene portato al minimo.' },
        { sec: 'Struttura', id: 'pareti', label: 'Pareti modulo', type: 'num', min: 1.2, max: 4, step: 0.2, def: 1.4, unit: 'mm', help: 'Fianchi e schiena della vaschetta. 1,4 mm sono circa tre passate con l\'ugello da 0,4.' },
        { sec: 'Coperchio', id: 'fissaggio', label: 'Fissaggio', type: 'select', def: 'scatto', options: [['scatto', 'A scatto'], ['colla', 'Colla']], help: 'A scatto: un dentino sulle pareti si aggancia sul bordo smussato del coperchio; si toglie facendo leva. Colla: il coperchio poggia sul battente e si incolla.' },
        { sec: 'Coperchio', id: 'cielo', label: 'Spessore coperchio', type: 'num', min: 1.2, max: 4, step: 0.2, def: 1.4, unit: 'mm' },
        { sec: 'Coperchio', id: 'giocoCoperchio', label: 'Gioco del coperchio per lato', type: 'num', min: 0, max: 0.6, step: 0.05, def: 0.15, unit: 'mm', help: 'Spazio fra coperchio e pareti, per lato. Se non entra aumentalo, se a scatto non tiene diminuiscilo.' },
      ],
    },
    rack: {
      label: 'Rack telefoni',
      params: [
        { sec: 'Dispositivi', id: 'preset', label: 'Partenza rapida', type: 'select', def: 'telV', options: [['telV', 'Telefoni in piedi'], ['telO', 'Telefoni sdraiati'], ['tabV', 'Tablet in piedi'], ['tabO', 'Tablet sdraiati']],
          help: 'Imposta valori tipici; poi puoi cambiarli tutti.',
          onSet: (k) => ({ telV: { lunghezza: 80, altSep: 50, spessore: 11 }, telO: { lunghezza: 160, altSep: 35, spessore: 11 }, tabV: { lunghezza: 180, altSep: 80, spessore: 9 }, tabO: { lunghezza: 250, altSep: 60, spessore: 9 } })[k] },
        { sec: 'Dispositivi', id: 'fessure', label: 'Numero fessure', type: 'int', min: 1, max: 24, def: 5 },
        { sec: 'Dispositivi', id: 'spessore', label: 'Spessore dispositivo', type: 'num', min: 3, max: 40, step: 0.5, def: 11, unit: 'mm', help: 'Con la cover. Misura il più spesso che vuoi ospitare.' },
        { sec: 'Dispositivi', id: 'gioco', label: 'Gioco nella fessura per lato', type: 'num', min: 0.25, max: 3, step: 0.25, def: 0.75, unit: 'mm', help: 'Spazio in più su ogni lato del telefono per infilarlo e toglierlo senza sforzo.' },
        { sec: 'Dispositivi', id: 'spessoriLista', label: 'Spessori diversi per fessura', type: 'text', def: '', placeholder: 'es. 9, 11, 11, 14', help: 'Facoltativo. Se lo compili, sostituisce numero fessure e spessore.' },
        { sec: 'Dispositivi', id: 'lunghezza', label: 'Lunghezza appoggio', type: 'num', min: 30, max: 300, step: 1, def: 80, unit: 'mm', help: 'Lato del dispositivo che poggia nel rack. Può sporgere ai lati. Con base Gridfinity si allarga alla griglia.' },
        { sec: 'Separatori', id: 'altSep', label: 'Altezza', type: 'num', min: 15, max: 160, step: 1, def: 50, unit: 'mm', help: 'Circa il 35–45% dell\'altezza del dispositivo basta a tenerlo dritto.' },
        { sec: 'Separatori', id: 'spSep', label: 'Spessore', type: 'num', min: 2.4, max: 6, step: 0.4, def: 3.2, unit: 'mm' },
        { sec: 'Separatori', id: 'inclinazione', label: 'Inclinazione indietro', type: 'num', min: 0, max: 20, step: 1, def: 8, unit: '°' },
        { sec: 'Separatori', id: 'raccordo', label: 'Rinforzo alla base', type: 'num', min: 0, max: 5, step: 0.5, def: 2, unit: 'mm', help: 'Raccordo curvo dove il separatore si attacca: evita che si spezzi.' },
        { sec: 'Separatori', id: 'tacca', label: 'Tacca per le dita', type: 'bool', def: true },
        { sec: 'Separatori', id: 'taccaProf', label: 'Profondità tacca', type: 'num', min: 10, max: 80, step: 5, def: 45, unit: '%', show: p => p.tacca },
        { sec: 'Separatori', id: 'taccaLarg', label: 'Larghezza tacca', type: 'num', min: 15, max: 80, step: 5, def: 45, unit: '%', show: p => p.tacca },
        { sec: 'Base', id: 'base', label: 'Tipo di base', type: 'select', def: 'gridfinity', options: [['gridfinity', 'Gridfinity'], ['libera', 'Libera (fondo piatto)']] },
        { sec: 'Base', id: 'spBase', label: 'Spessore base', type: 'num', min: 1.2, max: 8, step: 0.2, def: 3, unit: 'mm' },
        { sec: 'Base', id: 'piedini', label: 'Incavi per piedini in gomma', type: 'bool', def: true, show: p => p.base === 'libera', help: '4 incavi da 10 mm per piedini adesivi antiscivolo.' },
        ...common.filter(c => c.id !== 'viti').map(c => ({ ...c, sec: 'Base', show: c.show ? (p => p.base === 'gridfinity' && c.show(p)) : (p => p.base === 'gridfinity') })),
        { sec: 'Stampa', id: 'stampa', label: 'Orientamento di stampa', type: 'select', def: 'piedi', options: [['piedi', 'In piedi'], ['fianco', 'Sul fianco']], help: 'Sul fianco gli strati corrono lungo i separatori: molto più robusti, ma serve un piatto alto quanto il rack è largo.' },
      ],
    },
    cover: {
      label: 'Cover',
      artKey: 'disegno',
      params: [
        { sec: 'Telefono', id: 'modello', label: 'Modello', type: 'select', menu: true, def: 'iphone-16', options: PHONE_OPTS, onSet: (k) => (k === 'misure' ? null : phoneFields(k)),
          help: 'iPhone: misure prese dai disegni quotati che Apple pubblica per chi fa accessori. OnePlus Nord: scheda tecnica e foto ufficiale in scala, alcune quote stimate. Motorola Edge 60 Neo: la cover è il file HardShell V3, con il gioco che scegli. "Misure mie" parte dall\'ultimo modello scelto e lascia cambiare tutto.' },
        ...PHONE_FIELDS.map(f => Object.assign({ sec: 'Telefono', type: 'num', step: 0.01, unit: 'mm', show: mine }, f)),
        { sec: 'Telefono', id: 'tipo', label: 'Tipo', type: 'select', def: 'completa', options: [['completa', 'Cover completa'], ['cavalletto', 'Con cavalletto']] },
        { sec: 'Materiale e gioco', id: 'materiale', label: 'Materiale', type: 'select', def: 'tpu', options: [['tpu', 'TPU (flessibile)'], ['pla', 'PLA o PETG (rigido)']],
          onSet: (k) => (k === 'tpu' ? { gioco: 0.15, giocoZ: 0.2, sporgenza: 1 } : { gioco: 0.3, giocoZ: 0.3, sporgenza: 0.6 }),
          help: 'TPU: il telefono entra a scatto sotto il bordo, come una cover comprata. PLA o PETG sono rigidi: il bordo sul vetro è più stretto e il telefono entra inclinato, prima la cima e poi il fondo, mentre le pareti si piegano un poco. Il PETG si piega meglio del PLA.' },
        { sec: 'Materiale e gioco', id: 'gioco', label: 'Gioco sui lati (per lato)', type: 'num', min: -0.4, max: 1, step: 0.05, def: 0.15, unit: 'mm', help: 'Spazio tra telefono e pareti. Stampa la striscia di prova: se entra stretto aumentalo, se balla diminuiscilo. Se balla anche a 0 scendi sotto zero: il telefono è un po\' più piccolo delle misure dichiarate.' },
        { sec: 'Materiale e gioco', id: 'giocoZ', label: 'Gioco sullo spessore', type: 'num', min: -0.4, max: 1, step: 0.05, def: 0.2, unit: 'mm', help: 'Sotto zero se il telefono balla avanti e indietro anche a 0.' },
        { sec: 'Materiale e gioco', id: 'giocoTasti', show: calc, label: 'Gioco attorno ai fori (per lato)', type: 'num', min: 0.2, max: 2, step: 0.1, def: 0.5, unit: 'mm', help: 'Margine attorno a tasti, connettore e altoparlanti.' },
        { sec: 'Materiale e gioco', id: 'giocoCam', show: calc, label: 'Gioco attorno alla fotocamera (per lato)', type: 'num', min: 0, max: 3, step: 0.1, def: 0.6, unit: 'mm' },
        { sec: 'Bordi', id: 'pareti', show: calc, label: 'Spessore pareti', type: 'num', min: 1, max: 3, step: 0.1, def: 1.6, unit: 'mm' },
        { sec: 'Bordi', id: 'retro', show: calc, label: 'Spessore retro', type: 'num', min: 1, max: 3, step: 0.1, def: 1.6, unit: 'mm', help: 'Il retro diventa più spesso da solo se servono la tasca per la fotocamera, la guida del cavalletto o il retro più spesso per le lenti.' },
        { sec: 'Bordi', id: 'sporgenza', label: 'Bordo sul vetro', type: 'num', min: 0.4, max: 3, step: 0.1, def: 1, unit: 'mm', help: 'Quanto il bordo copre il vetro dello schermo, dal contorno del telefono verso l\'interno. Più largo tiene meglio il telefono.' },
        { sec: 'Bordi', id: 'bordoSchermo', label: 'Altezza sopra lo schermo', type: 'num', min: 0, max: 3, step: 0.1, def: 0.8, unit: 'mm', help: 'Quanto il bordo sporge sopra il vetro: appoggiato a faccia in giù, lo schermo non tocca il tavolo.' },
        { sec: 'Bordi', id: 'profilo', show: calc, label: 'Spigoli', type: 'select', def: 'arrotondato', options: [['arrotondato', 'Arrotondati'], ['smussato', 'Smussati'], ['dritto', 'Vivi']] },
        { sec: 'Bordi', id: 'raggio', label: 'Misura spigoli', type: 'num', min: 0.2, max: 3, step: 0.1, def: 1.2, unit: 'mm', show: p => calc(p) && p.profilo !== 'dritto' },
        { sec: 'Fotocamera e tasti', id: 'protezioneG', label: 'Protezione lenti', type: 'select', def: 'incollata', options: [['incollata', 'Copertura da incollare sopra'], ['nessuna', 'Nessuna']], show: gus,
          help: 'Una piastra stampata a parte, con gli stessi fori della cover, da incollare sul retro attorno alle lenti: alza il bordo attorno alla fotocamera. Non va a incastro.' },
        { sec: 'Fotocamera e tasti', id: 'spessoreCop', label: 'Spessore copertura', type: 'num', min: 0.6, max: 4, step: 0.2, def: 2, unit: 'mm', show: p => gus(p) && p.protezioneG !== 'nessuna', help: 'Quanto la copertura sporge dal retro della cover.' },
        { sec: 'Fotocamera e tasti', id: 'protezione', show: calc, label: 'Protezione lenti', type: 'select', def: 'cornice', options: [['cornice', 'Copertura a parte'], ['retro', 'Retro più spesso'], ['nessuna', 'Nessuna']],
          help: 'Copertura a parte: un pezzo stampato a parte (in PLA o PETG) che chiude la finestra della fotocamera, lascia aperti solo lenti, flash e sensori e sporge oltre le lenti. Si mette dentro la cover e la tiene ferma il telefono. Retro più spesso: niente pezzi in più, ma la cover diventa più spessa e pesante.' },
        { sec: 'Fotocamera e tasti', id: 'alzoCornice', label: 'Oltre le lenti', type: 'num', min: 0.2, max: 2, step: 0.1, def: 0.5, unit: 'mm', show: p => calc(p) && p.protezione !== 'nessuna', help: 'Quanto la protezione sporge oltre il vetro delle lenti.' },
        { sec: 'Fotocamera e tasti', id: 'giocoCornice', label: 'Gioco della copertura per lato', type: 'num', min: 0, max: 0.5, step: 0.05, def: 0.15, unit: 'mm', show: p => calc(p) && p.protezione === 'cornice', help: 'Tra la copertura e la finestra della cover. Se entra dura aumentalo.' },
        { sec: 'Fotocamera e tasti', id: 'colCornice', label: 'Colore della copertura', type: 'select', def: '1', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], show: lensCap },
        { sec: 'Fotocamera e tasti', id: 'tasti', label: 'Tasti', type: 'select', def: 'fori', options: [['fori', 'Scoperti (fianco aperto)'], ['coperti', 'Coperti (solo TPU)']], show: p => calc(p) && p.materiale !== 'pla',
          help: 'Scoperti: il fianco è aperto dal retro al bordo dove ci sono i tasti. Coperti: la parete si assottiglia sopra il tasto e fuori c\'è un rilievo da premere. Camera Control e interruttore restano sempre scoperti.' },
        { sec: 'MagSafe', id: 'magsafe', label: 'Incavo per anello magnetico', type: 'select', def: 'no', options: [['no', 'No'], ['dentro', 'Dentro la cover'], ['fuori', 'Sul retro']],
          help: 'Un incavo ad anello, centrato sul MagSafe, per un anello magnetico adesivo: così caricatori, supporti e accessori MagSafe si attaccano anche attraverso la cover. Dentro: l\'anello resta nascosto tra cover e telefono. Sul retro: resta a vista.' },
        { sec: 'MagSafe', id: 'magDe', label: 'Anello: diametro esterno', type: 'num', min: 40, max: 70, step: 0.5, def: 56, unit: 'mm', show: p => p.magsafe !== 'no' },
        { sec: 'MagSafe', id: 'magDi', label: 'Anello: diametro interno', type: 'num', min: 20, max: 65, step: 0.5, def: 46, unit: 'mm', show: p => p.magsafe !== 'no' },
        { sec: 'MagSafe', id: 'magSp', label: 'Anello: spessore', type: 'num', min: 0.2, max: 2, step: 0.1, def: 0.6, unit: 'mm', show: p => p.magsafe !== 'no', help: 'Misura l\'anello che compri: l\'incavo è 0,3 mm più largo e 0,1 mm più profondo.' },
        { sec: 'MagSafe', id: 'magCoda', label: 'Linguetta di orientamento', type: 'bool', def: false, show: p => p.magsafe !== 'no', help: 'Alcuni anelli hanno una linguetta sotto il cerchio che orienta gli accessori: l\'incavo la segue (11 × 6 mm).' },
        { sec: 'Cavalletto', id: 'orientamento', label: 'Telefono', type: 'select', def: 'verticale', options: [['verticale', 'In verticale'], ['orizzontale', 'In orizzontale']], show: p => p.tipo === 'cavalletto' },
        { sec: 'Cavalletto', id: 'inclinazione', label: 'Inclinazione', type: 'int', min: 10, max: 35, step: 1, def: 20, unit: '°', show: p => p.tipo === 'cavalletto', help: 'Quanto il telefono pende all\'indietro.' },
        { sec: 'Cavalletto', id: 'giocoCav', label: 'Gioco nella guida per lato', type: 'num', min: 0, max: 0.6, step: 0.05, def: 0.15, unit: 'mm', show: p => p.tipo === 'cavalletto',
          help: 'Il cavalletto è un pezzo a parte che si infila in una guida a coda di rondine scavata nel retro. Stampalo in PLA o PETG.' },
        { sec: 'Retro', id: 'svg', label: 'Il tuo disegno', type: 'svg', palKey: 'disegno', use: { disegno: 'svg' }, unuse: { disegno: 'nessuno' }, using: p => p.disegno === 'svg' },
        { sec: 'Retro', id: 'disegno', label: 'Disegno', type: 'select', def: 'nessuno', options: [['nessuno', 'Nessuno'], ['svg', 'Il tuo SVG']], show: () => false },   // lo imposta il riquadro qui sopra
        { sec: 'Retro', id: 'altDisegno', label: 'Altezza disegno', type: 'num', min: 10, max: 120, step: 1, def: 45, unit: 'mm', show: p => p.disegno === 'svg' },
        { sec: 'Retro', id: 'posDisegno', label: 'Posizione disegno', type: 'pad', def: [0, 0], show: p => p.disegno === 'svg', help: 'Le frecce spostano il disegno sul retro; il centro lo rimette al suo posto. Fuori dalla zona libera viene tagliato.' },
        { sec: 'Retro', id: 'stileRetro', label: 'Stile', type: 'select', def: 'filo', options: [['filo', 'A filo (a colori)'], ['inciso', 'Inciso'], ['traforata', 'Traforato']],
          help: 'Il retro è sul piatto, quindi niente rilievo. A filo: i colori sono nei primi strati e la superficie resta liscia (multicolore, o cambio filamento). Traforato: si vede il retro del telefono.' },
        layerP({ sec: 'Retro', id: 'profRetro', label: 'Spessore', min: 0.2, max: 2, def: 0.6, show: p => p.stileRetro !== 'traforata' }),
        ...linesP('Scritta', '', '', 8, null, 60, 'Se la scritta non ci sta viene ridotta da sola.'),
        { sec: 'Scritta', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS },
        Object.assign(nozzleP('Scritta'), { show: p => hasLogo(p) || isArtId(p.disegno) }),
        ...markP(true, null, [{ id: 'doveMarchio', label: 'Dove', type: 'select', def: 'retro', options: [['retro', 'Retro della cover'], ['lenti', 'Copertura delle lenti']], show: lensCap,
          help: 'Sulla copertura delle lenti va tra i fori, sulla faccia esterna. Stesso stile della scritta del retro (a filo o inciso).' }]),
        ...colorsP(['Colore 1 · cover', 'Colore 2', 'Colore 3', 'Colore 4'], 'disegno'),
        { sec: 'Colori', id: 'colTesto', label: 'Colore della scritta', type: 'select', def: 'auto', options: [['auto', 'Auto'], ['2', '2'], ['3', '3'], ['4', '4']] },
        { sec: 'Stampa', id: 'prova', label: 'Striscia di prova', type: 'select', def: 'nessuna', options: [['nessuna', 'No, la cover intera'], ['cima', 'Solo la cima, con tutta la fotocamera'], ['fondo', 'Solo il fondo (22 mm)']],
          help: 'Un pezzo della cover che si stampa in pochi minuti, senza scritte, disegno e logo: provalo sul telefono e regola il gioco prima di stampare tutto.' },
      ],
    },
    vaso: {
      label: 'Vasi',
      params: [
        { sec: 'Forma', id: 'forma', label: 'Forma', type: 'select', def: 'tondo', options: [['tondo', 'Tondo'], ['quadrato', 'Quadrato'], ['esagonale', 'Esagonale'], ['rettangolare', 'Fioriera']],
          onSet: (k, v) => k === 'rettangolare' ? (v.larghezza < 180 ? { larghezza: 250, profondita: 110 } : null) : (v.larghezza > 200 ? { larghezza: 110 } : null) },
        { sec: 'Forma', id: 'larghezza', label: 'Larghezza bocca', type: 'num', min: 30, max: 350, step: 1, def: 110, unit: 'mm', help: 'Per il tondo è il diametro; per la fioriera la lunghezza.' },
        { sec: 'Forma', id: 'profondita', label: 'Profondità bocca', type: 'num', min: 30, max: 300, step: 1, def: 110, unit: 'mm', show: p => p.forma === 'rettangolare' },
        { sec: 'Forma', id: 'altezza', label: 'Altezza', type: 'num', min: 30, max: 300, step: 1, def: 100, unit: 'mm' },
        { sec: 'Forma', id: 'base', label: 'Base rispetto alla bocca', type: 'num', min: 50, max: 100, step: 5, def: 80, unit: '%', help: '100% = pareti dritte. Meno di 100% = vaso che si stringe verso il basso.' },
        { sec: 'Coperchio decorato', id: 'svg', label: 'Il tuo disegno', type: 'svg', palKey: 'disegno', use: { disegno: 'svg' }, unuse: { disegno: 'nessuno' }, using: p => p.disegno === 'svg' },
        { sec: 'Coperchio decorato', id: 'disegno', label: 'Disegno', type: 'select', def: 'nessuno', options: [['nessuno', 'Nessuno'], ['svg', 'Il tuo SVG']], show: () => false },   // lo imposta il riquadro qui sopra
        { sec: 'Coperchio decorato', id: 'altDisegno', label: 'Altezza disegno', type: 'num', min: 8, max: 80, step: 1, def: 30, unit: 'mm', show: p => p.disegno === 'svg' },
        { sec: 'Coperchio decorato', id: 'stileCop', label: 'Stile', type: 'select', def: 'filo', options: [['filo', 'A filo (a colori)'], ['inciso', 'Inciso'], ['traforata', 'Traforato']],
          help: 'Il coperchio si stampa capovolto, con la faccia di sopra sul piatto. A filo: i colori sono nei primi strati e la superficie resta liscia (multicolore, o cambio filamento). Inciso: scavato. Traforato: passa da parte a parte.' },
        layerP({ sec: 'Coperchio decorato', id: 'profCop', label: 'Spessore', min: 0.2, max: 1.6, def: 0.2, show: p => p.stileCop !== 'traforata' }),
        ...linesP('Scritta sul coperchio', '', '', 8, null, 60, 'Altezza delle maiuscole (i loghi sono alti 1,35 volte). Con i pulsanti sotto il campo metti il logo SP e i visi. Se non ci sta viene ridotta da sola.'),
        { sec: 'Scritta sul coperchio', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS },
        Object.assign(nozzleP('Scritta sul coperchio'), { show: p => hasLogo(p) || p.disegno === 'svg' }),
        ...colorsP(['Colore 1 · coperchio', 'Colore 2', 'Colore 3', 'Colore 4'], 'disegno'),
        { sec: 'Colori', id: 'colTesto', label: 'Colore della scritta', type: 'select', def: 'auto', options: [['auto', 'Auto'], ['2', '2'], ['3', '3'], ['4', '4']], help: 'Solo con lo stile a filo. Auto: il colore che si legge meglio sul coperchio.' },
        { sec: 'Forma', id: 'raggio', label: 'Raggio angoli', type: 'num', min: 1, max: 50, step: 1, def: 10, unit: 'mm', show: p => p.forma === 'quadrato' || p.forma === 'rettangolare' },
        { sec: 'Forma', id: 'scomparti', label: 'Scomparti', type: 'int', min: 1, max: 8, def: 3, show: p => p.forma === 'rettangolare', help: 'Una pianta aromatica per scomparto.' },
        { sec: 'Forma', id: 'spDiv', label: 'Spessore divisori', type: 'num', min: 0.8, max: 4, step: 0.4, def: 1.6, unit: 'mm', show: p => p.forma === 'rettangolare' && p.scomparti > 1 },
        { sec: 'Forma', id: 'bordo', label: 'Bordo rinforzato', type: 'bool', def: true },
        { sec: 'Struttura', id: 'pareti', label: 'Spessore pareti', type: 'num', min: 1.2, max: 4, step: 0.4, def: 2, unit: 'mm' },
        { sec: 'Struttura', id: 'fondo', label: 'Spessore fondo', type: 'num', min: 1.2, max: 5, step: 0.2, def: 2.4, unit: 'mm' },
        { ...common[0], sec: 'Struttura', help: 'Gioco tra vaso interno ed esterno nell\'autoirrigante e per il cestello.' },
        { sec: 'Tipo', id: 'tipo', label: 'Tipo di vaso', type: 'select', def: 'normale', options: [['normale', 'Normale'], ['autoirrigante', 'Autoirrigante']] },
        { sec: 'Tipo', id: 'fori', label: 'Fori di drenaggio', type: 'bool', def: true, show: p => p.tipo === 'normale' },
        { sec: 'Tipo', id: 'nFori', label: 'Fori per scomparto', type: 'int', min: 1, max: 12, def: 5, show: p => p.tipo === 'normale' && p.fori },
        { sec: 'Tipo', id: 'diamFori', label: 'Diametro fori', type: 'num', min: 3, max: 15, step: 0.5, def: 8, unit: 'mm', show: p => p.tipo === 'normale' && p.fori },
        { sec: 'Tipo', id: 'canali', label: 'Canali di scolo sotto', type: 'bool', def: false, show: p => p.tipo === 'normale' && p.fori, help: 'Scanalature sotto il fondo: l\'acqua esce anche se il vaso poggia su un piano.' },
        { sec: 'Tipo', id: 'sottovaso', label: 'Sottovaso', type: 'bool', def: true, show: p => p.tipo === 'normale', help: 'Con rialzi interni: il vaso non resta nell\'acqua.' },
        { sec: 'Tipo', id: 'altSv', label: 'Altezza sottovaso', type: 'num', min: 8, max: 40, step: 1, def: 15, unit: 'mm', show: p => p.tipo === 'normale' && p.sottovaso },
        { sec: 'Tipo', id: 'margineSv', label: 'Margine sottovaso', type: 'num', min: 2, max: 20, step: 1, def: 5, unit: 'mm', show: p => p.tipo === 'normale' && p.sottovaso },
        { sec: 'Tipo', id: 'fondoSv', label: 'Fondo sottovaso', type: 'num', min: 1.2, max: 4, step: 0.2, def: 1.6, unit: 'mm', show: p => p.tipo === 'normale' && p.sottovaso },
        { sec: 'Tipo', id: 'riserva', label: 'Altezza riserva d\'acqua', type: 'num', min: 15, max: 120, step: 1, def: 35, unit: 'mm', show: p => p.tipo === 'autoirrigante', help: 'Spazio per l\'acqua sotto il vaso interno.' },
        { sec: 'Tipo', id: 'pescante', label: 'Diametro cestello pescante', type: 'num', min: 12, max: 40, step: 1, def: 20, unit: 'mm', show: p => p.tipo === 'autoirrigante', help: 'Cestello forato pieno di terra che pesca nell\'acqua e la porta alle radici.' },
        { sec: 'Tipo', id: 'tubo', label: 'Tubo per riempire', type: 'bool', def: true, show: p => p.tipo === 'autoirrigante' },
        { sec: 'Tipo', id: 'troppoPieno', label: 'Foro di troppo pieno', type: 'bool', def: true, show: p => p.tipo === 'autoirrigante', help: 'Impedisce che l\'acqua salga fino alla terra.' },
      ],
    },
    pallina: {
      label: 'Pallina',
      params: [
        { sec: 'Forma', id: 'forma', label: 'Forma', type: 'select', def: 'sfera', options: [['sfera', 'Sfera'], ['goccia', 'Goccia'], ['oliva', 'Oliva'], ['cipolla', 'Cipolla']] },
        { sec: 'Forma', id: 'diametro', label: 'Diametro', type: 'num', min: 40, max: 140, step: 1, def: 70, unit: 'mm' },
        { sec: 'Forma', id: 'spessore', label: 'Spessore guscio', type: 'num', min: 0.8, max: 3, step: 0.2, def: 1.2, unit: 'mm' },
        { sec: 'Forma', id: 'sfaccettata', label: 'Sfaccettata (low poly)', type: 'bool', def: false },
        { sec: 'Decorazione', id: 'decorazione', label: 'Decorazione', type: 'select', def: 'stelle', options: [['nessuna', 'Nessuna'], ['spicchi', 'Spicchi'], ['anelli', 'Anelli'], ['puntini', 'Puntini'], ['stelle', 'Stelle'], ['traforata', 'Stelle traforate']],
          help: 'Le traforate sono buchi: con un LED dentro la pallina si illumina.' },
        { sec: 'Decorazione', id: 'numero', label: 'Quantità', type: 'int', min: 2, max: 24, def: 8, show: p => p.decorazione !== 'nessuna', help: 'Spicchi o anelli in tutto; per puntini e stelle quanti per giro.' },
        { sec: 'Decorazione', id: 'rilievo', label: 'Rilievo', type: 'num', min: 0.4, max: 3, step: 0.2, def: 1, unit: 'mm', show: p => !['nessuna', 'traforata'].includes(p.decorazione) },
        ...ballTextP([['Buon Natale', 0, 0, 9], ['', 0, -35, 8], ['', 180, 0, 9], ['', 180, -35, 8]]),
        { sec: 'Scritte', id: 'carattere', label: 'Carattere', type: 'select', def: 'natalizio', options: FONT_OPTS },
        { sec: 'Scritte', id: 'stileTesto', label: 'Stile', type: 'select', def: 'rilievo', options: [['rilievo', 'In rilievo'], ['traforata', 'Traforata']], help: 'Traforata: le lettere sono buchi nel guscio, con un LED dentro si illuminano.' },
        nozzleP('Scritte'),
        { sec: 'Scritte', id: 'rilievoTesto', label: 'Rilievo scritte', type: 'num', min: 0.4, max: 4, step: 0.2, def: 1.4, unit: 'mm', show: p => p.stileTesto !== 'traforata' },
        { sec: 'Montaggio', id: 'costruzione', label: 'Costruzione', type: 'select', def: 'meta', options: [['meta', 'Due metà'], ['intera', 'Intera']], help: 'Due metà: si incollano su un anello; fuori non servono supporti, ma dentro la cupola è a sbalzo e lo slicer può chiederli. Intera: serve il supporto sotto.' },
        { sec: 'Montaggio', id: 'appendino', label: 'Appendino', type: 'select', def: 'cappuccio', options: [['cappuccio', 'Cappuccio'], ['occhiello', 'Occhiello']], help: 'Il cappuccio è un pezzo a parte, con il foro per il nastro.' },
        { sec: 'Montaggio', id: 'tolleranza', label: 'Gioco per lato', type: 'num', min: 0, max: 0.8, step: 0.05, def: 0.15, unit: 'mm', help: 'Gioco degli incastri tra le metà, l\'anello, il perno del cappuccio e il tappo, per lato.' },
        { sec: 'Luce', id: 'foroLed', label: 'Foro per il LED', type: 'select', def: 'nessuno', options: [['nessuno', 'Nessuno'], ['tappo', 'Sul fondo, con tappo'], ['aperto', 'Sul fondo, aperto']],
          help: 'Con tappo: per un LED a pila, che si mette e si toglie dal fondo. Aperto: per spingere dentro una lucina della catena dell\'albero.' },
        { sec: 'Luce', id: 'diamLed', label: 'Diametro foro', type: 'num', min: 6, max: 30, step: 0.5, def: 14, unit: 'mm', show: p => p.foroLed !== 'nessuno', help: 'Misura il LED o la lampadina e aggiungi 1 mm.' },
        { sec: 'Luce', id: 'filoLuci', label: 'Fessura per il filo', type: 'bool', def: false, show: p => p.appendino === 'cappuccio',
          help: 'Per le lucine su filo di rame: i LED entrano dal foro in cima e il filo esce da una fessura nel cappuccio.' },
        { sec: 'Luce', id: 'fessura', label: 'Larghezza fessura', type: 'num', min: 1, max: 4, step: 0.2, def: 2, unit: 'mm', show: p => p.appendino === 'cappuccio' && p.filoLuci },
        ...colorsP(['Colore 1 · pallina', 'Colore 2 · decorazioni e cappuccio', 'Colore 3 · scritta']),
      ],
    },
    spirale: {
      label: 'Pallina a spirale',
      params: [
        { sec: 'Forma', id: 'diametro', label: 'Diametro', type: 'num', min: 40, max: 120, step: 1, def: 70, unit: 'mm' },
        { sec: 'Forma', id: 'spessore', label: 'Spessore guscio', type: 'num', min: 0.8, max: 2.4, step: 0.2, def: 1.2, unit: 'mm' },
        { sec: 'Trama', id: 'trama', label: 'Trama', type: 'select', def: 'spirale', options: [['spirale', 'Spirale'], ['v', 'A V (spina di pesce)'], ['dritta', 'Spicchi dritti']],
          help: 'Sopra e sotto la pallina è fatta di spicchi pieghettati: è questo che la fa stampare intera senza supporti.' },
        { sec: 'Trama', id: 'spicchi', label: 'Spicchi', type: 'int', min: 16, max: 36, step: 2, def: 24, help: 'Più spicchi = pieghe più fitte e fascia più alta.' },
        { sec: 'Trama', id: 'inclinazione', label: 'Inclinazione', type: 'int', min: 5, max: 25, step: 1, def: 15, unit: '°', show: p => p.trama !== 'dritta', help: 'Più è inclinata, più la fascia per scritte e simboli si stringe.' },
        { sec: 'Trama', id: 'verso', label: 'Verso', type: 'select', def: 'destra', options: [['destra', 'Verso destra'], ['sinistra', 'Verso sinistra']], show: p => p.trama === 'spirale' },
        { sec: 'Fascia', id: 'fascia', label: 'Fascia liscia', type: 'select', def: 'continua', options: [['continua', 'Continua tutto intorno'], ['cartigli', 'Solo dove c\'è una scritta o un simbolo'], ['nessuna', 'Nessuna: spicchi dappertutto']],
          help: 'La fascia è la zona liscia a metà pallina dove vanno scritte e simboli traforati. Con "solo dove c\'è" gli spicchi continuano tutto intorno e lasciano liscio solo un riquadro attorno a ogni scritta.' },
        ...spirSideP([['Davanti', 'scritta', 'Anna', 'stella'], ['Destra', 'simbolo', '', 'fiocco'], ['Dietro', 'scritta', '2026', 'cuore'], ['Sinistra', 'simbolo', '', 'stella']]),
        { sec: 'Scritte e simboli', id: 'altSimbolo', label: 'Altezza simboli', type: 'num', min: 4, max: 40, step: 0.5, def: 14, unit: 'mm', show: p => p.fascia !== 'nessuna' },
        { sec: 'Scritte e simboli', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS, show: p => p.fascia !== 'nessuna' },
        nozzleP('Scritte e simboli'),
        { sec: 'Forma', id: 'piedino', label: 'Piedino', type: 'select', def: 'piccolo', options: [['piccolo', 'Piccolo'], ['medio', 'Medio'], ['grande', 'Grande']],
          help: 'Il fondo piatto su cui poggia. Piccolo: la pallina resta rotonda. Grande: più stabile sul piatto e più spazio per il foro del LED.' },
        { sec: 'Luce', id: 'foroLed', label: 'Foro per il LED', type: 'select', def: 'tappo', options: [['nessuno', 'Nessuno'], ['tappo', 'Sul fondo, con tappo'], ['aperto', 'Sul fondo, aperto']],
          help: 'Il foro è al centro del piedino. Con tappo: per un LED a pila. Aperto: per una lucina della catena dell\'albero.' },
        { sec: 'Luce', id: 'diamLed', label: 'Diametro foro', type: 'num', min: 5, max: 25, step: 0.5, def: 10, unit: 'mm', show: p => p.foroLed !== 'nessuno', help: 'Misura il LED o la lampadina e aggiungi 1 mm.' },
        { sec: 'Luce', id: 'filoLuci', label: 'Fessura per il filo', type: 'bool', def: false, help: 'Per le lucine su filo di rame: i LED entrano dal foro in cima e il filo esce da una fessura nel cappuccio.' },
        { sec: 'Luce', id: 'fessura', label: 'Larghezza fessura', type: 'num', min: 1, max: 4, step: 0.2, def: 2, unit: 'mm', show: p => p.filoLuci },
        { sec: 'Montaggio', id: 'tolleranza', label: 'Gioco per lato', type: 'num', min: 0, max: 0.8, step: 0.05, def: 0.15, unit: 'mm', help: 'Gioco del perno del cappuccio e del tappo, per lato.' },
        { sec: 'Colori', id: 'coloreFascia', label: 'Fascia di un altro colore', type: 'bool', def: false, show: p => p.fascia !== 'nessuna', help: 'Tutta la fascia centrale nel colore 3.' },
        { sec: 'Colori', id: 'righe', label: 'Righe colorate', type: 'int', min: 0, max: 6, def: 0, help: 'Righe orizzontali nel colore 4, sopra e sotto la fascia (quante per parte). Con una stampante a un colore il riquadro misure dice a che altezza cambiare filamento.' },
        { sec: 'Colori', id: 'altRighe', label: 'Altezza righe', type: 'num', min: 0.4, max: 10, step: 0.2, def: 2, unit: 'mm', show: p => p.righe > 0 },
        ...colorsP(['Colore 1 · pallina e tappo', 'Colore 2 · cappuccio', 'Colore 3 · fascia', 'Colore 4 · righe']),
      ],
    },
    piatto: {
      label: 'Decorazione',
      params: [
        ...shapeP('Forma', 75),
        layerP({ sec: 'Forma', id: 'spessore', label: 'Spessore', min: 1.6, max: 8, def: 3, help: 'I valori seguono gli strati: multipli di 0,2 e di 0,28 mm.' }),
        { sec: 'Forma', id: 'decorazioni', label: 'Disegno a colori', type: 'bool', def: true, help: 'Spento: resta solo la sagoma, del colore del pezzo (con bordo e scritta).' },
        { sec: 'Forma', id: 'bordo', label: 'Bordo', type: 'bool', def: true },
        { sec: 'Forma', id: 'bordoL', label: 'Larghezza bordo', type: 'num', min: 0.8, max: 5, step: 0.2, def: 1.6, unit: 'mm', show: p => p.bordo },
        { sec: 'Forma', id: 'stileDec', label: 'Stile decorazioni', type: 'select', def: 'uguale', options: [['uguale', 'Come la scritta'], ['rilievo', 'In rilievo'], ['filo', 'A filo'], ['inciso', 'Incisi'], ['traforata', 'Traforati']], show: p => p.decorazioni,
          help: 'Incisi: scavati nella superficie. Traforati: buchi passanti, con una cornice lungo il contorno e ponticelli dove servono. Il bordo resta in rilievo (o a filo).' },
        layerP({ sec: 'Forma', id: 'rilievo', label: 'Spessore decorazioni', min: 0.2, max: 8, def: 0.8, show: p => !(p.stileDec === 'traforata' || (p.stileDec === 'uguale' || !p.stileDec) && p.stile === 'traforata') || p.bordo,
          help: 'In rilievo: quanto sporgono. A filo e incisi: quanto entrano nel pezzo (a filo, se è pari allo spessore, passano da parte a parte).' }),
        ...textP('Giulia', '', 'corsivo', 9),
        ...markP(true),
        { sec: 'Scritta', id: 'posNome', label: 'Posizione', type: 'select', def: 'sotto', options: [['sotto', 'Targhetta sotto'], ['sopra', 'Targhetta sopra'], ['centro', 'Sul disegno']], show: p => isArtId(p.forma),
          help: 'Con la targhetta il nome sta su una striscia attaccata al disegno; sul disegno copre una parte dei colori.' },
        { sec: 'Scritta', id: 'stile', label: 'Stile', type: 'select', def: 'rilievo', options: [['rilievo', 'In rilievo'], ['filo', 'A filo'], ['inciso', 'Incisa'], ['traforata', 'Traforata']],
          help: 'In rilievo va bene anche con una stampante a un colore. A filo la superficie resta piana (serve una multicolore). Traforata: le lettere sono buchi, con ponticelli che tengono l\'interno di o, a, e.' },
        layerP({ sec: 'Scritta', id: 'profTesto', label: 'Spessore scritta', min: 0.2, max: 8, def: 0.84, show: p => p.stile === 'filo' || p.stile === 'inciso',
          help: 'Quanto entra la scritta nel pezzo: multipli di 0,2 o di 0,28 mm (0,28 · 0,56 · 0,84 · 1,12…). A filo, se è pari allo spessore, la scritta attraversa tutto e si vede dai due lati.' }),
        { sec: 'Appendere', id: 'appendino', label: 'Appendino', type: 'select', def: 'occhiello', options: [['occhiello', 'Occhiello'], ['foro', 'Foro'], ['nessuno', 'Nessuno']] },
        { sec: 'Appendere', id: 'supporto', label: 'Supporto da tavolo', type: 'bool', def: false, help: 'Base con fessura: la decorazione sta in piedi. Perfetto come segnaposto.' },
        { sec: 'Appendere', id: 'tolleranza', label: 'Gioco fessura per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', show: p => p.supporto },
        ...colorsP(['Colore 1 · pezzo', 'Colore 2', 'Colore 3', 'Colore 4'], 'forma'),
        { sec: 'Colori', id: 'colTesto', label: 'Colore della scritta', type: 'select', def: 'auto', options: [['auto', 'Auto'], ['2', '2'], ['3', '3'], ['4', '4']], help: 'Auto: il colore che si legge meglio sul pezzo. Il bordo usa il colore 2.' },
      ],
    },
    palla: {
      label: 'Palla piatta',
      params: [
        { sec: 'Forma', id: 'diametro', label: 'Diametro', type: 'num', min: 40, max: 160, step: 1, def: 80, unit: 'mm' },
        layerP({ sec: 'Forma', id: 'spessore', label: 'Spessore', min: 1.6, max: 8, def: 3, help: 'I valori seguono gli strati: multipli di 0,2 e di 0,28 mm.' }),
        { sec: 'Forma', id: 'cappuccio', label: 'Cappuccio a colori', type: 'bool', def: true, help: 'Il cappuccio in alto, con le scanalature, nel colore 2.' },
        { sec: 'Forma', id: 'bordo', label: 'Bordo', type: 'bool', def: true },
        { sec: 'Forma', id: 'bordoL', label: 'Larghezza bordo', type: 'num', min: 0.8, max: 5, step: 0.2, def: 1.6, unit: 'mm', show: p => p.bordo },
        layerP({ sec: 'Forma', id: 'rilievo', label: 'Rilievo cappuccio e bordo', min: 0.2, max: 8, def: 0.8,
          help: 'Cappuccio e bordo sono a filo solo se sfondo e figura sono entrambi a filo.' }),
        { sec: 'Sfondo', id: 'sfondo', label: 'Sfondo', type: 'select', menu: true, def: 'fiocchi', options: PALLA_OPTS,
          help: 'Riempie la palla attorno al nome (e attorno alla figura, se c\'è).' },
        { sec: 'Sfondo', id: 'quantita', label: 'Quantità', type: 'int', min: 3, max: 40, def: 14, show: p => ['fiocchi', 'stelle', 'cuori', 'pois', 'righe', 'cielo', 'bosco', 'paese', 'slitta', 'regali'].includes(p.sfondo), help: 'Quanti fiocchi, stelle o cuori.' },
        { sec: 'Sfondo', id: 'variante', label: 'Variante', type: 'int', min: 1, max: 999, def: 7, show: p => p.sfondo !== 'nessuno', help: 'Ogni numero sparge i disegni in modo diverso.' },
        { sec: 'Sfondo', id: 'fascia', label: 'Fascia dietro il nome', type: 'bool', def: false, help: 'Una striscia nel colore 2 attraversa la palla e il nome ci sta sopra.' },
        ...decoStyleP('Sfondo', 'stileSfondo', 'spSfondo', p => p.sfondo !== 'nessuno' || p.fascia),
        { sec: 'Figura', id: 'svg', label: 'Il tuo disegno', type: 'svg', palKey: 'figura', use: { figura: 'svg' }, unuse: { figura: 'nessuna' }, using: p => p.figura === 'svg' },
        { sec: 'Figura', id: 'figura', label: 'Figura', type: 'select', menu: true, def: 'nessuna', options: FIG_OPTS,
          help: 'Un disegno grande sopra il nome, a colori: pinguino, renna, Babbo Natale… o il tuo SVG. Lo sfondo gli lascia spazio attorno.' },
        ...decoStyleP('Figura', 'stileFigura', 'spFigura', p => p.figura !== 'nessuna'),
        ...textP('Giulia', '', 'corsivo', 12),
        ...markP(true),
        { sec: 'Scritta', id: 'stile', label: 'Stile', type: 'select', def: 'rilievo', options: [['rilievo', 'In rilievo'], ['filo', 'A filo'], ['inciso', 'Incisa'], ['traforata', 'Traforata']],
          help: 'In rilievo va bene anche con una stampante a un colore. A filo la superficie resta piana (serve una multicolore).' },
        layerP({ sec: 'Scritta', id: 'profTesto', label: 'Spessore scritta', min: 0.2, max: 8, def: 0.84, show: p => p.stile === 'filo' || p.stile === 'inciso',
          help: 'Quanto entra la scritta nel pezzo: multipli di 0,2 o di 0,28 mm (0,28 · 0,56 · 0,84 · 1,12…). A filo, se è pari allo spessore, la scritta si vede dai due lati.' }),
        { sec: 'Appendere', id: 'appendino', label: 'Appendino', type: 'select', def: 'occhiello', options: [['occhiello', 'Occhiello'], ['foro', 'Foro'], ['nessuno', 'Nessuno']] },
        { sec: 'Appendere', id: 'supporto', label: 'Supporto da tavolo', type: 'bool', def: false, help: 'Base con fessura: la palla sta in piedi, come segnaposto.' },
        { sec: 'Appendere', id: 'tolleranza', label: 'Gioco fessura per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', show: p => p.supporto },
        ...colorsP(['Colore 1 · palla', 'Colore 2 · cappuccio, disegni, bordo', 'Colore 3 · scritta e dettagli', 'Colore 4']),
        { sec: 'Colori', id: 'colTesto', label: 'Colore della scritta', type: 'select', def: '3', options: [['2', '2'], ['3', '3'], ['4', '4']] },
      ],
    },
    albero: {
      label: 'Albero',
      params: [
        { sec: 'Stile', id: 'stile', label: 'Stile', type: 'select', def: 'spirale', options: [['spirale', 'A spirale'], ['strati', 'A strati'], ['incastro', 'Da incastrare']],
          help: 'A spirale e a strati si stampano in piedi. Da incastrare: due sagome piatte che si infilano a croce.' },
        { sec: 'Misure', id: 'altezza', label: 'Altezza', type: 'num', min: 60, max: 300, step: 1, def: 140, unit: 'mm' },
        { sec: 'Misure', id: 'diametro', label: 'Diametro', type: 'num', min: 30, max: 220, step: 1, def: 90, unit: 'mm', show: p => p.stile !== 'incastro' },
        { sec: 'Misure', id: 'punte', label: 'Punte', type: 'int', min: 3, max: 12, def: 6, show: p => p.stile !== 'incastro' },
        { sec: 'Misure', id: 'torsione', label: 'Torsione', type: 'num', min: 0, max: 720, step: 15, def: 120, unit: '°', show: p => p.stile !== 'incastro' },
        { sec: 'Misure', id: 'strati', label: 'Strati', type: 'int', min: 3, max: 30, def: 10, show: p => p.stile === 'strati' },
        { sec: 'Misure', id: 'alterna', label: 'Strati a colori alterni', type: 'bool', def: true, show: p => p.stile === 'strati' },
        { sec: 'Misure', id: 'spessore', label: 'Spessore sagome', type: 'num', min: 1.6, max: 5, step: 0.2, def: 2.4, unit: 'mm', show: p => p.stile === 'incastro' },
        { sec: 'Misure', id: 'tolleranza', label: 'Gioco fessure per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', show: p => p.stile === 'incastro' },
        { sec: 'Misure', id: 'decorazioni', label: 'Palline e stella a colori', type: 'bool', def: true, show: p => p.stile === 'incastro' },
        { sec: 'Misure', id: 'rilievo', label: 'Rilievo decorazioni', type: 'num', min: 0.4, max: 3, step: 0.2, def: 0.8, unit: 'mm', show: p => p.stile === 'incastro' && p.decorazioni },
        { sec: 'Extra', id: 'stella', label: 'Stella in cima', type: 'bool', def: true, show: p => p.stile !== 'incastro' },
        { sec: 'Extra', id: 'base', label: 'Base con scritta', type: 'bool', def: true, show: p => p.stile !== 'incastro' },
        ...textP('Buon Natale', '', 'corsivo', 7, p => p.stile !== 'incastro' && p.base),
        ...markP(false),
        ...colorsP(['Colore 1 · albero', 'Colore 2 · stella, palline, scritta', 'Colore 3 · base']),
        ...markColorsP(3),
      ],
    },
    stella: {
      label: 'Stella',
      params: [
        { sec: 'Stella', id: 'uso', label: 'Uso', type: 'select', def: 'puntale', options: [['puntale', 'Puntale per l\'albero'], ['pendente', 'Da appendere']] },
        { sec: 'Stella', id: 'diametro', label: 'Diametro', type: 'num', min: 30, max: 220, step: 1, def: 110, unit: 'mm' },
        { sec: 'Stella', id: 'punte', label: 'Punte', type: 'int', min: 4, max: 12, def: 5 },
        { sec: 'Stella', id: 'rapporto', label: 'Larghezza punte', type: 'num', min: 25, max: 70, step: 1, def: 42, unit: '%', help: 'Basso = punte sottili, alto = stella paffuta.' },
        { sec: 'Stella', id: 'spessore', label: 'Spessore', type: 'num', min: 8, max: 50, step: 1, def: 22, unit: '%' },
        { sec: 'Attacco', id: 'attacco', label: 'Diametro cima dell\'albero', type: 'num', min: 6, max: 40, step: 0.5, def: 20, unit: 'mm', show: p => p.uso === 'puntale', help: 'Misura il ramo in cima: il tubo si stringe verso l\'alto e si adatta.' },
        { sec: 'Attacco', id: 'lunghezzaAttacco', label: 'Lunghezza tubo', type: 'num', min: 15, max: 90, step: 1, def: 40, unit: 'mm', show: p => p.uso === 'puntale' },
        { sec: 'Attacco', id: 'tolleranza', label: 'Gioco per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', show: p => p.uso === 'puntale' },
        { sec: 'Colori', id: 'col1', label: 'Colore', type: 'color', def: '#e3b341' },
      ],
    },
    bastoncino: {
      label: 'Bastoncino',
      params: [
        { sec: 'Misure', id: 'altezza', label: 'Altezza', type: 'num', min: 80, max: 1000, step: 5, def: 200, unit: 'mm', help: 'Dal fondo alla cima del manico.' },
        { sec: 'Misure', id: 'diametro', label: 'Diametro', type: 'num', min: 10, max: 120, step: 1, def: 30, unit: 'mm', help: 'Del tubo.' },
        { sec: 'Misure', id: 'larghezza', label: 'Larghezza manico', type: 'num', min: 30, max: 500, step: 1, def: 100, unit: 'mm', help: 'Da fuori a fuori della curva. Se è troppo stretta per il diametro viene allargata da sola.' },
        { sec: 'Misure', id: 'punta', label: 'Punta del manico', type: 'num', min: 0, max: 200, step: 1, def: 20, unit: 'mm', help: 'Quanto scende dritta la punta dopo la curva, prima della cupola.' },
        { sec: 'Misure', id: 'fondo', label: 'Fondo', type: 'select', def: 'tondo', options: [['tondo', 'Arrotondato'], ['piatto', 'Piatto']] },
        { sec: 'Strisce', id: 'pezzi', label: 'Pezzi', type: 'int', min: 2, max: 60, def: 10, help: 'Uno per striscia, alternando i due colori. Se il manico ne ha troppo pochi per stampare senza supporti ne vengono aggiunti.' },
        { sec: 'Strisce', id: 'inclinazione', label: 'Inclinazione', type: 'int', min: 0, max: 45, step: 5, def: 30, unit: '°', help: 'Dei tagli: 0 = strisce dritte, più alta = più diagonali.' },
        { sec: 'Strisce', id: 'verso', label: 'Verso', type: 'select', def: 'destra', options: [['destra', 'Verso destra'], ['sinistra', 'Verso sinistra']] },
        { sec: 'Perni', id: 'perni', label: 'Perni per giunzione', type: 'int', min: 0, max: 4, def: 3, help: '0 = niente perni, i pezzi si incollano. Con 2 o più il pezzo non gira.' },
        { sec: 'Perni', id: 'diamPerno', label: 'Diametro perno', type: 'num', min: 1.75, max: 10, step: 0.05, def: 4, unit: 'mm', show: p => p.perni > 0, help: 'Il perno stampato o il tondino che usi (1,75 = filamento).' },
        { sec: 'Perni', id: 'lungPerno', label: 'Lunghezza perno', type: 'num', min: 6, max: 60, step: 1, def: 18, unit: 'mm', show: p => p.perni > 0, help: 'Metà in un pezzo, metà nell\'altro. Se i fori non ci stanno vengono accorciati da soli.' },
        { sec: 'Perni', id: 'gioco', label: 'Gioco fori per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', show: p => p.perni > 0, help: 'Il foro è più largo del perno di questo su ogni lato. Se il perno entra duro aumentalo, se balla diminuiscilo.' },
        { sec: 'Perni', id: 'stampaPerni', label: 'Perni nel file', type: 'bool', def: true, show: p => p.perni > 0, help: 'Spento se usi tondino o filamento tagliato a misura.' },
        { sec: 'Stampa', id: 'quali', label: 'Pezzi nel file', type: 'select', def: 'tutti', options: [['tutti', 'Tutti'], ['c1', 'Solo colore 1 (e perni)'], ['c2', 'Solo colore 2']],
          help: 'Con una stampante a un colore stampi prima tutti i pezzi di un colore, poi gli altri.' },
        { sec: 'Colori', id: 'col1', label: 'Colore 1', type: 'color', def: '#c62828' },
        { sec: 'Colori', id: 'col2', label: 'Colore 2', type: 'color', def: '#f4f4f2' },
      ],
    },
    casetta: {
      label: 'Casetta',
      params: [
        { sec: 'Casa', id: 'stile', label: 'Casa', type: 'select', def: 'zenzero', options: [['zenzero', 'Casetta di pan di zenzero'], ['baita', 'Baita di montagna'], ['chiesa', 'Chiesetta con campanile'], ['bottega', 'Bottega con insegna'], ['nordica', 'Casa nordica'], ['capanna', 'Capanna del presepe'], ['babbo', 'Casa di Babbo Natale']],
          help: 'Un kit da montare: tutti i pezzi su una cartolina piatta, come le stampate dei modellini. Si staccano e si incastrano senza colla. La capanna ha la facciata aperta per le statuine.',
          onSet: (k, v) => { const t = String(v.insegna || '').trim(); return k === 'babbo' && (!t || t === 'Dolci') ? { insegna: 'Polo Nord' } : k === 'bottega' && (!t || t === 'Polo Nord') ? { insegna: 'Dolci' } : null; } },
        { sec: 'Casa', id: 'cartello', label: 'Cartello', type: 'select', def: 'scritta', options: [['scritta', 'Con la scritta'], ['vuoto', 'Senza scritta, con una stella'], ['no', 'Niente cartello']], show: p => p.stile === 'babbo', help: 'Il cartello sopra il portone. Sulle case piccole le lettere vengono minuscole: meglio senza scritta o niente cartello, e nel timpano resta la stella.' },
        { sec: 'Casa', id: 'insegna', label: 'Insegna', type: 'text', def: 'Dolci', placeholder: 'es. Panetteria', show: p => p.stile === 'bottega' || (p.stile === 'babbo' && (p.cartello || 'scritta') === 'scritta'), help: 'Nella casa di Babbo Natale è la scritta del cartello sopra il portone.' },
        { sec: 'Casa', id: 'variante', label: 'Variante', type: 'int', min: 1, max: 99, def: 1, help: 'Cambia la neve che cola, i fiocchi sparsi e i sassi del vialetto.' },
        { sec: 'Misure', id: 'larghezza', label: 'Larghezza', type: 'num', min: 30, max: 120, step: 1, def: 50, unit: 'mm', help: 'La facciata.' },
        { sec: 'Misure', id: 'profondita', label: 'Profondità', type: 'num', min: 30, max: 120, step: 1, def: 44, unit: 'mm', help: 'I fianchi. Per un lumino LED da 38 mm dentro servono almeno 44 mm di larghezza e di profondità.' },
        { sec: 'Misure', id: 'altezza', label: 'Altezza pareti', type: 'num', min: 25, max: 120, step: 1, def: 40, unit: 'mm', help: 'Fino all\'inizio del tetto.' },
        { sec: 'Misure', id: 'pendenza', label: 'Pendenza tetto', type: 'int', min: 0, max: 62, step: 1, def: 0, unit: '°', help: '0 = quella della casa scelta (la nordica è la più ripida, la baita la più bassa).' },
        { sec: 'Decorazioni', id: 'tetto', label: 'Tetto', type: 'select', def: 'auto', options: [['auto', 'Come la casa'], ['mattoni', 'Mattoncini'], ['tegole', 'Tegole a scaglie'], ['assi', 'Scandole di legno'], ['neve', 'Coperto di neve'], ['liscio', 'Liscio']] },
        { sec: 'Decorazioni', id: 'pareti', label: 'Pareti', type: 'select', def: 'auto', options: [['auto', 'Come la casa'], ['liscio', 'Lisce'], ['assi', 'Assi di legno'], ['mattoni', 'Mattoni in basso'], ['pietra', 'Pietre agli angoli']] },
        { sec: 'Decorazioni', id: 'ornamento', label: 'Nel timpano', type: 'select', def: 'auto', options: [['auto', 'Come la casa'], ['cuore', 'Cuore traforato'], ['stella', 'Stella traforata'], ['tondo', 'Finestra tonda'], ['rosone', 'Rosone'], ['fiocco', 'Fiocco di neve'], ['ghirlanda', 'Ghirlanda'], ['nessuno', 'Niente']] },
        { sec: 'Decorazioni', id: 'camino', label: 'Camino', type: 'select', def: 'auto', options: [['auto', 'Come la casa'], ['si', 'Sì'], ['fumo', 'Sì, che fuma'], ['no', 'No']], help: 'Quattro pezzetti a incastro che stanno a cavallo del colmo, con le linguette nelle falde. Come la casa: c\'è nella baita e nella casa di Babbo Natale.' },
        { sec: 'Decorazioni', id: 'sparsi', label: 'Sparsi sui muri', type: 'select', def: 'auto', options: [['auto', 'Come la casa'], ['fiocchi', 'Fiocchi di neve'], ['stelle', 'Stelline traforate'], ['cuori', 'Cuoricini'], ['nessuno', 'Niente']] },
        { sec: 'Decorazioni', id: 'foroLuci', label: 'Foro per una lucina', type: 'bool', def: false, help: 'Un foro in basso sul retro per infilare da dietro una lucina del filo di luci di Natale, al posto del lumino o insieme.' },
        { sec: 'Decorazioni', id: 'foroLuciD', label: 'Diametro del foro', type: 'num', min: 3, max: 16, step: 0.5, def: 7, unit: 'mm', show: p => p.foroLuci, help: 'Misura la lampadina della tua fila di luci e aggiungi mezzo millimetro: deve entrare la lampadina e restare fuori il portalampada. Le lucine classiche stanno in 6-7 mm.' },
        { sec: 'Decorazioni', id: 'neve', label: 'Neve sui bordi', type: 'bool', def: true, help: 'Glassa che cola dai timpani, ghiaccioli sulla gronda, bordo di neve sulla base.' },
        { sec: 'Decorazioni', id: 'finestre', label: 'Finestre', type: 'select', def: 'traforate', options: [['traforate', 'Traforate'], ['disegnate', 'Solo disegnate']], help: 'Traforate: con un lumino LED dentro si illuminano.' },
        { sec: 'Accessori', id: 'alberi', label: 'Alberi', type: 'int', min: 0, max: 2, def: 2, help: 'Davanti, agli angoli della casa. La base sta stretta attorno alla casa e si allunga solo davanti, quanto serve per gli accessori.' },
        { sec: 'Accessori', id: 'pupazzo', label: 'Pupazzo di neve', type: 'bool', def: true },
        { sec: 'Accessori', id: 'regalo', label: 'Pacco regalo', type: 'bool', def: true },
        { sec: 'Accessori', id: 'staccionata', label: 'Staccionata', type: 'bool', def: false, help: 'Due pezzi sul bordo davanti, col cancello aperto sul vialetto. La base diventa un po\' più profonda.' },
        { sec: 'Accessori', id: 'lampione', label: 'Lampione', type: 'bool', def: false, help: 'A strisce come un bastoncino di zucchero, accanto al vialetto.' },
        { sec: 'Spessori', id: 'spessore', label: 'Spessore pezzi', type: 'num', min: 1.2, max: 3, step: 0.2, def: 1.6, unit: 'mm', help: 'Senza lo strato colorato. Gli incastri sono fatti su questa misura.' },
        layerP({ sec: 'Spessori', id: 'strato', label: 'Strato colorato', min: 0.2, max: 1.2, def: 0.4, help: 'Lo strato delle decorazioni sopra i pezzi: multipli dell\'altezza dello strato (0,2 · 0,4 · 0,56…). Con una stampante a un colore cambi filamento lì.' }),
        { sec: 'Spessori', id: 'incastro', label: 'Incastro degli angoli', type: 'select', def: 'scorrimento', options: [['scorrimento', 'A scorrimento'], ['pettine', 'A pettine']], help: 'A scorrimento: fessure fino a metà parete, le pareti si incrociano e sporgono un poco agli angoli. Robusto e facile da montare anche sottile. A pettine: angoli a filo con i denti, serve più precisione (almeno 1,6 mm).' },
        { sec: 'Spessori', id: 'gioco', label: 'Gioco per lato', type: 'num', min: 0, max: 0.5, step: 0.05, def: 0.15, unit: 'mm', help: 'Lo spazio su ogni lato di fessure e denti. Prova prima con "Solo prova incastri": se entrano duri aumentalo di 0,05, se ballano diminuiscilo.' },
        { sec: 'Spessori', id: 'prova', label: 'Solo prova incastri', type: 'bool', def: false, help: 'Stampa solo l\'incastro: due o tre pezzetti sciolti, pochi minuti. Provi il gioco prima di stampare tutto.' },
        { sec: 'Cartolina', id: 'telaio', label: 'Telaio da kit', type: 'bool', def: true, help: 'I pezzi attaccati a un telaio con canali sottili da spezzare. Spento: pezzi sciolti.' },
        { sec: 'Cartolina', id: 'canale', label: 'Altezza canali', type: 'num', min: 0.4, max: 1.6, step: 0.2, def: 0.8, unit: 'mm', show: p => p.telaio, help: 'Più bassi si staccano più facilmente.' },
        { sec: 'Cartolina', id: 'piatto', label: 'Piatto della stampante', type: 'num', min: 150, max: 400, step: 1, def: 220, unit: 'mm', help: 'Lato del piatto: se i pezzi non ci stanno la cartolina si divide in due.' },
        ...textP('Buon Natale', '', 'corsivo', 9, p => p.telaio && !p.prova).filter(q => q.id !== 'rilievoTesto'),
        ...markP(false, p => p.telaio && !p.prova && String(p.scritta || '').trim() !== ''),
        { sec: 'Anteprima', id: 'anteprima', label: 'Mostra', type: 'select', def: 'montata', options: [['montata', 'Cartolina e casetta montata'], ['cartolina', 'Solo la cartolina']], help: 'La casetta montata è solo da guardare: nel file va la cartolina.' },
        ...colorsP(['Colore 1 · pezzi', 'Colore 2 · decorazioni']).map(q => q.id === 'col1' ? Object.assign(q, { def: '#c62828' }) : q.id === 'col2' ? Object.assign(q, { def: '#f4f4f2' }) : q.id === 'tavolozza' ? Object.assign(q, { def: 'neve', options: [['neve', 'Rosso e bianco'], ...q.options], onSet: (k, v) => (k === 'neve' ? { col1: '#c62828', col2: '#f4f4f2' } : q.onSet(k, v)) }) : q),
        ...markColorsP(2),
      ],
    },
    lanternakit: {
      label: 'Lanterna kit',
      params: [
        { sec: 'Lanterna', id: 'lato', label: 'Lato', type: 'num', min: 44, max: 120, step: 1, def: 50, unit: 'mm', help: 'Quattro pannelli con gli angoli a pettine, da montare sulla base. Per un lumino LED da 38 mm almeno 44 mm.' },
        { sec: 'Lanterna', id: 'altezza', label: 'Altezza', type: 'num', min: 50, max: 200, step: 1, def: 88, unit: 'mm', help: 'Con il piatto da 220 tutto in una cartolina fino a circa 50 × 90 mm a scorrimento, 56 × 90 a pettine.' },
        ...[['scena1', 'Pannello 1', 'villaggio'], ['scena2', 'Pannello 2', 'bosco'], ['scena3', 'Pannello 3', 'slitta'], ['scena4', 'Pannello 4', 'fiocchi']].map(([id, label, def]) => ({ sec: 'Scene', id, label, type: 'select', def,
          options: [['villaggio', 'Paesino'], ['bosco', 'Bosco'], ['slitta', 'Renne e luna'], ['fiocchi', 'Fiocchi di neve'], ['stelle', 'Luna e stelle'], ['cuori', 'Cuori']] })),
        { sec: 'Scene', id: 'variante', label: 'Variante', type: 'int', min: 1, max: 99, def: 1, help: 'Cambia dove cadono stelle, fiocchi e cuori.' },
        { sec: 'Scene', id: 'manico', label: 'Manico per appenderla', type: 'bool', def: true },
        { sec: 'Spessori', id: 'spessore', label: 'Spessore pezzi', type: 'num', min: 1.2, max: 3, step: 0.2, def: 1.6, unit: 'mm', help: 'Senza lo strato colorato. Gli incastri sono fatti su questa misura.' },
        layerP({ sec: 'Spessori', id: 'strato', label: 'Strato colorato', min: 0.2, max: 1.2, def: 0.4, help: 'Lo strato delle decorazioni sopra i pezzi. Con una stampante a un colore cambi filamento lì.' }),
        { sec: 'Spessori', id: 'incastro', label: 'Incastro degli angoli', type: 'select', def: 'scorrimento', options: [['scorrimento', 'A scorrimento'], ['pettine', 'A pettine']], help: 'A scorrimento: fessure fino a metà parete, le pareti si incrociano e sporgono un poco agli angoli. Robusto e facile da montare anche sottile. A pettine: angoli a filo con i denti, serve più precisione (almeno 1,6 mm).' },
        { sec: 'Spessori', id: 'gioco', label: 'Gioco per lato', type: 'num', min: 0, max: 0.5, step: 0.05, def: 0.15, unit: 'mm', help: 'Lo spazio su ogni lato di fessure e denti. Prova prima con "Solo prova incastri": se entrano duri aumentalo di 0,05, se ballano diminuiscilo.' },
        { sec: 'Spessori', id: 'prova', label: 'Solo prova incastri', type: 'bool', def: false, help: 'Stampa solo l\'incastro: due o tre pezzetti sciolti, pochi minuti. Provi il gioco prima di stampare tutto.' },
        { sec: 'Cartolina', id: 'telaio', label: 'Telaio da kit', type: 'bool', def: true, help: 'I pezzi attaccati a un telaio con canali sottili da spezzare. Spento: pezzi sciolti.' },
        { sec: 'Cartolina', id: 'canale', label: 'Altezza canali', type: 'num', min: 0.4, max: 1.6, step: 0.2, def: 0.8, unit: 'mm', show: p => p.telaio },
        { sec: 'Cartolina', id: 'piatto', label: 'Piatto della stampante', type: 'num', min: 150, max: 400, step: 1, def: 220, unit: 'mm', help: 'Se i pezzi non ci stanno la cartolina si divide in due.' },
        ...textP('Buon Natale', '', 'corsivo', 9, p => p.telaio && !p.prova).filter(q => q.id !== 'rilievoTesto'),
        ...markP(false, p => p.telaio && !p.prova && String(p.scritta || '').trim() !== ''),
        { sec: 'Anteprima', id: 'anteprima', label: 'Mostra', type: 'select', def: 'montata', options: [['montata', 'Cartolina e lanterna montata'], ['cartolina', 'Solo la cartolina']], help: 'La lanterna montata è solo da guardare: nel file va la cartolina.' },
        ...colorsP(['Colore 1 · pezzi', 'Colore 2 · decorazioni']).map(q => q.id === 'col1' ? Object.assign(q, { def: '#1d4e89' }) : q.id === 'col2' ? Object.assign(q, { def: '#f4f4f2' }) : q.id === 'tavolozza' ? Object.assign(q, { def: 'notte', options: [['notte', 'Blu notte e bianco'], ...q.options], onSet: (k, v) => (k === 'notte' ? { col1: '#1d4e89', col2: '#f4f4f2' } : q.onSet(k, v)) }) : q),
        ...markColorsP(2),
      ],
    },
    alberokit: {
      label: 'Albero kit',
      params: [
        { sec: 'Albero', id: 'altezza', label: 'Altezza', type: 'num', min: 60, max: 250, step: 1, def: 120, unit: 'mm', help: 'Tre sagome che si incrociano a 60° (sei rami) su una base tonda. Oltre 125 mm serve un piatto più grande di 220.' },
        { sec: 'Albero', id: 'stella', label: 'Stella in cima', type: 'bool', def: true },
        { sec: 'Albero', id: 'neve', label: 'Neve sui rami', type: 'bool', def: true },
        { sec: 'Albero', id: 'festoni', label: 'Festoni', type: 'bool', def: true },
        { sec: 'Albero', id: 'palline', label: 'Palline', type: 'bool', def: true },
        { sec: 'Albero', id: 'variante', label: 'Variante', type: 'int', min: 1, max: 99, def: 1, help: 'Cambia dove cadono le palline.' },
        { sec: 'Spessori', id: 'spessore', label: 'Spessore pezzi', type: 'num', min: 1.4, max: 3, step: 0.2, def: 2, unit: 'mm', help: 'Senza lo strato colorato. 2 mm rendono l\'albero bello rigido.' },
        layerP({ sec: 'Spessori', id: 'strato', label: 'Strato colorato', min: 0.2, max: 1.2, def: 0.4, help: 'Lo strato delle decorazioni sopra i pezzi. Con una stampante a un colore cambi filamento lì.' }),
        { sec: 'Spessori', id: 'gioco', label: 'Gioco per lato', type: 'num', min: 0, max: 0.5, step: 0.05, def: 0.15, unit: 'mm', help: 'Lo spazio su ogni lato di fessure e denti. Prova prima con "Solo prova incastri": se entrano duri aumentalo di 0,05, se ballano diminuiscilo.' },
        { sec: 'Spessori', id: 'prova', label: 'Solo prova incastri', type: 'bool', def: false, help: 'Stampa solo l\'incastro: due o tre pezzetti sciolti, pochi minuti. Provi il gioco prima di stampare tutto.' },
        { sec: 'Cartolina', id: 'telaio', label: 'Telaio da kit', type: 'bool', def: true, help: 'I pezzi attaccati a un telaio con canali sottili da spezzare. Spento: pezzi sciolti.' },
        { sec: 'Cartolina', id: 'canale', label: 'Altezza canali', type: 'num', min: 0.4, max: 1.6, step: 0.2, def: 0.8, unit: 'mm', show: p => p.telaio },
        { sec: 'Cartolina', id: 'piatto', label: 'Piatto della stampante', type: 'num', min: 150, max: 400, step: 1, def: 220, unit: 'mm', help: 'Se i pezzi non ci stanno la cartolina si divide in due.' },
        ...textP('Buon Natale', '', 'corsivo', 9, p => p.telaio && !p.prova).filter(q => q.id !== 'rilievoTesto'),
        ...markP(false, p => p.telaio && !p.prova && String(p.scritta || '').trim() !== ''),
        { sec: 'Anteprima', id: 'anteprima', label: 'Mostra', type: 'select', def: 'montata', options: [['montata', 'Cartolina e albero montato'], ['cartolina', 'Solo la cartolina']], help: 'L\'albero montato è solo da guardare: nel file va la cartolina.' },
        ...colorsP(['Colore 1 · pezzi', 'Colore 2 · decorazioni']).map(q => q.id === 'col1' ? Object.assign(q, { def: '#1f6b3a' }) : q.id === 'col2' ? Object.assign(q, { def: '#f4f4f2' }) : q.id === 'tavolozza' ? Object.assign(q, { def: 'abete', options: [['abete', 'Verde e bianco'], ...q.options], onSet: (k, v) => (k === 'abete' ? { col1: '#1f6b3a', col2: '#f4f4f2' } : q.onSet(k, v)) }) : q),
        ...markColorsP(2),
      ],
    },
    lanterna: {
      label: 'Lanterna',
      params: [
        { sec: 'Forma', id: 'forma', label: 'Forma', type: 'select', def: 'tonda', options: [['tonda', 'Tonda'], ['esagonale', 'Esagonale']] },
        { sec: 'Forma', id: 'diametro', label: 'Diametro', type: 'num', min: 60, max: 180, step: 1, def: 80, unit: 'mm' },
        { sec: 'Forma', id: 'altezza', label: 'Altezza', type: 'num', min: 60, max: 250, step: 1, def: 110, unit: 'mm' },
        { sec: 'Forma', id: 'parete', label: 'Parete', type: 'num', min: 1.2, max: 4, step: 0.4, def: 2, unit: 'mm' },
        { sec: 'Motivi', id: 'disegno', label: 'Motivo traforato', type: 'select', def: 'stelle', options: [['stelle', 'Stelle'], ['fiocchi', 'Fiocchi di neve'], ['alberi', 'Alberi'], ['cuori', 'Cuori']] },
        { sec: 'Motivi', id: 'motivo', label: 'Dimensione', type: 'num', min: 8, max: 45, step: 1, def: 18, unit: 'mm' },
        { sec: 'Motivi', id: 'righe', label: 'Righe', type: 'int', min: 1, max: 8, def: 3 },
        { sec: 'Motivi', id: 'perRiga', label: 'Per riga', type: 'int', min: 3, max: 24, def: 7, help: 'Nella esagonale si arrotonda a uno per faccia.' },
        ...textP('Buone Feste', '', 'natalizio', 8),
        ...markP(false),
        { sec: 'Scritta', id: 'stileTesto', label: 'Stile', type: 'select', def: 'rilievo', options: [['rilievo', 'In rilievo'], ['traforata', 'Traforata']], help: 'Traforata: la luce del lumino passa attraverso le lettere.' },
        { sec: 'Lumino', id: 'tolleranza', label: 'Gioco lumino per lato', type: 'num', min: 0, max: 2, step: 0.1, def: 0.3, unit: 'mm', help: 'Per lumini LED da 38 mm: spazio su ogni lato.' },
        ...colorsP(['Colore 1 · lanterna', 'Colore 2 · scritta']),
        ...markColorsP(2),
      ],
    },
    formina: {
      label: 'Formina',
      params: [
        ...shapeP('Forma', 70),
        { sec: 'Formina', id: 'profondita', label: 'Altezza taglio', type: 'num', min: 8, max: 30, step: 1, def: 14, unit: 'mm' },
        { sec: 'Formina', id: 'lama', label: 'Spessore lama', type: 'num', min: 0.4, max: 2, step: 0.2, def: 0.8, unit: 'mm', help: 'Due linee con ugello 0,4 mm: abbastanza sottile per tagliare.' },
        { sec: 'Formina', id: 'flangia', label: 'Bordo per premere', type: 'num', min: 2, max: 10, step: 0.5, def: 4, unit: 'mm' },
        { sec: 'Timbro', id: 'timbro', label: 'Timbro per decorare', type: 'bool', def: true, help: 'Una piastrina che entra nella formina e stampa disegni e scritta sul biscotto.' },
        { sec: 'Timbro', id: 'decorazioni', label: 'Disegni sul timbro', type: 'bool', def: true, show: p => p.timbro },
        ...textP('', '', 'tondo', 8, p => p.timbro || p.forma === 'nome').filter(q => q.id !== 'rilievoTesto'),
        ...markP(true),
        { sec: 'Timbro', id: 'tolleranza', label: 'Gioco timbro per lato', type: 'num', min: 0, max: 1.5, step: 0.1, def: 0.4, unit: 'mm', show: p => p.timbro, help: 'Spazio su ogni lato tra timbro e formina: deve scorrere anche con l\'impasto.' },
        ...colorsP(['Colore 1 · formina', 'Colore 2 · timbro']),
        ...markColorsP(2),
      ],
    },
    mensola: {
      label: 'Reggimensola',
      params: [
        { sec: 'Forma', id: 'tipo', label: 'Rinforzo', type: 'select', menu: true, def: 'triangolo', options: [['triangolo', 'Triangolo pieno'], ['alleggerito', 'Triangolo traforato'], ['diagonale', 'Puntone diagonale'], ['curvo', 'Raccordo curvo'], ['arco', 'Arco'], ['nessuno', 'Nessuno (squadra a L)']],
          help: 'Il triangolo pieno è il più robusto. Senza rinforzo va bene solo per pesi leggeri.' },
        { sec: 'Misure', id: 'profondita', label: 'Profondità (sotto la mensola)', type: 'num', min: 40, max: 400, step: 5, def: 150, unit: 'mm', help: 'Di solito 2/3 della profondità della mensola, o tutta.' },
        { sec: 'Misure', id: 'altezza', label: 'Altezza (sul muro)', type: 'num', min: 30, max: 400, step: 5, def: 120, unit: 'mm' },
        { sec: 'Misure', id: 'larghezza', label: 'Larghezza', type: 'num', min: 10, max: 80, step: 1, def: 25, unit: 'mm' },
        { sec: 'Misure', id: 'spessore', label: 'Spessore', type: 'num', min: 3, max: 15, step: 0.5, def: 7, unit: 'mm' },
        { sec: 'Misure', id: 'rinforzo', label: 'Estensione rinforzo', type: 'int', min: 30, max: 100, step: 5, def: 75, unit: '%', show: p => p.tipo !== 'nessuno', help: 'Quanta parte dei due bracci copre il rinforzo. Sotto resta lo spazio per le viti al muro.' },
        { sec: 'Misure', id: 'labbro', label: 'Labbro in punta', type: 'num', min: 0, max: 20, step: 1, def: 0, unit: 'mm', help: 'Un dentino sulla punta che impedisce alla mensola di scivolare (ottimo per il vetro). 0 = nessuno.' },
        { sec: 'Piastra al muro', id: 'sopra', label: 'Sale sopra la mensola', type: 'num', min: 0, max: 200, step: 5, def: 0, unit: 'mm', help: 'La parte contro il muro continua sopra la mensola, con altre viti al muro: la mensola si appoggia contro la piastra. 0 = non sale.' },
        { sec: 'Piastra al muro', id: 'spMensola', label: 'Spessore della mensola', type: 'num', min: 5, max: 60, step: 1, def: 18, unit: 'mm', show: p => p.sopra > 0, help: 'Serve solo per la mensola d\'esempio nell\'anteprima.' },
        { sec: 'Piastra al muro', id: 'larghPiastra', label: 'Larghezza piastra', type: 'num', min: 10, max: 200, step: 1, def: 25, unit: 'mm', help: 'Larga come la squadra o di più (non meno). Più larga della squadra si stampa sulla schiena.' },
        { sec: 'Viti', id: 'foriMuro', label: 'Viti al muro', type: 'int', min: 0, max: 4, def: 2 },
        { sec: 'Viti', id: 'foriSopra', label: 'Viti al muro sopra la mensola', type: 'int', min: 0, max: 6, def: 2, show: p => p.sopra > 0 },
        { sec: 'Viti', id: 'foriMensola', label: 'Viti sotto la mensola', type: 'int', min: 0, max: 4, def: 1 },
        { sec: 'Viti', id: 'vite', label: 'Diametro vite', type: 'num', min: 2.5, max: 8, step: 0.5, def: 4, unit: 'mm' },
        { sec: 'Viti', id: 'svasati', label: 'Fori svasati', type: 'bool', def: true, help: 'Per viti a testa piana: la testa resta a filo.' },
        { sec: 'Stampa', id: 'copie', label: 'Quante', type: 'int', min: 1, max: 8, def: 2 },
      ],
    },
    mappa: {
      label: 'Quadro mappa',
      params: [
        { sec: 'Luogo', id: 'luogo', label: 'Cerca un luogo', type: 'luogo', def: null },
        { sec: 'Luogo', id: 'latoM', label: 'Lato dell\'area', type: 'num', min: 300, max: 4000, step: 50, def: 1000, unit: 'm', help: 'Quanta città entra nel lato lungo del quadro. 800-1200 m va bene per un centro; con aree grandi restano leggibili solo le strade principali. Dopo lo scarico puoi stringere senza scaricare di nuovo.' },
        { sec: 'Luogo', id: 'scarica', label: 'Scarica mappa', type: 'scarica', def: null },
        { sec: 'Luogo', id: 'fonte', label: 'Dati della mappa', type: 'fonte', def: 'insieme', show: p => !!p.luogo },
        { sec: 'Quadro', id: 'modo', label: 'Come si stampa', type: 'select', menu: true, def: 'strati', options: [['strati', 'Strati da incollare, un colore per foglio'], ['multi', 'Un pezzo solo multicolore (4 filamenti)']],
          help: 'Strati: ogni foglio si stampa con un filamento solo; i palazzi salgono dal fondo e passano nei fori dei fogli, che così si allineano da soli. Multicolore: serve una stampante con AMS, ACE o simili.' },
        { sec: 'Quadro', id: 'forma', label: 'Forma', type: 'select', def: 'rett', options: [['rett', 'Rettangolo'], ['tondo', 'Tondo']] },
        { sec: 'Quadro', id: 'larghezza', label: 'Larghezza', type: 'num', min: 60, max: 600, step: 5, def: 200, unit: 'mm', help: 'Senza la cornice. Se non sta nel piatto si divide da solo in tessere.' },
        { sec: 'Quadro', id: 'altezza', label: 'Altezza', type: 'num', min: 60, max: 600, step: 5, def: 200, unit: 'mm', show: p => p.forma !== 'tondo' },
        { sec: 'Quadro', id: 'base', label: 'Spessore del fondo', type: 'num', min: 0.8, max: 5, step: 0.2, def: 1.6, unit: 'mm' },
        { sec: 'Quadro', id: 'foglio', label: 'Spessore dei fogli', type: 'num', min: 0.4, max: 2, step: 0.2, def: 0.8, unit: 'mm', help: 'Nel multicolore è lo spessore dello strato colorato.' },
        { sec: 'Quadro', id: 'gioco', label: 'Gioco dei fori', type: 'num', min: 0.05, max: 0.5, step: 0.05, def: 0.2, unit: 'mm', show: p => p.modo !== 'multi', help: 'Per lato, tra i palazzi e i fogli. Se i fogli entrano a fatica aumentalo.' },
        { sec: 'Quadro', id: 'piatto', label: 'Lato del piatto', type: 'num', min: 150, max: 400, step: 1, def: 250, unit: 'mm', help: 'Anycubic Kobra S1: 250 mm.' },
        { sec: 'Mappa', id: 'strade', label: 'Strade', type: 'select', def: 'vie', options: [['principali', 'Solo principali'], ['vie', 'Tutte le vie'], ['tutte', 'Anche vialetti e sentieri'], ['nessuna', 'Nessuna']] },
        { sec: 'Mappa', id: 'larghMin', label: 'Strade larghe almeno', type: 'num', min: 0.8, max: 4, step: 0.1, def: 1.2, unit: 'mm', show: p => p.strade !== 'nessuna', help: 'Le strade larghe sono in scala, quelle strette si allargano fino a qui per essere stampabili.' },
        { sec: 'Mappa', id: 'verde', label: 'Verde', type: 'bool', def: true },
        { sec: 'Mappa', id: 'acqua', label: 'Acqua', type: 'bool', def: true },
        { sec: 'Mappa', id: 'palazzi', label: 'Palazzi', type: 'bool', def: true },
        { sec: 'Mappa', id: 'hStd', label: 'Altezza se manca nei dati', type: 'num', min: 3, max: 60, step: 1, def: 10, unit: 'm', show: p => p.palazzi, help: 'Quasi ovunque la maggior parte dei palazzi non ha l\'altezza nella mappa: quelli prendono questa.' },
        { sec: 'Mappa', id: 'exagP', label: 'Esagera i palazzi', type: 'num', min: 0.5, max: 5, step: 0.1, def: 1.5, unit: '×' },
        { sec: 'Mappa', id: 'nord', label: 'Freccia del nord', type: 'bool', def: true, help: 'La mappa ha sempre il nord in alto. La freccia sta nell\'angolo in alto a destra (in cima nel quadro tondo).' },
        { sec: 'Mappa', id: 'colP', label: 'Palazzi del colore', type: 'select', def: 'terreno', options: [['terreno', 'Del terreno'], ['strade', 'Delle strade']], show: p => p.modo === 'multi' && p.palazzi },
        { sec: 'Mappa', id: 'rilievo', label: 'Rilievo del terreno', type: 'bool', def: false, show: p => p.modo === 'multi', help: 'Colline e valli vere sotto la città. C\'è solo nel multicolore: i fogli da incollare sono piatti e non possono seguirle.' },
        { sec: 'Mappa', id: 'exagT', label: 'Esagera il terreno', type: 'num', min: 0.5, max: 8, step: 0.1, def: 1.5, unit: '×', show: p => p.modo === 'multi' && p.rilievo },
        { sec: 'Targhetta', id: 'targhetta', label: 'Targhetta in basso', type: 'bool', def: true },
        { sec: 'Targhetta', id: 'titolo', label: 'Titolo', type: 'text', def: '', placeholder: 'vuoto = nome del luogo', show: p => p.targhetta },
        { sec: 'Targhetta', id: 'sotto', label: 'Riga sotto', type: 'text', def: '', placeholder: 'es. 12 giugno 2021', show: p => p.targhetta },
        { sec: 'Targhetta', id: 'coord', label: 'Coordinate', type: 'bool', def: true, show: p => p.targhetta },
        { sec: 'Targhetta', id: 'altTesto', label: 'Altezza titolo', type: 'num', min: 4, max: 25, step: 0.5, def: 8, unit: 'mm', show: p => p.targhetta },
        { sec: 'Targhetta', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS, show: p => p.targhetta },
        { sec: 'Segnaposto', id: 'segnaposto', label: 'Segnaposto', type: 'select', def: 'cuore', options: [['nessuno', 'Nessuno'], ['cuore', 'Cuore'], ['spilla', 'Spilla']], help: 'Un pezzo a parte da incollare, sul punto cercato.' },
        { sec: 'Segnaposto', id: 'dimSegna', label: 'Dimensione', type: 'num', min: 2, max: 40, step: 0.5, def: 5, unit: 'mm', show: p => p.segnaposto !== 'nessuno', help: 'Sotto i 4 mm è un pezzo minuscolo: usa le pinzette per incollarlo.' },
        { sec: 'Segnaposto', id: 'posSegna', label: 'Posizione', type: 'pad', def: [0, 0], show: p => p.segnaposto !== 'nessuno', help: 'Le frecce lo spostano sul quadro; il centro lo rimette sul punto cercato.' },
        { sec: 'Cornice', id: 'cornice', label: 'Cornice', type: 'bool', def: true },
        { sec: 'Cornice', id: 'largCornice', label: 'Larghezza cornice', type: 'num', min: 6, max: 40, step: 1, def: 14, unit: 'mm', show: p => p.cornice },
        { sec: 'Cornice', id: 'gancio', label: 'Asole per appenderla', type: 'bool', def: true, show: p => p.cornice, help: 'Dietro, per la testa di una vite. La cornice deve essere larga almeno 14 mm.' },
        ...[['colBase', 'Fondo e palazzi', '#f2efe6', p => p.modo !== 'multi'], ['colAcqua', 'Acqua', '#3f7fb5'], ['colVerde', 'Verde', '#6a9a55'], ['colTerreno', 'Terreno', '#d9cfb8'], ['colStrade', 'Strade', '#3b3f45'], ['colCornice', 'Cornice', '#2b2b2b', p => p.modo !== 'multi' && p.cornice], ['colSegna', 'Segnaposto', '#c8322b', p => p.modo !== 'multi' && p.segnaposto !== 'nessuno']]
          .map(([id, label, def, show]) => ({ sec: 'Colori', id, label, type: 'color', def, show, ...(id === 'colStrade' ? { help: 'Nel multicolore cornice e segnaposto prendono il colore delle strade, per restare a 4 filamenti.' } : {}) })),
      ],
    },
    ripiano: {
      label: 'Mensola',
      params: [
        { sec: 'Forma', id: 'tipo', label: 'Tipo', type: 'select', menu: true, def: 'schienale', options: [['schienale', 'MOSSLANDA: labbro dritto e scanalatura'], ['malmback', 'MALMBÄCK: labbro piegato in fuori'], ['piatta', 'Piatta, sui reggimensola']],
          onSet: (k) => (k === 'malmback' ? { labbro: 18, spessoreLabbro: 5, inclLabbro: 35, raccordo: 8 } : k === 'schienale' ? { labbro: 12, spessoreLabbro: 5, raccordo: 6, scanalatura: true } : null),
          help: 'MOSSLANDA e MALMBÄCK hanno lo schienale che sale sopra il piano, con le viti al muro lì in alto. MOSSLANDA: labbro dritto e scanalatura per le cornici. MALMBÄCK (quella in lamiera): piega curva e labbro inclinato in fuori, senza scanalatura. Piatta: solo il piano, da appoggiare sui reggimensola (scheda Reggimensola).' },
        { sec: 'Forma', id: 'forma', label: 'Pianta', type: 'select', def: 'dritta', options: [['dritta', 'Dritta'], ['tonda', 'Angoli davanti arrotondati'], ['curva', 'Davanti ad arco'], ['angolare', 'Ad angolo (su due muri)'], ['quarto', 'Quarto di cerchio (nell\'angolo)']] },
        { sec: 'Misure', id: 'lunghezza', label: 'Lunghezza', type: 'num', min: 60, max: 3000, step: 10, def: 600, unit: 'mm', help: 'Lungo il muro. Ad angolo: sul muro di destra; quarto di cerchio: il lato su ognuno dei due muri.' },
        { sec: 'Misure', id: 'lunghezza2', label: 'Lunghezza sull\'altro muro', type: 'num', min: 60, max: 3000, step: 10, def: 400, unit: 'mm', show: p => p.forma === 'angolare' },
        { sec: 'Misure', id: 'profondita', label: 'Profondità', type: 'num', min: 30, max: 500, step: 5, def: 90, unit: 'mm', show: p => p.forma !== 'quarto', help: 'Dal muro al bordo davanti. La MOSSLANDA è profonda 120 mm.' },
        { sec: 'Misure', id: 'raggioAngoli', label: 'Raggio degli angoli', type: 'num', min: 5, max: 250, step: 1, def: 20, unit: 'mm', show: p => p.forma === 'tonda' },
        { sec: 'Misure', id: 'profLati', label: 'Profondità alle estremità', type: 'num', min: 15, max: 500, step: 5, def: 50, unit: 'mm', show: p => p.forma === 'curva', help: 'L\'arco va da questa profondità, ai lati, alla profondità piena in mezzo.' },
        { sec: 'Misure', id: 'spessore', label: 'Spessore del piano', type: 'num', min: 4, max: 30, step: 0.5, def: 10, unit: 'mm', help: 'Più spesso regge molto di più (il carico cresce col quadrato). Sotto 8 mm niente perni da 4 mm.' },
        { sec: 'Schienale', id: 'altezzaSch', label: 'Sale sopra il piano', type: 'num', min: 15, max: 200, step: 1, def: 35, unit: 'mm', show: p => p.tipo !== 'piatta', help: 'Le viti stanno qui. Più alto = le viti tirano meno (leva più lunga) e la mensola regge di più.' },
        { sec: 'Schienale', id: 'spessoreSch', label: 'Spessore', type: 'num', min: 4, max: 20, step: 0.5, def: 8, unit: 'mm', show: p => p.tipo !== 'piatta' },
        { sec: 'Schienale', id: 'raccordo', label: 'Raccordo con il piano', type: 'num', min: 0, max: 20, step: 1, def: 6, unit: 'mm', show: p => p.tipo !== 'piatta', help: 'Curva nell\'angolo tra piano e schienale: toglie il punto debole dove si spezzerebbe. Almeno metà dello spessore del piano.' },
        { sec: 'Schienale', id: 'viti', label: 'Viti per pezzo', type: 'int', min: 1, max: 6, def: 2, show: p => p.tipo !== 'piatta', help: 'Ogni pezzo si avvita da solo al muro (i pezzi corti sotto 70 mm ne hanno una).' },
        { sec: 'Schienale', id: 'vite', label: 'Diametro vite', type: 'num', min: 3, max: 6, step: 0.5, def: 4, unit: 'mm', show: p => p.tipo !== 'piatta' },
        { sec: 'Schienale', id: 'svasati', label: 'Fori svasati', type: 'bool', def: true, show: p => p.tipo !== 'piatta', help: 'Per viti a testa piana: la testa resta a filo e non tocca i quadri.' },
        { sec: 'Davanti', id: 'labbro', label: 'Labbro davanti', type: 'num', min: 0, max: 80, step: 1, def: 12, unit: 'mm', help: 'Quanto sale il bordo davanti sopra il piano: tiene fermi quadri e libri. 0 = niente labbro.' },
        { sec: 'Davanti', id: 'spessoreLabbro', label: 'Spessore labbro', type: 'num', min: 2, max: 15, step: 0.5, def: 5, unit: 'mm', show: p => p.labbro > 0 },
        { sec: 'Davanti', id: 'inclLabbro', label: 'Inclinazione labbro', type: 'int', min: 0, max: 45, step: 5, def: 35, unit: '°', show: p => p.labbro > 0 && p.tipo === 'malmback', help: 'Quanto il labbro si piega in fuori dalla verticale, come nella MALMBÄCK. Fino a 45° si stampa senza supporti.' },
        { sec: 'Davanti', id: 'sponde', label: 'Labbro anche ai lati', type: 'bool', def: false, show: p => p.labbro > 0, help: 'Il bordo gira anche sulle estremità: niente cade di lato (portaspezie).' },
        { sec: 'Davanti', id: 'scanalatura', label: 'Scanalatura per le cornici', type: 'bool', def: true, show: p => p.labbro > 0 && p.tipo !== 'malmback', help: 'Come nella MOSSLANDA: un solco nel piano dietro il labbro, dove si appoggia il fondo della cornice.' },
        { sec: 'Davanti', id: 'larghScan', label: 'Larghezza scanalatura', type: 'num', min: 2, max: 15, step: 0.5, def: 5, unit: 'mm', show: p => p.labbro > 0 && p.scanalatura && p.tipo !== 'malmback' },
        { sec: 'Davanti', id: 'profScan', label: 'Profondità scanalatura', type: 'num', min: 1, max: 10, step: 0.5, def: 3, unit: 'mm', show: p => p.labbro > 0 && p.scanalatura && p.tipo !== 'malmback' },
        { sec: 'Davanti', id: 'distScan', label: 'Distanza dal labbro', type: 'num', min: 0, max: 60, step: 1, def: 8, unit: 'mm', show: p => p.labbro > 0 && p.scanalatura && p.tipo !== 'malmback' },
        { sec: 'Passacavi', id: 'passacavi', label: 'Foro per i fili', type: 'bool', def: false, help: 'Un foro nel piano per far salire un filo da sotto la mensola (lampada, caricatore, presa sotto). Sta a metà di un pezzo, mai su un giunto.' },
        { sec: 'Passacavi', id: 'dFili', label: 'Diametro', type: 'num', min: 5, max: 60, step: 1, def: 12, unit: 'mm', show: p => p.passacavi, help: 'Per far passare anche la spina misurala: USB circa 15 mm, spina italiana circa 25.' },
        { sec: 'Passacavi', id: 'asola', label: 'Allungato (asola)', type: 'num', min: 0, max: 100, step: 1, def: 0, unit: 'mm', show: p => p.passacavi, help: 'Di quanto si allunga lungo il muro: 0 = foro tondo. Un\'asola fa passare spine larghe o più fili.' },
        { sec: 'Passacavi', id: 'fiDove', label: 'Dove', type: 'select', def: 'centro', show: p => p.passacavi && mensolaPezzi(p) > 1, options: [['centro', 'Al centro della mensola'], ['tutti', 'Uno a metà di ogni pezzo'], ['pezzo', 'A metà di un pezzo a scelta']],
          help: 'Al centro: proprio a metà della mensola; se lì c\'è un giunto, metà foro sta su un pezzo e metà sull\'altro.' },
        { sec: 'Passacavi', id: 'fiPezzo', label: 'Quale pezzo', type: 'select', def: '1', show: p => p.passacavi && mensolaPezzi(p) > 1 && p.fiDove === 'pezzo',
          optionsOf: p => { const n = mensolaPezzi(p); return Array.from({ length: n }, (_, i) => [String(i + 1), `Pezzo ${i + 1}${i === 0 ? ' (a sinistra)' : i === n - 1 ? ' (a destra)' : ''}`]); }, help: 'Guardando la mensola dalla stanza.' },
        { sec: 'Passacavi', id: 'posFili', label: 'Posizione', type: 'select', def: 'muro', show: p => p.passacavi, options: [['muro', 'Vicino al muro'], ['centro', 'A metà profondità']], help: 'Vicino al muro il filo resta nascosto dietro gli oggetti.' },
        { sec: 'Carico', id: 'materiale', label: 'Materiale', type: 'select', def: 'pla', options: [['pla', 'PLA'], ['petg', 'PETG'], ['abs', 'ABS / ASA'], ['placf', 'PLA-CF'], ['petgcf', 'PETG-CF'], ['pacf', 'Nylon PA-CF']],
          help: 'Il carico massimo è per pesi che restano lì anni (la plastica sotto carico si deforma piano piano): conta lo scorrimento, non solo la rottura. PLA in casa va bene; vicino a termosifoni o al sole meglio PETG o ASA.' },
        { sec: 'Carico', id: 'muro', label: 'Muro', type: 'select', def: 'forato', show: p => p.tipo !== 'piatta', options: [['cemento', 'Cemento o mattone pieno'], ['forato', 'Mattone forato'], ['legno', 'Legno'], ['cartongesso', 'Cartongesso (tasselli a farfalla)']], help: 'Quanto reggono le viti nel muro, con i tasselli giusti.' },
        { sec: 'Carico', id: 'reggi', label: 'Reggimensola', type: 'int', min: 0, max: 20, def: 0, show: p => p.tipo === 'piatta', help: '0 = automatico: uno sotto ogni giunto tra i pezzi, uno vicino a ogni estremità e altri se un tratto supera 45 cm. Con un numero se ne aggiungono nei tratti più lunghi.' },
        { sec: 'Stampa', id: 'piatto', label: 'Lato del piatto', type: 'num', min: 150, max: 400, step: 1, def: 250, unit: 'mm', help: 'Anycubic Kobra S1: 250 mm. Se la mensola è più grande si divide in pezzi uniti da perni.' },
        { sec: 'Stampa', id: 'stampa', label: 'Orientamento', type: 'select', def: 'sdraiata', show: p => p.tipo !== 'piatta' && p.forma === 'dritta', options: [['sdraiata', 'Sdraiata (piano sul piatto)'], ['piedi', 'In piedi (sulla faccia di taglio)']],
          help: 'Sdraiata è la più semplice. In piedi gli strati seguono il profilo e lo schienale regge di più, ma i pezzi sono alti (al massimo quanto il piatto) e serve il brim.' },
        { sec: 'Stampa', id: 'gioco', label: 'Gioco dei perni', type: 'num', min: 0, max: 0.5, step: 0.05, def: 0.15, unit: 'mm', help: 'Per lato, nei fori dei perni. Se non entrano aumentalo, se ballano diminuiscilo.' },
      ],
    },
    scaffale: {
      label: 'Scaffale',
      params: [
        { sec: 'Cosa stampare', id: 'cosa', label: 'Cosa stampare', type: 'select', menu: true, def: 'tutto', options: [['tutto', 'Tutto lo scaffale'], ['ripiani', 'Solo i ripiani'], ['fianchi', 'Solo i fianchi (i piedi)'], ['piccoli', 'Solo squadrette e perni'], ['modulo', 'Un ripiano in più, da aggiungere'], ['prova', 'Pezzo di prova degli agganci']],
          help: 'Un ripiano in più: il modulo da infilare sotto la cima di uno scaffale già stampato con le stesse misure. Il pezzo di prova è un angolo piccolo: stampalo per primo.' },
        { sec: 'Misure', id: 'larghezza', label: 'Larghezza', type: 'num', min: 100, max: 1500, step: 10, def: 400, unit: 'mm', help: 'Oltre il piatto si divide in campate, con un fianco in più sotto ogni giunto. Fino a 240 mm è una campata sola e consuma molto meno.' },
        { sec: 'Misure', id: 'profondita', label: 'Profondità', type: 'num', min: 80, max: 240, step: 5, def: 160, unit: 'mm' },
        { sec: 'Misure', id: 'ripiani', label: 'Numero di ripiani', type: 'int', min: 2, max: 8, def: 3, show: p => p.cosa !== 'modulo', help: 'Puoi aggiungerne altri dopo, senza ristampare quelli che hai.' },
        { sec: 'Misure', id: 'primo', label: 'Altezza del primo ripiano', type: 'num', min: 50, max: 200, step: 5, def: 80, unit: 'mm', show: p => p.cosa !== 'modulo', help: 'Da terra alla faccia di sopra. Da 66 mm in su ci stanno le squadrette.' },
        { sec: 'Misure', id: 'uguali', label: 'Ripiani a distanze uguali', type: 'bool', def: true, show: p => p.cosa !== 'modulo' },
        { sec: 'Misure', id: 'distanza', label: 'Distanza tra i ripiani', type: 'num', min: 100, max: 500, step: 5, def: 190, unit: 'mm', show: p => p.uguali || p.cosa === 'modulo', help: 'Da una faccia di sopra all\'altra: lo spazio libero è circa 35 mm in meno ai lati e 16 in mezzo. Oltre 215 mm circa ogni montante si divide in due pezzi.' },
        ...[1, 2, 3, 4, 5, 6, 7].map(i => ({ sec: 'Misure', id: 'dist' + i, label: `Dal ripiano ${i} al ${i + 1}`, type: 'num', min: 100, max: 500, step: 5, def: 190, unit: 'mm', show: p => !p.uguali && p.cosa !== 'modulo' && p.ripiani > i })),
        { sec: 'Ripiani', id: 'superficie', label: 'Superficie', type: 'select', def: 'griglia', options: [['griglia', 'A griglia (più leggera)'], ['piena', 'Piano chiuso']] },
        { sec: 'Ripiani', id: 'spessore', label: 'Spessore del piano', type: 'num', min: 1.2, max: 4, step: 0.2, def: 1.6, unit: 'mm' },
        { sec: 'Ripiani', id: 'bordo', label: 'Altezza del bordo', type: 'num', min: 16, max: 30, step: 1, def: 16, unit: 'mm', help: 'È il bordo, con le nervature sotto, che porta il peso. Da 16 a 20 mm il carico quasi raddoppia con pochi grammi in più.' },
        { sec: 'Agganci', id: 'aggancio', label: 'Tipo', type: 'select', def: 'viti', options: [['viti', 'Viti e dadi'], ['esagono', 'Perni esagonali stampati']], onSet: (k, v) => ({ montante: k === 'viti' ? { M3: 18, M4: 22, M5: 28 }[v.vite] : +v.esagono === 10 ? 20 : 18 }), help: 'Viti: si smonta e si allunga quando vuoi. Perni: niente ferramenta, le squadrette si incollano.' },
        { sec: 'Agganci', id: 'vite', label: 'Viti', type: 'select', def: 'M3', show: p => p.aggancio === 'viti', options: [['M3', 'M3 a testa svasata'], ['M4', 'M4 a testa svasata'], ['M5', 'M5 a testa svasata']], onSet: (k) => ({ montante: { M3: 18, M4: 22, M5: 28 }[k] }), help: 'Quante e quanto lunghe è scritto nel riquadro misure. Cambiando vite cambia anche la larghezza dei montanti.' },
        { sec: 'Agganci', id: 'esagono', label: 'Perni', type: 'select', def: '6', show: p => p.aggancio === 'esagono', options: [['6', 'Esagono 6 mm'], ['8', 'Esagono 8 mm'], ['10', 'Esagono 10 mm']], onSet: (k) => ({ montante: +k === 10 ? 20 : 18 }) },
        { sec: 'Agganci', id: 'gioco', label: 'Gioco dei perni', type: 'num', min: 0, max: 0.5, step: 0.05, def: 0.15, unit: 'mm', show: p => p.aggancio === 'esagono', help: 'Per lato. Se non entrano aumentalo, se ballano diminuiscilo: provalo con il pezzo di prova.' },
        { sec: 'Montanti', id: 'montante', label: 'Larghezza montanti', type: 'num', min: 16, max: 40, step: 1, def: 18, unit: 'mm', help: 'Vuoti dentro, con nervature, aperti verso l\'interno dello scaffale.' },
        { sec: 'Montanti', id: 'squadrette', label: 'Squadrette dietro', type: 'bool', def: true, help: 'Triangoli piatti sul ripiano più basso e su quello in cima: impediscono allo scaffale di sbandare di lato.' },
        { sec: 'Montanti', id: 'muro', label: 'Fori per il muro', type: 'bool', def: true, help: 'Una linguetta sotto il ripiano in cima, per una vite da 4-5 mm a testa svasata per campata: non si ribalta.' },
        { sec: 'Stampa', id: 'materiale', label: 'Materiale', type: 'select', def: 'pla', options: [['pla', 'PLA'], ['petg', 'PETG'], ['abs', 'ABS / ASA'], ['placf', 'PLA-CF'], ['petgcf', 'PETG-CF'], ['pacf', 'Nylon PA-CF']], help: 'Serve per il peso e per il carico.' },
        { sec: 'Stampa', id: 'piatto', label: 'Lato del piatto', type: 'num', min: 150, max: 400, step: 1, def: 250, unit: 'mm', help: 'Anycubic Kobra S1: 250 mm.' },
      ],
    },
    gancio: {
      label: 'Gancio',
      params: [
        { sec: 'Tipo', id: 'tipo', label: 'Tipo', type: 'select', menu: true, def: 'muro', options: [['muro', 'A muro (anche appendiabiti)'], ['porta', 'Sopra porta o anta'], ['tubo', 'Per tubo o bastone'], ['esse', 'A S']] },
        { sec: 'Gancio', id: 'numero', label: 'Numero di ganci', type: 'int', min: 1, max: 10, def: 1, show: p => p.tipo === 'muro' || p.tipo === 'porta' },
        { sec: 'Gancio', id: 'interasse', label: 'Distanza tra i ganci', type: 'num', min: 15, max: 200, step: 1, def: 60, unit: 'mm', show: p => (p.tipo === 'muro' || p.tipo === 'porta') && p.numero > 1 },
        { sec: 'Gancio', id: 'larghezza', label: 'Larghezza gancio', type: 'num', min: 6, max: 60, step: 1, def: 15, unit: 'mm' },
        { sec: 'Gancio', id: 'larghPiastra', label: 'Larghezza piastra', type: 'num', min: 0, max: 400, step: 1, def: 0, unit: 'mm', show: p => p.tipo === 'muro' || p.tipo === 'porta',
          help: 'A muro: la piastra contro il muro. Sopra porta: il ponte che si appoggia sulla porta. 0 = automatica (quanto serve per i ganci e per viti o magneti). I ganci restano centrati.' },
        { sec: 'Gancio', id: 'spessoreG', label: 'Spessore gancio', type: 'num', min: 2.5, max: 15, step: 0.5, def: 6, unit: 'mm' },
        { sec: 'Gancio', id: 'sporgenza', label: 'Sporgenza', type: 'num', min: 8, max: 150, step: 1, def: 40, unit: 'mm', show: p => p.tipo !== 'esse', help: 'Quanto esce il gancio prima di curvare.' },
        { sec: 'Gancio', id: 'raggio', label: 'Raggio curva', type: 'num', min: 3, max: 40, step: 0.5, def: 10, unit: 'mm', show: p => p.tipo !== 'esse' },
        { sec: 'Gancio', id: 'punta', label: 'Altezza punta', type: 'num', min: 4, max: 80, step: 1, def: 18, unit: 'mm', show: p => p.tipo !== 'esse', help: 'Quanto sale la punta: più alta, meno le cose scivolano via.' },
        { sec: 'Gancio', id: 'inclinazione', label: 'Inclinazione', type: 'int', min: 0, max: 45, step: 5, def: 0, unit: '°', show: p => p.tipo === 'muro' || p.tipo === 'porta', help: 'Il braccio sale verso l\'alto.' },
        { sec: 'Gancio', id: 'aperturaSopra', label: 'Apertura sopra', type: 'num', min: 8, max: 100, step: 1, def: 25, unit: 'mm', show: p => p.tipo === 'esse' },
        { sec: 'Gancio', id: 'aperturaSotto', label: 'Apertura sotto', type: 'num', min: 8, max: 100, step: 1, def: 30, unit: 'mm', show: p => p.tipo === 'esse' },
        { sec: 'Gancio', id: 'gambo', label: 'Lunghezza gambo', type: 'num', min: 0, max: 200, step: 1, def: 30, unit: 'mm', show: p => p.tipo === 'esse' || p.tipo === 'tubo' },
        { sec: 'Gancio', id: 'pomello', label: 'Pallino in punta', type: 'bool', def: true, help: 'Punta arrotondata: non graffia e non strappa i vestiti.' },
        { sec: 'Piastra', id: 'altezzaP', label: 'Altezza piastra', type: 'num', min: 15, max: 200, step: 1, def: 50, unit: 'mm', show: p => p.tipo === 'muro' },
        { sec: 'Piastra', id: 'spessoreP', label: 'Spessore piastra', type: 'num', min: 2, max: 12, step: 0.5, def: 5, unit: 'mm', show: p => p.tipo === 'muro' },
        { sec: 'Piastra', id: 'fissaggio', label: 'Fissaggio', type: 'select', def: 'viti', options: [['viti', 'Viti'], ['biadesivo', 'Biadesivo'], ['magneti', 'Magneti']], show: p => p.tipo === 'muro' },
        { sec: 'Piastra', id: 'viti', label: 'Viti', type: 'int', min: 1, max: 8, def: 2, show: p => p.tipo === 'muro' && p.fissaggio === 'viti' },
        { sec: 'Piastra', id: 'vite', label: 'Diametro vite', type: 'num', min: 2.5, max: 8, step: 0.5, def: 4, unit: 'mm', show: p => p.tipo === 'muro' && p.fissaggio === 'viti' },
        { sec: 'Piastra', id: 'svasati', label: 'Fori svasati', type: 'bool', def: true, show: p => p.tipo === 'muro' && p.fissaggio === 'viti' },
        { sec: 'Piastra', id: 'numMag', label: 'Magneti', type: 'int', min: 1, max: 8, def: 2, show: p => p.tipo === 'muro' && p.fissaggio === 'magneti' },
        { sec: 'Piastra', id: 'magnete', label: 'Diametro magnete', type: 'num', min: 4, max: 25, step: 0.5, def: 10, unit: 'mm', show: p => p.tipo === 'muro' && p.fissaggio === 'magneti' },
        { sec: 'Piastra', id: 'magneteH', label: 'Altezza magnete', type: 'num', min: 1, max: 6, step: 0.5, def: 3, unit: 'mm', show: p => p.tipo === 'muro' && p.fissaggio === 'magneti' },
        { sec: 'Porta', id: 'porta', label: 'Spessore porta o anta', type: 'num', min: 5, max: 70, step: 0.5, def: 40, unit: 'mm', show: p => p.tipo === 'porta', help: 'Misuralo con il metro in cima alla porta. Funziona anche sul bordo di una mensola o di un\'anta.' },
        { sec: 'Porta', id: 'ponte', label: 'Spessore sopra la porta', type: 'num', min: 1.2, max: 6, step: 0.2, def: 2.4, unit: 'mm', show: p => p.tipo === 'porta', help: 'Deve passare nella fessura tra porta e telaio.' },
        { sec: 'Porta', id: 'esterno', label: 'Lato esterno', type: 'num', min: 8, max: 120, step: 1, def: 25, unit: 'mm', show: p => p.tipo === 'porta', help: 'Quanto scende dal lato opposto ai ganci.' },
        { sec: 'Porta', id: 'interno', label: 'Lato dei ganci', type: 'num', min: 15, max: 300, step: 1, def: 70, unit: 'mm', show: p => p.tipo === 'porta' },
        { sec: 'Porta', id: 'prova', label: 'Solo prova aggancio', type: 'bool', def: false, show: p => p.tipo === 'porta', help: 'Stampa solo la parte che abbraccia la porta: striscia di 10 mm, senza ganci, pochi minuti. Provala sulla porta e regola il gioco prima di stampare il gancio.' },
        { sec: 'Tubo', id: 'tubo', label: 'Diametro tubo', type: 'num', min: 6, max: 60, step: 0.5, def: 25, unit: 'mm', show: p => p.tipo === 'tubo' },
        { sec: 'Tubo', id: 'apertura', label: 'Apertura', type: 'int', min: 60, max: 98, step: 1, def: 85, unit: '%', show: p => p.tipo === 'tubo', help: 'Larghezza dell\'imbocco rispetto al tubo: più bassa, più forte lo scatto.' },
        { sec: 'Stampa', id: 'tolleranza', label: 'Gioco per lato', type: 'num', min: 0, max: 2, step: 0.1, def: 0.2, unit: 'mm', show: p => p.tipo === 'porta' || p.tipo === 'tubo' || (p.tipo === 'muro' && p.fissaggio === 'magneti'), help: 'Spazio su ogni lato attorno a porta, tubo o magneti.' },
        { sec: 'Stampa', id: 'stampa', label: 'Orientamento', type: 'select', def: 'fianco', options: [['fianco', 'Sul fianco'], ['schiena', 'Sulla schiena']], show: p => p.tipo === 'muro',
          help: 'Sul fianco gli strati seguono la curva: il gancio è molto più robusto. Sulla schiena è più comodo con tanti ganci.' },
      ],
    },
    vite: {
      label: 'Vite',
      params: [
        ...threadP(30),
        ...headP([...HEAD_OPTS, ['nessuna', 'Senza testa']], 'esagonale'),
        ...threadTail(SCREW_PRINT),
      ],
    },
    bullone: {
      label: 'Bullone',
      params: [
        ...threadP(40),
        ...headP(HEAD_OPTS, 'esagonale'),
        { sec: 'Dado e rondelle', id: 'dado', label: 'Dado', type: 'select', def: 'esagonale', options: [['esagonale', 'Esagonale'], ['zigrinato', 'Zigrinato'], ['alette', 'Ad alette']] },
        { sec: 'Dado e rondelle', id: 'dadoAlto', label: 'Dado alto', type: 'bool', def: false, help: 'Una volta e mezza l\'altezza normale: più filetti in presa, più resistente.' },
        { sec: 'Dado e rondelle', id: 'rondelle', label: 'Rondelle', type: 'select', def: '1', options: [['0', 'Nessuna'], ['1', 'Una'], ['2', 'Due']] },
        ...threadTail(SCREW_PRINT),
      ],
    },
    perno: {
      label: 'Perno',
      params: [
        { sec: 'Tipo', id: 'tipo', label: 'Tipo di perno', type: 'select', def: 'scatto', options: [['scatto', 'A scatto'], ['cilindrico', 'Spina liscia'], ['testa', 'Con testa']],
          help: 'A scatto: si infila nel foro e si aggancia da solo, per unire due pezzi stampati. Spina: perno di centraggio. Con testa: cerniere e snodi.' },
        { sec: 'Tipo', id: 'estremita', label: 'Estremità', type: 'select', def: 'doppio', options: [['doppio', 'Doppio (unisce due pezzi)'], ['testa', 'Con testa']], show: p => p.tipo === 'scatto' },
        { sec: 'Tipo', id: 'base', label: 'Base', type: 'select', def: 'piatta', options: [['piatta', 'Con due lati piatti'], ['tonda', 'Circolare']], show: p => p.tipo === 'scatto',
          help: 'Con due lati piatti: si stampa sdraiato ed è il più robusto. Circolare: gambo e testa sono tondi per intero e riempiono il foro; si stampa in piedi, ma i dentini sono più fragili.' },
        { sec: 'Testa', id: 'formaTesta', label: 'Forma', type: 'select', def: 'cilindrica', options: [['cilindrica', 'Cilindrica (sporge)'], ['svasata', 'Svasata (a filo)']], show: p => p.tipo === 'scatto' && p.estremita === 'testa',
          help: 'Svasata: cono a 90° come le viti, entra nel pezzo e resta a filo. Nel pezzo serve la svasatura indicata nel riquadro misure; l\'altezza della testa segue il diametro.' },
        { sec: 'Testa', id: 'testaDiam', label: 'Diametro', type: 'num', min: 4, max: 80, step: 0.2, def: 14.8, unit: 'mm', show: p => p.tipo === 'scatto' && p.estremita === 'testa',
          help: 'Diametro della parte larga: almeno 2 mm più del foro.' },
        { sec: 'Testa', id: 'spessoreBase', label: 'Spessore', type: 'num', min: 0.8, max: 20, step: 0.2, def: 2.4, unit: 'mm', show: p => p.tipo === 'scatto' && p.estremita === 'testa' && p.formaTesta !== 'svasata',
          help: 'Spessore della parte larga che resta fuori dal foro.' },
        { sec: 'Misure', id: 'diam', label: 'Diametro', type: 'num', min: 3, max: 30, step: 0.5, def: 8, unit: 'mm' },
        { sec: 'Misure', id: 'presa', label: 'Spessore da attraversare', type: 'num', min: 1, max: 60, step: 0.5, def: 6, unit: 'mm', show: p => p.tipo === 'scatto', help: 'Spessore del pezzo nel foro (per il doppio: di ciascun pezzo). Il dentino si aggancia sull\'altra faccia.' },
        { sec: 'Misure', id: 'lunghezza', label: 'Lunghezza', type: 'num', min: 4, max: 300, step: 1, def: 30, unit: 'mm', show: p => p.tipo !== 'scatto' },
        { sec: 'Misure', id: 'smusso', label: 'Estremità smussate', type: 'bool', def: true, show: p => p.tipo !== 'scatto' },
        { sec: 'Misure', id: 'coppiglia', label: 'Foro per coppiglia', type: 'bool', def: true, show: p => p.tipo === 'testa' },
        { sec: 'Prova', id: 'tolleranza', label: 'Gioco per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.15, unit: 'mm', help: 'Gioco tra perno e foro, per lato: decide il foro consigliato e quello della piastrina.' },
        { sec: 'Prova', id: 'prova', label: 'Piastrina di prova', type: 'bool', def: true, help: 'Pezzo piccolo con il foro giusto, per provare l\'incastro prima di stampare il progetto vero.' },
        { sec: 'Stampa', id: 'stampa', label: 'Orientamento', type: 'select', def: 'sdraiata', options: [['sdraiata', 'Sdraiato'], ['piedi', 'In piedi']], show: p => p.tipo !== 'scatto', help: 'Sdraiato (con un lato piatto) gli strati corrono lungo il perno: molto più robusto.' },
      ],
    },
    oring: {
      label: 'O-ring',
      params: [
        { sec: 'Guarnizione', id: 'sezione', label: 'Tipo', type: 'select', def: 'tonda', options: [['tonda', 'O-ring (sezione tonda)'], ['quadra', 'Anello a sezione quadra'], ['piatta', 'Guarnizione piatta']],
          help: 'O-ring: nelle cave di tappi, pompe, filtri. Sezione quadra: tiene di più se l\'O-ring si torce. Piatta: la rondella in fondo ai raccordi a vite (rubinetti, tubi da giardino).' },
        { sec: 'Misura', id: 'misura', label: 'Come la scegli', type: 'select', def: 'as568', options: [['as568', 'Sigla AS568 (le misure che si comprano)'], ['mia', 'Misure mie'], ['sede', 'Dalla sede: foro o albero']], show: p => p.sezione !== 'piatta',
          help: 'AS568 (ISO 3601) è la serie standard: la sigla è stampata sulla bustina. Dalla sede: dai il Ø del foro o dell\'albero e calcola l\'O-ring e la cava giusta.' },
        { sec: 'Misura', id: 'sigla', label: 'Sigla', type: 'select', menu: true, def: '020', options: tubiAs568(), show: p => p.sezione !== 'piatta' && p.misura === 'as568', help: 'Ø interno × corda in mm. Serie 0xx corda 1,78, 1xx 2,62, 2xx 3,53, 3xx 5,33.' },
        { sec: 'Misura', id: 'sede', label: 'Dove va', type: 'select', def: 'pistone', options: [['pistone', 'In una cava sul pezzo che entra nel foro'], ['stelo', 'In una cava nel foro, attorno a un albero']], show: p => p.sezione !== 'piatta' && p.misura === 'sede',
          help: 'Il caso più comune è il primo: tappi, pistoni, coperchi a pressione. Il secondo: un albero che passa in un foro (perni, assi che girano piano).' },
        { sec: 'Misura', id: 'dSede', label: 'Ø del foro o dell\'albero', type: 'num', min: 4, max: 300, step: 0.5, def: 30, unit: 'mm', show: p => p.sezione !== 'piatta' && p.misura === 'sede',
          help: 'Il Ø del foro (primo caso) o dell\'albero (secondo caso), dove scorre l\'O-ring. Nel riquadro misure trovi la cava da fare.' },
        { sec: 'Misura', id: 'piatta', label: 'Per raccordo', type: 'select', def: 'g34', options: [...tubiBsp(), ['mia', 'Misure mie']], show: p => p.sezione === 'piatta',
          help: 'Misure per stare in fondo a una femmina gas di quella misura (il tubo da giardino e i rubinetti sono da 3/4" o 1/2").' },
        { sec: 'Misura', id: 'dInt', label: 'Ø interno', type: 'num', min: 2, max: 300, step: 0.1, def: 20, unit: 'mm', show: p => (p.sezione !== 'piatta' && p.misura === 'mia') || (p.sezione === 'piatta' && p.piatta === 'mia') },
        { sec: 'Misura', id: 'dEst', label: 'Ø esterno', type: 'num', min: 4, max: 320, step: 0.1, def: 26, unit: 'mm', show: p => p.sezione === 'piatta' && p.piatta === 'mia' },
        { sec: 'Misura', id: 'spessore', label: 'Spessore', type: 'num', min: 0.8, max: 6, step: 0.1, def: 2, unit: 'mm', show: p => p.sezione === 'piatta' && p.piatta === 'mia' },
        { sec: 'Misura', id: 'corda', label: 'Corda (spessore dell\'anello)', type: 'select', def: 'auto', options: [['auto', 'Automatica'], ...['1.5', '1.78', '2', '2.5', '2.62', '3', '3.53', '4', '5', '5.33', '6', '6.99'].map(v => [v, v.replace('.', ',') + ' mm'])],
          show: p => p.sezione !== 'piatta' && (p.misura === 'mia' || p.misura === 'sede'), help: 'Automatica: 1,78 fino a Ø 10, 2,62 fino a 30, 3,53 fino a 70, poi 5,33. Le corde in pollici (1,78, 2,62, 3,53, 5,33, 6,99) sono quelle della serie AS568.' },
        { sec: 'Stampa', id: 'fondoPiatto', label: 'Fondo appena appiattito', type: 'bool', def: true, show: p => p.sezione === 'tonda', help: 'Toglie un decimo della corda sotto, così l\'anello sta sul piatto invece di toccarlo su una riga.' },
        { sec: 'Stampa', id: 'correzione', label: 'Correzione del Ø interno', type: 'num', min: -1, max: 1, step: 0.05, def: 0, unit: 'mm',
          help: 'Dopo la prima prova: se l\'anello esce stretto metti un valore positivo, se esce largo negativo. Il TPU cambia un po\' da una bobina all\'altra.' },
        { sec: 'Stampa', id: 'copie', label: 'Quanti', type: 'int', min: 1, max: 30, def: 1 },
      ],
    },
    raccordo: {
      label: 'Raccordi',
      params: [
        { sec: 'Forma', id: 'forma', label: 'Forma', type: 'select', def: 'dritto', options: [['dritto', 'Dritto o riduzione'], ['gomito90', 'Gomito 90°'], ['gomito45', 'Gomito 45°'], ['t', 'T'], ['y', 'Y (sdoppiatore)'], ['tappo', 'Tappo']],
          help: 'Tutto si stampa senza supporti: il dritto in piedi, il gomito 90° appoggiato a V, la Y con il gambo in giù. Solo il braccio laterale del T li vuole.' },
        ...['A', 'B', 'C'].flatMap(k => {
          const on = (p) => k === 'A' || (k === 'B' && p.forma !== 'tappo') || (k === 'C' && (p.forma === 't' || p.forma === 'y'));
          const sec = k === 'A' ? 'Uscita A' : k === 'B' ? 'Uscita B' : 'Uscita C';
          return [
            { sec, id: 'tipo' + k, label: 'Attacco', type: 'select', def: k === 'A' ? 'maschio' : 'portagomma', options: [['maschio', 'Filetto gas maschio'], ['femmina', 'Filetto gas femmina'], ['portagomma', 'Portagomma (tubo morbido)'], ['incastro', 'A incastro con O-ring (fontane)']], show: on,
              help: k === 'A' ? 'Filetto gas (BSP): rubinetti, pompe, irrigazione. Per sapere la misura: Ø esterno del maschio circa 9,7 = 1/8", 13,2 = 1/4", 16,7 = 3/8", 21 = 1/2", 26,4 = 3/4", 33,2 = 1". A incastro: per le fontane senza filetto, al posto dell\'adattatore a pressione che manca; le misure le prendi col calibro.' : undefined },
            { sec, id: 'misura' + k, label: 'Misura', type: 'select', def: k === 'C' ? 'g12' : 'g12', options: tubiBsp(), show: p => on(p) && (p['tipo' + k] === 'maschio' || p['tipo' + k] === 'femmina') },
            { sec, id: 'filetto' + k, label: 'Filetto', type: 'select', def: 'G', options: [['G', 'G cilindrico (ISO 228)'], ['R', 'R conico (ISO 7)']], show: p => on(p) && p['tipo' + k] === 'maschio',
              help: 'G: tiene con l\'O-ring o la guarnizione sulla battuta, si avvita in tutte le femmine. R: si stringe sul filetto con il teflon, come i raccordi idraulici.' },
            { sec, id: 'tenuta' + k, label: 'Tenuta', type: 'select', def: 'oring', options: [['oring', 'O-ring sulla battuta'], ['piatta', 'Battuta piatta (guarnizione)'], ['teflon', 'Teflon (battuta a 45°)']], show: p => on(p) && p['tipo' + k] === 'maschio' && p['filetto' + k] !== 'R',
              help: 'O-ring: cava sotto l\'esagono, la sigla dell\'O-ring è nel riquadro misure (lo stampi nella scheda O-ring). Battuta piatta: per la guarnizione piatta della femmina. Teflon: niente battuta, il lato dell\'esagono è a 45°.' },
            { sec, id: 'tenutaF' + k, label: 'Fondo', type: 'select', def: 'piatta', options: [['piatta', 'Piatto, per la guarnizione'], ['teflon', 'A 45° (teflon sul maschio)']], show: p => on(p) && p['tipo' + k] === 'femmina',
              help: 'Piatto: ci va la guarnizione piatta (scheda O-ring, guarnizione piatta della stessa misura). A 45°: per i maschi conici col teflon; si stampa meglio quando la femmina sta sul piatto.' },
            { sec, id: 'incastro' + k, label: 'Incastro', type: 'select', def: 'maschio', options: [['maschio', 'Entra in un foro (della fontana)'], ['femmina', 'Riceve un tubo (della fontana)']], show: p => on(p) && p['tipo' + k] === 'incastro',
              help: 'Guarda sotto la fontana: se c\'è un buco, il raccordo ci entra (maschio); se sporge un tubetto, il raccordo lo riceve (femmina).' },
            { sec, id: 'dInc' + k, label: 'Ø misurato', type: 'num', min: 4, max: 80, step: 0.1, def: 20, unit: 'mm', show: p => on(p) && p['tipo' + k] === 'incastro',
              help: 'Col calibro. Foro: il Ø interno del foro. Tubetto: il Ø esterno del tubetto. Il gioco si toglie da solo.' },
            { sec, id: 'profInc' + k, label: 'Profondità dell\'incastro', type: 'num', min: 5, max: 80, step: 0.5, def: 20, unit: 'mm', show: p => on(p) && p['tipo' + k] === 'incastro',
              help: 'Quanto è profondo il foro, o quanto è lungo il tubetto. Mettine un paio di mm in meno, così il raccordo non tocca il fondo.' },
            { sec, id: 'oringInc' + k, label: 'O-ring per la tenuta', type: 'select', def: '1', options: [['0', 'Nessuno'], ['1', 'Uno'], ['2', 'Due']], show: p => on(p) && p['tipo' + k] === 'incastro',
              help: 'La cava si fa da sola; la misura dell\'O-ring (e la sigla AS568 se esiste) è nel riquadro misure. Lo compri o lo stampi nella scheda O-ring.' },
            { sec, id: 'cordaInc' + k, label: 'Corda dell\'O-ring', type: 'select', def: 'auto', options: [['auto', 'Automatica'], ...['1.5', '1.78', '2', '2.5', '2.62', '3', '3.53'].map(v => [v, v.replace('.', ',') + ' mm'])], show: p => on(p) && p['tipo' + k] === 'incastro' && p['oringInc' + k] !== '0' },
            { sec, id: 'lung' + k, label: 'Lunghezza filetto', type: 'num', min: 0, max: 40, step: 0.5, def: 0, unit: 'mm', show: p => on(p) && (p['tipo' + k] === 'maschio' || p['tipo' + k] === 'femmina'), help: '0 = quella della norma ISO 7 (1/2" = 13,2 mm, 3/4" = 14,5 mm).' },
            { sec, id: 'tubo' + k, label: 'Tubo (Ø interno)', type: 'select', def: k === 'C' ? '13' : '13', options: TUBI_GOMMA, show: p => on(p) && p['tipo' + k] === 'portagomma',
              help: 'Il Ø interno del tubo. Silicone e acquario: interno/esterno. Tubo da giardino: 1/2" = 13 mm, 5/8" = 15, 3/4" = 19.' },
            { sec, id: 'tuboMio' + k, label: 'Ø interno del tubo', type: 'num', min: 3, max: 40, step: 0.5, def: 13, unit: 'mm', show: p => on(p) && p['tipo' + k] === 'portagomma' && p['tubo' + k] === 'mio' },
            { sec, id: 'tuboEst' + k, label: 'Ø esterno del tubo', type: 'num', min: 0, max: 50, step: 0.5, def: 0, unit: 'mm', show: p => on(p) && p['tipo' + k] === 'portagomma' && p.fascetta && p.fascetta !== 'nessuna',
              help: '0 = quello tipico del tubo scelto (13 → 19, 19 → 25…). Se il tuo è diverso misuralo col calibro: la fascetta si fa su questa misura.' },
          ];
        }),
        { sec: 'Fascette', id: 'fascetta', label: 'Fascetta per il portagomma', type: 'select', def: 'nessuna', options: [['nessuna', 'Nessuna'], ['vite', 'A vite, due metà (la più sicura)'], ['cremagliera', 'A cremagliera, si stringe con la pinza']],
          show: p => racUscite(p).some(k => p['tipo' + k] === 'portagomma'),
          help: 'Una per ogni portagomma, già della misura del suo tubo, accanto al raccordo sul piatto. A vite: 2 viti M3 (M4 sopra Ø 22) con dado, si stringe e si riapre. A cremagliera: un pezzo solo, si chiude con la pinza e non si riapre. In PETG, non PLA.' },
        { sec: 'Stampa', id: 'dentini', label: 'Dentini del portagomma', type: 'int', min: 2, max: 6, def: 3, show: p => racUscite(p).some(k => p['tipo' + k] === 'portagomma'), help: 'Più dentini, più tiene, ma il tubo entra con più fatica. Con l\'acqua in pressione metti anche una fascetta.' },
        { sec: 'Stampa', id: 'giocoInc', label: 'Gioco dell\'incastro per lato', type: 'num', min: 0, max: 0.6, step: 0.05, def: 0.2, unit: 'mm', show: p => racUscite(p).some(k => p['tipo' + k] === 'incastro'),
          help: 'Spazio tra il raccordo e la fontana, per lato. La tenuta la fa l\'O-ring: deve entrare senza forzare.' },
        { sec: 'Stampa', id: 'gioco', label: 'Gioco del filetto per lato', type: 'num', min: 0.05, max: 0.5, step: 0.05, def: 0.15, unit: 'mm', show: p => racUscite(p).some(k => p['tipo' + k] === 'maschio' || p['tipo' + k] === 'femmina'),
          help: 'Spazio su ogni fianco del filetto, come in Viti e bulloni. Se è duro aumentalo di 0,05, se balla riducilo.' },
      ],
    },
    base: {
      label: 'Base',
      params: [
        ...grid(4, 3, 0, false),
        { sec: 'Struttura', id: 'fondoBase', label: 'Spessore fondo', type: 'num', min: 0, max: 6, step: 0.2, def: 0, unit: 'mm', help: '0 = solo telaio, più leggero. Con i magneti il fondo viene aggiunto in automatico.' },
        ...common,
      ],
    },
    powerbank: {
      label: 'Powerbank',
      artKey: 'disegno',
      params: [
        { sec: 'Scheda', id: 'scheda', label: 'Scheda', type: 'select', menu: true, def: 'lcd24', options: [['lcd24', '18650 LCD 2.4A, 2 USB (display) · Amazon e AliExpress'], ['ip5328p', 'IP5328P 18 W QC · Amazon e AliExpress'], ['dusb21', 'Doppia USB 1 A + 2,1 A con LCD e torcia · Amazon e AliExpress'], ['sw6106', 'SW6106 18 W PD/QC · solo AliExpress'], ['sw6208', 'SW6208 22,5 W PD/QC · solo AliExpress']],
          help: 'Solo schede con le misure pubblicate dal venditore (disegno quotato o misure dichiarate). Le posizioni delle porte sono prese in scala dalle foto dall\'alto. Accanto al nome: dove si compra.' },
        { sec: 'Scheda', id: 'gioco', label: 'Gioco attorno alle porte per lato', type: 'num', min: 0.2, max: 1.5, step: 0.1, def: 0.6, unit: 'mm', help: 'Le posizioni delle porte vengono dalle foto (±0,5 mm): con 0,6 mm per lato le spine entrano anche se la scheda è un po\' diversa.' },
        { sec: 'Scheda', id: 'fianchi', label: 'Porte sui fianchi', type: 'bool', def: true, help: 'Alcune schede hanno un ingresso anche sul lato corto (Lightning o micro-USB). Se ricarichi con la USB-C puoi chiuderlo.' },
        { sec: 'Scheda', id: 'pulsante', label: 'Pulsante', type: 'select', def: 'lamella', options: [['lamella', 'Linguetta da premere'], ['foro', 'Foro']],
          help: 'Linguetta: un pezzo della parete si piega e un dentino preme il tasto della scheda. Foro: il tasto si preme con una punta. La IP5328P non ha pulsante; sulla scheda con la torcia il pulsante accende la torcia.' },
        { sec: 'Celle', id: 'cella', label: 'Celle', type: 'select', def: 'normale', show: p => p.contatti !== 'portapile', options: [['normale', '18650 normali (65 mm)'], ['protetta', '18650 protette (fino a 70 mm)']],
          help: 'Le protette hanno un circuito sotto la guaina e sono più lunghe: se non sai quali hai, scegli protette.' },
        { sec: 'Celle', id: 'celle', label: 'Numero di celle', type: 'int', min: 1, max: 8, def: 2, show: p => p.contatti !== 'portapile', help: 'Tutte in parallelo, una accanto all\'altra. Ogni cella aggiunge circa 3000 mAh.' },
        { sec: 'Celle', id: 'posizione', label: 'Posizione celle', type: 'select', def: 'dietro', options: [['dietro', 'Dietro la scheda'], ['destra', 'A destra della scheda'], ['sinistra', 'A sinistra della scheda']],
          help: 'Dove stanno le celle rispetto alla scheda. Di fianco: il lato corto della scheda che guarda le celle resta chiuso (se lì c\'è il pulsante o una porta, il riquadro misure lo dice). Combinala con l\'orientamento e guarda le misure esterne.' },
        { sec: 'Celle', id: 'orientamento', label: 'Orientamento celle', type: 'select', def: 'lungo', options: [['lungo', 'Parallele alla scheda'], ['traverso', 'Perpendicolari alla scheda']],
          help: 'Parallele: le celle sono nello stesso verso della scheda (da sinistra a destra). Perpendicolari: le celle vanno dal davanti verso il retro. Il riquadro misure dice le dimensioni esterne: prova le combinazioni con la posizione.' },
        { sec: 'Celle', id: 'spazioFili', label: 'Spazio per i fili', type: 'num', min: 0, max: 30, step: 1, def: 8, unit: 'mm',
          help: 'Distanza tra la scheda e le celle (dietro o di fianco): lì passano i fili saldati sulle piazzole B+ e B− (e i morsetti, se ne usi). La scatola si allunga di altrettanto.' },
        { sec: 'Celle', id: 'contatti', label: 'Contatti', type: 'select', def: 'portapile', options: [['portapile', 'Portapile già pronto (senza saldare)'], ['molle', 'Piastrine a molla sciolte'], ['saldate', 'Pacco saldato']],
          help: 'Portapile già pronto: un portapile in parallelo con i fili, con le misure che scrivi tu; la scatola lo tiene in una cornice e non si salda niente sulle celle. Piastrine sciolte: fessure per le piastrine a molla da 16 × 16,5 mm (vanno saldati i fili). Pacco saldato: per un pacco già fatto con nastro di nichel.' },
        { sec: 'Celle', id: 'ppL', label: 'Lunghezza portapile', type: 'num', min: 30, max: 160, step: 0.5, def: 78, unit: 'mm', show: p => p.contatti === 'portapile', help: 'Misura del tuo portapile lungo le celle, fili esclusi. La scatola lascia 0,4 mm di gioco per lato.' },
        { sec: 'Celle', id: 'ppW', label: 'Larghezza portapile', type: 'num', min: 15, max: 160, step: 0.5, def: 40, unit: 'mm', show: p => p.contatti === 'portapile' },
        { sec: 'Celle', id: 'ppH', label: 'Altezza portapile', type: 'num', min: 15, max: 40, step: 0.5, def: 22, unit: 'mm', show: p => p.contatti === 'portapile' },
        { sec: 'Celle', id: 'ppN', label: 'Quanti portapile', type: 'int', min: 1, max: 6, def: 1, show: p => p.contatti === 'portapile', help: 'Uno accanto all\'altro dietro la scheda. Unisci tutti i fili rossi con un morsetto a leva e tutti i neri con un altro.' },
        { sec: 'Celle', id: 'ppCelle', label: 'Celle per portapile', type: 'int', min: 1, max: 6, def: 2, show: p => p.contatti === 'portapile', help: 'Serve solo per calcolare la capacità.' },
        { sec: 'Coperchio', id: 'coperchio', label: 'Chiusura', type: 'select', def: 'slitta', options: [['slitta', 'A slitta'], ['viti', 'A viti nascoste']],
          help: 'A slitta: il coperchio scorre nelle guide e si apre senza attrezzi. A viti nascoste: quattro viti svasate da sotto, sopra non si vede niente.' },
        { sec: 'Coperchio', id: 'vite', label: 'Viti', type: 'select', def: 'M3', options: [['M3', 'M3'], ['M2.5', 'M2,5']], show: p => p.coperchio === 'viti' && p.viteTipo !== 'stampata', help: 'Viti a testa svasata, lunghe 16–20 mm: si avvitano nel coperchio.' },
        { sec: 'Coperchio', id: 'viteTipo', label: 'Tipo di viti', type: 'select', def: 'metallica', show: p => p.coperchio === 'viti', options: [['metallica', 'Metalliche (le compri)'], ['stampata', 'Stampate (le stampi)']],
          help: 'Stampate: le 4 viti del coperchio escono come pezzi da stampare, con il filetto ISO del generatore Viti e bulloni. Si avvitano dal basso nel coperchio, che ha boccole filettate.' },
        { sec: 'Coperchio', id: 'viteM', label: 'Misura delle viti stampate', type: 'select', def: 'M6', show: p => p.coperchio === 'viti' && p.viteTipo === 'stampata', options: [['M6', 'M6 (la più piccola che viene)'], ['M8', 'M8 (più robusta)'], ['M10', 'M10']],
          help: 'Con ugello da 0,4 mm sotto M6 il filetto non viene (i fianchi sono più sottili di una passata). M6 va stampata con strati sottili e almeno 4 perimetri; M8 e M10 sono molto più resistenti. Più è grande la vite, più grosse sono le colonnine e più cresce la scatola.' },
        { sec: 'Coperchio', id: 'viteGioco', label: 'Gioco del filetto per lato', type: 'num', min: 0.05, max: 0.8, step: 0.05, def: 0.15, unit: 'mm', show: p => p.coperchio === 'viti' && p.viteTipo === 'stampata', help: 'Spazio su ogni fianco tra vite e foro, come in Viti e bulloni. Se la vite è dura aumentalo di 0,05, se balla riducilo.' },
        { sec: 'Coperchio', id: 'spCoperchio', label: 'Spessore coperchio', type: 'num', min: 1.6, max: 3, step: 0.2, def: 2, unit: 'mm' },
        { sec: 'Coperchio', id: 'tolleranza', label: 'Gioco per lato', type: 'num', min: 0, max: 0.8, step: 0.05, def: 0.15, unit: 'mm', show: p => p.coperchio === 'slitta', help: 'Gioco del coperchio nelle guide, per lato. Se scorre duro aumentalo, se balla diminuiscilo.' },
        { sec: 'Coperchio decorato', id: 'svg', label: 'Il tuo disegno', type: 'svg', palKey: 'disegno', use: { disegno: 'svg' }, unuse: { disegno: 'nessuno' }, using: p => p.disegno === 'svg' },
        { sec: 'Coperchio decorato', id: 'disegno', label: 'Disegno', type: 'select', def: 'nessuno', options: [['nessuno', 'Nessuno'], ['svg', 'Il tuo SVG']], show: () => false },   // lo imposta il riquadro qui sopra
        { sec: 'Coperchio decorato', id: 'altDisegno', label: 'Altezza disegno', type: 'num', min: 8, max: 80, step: 1, def: 30, unit: 'mm', show: p => p.disegno === 'svg' },
        { sec: 'Coperchio decorato', id: 'rotDisegno', label: 'Rotazione disegno', type: 'int', min: 0, max: 345, step: 15, def: 0, unit: '°', wrap: true, show: p => p.disegno === 'svg' },
        { sec: 'Coperchio decorato', id: 'posDisegno', label: 'Posizione disegno', type: 'pad', def: [0, 0], show: p => p.disegno === 'svg', help: 'Le frecce spostano il disegno sul coperchio; il centro lo rimette al suo posto. Dove tocca finestre, fori o il bordo viene tagliato.' },
        { sec: 'Coperchio decorato', id: 'stileCop', label: 'Stile', type: 'select', def: 'filo', options: [['filo', 'A filo (a colori)'], ['inciso', 'Inciso'], ['traforata', 'Traforato']],
          help: 'Il coperchio si stampa capovolto, con la faccia di sopra sul piatto. A filo: i colori sono nei primi strati e la superficie resta liscia (multicolore, o cambio filamento). Inciso: scavato. Traforato: passa da parte a parte.' },
        layerP({ sec: 'Coperchio decorato', id: 'profCop', label: 'Spessore', min: 0.2, max: 1.6, def: 0.2, show: p => p.stileCop !== 'traforata' }),
        ...withRot(linesP('Scritta sul coperchio', '', '', 8, null, 60, 'Altezza delle maiuscole (i loghi sono alti 1,35 volte). Con i pulsanti sotto il campo metti il logo SP e i visi. Se non ci sta viene ridotta da sola.')),
        { sec: 'Scritta sul coperchio', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS },
        Object.assign(nozzleP('Scritta sul coperchio'), { show: p => hasLogo(p) || p.disegno === 'svg' }),
        ...markP(true),
        ...colorsP(['Colore 1 · coperchio', 'Colore 2', 'Colore 3', 'Colore 4'], 'disegno'),
        { sec: 'Colori', id: 'colTesto', label: 'Colore della scritta', type: 'select', def: 'auto', options: [['auto', 'Auto'], ['2', '2'], ['3', '3'], ['4', '4']], help: 'Solo con lo stile a filo. Auto: il colore che si legge meglio sul coperchio.' },
        { sec: 'Forma', id: 'raggio', label: 'Raggio angoli', type: 'num', min: 1, max: 12, step: 0.5, def: 6, unit: 'mm' },
        { sec: 'Forma', id: 'pareti', label: 'Spessore pareti', type: 'num', min: 0.8, max: 3.2, step: 0.4, def: 2, unit: 'mm', help: 'Sotto 1,6 mm solo con il coperchio a viti (la slitta si scava nelle pareti). Con ugello 0,4: 0,8 = 2 passate, 1,2 = 3, 1,6 = 4. 1,2 basta; 0,8 si piega quando infili le spine.' },
        { sec: 'Forma', id: 'fondo', label: 'Spessore fondo', type: 'num', min: 0.8, max: 3, step: 0.2, def: 1.6, unit: 'mm', help: 'Sotto 1,2 mm solo con il coperchio a viti. 0,8 = 4 strati da 0,2: le celle pesano, meglio almeno 1 mm.' },
        { sec: 'Stampa', id: 'prova', label: 'Pezzi di prova', type: 'select', def: 'nessuna', options: [['nessuna', 'Nessuno: scatola intera'], ['fronte', 'Fronte con le porte'], ['chiusura', 'Chiusura (slitta o viti)'], ['tutte', 'Fronte e chiusura']],
          help: 'Pezzi piccoli che si stampano in pochi minuti prima della scatola intera. Fronte: la parete con porte e pulsante, per vedere se la scheda combacia. Chiusura: con la slitta un tratto di guida e un pezzo di coperchio da far scorrere; con le viti un angolo con la colonnina e il suo pezzo di coperchio da avvitare.' },
      ],
    },
    collare: {
      label: 'Medaglietta collare',
      params: [
        { sec: 'Forma', id: 'forma', label: 'Forma', type: 'select', def: 'osso', options: [['osso', 'Osso'], ['zampa2', 'Tondo con zampa'], ['cuore', 'Cuore'], ['tondo', 'Tondo'], ['ovale', 'Ovale'], ['scudo', 'Scudo'], ['rettangolo', 'Rettangolo'], ['stella', 'Stella']] },
        { sec: 'Forma', id: 'misura', label: 'Larghezza', type: 'num', min: 20, max: 70, step: 1, def: 38, unit: 'mm', help: 'Per un gatto o un cane piccolo 25–30 mm, per un cane medio 35–40, grande 45–50.' },
        layerP({ sec: 'Forma', id: 'spessore', label: 'Spessore', min: 1.6, max: 5, def: 3, help: 'Deve contenere le due scritte più almeno 0,6 mm in mezzo.' }),
        { sec: 'Davanti', id: 'davanti', label: 'Riga 1', type: 'text', def: 'Fido', placeholder: 'il nome' },
        { sec: 'Davanti', id: 'altDavanti', label: 'Altezza riga 1', type: 'num', min: 2.5, max: 20, step: 0.5, def: 8, unit: 'mm', help: 'Altezza delle maiuscole. Se non ci sta viene ridotta da sola.' },
        { sec: 'Davanti', id: 'davanti2', label: 'Riga 2', type: 'text', def: '', placeholder: 'facoltativa' },
        { sec: 'Davanti', id: 'altDavanti2', label: 'Altezza riga 2', type: 'num', min: 2.5, max: 20, step: 0.5, def: 4, unit: 'mm', show: p => String(p.davanti2 || '').trim() !== '' },
        { sec: 'Davanti', id: 'stileDavanti', label: 'Stile', type: 'select', def: 'filo', options: [['filo', 'A filo, colorata'], ['incisa', 'Incisa']],
          help: 'A filo: lettere di un altro colore, superficie liscia che non si consuma (serve una stampante multicolore). Incisa: scavata, va bene con un colore solo.' },
        layerP({ sec: 'Davanti', id: 'profDavanti', label: 'Profondità', min: 0.2, max: 2, def: 0.2, help: 'A filo basta uno strato (0,2 mm). Incisa si legge meglio più fonda: 0,6–1 mm.' }),
        { sec: 'Dietro', id: 'dietro', label: 'Riga 1', type: 'text', def: '333 123 4567', placeholder: 'es. il telefono', show: p => p.aggancio !== 'fessure' },
        { sec: 'Dietro', id: 'altDietro', label: 'Altezza riga 1', type: 'num', min: 2.5, max: 15, step: 0.5, def: 4, unit: 'mm', show: p => p.aggancio !== 'fessure' },
        { sec: 'Dietro', id: 'dietro2', label: 'Riga 2', type: 'text', def: '', placeholder: 'facoltativa', show: p => p.aggancio !== 'fessure' },
        { sec: 'Dietro', id: 'altDietro2', label: 'Altezza riga 2', type: 'num', min: 2.5, max: 15, step: 0.5, def: 3.5, unit: 'mm', show: p => p.aggancio !== 'fessure' && String(p.dietro2 || '').trim() !== '' },
        { sec: 'Dietro', id: 'stileDietro', label: 'Stile', type: 'select', def: 'filo', options: [['filo', 'A filo, colorata'], ['incisa', 'Incisa']], show: p => p.aggancio !== 'fessure',
          help: 'Dietro la scritta è a specchio sul pezzo: si legge giusta girando la medaglietta. A filo sta nei primi strati, sul piatto.' },
        layerP({ sec: 'Dietro', id: 'profDietro', label: 'Profondità', min: 0.2, max: 2, def: 0.2, help: 'A filo basta uno strato (0,2 mm). Incisa si legge meglio più fonda: 0,6–1 mm.', show: p => p.aggancio !== 'fessure' }),
        { sec: 'Scritte', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS },
        { sec: 'Collare', id: 'aggancio', label: 'Aggancio', type: 'select', def: 'foro', options: [['foro', 'Foro per l\'anellino'], ['asola', 'Asola sopra'], ['fessure', 'Due fessure (sta piatta sul collare)']],
          help: 'Foro: si appende con un anellino. Asola: il collare passa nella fessura in alto. Due fessure: il collare entra davanti da una, passa dietro e riesce dall\'altra; la medaglietta sta piatta e non sbatte, ma il dietro non si vede.' },
        { sec: 'Collare', id: 'diamForo', label: 'Diametro foro', type: 'num', min: 2, max: 8, step: 0.5, def: 4, unit: 'mm', show: p => p.aggancio === 'foro' },
        { sec: 'Collare', id: 'paretForo', label: 'Materiale attorno al foro', type: 'num', min: 1.6, max: 4, step: 0.2, def: 2.2, unit: 'mm', show: p => p.aggancio === 'foro' },
        { sec: 'Collare', id: 'largCollare', label: 'Larghezza collare', type: 'num', min: 6, max: 40, step: 0.5, def: 15, unit: 'mm', show: p => p.aggancio !== 'foro' },
        { sec: 'Collare', id: 'spCollare', label: 'Spessore collare', type: 'num', min: 1, max: 6, step: 0.1, def: 2.5, unit: 'mm', show: p => p.aggancio !== 'foro' },
        { sec: 'Collare', id: 'gioco', label: 'Gioco per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.3, unit: 'mm', show: p => p.aggancio !== 'foro' },
        ...markP(false),
        { sec: 'Colori', id: 'col1', label: 'Colore 1 · medaglietta', type: 'color', def: '#1d4e89' },
        { sec: 'Colori', id: 'col2', label: 'Colore 2 · scritta davanti', type: 'color', def: '#ffffff' },
        { sec: 'Colori', id: 'colDietro', label: 'Scritta dietro', type: 'select', def: '2', options: [['2', 'Colore 2'], ['3', 'Colore 3']], show: p => p.aggancio !== 'fessure' },
        { sec: 'Colori', id: 'col3', label: 'Colore 3 · scritta dietro', type: 'color', def: '#e3b341', show: p => p.colDietro === '3' && p.aggancio !== 'fessure' },
      ],
    },
    placca: {
      label: 'Placca',
      params: [
        { sec: 'Placca', id: 'marca', label: 'Serie', type: 'select', menu: true, def: 'plana', options: Object.keys(SPPLACCHE).map(k => [k, SPPLACCHE[k].nome]), onSet: (k, v) => SPPLACCA(k, v.nmod), help: 'Cambiando serie o moduli tornano le misure di partenza di quella serie.' },
        { sec: 'Placca', id: 'nmod', label: 'Moduli', type: 'select', def: '3', options: ['2', '3', '4', '7'].map(k => [k, k + ' moduli']), optionsOf: p => Object.keys((SPPLACCHE[p.marca] || SPPLACCHE.plana).moduli).map(k => [k, k + ' moduli']), onSet: (k, v) => SPPLACCA(v.marca, k) },
        { sec: 'Placca', id: 'chiusa', label: 'Chiusa, senza finestra', type: 'bool', def: false, help: 'Per coprire un supporto vuoto.' },
        { sec: 'Placca', id: 'prova', label: 'Solo pezzo di prova', type: 'bool', def: false, help: 'Stampa solo la cornice con le linguette, per provare lo scatto prima della placca intera.' },
        { sec: 'Aggancio: cosa misurare', id: 'agFig', type: 'figura', draw: figAggancio },
        { sec: 'Aggancio: cosa misurare', id: 'agDove', label: 'Dove si aggancia', type: 'select', def: 'sopra', options: [['sopra', 'Feritoie sopra e sotto'], ['lati', 'Feritoie ai lati'], ['bordo', 'Dentini sul bordo']], help: 'Togli la placca, con la corrente staccata, e guarda il supporto: dove entrano le linguette?' },
        { sec: 'Aggancio: cosa misurare', id: 'agA', label: 'A · Distanza', type: 'num', min: 30, max: 220, step: 0.05, def: 51, unit: 'mm', help: 'Tra due feritoie opposte, sul loro lato verso la finestra (se lì ci sono i dentini, da punta a punta). Sul bordo: larghezza totale sopra i dentini.' },
        { sec: 'Aggancio: cosa misurare', id: 'agB', label: 'B · Luce', type: 'num', min: 0.8, max: 8, step: 0.05, def: 1.55, unit: 'mm', show: p => p.agDove !== 'bordo', help: 'Spazio libero nella feritoia, dal dentino alla parete di fronte.' },
        { sec: 'Aggancio: cosa misurare', id: 'agC', label: 'C · Lunghezza', type: 'num', min: 2, max: 25, step: 0.1, def: 7.4, unit: 'mm', help: 'Di una feritoia, o di un dentino sul bordo.' },
        { sec: 'Aggancio: cosa misurare', id: 'agN', label: 'Quante per lato', type: 'int', min: 1, max: 8, def: 3 },
        { sec: 'Aggancio: cosa misurare', id: 'agP', label: 'P · Passo', type: 'num', min: 5, max: 80, step: 0.1, def: 22.5, unit: 'mm', show: p => p.agN > 1, help: 'Da centro a centro di due vicine sullo stesso lato.' },
        { sec: 'Aggancio: cosa misurare', id: 'agE', label: 'E · Sporgenza', type: 'num', min: 0.5, max: 12, step: 0.1, def: 5.2, unit: 'mm', help: 'Quanto il supporto esce dal muro.' },
        { sec: 'Aggancio: cosa misurare', id: 'agF', label: 'F · Profondità', type: 'num', min: 0.5, max: 12, step: 0.1, def: 3.6, unit: 'mm', help: 'Dalla faccia davanti del supporto al dentino che trattiene, con l\'astina del calibro.' },
        { sec: 'Aggancio: cosa misurare', id: 'agLato', label: 'Il dentino sta', type: 'select', def: 'finestra', options: [['finestra', 'Verso la finestra'], ['fuori', 'Verso l\'esterno']], show: p => p.agDove !== 'bordo' },
        { sec: 'Aggancio: cosa misurare', id: 'presaT', label: 'Presa', type: 'num', min: 0, max: 1, step: 0.05, def: 0.45, unit: 'mm', help: 'Quanto la linguetta spinge sul dentino. Se la placca balla aumentala, se non entra diminuiscila. La Plana originale ha 0,45.' },
        { sec: 'Aggancio: cosa misurare', id: 'denti', label: 'Dentini della linguetta', type: 'num', min: 0, max: 0.4, step: 0.05, def: 0.3, unit: 'mm', show: p => p.agDove !== 'bordo', help: 'Quanto sono profondi. 0 = linguette lisce.' },
        { sec: 'Misure della placca', id: 'plW', label: 'Larghezza', type: 'num', min: 60, max: 245, step: 0.1, def: 120, unit: 'mm' },
        { sec: 'Misure della placca', id: 'plH', label: 'Altezza', type: 'num', min: 60, max: 160, step: 0.1, def: 80, unit: 'mm' },
        { sec: 'Misure della placca', id: 'plD', label: 'Spessore totale', type: 'num', min: 4, max: 16, step: 0.1, def: 9, unit: 'mm', help: 'Dal muro alla faccia davanti.' },
        { sec: 'Misure della placca', id: 'finW', label: 'Finestra, larghezza', type: 'num', min: 20, max: 200, step: 0.1, def: 67.7, unit: 'mm', show: p => !p.chiusa, help: 'Misura tasti e prese montati, tutti insieme.' },
        { sec: 'Misure della placca', id: 'finA', label: 'Finestra, altezza', type: 'num', min: 20, max: 100, step: 0.1, def: 45.1, unit: 'mm', show: p => !p.chiusa },
        { sec: 'Misure della placca', id: 'giocoFin', label: 'Gioco della finestra', type: 'num', min: 0, max: 0.5, step: 0.05, def: 0.1, unit: 'mm', show: p => !p.chiusa, help: 'Per lato, attorno a tasti e prese.' },
        { sec: 'Forma', id: 'faccia', label: 'Spessore della faccia', type: 'num', min: 1.6, max: 3.6, step: 0.2, def: 2.4, unit: 'mm' },
        { sec: 'Forma', id: 'smusso', label: 'Smusso del bordo', type: 'num', min: 0, max: 3, step: 0.1, def: 1.5, unit: 'mm', help: 'Bordo davanti tagliato a 45°. 0 = spigolo vivo.' },
        { sec: 'Forma', id: 'raggio', label: 'Raggio degli angoli', type: 'num', min: 0, max: 8, step: 0.5, def: 3, unit: 'mm' },
      ],
    },
    scatolaEl: {
      label: 'Scatola',
      params: [
        { sec: 'Scatola', id: 'scatola', label: 'Misura', type: 'select', def: '503', options: SCATOLE_EL, help: 'Misure e distanza delle viti dalla scheda tecnica BTicino. La 503 ha le viti a 83,5 mm, come i supporti Vimar Plana e Arké.' },
        { sec: 'Scatola', id: 'tipo', label: 'Tipo', type: 'select', def: 'esterno', options: [['esterno', 'Da esterno (sul muro)'], ['incasso', 'Da incasso (misure originali)']] },
        { sec: 'Scatola', id: 'profondita', label: 'Profondità interna', type: 'num', min: 25, max: 100, step: 1, def: 50, unit: 'mm', help: 'Le originali sono profonde 50 mm (la 502 48).' },
        { sec: 'Scatola', id: 'largo', label: 'Più grande per lato', type: 'num', min: 0, max: 20, step: 0.5, def: 7, unit: 'mm', show: p => p.tipo === 'esterno', help: 'Quanto la scatola è più grande di quella da incasso, così la placca ci appoggia sopra. Con 7 mm la 503 viene 121 × 88 mm.' },
        { sec: 'Scatola', id: 'raggio', label: 'Raggio degli angoli', type: 'num', min: 0, max: 15, step: 0.5, def: 5, unit: 'mm', show: p => p.tipo === 'esterno' },
        { sec: 'Scatola', id: 'parete', label: 'Spessore pareti', type: 'num', min: 1.6, max: 4, step: 0.4, def: 2.4, unit: 'mm' },
        { sec: 'Scatola', id: 'fondo', label: 'Spessore fondo', type: 'num', min: 1.2, max: 5, step: 0.2, def: 2.4, unit: 'mm' },
        { sec: 'Viti', id: 'vite', label: 'Viti del supporto', type: 'num', min: 2.5, max: 4, step: 0.1, def: 3.5, unit: 'mm', help: 'Diametro delle viti che tengono supporto o coperchio. Si avvitano nella plastica: il foro è più stretto.' },
        { sec: 'Viti', id: 'viteMuro', label: 'Viti al muro', type: 'num', min: 3, max: 5, step: 0.5, def: 4, unit: 'mm', show: p => p.tipo === 'esterno' },
        { sec: 'Ingressi cavo', id: 'dCavo', label: 'Diametro', type: 'num', min: 4, max: 32, step: 0.5, def: 16, unit: 'mm', show: p => p.cSopra || p.cSotto || p.cSin || p.cDes || p.cFondo, help: 'Tubi corrugati: 16, 20 o 25 mm.' },
        { sec: 'Ingressi cavo', id: 'cSopra', label: 'Sopra', type: 'bool', def: false },
        { sec: 'Ingressi cavo', id: 'cSotto', label: 'Sotto', type: 'bool', def: true },
        { sec: 'Ingressi cavo', id: 'cSin', label: 'A sinistra', type: 'bool', def: false, help: 'Guardando la scatola da davanti. Nelle 502, 503 e 504 sta sotto la colonnina della vite.' },
        { sec: 'Ingressi cavo', id: 'cDes', label: 'A destra', type: 'bool', def: false },
        { sec: 'Ingressi cavo', id: 'cFondo', label: 'Nel fondo', type: 'bool', def: false, help: 'Al centro, verso il muro.' },
      ],
    },
    coperchioEl: {
      label: 'Coperchio cieco',
      params: [
        { sec: 'Coperchio', id: 'scatola', label: 'Per la scatola', type: 'select', def: '503', options: SCATOLE_EL },
        { sec: 'Coperchio', id: 'bordo', label: 'Copre il muro per lato', type: 'num', min: 0, max: 30, step: 0.5, def: 6.5, unit: 'mm', help: 'Quanto esce dal contorno della scatola. Con 6,5 mm il coperchio 503 viene 120 × 87 mm, come una placca.' },
        { sec: 'Coperchio', id: 'spessore', label: 'Spessore', type: 'num', min: 2, max: 8, step: 0.2, def: 3, unit: 'mm' },
        { sec: 'Coperchio', id: 'raggio', label: 'Raggio degli angoli', type: 'num', min: 0, max: 20, step: 0.5, def: 4, unit: 'mm' },
        { sec: 'Coperchio', id: 'smusso', label: 'Smusso del bordo', type: 'num', min: 0, max: 5, step: 0.2, def: 1, unit: 'mm', help: 'Bordo davanti tagliato a 45°. 0 = spigolo vivo. Al massimo lo spessore meno 1 mm.' },
        { sec: 'Foro al centro', id: 'foro', label: 'Foro', type: 'select', def: 'no', options: [['no', 'Nessuno'], ['tondo', 'Tondo'], ['rett', 'Rettangolare']], help: 'Per un cavo, un sensore o un display.' },
        { sec: 'Foro al centro', id: 'diametro', label: 'Diametro', type: 'num', min: 3, max: 100, step: 0.5, def: 20, unit: 'mm', show: p => p.foro === 'tondo' },
        { sec: 'Foro al centro', id: 'foroL', label: 'Larghezza', type: 'num', min: 3, max: 170, step: 0.1, def: 40, unit: 'mm', show: p => p.foro === 'rett' },
        { sec: 'Foro al centro', id: 'foroA', label: 'Altezza', type: 'num', min: 3, max: 120, step: 0.1, def: 25, unit: 'mm', show: p => p.foro === 'rett' },
        { sec: 'Viti', id: 'vite', label: 'Diametro vite', type: 'num', min: 2.5, max: 4, step: 0.1, def: 3.5, unit: 'mm' },
        { sec: 'Viti', id: 'asola', label: 'Regolazione', type: 'num', min: 0, max: 6, step: 0.5, def: 3, unit: 'mm', help: 'I fori sono allungati di questa misura, per raddrizzare o centrare il coperchio. 0 = fori tondi.' },
        { sec: 'Viti', id: 'svasati', label: 'Fori svasati', type: 'bool', def: true, help: 'Per viti a testa piana.' },
      ],
    },
    prolungaEl: {
      label: 'Prolunga',
      params: [
        { sec: 'Prolunga', id: 'scatola', label: 'Per la scatola', type: 'select', def: '503', options: SCATOLE_EL },
        { sec: 'Prolunga', id: 'altezza', label: 'Altezza', type: 'num', min: 5, max: 40, step: 0.5, def: 15, unit: 'mm', help: 'Quanto la scatola murata è più indietro del filo del muro.' },
        { sec: 'Prolunga', id: 'parete', label: 'Spessore pareti', type: 'num', min: 1.2, max: 3, step: 0.4, def: 2, unit: 'mm' },
        { sec: 'Prolunga', id: 'gioco', label: 'Gioco per lato', type: 'num', min: 0, max: 3, step: 0.1, def: 0.5, unit: 'mm', help: 'Quanto la prolunga è più piccola della scatola, per entrare nel buco del muro.' },
        { sec: 'Prolunga', id: 'vite', label: 'Diametro vite', type: 'num', min: 2.5, max: 4, step: 0.1, def: 3.5, unit: 'mm', help: 'Le viti passano attraverso la prolunga e prendono nella scatola murata.' },
      ],
    },
    tablet: {
      label: 'Supporto tablet',
      params: [
        { sec: 'Tablet', id: 'modello', label: 'Modello', type: 'select', def: 'fire10_2021', options: [['fire10_2021', 'Fire HD 10 (11ª gen., 2021)'], ['fire8_2018', 'Fire HD 8 (8ª gen., 2018)'], ['fire7_2017', 'Fire 7 (7ª gen., 2017)'], ['misura', 'Misure mie']],
          help: 'Il modello è in Impostazioni → Opzioni dispositivo → Informazioni sul Fire Tablet. Misure ufficiali, senza custodia.' },
        { sec: 'Tablet', id: 'larghezza', label: 'Lato lungo', type: 'num', min: 80, max: 400, step: 0.1, def: 247, unit: 'mm', show: p => p.modello === 'misura' },
        { sec: 'Tablet', id: 'altezza', label: 'Lato corto', type: 'num', min: 60, max: 300, step: 0.1, def: 166, unit: 'mm', show: p => p.modello === 'misura' },
        { sec: 'Tablet', id: 'spessore', label: 'Spessore', type: 'num', min: 4, max: 20, step: 0.1, def: 9.2, unit: 'mm', show: p => p.modello === 'misura' },
        { sec: 'Posizione', id: 'orientamento', label: 'Orientamento', type: 'select', def: 'orizzontale', options: [['orizzontale', 'Orizzontale'], ['verticale', 'Verticale']] },
        { sec: 'Posizione', id: 'latoAperto', label: 'Lato aperto', type: 'select', def: 'destra', options: [['destra', 'Destra'], ['sinistra', 'Sinistra'], ['sopra', 'Sopra']],
          help: 'Da qui entra il tablet, e qui restano liberi presa di ricarica e tasti: mettilo dal lato dove il tuo tablet ha la presa (guardandolo da davanti, come lo userai).' },
        { sec: 'Posizione', id: 'inclinazione', label: 'Inclinazione', type: 'num', min: 5, max: 40, step: 1, def: 20, unit: '°', help: 'Quanto è piegato all\'indietro rispetto alla verticale.' },
        ...[['Sotto', 'sotto'], ['Sopra', 'sopra'], ['Sinistra', 'sinistra'], ['Destra', 'destra']].map(([n, k]) => ({ sec: 'Cornice', id: 'bordo' + n, label: 'Labbro ' + k, type: 'num', min: 0, max: 15, step: 0.5, def: 3.5, unit: 'mm', show: p => p.latoAperto !== k,
          help: k === 'sotto' ? 'Quanto ogni labbro copre il bordo nero attorno allo schermo, lato per lato, guardando il tablet da davanti come lo userai. Non deve arrivare sullo schermo. 0 = niente labbro.' : undefined })),
        { sec: 'Cornice', id: 'gioco', label: 'Gioco per lato', type: 'num', min: 0, max: 1, step: 0.05, def: 0.3, unit: 'mm', help: 'Spazio attorno al tablet, per lato. Se non entra aumentalo, se balla diminuiscilo.' },
        { sec: 'Stampa', id: 'piatto', label: 'Lato del piatto', type: 'num', min: 150, max: 400, step: 1, def: 250, unit: 'mm', help: 'Anycubic Kobra S1: 250 mm. Se la cornice è più grande si divide in due metà con gli incastri.' },
      ],
    },
    barattolo: {
      label: 'Barattolo',
      artKey: 'disegno',
      params: [
        { sec: 'Misure', id: 'formato', label: 'Misura', type: 'select', def: 'medio', options: [['piccolo', 'Piccolo · Ø 50 × 45 mm'], ['medio', 'Medio · Ø 70 × 70 mm'], ['grande', 'Grande · Ø 90 × 100 mm'], ['alto', 'Alto · Ø 70 × 130 mm'], ['largo', 'Largo · Ø 120 × 80 mm'], ['misura', 'Misure mie']],
          help: 'Misure esterne, con il tappo chiuso. La capienza è nel riquadro delle misure.' },
        { sec: 'Misure', id: 'diametro', label: 'Diametro', type: 'num', min: 30, max: 200, step: 1, def: 70, unit: 'mm', show: p => p.formato === 'misura', help: 'Fuori, dove il tappo è a filo con il barattolo.' },
        { sec: 'Misure', id: 'altezza', label: 'Altezza', type: 'num', min: 30, max: 250, step: 1, def: 70, unit: 'mm', show: p => p.formato === 'misura', help: 'Con il tappo chiuso.' },
        { sec: 'Misure', id: 'pareti', label: 'Spessore pareti', type: 'num', min: 1.2, max: 4, step: 0.4, def: 2, unit: 'mm', help: 'Vale per il barattolo, il collo e la gonna del tappo. Con ugello 0,4: 1,2 = 3 passate, 1,6 = 4, 2 = 5.' },
        { sec: 'Misure', id: 'fondo', label: 'Spessore fondo', type: 'num', min: 1, max: 4, step: 0.2, def: 1.6, unit: 'mm' },
        { sec: 'Tappo', id: 'spCoperchio', label: 'Spessore tappo', type: 'num', min: 1.6, max: 5, step: 0.2, def: 2.4, unit: 'mm' },
        { sec: 'Tappo', id: 'passo', label: 'Passo del filetto', type: 'num', min: 4, max: 12, step: 0.5, def: 6, unit: 'mm',
          help: 'Quanto sale il tappo in un giro. Il filetto è lungo poco meno di un giro: si chiude con un giro solo. Più grande = si avvita prima a imboccare ma il collo è più alto.' },
        { sec: 'Tappo', id: 'profFiletto', label: 'Profondità filetto', type: 'num', min: 1, max: 3, step: 0.1, def: 1.6, unit: 'mm', help: 'Quanto sporge il filetto. Più profondo tiene di più, ma la bocca si stringe del doppio.' },
        { sec: 'Tappo', id: 'gioco', label: 'Gioco per lato', type: 'num', min: 0.2, max: 0.8, step: 0.05, def: 0.4, unit: 'mm', help: 'Spazio tra il filetto del tappo e quello del barattolo, per lato. Il filetto grosso vuole più gioco delle viti: se è duro aumentalo, se balla diminuiscilo.' },
        { sec: 'Tappo', id: 'zigrinatura', label: 'Righe per la presa', type: 'bool', def: true, help: 'Scanalature sulla gonna del tappo per svitarlo con le mani bagnate.' },
        { sec: 'Tappo decorato', id: 'svg', label: 'Il tuo disegno', type: 'svg', palKey: 'disegno', use: { disegno: 'svg' }, unuse: { disegno: 'nessuno' }, using: p => p.disegno === 'svg' },
        { sec: 'Tappo decorato', id: 'disegno', label: 'Disegno', type: 'select', def: 'nessuno', options: [['nessuno', 'Nessuno'], ['svg', 'Il tuo SVG']], show: () => false },   // lo imposta il riquadro qui sopra
        { sec: 'Tappo decorato', id: 'altDisegno', label: 'Altezza disegno', type: 'num', min: 6, max: 150, step: 1, def: 30, unit: 'mm', show: p => p.disegno === 'svg' },
        { sec: 'Tappo decorato', id: 'rotDisegno', label: 'Rotazione disegno', type: 'int', min: 0, max: 345, step: 15, def: 0, unit: '°', wrap: true, show: p => p.disegno === 'svg' },
        { sec: 'Tappo decorato', id: 'posDisegno', label: 'Posizione disegno', type: 'pad', def: [0, 0], show: p => p.disegno === 'svg', help: 'Le frecce spostano il disegno sul tappo; il centro lo rimette al suo posto. Fuori dal cerchio viene tagliato.' },
        { sec: 'Tappo decorato', id: 'stileCop', label: 'Stile', type: 'select', def: 'filo', options: [['filo', 'A filo (a colori)'], ['inciso', 'Inciso']],
          help: 'Il tappo si stampa capovolto, con la faccia di sopra sul piatto. A filo: i colori sono nei primi strati e la superficie resta liscia (multicolore, o cambio filamento). Inciso: scavato.' },
        layerP({ sec: 'Tappo decorato', id: 'profCop', label: 'Spessore', min: 0.2, max: 1.6, def: 0.6 }),
        ...withRot(linesP('Scritta sul tappo', '', '', 8, null, 40, 'Altezza delle maiuscole (i loghi sono alti 1,35 volte). Con i pulsanti sotto il campo metti il logo SP e i visi. Se non ci sta viene ridotta da sola.')),
        { sec: 'Scritta sul tappo', id: 'carattere', label: 'Carattere', type: 'select', def: 'tondo', options: FONT_OPTS },
        Object.assign(nozzleP('Scritta sul tappo'), { show: p => hasLogo(p) || p.disegno === 'svg' }),
        ...markP(true),
        ...colorsP(['Colore 1 · tappo e barattolo', 'Colore 2', 'Colore 3', 'Colore 4'], 'disegno'),
        { sec: 'Colori', id: 'colTesto', label: 'Colore della scritta', type: 'select', def: 'auto', options: [['auto', 'Auto'], ['2', '2'], ['3', '3'], ['4', '4']], help: 'Solo con lo stile a filo. Auto: il colore che si legge meglio sul tappo.' },
      ],
    },
    schede: {
      label: 'Box schede ESP',
      params: [
        { sec: 'Processore', id: 'cpu', label: 'Processore', type: 'select', menu: true, def: 'd1mini', options: schedeOpts('cpu'),
          help: 'Sta sul fondo, contro la parete sinistra da cui esce la USB, con i piedini in su.' },
        { sec: 'Processore', id: 'cpuAria', label: 'Prese d\'aria nel coperchio', type: 'select', def: 'no', options: [['no', 'No'], ['si', 'Sì']], help: 'Fessure da 2 mm nel coperchio sopra la scheda.' },
        { sec: 'Processore', id: 'cpuPin', label: 'Piedini saldati', type: 'select', def: 'componenti', options: [['componenti', 'Dal lato dei componenti'], ['sotto', 'Dal lato opposto (scheda capovolta)']],
          help: 'I piedini stanno sempre in su. Dal lato dei componenti: la scheda sta dritta. Dal lato opposto: la scheda è capovolta, i componenti e la USB stanno sotto. In tutti e due i casi il circuito poggia su un gradino. Serve anche a mettere la porta USB all\'altezza giusta.' },
        ...[1, 2, 3, 4, 5].flatMap(i => [
          { sec: 'Moduli', id: 'mod' + i, label: 'Modulo ' + i, type: 'select', menu: true, def: i === 1 ? 'mpu6050' : 'nessuno', options: [['nessuno', 'Nessuno'], ...schedeOpts('mod')],
            help: i === 1 ? 'In fila a destra del processore, sul fondo, componenti e piedini in su.' : undefined },
          { sec: 'Moduli', id: 'mod' + i + 'Liv', label: 'Modulo ' + i + ': dove', type: 'select', def: 'fondo', options: [['fondo', 'Sul fondo'], ['coperchio', 'Sotto il coperchio']], show: p => p['mod' + i] && p['mod' + i] !== 'nessuno',
            help: i === 1 ? 'Sotto il coperchio: per display e sensori di luce o d\'aria. Il modulo sta contro una parete, componenti in su e piedini in giù, appoggiato a una mensola della parete e a due gambe sottili; quando chiudi il coperchio il bordino e dei pioli lo bloccano. Nel coperchio sopra c\'è la finestra.' : undefined },
          { sec: 'Moduli', id: 'mod' + i + 'Parete', label: 'Modulo ' + i + ': parete', type: 'select', def: 'davanti', options: [['davanti', 'Davanti'], ['dietro', 'Dietro'], ['destra', 'Destra']], show: p => p['mod' + i] && p['mod' + i] !== 'nessuno' && p['mod' + i + 'Liv'] === 'coperchio',
            help: i === 1 ? 'La parete sinistra no: lì c\'è il processore con la USB. La fila sul fondo si allontana da questa parete quanto serve.' : undefined },
          { sec: 'Moduli', id: 'mod' + i + 'Lungo', label: 'Modulo ' + i + ': posizione lungo la parete', type: 'num', min: -150, max: 150, step: 0.5, def: 0, unit: 'mm', show: p => p['mod' + i] && p['mod' + i] !== 'nessuno' && p['mod' + i + 'Liv'] === 'coperchio',
            help: i === 1 ? 'Distanza del centro del modulo dal centro della parete: positiva verso destra, guardando la parete da fuori.' : undefined },
          { sec: 'Moduli', id: 'mod' + i + 'Aria', label: 'Modulo ' + i + ': prese d\'aria nel coperchio', type: 'select', def: 'no', options: [['no', 'No'], ['si', 'Sì']], show: p => p['mod' + i] && p['mod' + i] !== 'nessuno',
            help: i === 1 ? 'Fessure da 2 mm nel coperchio sopra il modulo (per esempio per l\'ENS160).' : undefined },
          { sec: 'Moduli', id: 'mod' + i + 'Rot', label: 'Modulo ' + i + ': rotazione', type: 'select', def: '0', options: [['0', '0°'], ['90', '90°'], ['180', '180°'], ['270', '270°']], show: p => p['mod' + i] && p['mod' + i] !== 'nessuno',
            help: i === 1 ? 'Gira l\'alloggio del modulo, visto dall\'alto in senso antiorario (con lui girano i piedini).' : undefined },
        ]),
        ...[1, 2, 3, 4].flatMap(i => [
          { sec: 'LED', id: 'led' + i, label: 'LED ' + i, type: 'select', def: 'nessuno', options: [['nessuno', 'Nessuno'], ['davanti', 'Parete davanti'], ['dietro', 'Parete dietro'], ['sinistra', 'Parete sinistra (USB)'], ['destra', 'Parete destra']],
            help: i === 1 ? 'Foro nella parete e, dentro, una culla che parte dal fondo e regge il LED con le saldature e i dupont. Il LED si infila da dentro con il collarino contro la parete. Occupa il suo tratto di parete come un modulo: la scatola cresce perché ci stia accanto agli altri.' : undefined },
          { sec: 'LED', id: 'led' + i + 'D', label: 'LED ' + i + ': diametro', type: 'select', def: '5', options: [['3', '3 mm'], ['5', '5 mm']], show: p => p['led' + i] && p['led' + i] !== 'nessuno' },
          { sec: 'LED', id: 'led' + i + 'Pos', label: 'LED ' + i + ': posizione lungo la parete', type: 'num', min: -150, max: 150, step: 0.5, def: 0, unit: 'mm', show: p => p['led' + i] && p['led' + i] !== 'nessuno',
            help: i === 1 ? 'Distanza del centro del LED dal centro della parete: positiva verso destra, guardando la parete da fuori. Se lì c\'è già qualcosa va al punto libero più vicino. Sulla parete sinistra il LED sta davanti al processore con valori da 0 in su, dietro con valori negativi.' : undefined },
          { sec: 'LED', id: 'led' + i + 'Z', label: 'LED ' + i + ': altezza', type: 'num', min: 0, max: 120, step: 0.5, def: 10, unit: 'mm', show: p => p['led' + i] && p['led' + i] !== 'nessuno',
            help: i === 1 ? 'Dal fondo interno al centro del LED. Se è troppo in basso o troppo in alto (sotto il bordino del coperchio) si ferma al limite.' : undefined },
        ]),
        { sec: 'LED', id: 'ledSpazio', label: 'Spazio dietro i LED', type: 'num', min: 5, max: 80, step: 0.5, def: 25, unit: 'mm', show: p => [1, 2, 3, 4].some(i => p['led' + i] && p['led' + i] !== 'nessuno'),
          help: 'Quanto serve dentro la scatola per LED, saldature e dupont, misurato dalla parete. La culla sotto è lunga così.' },
        { sec: 'Viti', id: 'viteM', label: 'Viti stampate', type: 'select', def: 'M6', options: [['M6', 'M6'], ['M8', 'M8'], ['M10', 'M10']],
          help: 'Il coperchio si chiude con 4 viti stampate a testa svasata: entrano da sotto il fondo, a filo, e si avvitano nelle boccole filettate sotto il coperchio.' },
        { sec: 'Viti', id: 'viteGioco', label: 'Gioco del filetto per lato', type: 'num', min: 0.05, max: 0.6, step: 0.05, def: 0.15, unit: 'mm', help: 'Spazio su ogni fianco tra vite e foro. Se la vite è dura aumentalo di 0,05, se balla riducilo.' },
        { sec: 'Scatola', id: 'altezza', label: 'Altezza interna', type: 'num', min: 5, max: 120, step: 0.5, def: 25, unit: 'mm', help: 'Dal fondo al coperchio, spessori esclusi. Sopra i piedini ci vogliono circa 20 mm per i dupont e la curva dei fili.' },
        { sec: 'Scatola', id: 'margine', label: 'Spazio attorno agli alloggi', type: 'num', min: 0, max: 40, step: 0.5, def: 3, unit: 'mm', help: 'Davanti, dietro e a destra (a sinistra il processore sta contro la parete).' },
        { sec: 'Scatola', id: 'distanza', label: 'Distanza tra gli alloggi', type: 'num', min: 0, max: 30, step: 0.5, def: 3, unit: 'mm' },
        { sec: 'Scatola', id: 'pareteAll', label: 'Pareti degli alloggi', type: 'num', min: 0.8, max: 3, step: 0.4, def: 1.2, unit: 'mm', help: 'Pareti piene attorno a ogni scheda, alte fino alla faccia di sopra del circuito.' },
        { sec: 'Scatola', id: 'gradinoH', label: 'Altezza del gradino', type: 'num', min: 0.6, max: 8, step: 0.1, def: 2.5, unit: 'mm', help: 'Dentro ogni alloggio il circuito poggia su un gradino lungo il bordo e sotto resta vuoto, per le punte dei piedini saldati e i componenti di sotto. Se la scheda è capovolta il gradino si alza da solo sopra i componenti.' },
        { sec: 'Scatola', id: 'gradinoL', label: 'Larghezza del gradino', type: 'num', min: 0.6, max: 3, step: 0.2, def: 1, unit: 'mm', help: 'Quanto il gradino entra sotto il bordo della scheda. Sotto le file di piedini si interrompe.' },
        { sec: 'Scatola', id: 'gioco', label: 'Gioco attorno alle schede per lato', type: 'num', min: 0.1, max: 1, step: 0.1, def: 0.3, unit: 'mm', help: 'Per lato.' },
        { sec: 'Scatola', id: 'pareti', label: 'Spessore pareti', type: 'num', min: 0.8, max: 3.2, step: 0.4, def: 2, unit: 'mm' },
        { sec: 'Scatola', id: 'fondo', label: 'Spessore fondo', type: 'num', min: 0.8, max: 3, step: 0.2, def: 1.6, unit: 'mm' },
        { sec: 'Scatola', id: 'spCoperchio', label: 'Spessore coperchio', type: 'num', min: 1, max: 4, step: 0.2, def: 2, unit: 'mm' },
        { sec: 'Scatola', id: 'raggio', label: 'Raggio angoli', type: 'num', min: 1, max: 10, step: 0.5, def: 4, unit: 'mm' },
      ],
    },
    tennis: {
      label: 'Tennis',
      params: [
        { sec: 'Modello', id: 'modello', label: 'Modello', type: 'select', def: 'bottone', options: [['bottone', 'Bottone'], ['verme', 'Verme (lungo)']],
          help: 'Il bottone ha un disco davanti e uno dietro le corde, uniti da una parte centrale che si incastra tra le due corde verticali centrali: due pezzi che scattano insieme. Il verme appoggia su più corde verticali, con un tassello ogni due spazi, e ha più spazio per la scritta.' },
        ...dampShapeP('Forma', p => p.modello === 'bottone'),
        { sec: 'Misure', id: 'larghezza', label: 'Larghezza', type: 'num', min: 18, max: 35, step: 0.5, def: 24, unit: 'mm', show: p => p.modello === 'bottone', help: 'Di traverso alle corde. Più grande e più spesso smorza di più ma pesa di più.' },
        { sec: 'Misure', id: 'altezza', label: 'Spessore dei dischi', type: 'num', min: 3.5, max: 8, step: 0.5, def: 4, unit: 'mm', show: p => p.modello === 'bottone', help: 'Di ciascuno dei due dischi, davanti e dietro le corde: sono uguali.' },
        { sec: 'Misure', id: 'lunghezza', label: 'Lunghezza', type: 'num', min: 60, max: 130, step: 1, def: 100, unit: 'mm', show: p => p.modello === 'verme' },
        { sec: 'Misure', id: 'altVerme', label: 'Altezza', type: 'num', min: 8, max: 14, step: 0.5, def: 10, unit: 'mm', show: p => p.modello === 'verme' },
        { sec: 'Misure', id: 'spessore', label: 'Spessore', type: 'num', min: 2.4, max: 5, step: 0.2, def: 3.6, unit: 'mm', show: p => p.modello === 'verme' },
        { sec: 'Corde', id: 'schema', label: 'Schema corde', type: 'select', def: '16x19', options: [['16x19', '16×19 (aperto)'], ['18x20', '18×20 (fitto)'], ['misura', 'Misura tua']],
          help: 'È scritto sul telaio, di solito sul cuore della racchetta. Con "Misura tua" metti la distanza tra le corde centrali.' },
        { sec: 'Corde', id: 'interasse', label: 'Distanza tra le corde centrali', type: 'num', min: 8, max: 16, step: 0.1, def: 12.5, unit: 'mm', show: p => p.schema === 'misura',
          help: 'Da centro a centro delle due corde verticali centrali, sotto l\'ultima corda orizzontale.' },
        { sec: 'Corde', id: 'calibro', label: 'Calibro corda', type: 'num', min: 1.1, max: 1.45, step: 0.05, def: 1.25, unit: 'mm', help: 'È sulla confezione delle corde: 15L = 1,35, 16 = 1,30, 16L = 1,25, 17 = 1,20.' },
        { sec: 'Corde', id: 'presa', label: 'Presa', type: 'num', min: 0, max: 1, step: 0.1, def: 0.4, unit: 'mm', help: 'Quanto la parte che entra tra le corde è più larga dello spazio tra le corde: le corde la stringono. Se scivola via aumentala, se non entra diminuiscila.' },
        ...oneTextP('ACE', 4, [['rilievo', 'In rilievo'], ['filo', 'A filo, colorata'], ['incisa', 'Incisa']]),
        ...markP(true),
        ...dampColorsP(p => p.modello === 'bottone'),
      ],
    },
    padel: {
      label: 'Padel',
      params: [
        { sec: 'Modello', id: 'tipo', label: 'Modello', type: 'select', def: 'tappo', options: [['tappo', 'Tappo nel foro'], ['passante', 'Passante (tutto lo spessore)']],
          help: 'Il tappo entra da una faccia e ha la testa con la scritta. Il passante attraversa tutta la racchetta e fuori resta solo un colletto sottile.' },
        ...dampShapeP('Forma testa', p => p.tipo === 'tappo'),
        { sec: 'Foro', id: 'foro', label: 'Diametro foro', type: 'num', min: 8, max: 14, step: 0.1, def: 12, unit: 'mm', help: 'I fori delle racchette da padel sono da 9 a 13 mm: misurali con il calibro.' },
        { sec: 'Foro', id: 'presa', label: 'Presa', type: 'num', min: 0, max: 0.8, step: 0.1, def: 0.3, unit: 'mm', help: 'Quanto il gambo è più grosso del foro. Se esce da solo aumentala, se non entra diminuiscila.' },
        { sec: 'Misure', id: 'diamTesta', label: 'Larghezza testa', type: 'num', min: 12, max: 28, step: 0.5, def: 19, unit: 'mm', show: p => p.tipo === 'tappo' },
        { sec: 'Misure', id: 'spTesta', label: 'Spessore testa', type: 'num', min: 1.6, max: 3, step: 0.2, def: 2, unit: 'mm', show: p => p.tipo === 'tappo' },
        { sec: 'Misure', id: 'gambo', label: 'Lunghezza gambo', type: 'num', min: 6, max: 20, step: 0.5, def: 10, unit: 'mm', show: p => p.tipo === 'tappo' },
        { sec: 'Misure', id: 'spRacchetta', label: 'Spessore racchetta', type: 'num', min: 30, max: 40, step: 0.5, def: 38, unit: 'mm', show: p => p.tipo === 'passante', help: 'Quasi tutte sono da 38 mm; alcune leggere o da ragazzi da 36 o meno.' },
        ...oneTextP('SP', 4, [['filo', 'A filo, colorata'], ['incisa', 'Incisa']]),
        ...markP(true),
        { sec: 'Stampa', id: 'copie', label: 'Quanti', type: 'int', min: 1, max: 8, def: 2, help: 'Di solito si mettono a coppie, uno per faccia.' },
        ...dampColorsP(p => p.tipo === 'tappo'),
      ],
    },
  };

  // ================= GRUPPI (pagina iniziale) =================
  const GROUPS = [
    { id: 'natale', title: 'Natale', cat: 'Feste', desc: 'Palline (anche a spirale, intere senza supporti), palle piatte con disegni e nome, decorazioni con il nome, alberi, stelle puntale, bastoncini di zucchero a pezzi, lanterne, formine per biscotti e kit da montare (casetta, lanterna e albero su una cartolina con i pezzi da staccare). Fino a tre colori.', modes: ['pallina', 'spirale', 'palla', 'piatto', 'albero', 'stella', 'bastoncino', 'casetta', 'lanternakit', 'alberokit', 'lanterna', 'formina'], thumb: 'pallina' },
    { id: 'gridfinity', title: 'Gridfinity', cat: 'Organizzazione', desc: 'Contenitori impilabili, cassettiere con cassetti e basi a griglia da 42 mm.', modes: ['bin', 'cab', 'base'], thumb: 'cab' },
    { id: 'lego', title: 'Cassetti modulari', cat: 'Organizzazione', desc: 'Mattoncini con cassetto che si impilano come i Lego: vaschetta e coperchio con i bottoncini, a scatto o incollato, cassetto con o senza guide e separatori estraibili. Poca plastica, tutto stampato dritto.', modes: ['lego'], thumb: 'lego' },
    { id: 'rack', title: 'Rack telefoni', cat: 'Organizzazione', desc: 'Rack a fessure per riporre telefoni e tablet, anche di spessori diversi.', modes: ['rack'], thumb: 'rack' },
    { id: 'cover', title: 'Cover telefono', cat: 'Accessori', desc: 'Cover per iPhone dal 12 al 17 con le misure dei disegni Apple, OnePlus Nord, Motorola Edge 60 Neo (dalla HardShell V3), o per qualsiasi telefono con le tue misure. TPU o PLA/PETG a scatto, cornice per le lenti, cavalletto, scritta e il tuo SVG sul retro.', modes: ['cover'], thumb: 'cover' },
    { id: 'animali', title: 'Animali', cat: 'Accessori', desc: 'Medagliette per i collari di cani e gatti: osso, cuore, tondo, tondo con la zampa e altre forme, nome davanti e telefono dietro, a filo colorati o incisi; foro per l\'anellino, asola o fessure per far passare il collare.', modes: ['collare'], thumb: 'collare' },
    { id: 'vasi', title: 'Vasi', cat: 'Casa e giardino', desc: 'Vasi e fioriere per aromatiche, normali con sottovaso o autoirriganti.', modes: ['vaso'], thumb: 'vaso' },
    { id: 'barattoli', title: 'Barattoli', cat: 'Casa e giardino', desc: 'Barattoli tondi con tappo a vite: filetto grosso che si chiude con un giro solo, cinque misure o le tue, scritta, loghi e il tuo SVG sul tappo. Senza supporti.', modes: ['barattolo'], thumb: 'barattolo' },
    { id: 'supporti', title: 'Mensole, reggimensole e ganci', cat: 'Casa e giardino', desc: 'Mensole tipo MOSSLANDA con schienale e viti in alto, o piatte, in tante forme e divise in pezzi col carico massimo calcolato; squadre per mensole con rinforzo e viti, ganci a muro, appendiabiti, ganci sopra porta, per tubi e a S.', modes: ['ripiano', 'mensola', 'gancio'], thumb: 'gancio' },
    { id: 'scaffali', title: 'Scaffali', cat: 'Casa e giardino', desc: 'Scaffali leggeri a misura, da 2 a 8 ripiani a griglia o chiusi, con viti o perni esagonali. Ripiani e piedi si stampano a parte, senza supporti, e un ripiano in più si aggiunge quando vuoi.', modes: ['scaffale'], thumb: 'scaffale' },
    { id: 'mappa', title: 'Quadro mappa', cat: 'Casa e giardino', desc: 'Un pezzo di città da appendere: palazzi, strade, verde e acqua veri, da un indirizzo o da coordinate. A strati da incollare, un colore per foglio, o multicolore con il rilievo del terreno; cornice, targhetta e segnaposto. Internet serve solo per scaricare la mappa.', modes: ['mappa'], thumb: 'mappa' },
    { id: 'tubi', title: 'Tubi e guarnizioni', cat: 'Casa e giardino', desc: 'Raccordi per tubi, fontane e irrigazione con filetto gas da 1/8" a 2", portagomma e incastro con O-ring per le fontane, dritti, a gomito, a T, a Y e tappi; O-ring AS568, anelli e guarnizioni piatte da stampare in TPU.', modes: ['raccordo', 'oring'], thumb: 'raccordo' },
    { id: 'powerbank', title: 'Powerbank', cat: 'Elettronica', desc: 'Scatola per un powerbank fai-da-te: celle 18650 con contatti a molla come le pile, quattro schede di ricarica con le porte già al loro posto, coperchio a slitta o a viti nascoste.', modes: ['powerbank'], thumb: 'powerbank' },
    { id: 'schede', title: 'Box schede ESP', cat: 'Elettronica', desc: 'Scatola per un processore ESP e i suoi moduli, in fila sul fondo nei loro alloggi, piedini in su, USB che esce dalla parete. In costruzione, un passo alla volta.', modes: ['schede'], thumb: 'schede' },
    { id: 'tablet', title: 'Supporto tablet', cat: 'Elettronica', desc: 'Cornice con base per usare un tablet senza custodia come schermo di Home Assistant: Fire HD 10, HD 8, Fire 7 o misure tue, orizzontale o verticale, lato aperto per presa e tasti. Se non entra nel piatto si divide in due con gli incastri.', modes: ['tablet'], thumb: 'tablet' },
    { id: 'elettrico', title: 'Placche e scatole elettriche', cat: 'Elettronica', desc: 'Placche per interruttori Vimar (Plana, Arké, Eikon) e BTicino (Living Light, Living Now, Matix, Magic) o con le misure del tuo supporto, spiegate con un disegno. Scatole italiane 502, 503, 504, 506E e 506L da esterno o da incasso, coperchi ciechi anche con foro per cavo, sensore o display, e prolunghe per le scatole murate troppo in fondo. Scatole e prolunghe solo per bassa tensione.', modes: ['placca', 'scatolaEl', 'coperchioEl', 'prolungaEl'], thumb: 'placca' },
    { id: 'racchette', title: 'Antivibrazione', cat: 'Sport', desc: 'Antivibrazione con il tuo nome per racchette da tennis (bottone o verme, per corde 16×19 e 18×20) e da padel (tappo o passante per i fori della racchetta). Da stampare in TPU.', modes: ['tennis', 'padel'], thumb: 'tennis' },
    { id: 'viteria', title: 'Viti e bulloni', cat: 'Meccanica', desc: 'Viti e bulloni con filetto metrico ISO, dadi, rondelle e perni a scatto.', modes: ['vite', 'bullone', 'perno'], thumb: 'bullone' },
  ];
  const groupOf = (mode) => GROUPS.find(g => g.modes.includes(mode)) || GROUPS[0];

  // strumento attivo: 'gen' (generatore), 'cut' (Taglia), 'tex' (Texture); TOOLS si riempie all'avvio
  let tool = 'gen';
  const TOOLS = {};

  // ================= STATO =================
  const LS = 'gp3d.v1';
  let state = { mode: 'bin', values: {}, open: 0.35 };
  try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && MODES[s.mode]) state = Object.assign(state, s); } catch (e) {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} };
  // Annulla/Ripeti del generatore: prima di ogni modifica si salvano i valori del tipo di oggetto
  const genHist = new SPWB.History(100);
  const genSnap = (mode) => ({ mode: mode || state.mode, v: state.values[mode || state.mode] ? JSON.parse(JSON.stringify(state.values[mode || state.mode])) : null });
  const remember = (key, mode) => genHist.push(genSnap(mode), key);
  // aggiunge a una mappa già scaricata i dati IGM della stessa area; dice se il browser li ha salvati
  async function leggiIgm(file, id) {
    const M = SPMAPPA.get(id); if (!M) throw new Error('prima scarica la mappa');
    const igm = await SPIGM.estrai(file, M, (t) => setStatus(t, 'busy'));
    return SPMAPPA.salva(Object.assign({}, M, { igm }));
  }
  function values(mode) {
    const v = {};
    for (const p of MODES[mode].params) {
      const stored = state.values[mode] && state.values[mode][p.id];
      v[p.id] = stored !== undefined ? stored : p.def;
      // valori salvati che non esistono più (es. i vecchi motivi): torno al valore iniziale
      if (p.type === 'select' && p.options && !p.options.some(o => o[0] === v[p.id])) v[p.id] = p.def;
    }
    // menu con le voci che dipendono dagli altri valori (es. i pezzi in cui si divide la mensola)
    for (const p of MODES[mode].params) if (p.optionsOf && !p.optionsOf(v).some(o => o[0] === v[p.id])) v[p.id] = p.optionsOf(v)[0][0];
    // "Colori del disegno" senza colori scelti: prendo quelli del disegno
    if (v.tavolozza === 'disegno' && !(state.values[mode] && state.values[mode].col1 !== undefined)) Object.assign(v, artPal(v, MODES[mode].artKey) || {});
    return v;
  }

  // ================= UI CONTROLLI =================
  const $ = (s) => document.querySelector(s);
  const panel = $('#params');
  // ---- "Minima stampabile": la misura più piccola in cui le righe dei loghi (o i dettagli del disegno) restano larghe abbastanza ----
  // Larghezza minima di una riga: come il programma ingrossa i loghi (ugello × 1,05). A filo a colori il doppio abbondante (2,2 ×):
  // due passate del primo strato, sennò lo slicer non riempie le righe del colore della scritta.
  const LOGO_IDS = { sp: 'SP', viso: 'viso', visonatale: 'visoNatale' };
  const minLine = (v) => { const noz = +v.ugello || 0.4; return { w: noz * 1.05, r: noz * 0.45, noz }; };
  function minSizeOf(p, v, cheap) {
    const n = minLine(v), m = /^altTesto(\d?)$/.exec(p.id);
    if (m) {
      const i = m[1] || '1', tp = MODES[state.mode].params.find(q => q.type === 'text' && q.logos && (q.id === (i === '1' ? 'scritta' : 'scritta' + i) || q.id === 'testo' + i));
      const ids = [...String(tp ? v[tp.id] || '' : '').matchAll(/\{(visonatale|viso)\}/gi)].map(x => LOGO_IDS[x[1].toLowerCase()]);
      // come logoMinH in natale.js: linee + spazi almeno tre passate, spazi almeno una; i loghi sono alti 1,35 volte la riga
      const L = window.SPRECOLO_LOGOS || {}, hs = ids.map(id => L[id] && L[id].wl && Math.max(3 * n.w / (L[id].wl + L[id].wg), n.w / L[id].wg)).filter(Boolean);
      return hs.length ? Object.assign({ val: Math.max(...hs) / 1.35, kind: 'logo' }, n) : null;
    }
    const artId = p.id === 'altDisegno' ? (v.disegno === 'svg' ? 'svg' : null) : (p.id === 'altezza' && v.forma && isArtId(v.forma) ? v.forma : null);
    if (!artId || (artId === 'svg' && !(v.svg && v.svg.text))) return null;
    if (cheap) return { kind: 'art' };
    const h = G && G.artMin ? G.artMin(artId, v.svg, n.r) : null;
    return h ? Object.assign({ val: h, kind: 'art' }, n) : null;
  }
  const fmtNum = (v, step) => { const d = step < 1 ? (String(step).split('.')[1] || '').length : 0; return Number(v).toFixed(d); };

  // quadro mappa: luogo cercato ma non ancora scaricato
  let mappaTesto = '', mappaCoord = ['', ''], mappaTrovati = [], mappaScelta = null, mappaOccupata = false, mappaAvvisi = [], igmFile = null, igmProv = '';
  function renderParams() {
    const mode = state.mode, v = values(mode);
    panel.innerHTML = '';
    const sections = new Map();
    for (const p of MODES[mode].params) {
      if (!sections.has(p.sec)) {
        const det = document.createElement('details');
        // sezioni chiuse tranne la prima (e quella del proprio SVG); poi si ricorda cosa ha aperto l'utente
        const os = ((state.openSecs ||= {})[mode] ||= [MODES[mode].params[0].sec, ...MODES[mode].params.filter(q => q.type === 'svg').map(q => q.sec)]);
        det.className = 'sec'; det.open = os.includes(p.sec);
        det.innerHTML = `<summary>${p.sec}</summary><div class="rows"></div>`;
        det.addEventListener('toggle', () => { const l = state.openSecs[mode] = state.openSecs[mode].filter(x => x !== p.sec); if (det.open) l.push(p.sec); save(); });
        panel.appendChild(det); sections.set(p.sec, det.querySelector('.rows'));
      }
      const row = document.createElement('div');
      row.className = 'row'; row.dataset.id = p.id;
      const idAttr = `p-${mode}-${p.id}`;
      if (p.type === 'figura') {
        row.className = 'row fig'; row.innerHTML = p.draw(v);
      } else if (p.type === 'color') {
        row.classList.add('bool');
        row.innerHTML = `<label for="${idAttr}">${p.label}</label><input type="color" id="${idAttr}" value="${esc(v[p.id])}">`;
        row.querySelector('input').addEventListener('input', (e) => set(p, e.target.value, true));
      } else if (p.type === 'bool') {
        row.classList.add('bool');
        row.innerHTML = `<label for="${idAttr}">${p.label}</label><input type="checkbox" role="switch" id="${idAttr}" ${v[p.id] ? 'checked' : ''}>`;
        row.querySelector('input').addEventListener('change', (e) => set(p, e.target.checked));
      } else if (p.type === 'text') {
        row.classList.add('sel');
        row.innerHTML = `<label for="${idAttr}">${p.label}</label><input class="txt" type="text" id="${idAttr}" value="${esc(v[p.id] || '')}" placeholder="${esc(p.placeholder || '')}" autocomplete="off">`;
        const ti = row.querySelector('input');
        ti.addEventListener('input', () => set(p, ti.value, true));
        if (p.logos) {
          // pulsanti per inserire i loghi dove c'è il cursore
          const bar = document.createElement('div');
          bar.className = 'logo-ins';
          bar.innerHTML = `<span>Inserisci</span><button type="button" class="chip" data-t="{viso}">Viso</button><button type="button" class="chip" data-t="{visoNatale}">Viso di Natale</button>`;
          bar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
            const a = ti.selectionStart ?? ti.value.length, z = ti.selectionEnd ?? a, t = b.dataset.t;
            ti.value = ti.value.slice(0, a) + t + ti.value.slice(z);
            ti.focus(); ti.setSelectionRange(a + t.length, a + t.length);
            set(p, ti.value);
          }));
          row.appendChild(bar);
        }
      } else if (p.type === 'svg') {
        // riquadro sempre visibile per caricare un proprio disegno SVG (anche trascinandolo);
        // il file resta salvato nel browser insieme agli altri valori
        row.classList.add('svg-row');
        const cur = v[p.id], using = cur && cur.name && p.using(v);
        row.innerHTML = `<div class="svg-card${using ? ' on' : ''}">
          <div class="svg-head"><b>${p.label} (SVG)</b>${using ? '<span class="tag">in uso</span>' : ''}</div>
          ${cur && cur.name ? `<div class="fname">${esc(cur.name)}</div>` : '<div class="svg-hint">Trascina qui un file .svg, oppure</div>'}
          <div class="svg-btns">
            <label class="btn${cur && cur.name ? '' : ' primary'}" for="${idAttr}">${cur && cur.name ? 'Cambia file…' : 'Carica SVG…'}</label>
            ${cur && cur.name && !using ? '<button type="button" class="btn primary use">Usa questo</button>' : ''}
            ${using ? '<button type="button" class="btn unuse">Usa la libreria</button>' : ''}
            ${cur && cur.name ? '<button type="button" class="btn clear">Togli</button>' : ''}
          </div>
          ${cur && cur.bg ? `<label class="svg-nobg"><input type="checkbox" class="nobg"${cur.noBg ? ' checked' : ''}> Togli lo sfondo</label>` : ''}
          <input id="${idAttr}" type="file" accept=".svg,image/svg+xml" hidden>
          <p class="help">Il tuo disegno vettoriale al posto di quelli della libreria: i colori vanno sui tuoi filamenti, i tratti diventano linee piene.</p>
        </div>`;
        const apply = (val, extra) => {
          const cur2 = Object.assign({}, values(state.mode), { [p.id]: val }, extra || {});
          const upd = cur2.tavolozza === 'disegno' ? artPal(cur2, p.palKey) : null;
          remember('svg:' + p.id);
          Object.assign((state.values[state.mode] ||= {}), { [p.id]: val }, extra || {}, upd || {});
          // disegno nuovo (o sfondo tolto/rimesso): se è troppo piccolo per stamparne i dettagli lo porto alla misura minima stampabile
          let grown = null;
          if (val && val.text) {
            const sp = MODES[state.mode].params.find(q => q.id === 'altDisegno' || (q.id === 'altezza' && MODES[state.mode].params.some(o => o.id === 'forma')));
            const cv = sp && values(state.mode), r = sp && minSizeOf(sp, cv);
            if (r && r.val) {
              const st = sp.step || 0.5, want = Math.min(sp.max, Math.ceil(r.val / st - 1e-9) * st);
              if (+cv[sp.id] < want - 1e-9) { state.values[state.mode][sp.id] = +want.toFixed(4); grown = want; }
            }
          }
          save(); renderParams(); schedule(60);
          const gm = grown ? `Disegno portato a ${fmtNum(grown, 0.5).replace('.', ',')} mm, la misura minima perché i dettagli si stampino` : '';
          if (gm) setStatus(gm);
          return gm;
        };
        const load = (file) => {
          if (!file) return;
          if (file.size > 1.5e6) { setStatus('File SVG troppo grande (massimo 1,5 MB)', 'err'); return; }
          const rd = new FileReader();
          rd.onload = () => {
            const text = String(rd.result || '');
            // se c'è un riquadro di sfondo (foto convertita in SVG) lo tolgo subito: si rimette con la casella
            let bg = false;
            try { bg = !!window.SPLAB_SVG.parse(text).bg; } catch (err) { bg = false; }
            const pal = svgPal(text, bg);
            if (!pal) { setStatus('Nel file non ho trovato forme da usare: serve un SVG con aree colorate o tratti', 'err'); return; }
            const gm = apply({ name: file.name, text, pal, bg, noBg: bg }, p.use);
            if (bg) setStatus('Ho tolto lo sfondo del disegno: se ti serve, rimettilo con la casella "Togli lo sfondo"' + (gm ? '. ' + gm : ''));
          };
          rd.readAsText(file);
        };
        row.querySelector('input').addEventListener('change', (e) => load(e.target.files && e.target.files[0]));
        const card = row.querySelector('.svg-card');
        card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag'); });
        card.addEventListener('dragleave', () => card.classList.remove('drag'));
        card.addEventListener('drop', (e) => { e.preventDefault(); card.classList.remove('drag'); load(e.dataTransfer.files && e.dataTransfer.files[0]); });
        const u = row.querySelector('.use'); if (u) u.addEventListener('click', () => apply(cur, p.use));
        const n = row.querySelector('.unuse'); if (n) n.addEventListener('click', () => apply(cur, p.unuse));
        const nb = row.querySelector('.nobg');
        if (nb) nb.addEventListener('change', () => { const pal = svgPal(cur.text, nb.checked); if (pal) apply(Object.assign({}, cur, { noBg: nb.checked, pal })); });
        const cl = row.querySelector('.clear'); if (cl) cl.addEventListener('click', () => apply(null, p.unuse));   // via il file: si torna al disegno di prima
      } else if (p.type === 'luogo') {
        // ricerca del luogo: parte solo con il pulsante o Invio
        row.classList.add('luogo-row');
        const sc = mappaScelta || v[p.id];
        row.innerHTML = `<div class="svg-card"><label for="${idAttr}"><b>${p.label}</b></label>
          <div class="luogo-in"><input class="txt" type="text" id="${idAttr}" value="${esc(mappaTesto)}" placeholder="es. Piazza Navona, Roma" autocomplete="off"><button type="button" class="btn cerca">Cerca</button></div>
          ${mappaTrovati.length > 1 ? `<select class="txt" aria-label="Luoghi trovati">${mappaTrovati.map((q, i) => `<option value="${i}"${q === mappaScelta ? ' selected' : ''}>${esc(q.lungo || q.nome)}</option>`).join('')}</select>` : ''}
          <div class="luogo-o">oppure le coordinate</div>
          <div class="luogo-in"><input class="txt lat" type="text" inputmode="text" aria-label="Latitudine" placeholder="Latitudine" value="${esc(mappaCoord[0])}" autocomplete="off"><input class="txt lon" type="text" inputmode="text" aria-label="Longitudine" placeholder="Longitudine" value="${esc(mappaCoord[1])}" autocomplete="off"><button type="button" class="btn usa">Usa</button></div>
          <div class="svg-hint">${sc ? `Centro: ${esc(sc.nome || 'coordinate')} (${(+sc.lat).toFixed(5)}, ${(+sc.lon).toFixed(5)})` : 'Le coordinate puoi anche incollarle tutte e due insieme nella prima casella, come le copi da una mappa web.'}</div></div>`;
        const ti = row.querySelector('input'), bt = row.querySelector('.cerca'), sl = row.querySelector('select');
        const la = row.querySelector('.lat'), lo = row.querySelector('.lon');
        // coordinate incollate insieme in una casella: si dividono da sole
        const dividi = (e) => { const c = SPMAPPA.coordinate(e.target.value); if (c) { la.value = c.lat; lo.value = c.lon; } };
        const usa = () => {
          const c = SPMAPPA.coordinate(la.value.trim().replace(',', '.') + '; ' + lo.value.trim().replace(',', '.'));
          if (!c) { setStatus('Coordinate non valide: servono latitudine e longitudine, per esempio 41.8986 e 12.4769', 'err'); return; }
          mappaCoord = [String(c.lat), String(c.lon)]; mappaTesto = ''; mappaTrovati = []; mappaScelta = { nome: '', lat: c.lat, lon: c.lon };
          renderParams(); setStatus('Coordinate impostate: scegli il lato dell\'area e premi Scarica mappa', 'ok');
        };
        for (const x of [la, lo]) { x.addEventListener('input', dividi); x.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); usa(); } }); }
        row.querySelector('.usa').addEventListener('click', usa);
        const go = async () => {
          mappaTesto = ti.value.trim(); if (!mappaTesto || mappaOccupata) return;
          mappaOccupata = true; bt.disabled = true; setStatus('Cerco il luogo…', 'busy');
          try {
            const r = await SPMAPPA.cerca(mappaTesto);
            if (r.length) { mappaTrovati = r; mappaScelta = r[0]; mappaCoord = ['', '']; setStatus('Luogo trovato: scegli il lato dell\'area e premi Scarica mappa', 'ok'); }
            else setStatus('Luogo non trovato: prova ad aggiungere la città, o scrivi le coordinate', 'err');
          } catch (e) { setStatus('Ricerca non riuscita: ' + e.message, 'err'); }
          mappaOccupata = false; if (state.mode === 'mappa') renderParams();
        };
        bt.addEventListener('click', go);
        ti.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        if (sl) sl.addEventListener('change', () => { mappaScelta = mappaTrovati[+sl.value]; renderParams(); });
      } else if (p.type === 'scarica') {
        row.classList.add('luogo-row');
        const l = v.luogo, persa = l && mappePerse.has(l.id);
        row.innerHTML = `<button type="button" class="btn primary scarica"${mappaScelta || l ? '' : ' disabled'}>Scarica mappa</button>
          <div class="svg-hint">${persa ? 'Questa mappa non è in questo browser: premi Scarica mappa per riaverla.' : l ? `In uso: ${esc(l.nome || 'coordinate')}, ${fmtNum(l.lato, 1)} m, del ${esc(String(l.data).split('-').reverse().join('/'))}. ${mappaAvvisi.length ? 'Attenzione: ' + esc(mappaAvvisi.join('; ')) + '.' : 'Resta salvata nel browser, poi si lavora anche senza rete.'}` : 'Quella che vedi è una città inventata.'}</div>
          <div class="svg-hint">Internet si usa solo premendo Cerca e Scarica: ai server pubblici arrivano il luogo cercato e l'area. Dati © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, quote: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a>.</div>`;
        const bt = row.querySelector('.scarica');
        bt.addEventListener('click', async () => {
          const dove = mappaScelta || values('mappa').luogo; if (!dove || mappaOccupata) return;
          mappaOccupata = true; bt.disabled = true;
          try {
            const { rif, avvisi } = await SPMAPPA.scarica(dove, +values('mappa').latoM, (t) => setStatus(t, 'busy'));
            remember('mappa:' + rif.id, 'mappa');
            Object.assign((state.values.mappa ||= {}), { luogo: rif }, mappaScelta ? { posSegna: [0, 0] } : {});
            mappaScelta = null; mappaTrovati = []; save();
            mappaAvvisi = avvisi;
            // file IGM già scelto in questa sessione: si rilegge per la nuova area
            if (igmFile) { try { await leggiIgm(igmFile, rif.id); } catch (e) { mappaAvvisi = avvisi.concat('dati IGM non letti: ' + e.message); } }
            if (state.mode === 'mappa') { renderParams(); regen(); }
          } catch (e) { setStatus('Mappa non scaricata: ' + e.message, 'err'); bt.disabled = false; }
          mappaOccupata = false;
        });
      } else if (p.type === 'fonte') {
        // da dove vengono i dati: OpenStreetMap, il file provinciale dell'IGM o i due insieme
        row.classList.add('luogo-row');
        const M = v.luogo && SPMAPPA.get(v.luogo.id), n1 = (x) => x.toFixed(1).replace('.', ',');
        const riga = (f, nome) => { const c = SPIGM.conta(SPIGM.vista(M, f)); return `<label class="fonte-o"><input type="radio" name="fonte" value="${f}"${v.fonte === f ? ' checked' : ''}><span><b>${nome}</b><br>strade ${n1(c.strade)} km · verde ${n1(c.verde)} ettari · ${c.palazzi} palazzi</span></label>`; };
        row.innerHTML = `<div class="sub">${esc(p.label)}</div>
          ${M && M.igm ? `<div role="radiogroup" aria-label="${esc(p.label)}">${riga('osm', 'Solo OpenStreetMap')}${riga('igm', 'Solo IGM')}${riga('insieme', 'Insieme')}</div>` : '<div class="svg-hint">Mancano verde o strade? In Italia puoi aggiungere i dati ufficiali dell\'IGM: scarica il file della provincia, poi caricalo qui così com\'è.</div>'}
          <div class="luogo-in"><select class="txt igm-p" aria-label="Provincia"><option value="">Provincia…</option>${SPIGM.PROVINCE.map(x => `<option${x === igmProv ? ' selected' : ''}>${x}</option>`).join('')}</select><a class="btn igm-s" target="_blank" rel="noopener">Scarica il file</a></div>
          <button type="button" class="btn igm-c">${M && M.igm ? 'Carica un altro file IGM' : 'Carica il file IGM'}</button><input type="file" accept=".zip" hidden>
          <div class="svg-hint">Il file è grande (Napoli 134 MB) e resta sul tuo computer: qui si legge solo la tua zona. Dati © <a href="https://www.igmi.org/it/dbsn-database-di-sintesi-nazionale" target="_blank" rel="noopener">IGM, DBSN</a>, licenza ODbL.</div>`;
        const ps = row.querySelector('.igm-p'), sc = row.querySelector('.igm-s'), fi = row.querySelector('input[type=file]'), ca = row.querySelector('.igm-c');
        const link = () => { igmProv = ps.value; if (igmProv) sc.href = SPIGM.indirizzo(igmProv); else sc.removeAttribute('href'); sc.setAttribute('aria-disabled', String(!igmProv)); };
        link(); ps.addEventListener('change', link);
        row.querySelectorAll('input[name=fonte]').forEach(r => r.addEventListener('change', () => { remember('fonte:' + r.value, 'mappa'); (state.values.mappa ||= {}).fonte = r.value; save(); regen(); }));
        ca.disabled = !M; ca.addEventListener('click', () => fi.click());
        fi.addEventListener('change', async () => {
          const f = fi.files[0], l = values('mappa').luogo; if (!f || !l || mappaOccupata) return;
          mappaOccupata = true; ca.disabled = true;
          try {
            const ok = await leggiIgm(f, l.id); igmFile = f;
            mappaAvvisi = ok ? [] : ['il browser non salva i dati IGM: restano fino a quando chiudi la pagina'];
            if (state.mode === 'mappa') { renderParams(); regen(); }
          } catch (e) { console.error(e); setStatus('Dati IGM non letti: ' + e.message, 'err'); ca.disabled = false; fi.value = ''; }
          mappaOccupata = false;
        });
      } else if (p.type === 'pad') {
        // croce di frecce per spostare la scritta: 1 mm a clic (0,2 mm tenendo premuto Maiusc), il centro la rimette al centro.
        // Con move/center (pallina) le frecce cambiano altri valori, per esempio lato e altezza sulla sfera
        row.classList.add('pad-row');
        const B = (d, cls, lbl, sym) => `<button type="button" class="${cls}" data-d="${d}" aria-label="${lbl}" title="${lbl}">${sym}</button>`;
        row.innerHTML = `<label>${p.label}</label><div class="pad-box"><div class="pad" role="group" aria-label="${esc(p.label)}">${B('0,1', 'up', 'Su', '▲')}${B('-1,0', 'lt', 'A sinistra', '◀')}${B('c', 'mid', 'Al centro', '●')}${B('1,0', 'rt', 'A destra', '▶')}${B('0,-1', 'dn', 'Giù', '▼')}</div><div class="pad-side"><span class="pad-val"></span>${p.move ? '' : `<div class="pad-step" role="group" aria-label="Passo delle frecce">${[0.5, 1, 5, 10].map(v => `<button type="button" data-st="${v}" title="${String(v).replace('.', ',')} mm a clic">${String(v).replace('.', ',')}</button>`).join('')}<span>mm</span></div>`}</div></div>`;
        const out = row.querySelector('.pad-val');
        const fmtMm = (n) => String(+Math.abs(n).toFixed(1)).replace('.', ',');
        const show = () => {
          const cv = values(state.mode);
          if (p.text) { out.textContent = p.text(cv); return; }
          const [x, y] = cv[p.id] || [0, 0], t = [];
          if (Math.abs(x) > 0.01) t.push(`${x > 0 ? 'destra' : 'sinistra'} ${fmtMm(x)}`);
          if (Math.abs(y) > 0.01) t.push(`${y > 0 ? 'su' : 'giù'} ${fmtMm(y)}`);
          out.textContent = t.length ? t.join(' · ') + ' mm' : 'al centro';
        };
        show();
        // passo delle frecce: lo stesso per tutte le croci (0,5 · 1 · 5 · 10 mm), Maiusc = 0,2 mm
        const markStep = () => row.querySelectorAll('.pad-step button').forEach(x => x.classList.toggle('on', +x.dataset.st === (+state.padStep || 1)));
        markStep();
        row.querySelectorAll('.pad-step button').forEach(b => b.addEventListener('click', () => { state.padStep = +b.dataset.st; save(); document.querySelectorAll('.pad-step button').forEach(x => x.classList.toggle('on', +x.dataset.st === state.padStep)); }));
        row.querySelectorAll('.pad button').forEach(b => b.addEventListener('click', (e) => {
          const cv = values(state.mode), d = b.dataset.d;
          if (p.move) {
            const upd = d === 'c' ? p.center(cv) : p.move(cv, ...d.split(',').map(Number));
            remember('pad:' + p.id);
            Object.assign((state.values[state.mode] ||= {}), upd);
            save(); renderParams(); schedule(60);
            return;
          }
          const st = e.shiftKey ? 0.2 : (+state.padStep || 1), [x, y] = cv[p.id] || [0, 0];
          const [dx, dy] = d === 'c' ? [0, 0] : d.split(',').map(Number);
          const clamp = (n) => +Math.max(-200, Math.min(200, n)).toFixed(1);
          set(p, d === 'c' ? [0, 0] : [clamp(x + dx * st), clamp(y + dy * st)]);
          show();
        }));
      } else if (p.type === 'select') {
        // menu a tendina: gli elenchi lunghi (menu) a tutta larghezza con i gruppi, gli altri accanto all'etichetta
        row.classList.add(p.menu ? 'sel' : 'pick');
        const opts = p.optionsOf ? p.optionsOf(v) : p.options;
        const groups = [...new Set(opts.map(o => o[2] || ''))];
        row.innerHTML = `<label for="${idAttr}">${p.label}</label><select class="txt" id="${idAttr}">${groups.map(g => `${g ? `<optgroup label="${esc(g)}">` : ''}${opts.filter(o => (o[2] || '') === g).map(([k, l]) => `<option value="${k}"${v[p.id] === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}${g ? '</optgroup>' : ''}`).join('')}</select>${!p.menu && p.unit ? `<span class="unit">${p.unit}</span>` : ''}`;
        row.querySelector('select').addEventListener('change', (e) => set(p, e.target.value));
      } else {
        const step = p.type === 'int' ? (p.step || 1) : p.step, stops = p.stops;
        const show = (n) => (stops ? String(+(+n).toFixed(2)) : fmtNum(n, step));
        row.innerHTML = `<label for="${idAttr}">${p.label}</label>
          <div class="num"><button type="button" class="dec" aria-label="Diminuisci ${p.label}">−</button><input id="${idAttr}" type="number" inputmode="decimal" min="${p.min}" max="${p.max}" step="${stops ? 'any' : step}" value="${show(v[p.id])}"><button type="button" class="inc" aria-label="Aumenta ${p.label}">+</button></div>
          ${p.unit ? `<span class="unit">${p.unit}</span>` : '<span class="unit"></span>'}`;
        const inp = row.querySelector('input');
        const commit = (val) => {
          let n = parseFloat(String(val).replace(',', '.'));
          if (!isFinite(n)) n = p.def;
          if (p.wrap) n = ((Math.round(n / step) * step) % 360 + 360) % 360;   // angoli: dopo 345° torna a 0°
          n = Math.min(p.max, Math.max(p.min, n));
          if (stops) n = stops.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
          else n = Math.round(n / step) * step;
          n = +n.toFixed(4);
          inp.value = show(n); set(p, n);
        };
        // con i valori a strati, − e + passano al valore vicino dell'elenco
        const near = (dir) => { const c = values(state.mode)[p.id]; if (!stops) return c + dir * step; const l = dir > 0 ? stops.find(x => x > c + 1e-6) : [...stops].reverse().find(x => x < c - 1e-6); return l === undefined ? c : l; };
        inp.addEventListener('change', () => commit(inp.value));
        inp.addEventListener('input', () => { const n = parseFloat(inp.value); if (isFinite(n) && n >= p.min && n <= p.max) set(p, p.type === 'int' ? Math.round(n) : n, true); });
        row.querySelector('.dec').addEventListener('click', () => commit(near(-1)));
        row.querySelector('.inc').addEventListener('click', () => commit(near(1)));
        if (/^altTesto\d?$/.test(p.id) || p.id === 'altDisegno' || (p.id === 'altezza' && MODES[mode].params.some(q => q.id === 'forma'))) {
          const bar = document.createElement('div');
          bar.className = 'logo-ins min-ins';
          bar.innerHTML = '<button type="button" class="chip minbtn">Minima stampabile</button><span class="minmsg"></span>';
          bar.querySelector('button').addEventListener('click', () => {
            const r = minSizeOf(p, values(state.mode)), msg = bar.querySelector('.minmsg');
            if (!r) { msg.textContent = 'Non riesco a calcolarla'; return; }
            // porta la misura almeno alla minima: se è già più grande la lascia com'è (non rimpicciolisce mai)
            const st = step || 0.5, want = Math.ceil(r.val / st - 1e-9) * st, now = +values(state.mode)[p.id] || 0, ok = now >= want - 1e-9;
            if (!ok) commit(want);
            const got = values(state.mode)[p.id], wtxt = fmtNum(r.kind === 'art' ? 2 * r.r : r.w, 0.01).replace('.', ',');
            msg.textContent = (ok ? `già stampabile (la minima è ${fmtNum(want, st).replace('.', ',')} mm): ` : '')
              + (want > p.max + 1e-9 ? `servirebbero ${fmtNum(want, st).replace('.', ',')} mm, qui il massimo è ${fmtNum(p.max, st).replace('.', ',')}: ` : '')
              + `${fmtNum(got, st).replace('.', ',')} mm, ${r.kind === 'logo' ? `linee del logo larghe almeno ${fmtNum(2 * r.w, 0.01).replace('.', ',')} mm (due passate) e spazi almeno ${wtxt} mm` : `dettagli del disegno larghi almeno ${wtxt} mm`}`;
          });
          row.appendChild(bar);
        }
      }
      if (p.help) { const h = document.createElement('p'); h.className = 'help'; h.textContent = p.help; row.appendChild(h); }
      sections.get(p.sec).appendChild(row);
    }
    updateVisibility();
    renderHeader();
    $('#openWrap').hidden = mode !== 'cab' && mode !== 'lego';
        $('#openLabel').textContent = 'Apri cassetti';
  }
  function updateVisibility() {
    const v = values(state.mode);
    for (const p of MODES[state.mode].params) {
      const row = panel.querySelector(`.row[data-id="${p.id}"]`);
      if (row) row.hidden = p.show ? !p.show(v) : false;
      if (row && p.type === 'figura') row.innerHTML = p.draw(v);
      if (row && p.optionsOf) {
        const sel = row.querySelector('select'), opts = p.optionsOf(v);
        if (sel && [...sel.options].map(o => o.value).join('|') !== opts.map(o => o[0]).join('|')) sel.innerHTML = opts.map(([k, l]) => `<option value="${k}"${v[p.id] === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
      }
      const mb = row && row.querySelector('.min-ins');
      if (mb) {
        const r = minSizeOf(p, v, true);
        mb.hidden = !r;
        if (r && r.kind === 'logo') mb.querySelector('button').textContent = `Minima stampabile: ${fmtNum(Math.ceil(r.val * 2 - 1e-9) / 2, 0.5).replace('.', ',')} mm`;
      }
    }
    // nasconde le sezioni senza parametri visibili
    panel.querySelectorAll('details.sec').forEach(d => { d.hidden = ![...d.querySelectorAll('.row')].some(r => !r.hidden); });
  }
  function set(p, val, soft) {
    remember('p:' + state.mode + ':' + p.id);
    (state.values[state.mode] ||= {})[p.id] = val;
    if (p.onSet) { const upd = p.onSet(val, values(state.mode)); if (upd) { Object.assign(state.values[state.mode], upd); save(); renderParams(); schedule(60); return; } }
    save(); updateVisibility(); schedule(soft ? 350 : 60);
  }

  // ================= VIEWER 3D =================
  const view = $('#view');
  // senza WebGL (scheda video vecchia, accelerazione hardware spenta, PC aziendali) il sito
  // deve funzionare lo stesso: niente anteprima 3D, ma parametri ed esportazione sì
  let noGL = false, renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); }
  catch (e) {
    console.warn('WebGL non disponibile', e); noGL = true;
    renderer = { domElement: document.createElement('canvas'), setPixelRatio() {}, setSize() {}, render() {}, localClippingEnabled: false };
    const msg = document.createElement('div'); msg.className = 'nogl';
    msg.textContent = 'Anteprima 3D non disponibile in questo browser (WebGL disattivato). Puoi comunque regolare le misure e scaricare il file.';
    view.appendChild(msg);
  }
  renderer.localClippingEnabled = true;
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let sectionOn = false, secAxis = ['x', 'y', 'z'].includes(state.secAxis) ? state.secAxis : 'y', secFrac = isFinite(state.secPos) ? +state.secPos : 0.5, secBox = null;
  // piano di sezione lungo X, Y o Z a una frazione dell'ingombro; con Z si guarda dall'alto (resta la parte sotto)
  const AX = { x: 0, y: 1, z: 2 };
  function setClip(bb) {
    if (bb) secBox = bb.clone();
    if (!secBox || secBox.isEmpty()) return;
    const k = AX[secAxis], lo = secBox.min.getComponent(k), hi = secBox.max.getComponent(k), at = lo + (hi - lo) * secFrac;
    const n = new THREE.Vector3(); n.setComponent(k, secAxis === 'z' ? -1 : 1);
    clipPlane.set(n, secAxis === 'z' ? at : -at);
    placeCaps(at);
  }
  function placeCaps(at) {
    const k = AX[secAxis];
    for (const c of modelGroup.children) if (c.userData.cap) {
      c.rotation.set(secAxis === 'y' ? Math.PI / 2 : 0, secAxis === 'x' ? Math.PI / 2 : 0, 0);
      const w = secBox.getCenter(new THREE.Vector3()); w.setComponent(k, at);
      c.position.copy(w.sub(modelGroup.position));
    }
  }
  const clipList = () => sectionOn ? [clipPlane] : [];
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  view.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  camera.up.set(0, 0, 1);
  camera.position.set(-180, -260, 200);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 0.62));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6); sun.position.set(-1, -1.6, 2.4); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.25); fill.position.set(1.5, 1, 0.6); scene.add(fill);
  const modelGroup = new THREE.Group(); scene.add(modelGroup);
  let gridObj = null;

  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  const mats = {};
  function material(role) {
    if (role === 'ghost') {
      if (!mats.ghost) mats.ghost = new THREE.MeshStandardMaterial({ color: '#5b8de0', transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.4 });
      mats.ghost.color.set(cssVar('--accent') || '#5b8de0');
      return mats.ghost;
    }
    const accentRole = role === 'drawer' || role === 'latch' || role === 'pin' || role === 'inner';
    const col = cssVar(accentRole ? '--model-2' : '--model-1') || (accentRole ? '#e0703a' : '#d9dcd6');
    if (!mats[role]) mats[role] = new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0.0, flatShading: false });
    mats[role].color.set(col);
    mats[role].clippingPlanes = clipList(); mats[role].side = sectionOn ? THREE.DoubleSide : THREE.FrontSide; mats[role].needsUpdate = true;
    return mats[role];
  }
  // pezzi con un colore proprio (Natale): un materiale per colore
  function materialFor(part) {
    if (!part.color) return material(part.role);
    const k = 'c' + part.color;
    if (!mats[k]) mats[k] = new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.55, metalness: 0.0 });
    mats[k].color.set(part.color);
    mats[k].clippingPlanes = clipList(); mats[k].side = sectionOn ? THREE.DoubleSide : THREE.FrontSide; mats[k].needsUpdate = true;
    return mats[k];
  }
  function edgesMat() { return new THREE.LineBasicMaterial({ color: cssVar('--edge') || '#3b4148', transparent: true, opacity: 0.35, clippingPlanes: clipList() }); }

  // griglia in scala sul piano z = 0: quadretti da 10 mm e linee marcate ogni 50 mm con le misure
  // (per i generatori Gridfinity il passo è quello della griglia, 42 mm)
  let gridStep = 10;
  function makeGrid(bb) {
    if (gridObj) { scene.remove(gridObj); gridObj.traverse(o => { o.geometry && o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); gridObj = null; }
    if (!bb) return;
    const gf = tool === 'gen' && ['bin', 'cab', 'base'].includes(state.mode);
    const P = gf ? 42 : 10, M = gf ? 42 : 50; gridStep = P;
    const x0 = Math.floor((Math.min(bb.min.x, 0) - 2 * P) / M) * M, x1 = Math.ceil((Math.max(bb.max.x, 0) + 2 * P) / M) * M;
    const y0 = Math.floor((Math.min(bb.min.y, 0) - 2 * P) / M) * M, y1 = Math.ceil((Math.max(bb.max.y, 0) + 2 * P) / M) * M;
    const minor = [], major = [];
    for (let x = x0; x <= x1 + 1e-6; x += P) (Math.abs(x / M - Math.round(x / M)) < 1e-6 ? major : minor).push(x, y0, -0.05, x, y1, -0.05);
    for (let y = y0; y <= y1 + 1e-6; y += P) (Math.abs(y / M - Math.round(y / M)) < 1e-6 ? major : minor).push(x0, y, -0.05, x1, y, -0.05);
    const col = cssVar('--grid') || '#b9c0c6';
    const lines = (pos, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op })); };
    gridObj = new THREE.Group();
    if (!gf) gridObj.add(lines(minor, 0.45));
    if (gf) gridObj.add(lines(minor.concat(major), 0.95));
    else { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(major, 3)); gridObj.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: cssVar('--muted') || '#6b7280', transparent: true, opacity: 0.55 }))); }
    // misure lungo il bordo davanti (asse x) e a sinistra (asse y), in mm
    const txtCol = cssVar('--muted') || '#6b7280';
    const label = (txt, x, y) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
      g.font = '600 52px system-ui, sans-serif'; g.fillStyle = txtCol; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 48);
      const t = new THREE.CanvasTexture(c); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
      const h = M * 0.16; sp.scale.set(h * 256 / 96, h, 1); sp.position.set(x, y, 0.5); gridObj.add(sp);
    };
    // numeri vicino al modello: davanti (asse x) e a sinistra (asse y)
    const yl = Math.floor((bb.min.y - P) / P) * P - M * 0.12, xl = Math.floor((bb.min.x - P) / P) * P - M * 0.25;
    const xa = Math.floor(bb.min.x / M) * M, xb = Math.ceil(bb.max.x / M) * M, ya = Math.floor(bb.min.y / M) * M, yb = Math.ceil(bb.max.y / M) * M;
    for (let x = xa; x <= xb + 1e-6; x += M) label(`${Math.round(x)}`, x, yl);
    for (let y = ya; y <= yb + 1e-6; y += M) if (Math.round(y) !== 0 || xa !== 0) label(`${Math.round(y)}`, xl, y);
    label('mm', xb + M * 0.45, yl);
    scene.add(gridObj);
  }

  // quote: ingombro dei pezzi veri (senza oggetti di esempio) in larghezza, profondità e altezza, con le frecce e la misura in mm
  let dimsOn = !!state.misure, dimsObj = null;
  function makeDims() {
    if (dimsObj) { scene.remove(dimsObj); dimsObj.traverse(o => { o.geometry && o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); dimsObj = null; }
    if (!dimsOn) return;
    let bb = new THREE.Box3();
    if (tool !== 'gen') { const t = TOOLS[tool]; bb = t && t.box ? t.box() : null; if (!bb) return; }
    else for (const g of modelGroup.children) { const pt = g.userData.part; if (pt && pt.role !== 'ghost' && pt.role !== 'model') bb.expandByObject(g); }
    if (bb.isEmpty()) return;
    const sz = bb.getSize(new THREE.Vector3()), L = Math.max(sz.x, sz.y, sz.z), off = Math.max(4, L * 0.1), tick = off * 0.35, h = Math.max(3, L * 0.07);
    const col = cssVar('--accent') || '#1f5fbf', pos = [];
    const seg = (a, b) => pos.push(...a, ...b);
    // linea di quota da a a b, con le linee di richiamo (ext) e le frecce
    const dim = (a, b, ext, txt, at) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), E = new THREE.Vector3(...ext), d = B.clone().sub(A).normalize();
      seg(a, b);
      seg(A.clone().sub(E).toArray(), A.clone().addScaledVector(E.clone().normalize(), tick).toArray());
      seg(B.clone().sub(E).toArray(), B.clone().addScaledVector(E.clone().normalize(), tick).toArray());
      const n = E.clone().normalize().multiplyScalar(tick * 0.5);
      for (const [P, s] of [[A, 1], [B, -1]]) { const q = P.clone().addScaledVector(d, s * tick); seg(P.toArray(), q.clone().add(n).toArray()); seg(P.toArray(), q.clone().sub(n).toArray()); }
      const c = document.createElement('canvas'); c.width = 320; c.height = 96; const g = c.getContext('2d');
      g.font = '700 56px system-ui, sans-serif'; const w = Math.min(316, g.measureText(txt).width + 36);
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.roundRect((320 - w) / 2, 6, w, 84, 20); g.fill();
      g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 160, 50);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false }));
      sp.scale.set(h * 320 / 96, h, 1); sp.position.set(...at); sp.renderOrder = 5000; dimsObj.add(sp);
    };
    const mm = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',') + ' mm';
    dimsObj = new THREE.Group();
    const { min: m, max: M } = bb, y0 = m.y - off, x0 = m.x - off, zb = m.z;
    dim([m.x, y0, zb], [M.x, y0, zb], [0, off, 0], mm(sz.x), [(m.x + M.x) / 2, y0 - h * 0.7, zb]);                 // larghezza, davanti
    dim([x0, m.y, zb], [x0, M.y, zb], [off, 0, 0], mm(sz.y), [x0 - h * 1.6, (m.y + M.y) / 2, zb]);                 // profondità, a sinistra
    dim([x0, y0, m.z], [x0, y0, M.z], [off, off, 0], mm(sz.z), [x0 - h * 1.2, y0 - h * 0.4, (m.z + M.z) / 2]);     // altezza, nell'angolo davanti a sinistra
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true })); ln.renderOrder = 4999;
    dimsObj.add(ln);
    scene.add(dimsObj);
  }

  const capGeo = new THREE.PlaneGeometry(1, 1);
  const geoCache = new WeakMap();
  function geomFor(mesh) {
    if (geoCache.has(mesh)) return geoCache.get(mesh);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
    g.setIndex(new THREE.BufferAttribute(mesh.tri, 1));
    const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose();
    // spigoli: sopra gli 80 000 triangoli (viti stampate, filetti) sarebbero solo un groviglio di linee e costano centinaia di ms
    const edges = mesh.tri.length / 3 > 80000 ? new THREE.BufferGeometry() : new THREE.EdgesGeometry(flat, 28);
    const r = { flat, edges }; geoCache.set(mesh, r); return r;
  }

  let current = null;  // ultimo risultato
  // 'ghost' = oggetti di esempio in azzurro, 'model' = pezzi montati da guardare (casetta in kit): nessuno dei due va nel file
  const real = (parts) => parts.filter(p => p.role !== 'ghost' && p.role !== 'model');
  let fitted = null;
  let capIndex = 0, caps = [];
  // pezzi grandi divisi sui piatti (res.bed): la vista può mostrare la mensola montata, tutti i piatti o un piatto solo,
  // con i pezzi già girati come si stampano e il quadrato del piatto in azzurro
  let plateView = 'montata';
  function plateParts(res) {
    const wrap = $('#plateWrap'), sel = $('#plateSel');
    if (!res.bed) { wrap.hidden = true; return res.parts; }
    const { units, n } = packPlates(res.parts, res.bed, res.piattiColore);
    if (plateView !== 'montata' && plateView !== 'tutti' && +plateView >= n) plateView = 'montata';
    const names = Array.from({ length: n }, (_, k) => units.filter(u => u.plate === k).map(u => u.name.replace(/^Mensola pezzo /, 'pezzo ').replace(/^Perni.*/, 'perni')).join(' + '));
    sel.innerHTML = [['montata', res.montato ? 'Montato' : 'Montata'], ...(n > 1 ? [['tutti', `Tutti i piatti (${n})`]] : []), ...names.map((t, k) => [String(k), `Piatto ${k + 1}: ${t}`])]
      .map(([v, t]) => `<option value="${v}"${v === String(plateView) ? ' selected' : ''}>${esc(t)}</option>`).join('');
    wrap.hidden = tool !== 'gen';
    if (plateView === 'montata') return res.parts;
    const B = res.bed, cols = n > 1 ? (Math.sqrt(n) > Math.round(Math.sqrt(n)) ? Math.round(Math.sqrt(n)) + 1 : Math.round(Math.sqrt(n))) : 1;
    const only = plateView === 'tutti' ? null : +plateView;
    const cache = res._plates || (res._plates = new Map());
    const shift = (mesh, dx, dy, dz, key) => {
      if (cache.has(key)) return cache.get(key);
      const pos = new Float32Array(mesh.pos.length);
      for (let i = 0; i < pos.length; i += 3) { pos[i] = mesh.pos[i] + dx; pos[i + 1] = mesh.pos[i + 1] + dy; pos[i + 2] = mesh.pos[i + 2] + dz; }
      const m = { pos, tri: mesh.tri, min: [mesh.min[0] + dx, mesh.min[1] + dy, mesh.min[2] + dz], max: [mesh.max[0] + dx, mesh.max[1] + dy, mesh.max[2] + dz], volume: mesh.volume, status: mesh.status };
      cache.set(key, m); return m;
    };
    const out = [];
    // un piatto solo: in origine; tutti: nella griglia dell'export
    const org = (k) => (only === null ? [(k % cols) * B * 1.2, -Math.floor(k / cols) * B * 1.2] : [0, 0]);
    units.forEach((u, i) => {
      if (only !== null && u.plate !== only) return;
      const [ox0, oy0] = [(u.plate % cols) * B * 1.2, -Math.floor(u.plate / cols) * B * 1.2], [ox, oy] = org(u.plate);
      u.members.forEach((mb, j) => out.push({ name: mb.part.name, role: mb.part.role === 'pin' ? 'pin' : 'body', color: mb.part.color, mesh: shift(mb.mesh, u.tx - ox0 + ox, u.ty - oy0 + oy, u.tz, `${only}:${i}:${j}`) }));
    });
    for (let k = 0; k < n; k++) {
      if (only !== null && k !== only) continue;
      const [ox, oy] = org(k), key = `bed:${only}:${k}`;
      if (!cache.has(key)) {
        const pos = new Float32Array([ox, oy, -0.6, ox + B, oy, -0.6, ox + B, oy + B, -0.6, ox, oy + B, -0.6, ox, oy, -0.1, ox + B, oy, -0.1, ox + B, oy + B, -0.1, ox, oy + B, -0.1]);
        const tri = new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
        cache.set(key, { pos, tri, min: [ox, oy, -0.6], max: [ox + B, oy + B, -0.1], volume: 0, status: 'NoError' });
      }
      out.push({ name: `Piatto ${k + 1}`, role: 'ghost', mesh: cache.get(key) });
    }
    return out;
  }
  function showResult(res) {
    if (tool !== 'gen') { current = res; return; }          // con un altro strumento aperto si mostra al ritorno
    for (const c of [...modelGroup.children]) { modelGroup.remove(c); if (c.userData.cap) c.material.dispose(); }
    capIndex = 0; caps = [];
    current = res; SPWB.refresh();                          // si accende "Scarica 3MF" anche alla prima apertura
    let bb = new THREE.Box3(), bbAll = new THREE.Box3();
    const shown = plateParts(res);
    for (const part of shown) {
      const { flat, edges } = geomFor(part.mesh);
      const grp = new THREE.Group();
      const main = new THREE.Mesh(flat, materialFor(part));
      grp.add(main);
      if (part.role !== 'ghost') grp.add(new THREE.LineSegments(edges, edgesMat()));
      // sezione: maschera stencil dell'interno del pezzo, poi un tappo colorato sul piano di taglio
      if (sectionOn && part.role !== 'ghost' && part.role !== 'model') {
        const k = capIndex++;
        main.renderOrder = 1000;
        for (const [side, op] of [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]]) {
          const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ side, clippingPlanes: [clipPlane], colorWrite: false, depthWrite: false, depthTest: false,
            stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op }));
          m.renderOrder = k * 3 + 1; grp.add(m);
        }
        caps.push({ k, part });
      }
      grp.userData.part = part;
      if (part.at) grp.position.set(part.at[0], part.at[1], part.at[2]);
      if (part.pivot) {
        const piv = new THREE.Group(); piv.position.set(0, part.pivot[0], part.pivot[1]);
        grp.position.set(0, -part.pivot[0], -part.pivot[1]);
        piv.add(grp); piv.userData.part = part; piv.userData.isPivot = true; modelGroup.add(piv);
      } else modelGroup.add(grp);
      if (part.role === 'body' || part.role === 'model') { bb.expandByPoint(new THREE.Vector3(...part.mesh.min)); bb.expandByPoint(new THREE.Vector3(...part.mesh.max)); }
    }
    applyOpen();
    modelGroup.position.z = 0; modelGroup.updateMatrixWorld(true); bbAll.setFromObject(modelGroup);
    // il punto più basso tocca il piano z = 0, come nel file esportato
    if (isFinite(bbAll.min.z) && Math.abs(bbAll.min.z) > 1e-3) { modelGroup.position.z = -bbAll.min.z; modelGroup.updateMatrixWorld(true); bbAll.setFromObject(modelGroup); }
    // tappi: un piano y = 0 per pezzo, disegnato solo dove la maschera stencil dice "dentro"
    const span = Math.max(10, bbAll.getSize(new THREE.Vector3()).length() * 2), ctr = bbAll.getCenter(new THREE.Vector3());
    for (const { k, part } of caps) {
      const cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: materialFor(part).color, roughness: 0.8, metalness: 0, side: THREE.DoubleSide,
        stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp }));
      cap.scale.set(span, span, 1);
      cap.renderOrder = k * 3 + 2; cap.userData.cap = true;
      cap.onAfterRender = (r) => r.clearStencil();
      modelGroup.add(cap);
    }
    setClip(bbAll);
    const size = bb.getSize(new THREE.Vector3());
    makeGrid(bbAll);
    makeDims();
    const key = state.mode + (res.bed ? ':' + plateView : '');
    if (!fitted || fitted.key !== key || size.length() > fitted.len * 1.3 || size.length() < fitted.len / 1.5) { fitView(bbAll, res.bed && plateView !== 'montata' ? [0.35, -0.9, 1.1] : res.view); fitted = { key, len: size.length() }; }
    // info
    const info = $('#info');
    // Nota = qualcosa da cambiare (rosso, con il suggerimento). Le informazioni senza modifiche da fare iniziano con "~" e escono neutre come "Info"
    const rows = res.info.map(([k, v]) => (k === 'Nota' && String(v)[0] === '~' ? ['Info', String(v).slice(1)] : [k, v]));
    info.innerHTML = rows.map(([k, v]) => {
      const cls = k === 'Spazio interno' ? 'key' : k.startsWith('  ') ? 'sub' : k === 'Nota' ? 'warn' : '';
      return `<div class="${cls}"><dt>${esc(k.trim())}</dt><dd>${esc(v)}</dd></div>`;
    }).join('');
    const vol = real(res.parts).reduce((s, p) => s + p.mesh.volume, 0) / 1000;
    info.innerHTML += `<div><dt>Volume materiale</dt><dd>${vol.toFixed(1).replace('.', ',')} cm³</dd></div>`;
    // le note restano visibili come numero sul pulsante, anche a riquadro chiuso
    const nNote = rows.filter(([k]) => k === 'Nota').length, badge = $('#infoBadge');
    badge.hidden = !nNote; badge.textContent = nNote; badge.title = nNote === 1 ? '1 nota' : `${nNote} note`;
    const rp = real(res.parts), bad = rp.find(p => p.mesh.status !== 'NoError');
    const ghosts = res.parts.filter(p => p.role === 'ghost').length, models = res.parts.some(p => p.role === 'model');
    const nU = printUnits(res.parts).length, nC = new Set(rp.map(p => p.color).filter(Boolean)).size;
    const nTri = rp.reduce((t, p) => t + p.mesh.tri.length / 3, 0), sz3 = bb.getSize(new THREE.Vector3()), f1 = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
    if (tool === 'gen') $('#sbInfo').textContent = `${f1(sz3.x)} × ${f1(sz3.y)} × ${f1(sz3.z)} mm · ${vol.toFixed(1).replace('.', ',')} cm³ · ${Math.round(nTri).toLocaleString('it-IT')} triangoli`;
    setStatus(bad ? 'Geometria con errori: prova a cambiare i valori' : (nU === 1 ? '1 pezzo pronto' : `${nU} pezzi pronti`) + (nC > 1 ? ` · ${nC} colori` : '') + (ghosts ? ' · in azzurro gli oggetti di esempio' : '') + (models ? ' · a destra montata, solo da guardare' : '') + ` · griglia ${gridStep} mm`, bad ? 'err' : 'ok');
  }
  function applyOpen() {
    for (const grp of modelGroup.children) {
      const part = grp.userData.part;
      if (part && part.role === 'drawer') grp.position.y = part.at[1] - state.open * part.size[1] * 0.85;
      if (grp.userData.isPivot) grp.rotation.x = -state.open * 115 * Math.PI / 180;
    }
  }
  function fitView(bb, view) {
    const c = bb.getCenter(new THREE.Vector3()); const r = bb.getSize(new THREE.Vector3()).length() / 2;
    controls.target.copy(c);
    const dist = r / Math.sin((camera.fov * Math.PI / 180) / 2) * 1.05;
    const dir = new THREE.Vector3(...(view || [-0.55, -0.95, 0.75])).normalize();
    camera.position.copy(c).addScaledVector(dir, dist);
    camera.near = Math.max(0.5, dist / 100); camera.far = dist * 20; camera.updateProjectionMatrix();
    controls.update();
  }
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(view);
  // viste rapide: la camera gira intorno al centro alla stessa distanza, in un quarto di secondo
  const VIEWS = { front: [0, -1, 0.0001], back: [0, 1, 0.0001], left: [-1, 0, 0.0001], right: [1, 0, 0.0001], top: [0, -0.0001, 1], iso: [-0.55, -0.95, 0.75] };
  let anim = null;
  function viewDir(dir) {
    const t = controls.target.clone(), dist = camera.position.distanceTo(t);
    anim = { a: camera.position.clone().sub(t).normalize(), b: new THREE.Vector3(...dir).normalize(), t, dist, t0: performance.now() };
  }
  const frameHooks = new Set();
  (function loop(now) {
    requestAnimationFrame(loop);
    if (anim) {
      const k = Math.min(1, ((now || performance.now()) - anim.t0) / 260), e = k * k * (3 - 2 * k);
      const d = anim.a.clone().lerp(anim.b, e); if (d.lengthSq() < 1e-6) d.copy(anim.b);
      camera.position.copy(anim.t).addScaledVector(d.normalize(), anim.dist); camera.lookAt(anim.t);
      if (k >= 1) anim = null;
    }
    controls.update();
    for (const f of frameHooks) f();
    renderer.render(scene, camera);
  })();

  // ================= GENERAZIONE =================
  let G = null, timer = null;
  function setStatus(t, cls) { const s = $('#status'); s.textContent = t; s.className = 'status ' + (cls || ''); if (cls !== 'busy') setProgress(false); }
  // barra di avanzamento nella barra di stato: frazione 0..1, true = in corso senza misura, false = nascosta
  function setProgress(f) {
    const b = $('#pbar'); if (!b) return;
    b.hidden = f === false;
    b.classList.toggle('indet', f === true);
    b.firstElementChild.style.width = typeof f === 'number' ? Math.round(Math.max(0.02, Math.min(1, f)) * 100) + '%' : '';
  }
  const mappePerse = new Set();   // mappe che non sono in questo browser
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(regen, ms); }
  function regen() {
    if (!G) return;
    // quadro mappa: la mappa scaricata sta nell'archivio del browser, si legge la prima volta che serve
    if (state.mode === 'mappa') {
      const l = values('mappa').luogo;
      if (l && l.id && !SPMAPPA.get(l.id) && !mappePerse.has(l.id)) {
        setStatus('Leggo la mappa salvata…', 'busy');
        SPMAPPA.carica(l.id).then(m => { if (!m) mappePerse.add(l.id); if (state.mode === 'mappa') { renderParams(); regen(); } });
        return;
      }
    }
    setStatus('Generazione…', 'busy');
    requestAnimationFrame(() => setTimeout(() => {
      try { showResult(G.build(state.mode, values(state.mode))); }
      catch (e) { console.error(e); setStatus('Errore: ' + (e && e.message || e), 'err'); }
    }, 0));
  }

  // ================= EXPORT =================
  // pezzi da stampare: le parti con lo stesso `group` formano un solo oggetto (multicolore), le altre vanno da sole
  function printUnits(parts) {
    const units = [], byKey = new Map();
    for (const p of real(parts)) {
      const key = p.group || p;
      if (!byKey.has(key)) { const u = { name: p.group || p.name, members: [] }; byKey.set(key, u); units.push(u); }
      byKey.get(key).members.push({ part: p, mesh: p.printMesh || p.mesh });
    }
    for (const u of units) {
      u.min = [Infinity, Infinity, Infinity]; u.max = [-Infinity, -Infinity, -Infinity];
      for (const { mesh } of u.members) for (let i = 0; i < 3; i++) { u.min[i] = Math.min(u.min[i], mesh.min[i]); u.max[i] = Math.max(u.max[i], mesh.max[i]); }
    }
    return units;
  }
  function layoutForPrint(parts) {
    // primo pezzo in origine, gli altri in fila a destra (si possono riordinare nello slicer)
    const units = printUnits(parts), gap = 6;
    const first = units[0], bw = first.max[0] - first.min[0];
    first.tx = -first.min[0]; first.ty = -first.min[1]; first.tz = -first.min[2];
    let x = bw + gap * 2, y = 0, rowH = 0; const maxW = Math.max(bw * 2.2, 260);
    for (const u of units.slice(1)) {
      const w = u.max[0] - u.min[0], d = u.max[1] - u.min[1];
      if (x + w > maxW && x > bw + gap * 2) { x = bw + gap * 2; y += rowH + gap; rowH = 0; }
      u.tx = x - u.min[0]; u.ty = y - u.min[1]; u.tz = -u.min[2];
      x += w + gap; rowH = Math.max(rowH, d);
    }
    return units;
  }
  // pezzi grandi (res.bed = lato del piatto): ogni pezzo su un piatto, a file, quanti ce ne stanno; piatti in griglia come in Taglia
  // con piattiColore (quadro mappa) su un piatto vanno solo pezzi con gli stessi colori: si stampa ognuno col suo filamento
  function packPlates(parts, bed, perColore) {
    const units = printUnits(parts), gap = 8, M = 3, plates = [];
    const dims = (u) => [u.max[0] - u.min[0], u.max[1] - u.min[1]];
    const put = (pl, u) => {
      const [w, d] = dims(u);
      for (const r of pl.rows) if (r.x + w <= bed - M && d <= r.h) { u.lx = r.x; u.ly = r.y; r.x += w + gap; return true; }
      const y = pl.rows.length ? pl.rows[pl.rows.length - 1].y + pl.rows[pl.rows.length - 1].h + gap : M;
      if (y + d > bed - M + 1e-6 && pl.rows.length) return false;
      pl.rows.push({ y, h: d, x: M + w + gap }); u.lx = M; u.ly = y; return true;
    };
    for (const u of perColore ? units : [...units].sort((a, b) => dims(b)[1] - dims(a)[1] || dims(b)[0] - dims(a)[0])) {   // coi colori resta l'ordine di montaggio
      const col = perColore ? u.members.map(m => m.part.color).join() : '';
      let pl = plates.find(q => q.col === col && put(q, u));
      if (!pl) { pl = { rows: [], i: plates.length, col }; plates.push(pl); put(pl, u); }
      u.plate = pl.i;
    }
    const n = plates.length, v = Math.sqrt(n), cols = v > Math.round(v) ? Math.round(v) + 1 : Math.round(v);
    for (const u of units) {
      const ox = (u.plate % cols) * bed * 1.2, oy = -Math.floor(u.plate / cols) * bed * 1.2;
      u.tx = ox + u.lx - u.min[0]; u.ty = oy + u.ly - u.min[1]; u.tz = -u.min[2];
    }
    return { units, n };
  }
  // 3MF con i piatti nel formato di Bambu Studio (lo leggono Anycubic Slicer Next, Bambu Studio e OrcaSlicer), come quello di Taglia
  // impostazioni del progetto (stampante, profilo, colori dei filamenti). Senza, lo slicer tratta il file come semplici modelli:
  // crea i piatti ma centra tutto il gruppo di pezzi sul primo, e i pezzi finiscono fuori posto
  function projectSettings(colors) {
    const P = window.SPLAB_KS1, n = Math.max(1, colors.length), rip = (v) => Array(n).fill(v), o = Object.assign({}, P.base);
    for (const k in P.fil) o[k] = rip(P.fil[k]);
    o.filament_colour = colors.length ? colors.map(c => String(c).toUpperCase()) : ['#F2F2F2'];
    o.flush_volumes_matrix = Array.from({ length: n * n }, (_, i) => (i % (n + 1) ? '280' : '0'));
    o.flush_volumes_vector = Array(2 * n).fill('140');
    o.different_settings_to_system = Array(n + 2).fill('');
    return JSON.stringify(o, null, 4);
  }
  function build3MFPlates(res, title) {
    const { units, n } = packPlates(res.parts, res.bed, res.piattiColore);
    const uuid = (a, b) => `${a.toString(16).padStart(8, '0')}-5353-4c03-9d28-${b.toString(16).padStart(12, '0')}`;
    const NS = 'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"', BNS = 'xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';
    const meshXML = (mesh) => { const { pos, tri } = mesh, o = ['<mesh><vertices>']; for (let k = 0; k < pos.length; k += 3) o.push(`<vertex x="${n4(pos[k])}" y="${n4(pos[k + 1])}" z="${n4(pos[k + 2])}"/>`); o.push('</vertices><triangles>'); for (let k = 0; k < tri.length; k += 3) o.push(`<triangle v1="${tri[k]}" v2="${tri[k + 1]}" v3="${tri[k + 2]}"/>`); o.push('</triangles></mesh>'); return o.join(''); };
    const files = [], rootObjs = [], items = [], cfg = [], plates = Array.from({ length: n }, () => []);
    const colors = [...new Set(units.flatMap(u => u.members.map(m => m.part.color)).filter(Boolean))], extOf = (m) => Math.max(1, colors.indexOf(m.part.color) + 1);
    const plName = (k) => (res.piattiColore ? units.filter(u => u.plate === k).map(u => u.name).join(' + ').slice(0, 60) : `Piatto ${k + 1}`);
    let id = 0;
    units.forEach((u, i) => {
      const path = `3D/Objects/object_${i + 1}.model`, mids = u.members.map(() => ++id), oid = ++id;
      files.push([path, `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${NS} ${BNS}>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n${u.members.map((m, k) => `  <object id="${mids[k]}" p:UUID="${uuid(i + 1, 10 + k)}" type="model">${meshXML(m.mesh)}</object>`).join('\n')}\n </resources>\n <build/>\n</model>`]);
      rootObjs.push(`  <object id="${oid}" p:UUID="${uuid(i + 1, 2)}" type="model">\n   <components>\n${mids.map((m, k) => `    <component p:path="/${path}" objectid="${m}" p:UUID="${uuid(i + 1, 100 + k)}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join('\n')}\n   </components>\n  </object>`);
      items.push(`  <item objectid="${oid}" p:UUID="${uuid(i + 1, 4)}" transform="1 0 0 0 1 0 0 0 1 ${n4(u.tx)} ${n4(u.ty)} ${n4(u.tz)}" printable="1"/>`);
      cfg.push(`  <object id="${oid}">\n    <metadata key="name" value="${esc(u.name)}"/>\n    <metadata key="extruder" value="${extOf(u.members[0])}"/>\n${u.members.map((m, k) => `    <part id="${mids[k]}" subtype="normal_part">\n      <metadata key="name" value="${esc(m.part.name)}"/>\n${colors.length > 1 ? `      <metadata key="extruder" value="${extOf(m)}"/>\n` : ''}      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n    </part>`).join('\n')}\n  </object>`);
      plates[u.plate].push(oid);
    });
    let ident = 100;
    const cfgPlates = plates.map((ids, k) => `  <plate>\n    <metadata key="plater_id" value="${k + 1}"/>\n    <metadata key="plater_name" value="${esc(plName(k))}"/>\n    <metadata key="locked" value="false"/>\n${ids.map(o => `    <model_instance>\n      <metadata key="object_id" value="${o}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="${ident++}"/>\n    </model_instance>`).join('\n')}\n  </plate>`);
    const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${NS} ${BNS}>\n <metadata name="Application">BambuStudio-02.00.00.00</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <metadata name="Title">${esc(title)}</metadata>\n <metadata name="Designer">SP Lab</metadata>\n <metadata name="CreationDate">${new Date().toISOString().slice(0, 10)}</metadata>\n <resources>\n${rootObjs.join('\n')}\n </resources>\n <build p:UUID="${uuid(0, 5)}">\n${items.join('\n')}\n </build>\n</model>`;
    const rels = (list) => `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n${list.join('\n')}\n</Relationships>`;
    const ct = `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="config" ContentType="text/xml"/>\n</Types>`;
    return zip([['[Content_Types].xml', ct], ['_rels/.rels', rels([' <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>'])], ['3D/3dmodel.model', model],
      ['3D/_rels/3dmodel.model.rels', rels(files.map(([pth], i) => ` <Relationship Target="/${pth}" Id="rel-${i + 1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`))], ...files,
      ['Metadata/model_settings.config', `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${cfg.join('\n')}\n${cfgPlates.join('\n')}\n</config>\n`],
      // il profilo è della Kobra S1: con un piatto di altra misura la griglia non tornerebbe
      ...(+res.bed === 250 ? [['Metadata/project_settings.config', projectSettings(colors)]] : [])]);
  }
  const n4 = (v) => { const s = (Math.round(v * 10000) / 10000).toString(); return s === '-0' ? '0' : s; };
  const hex8 = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() + 'FF' : '#808080FF');
  function build3MF(res, title) {
    if (res.bed && (res.piattiColore || !res.parts.some(p => p.color))) return build3MFPlates(res, title);
    const units = layoutForPrint(res.parts);
    // colori come materiali base: gli slicer li mostrano e li propongono come filamenti
    const colors = [...new Set(units.flatMap(u => u.members.map(m => m.part.color)).filter(Boolean))];
    let id = colors.length ? 1 : 0, objs = '', build = '';
    const mats = colors.length ? `<basematerials id="1">${colors.map((c, i) => `<base name="Colore ${i + 1}" displaycolor="${hex8(c)}"/>`).join('')}</basematerials>\n` : '';
    const meshObj = (part, mesh) => {
      const oid = ++id, { pos, tri } = mesh;
      const v = []; for (let k = 0; k < pos.length; k += 3) v.push(`<vertex x="${n4(pos[k])}" y="${n4(pos[k + 1])}" z="${n4(pos[k + 2])}"/>`);
      const t = []; for (let k = 0; k < tri.length; k += 3) t.push(`<triangle v1="${tri[k]}" v2="${tri[k + 1]}" v3="${tri[k + 2]}"/>`);
      const ci = colors.indexOf(part.color);
      objs += `<object id="${oid}" name="${esc(part.name)}" type="model"${ci >= 0 ? ` pid="1" pindex="${ci}"` : ''}><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>\n`;
      return oid;
    };
    // Gli slicer non leggono i colori del 3MF base: il filamento di ogni parte va scritto nei loro file di configurazione
    // (Bambu Studio / OrcaSlicer: model_settings.config, PrusaSlicer: Slic3r_PE_model.config). Senza, la scritta a filo ha lo stesso
    // filamento del resto e nello slicer non si vede.
    const multi = colors.length > 1, extOf = (m) => Math.max(1, colors.indexOf(m.part.color) + 1);
    let cfgB = '', cfgP = '';
    for (const u of units) {
      let oid, ids = [];
      if (u.members.length === 1) oid = meshObj(u.members[0].part, u.members[0].mesh);
      else {
        // oggetto con più parti: lo slicer lo apre come un solo pezzo e assegni un filamento a ogni parte
        ids = u.members.map(m => meshObj(m.part, m.mesh));
        oid = ++id;
        objs += `<object id="${oid}" name="${esc(u.name)}" type="model"><components>${ids.map(c => `<component objectid="${c}"/>`).join('')}</components></object>\n`;
      }
      if (multi) {
        const e0 = extOf(u.members[0]);
        cfgB += `<object id="${oid}"><metadata key="name" value="${esc(u.name)}"/><metadata key="extruder" value="${e0}"/>`;
        cfgP += `<object id="${oid}" instances_count="1"><metadata type="object" key="name" value="${esc(u.name)}"/><metadata type="object" key="extruder" value="${e0}"/>`;
        let first = 0;
        u.members.forEach((m, i) => {
          const n = m.mesh.tri.length / 3, e = extOf(m), nm = esc(m.part.name);
          if (u.members.length > 1) cfgB += `<part id="${ids[i]}" subtype="normal_part"><metadata key="name" value="${nm}"/><metadata key="extruder" value="${e}"/></part>`;
          cfgP += `<volume firstid="${first}" lastid="${first + n - 1}"><metadata type="volume" key="name" value="${nm}"/><metadata type="volume" key="volume_type" value="ModelPart"/><metadata type="volume" key="extruder" value="${e}"/></volume>`;
          first += n;
        });
        cfgB += '</object>\n'; cfgP += '</object>\n';
      }
      build += `<item objectid="${oid}" transform="1 0 0 0 1 0 0 0 1 ${n4(u.tx)} ${n4(u.ty)} ${n4(u.tz)}"/>\n`;
    }
    const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="it-IT" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">${esc(title)}</metadata>
<metadata name="Application">SP Lab</metadata>
<metadata name="CreationDate">${new Date().toISOString().slice(0, 10)}</metadata>
<resources>
${mats}${objs}</resources>
<build>
${build}</build>
</model>`;
    const ct = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
    const files = [['[Content_Types].xml', ct], ['_rels/.rels', rels], ['3D/3dmodel.model', model]];
    if (multi) files.push(['Metadata/model_settings.config', `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${cfgB}</config>\n`], ['Metadata/Slic3r_PE_model.config', `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${cfgP}</config>\n`]);
    return zip(files);
  }
  function buildSTL(res) {
    // STL: un solo colore, tutte le parti insieme
    const items = layoutForPrint(res.parts).flatMap(u => u.members.map(m => ({ mesh: m.mesh, tx: u.tx, ty: u.ty, tz: u.tz })));
    let ntri = 0; for (const it of items) ntri += it.mesh.tri.length / 3;
    const buf = new ArrayBuffer(84 + ntri * 50); const dv = new DataView(buf);
    const hdr = 'SP Lab'; for (let i = 0; i < hdr.length; i++) dv.setUint8(i, hdr.charCodeAt(i));
    dv.setUint32(80, ntri, true); let o = 84;
    for (const it of items) {
      const { pos, tri } = it.mesh;
      for (let k = 0; k < tri.length; k += 3) {
        const a = tri[k] * 3, b = tri[k + 1] * 3, c = tri[k + 2] * 3;
        const ax = pos[a] + it.tx, ay = pos[a + 1] + it.ty, az = pos[a + 2] + it.tz;
        const bx = pos[b] + it.tx, by = pos[b + 1] + it.ty, bz = pos[b + 2] + it.tz;
        const cx = pos[c] + it.tx, cy = pos[c + 1] + it.ty, cz = pos[c + 2] + it.tz;
        let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        const l = Math.hypot(nx, ny, nz) || 1;
        for (const val of [nx / l, ny / l, nz / l, ax, ay, az, bx, by, bz, cx, cy, cz]) { dv.setFloat32(o, val, true); o += 4; }
        dv.setUint16(o, 0, true); o += 2;
      }
    }
    return new Uint8Array(buf);
  }
  function esc(s) { return String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])); }

  // ZIP (metodo store) con CRC32
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
    const d = new Date(); const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const [name, content] of files) {
      const data = typeof content === 'string' ? enc.encode(content) : content; const nm = enc.encode(name); const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), nm, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, nm.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nm);
      offset += 30 + nm.length + data.length;
    }
    const cSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cSize, true); end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)]; const total = all.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total); let p = 0; for (const c of all) { out.set(c, p); p += c.length; } return out;
  }

  function fileBase() {
    const v = values(state.mode);
    const s = state.mode === 'bin' ? `contenitore_${v.gridX}x${v.gridY}x${v.altU}` : state.mode === 'vaso' ? `vaso_${v.forma}_${Math.round(v.larghezza)}x${Math.round(v.altezza)}_${v.tipo}` : state.mode === 'rack' ? `rack_${String(v.spessoriLista || '').trim() ? 'misto' : v.fessure + 'x' + v.spessore + 'mm'}_${v.base}` : state.mode === 'cab' ? `cassettiera_${v.gridX}x${v.gridY}x${v.altU}_${v.righe * v.colonne}cassetti` : state.mode === 'base' ? `base_${v.gridX}x${v.gridY}` : null;
    if (state.mode === 'lego') return `cassetto-modulare_${v.larghezza}x${v.profondita}_${v.unita}mm_h${v.altezza}`;
    if (state.mode === 'cover') { const nm = String(v.scritta || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24); return `cover_${v.modello}_${v.materiale}${v.tipo === 'cavalletto' ? '_cavalletto' : ''}${v.prova !== 'nessuna' ? '_prova-' + v.prova : ''}${nm ? '_' + nm : ''}`; }
    if (state.mode === 'powerbank') return `powerbank_${v.scheda}_${v.contatti === 'portapile' ? v.ppN * v.ppCelle : v.celle}celle_${v.coperchio}${v.prova && v.prova !== 'nessuna' ? '_prova-' + v.prova : ''}`;
    if (state.mode === 'barattolo') { const nm = String(v.scritta || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24); return `barattolo_${v.formato === 'misura' ? Math.round(v.diametro) + 'x' + Math.round(v.altezza) : v.formato}${nm ? '_' + nm : ''}`; }
    if (state.mode === 'oring') { const B = (window.TUBI_DATI || {}).BSP || {}; return v.sezione === 'piatta' ? `guarnizione-piatta_${v.piatta === 'mia' ? v.dInt + 'x' + v.dEst + 'x' + v.spessore : (B[v.piatta] ? B[v.piatta][4].replace(/[" ]/g, '').replace('/', '-') : v.piatta)}` : `${v.sezione === 'quadra' ? 'anello-quadro' : 'oring'}_${v.misura === 'as568' ? 'AS568-' + v.sigla : v.misura === 'sede' ? v.sede + '-' + v.dSede : v.dInt + 'x' + v.corda}`.replace(/\./g, ','); }
    if (state.mode === 'raccordo') {
      const B = (window.TUBI_DATI || {}).BSP || {};
      const one = (k) => v['tipo' + k] === 'incastro' ? 'incastro' + (v['incastro' + k] === 'femmina' ? 'F' : 'M') + v['dInc' + k] : v['tipo' + k] === 'portagomma' ? 'pg' + (v['tubo' + k] === 'mio' ? v['tuboMio' + k] : v['tubo' + k]) : (v['tipo' + k] === 'maschio' ? 'M' : 'F') + (B[v['misura' + k]] ? B[v['misura' + k]][4].replace(/[" ]/g, '').replace('/', '-') : '');
      const ks = v.forma === 'tappo' ? ['A'] : v.forma === 't' || v.forma === 'y' ? ['A', 'B', 'C'] : ['A', 'B'];
      return `raccordo_${v.forma}_${ks.map(one).join('_')}`.replace(/\./g, ',');
    }
    if (state.mode === 'collare') { const nm = String(v.davanti || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24); return `medaglietta_${v.forma}${nm ? '_' + nm : ''}`; }
    if (state.mode === 'mappa') return `quadro-mappa_${String(v.titolo || (v.luogo && v.luogo.nome) || (v.luogo ? 'coordinate' : 'esempio')).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)}_${v.modo === 'multi' ? 'multicolore' : 'strati'}_${v.larghezza}mm`;
    if (state.mode === 'placca') return `placca-${v.marca}_${v.nmod}moduli${v.chiusa ? '_chiusa' : ''}${v.prova ? '_prova' : ''}`;
    if (state.mode === 'scatolaEl') return `scatola-${v.scatola}_${v.tipo}_${v.profondita}mm`;
    if (state.mode === 'coperchioEl') return `coperchio-${v.scatola}${v.foro === 'tondo' ? '_foro' + v.diametro : v.foro === 'rett' ? '_foro' + v.foroL + 'x' + v.foroA : ''}`;
    if (state.mode === 'prolungaEl') return `prolunga-${v.scatola}_${v.altezza}mm`;
    if (state.mode === 'tablet') return `supporto-tablet_${v.modello === 'misura' ? Math.round(v.larghezza) + 'x' + Math.round(v.altezza) : v.modello}_${v.orientamento}`;
    if (state.mode === 'schede') return `box_${v.cpu}${[1, 2, 3, 4, 5].map(i => v['mod' + i]).filter(k => k && k !== 'nessuno').map(k => '_' + k).join('')}`;
    if (s) return s;
    const slug = (x) => String(x || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
    const nm = slug(v.scritta) ? '_' + slug(v.scritta) : '';
    if (state.mode === 'pallina') return `pallina_${v.forma}_${v.diametro}mm${nm}`;
    if (state.mode === 'spirale') { const n1 = [1, 2, 3, 4].map(i => v['lato' + i] === 'scritta' ? slug(v['testo' + i]) : '').find(Boolean); return `pallina-spirale_${v.diametro}mm${n1 ? '_' + n1 : ''}`; }
    if (state.mode === 'piatto') return `decorazione_${v.forma}${nm}`;
    if (state.mode === 'palla') return `palla-piatta_${v.figura && v.figura !== 'nessuna' ? v.figura : v.sfondo}${nm}`;
    if (state.mode === 'albero') return `albero_${v.stile}_${v.altezza}mm`;
    if (state.mode === 'stella') return `stella_${v.uso}_${v.diametro}mm`;
    if (state.mode === 'casetta') return v.prova ? `casetta-kit_prova-incastri_${v.incastro || 'croce'}_gioco${String(v.gioco).replace('.', ',')}` : `casetta-kit_${v.stile}_${v.larghezza}x${v.profondita}x${v.altezza}${nm}`;
    if (state.mode === 'lanternakit') return v.prova ? `lanterna-kit_prova-incastri_${v.incastro || 'croce'}_gioco${String(v.gioco).replace('.', ',')}` : `lanterna-kit_${v.lato}x${v.altezza}${nm}`;
    if (state.mode === 'alberokit') return v.prova ? `albero-kit_prova-incastri_${v.incastro || 'croce'}_gioco${String(v.gioco).replace('.', ',')}` : `albero-kit_${v.altezza}mm${nm}`;
    if (state.mode === 'lanterna') return `lanterna_${v.forma}_${v.disegno}`;
    if (state.mode === 'bastoncino') return `bastoncino_${Math.round(v.altezza)}mm_D${Math.round(v.diametro)}${v.quali === 'c1' ? '_colore1' : v.quali === 'c2' ? '_colore2' : ''}`;
    if (state.mode === 'formina') return `formina_${v.forma}${v.timbro && nm ? nm : ''}`;
    if (state.mode === 'tennis') return `antivibrazione-tennis_${v.modello}${v.modello === 'bottone' ? '_' + v.forma : ''}${nm}`;
    if (state.mode === 'padel') return `antivibrazione-padel_${v.tipo}_${String(v.foro).replace('.', ',')}mm${nm}`;
    const mis = v.misura === 'custom' ? `M${String(v.diam).replace('.', ',')}x${String(v.passo).replace('.', ',')}` : v.misura;
    if (state.mode === 'ripiano') return `mensola_${v.tipo === 'piatta' ? 'piatta' : v.tipo === 'malmback' ? 'malmback' : 'mosslanda'}_${v.forma}_${v.forma === 'angolare' ? v.lunghezza + '+' + v.lunghezza2 : v.lunghezza}x${v.forma === 'quarto' ? v.lunghezza : v.profondita}`;
    if (state.mode === 'scaffale') return `scaffale_${v.larghezza}x${v.profondita}_${v.cosa === 'modulo' ? `ripiano-in-piu_${v.distanza}mm` : v.cosa === 'prova' ? 'prova-agganci' : `${v.ripiani}-ripiani${v.cosa === 'tutto' ? '' : '_solo-' + v.cosa}`}`;
    if (state.mode === 'mensola') return `reggimensola_${v.profondita}x${v.altezza}_${v.tipo}`;
    if (state.mode === 'gancio') return v.tipo === 'porta' && v.prova ? 'gancio_porta_prova' : `gancio_${v.tipo}${v.tipo === 'muro' || v.tipo === 'porta' ? '_' + v.numero : ''}`;
    if (state.mode === 'vite') return `vite_${mis}x${v.lunghezza}_${v.testa}`;
    if (state.mode === 'bullone') return `bullone_${mis}x${v.lunghezza}_dado-${v.dado}`;
    return v.tipo === 'scatto' ? `perno_scatto_${v.diam}mm_${v.estremita}${v.estremita === 'testa' && v.formaTesta === 'svasata' ? '_svasata' : ''}${v.base === 'tonda' ? '_tondo' : ''}` : `perno_${v.tipo}_${v.diam}x${v.lunghezza}`;
  }
  let downloadsCap;
  const inArtifact = !!window.claude && typeof window.claude.use === 'function';
  async function getDownloads() {
    if (!inArtifact) return null;
    if (downloadsCap === undefined) { try { downloadsCap = await window.claude.use('downloads'); } catch (e) { downloadsCap = null; } }
    return downloadsCap;
  }
  async function deliver(name, data, mime) {
    // Chrome ed Edge: la finestra del Mac per scegliere nome e cartella (come "Salva con nome")
    if (canPick) {
      const ext = (name.match(/\.[a-z0-9]+$/i) || ['.bin'])[0].toLowerCase();
      const desc = { '.3mf': 'Modello 3MF', '.stl': 'Modello STL', '.json': 'Impostazioni SP Lab' }[ext] || 'File';
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: desc, accept: { [mime]: [ext] } }] });
        const w = await h.createWritable(); await w.write(data); await w.close();
        setStatus('Salvato: ' + h.name, 'ok');
      } catch (e) { setStatus(e && e.name === 'AbortError' ? 'Salvataggio annullato' : 'Salvataggio non riuscito', e && e.name === 'AbortError' ? 'ok' : 'err'); }
      return;
    }
    const dl = await getDownloads();
    if (dl) {
      // la pagina online accetta solo alcuni formati: il file va dentro uno zip
      const z = zip([[name, data]]);
      try { await dl.save({ filename: name.replace(/\.[a-z0-9]+$/i, '') + '.zip', data: z }); setStatus('File salvato (zip)', 'ok'); }
      catch (e) { setStatus(e && e.code === 'declined' ? 'Salvataggio annullato' : 'Salvataggio non disponibile qui: usa il file sul computer', 'err'); }
      return;
    }
    const blob = new Blob([data], { type: mime });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    setStatus('Scaricato ' + name, 'ok');
  }
  const genExport3MF = () => { if (current) deliver(fileBase() + '.3mf', build3MF(current, fileBase()), 'model/3mf'); };
  const genExportSTL = () => { if (current) deliver(fileBase() + '.stl', buildSTL(current), 'model/stl'); };
  if (inArtifact) { $('#exp3mf').title = 'Scarica uno zip con dentro il file .3mf'; $('#expstl').title = 'Scarica uno zip con dentro il file .stl'; }

  // ================= NAVIGAZIONE =================
  function renderHeader() {
    const g = groupOf(state.mode);
    $('#groupTitle').textContent = g.title;
    const tabs = $('#subtabs');
    tabs.hidden = g.modes.length < 2;
    tabs.innerHTML = `<label for="modeSel">Tipo di oggetto</label><select class="txt" id="modeSel">${g.modes.map(m => `<option value="${m}"${m === state.mode ? ' selected' : ''}>${esc(MODES[m].label)}</option>`).join('')}</select>`;
    tabs.querySelector('select').addEventListener('change', (e) => go(e.target.value));
  }
  const hashFor = (mode) => { const g = groupOf(mode); return g.modes.length > 1 && mode !== g.modes[0] ? `${g.id}-${mode}` : g.id; };
  let wanted = null;  // scheda scelta: la prima di un gruppo ha come indirizzo quello del gruppo
  function go(mode) { wanted = mode; if (location.hash.slice(1) !== hashFor(mode)) location.hash = hashFor(mode); else route(); }
  let inHome = true;
  let fileH = null;                                           // ultimo file salvato o aperto: { mode, name }, si vede nell'header
  let lastGenHash = '';
  function route() {
    const h = location.hash.slice(1);
    const t = h === 'taglia' ? 'cut' : h === 'texture' ? 'tex' : 'gen';
    let mode = null;
    if (t === 'gen') for (const g of GROUPS) {
      if (h === g.id) mode = wanted && g.modes.includes(wanted) ? wanted : g.modes[0];
      for (const m of g.modes) if (h === `${g.id}-${m}`) mode = m;
    }
    wanted = null;
    inHome = t === 'gen' && !mode;
    if (t === 'gen') lastGenHash = h;
    setTool(t);
    $('#home').hidden = !inHome; $('#genView').hidden = inHome; $('#crumbs').hidden = t !== 'gen' || inHome; $('#actions').hidden = inHome;
    showFileName(); SPWB.refresh();
    if (t !== 'gen') { requestAnimationFrame(resize); return; }
    if (inHome) { renderThumbs(); return; }
    if (mode !== state.mode || !current) { state.mode = mode; save(); renderParams(); fitted = null; schedule(0); } else renderHeader();
    requestAnimationFrame(resize);
  }
  window.addEventListener('hashchange', route);
  $('#back').addEventListener('click', () => { location.hash = ''; });
  $('#brand').addEventListener('click', (e) => { e.preventDefault(); location.hash = ''; });

  // pagina iniziale: schede con anteprima generata dal motore
  function renderHome() {
    // tessere piccole raggruppate per categoria, tutte in una schermata; la descrizione si legge passando sopra
    const cats = [...new Set(GROUPS.map(g => g.cat))];
    $('#cats').innerHTML = cats.map(c => {
      const gs = GROUPS.filter(g => g.cat === c);
      return `<section class="cat" style="--n:${gs.length}"><h2 class="kicker">${esc(c)}</h2><div class="cards">${gs.map(g => `
        <button class="card" type="button" data-group="${g.id}" id="card-${g.id}" title="${esc(g.desc)}" aria-description="${esc(g.desc)}">
          <div class="thumb"><img alt="" hidden><span class="ph">…</span></div>
          <h3>${esc(g.title)}</h3>
        </button>`).join('')}</div></section>`;
    }).join('');
    // dalla pagina iniziale si torna all'ultima scheda usata nel gruppo
    document.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => {
      const g = GROUPS.find(x => x.id === c.dataset.group);
      go(g.modes.includes(state.mode) ? state.mode : g.modes[0]);
    }));
  }
  const thumbCache = {};
  let thumbR = null;
  function renderThumbs() {
    if (!G) return;
    for (const g of GROUPS) {
      const img = document.querySelector(`#card-${g.id} img`), ph = document.querySelector(`#card-${g.id} .ph`);
      if (!img) continue;
      if (!thumbCache[g.id]) {
        if (noGL) { if (ph) ph.textContent = 'anteprima non disponibile'; continue; }
        try { thumbCache[g.id] = makeThumb(g.thumb); } catch (e) { console.error(e); continue; }
      }
      img.src = thumbCache[g.id]; img.hidden = false; if (ph) ph.hidden = true;
    }
  }
  function makeThumb(mode) {
    const defs = {}; for (const p of MODES[mode].params) defs[p.id] = p.def;
    const res = G.build(mode, defs);
    if (!thumbR) { thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); thumbR.setPixelRatio(1); thumbR.setSize(320, 320, false); }
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 0.62));
    const l1 = new THREE.DirectionalLight(0xffffff, 0.6); l1.position.set(-1, -1.6, 2.4); sc.add(l1);
    const l2 = new THREE.DirectionalLight(0xffffff, 0.25); l2.position.set(1.5, 1, 0.6); sc.add(l2);
    const grp = new THREE.Group(); sc.add(grp);
    const temp = [];
    for (const part of res.parts) {
      const { flat, edges } = geomFor(part.mesh);
      const o = new THREE.Group();
      o.add(new THREE.Mesh(flat, materialFor(part)));
      if (part.role !== 'ghost') o.add(new THREE.LineSegments(edges, edgesMat()));
      if (part.at) o.position.set(part.at[0], part.at[1], part.at[2]);
      if (part.role === 'drawer') o.position.y = part.at[1] - 0.35 * part.size[1] * 0.85;
      grp.add(o); temp.push(flat, edges);
    }
    grp.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(grp);
    const cam = new THREE.PerspectiveCamera(30, 1, 1, 5000); cam.up.set(0, 0, 1);
    const c = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).length() / 2;
    const dist = r / Math.sin((cam.fov * Math.PI / 180) / 2) * 0.92;
    cam.position.copy(c).addScaledVector(new THREE.Vector3(...(res.view || [-0.55, -0.95, 0.75])).normalize(), dist);
    cam.near = dist / 100; cam.far = dist * 10; cam.lookAt(c); cam.updateProjectionMatrix();
    thumbR.render(sc, cam);
    return thumbR.domElement.toDataURL('image/png');
  }

  // ================= EVENTI =================
  function resetValues() { remember(null); delete state.values[state.mode]; save(); renderParams(); schedule(0); }
  $('#reset').addEventListener('click', resetValues);
  function genUndo(redo) {
    const cur = genSnap(), s = redo ? genHist.redo(cur) : genHist.undo(cur);
    if (s === undefined) return;
    // la situazione salvata può essere di un altro tipo di oggetto: la riporto lì
    if (s.mode !== state.mode) { const c2 = genSnap(s.mode); (redo ? genHist.u : genHist.r).splice(-1, 1, c2); }
    if (s.v) state.values[s.mode] = s.v; else delete state.values[s.mode];
    save();
    if (s.mode !== state.mode) go(s.mode); else { renderParams(); schedule(0); }
    setStatus(redo ? 'Ripetuto' : 'Annullato', 'ok');
  }
  // chiude tutte le sezioni, anche la prima e quella del proprio SVG
  $('#foldSecs').addEventListener('click', () => { (state.openSecs ||= {})[state.mode] = []; save(); document.querySelectorAll('#params details.sec').forEach(d => { d.open = false; }); state.openSecs[state.mode] = []; save();
    const as = $('aside'); as.scrollTop = 0; if (as.getBoundingClientRect().top < 0) as.scrollIntoView({ block: 'start' });   // sul telefono scorre la pagina: torno all'inizio dei parametri
  });
  // ---- menu File: le impostazioni del generatore si salvano in un file .json, col nome scelto al momento di salvare.
  // Con le API dei file (Chrome, Edge) si apre la finestra di sistema; altrove (Safari, Firefox, claude.ai) si scarica
  const canPick = typeof window.showSaveFilePicker === 'function' && !inArtifact;
  const JSON_TYPES = [{ description: 'Impostazioni SP Lab', accept: { 'application/json': ['.json'] } }];
  const fileData = (name) => new TextEncoder().encode(JSON.stringify({ splab: 1, mode: state.mode, name, values: values(state.mode) }, null, 1));
  const baseName = (n) => String(n).replace(/\.json$/i, '').slice(0, 60);
  function showFileName() {
    const on = !inHome && tool === 'gen' && fileH && fileH.mode === state.mode, el = $('#fmCur');
    el.hidden = !on; if (on) { el.textContent = fileH.name + '.json'; el.title = 'File salvato o aperto: ' + fileH.name + '.json'; }
  }
  function setFile(name) { fileH = { mode: state.mode, name }; showFileName(); }
  // senza le API dei file (Safari, Firefox) il nome si chiede in una finestrella e il file si scarica in Download.
  // Il download deve partire dentro il clic su "Salva": se parte dopo (alla chiusura della finestra) Safari lo blocca
  function download(name) {
    const data = fileData(name), fn = name.replace(/[\/\\:*?"<>|]+/g, '_') + '.json';
    setFile(name);
    if (inArtifact) { deliver(fn, data, 'application/json'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = fn;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    setStatus('Salvato in Download: ' + fn, 'ok');
  }
  $('#fmDlg').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = baseName($('#fmName').value.trim());
    if (!name) return;
    $('#fmDlg').close();
    download(name);
  });
  $('#fmNo').addEventListener('click', () => $('#fmDlg').close());
  async function saveAs() {
    if (inHome || tool !== 'gen') return;
    const def = fileH && fileH.mode === state.mode ? fileH.name : fileBase();
    if (!canPick) {
      const dlg = $('#fmDlg'), inp = $('#fmName');
      if (typeof dlg.showModal !== 'function') { download(def); return; }
      inp.value = def; dlg.showModal(); inp.focus(); inp.select();
      return;
    }
    try {
      const h = await window.showSaveFilePicker({ suggestedName: def + '.json', types: JSON_TYPES });
      const name = baseName(h.name), w = await h.createWritable();
      await w.write(fileData(name)); await w.close();
      setFile(name); setStatus('Salvato: ' + name + '.json', 'ok');
    } catch (e) { if (e && e.name !== 'AbortError') setStatus('Salvataggio non riuscito', 'err'); }
  }
  function loadText(text, fname) {
    let d = null; try { d = JSON.parse(String(text || '')); } catch (err) { d = null; }
    if (!d || !d.values || !MODES[d.mode]) { setStatus('Il file non contiene impostazioni di SP Lab', 'err'); return; }
    const name = baseName(fname);
    remember(null, d.mode);
    state.values[d.mode] = JSON.parse(JSON.stringify(d.values));
    fileH = { mode: d.mode, name };
    save();
    if (inHome || d.mode !== state.mode) go(d.mode);            // dalla pagina iniziale o da un altro generatore: ci vado
    if (d.mode === state.mode) { renderParams(); schedule(0); }
    showFileName();
    setStatus('Aperto: ' + name + '.json', 'ok');
  }
  async function openFile() {
    if (typeof window.showOpenFilePicker !== 'function' || inArtifact) { $('#fmInput').click(); return; }
    try { const [h] = await window.showOpenFilePicker({ types: JSON_TYPES }); const f = await h.getFile(); loadText(await f.text(), f.name); }
    catch (e) { if (e && e.name !== 'AbortError') setStatus('Il file non si apre', 'err'); }
  }
  $('#fmInput').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => loadText(rd.result, f.name);
    rd.readAsText(f);
  });
  // riquadro delle informazioni: si apre col pulsante in alto a destra, così non copre l'anteprima
  const showInfo = (on) => { state.info = on; $('#infoPanel').hidden = !on || tool !== 'gen'; save(); SPWB.refresh(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.info && !document.querySelector('dialog[open]')) showInfo(false); });
  showInfo(!!state.info);
  $('#plateSel').addEventListener('change', (e) => { plateView = e.target.value; if (current) showResult(current); });
  const openIn = $('#open'); openIn.value = state.open;
  openIn.addEventListener('input', () => { state.open = +openIn.value; applyOpen(); save(); });
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const retheme = () => { for (const k in mats) if (k[0] !== 'c') material(k); if (current) showResult(current); };
  mq.addEventListener && mq.addEventListener('change', retheme);
  new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ================= STRUMENTI (Taglia, Texture) =================
  // La geometria pesante gira in un Web Worker, avviato la prima volta che serve. Se non parte entro 8 s
  // (Safari con la pagina aperta dal disco) lo stesso codice gira nella pagina.
  let worker = null, wseq = 0, engineP = null, wready = false;
  const pending = new Map();
  function onWMsg(d) {
    const p = pending.get(d.id); if (!p) return;
    if (d.type === 'progress') { p.progress && p.progress(d); return; }
    pending.delete(d.id);
    if (d.type === 'error') p.reject(new Error(d.message)); else p.resolve(d);
  }
  function wpost(type, data, progress, transfer) {
    const id = ++wseq;
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject, progress }); worker.postMessage(Object.assign({ id, type }, data), transfer || []); });
  }
  function inlineWorker() {
    if (!window.SSWorker) (0, eval)(document.getElementById('engine-src').textContent);
    return { inline: true, postMessage(msg) { setTimeout(() => window.SSWorker.handle(msg, (d) => onWMsg(d)).catch(err => onWMsg({ id: msg.id, type: 'error', message: err.message || String(err) })), 30); } };
  }
  const wasmCopy = () => Uint8Array.from(atob(window.__MANIFOLD_WASM__), c => c.charCodeAt(0));
  function toInline() {
    if (worker && worker.inline) return wpost('init', { wasm: wasmCopy() });
    try { worker && worker.terminate && worker.terminate(); } catch (e) {}
    for (const [, p] of pending) p.reject(new Error('worker non disponibile'));
    pending.clear(); worker = inlineWorker();
    return wpost('init', { wasm: wasmCopy() });
  }
  function startEngine() {
    if (engineP) return engineP;
    engineP = (async () => {
      const src = document.getElementById('engine-src').textContent;
      try {
        // #prova-senza-worker: worker muto, per provare il passaggio alla pagina (come in Safari da file://)
        worker = new Worker(URL.createObjectURL(new Blob([/prova-senza-worker/.test(location.search + location.hash) ? '' : src], { type: 'text/javascript' })));
        worker.onmessage = (e) => onWMsg(e.data);
        worker.onerror = (e) => { console.warn('worker', e && e.message); };
        await Promise.race([wpost('init', { wasm: wasmCopy() }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))]);
      } catch (e) { console.warn('motore nella pagina:', e && e.message); await toInline(); }
      wready = true;
    })();
    return engineP;
  }
  async function wcall(type, data, progress, transfer) { await startEngine(); return wpost(type, data || {}, progress, transfer); }
  // lettura dei file: Safari da file:// a volte non legge con arrayBuffer(), si riprova con FileReader
  const readBytes = (file) => file.arrayBuffer().catch(() => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Non riesco a leggere il file: ' + (r.error && r.error.message || ''))); r.readAsArrayBuffer(file); }));
  const mimeOf = (n) => ({ '.3mf': 'model/3mf', '.stl': 'model/stl', '.zip': 'application/zip', '.json': 'application/json' }[(n.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase()] || 'application/octet-stream');

  // contesto passato agli strumenti: la stessa vista 3D, lo stato, il salvataggio dei file
  const V = {
    THREE, scene, camera, controls, renderer, dom: renderer.domElement, view, noGL, cssVar, esc,
    setStatus, setProgress, setInfo: (t) => { $('#sbInfo').textContent = t || ''; },
    deliver: (name, data) => deliver(name, data, mimeOf(name)),
    call: wcall, startEngine, readBytes,
    fit(min, max, dir) { fitView(new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)), dir); },
    grid: (bb) => makeGrid(bb), dims: () => makeDims(), viewDir, frameHooks,
    clipPlanes: () => (sectionOn ? [clipPlane] : []),
    sectionChanged: () => { if (tool !== 'gen') { const b = TOOLS[tool].box && TOOLS[tool].box(); if (b) setClip(b); } },
    toolBar: $('#toolBar'), refresh: () => SPWB.refresh(), ui: SPWB.ui, ask: SPWB.ask, History: SPWB.History,
    meshInput: $('#meshInput'), active: (t) => tool === t,
  };

  // cambio di strumento: ognuno ha il suo pannello e i suoi oggetti nella stessa vista; la camera si ricorda per strumento
  const camStore = {};
  function setTool(t) {
    if (t === tool) return;
    camStore[tool] = { p: camera.position.clone(), t: controls.target.clone(), near: camera.near, far: camera.far };
    if (tool !== 'gen' && TOOLS[tool]) TOOLS[tool].deactivate();
    tool = t;
    modelGroup.visible = t === 'gen';
    $('#genPane').hidden = t !== 'gen'; $('#cutPane').hidden = t !== 'cut'; $('#texPane').hidden = t !== 'tex';
    $('#openWrap').hidden = t !== 'gen' || (state.mode !== 'cab' && state.mode !== 'lego');
    $('#plateWrap').hidden = t !== 'gen' || !(current && current.bed);
    $('#infoPanel').hidden = t !== 'gen' || !state.info;
    $('#toolBar').innerHTML = ''; $('#sbInfo').textContent = '';
    renderer.clippingPlanes = t !== 'gen' && sectionOn ? [clipPlane] : [];
    if (t === 'gen') { makeGrid(null); if (current) showResult(current); }
    else TOOLS[t].activate();
    const c = camStore[t];
    if (c) { camera.position.copy(c.p); controls.target.copy(c.t); camera.near = c.near; camera.far = c.far; camera.updateProjectionMatrix(); controls.update(); }
    if (t !== 'gen') V.sectionChanged();
    makeDims();
  }
  const goTool = (t) => {
    if (t === 'gen') { location.hash = lastGenHash || ''; if (!lastGenHash) route(); return; }
    location.hash = t === 'cut' ? 'taglia' : 'texture';
  };

  // ================= COMANDI, MENU E SCORCIATOIE =================
  const T = () => (tool !== 'gen' ? TOOLS[tool] : null);
  const C = SPWB.add;
  C('open', { label: () => (tool === 'gen' ? 'Apri impostazioni…' : 'Apri modello STL o 3MF…'), key: 'Mod+O', run: () => (T() ? T().openDialog() : openFile()) });
  C('save', { label: 'Salva impostazioni con nome…', key: 'Mod+S', enabled: () => tool === 'gen' && !inHome, hidden: () => tool !== 'gen', run: saveAs });
  C('export3mf', { label: () => (tool === 'cut' ? 'Esporta 3MF con i piatti' : 'Esporta 3MF'), key: 'Mod+E', enabled: () => (T() ? T().canExport() : !inHome && !!current), run: () => (T() ? T().export3mf() : genExport3MF()) });
  C('exportStl', { label: () => (tool === 'cut' ? 'Esporta STL, uno per piatto (zip)' : 'Esporta STL'), key: 'Mod+Shift+E', enabled: () => (T() ? T().canExport() : !inHome && !!current), run: () => (T() ? T().exportStl() : genExportSTL()) });
  C('undo', { label: 'Annulla', key: 'Mod+Z', inFields: false, enabled: () => (T() ? T().canUndo() : genHist.canUndo), run: () => (T() ? T().undo() : genUndo(false)) });
  C('redo', { label: 'Ripeti', key: 'Mod+Shift+Z', alt: ['Mod+Y'], inFields: false, enabled: () => (T() ? T().canRedo() : genHist.canRedo), run: () => (T() ? T().redo() : genUndo(true)) });
  C('reset', { label: 'Ripristina i valori iniziali', enabled: () => tool === 'gen' && !inHome, hidden: () => tool !== 'gen', run: resetValues });
  const hasView = () => !inHome;
  for (const [id, label, key, dir] of [['viewFront', 'Vista di fronte', '1', 'front'], ['viewBack', 'Vista da dietro', '2', 'back'], ['viewLeft', 'Vista da sinistra', '3', 'left'], ['viewRight', 'Vista da destra', '4', 'right'], ['viewTop', 'Vista dall\'alto', '5', 'top'], ['viewIso', 'Vista in prospettiva', '6', 'iso']])
    C(id, { label, key, enabled: hasView, run: () => viewDir(VIEWS[dir]) });
  C('fit', { label: 'Centra la vista', key: 'F', enabled: hasView, run: () => { if (T()) T().fit(); else { fitted = null; if (current) showResult(current); } } });
  C('section', { label: 'Sezione', key: 'S', enabled: hasView, checked: () => sectionOn, run: () => {
    sectionOn = !sectionOn; $('#secWrap').hidden = !sectionOn;
    if (tool === 'gen') { renderer.clippingPlanes = []; if (current) showResult(current); }
    else { renderer.clippingPlanes = sectionOn ? [clipPlane] : []; V.sectionChanged(); }
  } });
  C('dims', { label: 'Misure', key: 'M', enabled: hasView, checked: () => dimsOn, run: () => { dimsOn = !dimsOn; state.misure = dimsOn; save(); makeDims(); } });
  C('info', { label: 'Informazioni', key: 'I', enabled: () => tool === 'gen' && !inHome, hidden: () => tool !== 'gen', checked: () => !!state.info, run: () => showInfo(!state.info) });
  const THEME_KEY = 'splab.theme';
  const setTheme = (t) => { if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem(THEME_KEY, t); } catch (e) {} };
  const curTheme = () => document.documentElement.getAttribute('data-theme') || 'auto';
  try { const t = localStorage.getItem(THEME_KEY); if (t === 'light' || t === 'dark') setTheme(t); } catch (e) {}
  C('themeAuto', { label: 'Tema come il sistema', checked: () => curTheme() === 'auto', run: () => setTheme('auto') });
  C('themeLight', { label: 'Tema chiaro', checked: () => curTheme() === 'light', run: () => setTheme('light') });
  C('themeDark', { label: 'Tema scuro', checked: () => curTheme() === 'dark', run: () => setTheme('dark') });
  C('toolGen', { label: 'Genera', key: 'Alt+1', checked: () => tool === 'gen', run: () => goTool('gen') });
  C('toolCut', { label: 'Taglia senza supporti', key: 'Alt+2', checked: () => tool === 'cut', run: () => goTool('cut') });
  C('toolTex', { label: 'Texture', key: 'Alt+3', checked: () => tool === 'tex', run: () => goTool('tex') });
  C('home', { label: 'Tutti i generatori', run: () => { location.hash = ''; } });
  C('keys', { label: 'Scorciatoie da tastiera', key: 'Slash', run: () => SPWB.ask('Scorciatoie da tastiera', SPWB.shortcutsHTML([
    ['File', ['open', 'save', 'export3mf', 'exportStl']], ['Modifica', ['undo', 'redo', 'cutDelete', 'cutPropose']],
    ['Vista', ['viewFront', 'viewBack', 'viewLeft', 'viewRight', 'viewTop', 'viewIso', 'fit', 'section', 'dims', 'info']],
    ['Strumenti', ['toolGen', 'toolCut', 'toolTex']], ['Texture', ['texBrush', 'texBrushSmaller', 'texBrushBigger']]]) + `<p class="note">${SPWB.isMac ? '' : 'Ctrl al posto di ⌘. '}Le lettere da sole non valgono mentre scrivi in un campo.</p>`, [['ok', 'Chiudi', true]]) });
  C('guide', { label: 'Come si usa', run: () => SPWB.ask('Come si usa SP Lab', `
    <h4>Genera</h4><p>Scegli un oggetto nella pagina iniziale, regola le misure a sinistra e scarica il 3MF. Le impostazioni si salvano in un file .json (File › Salva) e si riaprono con File › Apri.</p>
    <h4>Taglia senza supporti</h4><p>Apri un tuo STL o 3MF: in rosso le parti che vorrebbero i supporti. "Proponi i tagli" cerca dove dividerlo; ogni taglio si sposta col cursore o trascinando le frecce nella vista (clic sul piano per sceglierlo). I pezzi si girano da soli sul lato migliore e finiscono sui piatti, con i fori per i perni.</p>
    <h4>Texture</h4><p>Apri un STL o 3MF, scegli un motivo e regola dimensione e profondità. Fondo e sopra si possono lasciare lisci; con il pennello dipingi le zone da proteggere (o quelle dove mettere la texture). L'anteprima è più leggera del file che scarichi.</p>
    <h4>In tutti</h4><p>Trascina un file nella finestra per aprirlo. ⌘Z annulla, i tasti 1–6 cambiano vista, F centra. Tutto gira nel browser, anche senza internet.</p>`, [['ok', 'Chiudi', true]]) });

  // gli strumenti si costruiscono adesso (i loro file sono caricati prima di questo) e aggiungono i loro comandi
  for (const [k, make] of Object.entries(window.SPLAB_TOOLS || {})) TOOLS[k] = make(V);
  const toolMenu = (k) => ({ label: TOOLS[k] ? TOOLS[k].menu.label : '', visible: () => tool === k, items: TOOLS[k] ? TOOLS[k].menu.items : [] });
  SPWB.menubar($('#menubar'), [
    { label: 'File', items: ['open', 'save', '-', 'export3mf', 'exportStl', 'cutExportPlain'] },
    { label: 'Modifica', items: ['undo', 'redo', '-', 'reset', 'cutDelete'] },
    { label: 'Vista', items: ['viewFront', 'viewBack', 'viewLeft', 'viewRight', 'viewTop', 'viewIso', 'fit', '-', 'section', 'dims', 'info', '-', 'themeAuto', 'themeLight', 'themeDark'] },
    { label: 'Strumenti', items: ['toolGen', 'toolCut', 'toolTex', '-', 'home'] },
    toolMenu('cut'), toolMenu('tex'),
    { label: 'Aiuto', items: ['guide', 'keys'] },
  ]);
  if (inArtifact) { $('#exp3mf').title = 'Scarica uno zip con dentro il file .3mf'; $('#expstl').title = 'Scarica uno zip con dentro il file .stl'; }
  // sezione: asse e posizione
  $('#secWrap').hidden = !sectionOn;
  $('#secAxis').value = secAxis; $('#secPos').value = secFrac;
  $('#secAxis').addEventListener('change', (e) => { secAxis = e.target.value; state.secAxis = secAxis; save(); if (tool === 'gen') { if (current) showResult(current); } else V.sectionChanged(); });
  $('#secPos').addEventListener('input', (e) => { secFrac = +e.target.value; state.secPos = secFrac; save(); setClip(null); });

  // ================= TRASCINARE UN FILE OVUNQUE =================
  let dragN = 0;
  const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  const showMask = (on) => { $('#dropmask').hidden = !on || inHome; };
  document.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragN++; showMask(true); } });
  document.addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragN <= 0) { dragN = 0; showMask(false); } });
  document.addEventListener('dragover', (e) => { if (hasFiles(e) && !e.target.closest('.svg-card')) e.preventDefault(); });
  document.addEventListener('drop', (e) => {
    dragN = 0; showMask(false);
    if (e.defaultPrevented || e.target.closest('.svg-card')) return;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
    e.preventDefault(); openAny(f);
  });
  async function openAny(f) {
    if (/\.json$/i.test(f.name)) { const rd = new FileReader(); rd.onload = () => loadText(rd.result, f.name); rd.readAsText(f); return; }
    if (/\.(stl|3mf)$/i.test(f.name)) {
      const t = tool !== 'gen' ? tool : await SPWB.ask('Cosa vuoi fare con questo modello?', `<p><b>${esc(f.name)}</b></p><p>Tagliarlo in pezzi che si stampano senza supporti, o dargli una texture in rilievo?</p>`, [['', 'Annulla'], ['tex', 'Texture'], ['cut', 'Taglia', true]]);
      if (!t) return;
      if (t !== tool) goTool(t);
      TOOLS[t].open(f); return;
    }
    if (/\.svg$/i.test(f.name)) { setStatus('Un disegno SVG va trascinato nel suo riquadro, tra i parametri del generatore', 'err'); return; }
    setStatus('Formato non riconosciuto: apro file .json, .stl e .3mf', 'err');
  }
  $('#meshInput').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f && T()) T().open(f); });

  renderHome();
  renderParams();
  route();
  setStatus('Avvio motore geometrico…', 'busy');
  const wasmBytes = Uint8Array.from(atob(window.__MANIFOLD_WASM__), c => c.charCodeAt(0));
  window.ManifoldModule({ wasmBinary: wasmBytes }).then((wasm) => {
    wasm.setup(); G = window.createGeom(wasm); window.__G = G;
    if (inHome) { renderThumbs(); setStatus('Pronto', 'ok'); } else if (tool === 'gen') regen(); else setStatus('Pronto', 'ok');
  }).catch((e) => { console.error(e); setStatus('Il motore 3D non si è avviato in questo browser', 'err'); });
  window.__app = { tools: TOOLS, run: SPWB.run, build3MF, buildSTL, get current() { return current; }, state, MODES, values };
})();
