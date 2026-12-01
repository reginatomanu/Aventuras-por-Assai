'use strict';
// Mundo aberto — Aventuras por Assaí
// Mapa de todo o município em vista de cima (3/4), relógio com dia e noite, moradores,
// missões de cuidado (Corações da Comunidade), ônibus circular e portais para as fases.

const World = (() => {
  const MW = WORLD_MW, MH = WORLD_MH, CH = 32, CHP = CH * TILE;
  const MIN_PER_FRAME = 10 / (7 * 60); // 10 minutos do jogo a cada 7 segundos
  const DAY_START = 6 * 60, DAY_END = 26 * 60; // 6:00 até 2:00
  const WEEK = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
  const SAVE_KEY = 'assai_world_v3'; // v3: missões novas (js/quests.js) e moradores novos

  let map = null, reserved = null, built = false;
  const objects = [], decals = [], zones = [], chunks = new Map();
  let npcs = [];
  let S = null; // estado salvo
  let pl = null; // jogador
  const cam = { x: 0, y: 0 };
  let actHeld = true, mapHeld = false, runToggle = false;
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
  const tutiZoneCooldown = {};

  // ================= Construção do mapa =================
  const inb = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
  const mget = (x, y) => (inb(x, y) ? map[y * MW + x] : WT.FOREST);

  // Copa das árvores ocupa 3x3 tiles acima do tronco: reserva esse espaço para nada nascer dentro dela
  const CANOPY = { tree: [1, 2], palm: [1, 2], bush: [0, 1] };
  function addObj(k, tx, ty, props = {}) {
    const kind = WORLD_KINDS[k];
    if (CANOPY[k]) {   // árvore, palmeira e arbusto nunca nascem na mata, na estrada, na água ou no barranco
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
    const b = kind.box ? kind.box(o) : null;
    if (['house', 'shop', 'shopside', 'farmhouse'].includes(k)) {
      const pw = Math.ceil((o.pw || (o.w || 6) * TILE) / TILE), pd = Math.ceil((o.pd || 4 * TILE) / TILE) + 1;
      const x0 = Math.floor((o.k === 'farmhouse' ? o.x : o.x) / TILE);
      for (let y = ty - pd; y <= ty; y++) for (let x = x0; x < x0 + pw; x++) if (inb(x, y)) reserved[y * MW + x] = 1;
    }
    if (b) {
      for (let y = Math.floor(b[1] / TILE); y <= Math.floor((b[1] + b[3] - 1) / TILE); y++)
        for (let x = Math.floor(b[0] / TILE); x <= Math.floor((b[0] + b[2] - 1) / TILE); x++) if (inb(x, y)) reserved[y * MW + x] = 1;
    } else if (inb(tx, ty)) reserved[ty * MW + tx] = 1;
    objects.push(o);
    return o;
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
      zone(id, name, x0, y0, x1, y1, opts = {}) { zones.push({ id, name, x0, y0, x1, y1, ...opts }); },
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
      houseBlocks(blocks, opts = {}) {
        // Casas no tamanho dos personagens: 5 a 7 tiles de largura e 4 de fundo, fileiras de 5 em 5 tiles
        const D = 4;
        let homeDone = false;
        for (const [x0, y0, x1, y1] of blocks) {
          const isHome = opts.home && opts.home[0] === x0 && opts.home[1] === y0;
          for (let base = y1; base - D >= y0; base--) {   // tenta toda linha: a área reservada de cada casa evita sobreposição
            let x = x0 + 1;
            while (x <= x1 - 4) {
              const w = Math.min(x1 - x, 5 + Math.floor(rnd() * 3));
              if (w < 4) break;
              let free = true;
              for (let yy = base - D; yy <= base && free; yy++) for (let xx = x; xx < x + w; xx++) {
                const t = mget(xx, yy);
                if (reserved[yy * MW + xx] || t !== WT.GRASS) { free = false; break; }
              }
              if (!free) { x++; continue; }
              const home = isHome && !homeDone;
              addObj('house', x, base, { w, d: D, seed: Math.floor(rnd() * 100000), garage: !home && w >= 6 && rnd() > 0.6, home, id: home ? 'home' : undefined, roof: home ? '#0055a4' : undefined });
              if (home) homeDone = true;
              x += w + 1;
              // quintal com árvore de vez em quando (a copa precisa caber, senão não planta)
              if (x <= x1 - 1 && rnd() > 0.5) {
                const r = rnd();
                const o = addObj(r > 0.5 ? 'bush' : 'tree', x, base, { type: ['green', 'ipe-amarelo', 'sakura', 'green'][Math.floor(rnd() * 4)], flowers: r > 0.8 ? '#f9a8d4' : null });
                if (o) x += 2;
              }
            }
          }
        }
      },
    };
    buildAssaiMap(m);
    for (const n of WORLD_NPCS) {
      // nunca nascer dentro de prédio: procura o tile livre mais próximo
      if (reserved[n.y * MW + n.x] || WT_SOLID.has(mget(n.x, n.y))) {
        outer: for (let d = 1; d < 12; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
          const x = n.x + dx, y = n.y + dy;
          if (inb(x, y) && !reserved[y * MW + x] && !WT_SOLID.has(mget(x, y))) { n.x = x; n.y = y; break outer; }
        }
      }
    }
    npcs = WORLD_NPCS.map((n) => ({ ...n, look: WORLD_LOOKS[n.id], hx: n.x * TILE + 8, hy: (n.y + 1) * TILE - 2, x: n.x * TILE + 8, y: (n.y + 1) * TILE - 2, dir: 0, lastH: 1, walkIdx: 0, walkT: 0, moving: false, wait: 60 + (n.x * 7) % 120, target: null }));
    built = true;
  }

  // ================= Estado salvo =================
  function newState() {
    const home = objects.find((o) => o.id === 'home');
    return {
      v: 1, x: home ? home.x + home.pw / 2 : 92 * TILE, y: home ? home.y + 10 : 64 * TILE, dir: 0, day: 1, min: DAY_START + 30,
      hearts: 0, score: 0, flags: {}, found: {}, bonus: {}, watered: {}, stages: {},
      q: {}, track: null, got: {},
    };
  }
  function hasSave() { return !!loadJSON(SAVE_KEY, null); }
  function save() {
    if (!S || !pl) return;
    S.x = pl.x; S.y = pl.y; S.dir = pl.dir; S.score = score;
    saveJSON(SAVE_KEY, S);
  }
  function wipe() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* sem storage */ } }

  // ================= Início / fim =================
  function start(fresh) {
    build();
    const saved = fresh ? null : loadJSON(SAVE_KEY, null);
    S = saved && saved.v === 1 ? { ...newState(), ...saved } : newState();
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
    if (tuti && !S.flags.tutiMet) {
      S.flags.tutiMet = true; S.flags.tutiGuiding = true;
      tuti.guiding = true; tuti.x = pl.x + 16; tuti.y = pl.y; tuti.dir = 1; tuti.lastH = -1;
      trail = [];
      setTimeout(() => {
        if (state !== 'world') return;
        const q = qById('q1');
        if (q && !S.q.q1) { talkNpc = tuti; startQuest(q); say(q.steps[0].lines, { then: () => advanceQuest(q) }); }
      }, 900);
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
      tuti.guiding = !!S.flags.tutiGuiding;
      if (tuti.guiding) {
        tuti.x = pl.x - 14; tuti.y = pl.y + 1; tuti.dir = 2; tuti.lastH = 1;
      } else if (!S.flags.tutiMet) {
        // Na primeira chegada à cidade, Tuti espera logo em frente à casa para dar as boas-vindas e guiar o jogador
        tuti.x = pl.x + 18; tuti.y = pl.y + 1; tuti.hx = tuti.x; tuti.hy = tuti.y; tuti.dir = 1; tuti.lastH = -1;
      }
    }
  }

  function leave() {
    if (talk) closeTalk(false);
    talkNpc = null;
    showMap = false;
    $('place-modal').classList.add('hidden');
    save();
    viewing = false;
    pendingStart = false;
    $('world-hud').classList.add('hidden');
  }
  function isViewing() { return viewing; }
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
      if (quiet) { S.q[q.id] = { step: 0, done: false }; if (!S.track || !qById(S.track) || (S.q[S.track] && S.q[S.track].done)) S.track = q.id; }
      else startQuest(q);
    }
  }
  function startQuest(q) {
    S.q[q.id] = { step: 0, done: false };
    S.track = q.id;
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
    if (tuti && tuti.guiding && text) toast(`${lucideSvg('landmark')} <b>Tuti:</b> ${text}`);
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
    Audio8.sfx.achievement();
    toast(`${lucideSvg('heart')} <b>${t('w_q_done')}</b> ${q.title}`);
    if (S.track === q.id) S.track = nextMainId();
    autoStartQuests(false);
    save(); updateHud(true);
    const nx = qById(S.track);
    if (nx && !q.bonus) setTimeout(() => tutiSays(t('w_tuti_next', { q: nx.title })), 1400);
    if (q.bonus) setTimeout(() => offerBonus(q), 600);
  }
  // Ao fim de algumas missões: fase de plataforma bônus (pontos extras)
  function offerBonus(q) {
    if (state !== 'world') { setTimeout(() => offerBonus(q), 400); return; }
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
        const h = Math.floor(S.min / 60) % 24;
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
    for (const k of ['Space', 'Enter', 'KeyE']) keys[k] = false;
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
    const p = WORLD_PLAQUES[id];
    if (!p) return;
    talkNpc = null;
    say(p.slice(1), { speaker: p[0], portrait: '' });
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

  function sleep(passedOut) {
    fadeTo(() => {
      newDay();
      const home = objects.find((o) => o.id === 'home');
      if (home) { pl.x = home.x + home.pw / 2; pl.y = home.y + 10; pl.dir = 0; }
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
        say([t('w_totem')], { speaker: t('w_totem_title'), portrait: '', choices: [[t('w_totem_see'), () => openRankingFromWorld()], [t('w_totem_save'), () => scorePanelFromWorld()], [t('close'), null]] });
        break;
      case 'bus': busMenu(o.stop); break;
      case 'portal': {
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
        else if (o.id === 'sino') { Audio8.sfx.secret(); say(t('w_bell'), { speaker: '', portrait: '' }); }
    }
  }

  function showBoard() {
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

  function openRankingFromWorld() {
    renderRanking($('ranking-list'), 10);
    openModal('ranking-modal');
  }

  function scorePanelFromWorld() {
    save();
    showScorePanel(t('w_totem_title'), t('w_score_msg'), true);
  }

  // ================= Fases (desafios dentro dos locais) =================
  function enterStage(id) {
    save();
    S.ret = { x: pl.x, y: pl.y };
    fadeTo(() => {
      $('world-hud').classList.add('hidden');
      viewing = false;
      lives = 3;
      loadStage(id);
      $('hud').classList.remove('hidden');
      state = 'playing';
      keys.Space = false; jumpHeld = true;
      updateMobileControls();
      showBanner();
      fade = 0; fadeTarget = 0;
    }, null, true);
  }

  function returnFromStage() {
    ['result-screen', 'end-screen', 'hud', 'pause-modal', 'stage-banner'].forEach((id) => $(id).classList.add('hidden'));
    if (S.ret) { pl.x = S.ret.x; pl.y = S.ret.y + 4; delete S.ret; }
    pl.dir = 0;
    for (const n of npcs) if (n.guiding) { n.x = pl.x + 14; n.y = pl.y; n.dir = 1; n.lastH = -1; }
    trail = [];
    snapCam();
    begin();
    save();
  }

  function stageCleared(id, stars) {
    if (!S) return;
    S.stages[id] = Math.max(S.stages[id] || 0, stars);
  }

  // ================= Atualização =================
  function playerBox(x, y) { return [x - 5, y - 5, 10, 5]; }

  function blocked(bx, by, bw, bh, self) {
    const tx0 = Math.floor(bx / TILE), tx1 = Math.floor((bx + bw - 0.01) / TILE);
    const ty0 = Math.floor(by / TILE), ty1 = Math.floor((by + bh - 0.01) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (WT_SOLID.has(mget(tx, ty))) return true;
    if (bx < 0 || by < 0 || bx + bw > MW * TILE || by + bh > MH * TILE) return true;
    for (const o of objects) {
      const b = o.boxC !== undefined ? o.boxC : (o.boxC = o.kind.box ? o.kind.box(o) : null);
      if (!b) continue;
      if (bx < b[0] + b[2] && bx + bw > b[0] && by < b[1] + b[3] && by + bh > b[1]) return true;
    }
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
    let best = null, bd = 24;
    for (const n of npcs) {
      if (!n.vis || n.follow) continue;
      const d = Math.min(Math.hypot(n.x - fx, n.y - 4 - fy), Math.hypot(n.x - pl.x, n.y - pl.y) + 4);
      if (d < bd) { bd = d; best = { npc: n, x: n.x, y: n.y - 30 }; }
    }
    if (best) return best;
    bd = 18;
    for (const o of objects) {
      const act = o.act || o.kind.act || o.id === 'home' || o.id === 'memorial' || o.id === 'matriz' || o.id === 'shoshinji' || o.id === 'tenrikyo' || o.id === 'ceep' || o.id === 'nitirem' || o.id === 'sino';
      if (!act) continue;
      if (Math.abs(o.x - fx) > 130 || Math.abs(o.y - fy) > 80) continue;
      let b = o.boxC !== undefined ? o.boxC : (o.boxC = o.kind.box ? o.kind.box(o) : null);
      if (!b) b = [o.x - 8, o.y - 10, 16, 10];
      const cx = Math.max(b[0], Math.min(fx, b[0] + b[2])), cy = Math.max(b[1], Math.min(fy, b[1] + b[3]));
      const d = Math.hypot(cx - fx, cy - fy);
      // o balão fica ao lado da cabeça do jogador (do lado oposto ao objeto), e não no prédio,
      // para não tapar letreiros, placas nem o próprio objeto
      if (d < bd) { bd = d; best = { obj: o, x: pl.x, y: pl.y - 20, side: b[0] + b[2] / 2 > pl.x + 2 ? -1 : 1 }; }
    }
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
      if (bannerTimer) clearTimeout(bannerTimer);
      $('stage-banner-sub').textContent = t('w_new_place') + ' +100';
      $('stage-banner-title').textContent = z.name;
      $('stage-banner').classList.remove('hidden');
      bannerTimer = setTimeout(() => $('stage-banner').classList.add('hidden'), 2200);
      Audio8.sfx.secret();
      if (z.id === 'tibagi') unlock('tibagi');
      const mains = zones.filter((zz) => zz.main);
      if (mains.every((zz) => S.found[zz.id])) unlock('explorer');
      save();
    }
    const tuti = npcs.find((x) => x.id === 'tuti');
    if (tuti && tuti.guiding && typeof TUTI_ZONE_TIPS !== 'undefined' && TUTI_ZONE_TIPS[z.id]) {
      const now = Date.now();
      if (!tutiZoneCooldown[z.id] || now - tutiZoneCooldown[z.id] > 45000) {
        tutiZoneCooldown[z.id] = now;
        if (!qById(S.track)) toast(`${lucideSvg('landmark')} <b>Tuti:</b> ${TUTI_ZONE_TIPS[z.id]}`);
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
    if (anyModalOpen()) return;
    updateParts();
    if (fade !== fadeTarget) {
      fade += Math.sign(fadeTarget - fade) * 0.08;
      if (Math.abs(fade - fadeTarget) < 0.08) {
        fade = fadeTarget;
        if (fadeCb) { const cb = fadeCb; fadeCb = null; cb(); }
      }
    }
    if (state === 'worldmap') {
      const m = keys.KeyM || keys.Escape;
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
    if (act && !actHeld && prompt) interact(prompt);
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
  let reach = null;
  function walkable(x, y) { return inb(x, y) && !WT_SOLID.has(mget(x, y)) && !reserved[y * MW + x]; }
  function buildReach() {
    reach = new Uint8Array(MW * MH);
    const sp = WORLD_SPOTS.praca || [Math.floor(pl.x / TILE), Math.floor(pl.y / TILE)];
    const q = [sp]; reach[sp[1] * MW + sp[0]] = 1;
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a2 = x + dx, b2 = y + dy;
        if (!inb(a2, b2) || reach[b2 * MW + a2] || WT_SOLID.has(mget(a2, b2))) continue;
        reach[b2 * MW + a2] = 1; q.push([a2, b2]);
      }
    }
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
      card.addEventListener('click', () => teleportZone(z));
      ul.appendChild(card);
    }
    $('pm-tab-map').classList.toggle('active', placeTab === 'map');
    $('pm-tab-list').classList.toggle('active', placeTab === 'list');
    $('pm-map-wrap').classList.toggle('hidden', placeTab !== 'map');
    ul.classList.toggle('hidden', placeTab !== 'list');
  }
  function openMap(tab) {
    if (state !== 'world') return;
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
    const z = zoneAt(pl.x, pl.y - 4);
    setW('wh-place', z ? esc(z.name) : '');
    setW('wh-task', esc(taskText()));
  }

  // ================= Desenho =================
  function getChunk(cx, cy) {
    const key = cx + ',' + cy;
    let c = chunks.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = CHP; c.height = CHP;
    const g = c.getContext('2d');
    const tx0 = cx * CH, ty0 = cy * CH;
    for (let ty = ty0; ty < ty0 + CH; ty++) for (let tx = tx0; tx < tx0 + CH; tx++) {
      if (!inb(tx, ty)) { wr(g, '#173f22', (tx - tx0) * TILE, (ty - ty0) * TILE, TILE, TILE); continue; }
      drawWorldTile(g, mget, tx, ty, (tx - tx0) * TILE, (ty - ty0) * TILE);
    }
    g.save();
    g.translate(-tx0 * TILE, -ty0 * TILE);
    for (const d of decals) {
      if (d.x > (tx0 + CH) * TILE || d.x + d.w < tx0 * TILE || d.y > (ty0 + CH) * TILE || d.y + d.h < ty0 * TILE) continue;
      DECAL_DRAW[d.kind](g, d);
    }
    g.restore();
    for (let ty = ty0 - 1; ty <= ty0 + CH; ty++) for (let tx = tx0 - 1; tx <= tx0 + CH; tx++) {
      if (mget(tx, ty) === WT.FOREST) drawForestCanopy(g, mget, tx, ty, (tx - tx0) * TILE, (ty - ty0) * TILE);
    }
    chunks.set(key, c);
    return c;
  }

  function env() {
    const h = S.min / 60;
    return { night: h >= 18.5 || h < 6.5, frame, watered: S.watered };
  }

  function darkness() {
    const h = S.min / 60;
    if (h < 7) return Math.max(0, 0.45 * (7 - h));
    if (h < 17) return 0;
    if (h < 19) return (h - 17) * 0.16;
    if (h < 21) return 0.32 + (h - 19) * 0.16;
    return 0.64;
  }
  function sunsetTint() {
    const h = S.min / 60;
    if (h >= 16.5 && h < 19.5) return Math.sin(((h - 16.5) / 3) * Math.PI) * 0.18;
    if (h >= 6 && h < 7.5) return Math.sin(((h - 6) / 1.5) * Math.PI) * 0.1;
    return 0;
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
    const vis = [];
    const flat = [];
    for (const o of objects) {
      if (o.x < cx - 140 || o.x > cx + W + 140 || o.y < cy - 10 || o.y > cy + H + 140) continue;
      if (o.kind.flat) flat.push(o); else vis.push(o);
    }
    for (const o of flat) o.kind.draw(ctx, o, e);
    for (const n of npcs) if (n.vis && n.x > cx - 30 && n.x < cx + W + 30 && n.y > cy - 10 && n.y < cy + H + 40) vis.push({ npc: n, y: n.y });
    vis.push({ player: true, y: pl.y });
    vis.sort((a, b) => a.y - b.y);
    for (const v of vis) {
      if (v.player) drawWorldChar(ctx, selectedCharacter, null, pl.dir, pl.lastH, pl.moving, pl.walkIdx, pl.x, pl.y, frame);
      else if (v.npc) drawWorldChar(ctx, v.npc.id, v.npc.look, v.npc.dir, v.npc.lastH, v.npc.moving, v.npc.walkIdx, v.npc.x, v.npc.y, frame, 0.95);
      else v.kind.draw(ctx, v, e);
    }

    for (const p of parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      if (p.text) drawPixelText(ctx, p.text, p.x - pixelTextWidth(p.text) / 2, p.y, p.c, '#000');
      else { ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
    }
    ctx.globalAlpha = 1;

    // balão de interação com a tecla: "E" no PC, mãozinha no celular
    if (prompt && state === 'world') {
      const touch = document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches;
      const label = touch ? t('w_tap') : 'E';
      const verb = prompt.npc ? t('w_talk_verb') : t('w_use_verb');
      const txt = `${label} ${verb}`;
      const w = pixelTextWidth(txt) + 8;
      // se a estrela da missão estiver em cima do mesmo morador, o balão sobe para não cobrir a estrela
      const qtp = prompt.npc && questTarget(S.track);
      const lift = qtp && Math.abs(qtp.x - prompt.x) < 12 && Math.abs(qtp.y - 30 - prompt.y) < 20 ? 14 : 0;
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
    const qt = questTarget(S.track);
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
        drawGuideArrow(ctx, ex, ey, ang, Math.round(Math.hypot(qt.x - pl.x, qt.y - pl.y) / TILE * WORLD_SCALE_M));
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

    if (showMap) drawMap();

    if (fade > 0) { ctx.fillStyle = `rgba(0,8,24,${Math.min(1, fade).toFixed(2)})`; ctx.fillRect(0, 0, W, H); }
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
    const dk = darkness(), tint = sunsetTint();
    if (tint > 0) { ctx.fillStyle = `rgba(255,120,50,${tint.toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    if (dk <= 0.01) return;
    if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCanvas.width = W; lightCanvas.height = H; lightCtx = lightCanvas.getContext('2d'); }
    const g = lightCtx;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    g.fillStyle = `rgba(10,16,48,${dk.toFixed(3)})`;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    const lights = [];
    for (const o of objects) {
      if (!o.kind.lights || o.x < cx - 160 || o.x > cx + W + 160 || o.y < cy - 60 || o.y > cy + H + 160) continue;
      for (const l of o.kind.lights(o, e)) lights.push(l);
    }
    lights.push({ x: pl.x, y: pl.y - 12, r: 30, soft: true });
    for (const l of lights) {
      const x = l.x - cx, y = l.y - cy;
      const gr = g.createRadialGradient(x, y, 0, x, y, l.r);
      gr.addColorStop(0, `rgba(0,0,0,${l.soft ? 0.5 : 0.95})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - l.r, y - l.r, l.r * 2, l.r * 2);
    }
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      if (l.soft) continue;
      const x = l.x - cx, y = l.y - cy, r = l.r * 0.6;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,190,90,${(0.22 * dk).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function buildMini() {
    miniCanvas = document.createElement('canvas');
    miniCanvas.width = MW; miniCanvas.height = MH;
    const g = miniCanvas.getContext('2d');
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { g.fillStyle = WT_MINI[mget(x, y)]; g.fillRect(x, y, 1, 1); }
    for (const o of objects) {
      if (o.k === 'house' || o.k === 'farmhouse' || o.k === 'shop' || o.k === 'shopside') { g.fillStyle = (o.k === 'shop' || o.k === 'shopside') ? '#9ca3af' : (o.k === 'house' && o.home ? '#0055a4' : '#c2563a'); const b = o.kind.box(o); g.fillRect(Math.floor(b[0] / TILE), Math.floor(b[1] / TILE), Math.max(1, Math.round(b[2] / TILE)), Math.max(1, Math.round(b[3] / TILE))); }
      else if (['castle', 'church', 'shoshinji', 'tenrikyo', 'ceep', 'nitirem'].includes(o.k)) { g.fillStyle = '#f8fafc'; const b = o.kind.box(o); g.fillRect(Math.floor(b[0] / TILE), Math.floor(b[1] / TILE), Math.round(b[2] / TILE), Math.max(1, Math.round(b[3] / TILE))); }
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

  // ================= Entrada específica do mundo =================
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (state === 'talk' && !e.repeat) {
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
  // joystick de toque: cada direção ligada vira a tecla de seta correspondente
  const JOY_KEY = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  const joystick = createJoystick($('wjoy'), (dir, on) => { keys[JOY_KEY[dir]] = on; });
  bindTouch($('wbtn-act'), 'KeyE');
  $('wbtn-run').addEventListener('pointerdown', (e) => { e.preventDefault(); runToggle = !runToggle; $('wbtn-run').classList.toggle('pressed', runToggle); });

  return {
    start, begin, leave, isViewing, save, hasSave, wipe, isActive, pending, update, draw, music, returnFromStage, stageCleared,
    get state() { return S; },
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
