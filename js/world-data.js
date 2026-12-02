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
  // Os campinhos do OpenStreetMap viram retângulos azuis lisos no meio dos quarteirões: viram gramado.
  // A única quadra de verdade (meia quadra do Parque Ikeda) é montada mais abaixo.
  for (let y = 0; y < WORLD_MH; y++) for (let x = 0; x < WORLD_MW; x++) if (m.get(x, y) === T.COURT) m.set(x, y, T.GRASS);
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
  // Casa de sítio: o terreno inteiro sob a casa (3 fileiras de fundo) precisa ser gramado livre, sem mata, estrada ou árvore
  // Tiles que nenhuma casa de sítio pode ocupar (frente de portões e entradas: o sítio fechava o portão do cemitério)
  const keepOut = new Set();
  const farm = (x, y, w, roof) => {
    const fits = (cx, cy) => {
      const x0 = Math.floor((cx * 16 + 8 - w * 16 / 2) / 16), x1 = Math.floor((cx * 16 + 8 + w * 16 / 2 - 1) / 16);
      for (let yy = cy - 3; yy <= cy; yy++) for (let xx = x0; xx <= x1; xx++) {
        const t = m.get(xx, yy);
        if (!m.isFree(xx, yy) || keepOut.has(yy * 4096 + xx) || (yy >= cy - 2 && t !== T.GRASS && t !== T.MEADOW)) return false;
      }
      return true;
    };
    for (let d = 0; d <= 16; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || !fits(x + dx, y + dy)) continue;
      return m.obj('farmhouse', x + dx, y + dy, { w, roof });
    }
    return null;   // sem lugar bom por perto: melhor sem casa do que casa em cima da mata
  };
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
  // Pelo OSM a igreja (w237461134) fica a LESTE/SUDESTE da praça (w237461145), a ~29 m do centro dela,
  // com a fachada voltada para OESTE, para a praça e a fonte. Usa o tipo 'church_w' (porta e escadaria na
  // face oeste). Âncora em (cx - 2, cy) = tile (193, 262): a caixa (colunas chx-3..chx+4, linhas chy-3..chy)
  // fica centrada em ~194.0 x 261.1, a ~1 m do ponto real do OSM (193.8, 260.9).
  // Escadaria pisável em chx-4; a coluna chx-5 fica livre como corredor até a porta.
  // A fonte fica a oeste da escadaria, de frente para a fachada; quadro, totem e bancos na metade oeste
  // da praça. A faixa ao norte da igreja (linhas chy-7..chy-4) fica sob o desenho das torres: sem objetos ali.
  const chx = cx - 2, chy = cy;
  m.rect(px - 7, py, px + 9, py + 7, T.PLAZA);
  m.obj('church_w', chx, chy, { id: 'matriz' });
  put('fountain', chx - 8, chy - 2, {}, is(T.PLAZA));
  put('board', chx - 7, chy - 5, { id: 'board' }, is(T.PLAZA));
  put('totem', chx - 7, chy + 1, { id: 'totem' }, is(T.PLAZA));
  // placa ao pé da escadaria, no canto sudoeste, sem fechar o corredor da porta
  put('plaque', chx - 5, chy + 1, { id: 'pl_matriz' }, is(T.PLAZA, T.GRASS, T.MEADOW));
  for (const [x, y] of [[chx - 8, chy - 8], [chx + 4, chy - 8], [chx - 9, chy + 2], [chx + 5, chy + 2]]) put('palm', x, y, {}, is(T.MEADOW, T.GRASS));
  for (const [x, y] of [[chx - 10, chy - 4], [chx - 10, chy - 1], [chx - 6, chy - 10], [chx - 2, chy - 10]]) put('bench', x, y, {}, is(T.PLAZA));
  put('busstop', px + 9, py + 1, { stop: 'praca' }, sidewalk);

  // =================== Templo Budista Shoshinji ===================
  const [sx, sy] = P.shoshinji;
  m.obj('shoshinji', sx, sy, { id: 'shoshinji' });
  // O sino (desenhado junto com o templo) ficava dentro da caixa do templo, onde ninguém alcança: o ponto de
  // interação fica no jardim da frente, logo abaixo do campanário, colado no muro e de frente para a calçada.
  m.obj('bell', sx - 5, sy + 1, { id: 'sino', hidden: true });
  put('plaque', sx + 2, sy + 1, { id: 'pl_shoshinji' }, sidewalk);
  put('plant', sx - 5, sy + 1, { id: 'p1' }, sidewalk); put('plant', sx - 1, sy + 1, { id: 'p2' }, sidewalk); put('plant', sx + 4, sy + 1, { id: 'p3' }, sidewalk);

  // =================== Parque Ikeda ("Zerinho") — referência da ficha de pesquisa ===================
  // A ficha confirma torii vermelho na água, passarela baixa de concreto com pilares, fonte e mata densa.
  // O nome completo permanece em aberto; usamos Parque Ikeda, como no OSM, até confirmação oficial.
  // Ao norte do lago: campinho, meia quadra de basquete,
  // campo de malha, pista de skate e parquinho.
  const [lx, ly] = P.lagoikeda;
  m.obj('torii', P.torii[0], P.torii[1], {});
  // O ponto de ônibus fica na calçada da rua ao sul do parque, longe do calçadão com toriis, postes e bancos
  const parkBus = near(110, (P.lake_box || [0, 0, 0, ly])[3] + 5, is(T.SIDEWALK));
  if (P.lake_box) {
    const [lx0, ly0, lx1, ly1] = P.lake_box, by = P.bridge_y[0];
    m.decal(lx0 - 1, by, lx1 + 1, by, 'bridge');
    // A referência mostra a pista contornando o lago; removemos a fileira simbólica de toriis/postes.
    // A fonte fica na margem acessível e não ocupa o corredor da passarela.
    const walk = ring(Math.round((lx0 + lx1) / 2), Math.round((ly0 + ly1) / 2), Math.max(lx1 - lx0, ly1 - ly0), (x, y) => m.get(x, y) === T.PATH);
    const walkOk = ([x, y]) => y !== by && Math.hypot(x - parkBus[0], y - parkBus[1]) > 7;
    const fountainSpot = walk.find(([x, y]) => walkOk([x, y]) && x > lx0 && x < lx1 && m.isFree(x, y));
    if (fountainSpot) m.obj('fountain', fountainSpot[0], fountainSpot[1], {});
  }
  // Mata alta em blocos pequenos nas bordas terrestres do lago; mantém a pista caminhável e a vista do torii.
  const shore = ring(lx, ly, 14, (x, y) => land(m.get(x, y)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isWaterT(m.get(x + dx, y + dy))));
  const woodedShore = spread(shore.filter(([x, y]) => x <= lx - 5 || x >= lx + 5), 5);
  woodedShore.forEach(([x, y], i) => tree(x, y, ['green', 'green', 'ipe-rosa', 'green', 'green'][i], is(T.GRASS, T.MEADOW)));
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
      m.rect(gx0, gy0, gx1, gy0 + 5, T.PITCH); m.decal(gx0, gy0, gx1, gy0 + 5, 'pitch'); m.decal(gx0, gy0, gx1, gy0 + 5, 'alambrado');
      m.obj('lamp', gx0, gy0 + 6); m.obj('lamp', gx1, gy0 + 6); m.obj('bench', gx0 + 3, gy0 + 6); m.obj('bench', gx1 - 3, gy0 + 6);
      m.obj('goal', gx0, gy0 + 3, { flip: false }); m.obj('goal', gx1, gy0 + 3, { flip: true });
      // meia quadra de basquete e campo de malha
      const half = Math.floor(W / 2);
      m.rect(gx0, gy0 + 7, gx0 + half - 2, gy0 + 9, T.COURT); m.decal(gx0, gy0 + 7, gx0 + half - 2, gy0 + 9, 'halfcourt');
      m.obj('hoop', gx0, gy0 + 9); m.decal(gx0, gy0 + 7, gx0 + half - 2, gy0 + 9, 'alambrado');
      m.decal(gx0 + half, gy0 + 7, gx1, gy0 + 9, 'malhablue');
      // pista de skate e parquinho
      m.rect(gx0, gy0 + 11, gx0 + half, Math.min(gy1, gy0 + 15), T.PLAZA); m.decal(gx0, gy0 + 11, gx0 + half, Math.min(gy1, gy0 + 15), 'skate');
      m.obj('playground', gx0 + half + Math.floor((W - half) / 2) + 1, Math.min(gy1, gy0 + 15));
    }
  }
  const parkLawn = ring(ix, iy, 14, (x, y) => m.get(x, y) === T.MEADOW);
  const ipeTypes = ['ipe-branco', 'ipe-branco', 'green', 'ipe-amarelo', 'green'];
  // nenhuma árvore no canteiro sul, onde ficam o portal da Fase 1-2, a placa e a lixeira (a copa cobria a placa)
  const parkFront = ([x, y]) => x >= ix - 7 && x <= ix + 4 && y >= iy + 1;
  spread(parkLawn, 10).forEach(([x, y], i) => { if (!parkFront([x, y])) tree(x, y, ipeTypes[i % ipeTypes.length], is(T.MEADOW)); });
  put('bench', ix - 2, iy + 3, {}, is(T.MEADOW, T.PATH)); put('bench', ix + 3, iy + 2, {}, is(T.MEADOW, T.PATH));
  put('bin', ix, iy + 4, { id: 'bin_parque' }, is(T.MEADOW, T.PATH, T.SAND));
  put('plaque', ix + 2, iy + 4, { id: 'pl_ikeda' }, is(T.MEADOW, T.PATH, T.SAND));
  put('portal', ix - 4, iy + 5, { stage: 2, label: 'FASE 1-2' }, is(T.MEADOW, T.PATH));
  { const b = m.obj('busstop', parkBus[0], parkBus[1], { stop: 'parque' }); WORLD_SPOTS.parque = b ? [b.tx, b.ty + 1] : parkBus; }

  // =================== Avenida Rio de Janeiro: comércio dos dois lados ===================
  // As lojas ocupam a primeira faixa de cada quarteirão encostada na calçada da avenida (antes das casas).
  const freeRect = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (m.get(x, y) !== T.GRASS || !m.isFree(x, y)) return false;
    return true;
  };
  // Cada loja ocupa 4 tiles de largura a partir da calçada e 3 ou 4 tiles ao longo da avenida, com a
  // fachada (vitrine, porta, toldo e letreiro) voltada para o asfalto. Os tipos seguem uma ordem
  // embaralhada, então duas lojas iguais nunca ficam lado a lado.
  const shopOrder = [0, 4, 11, 2, 15, 6, 9, 19, 1, 13, 17, 5, 21, 8, 3, 12, 18, 10, 14, 7, 20, 16];
  let shopN = 0;
  const rowsBy = new Map(WORLD_AV_ROWS.map(([y, x0, x1]) => [y, [x0, x1]]));
  for (const side of [-1, 1]) {
    let y = WORLD_AV_ROWS.length ? WORLD_AV_ROWS[0][0] : 0;
    const yEnd = WORLD_AV_ROWS.length ? WORLD_AV_ROWS[WORLD_AV_ROWS.length - 1][0] : -1;
    let nextTop = -1;   // primeira fileira livre para o topo da próxima loja (deixa 1 fileira de respiro: o telhado é desenhado 4px acima)
    while (y <= yEnd) {
      const r = rowsBy.get(y);
      if (!r) { y++; continue; }
      const h = 3 + (shopN % 2), w = 4;
      const x0 = side < 0 ? r[0] - 1 - w : r[1] + 2;        // encostada na calçada da avenida
      if (y - h + 1 >= nextTop && freeRect(x0, y - h + 1, x0 + w - 1, y)) {
        m.obj('shopside', x0, y, { w, h, face: side < 0 ? 'e' : 'w', seed: shopOrder[shopN % shopOrder.length] + (side > 0 ? 3 : 0) });
        shopN++;
        nextTop = y + 2;
        y += 2;
      } else y++;
    }
  }
  // Postes de duas luminárias dos dois lados da avenida, semáforos nos cruzamentos e carros estacionados
  {
    const rows = WORLD_AV_ROWS;
    const carCols = ['#f8fafc', '#dc2626', '#1f2937', '#9ca3af', '#2563eb', '#f8fafc', '#a3a3a3'];
    let k = 0;
    for (let i = 0; i < rows.length; i++) {
      const [y, x0, x1] = rows[i];
      const crossing = (xx) => isRoadT(m.get(xx, y)) && isRoadT(m.get(xx, y - 1)) && isRoadT(m.get(xx, y + 1));
      const westSide = x0 - 1, eastSide = x1 + 1;
      if (y % 6 === 0) {
        for (const sx of [westSide, eastSide]) if (m.get(sx, y) === T.SIDEWALK && m.isFree(sx, y)) m.obj('avlamp', sx, y);
      }
      // cruzamento: rua transversal atravessa a calçada
      if (isRoadT(m.get(westSide - 1, y)) && !isRoadT(m.get(westSide - 1, y - 3)) && m.get(westSide, y - 2) === T.SIDEWALK && m.isFree(westSide, y - 2)) m.obj('semaforo', westSide, y - 2);
      if (isRoadT(m.get(eastSide + 1, y)) && !isRoadT(m.get(eastSide + 1, y + 3)) && m.get(eastSide, y + 2) === T.SIDEWALK && m.isFree(eastSide, y + 2)) m.obj('semaforo', eastSide, y + 2);
      // carros encostados no meio-fio, de vez em quando
      if (y % 11 === 3 && !crossing(x0) && m.isFree(x0, y)) m.obj('car', x0, y, { color: carCols[k++ % carCols.length], parked: true });
      if (y % 13 === 7 && !crossing(x1) && m.isFree(x1, y)) m.obj('car', x1, y, { color: carCols[k++ % carCols.length], parked: true });
    }
  }
  // =================== Rua Manoel Ribas: ipês brancos dos dois lados ===================
  WORLD_IPES.forEach(([x, y]) => { if (m.isFree(x, y) && m.get(x, y) === T.SIDEWALK) m.obj('tree', x, y, { type: 'ipe-branco' }); });
  put('portal', P.entrada[0], P.entrada[1], { stage: 1, label: 'FASE 1-1' }, sidewalk);
  put('plaque', P.entrada[0] + 2, P.entrada[1], { id: 'pl_bemvindo' }, sidewalk);

  // =================== Parque do Bairro Eldorado (praça esportiva) ===================
  // =================== Colégio Estadual de Educação Profissional + Agência Vale do Sol ===================
  const [vx, vy] = P.valedosol;
  m.obj('ceep', vx, vy, { id: 'ceep' });
  // gramado em volta do pátio (sem casa solta colada na escola) e o "S" pintado no chão em frente à entrada
  for (let y = vy; y <= vy + 10; y++) for (let x = vx - 16; x <= vx + 26; x++) if (m.get(x, y) === T.GRASS) m.set(x, y, T.MEADOW);
  m.decal(vx - 7, vy + 2, vx - 2, vy + 6, 'swoosh');
  for (const [tx2, ty2, tt] of [[vx + 16, vy + 2, 'ipe-amarelo'], [vx + 19, vy + 5, 'green'], [vx + 16, vy + 8, 'ipe-branco'], [vx + 21, vy + 9, 'green']]) tree(tx2, ty2, tt, is(T.MEADOW));
  m.decal(vx + 4, vy + 3, vx + 11, vy + 6, 'parking');
  for (const [cx2, cc] of [[vx + 5, '#f8fafc'], [vx + 7, '#1f2937'], [vx + 9, '#9ca3af'], [vx + 11, '#dc2626']]) put('car', cx2, vy + 6, { color: cc }, is(T.PLAZA));
  put('schoolbus', vx - 9, vy + 7, {}, is(T.PLAZA));
  for (const [fx2, cols] of [[vx - 12, ['#16a34a', '#f5b301']], [vx - 13, ['#0b4ea2', '#16a34a']], [vx - 14, ['#0055a4', '#f5b301']]]) put('flag', fx2, vy + 2, { colors: cols }, is(T.PLAZA, T.MEADOW));
  put('plaque', vx + 3, vy + 2, { id: 'pl_valedosol' }, is(T.PLAZA));
  put('busstop', vx, vy + 9, { stop: 'valedosol' }, sidewalk);

  // =================== Igreja Tenrikyo Três Barras ===================
  const [tx, ty] = P.tenrikyo;
  m.obj('tenrikyo', tx, ty, { id: 'tenrikyo' });
  put('plaque', tx - 4, ty + 3, { id: 'pl_tenrikyo' }, is(T.PLAZA, T.GARDEN));
  put('busstop', tx, ty + 6, { stop: 'tenrikyo' });
  tree(tx - 6, ty - 2, 'sakura', is(T.GARDEN)); tree(tx + 6, ty - 2, 'sakura', is(T.GARDEN));
  put('toro', tx - 3, ty + 1, {}, is(T.GARDEN, T.PLAZA)); put('toro', tx + 3, ty + 1, {}, is(T.GARDEN, T.PLAZA));   // lanternas de pedra ladeando a escadaria

  // =================== Lagoa Kato ===================
  const [kx, ky] = P.kato;
  const pierSet = new Set();
  {
    // A trilha automática do gerador entra lagoa adentro até o ponto central: volta a ser água.
    for (let it = 0; it < 4; it++) for (let y = ky - 8; y <= ky + 8; y++) for (let x = kx - 14; x <= kx + 14; x++) {
      if (m.get(x, y) !== T.PATH) continue;
      const wN = isWaterT(m.get(x, y - 1)), wS = isWaterT(m.get(x, y + 1)), wW = isWaterT(m.get(x - 1, y)), wE = isWaterT(m.get(x + 1, y));
      if ((wW && wE) || (wN && wS) || (wN + wS + wW + wE) >= 3) m.set(x, y, T.WATER);
    }
    // Píer de madeira saindo da prainha do sul (onde ficam o banco e a placa), com plataforma na ponta
    const px0 = kx - 3;
    let land0 = ky;
    while (land0 < ky + 14 && (isWaterT(m.get(px0, land0)) || isWaterT(m.get(px0 + 1, land0)))) land0++;
    const pierTiles = [];
    for (let y = land0 - 1; y >= land0 - 6; y--) for (let x = px0; x <= px0 + 1; x++) if (isWaterT(m.get(x, y))) pierTiles.push([x, y]);
    if (pierTiles.length >= 8) {
      const top = land0 - 6;
      for (const x of [px0 - 1, px0 + 2]) if (isWaterT(m.get(x, top))) pierTiles.push([x, top]);
      for (const [x, y] of pierTiles) { m.set(x, y, T.PATH); pierSet.add(x + ',' + y); }
      m.decal(px0, top, px0 + 1, land0 - 1, 'pier');
      m.decal(px0 - 1, top, px0 + 2, top, 'pierend');
      // barco a remo amarrado ao lado do píer
      if (isWaterT(m.get(px0 + 3, top + 2)) && isWaterT(m.get(px0 + 4, top + 2))) m.obj('boat', px0 + 3, top + 2, {});
    }
    const nearPier = (x, y) => x >= px0 - 3 && x <= px0 + 6 && y >= land0 - 8 && y <= land0;
    // distância (em tiles) até a margem, para escolher onde ficam as plantas aquáticas
    const shoreDist = (x, y) => { for (let d = 1; d <= 3; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (!isWaterT(m.get(x + dx, y + dy))) return d; return 4; };
    // aguapés e vitórias-régias a 2 tiles da margem
    const lilies = ring(kx, ky, 14, (x, y) => m.get(x, y) === T.WATER && !nearPier(x, y) && shoreDist(x, y) === 2 && (x * 7 + y * 13) % 3 === 0);
    for (const [x, y] of spread(lilies, Math.min(14, lilies.length))) m.decal(x, y, x, y, 'lilies');
    // taboas na beirada das margens leste e oeste
    const reeds = ring(kx, ky, 14, (x, y) => m.get(x, y) === T.WATER && !nearPier(x, y) && Math.abs(x - kx) >= 6 && shoreDist(x, y) === 1);
    for (const [x, y] of spread(reeds, Math.min(9, reeds.length))) m.obj('reeds', x, y, { seed: x * 31 + y });
    // margem oeste: mesa de piquenique e pedras
    put('picnic', kx - 14, ky - 1, {}, is(T.GRASS, T.MEADOW));
    put('rock', kx - 12, ky + 4, { seed: 1 }, is(T.GRASS, T.MEADOW, T.SAND));
    put('rock', kx - 12, ky - 5, { seed: 2 }, is(T.GRASS, T.MEADOW, T.SAND));
  }
  const kshore = ring(kx, ky, 14, (x, y) => land(m.get(x, y)) && !pierSet.has(x + ',' + y) && !pierSet.has(x + ',' + (y - 1)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWaterT(m.get(x + a, y + b))));
  spread(kshore, 6).forEach(([x, y], i) => tree(x, y, ['green', 'ipe-rosa', 'green', 'ipe-amarelo', 'green', 'sakura'][i]));
  const katoObjs = [put('bench', kx, ky + 9, {}), put('plaque', kx - 3, ky + 9, { id: 'pl_kato' }), put('busstop', kx + 3, ky + 11, { stop: 'kato' })].filter(Boolean);

  // =================== Zona rural: sítios do roteiro de turismo ===================

  // Lavouras: algodão (fardos), cafezal e o trator
  const F = WORLD_FIELDS;
  if (F.algodao) { const [ax, ay] = F.algodao.at; put('bale', ax, ay); put('bale', ax + 2, ay); put('bale', ax + 1, ay - 1); put('tractor', ax + 6, ay + 2); }
  if (F.cafe) { const [qx, qy] = F.cafe.at; farm(qx + 3, qy + 9, 4, '#c2563a'); }
  if (F.soja) { const [ox, oy] = F.soja.at; put('hay', ox, oy - 8); }

  // Templo Budista Nitirem Chu Jionim (borda noroeste)
  // Posição NÃO CONFIRMADA: o Google dá -23.36633,-50.85045 (tile 154,6; 65,2), em cima do par de ruas
  // (linhas 61-70), e o CNPJ diz R. Manoel Ribas, s/n (conflito; ver docs/pesquisa/templo-nitirem.md).
  // O fit() do gerador pôs o templo em (148,59); aqui ele corre 6 tiles a leste no mesmo quarteirão, até
  // ficar exatamente ao norte do ponto do Google (o quarteirão sul fica mais longe), de frente para a calçada.
  const [nx0, ny] = P.nitirem, nx = nx0 + 6;
  for (let y = ny - 3; y <= ny; y++) for (let x = nx - 6; x <= nx + 6; x++) if (m.get(x, y) === T.GRASS) m.set(x, y, T.GARDEN);
  m.obj('nitirem', nx, ny, { id: 'nitirem' });
  put('toro', nx - 6, ny + 2, {}, is(T.PLAZA, T.GARDEN)); put('toro', nx + 6, ny + 2, {}, is(T.PLAZA, T.GARDEN));
  put('plaque', nx - 4, ny + 1, { id: 'pl_nitirem' }, is(T.PLAZA, T.GARDEN, T.GRASS));

  // =================== Equipamentos da cidade: estádios, cemitério, hospital, fórum, ginásio e rodoviária ===================
  // Cada um ocupa o terreno inteiro do seu quarteirão (vira gramado/calçada), então o gerador de casas
  // não deixa nenhuma casa solta colada neles.
  const paint = (x0, y0, x1, y1, t, only = (c) => c === T.GRASS || c === T.MEADOW || c === T.PLAZA) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (only(m.get(x, y))) m.set(x, y, t);
  };
  const flood = (sx, sy, ok, limit = 4000) => {   // tiles ligados (4 vizinhos) que passam em ok(tipo)
    const seen = new Set([sy * 4096 + sx]), out = [];
    for (const q = [[sx, sy]]; q.length && out.length < limit;) {
      const [x, y] = q.pop(); out.push([x, y]);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = Y * 4096 + X; if (!seen.has(k) && ok(m.get(X, Y))) { seen.add(k); q.push([X, Y]); } }
    }
    return out;
  };
  const nearTile = (x, y, ok, r = 12) => {
    for (let d = 0; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === d && ok(m.get(x + dx, y + dy))) return [x + dx, y + dy];
    return null;
  };
  const ipes = ['ipe-amarelo', 'ipe-branco', 'green', 'ipe-rosa'];

  // ---- Estádios: o maior retângulo do terreno de campo vira o gramado, com marcações, traves, arquibancada e refletores ----
  const stadium = (poi, id, name, short, label, extra = {}) => {
    const s = nearTile(poi[0], poi[1], (t) => t === T.PITCH, 14);
    if (!s) return;
    const tiles = flood(s[0], s[1], (t) => t === T.PITCH);
    const inReg = new Set(tiles.map(([x, y]) => y * 4096 + x));
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const [x, y] of tiles) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    let best = [0, 0, 0, 0, 0];   // maior retângulo todo dentro do terreno: [área, x, y, largura, altura]
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!inReg.has(y * 4096 + x)) continue;
      let maxw = 1e9;
      for (let h = 1; y + h - 1 <= y1; h++) {
        let w = 0;
        while (x + w <= x1 && w < maxw && inReg.has((y + h - 1) * 4096 + x + w)) w++;
        if (!w) break;
        maxw = Math.min(maxw, w);
        if (maxw * h > best[0]) best = [maxw * h, x, y, maxw, h];
      }
    }
    const [, rx, ry, rw, rh] = best;
    // o campo é mais comprido que largo (proporção ~1,55), centralizado no retângulo
    const vertical = rh >= rw;
    const pw = vertical ? Math.min(rw, Math.round(rh / 1.55)) : rw, ph = vertical ? rh : Math.min(rh, Math.round(rw / 1.55));
    const w2 = vertical ? pw : Math.min(rw, Math.round(ph * 1.55)), h2 = vertical ? ph : ph;
    const px0 = rx + Math.floor((rw - w2) / 2), py0 = ry + Math.floor((rh - h2) / 2), px1 = px0 + w2 - 1, py1 = py0 + h2 - 1;
    for (const [x, y] of tiles) if (x < px0 || x > px1 || y < py0 || y > py1) m.set(x, y, T.MEADOW);
    m.decal(px0, py0, px1, py1, 'stadium'); m.decal(px0, py0, px1, py1, 'alambrado');
    const cx = Math.floor((px0 + px1) / 2);
    // arquibancada atrás do gol do lado norte, refletores nos quatro cantos, bancos de reservas e placa
    m.obj('stand', cx, py0 - 1, { w: Math.min(w2, 14), label, c1: extra.c1, c2: extra.c2 });
    for (const [lx, ly] of [[px0 - 2, py0 - 1], [px1 + 2, py0 - 1], [px0 - 2, py1 + 2], [px1 + 2, py1 + 2]]) put('floodlight', lx, ly, {}, is(T.MEADOW, T.GRASS, T.SIDEWALK, T.PLAZA, T.PITCH));
    put('bench', cx - 3, py1 + 2, {}, is(T.MEADOW, T.GRASS, T.PLAZA)); put('bench', cx + 3, py1 + 2, {}, is(T.MEADOW, T.GRASS, T.PLAZA));
    put('plaque', cx + 6, py1 + 2, { id: 'pl_' + id }, is(T.MEADOW, T.GRASS, T.PLAZA, T.SIDEWALK));
    [[px0 - 3, py0 + 4], [px1 + 3, py0 + 4], [px0 - 3, py1 - 4], [px1 + 3, py1 - 4]].forEach(([tx2, ty2], i) => tree(tx2, ty2, ipes[i % ipes.length], is(T.MEADOW, T.GRASS)));
    { const zcy = Math.floor((py0 + py1) / 2), zrx = Math.ceil(w2 / 2) + 4, zry = Math.ceil(h2 / 2) + 4;
      // extra.zy0: corta o topo da zona (a do Estádio Ikeda pegava a rua onde o ônibus do Parque Ikeda deixa o jogador)
      m.zone(id, name, cx - zrx, Math.max(zcy - zry, extra.zy0 || 0), cx + zrx, zcy + zry, { short }); }
    WORLD_SPOTS[id] = near(cx, py1 + 3, is(T.MEADOW, T.GRASS, T.PLAZA, T.SIDEWALK, T.PITCH));
  };
  stadium(P.estadio_ikeda, 'estadio_ikeda', 'Estádio Ikeda', 'ESTADIO IKEDA', 'ESTADIO IKEDA', { c1: '#1d4ed8', c2: '#f5b301', zy0: 245 });
  stadium(P.estadio_municipal, 'estadio_municipal', 'Estádio Municipal', 'ESTADIO MUN.', 'ESTADIO MUNICIPAL', { c1: '#15803d', c2: '#f8fafc' });

  // ---- Cemitério: muro, portão, capela, alamedas, túmulos e ciprestes no lugar do "labirinto" de jardim e trilha ----
  {
    const s = nearTile(P.cemiterio[0], P.cemiterio[1], (t) => t === T.GARDEN || t === T.PATH, 14);
    if (s) {
      const tiles = flood(s[0], s[1], (t) => t === T.GARDEN || t === T.PATH, 1500).filter(([x, y]) => Math.abs(x - s[0]) < 20 && Math.abs(y - s[1]) < 22);
      let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
      for (const [x, y] of tiles) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
      if (bx1 - bx0 >= 10 && by1 - by0 >= 12) {
        paint(bx0, by0, bx1, by1, T.MEADOW, (c) => !WT_SOLID.has(c) && !isRoadT(c));
        const cx = Math.floor((bx0 + bx1) / 2);
        // alamedas de terra batida: a central até a capela e duas transversais
        paint(cx, by0 + 9, cx, by1, T.PATH, (c) => c === T.MEADOW);
        for (const ly of [by0 + 9, Math.floor((by0 + by1) / 2) + 2]) paint(bx0 + 1, ly, bx1 - 1, ly, T.PATH, (c) => c === T.MEADOW);
        m.obj('chapel', cx, by0 + 7, {});
        // muro em volta, com o portão no meio do lado sul
        for (let x = bx0; x <= bx1; x++) {
          m.obj('cemwall', x, by0, {});
          if (Math.abs(x - cx) > 2) m.obj('cemwall', x, by1, {});
        }
        for (let y = by0 + 1; y < by1; y++) { m.obj('cemwall', bx0, y, { vert: true }); m.obj('cemwall', bx1, y, { vert: true }); }
        m.obj('cemwall', cx - 2, by1, { pillar: true }); m.obj('cemwall', cx + 2, by1, { pillar: true });
        m.obj('cemgate', cx, by1, { gw: 48 });
        // túmulos em fileiras, deixando as alamedas livres
        for (let y = by0 + 11; y <= by1 - 2; y += 2) for (let x = bx0 + 2; x <= bx1 - 2; x += 2) {
          if (Math.abs(x - cx) <= 1 || m.get(x, y) !== T.MEADOW) continue;
          m.obj('grave', x, y, {});
        }
        for (const [tx2, ty2] of [[bx0 + 1, by0 + 2], [bx1 - 1, by0 + 2], [cx - 4, by0 + 8], [cx + 4, by0 + 8], [cx - 2, by1 - 3], [cx + 2, by1 - 3], [bx0 + 1, by1 - 1], [bx1 - 1, by1 - 1], [cx - 2, by0 + 12], [cx + 2, by0 + 12], [cx - 2, by0 + 17], [cx + 2, by0 + 17]]) put('cypress', tx2, ty2, {}, is(T.MEADOW, T.PATH));
        put('plaque', cx + 4, by1 + 1, { id: 'pl_cemiterio' }, is(T.MEADOW, T.GRASS, T.SIDEWALK, T.PLAZA));
        put('bench', cx - 4, by1 + 1, {}, is(T.MEADOW, T.GRASS, T.SIDEWALK, T.PLAZA));
        zone('cemiterio', 'Cemitério Municipal', cx, Math.floor((by0 + by1) / 2), Math.ceil((bx1 - bx0) / 2) + 3, Math.ceil((by1 - by0) / 2) + 3, { short: 'CEMITERIO' });
        // frente do portão livre: o sítio vizinho nascia em cima dela e o spawn do cemitério caía dentro da casa
        for (let y = by1 + 1; y <= by1 + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) keepOut.add(y * 4096 + x);
        WORLD_SPOTS.cemiterio = near(cx, by1 + 2, is(T.MEADOW, T.GRASS, T.PLAZA, T.SIDEWALK));
      }
    }
  }

  // ---- Prédios públicos, cada um no seu quarteirão: gramado em volta, calçamento na frente, árvores e placa ----
  const civic = (id, name, short, kind, lot, hTiles, opts = {}) => {
    const [bx0, by0, bx1, by1] = lot;
    const tx = Math.floor((bx0 + bx1) / 2), ty = Math.min(by1 - 4, by0 + hTiles + 1);
    paint(bx0, by0, bx1, by1, T.MEADOW, (c) => c === T.GRASS || c === T.MEADOW);
    paint(bx0 + 1, ty + 1, bx1 - 1, Math.min(by1 - 1, ty + (opts.apron || 5)), T.PLAZA, (c) => c === T.MEADOW);   // pátio na frente
    paint(tx - 1, ty + 1, tx + 1, by1, T.PLAZA, (c) => c === T.MEADOW);                                          // caminho até a calçada
    const o = m.obj(kind, tx, ty, {});
    put('plaque', tx + (opts.plaqueDx || 5), ty + 1, { id: 'pl_' + id }, is(T.PLAZA, T.MEADOW));
    [[bx0 + 1, by1 - 1], [bx1 - 1, by1 - 1], [bx0 + 1, ty + 3], [bx1 - 1, ty + 3]].forEach(([x, y], i) => tree(x, y, ipes[(i + tx) % ipes.length], is(T.MEADOW, T.GRASS)));
    const rx = Math.ceil((bx1 - bx0) / 2) + 2, ry = Math.ceil((by1 - by0) / 2) + 1;
    // opts.zx0: corta a zona no lado oeste (a da Rodoviária invadia a Av. Paul Harris e a margem do Parque Ikeda)
    m.zone(id, name, Math.max(tx - rx, opts.zx0 || 0), ty - 2 - ry, tx + rx, ty - 2 + ry, { short });
    WORLD_SPOTS[id] = near(tx, ty + 2, is(T.PLAZA, T.MEADOW, T.SIDEWALK));
    return { tx, ty, bx0, by0, bx1, by1, o };
  };
  { // Hospital Municipal
    const H = civic('hospital', 'Hospital Municipal', 'HOSPITAL', 'hospital', [204, 319, 217, 336], 7, { apron: 6 });
    m.decal(H.bx0 + 2, H.ty + 4, H.bx1 - 2, H.ty + 6, 'parking');
    put('ambulance', H.tx - 5, H.ty + 2, {}, is(T.PLAZA));
    [[H.tx - 5, '#f8fafc'], [H.tx - 2, '#2563eb'], [H.tx + 2, '#9ca3af'], [H.tx + 5, '#dc2626']].forEach(([x, c]) => put('car', x, H.ty + 6, { color: c }, is(T.PLAZA)));
    put('bench', H.tx - 4, H.ty + 1, {}, is(T.PLAZA));
  }
  { // Fórum da Comarca
    const F = civic('forum', 'Fórum de Assaí', 'FORUM', 'forum', [147, 186, 161, 204], 6, { apron: 4, plaqueDx: -6 });
    for (const [dx, cols] of [[-7, ['#16a34a', '#f5b301']], [-8, ['#0b4ea2', '#16a34a']], [7, ['#0055a4', '#f5b301']], [8, ['#c8102e', '#f8fafc']]]) put('flag', F.tx + dx, F.ty + 1, { colors: cols }, is(T.PLAZA, T.MEADOW));
    put('bench', F.tx - 4, F.ty + 3, {}, is(T.PLAZA)); put('bench', F.tx + 4, F.ty + 3, {}, is(T.PLAZA));
    m.decal(F.bx0 + 2, F.ty + 6, F.bx1 - 2, F.ty + 8, 'parking');
    [['#f8fafc', F.tx - 4], ['#1f2937', F.tx + 4]].forEach(([c, x]) => put('car', x, F.ty + 8, { color: c }, is(T.PLAZA, T.MEADOW)));
  }
  { // Ginásio Municipal de Esportes
    // No OSM o ginásio (way 237461132) ocupa x 125..132, y 367..378, cercado por um anel de ruas de serviço
    // (ways 885208177/178/179). Esse anel vira pátio calçado, senão o prédio (7 tiles) não cabe no miolo de
    // 5 tiles; a rua do sul (237461166) continua. Antes ele ficava um quarteirão a leste (138,369).
    paint(124, 362, 132, 378, T.PLAZA, (c) => isRoadT(c));
    const G = civic('ginasio', 'Ginásio Municipal', 'GINASIO', 'ginasio', [124, 365, 132, 378], 5, { apron: 4, plaqueDx: 4 });
    put('bench', G.tx - 3, G.ty + 2, {}, is(T.PLAZA)); put('bin', G.tx + 3, G.ty + 2, {}, is(T.PLAZA));
  }
  { // Rodoviária: ônibus de viagem estacionados nas plataformas
    // OSM node 7787467674 em (133,8; 225,0): o terreno desce 4 linhas no mesmo quarteirão (que vai até ~232)
    // para o prédio ficar sobre o ponto real; antes ficava em (134,221).
    const R = civic('rodoviaria', 'Rodoviária de Assaí', 'RODOVIARIA', 'rodoviaria', [127, 218, 142, 229], 6, { apron: 6, plaqueDx: -4, zx0: 126 });
    put('coach', R.tx - 7, R.ty + 3, { color: '#1d4ed8' }, is(T.PLAZA)); put('coach', R.tx + 7, R.ty + 3, { color: '#16a34a' }, is(T.PLAZA));
    put('bench', R.tx - 3, R.ty + 2, {}, is(T.PLAZA)); put('bench', R.tx + 3, R.ty + 2, {}, is(T.PLAZA));
  }

  // =================== Cidade: casas nos quarteirões reais e postes nas calçadas ===================
  m.houseBlocks(WORLD_BLOCKS, { home: WORLD_HOME_BLOCK });
  for (const [x, y] of WORLD_LAMPS) m.lamp(x, y);
  // sítios e galpões vistos no satélite
  const poiList = Object.values(P);
  // Gramados grandes vazios ganham bosquinhos de árvores e arbustos (nada de campo liso sem nada)
  for (let y = 4; y < WORLD_MH - 4; y += 3) for (let x = 4; x < WORLD_MW - 4; x += 3) {
    const tt = m.get(x, y);
    if ((tt !== T.GRASS && tt !== T.MEADOW) || !m.isFree(x, y)) continue;
    let open = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const u = m.get(x + dx, y + dy); if ((u === T.GRASS || u === T.MEADOW) && m.isFree(x + dx, y + dy)) open++; }
    if (open < 46) continue;
    const h = hash2(x, y, 77);
    if (h < 0.18) m.obj('tree', x, y, { type: ['green', 'green', 'ipe-amarelo', 'ipe-branco', 'green', 'mata'][Math.floor(hash2(x, y, 5) * 6)] });
    else if (h < 0.26) m.obj('bush', x, y, { flowers: h < 0.21 ? '#fde047' : null });
  }
  WORLD_FARMS.forEach(([x, y], i) => {
    if (i % 2 || poiList.some(([px2, py2]) => Math.abs(px2 - x) < 16 && Math.abs(py2 - y) < 12)) return;
    farm(x, y, 4 + (i % 3), ['#b5502f', '#a8442f', '#7b8794', '#c2563a'][i % 4]);
  });

  // =================== Trilha até a Lagoa Kato ===================
  // A margem sul da lagoa fica cercada de mata. Se o ponto de ônibus, a placa ou o banco não tiverem caminho a pé
  // até a cidade, abre uma trilha de terra (2 tiles de largura) pela mata até o primeiro chão alcançável.
  {
    const start = near(px, py + 3, is(T.PLAZA, T.SIDEWALK));
    const key = (x, y) => y * 4096 + x;
    const open = (x, y) => { const t = m.get(x, y); return !WT_SOLID.has(t) && m.isFree(x, y); };
    const reach = new Set([key(start[0], start[1])]);
    for (const q = [start]; q.length;) {
      const [x, y] = q.pop();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + a, Y = y + b;
        if (!reach.has(key(X, Y)) && X >= 0 && Y >= 0 && X < WORLD_MW && Y < WORLD_MH && open(X, Y)) { reach.add(key(X, Y)); q.push([X, Y]); }
      }
    }
    const touches = (o) => { for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (reach.has(key(o.tx + dx, o.ty + dy))) return true; return false; };
    for (const o of katoObjs) {
      if (touches(o)) continue;
      // busca em largura a partir do objeto, atravessando mata (mas não água, rio, barranco nem prédios)
      const prev = new Map([[key(o.tx, o.ty), null]]);
      let hit = null;
      for (const q = [[o.tx, o.ty]]; q.length && !hit;) {
        const [x, y] = q.shift();
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + a, Y = y + b, k = key(X, Y), t = m.get(X, Y);
          if (prev.has(k) || X < 1 || Y < 1 || X >= WORLD_MW - 1 || Y >= WORLD_MH - 1) continue;
          if (t === T.WATER || t === T.RIVER || t === T.CLIFF || !m.isFree(X, Y)) continue;
          prev.set(k, key(x, y));
          if (reach.has(k)) { hit = k; break; }
          q.push([X, Y]);
        }
      }
      for (let k = hit; k != null; k = prev.get(k)) {
        const x = k % 4096, y = (k - x) / 4096;
        for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) if (m.get(x + a, y + b) === T.FOREST) m.set(x + a, y + b, T.PATH);
      }
      for (let y = o.ty - 1; y <= o.ty + 1; y++) for (let x = o.tx - 2; x <= o.tx + 2; x++) if (m.get(x, y) === T.FOREST) m.set(x, y, T.MEADOW);
    }
  }

  // =================== Zonas (nome que aparece ao entrar; "main" contam para "Conhecer Assaí") ===================
  zone('memorial', 'Memorial da Imigração Japonesa', mx, my, 10, 9, { main: true, short: 'CASTELO', bus: 'memorial' });
  zone('praca', 'Praça da Matriz', px, py, 9, 8, { main: true, short: 'MATRIZ', bus: 'praca' });
  zone('shoshinji', 'Templo Budista Shoshinji', sx, sy, 6, 5, { main: true, short: 'TEMPLO' });
  {
    const bx = [P.lake_box, P.park_north].filter(Boolean);
    // Polígono do OSM (w237461137): x 103,6..124,2, y 196,6..242,4. A zona vai da margem oeste até o meio da
    // Av. Paul Harris (x 125) e desce até a calçada sul, onde ficam o portal da Fase 1-2, a placa e o ponto de
    // ônibus (o ônibus deixa o jogador na rua, linha 244); a Rodoviária começa na calçada leste (x 126). Sem o lago no mapa, cai no retângulo antigo.
    if (P.lake_box) m.zone('parque', 'Parque Ikeda (Zerinho)', 104, 196, 125, 244, { main: true, short: 'ZERINHO', bus: 'parque' });
    else if (bx.length) m.zone('parque', 'Parque Ikeda (Zerinho)', Math.min(...bx.map((b) => b[0])) - 2, Math.min(...bx.map((b) => b[1])) - 1, Math.max(...bx.map((b) => b[2])) + 2, Math.max(...bx.map((b) => b[3])) + 2, { main: true, short: 'ZERINHO', bus: 'parque' });
    else zone('parque', 'Parque Ikeda (Zerinho)', ix, iy, 13, 13, { main: true, short: 'ZERINHO', bus: 'parque' });
  }
  // a zona desce 3 linhas além do pátio para incluir a rua onde o ônibus deixa o jogador (linha ~401)
  m.zone('valedosol', 'Colégio e Agência Vale do Sol', vx - 16, vy - 11, vx + 16, vy + 10, { main: true, short: 'VALE DO SOL', bus: 'valedosol' });
  // 2 linhas a mais ao sul: o ônibus deixa o jogador abaixo da parada (linha ~454), que antes caía em "Zona Rural"
  m.zone('tenrikyo', 'Igreja Tenrikyo Três Barras', tx - 8, ty - 6, tx + 8, ty + 8, { main: true, short: 'TENRIKYO', bus: 'tenrikyo' });
  zone('nitirem', 'Templo Budista Nitirem', nx, ny, 8, 6, { short: 'NITIREM' });
  zone('kato', 'Lagoa Kato', kx, ky, 15, 13, { main: true, short: 'L. KATO', bus: 'kato' });
  if (F.algodao) m.zone('algodao', 'Lavouras de Algodão', ...F.algodao.box, { short: 'ALGODAO' });
  if (F.cafe) m.zone('cafe', 'Cafezais', ...F.cafe.box, { short: 'CAFE' });
  if (F.soja) m.zone('soja', 'Plantações de Soja', ...F.soja.box, { short: 'SOJA' });
  if (WORLD_IPES.length) {
    const xs = WORLD_IPES.map((p) => p[0]), ys = WORLD_IPES.map((p) => p[1]);
    m.zone('ipes', 'Rua Manoel Ribas (ipês brancos)', Math.min(...xs) - 1, Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys), { short: 'IPES BRANCOS' });
  }
  if (WORLD_AV_ROWS.length) {   // só a faixa da avenida (asfalto + lojas dos dois lados)
    const ys = WORLD_AV_ROWS.map((r) => r[0]), x0s = WORLD_AV_ROWS.map((r) => r[1]), x1s = WORLD_AV_ROWS.map((r) => r[2]);
    const mid = Math.round((Math.min(...x0s) + Math.max(...x1s)) / 2);
    m.zone('avenida', 'Avenida Rio de Janeiro', mid - 7, Math.min(...ys), mid + 7, Math.max(...ys), { short: 'AV. RIO DE JANEIRO' });
  }
  m.zone('centro', 'Centro de Assaí', ...WORLD_CITY, {});
  m.zone('rural', 'Zona Rural de Assaí', 0, 0, WORLD_MW - 1, WORLD_MH - 1, {});

  // =================== Moradores: cada um no seu lugar real ===================
  WORLD_SPOTS.praca = near(px - 4, py + 3, is(T.PLAZA, T.SIDEWALK));   // oeste da escadaria, entre a fonte e a porta
  WORLD_SPOTS.entrada = near(P.entrada[0] + 1, P.entrada[1] + 1, sidewalk);
  WORLD_SPOTS.ikeda = near(ix - 2, iy + 4, is(T.MEADOW, T.PATH));
  WORLD_SPOTS.memorial = near(mx, my + 4, is(T.PLAZA));
  WORLD_SPOTS.valedosol = near(vx - 2, vy + 4, is(T.PLAZA, T.SIDEWALK));
  // na calçada em frente à escadaria (procurar jardim/trilha caía no quintal dos fundos, fora da zona)
  WORLD_SPOTS.shoshinji = near(sx - 1, sy + 2, sidewalk);
  WORLD_SPOTS.kato = near(kx, ky + 8);
  const avMid = WORLD_AV_ROWS.length ? WORLD_AV_ROWS[Math.floor(WORLD_AV_ROWS.length * 0.45)] : [py, px, px];
  WORLD_SPOTS.algodao = F.algodao ? near(F.algodao.at[0] - 2, F.algodao.at[1] + 2) : near(px, py);
  WORLD_SPOTS.avenida = near(avMid[2] + 2, avMid[0], sidewalk);
  // Rua Manoel Ribas: sem ponto próprio, a viagem caía no centro da faixa, dentro do Memorial; vai para um trecho só dela
  if (WORLD_IPES.length) { const ys = WORLD_IPES.map((p) => p[1]).sort((a, b) => a - b), ip = WORLD_IPES.find((p) => p[1] === ys[Math.floor(ys.length * 0.3)]); const x0 = Math.min(...WORLD_IPES.map((p) => p[0])), x1 = Math.max(...WORLD_IPES.map((p) => p[0]));
    // tile com os 4 vizinhos livres dentro da faixa dos ipês (a calçada tem 1 tile e os ipês ocupam a borda)
    const open = (x, y) => !WT_SOLID.has(m.get(x, y)) && m.isFree(x, y);
    for (let d = 0; d < 20 && !WORLD_SPOTS.ipes; d++) for (const y of [ip[1] + d, ip[1] - d]) for (let x = x0; x <= x1; x++) if (!WORLD_SPOTS.ipes && open(x, y) && open(x - 1, y) && open(x + 1, y) && open(x, y - 1) && open(x, y + 1)) WORLD_SPOTS.ipes = [x, y];
  }
  WORLD_SPOTS.parque = near(ix, iy + 3, is(T.MEADOW, T.PATH));
  WORLD_SPOTS.kiyokoTemple = near(sx - 2, sy + 2, sidewalk);
  const where = {
    tuti: near(px - 5, py + 1, is(T.PLAZA, T.SIDEWALK)),
    severino: near(px - 2, py - 1, is(T.PLAZA)),          // sanfoneiro no meio da praça
    cida: near(px + 8, py + 4, is(T.PLAZA, T.MEADOW)),    // protetora dos animais, na praça
    kiyoko: near(px + 1, py + 7, is(T.PLAZA, T.MEADOW)),  // na praça; depois da travessia mora no templo
    kenji: near(mx + 2, my + 3, is(T.PLAZA)),              // guia do Memorial
    mari: near(ix + 2, iy + 3, is(T.MEADOW, T.PATH)),      // fotógrafa no Parque Ikeda
    davi: near(vx - 3, vy + 3, is(T.PLAZA)),               // estudante no pátio do CEEP
    yumi: WORLD_SPOTS.avenida,                             // floricultura na Av. Rio de Janeiro
    tonho: WORLD_SPOTS.algodao,                            // agricultor na lavoura de algodão
  };
  for (const n of WORLD_NPCS) if (where[n.id]) [n.x, n.y] = where[n.id];
}

