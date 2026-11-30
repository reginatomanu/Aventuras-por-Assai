'use strict';
// Dados do mundo aberto — o município de Assaí em um mapa só.
// O TERRENO (ruas, quarteirões, praças, lagos, córregos, mata e lavouras) vem de js/world-map.js, gerado por
// tools/build_world_map.py a partir da geografia REAL (OpenStreetMap + satélite). Aqui ficam os prédios,
// objetos, moradores e textos, sempre posicionados pelos pontos reais (WORLD_POI) e não por números soltos.
//
// Fontes dos textos: site de turismo da Prefeitura (turismo.assai.pr.gov.br, páginas Início,
// Patrimônio Cultural, Natureza e Lazer, Turismo Rural e História) e a Proposta de Mundo Aberto.
// Todos os textos ainda precisam de revisão da Secretaria de Cultura e Turismo.

// Posições calculadas na montagem do mapa (ex.: onde fica o chapéu perdido da missão)
const WORLD_SPOTS = {};

function decodeWorldMap(m) {
  const raw = atob(WORLD_MAP_RLE);
  let i = 0;
  for (let k = 0; k < raw.length; k += 2) {
    const n = raw.charCodeAt(k), t = raw.charCodeAt(k + 1);
    for (let j = 0; j < n; j++, i++) m.set(i % WORLD_MW, (i / WORLD_MW) | 0, t);
  }
}

