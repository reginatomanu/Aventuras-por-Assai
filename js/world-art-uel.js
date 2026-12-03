'use strict';
// Polo da UEL em Assaí (fotos aéreas e de frente, Agência Estadual de Notícias / PR.GOV.BR). Em planta: dois anéis
// octogonais de alas térreas (cada ala com o seu telhado de telha metálica clara, de quatro águas) em volta de pátios
// pequenos de piso escuro; uma ala comprida reta na frente do anel da esquerda; o bloco de empena com o emblema da
// universidade; paredes brancas com barra verde embaixo e faixa de janelas gradeadas. Em volta: o estacionamento de
// asfalto à esquerda, a quadra cercada no alto à direita, o gramado em declive com a mureta verde e o estacionamento
// de bloquete na frente; cerca branca de ripas; atrás, a terra roxa arada; embaixo, a rua.
// A geometria vem de UEL (cidade.js), montada por uelGeom.

// ---- geometria -------------------------------------------------------------------------------------------------
function uelInPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// anel: octógono achatado (vista de cima em 3/4) e girado (rot, graus), alas de largura wid.
//   skip: alas que não existem (aberturas do pátio); ext: { ala: [px antes, px depois] } alonga uma ala reta (a ala
//   comprida da frente); attach: { ring, edge, my } encosta este anel no anel `ring` dividindo uma ala: a ala `my`
//   deste anel é a mesma ala `edge` do outro (as duas plantas se cruzam ali, como na foto aérea).
function uelRingPts(R, cx, cy) {
  const P = [];
  for (let k = 0; k < 8; k++) { const a = (k * 45 + 22.5 + (R.rot || 0)) * Math.PI / 180; P.push([cx + Math.cos(a) * R.r, cy + Math.sin(a) * R.r * R.sq]); }
  return P;
}
function uelRingLines(P, cx, cy) {
  return P.map((p, i) => {
    const q = P[(i + 1) % P.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
    let nx = -dy / L, ny = dx / L;
    if ((cx - p[0]) * nx + (cy - p[1]) * ny < 0) { nx = -nx; ny = -ny; }
    return { p, q, dir: [dx / L, dy / L], nrm: [nx, ny], L };
  });
}
function uelInner(lines, wid) {
  const n = lines.length;
  return lines.map((l, i) => {
    const k = lines[(i + n - 1) % n];
    const a = [k.p[0] + k.nrm[0] * wid, k.p[1] + k.nrm[1] * wid], b = [l.p[0] + l.nrm[0] * wid, l.p[1] + l.nrm[1] * wid];
    const den = k.dir[0] * l.dir[1] - k.dir[1] * l.dir[0];
    const t = ((b[0] - a[0]) * l.dir[1] - (b[1] - a[1]) * l.dir[0]) / den;
    return [a[0] + k.dir[0] * t, a[1] + k.dir[1] * t];
  });
}
function uelRing(R, done) {
  let cx = R.cx, cy = R.cy;
  if (R.attach) {                                                       // centro calculado para dividir a ala
    const o = done[R.attach.ring], e = R.attach.edge;
    const tm = [(o.inner[e][0] + o.inner[(e + 1) % 8][0]) / 2, (o.inner[e][1] + o.inner[(e + 1) % 8][1]) / 2];
    const P0 = uelRingPts(R, 0, 0), m = R.attach.my;
    cx = tm[0] - (P0[m][0] + P0[(m + 1) % 8][0]) / 2; cy = tm[1] - (P0[m][1] + P0[(m + 1) % 8][1]) / 2;
  }
  const P = uelRingPts(R, cx, cy), n = 8;
  const lines = uelRingLines(P, cx, cy), inner = uelInner(lines, R.wid);
  // ala vizinha de uma abertura termina reta (ponta em quatro águas, com parede), não no corte inclinado da junta
  const sk = R.skip || [], ext = R.ext || {}, quads = [];
  lines.forEach((l, i) => {
    if (sk.includes(i) || (R.attach && R.attach.my === i)) return;
    const [ea, eb] = ext[i] || [0, 0];
    const endA = ea > 0 || sk.includes((i + n - 1) % n), endB = eb > 0 || sk.includes((i + 1) % n);
    const p = [l.p[0] - l.dir[0] * ea, l.p[1] - l.dir[1] * ea], q = [l.q[0] + l.dir[0] * eb, l.q[1] + l.dir[1] * eb];
    const i0 = endA ? [p[0] + l.nrm[0] * R.wid, p[1] + l.nrm[1] * R.wid] : inner[i];
    const i1 = endB ? [q[0] + l.nrm[0] * R.wid, q[1] + l.nrm[1] * R.wid] : inner[(i + 1) % n];
    quads.push({ ...l, p, q, L: l.L + ea + eb, wid: R.wid, pts: [p, q, i1, i0], i0, i1, endA, endB });
  });
  return { quads, inner, cx, cy };
}
function uelGeom(U) {
  const rings = [];
  for (const R of U.rings) rings.push(uelRing(R, rings));
  return { rings, quads: rings.flatMap((r) => r.quads), wings: U.wings };
}
// chão ocupado pelo prédio (alas, blocos e pátios): não se anda
function uelSolid(U, x, y) {
  const G = U.geom;
  for (const r of G.rings) if (uelInPoly(r.inner, x, y)) return true;
  for (const q of G.quads) if (uelInPoly(q.pts, x, y)) return true;
  for (const w of G.wings) if (x >= w.x0 && x < w.x1 && y >= w.y0 && y < w.y1) return true;
  return false;
}

// ---- chão ------------------------------------------------------------------------------------------------------
DECAL_DRAW.uel_chao = (g, d) => {
  if (typeof UEL === 'undefined' || !UEL) return;
  const U = UEL, tr = g.getTransform();
  const qx0 = Math.max(d.x, Math.round(-tr.e)), qy0 = Math.max(d.y, Math.round(-tr.f));
  const qx1 = Math.min(d.x + d.w, qx0 + 512), qy1 = Math.min(d.y + d.h, qy0 + 512);
  const { fenceT, fenceL, fenceR, fenceB, walkY, streetY, lot, court, paver } = U;
  const inR = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
  for (let y = qy0; y < qy1; y++) for (let x = qx0; x < qx1; x++) {
    const h = hash2(x, y, 4), cb = U.curbAt(x);
    let c;
    if (y >= streetY) {                                                  // rua
      c = h > 0.97 ? '#5a5c5f' : h < 0.03 ? '#3a3c3e' : '#47494c';
      if (Math.abs(y - (streetY + 22)) < 1 && (x % 24) < 12) c = '#e8c547';
    } else if (y >= walkY) {                                             // calçada
      c = (x % 20 === 0 || y === walkY) ? '#a39d92' : h > 0.97 ? '#cbc6bb' : '#bdb7ab';
      if (y >= streetY - 2) c = '#8f8a80';
    } else if (y < fenceT || x < fenceL || x >= fenceR) {                // terra roxa arada
      c = ((y + (x >> 5)) % 6 < 2) ? '#7a4a30' : h > 0.5 ? '#94603f' : '#8a5838';
      if (h > 0.985) c = '#a87150';
    } else if (inR(x, y, lot)) {                                         // estacionamento de asfalto
      c = h > 0.97 ? '#6a6d70' : h < 0.03 ? '#45474a' : '#57595c';
      if (Math.sin(x / 31 + y / 53) + Math.sin(y / 27 - x / 61) > 1.15) c = '#4d4f52';   // asfalto desgastado, sem faixas (foto 7)
    } else if (inR(x, y, court)) {                                       // quadra: piso vermelho, faixa verde, círculo azul
      const ix = x - court[0], iy = y - court[1], cw = court[2], chh = court[3];
      c = (ix < 8 || iy < 8 || ix >= cw - 8 || iy >= chh - 8) ? '#2f9a5a' : '#b5443a';
      const r = Math.hypot(ix - cw / 2, (iy - chh / 2) * 1.2);
      if (r < 16 && c === '#b5443a') c = '#2f6fbf';
      if (ix === 8 || iy === 8 || ix === cw - 9 || iy === chh - 9 || ix === (cw >> 1) || Math.abs(r - 16) < 0.6) c = '#f2f2ee';
    } else if (x >= paver && y >= cb + 6) {                              // bloquete escuro intertravado
      const row = y >> 2, off = (row & 1) * 4, joint = (y & 3) === 0 || ((x + off) & 7) === 0;
      c = joint ? '#7f5a4c' : h > 0.6 ? '#a07562' : h > 0.25 ? '#98705e' : '#906757';
    } else if (x >= paver && y >= cb) {                                  // mureta verde: topo claro, face e sombra no pé
      c = y < cb + 2 ? '#4cc17a' : y >= cb + 5 ? '#23804a' : '#2fa35a';
    } else {                                                             // grama (mais seca no declive da frente)
      const dry = x >= paver - 30 && y > cb - 70 && y < cb;
      const patch = (Math.sin(x / 37 + Math.sin(y / 23) * 2) + Math.sin(y / 29 + Math.sin(x / 41) * 2) + 2) / 4;   // manchas orgânicas: verde, seca e terra batida
      if (dry) c = (h > 0.96 ? '#c9bf78' : h < 0.04 ? '#8a8a48' : '#aba45d');
      else if (patch > 0.74) c = h > 0.5 ? '#9b8458' : '#917b52';
      else if (patch > 0.6) c = h > 0.5 ? '#a9a463' : '#9d9858';
      else c = (h > 0.97 ? '#8fb862' : h < 0.03 ? '#5d8a3e' : '#78a24f');
      if (dry && Math.abs(y - (cb - 34 + Math.sin(x / 40) * 6)) < 1.5 && (x % 6) < 4) c = (x % 6) < 2 ? '#3f6e34' : '#5a8a42';
    }
    wr(g, c, x, y, 1, 1);
  }
  // alambrado da quadra
  const [kx, ky, kw, kh] = court;
  for (let x = kx; x <= kx + kw; x += 3) { wr(g, 'rgba(230,235,235,0.5)', x, ky - 20, 1, 20); wr(g, 'rgba(230,235,235,0.5)', x, ky + kh - 20, 1, 20); }
  wr(g, '#e8ecec', kx, ky - 21, kw, 1); wr(g, '#e8ecec', kx, ky + kh - 21, kw, 1);
  for (const px of [kx, kx + kw]) wr(g, '#e8ecec', px, ky - 21, 1, kh);
  // cerca branca de ripas: fundo, lados e frente (com as entradas do asfalto e do bloquete)
  const pick = (x, y) => { wr(g, '#f4f4f0', x, y - 12, 2, 12); wr(g, '#c9c9c2', x + 1, y - 12, 1, 12); };
  for (let x = fenceL; x < fenceR; x += 4) pick(x, fenceT + 2);
  wr(g, '#e6e6e0', fenceL, fenceT - 7, fenceR - fenceL, 2);
  for (let x = fenceL; x < fenceR; x += 4) if (!U.gates.some(([a, b]) => x >= a && x < b)) pick(x, fenceB);
  for (const fx of [fenceL - 2, fenceR]) for (let y = fenceT; y < fenceB; y += 3) { wr(g, '#f4f4f0', fx, y - 10, 2, 11); wr(g, '#c9c9c2', fx + 1, y - 10, 1, 11); }
  // vaga acessível pintada no bloquete
  const [ax, ay] = U.access, W = '#f2f2ee';
  wr(g, W, ax + 2, ay - 9, 3, 3); wr(g, W, ax + 2, ay - 5, 2, 6); wr(g, W, ax + 3, ay, 6, 2); wr(g, W, ax + 8, ay, 2, 4);
  for (let a = 0; a < 6.28; a += 0.25) wr(g, W, ax + 3 + Math.round(Math.cos(a) * 6), ay + 1 + Math.round(Math.sin(a) * 5), 1, 1);
};

// ---- prédio ----------------------------------------------------------------------------------------------------
(function () {
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ROOF = hex('#d2d5d6'), RIDGE = hex('#f1f2f2'), WALL = hex('#f1efe6'), GREEN = hex('#2fa35a'), GREEN_L = hex('#4cc17a');
  const GLASS = hex('#6f8796'), GLASS_L = hex('#a2b7c3'), BAR = hex('#f7f7f3'), PATIO = hex('#464d4c'), PLINTH = hex('#8d8f8c'), EAVE = hex('#cfccc2');
  const H = 30, RISE = 0.4;

  // desenha o prédio inteiro uma vez, pixel a pixel, numa imagem guardada (o desenho por quadro só a copia)
  function render(U) {
    const G = U.geom;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const q of G.quads) for (const p of q.pts) grow(p[0], p[1]);
    for (const w of G.wings) { grow(w.x0, w.y0); grow(w.x1, w.y1); }
    x0 = Math.floor(x0) - 2; x1 = Math.ceil(x1) + 2; y1 = Math.ceil(y1) + 2; y0 = Math.floor(y0) - H - 50;
    const W = x1 - x0, Hh = y1 - y0;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, Hh), D = img.data;
    const put = (x, y, c, k = 1) => {
      x = Math.round(x) - x0; y = Math.round(y) - y0;
      if (x < 0 || y < 0 || x >= W || y >= Hh) return;
      const o = (y * W + x) * 4;
      D[o] = Math.min(255, c[0] * k); D[o + 1] = Math.min(255, c[1] * k); D[o + 2] = Math.min(255, c[2] * k); D[o + 3] = 255;
    };
    // parede: barra verde embaixo, faixa de janelas gradeadas, branco em cima, beiral
    const wallPx = (x, y, h, top, shade, win, u) => {
      let c = WALL;
      if (h < 2) c = PLINTH;                                             // rodapé de concreto (foto 4)
      else if (h < 10) c = GREEN; else if (h < 11) c = GREEN_L;
      else if (win && h >= 14 && h < 25 && (u % 30) > 3) c = (u % 4 === 0 || h === 19) ? BAR : h >= 23 ? GLASS_L : GLASS;
      if (h >= top - 1) c = EAVE;
      put(x, y, c, h === top - 2 ? shade * 0.82 : shade);               // sombra do beiral sobre a parede
    };
    const face = (a, b, top0, shade, win, riseFn) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(Math.abs(b[0] - a[0])) * 2 + 1;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, u = Math.round(t * len);
        const top = top0 + (riseFn ? riseFn(t) : 0);
        for (let h = 0; h < top; h++) wallPx(x, y - h, h, top, shade, win, u);
      }
    };
    // telha metálica: caneluras no sentido da queda; cumeeira e espigões claros
    const roofPx = (x, y, rise, fx, fy, u, ridge, eave) => {
      const lit = 0.9 + 0.1 * fy - 0.05 * fx;
      let c = ROOF, k = lit * ((((u % 4) + 4) % 4) === 0 ? 0.9 : 1);
      if (ridge) { c = RIDGE; k = 1; }
      if (eave) k = lit * 0.82;
      put(x, y - H - rise, c, k); put(x, y - H - rise + 1, c, k);
    };

    // 1) pátios de piso escuro
    for (const r of G.rings) {
      let a0 = 1e9, b0 = 1e9, a1 = -1e9, b1 = -1e9;
      for (const p of r.inner) { a0 = Math.min(a0, p[0]); b0 = Math.min(b0, p[1]); a1 = Math.max(a1, p[0]); b1 = Math.max(b1, p[1]); }
      for (let y = Math.floor(b0); y <= b1; y++) for (let x = Math.floor(a0); x <= a1; x++)
        if (uelInPoly(r.inner, x, y)) put(x, y, PATIO, hash2(x, y, 6) > 0.92 ? 1.1 : 1);
    }
    // 2) paredes de dentro das alas do fundo de cada anel (viradas para o pátio e para a câmera)
    for (const q of G.quads) if (q.nrm[1] > 0.15) face(q.i0, q.i1, H, 0.86, true);
    // 3) telhados das alas, do fundo para a frente: cada ala tem o seu telhado, com espigões nas juntas
    let ry0 = 1e9, ry1 = -1e9, rx0 = 1e9, rx1 = -1e9;
    for (const q of G.quads) for (const p of q.pts) { ry0 = Math.min(ry0, p[1]); ry1 = Math.max(ry1, p[1]); rx0 = Math.min(rx0, p[0]); rx1 = Math.max(rx1, p[0]); }
    for (let y = Math.floor(ry0); y <= ry1; y++) for (let x = Math.floor(rx0); x <= rx1; x++) {
      for (const q of G.quads) {
        if (!uelInPoly(q.pts, x, y)) continue;
        const d = (x - q.p[0]) * q.nrm[0] + (y - q.p[1]) * q.nrm[1], s = Math.max(0, Math.min(1, d / q.wid));
        const along = (x - q.p[0]) * q.dir[0] + (y - q.p[1]) * q.dir[1];
        let m = Math.min(s, 1 - s) * q.wid;
        if (q.endA) m = Math.min(m, along); if (q.endB) m = Math.min(m, q.L - along);
        const rise = Math.max(0, m) * RISE;
        const f = s < 0.5 ? [-q.nrm[0], -q.nrm[1]] : q.nrm;
        const ridge = Math.abs(s - 0.5) * q.wid < 1.1;
        roofPx(x, y, rise, f[0], f[1], Math.floor(along), ridge, s < 0.03 || s > 0.97);
        break;
      }
    }
    // espigões: as juntas entre alas vizinhas, do canto de fora ao de dentro
    for (const r of G.rings) for (const q of r.quads) {
      if (q.endA) continue;
      const a = q.p, b = q.i0;
      for (let t = 0; t <= 1; t += 0.01) {
        const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, rise = Math.min(t, 1 - t) * q.wid * RISE;
        put(x, y - H - rise, RIDGE, 0.97);
      }
    }
    // 4) paredes das pontas retas (nas aberturas), se viradas para a câmera; depois as paredes de fora
    // (uma ponta encostada em outra ala não tem parede à mostra)
    const covered = (a, b, sgn, self) => {
      const mx = (a[0] + b[0]) / 2 + self.dir[0] * 4 * sgn, my = (a[1] + b[1]) / 2 + self.dir[1] * 4 * sgn;
      return G.quads.some((o) => o !== self && uelInPoly(o.pts, mx, my)) || G.wings.some((w) => mx >= w.x0 && mx < w.x1 && my >= w.y0 && my < w.y1);
    };
    for (const q of G.quads) {
      if (q.endA && -q.dir[1] > 0.1 && !covered(q.p, q.i0, -1, q)) face(q.p, q.i0, H, 0.9, false);
      if (q.endB && q.dir[1] > 0.1 && !covered(q.q, q.i1, 1, q)) face(q.q, q.i1, H, 0.9, false);
    }
    // 5) paredes de fora viradas para a câmera
    for (const q of G.quads) if (-q.nrm[1] > 0.15) face(q.p, q.q, H, 0.96 - 0.07 * Math.abs(q.nrm[0]), true);
    // 5) blocos retos: ala comprida de quatro águas e o bloco de empena da placa
    for (const w of G.wings) {
      const ww = w.x1 - w.x0, hh = w.y1 - w.y0;
      for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) {
        const dl = x - w.x0, dr = w.x1 - 1 - x, dt = y - w.y0, db = w.y1 - 1 - y;
        let m, f;
        if (w.gable) { m = Math.min(dl, dr); f = dl < dr ? [-1, 0] : [1, 0]; }
        else { m = Math.min(dl, dr, dt, db); f = m === dt ? [0, -1] : m === db ? [0, 1] : m === dl ? [-1, 0] : [1, 0]; }
        const top = w.gable ? ww / 2 : Math.min(ww, hh) / 2, rise = Math.min(m, top) * RISE;
        const hipL = !w.gable && m < top && (Math.abs(Math.min(dl, dr) - Math.min(dt, db)) < 0.8);
        roofPx(x, y, rise, f[0], f[1], f[0] ? y : x, Math.abs(m - top) < 1.1 || hipL, m < 2);
      }
      face([w.x0, w.y1], [w.x1, w.y1], H, 1, !w.sign, w.gable ? (t) => Math.min(t, 1 - t) * ww * RISE : null);
    }
    ctx.putImageData(img, 0, 0);
    // emblema e nome na empena
    for (const w of G.wings) if (w.sign) {
      const mid = (w.x0 + w.x1) / 2 - x0, fy = w.y1 - y0;
      ctx.fillStyle = '#1f7a45'; ctx.fillRect(mid - 6, fy - 46, 12, 12);
      ctx.fillStyle = '#f1efe6'; ctx.fillRect(mid - 4, fy - 44, 8, 8);
      ctx.fillStyle = '#1f7a45'; ctx.fillRect(mid - 3, fy - 43, 6, 3); ctx.fillRect(mid - 1, fy - 40, 2, 4);
      drawPixelText(ctx, 'UEL', mid - pixelTextWidth('UEL') / 2, fy - 30, '#2b4a38');
      drawPixelText(ctx, 'POLO ASSAI', mid - pixelTextWidth('POLO ASSAI') / 2, fy - 23, '#2b4a38');
    }
    return { cv, x0, y0 };
  }

  const uel_predio = {
    box: (o) => [o.x, o.y, 0, 0],   // a colisão vem dos tiles (uelSolid)
    draw: (g) => {
      if (!UEL) return;
      if (!UEL.img) UEL.img = render(UEL);
      g.drawImage(UEL.img.cv, UEL.img.x0, UEL.img.y0);
    },
  };

  // poste branco de LED com braço curvo (um ou dois braços)
  const poste_branco = {
    box: (o) => [o.x - 1, o.y - 2, 3, 2],
    draw: (g, o, env) => {
      const x = o.x, y = o.y;
      wr(g, 'rgba(20,20,20,0.25)', x - 3, y - 1, 7, 2);
      wr(g, '#e9e9e4', x - 1, y - 54, 3, 54); wr(g, '#c4c4bd', x + 1, y - 54, 1, 54);
      for (const s of o.two ? [-1, 1] : [o.flip ? -1 : 1]) {
        for (let k = 0; k < 10; k++) wr(g, '#e9e9e4', x + s * k, y - 54 - Math.round(Math.sin(k / 10 * 1.4) * 5), 2, 2);
        wr(g, '#bfc2c2', x + s * 10 - (s < 0 ? 6 : 0), y - 60, 8, 3);
        wr(g, env.night ? '#fff7d6' : '#e3e6e6', x + s * 10 - (s < 0 ? 6 : 0), y - 57, 8, 1);
      }
    },
    lights: (o, env) => env.night ? (o.two ? [-12, 12] : [o.flip ? -12 : 12]).map((dx) => ({ x: o.x + dx, y: o.y - 40, r: 44 })) : [],
  };

  // cobertura da entrada (fotos 4 e 7): telhado comprido de telha metálica clara sobre colunas vermelhas, na calçada.
  // o.x,o.y = pé da coluna da frente à esquerda; o.w = largura; o.d = profundidade (para trás, para cima na tela)
  const uel_portico = {
    box: (o) => [[o.x - 2, o.y - 3, 5, 3], [o.x + (o.w || 52) - 2, o.y - 3, 5, 3]],   // só as colunas da frente colidem
    draw: (g, o, env) => {
      const x = o.x, y = o.y, w = o.w || 52, d = o.d || 96, H = 70, R = '#c8372d', RD = '#8e241e', RL = '#e0574a';
      wr(g, 'rgba(20,20,20,0.22)', x - 2, y - 2, w + 8, 4);
      for (const px of [x, x + w]) { wr(g, R, px - 1, y - H, 4, H); wr(g, RD, px + 2, y - H, 1, H); wr(g, RL, px - 1, y - H, 1, H); }
      g.save(); g.globalAlpha = 0.8;                                                   // telhado levemente translúcido: dá para ver quem passa embaixo
      const top = y - H - d, hgt = d;                                                    // a água do telhado, vista de cima
      for (let j = 0; j < hgt; j++) for (let i = -3; i < w + 5; i++) {
        const rib = (i + 3) % 4 === 0;
        wr(g, rib ? '#bcc1c3' : (j % 9 === 0 ? '#dfe2e3' : '#d0d4d5'), x + i, top + j, 1, 1);
      }
      g.restore();
      wr(g, '#f4f6f6', x - 3, top, w + 8, 1); wr(g, '#f4f6f6', x - 3, top, 1, hgt);
      wr(g, '#9da2a4', x - 3, top + hgt, w + 8, 3); wr(g, '#7f8486', x - 3, top + hgt + 3, w + 8, 1);   // beiral (face da frente)
      if (env.night) wr(g, '#fff7d6', x + 2, y - H + 1, w - 2, 1);
    },
    lights: (o, env) => env.night ? [{ x: o.x + (o.w || 52) / 2, y: o.y - 34, r: 34 }] : [],
  };

  // placa da universidade junto à entrada do estacionamento (foto 4): painel branco inclinado com o emblema verde
  const uel_placa = {
    box: (o) => [o.x - 14 * (o.s || 1), o.y - 4, 30 * (o.s || 1), 4],
    draw: (g, o) => {
      const S = o.s || 1; g.save(); g.translate(o.x, o.y); g.scale(S, S);
      const x = -14, y = 0;
      wr(g, 'rgba(20,20,20,0.22)', x, y - 2, 34, 3);
      for (const px of [x + 3, x + 24]) wr(g, '#4a4d50', px, y - 24, 2, 24);
      wr(g, '#f4f4f0', x, y - 48, 30, 28); wr(g, '#c9c9c2', x + 28, y - 48, 2, 28); wr(g, '#9a9d9e', x, y - 21, 30, 1);
      wr(g, '#2f9a5a', x + 11, y - 44, 8, 8); wr(g, '#f4f4f0', x + 13, y - 42, 4, 4); wr(g, '#2f9a5a', x + 14, y - 41, 2, 2);
      wr(g, '#7d8283', x + 4, y - 32, 22, 2); wr(g, '#7d8283', x + 7, y - 28, 16, 2); wr(g, '#2f9a5a', x, y - 24, 30, 3);
      g.restore();
    },
  };

  // guarita / caixa branca de entrada (fotos 4 e 7)
  const uel_guarita = {
    box: (o) => [o.x - 11, o.y - 6, 22, 6],
    draw: (g, o) => {
      const x = o.x - 11, y = o.y;
      wr(g, 'rgba(20,20,20,0.25)', x, y - 2, 26, 4);
      wr(g, '#f1f1ec', x, y - 22, 22, 22); wr(g, '#d6d6cf', x + 19, y - 22, 3, 22); wr(g, '#c3c3bb', x, y - 3, 22, 3);
      wr(g, '#e6e6df', x - 1, y - 28, 24, 6); wr(g, '#3d4144', x + 3, y - 27, 16, 3);
      wr(g, '#7aa8c4', x + 6, y - 16, 8, 6);
    },
  };

  Object.assign(WORLD_KINDS, { uel_predio, poste_branco, uel_portico, uel_guarita, uel_placa });
})();
