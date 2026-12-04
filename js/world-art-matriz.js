'use strict';
// Igreja Matriz São José (Assaí) — arte nova do recomeço (Ciclo 5), a partir da foto da fachada (Recursos/Igreja Católica 2.jpg):
// duas torres quadradas claras com sineiras de venezianas, cornijas cor de areia, cúpulas cinza-esverdeadas com lanterna e cruz,
// corpo central com frontão curvo e o mosaico azul de São José no alto, três janelas altas, porta em arco, telhado de barro
// da nave ao fundo e escadaria larga na frente. Vista 3/4 de cima, como o resto do mapa; fachada voltada para o SUL.
// Palmeiras imperiais altas (as da foto) são um objeto à parte ('palmeira'), para entrar na ordem de desenho com o jogador.
//
// Âncora: o.x = centro da fachada, o.y = pé da escadaria (px). Largura total 112 px (7 tiles), altura ~150 px.

(function () {
  const C = {
    wall: '#f3ecdc', wallS: '#e2d6bd', wallD: '#cbbd9e',     // parede clara, sombra, sombra funda
    trim: '#d9c08a', trimD: '#b89c62',                       // cornijas e molduras (areia)
    dome: '#8d9a8e', domeL: '#aab6aa', domeD: '#6c786d',     // cúpula
    roof: '#c4583c', roofD: '#9e4430', roofL: '#d9765a',     // telhas da nave
    door: '#6b4426', doorD: '#4a2e18',
    glassDay: '#5c6b7a', glassNight: '#ffd877',
    louver: '#7c6b55', louverD: '#5a4c3b',
    step: '#ddd6c8', stepD: '#c4bcab', stepE: '#a9a092',
    gold: '#f5b301', blue: '#2f6fb3', blueD: '#1f4f85',
  };

  // arco de topo redondo (janela/porta): retângulo + meia-lua
  function arch(g, x, y, w, h, col) {
    const r = Math.floor(w / 2);
    wr(g, col, x, y + r, w, h - r);
    for (let i = 0; i < r; i++) {
      const half = Math.round(Math.sqrt(r * r - (r - i - 0.5) * (r - i - 0.5)));
      wr(g, col, x + r - half, y + i, half * 2 + (w % 2), 1);
    }
  }
  function cross(g, x, y) { wr(g, C.gold, x, y, 1, 7); wr(g, C.gold, x - 2, y + 2, 5, 1); }

  function tower(g, tx, ty, w, night, mirror) {
    // tx = esquerda, ty = base da torre; altura 92
    const top = ty - 92;
    wr(g, C.wall, tx, top, w, 92);
    wr(g, mirror ? C.wallS : C.wallD, mirror ? tx : tx + w - 3, top, 3, 92);    // lado na sombra (luz vem do alto à esquerda)
    // cornijas
    for (const cy of [ty - 34, ty - 62, top]) { wr(g, C.trim, tx - 2, cy, w + 4, 3); wr(g, C.trimD, tx - 2, cy + 3, w + 4, 1); }
    // janela baixa e janela do meio
    arch(g, tx + 6, ty - 28, w - 12, 14, C.trimD); arch(g, tx + 7, ty - 27, w - 14, 12, night ? C.glassNight : C.glassDay);
    arch(g, tx + 6, ty - 56, w - 12, 16, C.trimD); arch(g, tx + 7, ty - 55, w - 14, 14, night ? C.glassNight : C.glassDay);
    // sineira com venezianas
    arch(g, tx + 4, top + 8, w - 8, 20, C.trimD);
    arch(g, tx + 5, top + 9, w - 10, 18, C.louverD);
    for (let r = top + 15; r < top + 27; r += 2) wr(g, C.louver, tx + 5, r, w - 10, 1);
    // tambor octogonal, cúpula e lanterna
    const cx = tx + w / 2;
    wr(g, C.wall, tx + 2, top - 6, w - 4, 6); wr(g, C.trim, tx + 1, top - 7, w - 2, 2);
    for (let i = 0; i < 10; i++) {                      // cúpula em sino: larga embaixo, fecha em cima
      const half = Math.round((w / 2 - 2) * Math.sqrt(1 - (i / 10) * (i / 10)));
      wr(g, i > 6 ? C.domeL : C.dome, cx - half, top - 8 - i, half * 2, 1);
      wr(g, C.domeD, mirror ? cx - half : cx + half - 2, top - 8 - i, 2, 1);
    }
    wr(g, C.domeL, cx - 4, top - 15, 2, 4);              // brilho
    wr(g, C.wall, cx - 2, top - 22, 4, 4); wr(g, C.domeD, cx - 3, top - 23, 6, 1);
    cross(g, Math.round(cx) - 0, top - 30);
  }

  const matriz = {
    init: (o) => { o.x = o.tx * TILE; },
    // na escadaria (pisável) o jogador fica na frente: sem isso a igreja, ordenada pelo pé da escada, cobria quem sobe
    sortY: (o, px, py) => (Math.abs(px - o.x) < 56 && py > o.y - 40 && py <= o.y + 2 ? py - 1 : o.y),   // centro na divisa entre dois tiles: a quadra tem largura par
    // pisável só a escadaria: a caixa cobre o corpo da igreja (do fundo até o topo dos degraus)
    box: (o) => o.top ? [o.x - 56, o.top, 112, o.y - 24 - o.top] : [o.x - 56, o.y - 142, 112, 118],   // sem o.top: até o fundo da nave desenhada
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const base = y - 24;                       // linha de chão da fachada (topo da escadaria)
      // sombra no chão
      softShadow(g, x - 58, base - 2, 118, 6);
      // ---- nave ao fundo: telhado de barro em duas águas visto de cima
      // o.top (px): fundo da nave na planta real; o telhado vai até lá (visto de cima, um pouco acima por causa da altura)
      const rTop = o.top ? Math.min(base - 118, o.top - 30) : base - 118, rH = base - 70 - rTop;
      wr(g, C.roofD, x - 30, rTop, 60, rH);
      for (let r = 0; r < rH - 2; r += 3) wr(g, r % 6 ? C.roof : C.roofL, x - 29, rTop + 1 + r, 58, 2);
      wr(g, C.roofD, x - 1, rTop, 2, rH);    // cumeeira
      // ---- corpo central
      const bx = x - 26, bw = 52, bTop = base - 72;
      wr(g, C.wall, bx, bTop, bw, 72);
      wr(g, C.wallS, bx, bTop, bw, 2);
      // frontão curvo (volutas) com o mosaico de São José
      for (let i = 0; i < 16; i++) {
        const half = Math.round(18 * Math.sqrt(1 - Math.pow(i / 16, 2)));
        wr(g, C.wall, x - half, bTop - i, half * 2, 1);
      }
      for (let i = 0; i < 16; i += 1) {
        const half = Math.round(18 * Math.sqrt(1 - Math.pow(i / 16, 2)));
        wr(g, C.trim, x - half - 1, bTop - i, 1, 1); wr(g, C.trim, x + half, bTop - i, 1, 1);
      }
      wr(g, C.trim, x - 21, bTop, 42, 2);
      // mosaico: nicho azul com a figura
      arch(g, x - 8, bTop - 14, 16, 22, C.trimD);
      arch(g, x - 7, bTop - 13, 14, 20, C.blue);
      wr(g, C.blueD, x - 7, bTop + 3, 14, 4);
      wr(g, '#f4d7b0', x - 1, bTop - 9, 3, 3);              // rosto
      wr(g, '#7a5230', x - 3, bTop - 6, 7, 10);             // manto
      wr(g, '#e9e3d4', x - 2, bTop - 5, 5, 3);              // menino
      wr(g, C.gold, x - 2, bTop - 12, 5, 1);                // auréola
      cross(g, x, bTop - 24);
      // cornija do meio e três janelas altas
      wr(g, C.trim, bx - 1, base - 40, bw + 2, 3); wr(g, C.trimD, bx - 1, base - 37, bw + 2, 1);
      for (const wx of [x - 17, x - 4, x + 9]) {
        arch(g, wx, base - 66, 8, 20, C.trimD);
        arch(g, wx + 1, base - 65, 6, 18, n ? C.glassNight : C.glassDay);
      }
      // porta principal em arco + duas laterais pequenas
      arch(g, x - 8, base - 34, 16, 34, C.trimD);
      arch(g, x - 7, base - 33, 14, 33, C.door);
      wr(g, C.doorD, x, base - 26, 1, 26);
      for (const dx of [x - 21, x + 15]) { arch(g, dx, base - 22, 6, 22, C.trimD); arch(g, dx + 1, base - 21, 4, 21, C.door); }
      // ---- torres
      tower(g, x - 48, base, 22, n, false);
      tower(g, x + 26, base, 22, n, true);
      // ---- escadaria larga com muretas
      for (let s = 0; s < 6; s++) {
        const sy = base + s * 4, inset = 6 - s;
        wr(g, s % 2 ? C.stepD : C.step, x - 44 - s * 2 + inset, sy, 88 + s * 4 - inset * 2, 4);
        wr(g, C.stepE, x - 44 - s * 2 + inset, sy + 3, 88 + s * 4 - inset * 2, 1);
      }
      for (const mx of [x - 56, x + 50]) { wr(g, C.wallS, mx, base, 6, 22); wr(g, C.trim, mx, base - 1, 6, 2); }
    },
    // brilho da nave + as três janelas altas da fachada (centros em x-13, x, x+13; y = base - 56) + as das duas torres
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 70, r: 60 }, { x: o.x - 37, y: o.y - 130, r: 18 }, { x: o.x + 37, y: o.y - 130, r: 18 },
      { x: o.x - 13, y: o.y - 80, r: 14 }, { x: o.x, y: o.y - 80, r: 14 }, { x: o.x + 13, y: o.y - 80, r: 14 }] : [],
  };

  // Palmeira imperial: tronco cinza-claro alto e reto, coroa verde na ponta, folhas longas arqueadas
  const palmeira = {
    box: (o) => [o.x - 3, o.y - 4, 6, 4],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, h = o.h || 64;
      const fr = (env && env.frame) || 0, sway = Math.sin(fr * 0.035 + o.x * 0.07), bob = Math.sin(fr * 0.05 + o.x * 0.11);   // vento leve: as pontas das folhas balançam mais que a base
      softShadow(g, x - 9, y - 3, 18, 4);
      for (let i = 0; i < h; i++) {
        wr(g, i % 5 === 0 ? '#9a958a' : '#bdb8ab', x - 2, y - i, 4, 1);
        wr(g, '#8a8578', x + 1, y - i, 1, 1);
      }
      wr(g, '#6f9b4a', x - 2, y - h - 6, 4, 7);                 // palmito verde
      const tx = x, ty = y - h - 6;
      const leaves = [[-20, 6], [-15, -6], [-6, -13], [6, -13], [15, -6], [20, 6], [-11, 12], [11, 12]];
      for (const [fx, fy] of leaves) {
        for (let k = 0; k <= 10; k++) {
          const kk = k / 10, px = Math.round(tx + (fx * k) / 10 + sway * 2.4 * kk * kk), py = Math.round(ty + (fy * k) / 10 + (k * k) / 9 + bob * 1.1 * kk);
          wr(g, k > 6 ? '#5fae4a' : '#2f7d3a', px - 1, py, 3, 1);
          if (k > 2 && k % 2 === 0) wr(g, '#3f8f3f', px - 1, py + 1, 3, 1);   // folíolos pendentes
        }
      }
    },
  };

  Object.assign(WORLD_KINDS, { matriz, palmeira });
})();
