'use strict';
// Joystick de toque (próprio): base azul com borda dourada (as cores do jogo) e bola vermelha na haste, em pixel art.
// Arraste a bola com o dedo; o jogo recebe as quatro direções (cima, baixo, esquerda, direita) e as diagonais
// saem de duas direções ao mesmo tempo, como as setas do teclado. Ao soltar, a mola devolve a bola ao centro.
//
//   const joy = createJoystick(elemento, (direcao, ligada) => { ... });   // direcao: 'up' | 'down' | 'left' | 'right'
//   joy.release();       // solta o dedo (a mola devolve a bola ao centro)
//   joy.release(true);   // solta tudo na hora e desliga as direções (ao trocar de tela, por exemplo)
(function () {
  const N = 48;                 // tamanho da arte em pixels (a tela é ampliada sem suavizar)
  const C = N / 2;
  const TRAVEL = 10;            // quanto a bola anda do centro, em pixels de arte
  const LIFT = 5;               // altura da haste: a bola fica "acima" da base
  // limiares para ligar e desligar cada direção (a folga entre eles evita tremer na linha). Mais baixos que antes (0.36/0.26):
  // dedos pequenos ou pouco precisos ligam a direção com um arrasto curto (acessibilidade)
  const ON = 0.3, OFF = 0.2;
  const DIRS = ['up', 'down', 'left', 'right'];

  function createJoystick(root, onSwitch) {
    const canvas = document.createElement('canvas');
    canvas.width = N; canvas.height = N;
    root.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(N, N);
    const px = new Uint32Array(img.data.buffer);
    const hex = (h) => { const n = parseInt(h.slice(1), 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
    const COL = {
      out: hex('#0a1226'), navy: hex('#0d3b7a'), navyL: hex('#1d5fb0'), navyD: hex('#082a5a'), well: hex('#061d40'),
      gold: hex('#f5b301'), goldL: hex('#ffe08a'), goldD: hex('#b07d00'),
      arrow: hex('#7fa6d8'), arrowOn: hex('#ffffff'),
      shaft: hex('#e5e7eb'), shaftD: hex('#9ca3af'), shadow: hex('#041430'),
      r0: hex('#6b0f14'), r1: hex('#a3161e'), r2: hex('#d42a33'), r3: hex('#ee5058'), r4: hex('#ff9ea3'), r5: hex('#ffe3e4'),
    };
    const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c; };
    const disc = (cx, cy, r, fn) => {
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) set(x, y, fn(x + 0.5 - cx, y + 0.5 - cy, r));
      }
    };

    // estado: posição da bola (-1..1), velocidade, alvo, direções ligadas
    let jx = 0, jy = 0, vx = 0, vy = 0, tx = 0, ty = 0, dragging = false, pid = null, raf = 0;
    const on = { up: false, down: false, left: false, right: false };

    function draw() {
      px.fill(0);
      // base: anel escuro, borda dourada, corpo azul com luz no canto e poço escuro no meio
      disc(C, C, 23, () => COL.out);
      disc(C, C, 22, (x, y) => (x * -0.5 + y * -0.7 > 8 ? COL.goldL : (x * 0.5 + y * 0.7 > 9 ? COL.goldD : COL.gold)));
      disc(C, C, 20, (x, y) => (x * -0.5 + y * -0.7 > 9 ? COL.navyL : (x * 0.5 + y * 0.7 > 10 ? COL.navyD : COL.navy)));
      disc(C, C, 14, () => COL.well);
      // setas de direção (acendem quando a direção está ligada)
      const chev = (dir, color) => {
        for (let i = 0; i < 4; i++) for (let j = -i; j <= i; j++) {
          const d = 18 - i;
          if (dir === 'up') set(C + j, C - d, color); else if (dir === 'down') set(C + j, C + d - 1, color);
          else if (dir === 'left') set(C - d, C + j, color); else set(C + d - 1, C + j, color);
        }
      };
      for (const d of DIRS) chev(d, on[d] ? COL.arrowOn : COL.arrow);
      // sombra da bola na base
      const sx = C + jx * TRAVEL, sy = C + jy * TRAVEL;
      disc(sx, sy + 1, 7.5, () => COL.shadow);
      // haste: do centro até a bola, com a bola levantada
      const bx = sx, by = sy - LIFT;
      const steps = 14;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        disc(C + (bx - C) * t, C + (by - C) * t, 2, (x) => (x > 0.4 ? COL.shaftD : COL.shaft));
      }
      // bola vermelha com luz de cima à esquerda
      const R = 8;
      disc(bx, by, R + 1, () => COL.out);
      disc(bx, by, R, (x, y, r) => {
        const nx = x / r, ny = y / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const l = -0.42 * nx - 0.62 * ny + 0.66 * nz + (((Math.round(x) + Math.round(y)) & 1) ? 0.04 : -0.04);
        return l > 0.95 ? COL.r5 : l > 0.82 ? COL.r4 : l > 0.58 ? COL.r3 : l > 0.2 ? COL.r2 : l > -0.12 ? COL.r1 : COL.r0;
      });
      ctx.putImageData(img, 0, 0);
    }

    function update() {
      // direções com histerese
      const state = { up: jy < -(on.up ? OFF : ON), down: jy > (on.down ? OFF : ON), left: jx < -(on.left ? OFF : ON), right: jx > (on.right ? OFF : ON) };
      for (const d of DIRS) if (state[d] !== on[d]) {
        on[d] = state[d];
        if (onSwitch) onSwitch(d, on[d]);
        if (on[d] && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(6); } catch (_) {} }
      }
    }

    function frame() {
      raf = 0;
      if (dragging) { vx = 0; vy = 0; jx += (tx - jx) * 0.6; jy += (ty - jy) * 0.6; }
      else { vx += -jx * 0.2; vy += -jy * 0.2; vx *= 0.76; vy *= 0.76; jx += vx; jy += vy; }
      update();
      draw();
      if (dragging || Math.abs(jx) > 0.01 || Math.abs(jy) > 0.01 || Math.abs(vx) > 0.01 || Math.abs(vy) > 0.01) raf = requestAnimationFrame(frame);
      else { jx = jy = vx = vy = 0; update(); draw(); }
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

    function aim(e) {
      const r = root.getBoundingClientRect();
      const reach = r.width / 2 * 0.55;           // distância do dedo (em px da tela) que leva a bola até a borda
      let x = (e.clientX - (r.left + r.width / 2)) / reach, y = (e.clientY - (r.top + r.height / 2)) / reach;
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      tx = x; ty = y;
    }

    // release(): solta o dedo e a mola devolve a bola ao centro. release(true): zera na hora (troca de tela, blur, controle
    // escondido), sem esperar quadros de animação, e já avisa o jogo que todas as direções desligaram.
    function release(now) {
      dragging = false; pid = null; tx = ty = 0;
      if (now === true) { jx = jy = vx = vy = 0; update(); draw(); }
      else kick();
    }

    root.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      // um toque novo sempre assume o joystick: se o pointerup do anterior se perdeu (elemento escondido, janela sem foco),
      // o pid velho não pode travar o controle para sempre
      pid = e.pointerId; dragging = true;
      try { root.setPointerCapture(e.pointerId); } catch (_) {}
      aim(e); kick();
    });
    root.addEventListener('pointermove', (e) => { if (e.pointerId === pid) { e.preventDefault(); aim(e); } });
    const up = (e) => { if (e.pointerId === pid) release(); };
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    root.addEventListener('lostpointercapture', up);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // sem captura (ou com o elemento escondido) o pointerup pode não chegar ao joystick: a janela também escuta
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', () => release(true));

    draw();
    return { release };
  }

  window.createJoystick = createJoystick;
})();
