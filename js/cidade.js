'use strict';
// RECOMEÇO (Ciclo 5): cada lugar escolhido na tela de fotos (SPOTS em game.js) é uma cena fechada (SCENES, abaixo).
// Igreja Matriz, montada a partir das fotos (Recursos/Igreja Católica 2.jpg e a foto da rua, de frente para a igreja):
//   a igreja no alto de um gramado em declive de bordas curvas, piso claro de blocos, a fonte seca redonda de jatos
//   (borda azul, luzes coloridas à noite), São José na coluna, palmeiras imperiais e os postes vermelhos de dois globos.
//   Fotos e projeto da revitalização (Praça Ricardo Bravi).
// A quadra é cercada por rua com calçadas dos dois lados; o limite da cena é a calçada de fora (borda do mapa, a câmera
// para ali). Substitui js/world-map.js + js/world-data.js (que continuam no projeto, fora do index.html).

// Cenas (uma por ponto turístico liberado na tela de fotos). World.setScene(id) troca de cena e ajusta WORLD_MW/MH.
const SCENES = {
  matriz: { w: 34, h: 27, build: buildMatriz },
  ikeda: { w: 44, h: 34, build: buildIkeda },
  memorial: { w: 40, h: 37, build: buildMemorial },
  tenrikyo: { w: 38, h: 28, build: buildTenrikyo },
  budista: { w: 38, h: 28, build: buildBudista },
};
let CUR_SCENE = 'matriz';
let WORLD_MW = SCENES.matriz.w;
let WORLD_MH = SCENES.matriz.h;
const WORLD_SCALE_M = 10;   // só para a distância da seta de destino
const WORLD_SPOTS = {};
let PRACA_MATRIZ = null;   // forma do chão da praça (lida pelo desenho em world-art-praca.js)
let IKEDA = null;          // forma do lago do Parque Ikeda (lida por world-art-ikeda.js)
let MEMORIAL = null;       // geometria do Memorial da Imigração Japonesa (lida por world-art-memorial.js)
let BUDISTA = null;        // geometria do Templo Budista Shoshinji (lida por world-art-budista.js)
let TENRIKYO = null;       // geometria da Igreja Tenrikyo Três Barras (lida por world-art-tenrikyo.js)

function buildAssaiMap(m) { SCENES[CUR_SCENE].build(m); }

function buildMatriz(m) {
  const T = WT, W = WORLD_MW, H = WORLD_MH;
  // calçada de fora (borda), rua de 3 tiles, calçada de dentro, quadra
  m.fill(T.SIDEWALK);
  m.rect(1, 1, W - 2, H - 2, T.ROAD);
  m.rect(4, 4, W - 5, H - 5, T.SIDEWALK);
  const bx0 = 5, by0 = 5, bx1 = W - 6, by1 = H - 6;
  m.rect(bx0, by0, bx1, by1, T.PLAZA);

  // a igreja no alto do gramado, centrada na quadra (largura par), fachada para o sul
  const cx = (bx0 + bx1 + 1) / 2;   // 17: divisa entre dois tiles
  const foot = 14;                  // pé da escadaria da igreja
  m.obj('matriz', cx, foot, { id: 'matriz' });

  // chão da praça revitalizada num desenho só (world-art-praca.js): gramado em declive com bordas curvas, piso claro
  // de blocos, caminho largo até a escadaria e uma ilha de grama no canto de baixo à direita
  const X = (t) => t * TILE;
  PRACA_MATRIZ = { cx: X(cx), stairY: X(foot + 1) - 4, pathHalf: 46, lawnY: X(foot + 1) + 14, island: [X(bx1 + 1) - 20, X(by1 + 1) - 2, 70, 26] };
  m.decal(bx0, by0, bx1, by1, 'praca_matriz');

  // a fonte seca redonda no piso, à esquerda do caminho, e São José na coluna, à direita (como no projeto)
  m.obj('fonte_seca', 0, 0, { x: X(cx) - 116, y: X(by1) - 18 });
  m.obj('sao_jose', bx1 - 6, 18);
  // palmeiras imperiais: um grupo à esquerda da igreja (fotos) e duas no alto à direita
  for (const [x, y, h] of [[bx0 + 2, 10, 74], [bx0 + 4, 12, 62], [bx0 + 1, 14, 56], [bx1 - 2, 11, 70], [bx1 - 1, 13, 60]]) m.obj('palmeira', x, y, { h });
  // postes vermelhos de dois globos ao longo da calçada da quadra
  for (const [x, y] of [[cx - 4, by1 + 1], [cx + 3, by1 + 1], [bx0 - 1, 9], [bx1 + 1, 9], [bx0 - 1, 16], [bx1 + 1, 16], [9, by0 - 1], [W - 10, by0 - 1]]) m.obj('poste_vermelho', x, y);

  m.zone('matriz', 'Igreja Matriz', 0, 0, W - 1, H - 1, { short: 'IGREJA MATRIZ' });

  WORLD_SPOTS.praca = [cx, by1 - 2];
  WORLD_SPOTS.start = [cx, by1 - 1];   // no pé da rampa, olhando a igreja
  addMinigame(m, 1);
  addPlaceExtras(m, 'matriz', null, [cx - 4, foot + 2]);   // placa ao pé da escadaria, à esquerda do caminho
  m.obj('totem', cx + 6, by1 - 1, { id: 'totem' });   // totem do ranking: à direita, longe dos postes e da fonte
}