function buildAssaiMap(m) {
  decodeWorldMap(m);
  const T = WT, P = WORLD_POI;
  const land = (t) => !WT_SOLID.has(t) && !isRoadT(t) && t !== T.STAIRS && t !== T.RIVER;
  const is = (...ts) => (t) => ts.includes(t);
  // procura o tile livre mais próximo que aceite o objeto (em espiral)
  const near = (x, y, ok = land, r = 16) => {
    for (let d = 0; d <= r; d++) {
      for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        const xx = x + dx, yy = y + dy;
        if (ok(m.get(xx, yy)) && m.isFree(xx, yy)) return [xx, yy];
      }
    }
    return [x, y];
  };
  const put = (k, x, y, props = {}, ok) => { const [xx, yy] = near(x, y, ok); return m.obj(k, xx, yy, props); };
  const tree = (x, y, type, ok) => put('tree', x, y, { type }, ok);
  const sidewalk = is(T.SIDEWALK, T.PLAZA);
  const zone = (id, name, cx, cy, rx, ry, opts) => m.zone(id, name, cx - rx, cy - ry, cx + rx, cy + ry, opts);
  // tiles de um tipo num raio (para enfeitar parques e margens de lago)
  const ring = (cx, cy, r, ok) => {
    const out = [];
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (ok(x, y)) out.push([x, y]);
    return out;
  };
  const spread = (list, n) => (list.length ? Array.from({ length: n }, (_, i) => list[Math.floor((i + 0.5) * list.length / n)]) : []);

  // =================== Memorial da Imigração Japonesa (castelo no Morro do Castelo) ===================
  const [mx, my] = P.memorial;
  m.obj('castle', mx, my + 1, { id: 'memorial', name: 'Memorial da Imigração Japonesa' });
  m.obj('antenna', mx + 5, my - 2, {}); m.obj('antenna', mx + 5, my - 3, {});
  put('plaque', mx - 4, my + 3, { id: 'pl_memorial' }, is(T.PLAZA));
  put('toro', mx - 6, my + 2, {}, is(T.PLAZA)); put('toro', mx + 6, my + 2, {}, is(T.PLAZA));
  put('portal', mx + 3, my + 3, { stage: 3, label: 'FASE 1-3' }, is(T.PLAZA));
  for (const [x, y] of [[mx - 7, my - 4], [mx + 7, my - 4], [mx - 8, my + 3], [mx + 8, my + 3]]) tree(x, y, 'sakura', is(T.HILL));
  put('busstop', mx, my + 9, { stop: 'memorial' }, sidewalk);

  // =================== Praça e Igreja Matriz São José ===================
  const [px, py] = P.praca, [cx, cy] = P.matriz;
  m.obj('church', cx, cy + 1, { id: 'matriz' });
  put('fountain', px, py, {}, is(T.PLAZA));
  put('board', px - 3, py + 2, { id: 'board' }, is(T.PLAZA));
  put('totem', px + 3, py + 2, { id: 'totem' }, is(T.PLAZA));
  put('plaque', cx + 5, cy + 2, { id: 'pl_matriz' }, is(T.PLAZA));
  for (const [x, y] of [[px - 5, py - 4], [px + 5, py - 4], [px - 5, py + 4], [px + 5, py + 4], [px - 2, py - 5], [px + 2, py + 5]]) put('palm', x, y, {}, is(T.MEADOW));
  for (const [x, y] of [[px - 2, py + 2], [px + 2, py - 2], [px - 4, py], [px + 4, py]]) put('bench', x, y, {}, is(T.PLAZA));
  put('busstop', px + 9, py + 1, { stop: 'praca' }, sidewalk);

  // =================== Templo Budista Shoshinji ===================
  const [sx, sy] = P.shoshinji;
  m.obj('shoshinji', sx, sy, { id: 'shoshinji' });
  put('bell', sx + 4, sy + 3, { id: 'sino' }, is(T.GARDEN));
  put('plaque', sx - 2, sy + 4, { id: 'pl_shoshinji' }, is(T.GARDEN, T.PATH));
  put('toro', sx - 3, sy + 3, {}, is(T.GARDEN)); put('toro', sx + 2, sy + 3, {}, is(T.GARDEN));
  put('plant', sx - 5, sy + 2, { id: 'p1' }, is(T.GARDEN)); put('plant', sx - 4, sy + 4, { id: 'p2' }, is(T.GARDEN)); put('plant', sx + 5, sy + 4, { id: 'p3' }, is(T.GARDEN));
  tree(sx - 5, sy - 2, 'sakura', is(T.GARDEN)); tree(sx + 5, sy - 2, 'green', is(T.GARDEN));

  // =================== Parque Mitsuo Ikeda ("Zerinho") — fotos 24 a 31 ===================
  // Lago com o torii vermelho dentro d'água e a ponte de concreto atravessando, calçadão em volta com
  // postes vermelhos e pequenos toriis, e ao norte do lago: campinho, meia quadra de basquete,
  // campo de malha, pista de skate e parquinho.
  const [lx, ly] = P.lagoikeda;
  m.obj('torii', P.torii[0], P.torii[1], {});
  if (P.lake_box) {
    const [lx0, ly0, lx1, ly1] = P.lake_box, by = P.bridge_y[0];
    m.decal(lx0 - 1, by, lx1 + 1, by, 'bridge');
    // calçadão: pequenos toriis e postes vermelhos
    const walk = ring(Math.round((lx0 + lx1) / 2), Math.round((ly0 + ly1) / 2), Math.max(lx1 - lx0, ly1 - ly0), (x, y) => m.get(x, y) === T.PATH);
    spread(walk.filter(([x, y]) => y !== by), 4).forEach(([x, y]) => { if (m.isFree(x, y)) m.obj('minitorii', x, y); });
    spread(walk.filter(([x, y]) => y !== by), 14).forEach(([x, y]) => { if (m.isFree(x, y)) m.obj('redpost', x, y); });
  }
  const shore = ring(lx, ly, 14, (x, y) => land(m.get(x, y)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isWaterT(m.get(x + dx, y + dy))));
  WORLD_TRASH.length = 0;
  for (const [x, y] of spread(shore.slice(2), 6)) WORLD_TRASH.push(near(x, y));
  const [ix, iy] = P.ikeda;
  if (P.park_north) {
    // área livre (gramado) ao norte do lago
    const [nx0, ny0, nx1, ny1] = P.park_north;
    let gx0 = 1e9, gy0 = 1e9, gx1 = -1, gy1 = -1;
    for (let y = ny0; y <= ny1; y++) for (let x = nx0; x <= nx1; x++) {
      if (m.get(x, y) !== T.MEADOW && m.get(x, y) !== T.GRASS && m.get(x, y) !== T.COURT && m.get(x, y) !== T.PITCH) continue;
      gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gy0 = Math.min(gy0, y); gy1 = Math.max(gy1, y);
    }
    const W = gx1 - gx0 + 1, H = gy1 - gy0 + 1;
    if (W >= 8 && H >= 12) {
      m.rect(gx0, gy0, gx1, gy1, T.MEADOW);
      // campinho de futebol (grama sintética)
      m.rect(gx0, gy0, gx1, gy0 + 5, T.PITCH); m.decal(gx0, gy0, gx1, gy0 + 5, 'pitch');
      m.obj('goal', gx0, gy0 + 3, { flip: false }); m.obj('goal', gx1, gy0 + 3, { flip: true });
      // meia quadra de basquete e campo de malha
      const half = Math.floor(W / 2);
      m.rect(gx0, gy0 + 7, gx0 + half - 2, gy0 + 9, T.COURT); m.decal(gx0, gy0 + 7, gx0 + half - 2, gy0 + 9, 'halfcourt');
      m.obj('hoop', gx0, gy0 + 9);
      m.decal(gx0 + half, gy0 + 7, gx1, gy0 + 9, 'malhablue');
      // pista de skate e parquinho
      m.rect(gx0, gy0 + 11, gx0 + half, Math.min(gy1, gy0 + 15), T.PLAZA); m.decal(gx0, gy0 + 11, gx0 + half, Math.min(gy1, gy0 + 15), 'skate');
      m.obj('playground', gx0 + half + Math.floor((W - half) / 2) + 1, Math.min(gy1, gy0 + 15));
    }
  }
  const parkLawn = ring(ix, iy, 14, (x, y) => m.get(x, y) === T.MEADOW);
  const ipeTypes = ['ipe-branco', 'ipe-branco', 'green', 'ipe-amarelo', 'green'];
  spread(parkLawn, 10).forEach(([x, y], i) => tree(x, y, ipeTypes[i % ipeTypes.length], is(T.MEADOW)));
  put('bench', ix - 2, iy + 3, {}, is(T.MEADOW, T.PATH)); put('bench', ix + 3, iy + 2, {}, is(T.MEADOW, T.PATH));
  put('bin', ix, iy + 4, { id: 'bin_parque' }, is(T.MEADOW, T.PATH, T.SAND));
  put('plaque', ix + 2, iy + 4, { id: 'pl_ikeda' }, is(T.MEADOW, T.PATH, T.SAND));
  put('portal', ix - 4, iy + 5, { stage: 2, label: 'FASE 1-2' }, is(T.MEADOW));
  put('busstop', P.rodoviaria[0], P.rodoviaria[1], { stop: 'parque' }, sidewalk);

  // =================== Avenida Rio de Janeiro: comércio dos dois lados ===================
  // As lojas ocupam a primeira faixa de cada quarteirão encostada na calçada da avenida (antes das casas).
  const freeRect = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (m.get(x, y) !== T.GRASS || !m.isFree(x, y)) return false;
    return true;
  };
  let shopSeed = 7;
  const rowsBy = new Map(WORLD_AV_ROWS.map(([y, x0, x1]) => [y, [x0, x1]]));
  for (const side of [-1, 1]) {
    let y = WORLD_AV_ROWS.length ? WORLD_AV_ROWS[0][0] : 0;
    const yEnd = WORLD_AV_ROWS.length ? WORLD_AV_ROWS[WORLD_AV_ROWS.length - 1][0] : -1;
    while (y <= yEnd) {
      const r = rowsBy.get(y);
      if (!r) { y++; continue; }
      const w = 4 + (shopSeed % 2);
      // fachada encostada na calçada: lado oeste termina 2 tiles antes do asfalto, leste começa 2 depois
      const x0 = side < 0 ? r[0] - 1 - w : r[1] + 2;
      if (freeRect(x0, y - 2, x0 + w - 1, y)) {
        m.obj('shop', x0, y, { w, seed: shopSeed++ });
        y += 3;
      } else y++;
    }
  }
  // =================== Rua Manoel Ribas: ipês brancos dos dois lados ===================
  WORLD_IPES.forEach(([x, y]) => { if (m.isFree(x, y) && m.get(x, y) === T.SIDEWALK) m.obj('tree', x, y, { type: 'ipe-branco' }); });
  put('portal', P.entrada[0], P.entrada[1], { stage: 1, label: 'FASE 1-1' }, sidewalk);
  put('plaque', P.entrada[0] + 2, P.entrada[1], { id: 'pl_bemvindo' }, sidewalk);

  // =================== Parque do Bairro Eldorado (praça esportiva) ===================
  const [ex, ey] = P.eldorado;
  put('gym', ex - 2, ey, {}, is(T.MEADOW, T.GRASS)); put('gym', ex + 2, ey, {}, is(T.MEADOW, T.GRASS));
  put('bench', ex, ey + 3, {}, is(T.MEADOW, T.GRASS));
  const pitch = ring(ex, ey, 10, (x, y) => m.get(x, y) === T.PITCH);
  if (pitch.length) {
    const xs = pitch.map((p) => p[0]), midY = Math.round(pitch.reduce((a, p) => a + p[1], 0) / pitch.length);
    m.obj('goal', Math.min(...xs), midY, { flip: false }); m.obj('goal', Math.max(...xs), midY, { flip: true });
  }

  // =================== Colégio Estadual de Educação Profissional + Agência Vale do Sol ===================
  const [vx, vy] = P.valedosol;
  m.obj('ceep', vx, vy, { id: 'ceep' });
  put('flag', vx - 9, vy + 2, { colors: ['#16a34a', '#f5b301'] }, is(T.PLAZA)); put('flag', vx - 8, vy + 2, { colors: ['#0b4ea2', '#16a34a'] }, is(T.PLAZA)); put('flag', vx - 7, vy + 2, { colors: ['#0055a4', '#f5b301'] }, is(T.PLAZA));
  put('schoolbus', vx + 6, vy + 3, {}, is(T.PLAZA));
  put('car', vx + 3, vy + 3, { color: '#f8fafc' }, is(T.PLAZA)); put('car', vx + 9, vy + 3, { color: '#dc2626' }, is(T.PLAZA));
  put('plaque', vx - 5, vy + 3, { id: 'pl_valedosol' }, is(T.PLAZA));
  const spot = near(vx - 8, vy, is(T.MEADOW));
  m.obj('plantspot', spot[0], spot[1], { id: 'plantspot' }); m.obj('ipe', spot[0], spot[1], { id: 'ipe' });
  put('busstop', vx, vy + 6, { stop: 'valedosol' }, sidewalk);

  // =================== Igreja Tenrikyo Três Barras ===================
  const [tx, ty] = P.tenrikyo;
  m.obj('tenrikyo', tx, ty, { id: 'tenrikyo' });
  put('plaque', tx - 4, ty + 3, { id: 'pl_tenrikyo' }, is(T.PLAZA, T.GARDEN));
  put('busstop', tx, ty + 6, { stop: 'tenrikyo' });
  tree(tx - 6, ty - 2, 'sakura', is(T.GARDEN)); tree(tx + 6, ty - 2, 'sakura', is(T.GARDEN));

  // =================== Lagoa Kato ===================
  const [kx, ky] = P.kato;
  const kshore = ring(kx, ky, 14, (x, y) => land(m.get(x, y)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWaterT(m.get(x + a, y + b))));
  spread(kshore, 6).forEach(([x, y], i) => tree(x, y, ['green', 'ipe-rosa', 'green', 'ipe-amarelo', 'green', 'sakura'][i]));
  put('bench', kx, ky + 9, {}); put('plaque', kx - 3, ky + 9, { id: 'pl_kato' });
  put('busstop', kx + 3, ky + 11, { stop: 'kato' });
  WORLD_SPOTS.chapeu = near(kx - 9, ky + 3);

  // =================== Zona rural: sítios do roteiro de turismo ===================
  const [bx, by] = P.ballarini;
  put('farmhouse', bx, by - 1, { w: 6, roof: '#a8442f' }, is(T.MEADOW));
  put('fence', bx + 3, by + 2, { w: 5 }, is(T.MEADOW)); put('hay', bx + 6, by); put('hay', bx + 7, by + 1); put('tractor', bx - 5, by + 2);
  put('plaque', bx - 2, by + 3, { id: 'pl_ballarini' }); put('busstop', bx + 2, by + 6, { stop: 'ballarini' });

  const [ux, uy] = P.suculentas;
  put('greenhouse', ux - 5, uy - 1, {}, is(T.MEADOW)); put('farmhouse', ux + 5, uy - 1, { w: 5, roof: '#c9603e' }, is(T.MEADOW));
  for (const [x, y] of [[ux - 6, uy + 3], [ux - 2, uy + 4], [ux + 2, uy + 3], [ux + 6, uy + 4]]) put('pots', x, y, {}, is(T.SUCC, T.MEADOW));
  for (const [x, y] of [[ux - 4, uy + 3], [ux + 4, uy + 3], [ux - 8, uy + 4]]) put('cactus', x, y, {}, is(T.SUCC, T.MEADOW));
  put('plaque', ux, uy - 3, { id: 'pl_suculentas' }); put('busstop', ux, uy + 7, { stop: 'suculentas' });

  const [fx, fy] = P.felix;
  put('farmhouse', fx - 4, fy - 1, { w: 6, roof: '#b5502f' }, is(T.MEADOW));
  put('hammock', fx + 1, fy + 2, {}, is(T.MEADOW)); put('hammock', fx + 2, fy + 5, {}, is(T.MEADOW));
  for (const [x, y] of [[fx - 7, fy - 5], [fx + 7, fy - 5], [fx - 7, fy + 5], [fx + 7, fy + 5]]) tree(x, y, 'green');
  put('plaque', fx, fy - 4, { id: 'pl_felix' }); put('busstop', fx, fy + 8, { stop: 'felix' });

  const [kbx, kby] = P.kobo;
  put('farmhouse', kbx, kby - 3, { w: 6, roof: '#7b8794', japanese: true }, is(T.MEADOW));
  put('fence', kbx - 8, kby + 6, { w: 16 }, is(T.MEADOW, T.HORTA)); put('hay', kbx + 7, kby - 4); put('tractor', kbx - 6, kby - 4);
  put('plaque', kbx + 4, kby - 1, { id: 'pl_kobo' }); put('busstop', kbx + 5, kby - 8, { stop: 'kobo' });

  // Lavouras: algodão (fardos), cafezal e o trator
  const F = WORLD_FIELDS;
  if (F.algodao) { const [ax, ay] = F.algodao.at; put('bale', ax, ay); put('bale', ax + 2, ay); put('bale', ax + 1, ay - 1); put('tractor', ax + 6, ay + 2); }
  if (F.cafe) { const [qx, qy] = F.cafe.at; put('farmhouse', qx + 3, qy + 9, { w: 4, roof: '#c2563a' }); }
  if (F.soja) { const [ox, oy] = F.soja.at; put('hay', ox, oy - 8); }

  // Mata a nordeste: trilha com tronco caído até o mirante, rumo ao vale do Tibagi
  const [gx, gy] = P.gate;
  m.obj('gate', gx, gy, { id: 'gate' });
  // a trilha chega pelo leste: placa, ponto de ônibus e a guarda Ana ficam do lado de fora da mata
  put('plaque', gx + 3, gy - 1, { id: 'pl_gate' });
  put('busstop', gx + 5, gy + 1, { stop: 'mata' });
  const [rx, ry] = P.mirante;
  put('plaque', rx + 2, ry - 1, { id: 'pl_tibagi' }, is(T.MEADOW)); put('bench', rx - 2, ry + 1, {}, is(T.MEADOW));

  // Templo Budista Nitirem Chu Jionim (borda noroeste)
  const [nx, ny] = P.nitirem;
  m.obj('tenrikyo', nx, ny, { id: 'nitirem', roof: '#b4533a' });
  put('plaque', nx - 4, ny + 3, { id: 'pl_nitirem' }, is(T.PLAZA, T.GARDEN));

  // =================== Cidade: casas nos quarteirões reais e postes nas calçadas ===================
  m.houseBlocks(WORLD_BLOCKS, { home: WORLD_HOME_BLOCK });
  for (const [x, y] of WORLD_LAMPS) m.lamp(x, y);
  // sítios e galpões vistos no satélite
  const poiList = Object.values(P);
  WORLD_FARMS.forEach(([x, y], i) => {
    if (i % 2 || poiList.some(([px2, py2]) => Math.abs(px2 - x) < 16 && Math.abs(py2 - y) < 12)) return;
    put('farmhouse', x, y, { w: 4 + (i % 3), roof: ['#b5502f', '#a8442f', '#7b8794', '#c2563a'][i % 4] }, is(T.GRASS, T.MEADOW));
  });

  // =================== Zonas (nome que aparece ao entrar; "main" contam para "Conhecer Assaí") ===================
  zone('memorial', 'Memorial da Imigração Japonesa', mx, my, 10, 9, { main: true, short: 'CASTELO', bus: 'memorial' });
  zone('praca', 'Praça da Matriz', px, py, 9, 8, { main: true, short: 'MATRIZ', bus: 'praca' });
  zone('shoshinji', 'Templo Budista Shoshinji', sx, sy, 6, 5, { main: true, short: 'TEMPLO' });
  {
    const bx = [P.lake_box, P.park_north].filter(Boolean);
    if (bx.length) m.zone('parque', 'Parque Mitsuo Ikeda', Math.min(...bx.map((b) => b[0])) - 2, Math.min(...bx.map((b) => b[1])) - 1, Math.max(...bx.map((b) => b[2])) + 2, Math.max(...bx.map((b) => b[3])) + 2, { main: true, short: 'IKEDA', bus: 'parque' });
    else zone('parque', 'Parque Mitsuo Ikeda', ix, iy, 13, 13, { main: true, short: 'IKEDA', bus: 'parque' });
  }
  zone('esportes', 'Parque do Bairro Eldorado', ex, ey, 8, 7, { main: true, short: 'ELDORADO' });
  zone('valedosol', 'Colégio e Agência Vale do Sol', vx, vy, 11, 6, { main: true, short: 'VALE DO SOL', bus: 'valedosol' });
  zone('tenrikyo', 'Igreja Tenrikyo Três Barras', tx, ty, 8, 6, { main: true, short: 'TENRIKYO', bus: 'tenrikyo' });
  zone('nitirem', 'Templo Budista Nitirem', nx, ny, 8, 6, { short: 'NITIREM' });
  zone('kato', 'Lagoa Kato', kx, ky, 15, 13, { main: true, short: 'L. KATO', bus: 'kato' });
  zone('ballarini', 'Sítio Ballarini', bx, by, 10, 8, { main: true, short: 'BALLARINI', bus: 'ballarini' });
  zone('suculentas', 'Rancho Suculentas', ux, uy, 10, 8, { main: true, short: 'SUCULENTAS', bus: 'suculentas' });
  zone('felix', 'Estância Félix', fx, fy, 10, 9, { main: true, short: 'FELIX', bus: 'felix' });
  zone('kobo', 'Sítio Kobo', kbx, kby, 11, 9, { main: true, short: 'KOBO', bus: 'kobo' });
  zone('mata', 'Mata do Tibagi', gx, gy, 7, 7, { short: 'MATA', bus: 'mata' });
  zone('tibagi', 'Mirante do vale do Tibagi', rx, ry, 8, 6, { main: true, short: 'TIBAGI' });
  if (F.algodao) m.zone('algodao', 'Lavouras de Algodão', ...F.algodao.box, { short: 'ALGODAO' });
  if (F.cafe) m.zone('cafe', 'Cafezais', ...F.cafe.box, { short: 'CAFE' });
  if (F.soja) m.zone('soja', 'Plantações de Soja', ...F.soja.box, { short: 'SOJA' });
  if (WORLD_IPES.length) {
    const xs = WORLD_IPES.map((p) => p[0]), ys = WORLD_IPES.map((p) => p[1]);
    m.zone('ipes', 'Rua Manoel Ribas (ipês brancos)', Math.min(...xs) - 1, Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys), { short: 'IPES BRANCOS' });
  }
  if (WORLD_AVENIDA) m.zone('avenida', 'Avenida Rio de Janeiro', ...WORLD_AVENIDA, { short: 'AV. RIO DE JANEIRO' });
  m.zone('centro', 'Centro de Assaí', ...WORLD_CITY, {});
  m.zone('rural', 'Zona Rural de Assaí', 0, 0, WORLD_MW - 1, WORLD_MH - 1, {});

  // =================== Moradores: cada um no seu lugar real ===================
  WORLD_SPOTS.praca = near(px, py + 3, is(T.PLAZA, T.SIDEWALK));
  WORLD_SPOTS.entrada = near(P.entrada[0] + 1, P.entrada[1] + 1, sidewalk);
  WORLD_SPOTS.ikeda = near(ix - 2, iy + 4, is(T.MEADOW, T.PATH));
  WORLD_SPOTS.memorial = near(mx, my + 4, is(T.PLAZA));
  WORLD_SPOTS.valedosol = near(vx - 2, vy + 4, is(T.PLAZA, T.SIDEWALK));
  WORLD_SPOTS.shoshinji = near(sx, sy + 4, is(T.GARDEN, T.PATH));
  WORLD_SPOTS.kato = near(kx, ky + 8);
  const where = {
    tuti: near(px, py + 3, is(T.PLAZA, T.SIDEWALK)),
    kiyoko: near(px + 1, py + 6), yumi: near(px - 3, py + 3), akemi: near(mx - 2, my + 3),
    hideo: near(sx - 2, sy + 5), leo: near(ex + 1, ey + 2), bia: near(ex - 2, ey + 2),
    rosa: near(ix + 1, iy + 3), julio: near(vx - 3, vy + 3), mariko: near(tx + 2, ty + 3),
    joaquim: F.cafe ? near(F.cafe.at[0], F.cafe.at[1] + 8) : near(px, py), zeca: near(bx, by + 3),
    neide: near(ux, uy + 2), lurdes: near(fx - 2, fy + 3), severino: F.algodao ? near(F.algodao.at[0] - 2, F.algodao.at[1] + 2) : near(px, py),
    tadashi: near(kbx - 2, kby + 1), ana: near(gx + 2, gy, is(T.PATH)),
  };
  for (const n of WORLD_NPCS) if (where[n.id]) [n.x, n.y] = where[n.id];
}

