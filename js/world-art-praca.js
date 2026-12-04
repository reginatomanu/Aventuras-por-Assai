'use strict';
// Mobiliário da Praça da Matriz (recomeço, Ciclo 5): poste colonial, banco de praça e o tile de canteiro refeito.
// Mesma linguagem da igreja (world-art-matriz.js): ferro verde-escuro, madeira quente, contornos limpos, sem ruído.

(function () {
  const IRON = '#1f3b2e', IRON_L = '#2f5a45', IRON_D = '#142a20';

  // Poste colonial: base escalonada, coluna fina, braço curto e lanterna de quatro vidros com capelo
  const poste_praca = {
    box: (o) => [o.x - 3, o.y - 3, 6, 3],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      softShadow(g, x - 4, y - 1, 9, 2);
      wr(g, IRON_D, x - 3, y - 4, 6, 4); wr(g, IRON, x - 2, y - 6, 4, 2);       // base
      wr(g, IRON, x - 1, y - 30, 2, 24); wr(g, IRON_L, x - 1, y - 30, 1, 24);    // coluna
      wr(g, IRON, x - 2, y - 18, 4, 1);                                          // anel
      // lanterna
      wr(g, IRON, x - 4, y - 32, 8, 2);
      wr(g, n ? '#ffe7a3' : '#dfe7e4', x - 3, y - 38, 6, 6);
      wr(g, n ? '#fff3cc' : '#f4f8f6', x - 2, y - 37, 2, 4);
      wr(g, IRON, x - 1, y - 38, 1, 6); wr(g, IRON, x - 3, y - 38, 6, 1);
      wr(g, IRON, x - 4, y - 40, 8, 2); wr(g, IRON_D, x - 2, y - 42, 4, 2); wr(g, IRON, x, y - 44, 1, 2);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 35, r: 30 }] : [],
  };

  // Banco de praça: assento e encosto de ripas de madeira, laterais de ferro. o.face = 'n' (encosto ao sul, olha para o norte)
  const banco_praca = {
    box: (o) => [o.x - 11, o.y - 6, 22, 6],
    draw: (g, o) => {
      const x = o.x, y = o.y, north = o.face === 'n';
      softShadow(g, x - 12, y - 2, 24, 3);
      const wood = '#b0703c', woodL = '#cf8c52', woodD = '#7d4a24';
      if (!north) {                                 // encosto atrás (norte), assento na frente
        wr(g, woodD, x - 11, y - 14, 22, 2); wr(g, wood, x - 11, y - 13, 22, 1);
        wr(g, woodD, x - 11, y - 11, 22, 2); wr(g, wood, x - 11, y - 10, 22, 1);
      }
      wr(g, woodD, x - 11, y - 7, 22, 3); wr(g, wood, x - 11, y - 7, 22, 2); wr(g, woodL, x - 11, y - 7, 22, 1);
      for (const lx of [x - 10, x + 8]) { wr(g, IRON, lx, y - (north ? 7 : 14), 2, north ? 7 : 14); wr(g, IRON_D, lx, y - 1, 2, 1); }
      if (north) {                                  // encosto na frente (sul) cobrindo o assento
        wr(g, woodD, x - 11, y - 5, 22, 2); wr(g, wood, x - 11, y - 5, 22, 1);
        wr(g, IRON, x - 10, y - 6, 2, 6); wr(g, IRON, x + 8, y - 6, 2, 6);
      }
    },
  };

  Object.assign(WORLD_KINDS, { poste_praca, banco_praca });
})();

