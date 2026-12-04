'use strict';
// Heróis (Sakura e José): atlas de 8 direções gerados por tools/build_hero_atlas.py
// (assets/hero-sakura.png, assets/hero-jose.png e assets/hero-anims.js -> HERO_ANIMS).
// Animações: idle, look, walk, run, jump, fall, land, hurt, skid, celebrate, wave, talk, interact.
// Direções: S, SE, E, NE, N, NW, W, SW (S = de frente para a tela).
// 1 px do atlas = 1 px do canvas 1536x864 -> o quadro é desenhado em (w/4 x h/4) px do mundo.

const HERO_NAME = { female: 'sakura', male: 'jose' };
const HERO_IMGS = {};
for (const n of ['sakura', 'jose']) {
  const im = new Image();
  im.src = 'assets/hero-' + n + '.png?v=2';
  HERO_IMGS[n] = im;
}

function heroReady(charKey) {
  const n = HERO_NAME[charKey];
  return !!(n && typeof HERO_ANIMS !== 'undefined' && HERO_ANIMS[n] && HERO_IMGS[n].complete && HERO_IMGS[n].naturalWidth);
}

// dx, dy: sinais da direção (dy > 0 = para baixo na tela)
function heroDirOf(dx, dy) {
  const v = dy > 0.01 ? 'S' : dy < -0.01 ? 'N' : '';
  const h = dx > 0.01 ? 'E' : dx < -0.01 ? 'W' : '';
  return (v + h) || 'S';
}

// Desenha um quadro (clip, dir, idx) com os pés (âncora) em (cx, by) do mundo.
function drawHeroFrame(g, charKey, clip, dir, idx, cx, by, scale = 1) {
  const n = HERO_NAME[charKey];
  const A = HERO_ANIMS[n];
  const c = A[clip] || A.idle;
  const list = c[dir] || c.S || c.E;
  if (!list || !list.length) return;
  const f = list[((Math.floor(idx) % list.length) + list.length) % list.length];
  g.save();
  g.imageSmoothingEnabled = false;
  g.translate(Math.round(cx * 4) / 4, Math.round(by * 4) / 4);
  g.drawImage(HERO_IMGS[n], f[0], f[1], f[2], f[3], -f[4] / 4 * scale, -f[5] / 4 * scale, f[2] / 4 * scale, f[3] / 4 * scale);
  g.restore();
}

// Mundo aberto: pl = { dir8, moving, run, dist, idleT, actT }
function drawHeroWorld(g, charKey, pl, frameNo, talking) {
  if (!heroReady(charKey)) return false;
  // dir8 só vale se bater com a direção de 4 sentidos do jogo (ela também muda ao virar para um morador, teleportar etc.)
  const d4 = pl.dir | 0, d8 = pl.dir8;
  const okDir = d8 && (d4 === 0 ? d8.includes('S') : d4 === 3 ? d8.includes('N') : d4 === 1 ? d8 === 'W' : d8 === 'E');
  const dir = okDir ? d8 : ['S', 'W', 'E', 'N'][d4];
  let clip = 'idle', idx = Math.floor(frameNo / 9);
  if (pl.moving) {
    clip = pl.run ? 'run' : 'walk';
    idx = Math.floor((pl.dist || 0) / (pl.run ? 36 : 26) * 8);
  } else if (talking) {
    clip = 'talk'; idx = Math.floor(frameNo / 10);
  } else if (pl.actT > 0) {
    clip = 'interact'; idx = Math.min(5, Math.floor((40 - pl.actT) / 6.7));
  } else {
    const t = (pl.idleT || 0) - 420;        // parado há muito tempo: olha em volta e acena de vez em quando
    if (t > 0) {
      const cyc = t % 560;
      if (cyc < 96) { clip = 'look'; idx = Math.floor(cyc / 12); }
      else if (cyc >= 240 && cyc < 312) { clip = 'wave'; idx = Math.floor((cyc - 240) / 9); }
    }
  }
  softShadow(g, Math.round(pl.x - 8), Math.round(pl.y - 4), 16, 4);
  drawHeroFrame(g, charKey, clip, dir, idx, pl.x, pl.y);
  return true;
}

// Plataforma (lado): p = player do game.js; celebrating = fim de fase
function drawHeroPlatform(g, charKey, p, frameNo, celebrating) {
  if (!heroReady(charKey)) return false;
  let clip = 'idle', idx = Math.floor(frameNo / 9);
  let dir = p.facing < 0 ? 'W' : 'E';
  if (celebrating && p.onGround) {
    clip = 'celebrate'; idx = Math.floor(frameNo / 6);
  } else if (p.inv > 65) {
    clip = 'hurt'; idx = p.inv > 140 ? 0 : p.inv > 105 ? 1 : 2;
  } else if (!p.onGround) {
    if (p.vy < -2.4) { clip = 'jump'; idx = 0; }
    else if (p.vy < 0.3) { clip = 'jump'; idx = 1; }
    else if (p.vy < 2.4) { clip = 'fall'; idx = 0; }
    else { clip = 'fall'; idx = 1; }
  } else if (p.landTimer > 0) {
    clip = 'land'; idx = p.landTimer > 5 ? 0 : p.landTimer > 2 ? 1 : 2;
  } else if (Math.abs(p.vx) > 0.15) {
    if (Math.abs(p.vx) > 0.9 && p.vx * p.facing < 0) { clip = 'skid'; idx = 0; dir = p.vx > 0 ? 'E' : 'W'; }
    else {
      const run = (p.runT || 0) > 16;
      clip = run ? 'run' : 'walk';
      idx = Math.floor((p.hDist || 0) / (run ? 36 : 26) * 8);
    }
  } else {
    const t = (p.idleT || 0) - 360;
    if (t > 0 && t % 600 < 96) { clip = 'look'; idx = Math.floor((t % 600) / 12); }
  }
  drawHeroFrame(g, charKey, clip, dir, idx, p.x + p.w / 2, p.y + p.h + 1);
  return true;
}