// Pontos do ônibus circular (viagem rápida entre lugares já descobertos)
const WORLD_BUS = {
  praca: 'Praça da Matriz', memorial: 'Memorial (Castelo)', parque: 'Parque Mitsuo Ikeda', valedosol: 'Vale do Sol',
  tenrikyo: 'Tenrikyo Três Barras', kato: 'Lagoa Kato', ballarini: 'Sítio Ballarini', suculentas: 'Rancho Suculentas',
  felix: 'Estância Félix', kobo: 'Sítio Kobo', mata: 'Mata do Tibagi',
};

// Aparência dos moradores (a sheet do José/Sakura recolorida)
const WORLD_LOOKS = {
  tuti: { base: 'tuti', custom: 'tuti', portrait: 'assets/portrait-tuti.png?v=36' },
  kiyoko: { base: 'female', cloth: '#c4b5fd', hue: 210, hair: '#c9c9cf', skin: 0.98, bg: '#ede9fe' },
  rosa: { base: 'female', cloth: '#86efac', hue: 120, hair: '#5b3a1f', skin: 0.78, bg: '#dcfce7' },
  hideo: { base: 'male', cloth: '#fdba74', hue: 25, hair: '#3f3f46', skin: 0.95, bg: '#ffedd5' },
  severino: { base: 'male', cloth: '#bfdbfe', hue: 40, hair: '#9ca3af', skin: 0.72, bg: '#dbeafe' },
  julio: { base: 'male', cloth: '#93c5fd', hue: 200, hair: '#1f2937', skin: 0.82, bg: '#dbeafe' },
  neide: { base: 'female', cloth: '#f9a8d4', hue: 300, hair: '#7c4a2a', skin: 0.88, bg: '#fce7f3' },
  akemi: { base: 'female', cloth: '#fecaca', hue: 0, hair: '#111827', skin: 1, bg: '#fee2e2' },
  tadashi: { base: 'male', cloth: '#d9f99d', hue: 90, hair: '#d1d5db', skin: 0.95, bg: '#ecfccb' },
  zeca: { base: 'male', cloth: '#fde68a', hue: 160, hair: '#3b2416', skin: 0.85, bg: '#fef9c3' },
  lurdes: { base: 'female', cloth: '#fdba74', hue: 30, hair: '#9ca3af', skin: 0.8, bg: '#ffedd5' },
  ana: { base: 'female', cloth: '#a3b18a', hue: 100, hair: '#3b2416', skin: 0.9, bg: '#ecfccb' },
  leo: { base: 'male', cloth: '#fcd34d', hue: 220, hair: '#1f2937', skin: 0.8, bg: '#fef3c7' },
  bia: { base: 'female', cloth: '#67e8f9', hue: 180, hair: '#5b3a1f', skin: 0.9, bg: '#cffafe' },
  yumi: { base: 'female', cloth: '#fbcfe8', hue: 320, hair: '#111827', skin: 1, bg: '#fce7f3' },
  joaquim: { base: 'male', cloth: '#e7e5e4', hue: 15, hair: '#e5e7eb', skin: 0.85, bg: '#f5f5f4' },
  mariko: { base: 'female', cloth: '#e0e7ff', hue: 240, hair: '#d1d5db', skin: 0.98, bg: '#e0e7ff' },
};

