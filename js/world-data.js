'use strict';
// Dados do mundo aberto — o município de Assaí em um mapa só.
// O TERRENO (ruas, quarteirões, praças, lagos, córregos, mata e lavouras) vem de js/world-map.js, gerado por
// tools/build_world_map.py a partir da geografia REAL (OpenStreetMap + satélite). Aqui ficam os prédios,
// objetos, moradores e textos, sempre posicionados pelos pontos reais (WORLD_POI) e pelos lotes reservados dos
// marcos (WORLD_SLOTS) e não por números soltos.
// MAPA REDUZIDO (Ciclo 4): 1 tile = 10 m na cidade. Os marcos ainda usam BLOCOS PROVISÓRIOS (tipo 'house', cor do
// telhado em WORLD_SLOTS[id].roof) no tamanho real da pegada; a arte definitiva vem depois (art-director).
// Casas dos quarteirões: próxima camada (js/world-buildings.js); por ora os quarteirões ficam livres.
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

// Área urbanizada (1 = cidade): sem bosquinhos nem sítios dentro dela
function decodeUrban() {
  const out = new Uint8Array(WORLD_MW * WORLD_MH), raw = atob(WORLD_URBAN_RLE);
  let i = 0;
  for (let k = 0; k < raw.length; k += 2) {
    const n = raw.charCodeAt(k), v = raw.charCodeAt(k + 1);
    for (let j = 0; j < n; j++, i++) out[i] = v;
  }
  return out;
}

