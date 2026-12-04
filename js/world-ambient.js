'use strict';
// Vida nos cenários (tudo calculado só pelo número do quadro `frame`: nada é guardado entre quadros, então pausar congela e
// trocar de cena só refaz as listas fixas). Duas camadas, chamadas por world.js em coordenadas do mundo:
//  · under(): o que fica no chão, antes dos objetos (brilhos e anéis na água do lago);
//  · over(): o que voa, depois dos objetos e antes da luz da noite (pétalas, borboletas, aves).
// Parque Ikeda: brilhos que piscam e anéis na água, pétalas de sakura caindo. Igreja Matriz: borboletas e aves de dia.
const Ambient = (() => {
  const hs = (i, s) => hash2(i, s, 311);
  const wrap = (v, lo, span) => ((v - lo) % span + span) % span + lo;
  let scene = null, glints = [], rings = [], petals = [], butter = [], birds = [];

  function init(id) {
    scene = id; glints = []; rings = []; petals = []; butter = []; birds = [];
    if (id === 'ikeda' && typeof IKEDA !== 'undefined' && IKEDA) {
      const P = IKEDA, br = P.bridge;
      for (let i = 0; i < 1400 && glints.length < 230; i++) {
        const x = Math.round(P.cx - P.rx + hs(i, 1) * P.rx * 2), y = Math.round(P.cy - P.ry + hs(i, 2) * P.ry * 2);
        if (ikedaDist(x, y) > -8) continue;                                                   // só bem dentro da água (não nas pedras)
        if (y > br.by0 - 6 && y < br.by1 + 8 && x > br.bx0 - 4 && x < br.bx1 + 4) continue;   // nem sob a passarela
        glints.push({ x, y, ph: hs(i, 3) * 6.283, k: i % 3, len: 3 + (i % 4), sp: 0.03 + hs(i, 4) * 0.04 });
      }
      for (let i = 0; i < glints.length; i += 6) rings.push(glints[i]);
      for (let i = 0; i < 60; i++) petals.push({ x0: hs(i, 5) * 4000, y0: hs(i, 6) * 4000, vx: 0.1 + hs(i, 7) * 0.2, vy: 0.2 + hs(i, 8) * 0.17, ph: hs(i, 9) * 6.283, amp: 4 + hs(i, 10) * 8, c: i % 5 < 2 ? 0 : i % 5 < 4 ? 1 : 2 });
    }
    if (id === 'matriz') {
      // [x, y, rx, ry] da área de voo de cada borboleta (gramados dos dois lados da igreja e o piso à frente)
      const area = [[130, 190, 55, 30], [175, 120, 45, 25], [405, 185, 45, 30], [430, 125, 30, 22], [330, 238, 70, 14], [95, 230, 25, 16]];
      const cols = [['#ffd84d', '#fff3b0'], ['#ffffff', '#dbe7ff'], ['#ff9f43', '#ffd9a3'], ['#7fb8ff', '#d6e9ff'], ['#f49ac1', '#ffd9ea'], ['#ffd84d', '#fff3b0']];
      area.forEach((a, i) => butter.push({ ax: a[0], ay: a[1], rx: a[2], ry: a[3], ph: hs(i, 11) * 6.283, sa: 0.006 + hs(i, 12) * 0.005, sb: 0.008 + hs(i, 13) * 0.006, c: cols[i] }));
      for (let i = 0; i < 3; i++) birds.push({ y: 120 + i * 48, off: i * 520, sp: 0.4 + i * 0.07, dir: i === 1 ? -1 : 1, ph: i * 1.7 });
    }
  }

  // ---- água do Ikeda: brilhos que piscam (estrelinhas e faíscas), anéis que se abrem e somem
  function under(g, cx, cy, env) {
    if (scene !== CUR_SCENE) init(CUR_SCENE);
    if (!glints.length) return;
    const f = env.frame || 0, n = env.night;
    for (const s of glints) {
      if (s.x < cx - 8 || s.x > cx + W + 8 || s.y < cy - 8 || s.y > cy + H + 8) continue;
      const v = Math.sin(f * s.sp + s.ph);
      if (s.k === 0) {                                   // estrelinha: aparece, abre os braços e some
        if (v < 0.6) continue;
        g.fillStyle = n ? '#dbe9ff' : '#ffffff';
        g.fillRect(s.x, s.y, 1, 1);
        if (v > 0.85) { g.fillRect(s.x - 1, s.y, 3, 1); g.fillRect(s.x, s.y - 1, 1, 3); }
        else { g.fillStyle = n ? 'rgba(219,233,255,0.5)' : 'rgba(255,255,255,0.55)'; g.fillRect(s.x - 1, s.y, 1, 1); g.fillRect(s.x + 1, s.y, 1, 1); }
      } else {                                           // faísca: riscos horizontais que pulsam e balançam
        const a = 0.12 + 0.38 * Math.max(0, v);
        if (a < 0.16) continue;
        g.fillStyle = (n ? 'rgba(190,215,255,' : 'rgba(255,255,255,') + (Math.round(a * 8) / 8) + ')';
        g.fillRect(s.x + Math.round(Math.sin(f * 0.02 + s.ph) * 2), s.y, s.len, 1);
      }
    }
    for (let i = 0; i < rings.length; i++) {              // anéis de ondinha
      const s = rings[i], cyc = Math.floor((f + i * 37) / 150), p = ((f + i * 37) % 150) / 150;
      if (p > 0.8 || cyc % 2) continue;
      if (s.x < cx - 14 || s.x > cx + W + 14 || s.y < cy - 8 || s.y > cy + H + 8) continue;
      const q = p / 0.8, rx = 2 + Math.round(q * 9), ry = Math.max(1, Math.round(rx * 0.42));
      g.fillStyle = (n ? 'rgba(200,222,255,' : 'rgba(255,255,255,') + (Math.round((1 - q) * 0.5 * 8) / 8) + ')';
      ringPx(g, s.x, s.y, rx, ry);
    }
  }

  // contorno de elipse em pixels (rodar fillStyle antes)
  function ringPx(g, x, y, rx, ry) {
    const N = Math.max(10, rx * 4);
    for (let k = 0; k < N; k++) { const a = (k / N) * 6.2832; g.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), 1, 1); }
  }

  // ---- o que voa
  const PETAL_C = ['#f7a9c8', '#ffffff', '#ee7fae'];
  function petalsDraw(g, cx, cy, f) {
    for (const p of petals) {
      const x = Math.round(wrap(p.x0 + p.vx * f, cx - 30, W + 60) + Math.sin(f * 0.025 + p.ph) * p.amp);
      const y = Math.round(wrap(p.y0 + p.vy * f, cy - 30, H + 60) + Math.sin(f * 0.05 + p.ph * 2) * 1.5);
      g.fillStyle = PETAL_C[p.c];
      const fl = Math.floor(f * 0.1 + p.ph * 2) % 4;     // a pétala gira: deitada, de pé e de viés
      if (fl === 0) { g.fillRect(x, y, 3, 1); g.fillRect(x + 1, y + 1, 1, 1); }
      else if (fl === 1) { g.fillRect(x, y, 2, 1); g.fillRect(x + 1, y + 1, 2, 1); }
      else if (fl === 2) { g.fillRect(x, y, 1, 3); g.fillRect(x + 1, y + 1, 1, 1); }
      else { g.fillRect(x + 1, y, 2, 1); g.fillRect(x, y + 1, 2, 1); }
    }
  }
  function butterDraw(g, cx, cy, f) {
    for (let i = 0; i < butter.length; i++) {
      const b = butter[i];
      const x = Math.round(b.ax + Math.sin(f * b.sa + b.ph) * b.rx + Math.sin(f * b.sa * 2.7 + b.ph) * 6);
      const y = Math.round(b.ay + Math.sin(f * b.sb + b.ph * 1.3) * b.ry + Math.sin(f * 0.31 + i) * 1.2);
      if (x < cx - 8 || x > cx + W + 8 || y < cy - 8 || y > cy + H + 8) continue;
      g.fillStyle = 'rgba(20,25,45,0.16)'; g.fillRect(x - 1, y + 7, 3, 1);          // sombrinha no chão
      const open = Math.floor(f * 0.17 + b.ph * 3) % 3 !== 0;                       // bate as asas, com pausa no meio
      if (open) {
        g.fillStyle = b.c[0]; g.fillRect(x - 3, y - 2, 3, 3); g.fillRect(x + 1, y - 2, 3, 3);
        g.fillStyle = b.c[1]; g.fillRect(x - 3, y - 2, 1, 1); g.fillRect(x + 3, y - 2, 1, 1);
      } else { g.fillStyle = b.c[0]; g.fillRect(x - 1, y - 2, 1, 3); g.fillRect(x + 1, y - 2, 1, 3); }
      g.fillStyle = '#3a3030'; g.fillRect(x, y - 2, 1, 4);
    }
  }
  const BIRD = [                                         // [dx, dy] das asas em cada quadro do bater: alto, meio, baixo, meio
    [[-3, -2], [-2, -1], [2, -1], [3, -2]], [[-3, 0], [-2, 0], [2, 0], [3, 0]], [[-3, 1], [-2, 0], [2, 0], [3, 1]], [[-3, 0], [-2, 0], [2, 0], [3, 0]],
  ];
  function birdsDraw(g, cx, cy, f) {
    const span = WORLD_MW * TILE + 80;
    for (const b of birds) {
      const t = (f * b.sp + b.off) % span, x = Math.round(b.dir > 0 ? t - 40 : span - t - 40);
      const y = Math.round(b.y + Math.sin(f * 0.012 + b.ph) * 10);
      if (x < cx - 10 || x > cx + W + 10 || (y + 44 < cy - 4) || y > cy + H + 4) continue;
      pxEllipse(g, x, y + 44, 5, 1, 'rgba(20,25,45,0.16)');                          // sombra no chão, lá embaixo
      const gliding = Math.floor(f / 80 + b.ph * 3) % 3 === 0;
      const wing = BIRD[gliding ? 1 : Math.floor(f / 6 + b.ph * 5) % 4];
      g.fillStyle = '#5a6685';
      for (const [dx, dy] of wing) g.fillRect(x + dx * 2 - (dx > 0 ? 0 : 1), y + dy, 2, 2);   // asas (2 px de espessura)
      g.fillStyle = '#2e3547'; g.fillRect(x - 2, y, 5, 2);                                  // corpo
      g.fillRect(x + b.dir * 3 - (b.dir < 0 ? 1 : 0), y - 1, 2, 2);                         // cabeça
      g.fillStyle = '#ffb347'; g.fillRect(x + b.dir * 5 - (b.dir < 0 ? 1 : 0), y, 1, 1);    // bico
    }
  }

  function over(g, cx, cy, env) {
    if (scene !== CUR_SCENE) init(CUR_SCENE);
    const f = env.frame || 0;
    if (petals.length) petalsDraw(g, cx, cy, f);
    if (!env.night) { if (butter.length) butterDraw(g, cx, cy, f); if (birds.length) birdsDraw(g, cx, cy, f); }
  }

  return { under, over, ringPx, init };
})();
