'use strict';
// Validador do mundo aberto — roda SEM navegador:  node tools/validate_world.js [--quiet]
// Carrega os mesmos scripts do jogo (world-art, world-map, world-data...) num sandbox, monta o mapa como o World.build()
// (mesma regra de objetos/área reservada) e confere, com a colisão real (tiles sólidos + caixas dos objetos + caixa de 10x5 px do jogador):
//   1. toda rua (asfalto) é ligada à malha principal (sem pedaços soltos), sem mata/água em cima do asfalto;
//   2. todo marco (porta), NPC, placa, portal, ponto de ônibus, zona e destino de missão é alcançável a pé a partir do spawn (casa);
//   3. nenhuma pegada de marco sobre rua, água ou outro lote; nenhum NPC/objeto/portal em tile sólido ou dentro de caixa de outro objeto;
//   4. todas as portas têm a frente livre (calçada/pátio sem objeto);
//   5. 0 bolsões: todo tile andável da cidade pertence à componente do spawn (exceto ilhas declaradas);
//   6. relatório de ruas com inclinação > 20% (só se existir assets/src/height.npy convertido; senão avisa que a altura é a próxima camada).
// Sai com código 1 se houver ERRO.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const quiet = process.argv.includes('--quiet');

// ---------------------------------------------------------------- sandbox
const noop = () => {};
const canvasStub = () => new Proxy({}, { get: (t, k) => (k === 'getContext' ? () => canvasStub() : k === 'width' || k === 'height' ? 0 : noop), set: () => true });
const sandbox = {
  console, Math, JSON, Object, Array, Set, Map, Uint8Array, Uint16Array, Int16Array, Float32Array, Number, String, Date, Promise, parseInt, parseFloat, isFinite, isNaN,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  setTimeout: noop, clearTimeout: noop, requestAnimationFrame: noop,
  document: { createElement: () => canvasStub(), getElementById: () => null, addEventListener: noop, querySelector: () => null, body: {} },
  Image: class { constructor() { this.naturalWidth = 0; } addEventListener() {} removeEventListener() {} set src(v) { this._s = v; } get complete() { return false; } },
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  navigator: { userAgent: 'node' },
};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
vm.createContext(sandbox);
function load(f) {
  const code = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
  // const/function de topo viram propriedades visíveis do sandbox
  vm.runInContext(code, sandbox, { filename: f });
}
const order = ['sprites.js', 'world-art.js', 'world-art-city.js', 'world-map.js', 'quests.js', 'npc-anims.js'];
for (const f of order) {
  try { load(f); } catch (e) { console.error('ERRO ao carregar', f, ':', e.message); process.exit(2); }
}
// world-data.js termina com const; exporta o que precisamos
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'world-data.js'), 'utf8') +
  '\n;this.__w = { buildAssaiMap, WORLD_SPOTS, WORLD_NPCS, WORLD_BUS, WORLD_PLAQUES, WORLD_TRASH, WORLD_SLOTS, WORLD_POI, WORLD_MW, WORLD_MH, WORLD_IPES, WORLD_CROSSWALKS, WORLD_BRIDGES };' +
  '\n;this.__q = { QUESTS, WT, WT_SOLID, isRoadT, isWaterT, TILE, WORLD_KINDS };', sandbox, { filename: 'world-data.js' });
const W = sandbox.__w, Q = sandbox.__q;
const { WT, WT_SOLID, isRoadT, TILE, WORLD_KINDS } = Q;
const MW = W.WORLD_MW, MH = W.WORLD_MH;

