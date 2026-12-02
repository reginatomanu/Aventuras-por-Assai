'use strict';
// Equipamentos da cidade (estádios, cemitério, hospital, fórum, ginásio e rodoviária): objetos e decalques
// que se somam a WORLD_KINDS e DECAL_DRAW de world-art.js. Prédios de frente para o sul, como os outros:
// o.x é o centro e o.y a base, em pixels. Os desenhos são genéricos (não são reproduções de fotos).
(function () {
  const K = WORLD_KINDS, D = DECAL_DRAW;

  // ---------- Campo de futebol: marcações (serve para campo deitado e em pé) e traves ----------
  const pitchH = (g, x, y, w, h, goals) => {
    g.fillStyle = '#f1f5f9';
    g.fillRect(x + 3, y + 3, w - 6, 1); g.fillRect(x + 3, y + h - 4, w - 6, 1); g.fillRect(x + 3, y + 3, 1, h - 6); g.fillRect(x + w - 4, y + 3, 1, h - 6);
    g.fillRect(x + Math.floor(w / 2), y + 3, 1, h - 6);
    const cy = y + Math.floor(h / 2);
    pxCircle(g, x + Math.floor(w / 2), cy, 12, '#f1f5f9'); pxCircle(g, x + Math.floor(w / 2), cy, 11, '#45a24a');
    g.fillStyle = '#f1f5f9'; g.fillRect(x + Math.floor(w / 2), cy - 11, 1, 23); g.fillRect(x + Math.floor(w / 2) - 1, cy - 1, 3, 3);
    // grande área e pequena área nas duas pontas
    for (const s of [0, 1]) {
      const bx = s ? x + w - 3 : x + 3, dir = s ? -1 : 1;
      const bigW = 34, bigH = Math.min(h - 20, 92), smW = 13, smH = Math.min(h - 40, 44);
      g.fillStyle = '#f1f5f9';
      g.fillRect(dir > 0 ? bx : bx - bigW, cy - bigH / 2, bigW, 1); g.fillRect(dir > 0 ? bx : bx - bigW, cy + bigH / 2, bigW, 1);
      g.fillRect(dir > 0 ? bx + bigW - 1 : bx - bigW, cy - bigH / 2, 1, bigH + 1);
      g.fillRect(dir > 0 ? bx : bx - smW, cy - smH / 2, smW, 1); g.fillRect(dir > 0 ? bx : bx - smW, cy + smH / 2, smW, 1);
      g.fillRect(dir > 0 ? bx + smW - 1 : bx - smW, cy - smH / 2, 1, smH + 1);
      g.fillRect(bx + dir * 24, cy, 2, 2);                                   // marca do pênalti
      // gol: moldura com rede, por fora da linha de fundo
      if (goals) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(dir > 0 ? x - 1 : x + w - 3, cy - 10, 4, 20);
      g.fillStyle = '#f8fafc'; g.fillRect(dir > 0 ? x - 1 : x + w - 1, cy - 10, 2, 20); g.fillRect(dir > 0 ? x - 1 : x + w - 3, cy - 10, 4, 1); g.fillRect(dir > 0 ? x - 1 : x + w - 3, cy + 9, 4, 1); }
    }
    for (let i = 0; i < 4; i++) { g.fillStyle = '#f1f5f9'; g.fillRect(x + 3, y + 3 + (i % 2) * (h - 7), 2, 1); }   // cantos
  };
  const pitchDraw = (goals) => (g, d) => {
    const { x, y, w, h } = d;
    if (h > w) {   // campo em pé: desenha deitado e vira de lado
      g.save(); g.translate(x, y); g.transform(0, 1, 1, 0, 0, 0);
      pitchH(g, 0, 0, h, w, goals);
      g.restore();
    } else pitchH(g, x, y, w, h, goals);
  };
  D.pitch = pitchDraw(false);     // campinho do parque (as traves são objetos)
  D.stadium = pitchDraw(true);    // estádios: traves desenhadas no próprio campo

  // ---------- Arquibancada atrás de um gol (voltada para o campo, ao sul) ----------
  K.stand = {
    init: (o) => { o.pw = o.w * TILE; },
    box: (o) => [o.x - o.pw / 2, o.y - 14, o.pw, 14],
    draw: (g, o) => {
      const W = o.pw, x = o.x - W / 2, y = o.y;
      const cols = [o.c1 || '#1d4ed8', o.c2 || '#f5b301'];
      wr(g, 'rgba(15,30,15,0.28)', x + 3, y - 1, W, 4);
      // degraus de concreto com assentos coloridos e torcedores
      for (let t = 0; t < 4; t++) {
        const ty = y - 44 + t * 7;
        wr(g, '#a1a8b3', x, ty, W, 7); wr(g, '#cbd5e1', x, ty, W, 1); wr(g, '#8b929e', x, ty + 6, W, 1);
        wr(g, cols[0], x + 2, ty + 2, W - 4, 3);
        for (let c = 2; c < W - 6; c += 12) wr(g, cols[1], x + c, ty + 2, 6, 3);
        for (let c = 5; c < W - 5; c += 5) {
          const r = hash2(o.tx * 7 + c, o.ty * 3 + t, 21);
          if (r < 0.5) continue;
          wr(g, r > 0.85 ? '#fde68a' : (r > 0.7 ? '#f1c27d' : '#c68642'), x + c, ty - 1, 2, 2);
          wr(g, ['#f8fafc', '#dc2626', '#1d4ed8', '#16a34a', '#f5b301'][Math.floor(r * 100) % 5], x + c - 1, ty + 1, 4, 3);
        }
      }
      // cobertura metálica
      wr(g, '#475569', x - 2, y - 52, W + 4, 6); wr(g, '#64748b', x - 2, y - 52, W + 4, 2); wr(g, '#1f2937', x - 2, y - 47, W + 4, 1);
      for (const px of [x + 2, x + W / 2 - 1, x + W - 4]) wr(g, '#6b7280', px, y - 46, 2, 32);
      // mureta de propaganda e a boca do túnel
      wr(g, '#f8fafc', x, y - 14, W, 10); wr(g, '#c8102e', x, y - 4, W, 4); wr(g, '#9f0d24', x, y - 1, W, 1);
      const label = o.label || 'ESTADIO', tw = pixelTextWidth(label);
      if (W >= tw * 2 + 40) for (const f of [0.25, 0.75]) drawPixelText(g, label, x + W * f - tw / 2, y - 12, '#0b3d8a');
      else drawPixelText(g, label, x + W * 0.25 - tw / 2, y - 12, '#0b3d8a');
      wr(g, '#111827', x + W / 2 - 9, y - 14, 18, 14); wr(g, '#374151', x + W / 2 - 9, y - 14, 18, 2);
    },
  };

  // ---------- Refletor alto de estádio ----------
  K.floodlight = {
    box: (o) => [o.x - 2, o.y - 3, 4, 3],
    draw: (g, o, env) => {
      const { x, y } = o, n = env.night;
      wr(g, '#374151', x - 2, y - 3, 4, 3); wr(g, '#6b7280', x - 1, y - 60, 2, 58); wr(g, '#4b5563', x, y - 60, 1, 58);
      wr(g, '#374151', x - 9, y - 70, 18, 11);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) wr(g, n ? '#fffbe0' : '#e5e7eb', x - 8 + c * 4, y - 69 + r * 5, 3, 4);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 60, r: 80 }] : [],
  };

  // ---------- Hospital municipal ----------
  K.hospital = {
    box: (o) => [o.x - 96, o.y - 34, 192, 34],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night, W = 96;
      wr(g, 'rgba(15,30,15,0.28)', x - W + 3, y - 1, W * 2, 4);
      // corpo de três andares, faixas azuis entre os pisos
      wr(g, '#eef3f8', x - W, y - 62, W * 2, 62);
      wr(g, '#cfd8e3', x - W, y - 66, W * 2, 4); wr(g, '#f8fafc', x - W, y - 66, W * 2, 1);
      wr(g, '#dbe4ee', x - W + W * 2 - 3, y - 62, 3, 62);
      wr(g, '#2b78c2', x - W, y - 42, W * 2, 3); wr(g, '#2b78c2', x - W, y - 22, W * 2, 3);
      wr(g, '#9fb1c4', x - W, y - 2, W * 2, 2);
      for (let f = 0; f < 3; f++) for (let c = -88; c <= 78; c += 16) {
        if (Math.abs(c + 5) < 36) continue;
        drawWindow(g, x + c, y - 58 + f * 20 + (f === 2 ? 2 : 0), 10, 9, n && hash2(o.tx + c, f, 5) > 0.35);
      }
      // equipamentos no telhado
      for (const bx of [-80, -56, 52, 76]) { wr(g, '#9ca3af', x + bx, y - 74, 12, 8); wr(g, '#6b7280', x + bx, y - 74, 12, 2); wr(g, '#374151', x + bx + 3, y - 71, 6, 4); }
      pxCircle(g, x - 68, y - 78, 6, '#1e6f9f'); pxCircle(g, x - 68, y - 80, 6, '#38a1db');
      // bloco central da entrada, com cruz vermelha
      wr(g, '#f8fafc', x - 30, y - 76, 60, 76); wr(g, '#dbe4ee', x + 27, y - 76, 3, 76); wr(g, '#cfd8e3', x - 30, y - 78, 60, 3);
      wr(g, '#2b78c2', x - 30, y - 46, 60, 3);
      wr(g, '#ffffff', x - 11, y - 100, 22, 22); wr(g, '#2b78c2', x - 11, y - 100, 22, 2); wr(g, '#2b78c2', x - 11, y - 80, 22, 2);
      wr(g, '#dc2626', x - 3, y - 97, 6, 16); wr(g, '#dc2626', x - 8, y - 92, 16, 6);
      wr(g, '#2b78c2', x - 26, y - 72, 52, 11); wr(g, '#ffffff', x - 25, y - 71, 50, 1);
      drawPixelText(g, 'HOSPITAL', x - 15, y - 68, '#ffffff');
      for (const wx of [-24, 12]) { drawWindow(g, x + wx, y - 56, 12, 9, n); drawWindow(g, x + wx, y - 36, 12, 9, n); }
      // porta de vidro com marquise para ambulância
      wr(g, '#1f2937', x - 15, y - 24, 30, 24); wr(g, n ? '#ffe29a' : '#8fb4d4', x - 14, y - 23, 13, 23); wr(g, n ? '#ffe29a' : '#8fb4d4', x + 1, y - 23, 13, 23);
      wr(g, '#e5e7eb', x - 40, y - 30, 80, 5); wr(g, '#dc2626', x - 40, y - 26, 80, 2); wr(g, '#9ca3af', x - 40, y - 24, 80, 1);
      for (const px of [-38, 36]) wr(g, '#9ca3af', x + px, y - 24, 3, 24);
      // pronto-atendimento na ala da direita
      wr(g, '#dc2626', x + 54, y - 32, 36, 9); wr(g, '#f8fafc', x + 54, y - 32, 36, 1);
      drawPixelText(g, 'URGENCIA', x + 58, y - 30, '#ffffff');
      wr(g, '#1f2937', x + 62, y - 22, 20, 22); wr(g, n ? '#ffe29a' : '#8fb4d4', x + 63, y - 21, 18, 21); wr(g, '#1f2937', x + 71, y - 21, 1, 21);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 20, r: 70 }, { x: o.x + 70, y: o.y - 16, r: 36 }, { x: o.x - 70, y: o.y - 30, r: 40 }] : [],
  };

  // ---------- Ambulância ----------
  K.ambulance = {
    box: (o) => [o.x - 14, o.y - 8, 28, 8],
    draw: (g, o, env) => {
      const { x, y } = o;
      wr(g, 'rgba(15,30,15,0.3)', x - 14, y - 2, 30, 3);
      wr(g, '#f8fafc', x - 14, y - 17, 28, 15); wr(g, '#e2e8f0', x - 14, y - 6, 28, 3);
      wr(g, '#dc2626', x - 14, y - 11, 28, 2);
      wr(g, '#9fc5e8', x + 6, y - 15, 7, 6);
      wr(g, '#dc2626', x - 8, y - 15, 2, 6); wr(g, '#dc2626', x - 10, y - 13, 6, 2);
      wr(g, ((env.frame || 0) >> 4) & 1 ? '#3b82f6' : '#ef4444', x - 2, y - 19, 4, 2);
      wr(g, '#111827', x - 11, y - 3, 5, 3); wr(g, '#111827', x + 6, y - 3, 5, 3);
    },
  };

  // ---------- Fórum (prédio de justiça): pórtico com seis colunas e frontão ----------
  K.forum = {
    box: (o) => [o.x - 80, o.y - 28, 160, 28],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const stone = '#e7dec7', stoneD = '#cfc3a4', col = '#f6f1e4', colD = '#d9d0b8';
      wr(g, 'rgba(15,30,15,0.28)', x - 80, y - 2, 164, 4);
      wr(g, stone, x - 80, y - 56, 160, 56); wr(g, stoneD, x - 80, y - 60, 160, 5); wr(g, '#f1ead7', x - 80, y - 60, 160, 1);
      for (let c = -80; c < 80; c += 4) wr(g, stoneD, x + c, y - 64, 2, 4);                     // balaustrada
      wr(g, stoneD, x - 80, y - 66, 160, 2);
      // alas laterais com janelas altas
      for (const wx of [-72, -58, 52, 66]) {
        wr(g, stoneD, x + wx - 2, y - 50, 12, 28); wr(g, '#5b4a30', x + wx - 1, y - 49, 10, 27);
        wr(g, n ? '#ffe29a' : '#8fb4d4', x + wx, y - 47, 8, 24); wr(g, '#5b4a30', x + wx + 3, y - 47, 1, 24); wr(g, '#5b4a30', x + wx, y - 36, 8, 1);
        wr(g, stoneD, x + wx - 3, y - 52, 14, 2);
      }
      // fundo do pórtico (escuro) e porta dupla
      wr(g, '#b9ac8b', x - 44, y - 62, 88, 48);
      wr(g, '#3b2a18', x - 11, y - 38, 22, 24); wr(g, '#5b4128', x - 10, y - 37, 10, 23); wr(g, '#5b4128', x + 1, y - 37, 9, 23); wr(g, '#d4af37', x - 3, y - 26, 2, 3); wr(g, '#d4af37', x + 1, y - 26, 2, 3);
      for (const wx of [-30, 22]) { wr(g, '#5b4a30', x + wx, y - 46, 8, 20); wr(g, n ? '#ffe29a' : '#8fb4d4', x + wx + 1, y - 45, 6, 18); }
      // seis colunas
      for (let i = 0; i < 6; i++) {
        const cx = Math.round(x - 41 + i * 15);
        wr(g, col, cx, y - 64, 6, 50); wr(g, colD, cx + 4, y - 64, 2, 50);
        wr(g, '#efe7d2', cx - 1, y - 66, 8, 3); wr(g, '#efe7d2', cx - 1, y - 15, 8, 3);
      }
      // friso com o nome e o frontão triangular
      wr(g, '#f1ead7', x - 46, y - 74, 92, 10); wr(g, stoneD, x - 46, y - 65, 92, 1);
      drawPixelText(g, 'FORUM DE ASSAI', x - 27, y - 72, '#1e3a5f');
      for (let i = 0; i < 18; i++) { const half = 46 - Math.round(i * 2.5); if (half < 2) break; wr(g, i < 2 ? stoneD : col, x - half, y - 74 - i, half * 2, 1); }
      pxCircle(g, x, y - 82, 6, '#c9a24a'); pxCircle(g, x, y - 82, 4, '#1e3a5f'); wr(g, '#f6f1e4', x - 1, y - 86, 2, 8); wr(g, '#f6f1e4', x - 4, y - 83, 8, 1);
      // escadaria
      for (let st = 0; st < 5; st++) wr(g, st % 2 ? '#cfc8bc' : '#e0dacf', x - 50 + st * 2, y - 12 + st * 3, 100 - st * 4, 3);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 28, r: 60 }, { x: o.x - 64, y: o.y - 34, r: 26 }, { x: o.x + 64, y: o.y - 34, r: 26 }] : [],
  };

  // ---------- Ginásio de esportes: teto em abóbada metálica sobre parede de tijolo ----------
  K.ginasio = {
    box: (o) => [o.x - 56, o.y - 30, 112, 30],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      wr(g, 'rgba(15,30,15,0.28)', x - 56, y - 2, 116, 4);
      // abóbada: semielipse com nervuras
      for (let dy = 0; dy < 36; dy++) {
        const half = Math.round(56 * Math.sqrt(1 - (dy / 36) * (dy / 36)));
        if (half < 1) continue;
        const col = dy > 30 ? '#eef2f7' : (dy > 18 ? '#c3cfdc' : '#9fb1c4');
        wr(g, col, x - half, y - 40 - dy, half * 2, 1);
        for (let c = -56; c <= 56; c += 8) if (Math.abs(c) < half - 1) wr(g, dy > 18 ? '#a9b7c7' : '#8497ad', x + c, y - 40 - dy, 1, 1);
      }
      wr(g, '#7b8da3', x - 56, y - 40, 112, 1);
      // parede de tijolo com faixa branca e janelas altas
      wr(g, '#b9503a', x - 56, y - 38, 112, 38);
      for (let r = 0; r < 38; r += 4) { wr(g, '#9c3f2c', x - 56, y - 38 + r, 112, 1); for (let c = (r / 4 % 2) * 6; c < 112; c += 12) wr(g, '#9c3f2c', x - 56 + c, y - 38 + r, 1, 4); }
      wr(g, '#f1f5f9', x - 56, y - 40, 112, 3); wr(g, '#9ca3af', x - 56, y - 3, 112, 3);
      for (let c = -46; c < 46; c += 12) { wr(g, '#f1f5f9', x + c - 1, y - 36, 10, 8); wr(g, n ? '#ffe29a' : '#8fb4d4', x + c, y - 35, 8, 6); }
      // placa e porta
      wr(g, '#0b3d8a', x - 36, y - 26, 72, 9); wr(g, '#f5b301', x - 36, y - 26, 72, 1); wr(g, '#f5b301', x - 36, y - 18, 72, 1);
      drawPixelText(g, 'GINASIO MUNICIPAL', x - 33, y - 24, '#ffffff');
      wr(g, '#1f2937', x - 15, y - 17, 30, 17); wr(g, n ? '#ffe29a' : '#8fb4d4', x - 14, y - 16, 13, 16); wr(g, n ? '#ffe29a' : '#8fb4d4', x + 1, y - 16, 13, 16);
      wr(g, '#e5e7eb', x - 18, y - 19, 36, 2);
      // bolas pintadas na parede
      for (const bx of [-45, 45]) { pxCircle(g, x + bx, y - 13, 6, '#1f2937'); pxCircle(g, x + bx, y - 13, 5, '#f97316'); wr(g, '#1f2937', x + bx - 5, y - 14, 10, 1); wr(g, '#1f2937', x + bx, y - 18, 1, 10); }
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 12, r: 56 }] : [],
  };

  // ---------- Ônibus de viagem (rodoviária) ----------
  K.coach = {
    box: (o) => [o.x - 24, o.y - 10, 48, 10],
    draw: (g, o) => {
      const { x, y } = o, c = o.color || '#1d4ed8';
      wr(g, 'rgba(15,30,15,0.3)', x - 24, y - 2, 50, 3);
      wr(g, '#f8fafc', x - 24, y - 24, 48, 22); wr(g, c, x - 24, y - 9, 48, 5); wr(g, shadeHex(c, -0.3), x - 24, y - 5, 48, 1);
      wr(g, '#1f2937', x - 22, y - 22, 44, 10);
      for (let i = -20; i < 20; i += 8) wr(g, '#8fb4d4', x + i, y - 21, 6, 8);
      wr(g, '#8fb4d4', x + 16, y - 21, 6, 8);
      wr(g, '#111827', x - 18, y - 4, 7, 4); wr(g, '#111827', x + 11, y - 4, 7, 4);
      wr(g, '#f5b301', x + 22, y - 8, 2, 2);
    },
  };

  // ---------- Rodoviária: prédio de vidro com relógio e cobertura das plataformas ----------
  K.rodoviaria = {
    box: (o) => [o.x - 96, o.y - 30, 192, 30],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      wr(g, 'rgba(15,30,15,0.28)', x - 96, y - 2, 196, 4);
      // coberturas das plataformas (laterais), com pilares
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? x - 96 : x + 44;
        wr(g, '#e5e7eb', x0, y - 36, 52, 4); wr(g, '#2b78c2', x0, y - 40, 52, 5); wr(g, '#1d5fa0', x0, y - 36, 52, 1);
        for (let px = 3; px < 52; px += 16) wr(g, '#6b7280', x0 + px, y - 32, 2, 30);
        wr(g, '#9ca3af', x0, y - 3, 52, 3); wr(g, '#facc15', x0, y - 3, 52, 1);
        for (const [i, px] of [[1, 12], [2, 36]]) { wr(g, '#1d5fa0', x0 + px, y - 32, 8, 8); drawPixelText(g, String(i + (side > 0 ? 2 : 0)), x0 + px + 2, y - 30, '#ffffff'); }
      }
      // bloco central
      wr(g, '#e8ecf1', x - 44, y - 58, 88, 58); wr(g, '#c9d1db', x - 44, y - 60, 88, 3); wr(g, '#c9d1db', x + 41, y - 58, 3, 58);
      wr(g, '#1e3a8a', x - 48, y - 64, 96, 6); wr(g, '#2b78c2', x - 48, y - 64, 96, 2);
      wr(g, '#ffffff', x - 30, y - 54, 60, 10); wr(g, '#1e3a8a', x - 30, y - 54, 60, 1); wr(g, '#1e3a8a', x - 30, y - 45, 60, 1);
      drawPixelText(g, 'RODOVIARIA', x - 19, y - 51, '#1e3a8a');
      // torre do relógio
      wr(g, '#e8ecf1', x - 8, y - 84, 16, 22); wr(g, '#c9d1db', x + 5, y - 84, 3, 22); wr(g, '#1e3a8a', x - 10, y - 86, 20, 3);
      pxCircle(g, x, y - 74, 6, '#1f2937'); pxCircle(g, x, y - 74, 5, '#f8fafc'); wr(g, '#1f2937', x, y - 78, 1, 5); wr(g, '#1f2937', x, y - 74, 4, 1);
      // fachada de vidro e portas
      wr(g, '#1f2937', x - 40, y - 38, 80, 38);
      for (let c = -39; c < 39; c += 13) { wr(g, n ? '#ffe29a' : '#6fa3d0', x + c, y - 37, 12, 33); wr(g, n ? '#fff3b0' : '#9cc4e4', x + c + 1, y - 36, 2, 31); }
      wr(g, '#1f2937', x - 13, y - 37, 26, 37); wr(g, n ? '#ffe29a' : '#8fb4d4', x - 12, y - 36, 11, 36); wr(g, n ? '#ffe29a' : '#8fb4d4', x + 1, y - 36, 11, 36);
      wr(g, '#2b78c2', x - 40, y - 40, 80, 3);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 20, r: 64 }, { x: o.x - 70, y: o.y - 26, r: 34 }, { x: o.x + 70, y: o.y - 26, r: 34 }] : [],
  };

  // ---------- Cemitério: túmulos, ciprestes, capela, muro e portão ----------
  K.grave = {
    box: (o) => [o.x - 5, o.y - 3, 10, 3],
    draw: (g, o) => {
      const { x, y } = o, v = Math.floor(hash2(o.tx, o.ty, 8) * 4);
      wr(g, 'rgba(15,30,15,0.25)', x - 6, y - 2, 13, 3);
      wr(g, '#b9b3a8', x - 5, y - 4, 10, 4); wr(g, '#d6d0c4', x - 5, y - 4, 10, 1);
      if (v === 0) { wr(g, '#e5e0d4', x - 1, y - 14, 2, 10); wr(g, '#e5e0d4', x - 4, y - 12, 8, 2); wr(g, '#c4bdb0', x, y - 14, 1, 10); }
      else if (v === 1) { wr(g, '#f1ede4', x - 3, y - 12, 6, 8); wr(g, '#f1ede4', x - 2, y - 14, 4, 2); wr(g, '#c4bdb0', x + 2, y - 12, 1, 8); }
      else if (v === 2) { wr(g, '#a9a395', x - 4, y - 10, 8, 6); wr(g, '#c4bdb0', x - 4, y - 10, 8, 1); wr(g, '#6b7280', x - 1, y - 8, 2, 3); }
      else { wr(g, '#8b8478', x - 1, y - 16, 2, 12); wr(g, '#8b8478', x - 5, y - 13, 10, 2); wr(g, '#f1ede4', x - 4, y - 3, 8, 1); }
      if (hash2(o.tx, o.ty, 9) > 0.55) { const c = ['#f472b6', '#facc15', '#f8fafc', '#fb7185'][Math.floor(hash2(o.tx, o.ty, 10) * 4)]; wr(g, c, x - 3, y - 3, 2, 2); wr(g, c, x + 1, y - 3, 2, 2); wr(g, '#2c6a34', x - 1, y - 2, 2, 2); }
    },
  };
  K.cypress = {
    box: (o) => [o.x - 3, o.y - 3, 6, 3],
    draw: (g, o) => {
      const { x, y } = o;
      wr(g, 'rgba(10,30,10,0.28)', x - 7, y - 2, 14, 3);
      wr(g, '#5b3a1f', x - 1, y - 6, 3, 6);
      for (let r = 0; r < 46; r++) {
        const half = Math.round(7 * Math.sin(Math.min(1, (r + 2) / 36) * Math.PI * 0.5) * (1 - (r > 36 ? (r - 36) / 12 : 0) * 0.5));
        if (half < 1) continue;
        const yy = y - 8 - r;
        wr(g, r % 5 === 4 ? '#14401f' : '#1b5228', x - half, yy, half * 2 + 1, 1);
        wr(g, '#2e7a3d', x - half + 1, yy, Math.max(1, Math.floor(half * 0.7)), 1);
      }
    },
  };
  K.chapel = {
    box: (o) => [o.x - 36, o.y - 22, 72, 22],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      wr(g, 'rgba(15,30,15,0.28)', x - 36, y - 2, 76, 4);
      wr(g, '#f4f1ea', x - 32, y - 40, 64, 40); wr(g, '#d9d4c7', x + 29, y - 40, 3, 40); wr(g, '#bdb6a6', x - 32, y - 3, 64, 3);
      for (let i = 0; i < 20; i++) wr(g, i < 2 ? '#e0765a' : (i % 4 === 3 ? '#a8442f' : '#c2553a'), x - 38 + Math.floor(i * 1.0), y - 62 + i, 76 - Math.floor(i * 2), 1);
      wr(g, '#a8442f', x - 38, y - 42, 76, 2);
      wr(g, '#f4f1ea', x - 8, y - 56, 16, 12); wr(g, '#5b3a1f', x - 8, y - 56, 16, 1);
      wr(g, '#e5e7eb', x - 1, y - 78, 2, 18); wr(g, '#e5e7eb', x - 5, y - 73, 10, 2);
      wr(g, '#3b2a18', x - 7, y - 26, 14, 26); pxCircle(g, x, y - 26, 7, '#3b2a18'); wr(g, '#5b4128', x - 6, y - 26, 12, 26); wr(g, '#3b2a18', x, y - 26, 1, 26);
      for (const wx of [-26, 18]) { wr(g, '#5b4a30', x + wx - 1, y - 33, 10, 20); wr(g, n ? '#ffe29a' : '#7aa8d4', x + wx, y - 32, 8, 18); wr(g, '#5b4a30', x + wx + 3, y - 32, 1, 18); }
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 16, r: 40 }] : [],
  };
  // trecho de muro (horizontal ou vertical) e pilar do portão
  K.cemwall = {
    box: (o) => (o.pillar ? [o.x - 5, o.y - 6, 10, 6] : (o.vert ? [o.x - 2, o.y - 16, 4, 16] : [o.x - 8, o.y - 6, 16, 6])),
    draw: (g, o) => {
      const { x, y } = o;
      if (o.pillar) {
        wr(g, 'rgba(15,30,15,0.25)', x - 6, y - 2, 13, 3);
        wr(g, '#f1ead7', x - 5, y - 36, 10, 36); wr(g, '#cfc3a4', x + 3, y - 36, 2, 36); wr(g, '#e0d6bb', x - 6, y - 38, 12, 3); wr(g, '#cfc3a4', x - 6, y - 36, 12, 1);
        wr(g, '#1f2937', x - 2, y - 42, 4, 4);
        return;
      }
      if (o.vert) { wr(g, '#e8e1cf', x - 2, y - 22, 4, 22); wr(g, '#cfc3a4', x + 1, y - 22, 1, 22); wr(g, '#f6f1e4', x - 3, y - 23, 6, 2); return; }
      wr(g, '#e8e1cf', x - 8, y - 14, 16, 14); wr(g, '#cfc3a4', x - 8, y - 4, 16, 4); wr(g, '#f6f1e4', x - 8, y - 15, 16, 2); wr(g, '#bdb298', x - 8, y - 13, 16, 1);
    },
  };
  // arco do portão: placa com o nome e grades, desenhada entre os dois pilares (sem colisão)
  K.cemgate = {
    box: null,
    draw: (g, o) => {
      const { x, y } = o, w = o.gw || 48;
      wr(g, '#1f2937', x - w / 2, y - 42, w, 4);
      for (let c = -w / 2 + 2; c < w / 2 - 2; c += 4) wr(g, '#374151', x + c, y - 38, 1, 8);
      wr(g, '#f1ead7', x - w / 2 - 6, y - 58, w + 12, 18); wr(g, '#cfc3a4', x - w / 2 - 6, y - 41, w + 12, 1); wr(g, '#cfc3a4', x - w / 2 - 6, y - 58, w + 12, 1);
      drawPixelText(g, 'CEMITERIO', x - 18, y - 56, '#1f2937'); drawPixelText(g, 'MUNICIPAL', x - 18, y - 48, '#1f2937');
      wr(g, '#f1ead7', x - 1, y - 66, 2, 8); wr(g, '#f1ead7', x - 4, y - 63, 8, 2);
    },
  };
  // ---------- Igreja Matriz São José, fachada para OESTE (para a praça) ----------
  // Planta OSM ~55x31 m -> 9x5 tiles. Nave longa na horizontal; o bloco da fachada, com as DUAS torres
  // quadradas iguais (cúpula cinza-esverdeada e cruz), fica na ponta ESQUERDA, e a escadaria desce para a
  // esquerda. Fachada creme, frontão entre as torres, porta e janelas em arco, óculo; telhado terracota em
  // duas águas. Como a câmera olha do sul, a fachada oeste aparece como uma faixa iluminada (luz vem da
  // esquerda) à esquerda do bloco das torres.
  // Âncora: o.x = centro horizontal da planta (9 tiles: o.x-72 .. o.x+72), o.y = base (lado sul).
  // Colisão: o.x-56 .. o.x+72, o.y-58 .. o.y-4. A escadaria (o.x-72 .. o.x-57) fica fora da caixa (pisável);
  // a porta fica em (o.x-59, o.y-30), na face oeste.
  K.church_w = {
    box: (o) => [o.x - 56, o.y - 58, 128, 54],
    // jogador a oeste do prédio (escadaria/fachada) e ao sul da base da torre norte fica na frente
    sortY: (o, px, py) => (px < o.x - 56 && py > o.y - 58 ? py - 1 : o.y),
    draw: (g, o, env) => {
      const X = o.x, Y = o.y, n = env.night;
      const cream = '#efe3c4', creamL = '#fbf4e0', creamD = '#d9c89f', gold = '#e9c46a', goldD = '#c9a24a';
      const dome = '#7d8a83', domeD = '#5c6862', domeL = '#a9b5ae';
      const roof = '#b5553a', roofD = '#933f2b', roofL = '#cf6f52', roofN = '#a24a33';
      const glass = n ? '#ffd66b' : '#4b5563', glassB = n ? '#fde68a' : '#3b6ea8';
      const wood = '#5b3a1f', step = '#d6d0c6', stepD = '#bdb6ab';
      wr(g, 'rgba(15,30,15,0.28)', X - 54, Y - 4, 130, 4);
      // torre: frente sul em (tx, base), altura h
      const tower = (tx, base, h) => {
        const top = base - h;
        wr(g, cream, tx, top, 16, h); wr(g, creamD, tx + 13, top, 3, h); wr(g, creamL, tx, top, 1, h);
        for (const ry of [top, top + 22, base - 26]) wr(g, gold, tx - 1, ry, 18, 2);
        // sineira em arco e janela alta
        wr(g, goldD, tx + 4, top + 5, 7, 13); pxCircle(g, tx + 7, top + 6, 3, goldD); wr(g, glass, tx + 5, top + 6, 5, 11); pxCircle(g, tx + 7, top + 6, 2, glass);
        wr(g, goldD, tx + 5, top + 28, 5, 10); wr(g, glass, tx + 6, top + 29, 3, 8);
        // coroamento: base, cúpula cinza-esverdeada, lanterna e cruz
        wr(g, cream, tx + 1, top - 5, 14, 5); wr(g, creamD, tx + 12, top - 5, 3, 5);
        pxCircle(g, tx + 8, top - 7, 6, domeD); pxCircle(g, tx + 7, top - 8, 5, dome); wr(g, domeL, tx + 4, top - 11, 2, 3);
        wr(g, domeD, tx + 6, top - 16, 3, 4);
        wr(g, '#f5b301', tx + 7, top - 23, 1, 8); wr(g, '#f5b301', tx + 5, top - 20, 5, 1);
      };
      // torre norte (atrás)
      tower(X - 61, Y - 58, 44);
      // nave: parede sul com janelas em arco e telhado de duas águas
      const nx = X - 38, nw = 110;
      wr(g, roofN, nx, Y - 62, nw, 16);                       // água norte
      wr(g, roof, nx, Y - 46, nw, 20);                        // água sul
      for (let c = 1; c < nw; c += 3) { wr(g, roofD, nx + c, Y - 62, 1, 15); wr(g, roofD, nx + c, Y - 45, 1, 18); }
      wr(g, roofL, nx, Y - 47, nw, 2);                        // cumeeira
      wr(g, roofD, nx + nw - 2, Y - 62, 2, 36);               // empena leste
      wr(g, roofD, nx, Y - 27, nw, 1);                        // beiral
      wr(g, cream, nx, Y - 26, nw, 22); wr(g, gold, nx, Y - 26, nw, 2); wr(g, creamD, nx, Y - 6, nw, 2);
      for (let c = 10; c < nw - 6; c += 14) {
        wr(g, creamD, nx + c - 4, Y - 24, 1, 18);             // pilastra
        wr(g, goldD, nx + c, Y - 20, 6, 11); pxCircle(g, nx + c + 3, Y - 20, 3, goldD);
        wr(g, glass, nx + c + 1, Y - 19, 4, 9); pxCircle(g, nx + c + 3, Y - 20, 2, glass);
      }
      // bloco da fachada (entre as torres) visto de cima, com o frontão em perfil
      wr(g, cream, X - 54, Y - 64, 16, 30); wr(g, creamD, X - 54, Y - 34, 16, 2);
      wr(g, gold, X - 54, Y - 64, 16, 1);
      // torre sul (na frente)
      tower(X - 56, Y - 4, 64);
      // face oeste (fachada principal), iluminada: frontão, óculo, janelas e porta em arco
      const fx = X - 62;
      wr(g, creamL, fx, Y - 58, 6, 54); wr(g, gold, fx, Y - 58, 6, 1); wr(g, creamD, fx + 5, Y - 58, 1, 54);
            // frontão triangular entre as torres (visto de lado, sobe acima da face oeste) com cruz
      for (let i = 0; i < 4; i++) wr(g, i === 0 ? goldD : creamL, fx + 3 - i, Y - 62 + i, 1 + i * 2 > 6 ? 6 : 1 + i * 2, 1);
      wr(g, '#f5b301', fx + 3, Y - 67, 1, 5); wr(g, '#f5b301', fx + 2, Y - 66, 3, 1);
      pxCircle(g, fx + 3, Y - 47, 2, goldD); wr(g, glassB, fx + 2, Y - 48, 2, 2);            // óculo
      wr(g, goldD, fx + 1, Y - 42, 4, 6); wr(g, glass, fx + 2, Y - 41, 2, 4);                 // janela em arco
      wr(g, '#3b2412', fx, Y - 35, 5, 11); wr(g, n ? '#f59e0b' : wood, fx + 1, Y - 34, 3, 10); // porta
      wr(g, goldD, fx, Y - 36, 5, 1);
      wr(g, gold, fx, Y - 22, 6, 1);
      // adro e escadaria descendo para a esquerda (pisável)
      wr(g, '#d8cbb0', X - 66, Y - 50, 4, 38);
      for (let s = 0; s < 4; s++) wr(g, s % 2 ? stepD : step, X - 68 - s * 2, Y - 48 + s, 2, 34 - s * 2);
      wr(g, '#b9ab8e', X - 72, Y - 50, 10, 2); wr(g, '#b9ab8e', X - 72, Y - 14, 10, 2);   // muretas das rampas
      wr(g, '#a1957b', X - 72, Y - 48, 1, 34);
    },
    lights: (o, env) => env.night ? [{ x: o.x - 60, y: o.y - 30, r: 30 }, { x: o.x + 16, y: o.y - 16, r: 40 }, { x: o.x - 48, y: o.y - 60, r: 14 }, { x: o.x - 48, y: o.y - 114, r: 12 }] : [],
  };
})();
