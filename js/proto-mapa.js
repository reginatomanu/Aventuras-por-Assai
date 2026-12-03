'use strict';
// PROTOTIPO MEDIDO (Ciclo 4, tarefa 1) - NAO FAZ PARTE DO JOGO (so proto-mapa.html carrega este arquivo).
// Reproduz o caminho quente de World (chunks de 32x32 tiles, laco de objetos, ordenacao por y, colisao por grade)
// com a ARTE REAL (drawWorldTile, WORLD_KINDS.house, drawWorldChar) para medir:
//   (1) escala 4 m x 6 m com ~4.600 construcoes reais (assets/src/buildings.json);
//   (2) relevo em 3 niveis: 1 = sombreamento, 2 = degraus CLIFF/STAIRS sem deslocar, 3 = altura na tela (6 px/nivel).
// Tudo e experimento: o jogo atual (world.js) nao foi alterado.

const PROTO = (() => {
  const W = 384, H = 216, CH = 32, CHP = CH * TILE;
  let LVPX = 6;   // px por unidade de altura: 6 no modo 'degraus' (nivel); 1 no modo 'suave' (altura em px, sem rampas especiais)
  const MW = WORLD_MW, MH = WORLD_MH, M = WORLD_SCALE_M;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  ctx.scale(4, 4);
  ctx.imageSmoothingEnabled = false;
  const T = WT;

  // ------------------------------------------------------------------ mapa e geometria
  function decode() {
    const bin = atob(WORLD_MAP_RLE), m = new Uint8Array(MW * MH);
    let p = 0;
    for (let i = 0; i < bin.length; i += 2) { m.fill(bin.charCodeAt(i + 1), p, p + bin.charCodeAt(i)); p += bin.charCodeAt(i); }
    return m;
  }
  function axis(a0, c0, c1, a1, mc, mr) {   // mesma conversao metros -> tiles de tools/build_world_map.py (Axis)
    const k = [a0, c0, c1, a1], s = [mr, mc, mr], t = [0];
    for (let i = 0; i < 3; i++) t.push(t[i] + (k[i + 1] - k[i]) / s[i]);
    return (m) => { for (let i = 0; i < 3; i++) if (m <= k[i + 1] || i === 2) return t[i] + (m - k[i]) / s[i]; };
  }
  const fu = axis(-1500, -700, 700, 2900, M, 13), fv = axis(-2150, -1100, 900, 1750, M, 13);
  const inMiolo = (u, v) => u >= -700 && u <= 700 && v >= -1100 && v <= 900;
  const FREE_LOT = new Set([T.GRASS, T.MEADOW, T.GARDEN, T.HILL, T.PLAZA]);

  // ------------------------------------------------------------------ cenario
  const S = { map: null, reserved: null, objects: [], npcs: [], solid: null, chunks: new Map(), relief: null, night: false, stats: {} };
  const mget = (x, y) => (x >= 0 && y >= 0 && x < MW && y < MH ? S.map[y * MW + x] : T.FOREST);
  const ms = (f) => Math.round(f * 100) / 100;
  let seedv = 20321932;
  const rnd = () => { seedv = (Math.imul(seedv, 1103515245) + 12345) & 0x7fffffff; return seedv / 0x7fffffff; };

  function mkObj(k, tx, ty, props) {
    const kind = WORLD_KINDS[k];
    const o = { k, tx, ty, x: tx * TILE + 8, y: (ty + 1) * TILE, ...props };
    if (kind.init) kind.init(o);
    o.kind = kind;
    o.bx = kind.box ? kind.box(o) : null;
    return o;
  }
  function reserve(x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < MW && y < MH) S.reserved[y * MW + x] = 1; }
  const BAD_LOT = new Set([T.ROAD, T.CROSS_H, T.CROSS_V, T.WATER, T.RIVER, T.FOREST, T.CLIFF, T.STAIRS]);
  let lotMode = { loose: false, overlap: false };   // loose: aceita calcada/terra/lavoura; overlap: ignora sobreposicao (pior caso de desenho)
  function footFree(x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2) return 0;
      if (!lotMode.overlap && S.reserved[y * MW + x]) return 2;
      const t = mget(x, y);
      if (lotMode.loose ? BAD_LOT.has(t) : !FREE_LOT.has(t)) return 1;
    }
    return 3;
  }

  // 'cur': simulacao do jogo atual (houseBlocks por sorteio sobre WORLD_BLOCKS, mapa 6 m)
  function placeCurrent() {
    const st = { houses: 0 };
    for (const [x0, y0, x1, y1] of WORLD_BLOCKS) {
      for (let base = y1; base - 4 >= y0; base--) {
        let x = x0 + 1;
        while (x <= x1 - 4) {
          const w = Math.min(x1 - x, 5 + Math.floor(rnd() * 3));
          if (w < 4) break;
          if (footFree(x, base - 4, x + w - 1, base) !== 3) { x++; continue; }
          S.objects.push(mkObj('house', x, base, { w, d: 4, seed: Math.floor(rnd() * 100000), garage: w >= 6 && rnd() > 0.6 }));
          reserve(x, base - 5, x + w - 1, base); st.houses++;
          x += w + 1;
          if (x <= x1 - 1 && rnd() > 0.5 && footFree(x, base, x, base) === 3) { S.objects.push(mkObj('tree', x, base, { type: 'green' })); reserve(x - 1, base - 2, x + 1, base); x += 2; }
        }
      }
    }
    return st;
  }

  // 'real': pegadas reais (metros, sistema girado) convertidas para tiles
  function placeReal(B, o = {}) {
    const minT = o.minT || 2;
    lotMode = { loose: !!o.loose, overlap: !!o.overlap };
    const st = { total: B.length, placed: 0, shifted: 0, dropTerrain: 0, dropOverlap: 0, miolo: 0, placedMiolo: 0, small: 0, mid: 0, big: 0 };
    const order = B.map((b, i) => i).sort((a, b) => B[b][5] - B[a][5]);   // grandes primeiro (menos descartes entre as grandes)
    for (const i of order) {
      const [u, v, w, h, , area] = B[i];
      const mi = inMiolo(u, v);
      if (mi) st.miolo++;
      const wt = Math.max(minT, Math.round(w / M)), ht = Math.max(minT, Math.round(h / M));
      const cx = fu(u), cy = fv(v);
      const x0 = Math.round(cx - wt / 2), y1 = Math.round(cy + ht / 2) - 1;
      let done = false, tried1 = 0, tried2 = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const fx = x0 + dx, fy1 = y1 + dy;
        const r = footFree(fx, fy1 - ht + 1, fx + wt - 1, fy1);
        if (r === 3) {
          const kind = area < 40 ? 'shed' : 'house';
          S.objects.push(mkObj(kind === 'shed' ? 'house' : 'house', fx, fy1, { w: wt, d: ht, seed: (i * 2654435761) >>> 8, garage: false, small: area < 40 }));
          reserve(fx, fy1 - ht + 1, fx + wt - 1, fy1);
          st.placed++; if (mi) st.placedMiolo++; if (dx || dy) st.shifted++;
          if (area < 40) st.small++; else if (area < 400) st.mid++; else st.big++;
          done = true; break;
        }
        if (r === 1) tried1++; else tried2++;
      }
      if (!done) { if (tried1 >= tried2) st.dropTerrain++; else st.dropOverlap++; }
    }
    // arvores nos quintais (~1 para cada 2 casas) e postes do mapa
    const houses = S.objects.filter((q) => q.k === 'house');
    let trees = 0;
    for (const hse of houses) {
      if (rnd() > 0.5) continue;
      const tx = hse.tx + (rnd() > 0.5 ? hse.w : -1), ty = hse.ty;
      if (footFree(tx, ty, tx, ty) === 3 && footFree(tx - 1, ty - 2, tx + 1, ty - 1) !== 0) { S.objects.push(mkObj('tree', tx, ty, { type: 'green' })); reserve(tx, ty, tx, ty); trees++; }
    }
    st.trees = trees;
    return st;
  }
  function placeLamps() {
    let n = 0;
    for (const [x, y] of WORLD_LAMPS) { if (!S.reserved[y * MW + x]) { S.objects.push(mkObj('lamp', x, y, {})); n++; } }
    return n;
  }

  // grade espacial de colisao (identica a World.buildSolidGrid)
  const GRID_CELL = 8 * TILE;
  function buildSolidGrid() {
    const gw = Math.ceil(MW * TILE / GRID_CELL), gh = Math.ceil(MH * TILE / GRID_CELL), cells = new Array(gw * gh);
    for (let i = 0; i < cells.length; i++) cells[i] = [];
    for (const o of S.objects) {
      const b = o.bx; if (!b) continue;
      const cx0 = Math.max(0, Math.floor(b[0] / GRID_CELL)), cx1 = Math.min(gw - 1, Math.floor((b[0] + b[2]) / GRID_CELL));
      const cy0 = Math.max(0, Math.floor(b[1] / GRID_CELL)), cy1 = Math.min(gh - 1, Math.floor((b[1] + b[3]) / GRID_CELL));
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) cells[cy * gw + cx].push(b);
    }
    S.solid = { gw, gh, cells };
  }
  function blockedStatic(bx, by, bw, bh) {
    const tx0 = Math.floor(bx / TILE), tx1 = Math.floor((bx + bw - 0.01) / TILE), ty0 = Math.floor(by / TILE), ty1 = Math.floor((by + bh - 0.01) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (WT_SOLID.has(mget(tx, ty))) return true;
    if (bx < 0 || by < 0 || bx + bw > MW * TILE || by + bh > MH * TILE) return true;
    const { gw, gh, cells } = S.solid;
    const cx0 = Math.max(0, Math.floor(bx / GRID_CELL)), cx1 = Math.min(gw - 1, Math.floor((bx + bw) / GRID_CELL));
    const cy0 = Math.max(0, Math.floor(by / GRID_CELL)), cy1 = Math.min(gh - 1, Math.floor((by + bh) / GRID_CELL));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const cell = cells[cy * gw + cx];
      for (let i = 0; i < cell.length; i++) { const b = cell[i]; if (bx < b[0] + b[2] && bx + bw > b[0] && by < b[1] + b[3] && by + bh > b[1]) return true; }
    }
    return false;
  }

  // ------------------------------------------------------------------ relevo
  // lvl: nivel (x6 px) do tile; rmp: 0 plano, 1 rampa N-S (lvl = borda norte, lvl2 = borda sul), 2 rampa L-O (lvl = oeste, lvl2 = leste)
  const PAVE = new Set([T.ROAD, T.CROSS_H, T.CROSS_V, T.SIDEWALK, T.PATH, T.PLAZA, T.STAIRS]);
  const ROADT = new Set([T.ROAD, T.CROSS_H, T.CROSS_V]);
  function genRelief(shape, mode) {
    if (shape.startsWith('dem') && !PROTO_HEIGHT.px) PROTO_HEIGHT.px = Uint8Array.from(atob(PROTO_HEIGHT.b64), (c) => c.charCodeAt(0));
    const smooth = shape.endsWith('_s'); shape = shape.replace('_s', '');
    LVPX = smooth ? 1 : 6;
    const n = MW * MH, F = {
      wave: (x, y) => 2.6 + 1.7 * Math.sin(x / 38 + 0.7) * Math.cos(y / 44) + 0.9 * Math.sin((x + y) / 27),     // ~1 nivel a cada 15-30 tiles
      dem: (x, y) => PROTO_HEIGHT.px[(y | 0) * MW + (x | 0)] / 6,   // altura REAL (height.npy), em niveis de 4 m (x6 px)
      steep: (x, y) => 3 + 2 * Math.sin(x / 14) * Math.cos(y / 17) + Math.sin((x - y) / 9),                      // morro bem mais ingreme
      steps: (x, y) => { const d = (x * 0.55 + y) / (MW * 0.55 + MH), tr = (a, b, c) => Math.max(0, Math.min(1, (d - a) / c)) * 2; return 0.4 + tr(0.37, 0, smooth ? 0.04 : 0.001) + tr(0.61, 0, smooth ? 0.04 : 0.001); },   // 3 patamares (no suave, 4% de rampa entre eles)
    }[shape];
    const lvl = new Uint8Array(n), lvl2 = new Uint8Array(n), rmp = new Uint8Array(n);
    let maxL = 0;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const L = Math.max(0, Math.min(255, Math.round(F(x + 0.5, y + 0.5) * (smooth ? 6 : 1))));
      lvl[y * MW + x] = L; if (L > maxL) maxL = L;
    }
    const flat = new Uint8Array(n);   // tiles de lote (planos); o resto, no modo suave, acompanha os vertices
    // lotes planos: cada casa fica num terraco do nivel do seu centro (a diferenca vira barranco/arrimo no fundo e nas laterais)
    for (const o of S.objects) {
      if (o.k !== 'house') continue;
      const cx = o.tx + (o.w >> 1), cy = o.ty - (o.d >> 1), L = lvl[cy * MW + cx];
      for (let y = o.ty - o.d; y <= o.ty + 1; y++) for (let x = o.tx - 1; x <= o.tx + o.w; x++) if (x >= 0 && y >= 0 && x < MW && y < MH && !PAVE.has(S.map[y * MW + x])) { lvl[y * MW + x] = L; flat[y * MW + x] = 1; }
    }
    // rampas nas ruas: onde duas pistas vizinhas diferem 1 nivel, o primeiro tile vira rampa (1 nivel por tile)
    const map3 = S.map.slice();
    let ramps = 0, bad = 0;
    if (!smooth) for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x;
      if (!PAVE.has(S.map[i]) || rmp[i]) continue;
      const e = i + 1, s = i + MW;
      if (PAVE.has(S.map[e]) && !rmp[e] && Math.abs(lvl[e] - lvl[i]) === 1) {
        rmp[i] = 2; lvl2[i] = lvl[e]; ramps++; if (!ROADT.has(S.map[i])) map3[i] = T.STAIRS;
      } else if (PAVE.has(S.map[s]) && !rmp[s] && Math.abs(lvl[s] - lvl[i]) === 1) {
        rmp[i] = 1; lvl2[i] = lvl[s]; ramps++; if (!ROADT.has(S.map[i])) map3[i] = T.STAIRS;
      }
    }
    // sobrou degrau entre pistas vizinhas (cruzamentos diagonais, desnivel > 1)? conta (viram arrimo: bloqueiam)
    const hN = (i, side) => {   // altura (px) de uma borda do tile i: 0 N, 1 S, 2 O, 3 L
      const r = rmp[i], a = lvl[i] * LVPX, b = lvl2[i] * LVPX;
      if (r === 1) return side === 0 ? a : side === 1 ? b : a + (b - a) / 2;
      if (r === 2) return side === 2 ? a : side === 3 ? b : a + (b - a) / 2;
      return a;
    };
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x;
      if (!PAVE.has(S.map[i])) continue;
      if (PAVE.has(S.map[i + 1]) && Math.abs(hN(i, 3) - hN(i + 1, 2)) > 3) bad++;
      if (PAVE.has(S.map[i + MW]) && Math.abs(hN(i, 1) - hN(i + MW, 0)) > 3) bad++;
    }
    // sombreamento: alturas suavizadas (caixa 9x9) -> inclinacao -> luz de noroeste
    const UN = LVPX, hs = new Float32Array(n), tmp = new Float32Array(n), R = 4;
    for (let y = 0; y < MH; y++) { let acc = 0; for (let x = -R; x <= R; x++) acc += lvl[y * MW + Math.max(0, Math.min(MW - 1, x))]; for (let x = 0; x < MW; x++) { tmp[y * MW + x] = acc / (2 * R + 1); acc += lvl[y * MW + Math.min(MW - 1, x + R + 1)] - lvl[y * MW + Math.max(0, x - R)]; } }
    for (let x = 0; x < MW; x++) { let acc = 0; for (let y = -R; y <= R; y++) acc += tmp[Math.max(0, Math.min(MH - 1, y)) * MW + x]; for (let y = 0; y < MH; y++) { hs[y * MW + x] = acc / (2 * R + 1); acc += tmp[Math.min(MH - 1, y + R + 1) * MW + x] - tmp[Math.max(0, y - R) * MW + x]; } }
    const shade = new Uint8Array(n);
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x, gx = (hs[i + 1] - hs[i - 1]) / 2, gy = (hs[i + MW] - hs[i - MW]) / 2;
      const lam = (-0.5 * gx - 0.5 * gy) * 5 * (UN === 1 ? 1 / 6 : 1);   // gradiente em niveis           // encosta virada para a luz (NO) clareia, a oposta escurece
      const hh = (hs[i] - maxL / 2) / Math.max(1, maxL) * 0.9, gxx = gx;   // topo mais claro/quente, vale mais frio/escuro
      shade[i] = Math.max(0, Math.min(16, Math.round(8 + (lam + hh) * 8)));
    }
    // modo suave: altura nos VERTICES (media dos 4 tiles em volta) -> superficie continua, sem degrau entre tiles vizinhos
    let vert = null;
    if (smooth) {
      vert = new Int16Array((MW + 1) * (MH + 1));
      for (let y = 0; y <= MH; y++) for (let x = 0; x <= MW; x++) {
        const a = lvl[Math.max(0, y - 1) * MW + Math.max(0, x - 1)], b = lvl[Math.max(0, y - 1) * MW + Math.min(MW - 1, x)], c = lvl[Math.min(MH - 1, y) * MW + Math.max(0, x - 1)], d = lvl[Math.min(MH - 1, y) * MW + Math.min(MW - 1, x)];
        vert[y * (MW + 1) + x] = (a + b + c + d + 2) >> 2;
      }
    }
    // quantos tiles do miolo mudam de nivel (vizinho de 4 vizinhos com outro nivel de 4 m) e onde as ruas ficam mais ingremes
    let core = 0, chg = 0, roadT = 0, roadSteep = 0, steepSample = [];
    const q = (i) => (smooth ? Math.round(lvl[i] / 6) : lvl[i]);
    for (let y = 2; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) {
      const i = y * MW + x, t = S.map[i];
      if (!(x >= WORLD_CITY[0] && x <= WORLD_CITY[2] && y >= WORLD_CITY[1] && y <= WORLD_CITY[3])) continue;
      core++;
      if (q(i) !== q(i + 1) || q(i) !== q(i - 1) || q(i) !== q(i + MW) || q(i) !== q(i - MW)) chg++;
      if (t === T.ROAD || t === T.CROSS_H || t === T.CROSS_V) {
        roadT++;
        const sl = Math.max(Math.abs(lvl[i + 1] - lvl[i - 1]), Math.abs(lvl[i + MW] - lvl[i - MW])) * LVPX / 2 / 1.5 / M;   // m de subida por m andado
        if (sl > 0.2) { roadSteep++; if (steepSample.length < 400 && (x * 7 + y * 13) % 23 === 0) steepSample.push([x, y, Math.round(sl * 100)]); }
      }
    }
    const demStats = { cityTiles: core, tilesNivelMuda: chg, pct: Math.round(1000 * chg / core) / 10, roadTiles: roadT, roadOver20pct: roadSteep, steepSample: steepSample.slice(0, 12) };
    S.relief = { mode, shape, smooth, vert, flat, demStats, lvl, lvl2, rmp, shade, maxL: smooth ? maxL / 6 : maxL, maxH: maxL * LVPX, map3, ridge: null, stats: { ramps, badPave: bad, demStats } };
    if (mode === 3) { S.map = map3; }
    if (mode === 2) makeTier2();
    if (mode === 3) buildRidge();
    return S.relief.stats;
  }
  function makeTier2() {   // degraus como barranco (CLIFF) no lado alto, escada (STAIRS) em calcadas/caminhos; asfalto atravessa
    const R = S.relief, lvl = R.lvl, m = S.map.slice();
    let cliffs = 0, stairs = 0;
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x, t = S.map[i];
      if (WT_SOLID.has(t) || S.reserved[i]) continue;
      let lower = false, lowerPave = false;
      for (const j of [i - 1, i + 1, i - MW, i + MW]) if (lvl[j] < lvl[i]) { lower = true; if (PAVE.has(S.map[j])) lowerPave = true; }
      if (!lower) continue;
      if (ROADT.has(t)) continue;
      if (PAVE.has(t)) { if (lowerPave) { m[i] = T.STAIRS; stairs++; } continue; }
      if (t === T.WATER || t === T.RIVER || t === T.SAND) continue;
      m[i] = T.CLIFF; cliffs++;
    }
    R.stats.cliffs = cliffs; R.stats.stairs = stairs;
    S.map = m;
  }
  const C4 = new Int16Array(4), D4 = new Int16Array(4);
  function corners(i, o) {   // alturas (px) dos cantos NO, NE, SO, SE
    const R = S.relief;
    if (R.vert && !R.flat[i]) {   // superficie continua: alturas dos 4 vertices do tile
      const w = MW + 1, x = i % MW, y = (i / MW) | 0, v = R.vert;
      o[0] = v[y * w + x]; o[1] = v[y * w + x + 1]; o[2] = v[(y + 1) * w + x]; o[3] = v[(y + 1) * w + x + 1];
      return;
    }
    const r = R.rmp[i], a = R.lvl[i] * LVPX, b = R.lvl2[i] * LVPX;
    if (r === 1) { o[0] = o[1] = a; o[2] = o[3] = b; } else if (r === 2) { o[0] = o[2] = a; o[1] = o[3] = b; } else o[0] = o[1] = o[2] = o[3] = a;
  }
  function elevAt(x, y) {   // altura (px) do chao no ponto (x,y) do mundo
    const R = S.relief;
    if (!R || R.mode !== 3) return 0;
    const tx = x >> 4, ty = y >> 4;
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return 0;
    const i = ty * MW + tx;
    if (!R.rmp[i] && !R.vert) return R.lvl[i] * LVPX;
    corners(i, C4);
    const fx = (x - tx * 16) / 16, fy = (y - ty * 16) / 16, top = C4[0] + (C4[1] - C4[0]) * fx, bot = C4[2] + (C4[3] - C4[2]) * fx;
    return top + (bot - top) * fy;
  }
  // tile que cobre o vizinho do norte (borda norte acima da borda sul do tile de cima) -> "faixa de oclusao" na ordenacao
  function buildRidge() {
    const R = S.relief, rd = new Int16Array(MW * MH), fc = new Int16Array(MW * MH);
    let nr = 0;
    for (let y = 1; y < MH - 1; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      corners(i, C4); corners(i - MW, D4);
      const occ = Math.max(C4[0] - D4[2], C4[1] - D4[3]);
      corners(i + MW, D4);
      const face = Math.max(C4[2] - D4[0], C4[3] - D4[1], 0);
      fc[i] = face;
      if (occ > 1) { rd[i] = occ; nr++; }
    }
    R.ridge = rd; R.face = fc; R.stats.ridgeTiles = nr;
  }

  // ------------------------------------------------------------------ chunks
  const MAX_CHUNKS = 48;
  const SHADE = []; for (let k = 0; k <= 16; k++) SHADE.push(k < 8 ? `rgba(18,40,90,${((8 - k) * 0.028).toFixed(3)})` : k > 8 ? `rgba(255,236,170,${((k - 8) * 0.028).toFixed(3)})` : null);
  const tmpTile = document.createElement('canvas'); tmpTile.width = tmpTile.height = 16;
  const tmpG = tmpTile.getContext('2d');
  function drawFace(g, px, py, fL, fR, wall) {
    const base = wall ? '#a39d96' : '#7a4a2a', hi = wall ? '#c2bcb4' : '#9a6038', lo = wall ? '#6f6a64' : '#4a2c18', lip = wall ? '#d6d3cd' : '#4f9a42';
    if (fL === fR) {
      const h = fL;
      wr(g, base, px, py, 16, h);
      for (let r = 0; r < h; r += 4) { wr(g, hi, px + ((r >> 2) % 2 ? 0 : 5), py + r, 9, 2); wr(g, lo, px, py + r + 3, 16, 1); }
      wr(g, lip, px, py, 16, 2);
      wr(g, lo, px, py + h - 2, 16, 2);
    } else {
      for (let x = 0; x < 16; x++) {
        const h = Math.round(fL + (fR - fL) * (x + 0.5) / 16);
        if (h <= 0) continue;
        wr(g, base, px + x, py + (fL - h > 0 ? 0 : 0), 1, h);
        wr(g, lip, px + x, py, 1, 1); wr(g, lo, px + x, py + h - 1, 1, 1);
      }
    }
  }
  // Sombreamento SUAVE (tiers 1 e 2): 1 pixel por tile num canvas minusculo, ampliado 16x com interpolacao.
  // Evita o aspecto de "quadradinhos" de um tom por tile e custa uma passada de drawImage por chunk.
  const shC = document.createElement('canvas'); shC.width = shC.height = CH + 2;
  const shG = shC.getContext('2d'), shD = shG.createImageData(CH + 2, CH + 2);
  function shadeOverlay(g, tx0, ty0, R) {
    const d = shD.data;
    for (let y = 0; y < CH + 2; y++) for (let x = 0; x < CH + 2; x++) {
      const tx = tx0 - 1 + x, ty = ty0 - 1 + y, k = (y * (CH + 2) + x) * 4;
      const sv = tx >= 0 && ty >= 0 && tx < MW && ty < MH ? R.shade[ty * MW + tx] : 8;
      if (sv < 8) { d[k] = 18; d[k + 1] = 40; d[k + 2] = 90; d[k + 3] = (8 - sv) * 9; }
      else if (sv > 8) { d[k] = 255; d[k + 1] = 236; d[k + 2] = 170; d[k + 3] = (sv - 8) * 9; }
      else { d[k] = d[k + 1] = d[k + 2] = d[k + 3] = 0; }
    }
    shG.putImageData(shD, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(shC, -16, -16, (CH + 2) * 16, (CH + 2) * 16);
    g.imageSmoothingEnabled = false;
  }
  function bakeTile(g, tx, ty, ox, oy, R) {
    const i = ty * MW + tx, get = mget;
    if (!R || R.mode !== 3) {
      const px = tx * 16 - ox, py = ty * 16 - oy;
      drawWorldTile(g, get, tx, ty, px, py);
      return;
    }
    corners(i, C4);
    const nw = C4[0], ne = C4[1], sw = C4[2], se = C4[3];
    const top = ty * 16 - nw - oy, px = tx * 16 - ox;
    if (top >= CHP + 40 || ty * 16 + 16 - Math.min(sw, se) + R.face[i] - oy < 0) return;
    const sh = SHADE[R.shade[i]];
    if (nw === sw && ne === se && nw === ne) {
      drawWorldTile(g, get, tx, ty, px, top);
      if (sh) { g.fillStyle = sh; g.fillRect(px, top, 16, 16); }
    } else if (nw === ne && sw === se) {   // inclinado so de norte a sul: 1 drawImage esticado
      tmpG.clearRect(0, 0, 16, 16); drawWorldTile(tmpG, get, tx, ty, 0, 0);
      g.drawImage(tmpTile, 0, 0, 16, 16, px, top, 16, 16 + nw - sw);
    } else {   // geral: cada coluna de 1 px com a sua altura de topo e de base (cisalhamento + esticamento)
      tmpG.clearRect(0, 0, 16, 16); drawWorldTile(tmpG, get, tx, ty, 0, 0);
      for (let x = 0; x < 16; x += 4) {   // faixas de 4 px (o erro de altura numa faixa e <= 0,25 px): 4x menos chamadas que coluna a coluna
        const f = (x + 2) / 16, ht = Math.round(nw + (ne - nw) * f), hb = Math.round(sw + (se - sw) * f);
        g.drawImage(tmpTile, x, 0, 4, 16, px + x, ty * 16 - ht - oy, 4, 16 + ht - hb);
      }
    }
    // face sul (barranco ou muro de arrimo) ate o topo do vizinho do sul
    const face = R.face[i];
    if (face > 1) {
      const nS = (ty + 1) * MW + tx; corners(nS, D4);
      const fL = sw - D4[0], fR = se - D4[1];
      drawFace(g, px, ty * 16 + 16 - Math.max(sw, 0) - oy + (fL < fR ? 0 : 0), Math.max(0, fL), Math.max(0, fR), PAVE.has(S.map[i]) || PAVE.has(S.map[nS]));
    }
  }
  function getChunk(cx, cy) {
    const key = cx + ',' + cy;
    let c = S.chunks.get(key);
    if (c) { S.chunks.delete(key); S.chunks.set(key, c); return c; }
    const t0 = performance.now();
    c = document.createElement('canvas'); c.width = CHP; c.height = CHP;
    const g = c.getContext('2d'), R = S.relief;
    const tx0 = cx * CH, ty0 = cy * CH, ox = tx0 * 16, oy = cy * CHP;
    if (R && R.mode === 3) {
      // sobra no topo = maior altura LOCAL (no relevo real o miolo tem ~150 px de amplitude; usar a global assaria 20 fileiras a mais)
      let hmax = 0;
      for (let ty = Math.max(0, ty0); ty < Math.min(MH, ty0 + CH + Math.ceil(R.maxH / 16)); ty += 2) for (let tx = tx0; tx < Math.min(MW, tx0 + CH); tx += 2) { const v = R.lvl[ty * MW + tx] * LVPX; if (v > hmax) hmax = v; }
      hmax += 12;
      const rowA = Math.max(0, Math.floor(oy / 16) - 1), rowB = Math.min(MH - 1, Math.floor((oy + CHP + hmax) / 16) + 1);
      for (let ty = rowA; ty <= rowB; ty++) for (let tx = tx0; tx < tx0 + CH; tx++) if (tx < MW) bakeTile(g, tx, ty, ox, oy, R);
      for (let ty = rowA; ty <= rowB; ty++) for (let tx = tx0 - 1; tx <= tx0 + CH; tx++) {
        if (mget(tx, ty) !== T.FOREST) continue;
        corners(ty * MW + tx, C4);
        drawForestCanopy(g, mget, tx, ty, (tx - tx0) * 16, ty * 16 - C4[0] - oy);
      }
    } else {
      for (let ty = ty0; ty < ty0 + CH; ty++) for (let tx = tx0; tx < tx0 + CH; tx++) {
        if (tx >= MW || ty >= MH) { wr(g, '#173f22', (tx - tx0) * 16, (ty - ty0) * 16, 16, 16); continue; }
        bakeTile(g, tx, ty, ox, oy, R);
      }
      if (R) shadeOverlay(g, tx0, ty0, R);
      for (let ty = ty0 - 1; ty <= ty0 + CH; ty++) for (let tx = tx0 - 1; tx <= tx0 + CH; tx++) if (mget(tx, ty) === T.FOREST) drawForestCanopy(g, mget, tx, ty, (tx - tx0) * 16, (ty - ty0) * 16);
    }
    if (S.flushChunks) g.getImageData(0, 0, 1, 1);   // o canvas 2D adia a rasterizacao: sem isso o tempo do chunk some da medida
    const dt = performance.now() - t0;
    S.stats.chunkMs.push(dt);
    S.chunks.set(key, c);
    while (S.chunks.size > MAX_CHUNKS) { const k = S.chunks.keys().next().value, old = S.chunks.get(k); S.chunks.delete(k); old.width = old.height = 0; }
    return c;
  }

  // ------------------------------------------------------------------ quadro (copia de World.draw, mais relevo)
  const vis = [], flat = [], strips = [], stripPool = [];
  const depthKey = (v) => v.key;
  const depthCmp = (a, b) => a.key - b.key;
  const nightEnv = { night: false, frame: 0 };
  let lightCanvas = null, lightCtx = null;
  function blit(sx, sy, w, h) {   // copia um retangulo do mundo "deslocado" a partir dos chunks (faixas de oclusao)
    for (let j = Math.floor(sy / CHP); j <= Math.floor((sy + h - 1) / CHP); j++) for (let i = Math.floor(sx / CHP); i <= Math.floor((sx + w - 1) / CHP); i++) {
      if (i < 0) continue;
      const x0 = Math.max(sx, i * CHP), y0 = Math.max(sy, j * CHP), x1 = Math.min(sx + w, (i + 1) * CHP), y1 = Math.min(sy + h, (j + 1) * CHP);
      if (x1 <= x0 || y1 <= y0) continue;
      ctx.drawImage(getChunk(i, j), x0 - i * CHP, y0 - j * CHP, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
  }
  function drawChar(e, id) {
    const el = elevAt(e.x, e.y);
    if (el) ctx.translate(0, -el);
    drawWorldChar(ctx, id, null, e.dir, e.lastH, e.moving, e.walkIdx, e.x, e.y, S.frame);
    if (el) ctx.translate(0, el);
  }
  function frame(cam, pl, opts) {
    const R = S.relief, r3 = R && R.mode === 3;
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    ctx.fillStyle = '#173f22'; ctx.fillRect(0, 0, W, H);
    for (let j = Math.floor(cy / CHP); j <= Math.floor((cy + H) / CHP); j++) for (let i = Math.floor(cx / CHP); i <= Math.floor((cx + W) / CHP); i++) {
      if (i < 0 || (j < 0 && !r3) || i * CH >= MW || j * CH >= MH) continue;
      ctx.drawImage(getChunk(i, j), i * CHP - cx, j * CHP - cy);
    }
    ctx.save(); ctx.translate(-cx, -cy);
    for (let ty = Math.floor(cy / TILE); ty <= Math.floor((cy + H) / TILE); ty++) for (let tx = Math.floor(cx / TILE); tx <= Math.floor((cx + W) / TILE); tx++) {
      if (!isWaterT(mget(tx, ty))) continue;
      const ph = Math.floor((S.frame + tx * 13 + ty * 7) / 24);
      if (hash2(tx, ty, ph) > 0.72) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(tx * TILE + Math.floor(hash2(tx, ph, 1) * 12), ty * TILE + 4 + Math.floor(hash2(ty, ph, 2) * 8), 3, 1); }
    }
    nightEnv.night = S.night; nightEnv.frame = S.frame;
    vis.length = 0; flat.length = 0; strips.length = 0;
    let culled = 0;
    const lo = cy - 10;   // em relevo o desenho so sobe: o corte de baixo ganha R.maxH (abaixo), o de cima continua o mesmo
    for (const o of S.objects) {
      if (o.x < cx - 140 || o.x > cx + W + 140 || o.y < lo || o.y > cy + H + 140 + (r3 ? R.maxH : 0)) continue;
      culled++;
      if (o.kind.flat) { flat.push(o); continue; }
      o.key = o.y - 1; vis.push(o);
    }
    for (const n of S.npcs) { n.key = n.y - 1; vis.push(n); }
    pl.key = pl.y - 1; vis.push(pl);
    if (r3) {   // faixas de oclusao: tiles que escondem o que esta ao norte (a ordenacao por y sozinha nao resolve)
      const ty0 = Math.max(1, Math.floor(cy / 16) - 1), ty1 = Math.min(MH - 2, Math.floor((cy + H + R.maxH) / 16) + 1);
      const tx0 = Math.max(0, Math.floor(cx / 16) - 1), tx1 = Math.min(MW - 1, Math.floor((cx + W) / 16) + 1);
      let sp = 0;
      for (let ty = ty0; ty <= ty1; ty++) {
        let run = null;
        for (let tx = tx0; tx <= tx1; tx++) {
          const i = ty * MW + tx;
          if (R.ridge[i] <= 0) { run = null; continue; }
          corners(i, C4);
          const h = 16 + C4[0] - C4[2] + R.face[i], sy = ty * 16 - C4[0];
          if (run && run.sy === sy && run.h === h) { run.w += 16; continue; }
          run = stripPool[sp] || (stripPool[sp] = { strip: true });
          sp++;
          run.sx = tx * 16; run.sy = sy; run.w = 16; run.h = h; run.key = ty * 16 - 0.5;
          vis.push(run); strips.push(run);
        }
      }
    }
    vis.sort(depthCmp);
    for (const o of flat) o.kind.draw(ctx, o, nightEnv);
    for (const v of vis) {
      if (v.strip) blit(v.sx, v.sy, v.w, v.h);
      else if (v === pl) drawChar(pl, 'male');
      else if (v.npc) drawChar(v, 'female');
      else {
        const el = r3 ? (v.el !== undefined ? v.el : (v.el = elevAt(v.x, v.y - 1))) : 0;
        if (el) ctx.translate(0, -el);
        v.kind.draw(ctx, v, nightEnv);
        if (el) ctx.translate(0, el);
      }
    }
    if (r3 && opts.ghost) {   // silhueta do jogador quando um morro o esconde
      const pe = elevAt(pl.x, pl.y), top = pl.y - pe - 30;
      for (const s of strips) if (s.key > pl.key && pl.x + 8 > s.sx && pl.x - 8 < s.sx + s.w && pl.y - pe > s.sy && top < s.sy + s.h) { ctx.globalAlpha = 0.45; drawChar(pl, 'male'); ctx.globalAlpha = 1; break; }
    }
    ctx.restore();
    if (S.night) {
      if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCanvas.width = W; lightCanvas.height = H; lightCtx = lightCanvas.getContext('2d'); }
      const g = lightCtx;
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(10,16,48,0.64)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-out';
      const lights = [];
      for (const o of S.objects) {
        if (!o.kind.lights || o.x < cx - 160 || o.x > cx + W + 160 || o.y < cy - 60 || o.y > cy + H + 160) continue;
        for (const l of o.kind.lights(o, nightEnv)) lights.push(l);
      }
      lights.push({ x: pl.x, y: pl.y - 12, r: 30, soft: true });
      for (const l of lights) {
        const x = l.x - cx, y = l.y - cy, gr = g.createRadialGradient(x, y, 0, x, y, l.r);
        gr.addColorStop(0, `rgba(0,0,0,${l.soft ? 0.5 : 0.95})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - l.r, y - l.r, l.r * 2, l.r * 2);
      }
      g.globalCompositeOperation = 'source-over'; ctx.drawImage(lightCanvas, 0, 0);
    }
    S.stats.visObjs = culled; S.stats.strips = strips.length;
  }

  // ------------------------------------------------------------------ jogador, NPCs, rota
  const PLAYER = { x: 0, y: 0, dir: 0, lastH: 1, moving: false, walkIdx: 0, walkT: 0 };
  const pbox = (x, y) => [x - 5, y - 5, 10, 5];
  function elevOK(x0, y0, x1, y1) {   // regra de passagem do relevo (so no modo 3): degrau > 3 px entre os pes = parede
    return Math.abs(elevAt(x1, y1) - elevAt(x0, y0)) <= 3.2;
  }
  function blocked(x, y, nx, ny) {
    const b = pbox(nx, ny);
    if (blockedStatic(b[0], b[1], b[2], b[3])) return true;
    const R = S.relief;
    if (R && R.mode === 3) {
      if (!elevOK(x, y, nx, ny)) return true;
      // cantos dos pes: impede "escorregar" por cima de um barranco pela quina
      if (!elevOK(x, y, nx - 5, ny) || !elevOK(x, y, nx + 5, ny)) return true;
    }
    return false;
  }
  function move(e, dx, dy) {
    let moved = false;
    if (dx && !blocked(e.x, e.y, e.x + dx, e.y)) { e.x += dx; moved = true; }
    else if (dx && !dy) for (const off of [2, -2, 4, -4]) if (!blocked(e.x, e.y, e.x + dx, e.y + off)) { e.y += Math.sign(off) * 1; moved = true; break; }
    if (dy && !blocked(e.x, e.y, e.x, e.y + dy)) { e.y += dy; moved = true; }
    else if (dy && !dx) for (const off of [2, -2, 4, -4]) if (!blocked(e.x, e.y, e.x + off, e.y + dy)) { e.x += Math.sign(off) * 1; moved = true; break; }
    return moved;
  }
  const walkableTile = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && !WT_SOLID.has(S.map[y * MW + x]) && !S.reserved[y * MW + x];
  function stepOK(a, b, ax, ay, bx, by) {   // aresta entre dois tiles vizinhos (para o BFS do relevo 3)
    const R = S.relief;
    if (!R || R.mode !== 3) return true;
    corners(a, C4); corners(b, D4);
    if (bx > ax) return Math.abs(C4[1] - D4[0]) <= 3 && Math.abs(C4[3] - D4[2]) <= 3;
    if (bx < ax) return Math.abs(C4[0] - D4[1]) <= 3 && Math.abs(C4[2] - D4[3]) <= 3;
    if (by > ay) return Math.abs(C4[2] - D4[0]) <= 3 && Math.abs(C4[3] - D4[1]) <= 3;
    return Math.abs(C4[0] - D4[2]) <= 3 && Math.abs(C4[1] - D4[3]) <= 3;
  }
  function bfs(sx, sy, gx, gy) {   // caminho de tiles livres (ruas/calcadas): devolve lista [x,y,...] ou null
    const prev = new Int32Array(MW * MH).fill(-1), q = new Int32Array(MW * MH);
    let h = 0, t = 0; q[t++] = sy * MW + sx; prev[sy * MW + sx] = sy * MW + sx;
    const dirs = [1, -1, MW, -MW];
    while (h < t) {
      const i = q[h++];
      if (i === gy * MW + gx) break;
      const x = i % MW, y = (i / MW) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0), j = ny * MW + nx;
        if (prev[j] !== -1 || !walkableTile(nx, ny) || !stepOK(i, j, x, y, nx, ny)) continue;
        // so anda onde o corpo cabe: exige tile livre em volta (evita rota encostada em casa)
        prev[j] = i; q[t++] = j;
      }
    }
    const goal = gy * MW + gx;
    if (prev[goal] === -1) return null;
    const out = [];
    for (let i = goal; i !== prev[i]; i = prev[i]) out.push(i % MW, (i / MW) | 0);
    out.push(sx, sy);
    return out.reverse ? reversePairs(out) : out;
  }
  function reversePairs(a) { const r = []; for (let i = a.length - 2; i >= 0; i -= 2) r.push(a[i], a[i + 1]); return r; }
  function reachCount(fromX, fromY) {   // tiles alcancaveis (para medir bolsoes isolados)
    const seen = new Uint8Array(MW * MH), q = new Int32Array(MW * MH);
    let h = 0, t = 0; const s = fromY * MW + fromX; q[t++] = s; seen[s] = 1;
    while (h < t) {
      const i = q[h++], x = i % MW, y = (i / MW) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0), j = ny * MW + nx;
        if (seen[j] || !walkableTile(nx, ny) || !stepOK(i, j, x, y, nx, ny)) continue;
        seen[j] = 1; q[t++] = j;
      }
    }
    return { n: t, seen };
  }
  function nearestFree(x, y) {
    for (let d = 0; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === d && walkableTile(x + dx, y + dy) && (S.map[(y + dy) * MW + x + dx] === T.ROAD || S.map[(y + dy) * MW + x + dx] === T.SIDEWALK)) return [x + dx, y + dy];
    return [x, y];
  }

  // ------------------------------------------------------------------ montagem e medicao
  async function loadImgs() {
    await Promise.all([charSheetImg, charBackImg].map((im) => (im.complete && im.naturalWidth ? 1 : new Promise((r) => { im.onload = r; im.onerror = r; }))));
  }
  function heap() { return performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10 : null; }
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
  const summ = (a) => ({ n: a.length, mean: ms(a.reduce((s, v) => s + v, 0) / Math.max(1, a.length)), p50: ms(pct(a, 0.5)), p95: ms(pct(a, 0.95)), p99: ms(pct(a, 0.99)), max: ms(Math.max(0, ...a)) });

  async function setup(cfg) {
    // cfg: { scenario: 'cur'|'real'|'real2'|'empty', relief: null|{shape,mode} }
    const t = {};
    S.chunks.clear(); S.objects.length = 0; S.npcs.length = 0; S.relief = null; S.solid = null; S.stats = { chunkMs: [] };
    seedv = 20321932;
    await loadImgs();
    const h0 = heap();
    let t0 = performance.now();
    S.map = decode(); S.reserved = new Uint8Array(MW * MH);
    t.decodeMs = ms(performance.now() - t0);
    const info = { MW, MH, tiles: MW * MH, scaleM: M, mapBytesMB: ms(MW * MH * 2 / 1048576) };
    t0 = performance.now();
    if (cfg.scenario === 'cur') info.place = placeCurrent();
    else if (cfg.scenario === 'real' || cfg.scenario === 'real2') {
      const B = (await (await fetch('assets/src/buildings.json')).json()).b;
      info.place = placeReal(B, { minT: cfg.minT || 2, loose: cfg.loose, overlap: cfg.overlap });
    }
    info.lamps = placeLamps();
    t.placeMs = ms(performance.now() - t0);
    info.objects = S.objects.length;
    t0 = performance.now(); buildSolidGrid(); t.solidGridMs = ms(performance.now() - t0);
    if (cfg.relief) { t0 = performance.now(); info.relief = genRelief(cfg.relief.shape, cfg.relief.mode); t.reliefGenMs = ms(performance.now() - t0); info.maxLevel = S.relief.maxL; if (cfg.relief.mode === 3) { S.relief.mode = 3; } }
    // minimapa (buildMini do jogo)
    t0 = performance.now();
    const mc = document.createElement('canvas'); mc.width = MW; mc.height = MH;
    const g = mc.getContext('2d');
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { g.fillStyle = WT_MINI[mget(x, y)]; g.fillRect(x, y, 1, 1); }
    for (const o of S.objects) if (o.k === 'house') { g.fillStyle = '#c2563a'; g.fillRect(o.tx, o.ty - o.d + 1, o.w, o.d); }
    t.miniMs = ms(performance.now() - t0); info.miniMB = ms(MW * MH * 4 / 1048576);
    // alcance (buildReach do jogo e o BFS tipado)
    t0 = performance.now(); const pr = WORLD_POI.praca; const rc = reachCount(...nearestFree(pr[0], pr[1])); t.reachMs = ms(performance.now() - t0); info.reachTiles = rc.n;
    info.heapMB = heap() === null ? null : ms(heap() - h0);
    S.info = info; S.timing = t; S.reach = rc;
    return { info, t };
  }

  // percorre uma rota de verdade (BFS + colisao) e mede o custo por quadro
  async function walk(cfg) {
    const legs = cfg.legs || [['praca', 'memorial'], ['memorial', 'shoshinji'], ['shoshinji', 'ikeda'], ['ikeda', 'valedosol']];
    S.stats = { chunkMs: [] }; S.chunks.clear(); S.night = !!cfg.night;
    const frames = [], jsOnly = [], visN = [];
    S.flushChunks = true;
    let stuck = 0, totalFrames = 0, pathTiles = 0, noPath = 0;
    const cam = { x: 0, y: 0 };
    S.npcs.length = 0;
    for (let i = 0; i < 14; i++) S.npcs.push({ npc: true, x: 0, y: 0, dir: 0, lastH: 1, moving: true, walkIdx: 0, ang: i * 0.45, rad: 18 + (i % 5) * 22 });
    const maxFrames = cfg.maxFrames || 1e9;
    const speed = 2.3;
    let first = true, lastYield = performance.now();
    S.frame = 0;
    for (const [a, b] of legs) {
      const A = nearestFree(...WORLD_POI[a]), Bt = nearestFree(...WORLD_POI[b]);
      const path = bfs(A[0], A[1], Bt[0], Bt[1]);
      if (!path) { noPath++; continue; }
      pathTiles += path.length / 2;
      if (first) { PLAYER.x = A[0] * 16 + 8; PLAYER.y = A[1] * 16 + 12; first = false; }
      for (let k = 2; k < path.length; k += 2) {
        const wx = path[k] * 16 + 8, wy = path[k + 1] * 16 + 12;
        let guard = 0, lastPos = 0;
        while (Math.hypot(wx - PLAYER.x, wy - PLAYER.y) > 3 && totalFrames < maxFrames) {
          const dx = wx - PLAYER.x, dy = wy - PLAYER.y, d = Math.hypot(dx, dy);
          const ox = PLAYER.x, oy = PLAYER.y;
          PLAYER.moving = move(PLAYER, dx / d * speed, dy / d * speed);
          if (Math.abs(dy) >= Math.abs(dx)) PLAYER.dir = dy > 0 ? 0 : 3; else PLAYER.dir = dx > 0 ? 2 : 1;
          PLAYER.lastH = dx >= 0 ? 1 : -1;
          PLAYER.walkT += Math.hypot(PLAYER.x - ox, PLAYER.y - oy); if (PLAYER.walkT > 7) { PLAYER.walkT = 0; PLAYER.walkIdx++; }
          S.frame++;
          for (const n of S.npcs) { n.ang += 0.01; n.x = PLAYER.x + Math.cos(n.ang) * n.rad; n.y = PLAYER.y + Math.sin(n.ang) * n.rad * 0.6 + 6; n.walkIdx = PLAYER.walkIdx; n.dir = 0; }
          const pe = elevAt(PLAYER.x, PLAYER.y), R = S.relief;
          const tx = Math.max(0, Math.min(MW * 16 - W, PLAYER.x - W / 2)), ty = Math.max(S.relief && S.relief.mode === 3 ? -S.relief.maxH : 0, Math.min(MH * 16 - H, PLAYER.y - pe - 16 - H / 2));
          if (totalFrames === 0) { cam.x = tx; cam.y = ty; } else { cam.x += (tx - cam.x) * 0.2; cam.y += (ty - cam.y) * 0.2; }
          const t0 = performance.now();
          frame(cam, PLAYER, { ghost: true });
          const t1 = performance.now();
          ctx.getImageData(0, 0, 1, 1);   // forca o fim da rasterizacao (sem isso o custo de GPU/rasterizador some da medida)
          const t2 = performance.now();
          frames.push(t2 - t0); jsOnly.push(t1 - t0); visN.push(S.stats.visObjs);
          totalFrames++;
          if (Math.hypot(PLAYER.x - ox, PLAYER.y - oy) < 0.01) { if (++guard > 40) { stuck++; PLAYER.x = wx; PLAYER.y = wy; guard = 0; } } else guard = 0;
          if (totalFrames % 120 === 0 && performance.now() - lastYield > 200) { await tick(); lastYield = performance.now(); }
        }
        if (totalFrames >= maxFrames) break;
      }
      if (totalFrames >= maxFrames) break;
    }
    const chunk = S.stats.chunkMs;
    const hitch = frames.filter((f) => f > 33).length;
    return {
      frames: totalFrames, pathTiles, noPath, stuck,
      frameMs: summ(frames), jsMs: summ(jsOnly), over16: frames.filter((f) => f > 16.7).length, over33: hitch,
      chunks: { gen: chunk.length, ...summ(chunk), totalMs: ms(chunk.reduce((s, v) => s + v, 0)) },
      visObjs: { mean: ms(visN.reduce((q, v) => q + v, 0) / Math.max(1, visN.length)), p95: pct(visN, 0.95), max: Math.max(0, ...visN) }, strips: S.stats.strips,
      secondsWalked: ms(totalFrames / 60),
    };
  }

  // custo isolado de desenhar K construcoes na tela (direto x sprite pre-renderizado)
  function buildingCost() {
    const out = {};
    const kind = WORLD_KINDS.house, env = { night: false, frame: 0 };
    const mk = (i, w, d) => { const o = { k: 'house', tx: 0, ty: 3, w, d, seed: i * 7919, garage: false }; o.x = 0; o.y = d * 16; kind.init(o); o.x = 0; o.y = 3 * 16 + 16; return o; };
    for (const [w, d] of [[3, 3], [5, 4]]) {
      for (const K of [25, 100, 400]) {
        const objs = []; for (let i = 0; i < K; i++) objs.push(mk(i, w, d));
        const N = 12; let tot = 0;
        for (let r = 0; r < N; r++) {
          ctx.fillStyle = '#5aab4c'; ctx.fillRect(0, 0, W, H);
          const t0 = performance.now();
          for (let i = 0; i < K; i++) { const o = objs[i]; const ox = (i % 20) * 19, oy = Math.floor(i / 20) * 20 % 120; ctx.save(); ctx.translate(ox, oy); kind.draw(ctx, o, env); ctx.restore(); }
          ctx.getImageData(0, 0, 1, 1);
          tot += performance.now() - t0;
        }
        out[`direct_${w}x${d}_K${K}`] = ms(tot / N);
      }
      // sprite pre-renderizado (cache por modelo): 24 variantes x dia/noite, depois drawImage
      const variants = []; const cv = [];
      for (let v = 0; v < 24; v++) { const o = mk(v, w, d), c = document.createElement('canvas'); c.width = w * 16 + 8; c.height = d * 16 + 50; const g = c.getContext('2d'); g.translate(4, c.height - 4 - o.y); kind.draw(g, o, env); variants.push(c); cv.push(o); }
      for (const K of [25, 100, 400]) {
        const N = 12; let tot = 0;
        for (let r = 0; r < N; r++) {
          ctx.fillStyle = '#5aab4c'; ctx.fillRect(0, 0, W, H);
          const t0 = performance.now();
          for (let i = 0; i < K; i++) ctx.drawImage(variants[i % 24], (i % 20) * 19, Math.floor(i / 20) * 20 % 120);
          ctx.getImageData(0, 0, 1, 1);
          tot += performance.now() - t0;
        }
        out[`sprite_${w}x${d}_K${K}`] = ms(tot / N);
      }
      // mesmo cache, mas num UNICO atlas (uma superficie so): evita a troca de textura a cada drawImage
      const aw = variants[0].width, ah = variants[0].height, atlas = document.createElement('canvas'); atlas.width = aw * 8; atlas.height = ah * 3;
      const ag = atlas.getContext('2d'); variants.forEach((c, v) => ag.drawImage(c, (v % 8) * aw, Math.floor(v / 8) * ah));
      for (const K of [25, 100, 400]) {
        const N = 12; let tot = 0;
        for (let r = 0; r < N; r++) {
          ctx.fillStyle = '#5aab4c'; ctx.fillRect(0, 0, W, H);
          const t0 = performance.now();
          for (let i = 0; i < K; i++) { const v = i % 24; ctx.drawImage(atlas, (v % 8) * aw, Math.floor(v / 8) * ah, aw, ah, (i % 20) * 19, Math.floor(i / 20) * 20 % 120, aw, ah); }
          ctx.getImageData(0, 0, 1, 1);
          tot += performance.now() - t0;
        }
        out[`atlas_${w}x${d}_K${K}`] = ms(tot / N);
      }
      const MB = variants.reduce((s, c) => s + c.width * c.height * 4, 0) / 1048576;
      out[`sprite_cache_MB_24var_${w}x${d}`] = ms(MB * 2);   // x2 dia/noite
    }
    return out;
  }
  // custo do laco de objetos por quadro com N objetos no mundo (so o corte de visibilidade, como World.draw)
  function cullCost(nObjs) {
    const arr = []; for (let i = 0; i < nObjs; i++) arr.push({ x: Math.random() * MW * 16, y: Math.random() * MH * 16, kind: { flat: false } });
    const cx = 3000, cy = 3000; let c = 0; const t0 = performance.now();
    for (let r = 0; r < 200; r++) for (const o of arr) { if (o.x < cx - 140 || o.x > cx + W + 140 || o.y < cy - 10 || o.y > cy + H + 140) continue; c++; }
    return ms((performance.now() - t0) / 200);
  }
  // custo de gerar chunks em lote (frio) na regiao do centro
  function bakeBatch(n) {
    S.chunks.clear(); S.stats = { chunkMs: [] }; S.flushChunks = true;
    const cx0 = Math.floor(WORLD_POI.praca[0] / CH) - 3, cy0 = Math.floor(WORLD_POI.praca[1] / CH) - 3;
    let k = 0;
    for (let j = 0; j < 6 && k < n; j++) for (let i = 0; i < 6 && k < n; i++, k++) getChunk(cx0 + i, cy0 + j);
    ctx.getImageData(0, 0, 1, 1);
    return summ(S.stats.chunkMs);
  }
  // comprimento de rotas (BFS de tiles livres) e tempo para percorre-las andando (1,4 px/quadro) e correndo (2,3), 60 quadros/s
  function routeInfo(pairs) {
    const out = {};
    for (const [a, b] of pairs) {
      const A = nearestFree(...WORLD_POI[a]), B = nearestFree(...WORLD_POI[b]), p = bfs(A[0], A[1], B[0], B[1]);
      if (!p) { out[a + '>' + b] = null; continue; }
      const tiles = p.length / 2 - 1;
      out[a + '>' + b] = { tiles, metrosReais: Math.round(tiles * M), andando_s: ms(tiles * 16 / 1.4 / 60), correndo_s: ms(tiles * 16 / 2.3 / 60) };
    }
    return out;
  }
  function snapshot(cx, cy) {   // desenha um quadro parado (modo visual / captura)
    PLAYER.x = cx * 16 + 8; PLAYER.y = cy * 16 + 12; S.frame = 0; S.npcs.length = 0;
    const pe = elevAt(PLAYER.x, PLAYER.y);
    frame({ x: PLAYER.x - W / 2, y: PLAYER.y - pe - 16 - H / 2 }, PLAYER, { ghost: true });
  }

  // ---- modo visual/interativo (so no navegador): setas/WASD andam; Shift corre; 1-6 trocam o relevo; N noite; B roda a medicao
  const CFGS = { 1: [null, 'sem relevo'], 2: [{ shape: 'steep', mode: 1 }, 'tier 1: sombreamento'], 3: [{ shape: 'steep', mode: 2 }, 'tier 2: barrancos CLIFF/STAIRS'],
    4: [{ shape: 'wave_s', mode: 3 }, 'tier 3: altura na tela, suave (ondas)'], 5: [{ shape: 'steep_s', mode: 3 }, 'tier 3: altura na tela, suave (morro ingreme)'], 6: [{ shape: 'steep', mode: 3 }, 'tier 3: altura na tela, degraus de 6 px + rampas'] };
  async function interactive() {
    const out = document.getElementById('o'), keys = {};
    let label = CFGS[1][1], busy = false;
    const spot = WORLD_POI.praca;
    const load = async (n) => {
      busy = true; label = CFGS[n][1];
      await setup({ scenario: 'real', loose: true, relief: CFGS[n][0] });
      const p = nearestFree(spot[0], spot[1]); PLAYER.x = p[0] * 16 + 8; PLAYER.y = p[1] * 16 + 12; S.frame = 0; S.npcs.length = 0; S.flushChunks = false; busy = false;
    };
    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (/^Digit[1-6]$/.test(e.code)) load(+e.code.slice(5));
      if (e.code === 'KeyN') S.night = !S.night;
      if (e.code === 'KeyB') bench(out);
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    await load(1);
    const cam = { x: PLAYER.x - W / 2, y: PLAYER.y - H / 2 };
    let t0 = performance.now(), fr = 0, fps = 0;
    const loop = () => {
      requestAnimationFrame(loop);
      if (busy) return;
      const dx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), dy = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
      const sp = keys.ShiftLeft ? 2.3 : 1.4, k = dx && dy ? 0.7071 : 1;
      PLAYER.moving = (dx || dy) ? move(PLAYER, dx * sp * k, dy * sp * k) : false;
      if (dx) PLAYER.lastH = dx; if (dy) PLAYER.dir = dy > 0 ? 0 : 3; else if (dx) PLAYER.dir = dx > 0 ? 2 : 1;
      if (PLAYER.moving && ++PLAYER.walkT > 6) { PLAYER.walkT = 0; PLAYER.walkIdx++; }
      S.frame++;
      const pe = elevAt(PLAYER.x, PLAYER.y);
      cam.x += (Math.max(0, PLAYER.x - W / 2) - cam.x) * 0.2; cam.y += (Math.max(S.relief && S.relief.mode === 3 ? -S.relief.maxH : 0, PLAYER.y - pe - 16 - H / 2) - cam.y) * 0.2;
      frame(cam, PLAYER, { ghost: true });
      if (++fr === 30) { fps = Math.round(30000 / (performance.now() - t0)); t0 = performance.now(); fr = 0; }
      out.textContent = `${label} | M=${M} m/tile | ${MW}x${MH} tiles | obj ${S.objects.length} (visiveis ${S.stats.visObjs}) | faixas ${S.stats.strips || 0} | elev ${elevAt(PLAYER.x, PLAYER.y).toFixed(1)} px | ~${fps} fps
Setas/WASD andar, Shift corre, 1 sem relevo, 2 sombreamento, 3 barrancos, 4/5/6 altura na tela, N noite, B mede`;
    };
    loop();
  }
  async function bench(out) {
    out.textContent = 'medindo (~20 s)...';
    await setup({ scenario: 'real', loose: true, relief: null });
    await walk({ maxFrames: 300 });   // aquecimento (JIT) descartado
    const w = await walk({ maxFrames: 1500 });
    out.textContent = `${navigator.userAgent}
M=${M} | ${MW}x${MH} | quadro (JS + rasterizacao) media ${w.frameMs.mean} ms, p95 ${w.frameMs.p95}, p99 ${w.frameMs.p99}, max ${w.frameMs.max} | quadros >16,7 ms: ${w.over16}/${w.frames} | chunk gerado: ${w.chunks.mean} ms | objetos visiveis ${w.visObjs.mean} (max ${w.visObjs.max})`;
    window.__bench = w;
  }
  if (new URLSearchParams(location.search).has('play')) interactive();

  return { setup, walk, buildingCost, cullCost, bakeBatch, snapshot, routeInfo, S, PLAYER, elevAt, nearestFree, W, H, MW, MH, mget };
})();
window.PROTO = PROTO;