// Canteiro (tile GARDEN): gramado aparado com listras suaves, borda de buxinho e flores só na borda.
// Substitui o desenho antigo (mato escuro com pedrinhas). Usa os vizinhos para saber onde fica a borda.
const FLOWER_COLS = ['#e94f64', '#f5b301', '#ffffff', '#f49ac1', '#9b7fe0'];
function drawGardenTile(g, get, tx, ty, px, py) {
  const isG = (x, y) => get(x, y) === WT.GARDEN;
  wr(g, (tx % 2) ? '#69ad4f' : '#64a84b', px, py, 16, 16);
  const up = !isG(tx, ty - 1), dn = !isG(tx, ty + 1), lf = !isG(tx - 1, ty), rt = !isG(tx + 1, ty);
  const hedge = '#3d7d36', hedgeL = '#559a45';
  if (up) { wr(g, hedge, px, py, 16, 3); wr(g, hedgeL, px, py, 16, 1); }
  if (dn) { wr(g, hedge, px, py + 13, 16, 3); wr(g, '#2f6a2b', px, py + 15, 16, 1); }
  if (lf) { wr(g, hedge, px, py, 3, 16); wr(g, hedgeL, px, py, 1, 16); }
  if (rt) { wr(g, hedge, px + 13, py, 3, 16); }
  // flores: pequenos tufos colados à borda de dentro, cor por canteiro (constante em blocos de 4 tiles)
  if (up || dn || lf || rt) {
    const col = FLOWER_COLS[Math.floor(hash2(tx >> 2, ty >> 2, 31) * FLOWER_COLS.length)];
    for (let i = 0; i < 3; i++) {
      const fx = px + 4 + Math.floor(hash2(tx, ty, 40 + i) * 8), fy = py + 4 + Math.floor(hash2(tx, ty, 50 + i) * 8);
      const nearEdge = (up && fy < py + 8) || (dn && fy > py + 8) || (lf && fx < px + 8) || (rt && fx > px + 8);
      if (!nearEdge) continue;
      wr(g, '#2f6a2b', fx, fy + 1, 3, 1);
      wr(g, col, fx, fy - 1, 1, 1); wr(g, col, fx - 1, fy, 3, 1); wr(g, col, fx, fy + 1, 1, 1);
      wr(g, '#ffe27a', fx, fy, 1, 1);
    }
  }
}

// Ipê-branco em flor (foto da avenida): tronco escuro que abre em galhos, copa larga e irregular feita de cachos brancos
// com sombra lilás-acinzentada, poucas folhas verdes aparecendo e pétalas caídas no chão em volta.
(function () {
  const P = ['#ffffff', '#f4f1f7', '#e2dceb', '#c9c1d6'];   // flor: luz, meio, sombra, sombra funda
  function cluster(g, cx, cy, r, seed) {
    for (let dy = -r; dy <= r; dy++) {
      const w = Math.floor(Math.sqrt(r * r - dy * dy));
      for (let dx = -w; dx <= w; dx++) {
        const lit = dx + dy;                                  // luz do alto à esquerda
        const nz = hash2(cx + dx, cy + dy, seed);
        const c = lit < -r * 0.6 ? P[0] : lit < r * 0.2 ? (nz > 0.85 ? P[0] : P[1]) : lit < r ? P[2] : P[3];
        wr(g, c, cx + dx, cy + dy, 1, 1);
      }
    }
  }
  const ipe_branco = {
    box: (o) => [o.x - 3, o.y - 4, 6, 4],
    draw: (g, o) => {
      const x = o.x, y = o.y, s = o.seed || (o.tx * 7 + o.ty * 13);
      const v = (n) => hash2(s, n, 91);
      // pétalas no chão e sombra da copa
      softShadow(g, x - 16, y - 3, 32, 5);
      for (let i = 0; i < 14; i++) {
        const px = x - 18 + Math.floor(v(i) * 36), py = y - 4 + Math.floor(v(i + 20) * 8);
        wr(g, i % 3 ? '#f4f1f7' : '#ffffff', px, py, 1, 1);
      }
      // tronco e galhos
      // tronco sobe até dentro da copa; galhos saem dele em diagonal, sem vão
      wr(g, '#4a3526', x - 2, y - 26, 4, 26); wr(g, '#6b4c35', x - 2, y - 26, 1, 26);
      wr(g, '#4a3526', x - 1, y - 30, 2, 4);
      for (let k = 0; k < 8; k++) wr(g, '#4a3526', x - 2 - k, y - 18 - k, 2, 2);    // galho esquerdo
      for (let k = 0; k < 7; k++) wr(g, '#4a3526', x + 1 + k, y - 20 - k, 2, 2);    // galho direito
      for (let k = 0; k < 4; k++) wr(g, '#5a4332', x - 9 - (k >> 1), y - 26 - k, 1, 1);
      for (let k = 0; k < 4; k++) wr(g, '#5a4332', x + 8 + (k >> 1), y - 27 - k, 1, 1);
      // copa: cachos sobrepostos, do fundo para a frente
      const cy = y - 34, hw = 17 + Math.floor(v(1) * 4);
      const blobs = [[-hw + 6, 4, 7], [hw - 6, 3, 7], [-8, -6, 8], [7, -7, 8], [0, -11, 7], [-hw + 3, -2, 5], [hw - 3, -3, 5], [-4, 2, 8], [6, 2, 7]];
      blobs.forEach(([bx, by, r], i) => cluster(g, x + bx + Math.round((v(i + 3) - 0.5) * 3), cy + by, r, s + i));
      // folhas novas aparecendo e galhos entre os cachos
      for (let i = 0; i < 6; i++) wr(g, i % 2 ? '#7fae5a' : '#5e8f45', x - 12 + Math.floor(v(i + 40) * 24), cy - 6 + Math.floor(v(i + 50) * 14), 2, 1);
      wr(g, '#5a4332', x - 9, cy + 6, 1, 2); wr(g, '#5a4332', x + 8, cy + 7, 1, 2);
    },
  };
  Object.assign(WORLD_KINDS, { ipe_branco });
})();