// Parque Ikeda (fotos em Recursos/): o lago no meio com o grande torii vermelho dentro d'água e os chafarizes, a passarela
// atravessando o lago, a pista vermelha em volta da margem de pedras e a entrada reta vinda do sul com os portais vermelhos
// de dois globos; ipês-brancos floridos na grama e uma fileira de árvores no fundo. A borda do mapa é o limite.
function buildIkeda(m) {
  const T = WT, W = WORLD_MW, H = WORLD_MH;
  const cx = (W / 2) * TILE;   // 352
  IKEDA = { cx, cy: 216, rx: 250, ry: 104, path0: 18, path1: 40, entryHalf: 16, bridge: null };
  // passarela na linha y 164..190, de margem a margem, emendando na pista
  const by0 = 164, by1 = 190, my = (by0 + by1) / 2;
  let bx0 = cx, bx1 = cx;
  while (ikedaDist(bx0, my) < IKEDA.path0 + 4) bx0--;   // vai até a pista dos dois lados
  while (ikedaDist(bx1, my) < IKEDA.path0 + 4) bx1++;
  IKEDA.bridge = { bx0, bx1, by0, by1 };
  // tiles: água (não se anda), passarela, pista e grama, pelo centro de cada tile
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const px = tx * TILE + 8, py = ty * TILE + 8, dd = ikedaDist(px, py);
    const onBridge = py > by0 && py < by1 && px > bx0 && px < bx1;
    let t = T.GRASS;
    // água e pedras da margem: não se anda. Além do centro do tile, qualquer canto dentro d'água bloqueia (senão os
    // cantos da margem em degrau ficavam pisáveis)
    const wet = dd < 9 || [[-8, -8], [7, -8], [-8, 7], [7, 7]].some(([ox, oy]) => ikedaDist(px + ox, py + oy) < 0);
    if (wet && !onBridge) t = T.WATER;
    else if (onBridge || (dd > IKEDA.path0 && dd < IKEDA.path1) || (Math.abs(px - cx) < IKEDA.entryHalf && py > IKEDA.cy && dd > IKEDA.path0)) t = T.PLAZA;
    m.set(tx, ty, t);
  }
  m.decal(0, 0, W - 1, H - 1, 'parque_ikeda');

  // o grande torii no lago, abaixo da passarela, alinhado com a entrada
  m.obj('torii_lago', 0, 0, { x: cx, y: 262 });
  // portais vermelhos sobre a entrada
  for (const ty of [26, 30]) m.obj('torii_caminho', 0, 0, { x: cx, y: ty * TILE, half: 24 });
  // ipês-brancos na grama dos dois lados da entrada e nas laterais do lago
  const ipes = [[6, 24], [10, 27], [14, 24], [16, 31], [28, 24], [33, 27], [37, 24], [30, 31], [12, 29], [35, 29]];
  for (const [x, y] of ipes) if (m.get(x, y) === T.GRASS) m.obj('ipe_branco', x, y);
  // mata em volta do parque: uma faixa de borda (fundo, laterais e cantos de baixo) vira FOREST, que não se atravessa —
  // é a barreira invisível — e recebe árvores densas, com posição e tamanho sorteados para não formar fileira certinha.
  // Só vira mata o tile de grama sem pista/água a 1 tile, então a borda nunca encosta no caminho.
  const ipeSet = new Set(ipes.map(([x, y]) => x + ',' + y));
  const near = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = m.get(x + dx, y + dy); if (t !== undefined && t !== T.GRASS && t !== T.FOREST && t !== T.CLIFF) return true; } return false; };
  const zone = (x, y) => y <= 3 + (hash2(x, 0, 61) > 0.5 ? 1 : 0) || x <= 1 + (hash2(0, y, 62) > 0.6 ? 1 : 0) || x >= W - 2 - (hash2(1, y, 63) > 0.6 ? 1 : 0) || (y >= H - 3 && Math.abs(x + 0.5 - W / 2) > 9 + hash2(x, 1, 64) * 3);
  const mata = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (zone(x, y) && m.get(x, y) === T.GRASS && !near(x, y) && !ipeSet.has(x + ',' + y)) mata.push([x, y]);
  for (const [x, y] of mata) for (let k = 0; k < 2; k++) {
    const h = hash2(x * 3 + k, y * 5, 71);
    if (k === 1 && h < 0.45) continue;   // um pouco mais de uma árvore por tile, em média
    m.obj('tree', x, y, { x: x * TILE + 3 + Math.floor(hash2(x, y + k, 72) * 11), y: y * TILE + 4 + Math.floor(hash2(x + k, y, 73) * 11), type: 'green', dense: true });
  }
  for (const [x, y] of mata) m.set(x, y, T.CLIFF);   // barreira: CLIFF bloqueia sem desenhar nada (FOREST pinta copas soltas); depois das árvores, que não nascem em tile sólido
  // algumas árvores soltas no gramado, longe da pista e espaçadas (não prendem: dá para contornar)
  const used = ipes.map(([x, y]) => [x, y]);
  const free = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const t = m.get(x + dx, y + dy); if (t !== undefined && t !== T.GRASS) return false; } return true; };
  for (let i = 0; i < 60; i++) {
    const x = 4 + Math.floor(hash2(i, 1, 77) * (W - 8)), y = 6 + Math.floor(hash2(i, 2, 77) * (H - 10));
    if (m.get(x, y) !== T.GRASS || !free(x, y, 2) || !used.every(([ux, uy]) => Math.abs(ux - x) >= 3 || Math.abs(uy - y) >= 3)) continue;
    used.push([x, y]); m.obj('tree', x, y, { type: 'green' });
  }

  m.zone('ikeda', 'Parque Ikeda', 0, 0, W - 1, H - 1, { short: 'PARQUE IKEDA' });
  WORLD_SPOTS.praca = [W / 2, 27];
  WORLD_SPOTS.start = [W / 2, 32];   // na entrada, olhando o lago
  addMinigame(m, 2);
  addMinigame(m, null, 'tanabata');
  addPlaceExtras(m, 'ikeda');
}