// Moradores: posição (tile), raio de passeio e horário em que ficam na rua.
const WORLD_NPCS = [
  { id: 'tuti', name: 'Tuti, guia de Assaí', x: 92, y: 62, wander: 2, hours: [6, 24] },
  { id: 'kiyoko', name: 'Dona Kiyoko', x: 93, y: 63, wander: 2, hours: [7, 20] },
  { id: 'yumi', name: 'Yumi', x: 89, y: 59, wander: 3, hours: [8, 21] },
  { id: 'akemi', name: 'Akemi, guia do Memorial', x: 110, y: 39, wander: 3, hours: [9, 17], closed: [1] },
  { id: 'hideo', name: 'Sr. Hideo', x: 108, y: 79, wander: 2, hours: [7, 18] },
  { id: 'leo', name: 'Léo', x: 122, y: 77, wander: 3, hours: [8, 19] },
  { id: 'bia', name: 'Bia', x: 121, y: 70, wander: 2, hours: [8, 19] },
  { id: 'rosa', name: 'Rosa, guarda do parque', x: 60, y: 106, wander: 3, hours: [6, 21] },
  { id: 'julio', name: 'Prof. Júlio', x: 147, y: 63, wander: 2, hours: [8, 18] },
  { id: 'mariko', name: 'Dona Mariko', x: 152, y: 9, wander: 2, hours: [8, 17] },
  { id: 'joaquim', name: 'Seu Joaquim', x: 72, y: 30, wander: 3, hours: [6, 18] },
  { id: 'zeca', name: 'Zeca', x: 18, y: 32, wander: 2, hours: [6, 18] },
  { id: 'neide', name: 'Dona Neide', x: 44, y: 84, wander: 2, hours: [8, 17] },
  { id: 'lurdes', name: 'Dona Lurdes', x: 41, y: 129, wander: 2, hours: [7, 20] },
  { id: 'severino', name: 'Seu Severino', x: 104, y: 114, wander: 3, hours: [6, 18] },
  { id: 'tadashi', name: 'Seu Tadashi', x: 152, y: 113, wander: 2, hours: [6, 18] },
  { id: 'ana', name: 'Ana, guarda florestal', x: 169, y: 67, wander: 1, hours: [7, 19] },
];

