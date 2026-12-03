'use strict';
// Parque Ikeda (fotos em Recursos/Parque Ikeda*.jpg): lago com margem de pedras, o grande torii vermelho dentro d'água com
// chafarizes em arco (luz vermelha à noite), a passarela comprida e baixa de guarda-corpo amarelo, a pista vermelha em volta
// do lago, os portais vermelhos com dois globos sobre o caminho e os ipês-brancos floridos.
// A forma do lago vem de IKEDA (cidade.js): ikedaDist(x, y) = distância aproximada (px) até a margem; < 0 é água.

function ikedaDist(x, y) {
  const P = IKEDA, dx = x - P.cx, dy = y - P.cy;
  const f = (px, py) => {
    const ax = px - P.cx, ay = py - P.cy, a = Math.atan2(ay, ax);
    return Math.sqrt((ax / P.rx) ** 2 + (ay / P.ry) ** 2) * (1 + 0.035 * Math.sin(a * 2 + 1.2) + 0.015 * Math.sin(a * 3 + 2.5));
  };
  const v = f(x, y), gx = f(x + 1, y) - v, gy = f(x, y + 1) - v, gl = Math.hypot(gx, gy) || 1e-6;
  return dx === 0 && dy === 0 ? -999 : (v - 1) / gl;
}

// Chão do parque inteiro num desenho contínuo: água, pedras da margem, grama, pista vermelha (anel em volta do lago e
// a entrada reta vinda do sul) e a passarela. Desenha só o pedaço (chunk) em que está, para não repetir o parque todo.
DECAL_DRAW.parque_ikeda = (g, d) => {
  if (typeof IKEDA === 'undefined' || !IKEDA) return;
  const P = IKEDA, tr = g.getTransform();
  const qx0 = Math.max(d.x, Math.round(-tr.e)), qy0 = Math.max(d.y, Math.round(-tr.f));
  const qx1 = Math.min(d.x + d.w, qx0 + 512), qy1 = Math.min(d.y + d.h, qy0 + 512);
  const onEntry = (x, y) => Math.abs(x + 0.5 - P.cx) < P.entryHalf && y > P.cy;
  for (let y = qy0; y < qy1; y++) for (let x = qx0; x < qx1; x++) {
    const dd = ikedaDist(x, y), h = hash2(x, y, 3);
    let c;
    if (dd < 0) {                                                       // água: mais escura no fundo, reflexo claro em faixas
      const deep = Math.min(1, -dd / 40);
      c = deep > 0.6 ? '#3f7d93' : deep > 0.25 ? '#4b8da2' : '#5c9fae';
      if ((y % 7 === 0 && h > 0.55) || h > 0.995) c = '#8cc3cc';
      if (dd > -4) c = '#3b6e76';                                       // água rasa junto das pedras
    } else if (dd < 7) {                                                // pedras da margem
      c = h > 0.66 ? '#77746e' : h > 0.33 ? '#56544f' : '#3d3c39';
      if (hash2(x >> 1, y >> 1, 9) > 0.8) c = '#8f8b83';
    } else if ((dd > P.path0 && dd < P.path1) || (onEntry(x, y) && dd > P.path0)) {   // pista vermelha
      const edge = dd < P.path0 + 1.5 || dd > P.path1 - 1.5 || (onEntry(x, y) && Math.abs(x + 0.5 - P.cx) > P.entryHalf - 1.5 && dd > P.path1);
      c = edge ? '#a9443d' : h > 0.97 ? '#d97c72' : h < 0.03 ? '#b4504a' : '#c9615a';
    } else {                                                            // grama
      c = h > 0.985 ? '#7dbb5f' : h < 0.015 ? '#4f8c3c' : '#62a54c';
      if (dd < 9) c = '#4f8c3c';                                        // sombra da margem
    }
    wr(g, c, x, y, 1, 1);
  }
  // passarela: tabuleiro claro, pilares de concreto na água, guarda-corpo amarelo dos dois lados
  const { bx0, bx1, by0, by1 } = P.bridge;
  wr(g, '#5e4c3c', bx0, by1, bx1 - bx0, 3);                             // sombra do tabuleiro na água
  for (let x = bx0 + 6; x < bx1 - 4; x += 26) { wr(g, '#b9b39f', x, by1, 4, 6); wr(g, '#8f8a78', x + 3, by1, 1, 6); }
  wr(g, '#9c7f60', bx0, by0, bx1 - bx0, by1 - by0);
  for (let y = by0 + 4; y < by1 - 2; y += 5) wr(g, '#7f654c', bx0, y, bx1 - bx0, 1);
  for (const ry of [by0, by1 - 3]) {
    wr(g, '#e6cf5c', bx0, ry, bx1 - bx0, 1); wr(g, '#b89f2e', bx0, ry + 2, bx1 - bx0, 1);
    for (let x = bx0; x < bx1; x += 6) wr(g, '#d4bb45', x, ry, 1, 3);
  }
  // pontas: o tabuleiro para numa cabeceira de concreto mais larga que a pista, com as tábuas de comprimentos
  // desencontrados e um pilar amarelo fechando cada guarda-corpo
  for (const [ex, dir] of [[bx0, -1], [bx1, 1]]) {
    const ax = dir < 0 ? ex - 6 : ex;                                   // cabeceira (6 px para fora do tabuleiro)
    wr(g, '#b9b2a2', ax, by0 - 3, 6, by1 - by0 + 6); wr(g, '#d3cdbf', ax, by0 - 3, 6, 1); wr(g, '#8f8a7c', ax, by1 + 2, 6, 1);
    wr(g, dir < 0 ? '#d3cdbf' : '#8f8a7c', dir < 0 ? ax : ax + 5, by0 - 3, 1, by1 - by0 + 6);
    for (let y = by0 + 3, i = 0; y < by1 - 3; y += 5, i++) {            // pontas das tábuas, desencontradas
      const len = 1 + (i % 3);
      wr(g, '#9c7f60', dir < 0 ? ex - len : ex, y - 1, len, 4); wr(g, '#7f654c', dir < 0 ? ex - len : ex + len - 1, y - 1, 1, 4);
    }
    for (const ry of [by0, by1 - 3]) {                                   // pilar no fim do guarda-corpo
      const px = dir < 0 ? ex - 1 : ex - 2;
      wr(g, '#b89f2e', px, ry - 4, 3, 7); wr(g, '#e6cf5c', px, ry - 4, 3, 1); wr(g, '#f2dd78', px, ry - 3, 1, 5);
    }
  }
};