// Pontos do ônibus circular (viagem rápida entre lugares já descobertos)
const WORLD_BUS = {
  praca: 'Praça da Matriz', memorial: 'Memorial (Castelo)', parque: 'Parque Ikeda (Zerinho)', valedosol: 'Vale do Sol',
  tenrikyo: 'Tenrikyo Três Barras', kato: 'Lagoa Kato',
};

// Aparência dos moradores (a sheet do José/Sakura recolorida)
const WORLD_LOOKS = {
  tuti: { base: 'tuti', custom: 'tuti', portrait: 'assets/portrait-tuti.png?v=36' },
  yumi: { npc: 'yumi', portrait: 'assets/portrait-npc-yumi.png?v=37', bg: NPC_CAST.yumi.bg },
  davi: { npc: 'davi', portrait: 'assets/portrait-npc-davi.png?v=37', bg: NPC_CAST.davi.bg },
  tonho: { npc: 'tonho', portrait: 'assets/portrait-npc-tonho.png?v=37', bg: NPC_CAST.tonho.bg },
  cida: { npc: 'cida', portrait: 'assets/portrait-npc-cida.png?v=37', bg: NPC_CAST.cida.bg },
  kenji: { npc: 'kenji', portrait: 'assets/portrait-npc-kenji.png?v=37', bg: NPC_CAST.kenji.bg },
  severino: { npc: 'severino', portrait: 'assets/portrait-npc-severino.png?v=37', bg: NPC_CAST.severino.bg },
  kiyoko: { npc: 'kiyoko', portrait: 'assets/portrait-npc-kiyoko.png?v=37', bg: NPC_CAST.kiyoko.bg },
  mari: { npc: 'mari', portrait: 'assets/portrait-npc-mari.png?v=37', bg: NPC_CAST.mari.bg },
};

