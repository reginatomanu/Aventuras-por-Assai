'use strict';
// Igreja Tenrikyo Três Barras (Assaí), a partir das fotos enviadas (frente, laterais, pórtico de perto, jardim com o torii de
// pedra e o ipê-rosa com cicas). Geometria em TENRIKYO (cidade.js). Vista de frente, fachada para o SUL.
//  - Templo: paredes CREME com pilares cinza; duas fileiras de janelas de caixilho marrom-avermelhado com quadriculado
//    (as pequenas em cima, as grandes embaixo) e a porta-janela grande no meio.
//  - Em volta, a COBERTURA DE CONCRETO CINZA de beiral largo, levemente inclinada, com forro de madeira por baixo e as
//    pontas bem arrebitadas.
//  - Em cima, dois telhados de barro alaranjado: o grande, com o frontão de treliça avermelhada, e o menor na frente, com o
//    frontão branco; os dois com o enfeite branco (gegyo) e o ornamento na ponta da cumeeira.
//  - Pórtico na frente com cobertura de concreto cinza própria (mais baixa), pilares quadrados cinza e vigas que atravessam
//    e saem dos pilares; escadaria larga VERMELHA, gradil claro dos lados.
//  - Entorno: duas lanternas de pedra altas (tōrō) e cicas dos lados da escada, cascalho claro na frente, canteiros de
//    arbustos redondos, o caminho de cascalho até a estrada, a casa de telha ao lado, palmeiras, o torii de pedra no gramado, o ipê-rosa com cicas
//    e as árvores de copa larga.
//
// Âncora do templo: o.x = centro da fachada, o.y = pé da escadaria (px). Largura ~244 px, altura ~200 px.

