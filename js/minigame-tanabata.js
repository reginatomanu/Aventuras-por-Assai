'use strict';
// Minigame "Pedidos do Tanabata" (Parque Ikeda). Assaí fez a primeira Festa do Tanabata do Brasil, em 1978
// (docs/pesquisa/00-fatos-historicos.md). Pedidos de papel (tanzaku) caem do céu: pegue com a cesta, desvie das
// folhas secas. Sem fim: fica mais rápido com o tempo; combo multiplica os pontos; recorde fica no aparelho.
//
// Integração (game.js / world.js): o minigame roda com state === 'playing' e Minigame.active = true (Minigame, em js/minigames.js, escolhe este pelo id 'tanabata'). game.js chama
// Minigame.update() e Minigame.draw(ctx) no lugar da fase de plataforma; a pausa e os botões de toque (←, →, ↓, pulo)
// são os mesmos da fase. Minigame.start(id, onExit) começa; onExit volta para a cena.
// No toque os botões grandes cobrem o terço de baixo da tela: o chão sobe para logo acima deles (ground), a queda dos itens
// é ajustada para durar o mesmo e os textos das telas de instruções/fim usam um layout compacto, todo acima dos botões
// (apertado se os botões forem "enormes"). game.js chama Minigame.relayout() ao retomar da pausa. No fim da partida,
// reportPoints (game.js) informa os pontos do evento (teto diário de 300; ver docs/pontos.md).