// Moradores: posição (tile), raio de passeio e horário em que ficam na rua.
const WORLD_NPCS = [
  { id: 'tuti', name: 'Tuti, guia de Assaí', x: 0, y: 0, wander: 2, hours: [6, 24] },
  ...Object.entries(NPC_CAST).map(([id, c]) => ({ id, name: c.name, x: 0, y: 0, wander: c.wander, hours: c.hours })),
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
  pl_ikeda: ['PARQUE IKEDA (ZERINHO)', 'Lago com torii vermelho, passarela baixa de concreto sobre pilares e fonte. A pista contorna a água; ao norte ficam áreas de esporte e lazer.', ''],
  pl_bemvindo: ['BEM-VINDO A ASSAÍ!', 'Assaí foi fundada em 1932 por imigrantes japoneses, com a colonizadora BRATAC. O município foi instalado em 28 de janeiro de 1944.', 'Censo 2022: 13.797 habitantes. Cuidar de pessoas é o nosso lema!'],
  pl_valedosol: ['AGÊNCIA DE INOVAÇÃO VALE DO SOL', 'Agência de Inovação e Transformação Digital de Assaí, no Colégio Estadual de Educação Profissional.', 'Assaí é reconhecida como Comunidade Inteligente: tecnologia para cuidar das pessoas.'],
  pl_nitirem: ['TEMPLO BUDISTA NITIREM CHU JIONIM', 'Templo budista na saída noroeste da cidade, com telhado em curva da arquitetura japonesa.', 'Mais um sinal da forte presença da comunidade nipo-brasileira em Assaí.'],
  pl_tenrikyo: ['IGREJA TENRIKYO TRÊS BARRAS', 'Fundada em 26 de janeiro de 1950, às margens da PR-090.', 'Prédio de alvenaria com as linhas de telhado da arquitetura japonesa. Visitas internas com agendamento.'],
  pl_estadio_ikeda: ['ESTÁDIO IKEDA', 'Campo de futebol com arquibancada e refletores, no lado esportivo da cidade.', 'Aqui acontecem jogos e treinos. Venha torcer!'],
  pl_estadio_municipal: ['ESTÁDIO MUNICIPAL', 'Campo de futebol da cidade, com arquibancada e refletores para os jogos à noite.', 'Futebol é paixão em Assaí: aqui jogam os times da cidade e da região.'],
  pl_cemiterio: ['CEMITÉRIO MUNICIPAL', 'Lugar de silêncio e respeito, com alamedas, capela e ciprestes.', 'Aqui descansam moradores de Assaí ao longo dos anos. Fale baixo e honre a memória de quem ajudou a construir a cidade.'],
  pl_hospital: ['HOSPITAL MUNICIPAL', 'Atendimento de saúde para os moradores de Assaí, com pronto-atendimento na ala ao lado.', 'Cuidar de pessoas é o lema da cidade: aqui trabalham médicos, enfermeiras e muitos voluntários.'],
  pl_forum: ['FÓRUM DE ASSAÍ', 'Prédio da Justiça da comarca de Assaí, com pórtico de colunas e bandeiras na entrada.', 'Aqui se resolvem casos de família, de vizinhos e de contratos da região.'],
  pl_ginasio: ['GINÁSIO MUNICIPAL DE ESPORTES', 'Ginásio coberto para vôlei, basquete, futsal e treinos das escolas.', 'Um ótimo lugar para fazer amigos e se mexer!'],
  pl_rodoviaria: ['RODOVIÁRIA DE ASSAÍ', 'Daqui saem os ônibus para as cidades vizinhas do norte do Paraná.', 'Chegando de viagem? Assaí recebe você de braços abertos!'],
  pl_kato: ['LAGOA KATO', 'Lagoa tranquila que reflete o pôr do sol. Ótima para fotos!', 'Não é permitido nadar. No fim da tarde, leve repelente. Aberta das 6h às 19h.'],
};

