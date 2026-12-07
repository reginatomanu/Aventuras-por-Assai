'use strict';
// Aventuras por Assaí — motor principal
// Resolução nativa 384x216: todos os sprites e cenários na mesma densidade de pixels.

const W = 384, H = 216, GY = 184;
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const $ = (id) => document.getElementById(id);
const wrapper = $('game-wrapper');

// ================= Persistência =================
function loadJSON(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; /* sem storage */ } }

const DEFAULT_SETTINGS = { lang: 'pt', music: 50, sfx: 70, hud: 'normal', touch: 'auto', ctrlSize: 'large', ctrlOpacity: 85, leftHanded: false };
// O localStorage pode trazer qualquer coisa (editado, de outra versão, JSON truncado): cada campo é conferido, e o que for
// inválido vira o padrão. Número fora da faixa é limitado à faixa do controle (volume 0..100, opacidade 20..100) e nunca chega
// ao áudio como NaN (AudioParam.value lança TypeError com valor não finito).
function normalizeSettings(raw) {
  const r = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const d = DEFAULT_SETTINGS;
  const pick = (v, list, def) => (list.includes(v) ? v : def);
  const num = (v, lo, hi, def) => (typeof v === 'number' && isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : def);
  return {
    lang: typeof r.lang === 'string' && Object.prototype.hasOwnProperty.call(I18N, r.lang) ? r.lang : d.lang,
    music: num(r.music, 0, 100, d.music), sfx: num(r.sfx, 0, 100, d.sfx),
    hud: pick(r.hud, ['small', 'normal', 'large'], d.hud),
    touch: pick(r.touch, ['auto', 'always', 'never'], d.touch),
    ctrlSize: pick(r.ctrlSize, ['normal', 'large', 'huge'], d.ctrlSize),
    ctrlOpacity: num(r.ctrlOpacity, 20, 100, d.ctrlOpacity),
    leftHanded: typeof r.leftHanded === 'boolean' ? r.leftHanded : d.leftHanded,
  };
}
let settings = normalizeSettings(loadJSON('assai_settings', {}));
let achievements = loadJSON('assai_ach', {});
let bestStars = loadJSON('assai_stars', {});

// ================= Integração com app externo =================
// O app hospedeiro pode chamar:
//   AventurasAssai.setPlayer({ id, name })
//   AventurasAssai.setRankingProvider({ submit(entry): Promise, fetchTop(n): Promise<entry[]> })
//   AventurasAssai.onGameEnd = (resultado) => {...}
//   AventurasAssai.onAchievement = (id) => {...}
//   AventurasAssai.onPointsEvent = (ev) => {...}   // ev = { type, id, value, playerId, sessionId, seq, ts, meta } (docs/pontos.md)
//   AventurasAssai.getEventPoints()                // estimativa local dos pontos do evento do jogador atual
let hostPlayer = null;
// Ranking local: o que estiver no localStorage pode ter sido editado/corrompido; só entra o que é objeto, o resto recomeça do vazio
function readLocalRanking() {
  const list = loadJSON('assai_ranking', []);
  return Array.isArray(list) ? list.filter((e) => e && typeof e === 'object') : [];
}
const localRanking = {
  async submit(entry) {
    const list = readLocalRanking();
    list.push(entry);
    list.sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
    return saveJSON('assai_ranking', list.slice(0, 50));   // false se o navegador não deixou gravar (saveScore só mostra sucesso se salvou)
  },
  async fetchTop(n = 10) { return readLocalRanking().slice(0, n); },
};
let rankingProvider = localRanking;
window.AventurasAssai = {
  setPlayer(p) { hostPlayer = p && p.name ? p : null; refreshNameRow(); },
  setRankingProvider(p) { rankingProvider = p || localRanking; },
  onGameEnd: null,
  onAchievement: null,
  onPointsEvent: null,
  getAchievements: () => ({ ...achievements }),
  getEventPoints: () => getEventPoints(),
};
// Erros que o jogo engole de propósito (hospedeiro, ranking, quadro do loop) vão para o console no máximo 1 vez por segundo
// por origem+mensagem, para um erro que se repete a cada quadro não inundar o console.
const errLog = {};
function reportError(where, err, now = Date.now()) {
  const key = where + ':' + (err && err.message);
  if (errLog[key] !== undefined && now - errLog[key] < 1000) return;
  errLog[key] = now;
  try { console.error('[Aventuras por Assaí] erro em ' + where + ':', err); } catch (e) { /* console indisponível */ }
}
// Chama um gancho do app hospedeiro (AventurasAssai.onGameEnd / onAchievement). Exceção síncrona ou Promise rejeitada
// do aplicativo de fora vira só um aviso no console: nunca pode derrubar a partida nem deixar uma promessa sem tratamento.
function callHost(what, method, ...args) {
  const host = window.AventurasAssai;
  try {
    if (typeof host[method] !== 'function') return;
    const r = host[method](...args);
    if (r && typeof r.then === 'function') r.then(undefined, (e) => reportError('host ' + what, e));
  } catch (e) { reportError('host ' + what, e); }
}

// ================= Pontos do evento (docs/pontos.md) =================
// `score` é do HUD e da diversão; `eventPoints` é a ESTIMATIVA LOCAL do que o app do evento vai validar (a fonte da verdade é o app).
// O jogo reporta EVENTOS (reportPoints -> AventurasAssai.onPointsEvent) e guarda, só para mostrar ao jogador, o que já foi
// concedido: pontos únicos (uma vez por jogador) em assai_pts_once e o consumo do teto diário em assai_pts_day.
const PTS_ONCE_KEY = 'assai_pts_once', PTS_DAY_KEY = 'assai_pts_day';
const EVENT_DAILY_CAP = 300;                                   // por atividade repetível (minigame, fase já concluída), por dia
const EVENT_ONCE = { place: 100, heart: 500, achievement: 200 };   // quest vale o que a missão informa; stage: 300 + 50 por estrela
const EVENT_MINI_RATE = 10;                                    // 1 ponto do evento a cada 10 do minigame
const pointsSession = (() => {
  try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* sem crypto */ }
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
})();
let pointsSeq = 0;
// Mapa { chave: inteiro >= 0 } sem protótipo: o localStorage pode trazer qualquer coisa (editado, truncado), e chave '__proto__' não pode poluir nada
function cleanPtsMap(v) {
  const out = Object.create(null);
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
    let n = 0;
    for (const k of Object.keys(v)) {
      if (k === '__proto__' || ++n > 5000) continue;
      const x = v[k];
      if (typeof x === 'number' && isFinite(x) && x >= 0) out[k] = Math.min(1e9, Math.floor(x));
    }
  }
  return out;
}
// "Dia" do evento = dia civil em America/Sao_Paulo (Assaí), não o do aparelho. Intl pode faltar: o Brasil está sem horário de verão (UTC-3).
let eventDayFmt = null;
function eventDay(now = Date.now()) {
  if (typeof now !== 'number' || !isFinite(now)) now = Date.now();   // NaN/Infinity faria Intl e Date lançarem RangeError
  try {
    if (!eventDayFmt) eventDayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
    const s = eventDayFmt.format(now);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  } catch (e) { /* cai no cálculo manual */ }
  return new Date(now - 3 * 3600e3).toISOString().slice(0, 10);
}
const playerKey = () => (hostPlayer && hostPlayer.id != null ? String(hostPlayer.id) : 'local');
// Espelho em memória: se o localStorage não grava (modo privado, cheio, bloqueado) o contador não pode "esquecer" o que acabou de
// conceder, ou a estimativa local ignoraria dedupe e teto na sessão. Só existe enquanto a gravação falha; ao voltar a gravar, some.
let ptsMem = null;
// Relê do storage a cada uso (eventos são raros): outra aba ou o app podem ter mexido, e o JSON corrompido vira vazio
function readPointsStore() {
  if (ptsMem) {
    const today = eventDay();
    if (ptsMem.day.day !== today) ptsMem.day = { day: today, used: cleanPtsMap(null) };
    return ptsMem;
  }
  const o = loadJSON(PTS_ONCE_KEY, null), d = loadJSON(PTS_DAY_KEY, null), today = eventDay();
  const od = o && typeof o === 'object' ? o : {};
  return {
    once: { done: cleanPtsMap(od.done), rec: cleanPtsMap(od.rec), total: cleanPtsMap(od.total) },   // done: pontos concedidos por (jogador|tipo:id); rec: recorde de fase; total: por jogador
    day: { day: today, used: d && typeof d === 'object' && d.day === today ? cleanPtsMap(d.used) : cleanPtsMap(null) },   // dia de outro dia = contador zerado
  };
}
function getEventPoints() { return readPointsStore().once.total[playerKey() + '|T'] || 0; }

// Reporta um evento de pontos ao app e devolve a estimativa local { gained, left, total }: gained = pontos do evento somados AGORA
// (0 se o ponto único já tinha sido concedido ou o teto do dia acabou), left = o que falta do teto do dia (null nos pontos únicos).
// O evento vai sempre ao app (ele deduplica); localmente só soma na primeira vez.
//   place/heart/achievement: id da zona/missão/conquista.  quest: id; value = recompensa da missão.
//   stage: id = código da fase; value = pontuação da fase (recorde); meta.stars.   minigame: value = pontos da partida.
function reportPoints(type, id, value, meta) {
  id = String(id);
  const pid = playerKey();
  const num = typeof value === 'number' && isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const { once, day } = readPointsStore();
  const k = pid + '|' + type + ':' + id;
  let want = 0, repeat = false, dirty = false;
  if (type === 'minigame') { want = Math.floor(num / EVENT_MINI_RATE); repeat = true; }
  else if (type === 'stage') {
    const stars = meta && typeof meta.stars === 'number' ? Math.max(1, Math.min(3, Math.floor(meta.stars))) : 1;
    if (!(k in once.done)) { want = 300 + 50 * stars; once.done[k] = want; once.rec[k] = num; dirty = true; }   // 1ª vez: valor fixo (já conta o 1º recorde)
    else { want = Math.max(0, num - (once.rec[k] || 0)); repeat = true; }                                      // de novo: só a diferença do recorde
  } else if (!(k in once.done)) {
    want = type === 'quest' ? num : (EVENT_ONCE[type] || 0);
    once.done[k] = want; dirty = true;
  }
  let gained = want, left = null;
  if (repeat) {
    const rk = pid + '|' + type, used = day.used[rk] || 0, room = Math.max(0, EVENT_DAILY_CAP - used);
    gained = Math.min(want, room);
    left = room - gained;
    if (gained > 0) {
      day.used[rk] = used + gained;
      if (type === 'stage') once.rec[k] = (once.rec[k] || 0) + gained;   // o que passou do teto continua valendo para outro dia
      dirty = true;
    }
  }
  if (gained > 0) once.total[pid + '|T'] = (once.total[pid + '|T'] || 0) + gained;
  if (dirty || gained > 0) {
    // Com o espelho ativo grava os dois (o estado completo está em memória); senão só o que mudou
    const ok1 = saveJSON(PTS_ONCE_KEY, once), ok2 = (repeat || ptsMem) ? saveJSON(PTS_DAY_KEY, day) : true;
    ptsMem = ok1 && ok2 ? null : { once, day };
  }
  callHost('onPointsEvent', 'onPointsEvent', {
    type, id, value: typeof value === 'number' && isFinite(value) ? value : null,
    playerId: hostPlayer ? hostPlayer.id : null, sessionId: pointsSession, seq: ++pointsSeq, ts: Date.now(), meta: { ...(meta || {}) },
  });
  return { gained, left, total: once.total[pid + '|T'] || 0 };
}

// ================= Fases =================
const P = (x, y, w, mx = 0, my = 0, sp = 0) => ({ x, y, w, mx, my, sp });
const XY = (arr) => arr.map(([x, y]) => ({ x, y }));
const EN = (arr) => arr.map(([x, min, max, vx]) => ({ x, min, max, vx }));
const TREE_TYPES = ['sakura', 'ipe-branco', 'ipe-amarelo'];
const treesEvery = (from, to, step, offset = 0) => {
  const out = [];
  let i = offset;
  for (let x = from; x < to; x += step) out.push({ x, type: TREE_TYPES[i++ % 3] });
  return out;
};

const STAGES = {
  1: {
    code: '1-1', key: 'stage1', theme: 'day', width: 1240, goalX: 1180, par: 75, next: 2, sign: true,
    platforms: [P(150, 154, 44), P(230, 128, 44), P(330, 150, 40, 26, 0, 0.025), P(460, 128, 44), P(560, 150, 40, 0, 16, 0.03),
      P(680, 126, 44), P(800, 150, 40, 24, 0, 0.03), P(930, 128, 44), P(1040, 152, 44)],
    lanterns: XY([[167, 102], [247, 76], [477, 76], [620, 131], [697, 74], [880, 131], [947, 76], [1057, 100]]),
    enemies: EN([[260, 200, 320, -0.55], [420, 380, 520, 0.6], [640, 600, 760, -0.65], [860, 820, 980, 0.65], [1040, 990, 1120, -0.7]]),
    flowers: XY([[100, 172], [172, 140], [188, 140], [252, 114], [350, 136], [420, 172], [482, 114], [540, 172], [582, 134], [702, 112],
      [760, 172], [822, 136], [952, 114], [1062, 138], [1140, 172]]),
    toriis: [110, 760],
    trees: treesEvery(40, 1150, 72),
    decor: [],
  },
  2: {
    code: '1-2', key: 'stage2', theme: 'sunset', width: 1340, goalX: 1280, par: 85, next: 3, lake: true,
    platforms: [P(140, 152, 40), P(220, 128, 40, 24, 0, 0.03), P(330, 104, 40), P(430, 146, 40, 0, 20, 0.035), P(540, 122, 40),
      P(640, 146, 40, 30, 0, 0.032), P(770, 120, 40, 0, 18, 0.04), P(880, 146, 40), P(980, 124, 40, 26, 0, 0.035),
      P(1100, 140, 36, 0, 36, 0.028), P(1170, 70, 40)],
    lanterns: XY([[155, 100], [235, 76], [345, 52], [555, 70], [785, 50], [895, 94], [1060, 131]]),
    enemies: EN([[200, 160, 300, -0.7], [400, 330, 500, 0.75], [600, 560, 700, -0.8], [760, 720, 860, 0.8], [960, 900, 1060, -0.85], [1150, 1080, 1240, 0.85]]),
    flowers: XY([[100, 172], [160, 138], [240, 114], [350, 90], [366, 90], [450, 132], [470, 172], [560, 108], [660, 132], [700, 172],
      [790, 106], [900, 132], [1000, 110], [1120, 120], [1190, 56], [1240, 172]]),
    toriis: [80, 620],
    trees: treesEvery(50, 1260, 130, 1),
    decor: [],
  },
  3: {
    code: '1-3', key: 'stage3', theme: 'night', width: 1460, goalX: 1380, par: 100, next: 'end', castle: true,
    platforms: [P(130, 150, 36), P(210, 126, 36, 22, 0, 0.035), P(310, 104, 36), P(400, 142, 36, 0, 22, 0.04), P(500, 118, 36, 30, 0, 0.038),
      P(620, 96, 36), P(720, 140, 36, 0, 26, 0.042), P(820, 116, 36), P(920, 140, 36, 32, 0, 0.04), P(1040, 118, 36, 0, 20, 0.045),
      P(1140, 100, 36), P(1230, 146, 36, 20, 0, 0.04)],
    lanterns: XY([[143, 98], [323, 52], [455, 131], [633, 44], [735, 60], [833, 64], [1005, 131], [1153, 48]]),
    enemies: EN([[180, 150, 290, -0.8], [360, 300, 440, 0.85], [560, 480, 640, -0.9], [700, 660, 800, 0.9], [880, 840, 980, -0.95],
      [1080, 1020, 1160, 0.95], [1240, 1190, 1310, -1]]),
    flowers: XY([[90, 172], [146, 136], [228, 112], [326, 90], [416, 128], [470, 172], [518, 104], [636, 82], [736, 126], [836, 102],
      [938, 126], [1056, 104], [1156, 86], [1248, 132], [1300, 172]]),
    toriis: [90, 560, 1100],
    trees: treesEvery(40, 1240, 95, 2),
    decor: [{ t: 'toro', x: 300 }, { t: 'toro', x: 680 }, { t: 'toro', x: 980 }, { t: 'toro', x: 1290 }],
  },
  // Fase bônus (aberta ao concluir uma missão): curta, de dia, com flores em fileira como moedas,
  // escadinhas de plataformas e lanternas douradas no alto. Vale pontos extras e volta ao mapa.
  B: {
    code: 'BÔNUS', key: 'stageB', theme: 'day', width: 980, goalX: 920, par: 40, next: 'map', golden: true, bonus: true,
    platforms: [P(150, 150, 50), P(230, 126, 50), P(310, 102, 50), P(420, 102, 60, 30, 0, 0.03), P(560, 126, 50), P(640, 150, 50),
      P(720, 110, 60, 0, 20, 0.035), P(820, 140, 50)],
    lanterns: XY([[167, 98], [247, 74], [327, 50], [580, 74], [740, 58], [840, 88]]),
    enemies: EN([[380, 340, 460, 0.55], [600, 560, 700, -0.6]]),
    flowers: (() => {
      const f = [];
      for (let x = 60; x < 900; x += 16) f.push([x, 172]);
      [[150, 150, 50], [230, 126, 50], [310, 102, 50], [420, 102, 60], [560, 126, 50], [640, 150, 50], [720, 110, 60], [820, 140, 50]]
        .forEach(([px, py, pw]) => { for (let i = 6; i < pw; i += 12) f.push([px + i, py - 12]); });
      for (let i = 0; i < 8; i++) f.push([360 + i * 14, 60 + Math.round(Math.sin(i / 7 * Math.PI) * -18)]);
      return XY(f);
    })(),
    toriis: [60],
    trees: [{ x: 120, type: 'ipe-branco' }, { x: 300, type: 'ipe-amarelo' }, { x: 520, type: 'ipe-branco' }, { x: 700, type: 'sakura' }, { x: 880, type: 'ipe-branco' }],
    decor: [],
  },
  // Fase 1-4 (portal na calçada do Templo Budista Shoshinji): manhã dourada, lanternas de pedra pelo caminho e o
  // templo de 1948 no fim, com o campanário do sino à esquerda (docs/pesquisa/templo-shoshinji.md). Sem torii: é templo budista.
  4: {
    code: '1-4', key: 'stage4', theme: 'temple', width: 1320, goalX: 1240, par: 85, next: 'map', temple: true,
    platforms: [P(130, 152, 40), P(210, 128, 40), P(300, 150, 36, 28, 0, 0.03), P(410, 124, 40), P(500, 100, 36, 0, 22, 0.035),
      P(600, 128, 40), P(700, 146, 36, 30, 0, 0.034), P(820, 120, 40), P(910, 98, 36, 0, 24, 0.04), P(1010, 126, 40),
      P(1100, 148, 36, 24, 0, 0.038)],
    lanterns: XY([[144, 100], [224, 76], [424, 72], [514, 40], [614, 76], [834, 68], [924, 36], [1024, 74]]),
    enemies: EN([[240, 180, 300, -0.7], [380, 340, 470, 0.75], [560, 520, 660, -0.8], [760, 700, 820, 0.8], [960, 880, 1040, -0.85],
      [1120, 1060, 1180, 0.85]]),
    flowers: XY([[96, 172], [150, 138], [226, 114], [320, 136], [360, 172], [426, 110], [516, 86], [560, 172], [616, 114], [720, 132],
      [780, 172], [836, 106], [926, 84], [1026, 112], [1120, 134], [1180, 172]]),
    toriis: [],
    trees: [{ x: 60, type: 'ipe-branco' }, { x: 270, type: 'ipe-amarelo' }, { x: 470, type: 'ipe-branco' }, { x: 680, type: 'sakura' },
      { x: 880, type: 'ipe-branco' }, { x: 1060, type: 'ipe-amarelo' }],
    decor: [{ t: 'toro', x: 110 }, { t: 'toro', x: 390 }, { t: 'toro', x: 640 }, { t: 'toro', x: 960 }, { t: 'toro', x: 1150 }],
  },
};

