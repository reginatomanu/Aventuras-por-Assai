'use strict';
// Templo Budista Shoshinji (Assaí, Rua Petrópolis 224), a partir das fotos enviadas (rua, portão, alpendre, campanário,
// estátua e jardim; assets/fotos/budista.jpg). Geometria em BUDISTA (cidade.js). Vista de frente, fachada para o SUL.
//  - Muro na calçada vermelha: embaixo, pedras azul-marinho quase pretas com rejunte branco; em cima, faixa creme-rosada
//    com três listras azul-marinho e pilaretes; alambrado por cima. Portão vermelho de grade com arabescos brancos entre
//    dois pilares creme com a plaquinha branca vertical (escrita preta) e a lanterna-globo branca; escadaria vermelha larga
//    que avança na calçada (por dentro, degraus de bloco cinza). Portãozinho vermelho à direita.
//  - Templo de madeira creme (tábuas na vertical), dois frontões sobrepostos de tábuas creme com moldura vermelho-escura,
//    enfeites brancos (gegyo) e o ornamento branco na ponta; telhado de telha de barro escura. Alpendre de cobertura reta com
//    testeira vermelho-escura, forro claro com caibros vermelhos, a viga creme com o letreiro da Associação e os arabescos
//    vermelhos nas pontas, pilares quadrados creme com mãos-francesas vermelhas; porta vermelho-escura de frisos diagonais,
//    placa verde com escrita branca em cima, janelas de caixilho vermelho e o sininho pendurado no alpendre.
//  - Campanário (shōrō) à esquerda, num terraço de muro de pedra com piso alaranjado e corrimão cinza: pilares de madeira
//    escura, vigas com volutas brancas, o sino de bronze, o batedor vermelho e o telhado de frontão vermelho com volutas.
//  - Estátua de pedra cinza sobre pedestal preto de rejunte branco e base alaranjada, no caminho de terra vermelha; pinheiro
//    japonês podado na frente do templo; cicas, arbustos amarelo-esverdeados e o arbusto de flor branca.
// Letreiros e plaquinhas levam só traços: o texto real é pequeno demais para a escala do jogo.
//
// Âncora do templo: o.x = centro da fachada, o.y = pé do alpendre (px).