// Memorial da Imigração Japonesa — "Castelo Japonês" (fotos de referência enviadas; assets/fotos/memorial.jpg), visto de
// frente, do sul, como na foto aérea: o castelo branco no alto do morro, sobre a base de pedra e o terraço de muretas
// cinza; a escadaria cinza em dois lances com corrimãos vermelhos à esquerda; o jardim de pedras, areia em zigue-zague,
// cicas, agaves e a lanterna de pedra no barranco do meio; a rampa clara de corrimão vermelho à direita, subindo até o
// lado do castelo; embaixo, o torii vermelho no pé da escada, o portão vermelho, as quatro bandeiras, a cerca de bambu e
// a rua. O mastro de refletores, as duas torres de antena atrás e árvores em volta.
// Desenho em world-art-memorial.js.
function buildMemorial(m) {
  const T = WT, W = WORLD_MW, H = WORLD_MH, cx = (W / 2) * TILE;   // 320
  MEMORIAL = {
    cx, baseY: 208,
    castle: [cx - 96, 40, 192, 168],
    terrace: [cx - 100, 208, 200, 24],
    upper: [cx - 40, 232, 32, 64], landing: [cx - 88, 296, 80, 24], lower: [cx - 88, 320, 32, 88],
    block: [cx - 88, 232, 48, 64],                       // bloco de concreto cinza ao lado do lance de cima
    garden: [cx - 8, 232, 112, 176],
    ramp: [cx + 104, 184, 32, 224],                       // sobe só até o nível da porta e entra atrás do castelo (some por trás dele)
    plaza: [cx - 94, 408, 334 + 80, 56],
    flags: [cx + 152, 408, 88, 56],
    back: [cx + 84, 184, 24, 24],                          // passeio atrás do castelo, onde a rampa chega na porta dos fundos
    fenceY: 464, gate: [cx - 96, cx - 40], walkY: 480, streetY: 496,
  };
  { const O = 48, M0 = MEMORIAL, sh = (r) => { r[1] += O; };   // folga no alto para o castelo (25 m) caber inteiro na tela
    for (const k of ['castle', 'terrace', 'upper', 'landing', 'lower', 'block', 'garden', 'plaza', 'flags', 'back']) sh(M0[k]); M0.ramp[1] += O; M0.baseY += O; M0.fenceY += O; M0.walkY += O; M0.streetY += O; }
  const M = MEMORIAL, oy = 48, inR = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const px = tx * TILE + 8, py = ty * TILE + 8;
    let t = T.GRASS;
    if (py >= M.streetY) t = T.ROAD;
    else if (py >= M.walkY) t = T.SIDEWALK;
    else if (py >= M.fenceY) t = (px >= M.gate[0] && px < M.gate[1]) ? T.PLAZA : (px >= M.gate[1] ? T.CLIFF : T.GRASS);
    else if (inR(px, py, M.castle) || inR(px, py, M.garden) || inR(px, py, M.block)) t = T.CLIFF;
    else if (inR(px, py, M.upper) || inR(px, py, M.lower)) t = T.STAIRS;
    else if (inR(px, py, M.terrace) || inR(px, py, M.landing) || inR(px, py, M.ramp) || inR(px, py, M.back) || inR(px, py, M.plaza)) t = T.PLAZA;
    m.set(tx, ty, t);
  }
  m.decal(0, 0, W - 1, M.walkY / TILE - 1, 'memorial_chao');
  m.obj('castelo_memorial', 0, 0, { x: cx, y: M.baseY });
  m.obj('antena', 0, 0, { x: cx - 150, y: 150 + oy, h: 190, red: 1 });
  m.obj('antena', 0, 0, { x: cx + 200, y: 100 + oy, h: 160 });
  m.obj('mastro_luz', 0, 0, { x: cx - 108, y: 300 + oy });
  m.obj('torii_memorial', 0, 0, { x: cx - 72, y: 424 + oy });
  m.obj('lanterna_pedra', 0, 0, { x: cx + 6, y: 276 + oy });
  for (const [x, y, k] of [[cx + 30, 262, 'cica'], [cx + 70, 300, 'agave'], [cx + 20, 330, 'agave'], [cx + 84, 360, 'cica'], [cx + 50, 392, 'agave'], [cx + 90, 252, 'agave']]) m.obj(k, 0, 0, { x, y: y + oy });
  m.obj('bandeiras', 0, 0, { x: cx + 160, y: 452 + oy });
  m.obj('grade_vermelha', 0, 0, { x: M.lower[0] - 4, y0: M.lower[1] + M.lower[3], y: M.fenceY + 8 });   // continua a mureta da escada até a rua
  m.obj('cerca_bambu', 0, 0, { x: M.gate[1], y: M.fenceY + 8, w: W * TILE - M.gate[1] });
  // barreiras invisíveis onde o desenho mostra mureta ou corrimão: lado esquerdo do patamar e da escada de baixo, a faixa
  // entre a escada de baixo e o jardim, as muretas das pontas do terraço, o corrimão da direita da rampa e o de cima do
  // passeio dos fundos
  { const [lx, ly, lw, lh] = M.lower, [ax, ay] = M.landing, [tx, ty, tw] = M.terrace, [rx, ry, rw, rh] = M.ramp, [bx, by] = M.back;
    // (a faixa entre a escada de baixo e o jardim era barreira, mas o desenho mostra piso de concreto: ficou andável)
    for (const [x, y, w, h] of [[lx - 6, ay, 6, ly + lh - ay],
      [tx - 4, ty - 6, 4, 30], [tx + tw, ty - 6, 4, 30], [rx + rw, by, 3, ry + rh - by], [bx + 6, by, rx + rw - bx - 6, 3]]) m.obj('barreira', 0, 0, { x, y, w, h }); }
  // árvores: atrás do castelo, à direita do morro (foto aérea) e no alto à esquerda
  for (const [x, y, dn] of [[1, 1, 1], [3, 0, 1], [5, 1, 1], [8, 0, 1], [27, 0, 1], [30, 1, 1], [33, 0, 1], [36, 1, 1], [38, 0, 1], [2, 3, 1], [6, 3, 1], [10, 2, 1], [29, 3, 1], [32, 2, 1], [37, 3, 1],
    [34, 5, 0], [37, 8, 0], [35, 12, 0], [38, 15, 0], [36, 19, 0], [38, 23, 0], [1, 6, 0], [3, 10, 0], [1, 15, 0], [4, 14, 0], [2, 19, 0]]) if (m.get(x, y + (dn ? 0 : 3)) === T.GRASS) m.obj('tree', x, y + (dn ? 0 : 3), { type: 'green', dense: !!dn });
  m.zone('memorial', 'Memorial da Imigração Japonesa', 0, 0, W - 1, H - 1, { short: 'MEMORIAL' });
  WORLD_SPOTS.praca = [W / 2 - 4, 30];
  WORLD_SPOTS.start = [W / 2 - 4, 33];   // no portão vermelho, olhando o torii e o castelo
  addMinigame(m, 3);
  addPlaceExtras(m, 'memorial');
}