// Lixo do lago do Parque Ikeda (missão "Lago limpo")
const WORLD_TRASH = []; // preenchido em buildAssaiMap: margem real do lago do Parque Ikeda

// Capítulos do Modo História (painéis do Memorial). Fatos da Proposta de Mundo Aberto.
const WORLD_CHAPTERS = [
  ['1. A entrada na mata (1932)', 'Em 1º de maio de 1932, pioneiros japoneses liderados por Miyuki Saito, com apoio da colonizadora BRATAC, abriram a trilha na mata do vale do Rio Tibagi. A BRATAC comprou a Fazenda Três Barras, com 13.600 alqueires.'],
  ['2. O sol nascente (1932)', 'O nome Assaí vem de "Asahi", que quer dizer sol nascente em japonês. As ruas foram marcadas no morro e as terras planas ficaram para a lavoura.'],
  ['3. Terra roxa e algodão (1934)', 'Em 1934, Heiju Akagui bateu o recorde de 360 arrobas de algodão por alqueire na terra roxa de Assaí.'],
  ['4. O templo da comunidade (1948)', 'O Templo Budista Shoshinji foi inaugurado em 13 de outubro de 1948, construído todo em madeira com a ajuda dos fiéis. É o templo budista em atividade mais antigo do Paraná.'],
  ['5. Ouro Verde e a chegada do José (1950–1960)', 'Foi o auge do café ("Ouro Verde") e depois do algodão ("Ouro Branco"): Assaí ficou conhecida como Capital do Algodão, com seis usinas. A vinda de famílias do Nordeste ainda está em pesquisa para este capítulo.'],
  ['6. A Geada Negra (1975)', 'Na noite de 18 de julho de 1975 a Geada Negra destruiu os cafezais. A cidade se reinventou com soja, milho e trigo mecanizados, e mais tarde com uva Itália e horticultura.'],
  ['7. O primeiro Tanabata (1978)', 'Em 1978 Assaí fez a primeira Festa do Tanabata do Brasil: os pedidos são escritos em tiras de papel e pendurados no bambu.'],
  ['8. O castelo (2018)', 'O Memorial da Imigração Japonesa foi inaugurado em maio de 2018, nos 110 anos da imigração. Tem 25 metros e foi inspirado no castelo de Himeji, no Japão.'],
  ['9. Vale do Sol (hoje)', 'Assaí entrou para a lista das comunidades mais inteligentes do mundo e virou referência com a Agência de Inovação Vale do Sol.'],
];