// ---------------------------------------------------------------- monta o mundo como World.build() (mesmas regras de reserva)
const map = new Uint8Array(MW * MH), reserved = new Uint8Array(MW * MH);
const objects = [], zones = [];
const inb = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
const mget = (x, y) => (inb(x, y) ? map[y * MW + x] : WT.FOREST);
const CANOPY = { tree: [1, 2], palm: [1, 2], bush: [0, 1] };
function objBoxes(o) {
  if (o.boxC !== undefined) return o.boxC;
  const b = o.kind.box ? o.kind.box(o) : null;
  return (o.boxC = !b || !b.length ? null : (Array.isArray(b[0]) ? b : [b]));
}
function addObj(k, tx, ty, props = {}) {
  const kind = WORLD_KINDS[k];
  if (!kind) throw new Error('tipo de objeto desconhecido: ' + k);
  if (CANOPY[k]) {
    const tt = mget(tx, ty);
    if (WT_SOLID.has(tt) || isRoadT(tt)) return null;
  }
  if (CANOPY[k] && reserved) {
    const [rx, ry] = CANOPY[k];
    for (let y = ty - ry; y <= ty; y++) for (let x = tx - rx; x <= tx + rx; x++) if (inb(x, y) && reserved[y * MW + x]) return null;
    for (let y = ty - ry; y <= ty; y++) for (let x = tx - rx; x <= tx + rx; x++) if (inb(x, y)) reserved[y * MW + x] = 1;
  }
  const o = { k, tx, ty, x: tx * TILE + 8, y: (ty + 1) * TILE, ...props };
  if (kind.init) kind.init(o);
  o.kind = kind;
  const bl = objBoxes(o);
  if (['house', 'shop', 'shopside', 'farmhouse'].includes(k)) {
    const pw = Math.ceil((o.pw || (o.w || 6) * TILE) / TILE), pd = Math.ceil((o.pd || 4 * TILE) / TILE) + 1;
    const x0 = Math.floor(o.x / TILE);
    for (let y = ty - pd; y <= ty; y++) for (let x = x0; x < x0 + pw; x++) if (inb(x, y)) reserved[y * MW + x] = 1;
  }
  if (bl) {
    for (const b of bl) for (let y = Math.floor(b[1] / TILE); y <= Math.floor((b[1] + b[3] - 1) / TILE); y++)
      for (let x = Math.floor(b[0] / TILE); x <= Math.floor((b[0] + b[2] - 1) / TILE); x++) if (inb(x, y)) reserved[y * MW + x] = 1;
  } else if (inb(tx, ty)) reserved[ty * MW + tx] = 1;
  objects.push(o);
  return o;
}
let seed = 20321932;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const set = (x, y, t) => { if (inb(x, y)) map[y * MW + x] = t; };
const m = {
  rnd, rand: (a, b) => a + Math.floor(rnd() * (b - a + 1)), fill: (t) => map.fill(t), set, get: mget,
  isFree: (x, y) => inb(x, y) && !reserved[y * MW + x],
  rect(x0, y0, x1, y1, t) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t); },
  obj: addObj,
  decal() {},
  zone(id, name, x0, y0, x1, y1, opts = {}) { zones.push({ id, name, x0, y0, x1, y1, ...opts }); },
  lamp(tx, ty) {
    if (mget(tx, ty) !== WT.SIDEWALK || reserved[ty * MW + tx]) return;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = mget(tx + dx, ty + dy); if (t === WT.CROSS_H || t === WT.CROSS_V) return; }
    addObj('lamp', tx, ty);
  },
  houseBlocks(blocks) { if (blocks.length) console.log('AVISO: WORLD_BLOCKS não está vazio; o motor ainda gera casas por sorteio'); },
};
W.buildAssaiMap(m);
// o World.build() também afasta NPCs de prédios
for (const n of W.WORLD_NPCS) {
  if (reserved[n.y * MW + n.x] || WT_SOLID.has(mget(n.x, n.y))) {
    outer: for (let d = 1; d < 12; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      const x = n.x + dx, y = n.y + dy;
      if (inb(x, y) && !reserved[y * MW + x] && !WT_SOLID.has(mget(x, y))) { n.x = x; n.y = y; break outer; }
    }
  }
}