// Igreja Tenrikyo Três Barras (fotos enviadas: frente, laterais, pórtico, jardim; assets/fotos/tenrikyo.jpg), vista de frente,
// do sul: o templo de paredes creme, cobertura de concreto cinza e telhados de barro, com a escadaria vermelha; as duas
// lanternas de pedra e as cicas na escada, o cascalho claro na frente e canteiros de arbustos; a casa de telha, palmeiras e o
// ipê-rosa com cicas à esquerda; o torii de pedra no gramado à direita; o gramado da frente com o caminho de cascalho até a
// estrada embaixo e a mata no fundo (barreira). Desenho em world-art-tenrikyo.js.
function buildTenrikyo(m) {
  const T = WT, W = WORLD_MW, H = WORLD_MH, cx = (W / 2) * TILE;   // 304
  TENRIKYO = {
    cx, footY: 292,
    grav: [cx - 132, 286, 264, 40],       // cascalho claro na frente da escada
    drive: [cx - 32, 326, 64, 90],        // caminho de cascalho descendo até a estrada
    beds: [[cx - 136, 296, 50, 14], [cx + 86, 296, 50, 14]],   // canteiros de arbustos na frente das paredes
    roadY: 416,
  };
  const K = TENRIKYO, inR = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const px = tx * TILE + 8, py = ty * TILE + 8;
    let t = T.GRASS;
    if (py >= K.roadY) t = T.ROAD;
    else if (inR(px, py, K.grav) || inR(px, py, K.drive)) t = T.PLAZA;
    m.set(tx, ty, t);
  }
  m.decal(0, 0, W - 1, K.roadY / TILE - 1, 'tenrikyo_chao');
  m.obj('igreja_tenrikyo', 0, 0, { x: cx, y: K.footY });
  // duas lanternas de pedra altas e cicas dos lados da escada
  for (const s of [-1, 1]) { m.obj('toro', 0, 0, { x: cx + s * 60, y: 306 }); m.obj('cica', 0, 0, { x: cx + s * 76, y: 304 }); }
  // arbustos redondos nos canteiros da frente das paredes
  for (const dx of [-128, -112, -96, 96, 112, 128]) m.obj('bush', 0, 0, { x: cx + dx, y: 308 + (Math.abs(dx) === 112 ? 2 : 0) });
  // casa de telha ao lado, palmeiras, pedra grande e o ipê-rosa com cicas
  m.obj('casa_tenrikyo', 0, 0, { x: 30, y: 236, w: 110 });
  m.obj('palm', 0, 0, { x: cx - 152, y: 252 }); m.obj('palm', 0, 0, { x: 150, y: 214 });
  m.obj('pedra_grande', 0, 0, { x: cx - 60, y: 352 });
  m.obj('ipe_rosa', 0, 0, { x: 56, y: 300 });
  for (const [x, y] of [[34, 304], [80, 306], [44, 316]]) m.obj('cica', 0, 0, { x, y });
  // torii de pedra no gramado à direita (foto do jardim) e as árvores de copa larga em volta
  m.obj('torii_pedra', 0, 0, { x: 528, y: 236 });
  for (let x = 0; x < W; x += 1) for (const y of [0, 2, 3]) if (hash2(x, y, 81) > 0.25)
    m.obj('tree', x, y, { x: x * TILE + 2 + Math.floor(hash2(x, y, 82) * 12), y: y * TILE + 10 + Math.floor(hash2(x, y, 83) * 10), type: 'green', dense: true });
  for (const [x, y] of [[2, 7], [5, 9], [1, 11], [9, 6], [33, 7], [36, 9], [31, 10], [35, 18], [36, 21], [27, 6]]) m.obj('tree', x, y, { type: 'green' });
  for (const [x, y] of [[29, 13], [24, 9], [12, 8], [14, 22], [24, 23], [7, 23], [31, 22]]) m.obj('bush', x, y);
  for (const [x, y] of [[4, 24], [34, 24]]) m.obj('tree', x, y, { type: 'green' });
  // barreira invisível: só a mata do fundo (CLIFF bloqueia sem desenhar; depois das árvores, que não nascem em tile sólido).
  // Nas laterais quem segura é a borda do mapa.
  for (let ty = 0; ty <= 3; ty++) for (let tx = 0; tx < W; tx++) m.set(tx, ty, T.CLIFF);
  m.zone('tenrikyo', 'Igreja Tenrikyo Três Barras', 0, 0, W - 1, H - 1, { short: 'TENRIKYO' });
  WORLD_SPOTS.praca = [W / 2, 20];
  WORLD_SPOTS.start = [W / 2, 23];   // no caminho de cascalho, olhando o templo
  addMinigame(m, null, 'lanternas');   // jogo da memória das lanternas de pedra (js/minigame-lanternas.js)
  addPlaceExtras(m, 'tenrikyo');
}