const MiniTanabata = (() => {
  const GROUND_PC = 196;              // linha do chão com teclado (px, tela 384x216)
  const PAPER = ['#e94b5b', '#f5b301', '#3fa34d', '#2f7fe0', '#b05cd6', '#ffffff'];
  const BEST_KEY = 'assai_mini_best';
  let active = false, onExit = null, id = 'tanabata';
  let phase = 'ready';                // ready | play | over
  let ground = GROUND_PC, touch = false, fall = 1, layoutT = 0;   // layout: chão, "tem botões virtuais?", ajuste da velocidade de queda
  let overLock = 0;                   // quadros em que o Pular é ignorado após o fim (dá tempo de ver a pontuação)
  let evGain = 0, evLeft = null;      // pontos do EVENTO ganhos nesta partida e o que falta do teto do dia (reportPoints, game.js)
  let p, items, fx, stars, tk, pts, lives, combo, maxCombo, caught, gold, leaves, hearts, maxMult, best, newBest, spawnT, hurtT, shake, prevJump, prevDown;

  function reset() {
    p = { x: 192, vx: 0, dir: 1, walk: 0, walkT: 0 };
    items = []; fx = [];
    tk = 0; pts = 0; lives = 3; combo = 0; maxCombo = 0; caught = 0; gold = 0; leaves = 0; hearts = 0; maxMult = 1;   // contadores da meta do evento (finish)
    spawnT = 40; hurtT = 0; shake = 0; newBest = false;
  }

  // Topo dos botões virtuais em px do jogo (216 de altura), medido no DOM: o tamanho deles varia com a tela e a configuração.
  function touchTop() {
    const r = canvas.getBoundingClientRect();
    if (!r.height) return null;
    let top = Infinity;
    for (const bid of ['btn-left', 'btn-right', 'btn-down', 'btn-jump']) {
      const br = document.getElementById(bid).getBoundingClientRect();
      if (br.height) top = Math.min(top, br.top);
    }
    return top === Infinity ? null : (top - r.top) / r.height * 216;
  }
  // Sozinho só fora da partida (ready/over): o chão não pode mudar de altura com o jogo rolando. Durante a partida só o relayout() (ao retomar da pausa).
  function refreshLayout() {
    touch = typeof inputCaps !== 'undefined' && inputCaps.virtualControls();
    let g = GROUND_PC;
    if (touch) {
      const top = touchTop();
      g = Math.max(100, Math.min(GROUND_PC, Math.floor((top === null ? 130 : top) - 4)));
    }
    if (g !== ground) { ground = g; if (p) p.x = Math.max(28, Math.min(356, p.x)); }
    fall = (ground + 12) / (GROUND_PC + 12);   // distância menor de queda -> velocidade menor: o tempo de reação é o mesmo
  }
  // Ao retomar da pausa (os botões podem ter mudado de tamanho): refaz o chão e leva os itens que já caíam junto, na mesma proporção
  // da distância e da velocidade de queda, para nenhum ficar "abaixo do chão novo" (e ser contado como perdido) nem ganhar tempo de graça.
  function relayout() {
    if (!active) return;
    const g0 = ground, f0 = fall;
    refreshLayout();
    if (phase !== 'play' || ground === g0) return;
    const k = (ground + 12) / (g0 + 12);
    for (const it of items) { it.y = (it.y + 12) * k - 12; it.vy *= fall / f0; }
  }

  function start(gameId, exitCb) {
    id = gameId || 'tanabata';
    onExit = exitCb;
    active = true;
    phase = 'ready';
    best = (loadJSON(BEST_KEY, {}) || {})[id] || 0;
    stars = Array.from({ length: 46 }, (_, i) => ({ x: Math.floor(hash2(i, 1, 91) * 384), y: Math.floor(hash2(i, 2, 91) * 120), tw: Math.floor(hash2(i, 3, 91) * 60) }));
    reset();
    refreshLayout();
    layoutT = 0;   // o 1º update mede de novo (antes o contador seguia da entrada anterior e o chão ficava até 30 quadros na altura errada)
    evGain = 0; evLeft = null;
    prevJump = true; prevDown = true;  // a tecla que abriu o minigame não começa nem sai dele
    music();
  }
  function stop() { active = false; }
  const music = () => Audio8.playMusic('night');   // a pausa do game.js usa o mesmo tema ao retomar (não o da fase de plataforma)

  // dificuldade sobe com o tempo de jogo (em quadros): queda mais rápida e itens mais frequentes
  const level = () => Math.min(1, tk / (60 * 90));
  function spawn() {
    const lv = level();
    const r = Math.random();
    let kind;
    if (lives < 3 && r < 0.025) kind = 'heart';
    else if (r < 0.08) kind = 'star';
    else if (r < 0.08 + 0.18 + lv * 0.2) kind = 'leaf';
    else kind = 'paper';
    const sp = (0.75 + lv * 1.7 + Math.random() * 0.35) * fall;
    items.push({ kind, x: 30 + Math.random() * 324, y: -12, vy: kind === 'star' ? sp * 1.25 : sp, sw: Math.random() * 6.28, c: PAPER[Math.floor(Math.random() * PAPER.length)] });
    spawnT = Math.max(13, Math.round(46 - lv * 30 + Math.random() * 14));
  }

  function pop(x, y, text, c) { fx.push({ x, y, text, c, life: 45 }); }
  function burst(x, y, c) { for (let i = 0; i < 8; i++) fx.push({ x, y, vx: Math.cos(i * 0.8) * 1.4, vy: Math.sin(i * 0.8) * 1.4 - 0.6, c, life: 22 }); }

  function finish() {
    phase = 'over';
    overLock = 30;
    Audio8.sfx.gameover();
    if (pts > best) {
      best = pts; newBest = true;
      const all = loadJSON(BEST_KEY, {}) || {}; all[id] = best; saveJSON(BEST_KEY, all);
    }
    score += pts;   // os pontos do minigame entram na pontuação da sessão (HUD); os do EVENTO têm teto diário e são outra conta
    // meta para o app validar: pts <= maxMult * (10*caught + 50*stars) (papel vale 10, estrela 50, vezes o multiplicador de cada captura,
    // que nunca passa de maxMult). `lives` é o que sobrou: a partida só acaba com 0 vidas, então vale sempre 0 (mantido por compatibilidade);
    // `leaves` = folhas que acertaram a cesta, `hearts` = corações pegos (leaves <= 3 + hearts).
    const ev = reportPoints('minigame', id, pts, { frames: tk, maxCombo, lives, caught, stars: gold, leaves, hearts, maxMult });
    evGain = ev.gained; evLeft = ev.left;
  }

  function update() {
    if (!active) return;
    const jump = !!(keys.Space || keys.ArrowUp || keys.KeyW || keys.Enter);
    const down = !!(keys.ArrowDown || keys.KeyS);
    const jumpHit = jump && !prevJump, downHit = down && !prevDown;
    prevJump = jump; prevDown = down;
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; if (f.vx !== undefined) { f.x += f.vx; f.y += f.vy; f.vy += 0.08; } else f.y -= 0.4; if (--f.life <= 0) fx.splice(i, 1); }
    if (shake > 0) shake--;
    if (phase !== 'play' && ++layoutT % 30 === 1) refreshLayout();   // acompanha giro/redimensionamento nas telas de texto
    if (phase === 'ready') {
      if (jumpHit) { phase = 'play'; Audio8.sfx.select(); }
      else if (downHit) exit();
      return;
    }
    if (phase === 'over') {
      if (overLock > 0) overLock--;
      if (downHit) exit();   // sair vale desde o 1º quadro (só o Pular espera o overLock, para um toque no meio da queda não reiniciar sem querer)
      else if (overLock <= 0 && jumpHit) { reset(); phase = 'play'; Audio8.sfx.select(); music(); }
      return;
    }
    tk++;
    // movimento com aceleração curta (dá para "dançar" embaixo dos pedidos)
    const left = keys.ArrowLeft || keys.KeyA, right = keys.ArrowRight || keys.KeyD;
    const run = keys.ShiftLeft || keys.ShiftRight;
    const max = run ? 3.4 : 2.6;
    if (left && !right) { p.vx = Math.max(-max, p.vx - 0.45); p.dir = -1; }
    else if (right && !left) { p.vx = Math.min(max, p.vx + 0.45); p.dir = 1; }
    else p.vx *= 0.7;
    p.x = Math.max(28, Math.min(356, p.x + p.vx));
    if (Math.abs(p.vx) > 0.4) { if (++p.walkT > 6) { p.walkT = 0; p.walk++; } } else p.walk = 0;
    if (hurtT > 0) hurtT--;

    if (--spawnT <= 0) spawn();
    const bx = p.x - 11, by = ground - 30;   // boca da cesta (acima da cabeça)
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.y += it.vy;
      it.sw += 0.06;
      if (it.kind === 'paper' || it.kind === 'leaf') it.x += Math.sin(it.sw) * 0.35;
      if (it.y > by - 6 && it.y < by + 8 && it.x > bx - 4 && it.x < bx + 26) {
        items.splice(i, 1);
        if (it.kind === 'leaf') {
          if (hurtT > 0) continue;
          lives--; leaves++; combo = 0; hurtT = 50; shake = 10;
          Audio8.sfx.hurt(); burst(it.x, it.y, '#a0612f');
          if (lives <= 0) { finish(); return; }
        } else if (it.kind === 'heart') {
          lives = Math.min(3, lives + 1); hearts++; Audio8.sfx.achievement(); pop(it.x, it.y, '+1', '#ff6b81');
        } else {
          combo++; maxCombo = Math.max(maxCombo, combo);
          const mult = Math.min(5, 1 + Math.floor(combo / 5));
          if (it.kind === 'star') gold++; else caught++;
          if (mult > maxMult) maxMult = mult;
          const gain = (it.kind === 'star' ? 50 : 10) * mult;
          pts += gain;
          if (it.kind === 'star') Audio8.sfx.lantern(); else Audio8.sfx.coin();
          pop(it.x, it.y - 4, '+' + gain, it.kind === 'star' ? '#ffd84d' : '#ffffff');
          burst(it.x, it.y, it.kind === 'star' ? '#ffd84d' : it.c);
          if (combo > 0 && combo % 5 === 0 && mult <= 5) pop(p.x, by - 14, 'X' + mult, '#ffd84d');
        }
        continue;
      }
      if (it.y > ground + 4) {
        items.splice(i, 1);
        if (it.kind === 'paper' || it.kind === 'star') { if (combo >= 5) pop(it.x, ground - 6, 'COMBO 0', '#9aa4b2'); combo = 0; }
      }
    }
  }

  function exit() {
    Audio8.sfx.select();   // quem desliga (active = false) é o onExit, junto com a volta para a cena
    if (onExit) onExit();
  }

  // ---------------- desenho ----------------
  function txt(g, s, x, y, c, sc = 1, center = false) {
    const w = pixelTextWidth(s) * sc;
    g.save(); g.translate(Math.round(center ? x - w / 2 : x), Math.round(y)); g.scale(sc, sc);
    drawPixelText(g, s, 0, 0, c, '#000'); g.restore();
  }
  // Itens desenhados por mapa de pixels (maiores e com contorno, para ler de longe): cada letra é uma cor da paleta
  // do item; '.' é vazio. (x, y) é o centro.
  function sprite(g, rows, pal, x, y) {
    const h = rows.length, w = rows[0].length, x0 = Math.round(x - w / 2), y0 = Math.round(y - h / 2);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const ch = rows[r][c]; if (ch !== '.') wr(g, pal[ch], x0 + c, y0 + r, 1, 1); }
  }
  // pedido (tanzaku): tira de papel colorida com barbante e linhas de escrita
  const PAPER_ROWS = ['...kk...', '...k....', 'oooooooo', 'occcccco', 'ocwwwwco', 'occcccco', 'ocwwwcco', 'occcccco', 'ocwwwwco', 'occcccco', 'ocwwccco', 'occcccco', 'occcccco', 'oooooooo'];
  function paper(g, x, y, c, sw, dim) {
    const tilt = Math.round(Math.sin(sw) * 1.2);
    if (dim) g.globalAlpha = 0.45;
    sprite(g, PAPER_ROWS, { k: '#e8d7a8', o: '#000', c, w: 'rgba(0,0,0,0.35)' }, x + tilt, y);
    if (dim) g.globalAlpha = 1;
  }
  // estrela dourada de 5 pontas, piscando
  const STAR_ROWS = ['.....o.....', '....oyo....', '....oyo....', 'oooooyooooo', 'oyyyywyyyyo', '.oyyywyyyo.', '..oyyyyyo..', '..oyyoyyo..', '.oyyo.oyyo.', '.oyo...oyo.', '.oo.....oo.'];
  function starIt(g, x, y, f) {
    const blink = (f >> 3) % 2;
    sprite(g, STAR_ROWS, { o: '#7a4a00', y: blink ? '#ffe066' : '#ffd84d', w: '#ffffff' }, x, y);
    if (blink) { wr(g, '#fff6c4', x - 8, y - 6, 1, 1); wr(g, '#fff6c4', x + 7, y + 4, 1, 1); }
  }
  // folha seca: folha de bordo murcha (pontas recortadas, nervura e cabinho), marrom-alaranjada com contorno escuro
  const LEAF_ROWS = [
    '......o......',
    '.....obo.....',
    '.o..obbbo..o.',
    'obo.obdbo.obo',
    '.obbobdbobbo.',
    'oobbbbdbbbboo',
    'obbbddddddbbo',
    '.obbbbdbbbbo.',
    '..obbbdbbbo..',
    '.obboodoobbo.',
    '.oo...s...oo.',
    '......s......',
    '.....s.......',
  ];
  function leaf(g, x, y, sw) {
    // gira devagar de um lado para o outro (espelha), como folha caindo
    const flip = Math.sin(sw * 1.5) < 0;
    const rows = flip ? LEAF_ROWS.map((r) => r.split('').reverse().join('')) : LEAF_ROWS;
    sprite(g, rows, { o: '#3b1f0c', b: '#b5652a', d: '#6e3a14', s: '#5e3a18' }, x, y);
  }
  // coração (+1 vida)
  const HEART_ROWS = ['.ooo.ooo.', 'ohhhohhho', 'ohwhhhhho', 'ohhhhhhho', '.ohhhhho.', '..ohhho..', '...oho...', '....o....'];
  function heart(g, x, y) { sprite(g, HEART_ROWS, { o: '#000', h: '#ff4d6d', w: '#ffc2cf' }, x, y); }
  function bamboo(g, x, f) {
    wr(g, '#2f6b2a', x, 20, 5, ground - 20); wr(g, '#4c9a3c', x + 1, 20, 2, ground - 20);
    for (let y = 40; y < ground; y += 28) wr(g, '#1f4a1c', x - 1, y, 7, 2);
    // galhos com folhas e pedidos pendurados (balançam com o vento)
    for (let k = 0; k < 6; k++) {
      const y = 26 + k * 18, side = k % 2 ? 1 : -1, sway = Math.round(Math.sin(f * 0.03 + k) * 1.5);
      const bx = x + (side > 0 ? 5 : -14);
      wr(g, '#2f6b2a', bx, y, 14, 1);
      wr(g, '#3f8f3a', bx + (side > 0 ? 8 : 0) + sway, y - 2, 6, 2);
      paper(g, bx + 4 + sway, y + 9, PAPER[(k + x) % PAPER.length], f * 0.03 + k, true);   // apagado: decoração, não se pega
    }
  }
  function draw(g) {
    if (!active) return;
    const f = frame;
    g.save();
    if (shake) g.translate(Math.round((Math.random() - 0.5) * 3), 0);
    // céu de noite de festa
    // céu em faixas até o chão (sem buraco: o quadro anterior não pode ficar aparecendo)
    const sky = ['#081028', '#0a1430', '#0c1838', '#0e1d44', '#11224d', '#132757', '#172d62', '#1b3570', '#203b7c', '#25418a'];
    const bandH = Math.ceil(ground / sky.length);
    for (let i = 0; i < sky.length; i++) wr(g, sky[i], -4, i * bandH, 392, bandH + 1);
    for (const s of stars) if ((f + s.tw) % 90 > 8) wr(g, (f + s.tw) % 180 < 90 ? '#ffffff' : '#c7d6ff', s.x, s.y, 1, 1);
    // Via Láctea (Orihime e Hikoboshi) e as duas estrelas
    for (let i = 0; i < 60; i++) wr(g, 'rgba(200,215,255,0.18)', 120 + i * 2.4, 10 + Math.sin(i * 0.2) * 6 + i * 0.4, 3, 2);
    wr(g, '#fff1a8', 108, 22, 2, 2); wr(g, '#bfe3ff', 276, 48, 2, 2);
    // varal de lanternas no alto
    for (let x = -4; x < 388; x += 2) wr(g, '#3b2a1a', x, 30 + Math.round(Math.sin(x / 64 * Math.PI) * 3), 2, 1);
    for (let i = 0; i < 8; i++) {
      const lx = 20 + i * 49, ly = 32 + Math.round(Math.sin(lx / 64 * Math.PI) * 3);
      wr(g, '#7a1f18', lx - 3, ly, 7, 9); wr(g, i % 2 ? '#e94b5b' : '#f5b301', lx - 2, ly + 1, 5, 7); wr(g, '#fff1a8', lx - 1, ly + 3, 3, 3);
    }
    // bambus dos lados
    bamboo(g, 8, f); bamboo(g, 370, f);
    // chão
    wr(g, '#1f5a36', -4, ground, 392, 216 - ground); wr(g, '#2f7a48', -4, ground, 392, 2);
    for (let x = 0; x < 384; x += 7) wr(g, '#3f8f4a', x + (x % 3), ground - 1, 1, 2);
    // chão mais alto (toque): faixas de terra por baixo da grama, para não virar uma placa verde lisa atrás dos botões
    for (let y = ground + 14; ground < GROUND_PC - 20 && y < 216; y += 14) { wr(g, '#1a4d2e', -4, y, 392, 2); for (let x = (y >> 1) % 11; x < 384; x += 23) wr(g, '#2a6b40', x, y + 5, 5, 1); }

    // itens
    for (const it of items) {
      const x = Math.round(it.x), y = Math.round(it.y);
      if (it.kind === 'paper') paper(g, x, y, it.c, it.sw);
      else if (it.kind === 'star') starIt(g, x, y, f);
      else if (it.kind === 'leaf') leaf(g, x, y, it.sw);
      else heart(g, x, y);
    }
    // personagem com a cesta de bambu levantada
    // No toque as telas de texto usam o espaço todo acima dos botões: o personagem ficaria atrás das letras, então só aparece jogando
    if (!(hurtT > 0 && (f >> 2) % 2) && !(touch && phase !== 'play')) {
      const moving = phase === 'play' && Math.abs(p.vx) > 0.4;
      drawWorldChar(g, selectedCharacter, null, p.dir < 0 ? 1 : 2, p.dir, moving, p.walk, Math.round(p.x), ground, f);
      const bx = Math.round(p.x) - 11, by = ground - 30;
      wr(g, '#5e3a18', bx, by, 22, 6); wr(g, '#c9a15a', bx + 1, by + 1, 20, 4);
      for (let i = 2; i < 21; i += 3) wr(g, '#8a6a32', bx + i, by + 1, 1, 4);
      wr(g, '#e2c27a', bx + 1, by + 1, 20, 1);
    }
    // efeitos
    for (const e of fx) {
      g.globalAlpha = Math.min(1, e.life / 20);
      if (e.text) txt(g, e.text, e.x, e.y, e.c, 1, true); else wr(g, e.c, Math.round(e.x), Math.round(e.y), 2, 2);
    }
    g.globalAlpha = 1;
    g.restore();

    // HUD
    // HUD abaixo da moldura dourada (que cobre ~8 px das bordas)
    txt(g, t('mg_points') + ' ' + pts, 28, 12, '#ffffff');
    // no toque o botão de pausa (DOM) ocupa o canto direito: os corações ficam à esquerda dele
    const hx = touch ? 296 : 330;
    for (let i = 0; i < 3; i++) { if (i < lives) heart(g, hx + i * 12, 15); else { wr(g, '#000', hx - 4 + i * 12, 12, 9, 7); wr(g, '#3b3b55', hx - 3 + i * 12, 13, 7, 5); } }
    txt(g, t('mg_best') + ' ' + best, 28, 19, '#ffd84d');
    if (combo >= 5) txt(g, 'COMBO ' + combo + ' X' + Math.min(5, 1 + Math.floor(combo / 5)), 192, 46, '#ffd84d', 1, true);

    if (phase !== 'play') {
      g.fillStyle = 'rgba(0,10,30,0.72)'; g.fillRect(0, 0, 384, 216);
      // Posições dos textos: no PC, as de sempre; no toque, layout compacto todo acima dos botões virtuais.
      // Botões "huge" sobem o chão para ~109 px: ali o layout compacto (até 121 px) passaria por cima do ↓, então há um apertado (até 106).
      // A escolha é pela altura do chão, que já vem da medida real dos botões (refreshLayout).
      const tight = touch && ground < 123;
      const L = touch
        ? (phase === 'ready'
          ? (tight
            ? { r1: 12, r2: 106, title: 15, h1: 31, h2: 38, h3: 45, ic: 62, nm: 73, vl: 80, a: 89, b: 97 }
            : { r1: 16, r2: 121, title: 20, h1: 38, h2: 46, h3: 54, ic: 75, nm: 87, vl: 94, a: 104, b: 113 })
          : (tight
            ? { r1: 12, r2: 106, title: 15, pts: 33, best: 52, comb: 62, ev: 72, a: 83, b: 93 }
            : { r1: 16, r2: 118, title: 22, pts: 42, best: 62, comb: 72, ev: 82, a: 92, b: 102 }))
        : (phase === 'ready'
          ? { r1: 46, r2: 170, title: 56, h1: 84, h2: 94, h3: 104, ic: 124, nm: 135, vl: 142, a: 153, b: 161 }
          : { r1: 46, r2: 170, title: 58, pts: 84, best: 106, comb: 116, ev: 128, a: 146, b: 156 });
      wr(g, '#f5b301', 70, L.r1, 244, 1); wr(g, '#f5b301', 70, L.r2, 244, 1);
      const exitTxt = t(touch ? 'mg_exit_touch' : 'mg_exit');
      if (phase === 'ready') {
        txt(g, t('mg_tana_title'), 192, L.title, '#ffd84d', 2, true);
        txt(g, t('mg_tana_help1'), 192, L.h1, '#ffffff', 1, true);
        txt(g, t('mg_tana_help2'), 192, L.h2, '#ffffff', 1, true);
        txt(g, t('mg_tana_help3'), 192, L.h3, '#c7d6ff', 1, true);
        // legenda: cada item com o nome e o efeito
        const leg = [[96, (x, y) => paper(g, x, y, PAPER[0], 0), 'mg_it_paper', '+10', '#ffffff'], [160, (x, y) => starIt(g, x, y, f), 'mg_it_star', '+50', '#ffd84d'],
          [224, (x, y) => leaf(g, x, y, 0), 'mg_it_leaf', '-1', '#ff6b81'], [288, (x, y) => heart(g, x, y), 'mg_it_heart', '+1', '#ff6b81']];
        for (const [lx, dr, key, val, c] of leg) { dr(lx, L.ic); txt(g, t(key), lx, L.nm, '#ffffff', 1, true); txt(g, val, lx, L.vl, c, 1, true); }
        if ((f >> 4) % 2) txt(g, t(touch ? 'mg_start_touch' : 'mg_start'), 192, L.a, '#ffd84d', 1, true);
        txt(g, exitTxt, 192, L.b, '#9aa4b2', 1, true);
      } else {
        txt(g, t('mg_over'), 192, L.title, '#ff6b81', 2, true);
        txt(g, t('mg_points') + ' ' + pts, 192, L.pts, '#ffffff', 2, true);
        txt(g, (newBest ? t('mg_new_best') : t('mg_best') + ' ' + best), 192, L.best, '#ffd84d', 1, true);
        txt(g, t('mg_max_combo') + ' ' + maxCombo, 192, L.comb, '#c7d6ff', 1, true);
        // pontos do evento (teto diário): quanto esta partida valeu e quanto ainda cabe hoje, numa linha só
        const evTxt = t('mg_ev_gain', { n: evGain }) + '  ' + (evLeft === 0 ? t('mg_ev_full') : evLeft === null ? '' : t('mg_ev_left', { n: evLeft }));
        txt(g, evTxt.trim(), 192, L.ev, '#8fe3a0', 1, true);
        if (overLock <= 0 && (f >> 4) % 2) txt(g, t(touch ? 'mg_again_touch' : 'mg_again'), 192, L.a, '#ffd84d', 1, true);
        txt(g, exitTxt, 192, L.b, '#9aa4b2', 1, true);
      }
    }
  }

  // info: só leitura, para testes (QA) e para quem quiser mostrar o placar fora daqui
  return { start, stop, music, relayout, update, draw, get active() { return active; }, info: () => ({ phase, lives, pts, best, ground, touch, evGain, evLeft, x: p ? p.x : 0, items: (items || []).map((i) => ({ kind: i.kind, x: i.x, y: i.y })) }) };
})();