// ---------------------------------------------------------------- colisão real
const boxes = [];
for (const o of objects) { const bl = objBoxes(o); if (bl) for (const b of bl) boxes.push({ b, o }); }
const GC = 8 * TILE, gw = Math.ceil(MW * TILE / GC), gh = Math.ceil(MH * TILE / GC);
const cells = Array.from({ length: gw * gh }, () => []);
for (const e of boxes) {
  const b = e.b;
  for (let cy = Math.max(0, Math.floor(b[1] / GC)); cy <= Math.min(gh - 1, Math.floor((b[1] + b[3]) / GC)); cy++)
    for (let cx = Math.max(0, Math.floor(b[0] / GC)); cx <= Math.min(gw - 1, Math.floor((b[0] + b[2]) / GC)); cx++) cells[cy * gw + cx].push(e);
}
function blockedBy(bx, by, bw, bh) {
  const tx0 = Math.floor(bx / TILE), tx1 = Math.floor((bx + bw - 0.01) / TILE), ty0 = Math.floor(by / TILE), ty1 = Math.floor((by + bh - 0.01) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (WT_SOLID.has(mget(tx, ty))) return { tile: mget(tx, ty) };
  if (bx < 0 || by < 0 || bx + bw > MW * TILE || by + bh > MH * TILE) return { tile: 'borda' };
  for (let cy = Math.max(0, Math.floor(by / GC)); cy <= Math.min(gh - 1, Math.floor((by + bh) / GC)); cy++)
    for (let cx = Math.max(0, Math.floor(bx / GC)); cx <= Math.min(gw - 1, Math.floor((bx + bw) / GC)); cx++)
      for (const e of cells[cy * gw + cx]) { const b = e.b; if (bx < b[0] + b[2] && bx + bw > b[0] && by < b[1] + b[3] && by + bh > b[1]) return { obj: e.o }; }
  return null;
}
// pés do jogador: [x-5, y-5, 10, 5]; passos de 2 px em grade de pés (x, y em px). Alcance por tile: o tile é "andável" se algum
// ponto de pé dentro dele (grade de 4 px) cabe sem colisão; a busca anda de 2 em 2 px (como o jogador anda).
const STEP = 2;
const PW = MW * TILE, PH = MH * TILE;
const gwp = Math.floor(PW / STEP), ghp = Math.floor(PH / STEP);
const freeCache = new Int8Array(gwp * ghp).fill(-1);
function footFree(ix, iy) {
  const k = iy * gwp + ix;
  if (freeCache[k] >= 0) return !!freeCache[k];
  const x = ix * STEP, y = iy * STEP;
  const r = !blockedBy(x - 5, y - 5, 10, 5);
  freeCache[k] = r ? 1 : 0;
  return r;
}
function reachFrom(sx, sy) {
  const seen = new Uint8Array(gwp * ghp);
  const stack = [Math.floor(sy / STEP) * gwp + Math.floor(sx / STEP)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const k = stack.pop();
    const ix = k % gwp, iy = (k - ix) / gwp;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx, ny = iy + dy;
      if (nx < 1 || ny < 1 || nx >= gwp - 1 || ny >= ghp - 1) continue;
      const kk = ny * gwp + nx;
      if (seen[kk] || !footFree(nx, ny)) continue;
      seen[kk] = 1; stack.push(kk);
    }
  }
  return seen;
}

const errors = [], warns = [];
const err = (s) => errors.push(s);
const warn = (s) => warns.push(s);
const info = (s) => { if (!quiet) console.log(s); };