// Poste vermelho de dois globos (foto da rua da Matriz): coluna vermelha fina, braço em T no alto e dois globos brancos.
// Estátua de São José (foto da estátua): ver o comentário abaixo.
(function () {
  const RED = '#c8282e', RED_D = '#8e1a1f', RED_L = '#e2484d';
  const poste_vermelho = {
    box: (o) => [o.x - 2, o.y - 3, 4, 3],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      softShadow(g, x - 4, y - 1, 9, 2);
      wr(g, RED_D, x - 2, y - 3, 5, 3);                                        // sapata
      wr(g, RED, x - 1, y - 40, 3, 38); wr(g, RED_L, x - 1, y - 40, 1, 38); wr(g, RED_D, x + 1, y - 40, 1, 38);
      wr(g, RED, x - 8, y - 42, 17, 2); wr(g, RED_D, x - 8, y - 40, 17, 1);   // braço
      for (const gx of [x - 7, x + 7]) {                                        // globos
        const c = n ? '#fff3c4' : '#f4f6f8', s = n ? '#ffe08a' : '#cfd6de';
        wr(g, RED_D, gx - 1, y - 40, 3, 1);
        wr(g, c, gx - 3, y - 39, 7, 5); wr(g, c, gx - 2, y - 40, 5, 7);
        wr(g, s, gx + 1, y - 37, 2, 3); wr(g, '#ffffff', gx - 2, y - 39, 2, 2);
      }
    },
    lights: (o, env) => env.night ? [{ x: o.x - 7, y: o.y - 37, r: 26 }, { x: o.x + 7, y: o.y - 37, r: 26 }] : [],
  };
  // São José (foto da estátua): coluna canelada cinza-areia com capitel redondo e base em anéis, sobre um bloco quadrado com
  // borda de tijolo; no alto a imagem pintada: túnica verde, manto rosa-vinho com barra dourada, cabelo e barba castanhos,
  // o Menino de branco no braço esquerdo dele (à direita na tela) e o lírio na outra mão.
  const COL = '#cfc8b6', COL_L = '#e6e0d1', COL_D = '#a59d89', COL_DD = '#8a826f';
  const sao_jose = {
    box: (o) => [o.x - 9, o.y - 7, 18, 7],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 11, y - 2, 23, 3);
      // borda de tijolo e bloco quadrado
      wr(g, '#a4513a', x - 11, y - 3, 22, 3); wr(g, '#c0654a', x - 11, y - 3, 22, 1);
      wr(g, COL, x - 9, y - 10, 18, 7); wr(g, COL_L, x - 9, y - 10, 18, 1); wr(g, COL_D, x + 6, y - 10, 3, 7);
      // base da coluna em dois anéis
      wr(g, COL_L, x - 7, y - 13, 14, 3); wr(g, COL_D, x + 4, y - 13, 3, 3);
      wr(g, COL, x - 6, y - 15, 12, 2); wr(g, COL_D, x + 3, y - 15, 3, 2);
      // fuste canelado
      const top = y - 44;
      wr(g, COL, x - 5, top, 10, 29);
      for (let k = -4; k <= 4; k += 2) wr(g, k < 2 ? COL_L : COL_D, x + k, top, 1, 29);
      wr(g, COL_DD, x + 4, top, 1, 29);
      // capitel: anel e prato largo
      wr(g, COL, x - 6, top - 3, 12, 3); wr(g, COL_D, x + 3, top - 3, 3, 3);
      wr(g, COL_L, x - 8, top - 6, 16, 3); wr(g, COL_D, x - 8, top - 4, 16, 1); wr(g, COL_DD, x + 5, top - 6, 3, 3);
      // a imagem (pé no capitel)
      const b = top - 6;
      const GRN = '#3f8a4c', GRN_D = '#2c6638', MAN = '#a8485a', MAN_D = '#7c3042', GOLD = '#e2b546', SKIN = '#e9b98f', HAIR = '#5a3a22';
      wr(g, GRN_D, x - 4, b - 4, 8, 4); wr(g, GRN, x - 4, b - 4, 5, 3);                     // barra da túnica
      wr(g, MAN, x - 5, b - 17, 9, 14); wr(g, MAN_D, x + 1, b - 17, 3, 14);                 // manto
      wr(g, GOLD, x - 5, b - 17, 1, 14); wr(g, GOLD, x - 5, b - 4, 9, 1);                   // barra dourada
      wr(g, GRN, x - 2, b - 20, 5, 7); wr(g, GRN_D, x + 2, b - 20, 1, 7);                   // túnica no peito
      wr(g, MAN, x - 5, b - 21, 3, 6);                                                     // manto no ombro
      wr(g, SKIN, x - 2, b - 25, 4, 4); wr(g, HAIR, x - 2, b - 26, 4, 2); wr(g, HAIR, x - 3, b - 25, 1, 3);
      wr(g, HAIR, x - 2, b - 22, 4, 1);                                                    // barba
      // Menino no braço (à direita na tela)
      wr(g, '#f4f1ea', x + 2, b - 21, 5, 6); wr(g, '#d9d4c8', x + 5, b - 21, 2, 6);
      wr(g, SKIN, x + 3, b - 24, 3, 3); wr(g, '#c99a5a', x + 3, b - 25, 3, 1);
      wr(g, SKIN, x + 1, b - 16, 2, 2);                                                    // mão que segura
      // lírio na outra mão (à esquerda na tela)
      wr(g, SKIN, x - 7, b - 15, 2, 2); wr(g, '#5e8f45', x - 7, b - 22, 1, 7);
      wr(g, '#ffffff', x - 8, b - 24, 3, 2); wr(g, '#ffffff', x - 7, b - 25, 1, 1);
    },
  };
  Object.assign(WORLD_KINDS, { poste_vermelho, sao_jose });
})();