const THEMES = {
  day: { sky: ['#2f7fe0', '#3f8eea', '#55a0f2', '#6eb2f7', '#8ac3fa', '#a7d4fc'], hillFar: '#7cc47f', hillNear: '#4fae5a', bush: '#3d9a4c',
    grass: '#3fa34d', grassL: '#6cc46a', dirt: '#a0612f', dirtL: '#c08050', dirtD: '#7a4520', music: 'day', petals: 18, clouds: '#ffffff', cloudsS: '#d6e9fb' },
  sunset: { sky: ['#2b2d6e', '#4b2f86', '#8a3a8f', '#c94f7c', '#f07a5a', '#fbb04a'], hillFar: '#7b3f6e', hillNear: '#3f6b3a', bush: '#2f5a30',
    grass: '#3f7d3a', grassL: '#6aa055', dirt: '#8a4a2a', dirtL: '#a8643a', dirtD: '#5e3018', music: 'sunset', petals: 22, clouds: '#ffc9a8', cloudsS: '#e79a86' },
  night: { sky: ['#060b1f', '#0a1430', '#0e1d44', '#132757', '#18316a', '#1d3b7c'], hillFar: '#1c2a4a', hillNear: '#183a2c', bush: '#123024',
    grass: '#1f5a36', grassL: '#2f7a48', dirt: '#5a3418', dirtL: '#74462a', dirtD: '#3b210f', music: 'night', petals: 16 },
  // manhã dourada no templo (usa a trilha rápida que era da antiga fase secreta)
  temple: { sky: ['#3d78c9', '#5b92d8', '#86b0e3', '#b6cde8', '#ecd8b4', '#f6c98c'], hillFar: '#86b880', hillNear: '#5a9a58', bush: '#3f8048',
    grass: '#48984a', grassL: '#78bf68', dirt: '#b84a3a', dirtL: '#d06a52', dirtD: '#8a3226', music: 'secret', petals: 14, clouds: '#fff7ea', cloudsS: '#f3dcc2' },
};

// ================= Estado =================
let state = 'menu'; // menu | intro | playing | paused | result | won | gameover
let selectedCharacter = 'male';
let manualCharacterSelection = false;
let stageId = 1, cfg = STAGES[1], theme = THEMES.day;
let player, camX = 0, frame = 0;
let platforms = [], lanterns = [], enemies = [], flowers = [], particles = [], popups = [], petals = [];
let score = 0, lives = 3, sakuraCount = 0, totalStars = 0, totalFrames = 0;
let tookDamage = false, scoreSaved = false;
let st = {};
// Entrada em três fontes separadas, combinadas por OU em syncKeys() no começo de cada update():
//   kbKeys    -> teclado físico (keydown/keyup)
//   touchKeys -> joystick e botões virtuais (pointer)
//   pressLatch-> "foi apertado" desde o último quadro: um toque/tecla mais rápido que um quadro (16 ms) ainda é visto
// Antes tudo escrevia direto em keys: soltar o joystick zerava ArrowLeft com a seta física ainda apertada, e um toque
// rápido no botão de ação (pointerdown+pointerup entre dois quadros) se perdia. O jogo só LÊ keys (a foto do quadro).
const keys = {};
const kbKeys = {}, touchKeys = {}, pressLatch = {};
function pressKey(src, code) { src[code] = true; pressLatch[code] = true; }
function syncKeys() {
  for (const k in keys) keys[k] = false;
  for (const k in kbKeys) if (kbKeys[k]) keys[k] = true;
  for (const k in touchKeys) if (touchKeys[k]) keys[k] = true;
  for (const k in pressLatch) if (pressLatch[k]) { keys[k] = true; pressLatch[k] = false; }
}
// "Consome" teclas de ação (ex.: o Enter que fechou um diálogo não pode valer como ação no mundo). Quem segue apertado
// volta no próximo syncKeys, mas as bordas (actHeld/jumpHeld) impedem que isso conte como novo toque.
function consumeKeys(...codes) { for (const c of codes) { keys[c] = false; pressLatch[c] = false; } }
// Quem guarda estado de entrada além de keys (joystick, botões virtuais pressionados) registra aqui como se solta.
const inputReleasers = [];
const onReleaseAllInputs = (fn) => { inputReleasers.push(fn); };
let jumpHeld = false, jumpBuffer = 0, coyote = 0;
let typewriterTimer = null, bannerTimer = null, pausedFrom = null, settingsReturn = null;

const GRAV = 0.22, MAXFALL = 5.2, SPEED = 1.75, ACC = 0.3, JUMP = -5.25, JUMP_CUT = -2;
// Dificuldade baixa (jogo para todas as idades): bichinhos mais lentos, invencibilidade longa depois do dano, perdão maior
// para pular fora da borda (coyote) e apertar cedo (buffer), pisão mais tolerante e penalidade de pontos pequena.
// Sem checkpoints: ao perder todos os corações o jogador volta ao começo da fase com os corações cheios, sem fim de jogo
// dentro dos desafios. Os toriis são só cenário.
const EASY = { enemySpeed: 0.75, invFrames: 150, hurtPenalty: 50, coyote: 9, buffer: 10, stompTol: 7 };

const STARS_BG = Array.from({ length: 70 }, (_, i) => ({ x: (i * 137 + 11) % W, y: 4 + ((i * 89) % 120), big: i % 7 === 0, ph: i * 0.7 }));

// ================= Capacidades de entrada (fonte única de verdade) =================
// Só aqui se decide "há toque?", "há teclado/mouse?" e qual interface mostrar (joystick e botões virtuais,
// dicas de teclado, rótulo do balão de interação). Antes, game.js, world.js e o CSS usavam critérios diferentes
// (largura da janela, 'pointer: coarse', classe 'touch' que nunca existia) e se contradiziam.
//   inputCaps.touch / .fine  -> o aparelho tem tela de toque / tem mouse ou touchpad (any-pointer / any-hover)
//   inputCaps.mode           -> 'touch' ou 'kbd': que tipo de dica mostrar. Só-toque = sempre 'touch'; sem toque = sempre 'kbd';
//                               híbrido (notebook com tela de toque) segue o último tipo de entrada realmente usado.
//   inputCaps.virtualControls() -> joystick e botões virtuais devem aparecer? (nunca sem toque, mesmo em "Sempre")
// O resultado vai para <html data-input="touch|kbd"> e o CSS esconde as dicas de teclado (.desktop-only) por ele.
const inputCaps = (() => {
  const QUERIES = ['(any-pointer: coarse)', '(any-pointer: fine)', '(any-hover: hover)', '(pointer: coarse)'];
  const keep = [];                 // mantém os MediaQueryList vivos (senão o navegador pode descartar os ouvintes)
  let hasTouch = false, hasFine = false, primaryCoarse = false, touchSeen = false;
  let last = null;                 // último tipo de entrada usado: 'touch' | 'kbd' | null (nenhum ainda)
  let mode = 'kbd';
  const mq = (q) => { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } };

  function recompute() {
    hasTouch = touchSeen || (navigator.maxTouchPoints || 0) > 0 || mq('(any-pointer: coarse)');
    hasFine = mq('(any-pointer: fine)') || mq('(any-hover: hover)');
    primaryCoarse = mq('(pointer: coarse)');
    const next = !hasTouch ? 'kbd' : !hasFine ? 'touch' : (last || (primaryCoarse ? 'touch' : 'kbd'));
    const changed = next !== mode;
    mode = next;
    document.documentElement.dataset.input = mode;
    return changed;
  }
  // Relê o aparelho e, se algo que importa mudou, atualiza os controles na tela
  function refresh() {
    const before = hasTouch;
    const changed = recompute();
    if (changed || before !== hasTouch) updateMobileControls();
  }
  // Registra o tipo de entrada que o jogador acabou de usar (só muda a interface em aparelho híbrido)
  function note(kind) {
    if (kind === 'touch') touchSeen = true;   // um toque de verdade prova que há tela de toque, mesmo que o navegador não declare
    if (kind === last) return;
    last = kind;
    refresh();
  }
  const api = {
    get touch() { return hasTouch; },
    get fine() { return hasFine; },
    get mode() { return mode; },
    // "Automático" segue o aparelho; "Sempre" mantém na tela (em aparelho com toque) mesmo se o último uso foi o teclado; "Nunca" esconde.
    virtualControls() {
      if (!hasTouch || settings.touch === 'never') return false;
      return settings.touch === 'always' || mode === 'touch';
    },
    refresh, note,
  };
  QUERIES.forEach((q) => {
    try {
      const m = window.matchMedia(q);
      keep.push(m);
      if (m.addEventListener) m.addEventListener('change', refresh); else if (m.addListener) m.addListener(refresh);
    } catch (e) { /* navegador sem matchMedia: fica só com maxTouchPoints */ }
  });
  recompute();
  // pointerdown: toque/caneta => 'touch'; mouse => 'kbd' (teclado e mouse são o mesmo "lado" PC)
  window.addEventListener('pointerdown', (e) => note(e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'kbd'), true);
  return api;
})();

// ================= Configurações =================
function updateTouchControlSize() {
  const mc = $('mobile-controls');
  if (!mc || !inputCaps.touch) return;   // sem toque os controles nunca aparecem: não há o que dimensionar
  const sizeKey = settings.ctrlSize || 'large';
  mc.dataset.ctrlSize = sizeKey;
  // Botões maiores (acessibilidade): mesmo o "Normal" passa do alvo de toque recomendado (~48 px) em qualquer celular
  const factor = { normal: 0.13, large: 0.17, huge: 0.21 }[sizeKey] || 0.17;
  const baseW = wrapper.clientWidth || window.innerWidth || 800;
  const px = Math.round(Math.max(72, Math.min(200, baseW * factor)));
  const jumpPx = Math.round(px * 1.15);
  mc.style.setProperty('--ctrl-size', px + 'px');
  const wc = $('world-controls');
  if (wc) { wc.style.setProperty('--ctrl-size', px + 'px'); wc.style.opacity = settings.ctrlOpacity / 100; wc.classList.toggle('left-handed', !!settings.leftHanded); }
  [$('btn-left'), $('btn-right'), $('btn-down')].forEach((b) => {
    if (!b) return;
    b.style.width = px + 'px';
    b.style.height = px + 'px';
    b.style.fontSize = Math.round(px * 0.44) + 'px';
  });
  const jb = $('btn-jump');
  if (jb) {
    jb.style.width = jumpPx + 'px';
    jb.style.height = jumpPx + 'px';
    jb.style.fontSize = Math.round(jumpPx * 0.44) + 'px';
  }
}
// (resize: o ouvinte único lá embaixo chama inputCaps.refresh + updateMobileControls, que redimensiona quando os controles estão na tela)
// Girar a tela muda o tamanho útil e às vezes as capacidades (teclado/dock conectado): relê tudo depois que o navegador assentar
window.addEventListener('orientationchange', () => {
  forgetAllInputs();   // o dedo que estava no botão não vai receber pointerup depois da rotação
  setTimeout(() => { inputCaps.refresh(); updateTouchControlSize(); }, 120);
});

function applySettings() {
  LANG = settings.lang;
  applyI18n();
  Audio8.setVolumes(settings.music / 100, settings.sfx / 100);
  wrapper.dataset.hud = settings.hud;
  updateTouchControlSize();
  $('mobile-controls').style.opacity = settings.ctrlOpacity / 100;
  $('mobile-controls').classList.toggle('left-handed', !!settings.leftHanded);
  $('set-lang').value = settings.lang;
  $('set-music').value = settings.music; $('set-music-val').textContent = settings.music + '%';
  $('set-sfx').value = settings.sfx; $('set-sfx-val').textContent = settings.sfx + '%';
  $('set-hud').value = settings.hud;
  $('set-touch').value = settings.touch;
  $('set-ctrl-size').value = settings.ctrlSize;
  $('set-ctrl-opacity').value = settings.ctrlOpacity; $('set-ctrl-opacity-val').textContent = settings.ctrlOpacity + '%';
  $('set-left').checked = !!settings.leftHanded;
  saveJSON('assai_settings', settings);
  updateMobileControls();
  if (worldReady()) World.refreshHud();   // HUD do mundo tem cache de texto: sem isto o dia da semana/rótulos ficavam no idioma antigo
  if (player && cfg) { delete hudCache['hud-goal']; updateHUD(); }   // objetivo da fase no idioma novo
  if (tutorialOpen()) renderTutorial();
  if (state === 'intro') $('dialogue-text').textContent = t((introBack ? 'dialogue_back_' : 'dialogue_') + selectedCharacter);
}

function bindSetting(id, key, transform = (v) => v, evt = 'input') {
  $(id).addEventListener(evt, (e) => {
    settings[key] = transform(e.target.type === 'checkbox' ? e.target.checked : e.target.value);
    applySettings();
  });
}
// Controle deslizante: arrastar dispara dezenas de 'input' por segundo. Enquanto arrasta, só aplica o efeito leve
// (volume/opacidade e o rótulo de %); o applySettings completo (applyI18n, localStorage) roda uma vez no 'change'.
function bindSlider(id, key, live) {
  const el = $(id);
  el.addEventListener('input', () => {
    settings[key] = Number(el.value);
    $(id + '-val').textContent = settings[key] + '%';
    live();
  });
  el.addEventListener('change', () => { settings[key] = Number(el.value); applySettings(); });
}
bindSetting('set-lang', 'lang', String, 'change');
bindSlider('set-music', 'music', () => Audio8.setVolumes(settings.music / 100, settings.sfx / 100));
bindSlider('set-sfx', 'sfx', () => Audio8.setVolumes(settings.music / 100, settings.sfx / 100));
bindSetting('set-hud', 'hud', String, 'change');
bindSetting('set-touch', 'touch', String, 'change');
bindSetting('set-ctrl-size', 'ctrlSize', String, 'change');
bindSlider('set-ctrl-opacity', 'ctrlOpacity', () => {
  $('mobile-controls').style.opacity = settings.ctrlOpacity / 100;
  const wc = $('world-controls'); if (wc) wc.style.opacity = settings.ctrlOpacity / 100;
});
bindSetting('set-left', 'leftHanded', Boolean, 'change');
$('set-sfx').addEventListener('change', () => Audio8.sfx.coin());