(function () {
  const RED = '#d8352b', RED_D = '#a3231c', RED_L = '#ef5a44';

  // Grande torii dentro do lago, com o reflexo na água e os chafarizes em arco em volta da base
  const torii_lago = {
    box: (o) => [o.x - 30, o.y - 4, 60, 6],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night, f = env.frame || 0;
      // à noite, o brilho vermelho dos refletores na água em volta (barato: faixas semitransparentes em elipse)
      if (n) for (let dy = -10; dy <= 16; dy += 2) {
        const w = Math.round(58 * Math.sqrt(Math.max(0, 1 - ((dy - 3) / 14) ** 2)));
        wr(g, 'rgba(255,70,40,0.16)', x - w, y + dy, w * 2, 2);
      }
      // reflexo (abaixo da base, invertido e apagado)
      wr(g, n ? 'rgba(255,60,40,0.45)' : 'rgba(160,40,30,0.28)', x - 22, y + 1, 5, 26); wr(g, n ? 'rgba(255,60,40,0.45)' : 'rgba(160,40,30,0.28)', x + 17, y + 1, 5, 26);
      wr(g, n ? 'rgba(255,60,40,0.4)' : 'rgba(160,40,30,0.22)', x - 32, y + 30, 64, 4);
      // chafarizes em arco dos dois lados do portal, jogando para dentro; luz no pé (LED), água clara no alto
      const jets = (front) => {
        for (let i = 0; i < 12; i++) {
          const side = i < 6 ? -1 : 1, k = i % 6, jx = x + side * (26 + k * 6), jy = y + (front ? 5 : -3);
          if (front !== (k % 2 === 0)) continue;
          const hgt = 12 + 5 * Math.sin(f * 0.07 + i), reach = 12 + (k % 3) * 2;
          for (let s = 0; s <= 14; s++) {
            const t = s / 14, px = Math.round(jx - side * t * reach), py = Math.round(jy - Math.sin(t * Math.PI) * hgt);
            const c = n ? (t < 0.25 || t > 0.85 ? '#ff5a3c' : '#ffd6cc') : (s % 3 ? '#ffffff' : '#d7eaf6');
            wr(g, c, px, py, 2, 1);
          }
          if (n) wr(g, 'rgba(255,70,40,0.6)', jx - 2, jy - 1, 5, 2);
          wr(g, n ? '#ffe2d8' : '#ffffff', jx - 1, jy, 3, 1);
          wr(g, n ? 'rgba(255,200,190,0.5)' : 'rgba(255,255,255,0.6)', Math.round(jx - side * reach) - 1, jy, 3, 1);   // respingo onde cai
        }
      };
      jets(false);
      // portal
      const top = y - 62;
      for (const lx of [x - 22, x + 17]) { wr(g, RED, lx, top + 10, 5, 62 - 10); wr(g, RED_L, lx, top + 10, 1, 52); wr(g, RED_D, lx + 4, top + 10, 1, 52); wr(g, RED_D, lx - 1, y - 6, 7, 6); }
      wr(g, RED, x - 28, top + 18, 56, 4); wr(g, RED_D, x - 28, top + 21, 56, 1);       // nuki
      wr(g, RED, x - 2, top + 9, 4, 9);                                                  // gakuzuka
      wr(g, RED, x - 34, top + 6, 68, 4); wr(g, RED_D, x - 34, top + 9, 68, 1);        // shimaki
      wr(g, RED, x - 38, top + 2, 76, 4); wr(g, RED_L, x - 36, top + 2, 72, 1);        // kasagi
      wr(g, RED, x - 41, top, 4, 3); wr(g, RED, x + 37, top, 4, 3);                    // pontas curvas
      wr(g, RED, x - 43, top - 2, 3, 2); wr(g, RED, x + 40, top - 2, 3, 2);
      jets(true);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 30, r: 64, c: '255,60,35', k: 0.55 }, { x: o.x, y: o.y + 4, r: 50, c: '255,60,35', k: 0.45 }] : [],
  };

  // Portal vermelho sobre o caminho, com dois globos brancos no alto (foto: entrada do parque)
  const torii_caminho = {
    box: (o) => [o.x, o.y, 0, 0],    // passa-se por baixo; as colunas ficam na beira do caminho
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night, half = o.half || 24;
      wr(g, 'rgba(20,30,20,0.22)', x - half - 2, y - 1, half * 2 + 6, 2);
      for (const lx of [x - half, x + half - 3]) { wr(g, RED, lx, y - 44, 3, 44); wr(g, RED_L, lx, y - 44, 1, 44); }
      wr(g, RED, x - half - 3, y - 46, half * 2 + 6, 3); wr(g, RED_D, x - half - 3, y - 44, half * 2 + 6, 1);
      wr(g, RED, x - half, y - 36, half * 2, 2);
      for (const gx of [x - half + 1, x + half - 2]) {
        const c = n ? '#fff3c4' : '#f4f6f8';
        wr(g, RED_D, gx - 1, y - 48, 3, 2);
        wr(g, c, gx - 3, y - 54, 7, 6); wr(g, c, gx - 2, y - 55, 5, 8); wr(g, '#ffffff', gx - 2, y - 54, 2, 2);
        wr(g, n ? '#ffe08a' : '#cfd6de', gx + 1, y - 52, 2, 3);
      }
    },
    lights: (o, env) => env.night ? [{ x: o.x - (o.half || 24), y: o.y - 52, r: 26 }, { x: o.x + (o.half || 24), y: o.y - 52, r: 26 }] : [],
  };

  Object.assign(WORLD_KINDS, { torii_lago, torii_caminho });
})();
