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
};
let CUR_SCENE = 'matriz';
let WORLD_MW = SCENES.matriz.w;
let WORLD_MH = SCENES.matriz.h;
const WORLD_SCALE_M = 10;   // só para a distância da seta de destino
const WORLD_SPOTS = {};
let PRACA_MATRIZ = null;   // forma do chão da praça (lida pelo desenho em world-art-praca.js)
let IKEDA = null;          // forma do lago do Parque Ikeda (lida por world-art-ikeda.js)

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