const WORLD_TALK = {
  tuti(w) {
    const hero = w.isJose ? 'José' : 'Sakura';
    const guiding = w.isGuiding();
    const openTourMenu = () => {
      w.say(['Para qual ponto de Assaí você quer ir agora? Eu te levo até lá e vou te contando a história pelo caminho!'], {
        choices: [
          ['Praça da Matriz (Centro)', () => w.guideTo('praca', 'Chegamos à Praça da Matriz São José, o coração de Assaí! Aqui você confere o quadro de missões e o totem de ranking.')],
          ['Av. dos Ipês (Fase 1-1)', () => w.guideTo('entrada', 'Esta é a entrada da Avenida Rio de Janeiro! Entre no portal brilhante ali do lado para jogar a Fase 1-1.')],
          ['Parque Ikeda (Fase 1-2)', () => w.guideTo('ikeda', 'Olha que lindo o Zerinho, com o torii e a passarela sobre o lago! A Mari fotografa o lago aqui, e o portal leva à Fase 1-2.')],
          ['Castelo Japonês (Fase 1-3)', () => w.guideTo('memorial', 'Chegamos ao Memorial da Imigração Japonesa, nosso Castelo de 25 metros! O Prof. Kenji é o guia, e o portal leva à Fase 1-3.')],
          ['Agência Vale do Sol', () => w.guideTo('valedosol', 'Aqui funciona a Agência de Inovação Vale do Sol! O Davi estuda aqui no CEEP.')],
          ['Templo Shoshinji', () => w.guideTo('shoshinji', 'Este é o Templo Budista Shoshinji, de 1948, o mais antigo em atividade no Paraná! A Dona Kiyoko mora aqui pertinho.')],
          ['Lagoa Kato e Zona Rural', () => w.guideTo('kato', 'Bem-vindo à Lagoa Kato! Aqui perto ficam os cafezais e o algodoal do Seu Tonho.')],
          ['Ficar por aqui', null],
        ],
      });
    };
    const giveSmartTip = () => {
      const q = w.questTip();
      if (q) { w.say(q); return; }
      // Sem missão ativa (todas feitas ou nenhuma aceita): dicas sobre as fases e os passeios
      if (!w.stageStars(1)) {
        w.say(['Boa pedida! Para começar com o pé direito, que tal encarar o desafio da Avenida dos Ipês (Fase 1-1)?', 'Posso te levar direto até o portal se escolher "Me leve a um ponto da cidade"!']);
      } else if (!w.stageStars(2)) {
        w.say(['Que tal a Fase 1-2, no portal do Zerinho? Dica de ouro: acenda todas as lanternas!']);
      } else if (!w.stageStars(3)) {
        w.say(['Agora falta o grande desafio rumo ao Castelo Japonês (Fase 1-3), lá no alto do Memorial da Imigração Japonesa!']);
      } else {
        w.say([`Você já conquistou ${w.hearts} Corações da Comunidade e conhece Assaí de ponta a ponta!`, 'Continue passeando pelos sítios rurais, batendo seus recordes nas fases e salvando sua pontuação no totem da praça!']);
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
  praca: 'Praça da Matriz: a Igreja São José, o quadro de missões, o totem de ranking e o Seu Severino com a sanfona!',
  memorial: 'Memorial da Imigração Japonesa: nosso Castelo de 25m inspirado em Himeji e o portal da Fase 1-3!',
  parque: 'Zerinho: o torii e a passarela no lago, as áreas de lazer e a Fase 1-2!',
  shoshinji: 'Templo Shoshinji (1948): o templo budista em atividade mais antigo do Paraná!',
  valedosol: 'Vale do Sol: inovação e educação lado a lado para transformar Assaí em Comunidade Inteligente!',
  tenrikyo: 'Igreja Tenrikyo Três Barras: fundada em 1950, guarda o nome da fazenda onde Assaí nasceu!',
  kato: 'Lagoa Kato: um pôr do sol inesquecível!',
  avenida: 'Avenida Rio de Janeiro: o comércio da cidade, com os postes de duas luminárias!',
};
