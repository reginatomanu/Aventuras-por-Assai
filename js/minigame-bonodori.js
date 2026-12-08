'use strict';
// Minigame "Bon Odori" (Templo Budista Shoshinji): jogo de ritmo no estilo dos fliperamas de dança, com setas caindo em
// quatro trilhas no compasso do taiko. O templo organiza o Bon Odori, a festa da dança tradicional japonesa
// (docs/pesquisa/templo-shoshinji.md). Aperte a seta quando ela passar pela linha: PERFEITO, BOM ou ERROU.
// Errar gasta a barra de energia; se ela zerar, a dança acaba. Estrelas ao terminar a música: 50%, 75% e 90% de acertos.
// A 1ª estrela conta como o desafio do lugar no Passaporte de Assaí. Interface igual à do Tanabata (ver js/minigames.js).

const MiniBonOdori = (() => {
  const ID = 'bonodori';
  // ordem clássica dos jogos de dança no teclado; no toque, a mesma ordem dos botões da tela (← → ↓ ↑), para o dedo achar fácil
  const LANES_KB = ['left', 'down', 'up', 'right'], LANES_TOUCH = ['left', 'right', 'down', 'up'];
  let LANES = LANES_KB;
  const LANE_X = [132, 172, 212, 252];
  const LANE_C = ['#ff5a8a', '#4da3ff', '#5ee36a', '#ffb14d'];
  const NOTE_F = [440, 523, 587, 659];                    // pentatônica: cada acerto toca a nota da trilha
  const BPM = 116, BEAT = 3600 / BPM;                     // quadros (60 por segundo) por tempo
  const LEAD = 4, BEATS = 72;                             // 4 tempos de contagem e 72 de música (~40 s)
  const TRAVEL = 84;                                      // quadros que a seta leva do alto até a linha
  const PERFECT = 4, GOOD = 9;                            // janela de acerto, em quadros
  const io = MiniKit.input();
  let active = false, onExit = null, phase = 'ready';     // ready | play | over
  let notes, tk, nextBeat, pts, combo, maxCombo, perf, good, miss, life, judge, judgeT, press, earned, cleared, best, newBest, overLock, bg;

  // Coreografia nova a cada partida: começa só nos tempos, depois ganha contratempos e, no fim, setas em dupla
  function chart() {
    const out = [];
    let last = -1;
    const pick = (avoid) => { let l; do l = Math.floor(Math.random() * 4); while (l === avoid); return l; };
    for (let b = LEAD; b < LEAD + BEATS; b++) {
      const T = Math.round(TRAVEL + 20 + b * BEAT), prog = (b - LEAD) / BEATS;
      if (Math.random() < (prog < 0.2 ? 0.7 : 0.88)) {
        const l = pick(last); out.push({ T, l }); last = l;
        if (prog > 0.55 && Math.random() < 0.16) out.push({ T, l: pick(l) });
      }
      if (prog > 0.3 && Math.random() < 0.22 + prog * 0.15) { const l = pick(last); out.push({ T: Math.round(T + BEAT / 2), l }); last = l; }
    }
    return out.map((n) => ({ ...n, done: false }));
  }
  function reset() {
    LANES = MiniKit.touchOn() ? LANES_TOUCH : LANES_KB;
    notes = chart(); tk = 0; nextBeat = 0; pts = 0; combo = 0; maxCombo = 0; perf = 0; good = 0; miss = 0; life = 70;
    judge = ''; judgeT = 0; press = [0, 0, 0, 0]; earned = 0; cleared = false; newBest = false;
  }

  function start(gameId, exitCb) {
    onExit = exitCb; active = true; phase = 'ready';
    best = MiniKit.best(ID);
    bg = Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(hash2(i, 1, 81) * 384), y: Math.floor(hash2(i, 2, 81) * 60), tw: Math.floor(hash2(i, 3, 81) * 60) }));
    reset(); io.reset();
    music();
  }
  function stop() { active = false; }
  const music = () => Audio8.stopMusic();   // a música é o taiko e as notas de cada acerto
  function relayout() {}

  const mult = () => Math.min(4, 1 + Math.floor(combo / 10));
  function setJudge(s) { judge = s; judgeT = 32; }
  function finish(ok) {
    phase = 'over'; overLock = 40; cleared = ok;
    const total = perf + good + miss;
    const acc = total ? (perf + good) / total : 0;
    earned = ok ? [0.5, 0.75, 0.9].filter((a) => acc >= a).length : 0;
    if (ok) Audio8.sfx.stageClear(); else Audio8.sfx.gameover();
    MiniKit.saveStars(ID, earned);
    newBest = MiniKit.saveBest(ID, pts);
    if (newBest) best = pts;
    score += pts;
    reportPoints('minigame', ID, pts, { frames: tk, perfect: perf, good, miss, maxCombo, cleared: ok, stars: earned });
  }
  function exit() { Audio8.sfx.select(); if (onExit) onExit(); }

  function update() {
    if (!active) return;
    const hit = io.read();
    if (judgeT > 0) judgeT--;
    for (let i = 0; i < 4; i++) if (press[i] > 0) press[i]--;
    if (phase === 'ready') {
      if (hit.up) { reset(); phase = 'play'; Audio8.sfx.select(); }
      else if (hit.down) exit();
      return;
    }
    if (phase === 'over') {
      if (overLock > 0) overLock--;
      if (hit.down) exit();
      else if (overLock <= 0 && hit.up) { reset(); phase = 'play'; Audio8.sfx.select(); }
      return;
    }
    tk++;
    // taiko em cada tempo (forte no 1º de cada 4), inclusive na contagem
    const beatT = Math.round(TRAVEL + 20 + nextBeat * BEAT);
    if (tk >= beatT && nextBeat < LEAD + BEATS) { Audio8.sfx.taiko(nextBeat % 4 === 0); nextBeat++; }
    // apertos: a seta mais antiga ainda não julgada daquela trilha, dentro da janela
    LANES.forEach((dir, l) => {
      if (!hit[dir]) return;
      press[l] = 8;
      let n = null;
      for (const x of notes) if (!x.done && x.l === l && Math.abs(tk - x.T) <= GOOD) { n = x; break; }
      if (!n) return;   // apertar sem seta não pune (dá para "dançar" à vontade)
      n.done = true;
      const d = Math.abs(tk - n.T);
      combo++; maxCombo = Math.max(maxCombo, combo);
      if (d <= PERFECT) { perf++; pts += 100 * mult(); life = Math.min(100, life + 3); setJudge('mg_odori_perfect'); }
      else { good++; pts += 50 * mult(); life = Math.min(100, life + 1); setJudge('mg_odori_good'); }
      Audio8.tone(NOTE_F[l] * (combo >= 20 ? 2 : 1), 0.16, 'square', 0.1);
      n.hitT = tk;
    });
    // setas que passaram sem ser apertadas
    for (const n of notes) if (!n.done && tk - n.T > GOOD) {
      n.done = true; n.missed = true; miss++; combo = 0; life -= 12; setJudge('mg_odori_miss');
      if (life <= 0) { life = 0; Audio8.sfx.buzz(); finish(false); return; }
    }
    if (tk > notes[notes.length - 1].T + 70) finish(true);
  }

  // ---------------- desenho ----------------
  // Lanterna de papel (chōchin) pendurada
  function chochin(g, x, y, c) { wr(g, '#2b1a10', x - 1, y - 2, 3, 2); wr(g, c, x - 3, y, 7, 8); wr(g, '#fff1a8', x - 1, y + 2, 3, 4); wr(g, '#2b1a10', x - 3, y + 8, 7, 1); }
  // Yagura: a torre de madeira no meio da festa, com o tecido vermelho e branco e o taiko em cima
  function yagura(g, cx, base, beatPulse) {
    wr(g, '#4a2c1a', cx - 34, base - 52, 4, 52); wr(g, '#4a2c1a', cx + 30, base - 52, 4, 52);
    wr(g, '#5e3a22', cx - 38, base - 56, 76, 5); wr(g, '#7a4a2a', cx - 38, base - 56, 76, 1);
    for (let i = 0; i < 64; i += 8) { wr(g, (i / 8) % 2 ? '#f8fafc' : '#c81e1e', cx - 32 + i, base - 50, 8, 14); }
    wr(g, '#3b2416', cx - 24, base - 76, 3, 20); wr(g, '#3b2416', cx + 21, base - 76, 3, 20);
    wr(g, '#8a3a26', cx - 30, base - 80, 60, 4); wr(g, '#b5553a', cx - 26, base - 84, 52, 4);
    const r = 7 + beatPulse;   // taiko
    wr(g, '#7a1f18', cx - r, base - 70, r * 2, 12); wr(g, '#e8d9b5', cx - r + 2, base - 69, r * 2 - 4, 10); wr(g, '#7a1f18', cx - 1, base - 69, 2, 10);
  }

  function draw(g) {
    if (!active) return;
    const f = frame, floor = MiniKit.floorY(), hitY = floor - 24, top = 30;
    const beatPhase = phase === 'play' ? ((tk - (TRAVEL + 20)) / BEAT) : f / BEAT;
    const pulse = phase === 'play' && beatPhase >= 0 && (beatPhase % 1) < 0.15 ? 1 : 0;
    // noite de festa: céu, varais de lanternas, a yagura no fundo e o chão de terra vermelha do templo
    const sky = ['#0a0f26', '#0f1633', '#141d40', '#1a244c', '#202c58', '#273465'];
    const bh = Math.ceil(floor / sky.length);
    sky.forEach((c, i) => wr(g, c, -4, i * bh, 392, bh + 1));
    for (const s of bg) if ((f + s.tw) % 90 > 8) wr(g, '#dfe7ff', s.x, s.y, 1, 1);
    yagura(g, 192, floor - 2, pulse);
    for (const [y0, k] of [[18, 0], [40, 1]]) {
      for (let x = -4; x < 388; x += 2) wr(g, '#3b2a1a', x, y0 + Math.round(Math.sin((x + k * 30) / 64 * Math.PI) * 4), 2, 1);
      for (let i = 0; i < 9; i++) { const x = 14 + i * 45 + k * 20; chochin(g, x, y0 + 1 + Math.round(Math.sin((x + k * 30) / 64 * Math.PI) * 4), (i + k) % 2 ? '#e94b5b' : '#f8fafc'); }
    }
    wr(g, '#6e2a20', -4, floor - 2, 392, 216 - floor + 2); wr(g, '#8a3a2a', -4, floor - 2, 392, 1);
    // dançarinos: o personagem à esquerda e o Tuti à direita, no compasso
    const step = Math.floor(Math.max(0, beatPhase)) % 2;
    // parado no lugar (sem a animação de andar, que parecia o personagem caminhando): vira de um lado para o outro a cada
    // batida e dá um pulinho no tempo forte
    const dancing = phase === 'play';
    drawWorldChar(g, selectedCharacter, null, dancing ? (step ? 2 : 1) : 0, step ? 1 : -1, false, 0, 62, floor - 2 - (pulse ? 2 : 0), f);
    if (typeof drawChibiFrame === 'function') drawChibiFrame(g, 'tuti', pulse || step ? 'wave' : 'idle', 0, 322, floor - 1, true, pulse ? -1 : 0);
    // as quatro trilhas
    g.fillStyle = 'rgba(0,8,24,0.62)'; g.fillRect(110, top, 164, hitY - top + 14);
    for (let l = 0; l < 4; l++) {
      wr(g, 'rgba(255,255,255,0.06)', LANE_X[l] - 1, top, 2, hitY - top + 14);
      if (press[l]) { g.fillStyle = `rgba(255,255,255,${(press[l] / 16).toFixed(2)})`; g.fillRect(LANE_X[l] - 10, hitY - 10, 20, 20); }
      MiniKit.arrow(g, LANES[l], LANE_X[l], hitY, press[l] ? '#ffffff' : '#3b4a66', press[l] ? LANE_C[l] : '#cbd5e1');
    }
    if (phase === 'play' || phase === 'over') {
      for (const n of notes) {
        if (n.done && !n.missed && n.hitT !== undefined && tk - n.hitT < 8) {   // brilho do acerto
          g.fillStyle = `rgba(255,255,255,${((8 - (tk - n.hitT)) / 10).toFixed(2)})`; g.fillRect(LANE_X[n.l] - 9, hitY - 9, 18, 18);
          continue;
        }
        if (n.done && !n.missed) continue;
        const y = hitY - (n.T - tk) * ((hitY - top) / TRAVEL);
        if (y < top - 6 || y > hitY + 20) continue;
        MiniKit.arrow(g, LANES[n.l], LANE_X[n.l], Math.round(y), n.missed ? '#4b5563' : LANE_C[n.l]);
      }
    }
    // HUD: pontos, recorde, energia, combo e o julgamento do último aperto
    MiniKit.txt(g, t('mg_points') + ' ' + pts, 28, 12, '#ffffff');
    MiniKit.txt(g, t('mg_best') + ' ' + best, 28, 19, '#ffd84d');
    // energia: canto de cima à direita no teclado; no toque, embaixo dos pontos (o botão de pausa fica no canto direito)
    const [lx, ly] = MiniKit.touchOn() ? [28, 27] : [300, 12];
    MiniKit.txt(g, t('mg_odori_energy'), lx, ly, '#ffffff');
    wr(g, '#000', lx, ly + 7, 52, 6); wr(g, '#3b2030', lx + 1, ly + 8, 50, 4); wr(g, life > 30 ? '#5ee36a' : '#ff5a4d', lx + 1, ly + 8, Math.round(life / 2), 4);
    if (phase === 'play') {
      if (tk < TRAVEL + 20 + LEAD * BEAT) MiniKit.txt(g, String(Math.max(1, LEAD - Math.floor(Math.max(0, beatPhase)))), 192, top + 20, '#ffd84d', 3, true);
      if (judgeT > 0) MiniKit.txt(g, t(judge), 192, hitY - 30, judge === 'mg_odori_perfect' ? '#ffd84d' : judge === 'mg_odori_good' ? '#ffffff' : '#ff6b81', 2, true);
      if (combo >= 5) MiniKit.txt(g, 'COMBO ' + combo + (mult() > 1 ? ' X' + mult() : ''), 192, top + 6, '#86efac', 1, true);
    }
    if (phase === 'ready') {
      MiniKit.panel(g, t('mg_odori_title'), '#ffd84d', [[t('mg_odori_help1'), '#ffffff', 1], [t('mg_odori_help2'), '#ffffff', 1], [t('mg_odori_help3'), '#c7d6ff', 1]],
        MiniKit.startTxt(false), MiniKit.exitTxt());
    } else if (phase === 'over') {
      const ys = MiniKit.panel(g, t(cleared ? 'mg_odori_clear' : 'mg_odori_fail'), cleared ? '#86efac' : '#ff6b81',
        [[t('mg_points') + ' ' + pts, '#ffffff', 2], ['', '#fff', 1], [t('mg_odori_stats', { p: perf, b: good, e: miss }), '#c7d6ff', 1], [newBest ? t('mg_new_best') : t('mg_best') + ' ' + best, '#ffd84d', 1]],
        overLock <= 0 ? MiniKit.startTxt(true) : '', MiniKit.exitTxt());
      MiniKit.drawStars(g, earned, 192, ys[2]);
    }
  }

  return { start, stop, music, relayout, update, draw, get active() { return active; }, info: () => ({ phase, tk, pts, life, perf, good, miss, notes: notes ? notes.length : 0, next: notes ? notes.find((n) => !n.done) : null }) };
})();