// Templo Budista Shoshinji (Rua Petrópolis 224; fotos enviadas da rua, do portão, do alpendre, do campanário e do jardim),
// vista de frente, do sul: a estrada embaixo, a calçada vermelha, o muro (pedras azul-marinho com rejunte branco, faixa
// listrada, alambrado), o portão vermelho entre os pilares de lanterna-globo e a escadaria vermelha; dentro, o templo de
// madeira creme com os dois frontões e o alpendre do letreiro, o campanário com o sino no terraço de pedra à esquerda
// (tocável), a estátua no caminho de terra vermelha, o pinheiro japonês, o pavilhão de madeira atrás do portãozinho à
// direita e as casas vizinhas. Fundo com árvores (barreira). Desenho em world-art-budista.js.
function buildBudista(m) {
  const T = WT, W = WORLD_MW, H = WORLD_MH, cx = (W / 2) * TILE;   // 304
  BUDISTA = {
    cx, footY: 256,
    paths: [[cx - 14, 256, 28, 80], [cx + 14, 300, 70, 14], [76, 304, 228 - 76, 10]],   // terra vermelha: portão→templo, →estátua, →campanário
    wallY: 360,                            // pé do muro (linha da calçada)
    wallEnd: 530,                          // o muro termina no sobrado da direita
    smallGate: 486,                        // centro do portãozinho
    gate: 20,                              // meia largura do vão do portão
    walk: [0, 360, W * TILE, 40],          // calçada vermelha
    roadY: 400,
  };
  const K = BUDISTA, inR = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const px = tx * TILE + 8, py = ty * TILE + 8;
    let t = T.GRASS;
    if (py >= K.roadY) t = T.ROAD;
    else if (inR(px, py, K.walk) || K.paths.some((r) => inR(px, py, r)) || (Math.abs(px - cx) < K.gate && py >= 330)) t = T.PLAZA;
    m.set(tx, ty, t);
  }
  m.decal(0, 0, W - 1, K.roadY / TILE - 1, 'budista_chao');
  // cada objeto no seu próprio tile (dois no mesmo tile, o segundo não nasce)
  const put = (k, x, y, extra) => m.obj(k, x >> 4, Math.max(0, (y >> 4) - 1), Object.assign({ x, y }, extra));
  put('templo_shoshinji', cx, K.footY);
  put('muro_shoshinji', cx, K.wallY);
  put('shoro', 100, 304, { id: 'sino' });                 // campanário: E toca o sino
  put('estatua', cx + 96, 318);
  put('pinheiro', cx - 66, 292);
  put('cobertura', 486, 340);                              // cobertura logo atrás do portãozinho
  put('sobrado', 530, 360, { w: 78 });                      // sobrado na beira da calçada, fecha o muro
  put('arvore_flor', cx + 52, 286);
  // casas vizinhas: a de dois andares à direita e a de telha à esquerda, atrás do campanário
  put('sobrado', 0, 252, { w: 62, plain: true });   // sobrado branco atrás do campanário
  // arbustos amarelo-esverdeados, arbustos comuns e cicas
  for (const [x, y, r] of [[cx - 32, 300, 9], [cx + 36, 330, 8], [cx - 110, 300, 10], [cx + 140, 300, 8], [cx - 40, 336, 7], [cx + 64, 340, 7]]) put('arbusto_dourado', x, y, { r });
  for (const [x, y] of [[160, 314], [cx + 124, 334]]) put('bush', x, y);
  for (const [x, y] of [[44, 316], [150, 280], [cx + 70, 312], [cx - 90, 340]]) put('cica', x, y);
  // árvores do fundo (atrás do templo e das casas)
  for (let x = 0; x < W; x += 1) for (const y of [0, 2]) if (hash2(x, y, 91) > 0.3)
    m.obj('tree', x, y, { x: x * TILE + 2 + Math.floor(hash2(x, y, 92) * 12), y: y * TILE + 12 + Math.floor(hash2(x, y, 93) * 10), type: 'green', dense: true });
  // barreira: fundo atrás do templo (CLIFF bloqueia sem desenhar; depois das árvores)
  for (let ty = 0; ty <= 3; ty++) for (let tx = 0; tx < W; tx++) m.set(tx, ty, T.CLIFF);
  m.zone('budista', 'Templo Budista Shoshinji', 0, 0, W - 1, H - 1, { short: 'SHOSHINJI' });
  WORLD_SPOTS.praca = [W / 2, 18];
  WORLD_SPOTS.start = [W / 2 + 3, 24];   // na calçada, olhando o portão e o templo
  addMinigame(m, null, 'bonodori');     // jogo de ritmo do Bon Odori (js/minigame-bonodori.js)
  // na calçada: 3 tiles acima já é o jardim, atrás do muro; a placa fica ao lado da escadaria do portão, à direita
  addPlaceExtras(m, 'budista', [[-6, 0], [6, 0], [-7, 0]], [Math.floor(cx / TILE) + 3, Math.floor(K.wallY / TILE)]);
}

