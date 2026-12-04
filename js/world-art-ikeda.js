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
  const deco = new Uint8Array((qx1 - qx0) * (qy1 - qy0));              // onde cabem tufos e florzinhas (grama livre, longe da pista e da margem)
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
      if (edge && hash2(x, y, 6) > 0.8 && (onEntry(x, y) ? Math.abs(x + 0.5 - P.cx) > P.entryHalf - 2.5 : (dd < P.path0 + 1.5 || dd > P.path1 - 1.5))) c = '#5a9a46';                  // lâmina de grama invadindo a beira da pista
    } else {                                                            // grama
      c = h > 0.985 ? '#7dbb5f' : h < 0.015 ? '#4f8c3c' : grassTone(x, y, '#62a54c');
      if (dd < 9) c = '#4f8c3c';                                        // sombra da margem
      else if ((dd < P.path0 && dd > P.path0 - 2.5) || (dd > P.path1 && dd < P.path1 + 2.5) || (y > P.cy && Math.abs(x + 0.5 - P.cx) < P.entryHalf + 2.5 && dd > P.path0)) c = hash2(x, y, 8) > 0.8 ? '#9a3d37' : '#559443';   // beirada da grama junto da pista: mais escura, com pedrinhas de terra
      else if (dd > 12 && (dd < P.path0 - 4 || dd > P.path1 + 4) && !(Math.abs(x + 0.5 - P.cx) < P.entryHalf + 4 && y > P.cy - 4)) deco[(y - qy0) * (qx1 - qx0) + (x - qx0)] = 1;
    }
    wr(g, c, x, y, 1, 1);
  }
  for (let y = qy0; y < qy1; y++) for (let x = qx0; x < qx1; x++) if (deco[(y - qy0) * (qx1 - qx0) + (x - qx0)]) grassDeco(g, x, y);
  // passarela: tabuleiro de madeira, pilares de concreto na água, guarda-corpo amarelo dos dois lados. As pontas acabam
  // na beira da pista, seguindo a curva dela (cantos arredondados), sem passar por cima do caminho.
  const { bx0, bx1, by0, by1 } = P.bridge;
  const span = (y) => { let a = bx0, b = bx1; while (a < b && ikedaDist(a, y) > P.path0 - 1) a++; while (b > a && ikedaDist(b - 1, y) > P.path0 - 1) b--; return [a, b]; };
  const row = (y, c) => { const [a, b] = span(y); if (b > a) wr(g, c, a, y, b - a, 1); };
  for (let y = by1; y < by1 + 3; y++) row(y, '#5e4c3c');                      // sombra do tabuleiro na água
  for (let x = bx0 + 6; x < bx1 - 4; x += 26) if (ikedaDist(x, by1 + 3) < 0) { wr(g, '#b9b39f', x, by1, 4, 6); wr(g, '#8f8a78', x + 3, by1, 1, 6); }
  for (let y = by0; y < by1; y++) row(y, (y - by0) % 5 === 4 ? '#7f654c' : '#9c7f60');
  for (const ry of [by0, by1 - 3]) {
    const [a, b] = span(ry);
    wr(g, '#e6cf5c', a, ry, b - a, 1); wr(g, '#b89f2e', a, ry + 2, b - a, 1);
    for (let x = a; x < b; x += 6) wr(g, '#d4bb45', x, ry, 1, 3);
    wr(g, '#d4bb45', a, ry, 1, 3); wr(g, '#d4bb45', b - 1, ry, 1, 3);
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
      // reflexo ondulado: o portal espelhado na água (um pouco achatado), cada linha deslocada de lado por uma onda que corre
      // para baixo, esmaecendo com a distância; faixas claras de brilho atravessam o reflexo
      const topY = y - 62;
      const parts = [[x - 22, topY + 10, 5, 52], [x + 17, topY + 10, 5, 52], [x - 28, topY + 18, 56, 4], [x - 2, topY + 9, 4, 9], [x - 34, topY + 6, 68, 4], [x - 38, topY + 2, 76, 4],
        [x - 41, topY, 4, 3], [x + 37, topY, 4, 3]];
      for (const [rx, ry, rw, rh] of parts) {
        const y0 = Math.round(y + 2 + (y - (ry + rh)) * 0.72), hh = Math.max(1, Math.round(rh * 0.72));
        for (let j = 0; j < hh; j++) {
          const yy = y0 + j, d = (yy - y) / 46;                                           // 0 junto da base, ~1 lá embaixo
          const a = Math.max(0.08, (n ? 0.7 : 0.62) * (1 - d * 0.7));
          const dx = Math.round(Math.sin(f * 0.07 - yy * 0.55) * (1 + d * 1.6));
          g.fillStyle = (n ? 'rgba(255,70,45,' : 'rgba(200,45,35,') + (Math.round(a * 16) / 16) + ')';
          g.fillRect(rx + dx, yy, rw, 1);
        }
      }
      for (let k = 0; k < 3; k++) {
        const yy = Math.round(y + 4 + ((f * 0.25 + k * 15) % 44)), dx = Math.round(Math.sin(f * 0.04 + k * 2) * 6);
        g.fillStyle = n ? 'rgba(255,200,190,0.22)' : 'rgba(255,255,255,0.28)';
        g.fillRect(x - 24 + dx, yy, 14 + (k % 2) * 8, 1); g.fillRect(x + 8 - dx, yy + 1, 10, 1);
      }
      // chafarizes em arco dos dois lados do portal, jogando para dentro; luz no pé (LED), água clara no alto
      const jets = (front) => {
        for (let i = 0; i < 12; i++) {
          const side = i < 6 ? -1 : 1, k = i % 6, jx = x + side * (26 + k * 6), jy = y + (front ? 5 : -3);
          if (front !== (k % 2 === 0)) continue;
          const hgt = 12 + 5 * Math.sin(f * 0.07 + i), reach = 12 + (k % 3) * 2 + 1.5 * Math.sin(f * 0.05 + i * 1.3);
          for (let s = 0; s <= 14; s++) {
            const t = s / 14, px = Math.round(jx - side * t * reach), py = Math.round(jy - Math.sin(t * Math.PI) * hgt);
            const c = n ? (t < 0.25 || t > 0.85 ? '#ff5a3c' : '#ffd6cc') : (s % 3 ? '#ffffff' : '#d7eaf6');
            wr(g, c, px, py, 2, 1);
          }
          if (n) wr(g, 'rgba(255,70,40,0.6)', jx - 2, jy - 1, 5, 2);
          wr(g, n ? '#ffe2d8' : '#ffffff', jx - 1, jy, 3, 1);
          wr(g, n ? 'rgba(255,200,190,0.5)' : 'rgba(255,255,255,0.6)', Math.round(jx - side * reach) - 1, jy, 3, 1);   // respingo onde cai
          // gotas correndo pelo arco (movimento contínuo) e anel de água se abrindo onde o jato cai
          for (let q = 0; q < 2; q++) {
            const t = ((f * 0.03 + i * 0.21 + q * 0.5) % 1), gx = Math.round(jx - side * t * reach), gy2 = Math.round(jy - Math.sin(t * Math.PI) * hgt);
            wr(g, n ? '#fff0ea' : '#ffffff', gx, gy2 - 1, 2, 2);
          }
          const rp = ((f + i * 9) % 40) / 40;
          g.fillStyle = (n ? 'rgba(255,200,190,' : 'rgba(255,255,255,') + (Math.round((1 - rp) * 0.55 * 8) / 8) + ')';
          Ambient.ringPx(g, Math.round(jx - side * reach), jy + 1, 1 + Math.round(rp * 6), Math.max(1, Math.round((1 + rp * 6) * 0.4)));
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
      softShadow(g, x - half - 2, y - 1, half * 2 + 6, 2);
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