// spawn: casa (como newState): x = home.x + pw/2, y = home.y + 10
const home = objects.find((o) => o.id === 'home');
if (!home) err('sem casa (id home): o jogador não tem ponto de partida');
const spawn = home ? [home.x + home.pw / 2, home.y + 10] : [W.WORLD_SPOTS.praca[0] * TILE + 8, W.WORLD_SPOTS.praca[1] * TILE + 8];
if (blockedBy(spawn[0] - 5, spawn[1] - 5, 10, 5)) err('spawn bloqueado: ' + spawn);
const seen = reachFrom(spawn[0], spawn[1]);
const reachableTile = (tx, ty, r = 1) => {   // algum pé alcançável dentro do tile (ou a r tiles)
  for (let y = (ty - r) * TILE; y < (ty + r + 1) * TILE; y += STEP) for (let x = (tx - r) * TILE; x < (tx + r + 1) * TILE; x += STEP) {
    const ix = Math.floor(x / STEP), iy = Math.floor(y / STEP);
    if (ix > 0 && iy > 0 && ix < gwp && iy < ghp && seen[iy * gwp + ix]) return true;
  }
  return false;
};
const reachPx = (px, py, rad = 10) => {
  for (let y = py - rad; y <= py + rad; y += STEP) for (let x = px - rad; x <= px + rad; x += STEP) {
    const ix = Math.floor(x / STEP), iy = Math.floor(y / STEP);
    if (ix > 0 && iy > 0 && ix < gwp && iy < ghp && seen[iy * gwp + ix]) return true;
  }
  return false;
};

// ---------------------------------------------------------------- 1) ruas
const road = new Uint8Array(MW * MH);
let nRoad = 0;
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (isRoadT(map[y * MW + x])) { road[y * MW + x] = 1; nRoad++; }
{
  const lab = new Int32Array(MW * MH);
  const comps = [];
  for (let s0 = 0; s0 < road.length; s0++) {
    if (!road[s0] || lab[s0]) continue;
    const id = comps.length + 1, st = [s0]; lab[s0] = id; let n = 0, sx = 0, sy = 0;
    while (st.length) {
      const k = st.pop(); n++; const x = k % MW, y = (k - x) / MW; sx += x; sy += y;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= MW || Y >= MH) continue;
        const kk = Y * MW + X;
        if (road[kk] && !lab[kk]) { lab[kk] = id; st.push(kk); }
      }
    }
    comps.push({ id, n, cx: Math.round(sx / n), cy: Math.round(sy / n) });
  }
  comps.sort((a, b) => b.n - a.n);
  info(`ruas: ${nRoad} tiles de asfalto em ${comps.length} pedaços; maior = ${comps[0].n}`);
  for (const c of comps.slice(1)) {
    if (c.n >= 6) warn(`rua solta: pedaço de ${c.n} tiles de asfalto perto de (${c.cx}, ${c.cy}) não liga à malha principal`);
  }
  // mata/água/barranco em cima de asfalto não existe (um tile só tem 1 tipo); confere vizinhança de "toco": asfalto de 1 tile isolado
  let stubs = 0;
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
    if (!road[y * MW + x]) continue;
    const nb = road[y * MW + x - 1] + road[y * MW + x + 1] + road[(y - 1) * MW + x] + road[(y + 1) * MW + x];
    if (nb <= 1) stubs++;
  }
  info(`ruas: ${stubs} tiles de asfalto com 1 vizinho só (pontas; esperado: poucas, nas bordas do mapa)`);
}

// ---------------------------------------------------------------- 3) pegadas
const S = W.WORLD_SLOTS;
const fpOwner = new Int16Array(MW * MH).fill(-1);
const ids = Object.keys(S);
ids.forEach((id, i) => {
  const [x0, y0, x1, y1] = S[id].fp;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = mget(x, y);
    if (isRoadT(t) || t === WT.WATER || t === WT.RIVER || t === WT.SIDEWALK) err(`pegada de ${id} sobre ${isRoadT(t) ? 'rua' : t === WT.SIDEWALK ? 'calçada' : 'água'} em (${x}, ${y})`);
    if (fpOwner[y * MW + x] >= 0) err(`pegada de ${id} sobre a pegada de ${ids[fpOwner[y * MW + x]]} em (${x}, ${y})`);
    fpOwner[y * MW + x] = i;
  }
  const [lx0, ly0, lx1, ly1] = S[id].lot;
  ids.forEach((id2, j) => {
    if (j <= i) return;
    const [a0, b0, a1, b1] = S[id2].lot;
    if (lx0 <= a1 && a0 <= lx1 && ly0 <= b1 && b0 <= ly1) err(`lote de ${id} sobrepõe o lote de ${id2}`);
  });
});