// ---- Praça da Matriz revitalizada (fotos e projeto da Praça Ricardo Bravi): gramado em declive com bordas curvas,
// piso claro de blocos e um caminho largo subindo até a escadaria. Desenho contínuo (decal do quarteirão), sem degraus de tile.
// A forma vem de PRACA_MATRIZ (cidade.js): { cx, stairY, pathHalf, lawnY, island: [x, y, rx, ry] } em px do mundo.
DECAL_DRAW.praca_matriz = (g, d) => {
  const P = typeof PRACA_MATRIZ !== 'undefined' ? PRACA_MATRIZ : null;
  if (!P) return;
  const x0 = d.x, x1 = d.x + d.w, y0 = d.y, y1 = d.y + d.h;
  // só o pedaço (chunk) em que estamos: o decal cobre a praça toda e é desenhado uma vez por chunk
  const tr = g.getTransform();
  const qx0 = Math.max(x0, Math.round(-tr.e)), qy0 = Math.max(y0, Math.round(-tr.f));
  const qx1 = Math.min(x1, qx0 + 512), qy1 = Math.min(y1, qy0 + 512);
  // borda de baixo do gramado de cima: desce suave nas laterais, sobe junto do caminho da igreja
  const edge = (px) => {
    const t = Math.abs(px - P.cx) / ((x1 - x0) / 2);
    return P.lawnY + Math.round(46 * Math.pow(Math.min(1, t), 1.6) + 6 * Math.sin(px / 23));
  };
  const [ix, iy, irx, iry] = P.island;
  const lawnAt = (px, py) => {
    if (Math.abs(px - P.cx) < P.pathHalf + (py > P.stairY ? (py - P.stairY) * 0.35 : 0) && py >= P.stairY - 4) return false;  // caminho
    if (py < edge(px)) return true;
    const ex = (px - ix) / irx, ey = (py - iy) / iry;
    return ex * ex + ey * ey < 1;
  };
  // piso de blocos: juntas horizontais a cada 6 px, verticais desencontradas a cada 12; cada bloco tem um tom levemente
  // diferente (claro, base, quente, frio) para o piso não parecer um carimbo repetido
  const PISO = ['#e7e3da', '#ebe7de', '#e2ded4', '#e8e2d6', '#e3e4dd'], PISO_J = '#d4cfc4';
  for (let py = qy0; py < qy1; py++) {
    let sx = qx0, cur = lawnAt(qx0, py);
    for (let px = qx0 + 1; px <= qx1; px++) {
      const v = px < qx1 ? lawnAt(px, py) : !cur;
      if (v === cur) continue;
      if (cur) {
        for (let k = sx; k < px; k++) wr(g, grassTone(k, py, '#62a54c'), k, py, 1, 1);
      } else {
        const row = Math.floor((py - y0) / 6), seamY = (py - y0) % 6 === 5;
        if (seamY) wr(g, PISO_J, sx, py, px - sx, 1);
        else {
          for (let k = sx; k < px;) {
            const blk = Math.floor((k - x0 + row * 6) / 12), end = Math.min(px, x0 + (blk + 1) * 12 - row * 6);
            wr(g, PISO[Math.floor(hash2(blk, row, 23) * PISO.length)], k, py, end - k, 1);
            if ((k - x0 + row * 6) % 12 === 0) wr(g, '#d8d3c8', k, py, 1, 1);   // junta vertical
            k = end;
          }
        }
      }
      sx = px; cur = v;
    }
  }
  // contorno orgânico: meio-fio branco quebrado onde o gramado encontra o piso (com falhas e pedrinhas), sombrinha do
  // meio-fio no piso, lâminas de grama invadindo o piso aqui e ali; no miolo do gramado, tufos e florzinhas
  for (let py = qy0; py < qy1; py++) for (let px = qx0; px < qx1; px++) {
    if (!lawnAt(px, py)) {
      if (lawnAt(px, py - 1) && hash2(px, py, 12) > 0.1) wr(g, '#cdc8bc', px, py, 1, 1);                     // sombra do meio-fio no piso
      else if ((lawnAt(px, py - 2) || lawnAt(px - 1, py) || lawnAt(px + 1, py)) && hash2(px, py, 13) > 0.86) wr(g, hash2(px, py, 14) > 0.5 ? '#74b45a' : '#5c9c46', px, py, 1, 1);   // lâmina que invade o piso
      continue;
    }
    const lowE = !lawnAt(px, py + 1), sideE = !lawnAt(px + 1, py) || !lawnAt(px - 1, py);
    if (lowE || sideE) {
      const hh = hash2(px, py, 11);
      wr(g, hh > 0.9 ? '#7dbb5f' : hh < 0.08 ? '#d9d6cc' : '#f4f2ec', px, py, 1, 1);
    } else if (!lawnAt(px, py + 2)) wr(g, '#4f8c3c', px, py, 1, 1);
    else {
      const h = hash2(px, py, 7);
      if (h > 0.985) wr(g, '#7dbb5f', px, py, 1, 1); else if (h < 0.015) wr(g, '#4f8c3c', px, py, 1, 1);
      else if (lawnAt(px - 3, py) && lawnAt(px + 3, py) && lawnAt(px, py + 4) && lawnAt(px, py - 3)) grassDeco(g, px, py);
    }
  }
};