// Placas de informação (o que aparece ao ler cada placa)
const WORLD_PLAQUES = {
  pl_memorial: ['MEMORIAL DA IMIGRAÇÃO JAPONESA', 'Inaugurado em maio de 2018, no ponto mais alto do município. Quatro andares inspirados no castelo de Himeji, no Japão, com vista de 360° da cidade.', 'Abre de terça a domingo, das 9h às 17h. Aqui também fica a Secretaria de Cultura e Turismo.'],
  pl_matriz: ['IGREJA MATRIZ SÃO JOSÉ', 'O coração da cidade, na praça arborizada. Repare nos vitrais bem cuidados!', 'Aberta todos os dias, das 7h às 19h. Tem as festividades do padroeiro São José.'],
  pl_shoshinji: ['TEMPLO BUDISTA SHOSHINJI', 'Inaugurado em 13 de outubro de 1948, todo em madeira, construído com a ajuda dos fiéis.', 'É o templo budista em atividade mais antigo do Paraná. Visitas aos sábados e domingos, das 9h às 16h, com agendamento.'],
  pl_ikeda: ['PARQUE MITSUO IKEDA (ZERINHO)', 'Lago com o torii vermelho e a ponte, calçadão de caminhada, parquinho, pista de skate, meia quadra de basquete, campinho de futebol e o campo de malha.', 'Aberto todos os dias, das 6h às 21h.'],
  pl_bemvindo: ['BEM-VINDO A ASSAÍ!', 'Assaí foi fundada em 1932 por imigrantes japoneses, com a colonizadora BRATAC. O município foi instalado em 28 de janeiro de 1944.', 'Censo 2022: 13.797 habitantes. Cuidar de pessoas é o nosso lema!'],
  pl_valedosol: ['AGÊNCIA DE INOVAÇÃO VALE DO SOL', 'Agência de Inovação e Transformação Digital de Assaí, no Colégio Estadual de Educação Profissional.', 'Assaí é reconhecida como Comunidade Inteligente: tecnologia para cuidar das pessoas.'],
  pl_nitirem: ['TEMPLO BUDISTA NITIREM CHU JIONIM', 'Templo budista na saída noroeste da cidade, com telhado em curva da arquitetura japonesa.', 'Mais um sinal da forte presença da comunidade nipo-brasileira em Assaí.'],
  pl_tenrikyo: ['IGREJA TENRIKYO TRÊS BARRAS', 'Fundada em 26 de janeiro de 1950, às margens da PR-090.', 'Prédio de alvenaria com as linhas de telhado da arquitetura japonesa. Visitas internas com agendamento.'],
  pl_kato: ['LAGOA KATO', 'Lagoa tranquila que reflete o pôr do sol. Ótima para fotos!', 'Não é permitido nadar. No fim da tarde, leve repelente. Aberta das 6h às 19h.'],
  pl_ballarini: ['SÍTIO BALLARINI', 'Sítio de família com paisagem do campo e a tradição campeira.', 'Refeições e visitas nos fins de semana, com reserva.'],
  pl_suculentas: ['RANCHO SUCULENTAS', 'Jardim rústico com muitas suculentas e cactos.', 'Tem plantio guiado e venda de mudas. De sexta a domingo, com agendamento.'],
  pl_felix: ['ESTÂNCIA FÉLIX', 'Lazer completo: redes, trilhas ecológicas e comida caipira.', 'Boa para grupos grandes. Fins de semana e feriados, com reserva.'],
  pl_kobo: ['SÍTIO KOBO', 'Estrada rural, km 5. Une a cultura rural brasileira com as tradições agrícolas japonesas.', 'Degustação de produtos da roça, conversa sobre a agricultura japonesa e histórias dos pioneiros. De sexta a domingo, com agendamento.'],
  pl_gate: ['TRILHA DA MATA DO TIBAGI', 'Uma árvore caiu na trilha. A guarda florestal Ana só libera a passagem para quem já ajudou a comunidade.'],
  pl_tibagi: ['MIRANTE DO RIO TIBAGI', 'Daqui se avista o caminho para o vale do Rio Tibagi, por onde os pioneiros chegaram em 1932, na antiga Fazenda Três Barras.', 'Daqui começa o Capítulo 1 do Modo História: "A entrada na mata".'],
};

// Missões de cuidado: cada uma dá 1 Coração da Comunidade
const WORLD_MISSIONS = [
  { id: 'lixo', title: 'Lago limpo', giver: 'Rosa (Parque Ikeda)', desc: 'Recolha o lixo em volta do lago do Parque Ikeda e jogue na lixeira.' },
  { id: 'travessia', title: 'Travessia segura', giver: 'Dona Kiyoko (Praça da Matriz)', desc: 'Acompanhe a Dona Kiyoko pela faixa de pedestres até o Templo Shoshinji.' },
  { id: 'jardim', title: 'Jardim do templo', giver: 'Sr. Hideo (Templo Shoshinji)', desc: 'Encha o regador na fonte da praça e regue as 3 plantas do jardim do templo.' },
  { id: 'chapeu', title: 'Achados e perdidos', giver: 'Seu Severino (lavoura de algodão)', desc: 'Encontre o chapéu de palha que o Seu Severino perdeu perto da Lagoa Kato.' },
  { id: 'ipe', title: 'Plante um ipê', giver: 'Prof. Júlio (Vale do Sol)', desc: 'Busque uma muda no Rancho Suculentas e plante no canteiro do Vale do Sol.' },
];