$('btn-fullscreen').addEventListener('click', () => {
  const el = document.documentElement;
  if (!document.fullscreenElement) {
    (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el);
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } else if (document.exitFullscreen) document.exitFullscreen();
});

// Mostra o joystick/botões virtuais só quando inputCaps manda (aparelho com toque) e o estado pede.
window.addEventListener('resize', () => { inputCaps.refresh(); updateMobileControls(); });
function updateMobileControls() {
  const touchOn = inputCaps.virtualControls();
  const show = touchOn && state === 'playing';
  const showW = touchOn && state === 'world';
  const flip = $('mobile-controls').classList.contains('hidden') === show || $('world-controls').classList.contains('hidden') === showW;
  $('mobile-controls').classList.toggle('hidden', !show);
  $('world-controls').classList.toggle('hidden', !showW);
  if (flip) releaseAllInputs();   // controle que aparece/some não pode deixar direção ou botão preso
  if (show || showW) updateTouchControlSize();
  syncMiniHud(touchOn);
}
// Minigame da cena (js/minigame-tanabata.js): no toque só o botão de pausa do #hud aparece (classe .mini esconde o resto do HUD da fase);
// sem toque o teclado já pausa (P/Esc) e o #hud segue escondido. Fora do minigame só tira a classe: o #hud da fase não é mexido aqui.
function syncMiniHud(touchOn) {
  const hud = $('hud');
  const mini = typeof Minigame !== 'undefined' && Minigame.active;
  hud.classList.toggle('mini', mini);
  if (mini) hud.classList.toggle('hidden', !(touchOn && (state === 'playing' || state === 'paused')));
}

// ================= Entrada =================
const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
// Quem recebeu a tecla? Campo de texto/seleção é do navegador (setas, Espaço e letras mexem no campo: nem preventDefault,
// nem ação do jogo). Em botão, Espaço/Enter já o ativam nativamente (o clique cuida da ação), então o jogo não age junto;
// o resto das teclas (setas, WASD, E, P, Esc...) continua sendo do jogo. world.js usa os mesmos dois helpers.
function keyTargetKind(e) {
  const el = e.target;
  if (!el || !el.tagName) return null;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || el.isContentEditable) return 'text';
  return tag === 'BUTTON' ? 'button' : null;
}
const isNativeActivation = (e, kind) => kind === 'button' && (e.code === 'Space' || e.code === 'Enter');

// Esc: primeiro fecha o que está por cima (modal, painel); só sem nada aberto alterna a pausa
function onEscape() {
  const top = topModal();
  if (top) { closeModal(top); return; }
  if (state === 'panel') { leaveEndScreen(); return; }
  if (state === 'playing' || state === 'world' || state === 'paused') togglePause();
}

window.addEventListener('keydown', (e) => {
  const kind = keyTargetKind(e);
  if (kind === 'text') {
    // Campo/seleção/controle deslizante é do navegador: nenhuma tecla do jogo age aqui, com uma exceção. O Esc fecha o modal
    // de cima mesmo com o foco num select ou slider (as Configurações são cheias deles e só fechavam com o mouse). Fora de
    // modal o Esc não faz nada aqui (não pode descartar a tela final enquanto se digita o nome); em composição de IME ele é do IME.
    if (e.code === 'Escape' && !e.repeat && !e.isComposing) { const top = topModal(); if (top) closeModal(top); }
    return;
  }
  inputCaps.note('kbd');   // em aparelho híbrido, as dicas passam a mostrar o teclado
  if (isNativeActivation(e, kind)) return;
  // Tutorial aberto fica com o teclado (por cima da pausa e do mundo)
  if (tutorialOpen()) {
    if (e.repeat) return;
    if (e.code === 'Escape') closeTutorial();
    else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowRight' || e.code === 'KeyD') tutorialStep(1);
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') tutorialStep(-1);
    if (GAME_KEYS.includes(e.code) || e.code === 'Enter') e.preventDefault();
    return;
  }
  physicalDown[e.code] = true;
  // repeat de uma seta/WASD/Shift que está apertada mas fora de keys (foi solta por uma transição ou pelo blur): o jogo reassume
  if (e.repeat && !kbKeys[e.code] && HELD_WORLD.includes(e.code)) inputsDirty = true;
  if (!e.repeat) pressKey(kbKeys, e.code);
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
  // Segurar a tecla gera repeat: Enter mantido na tela inicial pulava a abertura, P/Esc alternavam a pausa várias vezes
  if (e.repeat) return;
  if (state === 'intro' && (e.code === 'Space' || e.code === 'Enter')) closeIntro();
  else if (state === 'menu' && e.code === 'Enter' && !anyModalOpen()) startGame();
  else if (state === 'spots' && e.code === 'Escape') $('spot-back').click();
  else if (e.code === 'Escape') onEscape();
  else if (e.code === 'KeyP' && !anyModalOpen() && (state === 'playing' || state === 'world' || state === 'paused')) togglePause();
});
// Clique de mouse/toque deixa o foco no botão: aí Espaço/Enter (ações do jogo) seriam "comidos" pelo botão. Só o clique
// vindo do teclado (detail 0, navegação por Tab) mantém o foco.
window.addEventListener('click', (e) => {
  if (e.detail === 0) return;
  const b = e.target && e.target.closest && e.target.closest('button');
  if (b) b.blur();
});
window.addEventListener('keyup', (e) => { kbKeys[e.code] = false; delete physicalDown[e.code]; });

// Solta TUDO de uma vez: teclas, direções do joystick e botões virtuais. Chamado ao perder o foco/ficar oculto e em toda
// transição de estado, porque o keyup/pointerup pode nunca chegar (a janela perdeu o foco, o botão foi escondido, o diálogo
// abriu no meio do toque). Nada de ação dispara sozinho depois da transição (keydown com repeat é ignorado), mas um jogador
// que segue segurando a seta não pode ter de soltar e apertar de novo: physicalDown lembra o que está fisicamente apertado e
// restoreHeldMovement() devolve SÓ movimento e corrida a keys quando o jogo volta a aceitar entrada (ver update()).
const physicalDown = {};
const HELD_WORLD = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight'];
// Na fase de plataforma, Cima/W é pulo e Baixo/S é descer da plataforma: são ações, então só o horizontal volta
const HELD_PLATFORM = ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'];
let inputsDirty = false;   // houve soltura geral e ainda não se devolveu o que segue apertado
function releaseAllInputs() {
  for (const k in keys) keys[k] = false;
  for (const k in kbKeys) kbKeys[k] = false;
  for (const k in touchKeys) touchKeys[k] = false;
  for (const k in pressLatch) pressLatch[k] = false;
  for (const fn of inputReleasers) fn();
  inputsDirty = true;
}
function restoreHeldMovement() {
  inputsDirty = false;
  for (const code of state === 'playing' ? HELD_PLATFORM : HELD_WORLD) if (physicalDown[code]) kbKeys[code] = true;
}
// Perda de foco/ocultação/rotação: aqui o keyup pode nunca chegar, então se esquece até o que estava fisicamente apertado
function forgetAllInputs() {
  for (const k in physicalDown) delete physicalDown[k];
  releaseAllInputs();
  inputsDirty = false;
}
window.addEventListener('blur', forgetAllInputs);
window.addEventListener('pagehide', forgetAllInputs);

function bindTouch(btn, code) {
  let pid = null;
  const release = () => {
    if (pid !== null && btn.releasePointerCapture) try { btn.releasePointerCapture(pid); } catch (_) {}
    pid = null; touchKeys[code] = false; btn.classList.remove('pressed');
  };
  const on = (e) => { e.preventDefault(); pid = e.pointerId != null ? e.pointerId : null; pressKey(touchKeys, code); btn.classList.add('pressed'); if (btn.setPointerCapture && e.pointerId != null) try { btn.setPointerCapture(e.pointerId); } catch (_) {} };
  const off = (e) => { e.preventDefault(); release(); };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off);
  btn.addEventListener('lostpointercapture', off);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  onReleaseAllInputs(release);
}
bindTouch($('btn-left'), 'ArrowLeft');
bindTouch($('btn-right'), 'ArrowRight');
bindTouch($('btn-jump'), 'Space');
if ($('btn-down')) bindTouch($('btn-down'), 'ArrowDown');

// Desbloqueia áudio no primeiro toque/clique
const unlockAudio = () => {
  Audio8.ensure();
  if (state === 'menu') Audio8.playMusic('title');
  window.removeEventListener('pointerdown', unlockAudio);
  window.removeEventListener('keydown', unlockAudio);
};
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  forgetAllInputs();
  if (state === 'playing' || state === 'world') togglePause();
});

// ================= Menu / UI =================
function selectChar(c, silent) {
  selectedCharacter = c;
  if (!silent) manualCharacterSelection = true;
  $('select-male').classList.toggle('selected', c === 'male');
  $('select-female').classList.toggle('selected', c === 'female');
  if (!silent) Audio8.sfx.select();
}
$('select-male').addEventListener('click', () => selectChar('male'));
$('select-female').addEventListener('click', () => selectChar('female'));
$('btn-start').addEventListener('click', () => startGame());
$('btn-dialogue-ok').addEventListener('click', closeIntro);
$('btn-result-continue').addEventListener('click', continueAfterResult);
$('btn-restart').addEventListener('click', leaveEndScreen);
$('btn-new-game').addEventListener('click', () => {
  if (!window.confirm(t('w_confirm_new'))) return;
  World.wipe();
  startGame(true);
});
$('btn-menu').addEventListener('click', goToMenu);
$('btn-quit').addEventListener('click', goToMenu);
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-pause-tutorial').addEventListener('click', () => { $('pause-modal').classList.add('hidden'); openTutorial(() => { if (state === 'paused') $('pause-modal').classList.remove('hidden'); }); });
$('btn-pause-settings').addEventListener('click', () => { $('pause-modal').classList.add('hidden'); openModal('settings-modal', 'pause-modal'); });
$('btn-open-settings').addEventListener('click', () => openModal('settings-modal'));
$('btn-open-ranking').addEventListener('click', () => { renderRanking($('ranking-list'), 10); openModal('ranking-modal'); });
$('btn-open-achievements').addEventListener('click', () => { renderAchievements(); openModal('achievements-modal'); });
$('btn-open-passport').addEventListener('click', openPassport);
$('btn-passport').addEventListener('click', openPassport);
document.querySelectorAll('.close-modal').forEach((b) => b.addEventListener('click', () => closeModal(b.closest('.overlay').id)));
$('btn-save-score').addEventListener('click', saveScore);
// Enter no campo do nome salva (antes o keydown global ignora campos de texto e nada acontecia). isComposing: Enter do IME só confirma a palavra.
$('player-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.repeat && !e.isComposing) { e.preventDefault(); saveScore(); }
});

function openModal(id, returnTo = null) {
  releaseAllInputs();
  settingsReturn = returnTo;
  $(id).classList.remove('hidden');
  Audio8.sfx.select();
}
// Fonte única de "há modal aberto?". A ordem é a do DOM: todos os .overlay têm o mesmo z-index, então o último
// aberto da lista é o que aparece por cima (e o que o Esc fecha primeiro).
const MODAL_IDS = ['place-modal', 'quest-modal', 'ranking-modal', 'achievements-modal', 'passport-modal', 'settings-modal'];
const MODAL_ELS = MODAL_IDS.map($);   // elementos guardados: o mundo consulta isto a cada quadro
function topModal() {
  for (let i = MODAL_ELS.length - 1; i >= 0; i--) if (!MODAL_ELS[i].classList.contains('hidden')) return MODAL_IDS[i];
  return null;
}
function anyModalOpen() { return topModal() !== null; }
function closeModal(id) {
  releaseAllInputs();
  if (id === 'place-modal') World.closeMap();          // o mapa-múndi e o quadro mexem no estado do mundo
  else if (id === 'quest-modal') World.closeBoard();
  else {
    $(id).classList.add('hidden');
    if (settingsReturn && id === 'settings-modal') { $(settingsReturn).classList.remove('hidden'); settingsReturn = null; }
  }
}
// Fecha todos os modais de uma vez (entrar no jogo, voltar ao menu, entrar numa fase): nada fica aberto por cima da tela nova
function closeAllModals() {
  MODAL_IDS.forEach((id) => $(id).classList.add('hidden'));
  settingsReturn = null;
}
// "Voltar ao mapa" do painel de pontuação (botão e Esc)
function leaveEndScreen() { $('end-screen').classList.add('hidden'); World.returnFromStage(); }

function toast(html) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = html;
  $('toast-area').appendChild(el);
  setTimeout(() => el.remove(), 3100);
}

const LUCIDE_SVGS = {
  flame: '<svg class="lucide lucide-flame" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  bug: '<svg class="lucide lucide-bug" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/></svg>',
  landmark: '<svg class="lucide lucide-landmark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>',
  star: '<svg class="lucide lucide-star" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  heart: '<svg class="lucide lucide-heart" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
  lock: '<svg class="lucide lucide-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  medal: '<svg class="lucide lucide-medal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/></svg>',
};
const lucideSvg = (name) => LUCIDE_SVGS[name] || LUCIDE_SVGS.medal;

const ACH_LIST = [
  { id: 'lanterns', icon: 'flame' }, { id: 'enemies', icon: 'bug' },
  { id: 'stars', icon: 'star' }, { id: 'nohit', icon: 'heart' },
  // 'heart', 'hearts5' e 'tibagi' eram do mapa aberto (missões e mirante) e ficaram fora até voltarem às cenas
  { id: 'explorer', icon: 'landmark' }, { id: 'passport', icon: 'medal' },
];
function unlock(id) {
  if (achievements[id]) return;
  achievements[id] = Date.now();
  saveJSON('assai_ach', achievements);
  const a = ACH_LIST.find((x) => x.id === id);
  setTimeout(() => {
    toast(`${lucideSvg(a ? a.icon : 'medal')} <b>${t('ach_unlocked')}</b> ${t('ach_' + id)}`);
    Audio8.sfx.achievement();
  }, 350);
  callHost('onAchievement', 'onAchievement', id);
  reportPoints('achievement', id);
}

function renderAchievements() {
  $('achievements-list').innerHTML = ACH_LIST.map((a) => `
    <li class="${achievements[a.id] ? 'on' : ''}">
      <span class="ach-icon">${lucideSvg(achievements[a.id] ? a.icon : 'lock')}</span>
      <div><div class="ach-name">${t('ach_' + a.id)}</div><div class="ach-desc">${t('ach_' + a.id + '_d')}</div></div>
    </li>`).join('');
}

