'use strict';
// Templo Budista Shoshinji (Assaí), a partir das fotos (assets/fotos/budista.jpg e assets/places/shoshinji.jpg).
// Geometria em BUDISTA (cidade.js). Vista de frente, fachada para o SUL.
//  - Muro na calçada: pedras pretas com rejunte branco, faixa creme por cima e gradil cinza; portão de grade aberto entre
//    dois pilares creme com a plaquinha escura e o capitel em forma de lanterna; escadinha de tijolo vermelho que avança
//    na calçada vermelha.
//  - Templo de madeira creme (tábuas na horizontal), pilares e caixilhos marrom-escuros, base de tijolo; telhado de barro
//    terracota em várias águas, com o frontão grande de tábuas creme (moldura de barro e enfeite branco na ponta), o
//    beiral corrido da varanda e o frontão menor da entrada sobre a placa branca.
//  - Dois quiosques nos cantos: telhado de barro de quatro águas sobre pilares de madeira escura.
// As plaquinhas dos pilares levam só traços brancos: o texto real não foi transcrito.
//
// Âncora do templo: o.x = centro da fachada, o.y = pé da base (px). Largura ~224 px, altura ~176 px.

(function () {
  const C = {
    tile: '#b9583b', tileL: '#d4744f', tileD: '#94432f', tileDD: '#6b2e21',
    cream: '#ecdcb6', creamL: '#f7ecd2', creamD: '#cdb98f', creamDD: '#b09c74',
    wood: '#4a2a1c', woodL: '#6e4029', woodD: '#33190f',
    brick: '#b4533f', brickL: '#cc6a52', brickD: '#8e3e2f', brickDD: '#6e2f24',
    walk: '#b84a3a', walkL: '#cc5f4d', walkD: '#9a3b2e',
    stone: '#2a2c31', stoneL: '#3c3f46', grout: '#e9e6df',
    grass: '#5fa548', grassL: '#7fbf5f', grassD: '#4a8a38',
    iron: '#8e959b', ironL: '#b4bbc0', ironD: '#61686e',
  };

  // ---------------- chão: grama do jardim, caminho de tijolo, escadinha do portão e calçada vermelha ----------------
  DECAL_DRAW.budista_chao = (g, d) => {
    if (typeof BUDISTA === 'undefined' || !BUDISTA) return;
    const K = BUDISTA, cx = K.cx, wy = K.wallY;
    wr(g, C.grass, d.x, d.y, d.w, d.h);
    grassArea(g, d.x, d.y, d.x + d.w, wy, C.grass, true);
    for (let i = 0; i < 2200; i++) {
      const x = d.x + Math.floor(hash2(i, 1, 51) * d.w), y = d.y + Math.floor(hash2(i, 2, 51) * (wy - d.y));
      const h = hash2(i, 3, 51);
      wr(g, h < 0.5 ? C.grassD : C.grassL, x, y, 1, 1);
    }
    // canteiros mais escuros ao pé do muro, por dentro
    wr(g, '#4f8f3c', d.x, wy - 40, d.w, 22);
    for (let i = 0; i < 500; i++) wr(g, hash2(i, 4, 52) < 0.5 ? '#3f7a30' : '#6aa84f', d.x + Math.floor(hash2(i, 5, 52) * d.w), wy - 40 + Math.floor(hash2(i, 6, 52) * 22), 1, 1);
    // caminho de tijolo do portão até o templo (fiadas desencontradas)
    const [px, py, pw, ph] = K.path;
    wr(g, C.brick, px, py, pw, ph);
    for (let r = 0; r * 4 < ph; r++) {
      wr(g, C.brickD, px, py + r * 4 + 3, pw, 1);
      for (let c = (r % 2) * 4; c < pw; c += 8) wr(g, C.brickD, px + c, py + r * 4, 1, 3);
    }
    wr(g, C.brickDD, px - 1, py, 1, ph); wr(g, C.brickDD, px + pw, py, 1, ph);
    // calçada vermelha com juntas e o meio-fio
    const [, sy, , sh] = K.walk;
    wr(g, C.walk, d.x, sy, d.w, sh);
    for (let r = 0; r * 8 < sh; r++) {
      wr(g, C.walkD, d.x, sy + r * 8, d.w, 1);
      for (let c = (r % 2) * 8; c < d.w; c += 16) wr(g, C.walkD, d.x + c, sy + r * 8, 1, 8);
    }
    for (let i = 0; i < 400; i++) wr(g, hash2(i, 7, 53) < 0.5 ? C.walkL : C.walkD, d.x + Math.floor(hash2(i, 8, 53) * d.w), sy + Math.floor(hash2(i, 9, 53) * sh), 1, 1);
    wr(g, '#d6d3cd', d.x, sy + sh - 3, d.w, 2); wr(g, '#9e9a92', d.x, sy + sh - 1, d.w, 1);
    // escadinha de tijolo: sobe pelo vão do portão e avança na calçada, cada degrau mais largo embaixo
    for (let s = 0; s < 11; s++) {
      const yy = wy - 32 + s * 5, hw = s < 6 ? K.gate : K.gate + 4 + (s - 6) * 3;
      wr(g, C.brickL, cx - hw, yy, hw * 2, 1); wr(g, C.brick, cx - hw, yy + 1, hw * 2, 3); wr(g, C.brickD, cx - hw, yy + 4, hw * 2, 1);
      if (s >= 6) { wr(g, C.brickDD, cx - hw, yy, 1, 5); wr(g, C.brickDD, cx + hw - 1, yy, 1, 5); }
    }
  };

  // ---------------- o templo ----------------
  const templo_shoshinji = {
    box: (o) => [o.x - 112, o.y - 112, 224, 110],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const glass = n ? '#ffd877' : '#3a3530', glassL = n ? '#fff0b8' : '#6b625a';

      // telhado de barro irimoya visto de frente (mesmo traçado da Tenrikyo): sai da ponta do frontão e, abaixo dele,
      // abre na saia de quatro águas até o beiral
      const roof = (apexY, gh, halfB, h, halfBot) => {
        for (let i = 0; i < h; i++) {
          const half = i <= gh ? Math.round(i * halfB / gh) + 5 : Math.round(halfB + 5 + (halfBot - halfB - 5) * (i - gh) / (h - 1 - gh));
          wr(g, i % 3 === 2 ? C.tileD : C.tile, x - half, apexY + i, half * 2, 1);
          for (let c = 2; c < half - 2; c += 4) { wr(g, C.tileD, x + c, apexY + i, 1, 1); wr(g, C.tileD, x - c - 1, apexY + i, 1, 1); }
          wr(g, C.tileDD, x - half, apexY + i, 2, 1); wr(g, C.tileL, x + half - 3, apexY + i, 1, 1); wr(g, C.tileDD, x + half - 2, apexY + i, 2, 1);
        }
        wr(g, C.tileDD, x - halfBot, apexY + h, halfBot * 2, 1); wr(g, 'rgba(0,0,0,0.25)', x - halfBot + 4, apexY + h + 1, halfBot * 2 - 8, 3);
      };
      // frontão de tábuas creme na vertical, moldura de barro, viga na base e o enfeite branco na ponta
      const gable = (apexY, h, halfB) => {
        for (let i = 0; i <= h; i++) {
          const half = Math.round(i * halfB / h);
          wr(g, C.tileDD, x - half - 4, apexY + i, half * 2 + 8, 1);
          wr(g, C.tile, x - half - 3, apexY + i, half * 2 + 6, 1); wr(g, C.tileL, x - half - 3, apexY + i, 1, 1);
          if (half > 2) {
            wr(g, C.creamL, x - half + 1, apexY + i, half * 2 - 2, 1);
            for (let c = -half + 3; c < half - 1; c += 4) wr(g, C.creamD, x + c, apexY + i, 1, 1);
          }
        }
        wr(g, C.woodL, x - halfB, apexY + h - 2, halfB * 2, 2); wr(g, C.wood, x - halfB, apexY + h, halfB * 2, 1);
        const gy = apexY + 5;   // enfeite branco em leque
        wr(g, '#fbfaf6', x - 1, gy, 3, 2); wr(g, '#fbfaf6', x - 4, gy + 2, 9, 2); wr(g, '#fbfaf6', x - 5, gy + 4, 3, 2); wr(g, '#fbfaf6', x + 3, gy + 4, 3, 2);
        wr(g, '#e6e1d6', x, gy + 4, 1, 4);
      };
      const oni = (ay, w) => {   // ornamento de barro na ponta da cumeeira
        const l = x - (w >> 1);
        wr(g, C.tileDD, l - 1, ay - w + 2, w + 2, w); wr(g, C.tile, l, ay - w + 3, w, w - 3); wr(g, C.tileL, l, ay - w + 3, 2, 2);
        wr(g, C.tileDD, l - 2, ay - w - 1, 2, 3); wr(g, C.tileDD, l + w, ay - w - 1, 2, 3);
      };
      const post = (px, top, bot) => { wr(g, C.wood, px, top, 4, bot - top); wr(g, C.woodL, px, top, 1, bot - top); wr(g, C.woodD, px + 3, top, 1, bot - top); };
      const win = (wx, wy, w, h) => {   // janela de caixilho marrom com vidro em quadros
        wr(g, C.wood, wx, wy, w, h); wr(g, glass, wx + 1, wy + 1, w - 2, h - 2);
        wr(g, glassL, wx + 1, wy + 1, 2, Math.floor(h / 3));
        wr(g, C.woodL, wx + (w >> 1), wy + 1, 1, h - 2); wr(g, C.woodL, wx + 1, wy + (h >> 1), w - 2, 1);
        wr(g, C.creamDD, wx - 1, wy + h, w + 2, 1);
      };

      softShadow(g, x - 114, y - 4, 228, 6);
      // telhado principal com o frontão grande
      roof(y - 172, 40, 44, 96, 110);
      gable(y - 172, 40, 44);
      oni(y - 172, 9);
      // paredes de tábuas creme
      wr(g, C.cream, x - 100, y - 74, 200, 62);
      for (let r = y - 72; r < y - 12; r += 3) wr(g, C.creamD, x - 100, r, 200, 1);
      wr(g, C.creamDD, x + 96, y - 74, 4, 62);
      for (const wx of [-88, -62, 46, 72]) win(x + wx, y - 54, 16, 22);
      // porta de vidro de duas folhas no meio
      wr(g, C.wood, x - 20, y - 52, 40, 40); wr(g, glass, x - 18, y - 50, 17, 38); wr(g, glass, x + 1, y - 50, 17, 38);
      wr(g, glassL, x - 17, y - 49, 3, 12); wr(g, glassL, x + 2, y - 49, 3, 12);
      for (const k of [-10, 9]) wr(g, C.woodL, x + k, y - 50, 1, 38);
      wr(g, '#d4af37', x - 3, y - 32, 1, 3); wr(g, '#d4af37', x + 2, y - 32, 1, 3);
      for (const px of [-102, -72, -34, 30, 68, 98]) post(x + px, y - 74, y - 12);
      // base de tijolo com três degraus no meio
      wr(g, C.brickL, x - 104, y - 12, 208, 1); wr(g, C.brick, x - 104, y - 11, 208, 8); wr(g, C.brickD, x - 104, y - 3, 208, 3);
      for (let c = x - 104; c < x + 104; c += 8) wr(g, C.brickD, c, y - 11, 1, 4);
      for (let s = 0; s < 3; s++) { const hw = 22 + s * 3, sy = y - 12 + s * 4; wr(g, C.brickL, x - hw, sy, hw * 2, 1); wr(g, C.brick, x - hw, sy + 1, hw * 2, 2); wr(g, C.brickD, x - hw, sy + 3, hw * 2, 1); }
      // beiral corrido da varanda (mais largo que o salão)
      for (let i = 0; i < 12; i++) {
        const half = 100 + i, yy = y - 92 + i;
        wr(g, i === 0 ? C.tileL : (i % 3 === 2 ? C.tileD : C.tile), x - half, yy, half * 2, 1);
        for (let c = -half + 2; c < half; c += 4) wr(g, C.tileD, x + c, yy, 1, 1);
        wr(g, C.tileDD, x - half, yy, 2, 1); wr(g, C.tileDD, x + half - 2, yy, 2, 1);
      }
      wr(g, C.wood, x - 111, y - 80, 222, 2); wr(g, 'rgba(0,0,0,0.22)', x - 100, y - 78, 200, 4);
      // entrada: telhadinho com o frontão menor, a placa branca e os dois pilares da varanda
      roof(y - 118, 18, 24, 32, 40);
      gable(y - 118, 18, 24);
      oni(y - 118, 7);
      for (const px of [-36, 32]) post(x + px, y - 86, y - 12);
      wr(g, C.wood, x - 30, y - 82, 60, 9); wr(g, '#fbfaf6', x - 28, y - 81, 56, 7);
      for (let c = -24; c < 24; c += 5) wr(g, '#2b2b2b', x + c, y - 79, 3, 3);   // letreiro (só traços: texto não transcrito)
    },
    lights: (o, env) => env.night ? [
      { x: o.x, y: o.y - 34, r: 54 }, { x: o.x - 76, y: o.y - 44, r: 24 }, { x: o.x + 76, y: o.y - 44, r: 24 },
    ] : [],
  };

  // ---------------- muro da frente com o portão ----------------
  // o.x = centro do portão, o.y = pé do muro (linha da calçada). Ocupa a largura toda da cena; livre só o vão da escadinha.
  const muro_shoshinji = {
    box: (o) => {
      const gw = BUDISTA ? BUDISTA.gate : 20, W = WORLD_MW * TILE;
      return [[0, o.y - 12, o.x - gw, 12], [o.x + gw, o.y - 12, W - o.x - gw, 12]];
    },
    draw: (g, o, env) => {
      const x = o.x, y = o.y, gw = BUDISTA ? BUDISTA.gate : 20, W = WORLD_MW * TILE;
      const piece = (x0, x1) => {
        // pedras pretas irregulares com rejunte branco
        wr(g, C.grout, x0, y - 24, x1 - x0, 24);
        for (let r = 0; r < 4; r++) for (let c = x0 + (r % 2 ? -4 : 0); c < x1; c += 9) {
          const w = 7 + Math.floor(hash2(c, r, 61) * 3) - 1, sx = Math.max(x0, c + 1), ex = Math.min(x1, c + 1 + w);
          if (ex > sx) { wr(g, C.stone, sx, y - 23 + r * 6, ex - sx, 5); if (hash2(c, r, 62) < 0.4) wr(g, C.stoneL, sx, y - 23 + r * 6, Math.min(3, ex - sx), 1); }
        }
        // faixa creme com o rebaixo e a pingadeira
        wr(g, C.creamL, x0, y - 32, x1 - x0, 1); wr(g, C.cream, x0, y - 31, x1 - x0, 6); wr(g, C.creamD, x0, y - 26, x1 - x0, 2);
        for (let c = x0 + 6; c < x1 - 4; c += 24) wr(g, C.creamD, c, y - 30, 1, 4);
        // gradil cinza
        wr(g, C.ironL, x0, y - 42, x1 - x0, 1); wr(g, C.iron, x0, y - 41, x1 - x0, 1);
        for (let c = x0 + 1; c < x1; c += 3) wr(g, c % 2 ? C.iron : C.ironD, c, y - 40, 1, 8);
        wr(g, C.ironD, x0, y - 35, x1 - x0, 1);
        softShadow(g, x0, y - 1, x1 - x0, 3);
      };
      piece(0, x - gw); piece(x + gw, W);
      // folhas do portão de grade, abertas para dentro (vistas de lado, encostadas nos pilares)
      for (const s of [-1, 1]) {
        const gx = s < 0 ? x - gw + 1 : x + gw - 7;
        wr(g, C.ironD, gx, y - 50, 6, 1); wr(g, C.ironD, gx, y - 34, 6, 1);
        for (let c = 0; c < 6; c += 2) wr(g, C.iron, gx + c, y - 50, 1, 17);
      }
      // pilares creme do portão: plaquinha escura com traços brancos e o capitel em forma de lanterna
      for (const s of [-1, 1]) {
        const px = s < 0 ? x - gw - 8 : x + gw;
        wr(g, C.cream, px, y - 52, 8, 52); wr(g, C.creamL, px, y - 52, 1, 52); wr(g, C.creamDD, px + 7, y - 52, 1, 52);
        wr(g, C.creamD, px - 1, y - 4, 10, 4);
        wr(g, '#1f1f22', px + 2, y - 46, 4, 16); for (let k = 0; k < 5; k++) wr(g, '#e8e8e8', px + 3, y - 44 + k * 3, 2, 1);
        wr(g, C.creamD, px - 1, y - 54, 10, 2);
        wr(g, '#f5f2ea', px + 1, y - 60, 6, 6); wr(g, env.night ? '#ffd877' : '#d9d3c4', px + 2, y - 58, 4, 3);
        wr(g, '#3a3a3a', px - 1, y - 62, 10, 2); wr(g, '#3a3a3a', px + 2, y - 64, 4, 2); wr(g, '#3a3a3a', px + 3, y - 66, 2, 2);
      }
    },
    lights: (o, env) => {
      if (!env.night) return [];
      const gw = BUDISTA ? BUDISTA.gate : 20;
      return [{ x: o.x - gw - 4, y: o.y - 57, r: 14, k: 0.6 }, { x: o.x + gw + 4, y: o.y - 57, r: 14, k: 0.6 }];
    },
  };

  // ---------------- quiosque: telhado de barro de quatro águas sobre pilares de madeira escura ----------------
  const quiosque = {
    box: (o) => [o.x - 20, o.y - 22, 40, 20],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 24, y - 3, 48, 5);
      // piso de tijolo
      wr(g, C.brickD, x - 22, y - 26, 44, 24); wr(g, C.brick, x - 21, y - 25, 42, 20);
      for (let r = 0; r < 5; r++) wr(g, C.brickD, x - 21, y - 22 + r * 4, 42, 1);
      wr(g, C.brickDD, x - 22, y - 4, 44, 2);
      // pilares do fundo (mais curtos) e da frente, com a mão-francesa sob o beiral
      for (const px of [-15, 12]) { wr(g, C.woodD, x + px, y - 44, 3, 20); }
      for (const px of [-19, 16]) { wr(g, C.wood, x + px, y - 42, 4, 38); wr(g, C.woodL, x + px, y - 42, 1, 38); wr(g, C.wood, x + px + (px < 0 ? 4 : -3), y - 42, 3, 2); }
      wr(g, C.wood, x - 20, y - 44, 40, 3); wr(g, C.woodL, x - 20, y - 44, 40, 1);
      // telhado de quatro águas: pirâmide com as pontas do beiral levemente viradas
      const top = y - 68, h = 24;
      for (let i = 0; i < h; i++) {
        const half = 3 + Math.round(i * 25 / (h - 1));
        wr(g, i % 3 === 2 ? C.tileD : C.tile, x - half, top + i, half * 2, 1);
        for (let c = 2; c < half - 1; c += 4) { wr(g, C.tileD, x + c, top + i, 1, 1); wr(g, C.tileD, x - c - 1, top + i, 1, 1); }
        wr(g, C.tileDD, x - half, top + i, 1, 1); wr(g, C.tileL, x + half - 2, top + i, 1, 1); wr(g, C.tileDD, x + half - 1, top + i, 1, 1);
      }
      wr(g, C.tileL, x, top, 1, h - 6);   // espigão da frente
      for (const s of [-1, 1]) { wr(g, C.tileDD, s < 0 ? x - 31 : x + 28, top + h - 3, 3, 2); wr(g, C.tile, s < 0 ? x - 30 : x + 28, top + h - 4, 2, 1); }
      wr(g, C.tileDD, x - 28, top + h, 56, 1); wr(g, 'rgba(0,0,0,0.25)', x - 22, top + h + 1, 44, 3);
      wr(g, C.tileDD, x - 2, top - 5, 4, 5); wr(g, C.tile, x - 1, top - 4, 2, 3); wr(g, C.tileDD, x - 1, top - 8, 2, 3);   // pináculo
    },
  };

  // árvore de copa redonda com florzinhas brancas (a da frente do jardim nas fotos)
  const arvore_flor = {
    box: (o) => [o.x - 3, o.y - 4, 6, 4],
    draw: (g, o) => {
      const x = o.x, y = o.y, v = (k) => hash2(o.x, k, 71);
      softShadow(g, x - 20, y - 3, 40, 6);
      wr(g, '#4a3526', x - 2, y - 26, 4, 26); wr(g, '#6b4c35', x - 2, y - 26, 1, 26);
      for (let k = 0; k < 7; k++) { wr(g, '#4a3526', x - 2 - k, y - 20 - k, 2, 2); wr(g, '#4a3526', x + 1 + k, y - 22 - k, 2, 2); }
      const blobs = [[-12, -34, 10], [12, -36, 10], [0, -46, 12], [-4, -32, 9], [8, -48, 8], [-14, -44, 7]];
      blobs.forEach(([bx, by, r], i) => {
        pxCircle(g, x + bx, y + by, r, '#2f6b2e');
        pxCircle(g, x + bx - 1, y + by - 1, r - 2, '#4c9a40');
        pxCircle(g, x + bx - 3, y + by - 3, Math.max(1, r - 6), '#6aa84f');
        for (let k = 0; k < r; k++) wr(g, k % 3 ? '#ffffff' : '#f3e9f2', x + bx - r + 2 + Math.floor(v(i * 20 + k) * (r * 2 - 4)), y + by - r + 2 + Math.floor(v(i * 20 + k + 9) * (r * 2 - 4)), 1, 1);
      });
    },
  };

  Object.assign(WORLD_KINDS, { templo_shoshinji, muro_shoshinji, quiosque, arvore_flor });
})();
