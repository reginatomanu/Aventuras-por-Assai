'use strict';
// Casas representativas do mapa de 10 m por tile (Camada 2). Arte procedural, estilo 3/4 de baixo para cima:
// fachada + topo do telhado, luz vinda da esquerda/cima (o lado direito das paredes é mais escuro).
//
// CONTRATO COM O MOTOR (resumo; completo em docs/arte/contrato-motor-edificios.md)
//  - Cada construção é um objeto  addObj('house_r5', tx, ty, { w, d, face, seed, ...props })  onde (tx, ty) é o
//    tile do CANTO INFERIOR ESQUERDO da pegada (pegada = [tx .. tx+w-1] x [ty-d+1 .. ty]); w 2..5, d 2..4 tiles.
//  - face: 0 = S (frente para o sul), 1 = N, 2 = E, 3 = W. seed: inteiro determinístico.
//  - o.x = tx*16 (borda esquerda), o.y = (ty+1)*16 (base da pegada). TODA a arte cabe dentro da pegada
//    (+ 2 px de sombra à direita/abaixo): o telhado nunca invade a casa de trás.
//  - WORLD_BUILD.assign(lista) escolhe o modelo/paleta de cada construção de modo determinístico e sem vizinhos iguais.
//  - A arte é pré-renderizada em canvas fora da tela (1 por modelo+paleta+face, dia e noite) e só é copiada por
//    drawImage a cada quadro. Janelas acesas à noite: kind.glow(o, env) devolve retângulos para o motor "furar" o escuro
//    (fillRect, sem gradiente); kind.lights devolve [] (sem luz radial por casa).
//
// REGRAS DA CASA (paleta e luz): ver docs/arte/guia-pixel-art.md. Azul França #0055a4 e Amarelo Imperial #f5b301 só como
// acento (porta, faixa, portão, toldo); paredes em tons neutros (areia, cinza, terra); sem cores novas sem motivo.