// ================= Passaporte de Assaí =================
// Um carimbo por lugar aberto (SPOTS): ouvir a história do lugar (placa ou Tuti) + vencer o desafio do lugar (SPOT_STAGE, pelo
// menos 1 estrela em bestStars). O gesto (tocar o sino, jogar o Tanabata) aparece como extra onde existe. Fica num registro
// próprio, como as conquistas: o save do mundo é por cena. Com todos os carimbos, o Tuti comemora (World.passportCheck).
const PASSPORT_KEY = 'assai_passport';
const PASSPORT_GESTURE = { budista: 'pp_g_bell', ikeda: 'pp_g_tanabata' };
function readPassport() {
  const v = loadJSON(PASSPORT_KEY, {});
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}
let passport = readPassport();
const isOpenSpot = (id) => SPOTS.some((s) => s.open && s.id === id);
function markPassport(place, part) {
  if (!isOpenSpot(place) || !['story', 'gesture'].includes(part)) return;
  const e = passport[place] && typeof passport[place] === 'object' ? passport[place] : (passport[place] = {});
  if (e[part]) return;
  e[part] = 1;
  saveJSON(PASSPORT_KEY, passport);
}
function stampParts(id) {
  const e = passport[id] && typeof passport[id] === 'object' ? passport[id] : {}, st = SPOT_STAGE[id];
  return { story: !!e.story, stage: st !== undefined && (bestStars[st] || 0) > 0, gesture: !!e.gesture };
}
function stampDone(id) { const p = stampParts(id); return p.story && p.stage; }
function passportCount() {
  const open = SPOTS.filter((s) => s.open);
  return { n: open.filter((s) => stampDone(s.id)).length, total: open.length };
}
// Carimbos que acabaram de ser completados (avisa cada um uma vez só); devolve true se o passaporte ficou completo agora
function collectNewStamps() {
  const got = passport.stamps && typeof passport.stamps === 'object' ? passport.stamps : (passport.stamps = {});
  let changed = false;
  for (const s of SPOTS) {
    if (!s.open || got[s.id] || !stampDone(s.id)) continue;
    got[s.id] = 1; changed = true;
    toast(`${lucideSvg('medal')} <b>${t('pp_stamp_got')}</b> ${esc(t('spot_' + s.id))}`);
    Audio8.sfx.achievement();
  }
  const { n, total } = passportCount();
  const completedNow = total > 0 && n === total && !passport.done;
  if (completedNow) { passport.done = 1; changed = true; }
  if (changed) saveJSON(PASSPORT_KEY, passport);
  return completedNow;
}
function renderPassport() {
  const { n, total } = passportCount();
  $('passport-count').textContent = t('pp_count', { n, t: total });
  const ok = (on, label) => `<span class="pp-part${on ? ' on' : ''}">${on ? '✔' : '○'} ${esc(label)}</span>`;
  $('passport-list').innerHTML = SPOTS.filter((s) => s.open).map((s) => {
    const p = stampParts(s.id), st = SPOT_STAGE[s.id], done = p.story && p.stage, g = PASSPORT_GESTURE[s.id];
    return `<li class="${done ? 'on' : ''}">
      <span class="pp-stamp" aria-hidden="true">${done ? lucideSvg('medal') : ''}</span>
      <div><div class="ach-name">${esc(t('spot_' + s.id))}</div>
      <div class="pp-parts">${ok(p.story, t('pp_story'))}${ok(p.stage, t('pp_stage', { code: st !== undefined ? STAGES[st].code : '' }))}${g ? ok(p.gesture, t(g)) : ''}</div></div>
    </li>`;
  }).join('');
}
function openPassport() { renderPassport(); openModal('passport-modal'); }

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// O ranking pode vir do app hospedeiro: nada do que ele devolver (não-array, itens nulos, campos com HTML) pode lançar ou entrar cru no innerHTML
async function renderRanking(el, n, highlight) {
  let list = [];
  try {
    const r = await rankingProvider.fetchTop(n);
    if (Array.isArray(r)) list = r.filter((x) => x && typeof x === 'object').slice(0, n);
  } catch (e) { reportError('ranking.fetchTop', e); }
  if (!list.length) { el.innerHTML = `<li class="empty">${t('ranking_empty')}</li>`; return; }
  el.innerHTML = list.map((r) => `
    <li class="${highlight && r.date === highlight ? 'me' : ''}">
      <span>${esc(r.name == null ? '' : r.name)}</span><span>${esc(String(r.score == null ? 0 : r.score).padStart(6, '0'))}</span><span class="rk-stars">${esc(r.stars || 0)} ${lucideSvg('star')}</span>
    </li>`).join('');
}

// scoreEntry: a tela final mostra o campo de salvar no ranking? Só o painel do totem da praça mostra; a vitória do castelo não.
let scoreEntry = true;
function refreshNameRow() {
  const hasHost = !!hostPlayer;
  $('name-row').classList.toggle('hidden', !scoreEntry || hasHost || scoreSaved);
  $('host-player').classList.toggle('hidden', !scoreEntry || !hasHost);
  if (hasHost) $('host-player').textContent = `${t('playing_as')}: ${hostPlayer.name}`;
}

// Cada tela final (game over, vitória, painel do totem) é uma "rodada" de pontuação com o trinco livre: salvar uma não impede
// salvar a seguinte. scoreSaved = já gravou; savingScore = envio em andamento (um segundo clique na mesma tela não duplica).
let scoreRound = 0, savingScore = false;
function newScoreRound() { scoreRound++; scoreSaved = false; savingScore = false; }

async function saveScore() {
  if (scoreSaved || savingScore) return;
  const round = scoreRound;
  savingScore = true;
  const name = (hostPlayer && hostPlayer.name) || $('player-name').value.trim() || t('player');
  const entry = {
    playerId: hostPlayer ? hostPlayer.id : null, name, score, eventPoints: getEventPoints(), stars: totalStars,
    character: selectedCharacter === 'male' ? 'José' : 'Sakura',
    timeSeconds: Math.round(totalFrames / 60), won: state === 'won', hearts: World.state ? World.state.hearts || 0 : 0, date: new Date().toISOString(),
  };
  let ok = false;
  try { ok = (await rankingProvider.submit(entry)) !== false; } catch (e) { reportError('ranking.submit', e); }
  if (round !== scoreRound) return;   // a tela mudou durante o envio (novo jogo, outro fim): o resultado não vale para a rodada atual
  savingScore = false;
  if (!ok) return;   // não gravou: sem mensagem de sucesso e o trinco continua livre para tentar de novo
  scoreSaved = true;
  $('save-msg').classList.remove('hidden');
  refreshNameRow();
}

function heartsHTML() {
  let h = '';
  for (let i = 0; i < 3; i++) h += heartSVG(i < lives);
  return h;
}

let hudCache = {};
function setHud(id, val) { if (hudCache[id] !== val) { hudCache[id] = val; $(id).innerHTML = val; } }
function fmtTime(frames) {
  const s = Math.floor(frames / 60);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
function updateHUD() {
  setHud('hud-hearts', heartsHTML());
  setHud('hud-score', String(score).padStart(6, '0'));
  setHud('hud-coins', 'x' + String(sakuraCount).padStart(2, '0'));
  setHud('hud-time', fmtTime(st.frames || 0));
  setHud('hud-world', cfg.code);
  // Objetivo em frase curta; com lanternas na fase, mostra também quantas já foram acesas
  const lit = st.lanterns || 0;
  let goal = t(cfg.castle ? 'goal_castle' : cfg.temple ? 'goal_temple' : 'goal_stage');
  if (lanterns.length) goal += ' · ' + t('goal_lanterns', { l: lit, n: lanterns.length });
  setHud('hud-goal', esc(goal));
}

function showBanner() {
  if (bannerTimer) clearTimeout(bannerTimer);
  $('stage-banner-sub').textContent = `${t('stage_word')} ${cfg.code}`;
  $('stage-banner-title').textContent = t(cfg.key);
  $('stage-banner').classList.remove('hidden');
  bannerTimer = setTimeout(() => $('stage-banner').classList.add('hidden'), 2200);
}

// ================= Fluxo do jogo =================
function initPetals() {
  petals = Array.from({ length: theme.petals }, () => ({
    x: Math.random() * W, y: Math.random() * H, vx: -0.15 - Math.random() * 0.25, vy: 0.25 + Math.random() * 0.35,
    c: Math.random() > 0.3 ? '#fbcfe8' : (Math.random() > 0.5 ? '#ffffff' : '#ffe27a'), s: Math.random() > 0.7 ? 2 : 1,
  }));
}

function loadStage(id) {
  stageId = id;
  cfg = STAGES[id];
  theme = THEMES[cfg.theme];
  platforms = cfg.platforms.map((p) => ({ ...p, h: 6, bx: p.x, by: p.y, dx: 0, dy: 0 }));
  lanterns = cfg.lanterns.map((l) => ({ ...l, w: 12, h: 16, lit: false, golden: !!cfg.golden }));
  enemies = cfg.enemies.map((e) => ({ ...e, vx: e.vx * EASY.enemySpeed, y: GY - 10, w: 14, h: 10, dead: false, squash: 0 }));
  flowers = cfg.flowers.map((f) => ({ ...f, got: false }));
  particles = []; popups = [];
  player = { x: 70, y: GY - 26, w: 14, h: 26, vx: 0, vy: 0, onGround: true, facing: 1, inv: 0, standOn: null, dropTimer: 0, walkDist: 0, stepTick: 0, walkIdx: 0, walkTimer: 0, landTimer: 0, sx: 1, sy: 1, tilt: 0 };
  camX = 0;
  st = { frames: 0, score: 0, lanterns: 0, enemies: 0, flowers: 0, hits: 0, startX: 70, hurt: false };   // startX: onde o jogador volta ao perder todos os corações (início da fase)
  cfg.maxBase = lanterns.length * (cfg.golden ? 500 : 300) + enemies.length * 400 + flowers.length * 50;
  initPetals();
  Audio8.playMusic(theme.music);
  hudCache = {};
  updateHUD();
}

// Continuar devolve o que o save guardou da sessão: personagem, estrelas e se levou dano. Save antigo (sem o campo) não escolhe
// personagem por ninguém: fica o que está marcado no menu. World.start já validou os tipos (normalizeSave).
function restoreSession(ws) {
  if (!ws) return;
  if (!manualCharacterSelection && (ws.character === 'male' || ws.character === 'female')) selectChar(ws.character, true);
  totalStars = ws.totalStars || 0;
  tookDamage = !!ws.tookDamage;
}

// O jogo começa no mapa aberto de Assaí; as fases de plataforma viram desafios dentro dos locais.
let introBack = false;
// Pontos turísticos com foto (assets/fotos/). O jogo não é mais de mundo aberto: depois do personagem a pessoa escolhe um lugar
// e visita só ele. Os que ainda não foram construídos aparecem bloqueados ("em breve").
// Todos os cards mostram a foto real do lugar (assets/fotos/<id>.jpg). As capturas do jogo (<id>-jogo.png) continuam na
// pasta; para voltar a usar uma, é só pôr img: '<id>-jogo.png' no lugar.
const SPOTS = [
  { id: 'matriz', open: true }, { id: 'ikeda', open: true }, { id: 'memorial', open: true }, { id: 'tenrikyo', open: true },
  { id: 'budista', open: true }, { id: 'suculentas' },
];
let spotFresh = false;
// Qual desafio (fase de plataforma) mede o progresso de cada lugar: as estrelas guardadas em bestStars viram o selo do card
const SPOT_STAGE = { matriz: 1, ikeda: 2, memorial: 3, tenrikyo: 'B', budista: 4 };
const STAR_ROWS = ['...X...', '..XXX..', 'XXXXXXX', '.XXXXX.', '..XXX..', '.XX.XX.', '.X...X.'];
const STAR_PATH = STAR_ROWS.map((r, y) => [...r].map((c, x) => (c === 'X' ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
const starSvg = (on) => `<svg viewBox="0 0 7 7" shape-rendering="crispEdges" class="${on ? 'on' : 'off'}" aria-hidden="true"><path d="${STAR_PATH}"/></svg>`;
// Foto -> miniatura em pixel art: recorte 3:2 reduzido a 96x64, cores reduzidas (7 níveis por canal) com pontilhado ordenado
// (BAYER4, em sprites.js). O CSS amplia sem suavizar. Se o navegador não deixar ler os pixels (página aberta de file://), fica só a redução.
function pixelateSpot(cv, img) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, iw = img.naturalWidth, ih = img.naturalHeight;
  if (!iw || !ih) return;
  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (iw / ih > w / h) { sw = ih * w / h; sx = (iw - sw) / 2; } else { sh = iw * h / w; sy = (ih - sh) / 2; }
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  try {
    const d = g.getImageData(0, 0, w, h), p = d.data, L = 7;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, th = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * (255 / L) * 0.85;
      for (let c = 0; c < 3; c++) {
        const v = Math.max(0, Math.min(255, (p[i + c] - 128) * 1.1 + 128 + th));
        p[i + c] = Math.round(v / 255 * (L - 1)) / (L - 1) * 255;
      }
    }
    g.putImageData(d, 0, 0);
  } catch (e) { /* canvas "sujo": sem pontilhado */ }
}
function showSpots(fresh) {
  spotFresh = !!fresh;
  const grid = $('spot-grid');
  grid.innerHTML = '';
  SPOTS.forEach((sp, idx) => {
    const cell = document.createElement('div');
    cell.className = 'spot-cell'; cell.style.setProperty('--i', idx);
    const b = document.createElement('button');
    b.className = 'spot-card' + (sp.open ? '' : ' locked');
    b.dataset.lock = t('spot_soon');
    if (!sp.open) b.setAttribute('aria-disabled', 'true');
    const cv = document.createElement('canvas');
    cv.className = 'spot-pix'; cv.width = 96; cv.height = 64;
    const img = new Image();
    img.onload = () => pixelateSpot(cv, img);
    img.src = 'assets/fotos/' + (sp.img || sp.id + '.jpg') + '?v=10';
    const label = document.createElement('span'); label.className = 'spot-name'; label.textContent = t('spot_' + sp.id);
    const shot = document.createElement('div'); shot.className = 'spot-shot';
    shot.append(cv, label);
    const stage = SPOT_STAGE[sp.id];
    if (sp.open && stage !== undefined) {
      const n = Math.min(3, bestStars[stage] || 0), stars = document.createElement('div');
      stars.className = 'spot-stars'; stars.setAttribute('aria-label', n + '/3 ★');
      stars.innerHTML = [0, 1, 2].map((k) => starSvg(k < n)).join('') + `<span class="spot-code">${esc(STAGES[stage].code)}</span>`;
      shot.append(stars);
    }
    if (sp.open && stampDone(sp.id)) {   // carimbo do Passaporte de Assaí já ganho neste lugar
      const seal = document.createElement('span');
      seal.className = 'spot-seal'; seal.innerHTML = lucideSvg('medal'); seal.title = t('pp_stamp_got');
      shot.append(seal);
    }
    const inner = document.createElement('div'); inner.className = 'spot-inner'; inner.append(shot);
    b.append(inner);
    b.setAttribute('aria-label', t('spot_' + sp.id) + (sp.open ? '' : ' — ' + t('spot_soon')));
    b.addEventListener('click', () => { if (sp.open) { Audio8.sfx.select && Audio8.sfx.select(); enterSpot(sp.id); } });
    cell.append(b);
    grid.appendChild(cell);
  });
  $('spot-screen').classList.remove('hidden');
  state = 'spots';
  const first = grid.querySelector('.spot-card:not(.locked)');
  if (first) first.focus();
}
function hideSpots() { $('spot-screen').classList.add('hidden'); }
$('spot-back').addEventListener('click', () => {
  hideSpots();
  state = 'menu';   // a tela inicial fica por baixo da de lugares
});
// "Trocar de lugar" no menu ☰ do jogo: salva, volta à tela inicial e abre a escolha
$('btn-spots').addEventListener('click', () => { goToMenu(); showSpots(false); });

// "Lugar anterior" / "Próximo lugar" no menu ☰ do jogo: percorre os lugares abertos em círculo. goToMenu salva o lugar atual
// (World.leave) e a gente entra direto no outro, sem passar pela tela de escolha.
function stepSpot(dir) {
  const open = SPOTS.filter((s) => s.open);
  const i = open.findIndex((s) => s.id === CUR_SCENE);
  const to = open[(i + dir + open.length) % open.length];
  if (!to || to.id === CUR_SCENE) return;
  Audio8.sfx.select && Audio8.sfx.select();
  goToMenu();
  spotFresh = false;   // continua o que já tinha no lugar de destino
  enterSpot(to.id);
}
// Os botões dizem para onde vão (leitor de tela e dica ao parar o mouse)
function updateSpotNav() {
  const open = SPOTS.filter((s) => s.open), i = open.findIndex((s) => s.id === CUR_SCENE);
  if (i < 0) return;
  for (const [id, dir, key] of [['btn-spot-prev', -1, 'spot_prev'], ['btn-spot-next', 1, 'spot_next']]) {
    const label = t(key) + ': ' + t('spot_' + open[(i + dir + open.length) % open.length].id);
    $(id).setAttribute('aria-label', label); $(id).title = label;
  }
}
$('btn-spot-prev').addEventListener('click', () => stepSpot(-1));
$('btn-spot-next').addEventListener('click', () => stepSpot(1));

function startGame(fresh = false) { Audio8.ensure(); closeAllModals(); showSpots(fresh); }
function enterSpot(id) {
  const fresh = spotFresh;
  hideSpots();
  World.setScene(id);
  updateSpotNav();
  Audio8.ensure();
  lives = 3; sakuraCount = 0; totalStars = 0; totalFrames = 0;
  tookDamage = false; newScoreRound();
  introBack = World.start(fresh);
  if (introBack) restoreSession(World.state);
  closeAllModals();
  $('menu-screen').classList.add('hidden');
  $('hud').classList.add('hidden');
  state = 'intro';
  closeIntro();   // recomeço (Ciclo 5): sem fala de abertura por enquanto (falava de missões e da cidade inteira)
  updateMobileControls();
}

function showIntro() {
  const isJose = selectedCharacter === 'male';
  $('dialogue-speaker').textContent = isJose ? 'JOSÉ' : 'SAKURA';
  $('dialogue-avatar-img').src = isJose ? 'assets/portrait-jose.png?v=32' : 'assets/portrait-sakura.png?v=32';
  const full = t((introBack ? 'dialogue_back_' : 'dialogue_') + selectedCharacter);
  $('dialogue-text').textContent = '';
  $('dialogue-box').classList.remove('hidden');
  Audio8.sfx.talk();
  if (typewriterTimer) clearInterval(typewriterTimer);
  let i = 0;
  typewriterTimer = setInterval(() => {
    i++;
    $('dialogue-text').textContent = full.slice(0, i);
    if (i % 4 === 0) Audio8.sfx.select && null;
    if (i >= full.length) { clearInterval(typewriterTimer); typewriterTimer = null; }
  }, 22);
}

function closeIntro() {
  if (state !== 'intro') return;
  if (typewriterTimer) { clearInterval(typewriterTimer); typewriterTimer = null; }
  $('dialogue-box').classList.add('hidden');
  consumeKeys('Space', 'Enter'); jumpHeld = true;
  // Primeira vez: tutorial curto de controles antes de soltar o jogador no mapa (pode ser pulado; depois fica na pausa)
  if (!loadJSON('assai_tutorial_done', false)) { state = 'tutorial'; openTutorial(() => World.begin()); }
  else World.begin();
}

// ================= Tutorial de controles =================
// 4 telas curtas, com o texto do aparelho em uso (teclado ou toque). Pular ou concluir marcam como visto.
// Aberto do menu de pausa, volta à pausa ao fechar. Teclado: Enter/Espaço/→ avança, ← volta, Esc pula.
const TUT_STEPS = 4;
let tutPage = 0, tutDone = null;
function tutorialOpen() { return !$('tutorial').classList.contains('hidden'); }
function renderTutorial() {
  const kind = inputCaps.virtualControls() ? 'touch' : 'kbd';
  $('tut-text').textContent = t(`tut_${kind}_${tutPage + 1}`);
  let dots = '';
  for (let i = 0; i < TUT_STEPS; i++) dots += `<span class="${i === tutPage ? 'on' : ''}"></span>`;
  $('tut-dots').innerHTML = dots;
  $('tut-prev').classList.toggle('hidden', tutPage === 0);
  $('tut-next').textContent = t(tutPage === TUT_STEPS - 1 ? 'tut_done' : 'tut_next');
}
function openTutorial(onDone) {
  tutPage = 0; tutDone = onDone || null;
  releaseAllInputs();
  renderTutorial();
  $('tutorial').classList.remove('hidden');
  $('tut-next').focus({ preventScroll: true });   // Enter/Espaço no botão em foco avançam (ativação nativa)
}
function closeTutorial() {
  if (!tutorialOpen()) return;
  $('tutorial').classList.add('hidden');
  saveJSON('assai_tutorial_done', true);
  consumeKeys('Space', 'Enter', 'KeyE'); jumpHeld = true;
  const cb = tutDone; tutDone = null;
  if (cb) cb();
}
function tutorialStep(d) {
  const p = tutPage + d;
  if (p < 0) return;
  if (p >= TUT_STEPS) { closeTutorial(); return; }
  tutPage = p; Audio8.sfx.talk(); renderTutorial();
}
$('tut-next').addEventListener('click', () => tutorialStep(1));
$('tut-prev').addEventListener('click', () => tutorialStep(-1));
$('tut-skip').addEventListener('click', closeTutorial);

function togglePause() {
  if ((state === 'playing' || state === 'world') && World.busy()) return;   // no meio do fade/transição não pausa (o fade travaria)
  if (state === 'playing' || state === 'world') {
    pausedFrom = state;
    state = 'paused';
    $('pause-modal').classList.remove('hidden');
    Audio8.stopMusic();
    if (pausedFrom === 'world') World.save();
  } else if (state === 'paused') {
    orientPaused = false;   // retomada (pelo jogador ou por syncOrientationPause): a pausa deixa de ser "do retrato"
    state = pausedFrom || 'playing';
    $('pause-modal').classList.add('hidden');
    $('settings-modal').classList.add('hidden');
    settingsReturn = null;
    if (state === 'world') World.music();
    else if (typeof Minigame !== 'undefined' && Minigame.active) Minigame.music();   // minigame da cena: tema próprio, não o da fase de plataforma
    else Audio8.playMusic(theme.music);
  }
  updateMobileControls();
  // Retomou o minigame: o tamanho dos botões ou a tela podem ter mudado na pausa (Configurações, giro). Só depois do
  // updateMobileControls, que é quem mostra/dimensiona os botões que o minigame mede para pôr o chão.
  if (state === 'playing' && typeof Minigame !== 'undefined' && Minigame.active) Minigame.relayout();
}

// Retrato num aparelho de toque: o CSS cobre o jogo com o aviso "gire o aparelho" (.rotate-hint, mesma media query), mas o jogo seguia
// rodando atrás dele (relógio, música, inimigos). Aqui usa-se a MESMA pausa do jogador (togglePause); orientPaused marca que foi esta
// lógica que pausou, e só nesse caso a volta à paisagem retoma (pausa manual ou por troca de aba nunca é desfeita pela rotação).
const portraitMQ = (() => { try { return window.matchMedia('(orientation: portrait) and (pointer: coarse)'); } catch (e) { return null; } })();
let orientPaused = false;
function syncOrientationPause() {
  if (portraitMQ && portraitMQ.matches && inputCaps.touch) {
    // togglePause recusa durante transição (fade): update() chama de novo a cada quadro até conseguir
    if (state === 'playing' || state === 'world') { togglePause(); if (state === 'paused') orientPaused = true; }
  } else if (orientPaused) {
    if (state === 'paused') togglePause();   // limpa orientPaused na própria retomada
    orientPaused = false;
  }
}
if (portraitMQ) { if (portraitMQ.addEventListener) portraitMQ.addEventListener('change', syncOrientationPause); else if (portraitMQ.addListener) portraitMQ.addListener(syncOrientationPause); }

function goToMenu() {
  orientPaused = false;
  if (typeof Minigame !== 'undefined') Minigame.stop();
  manualCharacterSelection = false;
  World.leave();
  closeAllModals();   // mapa-múndi, quadro de missões, ranking, conquistas e configurações
  ['end-screen', 'pause-modal', 'result-screen', 'dialogue-box', 'stage-banner', 'hud', 'world-hud'].forEach((id) => $(id).classList.add('hidden'));
  $('btn-new-game').classList.toggle('hidden', !World.hasSave());
  $('menu-screen').classList.remove('hidden');
  state = 'menu';
  theme = THEMES.night;
  initPetals();
  Audio8.playMusic('title');
  updateMobileControls();
  Curtain.reveal();
}

function completeStage() {
  state = 'result';
  updateMobileControls();
  Audio8.stopMusic();
  Audio8.sfx.stageClear();
  const secs = st.frames / 60;
  const timeBonus = Math.max(0, Math.floor((cfg.par - secs) * 20));
  score += timeBonus + 300;
  let stars = 1;
  if (secs <= cfg.par) stars++;
  if (st.score >= cfg.maxBase * 0.6) stars++;
  totalStars += stars;
  bestStars[stageId] = Math.max(bestStars[stageId] || 0, stars);
  saveJSON('assai_stars', bestStars);
  if (stars === 3) unlock('stars');
  // Evento de pontos: value = pontuação da fase (pontos + bônus de tempo), que é o "recorde" das próximas vezes; o app confere pelo par/tempo.
  // meta traz as peças da conta (base = st.score sem o bônus de tempo; contagens pegas e totais da fase; golpes sofridos) para o app
  // refazer a base: lanternas*(300|500 se goldenLanterns) + inimigos*400 + flores*50 + 500 se todas as lanternas + 500 se todos os
  // inimigos - 50*hits (docs/pontos.md). A fase secreta saiu do jogo: secret vai sempre false (campo mantido para o app).
  const base = Math.max(0, st.score);
  reportPoints('stage', cfg.code, base + timeBonus, {
    stars, par: cfg.par, frames: st.frames, noDamage: !st.hurt, secret: false,
    base, timeBonus, lanterns: st.lanterns, lanternsTotal: lanterns.length, goldenLanterns: !!cfg.golden,
    enemies: st.enemies, enemiesTotal: enemies.length, flowers: st.flowers, flowersTotal: flowers.length, hits: st.hits,
  });
  World.stageCleared(stageId, stars);
  if (cfg.bonus) { const ws = World.state; if (ws) { ws.bonusPlays = (ws.bonusPlays || 0) + 1; } }

  $('result-title').textContent = t('result_title');
  $('result-stage').textContent = `${t('stage_word')} ${cfg.code} · ${t(cfg.key)}`;
  const starEls = $('result-stars').querySelectorAll('span');
  starEls.forEach((s) => s.classList.remove('on'));
  starEls.forEach((s, i) => { if (i < stars) setTimeout(() => { s.classList.add('on'); Audio8.sfx.coin(); }, 400 + i * 420); });
  const rows = [
    [t('r_time'), `${fmtTime(st.frames)} <small>(${t('r_par')} ${fmtTime(cfg.par * 60)})</small>`],
    [t('r_lanterns'), `${st.lanterns}/${lanterns.length}`],
    [t('r_enemies'), `${st.enemies}/${enemies.length}`],
    [t('r_flowers'), `${st.flowers}/${flowers.length}`],
    [t('r_score'), Math.max(0, st.score)],
    [t('r_timebonus'), '+' + timeBonus],
  ];
  $('result-stats').innerHTML = rows.map(([k, v]) => `<span>${k}</span><span class="v">${v}</span>`).join('');
  $('result-screen').classList.remove('hidden');
  updateHUD();
}

function continueAfterResult() {
  $('result-screen').classList.add('hidden');
  // Primeira chegada ao castelo pela fase 1-3: tela de vitória antes de voltar ao mapa
  const ws = World.state;
  if (stageId === 3 && ws && !ws.flags.castleWon) { ws.flags.castleWon = true; World.save(); endGame(true); return; }
  World.returnFromStage();
}

// Painel de pontuação usado pelo totem do ranking na Praça da Matriz
function showScorePanel(title, message, fromWorld) {
  if (fromWorld) state = 'panel';
  newScoreRound();
  scoreEntry = true;
  $('end-title').textContent = title;
  $('end-message').textContent = message;
  $('final-score-val').textContent = score;
  $('final-stars-val').innerHTML = `${totalStars} ${lucideSvg('star')}`;
  $('save-msg').classList.add('hidden');
  refreshNameRow();
  $('end-screen').classList.remove('hidden');
  updateMobileControls();
}

function endGame(won) {
  state = won ? 'won' : 'gameover';
  updateMobileControls();
  Audio8.stopMusic();
  if (won) { Audio8.sfx.win(); if (!tookDamage) unlock('nohit'); } else Audio8.sfx.gameover();
  const name = selectedCharacter === 'male' ? 'José' : 'Sakura';
  newScoreRound();   // toda tela final começa com o trinco livre (antes, a pontuação do 2º fim nunca era enviada)
  // Vitória do castelo: só a comemoração (pontos e estrelas), sem ranking nem campo de salvar; quem quiser salvar usa o totem da praça
  scoreEntry = false;
  $('end-title').textContent = won ? t('victory') : t('gameover');
  $('end-message').textContent = t(won ? 'end_win' : 'end_lose', { name });
  $('final-score-val').textContent = score;
  $('final-stars-val').innerHTML = `${totalStars} ${lucideSvg('star')}`;
  $('save-msg').classList.add('hidden');
  refreshNameRow();
  $('end-screen').classList.remove('hidden');
  callHost('onGameEnd', 'onGameEnd', {
    playerId: hostPlayer ? hostPlayer.id : null, score, eventPoints: getEventPoints(), stars: totalStars, won,
    character: name, timeSeconds: Math.round(totalFrames / 60), achievements: { ...achievements }, secretFound: false,
  });
}

// ================= Pontuação e efeitos =================
function addScore(n, x, y, color) {
  score = Math.max(0, score + n);
  st.score += n;
  popups.push({ x, y, text: (n > 0 ? '+' : '') + n, life: 50, color: color || (n > 0 ? '#ffd84d' : '#ff5d5d') });
}

function burst(cx, cy, count, colors, speed = 1.4) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const v = 0.4 + Math.random() * speed;
    particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 30 + Math.random() * 30, max: 60, c: colors[i % colors.length], s: Math.random() > 0.6 ? 2 : 1, up: true });
  }
}