function buildAssaiMap(m) {
  decodeWorldMap(m);
  const URBAN = decodeUrban();
  const MWd = WORLD_MW, MHd = WORLD_MH;
  const T = WT, P = WORLD_POI, SL = WORLD_SLOTS;
  // Os campinhos do OpenStreetMap viram retângulos azuis lisos no meio dos quarteirões: viram gramado.
  // A única quadra de verdade (meia quadra do Parque Ikeda) é montada mais abaixo.
  for (let y = 0; y < WORLD_MH; y++) for (let x = 0; x < WORLD_MW; x++) if (m.get(x, y) === T.COURT) m.set(x, y, T.GRASS);
  const land = (t) => !WT_SOLID.has(t) && !isRoadT(t) && t !== T.STAIRS && t !== T.RIVER;
  const is = (...ts) => (t) => ts.includes(t);
  // Tiles que nenhum objeto pode ocupar: a frente de cada porta (porta + caminho até a calçada), para a entrada ficar sempre livre
  const hold = new Set();
  // procura o tile livre mais próximo que aceite o objeto (em espiral)
  const near = (x, y, ok = land, r = 16) => {
    for (let d = 0; d <= r; d++) {
      for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        const xx = x + dx, yy = y + dy;
        if (ok(m.get(xx, yy)) && m.isFree(xx, yy) && !hold.has(yy * 4096 + xx)) return [xx, yy];
      }
    }
    return [x, y];
  };
  const put = (k, x, y, props = {}, ok) => { const [xx, yy] = near(x, y, ok); return m.obj(k, xx, yy, props); };
  const tree = (x, y, type, ok) => put('tree', x, y, { type }, ok);
  // Casa de sítio: o terreno inteiro sob a casa (3 fileiras de fundo) precisa ser gramado livre, sem mata, estrada ou árvore
  // Tiles que nenhuma casa de sítio pode ocupar (frente de portões e entradas: o sítio fechava o portão do cemitério)
  const keepOut = new Set();
  {
    const boxes = [P.cemiterio_box, P.estadio_ikeda_box, P.estadio_municipal_box, P.parque_box, P.kato_box, P.praca_box, ...Object.values(SL).map((s) => s.lot)];
    for (const [bx0, by0, bx1, by1] of boxes) for (let y = by0 - 3; y <= by1 + 4; y++) for (let x = bx0 - 3; x <= bx1 + 3; x++) keepOut.add(y * 4096 + x);
  }
  const farm = (x, y, w, roof, maxD = 16) => {
    const fits = (cx, cy) => {
      const x0 = Math.floor((cx * 16 + 8 - w * 16 / 2) / 16), x1 = Math.floor((cx * 16 + 8 + w * 16 / 2 - 1) / 16);
      for (let yy = cy - 3; yy <= cy; yy++) for (let xx = x0; xx <= x1; xx++) {
        const t = m.get(xx, yy);
        if (!m.isFree(xx, yy) || keepOut.has(yy * 4096 + xx) || (yy >= cy - 2 && t !== T.GRASS && t !== T.MEADOW)) return false;
      }
      return true;
    };
    for (let d = 0; d <= maxD; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || !fits(x + dx, y + dy)) continue;
      return m.obj('farmhouse', x + dx, y + dy, { w, roof });
    }
    return null;   // sem lugar bom por perto: melhor sem casa do que casa em cima da mata
  };
  const sidewalk = is(T.SIDEWALK, T.PLAZA);
  const zone = (id, name, cx, cy, rx, ry, opts) => m.zone(id, name, cx - rx, cy - ry, cx + rx, cy + ry, opts);
  // zona = caixa do lote (x0, y0, x1, y1), com folga em volta e 2 fileiras extras à frente (a calçada onde o ônibus deixa o jogador)
  const lotZone = (id, name, lot, opts, pad = 1, front = 2) => m.zone(id, name, lot[0] - pad, lot[1] - pad, lot[2] + pad, lot[3] + front, opts);
  // tiles de um tipo num raio (para enfeitar parques e margens de lago)
  const ring = (cx, cy, r, ok) => {
    const out = [];
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (ok(x, y)) out.push([x, y]);
    return out;
  };
  const spread = (list, n) => (list.length ? Array.from({ length: n }, (_, i) => list[Math.floor((i + 0.5) * list.length / n)]) : []);
  const ipes = ['ipe-amarelo', 'ipe-branco', 'green', 'ipe-rosa'];

  // ---- Bloco provisório de um marco: tipo 'house' (largura e fundo reais em tiles), porta no centro da frente ----
  const blockOf = (id, props = {}) => {
    const s = SL[id];
    if (!s) return null;
    const [fx0, fy0, fx1, fy1] = s.fp, w = fx1 - fx0 + 1, d = fy1 - fy0 + 1, pw = w * 16;
    const span = Math.max(1, pw - 24), doorOff = Math.max(0, Math.floor((pw - 10) / 2) - 6);   // porta (10 px) no centro da fachada
    return m.obj('house', fx0, fy1, { w, d, seed: ((doorOff % span) << 2) | 0, garage: false, roof: s.roof, ph: id, ...props });
  };
  // Frente da porta livre: porta, caminho até a calçada e um tile para cada lado
  const keepDoor = (id) => {
    const s = SL[id];
    if (!s) return;
    const [dx, dy] = s.door;
    if (s.side === 'w') { for (let x = dx - 1; x <= dx; x++) for (let y = dy - 1; y <= dy + 1; y++) hold.add(y * 4096 + x); return; }
    for (let y = dy; y <= s.lot[3] + 2; y++) for (let x = dx - 1; x <= dx + 1; x++) hold.add(y * 4096 + x);
  };
  Object.keys(SL).forEach(keepDoor);
  const spotOf = (id) => { const s = SL[id]; return s ? near(s.door[0], s.door[1] + (s.side === 'w' ? 0 : 1), is(T.PLAZA, T.SIDEWALK, T.MEADOW)) : null; };
  const plaqueOf = (id, dx = 2, dy = 0) => { const s = SL[id]; if (s) return put('plaque', s.door[0] + dx, s.door[1] + dy, { id: 'pl_' + id }, is(T.PLAZA, T.MEADOW, T.SIDEWALK)); return null; };
  const busOf = (id, stop, dx = -3) => { const s = SL[id]; if (s) return put('busstop', s.door[0] + dx, s.lot[3] + 1, { stop }, sidewalk); return null; };
  // Prédio público genérico: bloco + placa + zona + árvores nos cantos do lote
  const civic = (id, name, short, extra = {}) => {
    const s = SL[id];
    if (!s) return null;
    const b = blockOf(id);
    const [x0, y0, x1, y1] = s.lot;
    plaqueOf(id, extra.plaqueDx === undefined ? 2 : extra.plaqueDx);
    if (extra.trees !== false) [[x0, y0], [x1, y0]].forEach(([x, y], i) => tree(x, y, ipes[(i + x0) % ipes.length], is(T.MEADOW, T.GRASS)));
    lotZone(id, name, s.lot, { short });
    WORLD_SPOTS[id] = spotOf(id);
    return b;
  };

  // =================== Memorial da Imigração Japonesa (castelo no Morro do Castelo) ===================
  // Slot: lote do quarteirão do morro; arte do castelo mantida (7 tiles de largura). Relevo (barranco/escada) fica para a camada de altura.
  const [mx, my] = P.memorial;                  // âncora do castelo: centro da fileira da frente
  const SM = SL.memorial;
  m.obj('castle', mx, my, { id: 'memorial', name: 'Memorial da Imigração Japonesa' });
  put('plaque', mx - 3, my + 3, { id: 'pl_memorial' }, is(T.PLAZA));
  put('toro', SM.lot[0], my + 2, {}, is(T.PLAZA)); put('toro', SM.lot[2], my + 2, {}, is(T.PLAZA));
  put('portal', mx + 3, my + 3, { stage: 3, label: 'FASE 1-3' }, is(T.PLAZA));
  for (const [x, y] of [[SM.lot[0], SM.fp[1]], [SM.lot[2], SM.fp[1]]]) tree(x, y, 'sakura', is(T.HILL));
  busOf('memorial', 'memorial', -2);

  // =================== Praça e Igreja Matriz São José ===================
  // Praça = o quarteirão inteiro entre a R. Equador e a R. Peru, da avenida (oeste) à R. Manoel Ribas (leste).
  // A Matriz (fachada para o OESTE, escadaria na calçada da avenida) fica no extremo norte da praça (desvio de 45 m
  // registrado no slot, para sobrar praça ao sul); as torres são desenhadas sobre a faixa norte da praça, sem objetos ali.
  const [pxa, pya, pxb, pyb] = P.praca_box, SC = SL.matriz;
  const [px, py] = P.praca, [chx, chy] = P.matriz;   // chx, chy: âncora do church_w
  m.obj('church_w', chx, chy, { id: 'matriz' });
  const hy0 = SC.fp[3] + 1;                          // primeira fileira da praça ao sul da igreja
  const hubW = pxb - pxa + 1;
  put('fountain', pxa + Math.floor(hubW / 2) - 1, hy0 + 3, {}, is(T.PLAZA, T.MEADOW));
  put('board', pxa + 1, hy0 + 1, { id: 'board' }, is(T.PLAZA, T.MEADOW));
  put('totem', pxb - 1, hy0 + 1, { id: 'totem' }, is(T.PLAZA, T.MEADOW));
  put('plaque', pxa + 1, hy0, { id: 'pl_matriz' }, is(T.PLAZA, T.MEADOW));
  for (const [x, y] of [[pxa, pyb], [pxb, pyb]]) put('palm', x, y, {}, is(T.MEADOW, T.GRASS));
  for (const [x, y] of [[pxa + 2, hy0 + 5], [pxb - 2, hy0 + 5]]) put('bench', x, y, {}, is(T.PLAZA, T.MEADOW));
  put('busstop', pxb + 3, py, { stop: 'praca' }, sidewalk);

  // =================== Templo Budista Shoshinji ===================
  // Bloco provisório no tamanho real (a arte antiga, 12,8 tiles de largura, não cabe no quarteirão de 8 tiles).
  const [sx, sy] = P.shoshinji, SS = SL.shoshinji;
  blockOf('shoshinji', { id: 'shoshinji' });
  // O sino (desenhado junto com o templo) ficava dentro da caixa do templo, onde ninguém alcança: o ponto de
  // interação fica no jardim da frente, de frente para a calçada.
  put('bell', SS.door[0] - 2, SS.door[1], { id: 'sino', hidden: true }, is(T.PLAZA, T.MEADOW));
  plaqueOf('shoshinji', 2);
  put('plant', SS.lot[0], SS.door[1], { id: 'p1' }, is(T.PLAZA, T.MEADOW)); put('plant', SS.lot[0] + 1, SS.door[1], { id: 'p2' }, is(T.PLAZA, T.MEADOW)); put('plant', SS.lot[2], SS.door[1], { id: 'p3' }, is(T.PLAZA, T.MEADOW));

  // =================== Parque Ikeda ("Zerinho") — referência da ficha de pesquisa ===================
  // A ficha confirma torii vermelho na água, passarela baixa de concreto com pilares, fonte e mata densa.
  // O nome completo permanece em aberto; usamos Parque Ikeda, como no OSM, até confirmação oficial.
  // Ao norte do lago: campinho, meia quadra de basquete, campo de malha, pista de skate e parquinho (cabem em 10 x 8 tiles).
  const [lx, ly] = P.lagoikeda;
  m.obj('torii', P.torii[0], P.torii[1], {});
  const [lx0, ly0, lx1, ly1] = P.lake_box;
  // O ponto de ônibus fica na calçada da rua ao sul do parque, longe do calçadão com toriis, postes e bancos
  const parkBus = near(lx, ly1 + 8, is(T.SIDEWALK));
  {
    const by = P.bridge_y[0];
    m.decal(lx0 - 1, by, lx1 + 1, by, 'bridge');
    // A referência mostra a pista contornando o lago; removemos a fileira simbólica de toriis/postes.
    // A fonte fica na margem acessível e não ocupa o corredor da passarela.
    const walk = ring(Math.round((lx0 + lx1) / 2), Math.round((ly0 + ly1) / 2), Math.max(lx1 - lx0, ly1 - ly0), (x, y) => m.get(x, y) === T.PATH);
    const walkOk = ([x, y]) => y !== by && Math.hypot(x - parkBus[0], y - parkBus[1]) > 5;
    const fountainSpot = walk.find(([x, y]) => walkOk([x, y]) && x > lx0 && x < lx1 && m.isFree(x, y));
    if (fountainSpot) m.obj('fountain', fountainSpot[0], fountainSpot[1], {});
  }
  // Mata alta em blocos pequenos nas bordas terrestres do lago; mantém a pista caminhável e a vista do torii.
  const shore = ring(lx, ly, 10, (x, y) => land(m.get(x, y)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isWaterT(m.get(x + dx, y + dy))));
  const woodedShore = spread(shore.filter(([x, y]) => x <= lx - 3 || x >= lx + 3), 5);
  woodedShore.forEach(([x, y], i) => tree(x, y, ['green', 'green', 'ipe-rosa', 'green', 'green'][i], is(T.GRASS, T.MEADOW)));
  WORLD_TRASH.length = 0;
  for (const [x, y] of spread(shore.slice(2), 6)) WORLD_TRASH.push(near(x, y));
  const [ix, iy] = P.ikeda;
  if (P.park_north) {
    // área livre (gramado) ao norte do lago: o MAIOR retângulo só de gramado dentro da caixa (a Av. Paul Harris corta o canto)
    const [nx0, ny0, nx1, ny1] = P.park_north;
    const freeT = (x, y) => { const t = m.get(x, y); return (t === T.MEADOW || t === T.GRASS || t === T.COURT || t === T.PITCH) && m.isFree(x, y); };
    let bestR = [0, 0, 0, 0, 0];
    for (let y = ny0; y <= ny1; y++) for (let x = nx0; x <= nx1; x++) {
      let maxw = 1e9;
      for (let h = 1; y + h - 1 <= ny1; h++) {
        let w2 = 0;
        while (x + w2 <= nx1 && w2 < maxw && freeT(x + w2, y + h - 1)) w2++;
        if (!w2) break;
        maxw = Math.min(maxw, w2);
        if (maxw * h > bestR[0]) bestR = [maxw * h, x, y, maxw, h];
      }
    }
    const gx0 = bestR[1], gy0 = bestR[2], gx1 = bestR[1] + bestR[3] - 1, gy1 = bestR[2] + bestR[4] - 1;
    const W = bestR[3], H = bestR[4];
    if (W >= 6 && H >= 5) {
      m.rect(gx0, gy0, gx1, gy1, T.MEADOW);
      // campinho de futebol (grama sintética): 3 fileiras
      m.rect(gx0, gy0, gx1, gy0 + 2, T.PITCH); m.decal(gx0, gy0, gx1, gy0 + 2, 'pitch'); m.decal(gx0, gy0, gx1, gy0 + 2, 'alambrado');
      m.obj('goal', gx0, gy0 + 1, { flip: false }); m.obj('goal', gx1, gy0 + 1, { flip: true });
      // meia quadra de basquete e campo de malha
      const half = Math.floor(W / 2);
      if (gy1 >= gy0 + 4) {
        const ce = Math.min(gy1, gy0 + 5);
        m.rect(gx0, gy0 + 3, gx0 + half - 2, ce, T.COURT); m.decal(gx0, gy0 + 3, gx0 + half - 2, ce, 'halfcourt');
        m.obj('hoop', gx0, ce); m.decal(gx0, gy0 + 3, gx0 + half - 2, ce, 'alambrado');
        m.decal(gx0 + half, gy0 + 3, gx1, ce, 'malhablue');
      }
      // pista de skate e parquinho
      if (gy1 >= gy0 + 7) {
        m.rect(gx0, gy0 + 6, gx0 + half - 1, gy1, T.PLAZA); m.decal(gx0, gy0 + 6, gx0 + half - 1, gy1, 'skate');
        m.obj('playground', gx0 + half + Math.floor((W - half) / 2), gy1);
      }
    }
  }
  const parkLawn = ring(ix, iy, 10, (x, y) => m.get(x, y) === T.MEADOW);
  const ipeTypes = ['ipe-branco', 'ipe-branco', 'green', 'ipe-amarelo', 'green'];
  // nenhuma árvore no canteiro sul, onde ficam o portal da Fase 1-2, a placa e a lixeira (a copa cobria a placa)
  const parkFront = ([x, y]) => x >= ix - 4 && x <= ix + 4 && y >= iy - 1;
  spread(parkLawn, 8).forEach(([x, y], i) => { if (!parkFront([x, y])) tree(x, y, ipeTypes[i % ipeTypes.length], is(T.MEADOW)); });
  put('bench', ix - 2, iy + 1, {}, is(T.MEADOW, T.PATH)); put('bench', ix + 2, iy + 1, {}, is(T.MEADOW, T.PATH));
  put('bin', ix, iy + 2, { id: 'bin_parque' }, is(T.MEADOW, T.PATH, T.SAND));
  put('plaque', ix + 2, iy + 2, { id: 'pl_ikeda' }, is(T.MEADOW, T.PATH, T.SAND));
  put('portal', ix - 3, iy + 3, { stage: 2, label: 'FASE 1-2' }, is(T.MEADOW, T.PATH));
  { const b = m.obj('busstop', parkBus[0], parkBus[1], { stop: 'parque' }); WORLD_SPOTS.parque = b ? [b.tx, b.ty + 1] : parkBus; }

  // =================== Avenida Rio de Janeiro: postes, semáforos e carros (lojas: próxima camada) ===================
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
        for (const sx2 of [westSide, eastSide]) if (m.get(sx2, y) === T.SIDEWALK && m.isFree(sx2, y) && !hold.has(y * 4096 + sx2)) m.obj('avlamp', sx2, y);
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
  WORLD_IPES.forEach(([x, y]) => { if (m.isFree(x, y) && m.get(x, y) === T.SIDEWALK && !hold.has(y * 4096 + x)) m.obj('tree', x, y, { type: 'ipe-branco' }); });
  put('portal', P.entrada[0], P.entrada[1], { stage: 1, label: 'FASE 1-1' }, sidewalk);
  put('plaque', P.entrada[0] + 2, P.entrada[1], { id: 'pl_bemvindo' }, sidewalk);

  // =================== Colégio Estadual de Educação Profissional + Agência Vale do Sol ===================
  {
    const SV = SL.valedosol;
    blockOf('valedosol', { id: 'ceep' });
    plaqueOf('valedosol', 2);
    for (const [fx2, cols, dx] of [[0, ['#16a34a', '#f5b301'], -2], [1, ['#0b4ea2', '#16a34a'], -3], [2, ['#0055a4', '#f5b301'], -4]]) put('flag', SV.door[0] + dx, SV.door[1], { colors: cols }, is(T.PLAZA, T.MEADOW));
    busOf('valedosol', 'valedosol', -2);
    for (const [x, y, tt] of [[SV.lot[0], SV.lot[1], 'ipe-amarelo'], [SV.lot[2], SV.lot[1], 'ipe-branco'], [SV.lot[0], SV.lot[1] + 3, 'green'], [SV.lot[2], SV.lot[1] + 3, 'green']]) tree(x, y, tt, is(T.MEADOW));
    lotZone('valedosol', 'Colégio e Agência Vale do Sol', SV.lot, { main: true, short: 'VALE DO SOL', bus: 'valedosol' }, 1, 3);
    WORLD_SPOTS.valedosol = spotOf('valedosol');
  }

  // =================== Igreja Tenrikyo Três Barras ===================
  const [tx, ty] = P.tenrikyo, ST = SL.tenrikyo;
  m.obj('tenrikyo', tx, ty, { id: 'tenrikyo' });
  for (let y = ST.lot[1]; y <= ST.lot[3]; y++) for (let x = ST.lot[0]; x <= ST.lot[2]; x++) if (m.get(x, y) === T.MEADOW) m.set(x, y, T.GARDEN);
  put('plaque', tx - 4, ty + 2, { id: 'pl_tenrikyo' }, is(T.PLAZA, T.GARDEN));
  put('busstop', tx + 3, ST.lot[3] + 3, { stop: 'tenrikyo' }, (t) => land(t));
  tree(ST.lot[0], ST.lot[1] + 1, 'sakura', is(T.GARDEN)); tree(ST.lot[2], ST.lot[1] + 1, 'sakura', is(T.GARDEN));
  put('toro', tx - 3, ty + 1, {}, is(T.GARDEN, T.PLAZA)); put('toro', tx + 3, ty + 1, {}, is(T.GARDEN, T.PLAZA));   // lanternas de pedra ladeando a escadaria

  // =================== Lagoa Kato ===================
  const [kx, ky] = P.kato, [kbx0, kby0, kbx1, kby1] = P.kato_box;
  const pierSet = new Set();
  {
    // A trilha automática do gerador entra lagoa adentro até o ponto central: volta a ser água.
    for (let it = 0; it < 4; it++) for (let y = kby0; y <= kby1; y++) for (let x = kbx0; x <= kbx1; x++) {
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
    const lilies = ring(kx, ky, 12, (x, y) => m.get(x, y) === T.WATER && !nearPier(x, y) && shoreDist(x, y) === 2 && (x * 7 + y * 13) % 3 === 0);
    for (const [x, y] of spread(lilies, Math.min(14, lilies.length))) m.decal(x, y, x, y, 'lilies');
    // taboas na beirada das margens leste e oeste
    const reeds = ring(kx, ky, 12, (x, y) => m.get(x, y) === T.WATER && !nearPier(x, y) && Math.abs(x - kx) >= 5 && shoreDist(x, y) === 1);
    for (const [x, y] of spread(reeds, Math.min(9, reeds.length))) m.obj('reeds', x, y, { seed: x * 31 + y });
    // margem oeste: mesa de piquenique e pedras
    put('picnic', kbx0 - 2, ky - 1, {}, is(T.GRASS, T.MEADOW));
    put('rock', kbx0 - 1, ky + 4, { seed: 1 }, is(T.GRASS, T.MEADOW, T.SAND));
    put('rock', kbx0 - 1, ky - 5, { seed: 2 }, is(T.GRASS, T.MEADOW, T.SAND));
  }
  const kshore = ring(kx, ky, 12, (x, y) => land(m.get(x, y)) && !pierSet.has(x + ',' + y) && !pierSet.has(x + ',' + (y - 1)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWaterT(m.get(x + a, y + b))));
  spread(kshore, 6).forEach(([x, y], i) => tree(x, y, ['green', 'ipe-rosa', 'green', 'ipe-amarelo', 'green', 'sakura'][i]));
  const katoObjs = [put('bench', kx, kby1 + 2, {}), put('plaque', kx - 3, kby1 + 2, { id: 'pl_kato' }), put('busstop', kx + 3, kby1 + 3, { stop: 'kato' })].filter(Boolean);

  // =================== Zona rural: sítios do roteiro de turismo ===================

  // Lavouras: algodão (fardos), cafezal e o trator
  const F = WORLD_FIELDS;
  if (F.algodao) { const [ax, ay] = F.algodao.at; put('bale', ax, ay); put('bale', ax + 2, ay); put('bale', ax + 1, ay - 1); put('tractor', ax + 6, ay + 2); }
  if (F.cafe) { const [qx, qy] = F.cafe.at; farm(qx + 3, qy + 9, 4, '#c2563a'); }
  if (F.soja) { const [ox, oy] = F.soja.at; put('hay', ox, oy - 8); }

  // Templo Budista Nitirem Chu Jionim
  // INCERTO – revisar Sec. Cultura e Turismo: o Google dá -23.36633,-50.85045 e o CNPJ diz R. Manoel Ribas, s/n
  // (conflito; ver docs/pesquisa/templo-nitirem.md). O lote provisório fica no ponto livre mais perto do ponto do Google.
  const [nx, ny] = P.nitirem, SN = SL.nitirem;
  for (let y = SN.lot[1]; y <= SN.lot[3]; y++) for (let x = SN.lot[0]; x <= SN.lot[2]; x++) if (m.get(x, y) === T.MEADOW) m.set(x, y, T.GARDEN);
  m.obj('nitirem', nx, ny, { id: 'nitirem' });
  put('toro', SN.lot[0], SN.door[1], {}, is(T.PLAZA, T.GARDEN)); put('toro', SN.lot[2], SN.door[1], {}, is(T.PLAZA, T.GARDEN));
  put('plaque', nx - 3, ny + 2, { id: 'pl_nitirem' }, is(T.PLAZA, T.GARDEN, T.GRASS));

  // =================== Equipamentos da cidade: estádios, cemitério, hospital, fórum, ginásio, rodoviária, escolas... ===================
  const paint = (x0, y0, x1, y1, t, only = (c) => c === T.GRASS || c === T.MEADOW || c === T.PLAZA) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (only(m.get(x, y))) m.set(x, y, t);
  };
  const flood = (sx2, sy2, ok, limit = 4000) => {   // tiles ligados (4 vizinhos) que passam em ok(tipo)
    const seen = new Set([sy2 * 4096 + sx2]), out = [];
    for (const q = [[sx2, sy2]]; q.length && out.length < limit;) {
      const [x, y] = q.pop(); out.push([x, y]);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = Y * 4096 + X; if (!seen.has(k) && ok(m.get(X, Y))) { seen.add(k); q.push([X, Y]); } }
    }
    return out;
  };
  const nearTile = (x, y, ok, r = 12) => {
    for (let d = 0; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === d && ok(m.get(x + dx, y + dy))) return [x + dx, y + dy];
    return null;
  };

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
    for (const [lx2, ly2] of [[px0 - 2, py0 - 1], [px1 + 2, py0 - 1], [px0 - 2, py1 + 2], [px1 + 2, py1 + 2]]) put('floodlight', lx2, ly2, {}, is(T.MEADOW, T.GRASS, T.SIDEWALK, T.PLAZA, T.PITCH));
    put('bench', cx - 3, py1 + 2, {}, is(T.MEADOW, T.GRASS, T.PLAZA)); put('bench', cx + 3, py1 + 2, {}, is(T.MEADOW, T.GRASS, T.PLAZA));
    put('plaque', cx + 6, py1 + 2, { id: 'pl_' + id }, is(T.MEADOW, T.GRASS, T.PLAZA, T.SIDEWALK));
    [[px0 - 3, py0 + 4], [px1 + 3, py0 + 4], [px0 - 3, py1 - 4], [px1 + 3, py1 - 4]].forEach(([tx2, ty2], i) => tree(tx2, ty2, ipes[i % ipes.length], is(T.MEADOW, T.GRASS)));
    { const zcy = Math.floor((py0 + py1) / 2), zrx = Math.ceil(w2 / 2) + 4, zry = Math.ceil(h2 / 2) + 4;
      m.zone(id, name, cx - zrx, zcy - zry, cx + zrx, zcy + zry, { short }); }
    WORLD_SPOTS[id] = near(cx, py1 + 3, is(T.MEADOW, T.GRASS, T.PLAZA, T.SIDEWALK, T.PITCH));
  };
  stadium(P.estadio_ikeda, 'estadio_ikeda', 'Estádio Ikeda', 'ESTADIO IKEDA', 'ESTADIO IKEDA', { c1: '#1d4ed8', c2: '#f5b301' });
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
        for (const ly2 of [by0 + 9, Math.floor((by0 + by1) / 2) + 2]) paint(bx0 + 1, ly2, bx1 - 1, ly2, T.PATH, (c) => c === T.MEADOW);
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

  // ---- Prédios públicos: bloco provisório no tamanho real, placa, árvores nos cantos do lote e zona ----
  civic('hospital', 'Hospital Municipal', 'HOSPITAL');
  civic('forum', 'Fórum de Assaí', 'FORUM');                       // INCERTO – revisar Sec. Cultura e Turismo
  civic('ginasio', 'Ginásio Municipal', 'GINASIO');
  civic('rodoviaria', 'Rodoviária de Assaí', 'RODOVIARIA');
  civic('prefeitura', 'Prefeitura Municipal', 'PREFEITURA');       // INCERTO – quadra e fachada a confirmar
  civic('colegio_barao', 'Colégio Barão do Rio Branco', 'COL. BARAO');
  civic('colegio_carrao', 'Colégio Conselheiro Carrão', 'COL. CARRAO');
  civic('centro_eventos', 'Centro de Eventos', 'EVENTOS');         // INCERTO – candidato "HSBC Hall"
  civic('centro_idosos', 'Centro de Convivência do Idoso', 'IDOSOS');   // INCERTO – local não informado

  // =================== Casa da família (ponto de partida) ===================
  {
    const s = SL.casa;
    blockOf('casa', { id: 'home', home: true, roof: '#0055a4', seed: 0 });
    WORLD_SPOTS.casa = spotOf('casa');
  }

  // =================== Postes nas calçadas (casas dos quarteirões: próxima camada) ===================
  for (const [x, y] of WORLD_LAMPS) if (!hold.has(y * 4096 + x)) m.lamp(x, y);
  // sítios e galpões vistos no satélite (só fora da cidade)
  const poiList = Object.values(P).filter((v) => v.length === 2);
  // Gramados grandes vazios fora da cidade ganham bosquinhos de árvores e arbustos (nada de campo liso sem nada)
  for (let y = 4; y < WORLD_MH - 4; y += 3) for (let x = 4; x < WORLD_MW - 4; x += 3) {
    const tt = m.get(x, y);
    if ((tt !== T.GRASS && tt !== T.MEADOW) || !m.isFree(x, y) || URBAN[y * MWd + x]) continue;
    let open = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const u = m.get(x + dx, y + dy); if ((u === T.GRASS || u === T.MEADOW) && m.isFree(x + dx, y + dy)) open++; }
    if (open < 46) continue;
    const h = hash2(x, y, 77);
    if (h < 0.18) m.obj('tree', x, y, { type: ['green', 'green', 'ipe-amarelo', 'ipe-branco', 'green', 'mata'][Math.floor(hash2(x, y, 5) * 6)] });
    else if (h < 0.26) m.obj('bush', x, y, { flowers: h < 0.21 ? '#fde047' : null });
  }
  const urbanNear = (x, y, r = 6) => { for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) if (URBAN[Math.max(0, Math.min(MHd - 1, y + dy)) * MWd + Math.max(0, Math.min(MWd - 1, x + dx))]) return true; return false; };
  WORLD_FARMS.forEach(([x, y], i) => {
    if (i % 2 || urbanNear(x, y) || poiList.some(([px2, py2]) => Math.abs(px2 - x) < 8 && Math.abs(py2 - y) < 6)) return;
    farm(x, y, 4 + (i % 3), ['#b5502f', '#a8442f', '#7b8794', '#c2563a'][i % 4], 3);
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
  // A primeira zona que contém o jogador vence: as específicas vêm antes de 'centro' e 'rural'.
  m.zone('memorial', 'Memorial da Imigração Japonesa', SM.lot[0] - 1, SM.lot[1] - 1, SM.lot[2] + 1, SM.lot[3] + 2, { main: true, short: 'CASTELO', bus: 'memorial' });
  m.zone('praca', 'Praça da Matriz', pxa - 1, pya, pxb + 3, pyb + 1, { main: true, short: 'MATRIZ', bus: 'praca' });
  lotZone('shoshinji', 'Templo Budista Shoshinji', SS.lot, { main: true, short: 'TEMPLO' });
  {
    const [pbx0, pby0, pbx1, pby1] = P.parque_box;
    m.zone('parque', 'Parque Ikeda (Zerinho)', pbx0 - 1, pby0 - 1, pbx1 + 1, pby1 + 8, { main: true, short: 'ZERINHO', bus: 'parque' });
  }
  // (a zona do Vale do Sol foi criada junto do prédio, com a calçada da frente)
  m.zone('tenrikyo', 'Igreja Tenrikyo Três Barras', ST.lot[0] - 2, ST.lot[1] - 2, ST.lot[2] + 2, ST.lot[3] + 5, { main: true, short: 'TENRIKYO', bus: 'tenrikyo' });
  lotZone('nitirem', 'Templo Budista Nitirem', SN.lot, { short: 'NITIREM' }, 2, 3);
  m.zone('kato', 'Lagoa Kato', kbx0 - 3, kby0 - 3, kbx1 + 3, kby1 + 5, { main: true, short: 'L. KATO', bus: 'kato' });
  if (F.algodao) m.zone('algodao', 'Lavouras de Algodão', ...F.algodao.box, { short: 'ALGODAO' });
  if (F.cafe) m.zone('cafe', 'Cafezais', ...F.cafe.box, { short: 'CAFE' });
  if (F.soja) m.zone('soja', 'Plantações de Soja', ...F.soja.box, { short: 'SOJA' });
  if (WORLD_IPES.length) {
    const xs = WORLD_IPES.map((p) => p[0]), ys = WORLD_IPES.map((p) => p[1]);
    m.zone('ipes', 'Rua Manoel Ribas (ipês brancos)', Math.min(...xs) - 1, Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys), { short: 'IPES BRANCOS' });
  }
  if (WORLD_AV_ROWS.length) {   // só a faixa da avenida (pista de 5 tiles com canteiro e calçadas)
    const ys = WORLD_AV_ROWS.map((r) => r[0]), x0s = WORLD_AV_ROWS.map((r) => r[1]), x1s = WORLD_AV_ROWS.map((r) => r[2]);
    const mid = Math.round((Math.min(...x0s) + Math.max(...x1s)) / 2);
    m.zone('avenida', 'Avenida Rio de Janeiro', mid - 8, Math.min(...ys), mid + 8, Math.max(...ys), { short: 'AV. RIO DE JANEIRO' });
  }
  m.zone('centro', 'Centro de Assaí', ...WORLD_CITY, {});
  m.zone('rural', 'Zona Rural de Assaí', 0, 0, WORLD_MW - 1, WORLD_MH - 1, {});

  // =================== Moradores: cada um no seu lugar real ===================
  WORLD_SPOTS.praca = near(px - 1, hy0 + 2, is(T.PLAZA, T.MEADOW, T.SIDEWALK));   // sul da igreja, entre a fonte e o quadro
  WORLD_SPOTS.entrada = near(P.entrada[0] + 1, P.entrada[1] + 1, sidewalk);
  WORLD_SPOTS.ikeda = near(ix - 1, iy + 2, is(T.MEADOW, T.PATH));
  WORLD_SPOTS.memorial = near(mx, my + 3, is(T.PLAZA));
  // na calçada em frente à entrada (procurar jardim/trilha caía no quintal dos fundos, fora da zona)
  WORLD_SPOTS.shoshinji = spotOf('shoshinji');
  WORLD_SPOTS.kato = near(kx, kby1 + 2);
  const avMid = WORLD_AV_ROWS.length ? WORLD_AV_ROWS[Math.floor(WORLD_AV_ROWS.length * 0.45)] : [py, px, px];
  WORLD_SPOTS.algodao = F.algodao ? near(F.algodao.at[0] - 2, F.algodao.at[1] + 2) : near(px, py);
  WORLD_SPOTS.avenida = near(avMid[2] + 2, avMid[0], sidewalk);
  // Rua Manoel Ribas: sem ponto próprio, a viagem caía no centro da faixa; vai para um trecho só dela
  if (WORLD_IPES.length) { const ys = WORLD_IPES.map((p) => p[1]).sort((a, b) => a - b), ip = WORLD_IPES.find((p) => p[1] === ys[Math.floor(ys.length * 0.3)]); const x0 = Math.min(...WORLD_IPES.map((p) => p[0])), x1 = Math.max(...WORLD_IPES.map((p) => p[0]));
    // tile com os 4 vizinhos livres dentro da faixa dos ipês (a calçada tem 1 tile e os ipês ocupam a borda)
    const open = (x, y) => !WT_SOLID.has(m.get(x, y)) && m.isFree(x, y);
    for (let d = 0; d < 20 && !WORLD_SPOTS.ipes; d++) for (const y of [ip[1] + d, ip[1] - d]) for (let x = x0; x <= x1; x++) if (!WORLD_SPOTS.ipes && open(x, y) && open(x - 1, y) && open(x + 1, y) && open(x, y - 1) && open(x, y + 1)) WORLD_SPOTS.ipes = [x, y];
  }
  WORLD_SPOTS.parque = near(ix, iy + 1, is(T.MEADOW, T.PATH));
  WORLD_SPOTS.nitirem = spotOf('nitirem');
  if (F.cafe) WORLD_SPOTS.cafe = near(F.cafe.at[0], F.cafe.at[1]);
  WORLD_SPOTS.kiyokoTemple = near(SS.door[0] - 1, SS.door[1] + 1, sidewalk);
  const where = {
    tuti: near(px - 2, hy0 + 2, is(T.PLAZA, T.MEADOW, T.SIDEWALK)),
    severino: near(px, hy0 + 1, is(T.PLAZA, T.MEADOW)),            // sanfoneiro no meio da praça
    cida: near(pxb - 1, hy0 + 4, is(T.PLAZA, T.MEADOW)),           // protetora dos animais, na praça
    kiyoko: near(px - 1, hy0 + 5, is(T.PLAZA, T.MEADOW)),          // na praça; depois da travessia mora no templo
    kenji: near(mx + 2, my + 2, is(T.PLAZA)),                       // guia do Memorial
    mari: near(ix + 1, iy + 2, is(T.MEADOW, T.PATH)),               // fotógrafa no Parque Ikeda
    davi: near(SL.valedosol.door[0] - 2, SL.valedosol.door[1], is(T.PLAZA)),   // estudante no pátio do CEEP
    yumi: WORLD_SPOTS.avenida,                                      // floricultura na Av. Rio de Janeiro
    tonho: WORLD_SPOTS.algodao,                                     // agricultor na lavoura de algodão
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
  { id: 'tuti', name: 'Tuti, Prefeito de Assaí', x: 0, y: 0, wander: 2, hours: [6, 24] },
  ...Object.entries(NPC_CAST).map(([id, c]) => ({ id, name: c.name, x: 0, y: 0, wander: c.wander, hours: c.hours })),
];

// Lixo do lago do Parque Ikeda (missão "Lago limpo")
const WORLD_TRASH = []; // preenchido em buildAssaiMap: margem real do lago do Parque Ikeda

// Capítulos do Modo História (painéis do Memorial). Fatos da Proposta de Mundo Aberto.
const WORLD_CHAPTERS = [
  ['1. O começo da ocupação (1932)', 'A ocupação da região começou em 1932, com homens de origem japonesa vindos de Jataí, hoje Jataizinho.'],
  ['2. O sol nascente (1932)', 'O nome Assaí vem de "Asahi", que quer dizer sol nascente em japonês. As ruas foram marcadas no morro e as terras planas ficaram para a lavoura.'],
  ['3. Terra roxa e algodão (1934)', 'Em 1934, Heiju Akagui bateu o recorde de 360 arrobas de algodão por alqueire na terra roxa de Assaí.'],
  ['4. O templo da comunidade (1948)', 'O Templo Budista Shoshinji foi inaugurado em 13 de outubro de 1948, construído todo em madeira com a ajuda dos fiéis. É o templo budista em atividade mais antigo do Paraná.'],
  ['5. Café e algodão (1950–1960)', 'O café teve grande importância e, nos anos 1960, Assaí ficou conhecida como Capital do Algodão.'],
  ['6. A Geada Negra (1975)', 'Na noite de 18 de julho de 1975 a Geada Negra destruiu os cafezais. A cidade se reinventou com soja, milho e trigo mecanizados, e mais tarde com uva Itália e horticultura.'],
  ['7. O primeiro Tanabata (1978)', 'Em 1978 Assaí fez a primeira Festa do Tanabata do Brasil: os pedidos são escritos em tiras de papel e pendurados no bambu.'],
  ['8. O Memorial (2018)', 'O Memorial da Imigração Japonesa foi construído em 2018, nos 110 anos da imigração japonesa no Brasil. Tem 25 metros e foi inspirado no castelo de Himeji, no Japão.'],
  ['9. Vale do Sol (hoje)', 'Assaí entrou para a lista das comunidades mais inteligentes do mundo e virou referência com a Agência de Inovação Vale do Sol.'],
];

// Placas de informação (o que aparece ao ler cada placa)
const WORLD_PLAQUES = {
  pl_memorial: ['MEMORIAL DA IMIGRAÇÃO JAPONESA', 'Construído em 2018, no ponto mais alto da cidade. Tem quatro pavimentos e foi inspirado no castelo de Himeji, no Japão.', 'O Memorial guarda objetos e painéis sobre a história da imigração japonesa em Assaí.'],
  pl_matriz: ['IGREJA MATRIZ SÃO JOSÉ', 'O coração da cidade, na praça arborizada. Repare nos vitrais bem cuidados!', 'Aberta todos os dias, das 7h às 19h. Tem as festividades do padroeiro São José.'],
  pl_shoshinji: ['TEMPLO BUDISTA SHOSHINJI', 'Inaugurado em 13 de outubro de 1948, todo em madeira, construído com a ajuda dos fiéis.', 'É o templo budista em atividade mais antigo do Paraná. Visitas aos sábados e domingos, das 9h às 16h, com agendamento.'],
  pl_ikeda: ['PARQUE IKEDA (ZERINHO)', 'Lago com torii vermelho, passarela baixa de concreto sobre pilares e fonte. A pista contorna a água; ao norte ficam áreas de esporte e lazer.', ''],
  pl_bemvindo: ['BEM-VINDO A ASSAÍ!', 'A ocupação da região começou em 1932. O município foi instalado em 1º de janeiro de 1944.', 'Censo 2022: 13.797 habitantes.'],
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
  // PROVISÓRIO – marcos novos do mapa reduzido (ids pedidos em docs/narrativa/roteiro-ciclo4.md); texto definitivo é do narrative-designer
  pl_prefeitura: ['PREFEITURA MUNICIPAL', 'Sede do governo municipal de Assaí.', ''],
  pl_colegio_barao: ['COLÉGIO ESTADUAL BARÃO DO RIO BRANCO', 'Escola estadual no centro de Assaí.', ''],
  pl_colegio_carrao: ['COLÉGIO CÍVICO-MILITAR CONSELHEIRO CARRÃO', 'Escola estadual ao norte do centro de Assaí.', ''],
  pl_centro_eventos: ['CENTRO DE EVENTOS', 'Espaço municipal para festas e apresentações.', ''],
  pl_centro_idosos: ['CENTRO DE CONVIVÊNCIA DO IDOSO', 'Espaço municipal de encontro e cuidado com a pessoa idosa.', ''],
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
