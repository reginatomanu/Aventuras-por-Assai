'use strict';
// Mundo aberto — Aventuras por Assaí
// Mapa de todo o município em vista de cima (3/4), relógio com dia e noite, moradores,
// missões de cuidado (Corações da Comunidade), ônibus circular e portais para as fases.

const World = (() => {
  let MW = WORLD_MW, MH = WORLD_MH;   // mudam com a cena escolhida (setScene)
  const CH = 32, CHP = CH * TILE;
  const MIN_PER_FRAME = 10 / (7 * 60); // 10 minutos do jogo a cada 7 segundos
  const DAY_START = 6 * 60, DAY_END = 26 * 60; // 6:00 até 2:00
  const WEEK = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
  const SAVE_KEY = 'assai_world_v9';   // v9: um save por lugar (SAVE_KEY + '_' + cena)
  const saveKey = () => SAVE_KEY + '_' + CUR_SCENE;
  const OLD_SAVE_KEY = 'assai_world_v3';
  // Lugares já visitados em qualquer cena (o save de cada cena só conhece a própria): { matriz: 1, ikeda: 1, ... }
  const VISITED_KEY = 'assai_visited';
  const visitedPlaces = () => { const v = loadJSON(VISITED_KEY, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };

  let map = null, reserved = null, built = false;
  const objects = [], decals = [], zones = [], chunks = new Map();
  let npcs = [];
  let S = null; // estado salvo
  let pl = null; // jogador
  const cam = { x: 0, y: 0 };
  let actHeld = true, mapHeld = false, runToggle = false;
  let talkCooldownUntil = 0;   // performance.now() até quando a interação fica bloqueada depois de fechar um diálogo
  let talk = null, talkNpc = null, typeTimer = null, typing = false, choiceIdx = 0;
  let fade = 0, fadeTarget = 0, fadeCb = null;
  let zoneLabel = '', zoneTimer = 0, curZoneId = null;
  let trail = [];
  let parts = [];
  let showMap = false, miniCanvas = null;
  let prompt = null;
  let lightCanvas = null, lightCtx = null;
  let autosave = 0;
  let pendingStart = false;
  let viewing = false;
  let relief = null;      // altura do terreno (ver 'Relevo'); null = mapa plano
  let waterList = new Int32Array(0);   // tiles de água (brilho animado): evita varrer a tela inteira a cada quadro
  let solidGrid = null;   // grade espacial das caixas de colisão dos objetos (ver buildSolidGrid): blockedStatic só olha as células tocadas
  let session = 0;   // sobe a cada start()/leave(): timers de uma partida anterior (ex.: oferta de bônus) se invalidam sozinhos
  const tutiZoneCooldown = {};

  // ================= Construção do mapa =================
  const inb = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
  const mget = (x, y) => (inb(x, y) ? map[y * MW + x] : WT.FOREST);

  // Copa das árvores ocupa 3x3 tiles acima do tronco: reserva esse espaço para nada nascer dentro dela
  const CANOPY = { tree: [1, 2], palm: [1, 2], bush: [0, 1] };
  // kind.box(o) pode devolver um retângulo [x,y,w,h] ou uma lista [[x,y,w,h],...] (prédio com vão pisável, ex.: escadaria entre
  // dois muros). Aqui normalizamos uma única vez por objeto para lista e guardamos em o.boxC; quem lê caixa passa sempre por aqui.
  function objBoxes(o) {
    if (o.boxC !== undefined) return o.boxC;
    const b = o.kind.box ? o.kind.box(o) : null;
    return (o.boxC = !b || !b.length ? null : (Array.isArray(b[0]) ? b : [b]));
  }
  // retângulo que envolve todas as caixas (minimapa); com caixa única é a própria caixa, sem alocar
  function objBounds(o) {
    const L = objBoxes(o);
    if (!L) return null;
    if (L.length === 1) return L[0];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of L) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]); }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  // Mapa recomeçando do zero: nenhuma construção (casas, comércios, sítios, templos, igrejas, marcos) entra no mundo por ora.
  const NO_BUILDINGS = new Set(['house', 'shop', 'shopside', 'farmhouse', 'castle', 'church', 'church_w', 'chapel', 'tenrikyo', 'nitirem',
    'shoshinji', 'greenhouse', 'gym', 'ceep', 'watertower', 'torii', 'minitorii', 'cemwall', 'cemgate', 'grave', 'stand', 'busstop']);
  function addObj(k, tx, ty, props = {}) {
    if (NO_BUILDINGS.has(k)) return null;
    const kind = WORLD_KINDS[k];
    if (CANOPY[k]) {   // árvore, palmeira e arbusto nunca nascem na mata, na estrada, na água ou no barranco
      const tt = mget(tx, ty);
      if (WT_SOLID.has(tt) || isRoadT(tt)) return null;
    }
    if (CANOPY[k] && reserved && !props.dense) {   // dense: mata fechada, copas encostadas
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
      const x0 = Math.floor((o.k === 'farmhouse' ? o.x : o.x) / TILE);
      for (let y = ty - pd; y <= ty; y++) for (let x = x0; x < x0 + pw; x++) if (inb(x, y)) reserved[y * MW + x] = 1;
    }
    if (bl) {
      if (built) solidGrid = null;   // objeto com caixa criado depois do build() (hoje só itens, que não têm caixa): reconstrói a grade
      for (const b of bl) for (let y = Math.floor(b[1] / TILE); y <= Math.floor((b[1] + b[3] - 1) / TILE); y++)
        for (let x = Math.floor(b[0] / TILE); x <= Math.floor((b[0] + b[2] - 1) / TILE); x++) if (inb(x, y)) reserved[y * MW + x] = 1;
    } else if (inb(tx, ty)) reserved[ty * MW + tx] = 1;
    o.el = relief ? elevAt(o.x, o.y - 1) : 0;   // altura do chão sob o objeto (px de tela); objetos criados antes do relevo ganham a sua em initRelief()
    objects.push(o);
    return o;
  }

  // ================= Construções (js/world-buildings.js) =================
  // WORLD_BUILDINGS = [[tx, ty_base, w, d, tipo, seed, frente], ...]: pegada = [tx..tx+w-1] x [ty-d+1..ty] (em tiles), tipo 0 residência,
  // 1 comércio, 2 galpão, 3 decoração (sem porta); frente 0 S, 1 N, 2 E, 3 W. O modelo de cada uma vem de WORLD_BUILD.assign
  // (js/world-art-houses.js, sem vizinhos iguais); sem a arte nova, vale o modelo antigo ('house'/'shop'), só voltado para o sul.
  // Sem WORLD_BUILDINGS o mapa fica sem casas de quarteirão (o resto do jogo funciona igual).
  const bldStats = { total: 0, placed: 0, art: 0, legacy: 0, drop: { bad: 0, bounds: 0, terrain: 0, overlap: 0, slot: 0 } };
  const buildings = [];   // objetos criados a partir de WORLD_BUILDINGS (para a auditoria de portas e para o relevo)
  function legacyBuilding(r) {
    const K = WORLD_KINDS;
    if (r.type === 1 && K.shop && r.d === 4) return { k: 'shop', props: { w: r.w, seed: r.seed } };
    return { k: 'house', props: { w: r.w, d: r.d, seed: r.seed, garage: false, roof: r.type === 2 ? '#94a3b8' : undefined } };
  }
  function placeBuildings() {
    if (true || typeof WORLD_BUILDINGS === 'undefined' || !Array.isArray(WORLD_BUILDINGS)) return;
    const occ = new Uint8Array(MW * MH);   // só as pegadas das construções (o "reserved" inclui folgas e não serve para achar sobreposição)
    const lots = typeof WORLD_SLOTS === 'object' && WORLD_SLOTS ? Object.values(WORLD_SLOTS).map((s) => s.lot).filter(Boolean) : [];
    const recs = [];
    bldStats.total = WORLD_BUILDINGS.length;
    for (const b of WORLD_BUILDINGS) {
      if (!Array.isArray(b) || b.length < 7 || !b.slice(0, 7).every(isNum)) { bldStats.drop.bad++; continue; }
      const [tx, ty, w, d, type, seed, face] = b;
      if (!Number.isInteger(tx) || !Number.isInteger(ty) || w < 1 || d < 1 || w > 24 || d > 24 || type < 0 || type > 3 || face < 0 || face > 3) { bldStats.drop.bad++; continue; }
      const x0 = tx, x1 = tx + w - 1, y0 = ty - d + 1;
      if (x0 < 1 || y0 < 1 || x1 >= MW - 1 || ty >= MH - 2) { bldStats.drop.bounds++; continue; }
      if (lots.some((l) => x1 >= l[0] && x0 <= l[2] && ty >= l[1] && y0 <= l[3])) { bldStats.drop.slot++; continue; }
      let ok = true, over = false;
      for (let y = y0; y <= ty && ok; y++) for (let x = x0; x <= x1; x++) {
        const t = map[y * MW + x];
        if (WT_SOLID.has(t) || isRoadT(t) || t === WT.STAIRS) { ok = false; break; }
        if (occ[y * MW + x]) over = true;
      }
      if (!ok) { bldStats.drop.terrain++; continue; }
      if (over) { bldStats.drop.overlap++; continue; }
      for (let y = y0; y <= ty; y++) for (let x = x0; x <= x1; x++) occ[y * MW + x] = 1;
      recs.push({ tx, ty, w, d, type: Math.floor(type), face: Math.floor(face), seed: Math.floor(seed) >>> 0 });
    }
    let asg = null;
    if (typeof WORLD_BUILD === 'object' && WORLD_BUILD && typeof WORLD_BUILD.assign === 'function') {
      try { asg = WORLD_BUILD.assign(recs); } catch (e) { asg = null; }
      if (!Array.isArray(asg) || asg.length !== recs.length) asg = null;
    }
    recs.forEach((r, i) => {
      // famílias ainda sem arte (comércio, galpão, decoração) caem no modelo antigo em vez de virar uma residência
      const hasArt = asg && asg[i] && WORLD_KINDS[asg[i].k] && !(r.type > 0 && !(WORLD_BUILD.FAM && WORLD_BUILD.FAM[r.type] && WORLD_BUILD.FAM[r.type].length));
      const pick = hasArt ? asg[i] : legacyBuilding(r);
      if (hasArt) bldStats.art++; else bldStats.legacy++;
      const o = addObj(pick.k, r.tx, r.ty, { ...pick.props, face: pick.props.face !== undefined ? pick.props.face : r.face, bld: true, btype: r.type, bface: r.face });
      if (!o) return;
      // porta: tile logo FORA dela (a arte nova informa em o.doorTx/doorTy); a frente fica livre de objetos
      if (o.doorTx === undefined) {
        const fc = r.face, cx = r.tx + (r.w >> 1), cy = r.ty - (r.d >> 1);
        [o.doorTx, o.doorTy] = fc === 1 ? [cx, r.ty - r.d] : fc === 2 ? [r.tx + r.w, cy] : fc === 3 ? [r.tx - 1, cy] : [cx, r.ty + 1];
      }
      o.fpr = r;
      const dx = r.face === 2 ? 1 : r.face === 3 ? -1 : 0, dy = r.face === 0 ? 1 : r.face === 1 ? -1 : 0;
      for (let k = 0; k < 2; k++) { const x = o.doorTx + dx * k, y = o.doorTy + dy * k; if (inb(x, y)) reserved[y * MW + x] = 1; }
      buildings.push(o);
      bldStats.placed++;
    });
  }

  function build() {
    if (built) return;
    map = new Uint8Array(MW * MH);
    reserved = new Uint8Array(MW * MH);
    let seed = 20321932;
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const set = (x, y, t) => { if (inb(x, y)) map[y * MW + x] = t; };
    const m = {
      rnd,
      rand: (a, b) => a + Math.floor(rnd() * (b - a + 1)),
      fill: (t) => map.fill(t),
      set, get: mget,
      isFree: (x, y) => inb(x, y) && !reserved[y * MW + x],
      rect(x0, y0, x1, y1, t) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t); },
      ellipse(cx, cy, rx, ry, t, only) {
        for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
          const dx = (x - cx) / (rx + 0.5), dy = (y - cy) / (ry + 0.5);
          if (dx * dx + dy * dy <= 1 && (!only || only(x, y))) set(x, y, t);
        }
      },
      obj: addObj,
      decal(x0, y0, x1, y1, kind) { decals.push({ x: x0 * TILE, y: y0 * TILE, w: (x1 - x0 + 1) * TILE, h: (y1 - y0 + 1) * TILE, kind }); },
      // nome e rótulo curto seguem o idioma: zone_<id> / zone_short_<id> em i18n.js; sem chave, fica o texto em PT passado aqui
      zone(id, name, x0, y0, x1, y1, opts = {}) {
        const z = { id, x0, y0, x1, y1, ...opts };
        const pt = { name, short: opts.short };
        const tr = (key, fb) => { const v = t(key); return v === key ? fb : v; };
        Object.defineProperty(z, 'name', { enumerable: true, get: () => tr('zone_' + id, pt.name) });
        if (pt.short) Object.defineProperty(z, 'short', { enumerable: true, get: () => tr('zone_short_' + id, pt.short) });
        zones.push(z);
      },
      sidewalks(x0, y0, x1, y1) {
        const conv = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const t = mget(x, y);
          if (t !== WT.GRASS && t !== WT.MEADOW) continue;
          let near = false;
          for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (isRoadT(mget(x + dx, y + dy))) { near = true; break; }
          if (near) conv.push([x, y]);
        }
        for (const [x, y] of conv) set(x, y, WT.SIDEWALK);
      },
      lamp(tx, ty) {
        if (mget(tx, ty) !== WT.SIDEWALK || reserved[ty * MW + tx]) return;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = mget(tx + dx, ty + dy); if (t === WT.CROSS_H || t === WT.CROSS_V) return; }
        addObj('lamp', tx, ty);
      },
    };
    // As construções entram ANTES dos objetos do mapa: o terreno já está pintado aqui (decodeWorldMap é idempotente, buildAssaiMap
    // o repete), e árvores, postes, bancos e plaquinhas que vêm depois respeitam a área reservada (isFree) em vez de nascer na porta.
    if (typeof decodeWorldMap === 'function') decodeWorldMap(m);
    placeBuildings();
    buildAssaiMap(m);
    for (const n of WORLD_NPCS) {
      // nunca nascer dentro de prédio: procura o tile livre mais próximo
      const bad = (x, y) => reserved[y * MW + x] || WT_SOLID.has(mget(x, y)) || blockedStatic(...playerBox(x * TILE + 8, (y + 1) * TILE - 2));
      if (bad(n.x, n.y)) {
        outer: for (let d = 1; d < 12; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
          const x = n.x + dx, y = n.y + dy;
          if (inb(x, y) && !bad(x, y)) { n.x = x; n.y = y; break outer; }
        }
      }
    }
    npcs = WORLD_NPCS.map(makeNpc);
    built = true;
    if (typeof initRelief === "function") initRelief();   // depois de TODOS os objetos: o terreno se achata sob cada prédio e cada objeto guarda a sua altura (o.el)
  }
  // Estado inicial de um morador a partir da definição (WORLD_NPCS). Fonte única: build() cria com ela e resetNpcs() volta a ela.
  function makeNpc(n) {
    return { ...n, look: WORLD_LOOKS[n.id], hx: n.x * TILE + 8, hy: (n.y + 1) * TILE - 2, x: n.x * TILE + 8, y: (n.y + 1) * TILE - 2, dir: 0, lastH: 1, walkIdx: 0, walkT: 0, moving: false, wait: 60 + (n.x * 7) % 120, target: null };
  }
  // Os moradores são criados uma vez só; sem isto, "NOVO JOGO" na mesma sessão herdava posição, follow, guiding e casa da partida
  // anterior (ex.: Kiyoko já no templo fazia a missão "leve a Kiyoko ao templo" se cumprir sozinha). Mexe nos objetos existentes
  // (a identidade importa: talkNpc e diálogos guardam referências).
  function resetNpcs() {
    npcs.forEach((n, i) => {
      for (const k in n) delete n[k];
      Object.assign(n, makeNpc(WORLD_NPCS[i]));
    });
    talkNpc = null;
  }

  // ================= Estado salvo =================
  function newState() {
    const home = objects.find((o) => o.id === 'home');
    return {
      v: 1, x: home ? home.x + home.pw / 2 : ((WORLD_SPOTS.start || [MW >> 1])[0] * TILE + 8), y: home ? home.y + 10 : (((WORLD_SPOTS.start || [0, MH >> 1])[1] + 1) * TILE - 2), dir: 0, day: 1, min: DAY_START + 30,
      hearts: 0, score: 0, flags: {}, found: {}, bonus: {}, watered: {}, stages: {},
      q: {}, track: null, got: {},
      totalStars: 0, tookDamage: false,   // da sessão (game.js); 'character' só existe depois do primeiro save (ver normalizeSave)
    };
  }
  function hasSave() { return !!readSave(); }   // mesmo critério de start(): lixo no storage não mostra "Novo Jogo"
  function readSave() {
    const cur = loadJSON(saveKey(), null);
    return isObj(cur) && cur.v === 1 ? cur : null;   // recomeço (v5): saves antigos não valem no mapa novo
  }
  function save() {
    if (!S || !pl) return;
    S.x = pl.x; S.y = pl.y; S.dir = pl.dir; S.score = score;
    S.character = selectedCharacter; S.totalStars = totalStars; S.tookDamage = tookDamage;   // continuar volta com o mesmo personagem e as mesmas estrelas
    saveJSON(saveKey(), S);
  }

  // ================= Validação do save =================
  // O localStorage pode ter sido editado, truncado ou vir de outra versão: nada daqui pode lançar nem deixar o jogador preso.
  // Campo com tipo errado ou número inválido (NaN, null, texto, fora da faixa) volta ao valor padrão de newState().
  // Campo novo em S: acrescente em newState() E aqui, senão ele é descartado ao continuar.
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const intIn = (v, lo, hi, def) => (isNum(v) && v >= lo && v <= hi ? Math.floor(v) : def);
  // mapa { chave: 1 } só com chaves aceitas pelo filtro; o valor vira 1 (todos os usos são "existe?")
  function flagMap(v, keyOk) {
    const out = {};
    if (isObj(v)) for (const k of Object.keys(v)) if (k !== '__proto__' && v[k] && keyOk(k)) out[k] = 1;
    return out;
  }
  function normalizeSave(raw) {
    const d = newState(), r = isObj(raw) ? raw : {};
    const s = {
      v: 1, x: d.x, y: d.y,
      dir: intIn(r.dir, 0, 3, 0), day: intIn(r.day, 1, 100000, d.day),
      min: isNum(r.min) && r.min >= DAY_START && r.min < DAY_END ? r.min : d.min,
      hearts: intIn(r.hearts, 0, 99, 0), score: intIn(r.score, 0, 1e9, 0),
      flags: {}, found: flagMap(r.found, (k) => zones.some((z) => z.id === k)), bonus: flagMap(r.bonus, (k) => k.length <= 60),
      watered: flagMap(r.watered, (k) => objects.some((o) => o.k === 'plant' && o.id === k)),
      stages: {}, q: {}, track: typeof r.track === 'string' && qById(r.track) ? r.track : null, got: {},
      totalStars: intIn(r.totalStars, 0, 9999, 0), tookDamage: r.tookDamage === true,
    };
    if (isObj(r.flags)) for (const k of Object.keys(r.flags)) if (k !== '__proto__' && typeof r.flags[k] === 'boolean') s.flags[k] = r.flags[k];
    if (isObj(r.stages)) for (const k of Object.keys(r.stages)) if (Object.prototype.hasOwnProperty.call(STAGES, k) && intIn(r.stages[k], 0, 3, -1) >= 0) s.stages[k] = Math.floor(r.stages[k]);
    if (isObj(r.q)) for (const q of QUESTS) {
      const e = r.q[q.id];
      if (!isObj(e)) continue;   // entrada inválida: a missão volta a "não iniciada" (autoStartQuests/qAvailable a reavaliam)
      const done = e.done === true;
      s.q[q.id] = { step: done ? q.steps.length : intIn(e.step, 0, q.steps.length - 1, 0), done };
      if (isNum(e.t0) && e.t0 > 0) s.q[q.id].t0 = e.t0;   // início da missão (ms), para a meta de tempo do evento de pontos
    }
    if (isObj(r.got)) for (const k of Object.keys(r.got)) if (k !== '__proto__' && Array.isArray(r.got[k])) s.got[k] = r.got[k].filter((i) => Number.isInteger(i) && i >= 0 && i < 1000);
    if (isObj(r.ret) && isNum(r.ret.x) && isNum(r.ret.y)) s.ret = { x: r.ret.x, y: r.ret.y };
    if (intIn(r.bonusPlays, 0, 100000, -1) >= 0) s.bonusPlays = Math.floor(r.bonusPlays);
    if (r.character === 'male' || r.character === 'female') s.character = r.character;   // ausente = save antigo: o jogo mantém o personagem do menu
    // posição: NaN/null/fora do mapa/dentro de parede, água ou prédio vai para o ponto livre mais próximo (ou para casa)
    [s.x, s.y] = resolveSpot(r.x, r.y, [d.x, d.y]);
    return s;
  }
  // Os pés (caixa do jogador) cabem aqui? Dentro do mapa, sem tile sólido nem objeto bloqueante, e ligado ao resto do município
  function validSpot(x, y) {
    if (!isNum(x) || !isNum(y) || x < 0 || y < 0 || x >= MW * TILE || y >= MH * TILE) return false;
    if (blockedStatic(...playerBox(x, y))) return false;
    if (!reach) buildReach();
    return !!reach[Math.floor((y - 1) / TILE) * MW + Math.floor(x / TILE)];
  }
  function resolveSpot(x, y, home) {
    if (validSpot(x, y)) return [x, y];
    if (isNum(x) && isNum(y)) {   // número válido mas em lugar impossível: ponto livre mais próximo
      const sp = safeSpot(Math.max(0, Math.min(MW - 1, Math.floor(x / TILE))), Math.max(0, Math.min(MH - 1, Math.floor((y - 1) / TILE))));
      if (validSpot(sp[0], sp[1])) return sp;
    }
    if (validSpot(home[0], home[1])) return home;
    return WORLD_SPOTS.praca ? safeSpot(WORLD_SPOTS.praca[0], WORLD_SPOTS.praca[1]) : home;
  }
  function wipe() { try { localStorage.removeItem(saveKey()); localStorage.removeItem(OLD_SAVE_KEY); } catch (e) { /* sem storage */ } }

  // ================= Troca de lugar =================
  // Cada ponto turístico é uma cena própria (SCENES em cidade.js): trocar de cena desmonta o mapa, os objetos e os pedaços
  // desenhados, e o próximo build() monta a cena nova no tamanho dela.
  function setScene(id) {
    if (!SCENES[id] || (id === CUR_SCENE && built)) return;
    CUR_SCENE = id;
    MW = WORLD_MW = SCENES[id].w; MH = WORLD_MH = SCENES[id].h;
    built = false;
    objects.length = 0; decals.length = 0; zones.length = 0; buildings.length = 0;
    solidGrid = null;   // as caixas de colisão são da cena nova: sem isso, continuavam valendo as da cena anterior
    for (const c of chunks.values()) c.width = c.height = 0;
    chunks.clear();
    miniCanvas = null;
    for (const k in WORLD_SPOTS) delete WORLD_SPOTS[k];
  }

  // ================= Início / fim =================
  function start(fresh) {
    build();
    session++;
    resetNpcs();   // cada partida (novo jogo OU continuar) parte dos moradores originais; applyFlags reaplica o que o save diz
    const saved = fresh ? null : readSave();   // lixo no lugar do save (número, texto, array) = como se não existisse
    S = saved ? normalizeSave(saved) : newState();
    score = S.score || 0;
    lives = 3;
    pl = { x: S.x, y: S.y, dir: S.dir || 0, lastH: 1, walkIdx: 0, walkT: 0, moving: false };
    snapCam();
    trail = [];
    applyFlags();
    pendingStart = true;
    return !!saved;
  }

  // Liga o mundo (depois do diálogo de abertura)
  function begin() {
    closeAllModals();
    pendingStart = false;
    viewing = true;
    state = 'world';
    actHeld = true;
    $('hud').classList.add('hidden');
    $('world-hud').classList.remove('hidden');
    hudCacheW = {};
    updateHud(true);
    updateMobileControls();
    music();
    curZoneId = null;
    fade = 1; fadeTarget = 0;
    // Primeira vez: o Tuti já chega junto (como guia) e apresenta a rota "Cuidar de Pessoas"
    const tuti = npcById('tuti');
    if (tuti && !tuti.stay && !S.flags.tutiMet) {
      S.flags.tutiMet = true; S.flags.tutiGuiding = true;
      tuti.guiding = true; tuti.x = pl.x + 16; tuti.y = pl.y; tuti.dir = 1; tuti.lastH = -1;
      trail = [];
      // A flag tutiMet já foi gravada: se a apresentação se perdesse (pausa, mapa ou modal aberto nos 0,9 s), o Tuti nunca
      // mais a faria. Então espera o mundo ficar livre e tenta de novo; troca de partida (session) cancela.
      const mySession = session;
      const intro = () => {
        if (session !== mySession || !S || S.q.q1) return;
        if (state !== 'world' || fadeCb || anyModalOpen()) { setTimeout(intro, 300); return; }
        const q = qById('q1');
        if (q) { talkNpc = tuti; startQuest(q); say(q.steps[0].lines, { then: () => advanceQuest(q) }); }
      };
      setTimeout(intro, 900);
    }
  }

  function applyFlags() {
    for (const o of objects) if (o.k === 'item') o.gone = true;
    objects.splice(0, objects.length, ...objects.filter((o) => o.k !== 'item'));
    S.q = S.q || {}; S.got = S.got || {};
    autoStartQuests(true);   // saves antigos que já passaram da missão anterior
    for (const q of QUESTS) { const st = S.q[q.id]; if (st && !st.done) spawnStepItems(q, st.step); }
    if (!S.track) S.track = nextMainId();
    const kiy = npcById('kiyoko');
    if (kiy && S.q.q2 && (S.q.q2.done || S.q.q2.step >= 2) && WORLD_SPOTS.kiyokoTemple) {
      const [kx, ky] = WORLD_SPOTS.kiyokoTemple; kiy.x = kiy.hx = kx * TILE + 8; kiy.y = kiy.hy = (ky + 1) * TILE - 2;
    }
    const tuti = npcs.find((x) => x.id === 'tuti');
    if (tuti) {
      tuti.guiding = !tuti.stay && !!S.flags.tutiGuiding;   // o Tuti das cenas fica parado (stay) e nunca segue
      if (tuti.guiding) {
        tuti.x = pl.x - 14; tuti.y = pl.y + 1; tuti.dir = 2; tuti.lastH = 1;
      } else if (!S.flags.tutiMet && !tuti.stay) {   // o Tuti das cenas (stay) fica no lugar dele, longe dos portais
        // Na primeira chegada à cidade, Tuti espera logo em frente à casa para dar as boas-vindas e guiar o jogador
        tuti.x = pl.x + 18; tuti.y = pl.y + 1; tuti.hx = tuti.x; tuti.hy = tuti.y; tuti.dir = 1; tuti.lastH = -1;
      }
    }
  }

  function leave() {
    session++;
    if (talk) closeTalk(false);
    talkNpc = null;
    showMap = false;
    $('place-modal').classList.add('hidden');
    save();
    viewing = false;
    pendingStart = false;
    fadeCb = null; fadeTarget = 0;   // uma transição pendente não pode sobreviver à volta ao menu (busy() travaria a próxima partida)
    $('world-hud').classList.add('hidden');
  }
  function isViewing() { return viewing; }
  // true entre pedir uma transição (fadeTo) e ela acontecer: pausa, mapa e quadro ficam bloqueados nesse intervalo
  function busy() { return !!fadeCb; }
  function isActive() { return state === 'world' || state === 'talk' || state === 'worldmap'; }
  function pending() { return pendingStart; }


  // ================= Missões (dados em js/quests.js) =================
  const qById = (id) => QUESTS.find((q) => q.id === id);
  const npcById = (id) => npcs.find((n) => n.id === id);
  function qState(id) { return S.q[id] || null; }
  function qAvailable(q) {
    if (S.q[q.id]) return false;
    if (q.main) {
      const prev = QUESTS.filter((x) => x.main && x.chapter < q.chapter);
      return prev.every((x) => S.q[x.id] && S.q[x.id].done);
    }
    return !q.unlock || (S.q[q.unlock] && S.q[q.unlock].done);
  }
  function nextMainId() {
    const q = QUESTS.find((x) => x.main && !(S.q[x.id] && S.q[x.id].done));
    return q ? q.id : null;
  }
  function curStep(q) { const st = S.q[q.id]; return st && !st.done ? q.steps[st.step] : (!st ? q.steps[0] : null); }
  // Missões cujo primeiro passo não é uma conversa (ex.: "volte à praça") começam sozinhas assim que ficam disponíveis
  function autoStartQuests(quiet) {
    for (const q of QUESTS) {
      if (!qAvailable(q) || (q.steps[0] && q.steps[0].talk)) continue;
      if (quiet) { S.q[q.id] = { step: 0, done: false, t0: Date.now() }; if (!S.track || !qById(S.track) || (S.q[S.track] && S.q[S.track].done)) S.track = q.id; }
      else startQuest(q);
    }
  }
  function startQuest(q) {
    S.q[q.id] = { step: 0, done: false, t0: Date.now() };
    // Missão secundária não rouba o rastreamento de uma principal em andamento (antes a seta e o HUD sumiam da história
    // ao aceitar um favor); o jogador pode rastreá-la pelo quadro de missões.
    const tr = S.track && qById(S.track), trActive = !!(tr && tr.main && !(S.q[tr.id] && S.q[tr.id].done));
    if (q.main || !trActive) S.track = q.id;
    toast(`${lucideSvg('star')} <b>${q.main ? t('w_q_main') : t('w_q_side')}</b> ${q.title}`);
    save(); updateHud(true);
  }
  function spawnStepItems(q, stepIdx) {
    const st = q.steps[stepIdx];
    if (!st || !st.collect) return;
    const key = q.id + ':' + stepIdx;
    const got = S.got[key] || [];
    const pts = questItemSpots(q, stepIdx);
    pts.forEach(([x, y], i) => {
      if (got.includes(i) || objects.some((o) => o.qkey === key && o.idx === i)) return;
      if (st.collect === 'planta') return;   // plantas do templo já existem no mapa
      addObj('item', x, y, { item: st.collect, qkey: key, idx: i, id: key + ':' + i, var: i % 3 });
    });
  }
  function questItemSpots(q, stepIdx) {
    const st = q.steps[stepIdx];
    if (st.collect === 'lixo') return WORLD_TRASH.slice(0, st.n);
    if (st.collect === 'planta') return objects.filter((o) => o.k === 'plant').slice(0, st.n).map((o) => [o.tx, o.ty]);
    const z = zones.find((zz) => zz.id === st.near);
    if (!z) return [];
    // pontos livres espalhados pela zona (determinísticos)
    const out = [];
    const cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2;
    for (let i = 0; out.length < st.n && i < 400; i++) {
      const a = i * 2.399, r = 3 + (i % 7) * 1.4;
      const x = Math.round(cx + Math.cos(a) * r * 1.4), y = Math.round(cy + Math.sin(a) * r);
      const tt = mget(x, y);
      if (WT_SOLID.has(tt) || isRoadT(tt) || reserved[y * MW + x]) continue;
      if (out.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) < 4)) continue;
      out.push([x, y]);
    }
    return out;
  }
  function tutiSays(text) {
    const tuti = npcById('tuti');
    if (tuti && tuti.guiding && text) toast(`<img class="toast-face" src="assets/portrait-tuti-foto.png?v=2" alt=""> <b>Tuti:</b> ${text}`);
  }
  function advanceQuest(q) {
    const st = S.q[q.id];
    st.step++;
    if (st.step >= q.steps.length) { finishQuest(q); return; }
    if (S.track === q.id) setTimeout(() => tutiSays(questStepText(q)), 400);
    spawnStepItems(q, st.step);
    const nx = q.steps[st.step];
    if (nx.follow) { const n = npcById(nx.follow); if (n) { n.follow = true; trail = []; } }
    save(); updateHud(true);
  }
  function finishQuest(q) {
    const st = S.q[q.id];
    st.done = true;
    const rw = q.reward || {};
    for (let i = 0; i < (rw.hearts || 0); i++) heart(q.id);
    if (rw.score) { score += rw.score; popW(pl.x, pl.y - 40, '+' + rw.score); }
    // Evento de pontos: a missão inteira (não cada item coletado). t0 = quando começou (tempo real; só serve como mínimo plausível)
    reportPoints('quest', q.id, rw.score || 0, { steps: q.steps.length, seconds: st.t0 ? Math.max(0, Math.round((Date.now() - st.t0) / 1000)) : null });
    Audio8.sfx.achievement();
    toast(`${lucideSvg('heart')} <b>${t('w_q_done')}</b> ${q.title}`);
    if (S.track === q.id) S.track = nextMainId();
    autoStartQuests(false);
    save(); updateHud(true);
    const nx = qById(S.track);
    if (nx && !q.bonus) setTimeout(() => tutiSays(t('w_tuti_next', { q: nx.title })), 1400);
    if (q.bonus) { const ses = session; setTimeout(() => offerBonus(q, ses), 600); }
  }
  // Ao fim de algumas missões: fase de plataforma bônus (pontos extras)
  // Espera o mundo livre (fala, pausa e mapa terminam sozinhos), mas desiste se o jogador saiu ao menu ou começou outra partida
  // (session mudou): antes sondava a cada 400 ms para sempre e podia oferecer o bônus de um jogo anterior.
  function offerBonus(q, ses) {
    if (ses !== session || !STAGES.B) return;   // a fase bônus saiu do jogo (as missões também estão fora por enquanto)
    if (state !== 'world') { setTimeout(() => offerBonus(q, ses), 400); return; }
    talkNpc = null;
    say([t('w_bonus_offer')], { speaker: t('w_bonus_title'), portrait: '', choices: [[t('w_bonus_go'), () => enterStage('B')], [t('w_portal_no'), null]] });
  }
  // Conversa com um morador: avança missão ativa, oferece missão nova ou bate papo
  function talkTo(n) {
    // 1) passo "talk" de uma missão ativa com este morador
    for (const q of QUESTS) {
      const st = S.q[q.id];
      if (!st || st.done) continue;
      const step = q.steps[st.step];
      if (step && step.talk === n.id) {
        say(step.lines, { then: () => advanceQuest(q) });
        return true;
      }
    }
    // 2) missão disponível que começa com este morador
    const avail = QUESTS.filter((q) => qAvailable(q) && q.steps[0].talk === n.id);
    if (avail.length) {
      const q = avail.find((x) => x.main) || avail[0];
      say([...q.steps[0].lines], {
        choices: [[t('w_q_accept'), () => { startQuest(q); advanceQuest(q); }], [t('w_q_later'), null]],
      });
      return true;
    }
    // 3) bate-papo
    const lines = NPC_CHAT[n.id];
    if (lines) { say(lines[(S.day + n.id.length + Math.floor(S.min / 60)) % lines.length]); return true; }
    return false;
  }
  // Onde fica o objetivo atual (em pixels) para a seta-guia e o mapa
  function questTarget(qid) {
    const q = qById(qid);
    if (!q) return null;
    const st = S.q[q.id];
    const step = st ? q.steps[st.step] : q.steps[0];
    if (!step) return null;
    if (step.talk) {
      const n = npcById(step.talk);
      if (n) return { x: n.x, y: n.y - 12, label: n.name };
    }
    if (step.follow) { const z = zones.find((zz) => zz.id === step.to); if (z) return zoneCenter(z); }
    if (step.goto) { const z = zones.find((zz) => zz.id === step.goto); if (z) return zoneCenter(z); }
    if (step.use) {
      const o = objects.find((oo) => oo.k === step.use || oo.id === step.use);
      if (o) return { x: o.x, y: o.y - 10, label: step.text };
    }
    if (step.collect && st) {
      const key = q.id + ':' + st.step;
      const it = step.collect === 'planta'
        ? objects.find((o) => o.k === 'plant' && !S.watered[o.id])
        : objects.find((o) => o.qkey === key);
      if (it) return { x: it.x, y: it.y - 6, label: step.text };
    }
    return null;
  }
  function zoneCenter(z) { return { x: ((z.x0 + z.x1) / 2) * TILE + 8, y: ((z.y0 + z.y1) / 2) * TILE + 8, label: z.name }; }
  function questStepText(q) {
    const st = S.q[q.id];
    if (!st) return q.desc;
    const step = q.steps[st.step];
    if (!step) return '';
    if (step.text) {
      if (step.collect) {
        const key = q.id + ':' + st.step;
        const n = step.collect === 'planta' ? Object.keys(S.watered).length : (S.got[key] || []).length;
        return `${step.text} ${n}/${step.n}`;
      }
      return step.text;
    }
    const n = step.talk && npcById(step.talk);
    return n ? t('w_q_talk', { n: n.name.split(',')[0] }) : '';
  }
  // Passos automáticos (chegar num lugar, acompanhar alguém)
  function checkQuestSteps() {
    for (const q of QUESTS) {
      const st = S.q[q.id];
      if (!st || st.done) continue;
      const step = q.steps[st.step];
      if (!step) continue;
      if (step.goto) {
        const z = zones.find((zz) => zz.id === step.goto);
        // S.min vai de 6:00 a 26:00 (o dia de jogo passa da meia-noite); com "% 24" a 1h virava 1 e "depois das 17h" falhava de 0h as 2h
        const h = S.min / 60;
        if (z && inZone(z, pl.x, pl.y) && (!step.after || h >= step.after)) { burstW(pl.x, pl.y - 20, 12, ['#ffd84d', '#ffffff']); advanceQuest(q); }
      } else if (step.follow) {
        const n = npcById(step.follow);
        const z = zones.find((zz) => zz.id === step.to);
        if (n && !n.follow) { n.follow = true; trail = []; }
        if (n && z && inZone(z, n.x, n.y)) { n.follow = false; n.hx = n.x; n.hy = n.y; advanceQuest(q); }
      }
    }
  }
  function inZone(z, x, y) { const tx = x / TILE, ty = y / TILE; return tx >= z.x0 && tx <= z.x1 + 1 && ty >= z.y0 && ty <= z.y1 + 1; }
  // Passo "use": interagir com um objeto
  function questUse(o) {
    for (const q of QUESTS) {
      const st = S.q[q.id];
      if (!st || st.done) continue;
      const step = q.steps[st.step];
      if (step && step.use && (o.k === step.use || o.id === step.use)) {
        Audio8.sfx.coin(); burstW(o.x, o.y - 14, 10, ['#93c5fd', '#e0f2fe', '#fde047']);
        say(step.text + ' ✔', { speaker: '', portrait: '', then: () => advanceQuest(q) });
        return true;
      }
    }
    return false;
  }
  function questCollect(o) {
    const q = QUESTS.find((qq) => o.qkey && o.qkey.startsWith(qq.id + ':'));
    if (!q) return;
    const st = S.q[q.id];
    S.got[o.qkey] = S.got[o.qkey] || [];
    S.got[o.qkey].push(o.idx);
    const step = q.steps[st.step];
    popW(o.x, o.y - 14, '+50'); score += 50;
    if (S.got[o.qkey].length >= step.n) { toast(`${lucideSvg('star')} ${step.text} ✔`); advanceQuest(q); }
  }

  // ================= Utilidades da API para os diálogos =================
  const dayIdx = () => (S.day + 1) % 7; // dia 1 = terça-feira
  const hourNow = () => Math.floor(S.min / 60) % 24;

  function heart(id) {
    S.hearts = Math.min(5, (S.hearts || 0) + 1);
    score += 500;
    reportPoints('heart', id);
    Audio8.sfx.achievement();
    toast(`${lucideSvg('heart')} <b>${t('w_heart_got')}</b> ${S.hearts}/5`);
    burstW(pl.x, pl.y - 30, 18, ['#e11d48', '#fecdd3', '#ffffff']);
    unlock('heart');
    if (S.hearts >= 5) unlock('hearts5');
    save();
  }

  // API que os diálogos (WORLD_TALK em world-data.js) usam
  const api = {
    get isJose() { return selectedCharacter === 'male'; },
    get hearts() { return S.hearts || 0; },
    get day() { return S.day; },
    say: (lines, opts) => say(lines, opts),
    heart,
    bonus: (k, n) => { if (S.bonus[k]) return; S.bonus[k] = 1; score += n; toast(`${lucideSvg('star')} ${t('w_duo_bonus')} +${n}`); },
    stageStars: (id) => S.stages[id] || 0,
    visited: (id) => !!visitedPlaces()[id] || !!S.found[id],
    // o Tuti contou a história do lugar: conta para o carimbo do passaporte
    heardStory: () => { if (typeof markPassport === 'function') { markPassport(CUR_SCENE, 'story'); passportCheck(); } },
    isGuiding: () => { const n = npcs.find((x) => x.id === 'tuti'); return !!(n && n.guiding); },
    guideToggle: () => {
      const n = npcs.find((x) => x.id === 'tuti');
      if (!n) return false;
      n.guiding = !n.guiding;
      S.flags.tutiGuiding = n.guiding;
      S.flags.tutiMet = true;
      if (n.guiding) trail = [];
      else { n.hx = n.x; n.hy = n.y; n.target = null; }
      save();
      return n.guiding;
    },
    guideTo: (spotKey, arrivalLine) => {
      const pt = WORLD_SPOTS[spotKey];
      if (!pt) return;
      const tuti = npcs.find((x) => x.id === 'tuti');
      S.flags.tutiMet = true;
      S.flags.tutiGuiding = true;
      Audio8.sfx.select();
      fadeTo(() => {
        [pl.x, pl.y] = safeSpot(pt[0], pt[1]); pl.dir = 0;
        if (tuti) { tuti.guiding = true; tuti.x = pl.x + 14; tuti.y = pl.y; tuti.dir = 1; tuti.lastH = -1; }
        for (const n of npcs) if (n.follow) { n.x = pl.x - 12; n.y = pl.y; }
        trail = [];
        snapCam();
        checkZone();
        save();
      }, () => {
        if (arrivalLine && tuti) { talkNpc = tuti; say(arrivalLine); }
      });
    },
    chapters: () => showChapters(),
    questTip: () => {
      const q = qById(S.track) || qById(nextMainId());
      if (!q) return null;
      const st = S.q[q.id];
      return [`${q.main ? t('w_q_main') : t('w_q_side')}: ${q.title}`, st ? questStepText(q) : q.desc, t('w_q_follow_arrow')];
    },
  };

  // ================= Diálogo =================
  function say(lines, opts = {}) {
    if (typeof lines === 'string') lines = [lines];
    if (talk) { talk.queue = talk.queue || []; talk.queue.push([lines, opts]); return; }
    talk = { lines, opts, i: 0 };
    state = 'talk';
    updateMobileControls();
    showLine();
  }

  function speakerInfo() {
    const o = talk.opts;
    if (o.speaker !== undefined) return { name: o.speaker, img: o.portrait || '' };
    if (talkNpc) return { name: talkNpc.name, img: wcPortrait(talkNpc.id, talkNpc.look) };
    const jose = selectedCharacter === 'male';
    return { name: jose ? 'José' : 'Sakura', img: jose ? 'assets/portrait-jose.png?v=32' : 'assets/portrait-sakura.png?v=32' };
  }

  function showLine() {
    const box = $('dialogue-box');
    box.classList.remove('hidden');
    box.classList.add('world-talk');
    const sp = speakerInfo();
    $('dialogue-speaker').textContent = String(sp.name).toUpperCase();
    const med = box.querySelector('.dialogue-medallion');
    med.classList.toggle('hidden', !sp.img);
    if (sp.img) $('dialogue-avatar-img').src = sp.img;
    const full = talk.lines[talk.i];
    const last = talk.i === talk.lines.length - 1;
    const ch = $('dialogue-choices');
    ch.innerHTML = '';
    ch.classList.add('hidden');
    $('btn-dialogue-ok').classList.remove('hidden');
    $('btn-dialogue-ok').querySelector('span').textContent = last && !talk.opts.choices ? t('w_close') : t('w_next');
    Audio8.sfx.talk();
    if (typeTimer) clearInterval(typeTimer);
    typing = true;
    let i = 0;
    $('dialogue-text').textContent = '';
    typeTimer = setInterval(() => {
      i += 2;
      $('dialogue-text').textContent = full.slice(0, i);
      if (i >= full.length) finishTyping();
    }, 22);
  }

  function finishTyping() {
    if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
    typing = false;
    if (!talk) return;
    $('dialogue-text').textContent = talk.lines[talk.i];
    const last = talk.i === talk.lines.length - 1;
    if (last && talk.opts.choices) {
      const ch = $('dialogue-choices');
      ch.innerHTML = '';
      talk.opts.choices.forEach(([label], idx) => {
        const b = document.createElement('button');
        b.className = 'chip-btn choice-btn' + (idx === 0 ? ' sel' : '');
        b.textContent = label;
        b.addEventListener('click', () => choose(idx));
        ch.appendChild(b);
      });
      choiceIdx = 0;
      ch.classList.remove('hidden');
      $('btn-dialogue-ok').classList.add('hidden');
    }
  }

  function moveChoice(d) {
    const bs = $('dialogue-choices').querySelectorAll('button');
    if (!bs.length) return;
    choiceIdx = (choiceIdx + d + bs.length) % bs.length;
    bs.forEach((b, i) => b.classList.toggle('sel', i === choiceIdx));
    Audio8.sfx.select();
  }

  function choose(idx) {
    if (!talk || !talk.opts.choices) return;
    const fn = talk.opts.choices[idx][1];
    const npc = talkNpc;
    closeTalk();
    talkNpc = npc;
    if (fn) fn();
  }

  function advance() {
    if (!talk) return;
    if (typing) { finishTyping(); return; }
    if (talk.i === talk.lines.length - 1 && talk.opts.choices) { choose(choiceIdx); return; }
    talk.i++;
    if (talk.i < talk.lines.length) showLine();
    else closeTalk(true);
  }

  function closeTalk(runThen) {
    if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
    const cur = talk;
    talk = null;
    const box = $('dialogue-box');
    box.classList.add('hidden');
    box.classList.remove('world-talk');
    box.querySelector('.dialogue-medallion').classList.remove('hidden');
    $('btn-dialogue-ok').classList.remove('hidden');
    $('btn-dialogue-ok').querySelector('span').textContent = t('dialogue_ok');
    $('dialogue-choices').classList.add('hidden');
    if (state === 'talk') state = 'world';
    actHeld = true;
    talkCooldownUntil = performance.now() + 250;   // Enter/toque repetido para passar a fala não pode reabrir a conversa
    consumeKeys('Space', 'Enter', 'KeyE');
    if (runThen && cur && cur.opts.then) cur.opts.then();
    if (cur && cur.queue && cur.queue.length && !talk) {
      const [l, o] = cur.queue.shift();
      const rest = cur.queue;
      say(l, o);
      if (talk) talk.queue = rest;
    }
    updateMobileControls();
  }

  // ================= Interações =================
  function sayPlaque(id) {
    let p = WORLD_PLAQUES[id];
    if (p && !Array.isArray(p)) p = p[LANG] || p.pt;   // placas das cenas: { pt, en, es } com [título, linhas...]
    if (!p) return;
    talkNpc = null;
    say(p.slice(1), { speaker: p[0], portrait: '' });
    if (id.startsWith('pl_') && typeof markPassport === 'function') { markPassport(id.slice(3), 'story'); passportCheck(); }
  }

  // Passaporte de Assaí (game.js): avisa carimbos novos e, quando o último sai, o Tuti comemora e abre o passaporte.
  // Usa say(), que enfileira: a comemoração vem depois da fala que estiver aberta.
  function passportCheck() {
    if (typeof collectNewStamps !== 'function' || !collectNewStamps()) return;
    unlock('passport');
    burstW(pl.x, pl.y - 30, 24, ['#ffd84d', '#ffffff', '#c81e1e', '#0055a4']);
    say(t('pp_final').split('|'), { speaker: t('w_tuti_name'), portrait: 'assets/portrait-tuti-foto.png?v=2', then: () => openPassport() });
  }
  // Depois de uma fase ou do minigame: espera o mundo ficar livre (fade, modal, fala) para checar o passaporte
  function passportCheckWhenFree() {
    const mySession = session;
    const go = () => {
      if (session !== mySession) return;
      if (state !== 'world' || fadeCb || anyModalOpen()) { setTimeout(go, 300); return; }
      passportCheck();
    };
    setTimeout(go, 600);
  }

  function showChapters() {
    const lines = WORLD_CHAPTERS.map((c) => c[0]);
    const choices = WORLD_CHAPTERS.map((c, i) => [c[0].split(' (')[0], () => {
      const extra = [];
      if (selectedCharacter === 'female' && i < 2) extra.push(t('w_sakura_reads'));
      say([c[1], ...extra, t('w_chapter_soon')], { speaker: c[0], portrait: '' });
      if (selectedCharacter === 'female' && i < 2) api.bonus('painel_' + i, 100);
    }]);
    choices.push([t('close'), null]);
    say([t('w_panels')], { speaker: 'Memorial', portrait: '', choices });
    void lines;
  }

  function busMenu(fromStop) {
    if (S.min >= 22 * 60) { say(t('w_bus_closed'), { speaker: t('w_bus'), portrait: '' }); return; }
    const opts = [];
    for (const z of zones) {
      if (!z.bus || z.bus === fromStop || !S.found[z.id]) continue;
      opts.push([WORLD_BUS[z.bus], () => travel(z.bus)]);
    }
    if (!opts.length) { say(t('w_bus_none'), { speaker: t('w_bus'), portrait: '' }); return; }
    opts.push([t('close'), null]);
    say([t('w_bus_where')], { speaker: t('w_bus'), portrait: '', choices: opts });
  }

  function travel(stop) {
    const o = objects.find((x) => x.k === 'busstop' && x.stop === stop);
    if (!o) return;
    Audio8.sfx.select();
    fadeTo(() => {
      [pl.x, pl.y] = safeSpot(Math.floor(o.x / TILE), Math.floor(o.y / TILE) + 1); pl.dir = 0;
      S.min = Math.min(DAY_END - 10, S.min + 30);
      for (const n of npcs) if (n.follow || n.guiding) { n.x = pl.x - (n.guiding ? -14 : 10); n.y = pl.y; }
      trail = [];
      snapCam();
      save();
    });
  }

  function sleepAsk() {
    talkNpc = null;
    say([t('w_home')], { speaker: t('w_home_title'), portrait: '', choices: [[t('w_sleep_yes'), () => sleep(false)], [t('w_sleep_no'), null]] });
  }

  // Põe o guia (Tuti) ao lado do jogador e refaz o rastro depois de qualquer reposicionamento do jogador (dormir, voltar de fase).
  // Sem isto o guia ficava onde estava (centenas de pixels longe) e, ao andar, pulava para o rastro antigo. O rastro nasce com os 30
  // passos de atraso que updateNpcs usa, indo do "assento" até o jogador, para o guia deslizar até o caminho em vez de saltar.
  function seatGuide() {
    trail = [];
    const g = npcs.find((n) => n.guiding);
    if (!g) return;
    g.x = pl.x + 14; g.y = pl.y; g.dir = 1; g.lastH = -1;
    for (let i = 0; i < 30; i++) { const f = i / 29; trail.push([g.x + (pl.x - g.x) * f, g.y + (pl.y - g.y) * f, 1, -1]); }
  }

  function sleep(passedOut) {
    fadeTo(() => {
      newDay();
      const home = objects.find((o) => o.id === 'home');
      if (home) { pl.x = home.x + home.pw / 2; pl.y = home.y + 10; pl.dir = 0; }
      seatGuide();
      snapCam();
      save();
    }, () => {
      toast(`${lucideSvg('star')} ${t(passedOut ? 'w_passed_out' : 'w_new_day')} · ${WEEK[dayIdx()]} ${S.day}`);
    });
  }

  function newDay() {
    S.day++;
    S.min = DAY_START;
    for (const n of npcs) { n.follow = false; if (!n.guiding) { n.x = n.hx; n.y = n.hy; } n.at = null; }

    music();
  }

  function interact(target) {
    if (!target) return;
    if (target.npc) {
      const n = target.npc;
      talkNpc = n;
      n.dir = [3, 2, 1, 0][pl.dir];
      if (n.dir === 1) n.lastH = -1; else if (n.dir === 2) n.lastH = 1;
      const fn = WORLD_TALK[n.id];
      if (n.id !== 'tuti' && talkTo(n)) return;
      if (n.id === 'tuti') {
        // o Tuti também avança missões em que ele é o interlocutor
        const q = QUESTS.find((qq) => { const st = S.q[qq.id]; return st && !st.done && qq.steps[st.step] && qq.steps[st.step].talk === 'tuti'; })
          || QUESTS.find((qq) => qAvailable(qq) && qq.steps[0].talk === 'tuti');
        if (q) { talkTo(n); return; }
      }
      if (fn) fn(api); else say('...');
      return;
    }
    const o = target.obj;
    talkNpc = null;
    const act = o.act || o.kind.act;
    if (o.id === 'home') { sleepAsk(); return; }
    if (o.id !== 'memorial' && questUse(o)) return;
    if (o.id === 'memorial') {
      const closed = dayIdx() === 1 || S.min < 9 * 60 || S.min >= 17 * 60;
      if (closed) { say(t('w_memorial_closed'), { speaker: 'Memorial', portrait: '' }); return; }
      showChapters(); return;
    }
    switch (act) {
      case 'read': sayPlaque(o.id); break;
      case 'fountain':
        if (questUse(o)) break;
        say(t('w_fountain'), { speaker: t('w_fountain_title'), portrait: '' });
        break;
      case 'plant': {
        if (S.watered[o.id]) { say(t('w_plant_ok'), { speaker: '', portrait: '' }); break; }
        const qq = QUESTS.find((q) => { const st = S.q[q.id]; return st && !st.done && q.steps[st.step] && q.steps[st.step].collect === 'planta'; });
        if (qq) {
          S.watered[o.id] = 1; Audio8.sfx.coin(); burstW(o.x, o.y - 8, 10, ['#60a5fa', '#bfdbfe', '#86efac']);
          const step = qq.steps[S.q[qq.id].step];
          if (Object.keys(S.watered).length >= step.n) { say(t('w_garden_done'), { speaker: '', portrait: '' }); advanceQuest(qq); }
          updateHud(true); save();
        } else say(t('w_plant_dry'), { speaker: '', portrait: '' });
        break;
      }
      case 'bin':
        say(t('w_bin'), { speaker: '', portrait: '' });
        break;
      case 'board': showBoard(); break;
      case 'totem':
        say([t('w_totem')], { speaker: t('w_totem_title'), portrait: '', choices: [[t('w_totem_save'), () => scorePanelFromWorld()], [t('close'), null]] });
        break;
      case 'bus': busMenu(o.stop); break;
      case 'portal': {
        if (o.mini) {
          say([t('w_mini_' + o.mini)], { speaker: t('mg_' + o.mini.slice(0, 4) + '_title'), portrait: '', choices: [[t('w_portal_go'), () => enterMini(o.mini)], [t('w_portal_no'), null]] });
          break;
        }
        const key = 'stage' + o.stage;
        const best = S.stages[o.stage] ? ` (${S.stages[o.stage]}★)` : '';
        say([t('w_portal', { name: t(key) }) + best], { speaker: `${t('stage_word')} ${STAGES[o.stage].code}`, portrait: '', choices: [[t('w_portal_go'), () => enterStage(o.stage)], [t('w_portal_no'), null]] });
        break;
      }
      default:
        if (questUse(o)) break;
        if (o.id === 'matriz') sayPlaque('pl_matriz');
        else if (o.id === 'shoshinji') sayPlaque('pl_shoshinji');
        else if (o.id === 'tenrikyo') sayPlaque('pl_tenrikyo');
        else if (o.id === 'ceep') sayPlaque('pl_valedosol');
        else if (o.id === 'nitirem') sayPlaque('pl_nitirem');
        else if (o.id === 'sino') {
          Audio8.sfx.secret(); say(t('w_bell'), { speaker: '', portrait: '' });
          if (typeof markPassport === 'function') { markPassport('budista', 'gesture'); passportCheck(); }
        }
    }
  }

  function showBoard() {
    if (fadeCb) return;   // em transição (fade) o HUD não abre painéis
    renderQuestBoard();
    $('quest-modal').classList.remove('hidden');
    state = 'worldmap';
    Audio8.sfx.select();
  }
  function renderQuestBoard() {
    const ul = $('qb-list');
    ul.innerHTML = '';
    const groups = [[t('w_q_main_route'), QUESTS.filter((q) => q.main)], [t('w_q_side_plural'), QUESTS.filter((q) => !q.main)]];
    for (const [title, list] of groups) {
      const h = document.createElement('h3'); h.className = 'qb-group'; h.textContent = title; ul.appendChild(h);
      for (const q of list) {
        const st = S.q[q.id];
        const avail = qAvailable(q);
        const locked = !st && !avail;
        const card = document.createElement('div');
        card.className = 'qb-card' + (st && st.done ? ' done' : '') + (locked ? ' locked' : '') + (S.track === q.id ? ' tracked' : '');
        const giver = q.giver === 'tuti' ? 'Tuti' : (NPC_CAST[q.giver] ? NPC_CAST[q.giver].name : '');
        const status = st && st.done ? t('w_q_status_done') : st ? questStepText(q) : locked ? t('w_q_status_locked') : t('w_q_status_new', { n: giver.split(',')[0] });
        const rw = q.reward || {};
        card.innerHTML = `<div class="qb-top"><span class="qb-title">${q.main ? q.chapter + '. ' : ''}${locked ? '???' : q.title}</span>${rw.hearts ? `<span class="qb-rw">${'♥'.repeat(rw.hearts)}</span>` : ''}${q.bonus ? '<span class="qb-rw qb-bonus">★ BÔNUS</span>' : ''}</div>`
          + `<p class="qb-desc">${locked ? t('w_q_locked_desc') : q.desc}</p><p class="qb-status">${status}</p>`;
        if (!locked && !(st && st.done)) {
          const b = document.createElement('button');
          b.className = 'chip-btn qb-track';
          b.textContent = S.track === q.id ? t('w_q_tracking') : t('w_q_track');
          b.addEventListener('click', () => { S.track = q.id; save(); updateHud(true); renderQuestBoard(); });
          card.appendChild(b);
        }
        ul.appendChild(card);
      }
    }
  }
  function closeBoard() { $('quest-modal').classList.add('hidden'); if (state === 'worldmap') state = 'world'; }

  function scorePanelFromWorld() {
    save();
    showScorePanel(t('w_totem_title'), t('w_score_msg'), true);
  }

  // ================= Fases (desafios dentro dos locais) =================
  function enterStage(id) {
    save();
    S.ret = { x: pl.x, y: pl.y };
    fadeTo(() => {
      closeAllModals();   // nenhum modal pode atravessar a transição para a fase
      $('world-hud').classList.add('hidden');
      viewing = false;
      lives = 3;
      loadStage(id);
      $('hud').classList.remove('hidden');
      state = 'playing';
      consumeKeys('Space'); jumpHeld = true;
      updateMobileControls();
      showBanner();
      fade = 0; fadeTarget = 0;
      Curtain.reveal();   // a fase aparece "dissolvendo" em pixels, em vez de surgir de repente
    }, null, true);
  }

  // Minigame (js/minigame-tanabata.js): mesma transição da fase; sai dele direto para a cena, no mesmo ponto
  function enterMini(id) {
    save();
    S.ret = { x: pl.x, y: pl.y };
    fadeTo(() => {
      closeAllModals();
      $('world-hud').classList.add('hidden');
      viewing = false;
      state = 'playing';
      // Os botões de toque precisam estar na tela (e dimensionados) ANTES do start: o minigame mede o topo deles para pôr o chão.
      // Depois do start de novo, para o #hud pegar a classe .mini (Minigame.active só vale a partir dele).
      updateMobileControls();
      // jogar o Tanabata é o "gesto" do Parque Ikeda no passaporte; os outros minigames são o desafio do lugar (estrelas)
      Minigame.start(id, () => { Minigame.stop(); if (id === 'tanabata' && typeof markPassport === 'function') markPassport('ikeda', 'gesture'); returnFromStage(); });   // volta direta: o fade só anda com a cena ativa
      consumeKeys('Space'); jumpHeld = true;
      updateMobileControls();
      fade = 0; fadeTarget = 0;
      Curtain.reveal();
    }, null, true);
  }

  function returnFromStage() {
    ['result-screen', 'end-screen', 'hud', 'pause-modal', 'stage-banner'].forEach((id) => $(id).classList.add('hidden'));
    if (S.ret) {
      // +4 afasta o jogador do portal, mas de trás do portal (ou colado em árvore/poste) esse passo cai dentro da caixa do objeto:
      // nesse caso volta ao ponto exato de onde ele saiu (e, se o save trouxe um ret impossível, ao ponto livre mais próximo)
      const rx = S.ret.x, ry = S.ret.y;
      [pl.x, pl.y] = validSpot(rx, ry + 4) ? [rx, ry + 4] : resolveSpot(rx, ry, [pl.x, pl.y]);
      delete S.ret;
    }
    pl.dir = 0;
    seatGuide();
    snapCam();
    begin();
    save();
    passportCheckWhenFree();   // a fase pode ter completado o carimbo do lugar (ou o passaporte)
  }

  function stageCleared(id, stars) {
    if (!S) return;
    S.stages[id] = Math.max(S.stages[id] || 0, stars);
  }

  // ================= Atualização =================
  function playerBox(x, y) { return [x - 5, y - 5, 10, 5]; }

  // Grade espacial: células de 8x8 tiles com os objetos cuja caixa as toca. Antes cada teste de colisão percorria os ~2.800 objetos
  // do mapa (20-30 testes por quadro com os moradores); agora vê só os poucos da vizinhança. Resultado idêntico: as faixas de células
  // são sempre um superconjunto e o teste de sobreposição final é o mesmo de antes.
  const GRID_CELL = 8 * TILE;
  function buildSolidGrid() {
    const gw = Math.ceil(MW * TILE / GRID_CELL), gh = Math.ceil(MH * TILE / GRID_CELL);
    const cells = new Array(gw * gh);
    for (let i = 0; i < cells.length; i++) cells[i] = [];
    for (const o of objects) {
      const bl = objBoxes(o);
      if (!bl) continue;
      for (const b of bl) {   // cada parte entra sozinha na grade: o vão entre elas continua livre
      const cx0 = Math.max(0, Math.floor(b[0] / GRID_CELL)), cx1 = Math.min(gw - 1, Math.floor((b[0] + b[2]) / GRID_CELL));
      const cy0 = Math.max(0, Math.floor(b[1] / GRID_CELL)), cy1 = Math.min(gh - 1, Math.floor((b[1] + b[3]) / GRID_CELL));
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) cells[cy * gw + cx].push(b);
      }
    }
    solidGrid = { gw, gh, cells };
  }

  // Só o cenário (tiles sólidos, limites do mapa, objetos bloqueantes); ninguém em movimento
  function blockedStatic(bx, by, bw, bh) {
    const tx0 = Math.floor(bx / TILE), tx1 = Math.floor((bx + bw - 0.01) / TILE);
    const ty0 = Math.floor(by / TILE), ty1 = Math.floor((by + bh - 0.01) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (WT_SOLID.has(mget(tx, ty))) return true;
    if (bx < 0 || by < 0 || bx + bw > MW * TILE || by + bh > MH * TILE) return true;
    if (!solidGrid) buildSolidGrid();
    const { gw, gh, cells } = solidGrid;
    const cx0 = Math.max(0, Math.floor(bx / GRID_CELL)), cx1 = Math.min(gw - 1, Math.floor((bx + bw) / GRID_CELL));
    const cy0 = Math.max(0, Math.floor(by / GRID_CELL)), cy1 = Math.min(gh - 1, Math.floor((by + bh) / GRID_CELL));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const cell = cells[cy * gw + cx];
      for (let i = 0; i < cell.length; i++) {
        const b = cell[i];
        if (bx < b[0] + b[2] && bx + bw > b[0] && by < b[1] + b[3] && by + bh > b[1]) return true;
      }
    }
    return false;
  }
  function blocked(bx, by, bw, bh, self) {
    if (blockedStatic(bx, by, bw, bh)) return true;
    if (self !== 'npc') {
      for (const n of npcs) {
        if (!n.vis || n.follow || n.guiding) continue;
        if (bx < n.x + 5 && bx + bw > n.x - 5 && by < n.y && by + bh > n.y - 5) return true;
      }
    } else if (pl) {
      if (bx < pl.x + 5 && bx + bw > pl.x - 5 && by < pl.y && by + bh > pl.y - 5) return true;
    }
    return false;
  }

  function moveEntity(e, dx, dy, who) {
    let moved = false;
    if (dx) {
      const nx = e.x + dx;
      if (!blocked(...playerBox(nx, e.y), who)) { e.x = nx; moved = true; }
      else if (!dy) {
        for (const off of [2, -2, 4, -4, 6, -6]) {
          if (!blocked(...playerBox(nx, e.y + off), who)) { e.y += Math.sign(off) * Math.min(1, Math.abs(dx)); moved = true; break; }
        }
      }
    }
    if (dy) {
      const ny = e.y + dy;
      if (!blocked(...playerBox(e.x, ny), who)) { e.y = ny; moved = true; }
      else if (!dx) {
        for (const off of [2, -2, 4, -4, 6, -6]) {
          if (!blocked(...playerBox(e.x + off, ny), who)) { e.x += Math.sign(off) * Math.min(1, Math.abs(dy)); moved = true; break; }
        }
      }
    }
    return moved;
  }

  function animWalk(e, speed, key) {
    if (e.look && e.look.npc) {   // moradores novos: 2 quadros de passo, ritmo fixo
      if (e.moving) { e.walkT += speed; if (e.walkT >= 9) { e.walkT = 0; e.walkIdx = (e.walkIdx + 1) % 2; } }
      else { e.walkIdx = 0; e.walkT = 0; }
      return;
    }
    if (e.moving) {
      const list = CHAR_ANIMS[key].walk;
      e.walkT += speed / 1.35;
      if (e.walkT >= 7.2 * (list[e.walkIdx % list.length].dur || 1)) { e.walkT = 0; e.walkIdx = (e.walkIdx + 1) % list.length; }
    } else { e.walkIdx = 0; e.walkT = 0; }
  }

  function updatePlayer() {
    let dx = 0, dy = 0;
    if (keys.ArrowLeft || keys.KeyA) dx -= 1;
    if (keys.ArrowRight || keys.KeyD) dx += 1;
    if (keys.ArrowUp || keys.KeyW) dy -= 1;
    if (keys.ArrowDown || keys.KeyS) dy += 1;
    const run = keys.ShiftLeft || keys.ShiftRight || runToggle;
    const sp = run ? 2.3 : 1.4;
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    if (dx) pl.lastH = dx > 0 ? 1 : -1;
    if (dy && Math.abs(dy) >= Math.abs(dx)) pl.dir = dy > 0 ? 0 : 3;
    else if (dx) pl.dir = dx > 0 ? 2 : 1;
    const ox = pl.x, oy = pl.y;
    pl.moving = (dx || dy) ? moveEntity(pl, dx * sp, dy * sp, 'player') : false;
    if (pl.moving) {
      trail.push([pl.x, pl.y, pl.dir, pl.lastH]);
      if (trail.length > 120) trail.shift();
      if (run && frame % 10 === 0) parts.push({ x: pl.x - pl.lastH * 3, y: pl.y - 1, vx: -dx * 0.3, vy: -0.25, life: 16, max: 16, c: 'rgba(255,255,255,0.7)', s: 2 });
    }
    animWalk(pl, pl.moving ? Math.hypot(pl.x - ox, pl.y - oy) : 0, selectedCharacter);
  }

  function npcVisible(n) {
    if (n.follow || n.guiding) return true;
    const h = S.min / 60;
    if (n.closed && n.closed.includes(dayIdx())) return false;
    return h >= n.hours[0] && h < n.hours[1];
  }

  function updateNpcs() {
    for (const n of npcs) {
      n.vis = npcVisible(n);
      if (!n.vis) continue;
      // Parado no lugar (stay): não anda nem segue ninguém; vira para o jogador só enquanto conversa
      if (n.stay) {
        if (!(talkNpc === n && state === 'talk')) { n.dir = n.homeDir || 0; n.lastH = 1; }
        n.moving = false; n.guiding = false; animWalk(n, 0, n.look.base);
        continue;
      }
      if (n.guiding) {
        if (talkNpc === n && state === 'talk') { n.moving = false; animWalk(n, 0, n.look.base); continue; }
        const idx = trail.length - 30;
        if (idx >= 0) {
          const [tx, ty, d, lh] = trail[idx];
          n.moving = Math.hypot(tx - n.x, ty - n.y) > 0.3;
          n.x = tx; n.y = ty; n.dir = d; n.lastH = lh;
        } else n.moving = false;
        animWalk(n, n.moving ? 1.4 : 0, n.look.base);
        continue;
      }
      if (n.follow) {
        // ficou muito longe (ônibus, teletransporte): reaparece logo atrás do jogador
        if (Math.hypot(n.x - pl.x, n.y - pl.y) > 90) { n.x = pl.x - 12; n.y = pl.y; trail = []; }
        const idx = trail.length - 18;
        if (idx >= 0) {
          const [tx, ty, d, lh] = trail[idx];
          n.moving = Math.hypot(tx - n.x, ty - n.y) > 0.3;
          n.x = tx; n.y = ty; n.dir = d; n.lastH = lh;
        } else n.moving = false;
        animWalk(n, n.moving ? 1.4 : 0, n.look.base);
        continue;
      }
      if (talkNpc === n && state === 'talk') { n.moving = false; animWalk(n, 0, n.look.base); continue; }
      if (n.wait > 0) { n.wait--; n.moving = false; }
      else if (!n.target) {
        const r = (n.wander || 2) * TILE;
        n.target = [n.hx + (Math.random() * 2 - 1) * r, n.hy + (Math.random() * 2 - 1) * r];
        const ttx = Math.floor(n.target[0] / TILE), tty = Math.floor(n.target[1] / TILE);
        if (!walkable(ttx, tty) || !walkable(ttx, tty - 1)) { n.target = null; n.wait = 40; }
        n.stuck = 0;
      } else {
        const ddx = n.target[0] - n.x, ddy = n.target[1] - n.y;
        const d = Math.hypot(ddx, ddy);
        if (d < 1.5) { n.target = null; n.wait = 90 + Math.floor(Math.random() * 200); n.moving = false; }
        else {
          const sp = 0.55;
          const mx = Math.abs(ddx) > 1 ? Math.sign(ddx) * sp : 0, my = Math.abs(ddy) > 1 ? Math.sign(ddy) * sp : 0;
          const ok = moveEntity(n, mx, my, 'npc');
          if (my && Math.abs(ddy) > Math.abs(ddx)) n.dir = my > 0 ? 0 : 3; else if (mx) n.dir = mx > 0 ? 2 : 1;
          if (mx) n.lastH = mx > 0 ? 1 : -1;
          n.moving = ok;
          if (!ok && ++n.stuck > 30) { n.target = null; n.wait = 60; }
        }
      }
      animWalk(n, n.moving ? 0.55 : 0, n.look.base);
    }
  }

  function frontPoint() {
    const d = [[0, 1], [-1, 0], [1, 0], [0, -1]][pl.dir];
    return [pl.x + d[0] * 11, pl.y - 3 + d[1] * 11];
  }

  function findTarget() {
    const [fx, fy] = frontPoint();
    let best = null, bd = 24, guide = null, guideFront = 99;
    for (const n of npcs) {
      if (!n.vis || n.follow) continue;
      const df = Math.hypot(n.x - fx, n.y - 4 - fy);
      const d = Math.min(df, Math.hypot(n.x - pl.x, n.y - pl.y) + 4);
      // O guia anda colado no jogador (14 px) e ganhava de portal, placa, quadro, totem e cama: ele só entra depois dos objetos
      if (n.guiding) { if (d < 24) { guide = { npc: n, x: n.x, y: n.y - 30 }; guideFront = df; } continue; }
      if (d < bd) { bd = d; best = { npc: n, x: n.x, y: n.y - 30 }; }
    }
    if (best) return guide && guideFront < bd ? guide : best;   // de frente para o guia e mais perto dele do que do outro morador: é o guia
    bd = 18;
    for (const o of objects) {
      const act = o.act || o.kind.act || o.id === 'home' || o.id === 'memorial' || o.id === 'matriz' || o.id === 'shoshinji' || o.id === 'tenrikyo' || o.id === 'ceep' || o.id === 'nitirem' || o.id === 'sino';
      if (!act) continue;
      if (Math.abs(o.x - fx) > 130 || Math.abs(o.y - fy) > 80) continue;
      // distância até a parte mais próxima (objeto de várias caixas); sem caixa, um retângulo padrão no pé do objeto
      const bl = objBoxes(o);
      let d = Infinity, b = null;
      if (bl) for (const bb of bl) {
        const cx = Math.max(bb[0], Math.min(fx, bb[0] + bb[2])), cy = Math.max(bb[1], Math.min(fy, bb[1] + bb[3]));
        const dd = Math.hypot(cx - fx, cy - fy);
        if (dd < d) { d = dd; b = bb; }
      } else {
        const cx = Math.max(o.x - 8, Math.min(fx, o.x + 8)), cy = Math.max(o.y - 10, Math.min(fy, o.y));
        d = Math.hypot(cx - fx, cy - fy); b = [o.x - 8, o.y - 10, 16, 10];
      }
      // o balão fica ao lado da cabeça do jogador (do lado oposto ao objeto), e não no prédio,
      // para não tapar letreiros, placas nem o próprio objeto
      if (d < bd) { bd = d; best = { obj: o, x: pl.x, y: pl.y - 20, side: b[0] + b[2] / 2 > pl.x + 2 ? -1 : 1 }; }
    }
    // objeto ao alcance vence, a não ser que o jogador esteja de frente para o guia e mais perto dele do que do objeto
    if (guide && (!best || guideFront < bd)) return guide;
    return best;
  }

  function checkPickups() {
    for (let i = objects.length - 1; i >= 0; i--) {
      const o = objects[i];
      if (o.k !== 'item') continue;
      if (Math.abs(o.x - pl.x) < 11 && Math.abs(o.y - pl.y) < 12) {
        objects.splice(i, 1);
        Audio8.sfx.coin();
        burstW(o.x, o.y - 6, 8, ['#ffffff', '#fde047']);
        if (o.qkey) questCollect(o);
        updateHud(true);
        save();
      }
    }
  }

  function zoneAt(x, y) {
    const tx = x / TILE, ty = y / TILE;
    for (const z of zones) if (tx >= z.x0 && tx < z.x1 + 1 && ty >= z.y0 && ty < z.y1 + 1) return z;
    return null;
  }

  function checkZone() {
    const z = zoneAt(pl.x, pl.y - 4);
    if (!z || z.id === curZoneId) return;
    curZoneId = z.id;
    zoneLabel = z.name; zoneTimer = 150;
    if (!S.found[z.id] && z.id !== 'rural' && z.id !== 'centro') {
      S.found[z.id] = 1;
      score += 100;
      reportPoints('place', z.id);
      if (bannerTimer) clearTimeout(bannerTimer);
      $('stage-banner-sub').textContent = t('w_new_place') + ' +100';
      $('stage-banner-title').textContent = z.name;
      $('stage-banner').classList.remove('hidden');
      bannerTimer = setTimeout(() => $('stage-banner').classList.add('hidden'), 2200);
      Audio8.sfx.secret();
      if (z.id === 'tibagi') unlock('tibagi');
      save();
    }
    // O save é por cena (saveKey), então a lista de lugares visitados fica num registro próprio, como as conquistas.
    // Conta a cada entrada (não só na 1ª): saves de antes deste registro já tinham o lugar em S.found.
    // "Conhecer Assaí" = todos os lugares abertos da tela de fotos (cada cena tem uma zona com o id do lugar). Antes comparava
    // com as zonas "main" da cena, que as cenas não têm: a lista vazia liberava a conquista logo na 1ª visita.
    if (z.id !== 'rural' && z.id !== 'centro') {
      const seen = visitedPlaces();
      if (!seen[z.id]) { seen[z.id] = 1; saveJSON(VISITED_KEY, seen); }
      const opens = typeof SPOTS !== 'undefined' ? SPOTS.filter((sp) => sp.open).map((sp) => sp.id) : [];
      if (opens.length && opens.every((id) => seen[id])) unlock('explorer');
    }
    const tuti = npcs.find((x) => x.id === 'tuti');
    if (tuti && (tuti.guiding || tuti.stay) && typeof TUTI_ZONE_TIPS !== 'undefined' && TUTI_ZONE_TIPS[z.id]) {
      const now = Date.now();
      if (!tutiZoneCooldown[z.id] || now - tutiZoneCooldown[z.id] > 45000) {
        tutiZoneCooldown[z.id] = now;
        const tip = TUTI_ZONE_TIPS[z.id], txt = typeof tip === 'string' ? tip : (tip[LANG] || tip.pt);
        // espera um pouco: ao chegar, o aviso no alto cobria justamente o prédio que o jogador acabou de ver
        if (!qById(S.track)) setTimeout(() => { if (isActive()) toast(`<img class="toast-face" src="assets/portrait-tuti-foto.png?v=2" alt=""> <b>Tuti:</b> ${esc(txt)}`); }, 2500);
      }
    }
    updateHud(true);
  }

  function updateTime() {
    S.min += MIN_PER_FRAME;
    if (S.min >= DAY_END) { S.min = DAY_END; sleep(true); return; }
    if (frame % 120 === 0) music();
  }

  function update() {
    // Modal de menu congela o mundo; no mapa-múndi o M ainda fecha. Exceção: uma transição pendente (fadeCb) precisa
    // terminar mesmo com modal aberto, senão busy() ficaria true para sempre e pausa/mapa/quadro nunca mais abririam.
    const frozen = anyModalOpen() && state !== 'worldmap';
    if (frozen && !fadeCb) return;
    if (!frozen) updateParts();
    if (fade !== fadeTarget || fadeCb) {   // com fadeCb pendente roda mesmo se a tela já está toda escura (fade === alvo); senão o callback nunca disparava e a pausa/mapa ficariam travados
      fade += Math.sign(fadeTarget - fade) * 0.065;
      if (Math.abs(fade - fadeTarget) < 0.065) {
        fade = fadeTarget;
        if (fadeCb) { const cb = fadeCb; fadeCb = null; cb(); }
      }
    }
    if (frozen) return;   // o resto do mundo continua parado atrás do modal
    if (state === 'worldmap') {
      const m = keys.KeyM;   // o Esc é tratado no keydown global (game.js: onEscape)
      if (m && !mapHeld) { closeMap(); closeBoard(); }
      mapHeld = !!m;
      return;
    }
    if (state !== 'world') { updateNpcs(); return; }
    if (fadeCb) return;
    updateTime();
    if (state !== 'world') return;
    updatePlayer();
    updateNpcs();
    checkPickups();
    checkZone();
    checkQuestSteps();
    prompt = findTarget();
    const act = keys.Space || keys.KeyE || keys.Enter;
    if (act && !actHeld && prompt && performance.now() >= talkCooldownUntil) interact(prompt);
    actHeld = !!act;
    const m = keys.KeyM;
    if (m && !mapHeld) openMap();
    mapHeld = !!m;
    follow();
    if (zoneTimer > 0) zoneTimer--;
    if (frame % 10 === 0) updateHud();
    if (++autosave > 60 * 30) { autosave = 0; save(); }
  }

  // ================= Mapa do município e Pontos turísticos (janela HTML, clicável) =================
  // Fotos dos pontos (assets/places). Lugares sem foto mostram um recorte do próprio mapa do jogo.
  const PLACE_PHOTOS = { memorial: 'memorial', praca: 'praca', shoshinji: 'shoshinji', tenrikyo: 'tenrikyo', parque: 'parque', ipes: 'ipes' };
  const PLACE_ORDER = ['memorial', 'praca', 'shoshinji', 'parque', 'ipes', 'avenida', 'valedosol', 'tenrikyo', 'nitirem', 'kato'];
  let placeTab = 'map';
  function placeZones() { return PLACE_ORDER.map((id) => zones.find((z) => z.id === id)).filter(Boolean); }
  // Alcance a pé a partir da Praça: busca em largura sobre os tiles, com a MESMA colisão do jogador (caixa 10x5 contra tiles sólidos
  // e caixas de objetos). Antes só olhava o tipo do tile e ignorava prédios/árvores/cercas: um quintal murado parecia "alcançável".
  // Um tile só serve se a caixa do jogador cabe em alguma de 3 posições dele (esquerda, centro, direita); a passagem de um tile ao
  // vizinho só vale se a caixa também cabe sobre a divisa (a 2 alturas). Tudo em Int32Array/Int8Array, sem alocar por tile.
  let reach = null, reachCount = 0;
  function walkable(x, y) { return inb(x, y) && !WT_SOLID.has(mget(x, y)) && !reserved[y * MW + x]; }
  const REACH_XS = [8, 4, 12];
  const feetFree = (x, y) => !blockedStatic(x - 5, y - 5, 10, 5);   // sem o array de playerBox(): a busca chama isto milhões de vezes
  function tileFits(tx, ty) {
    if (WT_SOLID.has(mget(tx, ty))) return false;
    const y = (ty + 1) * TILE - 2;
    for (const ox of REACH_XS) if (feetFree(tx * TILE + ox, y)) return true;
    return false;
  }
  function buildReach() {
    reach = new Uint8Array(MW * MH);
    const fit = new Int8Array(MW * MH);   // 0 = não calculado, 1 = cabe, 2 = não cabe
    const fits = (x, y) => { const i = y * MW + x; return fit[i] || (fit[i] = tileFits(x, y) ? 1 : 2); };
    // divisa entre o tile (x,y) e o vizinho à direita (horiz) ou abaixo: a caixa precisa caber sobre ela, em duas alturas / três colunas
    const edge = (x, y, horiz) => {
      if (horiz) { const bx = (x + 1) * TILE, fy = (y + 1) * TILE - 2; return feetFree(bx, fy) || feetFree(bx, y * TILE + 9); }
      const by = (y + 1) * TILE + 6, fx = x * TILE;
      return feetFree(fx + 8, by) || feetFree(fx + 4, by) || feetFree(fx + 12, by);
    };
    let sx, sy;
    const sp = WORLD_SPOTS.praca || (pl ? [Math.floor(pl.x / TILE), Math.floor(pl.y / TILE)] : [MW >> 1, MH >> 1]);
    sx = sp[0]; sy = sp[1];
    if (!inb(sx, sy) || fits(sx, sy) !== 1) {   // a Praça pode estar sob um objeto: o tile que cabe mais perto
      outer: for (let d = 1; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        const x = sp[0] + dx, y = sp[1] + dy;
        if (inb(x, y) && fits(x, y) === 1) { sx = x; sy = y; break outer; }
      }
    }
    const q = new Int32Array(MW * MH);
    let h = 0, t = 0;
    q[t++] = sy * MW + sx; reach[sy * MW + sx] = 1;
    while (h < t) {
      const i = q[h++], x = i % MW, y = (i / MW) | 0;
      if (x + 1 < MW && !reach[i + 1] && fits(x + 1, y) === 1 && edge(x, y, true)) { reach[i + 1] = 1; q[t++] = i + 1; }
      if (x > 0 && !reach[i - 1] && fits(x - 1, y) === 1 && edge(x - 1, y, true)) { reach[i - 1] = 1; q[t++] = i - 1; }
      if (y + 1 < MH && !reach[i + MW] && fits(x, y + 1) === 1 && edge(x, y, false)) { reach[i + MW] = 1; q[t++] = i + MW; }
      if (y > 0 && !reach[i - MW] && fits(x, y - 1) === 1 && edge(x, y - 1, false)) { reach[i - MW] = 1; q[t++] = i - MW; }
    }
    reachCount = t;
  }
  function safeSpot(tx, ty) {
    if (!reach) buildReach();
    for (let d = 0; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      const x = tx + dx, y = ty + dy;
      if (!walkable(x, y) || !reach[y * MW + x]) continue;
      if (!walkable(x - 1, y) || !walkable(x + 1, y) || !walkable(x, y - 1) || !walkable(x, y + 1)) continue;
      return [x * TILE + 8, (y + 1) * TILE - 2];
    }
    return [tx * TILE + 8, (ty + 1) * TILE - 2];
  }
  function zoneSpot(z) {
    const sp = WORLD_SPOTS[z.id] || (z.id === 'parque' && WORLD_SPOTS.parque);
    if (sp) return safeSpot(sp[0], sp[1]);
    const stop = z.bus && objects.find((o) => o.k === 'busstop' && o.stop === z.bus);
    if (stop) return safeSpot(Math.floor(stop.x / TILE), Math.floor(stop.y / TILE) + 1);
    return safeSpot(Math.round((z.x0 + z.x1) / 2), Math.round((z.y0 + z.y1) / 2));
  }
  function teleportZone(z) {
    closeMap();
    Audio8.sfx.select();
    fadeTo(() => {
      [pl.x, pl.y] = zoneSpot(z); pl.dir = 0;
      for (const n of npcs) if (n.follow || n.guiding) { n.x = pl.x - (n.guiding ? -14 : 10); n.y = pl.y; }
      trail = [];
      snapCam();
      save();
    });
  }
  function zoneThumb(z) {
    if (!miniCanvas) buildMini();
    const c = document.createElement('canvas');
    const w = Math.max(24, z.x1 - z.x0 + 8), h = Math.max(15, Math.round(w * 0.62));
    c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(miniCanvas, Math.round((z.x0 + z.x1) / 2 - w / 2), Math.round((z.y0 + z.y1) / 2 - h / 2), w, h, 0, 0, w, h);
    return c.toDataURL();
  }
  // Arruma os marcadores do mapa-múndi: afasta bolinhas empilhadas e acha, para cada nome,
  // um lado livre (embaixo, em cima, à direita, à esquerda). Se nenhum lado serve, o nome
  // fica escondido e aparece só ao passar o mouse/tocar.
  function layoutMarkers(mk) {
    const box = mk.getBoundingClientRect();
    if (!box.width) return;
    const marks = [...mk.querySelectorAll('.pm-marker')];
    const dotR = (marks[0] && marks[0].querySelector('.pm-dot').getBoundingClientRect().width) || 8;
    const pts = marks.map((b) => ({ b, x: parseFloat(b.style.left) / 100 * box.width, y: parseFloat(b.style.top) / 100 * box.height }));
    // 1) bolinhas: separa as que se encostam (no máximo alguns pixels de deslocamento)
    const minD = dotR + 3;
    for (let it = 0; it < 20; it++) {
      let moved = false;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], c = pts[j];
        let dx = c.x - a.x, dy = c.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 0.01) { dx = 1; dy = 0.3; d = Math.hypot(dx, dy); }
        const push = (minD - d) / 2;
        a.x -= dx / d * push; a.y -= dy / d * push;
        c.x += dx / d * push; c.y += dy / d * push;
        moved = true;
      }
      if (!moved) break;
    }
    for (const p of pts) {
      p.b.style.left = (p.x / box.width * 100).toFixed(2) + '%';
      p.b.style.top = (p.y / box.height * 100).toFixed(2) + '%';
    }
    // 2) nomes: na ordem de importância, cada um procura um lado que não encoste em nada
    const taken = pts.map((p) => ({ left: p.x - dotR / 2, right: p.x + dotR / 2, top: p.y - dotR / 2, bottom: p.y + dotR / 2 }));
    // o marcador do jogador e o losango da missão também ocupam espaço
    for (const e of mk.querySelectorAll('.pm-me, .pm-quest')) {
      const q = e.getBoundingClientRect();
      taken.push({ left: q.left - box.left, right: q.right - box.left, top: q.top - box.top, bottom: q.bottom - box.top });
    }
    const hit = (r, own) => r.left < 1 || r.top < 1 || r.right > box.width - 1 || r.bottom > box.height - 1 ||
      taken.some((q) => q !== own && r.left < q.right + 3 && r.right > q.left - 3 && r.top < q.bottom + 2 && r.bottom > q.top - 2);
    pts.forEach((p, i) => {
      const l = p.b.querySelector('.pm-label');
      l.classList.remove('off', 'pos-t', 'pos-r', 'pos-l');
      const lr = l.getBoundingClientRect();
      const w = lr.width, h = lr.height, g = dotR / 2 + 2;
      const cands = [
        ['', { left: p.x - w / 2, right: p.x + w / 2, top: p.y + g, bottom: p.y + g + h }],
        ['pos-t', { left: p.x - w / 2, right: p.x + w / 2, top: p.y - g - h, bottom: p.y - g }],
        ['pos-r', { left: p.x + g, right: p.x + g + w, top: p.y - h / 2, bottom: p.y + h / 2 }],
        ['pos-l', { left: p.x - g - w, right: p.x - g, top: p.y - h / 2, bottom: p.y + h / 2 }],
      ];
      const ok = cands.find(([, r]) => !hit(r, taken[i]));
      if (!ok) { l.classList.add('off'); return; }
      if (ok[0]) l.classList.add(ok[0]);
      taken.push(ok[1]);
    });
  }
  function renderPlaces() {
    if (!miniCanvas) buildMini();
    const list = placeZones();
    // mapa
    const img = $('pm-map-img');
    if (!img.dataset.ready) { img.src = miniCanvas.toDataURL(); img.dataset.ready = '1'; $('pm-map').style.setProperty('--map-ratio', (MW / MH).toFixed(4)); }
    const mk = $('pm-markers');
    mk.innerHTML = '';
    for (const z of list) {
      const b = document.createElement('button');
      b.className = 'pm-marker' + (S.found[z.id] ? '' : ' unknown');
      b.style.left = (((z.x0 + z.x1) / 2) / MW * 100).toFixed(2) + '%';
      b.style.top = (((z.y0 + z.y1) / 2) / MH * 100).toFixed(2) + '%';
      b.innerHTML = `<span class="pm-dot"></span><span class="pm-label">${z.short || z.name}</span>`;
      b.title = z.name;
      b.addEventListener('click', (e) => { e.stopPropagation(); teleportZone(z); });
      mk.appendChild(b);
    }
    requestAnimationFrame(() => layoutMarkers(mk));
    const qt = questTarget(S.track);
    if (qt) {
      const qm = document.createElement('div');
      qm.className = 'pm-quest';
      qm.title = qt.label || '';
      qm.style.left = (qt.x / TILE / MW * 100).toFixed(2) + '%';
      qm.style.top = (qt.y / TILE / MH * 100).toFixed(2) + '%';
      mk.appendChild(qm);
    }
    const me = document.createElement('div');
    me.className = 'pm-me';
    me.style.left = (pl.x / TILE / MW * 100).toFixed(2) + '%';
    me.style.top = (pl.y / TILE / MH * 100).toFixed(2) + '%';
    mk.appendChild(me);
    // cartões
    const ul = $('pm-list');
    ul.innerHTML = '';
    for (const z of list) {
      const card = document.createElement('button');
      card.className = 'pm-card';
      const photo = PLACE_PHOTOS[z.id] ? `assets/places/${PLACE_PHOTOS[z.id]}.jpg?v=35` : zoneThumb(z);
      card.innerHTML = `<img class="pm-photo${PLACE_PHOTOS[z.id] ? '' : ' pixel'}" src="${photo}" alt="" loading="lazy"><span class="pm-name">${z.name}</span><span class="pm-go">${t('w_go_there')}</span>`;
      if (PLACE_PHOTOS[z.id]) {   // foto que não carregou (arquivo faltando, rede): usa o recorte do mapa em vez do ícone quebrado
        const img = card.querySelector('img');
        img.addEventListener('error', () => { img.classList.add('pixel'); img.src = zoneThumb(z); }, { once: true });
      }
      card.addEventListener('click', () => teleportZone(z));
      ul.appendChild(card);
    }
    $('pm-tab-map').classList.toggle('active', placeTab === 'map');
    $('pm-tab-list').classList.toggle('active', placeTab === 'list');
    $('pm-map-wrap').classList.toggle('hidden', placeTab !== 'map');
    ul.classList.toggle('hidden', placeTab !== 'list');
  }
  function openMap(tab) {
    if (state !== 'world' || fadeCb) return;   // só do mundo livre e fora de transição
    placeTab = tab || 'map';
    state = 'worldmap'; showMap = false; mapHeld = true;
    renderPlaces();
    $('place-modal').classList.remove('hidden');
    Audio8.sfx.select();
  }
  function closeMap() {
    $('place-modal').classList.add('hidden');
    if (state === 'worldmap') state = 'world';
    showMap = false;
  }

  function follow() {
    const tx = Math.max(0, Math.min(MW * TILE - W, pl.x - W / 2));
    const ty = Math.max(0, Math.min(MH * TILE - H, pl.y - 16 - H / 2));
    cam.x += (tx - cam.x) * 0.2; cam.y += (ty - cam.y) * 0.2;
  }
  function snapCam() {
    cam.x = Math.max(0, Math.min(MW * TILE - W, pl.x - W / 2));
    cam.y = Math.max(0, Math.min(MH * TILE - H, pl.y - 16 - H / 2));
  }

  function fadeTo(mid, after, keepDark) {
    releaseAllInputs();   // durante o escurecer o jogador não se move: o que estava apertado não pode "sobrar"
    fadeTarget = 1;
    fadeCb = () => {
      if (mid) mid();
      if (!keepDark) { fadeTarget = 0; if (after) setTimeout(after, 300); }
    };
  }

  function burstW(cx, cy, count, colors) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const v = 0.4 + Math.random() * 1.2;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 30 + Math.random() * 20, max: 50, c: colors[i % colors.length], s: Math.random() > 0.6 ? 2 : 1 });
    }
  }
  function popW(x, y, text) { parts.push({ x, y, text, vx: 0, vy: -0.4, life: 50, max: 50, c: '#ffd84d' }); }
  function updateParts() {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vx *= 0.95; if (!p.text) p.vy += 0.01;
      if (--p.life <= 0) parts.splice(i, 1);
    }
  }

  // ================= Música e HUD =================
  function music() {
    if (!S) return;
    const h = S.min / 60;
    Audio8.playMusic(h < 17.5 && h >= 6 ? 'town' : h < 19.5 ? 'sunset' : 'night');
  }

  let hudCacheW = {};
  function setW(id, v) { if (hudCacheW[id] !== v) { hudCacheW[id] = v; $(id).innerHTML = v; } }
  function clockText() {
    const m = Math.floor(S.min / 10) * 10;
    const hh = Math.floor(m / 60) % 24, mm = m % 60;
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }
  function taskText() {
    const q = qById(S.track);
    if (!q) return t('w_task_free');
    if (!S.q[q.id]) { const g = q.giver === 'tuti' ? 'Tuti' : (NPC_CAST[q.giver] ? NPC_CAST[q.giver].name.split(',')[0] : ''); return t('w_q_talk', { n: g }); }
    return questStepText(q);
  }
  function updateHud(force) {
    if (!S) return;
    if (force) hudCacheW = {};
    setW('wh-hearts', `${heartSVG((S.hearts || 0) > 0)}<span>${S.hearts || 0}/5</span>`);
    setW('wh-score', String(score).padStart(6, '0'));
    setW('wh-day', `${WEEK[dayIdx()]} · ${t('w_day')} ${S.day}`);
    setW('wh-clock', clockText());
    { const hh = S.min / 60; $('wh-clock').dataset.tod = hh >= 19 || hh < 6 ? 'night' : 'day'; }   // ícone pixel: sol das 6h às 19h, lua na noite
    setW('wh-task', esc(taskText()));
    $('wh-task').classList.toggle('moving', !!pl.moving);
  }
  // Menu do HUD (☰): mapa, missões, pontos turísticos e pausa; fecha ao escolher ou ao tocar fora
  function setWMenu(open) {
    $('wh-menu').classList.toggle('hidden', !open);
    $('btn-wmenu').setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  // ================= Desenho =================
  // O mapa tem ~225 chunks de 512x512 (~1 MiB cada): guardar todos chegava a ~212 MiB de canvas num celular. O Map guarda a ordem de
  // inserção, então "apagar e inserir de novo" a cada uso deixa os mais recentes no fim e os menos usados no começo (LRU). A tela
  // mostra no máximo 4 chunks por vez, todos tocados neste mesmo quadro, então nunca são os evictados.
  const MAX_CHUNKS = 48;
  // Imagens das ruas (assets/ruas/<cx>_<cy>.png): carregam sob demanda; enquanto não chegam o pedaço sai sem as ruas e é refeito
  // quando a imagem chega. roadImage devolve null onde não há imagem (sem rua, ou mapa sem RUAS), undefined enquanto carrega.
  const RUA_SET = new Set(typeof RUAS !== 'undefined' ? RUAS.chunks : []);
  const ruaImgs = new Map();
  // para DESENHAR, fora do mapa repete a borda (a cena termina numa calçada, sem mata aparecendo na beirada)
  const edgeGet = (x, y) => mget(Math.max(0, Math.min(MW - 1, x)), Math.max(0, Math.min(MH - 1, y)));
  const groundGet = (x, y) => { const t = mget(x, y); return t === WT.ROAD || t === WT.SIDEWALK ? WT.GRASS : t; };
  function roadImage(cx, cy, key) {
    if (!RUA_SET.has(key)) return typeof RUAS !== 'undefined' ? false : null;
    let im = ruaImgs.get(key);
    if (!im) {
      im = new Image();
      im.onload = () => { const c = chunks.get(key); if (c) { chunks.delete(key); c.width = c.height = 0; } };
      im.src = 'assets/ruas/' + cx + '_' + cy + '.png?v=1';
      ruaImgs.set(key, im);
    }
    return im.complete && im.naturalWidth ? im : false;
  }
  function getChunk(cx, cy) {
    const key = cx + ',' + cy;
    let c = chunks.get(key);
    if (c) { chunks.delete(key); chunks.set(key, c); return c; }
    c = document.createElement('canvas');
    c.width = CHP; c.height = CHP;
    const g = c.getContext('2d');
    const tx0 = cx * CH, ty0 = cy * CH;
    // Ruas reais: o asfalto e as calçadas vêm prontos numa imagem por pedaço (assets/ruas/); por baixo os tiles de rua viram grama
    const ruaImg = roadImage(cx, cy, key);
    const tget = ruaImg !== null ? groundGet : edgeGet;
    for (let ty = ty0; ty < ty0 + CH; ty++) for (let tx = tx0; tx < tx0 + CH; tx++) {
      if (!inb(tx, ty)) { wr(g, '#173f22', (tx - tx0) * TILE, (ty - ty0) * TILE, TILE, TILE); continue; }
      drawWorldTile(g, tget, tx, ty, (tx - tx0) * TILE, (ty - ty0) * TILE);
    }
    if (ruaImg) g.drawImage(ruaImg, 0, 0);
    g.save();
    g.translate(-tx0 * TILE, -ty0 * TILE);
    for (const d of decals) {
      if (d.x > (tx0 + CH) * TILE || d.x + d.w < tx0 * TILE || d.y > (ty0 + CH) * TILE || d.y + d.h < ty0 * TILE) continue;
      DECAL_DRAW[d.kind](g, d);
    }
    g.restore();
    for (let ty = ty0 - 1; ty <= ty0 + CH; ty++) for (let tx = tx0 - 1; tx <= tx0 + CH; tx++) {
      if (inb(tx, ty) && mget(tx, ty) === WT.FOREST) drawForestCanopy(g, mget, tx, ty, (tx - tx0) * TILE, (ty - ty0) * TILE);
    }
    chunks.set(key, c);
    while (chunks.size > MAX_CHUNKS) {
      const oldKey = chunks.keys().next().value, old = chunks.get(oldKey);
      chunks.delete(oldKey);
      old.width = old.height = 0;   // devolve a memória do canvas na hora, sem esperar o coletor de lixo
    }
    return c;
  }

  function env() {
    const h = S.min / 60;
    // "night" = luzes acesas (postes, janelas, LEDs): do começo do crepúsculo até o fim do amanhecer, não só de noite fechada
    return { night: h >= 17.75 || h < 7.25, frame, watered: S.watered };
  }

  // Ciclo de luz ligado ao relógio (S.min / 60 = hora; vai de 6h às 26h = 2h da manhã). Duas curvas interpoladas:
  //  · DARK_KEYS: quanto a noite azul escurece a tela (0 = dia claro);
  //  · SKY_KEYS: o filtro de cor da hora (r, g, b, alfa): amanhecer rosado → dourado, dia limpo, entardecer alaranjado → roxo, noite azulada.
  const DARK_KEYS = [[6, 0.34], [7.3, 0], [17.4, 0], [19, 0.26], [21, 0.62], [22, 0.66]];
  const SKY_KEYS = [
    [6, 255, 150, 130, 0.17], [6.8, 255, 190, 115, 0.17], [7.6, 255, 218, 150, 0.07], [8.4, 255, 232, 180, 0],
    [16.2, 255, 224, 160, 0], [17.3, 255, 185, 95, 0.15], [18.2, 255, 125, 50, 0.26], [19.2, 190, 85, 110, 0.15],
    [20.4, 40, 60, 150, 0.1], [22, 30, 50, 140, 0.1],
  ];
  const skyOut = [0, 0, 0, 0];
  function keyLerp(keys, h, out) {
    if (h < keys[0][0]) h += 24;                                  // antes das 6h conta como a madrugada (fim da noite)
    const n = keys.length;
    if (h <= keys[0][0]) { for (let i = 1; i < keys[0].length; i++) out[i - 1] = keys[0][i]; return out; }
    if (h >= keys[n - 1][0]) { for (let i = 1; i < keys[n - 1].length; i++) out[i - 1] = keys[n - 1][i]; return out; }
    let k = 1;
    while (keys[k][0] < h) k++;
    const A = keys[k - 1], B = keys[k], f = (h - A[0]) / (B[0] - A[0]);
    for (let i = 1; i < A.length; i++) out[i - 1] = A[i] + (B[i] - A[i]) * f;
    return out;
  }
  const darkOut = [0];
  function darkness() { return keyLerp(DARK_KEYS, S.min / 60, darkOut)[0]; }
  function skyTint() { return keyLerp(SKY_KEYS, S.min / 60, skyOut); }

  const drawVis = [], drawFlat = [], drawLights = [];   // buffers de draw()/drawLighting(), limpos com length = 0 a cada quadro
  // ordem de desenho: y da base, ou o sy calculado pelo hook kind.sortY (função fixa, sem alocar por quadro)
  const depthKey = (v) => (v.sy !== undefined ? v.sy : v.y);
  const depthCmp = (a, b) => depthKey(a) - depthKey(b);

  // ===== Dev (?dev=1, F9): tiles sólidos (vermelho), caixas de colisão dos objetos (amarelo) e pés do jogador (ciano) =====
  let DEV_BOXES = false;
  if (/[?&]dev=1\b/.test(location.search)) window.addEventListener('keydown', (e) => { if (e.code === 'F9') { e.preventDefault(); DEV_BOXES = !DEV_BOXES; } }, true);
  function drawDevBoxes(cx, cy) {
    ctx.save(); ctx.translate(-cx, -cy); ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(255,0,0,0.25)';
    for (let ty = Math.floor(cy / TILE); ty <= Math.floor((cy + H) / TILE); ty++)
      for (let tx = Math.floor(cx / TILE); tx <= Math.floor((cx + W) / TILE); tx++) if (inb(tx, ty) && WT_SOLID.has(mget(tx, ty))) ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
    for (const o of objects) {
      const L = objBoxes(o); if (!L) continue;
      for (const b of L) { if (!b[2] || !b[3]) continue; ctx.fillStyle = 'rgba(255,220,0,0.3)'; ctx.fillRect(b[0], b[1], b[2], b[3]); ctx.strokeStyle = '#ffdc00'; ctx.strokeRect(b[0] + 0.5, b[1] + 0.5, b[2] - 1, b[3] - 1); }
    }
    const pb = playerBox(pl.x, pl.y); ctx.strokeStyle = '#00e5ff'; ctx.strokeRect(pb[0] + 0.5, pb[1] + 0.5, pb[2] - 1, pb[3] - 1);
    ctx.restore();
  }
  function draw() {
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#173f22'; ctx.fillRect(0, 0, W, H);
    for (let j = Math.floor(cy / CHP); j <= Math.floor((cy + H) / CHP); j++)
      for (let i = Math.floor(cx / CHP); i <= Math.floor((cx + W) / CHP); i++) {
        if (i < 0 || j < 0 || i * CH >= MW || j * CH >= MH) continue;
        ctx.drawImage(getChunk(i, j), i * CHP - cx, j * CHP - cy);
      }

    ctx.save();
    ctx.translate(-cx, -cy);
    // brilho da água
    for (let ty = Math.floor(cy / TILE); ty <= Math.floor((cy + H) / TILE); ty++)
      for (let tx = Math.floor(cx / TILE); tx <= Math.floor((cx + W) / TILE); tx++) {
        if (!isWaterT(mget(tx, ty))) continue;
        const ph = Math.floor((frame + tx * 13 + ty * 7) / 24);
        if (hash2(tx, ty, ph) > 0.72) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(tx * TILE + Math.floor(hash2(tx, ph, 1) * 12), ty * TILE + 4 + Math.floor(hash2(ty, ph, 2) * 8), 3, 1); }
      }

    const e = env();
    Ambient.under(ctx, cx, cy, e);   // brilhos e anéis na água, no chão, antes dos objetos
    const qt = questTarget(S.track);   // uma vez por quadro (antes: de novo no balão e no marcador, cada uma com um find)
    const vis = drawVis, flat = drawFlat;   // arrays reaproveitados: nada de alocar dois arrays novos a cada quadro
    vis.length = 0; flat.length = 0;
    for (const o of objects) {
      if (o.x < cx - 140 || o.x > cx + W + 140 || o.y < cy - 10 || o.y > cy + H + 140) continue;
      if (o.kind.flat) { flat.push(o); continue; }
      // sortY opcional: prédio cuja frente não é a base (ex.: fachada oeste da Matriz) decide a própria
      // profundidade conforme o jogador; os demais objetos não pagam nada (sy fica indefinido)
      if (o.kind.sortY) o.sy = o.kind.sortY(o, pl.x, pl.y);
      vis.push(o);
    }
    for (const o of flat) o.kind.draw(ctx, o, e);
    for (const n of npcs) if (n.vis && n.x > cx - 30 && n.x < cx + W + 30 && n.y > cy - 10 && n.y < cy + H + 40) vis.push({ npc: n, y: n.y });
    vis.push({ player: true, y: pl.y });
    vis.sort(depthCmp);
    for (const v of vis) {
      if (v.player) drawWorldChar(ctx, selectedCharacter, null, state === 'talk' ? 0 : pl.dir, pl.lastH, state === 'talk' ? false : pl.moving, pl.walkIdx, pl.x, pl.y, frame, 1, !!(keys.ShiftLeft || keys.ShiftRight || runToggle));
      else if (v.npc) drawWorldChar(ctx, v.npc.id, v.npc.look, v.npc.dir, v.npc.lastH, v.npc.moving, v.npc.walkIdx, v.npc.x, v.npc.y, frame, 0.95);
      else v.kind.draw(ctx, v, e);
    }

    for (const p of parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      if (p.text) drawPixelText(ctx, p.text, p.x - pixelTextWidth(p.text) / 2, p.y, p.c, '#000');
      else { ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
    }
    ctx.globalAlpha = 1;
    Ambient.over(ctx, cx, cy, e);   // pétalas, borboletas e aves: por cima dos objetos, antes da luz da noite

    // balão de interação com a tecla: "E" no PC, mãozinha no celular
    if (prompt && state === 'world') {
      const label = inputCaps.mode === 'touch' ? t('w_tap') : 'E';   // inputCaps (game.js) é a única fonte de "toque ou teclado?"
      const verb = prompt.npc ? t('w_talk_verb') : t('w_use_verb');
      const txt = `${label} ${verb}`;
      const w = pixelTextWidth(txt) + 8;
      // se a estrela da missão estiver em cima do mesmo morador, o balão sobe para não cobrir a estrela
      const lift = prompt.npc && qt && Math.abs(qt.x - prompt.x) < 12 && Math.abs(qt.y - 30 - prompt.y) < 20 ? 14 : 0;
      const side = prompt.side || 0;
      const bx = Math.round(prompt.x + side * (w / 2 + 9)), by = Math.round(prompt.y - 6 - lift + Math.sin(frame * 0.15) * 1.5);
      ctx.fillStyle = '#002a5c'; ctx.fillRect(bx - w / 2, by - 10, w, 11);
      ctx.fillStyle = '#f5b301'; ctx.fillRect(bx - w / 2, by - 10, w, 1); ctx.fillRect(bx - w / 2, by, w, 1);
      ctx.fillStyle = '#002a5c';
      if (side > 0) { ctx.fillRect(bx - w / 2 - 2, by - 6, 2, 3); ctx.fillRect(bx - w / 2 - 3, by - 5, 1, 1); }       // setinha apontando para o jogador
      else if (side < 0) { ctx.fillRect(bx + w / 2, by - 6, 2, 3); ctx.fillRect(bx + w / 2 + 2, by - 5, 1, 1); }
      else ctx.fillRect(bx - 1, by + 1, 3, 2);
      ctx.fillStyle = '#f5b301'; ctx.fillRect(bx - w / 2 + 2, by - 8, pixelTextWidth(label) + 3, 7);
      drawPixelText(ctx, label, bx - w / 2 + 3, by - 7, '#002a5c');
      drawPixelText(ctx, verb, bx - w / 2 + 6 + pixelTextWidth(label), by - 7, '#ffffff');
    }
    // marcador da missão acompanhada (estrela dourada pulando em cima do objetivo)
    if (qt && state !== 'talk') {
      const yy = Math.round(qt.y - 22 + Math.sin(frame * 0.12) * 2.5);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(Math.round(qt.x) - 4, Math.round(qt.y) - 1, 9, 2);
      drawQuestStar(ctx, Math.round(qt.x), yy);
    }
    ctx.restore();

    drawLighting(cx, cy, e);

    // seta-guia: quando o objetivo está fora da tela, aponta para ele na borda, com a distância
    if (qt && state === 'world') {
      const sx = qt.x - cx, sy = qt.y - cy;
      const off = sx < 10 || sx > W - 10 || sy < 20 || sy > H - 10;
      if (off) {
        const ang = Math.atan2(sy - H / 2, sx - W / 2);
        const ex = Math.max(16, Math.min(W - 16, W / 2 + Math.cos(ang) * (W / 2 - 18)));
        const ey = Math.max(46, Math.min(H - 16, H / 2 + Math.sin(ang) * (H / 2 - 18)));
        drawGuideArrow(ctx, ex, ey, ang, Math.round(guideMeters(pl.x, pl.y, qt.x, qt.y)));
      }
    }

    // nome do lugar
    if (zoneTimer > 0 && zoneLabel) {
      const a = Math.min(1, zoneTimer / 30);
      ctx.globalAlpha = a;
      const w = pixelTextWidth(zoneLabel) + 10;
      ctx.fillStyle = 'rgba(0,42,92,0.85)'; ctx.fillRect(Math.round(W / 2 - w / 2), 30, w, 11);
      ctx.fillStyle = '#f5b301'; ctx.fillRect(Math.round(W / 2 - w / 2), 30, w, 1); ctx.fillRect(Math.round(W / 2 - w / 2), 40, w, 1);
      drawPixelText(ctx, zoneLabel, Math.round(W / 2 - w / 2 + 5), 33, '#ffffff');
      ctx.globalAlpha = 1;
    }

    if (DEV_BOXES) drawDevBoxes(cx, cy);
    if (showMap) drawMap();

    pixelCurtain(ctx, Math.min(1, fade));   // transição em pixel (sprites.js)
  }


  function drawQuestStar(g, x, y) {
    const c = ['#7a4a00', '#f5b301', '#ffe066'];
    for (let r = 0; r < 3; r++) {
      const k = 4 - r;
      g.fillStyle = c[r];
      g.fillRect(x - k, y - 1, k * 2 + 1, 3); g.fillRect(x - 1, y - k, 3, k * 2 + 1);
      g.fillRect(x - k + 2, y - k + 2, (k - 2) * 2 + 1, (k - 2) * 2 + 1);
    }
    g.fillStyle = '#ffffff'; g.fillRect(x - 1, y - 2, 1, 1);
  }
  function drawGuideArrow(g, x, y, ang, meters) {
    g.save();
    g.translate(Math.round(x), Math.round(y));
    g.rotate(ang);
    g.fillStyle = '#002a5c'; g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -7); g.lineTo(-3, 0); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.fillStyle = '#f5b301'; g.beginPath(); g.moveTo(7, 0); g.lineTo(-4, -5); g.lineTo(-2, 0); g.lineTo(-4, 5); g.closePath(); g.fill();
    g.restore();
    const txt = meters >= 1000 ? (meters / 1000).toFixed(1) + 'KM' : meters + 'M';
    const w = pixelTextWidth(txt) + 4;
    const tx = Math.round(Math.max(2, Math.min(W - w - 2, x - w / 2))), ty = Math.round(y + (y > H / 2 ? -18 : 11));
    g.fillStyle = 'rgba(0,42,92,0.85)'; g.fillRect(tx, ty, w, 7);
    drawPixelText(g, txt, tx + 2, ty + 1, '#ffd84d');
  }
  function drawLighting(cx, cy, e) {
    const dk = darkness(), sky = skyTint();
    if (sky[3] > 0.004) { ctx.fillStyle = `rgba(${Math.round(sky[0])},${Math.round(sky[1])},${Math.round(sky[2])},${sky[3].toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    const lamps = e.night;                                         // luzes acesas (inclui o amanhecer e o começo do entardecer, quando dk ~ 0)
    if (dk <= 0.01 && !lamps) return;
    const lights = drawLights;
    lights.length = 0;
    for (const o of objects) {
      if (!o.kind.lights || o.x < cx - 160 || o.x > cx + W + 160 || o.y < cy - 60 || o.y > cy + H + 160) continue;
      for (const l of o.kind.lights(o, e)) lights.push(l);
    }
    if (dk > 0.01) {
      if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCanvas.width = W; lightCanvas.height = H; lightCtx = lightCanvas.getContext('2d'); }
      const g = lightCtx;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      g.fillStyle = `rgba(12,22,72,${dk.toFixed(3)})`;           // azul-noite
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-out';
      lights.push({ x: pl.x, y: pl.y - 12, r: 30, soft: true });
      for (const l of lights) {
        const x = l.x - cx, y = l.y - cy;
        const gr = g.createRadialGradient(x, y, 0, x, y, l.r);
        gr.addColorStop(0, `rgba(0,0,0,${l.soft ? 0.5 : 0.95})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - l.r, y - l.r, l.r * 2, l.r * 2);
      }
      g.globalCompositeOperation = 'source-over';
      ctx.drawImage(lightCanvas, 0, 0);
    }
    // brilho quente (glow radial) dos postes e das janelas: já visível no amanhecer e no fim da tarde, mais forte à noite
    const amt = 0.6 + dk * 0.9;
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      if (l.soft) continue;
      const x = l.x - cx, y = l.y - cy, r = l.r * 0.7;
      const lc = l.c || '255,190,90';                              // cor do brilho (opcional na luz: c = 'r,g,b', k = intensidade)
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${lc},${((l.k || 0.22) * amt).toFixed(3)})`); gr.addColorStop(1, `rgba(${lc},0)`);
      ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      if (l.r <= 40 && !l.c) {                                     // lâmpada/janela: miolo bem claro no centro do glow
        const cr = Math.max(4, l.r * 0.22);
        const cg = ctx.createRadialGradient(x, y, 0, x, y, cr);
        cg.addColorStop(0, `rgba(255,238,190,${(0.5 * amt).toFixed(3)})`); cg.addColorStop(1, 'rgba(255,238,190,0)');
        ctx.fillStyle = cg; ctx.fillRect(x - cr, y - cr, cr * 2, cr * 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function buildMini() {
    miniCanvas = document.createElement('canvas');
    miniCanvas.width = MW; miniCanvas.height = MH;
    const g = miniCanvas.getContext('2d');
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { g.fillStyle = WT_MINI[mget(x, y)]; g.fillRect(x, y, 1, 1); }
    for (const o of objects) {
      if (o.k === 'house' || o.k === 'farmhouse' || o.k === 'shop' || o.k === 'shopside') { g.fillStyle = (o.k === 'shop' || o.k === 'shopside') ? '#9ca3af' : (o.k === 'house' && o.home ? '#0055a4' : '#c2563a'); const b = objBounds(o); g.fillRect(Math.floor(b[0] / TILE), Math.floor(b[1] / TILE), Math.max(1, Math.round(b[2] / TILE)), Math.max(1, Math.round(b[3] / TILE))); }
      else if (['castle', 'church', 'church_w', 'shoshinji', 'tenrikyo', 'ceep', 'nitirem'].includes(o.k)) { g.fillStyle = '#f8fafc'; const b = objBounds(o); g.fillRect(Math.floor(b[0] / TILE), Math.floor(b[1] / TILE), Math.round(b[2] / TILE), Math.max(1, Math.round(b[3] / TILE))); }
    }
  }

  function drawMap() {
    if (!miniCanvas) buildMini();
    ctx.fillStyle = 'rgba(0,10,30,0.8)'; ctx.fillRect(0, 0, W, H);
    const ox = Math.floor((W - MW) / 2), oy = Math.floor((H - MH) / 2) + 6;
    ctx.fillStyle = '#f5b301'; ctx.fillRect(ox - 3, oy - 3, MW + 6, MH + 6);
    ctx.fillStyle = '#002a5c'; ctx.fillRect(ox - 2, oy - 2, MW + 4, MH + 4);
    ctx.drawImage(miniCanvas, ox, oy);
    // névoa nos lugares ainda não descobertos
    for (const z of zones) {
      if (!z.main || S.found[z.id]) continue;
      ctx.fillStyle = 'rgba(0,10,30,0.55)';
      ctx.fillRect(ox + z.x0, oy + z.y0, z.x1 - z.x0 + 1, z.y1 - z.y0 + 1);
    }
    const title = t('w_map_title');
    drawPixelText(ctx, title, Math.round(W / 2 - pixelTextWidth(title) / 2), oy - 11, '#ffd84d', '#000');
    for (const z of zones) {
      if (!z.short) continue;
      if (z.main && !S.found[z.id]) continue;
      const lx = ox + Math.round((z.x0 + z.x1) / 2), ly = oy + Math.round((z.y0 + z.y1) / 2);
      const lbl = z.short;
      const w = pixelTextWidth(lbl);
      ctx.fillStyle = 'rgba(0,30,70,0.75)'; ctx.fillRect(lx - w / 2 - 1, ly - 3, w + 2, 7);
      drawPixelText(ctx, lbl, Math.round(lx - w / 2), ly - 2, z.main ? '#ffffff' : '#c7d2fe');
    }
    for (const o of objects) if (o.k === 'busstop') { const z = zones.find((zz) => zz.bus === o.stop); if (z && S.found[z.id]) { ctx.fillStyle = '#f5b301'; ctx.fillRect(ox + Math.floor(o.x / TILE) - 1, oy + Math.floor(o.y / TILE) - 1, 3, 3); ctx.fillStyle = '#0055a4'; ctx.fillRect(ox + Math.floor(o.x / TILE), oy + Math.floor(o.y / TILE), 1, 1); } }
    const tuti = npcs.find((x) => x.id === 'tuti');
    if (tuti && tuti.vis) {
      const tx = ox + Math.floor(tuti.x / TILE), ty = oy + Math.floor(tuti.y / TILE);
      ctx.fillStyle = '#ffd84d'; ctx.fillRect(tx - 2, ty - 2, 5, 5);
      ctx.fillStyle = '#0055a4'; ctx.fillRect(tx - 1, ty - 1, 3, 3);
    }
    if (Math.floor(frame / 15) % 2 === 0) {
      const px = ox + Math.floor(pl.x / TILE), py = oy + Math.floor(pl.y / TILE);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px - 2, py - 2, 5, 5);
      ctx.fillStyle = '#e11d48'; ctx.fillRect(px - 1, py - 1, 3, 3);
    }
    const hint = t('w_map_hint');
    drawPixelText(ctx, hint, Math.round(W / 2 - pixelTextWidth(hint) / 2), oy + MH + 5, '#cbd5e1');
  }

  // Distância em metros para a seta-guia. O mapa tem escala variável (6 m/tile no miolo da cidade, 13 m/tile na zona
  // rural, por eixo). Se o gerador do mapa exportar WORLD_SCALE_AXES = { u: [[t0, t1, m], ...], v: [...] } (faixas de
  // tiles com metros por tile), cada eixo é integrado faixa a faixa; senão cai na escala única WORLD_SCALE_M.
  function axisMeters(bands, a, b) {
    if (a > b) { const t = a; a = b; b = t; }
    let m = 0;
    for (let i = 0; i < bands.length; i++) {
      const lo = Math.max(a, bands[i][0]), hi = Math.min(b, bands[i][1]);
      if (hi > lo) m += (hi - lo) * bands[i][2];
    }
    return m;
  }
  const SCALE_AXES = typeof WORLD_SCALE_AXES !== 'undefined' && WORLD_SCALE_AXES && WORLD_SCALE_AXES.u && WORLD_SCALE_AXES.v ? WORLD_SCALE_AXES : null;
  function guideMeters(x0, y0, x1, y1) {
    if (!SCALE_AXES) return Math.hypot(x1 - x0, y1 - y0) / TILE * WORLD_SCALE_M;
    return Math.hypot(axisMeters(SCALE_AXES.u, x0 / TILE, x1 / TILE), axisMeters(SCALE_AXES.v, y0 / TILE, y1 / TILE));
  }

  // ================= Entrada específica do mundo =================
  window.addEventListener('keydown', (e) => {
    const kind = keyTargetKind(e);
    if (kind === 'text') return;
    if (state === 'talk' && !e.repeat && !isNativeActivation(e, kind)) {   // botão em foco: Espaço/Enter já o ativam (clique)
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') { e.preventDefault(); advance(); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowLeft') moveChoice(-1);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ArrowRight') moveChoice(1);
    }
  });
  $('btn-dialogue-ok').addEventListener('click', () => { if (state === 'talk') advance(); });
  $('btn-map').addEventListener('click', () => { if (state === 'world') openMap('map'); else if (state === 'worldmap') closeMap(); });
  $('btn-places').addEventListener('click', () => { if (state === 'world') openMap('list'); else if (state === 'worldmap') closeMap(); });
  $('pm-tab-map').addEventListener('click', () => { placeTab = 'map'; renderPlaces(); });
  $('pm-tab-list').addEventListener('click', () => { placeTab = 'list'; renderPlaces(); });
  window.addEventListener('resize', () => { if (state === 'worldmap' && placeTab === 'map') renderPlaces(); });
  $('pm-close').addEventListener('click', () => closeMap());
  $('qb-close').addEventListener('click', () => closeBoard());
  $('btn-quests').addEventListener('click', () => { if (state === 'world') showBoard(); else if (!$('quest-modal').classList.contains('hidden')) closeBoard(); });
  $('btn-wpause').addEventListener('click', () => togglePause());
  $('btn-wmenu').addEventListener('click', (e) => { e.stopPropagation(); setWMenu($('wh-menu').classList.contains('hidden')); });
  ['btn-map', 'btn-quests', 'btn-places', 'btn-passport', 'btn-wpause', 'btn-spots', 'btn-spot-prev', 'btn-spot-next'].forEach((id) => $(id).addEventListener('click', () => setWMenu(false)));
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#wh-menu, #btn-wmenu')) setWMenu(false); });
  // cruz de setas de toque: cada botão vira a tecla de seta (estado próprio do toque, não apaga a seta física)
  for (const [d, k] of [['up', 'ArrowUp'], ['down', 'ArrowDown'], ['left', 'ArrowLeft'], ['right', 'ArrowRight']]) bindTouch($('wbtn-' + d), k);
  bindTouch($('wbtn-act'), 'KeyE');
  $('wbtn-run').addEventListener('pointerdown', (e) => { e.preventDefault(); runToggle = !runToggle; $('wbtn-run').classList.toggle('pressed', runToggle); });
  // A corrida de toque é uma trava: toda soltura geral (transição de estado, menu, Novo Jogo, blur) a desliga, senão o
  // jogador voltava ao mundo correndo sem ter pedido e com o botão aceso.
  onReleaseAllInputs(() => { if (runToggle) { runToggle = false; $('wbtn-run').classList.remove('pressed'); } });

  return {
    start, setScene, begin, leave, isViewing, busy, closeMap, closeBoard, save, hasSave, wipe, isActive, pending, update, draw, music, returnFromStage, stageCleared,
    get state() { return S; },
    // Reescreve o HUD do mundo já (troca de idioma nas Configurações): o cache de texto impediria a atualização
    refreshHud() { if (S && pl) updateHud(true); },
    // Ferramenta de teste (console): World.teleport(tx, ty, hora)
    teleport(tx, ty, hour) { if (!pl) return; pl.x = tx * TILE + 8; pl.y = (ty + 1) * TILE - 2; if (hour != null) S.min = hour * 60; snapCam(); music(); },
    // Coloca o jogador logo acima de um morador, virado para ele (teste)
    pos() { return pl ? { x: pl.x / TILE, y: pl.y / TILE } : null; },
    // Ferramenta de teste: acesso de leitura aos dados do mapa montado (auditoria de colisões e caminhos)
    debug() { build(); return { map, reserved, objects, zones, npcs, MW, MH }; },
    target() { return S ? questTarget(S.track) : null; },
    meet(id) { const n = npcs.find((x) => x.id === id); if (!n || !pl) return false; pl.x = n.x; pl.y = n.y - 12; pl.dir = 0; n.wait = 600; n.target = null; snapCam(); return true; },
  };
})();