function hitLantern(l) {
  if (l.lit) {
    burst(l.x + 5, l.y + 8, 6, ['#fff', '#ffd84d']);
    return;
  }
  l.lit = true;
  st.lanterns++;
  addScore(l.golden ? 500 : 300, l.x + 5, l.y - 4);
  Audio8.sfx.lantern();
  burst(l.x + 5, l.y + 8, 22, ['#ffffff', '#fff1a8', '#ffd84d', '#fb923c', '#fda4af'], 2.2);
  if (lanterns.every((x) => x.lit)) {
    score += 500; st.score += 500;
    toast(`${lucideSvg('flame')} ${t('toast_lanterns')}`);
    unlock('lanterns');
  }
}

function hurt(e) {
  lives--;
  tookDamage = true; st.hurt = true; st.hits++;   // tookDamage é da sessão inteira; st.hurt é só desta fase (meta do evento "sem dano")
  addScore(-EASY.hurtPenalty, player.x + 6, player.y - 4);
  Audio8.sfx.hurt();
  player.inv = EASY.invFrames;
  player.vy = -3;
  player.vx = (player.x + 6 < e.x + 7 ? -1 : 1) * 2.4;
  burst(player.x + 6, player.y + 8, 10, ['#ff5d5d', '#ffffff']);
  updateHUD();
  if (lives <= 0) respawnAtStart();
}

