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
  uel: { w: 64, h: 42, build: buildUel },
  memorial: { w: 40, h: 37, build: buildMemorial },
};
let CUR_SCENE = 'matriz';
let WORLD_MW = SCENES.matriz.w;
let WORLD_MH = SCENES.matriz.h;
const WORLD_SCALE_M = 10;   // só para a distância da seta de destino
const WORLD_SPOTS = {};
let PRACA_MATRIZ = null;   // forma do chão da praça (lida pelo desenho em world-art-praca.js)
let IKEDA = null;          // forma do lago do Parque Ikeda (lida por world-art-ikeda.js)
let MEMORIAL = null;       // geometria do Memorial da Imigração Japonesa (lida por world-art-memorial.js)
let UEL = null;            // geometria do Polo da UEL (lida por world-art-uel.js)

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
    if (dd < 9 && !onBridge) t = T.WATER;   // água e pedras da margem: não se anda
    else if (onBridge || (dd > IKEDA.path0 && dd < IKEDA.path1) || (Math.abs(px - cx) < IKEDA.entryHalf && py > IKEDA.cy && dd > IKEDA.path0)) t = T.PLAZA;
    m.set(tx, ty, t);
  }
  m.decal(0, 0, W - 1, H - 1, 'parque_ikeda');

  // o grande torii no lago, abaixo da passarela, alinhado com a entrada
  m.obj('torii_lago', 0, 0, { x: cx, y: 262 });
  // portais vermelhos sobre a entrada
  for (const ty of [26, 30]) m.obj('torii_caminho', 0, 0, { x: cx, y: ty * TILE, half: 24 });
  // ipês-brancos na grama dos dois lados da entrada e nas laterais do lago
  const ipes = [[6, 24], [10, 27], [14, 24], [8, 31], [16, 31], [28, 24], [33, 27], [37, 24], [30, 31], [38, 31], [2, 12], [3, 19], [41, 12], [40, 19], [12, 29], [35, 29]];
  for (const [x, y] of ipes) if (m.get(x, y) === T.GRASS) m.obj('ipe_branco', x, y);
  // fileira de árvores no fundo, atrás da pista
  for (const [y, x0] of [[1, 0], [2, 1], [3, 0], [4, 1]]) for (let x = x0; x < W; x += 2) if (m.get(x, y) === T.GRASS) m.obj('tree', x, y, { type: 'green', dense: true });

  m.zone('ikeda', 'Parque Ikeda', 0, 0, W - 1, H - 1, { short: 'PARQUE IKEDA' });
  WORLD_SPOTS.praca = [W / 2, 27];
  WORLD_SPOTS.start = [W / 2, 32];   // na entrada, olhando o lago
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
  // árvores: atrás do castelo, à direita do morro (foto aérea) e no alto à esquerda
  for (const [x, y, dn] of [[1, 1, 1], [3, 0, 1], [5, 1, 1], [8, 0, 1], [27, 0, 1], [30, 1, 1], [33, 0, 1], [36, 1, 1], [38, 0, 1], [2, 3, 1], [6, 3, 1], [10, 2, 1], [29, 3, 1], [32, 2, 1], [37, 3, 1],
    [34, 5, 0], [37, 8, 0], [35, 12, 0], [38, 15, 0], [36, 19, 0], [38, 23, 0], [1, 6, 0], [3, 10, 0], [1, 15, 0], [4, 14, 0], [2, 19, 0]]) if (m.get(x, y + (dn ? 0 : 3)) === T.GRASS) m.obj('tree', x, y + (dn ? 0 : 3), { type: 'green', dense: !!dn });
  m.zone('memorial', 'Memorial da Imigração Japonesa', 0, 0, W - 1, H - 1, { short: 'MEMORIAL' });
  WORLD_SPOTS.praca = [W / 2 - 4, 30];
  WORLD_SPOTS.start = [W / 2 - 4, 33];   // no portão vermelho, olhando o torii e o castelo
}