// Conversas dos moradores. w = API do mundo (ver World.api em world.js).
const WORLD_TALK = {
  kiyoko(w) {
    const s = w.m('travessia');
    if (s === 0) {
      w.say(['Ah, que bom te ver! Eu queria ir ao Templo Shoshinji, mas essa rua tem tanto carro...', 'Você me acompanha até lá? Vamos pela faixa de pedestres, viu?'], {
        choices: [['Claro, vamos juntos!', () => { w.setM('travessia', 1); w.follow('kiyoko'); w.say('Obrigada! Vou bem atrás de você. O templo fica descendo a rua, à direita, passando a faixa.'); }], ['Agora não posso', () => w.say('Tudo bem, fico aqui na praça mais um pouco.')]],
      });
    } else if (s === 1) w.say('Estou logo atrás de você! O templo fica descendo a rua, passando a faixa.');
    else w.say(w.pick(['Obrigada de novo pela ajuda! Cuidar de pessoas é o que faz Assaí ser Assaí.', 'Meus pais chegaram aqui quando tudo era mata. Hoje olha só essa praça!', 'Já foi na Festa do Tanabata? A gente pendura os pedidos no bambu.']));
  },
  yumi(w) {
    w.say(w.pick([
      ['Sabia que a primeira Festa do Tanabata do Brasil foi aqui em Assaí, em 1978?', 'A gente escreve um pedido numa tira de papel e pendura no bambu. Qual seria o seu pedido para a cidade?'],
      ['Tem também o Bon Odori, a festa com dança em roda para celebrar a cultura e a gratidão.'],
      ['Nas escolas daqui tem aula de português, inglês e japonês. Eu já sei contar até cem em japonês!'],
    ]));
  },
  akemi(w) {
    w.say(['Bem-vindos ao Memorial da Imigração Japonesa! O castelo tem 25 metros e foi inspirado no castelo de Himeji, no Japão.', 'Lá dentro ficam os painéis da história da cidade. Quer ver os capítulos?'], {
      choices: [['Ver os painéis', () => w.chapters()], ['Depois', () => w.say('Volte quando quiser! Abrimos de terça a domingo, das 9h às 17h.')]],
    });
  },
  hideo(w) {
    const s = w.m('jardim');
    if (s === 0) {
      w.say(['Olá! Este templo foi erguido em 1948, tábua por tábua, pela comunidade.', 'Hoje o jardim está com sede. Você me ajuda a regar as plantas? A fonte da Praça da Matriz tem água boa.'], {
        choices: [['Eu ajudo!', () => { w.setM('jardim', 1); w.give('regador', 0); w.say('Leve este regador. Encha na fonte da praça e regue as 3 plantas murchas do jardim.'); }], ['Agora não', () => w.say('Sem pressa. As plantas esperam.')]],
      });
    } else if (s === 1) {
      if (w.wateredCount() >= 3) { w.setM('jardim', 3); w.take('regador', 99); w.heart('jardim'); w.say('Olha como as flores abriram! Muito obrigado. Quem cuida do jardim cuida da comunidade.'); }
      else w.say(`Já regou ${w.wateredCount()} de 3 plantas. A fonte da praça enche o regador.`);
    } else w.say(w.pick(['O sino do templo toca nas cerimônias. O som vai longe!', 'Madeira bem cuidada dura muitas gerações. Este templo é a prova.', 'Volte no fim de semana: as visitas são aos sábados e domingos, com agendamento.']));
  },
  leo(w) {
    w.say(w.pick([
      ['Logo vai ter o Desafio da Temporada: uma caça ao tesouro por toda Assaí, igual para todo mundo!', 'Quem encontrar mais itens e ajudar mais gente sobe no ranking do totem da praça.'],
      ['Aposto corrida até a trave! ...Brincadeira, os minijogos de competição ainda estão sendo montados.'],
    ]));
  },
  bia(w) {
    w.say(w.pick([['Eu treino aqui depois da aula. Essa quadra é a melhor da cidade!'], ['No Parque Ikeda também tem quadra e as canchas de malha. Meu avô joga malha toda semana.']]));
  },
  rosa(w) {
    const s = w.m('lixo');
    if (s === 0) {
      w.say(['Bom dia! Eu cuido do Parque Mitsuo Ikeda.', 'Alguém deixou lixo em volta do lago... Você me ajuda a recolher? São 6 pedaços.'], {
        choices: [['Vou recolher!', () => { w.setM('lixo', 1); w.spawnTrash(); w.say('Obrigada! Depois é só jogar tudo na lixeira verde perto da placa.'); }], ['Agora não', () => w.say('Tudo bem. O parque abre das 6h às 21h.')]],
      });
    } else if (s === 1) w.say(`Faltam ${w.trashLeft()} pedaços de lixo. Depois jogue na lixeira verde!`);
    else w.say(w.pick(['O lago está brilhando! Os peixinhos agradecem.', 'À noite as lanternas de pedra acendem em volta do lago. Fica lindo!', 'Já viu o torii dentro d\'água? É o cartão-postal do parque.']));
  },
  julio(w) {
    const s = w.m('ipe');
    if (s === 0) {
      w.say(['Olá! Aqui funciona a Agência de Inovação Vale do Sol, junto do Colégio Estadual de Educação Profissional.', 'Comunidade inteligente também é comunidade verde. Quer plantar um ipê no canteiro aqui do lado?'], {
        choices: [['Quero plantar!', () => { w.setM('ipe', 1); w.say('Ótimo! A Dona Neide, do Rancho Suculentas, separou uma muda. Fica na estrada de terra a oeste da cidade.'); }], ['Depois', () => w.say('Estarei aqui. Também temos desafios de lógica e energia solar chegando!')]],
      });
    } else if (s === 1) w.say(w.has('muda') ? 'Você trouxe a muda! Plante no canteiro marcado, à esquerda do prédio.' : 'A muda está com a Dona Neide, no Rancho Suculentas, a oeste da cidade.');
    else w.say(w.pick([
      ['Quando o ipê crescer, vai ficar todo amarelo. Leva uns dias!'],
      ['Em breve: montar um circuito de energia solar, programar um robô com setas e acertar o tempo de um semáforo inteligente.'],
      ['Assaí ficou entre as comunidades mais inteligentes do mundo. Tecnologia para cuidar das pessoas!'],
    ]));
  },
  neide(w) {
    const s = w.m('ipe');
    if (s === 1 && !w.has('muda') && !w.flag('ipePlanted')) { w.give('muda', 1); w.say(['Ah, você veio buscar a muda do Prof. Júlio! Aqui está um ipê-amarelo novinho.', 'Plante com carinho e regue nos primeiros dias.']); }
    else w.say(w.pick([['Aqui no rancho tem suculenta e cacto de tudo quanto é jeito. Tem até plantio guiado!'], ['Suculenta gosta de sol e pouca água. Já gente gosta de sol e muita conversa!']]));
  },
  severino(w) {
    const s = w.m('chapeu');
    if (s === 0) {
      const lines = ['Ô, tudo bom? Eu trabalho na lavoura desde moço.', 'Perdi meu chapéu de palha ontem, lá pelos lados da Lagoa Kato. Era do meu pai...'];
      if (w.isJose) lines.push('(José puxa uma prosa com o Seu Severino, que conta mais da roça.)', 'Nos anos 1960 Assaí era a Capital do Algodão: tinha seis usinas! O algodão era o "Ouro Branco".');
      w.say(lines, {
        choices: [['Eu procuro pra você!', () => { w.setM('chapeu', 1); w.say('Deus te pague! A Lagoa Kato fica bem a leste da cidade, depois das lavouras.'); }], ['Agora não', () => w.say('Tá certo. Qualquer coisa, tô por aqui no algodoal.')]],
      });
      if (w.isJose) w.bonus('severino_prosa', 100);
    } else if (s === 1) {
      if (w.has('chapeu')) { w.take('chapeu'); w.setM('chapeu', 3); w.heart('chapeu'); w.say(['Meu chapéu! Você achou! Muito obrigado, de coração.', 'Com ele na cabeça, o sol da roça nem pega.']); }
      else w.say('Deve estar na beira da Lagoa Kato, a leste da cidade. É um chapéu de palha com fita vermelha.');
    } else w.say(w.pick([['Algodão bom nasce da terra roxa. Essa terra é um tesouro!'], ['Depois das geadas, a cidade plantou soja, milho e trigo. A roça sabe se reinventar.']]));
  },
  joaquim(w) {
    const lines = w.pick([
      ['Isto aqui é cafezal. Nos anos 1940 e 1950 o café era o "Ouro Verde" de Assaí.', 'Mas na noite de 18 de julho de 1975 veio a Geada Negra e queimou os cafezais numa noite só.'],
      ['Depois da geada a cidade mudou: veio a soja, o milho, o trigo, e depois até uva Itália.'],
    ]);
    if (w.isJose) lines.push('(Seu Joaquim gosta da prosa do José e conta que o pai dele também veio de longe para trabalhar na roça.)');
    w.say(lines);
    if (w.isJose) w.bonus('joaquim_prosa', 100);
  },
  zeca(w) { w.say(w.pick([['Aqui no sítio a gente mantém a tradição campeira. No fim de semana tem comida boa, com reserva!'], ['O trator é velho, mas não falha. Igual eu!']])); },
  lurdes(w) {
    w.say(w.pick([['Bem-vindos à Estância Félix! Pode deitar na rede, que o tempo passa devagar.'], ['Hoje tem comida caipira: arroz, feijão tropeiro e doce de abóbora.'], ['A trilha ecológica dá a volta toda no bosque. Vai com calma!']]));
  },
  tadashi(w) {
    const lines = w.pick([
      ['Aqui no sítio a gente mistura a roça brasileira com a tradição agrícola japonesa.', 'Meu avô contava dos pioneiros que chegaram em 1932, abrindo a mata do Tibagi.'],
      ['A horta japonesa é bem caprichada: cada canteiro no seu tempo.'],
    ]);
    w.say(lines);
  },
  mariko(w) {
    const lines = ['Esta é a Igreja Tenrikyo Três Barras, fundada em 26 de janeiro de 1950.'];
    if (!w.isJose) lines.push('(Sakura lê a placa em japonês e explica: "três barras" era o nome da fazenda onde Assaí começou!)');
    lines.push('Repare nas linhas do telhado: é arquitetura japonesa em alvenaria.');
    w.say(lines);
    if (!w.isJose) w.bonus('mariko_leitura', 100);
  },
  ana(w) {
    const gate = w.flag('gateOpen');
    if (gate) { w.say('A trilha está livre. Vá até o mirante do Rio Tibagi, mas não saia do caminho!'); return; }
    if (w.hearts >= 3) {
      w.openGate();
      w.say(['Você já ajudou muita gente na cidade. Merece conhecer a mata!', 'Pronto, tirei o tronco da trilha. Siga até o mirante do Rio Tibagi.']);
    } else w.say([`Uma árvore caiu na trilha. Só levo até o Rio Tibagi quem já ajudou a comunidade: você tem ${w.hearts} de 3 corações.`, 'O quadro de missões da Praça da Matriz mostra quem precisa de ajuda.']);
  },
  tuti(w) {
    const hero = w.isJose ? 'José' : 'Sakura';
    const guiding = w.isGuiding();
    const openTourMenu = () => {
      w.say(['Para qual ponto de Assaí você quer ir agora? Eu te levo até lá e vou te contando a história pelo caminho!'], {
        choices: [
          ['Praça da Matriz (Centro)', () => w.guideTo('praca', 'Chegamos à Praça da Matriz São José, o coração de Assaí! Aqui você confere o quadro de missões e o totem de ranking.')],
          ['Av. dos Ipês (Fase 1-1)', () => w.guideTo('entrada', 'Esta é a entrada da Avenida Rio de Janeiro! Entre no portal brilhante ali do lado para jogar a Fase 1-1.')],
          ['Parque Ikeda (Fase 1-2)', () => w.guideTo('ikeda', 'Olha que lindo o Parque Mitsuo Ikeda e o torii no lago! A Rosa precisa de ajuda aqui, e o portal leva à Fase 1-2.')],
          ['Castelo Japonês (Fase 1-3)', () => w.guideTo('memorial', 'Chegamos ao Memorial da Imigração Japonesa, nosso Castelo de 25 metros! Fale com a Akemi ou entre na Fase 1-3.')],
          ['Agência Vale do Sol', () => w.guideTo('valedosol', 'Aqui funciona a Agência de Inovação Vale do Sol! Fale com o Prof. Júlio para ajudar a deixar Assaí ainda mais verde.')],
          ['Templo Shoshinji', () => w.guideTo('shoshinji', 'Este é o Templo Budista Shoshinji, de 1948, o mais antigo em atividade no Paraná! Veja se o Sr. Hideo precisa de ajuda.')],
          ['Lagoa Kato e Zona Rural', () => w.guideTo('kato', 'Bem-vindo à Lagoa Kato! Aqui perto ficam os cafezais, o algodoal do Seu Severino e os sítios do turismo rural.')],
          ['Ficar por aqui', null],
        ],
      });
    };
    const giveSmartTip = () => {
      if (!w.stageStars(1)) {
        w.say(['Boa pedida! Para começar com o pé direito, que tal encarar o desafio da Avenida dos Ipês (Fase 1-1)?', 'Posso te levar direto até o portal se escolher "Me leve a um ponto da cidade"!']);
      } else if (w.m('travessia') < 3) {
        w.say(['A Dona Kiyoko está ali na Praça da Matriz querendo atravessar com segurança até o Templo Shoshinji.', 'Ajudar os moradores rende Corações da Comunidade!']);
      } else if (w.m('lixo') < 3) {
        w.say(['Lá no Parque Mitsuo Ikeda, a guarda Rosa precisa de ajuda para recolher 6 pedacinhos de lixo na beira do lago.', 'E aproveite para jogar a Fase 1-2 no portal do parque — dica de ouro: acenda todas as lanternas!']);
      } else if (w.m('jardim') < 3) {
        w.say(['O Sr. Hideo, no Templo Budista Shoshinji, precisa regar 3 plantas do jardim usando água da fonte da Praça da Matriz.']);
      } else if (w.m('ipe') < 3) {
        w.say(['Passa lá na Agência Vale do Sol para falar com o Prof. Júlio! Ele quer plantar uma muda de ipê-amarelo que está no Rancho Suculentas.']);
      } else if (w.m('chapeu') < 3) {
        w.say(['O Seu Severino, lá nas lavouras de algodão ao sul, perdeu o chapéu de palha perto da Lagoa Kato!']);
      } else if (!w.flag('gateOpen')) {
        w.say([`Você já conquistou ${w.hearts} Corações da Comunidade!`, 'Fale com a guarda florestal Ana na entrada da Mata do Tibagi, a nordeste, para liberar a trilha até o Mirante!']);
      } else if (!w.stageStars(3)) {
        w.say(['Agora falta o grande desafio rumo ao Castelo Japonês (Fase 1-3), lá no alto do Memorial da Imigração Japonesa!']);
      } else {
        w.say(['Você já conhece Assaí de ponta a ponta! Continue passeando pelos sítios rurais, batendo seus recordes nas fases e salvando sua pontuação no totem da praça!']);
      }
    };

    const intro = guiding
      ? [`E aí, ${hero}! Estou caminhando logo atrás de você. A cada lugar novo que visitarmos, te conto os segredos da nossa Assaí!`, `Você já tem ${w.hearts}/5 Corações da Comunidade. Como posso ajudar agora?`]
      : [`Olá, ${hero}! Eu sou o Tuti! Seja muito bem-vindo a Assaí — a Terra do Sol Nascente, onde cuidar das pessoas é a nossa maior alegria!`, 'Posso caminhar com você para te guiar pelas ruas, te levar direto aos pontos turísticos ou dar dicas do que fazer. Vamos juntos?'];

    w.say(intro, {
      choices: [
        [guiding ? 'Pode descansar aqui um pouco' : 'Me acompanhe pela cidade!', () => {
          const on = w.guideToggle();
          if (on) w.say(['Combinado! Vou caminhando juntinho com você por Assaí.', 'Sempre que quiser uma dica ou viajar para algum ponto turístico, é só virar pra mim e apertar para conversar!']);
          else w.say('Combinado! Vou ficar por aqui admirando a cidade. Quando precisar de guia, é só chamar!');
        }],
        ['Me leve a um ponto da cidade', openTourMenu],
        ['Dica: o que fazer agora?', giveSmartTip],
        ['Até logo!', null],
      ],
    });
  },
};