// Sem fim de jogo nas fases: volta ao começo da fase com os corações cheios. Pontos, lanternas e flores já pegos ficam.
// Os bichinhos perto do ponto de volta são empurrados para longe, para o jogador não reaparecer levando dano.
function respawnAtStart() {
  lives = 3;
  player.x = st.startX; player.y = GY - player.h; player.vx = 0; player.vy = 0;
  player.onGround = true; player.standOn = null; player.dropTimer = 0; player.inv = EASY.invFrames;
  for (const en of enemies) {
    if (en.dead || Math.abs(en.x - player.x) > 60) continue;
    en.x = Math.min(en.max - en.w, Math.max(en.min, player.x + 80));
  }
  camX = Math.max(0, Math.min(cfg.width - W, player.x + 6 - W * 0.4));
  toast(t('respawn'));
  burst(player.x + 7, player.y + 13, 14, ['#ffe27a', '#ffffff']);
  updateHUD();
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ================= Atualização =================
function updatePetals() {
  for (const p of petals) {
    p.x += p.vx + Math.sin((frame + p.y) * 0.03) * 0.15;
    p.y += p.vy;
    if (p.y > H) { p.y = -2; p.x = Math.random() * (W + 40); }
    if (p.x < -4) p.x = W + 2;
  }
}

let inputState = state;   // estado visto no quadro anterior: toda mudança solta as entradas (ver releaseAllInputs)
function update() {
  if (state !== inputState) { inputState = state; releaseAllInputs(); }
  syncKeys();
  if ((portraitMQ && portraitMQ.matches) || orientPaused) syncOrientationPause();   // em retrato: pausa (inclusive após fade ou retomada pelo teclado)
  // Devolve movimento/corrida ainda apertados assim que o jogo volta a aceitar entrada (sem modal nem transição pendente)
  if (inputsDirty && (state === 'world' || state === 'playing') && !anyModalOpen() && !World.busy()) restoreHeldMovement();
  frame++;
  updatePetals();
  updateCurtain();
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy += p.up ? -0.02 : 0.08;
    if (--p.life <= 0) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) { popups[i].y -= 0.4; if (--popups[i].life <= 0) popups.splice(i, 1); }
  if (World.isViewing()) { if (World.isActive()) World.update(); return; }
  if (state !== 'playing') return;
  if (Minigame.active) { Minigame.update(); return; }   // minigame da cena (js/minigame-tanabata.js) no lugar da fase

  st.frames++;
  totalFrames++;

  // Entrada
  const left = keys.ArrowLeft || keys.KeyA, right = keys.ArrowRight || keys.KeyD;
  const downNow = !!(keys.ArrowDown || keys.KeyS);
  const jumpNow = !!(keys.Space || keys.ArrowUp || keys.KeyW);

  // Descer da plataforma ao apertar Seta para Baixo ou S
  if (downNow && player.onGround && player.standOn) {
    player.dropTimer = 14;
    player.onGround = false;
    player.standOn = null;
    player.y += 2;
    player.vy = 1.2;
    coyote = 0;
  }
  if (player.dropTimer > 0) player.dropTimer--;
  if (jumpNow && !jumpHeld) jumpBuffer = EASY.buffer;
  jumpHeld = jumpNow;
  if (jumpBuffer > 0) jumpBuffer--;

  if (right && !left) { player.vx = Math.min(SPEED, player.vx + ACC); player.facing = 1; }
  else if (left && !right) { player.vx = Math.max(-SPEED, player.vx - ACC); player.facing = -1; }
  else { player.vx *= 0.7; if (Math.abs(player.vx) < 0.05) player.vx = 0; }

  coyote = player.onGround ? EASY.coyote : Math.max(0, coyote - 1);
  if (jumpBuffer > 0 && coyote > 0) {
    player.vy = JUMP; player.onGround = false; coyote = 0; jumpBuffer = 0; player.standOn = null;
    // Poeirinha nos pes; a pose de pulo vem do conjunto de sprites do pulo (sem deformar o desenho)
    player.landTimer = 0;
    burst(player.x + player.w / 2, player.y + player.h - 1, 4, ['#ffffff', '#e2e8f0'], 0.7);
    Audio8.sfx.jump();
  }
  if (!jumpNow && player.vy < JUMP_CUT) player.vy = JUMP_CUT;
  player.vy = Math.min(MAXFALL, player.vy + GRAV);

  // Plataformas móveis
  for (const p of platforms) {
    const ox = p.x, oy = p.y;
    if (p.mx) p.x = p.bx + Math.sin(frame * p.sp) * p.mx;
    if (p.my) p.y = p.by + Math.sin(frame * p.sp) * p.my;
    p.dx = p.x - ox; p.dy = p.y - oy;
  }

  const prevBottom = player.y + player.h, prevTop = player.y;
  const wasOn = player.standOn;
  const wasOnGround = player.onGround;
  if (wasOn) player.x += wasOn.dx;
  player.x += player.vx;
  player.x = Math.max(0, Math.min(cfg.width - player.w, player.x));
  player.y += player.vy;
  player.onGround = false;
  player.standOn = null;

  if (player.y + player.h >= GY) { player.y = GY - player.h; player.vy = 0; player.onGround = true; }

  if (player.dropTimer === 0) {
    for (const p of platforms) {
      const hOver = player.x + player.w > p.x + 1 && player.x < p.x + p.w - 1;
      if (!hOver || player.vy < 0) continue;
      const landed = prevBottom <= p.y - p.dy + 2 && player.y + player.h >= p.y;
      const stuck = wasOn === p && player.y + player.h >= p.y - 3;
      if (landed || stuck) {
        player.y = p.y - player.h; player.vy = 0; player.onGround = true; player.standOn = p;
      }
    }
  }

  // Aterrissagem: alguns quadros agachado (sprite 'land') + poeirinha
  if (player.landTimer > 0) player.landTimer--;
  if (!wasOnGround && player.onGround) {
    player.landTimer = 8;
    burst(player.x + player.w / 2, player.y + player.h - 1, 4, ['#ffffff', '#e2e8f0'], 0.6);
  }
  player.sx += (1 - player.sx) * 0.22;
  player.sy += (1 - player.sy) * 0.22;
  const targetTilt = player.onGround ? player.vx * 0.035 : player.vx * 0.025;
  player.tilt += (targetTilt - player.tilt) * 0.2;

  // Ciclo de caminhada a ~8.5 FPS com duracao variavel (hold no Contact, passagem mais rapida) para José e Sakura
  if (player.onGround && Math.abs(player.vx) > 0.15) {
    const walkList = (CHAR_ANIMS[selectedCharacter] || CHAR_ANIMS.male).walk;
    const curFrame = walkList[player.walkIdx % walkList.length];
    const speedFactor = Math.max(0.45, Math.abs(player.vx) / SPEED);
    player.walkTimer += speedFactor;
    if (player.walkTimer >= 7.2 * (curFrame.dur || 1)) {
      player.walkTimer = 0;
      player.walkIdx = (player.walkIdx + 1) % walkList.length;
      const nextFrame = walkList[player.walkIdx];
      if (nextFrame.step) {
        particles.push({
          x: player.x + player.w / 2 - player.facing * 4,
          y: player.y + player.h - 1,
          vx: -player.facing * (0.2 + Math.random() * 0.22),
          vy: -0.22 - Math.random() * 0.18,
          life: 16, max: 16, c: 'rgba(255,255,255,0.82)', s: 2, up: false,
        });
      }
    }
  } else if (player.onGround) {
    player.walkIdx = 0;
    player.walkTimer = 0;
  }
  // Lanternas: bater a cabeça acende!
  for (const l of lanterns) {
    if (!overlap(player, l)) continue;
    if (player.vy < 0 && prevTop >= l.y + l.h - 3) { player.y = l.y + l.h; player.vy = 0.6; hitLantern(l); }
    else if (player.vy >= 0 && prevBottom <= l.y + 3) { player.y = l.y - player.h; player.vy = 0; player.onGround = true; }
  }

  // Flores de sakura
  for (const f of flowers) {
    if (f.got) continue;
    if (Math.abs(player.x + 7 - f.x) < 10 && Math.abs(player.y + 13 - f.y) < 15) {
      f.got = true; sakuraCount++; st.flowers++;
      addScore(50, f.x, f.y - 6, '#fbcfe8');
      Audio8.sfx.coin();
      burst(f.x, f.y, 6, ['#fbcfe8', '#f472b6']);
    }
  }

  // Bichinhos
  if (player.inv > 0) player.inv--;
  for (const e of enemies) {
    if (e.dead) { if (e.squash > 0) e.squash--; continue; }
    e.x += e.vx;
    if (e.x <= e.min) { e.x = e.min; e.vx = Math.abs(e.vx); }
    if (e.x + e.w >= e.max) { e.x = e.max - e.w; e.vx = -Math.abs(e.vx); }
    if (!overlap(player, e)) continue;
    if (player.vy > 0 && prevBottom <= e.y + EASY.stompTol) {
      e.dead = true; e.squash = 40; st.enemies++;
      player.vy = jumpNow ? -4.6 : -3.4;
      addScore(400, e.x + 7, e.y - 6);
      Audio8.sfx.stomp();
      burst(e.x + 7, e.y + 4, 10, ['#ffffff', '#f5b301', '#dc2626']);
      if (enemies.every((x) => x.dead)) {
        score += 500; st.score += 500;
        toast(`${lucideSvg('bug')} ${t('toast_enemies')}`);
        unlock('enemies');
      }
    } else if (player.inv === 0) {
      hurt(e);
      if (state !== 'playing') return;
    }
  }

  // Câmera
  const target = player.x + 6 - W * 0.4;
  camX += (target - camX) * 0.18;
  camX = Math.max(0, Math.min(cfg.width - W, camX));

  if (frame % 6 === 0) updateHUD();

  // Objetivo
  if (player.x + player.w / 2 >= cfg.goalX) completeStage();
}

// ================= Desenho do cenário =================
function bandedSky(colors, bottom = GY) {
  const bh = Math.ceil(bottom / colors.length);
  colors.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * bh, W, bh + 1); });
}

function drawStars() {
  for (const s of STARS_BG) {
    const a = 0.45 + Math.sin(frame * 0.05 + s.ph) * 0.45;
    ctx.fillStyle = `rgba(254,249,195,${a.toFixed(2)})`;
    ctx.fillRect(s.x, s.y, 1, 1);
    if (s.big) { ctx.fillRect(s.x - 1, s.y, 3, 1); ctx.fillRect(s.x, s.y - 1, 1, 3); }
  }
}

function drawMoon(x, y, col = '#fef3c7') {
  ctx.fillStyle = 'rgba(254,243,199,0.12)';
  pxCircle(ctx, x, y, 17, 'rgba(254,243,199,0.10)');
  pxCircle(ctx, x, y, 14, 'rgba(254,243,199,0.12)');
  pxCircle(ctx, x, y, 11, col);
  ctx.fillStyle = '#e8dcae'; ctx.fillRect(x - 5, y - 3, 3, 2); ctx.fillRect(x + 2, y + 2, 4, 3); ctx.fillRect(x - 2, y + 5, 2, 2);
}

const CLOUDS = [[20, 22], [120, 12], [210, 30], [300, 16], [400, 26]];
function drawClouds(off) {
  for (const [cx, cy] of CLOUDS) {
    const x = Math.floor((((cx - off) % 480) + 480) % 480) - 48;
    ctx.fillStyle = theme.cloudsS; ctx.fillRect(x, cy + 7, 26, 2);
    ctx.fillStyle = theme.clouds; ctx.fillRect(x, cy + 3, 26, 4); ctx.fillRect(x + 4, cy, 12, 4); ctx.fillRect(x + 13, cy - 2, 9, 5);
  }
}

const CITY = [
  { x: 0, w: 22, h: 20, t: 'house' }, { x: 24, w: 14, h: 34, t: 'bld' }, { x: 40, w: 26, h: 16, t: 'house' }, { x: 70, w: 8, h: 46, t: 'tower' },
  { x: 82, w: 30, h: 18, t: 'house' }, { x: 114, w: 18, h: 28, t: 'bld' }, { x: 136, w: 6, h: 22, t: 'palm' }, { x: 146, w: 28, h: 15, t: 'house' },
  { x: 178, w: 16, h: 40, t: 'bld' }, { x: 198, w: 24, h: 18, t: 'house' }, { x: 226, w: 12, h: 32, t: 'water' }, { x: 242, w: 26, h: 16, t: 'house' },
  { x: 272, w: 18, h: 26, t: 'bld' }, { x: 294, w: 6, h: 20, t: 'palm' }, { x: 304, w: 30, h: 17, t: 'house' }, { x: 338, w: 16, h: 36, t: 'bld' },
  { x: 358, w: 26, h: 15, t: 'house' },
];
const CITY_COL = {
  day: { wall: '#e6edf5', wall2: '#cfdbe8', roof: '#d9825b', bld: '#c3d0de', win: '#8aa4c0', tower: '#9aa8b8', palm: '#5e9a6a' },
  sunset: { wall: '#e7b7a6', wall2: '#d39b8f', roof: '#a8463a', bld: '#c48f93', win: '#7a4a6a', tower: '#8a5a6e', palm: '#4b5e3a' },
  night: { wall: '#24325a', wall2: '#1e2a4c', roof: '#2b1f3a', bld: '#1b2647', win: '#fcd34d', tower: '#34436a', palm: '#15302a' },
  temple: { wall: '#f1e6cf', wall2: '#dccaa6', roof: '#b5553a', bld: '#d9cbb0', win: '#8aa4c0', tower: '#a08a70', palm: '#5e9a6a' },
};
function drawCity(off, baseY, th) {
  const c = CITY_COL[th];
  const night = th === 'night';
  const o = ((off % 384) + 384) % 384;
  for (const rep of [-384, 0]) {
    for (const b of CITY) {
      const x = Math.floor(b.x + rep + o);
      if (x > W || x + b.w < 0) continue;
      const top = baseY - b.h;
      if (b.t === 'house') {
        ctx.fillStyle = c.wall; ctx.fillRect(x, top + 4, b.w, b.h - 4);
        ctx.fillStyle = c.roof; ctx.fillRect(x - 1, top + 1, b.w + 2, 3); ctx.fillRect(x + 1, top, b.w - 2, 1);
        ctx.fillStyle = c.win;
        for (let wx = 3; wx < b.w - 3; wx += 6) if (!night || (b.x + wx) % 3) ctx.fillRect(x + wx, top + 7, 2, 2);
      } else if (b.t === 'bld') {
        ctx.fillStyle = c.bld; ctx.fillRect(x, top, b.w, b.h);
        ctx.fillStyle = c.wall2; ctx.fillRect(x + b.w - 2, top, 2, b.h);
        ctx.fillStyle = c.win;
        for (let wy = 3; wy < b.h - 3; wy += 5) for (let wx = 2; wx < b.w - 3; wx += 4) if (!night || (wx * 3 + wy + b.x) % 5 < 3) ctx.fillRect(x + wx, top + wy, 2, 2);
      } else if (b.t === 'tower') {
        ctx.fillStyle = c.tower; ctx.fillRect(x + 1, top, 1, b.h); ctx.fillRect(x + 6, top, 1, b.h);
        for (let k = 0; k < b.h; k += 5) ctx.fillRect(x + 1, top + k, 6, 1);
        ctx.fillStyle = Math.floor(frame / 30) % 2 ? '#ef4444' : '#7f1d1d'; ctx.fillRect(x + 3, top - 2, 2, 2);
      } else if (b.t === 'water') {
        ctx.fillStyle = c.tower; ctx.fillRect(x + 5, top + 8, 2, b.h - 8); ctx.fillRect(x + 2, top + 16, 8, 1);
        ctx.fillStyle = c.bld; ctx.fillRect(x, top, 12, 8); ctx.fillStyle = c.wall2; ctx.fillRect(x, top + 6, 12, 2);
      } else if (b.t === 'palm') {
        ctx.fillStyle = c.tower; ctx.fillRect(x + 3, top + 3, 1, b.h - 3);
        ctx.fillStyle = c.palm; ctx.fillRect(x, top + 1, 7, 2); ctx.fillRect(x + 1, top, 5, 1); ctx.fillRect(x - 1, top + 3, 2, 1); ctx.fillRect(x + 6, top + 3, 2, 1);
      }
    }
  }
}

function drawHills(scroll, base, amp, k, color, phase = 0) {
  ctx.fillStyle = color;
  for (let x = 0; x < W; x += 2) {
    const wx = x + scroll;
    const h = Math.floor(base + Math.sin(wx * k + phase) * amp + Math.sin(wx * k * 2.3 + phase * 2) * amp * 0.4);
    ctx.fillRect(x, GY - h, 2, h);
  }
}

function drawBushes(scroll, color) {
  const o = ((scroll % 64) + 64) % 64;
  ctx.fillStyle = color;
  for (let x = -o - 64; x < W + 64; x += 64) {
    ctx.fillRect(x, GY - 5, 22, 5); ctx.fillRect(x + 3, GY - 8, 15, 3); ctx.fillRect(x + 7, GY - 10, 7, 2);
    ctx.fillRect(x + 34, GY - 4, 14, 4); ctx.fillRect(x + 37, GY - 6, 8, 2);
  }
}

// Laguinho do Parque Ikeda: Torii iluminado na água e reflexos (sem ponte)
function drawLake(cam) {
  const top = 152;
  const bands = ['#6b4f9e', '#53418f', '#3f3480', '#2e2a6e'];
  const bh = Math.ceil((GY - top) / bands.length);
  bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, top + i * bh, W, bh); });

  // margem arborizada ao fundo com paralaxe própria
  const bankOff = -((cam * 0.38) % 24);
  ctx.fillStyle = '#253d24'; ctx.fillRect(0, top - 2, W, 2);
  ctx.fillStyle = '#345630';
  for (let x = Math.floor(bankOff) - 24; x < W + 24; x += 12) {
    ctx.fillRect(x, top - 5, 8, 3);
    ctx.fillRect(x + 2, top - 7, 4, 2);
  }

  const o = -((cam * 0.48) % 384);
  for (const rep of [0, 384]) {
    const base = Math.floor(o + rep);
    // Torii vermelho no lago
    const tx = base + 140;
    if (tx > -60 && tx < W + 60) {
      const glow = ctx.createRadialGradient(tx, top - 6, 2, tx, top - 6, 36);
      glow.addColorStop(0, 'rgba(255,90,60,0.48)'); glow.addColorStop(1, 'rgba(255,90,60,0)');
      ctx.fillStyle = glow; ctx.fillRect(tx - 36, top - 42, 72, 74);
      ctx.fillStyle = '#ff3b2f'; ctx.fillRect(tx - 10, top - 24, 2, 28); ctx.fillRect(tx + 8, top - 24, 2, 28);
      ctx.fillRect(tx - 12, top - 19, 24, 2);
      ctx.fillStyle = '#ff6a3d'; ctx.fillRect(tx - 15, top - 26, 30, 3);
      ctx.fillStyle = '#7f1d1d'; ctx.fillRect(tx - 16, top - 27, 3, 1); ctx.fillRect(tx + 13, top - 27, 3, 1);
      // luzinhas na água em volta do torii
      ctx.fillStyle = '#ffd1a1';
      for (let i = -3; i <= 3; i++) ctx.fillRect(tx + i * 7, top + 2 + (i % 2), 1, 1);
      // reflexo tremulando
      for (let r = 0; r < 12; r++) {
        const wave = Math.round(Math.sin(frame * 0.1 + r) * 1.5);
        ctx.fillStyle = `rgba(255,80,60,${(0.52 - r * 0.036).toFixed(2)})`;
        ctx.fillRect(tx - 12 + wave, top + 4 + r * 2, 24 - r, 1);
      }
    }
  }
  // brilho da superfície com paralaxe mais rápida na água próxima
  ctx.fillStyle = 'rgba(255,200,220,0.35)';
  for (let i = 0; i < 20; i++) {
    const layerSpeed = 0.5 + (i % 4) * 0.08;
    const x = Math.floor((((i * 41 - cam * layerSpeed + frame * 0.25) % (W + 24)) + (W + 24)) % (W + 24)) - 12;
    ctx.fillRect(x, top + 4 + (i % 7) * 4, 6 + (i % 3), 1);
  }
}

function drawMidTrees(scroll, color) {
  const o = ((scroll % 88) + 88) % 88;
  ctx.fillStyle = color;
  for (let x = -o - 88; x < W + 88; x += 88) {
    ctx.fillRect(x + 10, GY - 18, 2, 18);
    ctx.fillRect(x + 4, GY - 27, 14, 10);
    ctx.fillRect(x + 7, GY - 30, 8, 3);
    ctx.fillRect(x + 54, GY - 14, 2, 14);
    ctx.fillRect(x + 49, GY - 22, 12, 9);
  }
}