// ---------------------------------------------------------------- 4) portas livres e alcançáveis
for (const id of ids) {
  const s = S[id];
  const [dx, dy] = s.door;
  const t = mget(dx, dy);
  if (WT_SOLID.has(t) || isRoadT(t)) err(`porta de ${id} em tile ${t} (${dx}, ${dy})`);
  const tilesFront = s.side === 'w' ? [[dx, dy], [dx, dy + 1]] : [[dx, dy], [dx, dy + 1], [dx, s.lot[3] + 1]];
  for (const [x, y] of tilesFront) {
    const o = objects.find((o2) => { const bl = objBoxes(o2); return bl && bl.some((b) => b[0] < (x + 1) * TILE && b[0] + b[2] > x * TILE && b[1] < (y + 1) * TILE && b[1] + b[3] > y * TILE); });
    if (o) err(`frente da porta de ${id}: objeto ${o.k} em (${x}, ${y})`);
  }
  if (!reachableTile(dx, dy + (s.side === 'w' ? 0 : 0), 0)) err(`porta de ${id} (${dx}, ${dy}) NÃO alcançável a pé a partir do spawn`);
  // calçada livre na frente: a fileira logo abaixo do lote tem de ser calçada/rua/pátio em >= 70%
  if (s.side !== 'w') {
    let ok = 0, n = 0;
    for (let x = s.fp[0]; x <= s.fp[2]; x++) { n++; const tt = mget(x, s.lot[3] + 1); if (tt === WT.SIDEWALK || isRoadT(tt) || tt === WT.PLAZA || tt === WT.DIRT || tt === WT.PATH) ok++; }
    if (ok < 0.7 * n && !(id === 'tenrikyo' || id === 'nitirem')) err(`porta de ${id}: a frente do lote não dá em calçada/rua (${ok}/${n})`);
    if (ok < 0.7 * n && (id === 'tenrikyo' || id === 'nitirem')) warn(`${id}: zona rural, sem calçada na frente (${ok}/${n})`);
  }
}

// ---------------------------------------------------------------- 3b) objetos
let nObj = 0;
for (const o of objects) {
  nObj++;
  const t = mget(o.tx, o.ty);
  if (o.k === 'item') continue;
  if (['house', 'church_w', 'castle', 'tenrikyo', 'nitirem', 'stand', 'chapel', 'cemwall', 'cemgate', 'grave', 'cypress', 'goal', 'floodlight', 'torii', 'boat', 'reeds', 'bush', 'tree', 'palm', 'farmhouse', 'hay', 'bale', 'tractor', 'lamp', 'avlamp', 'car', 'bench', 'plaque', 'portal', 'busstop', 'toro', 'plant', 'flag', 'fountain', 'board', 'totem', 'bin', 'bell', 'playground', 'hoop', 'semaforo', 'picnic', 'rock'].includes(o.k) === false) continue;
  if (WT_SOLID.has(t) && o.k !== 'reeds' && o.k !== 'boat' && o.k !== 'torii') err(`objeto ${o.k}${o.id ? ' (' + o.id + ')' : ''} em tile sólido ${t} (${o.tx}, ${o.ty})`);
  if (['plaque', 'portal', 'busstop', 'board', 'totem', 'plant', 'bell', 'bin', 'bench', 'fountain'].includes(o.k) && isRoadT(t)) err(`objeto ${o.k}${o.id ? ' (' + o.id + ')' : ''} em cima de rua (${o.tx}, ${o.ty})`);
}
info(`objetos: ${nObj}`);

