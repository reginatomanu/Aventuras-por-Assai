'use strict';
// Minigame "Lanternas da Tenrikyo" (Igreja Tenrikyo Três Barras): jogo da memória no estilo dos brinquedos eletrônicos dos
// anos 80 (sequência de luzes e sons para repetir). As quatro lanternas de pedra do jardim acendem numa sequência; repita
// com as setas. A cada rodada a sequência ganha uma luz e fica mais rápida. Um erro (ou demorar demais) termina a partida.
// Estrelas: 5, 8 e 12 rodadas. A 1ª estrela conta como o desafio do lugar no Passaporte de Assaí.
// Interface igual à do Tanabata (start/stop/music/relayout/update/draw/active/info); quem escolhe qual roda é Minigame (js/minigames.js).

const MiniLanternas = (() => {
  const ID = 'lanternas';
  // ← ↑ ↓ →, da esquerda para a direita, cada uma com a sua cor e a sua nota (pentatônica, soa bem em qualquer ordem)
  const BASE = [
    { dir: 'left', on: '#ff5a4d', dim: '#5a2420', glow: '255,90,77', f: 330 },
    { dir: 'up', on: '#4da3ff', dim: '#1c3a63', glow: '77,163,255', f: 392 },
    { dir: 'down', on: '#ffd84d', dim: '#5c4b17', glow: '255,216,77', f: 494 },
    { dir: 'right', on: '#5ee36a', dim: '#1f4d26', glow: '94,227,106', f: 587 },
  ];
  // no toque as lanternas seguem a ordem dos botões da tela (← → ↓ ↑), para o dedo achar fácil
  const TOUCH_ORDER = ['left', 'right', 'down', 'up'];
  let L = BASE;
  const STAR_AT = [5, 8, 12];          // rodadas para 1, 2 e 3 estrelas
  const TIMEOUT = 60 * 6;              // sem apertar nada por 6 s na sua vez: conta como erro
  const io = MiniKit.input();
  let active = false, onExit = null, phase = 'ready';   // ready | show | input | wait | over
  let seq, idx, wait, lit, litT, rounds, pts, best, newBest, earned, overLock, tk, idle, wrongAt, bg;

  function reset() { L = MiniKit.touchOn() ? TOUCH_ORDER.map((d) => BASE.find((b) => b.dir === d)) : BASE; seq = []; idx = 0; wait = 0; lit = -1; litT = 0; rounds = 0; pts = 0; earned = 0; newBest = false; tk = 0; idle = 0; wrongAt = -1; }

  function start(gameId, exitCb) {
    onExit = exitCb; active = true; phase = 'ready';
    best = MiniKit.best(ID);
    bg = Array.from({ length: 40 }, (_, i) => ({ x: Math.floor(hash2(i, 1, 71) * 384), y: Math.floor(hash2(i, 2, 71) * 90), tw: Math.floor(hash2(i, 3, 71) * 60) }));
    reset(); io.reset();
    music();
  }
  function stop() { active = false; }
  const music = () => Audio8.stopMusic();   // silêncio: as notas das lanternas são a música
  function relayout() {}

  function light(i, frames) { lit = i; litT = frames; Audio8.tone(L[i].f, Math.min(0.45, frames / 60 + 0.05)); }
  // velocidade da exibição: mais rápida a cada rodada
  const onFrames = () => Math.max(10, 26 - seq.length);
  const gapFrames = () => Math.max(5, 12 - Math.floor(seq.length / 2));

  function nextRound() {
    seq.push(Math.floor(Math.random() * 4));
    phase = 'show'; idx = 0; wait = 34;
  }
  function finish() {
    phase = 'over'; overLock = 40; lit = -1;
    Audio8.sfx.gameover();
    earned = STAR_AT.filter((n) => rounds >= n).length;
    MiniKit.saveStars(ID, earned);
    newBest = MiniKit.saveBest(ID, pts);
    if (newBest) best = pts;
    score += pts;   // entra na pontuação da sessão (HUD); o evento de pontos tem teto próprio (game.js)
    reportPoints('minigame', ID, pts, { frames: tk, rounds, stars: earned });
  }
  function exit() { Audio8.sfx.select(); if (onExit) onExit(); }

  function update() {
    if (!active) return;
    const hit = io.read();
    if (litT > 0 && --litT === 0) lit = -1;
    if (phase === 'ready') {
      if (hit.up) { reset(); Audio8.sfx.select(); nextRound(); }
      else if (hit.down) exit();
      return;
    }
    if (phase === 'over') {
      if (overLock > 0) overLock--;
      if (hit.down) exit();
      else if (overLock <= 0 && hit.up) { reset(); Audio8.sfx.select(); nextRound(); }
      return;
    }
    tk++;
    if (phase === 'show') {
      if (--wait > 0) return;
      if (idx >= seq.length) { phase = 'input'; idx = 0; idle = 0; return; }
      light(seq[idx], onFrames());
      wait = onFrames() + gapFrames();
      idx++;
      return;
    }
    if (phase === 'wait') { if (--wait <= 0) nextRound(); return; }
    // vez do jogador
    const press = L.findIndex((l) => hit[l.dir]);
    if (press < 0) { if (++idle > TIMEOUT) { wrongAt = seq[idx]; Audio8.sfx.buzz(); finish(); } return; }
    idle = 0;
    if (press !== seq[idx]) { light(press, 14); wrongAt = seq[idx]; Audio8.sfx.buzz(); finish(); return; }
    light(press, 14);
    idx++;
    if (idx >= seq.length) {
      rounds++; pts += seq.length * 10;
      if (STAR_AT.includes(rounds)) Audio8.sfx.achievement(); else Audio8.sfx.coin();
      phase = 'wait'; wait = 40;
    }
  }

  // ---------------- desenho ----------------
  // Lanterna de pedra (tōrō) com a "janela" do fogo colorida; (x, base) é o pé.
  function toro(g, x, base, l, on, f) {
    const s1 = '#9aa0a8', s2 = '#7d838c', s3 = '#5b6068', s4 = '#3e4249';
    if (on) {
      const gr = g.createRadialGradient(x, base - 38, 2, x, base - 38, 40);
      gr.addColorStop(0, `rgba(${l.glow},0.55)`); gr.addColorStop(1, `rgba(${l.glow},0)`);
      g.fillStyle = gr; g.fillRect(x - 40, base - 78, 80, 80);
    }
    wr(g, s4, x - 15, base - 5, 30, 5); wr(g, s3, x - 13, base - 7, 26, 3);                 // base
    wr(g, s2, x - 5, base - 26, 10, 20); wr(g, s1, x - 5, base - 26, 3, 20); wr(g, s4, x + 3, base - 26, 2, 20);   // coluna
    wr(g, s3, x - 12, base - 30, 24, 4); wr(g, s1, x - 12, base - 30, 24, 1);              // plataforma
    wr(g, s3, x - 10, base - 46, 20, 16); wr(g, s4, x - 10, base - 46, 2, 16); wr(g, s4, x + 8, base - 46, 2, 16);   // caixa do fogo
    wr(g, on ? l.on : l.dim, x - 6, base - 43, 12, 10);                                   // janela
    if (on) { wr(g, '#ffffff', x - 3, base - 41, 6, 6); wr(g, l.on, x - 2, base - 40, 4, 4); }
    wr(g, s4, x - 1, base - 43, 2, 10);                                                    // grade da janela
    wr(g, s3, x - 17, base - 50, 34, 4); wr(g, s4, x - 19, base - 49, 3, 2); wr(g, s4, x + 16, base - 49, 3, 2);   // telhado
    wr(g, s2, x - 12, base - 54, 24, 4); wr(g, s1, x - 12, base - 54, 24, 1); wr(g, s2, x - 6, base - 57, 12, 3);
    wr(g, s1, x - 2, base - 62, 4, 5); wr(g, s2, x - 1, base - 64, 2, 2);                 // joia do topo
    if (on) for (let i = 0; i < 3; i++) wr(g, '#ffffff', x - 8 + ((f * 3 + i * 7) % 16), base - 70 - ((f + i * 9) % 12), 1, 1);
  }

  function draw(g) {
    if (!active) return;
    const f = frame, floor = MiniKit.floorY(), base = floor - 18;
    // céu da zona rural à noite, mata escura no fundo e o cascalho claro da frente da igreja
    const sky = ['#070d22', '#0a1330', '#0d1a3d', '#112149', '#152955', '#1a3262'];
    const bh = Math.ceil(base / sky.length);
    sky.forEach((c, i) => wr(g, c, -4, i * bh, 392, bh + 1));
    for (const s of bg) if ((f + s.tw) % 100 > 10) wr(g, '#dfe7ff', s.x, s.y, 1, 1);
    for (let x = -4; x < 388; x += 6) { const h = 14 + Math.round((Math.sin(x * 0.07) + Math.sin(x * 0.023 + 1)) * 6); wr(g, '#0d2418', x, base - 24 - h, 7, h + 24); }
    wr(g, '#3a3a40', -4, base, 392, 216 - base); wr(g, '#5a5a62', -4, base, 392, 1);
    for (let x = 2; x < 384; x += 5) wr(g, (x * 7) % 3 ? '#4a4a52' : '#6a6a72', x, base + 3 + (x % 4) * 3, 1, 1);
    // as quatro lanternas e a seta de cada uma
    const xs = [72, 152, 232, 312];
    L.forEach((l, i) => {
      const on = lit === i || (phase === 'over' && wrongAt === i && (f >> 3) % 2);
      toro(g, xs[i], base, l, on, f);
      MiniKit.arrow(g, l.dir, xs[i], base + 9, on ? l.on : '#cbd5e1');
    });
    // HUD
    MiniKit.txt(g, t('mg_points') + ' ' + pts, 28, 12, '#ffffff');
    MiniKit.txt(g, t('mg_best') + ' ' + best, 28, 19, '#ffd84d');
    if (phase !== 'ready' && phase !== 'over') {
      MiniKit.txt(g, t('mg_lant_round', { n: Math.max(1, seq.length) }), 192, 12, '#ffd84d', 1, true);
      const msg = phase === 'show' ? t('mg_lant_watch') : phase === 'input' ? t('mg_lant_your_turn') : t('mg_lant_good');
      MiniKit.txt(g, msg, 192, 26, phase === 'input' ? '#86efac' : '#ffffff', 2, true);
    }
    if (phase === 'ready') {
      MiniKit.panel(g, t('mg_lant_title'), '#ffd84d', [[t('mg_lant_help1'), '#ffffff', 1], [t('mg_lant_help2'), '#ffffff', 1], [t('mg_lant_help3'), '#c7d6ff', 1]],
        MiniKit.startTxt(false), MiniKit.exitTxt());
    } else if (phase === 'over') {
      const ys = MiniKit.panel(g, t('mg_over'), '#ff6b81', [[t('mg_lant_rounds', { n: rounds }), '#ffffff', 2], ['', '#fff', 1], [newBest ? t('mg_new_best') : t('mg_best') + ' ' + best, '#ffd84d', 1]],
        overLock <= 0 ? MiniKit.startTxt(true) : '', MiniKit.exitTxt());
      MiniKit.drawStars(g, earned, 192, ys[2]);
    }
  }

  return { start, stop, music, relayout, update, draw, get active() { return active; }, info: () => ({ phase, seq: seq ? seq.slice() : [], idx, rounds, pts, best }) };
})();