// Fonte seca (fotos da reinauguração): bacia redonda rasa de borda azul, jatos verticais saindo do chão em anel e no centro,
// subindo e descendo em ondas; à noite os LEDs do fundo (azul, vermelho, rosa) iluminam só o pé de cada jato.
(function () {
  const RX = 34, RY = 13, NJ = 18;
  const fonte_seca = {
    box: (o) => [o.x - RX, o.y - RY, RX * 2, RY * 2],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night, f = env.frame || 0;
      softShadow(g, x - RX - 1, y - RY + 3, RX * 2 + 4, RY * 2 + 2);   // sombra da borda da bacia no piso (só aparece embaixo e à direita)
      // bacia: borda azul, fundo escuro molhado
      for (let dy = -RY - 2; dy <= RY + 2; dy++) {
        const w = Math.round((RX + 2) * Math.sqrt(Math.max(0, 1 - (dy / (RY + 2)) ** 2)));
        wr(g, '#2a5db0', x - w, y + dy, w * 2, 1);
      }
      for (let dy = -RY; dy <= RY; dy++) {
        const w = Math.round(RX * Math.sqrt(Math.max(0, 1 - (dy / RY) ** 2)));
        wr(g, n ? '#1d2c4a' : '#5f7f9c', x - w, y + dy, w * 2, 1);
        if (dy % 3 === 0) wr(g, n ? '#26385c' : '#7393ae', x - w + 2, y + dy, Math.max(0, w * 2 - 4), 1);
      }
      wr(g, '#5d8de0', x - RX, y - 1, 3, 2); wr(g, '#1f4686', x + RX - 2, y, 2, 2);
      const LC = ['#3d7bff', '#ff3d5a', '#ff7ad9'];
      const jets = [];
      for (let i = 0; i < NJ; i++) { const a = (i / NJ) * Math.PI * 2; jets.push([x + Math.round(Math.cos(a) * (RX - 8)), y + Math.round(Math.sin(a) * (RY - 4)), i]); }
      for (let i = 0; i < 5; i++) jets.push([x - 8 + i * 4, y + (i % 2), NJ + i]);
      jets.sort((a, b) => a[1] - b[1]);
      // LED no fundo, água por cima: a cor fica só no pé do jato e no reflexo do fundo, e some subindo; a água é sempre
      // branca/azulada. Custo fixo por jato (5 retângulos), sem gradiente nem canvas extra.
      const LG = ['rgba(61,123,255,', 'rgba(255,61,90,', 'rgba(255,122,217,'];
      if (n) for (const [jx, jy, i] of jets) {                   // reflexo dos LEDs na lâmina d'água
        const lg = LG[i % 3];
        wr(g, lg + '0.35)', jx - 4, jy - 1, 9, 3); wr(g, lg + '0.6)', jx - 2, jy - 1, 5, 2);
      }
      for (const [jx, jy, i] of jets) {
        const hgt = Math.round((i >= NJ ? 34 : 22) + 8 * Math.sin(f * 0.06 + i * 0.7));
        const core = '#ffffff', side = n ? '#cfd8ee' : '#d7eaf6';
        wr(g, side, jx - 1, jy - hgt, 3, hgt); wr(g, core, jx, jy - hgt, 1, hgt);
        if (n) {                                                    // luz do LED subindo pela água e sumindo
          const lg = LG[i % 3], b1 = Math.min(8, hgt), b2 = Math.min(10, hgt - b1);
          wr(g, lg + '0.85)', jx - 1, jy - b1, 3, b1);
          wr(g, lg + '0.4)', jx - 1, jy - b1 - b2, 3, b2);
          wr(g, LC[i % 3], jx - 1, jy - 1, 3, 1);                   // o LED
        }
        wr(g, core, jx - 1, jy - hgt - 1, 3, 2);                    // espuma no alto
        const dp = (f + i * 5) % 14;
        wr(g, side, jx + ((i % 2) ? 2 : -2), jy - hgt + 2 + dp, 1, 1);   // gota caindo
      }
      // anéis de água se abrindo na base de cada jato e respingos que saltam do alto e caem de volta na bacia
      for (const [jx, jy, i] of jets) {
        const hgt = Math.round((i >= NJ ? 34 : 22) + 8 * Math.sin(f * 0.06 + i * 0.7));
        for (let w = 0; w < 2; w++) {                                    // dois anéis por jato, defasados
          const rp = ((f + i * 6 + w * 22) % 44) / 44, rr = 2 + Math.round(rp * 10);
          g.fillStyle = (n ? 'rgba(220,230,255,' : 'rgba(255,255,255,') + (Math.round((1 - rp) * 0.75 * 8) / 8) + ')';
          Ambient.ringPx(g, jx, jy, rr, Math.max(1, Math.round(rr * 0.42)));
        }
        for (let k = 0; k < 2; k++) {
          const q = ((f + i * 5 + k * 13) % 32) / 32, dir = (i + k) % 2 ? 1 : -1;
          const sx = Math.round(jx + dir * (3 + (i % 3)) * q), sy = Math.round(jy - hgt - 3 * q + (hgt + 3) * q * q);
          wr(g, '#ffffff', sx, sy, 2, 2);
          if (q > 0.85) { wr(g, '#ffffff', sx - 1, jy - 1, 4, 1); wr(g, 'rgba(255,255,255,0.8)', sx - 2, jy - 2, 1, 1); wr(g, 'rgba(255,255,255,0.8)', sx + 3, jy - 2, 1, 1); }   // bateu na água: espirra
        }
      }
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 10, r: 46, c: '120,110,255', k: 0.3 }] : [],
  };
  Object.assign(WORLD_KINDS, { fonte_seca });
})();