const WORLD_BUILD = (() => {
  const T = TILE;
  const FRANCE = '#0055a4', IMPERIAL = '#f5b301';
  const PADX = 3, PADT = 2, PADB = 3;          // folga do sprite: sombra à direita/abaixo
  const NOL = Object.freeze([]);
  const B = { stats: { maxRects: 0, lastRects: 0, sprites: 0, built: 0 } };
  let cnt = 0;
  const R = (g, c, x, y, w, h) => { if (w > 0 && h > 0) { cnt++; g.fillStyle = c; g.fillRect(x, y, w, h); } };
  const sh = (c, a) => shadeHex(c, a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (arr, r) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];

  // ---------------- Paletas ----------------
  // 3 paletas de parede neutras (3 tons cada) e acentos (porta/faixa/portão) com Azul França e Amarelo Imperial
  const PALS = [
    { name: 'areia', walls: ['#f1e9da', '#f7f1e3', '#ebdfc6'], acc: [FRANCE, IMPERIAL, '#7a4f2a'] },
    { name: 'cinza', walls: ['#e6e9ee', '#f3f4f6', '#d5dbe3'], acc: [IMPERIAL, FRANCE, '#1f2937'] },
    { name: 'terra', walls: ['#e9d0ae', '#dcbd97', '#efdcc0'], acc: [FRANCE, '#3f6b3a', IMPERIAL] },
  ];
  // Telhados: cerâmico, cinza (concreto), fibrocimento e laje (com platibanda)
  const ROOFC = {
    cer: ['#c2563a', '#b54a33', '#cf6a45'],
    cin: ['#7b8794', '#6b7482', '#8a94a0'],
    fib: ['#b9b6ad', '#a9aeb4', '#c3bfb3'],
    laje: ['#9ca3af', '#a8aeb8', '#8f97a3'],
  };
  const CARS = ['#dc2626', '#f8fafc', '#1f2937', '#9ca3af', '#2563eb', '#16a34a', '#f5b301'];
  const FLOWERS = ['#f472b6', '#fde047', '#f8fafc', '#c4b5fd', '#fb923c'];
  const CLOTHES = ['#f8fafc', '#60a5fa', '#f472b6', '#fde047', '#4ade80'];
  B.PALS = PALS; B.ROOFC = ROOFC;

  const faceOf = (f) => (typeof f === 'string' ? ({ S: 0, N: 1, E: 2, W: 3 })[f.toUpperCase()] || 0 : (f | 0) & 3);

  // ---------------- Modelos de residência ----------------
  // sz: P pequena, M média, G grande/sobrado. w/d: faixas de pegada (tiles) em que o modelo funciona.
  // shape: gable (2 águas), hip (4 águas), shed (meia-água), flat (laje com platibanda).
  // door: coluna da porta (l, c, r). gar: garagem (closed/open/carport) ocupa 2 colunas. muro: alv/grade/low/null.
  const HM = [
    { n: 'platibanda',        sz: 'P', w: [2, 4], d: [2, 4], shape: 'flat',  roofs: ['laje'],            door: 'l', gar: null,      muro: ['alv', 'low'],  garden: 1, win: 'grade', band: 1, tank: 0.4 },
    { n: 'duas_aguas',        sz: 'P', w: [2, 3], d: [3, 4], shape: 'gable', roofs: ['cer', 'cin'],      door: 'c', gar: null,      muro: [null, 'low'],  garden: 2, win: 'shut',  porch: 'marq' },
    { n: 'meia_agua',         sz: 'P', w: [2, 4], d: [2, 4], shape: 'shed',  roofs: ['fib'],             door: 'r', gar: null,      muro: ['grade'],       garden: 0, win: 'plain', varal: 0.6 },
    { n: 'portao_alto',       sz: 'P', w: [2, 3], d: [3, 4], shape: 'hip',   roofs: ['cer', 'cin'],      door: 'c', gar: null,      muro: ['grade'],       garden: 1, win: 'grade', tank: 0.3 },
    { n: 'garagem_aberta',    sz: 'M', w: [4, 5], d: [3, 4], shape: 'gable', roofs: ['cer', 'cin', 'fib'], door: 'l', gar: 'open',   muro: [null, 'low'],  garden: 1, win: 'plain' },
    { n: 'varanda',           sz: 'M', w: [3, 5], d: [3, 4], shape: 'gable', roofs: ['cer', 'cin'],      door: 'c', gar: null,      muro: ['low'],         garden: 2, win: 'awn',   porch: 'col' },
    { n: 'laje_caixa',        sz: 'M', w: [3, 5], d: [2, 4], shape: 'flat',  roofs: ['laje'],            door: 'r', gar: 'closed',  muro: [null],          garden: 0, win: 'grade', band: 2, tank: 1 },
    { n: 'cinza_4aguas',      sz: 'M', w: [3, 5], d: [3, 4], shape: 'hip',   roofs: ['cin', 'fib'],      door: 'r', gar: null,      muro: ['alv'],         garden: 2, win: 'shut' },
    { n: 'sobrado_garagem',   sz: 'G', w: [4, 5], d: [4, 4], shape: 'hip',   roofs: ['cer', 'cin'],      door: 'r', gar: 'closed',  muro: ['grade'],       garden: 1, win: 'plain', floors: 2 },
    { n: 'sobrado_colonial',  sz: 'G', w: [3, 5], d: [4, 4], shape: 'gable', roofs: ['cer'],             door: 'c', gar: null,      muro: ['alv'],         garden: 2, win: 'awn',   floors: 2 },
    { n: 'casa_carport',      sz: 'G', w: [4, 5], d: [3, 4], shape: 'hip',   roofs: ['cer', 'cin'],      door: 'c', gar: 'carport', muro: ['grade'],       garden: 2, win: 'plain', porch: 'col' },
    { n: 'casa_avanco',       sz: 'G', w: [4, 5], d: [3, 4], shape: 'gable', roofs: ['cer', 'fib'],      door: 'r', gar: null,      muro: ['low'],         garden: 2, win: 'shut',  bay: 1, tank: 0.4 },
  ];
  B.HOUSE_MODELS = HM;

  // ---------------- Especificação de cada construção (calculada uma vez, em init) ----------------
  // Tudo que muda o desenho entra na chave do sprite; detalhes "aleatórios" usam só hs (vs = seed % 3), para limitar variantes.
  function makeSpec(o, fam, m, def) {
    const w = clamp(o.w | 0 || 3, 1, 24), d = clamp(o.d | 0 || 3, 1, 24), face = faceOf(o.face);
    const seed = (o.seed | 0) >>> 0, hv = (n) => hash2(seed, n, 5151);
    const pal = o.pal !== undefined ? o.pal % 3 : Math.floor(hv(1) * 3);
    const wi = o.wi !== undefined ? o.wi % 3 : Math.floor(hv(2) * 3);
    const acc = o.acc !== undefined ? o.acc % 3 : Math.floor(hv(3) * 3);
    const rk = def.roofs && def.roofs.includes(o.rk) ? o.rk : (def.roofs ? pick(def.roofs, hv(4)) : 'laje');
    const rv = o.rv !== undefined ? o.rv % 3 : Math.floor(hv(5) * 3);
    const pw = w * T, pd = d * T;
    const floors = def.floors || 1;
    const wallH = def.wallH || (floors === 2 ? 46 : pd >= 64 ? 30 : pd >= 48 ? 28 : 26);
    const roofH = pd - wallH;
    let shape = def.shape || 'flat';
    if (roofH < 14 && (shape === 'gable' || shape === 'hip')) shape = roofH >= 8 ? 'shed' : 'flat';
    const kind = shape === 'flat' ? 'laje' : rk;
    const sp = {
      fam, m, def, w, d, face, pw, pd, floors, wallH, roofH, shape, rk: kind, rv,
      pal, wi, acc, wall: PALS[pal].walls[wi], accC: PALS[pal].acc[acc], roofC: ROOFC[kind][rv],
      gar: def.gar && pw >= 64 ? def.gar : null, gside: hv(6) < 0.5 ? 'l' : 'r',
      muro: o.muro !== undefined ? o.muro : (def.muro ? pick(def.muro, hv(7)) : null),
      garden: def.garden || 0, win: def.win || 'plain', porch: def.porch && w >= 3 ? def.porch : null,
      tank: def.tank ? (def.tank >= 1 || hv(8) < def.tank) : false, varal: def.varal ? hv(9) < def.varal : false,
      band: def.band || 0, bay: !!def.bay && w >= 4,
      vs: seed % 3, hs: (seed % 3) * 977 + m * 31 + 7,
      doorC: pick([PALS[pal].acc[acc], '#7a4f2a', PALS[pal].acc[(acc + 1) % 3]], hv(10)),
      home: !!o.home, label: o.label, name: o.name,
    };
    sp.trim = sh(sp.wall, -0.14);
    // coluna da porta e da garagem (em tiles): a porta nunca fica sob a garagem
    let gc = -1;
    if (sp.gar) gc = sp.gside === 'l' ? 0 : w - 2;
    const free = []; for (let c = 0; c < w; c++) if (gc < 0 || c < gc || c > gc + 1) free.push(c);
    sp.gc = gc;
    let dc = def.door === 'l' ? free[0] : def.door === 'r' ? free[free.length - 1] : free[free.length >> 1];
    if (sp.bay) { dc = w - 1; sp.bayCols = 2; }
    if (w === 2 && def.door === 'c') dc = hv(11) < 0.5 ? 0 : 1;
    sp.dc = dc;
    sp.key = [fam, m, w, d, face, pal, wi, acc, kind, rv, shape, sp.gar, sp.muro, sp.garden, sp.win, sp.porch, +sp.tank, +sp.varal, sp.gside, sp.vs, sp.home ? 1 : 0, sp.label || '', sp.dc, sp.floors].join('.');
    return sp;
  }

  // ---------------- Janelas, portas, telhados ----------------
  // janela de 9x9 (vidro) com moldura clara; registra o retângulo aceso para o brilho noturno
  function win(P, wx, wy, kind, wallC, ww = 9, wh = 9) {
    const g = P.g, lit = P.n && hash2(P.sp.hs, wx * 7 + wy, 31) > 0.3;
    R(g, '#f8fafc', wx - 1, wy - 1, ww + 2, wh + 2);
    R(g, lit ? '#ffd66b' : '#8fbde0', wx, wy, ww, wh);
    R(g, lit ? '#fff3b0' : '#c4e1f5', wx, wy, Math.max(1, ww - 2), 1);
    R(g, '#f8fafc', wx + (ww >> 1), wy, 1, wh);
    R(g, sh(wallC, -0.28), wx - 1, wy + wh + 1, ww + 2, 1);          // peitoril
    if (P.n && P.glow && P.sp.fam !== 'x') P.glow.push(wx, wy, ww, wh, lit ? 1 : 0);
    if (kind === 'grade') { R(g, '#374151', wx, wy + (wh >> 1), ww, 1); R(g, '#374151', wx + 2, wy, 1, wh); R(g, '#374151', wx + ww - 3, wy, 1, wh); }
    else if (kind === 'shut') {
      const sc = P.sp.fam === 'house' ? ['#2f6b3a', '#7a4f2a', '#1f4e79'][P.sp.acc] : '#2f6b3a';
      for (const sx of [wx - 3, wx + ww + 1]) { R(g, sc, sx, wy - 1, 2, wh + 2); R(g, sh(sc, -0.3), sx, wy + 2, 2, 1); R(g, sh(sc, -0.3), sx, wy + wh - 3, 2, 1); }
    } else if (kind === 'awn') {
      const c = P.sp.accC;
      R(g, c, wx - 1, wy - 4, ww + 2, 2); R(g, '#f8fafc', wx, wy - 4, 2, 2); R(g, '#f8fafc', wx + 4, wy - 4, 2, 2);
      R(g, sh(c, -0.3), wx - 1, wy - 2, ww + 2, 1);
    }
  }

  function door(P, dx, dh, doorC) {
    const g = P.g, y = P.y, wall = P.sp.wall;
    R(g, sh(wall, -0.35), dx - 1, y - dh - 1, 12, dh + 1);
    R(g, sh(doorC, -0.25), dx, y - dh, 10, dh); R(g, doorC, dx + 1, y - dh + 1, 8, dh - 1);
    R(g, sh(doorC, -0.25), dx + 1, y - (dh >> 1) - 3, 8, 1);
    R(g, IMPERIAL, dx + 7, y - (dh >> 1) + 2, 2, 2);
    R(g, '#a8a29e', dx - 2, y - 1, 14, 2);
  }

  const shrub = (P, cx, by, big) => {
    const g = P.g, s = big ? 9 : 7;
    R(g, '#2c6a34', cx - (s >> 1), by - (big ? 6 : 4), s, big ? 6 : 4); R(g, '#46913f', cx - (s >> 1) + 1, by - (big ? 7 : 5), s - 3, 2); R(g, '#7cc05c', cx - (s >> 1) + 1, by - (big ? 7 : 5), 2, 1);
  };

  // telhado dentro do retângulo [x, top, w, h]; a base (beiral) fica em top+h
  function roof(P, x, top, w, h) {
    const g = P.g, sp = P.sp, c = sp.roofC, dk = sh(c, -0.25), lt = sh(c, 0.18), bk = sh(c, 0.07);
    const kind = sp.rk, shape = sp.shape;
    if (h < 3) return;
    if (shape === 'flat') {
      // laje com platibanda na cor da parede (faixa clara em volta) e piso de laje com juntas
      R(g, c, x, top, w, h);
      for (let r = top + 5; r < top + h - 2; r += 4) R(g, sh(c, -0.1), x + 3, r, w - 6, 1);
      R(g, sh(sp.wall, 0.06), x, top, w, 3); R(g, sh(sp.wall, 0.06), x, top, 3, h); R(g, sh(sp.wall, -0.1), x + w - 3, top, 3, h);
      R(g, sh(sp.wall, -0.22), x + 3, top + 3, w - 6, 1);
      return;
    }
    if (shape === 'shed') {
      // meia-água: uma só água voltada para a frente, cumeeira clara no alto
      R(g, c, x, top, w, h);
      R(g, lt, x, top, w, 1);
      if (kind === 'fib') { for (let cc = 2; cc < w - 1; cc += 4) { R(g, lt, x + cc, top + 1, 1, h - 2); R(g, dk, x + cc + 2, top + 1, 1, h - 2); } }
      else for (let r = top + 4; r < top + h - 1; r += 4) R(g, dk, x, r, w, 1);
      R(g, dk, x, top + h - 1, w, 1); R(g, dk, x + w - 2, top, 2, h);
      return;
    }
    // gable / hip: água de trás (mais clara), cumeeira, água da frente
    const backH = Math.max(3, Math.floor(h * 0.34)), fy = top + backH + 1, fh = h - backH - 1;
    const rx = shape === 'hip' ? 7 : 0;
    R(g, bk, x + rx, top, w - rx * 2, backH);
    if (backH >= 6) R(g, sh(c, -0.08), x + rx, top + 2, w - rx * 2, 1);
    R(g, dk, x, top + backH, w, 1); R(g, lt, x + rx, top + backH - 1, w - rx * 2, 1);
    R(g, c, x, fy, w, fh);
    if (kind === 'fib') { for (let cc = 2; cc < w - 1; cc += 4) { R(g, lt, x + cc, fy, 1, fh - 1); R(g, dk, x + cc + 2, fy, 1, fh - 1); } }
    else {
      for (let r = fy + 3; r < fy + fh - 1; r += 4) R(g, dk, x, r, w, 1);
      for (let cc = 4; cc < w - 2; cc += 9) R(g, sh(c, -0.12), x + cc, fy, 1, fh - 1);
    }
    R(g, dk, x, top + h - 1, w, 1); R(g, dk, x + w - 2, fy, 2, fh);
    if (shape === 'hip') {            // faces laterais (triângulos escuros) e fechamento do topo
      for (const sd of [0, 1]) {
        for (let r = 0; r < fh + backH; r += 4) {
          const t = Math.max(0, rx - 1 - Math.floor((Math.abs(r - backH) * rx) / (fh + 2)));
          const yy = top + r;
          R(g, sd ? sh(c, -0.2) : sh(c, -0.12), sd ? x + w - t - 1 : x, yy, t + 1, Math.min(4, top + h - 1 - yy));
        }
      }
    }
  }

  // caixa-d'água azul sobre o telhado
  function tank(P, tx, ty) {
    const g = P.g;
    R(g, 'rgba(0,0,0,0.25)', tx - 5, ty + 4, 12, 2);
    R(g, '#1e6f9f', tx - 5, ty - 2, 11, 7); R(g, '#38a1db', tx - 5, ty - 4, 11, 3); R(g, '#7cc8ee', tx - 3, ty - 4, 4, 1);
  }

  // carro visto de frente (18 px)
  function carFront(P, cx, cy) {
    const g = P.g, cc = CARS[Math.floor(hash2(P.sp.hs, 5, 9) * CARS.length)];
    R(g, sh(cc, -0.3), cx + 2, cy - 16, 14, 1);
    R(g, cc, cx + 1, cy - 15, 16, 4); R(g, '#9cc9e8', cx + 3, cy - 14, 12, 3); R(g, '#d8ecf7', cx + 4, cy - 14, 3, 1);
    R(g, cc, cx, cy - 11, 18, 7); R(g, sh(cc, 0.2), cx, cy - 11, 18, 1);
    R(g, '#fde68a', cx + 1, cy - 9, 3, 2); R(g, '#fde68a', cx + 14, cy - 9, 3, 2);
    R(g, '#374151', cx + 6, cy - 8, 6, 2); R(g, '#111827', cx + 1, cy - 3, 3, 3); R(g, '#111827', cx + 14, cy - 3, 3, 3);
  }

  // garagem de 2 colunas (32 px), vão de 22 px centrado
  function garage(P, gx) {
    const g = P.g, sp = P.sp, y = P.y, wall = sp.wall, k = sp.gar, ox = gx + 5, gh = Math.min(20, sp.wallH - 6);
    if (k === 'closed') {
      const gc = pick(['#9ca3af', '#e5e7eb', '#8b6b4a'], hash2(sp.hs, 3, 11));
      R(g, sh(wall, -0.35), ox - 1, y - gh - 1, 24, gh + 1);
      R(g, gc, ox, y - gh, 22, gh);
      for (let r = 3; r < gh; r += 3) R(g, sh(gc, -0.18), ox, y - gh + r, 22, 1);
      R(g, sh(gc, 0.2), ox, y - gh, 22, 1);
    } else if (k === 'open') {
      R(g, sh(wall, -0.35), ox - 1, y - gh - 1, 24, gh + 1);
      R(g, '#2b2f36', ox, y - gh, 22, gh); R(g, '#3a3f47', ox, y - gh, 22, 2); R(g, '#6b7280', ox, y - 2, 22, 2);
      carFront(P, ox + 2, y);
    } else {      // carport: só a cobertura sobre colunas, carro na frente de uma parede
      R(g, sh(wall, -0.08), ox, y - gh, 22, gh - 2);
      R(g, '#9ca3af', ox - 2, y - gh - 3, 26, 3); R(g, '#cbd5e1', ox - 2, y - gh - 3, 26, 1);
      R(g, '#6b7280', ox - 1, y - gh, 2, gh); R(g, '#6b7280', ox + 21, y - gh, 2, gh);
      R(g, '#c7c2bc', ox, y - 3, 22, 3);
      carFront(P, ox + 2, y);
    }
  }

  // muro baixo/alto, grade e portão (entre os tiles [gapA, gapB) em px relativos à casa)
  function fence(P, gaps, gate) {
    const g = P.g, sp = P.sp, x = P.x, y = P.y, pw = P.pw, wall = sp.wall;
    const kind = sp.muro;
    if (!kind) return;
    const mc = pick([sh(wall, -0.06), '#e5e0d5', '#d6cfc2', '#c9b79c'], hash2(sp.hs, 13, 3));
    const seg = (a, b) => {
      if (b - a < 4) return;
      if (kind === 'alv') { R(g, mc, x + a, y - 8, b - a, 8); R(g, sh(mc, 0.14), x + a, y - 9, b - a, 1); R(g, sh(mc, -0.15), x + a, y - 1, b - a, 1); }
      else if (kind === 'low') { R(g, mc, x + a, y - 4, b - a, 4); R(g, sh(mc, 0.14), x + a, y - 5, b - a, 1); }
      else {
        R(g, mc, x + a, y - 4, b - a, 4); R(g, sh(mc, 0.14), x + a, y - 5, b - a, 1);
        R(g, '#374151', x + a, y - 12, b - a, 1);
        for (let bx = a + 1; bx < b; bx += 3) R(g, '#4b5563', x + bx, y - 12, 1, 7);
      }
      const tall = kind === 'alv' ? 10 : kind === 'low' ? 6 : 13;
      R(g, sh(mc, -0.2), x + a, y - tall, 2, tall); R(g, sh(mc, -0.2), x + b - 2, y - tall, 2, tall);
    };
    let cx = 0;
    for (const [ga, gb] of gaps) { seg(cx, ga); cx = gb; }
    seg(cx, pw);
    // portão da frente (entreaberto)
    const [ga, gb] = gate, pc = pick(['#1f2937', '#7a4f2a', sp.accC], hash2(sp.hs, 14, 3));
    if (kind !== 'low') {
      R(g, pc, x + ga + 2, y - 10, gb - ga - 4, 1); R(g, pc, x + ga + 2, y - 2, gb - ga - 4, 1);
      for (let bx = ga + 2; bx < ga + 2 + Math.floor((gb - ga - 4) * 0.6); bx += 2) R(g, pc, x + bx, y - 10, 1, 9);
    }
  }

  // ---------------- Fachada sul de residência ----------------
  function frontHouse(P) {
    const g = P.g, sp = P.sp, x = P.x, y = P.y, pw = P.pw, wh = sp.wallH, wall = sp.wall, def = sp.def;
    const two = sp.floors === 2;
    const dh = Math.min(21, (two ? 28 : wh) - 6);
    R(g, wall, x, y - wh, pw, wh);
    R(g, sh(wall, 0.1), x, y - wh, 1, wh);
    R(g, sh(wall, -0.2), x + pw - 2, y - wh, 2, wh);
    R(g, sh(wall, -0.12), x, y - 3, pw, 3);                            // rodapé
    const fb = 'platibanda';
    if (sp.band === 1) { R(g, sp.accC, x, y - wh + 2, pw, 2); }        // faixa de acento no alto da parede
    if (sp.band === 2) { R(g, sh(wall, -0.1), x, y - wh + 2, pw, 1); R(g, sh(wall, -0.1), x, y - wh + 5, pw, 1); }
    let upperY = 0;
    if (two) {                                                          // laje do pavimento superior (faixa de acento)
      upperY = y - 25;
      R(g, sp.accC, x, upperY, pw, 2); R(g, sh(sp.accC, -0.35), x, upperY + 2, pw, 1);
    }
    // layout por coluna (16 px)
    const dc = sp.dc, gc = sp.gc, w = sp.w;
    const doorX = x + dc * T + 3;
    const covered = new Set();
    if (sp.porch === 'col') for (let c = Math.max(0, dc - 1); c <= Math.min(w - 1, dc + 1); c++) if (c !== gc && c !== gc + 1) covered.add(c);
    if (sp.bay) { covered.add(0); covered.add(1); }
    for (let c = 0; c < w; c++) {
      if (c === dc || (gc >= 0 && (c === gc || c === gc + 1)) || covered.has(c)) continue;
      if (w >= 4 && hash2(sp.hs, c, 17) < 0.12) continue;             // às vezes um pano de parede cego
      win(P, x + c * T + 3, y - dh + 2, sp.win, wall);
    }
    if (gc >= 0) garage(P, x + gc * T);
    // pavimento superior
    if (two) {
      const uy = y - wh + 7;
      for (let c = 0; c < w; c++) {
        const wx = x + c * T + 3;
        if (c === dc && sp.gar === null && hash2(sp.hs, 40, 1) < 0.5) { /* sacada sobre a porta */ }
        win(P, wx, uy, c % 2 ? 'awn' : sp.win === 'awn' ? 'awn' : 'plain', wall);
      }
      // sacada sobre a garagem ou sobre a porta: laje saliente com guarda-corpo
      const bc0 = gc >= 0 ? gc : Math.max(0, dc - 1), bn = Math.min(2, w - bc0);
      const bx = x + bc0 * T, bw = bn * T;
      R(g, '#cbd5e1', bx, y - 25 + 2, bw, 1);
      R(g, sh(wall, -0.2), bx - 1, y - 24, bw + 2, 1);
      R(g, '#374151', bx + 1, y - 31, bw - 2, 1);
      for (let rx = bx + 2; rx < bx + bw - 1; rx += 4) R(g, '#4b5563', rx, y - 31, 1, 6);
    }
    // jardim: canteiro ao longo da fachada (não cobre porta nem garagem)
    if (sp.garden && !(sp.muro === 'alv')) {
      for (let c = 0; c < w; c++) {
        if (c === dc || (gc >= 0 && (c === gc || c === gc + 1))) continue;
        if (c === dc && !covered.has(c)) continue;
        const fx = x + c * T;
        R(g, '#3f7a32', fx + 1, y - 4, 14, 3);
        const fl = FLOWERS[Math.floor(hash2(sp.hs, c, 13) * 5)];
        if (hash2(sp.hs, c, 12) > 0.3) { R(g, fl, fx + 3, y - 5, 1, 1); R(g, fl, fx + 8, y - 5, 1, 1); R(g, fl, fx + 12, y - 5, 1, 1); }
        if (sp.garden === 2 && c % 2 === 0) shrub(P, fx + 8, y - 1, false);
      }
    }
    // porta e varanda/marquise
    door(P, doorX, dh, sp.doorC);
    if (sp.porch === 'col') {
      const cs = [...covered].filter((c) => c !== gc && c !== gc + 1), p0 = x + Math.min(...cs) * T + 1, p1 = x + (Math.max(...cs) + 1) * T - 1;
      if (!sp.bay && p1 - p0 >= 30) {
        R(g, '#d6cfc2', p0 - 1, y - 3, p1 - p0 + 2, 3); R(g, '#bbb3a5', p0 - 1, y - 1, p1 - p0 + 2, 1);
        R(g, sh(sp.roofC, -0.1), p0 - 2, y - dh - 5, p1 - p0 + 4, 4); R(g, sh(sp.roofC, -0.3), p0 - 2, y - dh - 2, p1 - p0 + 4, 1);
        R(g, '#f8fafc', p0, y - dh - 1, 2, dh - 2); R(g, '#f8fafc', p1 - 2, y - dh - 1, 2, dh - 2);
        R(g, '#d6d3d1', p0 + 1, y - dh - 1, 1, dh - 2); R(g, '#d6d3d1', p1 - 1, y - dh - 1, 1, dh - 2);
      }
    } else if (sp.porch === 'marq') {
      R(g, sp.accC, doorX - 3, y - dh - 4, 16, 3); R(g, sh(sp.accC, -0.35), doorX - 3, y - dh - 1, 16, 1);
    }
    if (sp.bay) {                                                       // avanço da frente (esquerda): bloco claro com janelas e frontão
      const bw = 2 * T;
      R(g, sh(wall, 0.07), x, y - wh, bw, wh); R(g, sh(wall, -0.18), x + bw - 2, y - wh, 2, wh);
      R(g, sh(wall, -0.12), x, y - 3, bw, 3);
      win(P, x + 3, y - dh + 2, sp.win, wall); win(P, x + T + 3, y - dh + 2, sp.win, wall);
      R(g, sh(sp.roofC, -0.12), x - 1, y - wh - 1, bw + 2, 3); R(g, sh(sp.roofC, -0.35), x - 1, y - wh + 2, bw + 2, 1);
    }
    // muro / grade na frente, com vão para a porta e a garagem
    if (sp.muro) {
      const gate = [dc * T + 1, dc * T + 15], gaps = [gate];
      if (gc >= 0) gaps.push([gc * T, gc * T + 32]);
      gaps.sort((a, b) => a[0] - b[0]);
      fence(P, gaps, gate);
    }
  }
  // ---------------- Fundos (frente para o NORTE: vemos a parede dos fundos) ----------------
  function backHouse(P) {
    const g = P.g, sp = P.sp, x = P.x, y = P.y, pw = P.pw, wh = sp.wallH, wall = sp.wall, w = sp.w;
    R(g, wall, x, y - wh, pw, wh);
    R(g, sh(wall, 0.08), x, y - wh, 1, wh);
    R(g, sh(wall, -0.2), x + pw - 2, y - wh, 2, wh);
    R(g, sh(wall, -0.12), x, y - 3, pw, 3);
    if (sp.floors === 2) { R(g, sh(wall, -0.16), x, y - 25, pw, 2); }
    // janelas pequenas (basculante) e porta de serviço
    const sc = hash2(sp.hs, 50, 2) < 0.5 ? w - 1 : 0;
    for (let c = 0; c < w; c++) {
      const wx = x + c * T;
      if (c === sc) {                                                   // porta de serviço
        R(g, sh(wall, -0.35), wx + 3, y - 20, 10, 20); R(g, '#7a4f2a', wx + 4, y - 19, 8, 19); R(g, sh('#7a4f2a', -0.25), wx + 4, y - 13, 8, 1);
        R(g, '#a8a29e', wx + 2, y - 1, 12, 2);
      } else if (hash2(sp.hs, c, 53) > 0.2) {
        const lit = P.n && hash2(sp.hs, c + 90, 31) > 0.35, wy = y - wh + (sp.floors === 2 ? 7 : 6);
        R(g, '#f8fafc', wx + 3, wy - 1, 11, 7); R(g, lit ? '#ffd66b' : '#8fbde0', wx + 4, wy, 9, 5); R(g, '#f8fafc', wx + 8, wy, 1, 5);
        if (P.n && P.glow) P.glow.push(wx + 4, wy, 9, 5, lit ? 1 : 0);
        if (sp.floors === 2 && hash2(sp.hs, c, 54) > 0.5) { R(g, '#f8fafc', wx + 3, y - 18, 11, 7); R(g, '#8fbde0', wx + 4, y - 17, 9, 5); }
      }
    }
    // varal com roupas, ar-condicionado e muro de fundos
    if (sp.varal || hash2(sp.hs, 60, 4) < 0.4) {
      const vx0 = x + 4 + (hash2(sp.hs, 61, 4) < 0.5 ? 0 : pw - 40), vw = Math.min(34, pw - 8);
      R(g, '#9ca3af', vx0, y - 22, vw, 1);
      for (let i = 0, cx2 = vx0 + 2; cx2 < vx0 + vw - 4; i++, cx2 += 6) {
        const c = CLOTHES[Math.floor(hash2(sp.hs, i, 16) * 5)], ch = i % 2 ? 7 : 5;
        R(g, c, cx2, y - 21, 4, ch); R(g, sh(c, -0.2), cx2, y - 21 + ch, 4, 1);
      }
    } else if (hash2(sp.hs, 62, 4) < 0.5) {
      const ax = x + 5 + Math.floor(hash2(sp.hs, 63, 4) * (pw - 24));
      R(g, '#e5e7eb', ax, y - 30, 11, 6); R(g, '#9ca3af', ax, y - 25, 11, 1); R(g, '#6b7280', ax + 2, y - 28, 7, 2);
    }
    const mc = sp.muro === 'alv' || !sp.muro ? sh(wall, -0.04) : '#d6cfc2';
    R(g, mc, x, y - 8, pw, 8); R(g, sh(mc, 0.14), x, y - 9, pw, 1); R(g, sh(mc, -0.15), x, y - 1, pw, 1);
    for (let c = 0; c <= pw; c += 24) R(g, sh(mc, -0.2), x + Math.min(c, pw - 2), y - 10, 2, 10);
    // portão de serviço pequeno
    if (sp.gar) { R(g, '#1f2937', x + (sp.gside === 'l' ? 4 : pw - 28), y - 8, 24, 7); R(g, '#374151', x + (sp.gside === 'l' ? 4 : pw - 28), y - 8, 24, 1); }
  }

  // ---------------- Lateral (frente para LESTE/OESTE): parede sul vista de lado + faixa da fachada ----------------
  const FW = 9;
  function sideHouse(P, opts) {
    const g = P.g, sp = P.sp, x = P.x, y = P.y, pw = P.pw, pd = P.pd, wh = sp.wallH, wall = sp.wall, w = sp.w, east = sp.face === 2;
    const x0 = east ? x : x + FW, wwid = pw - FW;
    R(g, wall, x, y - wh, pw, wh);
    R(g, sh(wall, 0.08), x, y - wh, 1, wh);
    R(g, sh(wall, -0.2), x + pw - 2, y - wh, 2, wh);
    R(g, sh(wall, -0.12), x, y - 3, pw, 3);
    if (sp.floors === 2) { R(g, sp.accC, x0, y - 25, wwid, 2); }
    const dh = Math.min(21, (sp.floors === 2 ? 28 : wh) - 6);
    // janelas na parede lateral (uma por coluna livre, sem porta)
    for (let c = 0; c < w; c++) {
      const wx = x0 + c * T + 3;
      if (wx + 11 > x0 + wwid || wx < x0) continue;
      if (c === 0 && hash2(sp.hs, 70, 3) < 0.3) continue;
      win(P, wx, y - dh + 2, sp.win === 'awn' ? 'plain' : sp.win, wall);
      if (sp.floors === 2) win(P, wx, y - wh + 7, 'plain', wall);
    }
    // faixa da fachada voltada para a rua, com a porta no meio da pegada
    const rfb = Math.ceil(sp.d / 2) - 1, fy = y - 16 * rfb - 4;
    const sx = east ? x + pw - FW : x;
    const top = y - pd + 3;
    R(g, east ? sh(wall, -0.18) : sh(wall, 0.05), sx, top + 2, FW, y - top - 2);
    R(g, sh(sp.roofC, -0.15), sx - (east ? 0 : 0), top, FW, 3); R(g, sh(sp.roofC, -0.35), sx, top + 3, FW, 1);
    R(g, east ? sh(wall, -0.3) : sh(wall, -0.2), east ? sx : sx + FW - 1, top + 2, 1, y - top - 2);
    const dh2 = 19, dx = sx + 1;
    R(g, sh(wall, -0.4), dx, fy - dh2 - 1, FW - 2, dh2 + 1);
    R(g, sp.doorC, dx + 1, fy - dh2, FW - 4, dh2); R(g, sh(sp.doorC, -0.25), dx + 1, fy - (dh2 >> 1) - 2, FW - 4, 1);
    R(g, IMPERIAL, east ? dx + 1 : dx + FW - 5, fy - 8, 1, 2);
    R(g, '#a8a29e', dx - 1, fy - 1, FW, 2);
    // pequena janela acima/abaixo da porta e muro na borda da rua
    const wyy = fy + 3 < y - 5 ? fy + 3 : top + 6;
    if (hash2(sp.hs, 71, 3) < 0.6 && fy - dh2 - top > 8) { R(g, '#f8fafc', sx + 2, top + 5, 5, 5); R(g, P.n ? '#ffd66b' : '#8fbde0', sx + 3, top + 6, 3, 3); if (P.n && P.glow) P.glow.push(sx + 3, top + 6, 3, 3, 1); }
    const mc = '#d6cfc2', ex = east ? sx + FW - 2 : sx;
    if (sp.muro) {
      R(g, mc, ex, top + 6, 2, fy - dh2 - top - 6 > 0 ? fy - dh2 - top - 6 : 1);
      R(g, sh(mc, 0.14), ex, top + 5, 2, 1);
      R(g, mc, ex, fy + 2, 2, y - fy - 2);
    }
    R(g, sh(wall, -0.28), sx, y - 1, FW, 1);
  }

  // ---------------- Pintura de uma construção para um canvas ----------------
  function paintBuilding(g, sp, night, glow, front, back, side) {
    cnt = 0;
    const P = { g, sp, x: PADX, y: PADT + sp.pd, pw: sp.pw, pd: sp.pd, n: night, glow };
    const x = P.x, y = P.y, pw = P.pw, pd = P.pd;
    R(g, 'rgba(15,30,15,0.28)', x + 3, y - 1, pw, 4);                  // sombra de contato (luz de cima/esquerda)
    const top = y - pd, rh = pd - sp.wallH;
    if (sp.face === 2 || sp.face === 3) {
      // telhado recuado da faixa da fachada
      const rx = sp.face === 2 ? x : x + FW, rw = pw - FW;
      roof(P, rx, top, rw, rh + 1);
      if (sp.tank && rh >= 16) tank(P, rx + 9 + Math.floor(hash2(sp.hs, 15, 2) * Math.max(1, rw - 22)), top + 6);
      side(P);
    } else {
      roof(P, x, top, pw, rh + 1);
      if (sp.tank && rh >= 16) tank(P, x + 9 + Math.floor(hash2(sp.hs, 15, 2) * Math.max(1, pw - 22)), top + 6);
      (sp.face === 1 ? back : front)(P);
    }
    R(g, 'rgba(0,0,0,0.22)', x, y - sp.wallH, pw, 2);                  // sombra do beiral sobre a parede
    if (cnt > B.stats.maxRects) B.stats.maxRects = cnt;
    B.stats.lastRects = cnt;
  }

  // ---------------- Cache de sprites (canvas fora da tela) ----------------
  const CACHE = new Map(), MAXSPR = 900;
  function spriteFor(o, night) {
    const slot = night ? '_sn' : '_sd';
    const hit = o[slot];
    if (hit && hit.alive) return hit;
    const sp = o.sp, key = sp.key + (night ? 'n' : 'd');
    let e = CACHE.get(key);
    if (!e || !e.alive) {
      const cv = document.createElement('canvas');
      cv.width = sp.pw + PADX * 2; cv.height = sp.pd + PADT + PADB;
      const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      const glow = [];
      sp.fam_paint(g, sp, night, glow);
      for (let i = 0; i < glow.length; i += 5) { glow[i] -= PADX; glow[i + 1] -= PADT + sp.pd; }   // relativo a (o.x, o.y)
      e = { cv, glow, alive: true, ox: PADX, oy: PADT + sp.pd };
      CACHE.set(key, e); B.stats.built++;
      if (CACHE.size > MAXSPR) {                                        // descarta o mais antigo
        const k0 = CACHE.keys().next().value, old = CACHE.get(k0);
        old.alive = false; old.cv.width = old.cv.height = 0; CACHE.delete(k0);
      }
      B.stats.sprites = CACHE.size;
    }
    o[slot] = e;
    return e;
  }
  B.spriteFor = spriteFor;
  B.clearCache = () => { for (const e of CACHE.values()) { e.alive = false; e.cv.width = e.cv.height = 0; } CACHE.clear(); };

  // ---------------- Registro de kinds ----------------
  // paint(g, sp, night, glow) é fornecido por cada família
  function defKind(name, fam, m, def, paint, extra = {}) {
    WORLD_KINDS[name] = {
      fam, model: m, def,
      init(o) {
        const sp = makeSpec(o, fam, m, def);
        sp.fam_paint = paint;
        o.sp = sp; o.pw = sp.pw; o.pd = sp.pd; o.x = o.tx * T; o.y = (o.ty + 1) * T;
        o.fp = [o.tx, o.ty - sp.d + 1, sp.w, sp.d];                      // pegada em tiles: x0, y0, w, d
        const e = B.entryOf(o);
        o.doorTx = e[0]; o.doorTy = e[1];
        o.sortYFixed = o.y;
      },
      box: extra.box || ((o) => [o.x, o.y - o.pd + 8, o.pw, o.pd - 8]),
      draw(g, o, env) { const e = spriteFor(o, !!env.night); g.drawImage(e.cv, o.x - PADX, o.y - e.oy); },
      lights: () => NOL,
      glow(o, env) { return env.night ? spriteFor(o, true).glow : NOL; },
      provisional: !!extra.provisional,
    };
  }
  B.defKind = defKind;

  // tile imediatamente FORA da porta (calçada): o motor usa para a rota e a interação
  B.entryOf = (o) => {
    const sp = o.sp, tx = o.tx, ty = o.ty, w = sp.w, d = sp.d, rfb = Math.ceil(d / 2) - 1;
    if (sp.face === 1) return [tx + (w >> 1), ty - d];
    if (sp.face === 2) return [tx + w, ty - rfb];
    if (sp.face === 3) return [tx - 1, ty - rfb];
    return [tx + (sp.dc || (w >> 1)), ty + 1];
  };

  B.R = R; B.sh = sh; B.pick = pick; B.clamp = clamp; B.win = win; B.roof = roof; B.tank = tank; B.makeSpec = makeSpec;
  B.paintBuilding = paintBuilding; B.faceOf = faceOf; B.PADX = PADX; B.PADT = PADT; B.FRANCE = FRANCE; B.IMPERIAL = IMPERIAL;
  B.shrub = shrub; B.door = door; B.sideHouse = sideHouse; B.backHouse = backHouse; B.carFront = carFront; B.FW = FW; B.NOL = NOL;
  B.resetCount = () => { cnt = 0; }; B.getCount = () => cnt;

  // ---------------- Escolha determinística de modelo e paleta, sem vizinhos iguais ----------------
  // B.FAM[tipo] = lista de modelos {k, w:[min,max], d:[min,max], roofs?, names?}; tipo 0 residência, 1 comércio, 2 galpão, 3 decoração.
  B.FAM = [HM.map((def, i) => ({ k: 'house_r' + i, w: def.w, d: def.d, roofs: def.roofs, sz: def.sz })), [], [], []];
  const fits = (m, w, d) => w >= m.w[0] && w <= m.w[1] && d >= m.d[0] && d <= m.d[1];
  // lista: [{ tx, ty, w, d, type, face, seed }] (tx,ty = canto inferior esquerdo). Devolve, na mesma ordem, [{ k, props }]
  // props = { w, d, face, seed, pal, wi, acc, rk, rv, nm }: passe direto a addObj(k, tx, ty, props).
  // Vizinho = pegada a até VIZ tiles. Prioridade: (1) modelo diferente dos vizinhos próximos (<= 5) e assinatura
  // (modelo + paleta + tom + telhado + nome) única em 9 tiles; (2) só a assinatura única; (3) menor repetição possível.
  B.assign = (list, opts = {}) => {
    const VIZ = opts.viz || 9, NEAR = opts.near || 5, CELL = 8;
    const order = list.map((_, i) => i).sort((a, b) => (list[a].ty - list[b].ty) || (list[a].tx - list[b].tx) || ((list[a].seed | 0) - (list[b].seed | 0)));
    const grid = new Map(), out = new Array(list.length);
    const cellKey = (cx, cy) => cx * 65536 + cy;
    for (const idx of order) {
      const b = list[idx], type = clamp(b.type | 0, 0, 3), w = clamp(b.w | 0 || 3, 2, 5), d = clamp(b.d | 0 || 3, 2, 4);
      const seed = (b.seed !== undefined ? b.seed : Math.floor(hash2(b.tx, b.ty, 99) * 1e9)) >>> 0;
      let fam = B.FAM[type].filter((m) => fits(m, w, d));
      if (!fam.length) fam = B.FAM[type].length ? B.FAM[type] : B.FAM[0];
      const cx0 = Math.floor((b.tx - VIZ) / CELL), cx1 = Math.floor((b.tx + w + VIZ) / CELL), cy0 = Math.floor((b.ty - VIZ) / CELL), cy1 = Math.floor((b.ty + VIZ) / CELL);
      const nb = [];
      for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const L = grid.get(cellKey(cx, cy)); if (!L) continue;
        for (const q of L) { const dx = Math.max(q.tx - (b.tx + w - 1), b.tx - (q.tx + q.w - 1), 0), dy = Math.max((q.ty - q.d + 1) - b.ty, (b.ty - b.d + 1) - q.ty, 0); const dist = Math.max(dx, dy); if (dist <= VIZ) nb.push([q, dist]); }
      }
      let best = null, bestPen = 1e9;
      for (let t = 0; t < 60 && bestPen > 0; t++) {
        const hv = (n) => hash2(seed, n + t * 13, 6262);
        const m = fam[Math.floor(hv(1) * fam.length)];
        const def = type === 0 ? HM[+m.k.slice(7)] : m;
        const roofs = (def.roofs && def.roofs.length) ? def.roofs : null;
        const c = { k: m.k, pal: Math.floor(hv(2) * 3), wi: Math.floor(hv(3) * 3), acc: Math.floor(hv(4) * 3), rk: roofs ? roofs[Math.floor(hv(5) * roofs.length)] : 'laje', rv: Math.floor(hv(6) * 3), nm: Math.floor(hv(7) * 1000) };
        c.sig = type === 1 || type === 2 ? m.k + '|' + (c.nm % (B.NAMES ? B.NAMES.length : 1)) + '|' + c.pal : m.k + '|' + c.pal + c.wi + '|' + c.rk + '|' + (type === 3 ? c.wi : 0);
        let pen = 0;
        for (const [q, dist] of nb) {
          if (q.sig === c.sig) pen += 100 - dist;
          else if (q.k === c.k && dist <= NEAR) pen += 3 + (NEAR - dist);
          else if (q.k === c.k) pen += 1;
          else if (q.pal === c.pal && q.wi === c.wi && q.rk === c.rk && dist <= 3) pen += 1;
        }
        if (pen < bestPen) { bestPen = pen; best = c; }
      }
      const rec = { tx: b.tx, ty: b.ty, w, d, k: best.k, sig: best.sig, pal: best.pal, wi: best.wi, rk: best.rk };
      const key = cellKey(Math.floor(b.tx / CELL), Math.floor(b.ty / CELL));
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(rec);
      out[idx] = { k: best.k, props: { w, d, face: faceOf(b.face), seed, pal: best.pal, wi: best.wi, acc: best.acc, rk: best.rk, rv: best.rv, nm: best.nm }, sig: best.sig };
    }
    return out;
  };
  // Conta pares de vizinhos (pegadas a <= r tiles) com a mesma assinatura visual; deve ser 0 em amostras normais
  B.verify = (list, res, r = 9) => {
    let bad = 0, pairs = 0;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const dx = Math.max(a.tx - (b.tx + b.w - 1), b.tx - (a.tx + a.w - 1), 0), dy = Math.max((a.ty - a.d + 1) - b.ty, (b.ty - b.d + 1) - a.ty, 0);
      if (Math.max(dx, dy) > r) continue;
      pairs++; if (res[i].sig === res[j].sig) bad++;
    }
    return { bad, pairs };
  };

  // 12 residências: house_r0 .. house_r11
  HM.forEach((def, i) => defKind('house_r' + i, 'house', i, def, (g, sp, night, glow) => paintBuilding(g, sp, night, glow, frontHouse, backHouse, sideHouse)));

  return B;
})();