// Comentários automáticos do Tuti quando acompanha o jogador por cada ponto de Assaí
const TUTI_ZONE_TIPS = {
  praca: 'Praça da Matriz: aqui ficam a Igreja São José, o quadro de missões e o totem de ranking!',
  memorial: 'Memorial da Imigração Japonesa: nosso Castelo de 25m inspirado em Himeji e o portal da Fase 1-3!',
  parque: 'Parque Mitsuo Ikeda: cartão-postal com o torii no lago, missão da Rosa e a Fase 1-2!',
  shoshinji: 'Templo Shoshinji (1948): o templo budista em atividade mais antigo do Paraná!',
  valedosol: 'Vale do Sol: inovação e educação lado a lado para transformar Assaí em Comunidade Inteligente!',
  esportes: 'Parque do Bairro Eldorado: esporte, lazer e saúde para toda a comunidade!',
  tenrikyo: 'Igreja Tenrikyo Três Barras: fundada em 1950, guarda o nome da fazenda onde Assaí nasceu!',
  kato: 'Lagoa Kato: um pôr do sol inesquecível! Olhe bem pelas margens se estiver procurando o chapéu.',
  ballarini: 'Sítio Ballarini: tradição campeira e hospitalidade do nosso turismo rural!',
  suculentas: 'Rancho Suculentas: jardim cheio de cactos, suculentas e mudas especiais!',
  felix: 'Estância Félix: redes na sombra, trilhas ecológicas e comida caipira!',
  kobo: 'Sítio Kobo: encontro da agricultura japonesa com a roça brasileira!',
  tibagi: 'Mirante do Rio Tibagi: foi por esse vale que os pioneiros chegaram em 1932!',
  avenida: 'Avenida Rio de Janeiro: eixo central da nossa cidade, arborizada de ipês!',
};