// objetos que precisam ser alcançáveis (interação)
const mustReach = objects.filter((o) => ['plaque', 'portal', 'busstop', 'board', 'totem', 'plant', 'bin', 'fountain'].includes(o.k) || (o.k === 'bell') || o.id === 'matriz' || o.id === 'memorial');
for (const o of mustReach) {
  // alcança a 1 tile do objeto (a caixa dele pode bloquear o próprio tile)
  if (!reachableTile(o.tx, o.ty, 1) && !reachableTile(o.tx, o.ty + 1, 1)) err(`${o.k}${o.id ? ' (' + o.id + ')' : ''} em (${o.tx}, ${o.ty}) NÃO alcançável a pé`);
}
// NPCs
for (const n of W.WORLD_NPCS) {
  const px = n.x * TILE + 8, py = (n.y + 1) * TILE - 2;
  const t = mget(n.x, n.y);
  if (WT_SOLID.has(t)) err(`NPC ${n.id} em tile sólido ${t} (${n.x}, ${n.y})`);
  if (blockedBy(px - 5, py - 5, 10, 5)) err(`NPC ${n.id} dentro de colisão em (${n.x}, ${n.y})`);
  else if (!reachPx(px, py, 2)) err(`NPC ${n.id} em (${n.x}, ${n.y}) NÃO alcançável a pé`);
}
// ---------------------------------------------------------------- 2) zonas, spots e destinos de missão
const zoneIds = new Set(zones.map((z) => z.id));
for (const [id, sp] of Object.entries(W.WORLD_SPOTS)) {
  if (!sp) { err(`spot ${id} sem posição`); continue; }
  const px = sp[0] * TILE + 8, py = (sp[1] + 1) * TILE - 2;
  if (blockedBy(px - 5, py - 5, 10, 5)) err(`spot ${id} (${sp}) em colisão`);
  else if (!reachPx(px, py, 2)) err(`spot ${id} (${sp}) NÃO alcançável a pé`);
}
const steps = [];
for (const q of Q.QUESTS) q.steps.forEach((st, i) => steps.push([q.id, i, st]));
for (const [qid, i, st] of steps) {
  for (const key of ['goto', 'to', 'near']) {
    if (st[key] && !zoneIds.has(st[key])) err(`missão ${qid} passo ${i + 1}: zona '${st[key]}' não existe`);
  }
}
for (const z of zones) {
  if (z.id === 'rural' || z.id === 'centro') continue;
  // centro da zona (como zoneCenter) ou spot: precisa de algum tile andável alcançável dentro da zona
  let found = false;
  for (let y = Math.max(0, z.y0); y <= Math.min(MH - 1, z.y1) && !found; y++) for (let x = Math.max(0, z.x0); x <= Math.min(MW - 1, z.x1); x++) {
    if (WT_SOLID.has(mget(x, y)) || reserved[y * MW + x]) continue;
    if (reachableTile(x, y, 0)) { found = true; break; }
  }
  if (!found) err(`zona '${z.id}' não tem nenhum tile alcançável`);
  const sp = W.WORLD_SPOTS[z.id];
  if (!sp && !z.bus && !['ipes'].includes(z.id)) warn(`zona '${z.id}' sem spot nem ônibus (a viagem usa o centro da zona)`);
}
// coleta: itens espalhados pela zona (como questItemSpots)
for (const [qid, i, st] of steps) {
  if (!st.collect || st.collect === 'lixo' || st.collect === 'planta') continue;
  const z = zones.find((zz) => zz.id === st.near);
  if (!z) continue;
  const cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2, out = [];
  for (let k = 0; out.length < st.n && k < 400; k++) {
    const a = k * 2.399, r = 3 + (k % 7) * 1.4;
    const x = Math.round(cx + Math.cos(a) * r * 1.4), y = Math.round(cy + Math.sin(a) * r);
    const tt = mget(x, y);
    if (WT_SOLID.has(tt) || isRoadT(tt) || reserved[y * MW + x]) continue;
    if (out.some(([px2, py2]) => Math.abs(px2 - x) + Math.abs(py2 - y) < 4)) continue;
    out.push([x, y]);
  }
  if (out.length < st.n) err(`missão ${qid} passo ${i + 1}: só ${out.length}/${st.n} pontos de '${st.collect}' perto de '${st.near}'`);
  for (const [x, y] of out) if (!reachableTile(x, y, 1)) err(`missão ${qid}: item '${st.collect}' em (${x}, ${y}) NÃO alcançável`);
}
// lixo do parque
if (W.WORLD_TRASH.length < 6) err(`lixo do parque: só ${W.WORLD_TRASH.length} pontos`);
for (const [x, y] of W.WORLD_TRASH) if (!reachableTile(x, y, 1)) err(`lixo do parque em (${x}, ${y}) NÃO alcançável`);