// Minigame da cena: um portal ao lado de onde o jogador chega abre a fase de plataforma (STAGES em game.js).
// Procura o primeiro tile livre perto do início, para não cair em árvore, poste ou água.
function addMinigame(m, stage, mini) {
  const [sx, sy] = WORLD_SPOTS.start;
  if (!WORLD_SPOTS.portals || WORLD_SPOTS.portalsScene !== CUR_SCENE) { WORLD_SPOTS.portals = new Set(); WORLD_SPOTS.portalsScene = CUR_SCENE; }
  const tx0 = Math.floor(sx), ty0 = Math.floor(sy);
  // longe o bastante para o rótulo do portal não cobrir o jogador recém-chegado
  for (const [dx, dy] of [[4, -1], [-4, -1], [4, 0], [-4, 0], [5, -1], [-5, -1], [4, -2], [-4, -2], [6, 0], [-6, 0]]) {
    const t = m.get(tx0 + dx, ty0 + dy);
    if (t === undefined || WT_SOLID.has(t) || isWaterT(t) || (m.isFree && !m.isFree(tx0 + dx, ty0 + dy)) || WORLD_SPOTS.portals.has(dx + ',' + dy)) continue;
    WORLD_SPOTS.portals.add(dx + ',' + dy);
    m.obj('portal', tx0 + dx, ty0 + dy, mini ? { mini, label: (MINI_INFO[mini] || {}).label || mini.toUpperCase() } : { stage, label: STAGES[stage].code });
    return;
  }
}