(function () {
  const C = {
    tile: '#9c5a46', tileL: '#b87158', tileD: '#7a4334', tileDD: '#53291f',
    trim: '#8a2c24', trimL: '#a63c31', trimD: '#62201a',
    cream: '#eadcbc', creamL: '#f6ecd4', creamD: '#cbb88f', creamDD: '#ad9a72',
    wall2: '#ead5c4', wall2D: '#cdb7a5', navy: '#232a40', navyL: '#353e5a',
    grout: '#ecebe6',
    red: '#c2503c', redL: '#d86a52', redD: '#9c3c2d', redDD: '#742c21',
    earth: '#b9532f', earthL: '#cf6a44', earthD: '#94401f',
    block: '#a9a49a', blockL: '#c4c0b6', blockD: '#857f74',
    grass: '#5fa548', grassL: '#7fbf5f', grassD: '#4a8a38',
    wood: '#5a3020', woodL: '#7a4630', woodD: '#3c1f14',
    bronze: '#4c4842', bronzeL: '#6e6a62', bronzeD: '#33302c',
    link: '#b9bec2', linkD: '#8d9397',
  };
  const WHITE = '#fbfaf6';

  // pedras azul-marinho irregulares com rejunte branco (muro da rua, terraço do campanário)
  const stones = (g, x0, y0, w, h, seed) => {
    wr(g, C.grout, x0, y0, w, h);
    for (let r = 0, yy = y0 + 1; yy < y0 + h - 1; r++) {
      const rh = 4 + Math.floor(hash2(r, seed, 61) * 2);
      for (let c = x0 + (r % 2 ? -3 : 0); c < x0 + w; ) {
        const sw = 5 + Math.floor(hash2(c, r + seed, 62) * 4), sx = Math.max(x0, c + 1), ex = Math.min(x0 + w - 1, c + sw);
        if (ex > sx) {
          const eh = Math.min(rh - 1, y0 + h - 1 - yy);
          wr(g, C.navy, sx, yy, ex - sx, eh);
          if (hash2(c, r, 63) < 0.35) wr(g, C.navyL, sx, yy, Math.min(2, ex - sx), 1);
        }
        c += sw + 1;
      }
      yy += rh;
    }
  };
  // voluta branca (as nuvens pintadas nas vigas e frontões)
  const swirl = (g, x, y, s, col) => {
    const c = col || WHITE;
    wr(g, c, x, y, 3, 1); wr(g, c, x + 3 * s, y + 1, 1, 1); wr(g, c, x + 2 * s, y + 2, 2, 1); wr(g, c, x - s, y + 1, 1, 2);
  };

  // ---------------- chão: grama, terra vermelha dos caminhos, degraus do portão e calçada ----------------
  DECAL_DRAW.budista_chao = (g, d) => {
    if (typeof BUDISTA === 'undefined' || !BUDISTA) return;
    const K = BUDISTA, cx = K.cx, wy = K.wallY;
    wr(g, C.grass, d.x, d.y, d.w, d.h);
    grassArea(g, d.x, d.y, d.x + d.w, wy, C.grass, true);
    for (let i = 0; i < 2200; i++) {
      const x = d.x + Math.floor(hash2(i, 1, 51) * d.w), y = d.y + Math.floor(hash2(i, 2, 51) * (wy - d.y));
      wr(g, hash2(i, 3, 51) < 0.5 ? C.grassD : C.grassL, x, y, 1, 1);
    }
    // caminhos de terra vermelha batida, com borda de canteiro
    for (const r of K.paths) {
      const [px, py, pw, ph] = r;
      wr(g, C.earthD, px - 1, py - 1, pw + 2, ph + 2); wr(g, C.earth, px, py, pw, ph);
      for (let i = 0; i < (pw * ph) / 7; i++) wr(g, hash2(i, px, 54) < 0.5 ? C.earthL : C.earthD, px + Math.floor(hash2(i, py, 55) * pw), py + Math.floor(hash2(i, 9, 56) * ph), 1, 1);
    }
    // calçada vermelha lisa (cimento pintado), com uma o meio-fio vermelho
    const [, sy, , sh] = K.walk;
    wr(g, C.red, d.x, sy, d.w, sh);
    for (let i = 0; i < 500; i++) wr(g, hash2(i, 7, 53) < 0.5 ? C.redL : C.redD, d.x + Math.floor(hash2(i, 8, 53) * d.w), sy + Math.floor(hash2(i, 9, 53) * sh), 1, 1);
    for (let c = 0; c < d.w; c += 64) wr(g, C.redD, d.x + c, sy, 1, sh - 4);
    wr(g, C.redDD, d.x, sy + sh - 4, d.w, 1); wr(g, C.redD, d.x, sy + sh - 3, d.w, 3);
    // degraus de bloco cinza dentro do vão do portão
    for (let s = 0; s < 4; s++) {
      const yy = wy - 26 + s * 5;
      wr(g, C.blockL, cx - K.gate, yy, K.gate * 2, 1); wr(g, C.block, cx - K.gate, yy + 1, K.gate * 2, 3); wr(g, C.blockD, cx - K.gate, yy + 4, K.gate * 2, 1);
      for (let c = cx - K.gate + ((s % 2) * 6); c < cx + K.gate; c += 12) wr(g, C.blockD, c, yy + 1, 1, 3);
    }
    // escadaria vermelha larga que avança na calçada
    for (let s = 0; s < 5; s++) {
      const yy = wy - 6 + s * 6, hw = K.gate + 6 + s * 4;
      wr(g, C.redL, cx - hw, yy, hw * 2, 1); wr(g, C.red, cx - hw, yy + 1, hw * 2, 4); wr(g, C.redDD, cx - hw, yy + 5, hw * 2, 1);
      wr(g, C.redD, cx - hw, yy, 1, 6); wr(g, C.redD, cx + hw - 1, yy, 1, 6);
    }
  };

  // ---------------- o templo ----------------
  const templo_shoshinji = {
    box: (o) => [o.x - 116, o.y - 92, 232, 90],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const T = { t: '#7d5e52', tL: '#9a7a6c', tD: '#5f453c', tDD: '#43302a' };   // telha escura (barro envelhecido)
      const B = { b: '#8a2a22', bL: '#a8392e', bD: '#5f1b16' };                       // moldura vermelho-escura (bordô)
      const glass = n ? '#ffd877' : '#2b2626', glassL = n ? '#fff0b8' : '#544b47';

      // frontão: tábuas creme na vertical com frisos horizontais, moldura bordô grossa com a beirada da telha por cima,
      // viga bordô na base, enfeite branco pendurado (gegyo) e o ornamento branco em camadas na ponta
      const gable = (apexY, h, halfB) => {
        for (let i = 0; i <= h; i++) {
          const half = Math.round(i * halfB / h), yy = apexY + i;
          wr(g, B.bL, x - half - 5, yy, 4, 1); wr(g, B.b, x + half + 1, yy, 4, 1);        // moldura
          wr(g, B.bD, x - half - 1, yy, 1, 1); wr(g, B.bD, x + half, yy, 1, 1);
          if (half > 1) {
            wr(g, C.cream, x - half, yy, half * 2, 1);
            for (let c = -half + 1; c < half; c += 3) wr(g, C.creamD, x + c, yy, 1, 1);
            if (i % 7 === 6) wr(g, C.creamDD, x - half, yy, half * 2, 1);
          }
        }
        wr(g, B.b, x - halfB - 5, apexY + h + 1, halfB * 2 + 10, 3); wr(g, B.bD, x - halfB - 5, apexY + h + 4, halfB * 2 + 10, 1);
        const gy = apexY + 5;
        wr(g, WHITE, x - 3, gy, 7, 2); wr(g, WHITE, x - 5, gy + 2, 11, 2); wr(g, WHITE, x - 4, gy + 4, 3, 2); wr(g, WHITE, x + 2, gy + 4, 3, 2);
        wr(g, '#d8d4ca', x - 1, gy + 4, 3, 2); wr(g, WHITE, x, gy + 6, 1, 2);
        wr(g, '#cfcbc1', x - 5, apexY - 3, 11, 3); wr(g, WHITE, x - 4, apexY - 7, 9, 4); wr(g, WHITE, x - 2, apexY - 10, 5, 3);
        wr(g, '#cfcbc1', x - 4, apexY - 4, 9, 1); wr(g, WHITE, x - 1, apexY - 12, 3, 2);
      };

      softShadow(g, x - 118, y - 4, 236, 6);
      // telhado em silhueta contínua: sai da ponta do frontão, acompanha a moldura e abre até o beiral (sem emendas)
      const roof = (apexY, gh, halfB, h, halfBot) => {
        for (let i = 0; i < h; i++) {
          const half = i <= gh ? Math.round(i * halfB / gh) + 9 : Math.round(halfB + 9 + (halfBot - halfB - 9) * (i - gh) / (h - 1 - gh)), yy = apexY + i;
          wr(g, i % 3 === 2 ? T.tD : T.t, x - half, yy, half * 2, 1);
          for (let c = 3; c < half - 2; c += 4) { wr(g, T.tD, x + c, yy, 1, 1); wr(g, T.tD, x - c - 1, yy, 1, 1); }
          wr(g, T.tL, x - half, yy, 1, 1); wr(g, T.tDD, x - half + 1, yy, 1, 1); wr(g, T.tDD, x + half - 2, yy, 2, 1);
        }
        wr(g, T.tDD, x - halfBot, apexY + h, halfBot * 2, 1);
      };
      // frontão de trás (maior) e o da frente (menor, sobre o alpendre), mais baixos e largos
      roof(y - 134, 38, 58, 64, 116);
      gable(y - 134, 38, 58);
      roof(y - 102, 26, 42, 32, 76);
      gable(y - 102, 26, 42);
      // fachada de tábuas creme, à sombra do alpendre
      wr(g, C.cream, x - 106, y - 56, 212, 48);
      for (let c = x - 106; c < x + 106; c += 3) wr(g, C.creamD, c, y - 56, 1, 48);
      wr(g, 'rgba(70,45,25,0.18)', x - 106, y - 56, 212, 48);
      // janelas de caixilho bordô, uma de cada lado
      for (const wx of [-74, 58]) {
        wr(g, B.b, x + wx, y - 36, 16, 24); wr(g, glass, x + wx + 2, y - 34, 12, 20);
        for (const k of [4, 8]) wr(g, B.b, x + wx + 2 + k, y - 34, 1, 20);
        for (const k of [5, 10, 15]) wr(g, B.b, x + wx + 2, y - 34 + k, 12, 1);
        wr(g, glassL, x + wx + 2, y - 34, 2, 3);
      }
      // placa verde e a porta de duas folhas bordô de frisos diagonais
      wr(g, B.bD, x - 19, y - 46, 38, 9); wr(g, '#2f5a45', x - 18, y - 45, 36, 7);
      for (let c = -14; c < 14; c += 6) wr(g, '#e6efe8', x + c, y - 43, 3, 3);
      wr(g, B.bD, x - 21, y - 36, 42, 28); wr(g, B.b, x - 19, y - 34, 38, 26);
      for (let r = 0; r < 26; r++) for (let c = 0; c < 19; c++) {
        if ((c + r) % 3 === 0) wr(g, B.bD, x - 19 + c, y - 34 + r, 1, 1);
        if ((c - r + 99) % 3 === 0) wr(g, B.bD, x + c, y - 34 + r, 1, 1);
      }
      wr(g, B.bD, x - 1, y - 34, 2, 26); wr(g, B.bD, x - 19, y - 22, 38, 1);
      // piso cinza, degraus e corrimãos
      wr(g, '#c9c2b6', x - 110, y - 8, 220, 3); wr(g, '#a9a296', x - 110, y - 5, 220, 5);
      for (let s = 0; s < 2; s++) wr(g, s ? '#a9a296' : '#d6d0c6', x - 26 - s * 3, y - 6 + s * 3, 52 + s * 6, 3);
      for (const s of [-1, 1]) { wr(g, '#9aa1a6', x + s * 24, y - 16, 1, 14); wr(g, '#c3c8cc', x + s * 24 - (s > 0 ? 4 : 0), y - 16, 5, 1); }
      // alpendre: telha por cima, testeira bordô e o forro claro com as vigas bordô
      wr(g, T.tL, x - 116, y - 70, 232, 1); wr(g, T.t, x - 116, y - 69, 232, 3);
      wr(g, B.bL, x - 118, y - 66, 236, 1); wr(g, B.b, x - 118, y - 65, 236, 4); wr(g, B.bD, x - 118, y - 61, 236, 1);
      wr(g, '#e8e2d4', x - 112, y - 60, 224, 6);
      for (let c = x - 110; c < x + 112; c += 14) wr(g, B.b, c, y - 60, 2, 6);
      wr(g, B.b, x - 112, y - 57, 224, 1);
      // pilares creme quadrados nas pontas, com as mãos-francesas bordô de blocos
      for (const px of [-104, 98]) {
        wr(g, C.creamL, x + px, y - 54, 7, 48); wr(g, C.creamD, x + px + 6, y - 54, 1, 48);
        wr(g, B.b, x + px - 2, y - 56, 11, 3); wr(g, B.b, x + px - 1, y - 53, 9, 2); wr(g, WHITE, x + px + 2, y - 55, 3, 1);
      }
      // viga creme do letreiro entre os pilares: duas linhas de letras escuras e os arabescos bordô nas pontas
      wr(g, C.creamL, x - 97, y - 54, 195, 8); wr(g, C.creamD, x - 97, y - 46, 195, 1);
      for (let c = -42; c < 42; c += 3) wr(g, '#2c3348', x + c, y - 53, 2, 2);
      for (let c = -38; c < 34; c += 3) wr(g, '#2c3348', x + c, y - 50, 2, 3);
      for (const s of [-1, 1]) { const ax = x + s * 72; wr(g, B.bL, ax - 12, y - 50, 24, 1); swirl(g, ax + s * 10, y - 53, s, B.bL); swirl(g, ax - s * 12, y - 49, -s, B.bL); }
      // sininho pendurado no canto direito do alpendre
      wr(g, '#3a3632', x + 88, y - 46, 1, 4); wr(g, C.bronze, x + 86, y - 42, 5, 6); wr(g, C.bronzeD, x + 85, y - 37, 7, 2);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 30, r: 50 }, { x: o.x - 66, y: o.y - 26, r: 20 }, { x: o.x + 66, y: o.y - 26, r: 20 }] : [],
  };

  // ---------------- muro da rua: pedras, faixa listrada, alambrado, portão e portãozinho ----------------
  // uma folha do portão, coluna c (0 = dobradiça) e linha r (0 = topo): moldura vermelha, fileira de círculos com espiral em
  // cima, a roda raiada (sol) no meio com volutas nos cantos, painel vermelho liso embaixo. null = vazado.
  const leafPx = (c, r, w) => {
    if (c === 0 || c === w - 1 || r === 0) return C.redD;
    if (r >= 34) return r === 34 ? C.redD : (r === 45 ? C.redDD : C.red);
    if (r === 11 || r >= 31) return C.red;
    if (c === 1 || c === w - 2) return WHITE;
    if (r < 11) {
      for (const cc of [5, w - 6]) { const d = Math.hypot(c - cc, r - 5.5); if (Math.abs(d - 3.6) < 0.6 || d < 1.1) return WHITE; }
      return null;
    }
    const mc = (w - 1) / 2, mr = 21.5, dx = c - mc, dy = r - mr, d = Math.hypot(dx, dy);
    if (Math.abs(d - 7.5) < 0.6 || d < 1.2) return WHITE;
    if (d < 7.5 && (Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6 || Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6)) return WHITE;
    for (const [cc, rr] of [[3.5, 14.5], [w - 4.5, 14.5], [3.5, 28.5], [w - 4.5, 28.5]]) if (Math.abs(Math.hypot(c - cc, r - rr) - 2.2) < 0.5) return WHITE;
    return null;
  };

  const muro_shoshinji = {
    box: (o) => {
      const gw = BUDISTA.gate, W = WORLD_MW * TILE;
      return [[0, o.y - 12, o.x - gw, 12], [o.x + gw, o.y - 12, BUDISTA.wallEnd - o.x - gw, 12]];
    },
    draw: (g, o, env) => {
      const x = o.x, y = o.y, gw = BUDISTA.gate, W = WORLD_MW * TILE, n = env.night;
      const piece = (x0, x1) => {
        stones(g, x0, y - 22, x1 - x0, 22, x0);
        // faixa creme-rosada com três listras azul-marinho
        wr(g, C.wall2, x0, y - 38, x1 - x0, 16);
        for (const k of [3, 8, 13]) wr(g, C.navy, x0, y - 38 + k, x1 - x0, 1);
        wr(g, '#f3e5d8', x0, y - 40, x1 - x0, 2); wr(g, C.wall2D, x0, y - 23, x1 - x0, 1);
        // pilaretes do muro
        for (let c = x0 + 22; c < x1 - 6; c += 52) { wr(g, '#f3e5d8', c, y - 43, 6, 21); wr(g, C.wall2D, c + 5, y - 43, 1, 21); for (const k of [3, 8, 13]) wr(g, C.navy, c, y - 38 + k, 6, 1); }
        // alambrado (losangos) sobre o muro
        for (let c = x0; c < x1; c += 26) wr(g, C.linkD, c, y - 56, 1, 16);
        wr(g, C.link, x0, y - 56, x1 - x0, 1);
        for (let r = 0; r < 14; r += 2) for (let c = x0 + (r % 4 ? 2 : 0); c < x1; c += 4) wr(g, C.link, c, y - 55 + r, 1, 1);
        softShadow(g, x0, y - 1, x1 - x0, 3);
      };
      piece(0, x - gw); piece(x + gw, BUDISTA.wallEnd);
      // portão de duas folhas: fechado como nas fotos; abre (as folhas giram para dentro) quando o jogador chega perto.
      // Só visual: o vão não tem colisão, e as folhas se abrem antes de o jogador encostar nelas.
      const pp = o.pp, near = pp && Math.abs(pp[0] - x) < 36 && pp[1] > y - 44 && pp[1] < y + 40;
      o.open = (o.open || 0) + ((near ? 1 : 0) - (o.open || 0)) * 0.12;
      const sx = 1 - 0.85 * o.open;
      for (const s of [-1, 1]) {
        const hx = s < 0 ? x - gw : x + gw - 1;   // dobradiça junto ao pilar
        for (let c = 0; c < gw; c++) {
          const col = hx - s * Math.round(c * sx);
          if (c > 0 && Math.round(c * sx) === Math.round((c - 1) * sx)) continue;
          for (let r = 0; r < 46; r++) {
            const k = leafPx(c, r, gw);
            if (k) wr(g, k, col, y - 46 + r, 1, 1);
          }
        }
      }
      // portãozinho à direita: uma folha vermelha fechada, com a mesma grade do portão principal, entre pilaretes creme,
      // mais alta que o muro, e a plaquinha branca
      const sg = BUDISTA.smallGate, sw2 = 22, sh = 52;
      for (let c = 0; c < sw2; c++) for (let r = 0; r < sh; r++) {
        const k = leafPx(c, Math.round(r * 46 / sh), sw2) || (r > sh * 0.55 ? null : null);
        if (k) wr(g, k, sg - (sw2 >> 1) + c, y - sh + r, 1, 1);
      }
      for (const px of [sg - (sw2 >> 1) - 6, sg + (sw2 >> 1)]) { wr(g, C.cream, px, y - 54, 6, 54); wr(g, C.creamL, px, y - 54, 1, 54); wr(g, C.creamDD, px + 5, y - 54, 1, 54); wr(g, C.creamD, px - 1, y - 56, 8, 2); }
      wr(g, '#f4f1ea', sg - 7, y - 20, 14, 5); wr(g, '#6b6b6b', sg - 5, y - 18, 10, 1);
      // pilares creme do portão: plaquinha branca comprida de borda preta com a escrita vertical, capitel cinza em dois
      // degraus e a luminária-globo branca de base canelada
      for (const s of [-1, 1]) {
        const qx = s < 0 ? x - gw - 10 : x + gw;
        wr(g, C.cream, qx, y - 58, 10, 58); wr(g, C.creamL, qx, y - 58, 1, 58); wr(g, C.creamDD, qx + 9, y - 58, 1, 58);
        wr(g, C.creamD, qx - 1, y - 4, 12, 4);
        wr(g, '#1f1f1f', qx + 2, y - 54, 6, 36); wr(g, WHITE, qx + 3, y - 53, 4, 34);
        for (let k = 0; k < 7; k++) wr(g, '#1f1f1f', qx + 4 - (k % 2), y - 51 + k * 4 + (k % 2), 2 + (k % 2), 2);
        wr(g, '#8f8c84', qx - 2, y - 61, 14, 3); wr(g, '#b8b5ad', qx - 2, y - 61, 14, 1);
        wr(g, '#8f8c84', qx, y - 64, 10, 3); wr(g, '#b8b5ad', qx, y - 64, 10, 1);
        wr(g, '#d4d1c9', qx + 2, y - 66, 6, 2); for (let c = 0; c < 6; c += 2) wr(g, '#aeaba3', qx + 2 + c, y - 66, 1, 2);
        pxCircle(g, qx + 5, y - 71, 4, n ? '#fff3c2' : WHITE); wr(g, n ? '#ffe08a' : '#dcdad4', qx + 6, y - 72, 3, 4); wr(g, n ? '#fff8dc' : WHITE, qx + 3, y - 73, 2, 2);
      }
    },
    sortY: (o, px, py) => { o.pp = o.pp || [0, 0]; o.pp[0] = px; o.pp[1] = py; return o.y; },
    lights: (o, env) => {
      if (!env.night) return [];
      const gw = BUDISTA.gate;
      return [{ x: o.x - gw - 5, y: o.y - 69, r: 16, k: 0.7 }, { x: o.x + gw + 5, y: o.y - 69, r: 16, k: 0.7 }];
    },
  };

  // ---------------- campanário (shōrō) no terraço de pedra ----------------
  // o.x = centro, o.y = pé do muro do terraço. Tocável (id 'sino', em world.js).
  const shoro = {
    box: (o) => [o.x - 44, o.y - 30, 88, 28],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      // paleta curta: telha (3 tons + contorno), bordô da borda, madeira (2 tons + contorno), bronze, pedra/piso
      const tL = '#d08a5e', tM = '#b3683f', tD = '#8a4a2b', out = '#3a2015';
      const red = '#8e2a22', redL = '#b23b30';
      const wd = '#5a3322', wdL = '#7d4a32', wdD = '#3a2015';
      softShadow(g, x - 46, y - 3, 92, 5);

      // terraço: piso alaranjado, base de pedra, corrimão simples
      wr(g, out, x - 45, y - 29, 90, 1);
      wr(g, '#e09a6a', x - 44, y - 28, 88, 2); wr(g, '#c96d3f', x - 44, y - 26, 88, 9); wr(g, '#9e5230', x - 44, y - 17, 88, 2);
      stones(g, x - 44, y - 15, 88, 15, 7);
      wr(g, '#c3c8cc', x - 44, y - 40, 88, 1); wr(g, '#8e959a', x - 44, y - 39, 88, 1);
      for (const c of [-44, -22, 0, 21, 43]) wr(g, '#9aa1a6', x + c, y - 39, 1, 11);

      // pilares de trás (escuros) e da frente (com luz)
      for (const px of [-22, 18]) wr(g, wdD, x + px, y - 118, 4, 90);
      // sino: forma simples, luz à esquerda, boca escura
      wr(g, '#2c2a27', x - 1, y - 108, 2, 6);
      for (let i = 0; i < 24; i++) {
        const half = i < 3 ? 5 + i : 8, yy = y - 102 + i;
        wr(g, '#4c4842', x - half, yy, half * 2, 1); wr(g, '#6e6a62', x - half + 1, yy, 2, 1); wr(g, '#2c2a27', x + half - 2, yy, 2, 1);
      }
      wr(g, '#2c2a27', x - 9, y - 79, 18, 2); wr(g, '#5e5a53', x - 8, y - 92, 16, 1);
      // batedor vermelho pendurado à direita
      wr(g, '#2c2a27', x + 13, y - 108, 1, 18); wr(g, '#2c2a27', x + 25, y - 108, 1, 18);
      wr(g, '#c8503c', x + 10, y - 90, 18, 3); wr(g, '#8e3426', x + 10, y - 88, 18, 1);
      for (const px of [-32, 26]) { wr(g, wd, x + px, y - 118, 6, 90); wr(g, wdL, x + px, y - 118, 2, 90); wr(g, wdD, x + px + 5, y - 118, 1, 90); }
      // viga: uma só, passando dos pilares
      wr(g, wdD, x - 42, y - 113, 84, 6); wr(g, wd, x - 41, y - 112, 82, 3); wr(g, wdL, x - 41, y - 112, 82, 1);

      // telhado: massa larga, abas côncavas (íngreme em cima, aberta embaixo), três tons e contorno escuro
      const top = y - 150, rows = 24;
      const halfAt = (i) => Math.round(34 + 28 * Math.pow(i / (rows - 1), 1.7));
      for (let i = 0; i < rows; i++) {
        const half = halfAt(i), yy = top + i, col = i < 6 ? tL : (i < 16 ? tM : tD);
        wr(g, out, x - half - 1, yy, half * 2 + 2, 1);
        wr(g, col, x - half, yy, half * 2, 1);
        if (i >= 6 && i < 20) for (let c = -half + 3; c < half - 2; c += 5) wr(g, tD, x + c, yy, 1, 1);
      }
      // cumeeira e os dois ornamentos das pontas
      wr(g, out, x - 36, top - 4, 72, 4); wr(g, '#9b958c', x - 35, top - 3, 70, 2); wr(g, '#c4bfb5', x - 35, top - 3, 70, 1);
      for (const s of [-1, 1]) { const ox = x + s * 34 - 3; wr(g, out, ox - 1, top - 10, 8, 7); wr(g, '#b8b3a9', ox, top - 9, 6, 5); wr(g, '#dcd8cf', ox, top - 9, 6, 1); }
      // borda bordô do beiral, com as pontas levantadas, e a sombra funda por baixo
      const eY = top + rows, eh = halfAt(rows - 1);
      wr(g, out, x - eh - 1, eY, eh * 2 + 2, 4); wr(g, redL, x - eh, eY, eh * 2, 1); wr(g, red, x - eh, eY + 1, eh * 2, 2);
      for (const s of [-1, 1]) { const ex = s < 0 ? x - eh - 4 : x + eh; wr(g, out, ex - 1, eY - 3, 6, 5); wr(g, red, ex, eY - 2, 4, 3); wr(g, '#f3efe6', s < 0 ? ex : ex + 3, eY - 3, 1, 1); }
      wr(g, '#241510', x - eh + 4, eY + 4, eh * 2 - 8, 3); wr(g, 'rgba(0,0,0,0.25)', x - eh + 10, eY + 7, eh * 2 - 20, 2);
    },
  };

  // ---------------- estátua de pedra sobre o pedestal preto (mesmo traço do jogo: 3 tons, sem contorno) ----------------
  const estatua = {
    box: (o) => [o.x - 12, o.y - 6, 24, 5],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 14, y - 2, 28, 4);
      // base alaranjada
      wr(g, '#d98a5a', x - 12, y - 6, 24, 1); wr(g, '#c4673c', x - 12, y - 5, 24, 4); wr(g, '#9e5230', x - 12, y - 1, 24, 1);
      // pedestal preto com uma junta branca
      wr(g, '#33363d', x - 9, y - 26, 18, 20); wr(g, '#474b54', x - 9, y - 26, 3, 20); wr(g, '#25272c', x + 7, y - 26, 2, 20);
      wr(g, '#cfccc5', x - 9, y - 16, 18, 1); wr(g, '#cfccc5', x, y - 26, 1, 10);
      // tampa cinza
      wr(g, '#8d9096', x - 11, y - 29, 22, 1); wr(g, '#6d7076', x - 11, y - 28, 22, 2);
      // monge de pé (cabeça raspada, túnica de mangas largas, mãos juntas na frente). Luz à esquerda.
      const M = '#8a8c91', ML = '#a9abb0', MD = '#686a6f', MDD = '#55575c', b = y - 29;   // b = pé da figura (em cima da tampa)
      // barra da túnica e os pés
      wr(g, MD, x - 5, b - 2, 10, 2); wr(g, MDD, x - 3, b - 1, 2, 1); wr(g, MDD, x + 1, b - 1, 2, 1);
      // corpo: túnica reta que alarga um pouco embaixo
      for (let i = 0; i < 10; i++) { const hw = 4 + (i > 6 ? 1 : 0), yy = b - 12 + i; wr(g, M, x - hw, yy, hw * 2, 1); wr(g, ML, x - hw, yy, 1, 1); wr(g, MD, x + hw - 1, yy, 1, 1); }
      wr(g, MD, x - 1, b - 9, 1, 7);                                            // prega do meio
      // mangas largas caindo dos lados dos braços
      for (const s2 of [-1, 1]) { const sx = s2 < 0 ? x - 7 : x + 4; wr(g, s2 < 0 ? ML : MD, sx, b - 20, 3, 10); wr(g, s2 < 0 ? M : MDD, sx + (s2 < 0 ? 2 : 0), b - 13, 1, 3); }
      // tronco e ombros
      wr(g, M, x - 5, b - 22, 10, 10); wr(g, ML, x - 5, b - 22, 2, 10); wr(g, MD, x + 3, b - 22, 2, 10);
      wr(g, M, x - 6, b - 22, 12, 2); wr(g, ML, x - 6, b - 22, 12, 1);
      // faixa do manto (kesa) em diagonal, do ombro esquerdo à cintura
      for (let k = 0; k < 8; k++) wr(g, MD, x - 4 + k, b - 21 + k, 1, 1);
      // mãos juntas na frente do peito
      wr(g, ML, x - 1, b - 18, 3, 4); wr(g, M, x - 1, b - 15, 3, 1);
      // pescoço e cabeça raspada
      wr(g, MD, x - 1, b - 24, 3, 2);
      pxCircle(g, x, b - 28, 4, M); wr(g, ML, x - 3, b - 31, 3, 2); wr(g, ML, x - 4, b - 29, 1, 2); wr(g, MD, x + 3, b - 28, 1, 3);
    },
  };

  // ---------------- pinheiro japonês: tronco torto e "nuvens" achatadas (verdes das árvores do jogo) ----------------
  const pinheiro = {
    box: (o) => [o.x - 3, o.y - 4, 6, 4],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 16, y - 2, 32, 4);
      const pts = [[0, 0], [2, -12], [-2, -24], [-5, -34], [-1, -44], [2, -52]];
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = ay - by;
        for (let t = 0; t < n; t++) { const px = x + Math.round(ax + (bx - ax) * t / n), py = y + ay - t; wr(g, '#5a4332', px - 1, py, 3, 1); wr(g, '#7a5c44', px - 1, py, 1, 1); }
      }
      wr(g, '#5a4332', x + 1, y - 30, 13, 2); wr(g, '#5a4332', x - 17, y - 41, 13, 2);
      const pad = (cx, cy, rw, rh) => {
        for (let r = -rh; r <= rh; r++) {
          const hw = Math.round(rw * Math.sqrt(1 - (r / (rh + 0.5)) ** 2));
          wr(g, r > 0 ? '#2c6a34' : (r < -rh / 2 ? '#7cc05c' : '#46913f'), x + cx - hw, y + cy + r, hw * 2, 1);
        }
      };
      pad(14, -31, 13, 4); pad(-15, -42, 13, 4); pad(1, -55, 15, 5); pad(12, -45, 9, 3); pad(-6, -50, 8, 3);
    },
  };

  // ---------------- arbusto de flor branca (receita do arbusto do jogo, maior, com flores) ----------------
  const arvore_flor = {
    box: (o) => [o.x - 6, o.y - 5, 12, 5],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 11, y - 2, 22, 3);
      pxCircle(g, x, y - 10, 10, '#2c6a34'); pxCircle(g, x - 1, y - 11, 7, '#46913f'); pxCircle(g, x - 4, y - 14, 3, '#7cc05c');
      for (const [dx, dy] of [[-6, -15], [2, -17], [6, -10], [-2, -8], [-7, -6], [4, -4], [0, -13]]) wr(g, '#ffffff', x + dx, y + dy, 2, 2);
    },
  };

  // ---------------- arbusto amarelo-esverdeado (receita do arbusto do jogo, outro verde) ----------------
  const arbusto_dourado = {
    box: (o) => [o.x - 6, o.y - 5, 12, 5],
    draw: (g, o) => {
      const x = o.x, y = o.y, r = o.r || 8;
      softShadow(g, x - r - 1, y - 2, r * 2 + 2, 3);
      pxCircle(g, x, y - r, r, '#5d7d2c'); pxCircle(g, x - 1, y - r - 1, r - 2, '#86a83a'); pxCircle(g, x - 3, y - r - 3, Math.max(1, r - 5), '#b2cc5a');
    },
  };
  // ---------------- pavilhão de madeira à direita (frontão com voluta, telha de barro) ----------------
  // cobertura de duas águas logo atrás do portãozinho: frontão creme de moldura bordô, telha, pilares creme
  const cobertura = {
    box: (o) => [[o.x - 30, o.y - 6, 6, 5], [o.x + 24, o.y - 6, 6, 5]],
    draw: (g, o) => {
      const x = o.x, y = o.y, T = { t: '#9c5a46', tL: '#b87158', tD: '#7a4334' };
      softShadow(g, x - 32, y - 2, 64, 4);
      wr(g, 'rgba(60,40,20,0.18)', x - 28, y - 40, 56, 38);
      for (const px of [-30, 24]) { wr(g, C.creamL, px + x, y - 42, 6, 42); wr(g, C.creamD, px + x + 5, y - 42, 1, 42); }
      wr(g, C.cream, x - 32, y - 44, 64, 3); wr(g, C.creamD, x - 32, y - 41, 64, 1);
      // telha: silhueta que sai da ponta e abre até o beiral (como o templo), frontão creme com moldura bordô
      const ay = y - 70, gh = 20, gb = 26;
      for (let i = 0; i < 26; i++) {
        const half = i <= gh ? Math.round(i * gb / gh) + 6 : gb + 6 + (i - gh) * 2;
        wr(g, i % 3 === 2 ? T.tD : T.t, x - half, ay + i, half * 2, 1); wr(g, T.tL, x - half, ay + i, 1, 1);
      }
      for (let i = 0; i <= gh; i++) {
        const half = Math.round(i * gb / gh);
        wr(g, '#8a2a22', x - half - 3, ay + i, half * 2 + 6, 1);
        if (half > 1) wr(g, i % 5 === 4 ? C.creamD : C.cream, x - half, ay + i, half * 2, 1);
      }
      wr(g, '#8a2a22', x - gb - 4, ay + gh + 1, gb * 2 + 8, 2); wr(g, WHITE, x - 1, ay - 3, 3, 3);
    },
  };

  // sobrado na beira da calçada, fechando o muro: térreo vermelho-escuro com portões de garagem, andar de cima branco
  // com janelas gradeadas, telhado de telha. o.x = borda esquerda, o.w = largura, o.y = pé (linha do muro).
  const sobrado = {
    box: (o) => [o.x, o.y - 60, o.w, 60],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, w = o.w, n = env.night;
      softShadow(g, x, y - 2, w, 4);
      if (o.plain) {
        // térreo branco com rodapé vermelho, janela de esquadria cinza e porta
        wr(g, '#f1eee8', x, y - 30, w, 30); wr(g, '#d9d5cc', x + w - 3, y - 30, 3, 30); wr(g, '#a9473a', x, y - 4, w, 4);
        wr(g, '#5b5b5b', x + 8, y - 24, 18, 13); wr(g, n ? '#ffd877' : '#4a5a68', x + 9, y - 23, 16, 11); wr(g, '#8a8a8a', x + 16, y - 23, 2, 11);
        wr(g, '#d6d1c5', x + 6, y - 11, 22, 2);
        wr(g, '#6b3e2a', x + w - 20, y - 24, 11, 20); wr(g, '#8a5238', x + w - 19, y - 23, 9, 19); wr(g, '#d4af37', x + w - 12, y - 14, 1, 2);
      } else {
        // térreo vermelho-escuro com dois portões de garagem
        wr(g, '#9c3c2d', x, y - 30, w, 30); wr(g, '#b54a38', x, y - 30, w, 1); wr(g, '#7a2c21', x, y - 3, w, 3);
        for (const gx of [x + 6, x + w / 2 + 3]) { const gw2 = w / 2 - 9; wr(g, '#7a2c21', gx, y - 25, gw2, 22); for (let c = 2; c < gw2; c += 3) wr(g, '#8e3427', gx + c, y - 24, 1, 21); }
      }
      // andar de cima branco com duas janelas gradeadas
      wr(g, '#f1eee8', x, y - 60, w, 30); wr(g, '#d9d5cc', x, y - 33, w, 3); wr(g, '#d9d5cc', x + w - 3, y - 60, 3, 30);
      for (const wx of [x + 10, x + w - 30]) {
        wr(g, '#5b5b5b', wx - 1, y - 53, 22, 16); wr(g, n ? '#ffd877' : '#4a5a68', wx, y - 52, 20, 14);
        if (o.plain) wr(g, '#8a8a8a', wx + 9, y - 52, 2, 14);
        else { for (let c = 2; c < 20; c += 3) wr(g, '#2e2e2e', wx + c, y - 52, 1, 14); wr(g, '#2e2e2e', wx, y - 46, 20, 1); } wr(g, '#d6d1c5', wx - 2, y - 37, 24, 2);
      }
      // telhado de telha (quatro águas, visto de frente)
      for (let i = 0; i < 14; i++) { const inset = Math.round((13 - i) * 1.2); wr(g, i % 3 === 2 ? '#a9472c' : '#c45a38', x - 4 + inset, y - 74 + i, w + 8 - inset * 2, 1); }
      wr(g, '#7e3520', x - 4, y - 61, w + 8, 1); wr(g, 'rgba(0,0,0,0.2)', x, y - 60, w, 2);
    },
  };

  Object.assign(WORLD_KINDS, { templo_shoshinji, muro_shoshinji, shoro, estatua, pinheiro, cobertura, sobrado, arvore_flor, arbusto_dourado });
})();