function drawForegroundGrass(scroll) {
  const o = ((scroll % 56) + 56) % 56;
  ctx.fillStyle = theme.bush;
  for (let x = -o - 56; x < W + 56; x += 56) {
    ctx.fillRect(x + 4, H - 5, 2, 5);
    ctx.fillRect(x + 7, H - 7, 2, 7);
    ctx.fillRect(x + 10, H - 4, 2, 4);
    ctx.fillRect(x + 34, H - 6, 2, 6);
    ctx.fillRect(x + 37, H - 4, 2, 4);
  }
}

function drawBackground() {
  const th = cfg.theme;
  bandedSky(theme.sky);
  if (th === 'night') {
    drawStars();
    drawMoon(Math.round(334 - camX * 0.025), 34, '#fef3c7');
  }
  if (th === 'temple') {   // sol da manhã, baixo, à esquerda
    const sx = Math.round(70 - camX * 0.025);
    pxCircle(ctx, sx, 128, 18, '#ffd27a'); pxCircle(ctx, sx, 128, 14, '#fff0c4');
  }
  if (th === 'day') {
    const sx = Math.round(334 - camX * 0.025);
    pxCircle(ctx, sx, 30, 13, '#ffe58a'); pxCircle(ctx, sx, 30, 10, '#fff6c4');
  }
  if (th === 'sunset') {
    const sx = Math.round(308 - camX * 0.03);
    pxCircle(ctx, sx, 140, 24, '#ffb36b'); pxCircle(ctx, sx, 140, 19, '#ffd88a');
  }
  if (theme.clouds) {
    drawClouds(camX * 0.06 + frame * 0.04);
    drawClouds(camX * 0.14 + frame * 0.08 + 180);
  }
  // Camadas de paralaxe progressivas (do mais distante ao mais próximo)
  drawHills(camX * 0.11, 34, 9, 0.014, theme.hillFar, 0.5);
  drawCity(-camX * 0.22, 158, th);
  drawHills(camX * 0.34, 20, 6, 0.024, theme.hillFar, 2.2);
  if (cfg.lake) {
    drawLake(camX);
  } else {
    drawHills(camX * 0.48, 12, 5, 0.036, theme.hillNear, 3.6);
    drawMidTrees(camX * 0.60, theme.bush);
    drawBushes(camX * 0.76, theme.bush);
  }
}

function drawGround(cam) {
  const x0 = Math.floor(cam);
  ctx.fillStyle = theme.dirt; ctx.fillRect(x0, GY + 3, W + 1, H - GY);
  ctx.fillStyle = theme.dirtD; ctx.fillRect(x0, GY + 3, W + 1, 1);
  ctx.fillStyle = theme.grass; ctx.fillRect(x0, GY, W + 1, 3);
  for (let x = Math.floor(x0 / 4) * 4; x < x0 + W + 4; x += 4) {
    ctx.fillStyle = theme.grassL; ctx.fillRect(x, GY - 1, 1, 1); ctx.fillRect(x + 2, GY, 1, 1);
  }
  for (let x = Math.floor(x0 / 16) * 16; x < x0 + W + 16; x += 16) {
    const h = Math.abs((x * 7919) % 97);
    ctx.fillStyle = theme.dirtL; ctx.fillRect(x + (h % 12), GY + 8 + (h % 14), 2, 1);
    ctx.fillStyle = theme.dirtD; ctx.fillRect(x + ((h * 3) % 14), GY + 18 + (h % 8), 1, 1);
    ctx.fillStyle = theme.dirtL; ctx.fillRect(x + ((h * 5) % 15), GY + 26 - (h % 5), 1, 1);
  }
}

function drawPlatform(p) {
  const x = Math.round(p.x), y = Math.round(p.y);
  const moving = p.mx || p.my;
  if (moving) {
    ctx.fillStyle = '#0055a4'; ctx.fillRect(x, y, p.w, 6);
    ctx.fillStyle = '#f5b301'; ctx.fillRect(x, y, p.w, 2);
    ctx.fillStyle = '#002a5c'; ctx.fillRect(x, y + 5, p.w, 1);
    ctx.fillStyle = '#ffd84d'; for (let i = 3; i < p.w - 2; i += 8) ctx.fillRect(x + i, y + 3, 2, 1);
  } else {
    ctx.fillStyle = '#9a5a2c'; ctx.fillRect(x, y, p.w, 6);
    ctx.fillStyle = '#d2955a'; ctx.fillRect(x, y, p.w, 1);
    ctx.fillStyle = '#6b3a1a'; ctx.fillRect(x, y + 5, p.w, 1);
    for (let i = 6; i < p.w; i += 7) ctx.fillRect(x + i, y + 1, 1, 4);
    ctx.fillStyle = '#4a7c3a'; ctx.fillRect(x + 1, y - 1, 3, 1); ctx.fillRect(x + p.w - 5, y - 1, 3, 1);
  }
}

function drawLantern(l) {
  if (l.lit && frame % 14 === 0) {
    particles.push({ x: l.x + 3 + Math.random() * 6, y: l.y + 6, vx: (Math.random() - 0.5) * 0.2, vy: -0.3, life: 30, max: 30, c: Math.random() > 0.5 ? '#fff1a8' : '#ffffff', s: 1, up: true });
  }
  drawJapaneseLantern(ctx, l.x, l.y, l.lit, frame, l.golden);
}

function drawGoalPortal(x) {
  const r = 30 + Math.sin(frame * 0.08) * 3;
  const g = ctx.createRadialGradient(x, GY - 20, 2, x, GY - 20, r);
  g.addColorStop(0, 'rgba(255,216,77,0.55)'); g.addColorStop(1, 'rgba(255,216,77,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, GY - 20 - r, r * 2, r * 2);
  drawToriiBack(ctx, x, GY);
  const label = `${t('goal_exit')} >`;
  const w = pixelTextWidth(label) + 6;
  ctx.fillStyle = '#002a5c'; ctx.fillRect(x - w / 2, GY - 58, w, 11);
  ctx.fillStyle = '#f5b301'; ctx.fillRect(x - w / 2, GY - 58, w, 1); ctx.fillRect(x - w / 2, GY - 48, w, 1);
  drawPixelText(ctx, label, x - w / 2 + 3, GY - 55, '#ffd84d');
}

// Templo Budista Shoshinji no fim da fase 1-4 (x = porta, chegada da fase). Só elementos confirmados nas fotos
// (docs/pesquisa/templo-shoshinji.md): tábuas creme na vertical, dois frontões com moldura vermelho-escura e enfeite branco
// na cumeeira, telhado terracota, pilares escuros com mãos-francesas vermelhas, porta vermelho-escura de frisos, placa verde,
// alpendre com letreiro e o campanário com o sino de bronze num terraço de pedra escura, à esquerda; pinheiro podado à direita.
function drawTemple(x, gy) {
  x = Math.round(x);
  const R = (c, a, b, w, h) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); };
  const g = ctx.createRadialGradient(x, gy - 16, 2, x, gy - 16, 30 + Math.sin(frame * 0.08) * 3);
  g.addColorStop(0, 'rgba(255,216,77,0.45)'); g.addColorStop(1, 'rgba(255,216,77,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 34, gy - 50, 68, 50);

  // ---- campanário (shōrō) ----
  const bx = x - 80;
  R('#1e2a44', bx - 18, gy - 12, 36, 12);
  for (let r = 0; r < 3; r++) {
    R('#e5e7eb', bx - 18, gy - 12 + r * 4, 36, 1);
    for (let c = (r % 2) * 3; c < 36; c += 6) R('#e5e7eb', bx - 18 + c, gy - 12 + r * 4, 1, 4);
  }
  R('#d9822b', bx - 18, gy - 14, 36, 2);
  R('#9ca3af', bx - 18, gy - 19, 36, 1); R('#9ca3af', bx - 18, gy - 19, 1, 5); R('#9ca3af', bx + 17, gy - 19, 1, 5);
  R('#3b2416', bx - 13, gy - 44, 2, 30); R('#3b2416', bx + 11, gy - 44, 2, 30);
  R('#3b2416', bx - 13, gy - 43, 26, 2);
  R('#f8fafc', bx - 11, gy - 41, 3, 1); R('#f8fafc', bx + 8, gy - 41, 3, 1);
  R('#8a3a26', bx - 20, gy - 46, 40, 2); R('#8a3a26', bx - 22, gy - 47, 2, 1); R('#8a3a26', bx + 20, gy - 47, 2, 1);
  R('#b5553a', bx - 17, gy - 49, 34, 3); R('#c96a4a', bx - 12, gy - 52, 24, 3); R('#b5553a', bx - 6, gy - 54, 12, 2);
  // sino de bronze e batedor vermelho
  R('#6b4a1f', bx, gy - 41, 1, 3);
  R('#9a6a2e', bx - 3, gy - 38, 7, 2); R('#b0793a', bx - 5, gy - 36, 11, 9); R('#d9a35a', bx - 3, gy - 36, 2, 8);
  R('#7a4f1e', bx - 5, gy - 32, 11, 1); R('#7a4f1e', bx - 6, gy - 27, 13, 2);
  R('#e5e7eb', bx + 13, gy - 41, 1, 9); R('#c81e1e', bx + 7, gy - 33, 9, 2);

  // ---- salão do templo ----
  const hx0 = x - 38, hw = 76;
  R('#8a8f98', hx0 - 2, gy - 4, hw + 4, 4);
  R('#e8d9b5', hx0, gy - 44, hw, 40);
  for (let i = hx0 + 3; i < hx0 + hw; i += 4) R('#d4c296', i, gy - 44, 1, 40);
  for (const px of [hx0, x - 22, x + 19, hx0 + hw - 3]) { R('#4a2c1a', px, gy - 44, 3, 40); R('#a3261e', px - 2, gy - 42, 7, 2); }
  // porta vermelho-escura de frisos diagonais, placa verde e sininho
  R('#6e1a1a', x - 10, gy - 32, 20, 28);
  for (let yy = 0; yy < 28; yy += 4) for (let xx = 0; xx < 20; xx += 4) R('#9a3a2c', x - 10 + xx + ((yy / 4) % 2) * 2, gy - 32 + yy, 2, 1);
  R('#14532d', x - 8, gy - 40, 16, 6); R('#f8fafc', x - 6, gy - 38, 12, 1); R('#f8fafc', x - 4, gy - 36, 8, 1);
  R('#d9a35a', x + 13, gy - 38, 2, 3);
  // degraus de bloco cinza
  R('#b8bec8', x - 14, gy - 4, 28, 4); R('#cfd4db', x - 11, gy - 7, 22, 3);
  // alpendre com letreiro e arabescos
  R('#efe3c4', hx0 - 4, gy - 51, hw + 8, 7);
  for (let i = hx0 - 2; i < hx0 + hw + 4; i += 6) R('#a3261e', i, gy - 46, 2, 1);
  const lbl = 'SHOSHINJI';
  drawPixelText(ctx, lbl, x - Math.floor(pixelTextWidth(lbl) / 2), gy - 50, '#7a1f1f');
  // telhado terracota em camadas, pontas viradas
  R('#8a3a26', hx0 - 10, gy - 55, hw + 20, 4); R('#8a3a26', hx0 - 13, gy - 57, 3, 2); R('#8a3a26', hx0 + hw + 10, gy - 57, 3, 2);
  R('#b5553a', hx0 - 7, gy - 61, hw + 14, 6);
  for (let i = hx0 - 6; i < hx0 + hw + 7; i += 3) R('#9c4630', i, gy - 61, 1, 6);
  R('#c96a4a', hx0 - 1, gy - 66, hw + 2, 5);
  // dois frontões sobrepostos: o grande atrás, o pequeno na frente
  const gable = (apex, half, h) => {
    for (let r = 0; r < h; r++) {
      const hw2 = Math.round((r * half) / h), y = apex + r;
      R('#b5553a', x - hw2 - 4, y, 3, 1); R('#b5553a', x + hw2 + 1, y, 3, 1);
      R('#e8d9b5', x - hw2, y, hw2 * 2 + 1, 1);
      R('#7a1f1f', x - hw2 - 1, y, 2, 1); R('#7a1f1f', x + hw2, y, 2, 1);
    }
    R('#7a1f1f', x - half - 1, apex + h, half * 2 + 3, 2);
  };
  gable(gy - 92, 26, 24);
  gable(gy - 76, 16, 12);
  R('#f8fafc', x - 1, gy - 96, 3, 5); R('#f8fafc', x - 4, gy - 94, 9, 1);   // enfeite branco da cumeeira
  R('#f8fafc', x - 2, gy - 80, 5, 3); R('#f8fafc', x - 1, gy - 81, 3, 1);   // enfeite do frontão

  // ---- pinheiro japonês podado ----
  const tx = x + 62;
  R('#5a3a22', tx - 1, gy - 18, 3, 18); R('#5a3a22', tx + 1, gy - 22, 2, 5);
  R('#2f6b3a', tx - 10, gy - 20, 14, 4); R('#3f8048', tx - 8, gy - 21, 10, 1);
  R('#2f6b3a', tx - 2, gy - 28, 14, 4); R('#3f8048', tx, gy - 29, 10, 1);
  R('#2f6b3a', tx - 6, gy - 35, 12, 4); R('#3f8048', tx - 4, gy - 36, 8, 1);
}

function drawSign() {
  const x = 22;
  ctx.fillStyle = '#6b3a1a'; ctx.fillRect(x + 4, GY - 20, 2, 20); ctx.fillRect(x + 40, GY - 20, 2, 20);
  ctx.fillStyle = '#f8fafc'; ctx.fillRect(x, GY - 30, 46, 16);
  ctx.fillStyle = '#9a5a2c'; ctx.fillRect(x, GY - 30, 46, 1); ctx.fillRect(x, GY - 15, 46, 1); ctx.fillRect(x, GY - 30, 1, 16); ctx.fillRect(x + 45, GY - 30, 1, 16);
  const l1 = t('sign1'), l2 = t('sign2');
  drawPixelText(ctx, l1, x + 23 - pixelTextWidth(l1) / 2, GY - 27, '#0055a4');
  drawPixelText(ctx, l2, x + 23 - pixelTextWidth(l2) / 2, GY - 21, '#c81e1e');
}

function drawPlayer() {
  if (player.inv > 0 && Math.floor(frame / 4) % 2 === 0) return;
  let anim = 'idle';
  let idx = 0;
  let yOffset = 0;
  let sx = player.sx;
  let sy = player.sy;
  if (player.inv > 65) {
    anim = 'hurt';
  } else if (!player.onGround) {
    anim = player.vy < 0 ? 'jump' : 'fall';
  } else if (player.landTimer > 0) {
    anim = 'land';
  } else if (Math.abs(player.vx) > 0.15) {
    anim = 'walk';
    idx = player.walkIdx;
    const f = (CHAR_ANIMS[selectedCharacter] || CHAR_ANIMS.male).walk[idx % 4];
    yOffset = f.bob || 0;
    sx *= (f.sx || 1);
    sy *= (f.sy || 1);
  } else {
    idx = Math.floor(frame / 42);
    yOffset = Math.floor(frame / 34) % 2 === 0 ? 0 : 0.75;
  }
  drawChibiFrame(ctx, selectedCharacter, anim, idx, player.x + player.w / 2, player.y + player.h + 1, player.facing < 0, yOffset, sx, sy, player.tilt);
}

function drawWorld() {
  drawBackground();
  const cam = Math.round(camX);
  ctx.save();
  ctx.translate(-cam, 0);

  for (const tr of cfg.trees) if (tr.x > cam - 30 && tr.x < cam + W + 30) drawTree(ctx, tr.x, GY, tr.type);
  for (const d of cfg.decor) if (d.t === 'toro') drawPixelMatrix(ctx, TORO, d.x, GY - 12, false, cfg.theme === 'night' ? null : TORO_OFF);
  if (cfg.sign) {
    drawSign();
    const tutiAnim = Math.floor(frame / 65) % 3 === 0 ? 'wave' : 'idle';
    drawChibiFrame(ctx, 'tuti', tutiAnim, Math.floor(frame / 42), 54, GY + 1, false, Math.floor(frame / 34) % 2 === 0 ? 0 : 0.6);
  }
  for (const tx of cfg.toriis) drawToriiBack(ctx, tx, GY);

  drawGround(cam);

  if (cfg.castle) {
    drawCastle(ctx, cfg.goalX - 50, GY, true, frame);
    drawChibiFrame(ctx, 'tuti', Math.floor(frame / 60) % 2 === 0 ? 'mic' : 'wave', 0, cfg.goalX - 64, GY + 1, true, Math.floor(frame / 34) % 2 === 0 ? 0 : 0.6);
  } else if (cfg.temple) {
    drawTemple(cfg.goalX, GY);
    drawChibiFrame(ctx, 'tuti', Math.floor(frame / 65) % 3 === 0 ? 'wave' : 'idle', 0, cfg.goalX + 30, GY + 1, true, Math.floor(frame / 34) % 2 === 0 ? 0 : 0.6);
  } else drawGoalPortal(cfg.goalX);

  for (const p of platforms) drawPlatform(p);
  for (const l of lanterns) drawLantern(l);

  for (const f of flowers) {
    if (f.got) continue;
    const bob = Math.round(Math.sin(frame * 0.1 + f.x) * 1.5);
    drawPixelMatrix(ctx, FLOWER, f.x - 3, f.y - 3 + bob);
  }

  const bugMap = cfg.theme === 'night' ? BUG_NIGHT : cfg.theme === 'sunset' ? BUG_SUNSET : null;
  for (const e of enemies) {
    if (e.dead) { if (e.squash > 0) drawPixelMatrix(ctx, BUG_SQUASH, e.x, e.y + 6, false, bugMap); continue; }
    drawPixelMatrix(ctx, Math.floor(frame / 10) % 2 ? BUG_A : BUG_B, e.x, e.y, e.vx > 0, bugMap);
  }

  drawPlayer();

  for (const tx of cfg.toriis) drawToriiFront(ctx, tx, GY);
  if (!cfg.castle && !cfg.temple) drawToriiFront(ctx, cfg.goalX, GY);

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.c;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
  }
  ctx.globalAlpha = 1;
  for (const p of popups) {
    ctx.globalAlpha = Math.min(1, p.life / 20);
    drawPixelText(ctx, p.text, p.x - pixelTextWidth(p.text) / 2, p.y, p.color, '#000');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawForegroundGrass(camX * 1.22);
  drawPetals();
  drawGoalArrow();
}

