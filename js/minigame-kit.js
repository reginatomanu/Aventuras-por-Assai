'use strict';
// Peças comuns dos minigames das cenas (js/minigame-lanternas.js, js/minigame-bonodori.js): entrada "apertou agora" nas
// quatro direções, a linha de baixo livre dos botões de toque, texto em pixel, a tela de instruções/fim e o recorde e as
// estrelas guardados no aparelho. Os minigames rodam no lugar da fase de plataforma (ver Minigame em js/minigames.js).
//
// Controles: setas/WASD no teclado; no toque, os 4 botões da fase: ← (btn-left), → (btn-right), ↓ (btn-down) e o botão de
// pulo como ↑ (btn-jump). Nas telas de instruções e de fim: ↑/pulo começa, ↓ volta para o lugar (igual ao Tanabata).

const MiniKit = (() => {
  const BEST_KEY = 'assai_mini_best';     // o mesmo registro de recordes do Tanabata: { tanabata, lanternas, bonodori }
  const STARS_KEY = 'assai_mini_stars';   // melhores estrelas (0..3) de cada minigame: o selo do card e o carimbo do passaporte

  const held = () => ({
    left: !!(keys.ArrowLeft || keys.KeyA), right: !!(keys.ArrowRight || keys.KeyD),
    up: !!(keys.Space || keys.ArrowUp || keys.KeyW || keys.Enter), down: !!(keys.ArrowDown || keys.KeyS),
  });
  // Borda de subida: só vale o quadro em que a tecla foi apertada. Começa "tudo apertado" para a tecla que abriu o minigame não contar.
  function input() {
    const all = () => ({ left: true, right: true, up: true, down: true });
    let prev = all();
    return {
      reset() { prev = all(); },
      read() { const h = held(), hit = {}; for (const k in h) hit[k] = h[k] && !prev[k]; prev = h; return hit; },
    };
  }

  const touchOn = () => typeof inputCaps !== 'undefined' && inputCaps.virtualControls();
  // Linha (0..216) até onde o jogo pode desenhar sem ficar atrás dos botões de toque. No teclado, quase a tela toda.
  function floorY() {
    if (!touchOn()) return 204;
    const r = canvas.getBoundingClientRect();
    if (!r.height) return 130;
    let top = Infinity;
    for (const id of ['btn-left', 'btn-right', 'btn-down', 'btn-jump']) {
      const b = document.getElementById(id).getBoundingClientRect();
      if (b.height) top = Math.min(top, b.top);
    }
    return top === Infinity ? 130 : Math.max(100, Math.min(204, Math.floor((top - r.top) / r.height * 216) - 4));
  }

  function txt(g, s, x, y, c, sc = 1, center = false) {
    const w = pixelTextWidth(s) * sc;
    g.save(); g.translate(Math.round(center ? x - w / 2 : x), Math.round(y)); g.scale(sc, sc);
    drawPixelText(g, s, 0, 0, c, '#000'); g.restore();
  }
  // Seta em pixel (11x11) apontando para dir: 'up' | 'down' | 'left' | 'right'. o = contorno, c = preenchimento.
  const UP = ['.....o.....', '....oco....', '...occco...', '..occccco..', '.occccccco.', 'occccccccco', 'oooocccoooo', '...occco...', '...occco...', '...occco...', '...ooooo...'];
  function arrow(g, dir, cx, cy, c, o = '#000') {
    for (let r = 0; r < 11; r++) for (let k = 0; k < 11; k++) {
      const ch = UP[r][k];
      if (ch === '.') continue;
      let x = k, y = r;
      if (dir === 'down') y = 10 - r;
      else if (dir === 'left') { x = r; y = k; }
      else if (dir === 'right') { x = 10 - r; y = k; }
      wr(g, ch === 'o' ? o : c, cx - 5 + x, cy - 5 + y, 1, 1);
    }
  }

  function best(id) { const v = (loadJSON(BEST_KEY, {}) || {})[id]; return typeof v === 'number' && isFinite(v) ? v : 0; }
  function saveBest(id, v) {
    const all = loadJSON(BEST_KEY, {}) || {};
    if (v <= (all[id] || 0)) return false;
    all[id] = v; saveJSON(BEST_KEY, all);
    return true;
  }
  function stars(id) { const v = (loadJSON(STARS_KEY, {}) || {})[id]; return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(3, Math.floor(v))) : 0; }
  function saveStars(id, n) {
    const all = loadJSON(STARS_KEY, {}) || {};
    if (n > (all[id] || 0)) { all[id] = n; saveJSON(STARS_KEY, all); }
  }

  // Tela de instruções/fim por cima do jogo, entre duas linhas douradas. lines = [[texto, cor, escala], ...].
  // No toque fica toda acima dos botões. A linha que pisca (blink) guarda o lugar mesmo apagada, para nada pular.
  function panel(g, title, titleColor, lines, blink, foot) {
    const touch = touchOn(), top = touch ? 12 : 40, bottom = touch ? floorY() - 2 : 176;
    g.fillStyle = 'rgba(0,10,30,0.74)'; g.fillRect(0, 0, 384, 216);
    wr(g, '#f5b301', 70, top, 244, 1); wr(g, '#f5b301', 70, bottom, 244, 1);
    const rows = [[title, titleColor, 2], ...lines, [(frame >> 4) % 2 ? blink : '', '#ffd84d', 1], [foot, '#9aa4b2', 1]];
    const step = (bottom - top - 10) / rows.length, ys = rows.map((r, i) => Math.round(top + 6 + i * step));
    rows.forEach(([s, c, sc], i) => { if (s) txt(g, s, 192, ys[i] + (sc > 1 ? 0 : 2), c, sc, true); });
    return ys;   // y de cada linha (para desenhar algo numa linha vazia, como as estrelas)
  }
  // Textos de começar/sair (teclado ou toque) e as estrelas da partida
  const startTxt = (again) => t(touchOn() ? (again ? 'mg_again_touch' : 'mg_start_touch') : (again ? 'mg_again' : 'mg_start'));
  const exitTxt = () => t(touchOn() ? 'mg_exit_touch' : 'mg_exit');
  // 3 estrelas em pixel (a fonte 3x5 não tem ★), centradas em cx; as ganhas douradas, as outras apagadas
  const STAR = ['...X...', '..XXX..', 'XXXXXXX', '.XXXXX.', '..XXX..', '.XX.XX.', '.X...X.'];
  function drawStars(g, n, cx, y) {
    for (let s = 0; s < 3; s++) {
      const x0 = cx - 26 + s * 18;
      for (let r = 0; r < 7; r++) for (let k = 0; k < 7; k++) if (STAR[r][k] === 'X') {
        wr(g, '#000', x0 + k * 2 - 1, y + r * 2 - 1, 4, 4);
      }
      for (let r = 0; r < 7; r++) for (let k = 0; k < 7; k++) if (STAR[r][k] === 'X') wr(g, s < n ? '#ffd84d' : '#3b4a66', x0 + k * 2, y + r * 2, 2, 2);
    }
  }

  return { input, touchOn, floorY, txt, arrow, best, saveBest, stars, saveStars, panel, startTxt, exitTxt, drawStars };
})();