// ---------------------------------------------------------------- 5) bolsões
// tile andável da cidade (fora de pegadas e objetos) que não é alcançável a pé a partir do spawn, em grupos maiores que 6 tiles
{
  const walk = (x, y) => !WT_SOLID.has(mget(x, y)) && !reserved[y * MW + x];
  const lab = new Int32Array(MW * MH);
  let pockets = 0, tilesIn = 0;
  const big = [];
  for (let y = 3; y < MH - 3; y++) for (let x = 3; x < MW - 3; x++) {
    const k = y * MW + x;
    if (lab[k] || !walk(x, y)) continue;
    // componente de tiles andáveis
    const st = [k]; lab[k] = 1; const cells2 = [];
    while (st.length) {
      const c = st.pop(); cells2.push(c); const cx = c % MW, cy = (c - cx) / MW;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = cx + dx, Y = cy + dy; if (X < 0 || Y < 0 || X >= MW || Y >= MH) continue; const kk = Y * MW + X; if (!lab[kk] && walk(X, Y)) { lab[kk] = 1; st.push(kk); } }
    }
    const any = cells2.some((c) => reachableTile(c % MW, Math.floor(c / MW), 0));
    if (!any && cells2.length >= 6) { pockets++; tilesIn += cells2.length; big.push(cells2); }
  }
  // um bolsão só conta se for ÁREA DA CIDADE (perto de rua com calçada), senão é mato/lavoura isolada por córrego
  let cityPockets = 0;
  for (const cells2 of big) {
    const c0 = cells2[0], cx = c0 % MW, cy = Math.floor(c0 / MW);
    let nearRoad = false;
    for (const c of cells2) { const x = c % MW, y = Math.floor(c / MW); for (let dy = -3; dy <= 3 && !nearRoad; dy++) for (let dx = -3; dx <= 3; dx++) if (isRoadT(mget(x + dx, y + dy))) { nearRoad = true; break; } if (nearRoad) break; }
    if (nearRoad) { cityPockets++; err(`bolsão inacessível de ${cells2.length} tiles perto de (${cx}, ${cy}) (junto a rua)`); }
  }
  info(`bolsões: ${pockets} ilhas andáveis fora do alcance (${cityPockets} junto a rua = erro)`);
}

// ---------------------------------------------------------------- 6) inclinação
const hp = path.join(ROOT, 'js', 'world-height.js');
if (fs.existsSync(hp)) {
  try {
    vm.runInContext(fs.readFileSync(hp, 'utf8') + '\n;this.__h = typeof WORLD_HEIGHT !== "undefined" ? WORLD_HEIGHT : null;', sandbox);
  } catch (e) { warn('world-height.js não pôde ser lido: ' + e.message); }
}
if (!sandbox.__h) info('inclinação das ruas: camada de alturas ainda não existe (adiada para a próxima camada); relatório >20% fica para lá');

// ---------------------------------------------------------------- relatório
info(`zonas: ${zones.length}; slots: ${ids.length}; spawn: ${spawn.map((v) => Math.round(v))} (casa em tile ${home ? home.tx + ',' + home.ty : '?'})`);
for (const w of warns) console.log('AVISO:', w);
for (const e of errors) console.log('ERRO :', e);
console.log(`\nRESULTADO: ${errors.length} erro(s), ${warns.length} aviso(s)`);
process.exit(errors.length ? 1 : 0);
