'use strict';
// Memorial da Imigração Japonesa ("Castelo Japonês"), a partir das fotos de referência (frente, escadaria, aérea de drone,
// vista da rua dos ipês). Geometria em MEMORIAL (cidade.js).
//  - Castelo: paredes brancas, 4 pavimentos que afinam para cima; telhados bege-acinzentados com beiral largo de forro
//    branco e caibros aparentes; dois frontões triangulares treliçados no 1º telhado, um frontão curvo (karahafu)
//    treliçado no 2º e o grande frontão do topo de ponta virada; janelas em fenda vertical; base de pedra escura nas
//    laterais e muretas de concreto cinza na frente.
//  - Entorno: escadaria cinza em dois lances com corrimão vermelho, jardim de pedras marrons com areia em zigue-zague,
//    cicas, agaves e lanterna de pedra; rampa clara de corrimão vermelho; torii vermelho, portão vermelho, quatro
//    bandeiras, cerca de bambu; mastro de refletores; torres de antena.

(function () {
  const C = {
    grass: '#66a94e', grassL: '#86c164', grassD: '#4c8a3a',
    conc: '#7a838d', concL: '#98a1aa', concD: '#5c646d',      // concreto cinza (muretas, escada)
    ramp: '#cbc9c1', rampL: '#dcdad3', rampD: '#b3b1a9',      // rampa clara
    plaza: '#8b929a', plazaL: '#9aa1a9',
    red: '#e0452e', redL: '#f27a5e', redD: '#a8301f',
    soil: '#8a5a3a', sand: '#d8c49b', sandD: '#c2ad83',
    roxa: '#9c4a2c', roxaD: '#7a3520', roxaL: '#b5603a',
    rock: '#9a826a', rockL: '#b9a184', rockD: '#6b5a49', rockG: '#7d7a72',
  };
  const inR = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];

  // pedra irregular (vista de cima/frente): linhas de largura variável, topo claro, base escura
  function rock(g, x, y, w, h, seed, gray) {
    for (let j = 0; j < h; j++) {
      const t = j / h, wob = Math.round((hash2(seed, j, 4) - 0.5) * 3);
      const half = Math.max(1, Math.round((w / 2) * Math.sqrt(1 - (2 * t - 1) ** 2 * 0.8)) + wob);
      const c = gray ? (t < 0.3 ? '#a3a097' : t < 0.75 ? '#85827a' : '#605d57') : (t < 0.3 ? C.rockL : t < 0.75 ? C.rock : C.rockD);
      wr(g, c, x - half, y - h + j, half * 2, 1);
      wr(g, gray ? '#57544e' : '#5a4a3b', x + half - 2, y - h + j, 2, 1);
    }
    softShadow(g, x - w / 2, y, w, 2);
  }
  function rail(g, x0, y0, x1, y1) {           // corrimão vermelho: tubo e postes
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      if (i % 16 === 0) wr(g, C.redD, x, y + 1, 1, 4);
      wr(g, C.red, x - 1, y - 1, 2, 2); wr(g, C.redL, x - 1, y - 1, 1, 1);
    }
  }
  function steps(g, r) {
    const [x, y, w, h] = r;
    for (let yy = y; yy < y + h; yy += 6) { wr(g, '#a3abb3', x, yy, w, 3); wr(g, '#c3c9ce', x, yy, w, 1); wr(g, '#69717a', x, yy + 3, w, 3); wr(g, '#565d65', x, yy + 5, w, 1); }
  }
  function wall(g, x, y, w, h) {                // mureta de concreto vista de cima: topo claro + face
    wr(g, C.conc, x, y, w, h); wr(g, C.concL, x, y, w, 2); wr(g, C.concL, x, y, 1, h); wr(g, C.concD, x + w - 1, y, 1, h); wr(g, C.concD, x, y + h - 1, w, 1);
  }

  DECAL_DRAW.memorial_chao = (g, d) => {
    if (typeof MEMORIAL === 'undefined' || !MEMORIAL) return;
    const M = MEMORIAL, tr = g.getTransform();
    const qx0 = Math.max(d.x, Math.round(-tr.e)), qy0 = Math.max(d.y, Math.round(-tr.f));
    const qx1 = Math.min(d.x + d.w, qx0 + 512), qy1 = Math.min(d.y + d.h, qy0 + 512);
    const [gx, gy, gw, gh] = M.garden;
    const sandX = (y) => gx + 52 + 34 * Math.sin((y - gy) / 26);   // trilha de areia em zigue-zague no jardim
    const paved = (x, y) => inR(x, y, M.ramp) || inR(x, y, M.back);
    // grama: um tom só com pintas leves e tufos; nada de manchas em bloco
    wr(g, C.grass, qx0, qy0, qx1 - qx0, qy1 - qy0);
    const deco = new Uint8Array((qx1 - qx0) * (qy1 - qy0));   // grama livre onde cabem tufos e florzinhas
    for (let y = qy0; y < qy1; y++) for (let x = qx0; x < qx1; x++) {
      const h = hash2(x, y, 5);
      let c = null;
      if (paved(x, y)) c = h > 0.97 ? C.rampL : C.ramp;
      else if (inR(x, y, M.plaza) || (y >= M.fenceY && x >= M.gate[0] && x < M.gate[1])) c = h > 0.97 ? C.plazaL : (x % 24 === 0 || y % 24 === 0) ? '#7f868e' : C.plaza;
      else if (inR(x, y, M.terrace) || inR(x, y, M.landing)) c = h > 0.97 ? C.concL : '#8a939c';
      else if (inR(x, y, M.block)) c = C.conc;
      else if (inR(x, y, M.garden)) {
        const dx = Math.abs(x - sandX(y));
        c = dx < 6 ? (h > 0.8 ? C.sandD : C.sand) : dx < 8 ? C.sandD : h > 0.6 ? C.grass : h > 0.3 ? '#5c9c45' : '#8f7a55';
      } else {
        if (h > 0.992) c = C.grassL; else if (h < 0.008) c = C.grassD;
        else if (h > 0.9 && hash2(x, y + 1, 5) > 0.9 && hash2(x - 1, y, 5) < 0.5) c = '#5a9a44';
        else { const t = grassTone(x, y, C.grass); if (t !== C.grass) c = t; }
        if (y < M.walkY - 4 && !inR(x - 4, y, M.plaza) && !inR(x + 4, y, M.plaza) && !inR(x, y + 4, M.plaza) && !inR(x, y - 4, M.plaza)) deco[(y - qy0) * (qx1 - qx0) + (x - qx0)] = 1;
      }
      if (c) wr(g, c, x, y, 1, 1);
    }
    for (let y = qy0; y < qy1; y++) for (let x = qx0; x < qx1; x++) if (deco[(y - qy0) * (qx1 - qx0) + (x - qx0)]) grassDeco(g, x, y);
    // tufos de grama espalhados (2 px), que quebram o liso sem virar xadrez
    for (let i = 0; i < 260; i++) {
      const x = Math.floor(hash2(i, 1, 31) * WORLD_MW * TILE), y = Math.floor(hash2(i, 2, 31) * M.walkY);
      if (x < qx0 || x >= qx1 || y < qy0 || y >= qy1) continue;
      wr(g, C.grassD, x, y, 1, 2); wr(g, C.grassD, x + 2, y, 1, 2); wr(g, C.grassL, x + 1, y - 1, 1, 2);
    }
    // jardim: pedras agrupadas junto da trilha e uma fileira grande no pé, como na foto
    for (let i = 0; i < 60; i++) {
      const x = gx + 8 + Math.floor(hash2(i, 1, 21) * (gw - 16)), y = gy + 14 + Math.floor(hash2(i, 2, 21) * (gh - 20));
      if (Math.abs(x - sandX(y)) < 13) continue;
      rock(g, x, y, 12 + Math.floor(hash2(i, 3, 21) * 12), 8 + Math.floor(hash2(i, 4, 21) * 6), i, false);
    }
    for (let x = gx + 6; x < gx + gw; x += 12) rock(g, x, gy + gh, 18, 13, x, false);
    // terraço: muretas cinza na frente (a escada chega pelo vão) e nas pontas
    const [tx, ty, tw] = M.terrace, [ux, uy, uw, uh] = M.upper;
    wall(g, tx, ty + 18, ux - tx, 6); wall(g, ux + uw, ty + 18, tx + tw - ux - uw, 6);
    wall(g, tx - 4, ty - 6, 4, 30); wall(g, tx + tw, ty - 6, 4, 30);
    // escadaria: degraus com piso claro e espelho escuro bem marcados; muretas grossas com o corrimão vermelho por cima
    steps(g, M.upper); steps(g, M.lower);
    const [lx, ly, lw, lh] = M.lower, [ax, ay, aw] = M.landing;
    wall(g, lx - 6, ly - 6, 6, lh + 6); wall(g, lx + lw, ly + 6, 6, lh - 6);
    wall(g, ax - 6, ay - 6, aw + 12, 6); wall(g, ux - 6, uy, 6, uh); wall(g, ux + uw, uy, 6, uh + 24);
    rail(g, lx - 3, ly + lh, lx - 3, ay - 2); rail(g, lx + lw + 3, ly + lh, lx + lw + 3, ly + 6); rail(g, lx + lw / 2, ly + lh - 2, lx + lw / 2, ly + 4);
    rail(g, ux - 3, uy + uh, ux - 3, uy); rail(g, ux + uw + 3, uy + uh + 18, ux + uw + 3, uy); rail(g, ux + uw / 2, uy + uh - 2, ux + uw / 2, uy + 4);
    // rampa: concreto liso com meio-fio dos dois lados e sombra no lado de baixo, subindo até o passeio dos fundos
    const [rx, ry, rw, rh] = M.ramp, [bx, by, bw, bh] = M.back;
    wr(g, C.rampD, rx, ry, 3, rh); wr(g, '#9d9b94', rx + rw - 3, by + bh, 3, rh - (by + bh - ry));
    for (let y = ry; y < ry + rh; y++) if (hash2(1, y >> 3, 3) > 0.5) wr(g, 'rgba(120,118,110,0.12)', rx + 3, y, rw - 6, 1);   // emendas do concreto, discretas
    for (let y = ry + 40; y < ry + rh; y += 40) wr(g, C.rampD, rx + 3, y, rw - 6, 1);
    wr(g, C.rampD, bx, by, bw, 2); wr(g, '#9d9b94', bx, by + bh - 2, rx - bx, 2);
    rail(g, rx + rw, ry + rh, rx + rw, by + 2); rail(g, rx + rw, by + 2, bx + 6, by + 2); rail(g, rx, ry + rh, rx, M.terrace[1] + 24);
    // degrau de pedra do jardim para o terraço (foto 2) e o meio-fio da praça
    for (let s = 0; s < 4; s++) wr(g, s % 2 ? '#7b7468' : '#958d7f', gx + 40, gy + s * 4, 24, 4);
    wr(g, '#6f767e', M.plaza[0], M.plaza[1], M.plaza[2], 2);
  };

  // ---------------- Castelo ----------------
  const K = {
    wall: '#f4f4f0', wallS: '#dedcd6', wallD: '#c6c4bd',
    roof: '#8e988d', roofL: '#a9b2a6', roofD: '#6b7469', ridge: '#596158',
    eave: '#efeee9', rafter: '#c9c7c0',
    lat: '#8f938f', latL: '#f2f2ee',
    stone: '#5f5a52', stoneL: '#79736a', stoneD: '#433f39',
    win: '#30353b', winN: '#ffd877', door: '#6b4a30',
  };
  // telhado de um nível: beiral largo (forro branco com caibros) e a água inclinada por cima, pontas um pouco viradas
  function roof(g, cx, y, w0, w1, h) {          // w0 = largura no beiral, w1 = largura no alto
    wr(g, K.eave, cx - w0 / 2, y - 4, w0, 5); wr(g, K.wallD, cx - w0 / 2, y + 1, w0, 1);
    for (let x = cx - w0 / 2 + 3; x < cx + w0 / 2; x += 6) wr(g, K.rafter, x, y - 3, 1, 4);
    for (let j = 0; j < h; j++) {
      const w = Math.round(w1 + (w0 - w1) * (j / h));
      wr(g, j === 0 ? K.ridge : j % 3 === 1 ? K.roofL : K.roof, cx - w / 2, y - 4 - h + j, w, 1);
      if (j % 3 === 0 && j) for (let tx = cx - w / 2 + ((j / 3) % 2) * 2; tx < cx + w / 2; tx += 4) wr(g, K.roofD, tx, y - 4 - h + j, 1, 1);   // juntas das telhas
    }
    wr(g, K.roofD, cx - w0 / 2, y - 5, w0, 1);
    wr(g, K.roof, cx - w0 / 2 - 2, y - 7, 3, 3); wr(g, K.roof, cx + w0 / 2 - 1, y - 7, 3, 3);
    wr(g, K.eave, cx - w0 / 2 - 2, y - 5, 2, 2); wr(g, K.eave, cx + w0 / 2, y - 5, 2, 2);
  }
  function lattice(g, x0, y0, x1, y1, inside) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (inside(x, y)) wr(g, (x + y) % 3 === 0 || (x - y) % 3 === 0 ? K.latL : K.lat, x, y, 1, 1);
  }
  // frontão triangular treliçado (chidori-hafu) com moldura branca e telhadinho
  function gable(g, cx, by, half, h) {
    // telhadinho (borda cinza), moldura branca e a treliça dentro, todos com a ponta em cima
    const inside = (x, y) => y < by - 2 && Math.abs(x + 0.5 - cx) < (half - 4) * (y - (by - h)) / h - 1;
    for (let j = 0; j < h; j++) { const w = Math.round((half + 2) * (j / h)); wr(g, K.roofD, cx - w - 1, by - h + j, w * 2 + 2, 1); }
    for (let j = 1; j < h; j++) { const w = Math.round(half * (j / h)); wr(g, K.latL, cx - w, by - h + j, w * 2, 1); }
    lattice(g, cx - half, by - h, cx + half, by, inside);
    wr(g, K.latL, cx - half, by - 2, half * 2, 2);
  }
  // frontão curvo (karahafu) treliçado
  function karahafu(g, cx, by, half, h) {
    const top = (x) => by - h + Math.round(h * 0.55 * ((x - cx) / half) ** 2);
    for (let x = cx - half - 3; x < cx + half + 3; x++) { const t = Math.min(by - 2, top(Math.max(cx - half, Math.min(cx + half, x)))); wr(g, K.roof, x, t - 3, 1, 3); wr(g, K.latL, x, t, 1, 1); }
    lattice(g, cx - half + 3, by - h, cx + half - 3, by, (x, y) => y > top(x) + 1);
    wr(g, K.latL, cx - half, by - 1, half * 2, 2);
  }
  function wallBlock(g, cx, by, w, h) {
    wr(g, K.wall, cx - w / 2, by - h, w, h);
    wr(g, K.wallS, cx + w / 2 - 6, by - h, 6, h); wr(g, K.wallD, cx + w / 2 - 1, by - h, 1, h);
  }
  function slits(g, cx, y, w, n, hgt, night, pair) {   // janelas em fenda vertical
    for (let i = 0; i < n; i++) {
      const x = Math.round(cx - w / 2 + (w / (n + 1)) * (i + 1));
      const c = K.win;   // à noite K.win vira o tom escuro sobre a fachada iluminada
      if (pair) { wr(g, c, x - 2, y, 1, hgt); wr(g, c, x, y, 1, hgt); wr(g, c, x + 2, y, 1, hgt); }
      else wr(g, c, x - 1, y, 2, hgt);
    }
  }

  // Âncora: o.x = centro, o.y = pé da frente (terraço). Ocupa ~196 px de largura e ~205 px de altura.
  const castelo_memorial = {
    box: (o) => [o.x - 96, o.y - 40, 192, 40],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const day = { wall: K.wall, wallS: K.wallS, wallD: K.wallD, eave: K.eave, rafter: K.rafter, latL: K.latL, lat: K.lat, win: K.win };
      if (n) Object.assign(K, { wall: '#f6dc84', wallS: '#e2c164', wallD: '#c9a64c', eave: '#f8e6a4', rafter: '#d9bd6a', latL: '#fbe9a8', lat: '#b39550', win: '#6e521c' });   // fachada banhada de luz dourada (fotos noturnas)
      softShadow(g, x - 100, y - 4, 200, 6);
      // faixa de pedra escura na frente toda, com a porta de madeira dentro dela (fotos 2-4)
      const SB = 18, b0 = y;   // a pedra encosta direto no terraço, sem faixa de grama
      for (let j = 0; j < SB; j++) {
        for (let i = -84; i < 84; i += 4) wr(g, hash2(i + (j >> 1) * 2, j >> 1, 3) > 0.5 ? K.stone : K.stoneL, x + i + (j >> 1) % 2 * 2, b0 - SB + j, 4, 1);
        if (j % 2 === 1 && hash2(j, 1, 4) > 0.3) wr(g, K.stoneD, x - 84, b0 - SB + j, 168, 1);
      }
      wr(g, K.stoneD, x + 78, b0 - SB, 6, SB);
      wr(g, '#3a2a1c', x - 9, b0 - 22, 18, 22); wr(g, K.door, x - 8, b0 - 21, 16, 21);
      wr(g, '#4a3220', x, b0 - 21, 1, 21); wr(g, '#4a3220', x - 7, b0 - 20, 14, 1); wr(g, '#4a3220', x - 7, b0 - 11, 14, 1);
      if (n) wr(g, 'rgba(255,216,119,0.6)', x - 8, b0 - 2, 16, 2);
      // face lateral direita (vista 3/4): esconde a ponta da rampa, que entra por trás do castelo
      for (let j = 0; j < SB; j++) for (let i = 84; i < 102; i += 4) wr(g, hash2(i, j >> 1, 5) > 0.5 ? K.stoneD : K.stone, x + i, b0 - SB + j, 4, 1);
      wr(g, K.wallD, x + 84, b0 - SB - 58, 18, 58); wr(g, K.wallS, x + 84, b0 - SB - 58, 2, 58);
      for (let k = 0; k < 2; k++) { wr(g, K.win, x + 90 + k * 6, b0 - SB - 48, 2, 10); wr(g, K.win, x + 90 + k * 6, b0 - SB - 10, 1, 5); }
      // 1º pavimento: fendas compridas em cima, trios de fendas logo acima da pedra
      let b = b0 - SB;
      wallBlock(g, x, b, 168, 58);
      slits(g, x, b - 48, 168, 9, 10, n, false);
      slits(g, x, b - 10, 168, 8, 5, n, true);
      wr(g, K.wall, x - 10, b - 4, 20, 4);   // verga sobre a porta
      b -= 58;
      roof(g, x, b, 204, 176, 9);
      // 2º pavimento + os dois frontões triangulares do 1º telhado
      wallBlock(g, x, b - 12, 136, 28); slits(g, x, b - 34, 136, 6, 7, n, false);
      gable(g, x - 36, b - 10, 18, 18); gable(g, x + 36, b - 10, 18, 18);
      b -= 40;
      roof(g, x, b, 168, 144, 8);
      // 3º pavimento + frontão curvo
      wallBlock(g, x, b - 11, 92, 22); slits(g, x, b - 28, 92, 4, 6, n, false);
      karahafu(g, x, b - 9, 22, 14);
      b -= 33;
      roof(g, x, b, 120, 100, 7);
      // o grande frontão do topo, de ponta virada, direto sobre o último telhado (3 pavimentos visíveis + o sótão do frontão)
      const th = 32, half = 40, by = b - 9;
      for (let j = 0; j < th; j++) { const w = Math.round(half * (j / th)); wr(g, K.roof, x - w - 4, by - th + j, w * 2 + 8, 1); wr(g, K.roofL, x - w - 4, by - th + j, 2, 1); }
      for (let j = 2; j < th; j++) { const w = Math.round((half - 4) * (j / th)); wr(g, K.latL, x - w, by - th + j, w * 2, 1); }
      lattice(g, x - half, by - th + 4, x + half, by, (px, py) => Math.abs(px + 0.5 - x) < (half - 7) * (py - (by - th)) / th);
      wr(g, K.latL, x - half + 2, by - 2, half * 2 - 4, 2);
      wr(g, K.roof, x - 2, by - th - 5, 4, 6); wr(g, K.roofD, x - 1, by - th - 8, 2, 3);   // ponta virada para cima
      Object.assign(K, day);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 50, r: 110, c: '255,205,110', k: 0.6 }, { x: o.x, y: o.y - 130, r: 80, c: '255,205,110', k: 0.5 }, { x: o.x, y: o.y - 180, r: 50, c: '255,205,110', k: 0.4 }] : [],
  };

  // ---------------- Entorno ----------------
  // torre de antena treliçada: vermelha e branca (o.red) ou cinza, com plataforma e antenas no alto
  const antena = {
    box: (o) => [o.x - 8, o.y - 4, 16, 4],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, H = o.h || 150, f = env.frame || 0;
      softShadow(g, x - 12, y - 2, 24, 3);
      for (let j = 0; j < H; j++) {
        const half = Math.round(9 - 6 * (j / H));
        const c = o.red ? (Math.floor(j / 16) % 2 ? '#f4f4f0' : '#d8352b') : (j % 2 ? '#8e959b' : '#a9b0b5');
        wr(g, c, x - half, y - j, 2, 1); wr(g, c, x + half - 2, y - j, 2, 1);
        const k = j % 14, dd = Math.round((half - 1) * (k / 7 - 1));
        wr(g, o.red ? '#c9a9a4' : '#7d848a', x + dd, y - j, 1, 1); wr(g, o.red ? '#c9a9a4' : '#7d848a', x - dd - 1, y - j, 1, 1);
        if (k === 0) wr(g, c, x - half, y - j, half * 2, 1);
      }
      const top = y - H;
      wr(g, o.red ? '#d8352b' : '#7d848a', x - 9, top - 2, 18, 2);
      for (const [dx, h] of [[-7, 10], [-3, 14], [2, 12], [6, 9]]) wr(g, '#b9bec2', x + dx, top - 2 - h, 1, h);
      wr(g, '#e8e9e6', x - 9, top - 10, 3, 6); wr(g, '#e8e9e6', x + 7, top - 12, 3, 6);
      wr(g, '#dfe2e3', x - 4, top + 14, 5, 5);   // parabólica
      if (!env.night || Math.floor(f / 30) % 2 === 0) wr(g, env.night ? '#ff3b2b' : '#b0281f', x - 1, top - 18, 3, 3);
    },
    lights: (o, env) => env.night && Math.floor((env.frame || 0) / 30) % 2 === 0 ? [{ x: o.x, y: o.y - (o.h || 150) - 17, r: 14, c: '255,50,40', k: 0.7 }] : [],
  };

  // mastro alto vermelho com três pares de refletores (foto 3)
  const mastro_luz = {
    box: (o) => [o.x - 2, o.y - 3, 4, 3],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, H = 150;
      softShadow(g, x - 4, y - 1, 8, 2);
      wr(g, C.red, x - 1, y - H, 2, H); wr(g, C.redL, x - 1, y - H, 1, H);
      for (const hy of [H, H - 14, H - 28]) { wr(g, '#5a5f64', x - 6, y - hy, 12, 1); wr(g, env.night ? '#fff4c8' : '#d9dde0', x - 7, y - hy - 3, 4, 3); wr(g, env.night ? '#fff4c8' : '#d9dde0', x + 3, y - hy - 3, 4, 3); }
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 130, r: 70, k: 0.6 }] : [],
  };

  // torii vermelho no pé da escadaria; passa-se por baixo
  const torii_memorial = {
    box: (o) => [o.x, o.y, 0, 0],
    draw: (g, o) => {
      const x = o.x, y = o.y, half = 24;
      softShadow(g, x - half - 3, y - 1, half * 2 + 6, 3);
      for (const lx of [x - half, x + half - 4]) { wr(g, C.red, lx, y - 52, 4, 52); wr(g, C.redL, lx, y - 52, 1, 52); wr(g, C.redD, lx + 3, y - 52, 1, 52); }
      wr(g, C.red, x - half - 4, y - 42, half * 2 + 8, 3); wr(g, C.redD, x - half - 4, y - 40, half * 2 + 8, 1);   // nuki
      wr(g, C.red, x - 2, y - 52, 4, 10);
      wr(g, C.red, x - half - 8, y - 56, half * 2 + 16, 5); wr(g, C.redL, x - half - 6, y - 56, half * 2 + 12, 1);  // kasagi
      wr(g, C.red, x - half - 11, y - 59, 4, 4); wr(g, C.red, x + half + 7, y - 59, 4, 4);
      wr(g, C.redD, x - half - 8, y - 52, half * 2 + 16, 1);
    },
  };

  const lanterna_pedra = {
    box: (o) => [o.x - 4, o.y - 3, 8, 3],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, s = '#8d8a82', sd = '#5f5c56', sl = '#b1aea5';
      softShadow(g, x - 6, y - 1, 12, 2);
      wr(g, s, x - 5, y - 3, 10, 3); wr(g, s, x - 2, y - 11, 4, 8); wr(g, s, x - 5, y - 13, 10, 2);
      wr(g, sd, x - 4, y - 19, 8, 6); wr(g, env.night ? '#ffd877' : '#3a3834', x - 2, y - 18, 4, 4);
      wr(g, s, x - 8, y - 22, 16, 3); wr(g, sl, x - 6, y - 24, 12, 2); wr(g, s, x - 1, y - 27, 2, 3);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 16, r: 16, k: 0.5 }] : [],
  };

  const cica = {
    box: (o) => [o.x, o.y, 0, 0],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 12, y - 1, 24, 3);
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * (i / 11), L = 12 + (i % 3) * 2;
        for (let k = 1; k <= L; k++) {
          const px = Math.round(x - Math.cos(a) * k), py = Math.round(y - 4 - Math.sin(a) * k * 0.7 + (k * k) / 40);
          wr(g, k > L - 4 ? '#4f9a3f' : '#2c6b32', px, py, 1, 1);
          if (k % 2 === 0) wr(g, '#3f8a3a', px, py + 1, 1, 1);
        }
      }
      wr(g, '#5a4630', x - 2, y - 4, 4, 4);
    },
  };
  const agave = {
    box: (o) => [o.x, o.y, 0, 0],
    draw: (g, o) => {
      const x = o.x, y = o.y;
      softShadow(g, x - 8, y - 1, 16, 2);
      for (const [dx, h] of [[-7, 6], [-5, 9], [-2, 12], [0, 13], [2, 11], [5, 9], [7, 6]]) {
        for (let k = 0; k < h; k++) wr(g, k > h - 3 ? '#a8c79a' : '#6f9e78', x + Math.round(dx * k / h), y - k, 1, 1);
      }
    },
  };

  // as quatro bandeiras do pé do morro (foto 5): Paraná, Brasil, Japão e Assaí; tremulando
  // as quatro bandeiras do pé do morro (foto 5): Paraná, Brasil, Japão e Assaí; tremulando. Bandeira de Assaí pela imagem
  // oficial enviada: campo azul, raios e faixas amarelas, retângulo amarelo central com o brasão.
  const bandeiras = {
    box: (o) => [o.x - 2, o.y - 3, 70, 3],
    draw: (g, o, env) => {
      const f = env.frame || 0, FW = 18, FH = 12;
      const flags = [
        (fx, fy) => { wr(g, '#2f8f4e', fx, fy, FW, FH); wr(g, '#ffffff', fx + 4, fy, FW - 8, FH); wr(g, '#1f4f9a', fx + 6, fy + 3, 6, 6); wr(g, '#ffffff', fx + 6, fy + 5, 6, 1); },   // Paraná
        (fx, fy) => { wr(g, '#1f9a48', fx, fy, FW, FH); 
          for (let j = 0; j < 10; j++) { const hw = j < 5 ? j + 3 : 12 - j; wr(g, '#f2d230', fx + 9 - hw, fy + 1 + j, hw * 2, 1); }
          wr(g, '#2a3f9a', fx + 6, fy + 4, 6, 4); wr(g, '#2a3f9a', fx + 7, fy + 3, 4, 6); },                                                                                       // Brasil
        (fx, fy) => { wr(g, '#ffffff', fx, fy, FW, FH); wr(g, '#c8102e', fx + 7, fy + 3, 4, 6); wr(g, '#c8102e', fx + 6, fy + 4, 6, 4); wr(g, '#dddddd', fx, fy + FH - 1, FW, 1); },   // Japão
        (fx, fy) => { const Y = '#f5c400', B = '#1f3f9a';
          wr(g, B, fx, fy, FW, FH);
          for (let j = 0; j < FH; j++) { const t = Math.round(j * (FW - 1) / (FH - 1)); wr(g, Y, fx + t, fy + j, 1, 1); wr(g, Y, fx + FW - 1 - t, fy + j, 1, 1); }   // raios diagonais
          wr(g, Y, fx + 5, fy, 1, FH); wr(g, Y, fx + FW - 6, fy, 1, FH); wr(g, Y, fx, fy + 3, FW, 1); wr(g, Y, fx, fy + FH - 4, FW, 1);                         // faixas em cruz
          wr(g, Y, fx + 5, fy + 2, 8, 8);                                                                                                                    // retângulo central
          wr(g, '#ffffff', fx + 7, fy + 4, 4, 4); wr(g, '#2f6fb3', fx + 8, fy + 5, 2, 2); wr(g, '#7a7a7a', fx + 7, fy + 3, 4, 1);                              // brasão (coroa e escudo)
          wr(g, '#2f8f4e', fx + 6, fy + 4, 1, 4); wr(g, '#2f8f4e', fx + 11, fy + 4, 1, 4); wr(g, '#c8102e', fx + 7, fy + 8, 4, 1); },                      // Assaí
      ];
      for (let i = 0; i < 4; i++) {
        const px = o.x + i * 22, py = o.y, h = 62;
        softShadow(g, px - 1, py - 1, 4, 2);
        wr(g, C.red, px, py - h, 2, h); wr(g, '#d9d9d4', px - 1, py - h - 2, 4, 2);
        const wave = Math.round(Math.sin(f * 0.08 + i));
        flags[i](px + 2, py - h + 1 + wave);
        wr(g, 'rgba(0,0,0,0.12)', px + 2 + FW - 4, py - h + 1 + wave, 4, FH);   // dobra do pano
      }
    },
  };

  // grade vermelha que continua a mureta da escada até a rua (fotos 3 e 5)
  const grade_vermelha = {
    box: (o) => [o.x - 2, o.y0, 4, o.y - o.y0],
    draw: (g, o) => {
      const x = o.x;
      for (let y = o.y0; y <= o.y; y += 4) { wr(g, C.red, x - 1, y - 18, 2, 18); wr(g, C.redL, x - 1, y - 18, 1, 18); }
      wr(g, C.redD, x - 2, o.y0 - 20, 4, o.y - o.y0 + 2); wr(g, C.red, x - 2, o.y0 - 20, 4, 1);
      wr(g, C.red, x - 2, o.y0 - 4, 4, o.y - o.y0); softShadow(g, x + 2, o.y0, 3, o.y - o.y0);
    },
  };

  const portao_vermelho = {
    box: (o) => [o.x - 30, o.y - 4, 6, 4],
    draw: (g, o) => {
      const x = o.x - 30, y = o.y;
      wr(g, C.redD, x, y - 26, 30, 2); wr(g, C.red, x, y - 24, 30, 2); wr(g, C.red, x, y - 4, 30, 2);
      for (let i = 0; i < 30; i += 3) { wr(g, C.red, x + i, y - 26, 2, 24); wr(g, C.redL, x + i, y - 26, 1, 24); }
      wr(g, C.redD, x + 28, y - 28, 3, 28);
    },
  };

  const cerca_bambu = {
    box: (o) => [o.x, o.y - 4, o.w, 4],
    draw: (g, o) => {
      const y = o.y;
      softShadow(g, o.x, y - 1, o.w, 2);
      wr(g, C.red, o.x - 2, y - 26, 3, 26);
      for (let x = o.x + 2; x < o.x + o.w; x += 4) {
        const h = 20 + Math.round(hash2(x, 1, 9) * 4);
        wr(g, '#d9c27e', x, y - h, 3, h); wr(g, '#efdc9e', x, y - h, 1, h); wr(g, '#a88f4f', x + 2, y - h, 1, h);
        for (let k = 6; k < h; k += 7) wr(g, '#b69e5c', x, y - k, 3, 1);
      }
      wr(g, '#8d7440', o.x, y - 14, o.w, 1);
    },
  };

  // casa de telha de barro (as da rua, fotos aéreas)
  const casa_telha = {
    box: (o) => [o.x, o.y - o.d, o.w, o.d],
    draw: (g, o) => {
      const x = o.x, y = o.y, w = o.w, d = o.d, wallC = o.c ? '#ece2cf' : '#f0eee8';
      softShadow(g, x, y - 1, w + 4, 3);
      wr(g, wallC, x, y - 16, w, 16); wr(g, '#cfc6b4', x, y - 2, w, 2);
      for (let i = 10; i < w - 8; i += 22) { wr(g, '#5f7a8f', i + x, y - 12, 8, 6); wr(g, '#ffffff', i + x, y - 13, 8, 1); }
      const top = y - 16 - d + 18;
      for (let j = 0; j < d - 14; j++) {
        const c = j < (d - 14) / 2 ? (j % 3 === 0 ? '#b5482f' : '#cf5c3c') : (j % 3 === 0 ? '#9e3d27' : '#b94e33');
        wr(g, c, x - 3, top + j, w + 6, 1);
      }
      for (let i = x - 3; i < x + w + 3; i += 4) wr(g, 'rgba(90,30,20,0.25)', i, top, 1, d - 14);
      wr(g, '#8a3522', x - 3, top + Math.round((d - 14) / 2), w + 6, 1);
      wr(g, '#7d2f1e', x - 3, top + d - 15, w + 6, 2);
    },
  };

  Object.assign(WORLD_KINDS, { castelo_memorial, antena, mastro_luz, torii_memorial, lanterna_pedra, cica, agave, bandeiras, portao_vermelho, grade_vermelha, cerca_bambu });
})();