(function () {
  const C = {
    tile: '#d8653a', tileL: '#ee8a5c', tileD: '#b24f2c', tileDD: '#7e3520',
    grey: '#8d9192', greyL: '#b0b4b4', greyD: '#6d7173', greyDD: '#55595b',
    soffit: '#7a5a3e', soffitL: '#96724f', soffitD: '#5c4330',
    wall: '#efe4c8', wallL: '#f7efdc', wallS: '#d8caa8',
    frame: '#5a2f1f', frameL: '#7a4430',
    pil: '#a39f96', pilL: '#c0bcb3', pilD: '#7f7b73',
    red: '#cc3a2e', redL: '#e25a4b', redD: '#9c2a21', redDD: '#7a1f18',
    grass: '#5fa548', grassL: '#7fbf5f', grassD: '#4a8a38',
    roxa: '#9c4a2c', roxaL: '#b25a36', roxaD: '#7e3a22',
    grav: '#b9b2a3', gravL: '#d3cdc0', gravD: '#958e80',
    stone: '#b4afa5', stoneL: '#cfcac0', stoneD: '#8a857c', stoneDD: '#6a665e',
  };

  // ---------------- chão: grama e o cascalho claro na frente do templo e no caminho até a estrada ----------------
  DECAL_DRAW.tenrikyo_chao = (g, d) => {
    if (typeof TENRIKYO === 'undefined' || !TENRIKYO) return;
    const K = TENRIKYO;
    wr(g, C.grass, d.x, d.y, d.w, d.h);
    grassArea(g, d.x, d.y, d.x + d.w, d.y + d.h, C.grass, true);   // manchas de tom, tufos e florzinhas (o cascalho e os canteiros vêm depois, por cima)
    for (let i = 0; i < 2600; i++) {
      const x = d.x + Math.floor(hash2(i, 1, 41) * d.w), y = d.y + Math.floor(hash2(i, 2, 41) * d.h);
      const h = hash2(i, 3, 41);
      if (h < 0.45) wr(g, C.grassD, x, y, 1, 1); else if (h < 0.75) wr(g, C.grassL, x, y, 1, 1);
      else { wr(g, C.grassD, x, y, 1, 2); wr(g, C.grassD, x + 2, y, 1, 2); wr(g, C.grassL, x + 1, y - 1, 1, 2); }
    }
    // cascalho claro: pátio na frente da escada e a faixa que desce até o terreiro
    for (const r of [K.grav, K.drive]) {
      const [gx, gy, gw, gh] = r;
      wr(g, C.grav, gx, gy, gw, gh);
      for (let i = 0; i < (gw * gh) / 6; i++) {
        const x = gx + Math.floor(hash2(i, gx, 47) * gw), y = gy + Math.floor(hash2(i, gy + 1, 47) * gh), h = hash2(i, 3, 47);
        wr(g, h < 0.45 ? C.gravD : h < 0.8 ? C.gravL : '#a59d8e', x, y, 1, 1);
      }
    }
    // canteiros com borda de grama mais escura dos dois lados da escada
    for (const r of K.beds) { const [bx, by, bw, bh] = r; wr(g, C.grassD, bx, by, bw, 1); wr(g, '#56983f', bx, by + 1, bw, bh - 1); wr(g, '#7a6a4a', bx, by + bh - 1, bw, 1); }
  };

  // ---------------- o templo ----------------
  const igreja_tenrikyo = {
    // prédio inteiro sólido, do chão (base vermelha) até o fundo (não se passa por trás do telhado). Livre só a escadaria
    // (x ±50 no pé) até a varanda: as laterais descem até o chão, senão dava para cruzar o templo por cima da base
    // na escadaria (pisável) o jogador fica na frente: sem isso o templo, ordenado pelo pé da escada, cobria quem sobe
    sortY: (o, px, py) => (Math.abs(px - o.x) < 50 && py > o.y - 60 && py <= o.y + 2 ? py - 1 : o.y),
    box: (o) => [[o.x - 112, o.y - 170, 62, 170], [o.x + 50, o.y - 170, 62, 170], [o.x - 50, o.y - 170, 100, 140]],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const glass = n ? '#ffd877' : '#3d4148', glassL = n ? '#fff0b8' : '#6f7883';

      // telhado de barro irimoya visto de frente: sai da ponta do frontão (as tábuas do frontão são a borda de cima) e,
      // abaixo da base do frontão, abre na saia de quatro águas até o beiral. Fiadas e canais de telha, bordas escuras.
      const roof = (apexY, gh, halfB, h, halfBot) => {
        const y0 = apexY;
        for (let i = 0; i < h; i++) {
          const half = i <= gh ? Math.round(i * halfB / gh) + 5 : Math.round(halfB + 5 + (halfBot - halfB - 5) * (i - gh) / (h - 1 - gh));
          wr(g, i % 3 === 2 ? C.tileD : C.tile, x - half, y0 + i, half * 2, 1);
          for (let cx = 2; cx < half - 2; cx += 4) { wr(g, C.tileD, x + cx, y0 + i, 1, 1); wr(g, C.tileD, x - cx - 1, y0 + i, 1, 1); }
          wr(g, C.tileDD, x - half, y0 + i, 2, 1); wr(g, C.tileL, x + half - 3, y0 + i, 1, 1); wr(g, C.tileDD, x + half - 2, y0 + i, 2, 1);
        }
      };
      // frontão triangular: tábuas de barro, miolo branco (frente) ou treliça avermelhada (o de trás), enfeite gegyo branco
      const gable = (apexY, h, halfB, red) => {
        for (let i = 0; i <= h; i++) {
          const half = Math.round(i * halfB / h);
          wr(g, C.tileDD, x - half - 4, apexY + i, half * 2 + 8, 1);
          wr(g, C.tile, x - half - 3, apexY + i, half * 2 + 6, 1); wr(g, C.tileL, x - half - 3, apexY + i, 1, 1);
          if (half > 1) wr(g, C.tileDD, x - half, apexY + i, half * 2, 1);
          if (half > 2) {
            wr(g, red ? '#a8513a' : C.wallL, x - half + 1, apexY + i, half * 2 - 2, 1);
            const lc = red ? '#8a3b28' : '#d6cdb8';
            for (let c = -half + 3; c < half - 2; c += 3) if ((i + c) % 2 === 0) wr(g, lc, x + c, apexY + i, 1, 1);
            if (i % 5 === 0) wr(g, lc, x - half + 2, apexY + i, half * 2 - 4, 1);
          }
        }
        // aba de telha na base do frontão
        wr(g, C.tileL, x - halfB - 5, apexY + h + 1, halfB * 2 + 10, 1); wr(g, C.tile, x - halfB - 5, apexY + h + 2, halfB * 2 + 10, 2); wr(g, C.tileDD, x - halfB - 5, apexY + h + 4, halfB * 2 + 10, 1);
        // gegyo: enfeite branco em leque pendurado sob a cumeeira
        const gy = apexY + 4;
        wr(g, '#fbfaf6', x - 1, gy, 3, 2); wr(g, '#fbfaf6', x - 4, gy + 2, 9, 2); wr(g, '#fbfaf6', x - 6, gy + 4, 4, 2); wr(g, '#fbfaf6', x + 3, gy + 4, 4, 2);
        wr(g, '#fbfaf6', x - 7, gy + 6, 2, 2); wr(g, '#fbfaf6', x + 6, gy + 6, 2, 2); wr(g, '#e6e1d6', x - 1, gy + 4, 3, 4); wr(g, '#e6e1d6', x, gy + 8, 1, 2);
      };
      // ornamento de barro na ponta da cumeeira (onigawara alto, com chifres)
      // assentado sobre a ponta do frontão (ay = ponta), com a base larga encaixada nas tábuas
      const oni = (ay, big) => {
        const w = big ? 9 : 7, hh = big ? 9 : 7, l = x - (w >> 1);
        wr(g, C.tileDD, l - 1, ay - hh + 3, w + 2, hh); wr(g, C.tile, l, ay - hh + 4, w, hh - 3); wr(g, C.tileL, l, ay - hh + 4, 2, 2);
        wr(g, C.tileDD, l - 2, ay - hh, 2, 4); wr(g, C.tileDD, l + w, ay - hh, 2, 4);          // chifres
        wr(g, C.tileDD, l - 3, ay - hh - 1, 2, 2); wr(g, C.tileDD, l + w + 1, ay - hh - 1, 2, 2);
        wr(g, C.wallL, x - 1, ay - hh + 6, 2, 2);
      };
      // cobertura de concreto cinza: laje inclinada, borda escura, forro de madeira, pontas bem arrebitadas
      const canopy = (y0, topHalf, botHalf, h, soffitH) => {
        for (let i = 0; i < h; i++) {
          const half = Math.round(topHalf + (botHalf - topHalf) * i / (h - 1));
          wr(g, i === 0 ? C.greyL : (i < h * 0.5 ? C.grey : '#7f8385'), x - half, y0 + i, half * 2, 1);
        }
        wr(g, C.greyDD, x - botHalf, y0 + h, botHalf * 2, 2);                      // testeira
        for (let j = 0; j < soffitH; j++) {                                          // forro de madeira por baixo
          const half = botHalf - 3 - j * 2;
          wr(g, j % 2 ? C.soffitD : C.soffit, x - half, y0 + h + 2 + j, half * 2, 1);
          for (let c = -half + 2; c < half; c += 5) wr(g, C.soffitL, x + c, y0 + h + 2 + j, 1, 1);
        }
        wr(g, 'rgba(0,0,0,0.22)', x - botHalf + 8, y0 + h + 2 + soffitH, botHalf * 2 - 16, 3);
        // pontas arrebitadas: a borda sobe em curva nos últimos 14 px e passa um pouco do beiral
        for (const s of [-1, 1]) for (let k = 0; k < 14; k++) {
          const lift = Math.round(((14 - k) * (14 - k)) / 28), px = s < 0 ? x - botHalf - 2 + k : x + botHalf + 1 - k;
          wr(g, k < 2 ? C.greyD : C.grey, px, y0 + h - lift - 1, 1, lift + 1); wr(g, C.greyDD, px, y0 + h, 1, 2); wr(g, C.greyL, px, y0 + h - lift - 2, 1, 1);
        }
      };
      const pillar = (px, top, bot, w) => { wr(g, C.pil, px, top, w, bot - top); wr(g, C.pilL, px, top, 1, bot - top); wr(g, C.pilD, px + w - 1, top, 1, bot - top); wr(g, C.pilD, px - 1, bot - 2, w + 2, 2); };
      // janela de caixilho marrom com quadriculado
      const win = (wx, wy, w, h, cols, rows) => {
        wr(g, C.frame, wx, wy, w, h); wr(g, glass, wx + 1, wy + 1, w - 2, h - 2);
        wr(g, glassL, wx + 1, wy + 1, Math.max(1, Math.floor(w / 4)), Math.floor(h / 3));
        for (let c = 1; c < cols; c++) wr(g, C.frameL, wx + Math.round(c * w / cols), wy + 1, 1, h - 2);
        for (let r = 1; r < rows; r++) wr(g, C.frameL, wx + 1, wy + Math.round(r * h / rows), w - 2, 1);
        wr(g, C.wallS, wx - 1, wy + h, w + 2, 1);
      };

      softShadow(g, x - 112, y - 4, 226, 6);
      // salão: paredes creme, janelas pequenas em cima e grandes embaixo, pilares cinza
      wr(g, C.wall, x - 100, y - 108, 200, 82); wr(g, C.wallS, x - 100, y - 30, 200, 4); wr(g, C.wallS, x + 96, y - 108, 4, 82);
      wr(g, C.wallS, x - 100, y - 82, 200, 1);
      for (const wx of [-94, -76, 54, 72]) { win(x + wx, y - 102, 14, 13, 3, 2); win(x + wx - 1, y - 74, 16, 40, 3, 4); }
      for (const px of [-102, -56, 51, 97]) pillar(x + px, y - 108, y - 26, 5);
      // varanda: base vermelha
      wr(g, C.redL, x - 108, y - 28, 216, 2); wr(g, C.red, x - 108, y - 26, 216, 8); wr(g, C.redD, x - 108, y - 18, 216, 14); wr(g, C.redDD, x - 108, y - 4, 216, 2);
      // telhados de barro: o grande (frontão de treliça avermelhada) e o da frente (frontão branco)
      // o grande atrás (frontão inteiro à mostra) e o da frente, que começa logo abaixo da base do frontão de trás
      roof(y - 186, 30, 38, 68, 110);
      gable(y - 186, 30, 38, true);
      oni(y - 186, true);
      roof(y - 152, 24, 28, 34, 66);
      gable(y - 152, 24, 28, false);
      oni(y - 152, false);
      // cobertura cinza do salão
      canopy(y - 120, 108, 120, 8, 3);
      // pórtico: parede do fundo com a porta-janela grande e duas janelas, pilares cinza e vigas
      wr(g, 'rgba(60,40,20,0.12)', x - 70, y - 98, 140, 70);
      win(x - 24, y - 76, 48, 48, 6, 5); wr(g, C.frame, x - 1, y - 75, 2, 46);
      win(x - 50, y - 72, 16, 34, 3, 4); win(x + 34, y - 72, 16, 34, 3, 4);
      wr(g, '#3b2a20', x - 4, y - 46, 2, 4); wr(g, '#3b2a20', x + 2, y - 46, 2, 4);
      for (const px of [-70, -31, 25, 64]) pillar(x + px, y - 96, y - 26, 6);
      // vigas: uma comprida atravessando os pilares e as curtas (em T) que saem para os lados
      wr(g, C.pilL, x - 78, y - 86, 156, 1); wr(g, C.pil, x - 78, y - 85, 156, 3); wr(g, C.pilD, x - 78, y - 82, 156, 1);
      for (const [a, b] of [[-80, -22], [16, 74]]) { wr(g, C.pil, x + a, y - 68, b - a, 3); wr(g, C.pilL, x + a, y - 68, b - a, 1); wr(g, C.pilD, x + a, y - 65, b - a, 1); }
      // cobertura cinza do pórtico (mais baixa, na frente)
      canopy(y - 104, 62, 76, 8, 4);
      // escadaria vermelha larga
      for (let s = 0; s < 7; s++) {
        const sy = y - 26 + s * 4 - 2, hw = 44 + s;
        wr(g, C.redL, x - hw, sy, hw * 2, 1); wr(g, C.red, x - hw, sy + 1, hw * 2, 2); wr(g, C.redD, x - hw, sy + 3, hw * 2, 1);
      }
      // gradil claro na beira da varanda, dos dois lados da escada
      for (const [a, b] of [[-108, -46], [46, 108]]) {
        wr(g, '#e6e8e8', x + a, y - 38, b - a, 1); wr(g, '#b8bdc0', x + a, y - 37, b - a, 1); wr(g, '#b8bdc0', x + a, y - 28, b - a, 1);
        for (let c = a; c <= b; c += 2) wr(g, c % 4 ? '#d6d9da' : '#aab0b4', x + c, y - 36, 1, 8);
      }
    },
    lights: (o, env) => env.night ? [
      { x: o.x, y: o.y - 52, r: 60 }, { x: o.x - 78, y: o.y - 60, r: 28 }, { x: o.x + 78, y: o.y - 60, r: 28 },
    ] : [],
  };

  // lanterna de pedra alta (tōrō) dos lados da escada: base, coluna, prato, caixa de luz, chapéu de pontas viradas e pináculo
  const toro = {
    box: (o) => [o.x - 5, o.y - 4, 10, 4],
    draw: (g, o, env) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 8, y - 1, 16, 3);
      wr(g, C.stoneD, x - 6, y - 4, 12, 4); wr(g, C.stone, x - 5, y - 6, 10, 2);
      wr(g, C.stone, x - 2, y - 22, 5, 16); wr(g, C.stoneL, x - 2, y - 22, 1, 16); wr(g, C.stoneD, x + 2, y - 22, 1, 16);
      wr(g, C.stoneD, x - 5, y - 25, 11, 3); wr(g, C.stoneL, x - 5, y - 25, 11, 1);
      wr(g, C.stone, x - 4, y - 33, 9, 8); wr(g, env.night ? '#ffd877' : C.stoneDD, x - 2, y - 31, 5, 5); wr(g, C.stoneD, x, y - 31, 1, 5);
      for (let i = 0; i < 4; i++) wr(g, i === 0 ? C.stoneL : C.stone, x - 8 + i, y - 37 + i, 17 - i * 2, 1);
      wr(g, C.stoneD, x - 9, y - 35, 2, 1); wr(g, C.stoneD, x + 8, y - 35, 2, 1);
      wr(g, C.stone, x - 2, y - 40, 5, 3); wr(g, C.stoneL, x - 1, y - 43, 3, 3); wr(g, C.stoneD, x, y - 45, 1, 2);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 29, r: 18, k: 0.6 }] : [],
  };

  // torii de pedra (concreto) no gramado, com manchas de tempo; passa-se por baixo
  const torii_pedra = {
    box: (o) => [[o.x - 34, o.y - 4, 8, 4], [o.x + 26, o.y - 4, 8, 4]],
    draw: (g, o) => {
      const x = o.x, y = o.y, s = '#a19c91', sl = '#bdb8ad', sd = '#7d786e', st = '#8f8a7c';
      softShadow(g, x - 38, y - 2, 76, 4);
      for (const px of [x - 33, x + 27]) {
        wr(g, s, px, y - 66, 6, 66); wr(g, sl, px, y - 66, 1, 66); wr(g, sd, px + 5, y - 66, 1, 66);
        for (let k = 0; k < 6; k++) wr(g, st, px + 1 + (k % 3), y - 60 + k * 9, 2, 3);
        wr(g, sd, px - 2, y - 6, 10, 6); wr(g, s, px - 2, y - 6, 10, 1);
      }
      // nuki (viga de baixo) passando dos pilares
      wr(g, s, x - 40, y - 54, 80, 4); wr(g, sl, x - 40, y - 54, 80, 1); wr(g, sd, x - 40, y - 51, 80, 1);
      wr(g, s, x - 2, y - 64, 5, 10); wr(g, sd, x + 2, y - 64, 1, 10);
      // kasagi (viga de cima) com as pontas levemente curvas para cima
      for (let i = 0; i < 6; i++) wr(g, i === 0 ? sl : (i > 3 ? sd : s), x - 46, y - 70 + i, 92, 1);
      for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) wr(g, k < 2 ? sd : s, sx < 0 ? x - 46 - k : x + 45 + k, y - 70 - Math.floor(k / 2), 1, 4);
      wr(g, st, x - 30, y - 66, 8, 1); wr(g, st, x + 12, y - 67, 10, 1);
    },
  };

  // ipê-rosa florido (foto do jardim com as cicas)
  const ipe_rosa = {
    box: (o) => [o.x - 3, o.y - 4, 6, 4],
    draw: (g, o) => {
      const x = o.x, y = o.y, v = (n) => hash2(o.x, n, 93);
      softShadow(g, x - 22, y - 3, 44, 6);
      for (let i = 0; i < 24; i++) wr(g, i % 3 ? '#e78fbf' : '#f6c2dc', x - 26 + Math.floor(v(i) * 52), y - 4 + Math.floor(v(i + 30) * 9), 1, 1);
      wr(g, '#4a3526', x - 2, y - 34, 4, 34); wr(g, '#6b4c35', x - 2, y - 34, 1, 34);
      for (let k = 0; k < 10; k++) { wr(g, '#4a3526', x - 2 - k, y - 26 - k, 2, 2); wr(g, '#4a3526', x + 1 + k, y - 28 - k, 2, 2); }
      const blobs = [[-16, -40, 9], [15, -42, 9], [-6, -52, 10], [8, -54, 9], [0, -44, 10], [-20, -48, 6], [20, -50, 6], [0, -60, 7]];
      blobs.forEach(([bx, by, r], i) => {
        pxCircle(g, x + bx, y + by, r, '#b8508f');
        pxCircle(g, x + bx - 1, y + by - 1, r - 2, '#d871ad');
        for (let k = 0; k < r * 2; k++) wr(g, k % 3 ? '#f2a6cf' : '#fbd3e7', x + bx - r + 1 + Math.floor(v(i * 20 + k) * (r * 2 - 2)), y + by - r + 1 + Math.floor(v(i * 20 + k + 9) * (r * 2 - 2)), 1, 1);
      });
      for (let k = 0; k < 5; k++) wr(g, '#5a4332', x - 12 + k * 6, y - 46 + (k % 2) * 4, 1, 3);
    },
  };

  // casa de alvenaria branca com telhado de barro de quatro águas (ao lado do templo, fotos de frente e do pórtico)
  const casa_tenrikyo = {
    box: (o) => [o.x, o.y - 48, o.w, 48],   // a casa inteira, até o fundo do telhado (não se anda por trás dela)
    draw: (g, o, env) => {
      const x = o.x, y = o.y, w = o.w, n = env.night;
      softShadow(g, x - 2, y - 2, w + 6, 4);
      wr(g, '#f4f2ec', x, y - 30, w, 30); wr(g, '#ddd9cf', x, y - 4, w, 4); wr(g, '#ddd9cf', x + w - 3, y - 30, 3, 30);
      // porta perto da ponta direita; as janelas se espalham por igual no trecho de parede antes dela (nunca por baixo)
      const dx = x + w - 22;
      wr(g, '#e2ded4', dx - 1, y - 25, 12, 21); wr(g, C.frame, dx, y - 24, 10, 20); wr(g, C.frameL, dx + 1, y - 23, 8, 19);
      wr(g, C.frame, dx + 4, y - 23, 1, 19); wr(g, '#d4af37', dx + 7, y - 14, 1, 2); wr(g, '#c9c3b6', dx - 2, y - 4, 14, 1);
      const ww = 14, wh = 11, span = dx - 6 - (x + 6), nW = Math.max(1, Math.floor((span + 8) / (ww + 8)));
      const gap = (span - nW * ww) / (nW + 1);
      for (let i = 0; i < nW; i++) {
        const wx = Math.round(x + 6 + gap + i * (ww + gap)), wy = y - 23;
        wr(g, '#ffffff', wx - 1, wy - 1, ww + 2, wh + 2);                        // moldura branca
        wr(g, C.frame, wx, wy, ww, wh); wr(g, n ? '#ffd877' : '#5f7a8f', wx + 1, wy + 1, ww - 2, wh - 2);
        wr(g, n ? '#fff0b8' : '#8fa6b8', wx + 1, wy + 1, 3, 3);               // reflexo
        wr(g, C.frameL, wx + (ww >> 1), wy + 1, 1, wh - 2); wr(g, C.frameL, wx + 1, wy + 5, ww - 2, 1);   // cruz do caixilho
        wr(g, '#d6d1c5', wx - 2, wy + wh + 1, ww + 4, 2);                        // peitoril
      }
      const top = y - 52, h = 24;
      for (let i = 0; i < h; i++) {
        const inset = Math.round((h - 1 - i) * 0.9);
        wr(g, i % 3 === 2 ? '#a9472c' : '#c45a38', x - 6 + inset, top + i, w + 12 - inset * 2, 1);
        for (let c = x - 4 + inset; c < x + w + 6 - inset; c += 4) wr(g, '#a9472c', c, top + i, 1, 1);
      }
      wr(g, '#d8774f', x + 15, top, w - 30, 1);
      wr(g, C.tileDD, x - 6, top + h - 1, w + 12, 1); wr(g, 'rgba(0,0,0,0.2)', x, top + h, w, 3);
    },
  };

  // pedra grande de canto (foto lateral)
  const pedra_grande = {
    box: (o) => [o.x - 10, o.y - 5, 20, 5],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 13, y - 2, 26, 4);
      for (let j = 0; j < 14; j++) {
        const t = j / 14, half = Math.round(14 * Math.sqrt(1 - (2 * t - 1) ** 2 * 0.85));
        wr(g, t < 0.3 ? '#8a7a6c' : t < 0.75 ? '#6f6256' : '#544a40', x - half, y - 14 + j, half * 2, 1);
        wr(g, '#4a4038', x + half - 2, y - 14 + j, 2, 1);
      }
      wr(g, '#a3968a', x - 6, y - 12, 6, 1);
    },
  };

  Object.assign(WORLD_KINDS, { igreja_tenrikyo, toro, torii_pedra, ipe_rosa, casa_tenrikyo, pedra_grande });
})();