// Seta pulsante na borda direita apontando o portal/castelo enquanto ele está fora da tela, com a distância em metros
function drawGoalArrow() {
  const gx = cfg.goalX - camX;
  if (gx < W - 6) return;
  const bob = Math.round(Math.sin(frame * 0.15) * 2);
  const ax = W - 10 + bob, ay = 92;
  ctx.fillStyle = '#002a5c';
  ctx.beginPath(); ctx.moveTo(ax + 7, ay); ctx.lineTo(ax - 4, ay - 8); ctx.lineTo(ax - 4, ay + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f5b301';
  ctx.beginPath(); ctx.moveTo(ax + 5, ay); ctx.lineTo(ax - 3, ay - 6); ctx.lineTo(ax - 3, ay + 6); ctx.closePath(); ctx.fill();
  const m = Math.max(1, Math.round((cfg.goalX - player.x) / 16)) + 'm';
  drawPixelText(ctx, m, W - 8 - pixelTextWidth(m), ay + 11, '#ffffff', '#000');
}

// ================= API de alvo das missões (para o mapa aberto) =================
// Resolve o destino de um passo de missão a partir de campos explícitos do roteiro (js/quests.js), em pixels do mundo.
//   step.target   = { x, y }   coordenadas em TILES do mapa; aponta para o centro do tile
//   step.targetId = 'id'       id de morador (npcs), zona (zones) ou objeto (objects) de js/world-data.js, nessa ordem
// Sem esses campos no passo, vale o da missão (quest.target / quest.targetId). Retorna null quando nada foi definido
// ou o id não existe: aí o motor usa a regra antiga (talk -> morador, goto/follow -> zona, use -> objeto, collect -> item).
// lookup = { npc(id), zone(id), obj(id) } é passado por quem chama (world.js), que conhece as listas montadas.
function questStepTarget(quest, step, lookup) {
  const pick = (o) => o && (o.target || o.targetId) ? o : null;
  const src = pick(step) || pick(quest);
  if (!src) return null;
  const tile = typeof TILE === 'number' ? TILE : 16;
  const tg = src.target;
  if (tg && Number.isFinite(tg.x) && Number.isFinite(tg.y)) return { x: tg.x * tile + tile / 2, y: tg.y * tile + tile / 2, label: (step && step.text) || '' };
  const id = src.targetId;
  if (typeof id !== 'string' || !lookup) return null;
  const n = lookup.npc && lookup.npc(id);
  if (n) return { x: n.x, y: n.y - 12, label: n.name };
  const z = lookup.zone && lookup.zone(id);
  if (z) return { x: ((z.x0 + z.x1) / 2) * tile + tile / 2, y: ((z.y0 + z.y1) / 2) * tile + tile / 2, label: z.name };
  const o = lookup.obj && lookup.obj(id);
  if (o) return { x: o.x, y: o.y - 10, label: (step && step.text) || '' };
  return null;
}

function drawPetals() {
  for (const p of petals) { ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
}

// ================= Tela inicial =================
function drawNightCloudCluster(cx, cy, w) {
  ctx.fillStyle = '#1b2c5e';
  ctx.fillRect(cx - w / 2, cy, w, 6);
  pxCircle(ctx, cx - w * 0.25, cy, 7, '#1b2c5e');
  pxCircle(ctx, cx + w * 0.15, cy - 2, 9, '#1b2c5e');
  ctx.fillStyle = '#263c7a';
  ctx.fillRect(cx - w / 2 + 2, cy - 1, w - 4, 4);
  pxCircle(ctx, cx - w * 0.22, cy - 1, 5, '#263c7a');
  pxCircle(ctx, cx + w * 0.15, cy - 3, 7, '#263c7a');
}

// Cortina global de transição (pixelCurtain, em sprites.js): reveal() começa escuro e dissolve; usada ao entrar em fases/minigames
// e ao voltar para a tela inicial. O mapa aberto tem a sua própria (World.fadeTo), que usa a mesma função de desenho.
const Curtain = { a: 0, target: 0, reveal() { this.a = 1; this.target = 0; } };
function updateCurtain() {
  if (Curtain.a === Curtain.target) return;
  Curtain.a += Math.sign(Curtain.target - Curtain.a) * 0.065;
  if (Math.abs(Curtain.a - Curtain.target) < 0.065) Curtain.a = Curtain.target;
}

// Pétalas de cerejeira da tela inicial, por cima do céu estrelado e da cena: três profundidades (longe: pequena, lenta e
// translúcida; perto: grande e mais rápida), cada uma derivando para a esquerda, balançando e girando. Tudo calculado do `frame`.
function drawMenuPetals() {
  const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const cols = ['#ffc4e1', '#f9a8d4', '#ffffff', '#f284b8'];
  for (let i = 0; i < 60; i++) {
    const d = i % 3, vx = -(0.1 + d * 0.09 + rnd(i, 1) * 0.08), vy = 0.16 + d * 0.13 + rnd(i, 2) * 0.1;
    const sp = W + 40, hp = H + 30;
    const x = (((rnd(i, 3) * sp + vx * frame) % sp) + sp) % sp - 20 + Math.sin(frame * 0.02 + i * 1.7) * (3 + d * 2);
    const y = (((rnd(i, 4) * hp + vy * frame) % hp) + hp) % hp - 15;
    const px = Math.round(x), py = Math.round(y), c = cols[i % 4], fl = Math.floor(frame * 0.08 + i) % 4;
    ctx.globalAlpha = d === 0 ? 0.65 : 1;
    ctx.fillStyle = c;
    if (d === 0) { ctx.fillRect(px, py, fl % 2 ? 1 : 2, fl % 2 ? 2 : 1); }
    else if (d === 1) { ctx.fillRect(px, py, 2, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(px + (fl & 1), py, 1, 1); }
    else {
      if (fl % 2) { ctx.fillRect(px, py + 1, 4, 2); ctx.fillRect(px + 1, py, 2, 1); ctx.fillRect(px + 1, py + 3, 2, 1); }
      else { ctx.fillRect(px + 1, py, 2, 4); ctx.fillRect(px, py + 1, 1, 2); ctx.fillRect(px + 3, py + 1, 1, 2); }
      ctx.fillStyle = '#ffe9f3'; ctx.fillRect(px + 1, py + 1, 1, 1);   // brilho
    }
  }
  ctx.globalAlpha = 1;
}

function drawMenu() {
  theme = THEMES.night;
  bandedSky(THEMES.night.sky);
  drawStars();
  drawMoon(302, 34);

  // Nuvens noturnas estilizadas em tons de azul-índigo
  drawNightCloudCluster(56, 68, 72);
  drawNightCloudCluster(112, 84, 54);
  drawNightCloudCluster(324, 62, 68);
  drawNightCloudCluster(280, 82, 48);

  // Cidade de Assaí iluminada ao fundo (estática)
  drawCity(0, 166, 'night');
  drawCity(190, 160, 'night');

  // Colinas distantes suaves
  ctx.fillStyle = '#16233f';
  for (let x = 0; x < W; x += 2) { const h = Math.floor(12 + Math.sin(x * 0.03) * 4); ctx.fillRect(x, GY - h, 2, h); }

  // Morro central do Castelo Japonês com gramado no topo e talude de terra sombreado
  const cx = 192;
  for (let x = 82; x <= 302; x++) {
    const d = Math.abs(x - cx);
    let top;
    if (d <= 62) top = 148;
    else top = 148 + Math.floor(((d - 62) / 48) * (GY - 148));
    if (top >= GY) continue;
    // Grama verde no topo da rampa/platô
    ctx.fillStyle = '#47a358'; ctx.fillRect(x, top, 1, 2);
    ctx.fillStyle = '#2c7a3e'; ctx.fillRect(x, top + 2, 1, 2);
    // Talude de terra marrom texturizada
    ctx.fillStyle = '#523420'; ctx.fillRect(x, top + 4, 1, GY - top - 4);
    if (x % 4 === 0) { ctx.fillStyle = '#6b452b'; ctx.fillRect(x, top + 7 + (x % 9), 2, 2); }
    if (x % 6 === 0) { ctx.fillStyle = '#3b2415'; ctx.fillRect(x, top + 12 + (x % 7), 2, 2); }
  }

  // Escadarias laterais de pedra subindo o morro (esquerda e direita, como na referência!)
  for (let i = 0; i < 18; i++) {
    const sy = 148 + i * 2;
    const lx = 128 - Math.floor(i * 2.5);
    const rx = 252 + Math.floor(i * 2.5);
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(lx, sy, 6, 1); ctx.fillRect(rx, sy, 6, 1);
    ctx.fillStyle = '#475569'; ctx.fillRect(lx, sy + 1, 6, 1); ctx.fillRect(rx, sy + 1, 6, 1);
  }

  // Castelo Japonês de Assaí iluminado no topo do morro
  drawCastle(ctx, cx - 50, 148, true, frame);

  // Chão principal com grama rica e terra texturizada
  ctx.fillStyle = '#47a358'; ctx.fillRect(0, GY, W, 2);
  ctx.fillStyle = '#2c7a3e'; ctx.fillRect(0, GY + 2, W, 2);
  ctx.fillStyle = '#422817'; ctx.fillRect(0, GY + 4, W, H - GY - 4);
  ctx.fillStyle = '#68c26e';
  for (let x = 0; x < W; x += 5) ctx.fillRect(x, GY - 1, 2, 1);
  for (let x = 4; x < W; x += 14) {
    ctx.fillStyle = '#593720'; ctx.fillRect(x, GY + 8 + (x % 11), 3, 2);
    ctx.fillStyle = '#2e1b0f'; ctx.fillRect(x + 6, GY + 15 + (x % 9), 2, 2);
  }

  // Árvores e Torii posicionados exatamente como na composição de referência
  drawTree(ctx, 36, GY, 'sakura');
  drawTree(ctx, 82, GY, 'ipe-branco');
  drawToriiBack(ctx, 314, GY);
  drawToriiFront(ctx, 314, GY);
  drawTree(ctx, 358, GY, 'ipe-amarelo');

  // Galhos de cerejeira nos cantos superiores e pétalas caindo
  drawSakuraBranch(ctx, W, false);
  drawSakuraBranch(ctx, W, true);
  drawPetals();
  drawMenuPetals();
}

// ================= Loop =================
function draw() {
  ctx.save();
  ctx.scale(4, 4);
  ctx.imageSmoothingEnabled = false;
  if (state === 'menu' || state === 'spots') drawMenu();   // a tela de lugares cobre o menu, que segue desenhado por baixo
  else if (typeof Minigame !== 'undefined' && Minigame.active) Minigame.draw(ctx);
  else if (World.isViewing() || World.pending()) World.draw();
  else drawWorld();
  pixelCurtain(ctx, Curtain.a);   // cortina de pixels das trocas de tela (0 = nada)
  ctx.restore();
}

let last = performance.now(), acc = 0;
const STEP = 1000 / 60;
// Exceção no meio do desenho deixa save() sem restore() e a escala 4x acumulada: volta o canvas ao estado inicial
function resetCanvasState() {
  try {
    if (ctx.reset) ctx.reset(); else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    ctx.imageSmoothingEnabled = false;
  } catch (e) { /* o próximo quadro tenta de novo */ }
}
// world.js é o ÚLTIMO script e define World: antes disso (rede lenta, script que falhou) update() lançaria ReferenceError.
// try/catch porque 'const World' ainda em zona morta (script começou e falhou no meio) também lança em typeof.
function worldReady() { try { return typeof World !== 'undefined'; } catch (e) { return false; } }
// Uma exceção em update()/draw() não pode matar o jogo: o rAF é reagendado ANTES de rodar o quadro (se a próxima linha
// lançasse, o loop nunca mais voltaria e a tela congelaria sem aviso). Cada erro é registrado no máximo 1 vez por segundo.
function loop(now) {
  requestAnimationFrame(loop);
  acc += Math.min(100, now - last);
  last = now;
  if (worldReady()) {
    while (acc >= STEP) {
      acc -= STEP;
      try { update(); } catch (e) { reportError('update', e, now); acc = 0; break; }   // falhou: não repete o mesmo erro várias vezes no quadro
    }
  } else acc = 0;   // sem World só desenha o menu (não depende dele); nada de acumular quadros atrasados
  try { draw(); } catch (e) { reportError('draw', e, now); resetCanvasState(); }
}

applySettings();
theme = THEMES.night;
initPetals();
// O loop só começa com TODOS os scripts executados (DOMContentLoaded vem depois do último <script> síncrono e não espera
// imagens nem fontes, ao contrário de 'load'): antes, o primeiro quadro podia rodar sem World e lançar ReferenceError.
function boot() {
  try { $('btn-new-game').classList.toggle('hidden', !World.hasSave()); } catch (e) { /* world.js falhou: o botão segue escondido, o menu ainda desenha */ }
  last = performance.now(); acc = 0;
  requestAnimationFrame(loop);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

// ================= Acento em maiúscula (fonte Press Start 2P) =================
// A Press Start 2P desenha as maiúsculas acentuadas (É, Ó, Ã...) do tamanho de minúsculas ("JOSé"). Cada uma vira a letra
// sem acento dentro de um <span class="cap-acc" data-a="a"> (a agudo, c circunflexo, t til, g grave, d trema), e o CSS desenha o acento em pixels por cima (::before). Um observador refaz
// o ajuste sempre que um texto da página muda (traduções, diálogos, cards).
(function () {
  const MAP = { 'Á': 'Aa', 'É': 'Ea', 'Í': 'Ia', 'Ó': 'Oa', 'Ú': 'Ua', 'Â': 'Ac', 'Ê': 'Ec', 'Ô': 'Oc', 'Ã': 'At', 'Õ': 'Ot', 'À': 'Ag', 'Ñ': 'Nt', 'Ü': 'Ud' };
  const RE = /[ÁÉÍÓÚÂÊÔÃÕÀÑÜ]/;
  const pixelFont = (el) => /Press Start 2P/.test(getComputedStyle(el).fontFamily.split(',')[0]);
  function fixNode(tn) {
    const p = tn.parentElement;
    if (!p || !RE.test(tn.nodeValue) || p.closest('.cap-wrap, script, style, textarea, input') || !pixelFont(p)) return;
    // tudo num só <span>: dentro de botão flex com gap, pedaços soltos viravam itens separados ("PR Ó XIMO")
    const frag = document.createElement('span');
    frag.className = 'cap-wrap';
    let buf = '';
    for (const ch of tn.nodeValue) {
      const m = MAP[ch];
      if (!m) { buf += ch; continue; }
      if (buf) { frag.appendChild(document.createTextNode(buf)); buf = ''; }
      const s = document.createElement('span');
      s.className = 'cap-acc'; s.dataset.a = m[1]; s.textContent = m[0];
      frag.appendChild(s);
    }
    if (buf) frag.appendChild(document.createTextNode(buf));
    // leitor de tela: lê o texto original (com acento); a versão desenhada fica escondida dele
    frag.setAttribute('aria-hidden', 'true');
    const sr = document.createElement('span');
    sr.className = 'sr-only cap-wrap'; sr.textContent = tn.nodeValue;
    const box = document.createDocumentFragment(); box.append(sr, frag);
    tn.replaceWith(box);
  }
  function scan(root) {
    if (root.nodeType === 3) { fixNode(root); return; }
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) if (RE.test(n.nodeValue)) list.push(n);
    list.forEach(fixNode);
  }
  const run = () => scan(document.body);
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') fixNode(m.target);
      else m.addedNodes.forEach(scan);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  run();
  if (document.fonts) document.fonts.ready.then(run);
})();