// ================= A história de cada lugar =================
// Placa (E na plaquinha), o que o Tuti conta ("Me conta a história daqui") e o aviso curto ao entrar no lugar.
// SÓ FATOS COM FONTE: docs/pesquisa/00-fatos-historicos.md e a ficha de cada lugar. Religião e história passam pela
// Secretaria de Cultura e Turismo antes de ir ao público. Cada texto em pt, en e es.
const PLACE_INFO = {
  matriz: {
    plaque: {
      pt: ['IGREJA MATRIZ SÃO JOSÉ', 'A Paróquia São José fica no coração de Assaí, de frente para a praça.', 'Repare nas duas torres iguais, na fachada creme e na escadaria larga que sobe até a igreja.'],
      en: ['SÃO JOSÉ MOTHER CHURCH', 'São José Parish stands in the heart of Assaí, facing the square.', 'Look at the twin towers, the cream façade and the wide staircase up to the church.'],
      es: ['IGLESIA MATRIZ SÃO JOSÉ', 'La Parroquia São José está en el corazón de Assaí, frente a la plaza.', 'Mira las dos torres iguales, la fachada crema y la amplia escalinata que sube hasta la iglesia.'],
    },
    story: {
      pt: ['Assaí começou em 1932, quando famílias de origem japonesa vindas de Jataí, hoje Jataizinho, chegaram atraídas pela terra fértil.', 'O nome vem de "Assailand": Asahi, que em japonês quer dizer sol nascente, mais land, terra. Assaí é a Terra do Sol Nascente!', 'Virou distrito em 1938 e município em 1º de janeiro de 1944. No Censo de 2022, a cidade tinha 13.797 moradores.'],
      en: ['Assaí began in 1932, when families of Japanese origin came from Jataí, today Jataizinho, drawn by the fertile land.', 'The name comes from "Assailand": Asahi, Japanese for rising sun, plus land. Assaí is the Land of the Rising Sun!', 'It became a district in 1938 and a municipality on January 1, 1944. In the 2022 Census, the town had 13,797 residents.'],
      es: ['Assaí comenzó en 1932, cuando familias de origen japonés llegaron desde Jataí, hoy Jataizinho, atraídas por la tierra fértil.', 'El nombre viene de "Assailand": Asahi, que en japonés significa sol naciente, más land, tierra. ¡Assaí es la Tierra del Sol Naciente!', 'Se convirtió en distrito en 1938 y en municipio el 1 de enero de 1944. En el Censo de 2022, la ciudad tenía 13.797 habitantes.'],
    },
    tip: { pt: 'Praça da Matriz: o coração de Assaí!', en: 'Matriz Square: the heart of Assaí!', es: 'Plaza de la Matriz: ¡el corazón de Assaí!' },
  },
  ikeda: {
    plaque: {
      pt: ['PARQUE IKEDA (ZERINHO)', 'O povo de Assaí chama o parque de "Zerinho".', 'No lago fica um grande torii vermelho, e uma passarela atravessa a água. Em volta, a pista de caminhada contorna o lago.'],
      en: ['IKEDA PARK (ZERINHO)', 'People in Assaí call this park "Zerinho".', 'A big red torii stands in the lake, and a footbridge crosses the water. A walking track goes all around the lake.'],
      es: ['PARQUE IKEDA (ZERINHO)', 'La gente de Assaí llama al parque "Zerinho".', 'En el lago hay un gran torii rojo, y una pasarela cruza el agua. Alrededor, la pista de caminata rodea el lago.'],
    },
    story: {
      pt: ['Este é o Parque Ikeda, o "Zerinho"! O torii vermelho no lago é um portal tradicional japonês.', 'Sabia que Assaí fez a primeira Festa do Tanabata do Brasil, em 1978? No Tanabata, as pessoas penduram pedidos escritos em papéis coloridos.'],
      en: ['This is Ikeda Park, "Zerinho"! The red torii in the lake is a traditional Japanese gateway.', 'Did you know Assaí held the first Tanabata Festival in Brazil, in 1978? At Tanabata, people hang wishes written on colorful paper strips.'],
      es: ['¡Este es el Parque Ikeda, el "Zerinho"! El torii rojo del lago es un portal tradicional japonés.', '¿Sabías que Assaí hizo la primera Fiesta del Tanabata de Brasil, en 1978? En el Tanabata, la gente cuelga deseos escritos en papeles de colores.'],
    },
    tip: { pt: 'Zerinho: o torii vermelho no lago!', en: 'Zerinho: the red torii in the lake!', es: 'Zerinho: ¡el torii rojo en el lago!' },
  },
  memorial: {
    plaque: {
      pt: ['MEMORIAL DA IMIGRAÇÃO JAPONESA', 'O "Castelo Japonês" foi construído em 2018, nos 110 anos da imigração japonesa. Tem 25 metros e 4 pavimentos, no ponto mais alto da cidade.', 'O projeto foi inspirado no Castelo de Himeji, na província de Hyogo, irmã do Paraná.'],
      en: ['JAPANESE IMMIGRATION MEMORIAL', 'The "Japanese Castle" was built in 2018, for the 110 years of Japanese immigration. It is 25 meters tall with 4 floors, on the highest point of the town.', 'It was inspired by Himeji Castle, in Hyogo, the sister province of Paraná.'],
      es: ['MEMORIAL DE LA INMIGRACIÓN JAPONESA', 'El "Castillo Japonés" se construyó en 2018, en los 110 años de la inmigración japonesa. Mide 25 metros, tiene 4 pisos y está en el punto más alto de la ciudad.', 'Se inspiró en el Castillo de Himeji, en la provincia de Hyogo, hermana de Paraná.'],
    },
    story: {
      pt: ['O Memorial guarda peças doadas e painéis que contam a história do café e do algodão. Também é a sede da Secretaria de Cultura e Turismo.', 'Até os anos 1950, a riqueza daqui era o café. Nos anos 1960, Assaí ficou conhecida como a capital do algodão!'],
      en: ['The Memorial keeps donated objects and panels about the history of coffee and cotton. It is also home to the Department of Culture and Tourism.', 'Until the 1950s, coffee was the wealth of this land. In the 1960s, Assaí became known as the cotton capital!'],
      es: ['El Memorial guarda piezas donadas y paneles sobre la historia del café y del algodón. También es la sede de la Secretaría de Cultura y Turismo.', 'Hasta los años 1950, la riqueza de aquí era el café. ¡En los años 1960, Assaí se hizo conocida como la capital del algodón!'],
    },
    tip: { pt: 'O Castelo Japonês de 25 metros!', en: 'The 25-meter Japanese Castle!', es: '¡El Castillo Japonés de 25 metros!' },
  },
  tenrikyo: {
    plaque: {
      pt: ['IGREJA TENRIKYO TRÊS BARRAS', 'Fundada em 26 de janeiro de 1950.', 'O prédio foi reformado em alvenaria e segue o estilo da arquitetura japonesa.'],
      en: ['TENRIKYO TRÊS BARRAS CHURCH', 'Founded on January 26, 1950.', 'The building was rebuilt in masonry and follows the style of Japanese architecture.'],
      es: ['IGLESIA TENRIKYO TRÊS BARRAS', 'Fundada el 26 de enero de 1950.', 'El edificio fue reformado en mampostería y sigue el estilo de la arquitectura japonesa.'],
    },
    story: {
      pt: ['A Igreja Tenrikyo Três Barras fica na área rural de Assaí, cercada de gramado e mata.', 'Ela foi fundada em 1950. Repare no torii de pedra no gramado e nas lanternas de pedra perto da escada!'],
      en: ['Tenrikyo Três Barras Church is in the countryside of Assaí, surrounded by lawns and woods.', 'It was founded in 1950. Look at the stone torii on the lawn and the stone lanterns by the stairs!'],
      es: ['La Iglesia Tenrikyo Três Barras está en la zona rural de Assaí, rodeada de césped y bosque.', 'Fue fundada en 1950. ¡Mira el torii de piedra en el césped y las linternas de piedra junto a la escalera!'],
    },
    tip: { pt: 'Tenrikyo Três Barras, fundada em 1950.', en: 'Tenrikyo Três Barras, founded in 1950.', es: 'Tenrikyo Três Barras, fundada en 1950.' },
  },
  budista: {
    plaque: {
      pt: ['TEMPLO BUDISTA SHOSHINJI', 'Inaugurado em 13 de outubro de 1948, todo em madeira, com o trabalho e a ajuda dos fiéis.', 'É o templo budista em atividade mais antigo do Paraná.'],
      en: ['SHOSHINJI BUDDHIST TEMPLE', 'Opened on October 13, 1948, built entirely of wood with the work and help of its members.', 'It is the oldest active Buddhist temple in Paraná.'],
      es: ['TEMPLO BUDISTA SHOSHINJI', 'Inaugurado el 13 de octubre de 1948, todo de madera, con el trabajo y la ayuda de los fieles.', 'Es el templo budista en actividad más antiguo de Paraná.'],
    },
    story: {
      pt: ['O Shoshinji é de madeira e foi erguido pelos próprios fiéis, em 1948. É o templo budista em atividade mais antigo do Paraná!', 'À esquerda fica o campanário, com um sino grande de bronze.', 'O templo também organiza o Bon Odori, a festa da dança tradicional japonesa.'],
      en: ['Shoshinji is made of wood and was built by its own members, in 1948. It is the oldest active Buddhist temple in Paraná!', 'On the left is the bell tower, with a big bronze bell.', 'The temple also organizes the Bon Odori, the festival of traditional Japanese dance.'],
      es: ['El Shoshinji es de madera y lo levantaron los propios fieles, en 1948. ¡Es el templo budista en actividad más antiguo de Paraná!', 'A la izquierda está el campanario, con una gran campana de bronce.', 'El templo también organiza el Bon Odori, la fiesta de la danza tradicional japonesa.'],
    },
    tip: { pt: 'Shoshinji (1948): o templo budista em atividade mais antigo do Paraná!', en: 'Shoshinji (1948): the oldest active Buddhist temple in Paraná!', es: 'Shoshinji (1948): ¡el templo budista en actividad más antiguo de Paraná!' },
  },
};
const tl = (o) => (o ? o[LANG] || o.pt : null);