// Polo da UEL (fotos aéreas e de frente, PR.GOV.BR): dois anéis octogonais de alas em volta de pátios de piso escuro,
// a ala comprida reta na frente do anel da esquerda e o bloco de empena com o emblema; o estacionamento de asfalto à
// esquerda, a quadra cercada no alto à direita, o gramado em declive com a mureta verde e o bloquete na frente; cerca
// branca de ripas com as duas entradas, terra roxa arada atrás e a rua embaixo. Desenho em world-art-uel.js.
function buildUel(m) {
  const T = WT, W = WORLD_MW, H = WORLD_MH;
  UEL = { fenceT: 170, fenceL: 40, fenceR: 990, fenceB: 600, walkY: 606, streetY: 624,
    lot: [40, 170, 140, 430], court: [750, 215, 210, 108], paver: 560, curbAt: (x) => 478 - (x - 560) * 0.16 + Math.sin(x / 70) * 6,
    gates: [[56, 176], [640, 976]], access: [910, 566],
    // foto aérea: os dois anéis se cruzam numa ala comum; o de baixo abre o pátio para a frente à direita e a sua ala
    // de baixo segue reta e comprida; o de cima abre o pátio para trás, à esquerda
    rings: [{ cx: 380, cy: 440, r: 160, sq: 0.8, wid: 80, rot: 0, ext: { 1: [0, 70] } },   // ala comprida segue reta para a esquerda, até o bloco de empena
      { r: 112, sq: 0.8, wid: 60, rot: 0, attach: { ring: 0, edge: 6, my: 2 } }],
    // anel de trás menor (foto 5)
    wings: [] };
  UEL.geom = uelGeom(UEL);
  const U = UEL, inR = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const px = tx * TILE + 8, py = ty * TILE + 8;
    let t;
    if (py >= U.streetY) t = T.ROAD;
    else if (py >= U.walkY) t = T.SIDEWALK;
    else if (py < U.fenceT + 8 || px < U.fenceL + 8 || px >= U.fenceR - 8) t = T.CLIFF;             // campo, fora da cerca
    else if (py >= U.fenceB - 8) t = U.gates.some(([a, b]) => px >= a && px < b) ? T.SIDEWALK : T.CLIFF;
    else if ([[0, 0], [-7, -7], [7, -7], [-7, 7], [7, 7]].some(([dx, dy]) => uelSolid(U, px + dx, py + dy))) t = T.CLIFF;   // qualquer ponta do tile dentro do prédio já bloqueia                                                      // prédio e pátios
    else if (inR(px, py, U.lot) || inR(px, py, U.court) || (px >= U.paver && py >= U.curbAt(px))) t = T.PLAZA;
    else t = T.GRASS;
    m.set(tx, ty, t);
  }
  m.decal(0, 0, W - 1, H - 1, 'uel_chao');
  m.obj('uel_predio', 0, 0, { x: 500, y: 520 });
  m.obj('uel_portico', 0, 0, { x: 850, y: 614, w: 84, d: 170 });
  m.obj('uel_placa', 0, 0, { x: 200, y: 598, s: 1.2 });
  m.obj('palm', 60, 12);
  for (const [x, y] of [[61, 14], [43, 13], [35, 12], [60, 24], [38, 36], [21, 36]]) m.obj('bush', x, y);
  m.obj('uel_guarita', 0, 0, { x: 968, y: 560 });   // entrada do bloquete, à direita (foto 5); só o pé esquerdo colide
  for (const [x, y, o] of [[250, 590, {}], [470, 596, {}], [194, 330, {}], [194, 500, {}], [800, 590, { flip: 1 }], [930, 345, { flip: 1 }], [690, 470, {}]]) m.obj('poste_branco', 0, 0, { x, y, ...o });
  m.zone('uel', 'Polo UEL', 0, 0, W - 1, H - 1, { short: 'POLO UEL' });
  WORLD_SPOTS.praca = [44, 34];
  WORLD_SPOTS.start = [44, 38];   // na calçada, na entrada do bloquete, olhando o prédio
}

// Sem moradores, ônibus, lixo, capítulos, placas nem falas por enquanto.
const WORLD_BUS = {};
const WORLD_LOOKS = {};
const WORLD_NPCS = [];
const WORLD_TRASH = [];
const WORLD_CHAPTERS = [];
const WORLD_PLAQUES = {};
const WORLD_TALK = {};
// Sem missões por enquanto: as antigas dependem de moradores que saíram. Voltam junto com eles.
QUESTS.length = 0;