// Placas lidas por sayPlaque (world.js) e avisos do Tuti ao entrar no lugar (checkZone)
const WORLD_PLAQUES = {};
const TUTI_ZONE_TIPS = {};
for (const id of Object.keys(PLACE_INFO)) { WORLD_PLAQUES['pl_' + id] = PLACE_INFO[id].plaque; TUTI_ZONE_TIPS[id] = PLACE_INFO[id].tip; }

// Tile livre perto de onde o jogador chega (o mesmo critério e a mesma lista de ocupados do portal)
function takeSpotNearStart(m, offsets = [[-3, -1], [3, -1], [-4, 0], [4, 0], [-3, -2], [3, -2], [-5, -1], [5, -1], [-6, 0], [6, 0]]) {
  const [sx, sy] = WORLD_SPOTS.start;
  if (!WORLD_SPOTS.portals || WORLD_SPOTS.portalsScene !== CUR_SCENE) { WORLD_SPOTS.portals = new Set(); WORLD_SPOTS.portalsScene = CUR_SCENE; }
  const tx0 = Math.floor(sx), ty0 = Math.floor(sy);
  for (const [dx, dy] of offsets) {
    const t = m.get(tx0 + dx, ty0 + dy);
    if (t === undefined || WT_SOLID.has(t) || isWaterT(t) || (m.isFree && !m.isFree(tx0 + dx, ty0 + dy)) || WORLD_SPOTS.portals.has(dx + ',' + dy)) continue;
    // nada colado em outro portal/placa/Tuti (vizinho de lado ou de cima): o E pegaria o objeto errado
    if ([...WORLD_SPOTS.portals].some((k) => { const [ux, uy] = k.split(',').map(Number); return Math.abs(ux - dx) <= 1 && Math.abs(uy - dy) <= 1; })) continue;
    WORLD_SPOTS.portals.add(dx + ',' + dy);
    return [tx0 + dx, ty0 + dy];
  }
  return null;
}
// Placa do lugar e o Tuti, parado perto de onde o jogador chega: está em todos os lugares e conta a história de cada um
// (o totem do ranking fica em buildMatriz). Ele não segue o jogador: a caminhada do sprite ainda não está pronta.
function addPlaceExtras(m, id, tutiSpots, plaqueAt) {
  const p = plaqueAt || takeSpotNearStart(m);
  if (p) m.obj('plaque', p[0], p[1], { id: 'pl_' + id });
  // o Tuti fica ao lado do caminho, um pouco acima da chegada (nunca bem na frente: bloqueava a passagem), longe dos portais e da placa (se não couber, ao lado do jogador)
  const [sx, sy] = WORLD_SPOTS.start;
  const tp = takeSpotNearStart(m, tutiSpots || [[-3, -3], [3, -3], [-3, -2], [3, -2], [-6, -1], [6, -1], [-7, 0], [7, 0], [-2, -4], [2, -4]]) || [Math.floor(sx) - 2, Math.floor(sy)];
  WORLD_NPCS.length = 0;
  WORLD_NPCS.push({ id: 'tuti', name: t('w_tuti_name'), x: tp[0], y: tp[1], stay: true, homeDir: 0, hours: [0, 99] });
}

// Sem ônibus, lixo nem capítulos por enquanto. O único morador é o Tuti, parado em cada lugar (addPlaceExtras).
const WORLD_BUS = {};
const WORLD_LOOKS = { tuti: { base: 'tuti', custom: 'tuti', portrait: 'assets/portrait-tuti-foto.png?v=2' } };
const WORLD_NPCS = [];
const WORLD_TRASH = [];
const WORLD_CHAPTERS = [];
const WORLD_TALK = {
  tuti(w) {
    const id = CUR_SCENE, info = PLACE_INFO[id];
    const hero = w.isJose ? 'José' : 'Sakura';
    const todo = () => {
      const lines = [];
      const ch = typeof SPOT_CHALLENGE !== 'undefined' ? SPOT_CHALLENGE[id] : null;
      const n = typeof challengeStars === 'function' ? challengeStars(id) : 0, rec = n ? ' ' + t('w_tuti_record', { n }) : '';
      if (ch && ch.stage !== undefined && STAGES[ch.stage]) lines.push(t('w_tuti_portal', { code: STAGES[ch.stage].code, name: t(STAGES[ch.stage].key) }) + rec);
      else if (ch && ch.mini) lines.push(t('w_tuti_mini_' + ch.mini) + rec);
      if (id === 'ikeda') lines.push(t('w_tuti_tanabata'));
      if (id === 'budista') lines.push(t('w_tuti_bell'));
      if (id === 'matriz') lines.push(t('w_tuti_totem'));
      // carimbo do Passaporte de Assaí deste lugar: o que falta (stampParts em game.js)
      if (typeof stampParts === 'function') {
        const p = stampParts(id);
        lines.push(p.story && p.stage ? t('w_tuti_stamp_ok') : !p.story && !p.stage ? t('w_tuti_need_both') : !p.story ? t('w_tuti_need_story') : t('w_tuti_need_stage'));
      }
      const left = typeof SPOTS !== 'undefined' ? SPOTS.filter((s) => s.open && !w.visited(s.id)).length : 0;
      lines.push(left > 1 ? t('w_tuti_left', { n: left }) : left === 1 ? t('w_tuti_left1') : t('w_tuti_all'));
      w.say(lines);
    };
    const choices = [];
    if (info) choices.push([t('w_tuti_story'), () => { w.say(tl(info.story)); w.heardStory(); }]);
    choices.push([t('w_tuti_todo'), todo]);
    choices.push([t('w_tuti_bye'), null]);
    w.say([t('w_tuti_hello', { hero })], { choices });
  },
};
// Sem missões por enquanto: as antigas dependem de moradores que saíram. Voltam junto com eles.
QUESTS.length = 0;
