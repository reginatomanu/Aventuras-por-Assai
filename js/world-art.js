'use strict';
// Arte do mundo aberto — Aventuras por Assaí
// Vista de cima em 3/4 (estilo RPG 16-bit) na mesma densidade de pixels das fases (384x216).
// Tudo é desenhado em código (pixel a pixel), copiando forma e cores das fotos de referência.

const TILE = 16;
const WT = {
  GRASS: 0, MEADOW: 1, HILL: 2, CLIFF: 3, STAIRS: 4, ROAD: 5, CROSS_H: 6, CROSS_V: 7, SIDEWALK: 8, PLAZA: 9,
  DIRT: 10, PATH: 11, SAND: 12, WATER: 13, RIVER: 14, SOY: 15, COTTON: 16, COFFEE: 17, PLOWED: 18, FOREST: 19,
  GARDEN: 20, COURT: 21, PITCH: 22, HORTA: 23, SUCC: 24,
};
const WT_SOLID = new Set([WT.CLIFF, WT.WATER, WT.RIVER, WT.FOREST]);
const isRoadT = (t) => t === WT.ROAD || t === WT.CROSS_H || t === WT.CROSS_V;
const isWaterT = (t) => t === WT.WATER || t === WT.RIVER;

// Cor média de cada tile (minimapa)
const WT_MINI = {
  0: '#5aab4c', 1: '#6dbb55', 2: '#62b552', 3: '#8a5a34', 4: '#a8a29e', 5: '#565e6b', 6: '#9aa3b0', 7: '#9aa3b0', 8: '#c9c3b8',
  9: '#e2cfa5', 10: '#9c4a2c', 11: '#cbb994', 12: '#e3cf98', 13: '#3b82c4', 14: '#4b8a9a', 15: '#4a9a3a', 16: '#e8e4dc',
  17: '#3a6b2e', 18: '#8f3a1f', 19: '#1f4d2b', 20: '#4f8f3f', 21: '#2f6fb3', 22: '#43a048', 23: '#6a8f3a', 24: '#c9b07a',
};

function hash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function shadeHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}

function wr(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }

// ---- Sombra projetada no chão: oval suave (3 anéis concêntricos que se somam: borda ~0.09, centro ~0.25) em azul-noite
// translúcido, deslocada um pouco para a direita (a luz vem do alto à esquerda). Recebe o retângulo (x, y, w, h) da sombra
// "chapada" antiga, só como pegada no chão: o oval fica centrado nele e é um pouco mais alto para suavizar. Cada tamanho vira
// um sprite pronto (cache) e o quadro faz só um drawImage. Não mexe em colisão nem em tamanho de nada.
const SHADOW_RGB = '20,25,45', SHADOW_RING = 0.09;
const shadowCache = new Map();
function shadowSprite(rx, ry, p) {
  const key = rx + '|' + ry + '|' + p;
  let c = shadowCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = rx * 2 + 1; c.height = ry * 2 + 1;
  const s = c.getContext('2d');
  s.fillStyle = `rgba(${SHADOW_RGB},${SHADOW_RING})`;
  for (const k of [1, 0.76, 0.5]) {
    const a = Math.max(1, Math.round(rx * k)), b = Math.max(1, Math.round(ry * k));
    for (let dy = -b; dy <= b; dy++) {
      const w = Math.floor(a * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(dy) / b, p)), 1 / p) + 0.5);
      s.fillRect(rx - w, ry + dy, w * 2 + 1, 1);
    }
  }
  shadowCache.set(key, c);
  return c;
}
function softShadow(g, x, y, w, h) {
  const rx = Math.max(2, Math.round(w / 2) + 1);
  const ry = Math.max(2, Math.round(h / 2 + 1.5 + w * 0.02));
  const p = w > 60 ? 3 : 2;                                  // prédio: oval "achatado" nas pontas; árvore, poste e gente: oval redondo
  g.drawImage(shadowSprite(rx, ry, p), Math.round(x + w / 2 + w * 0.05) - rx, Math.round(y + h / 2) - ry);
}

// ---- Gramado vivo: manchas suaves de tom (sem virar xadrez) e, raramente, tufos e florzinhas de 3-4 px.
// grassTone(x, y, base) devolve a cor do pixel; grassDeco(g, x, y) desenha o tufo/flor com origem no pixel (só em grama livre).
const GRASS_TONES = { '#66a94e': ['#5e9f48', '#66a94e', '#6fb157'], '#62a54c': ['#5a9a46', '#62a54c', '#6bad55'], '#5fa548': ['#57994a', '#5fa548', '#68ae52'], '#5aab4c': ['#52a046', '#5aab4c', '#63b455'] };
function grassTone(x, y, base) {
  const T = GRASS_TONES[base];
  if (!T) return base;
  const v = Math.sin(x * 0.045 + y * 0.07) + Math.sin(x * 0.021 - y * 0.038 + 1.3) + (hash2(x, y, 17) - 0.5) * 0.5;
  return v > 0.95 ? T[2] : v < -0.95 ? T[0] : T[1];
}
// Mancha de tons e (opcional) decoração numa área de grama inteira, só dentro do pedaço (chunk) em desenho: o decal cobre a
// cena toda e é chamado uma vez por chunk. Pinta em fiadas de mesma cor (poucos fillRect). decoAll liga tufos e flores.
function grassArea(g, x0, y0, x1, y1, base, decoAll) {
  const tr = g.getTransform();
  const qx0 = Math.max(x0, Math.round(-tr.e)), qy0 = Math.max(y0, Math.round(-tr.f));
  const qx1 = Math.min(x1, qx0 + 512), qy1 = Math.min(y1, qy0 + 512);
  for (let y = qy0; y < qy1; y++) {
    let rs = qx0, rc = grassTone(qx0, y, base);
    for (let x = qx0 + 1; x <= qx1; x++) {
      const c = x < qx1 ? grassTone(x, y, base) : null;
      if (c === rc) continue;
      if (rc !== base) wr(g, rc, rs, y, x - rs, 1);
      rs = x; rc = c;
    }
  }
  if (decoAll) for (let y = qy0; y < qy1; y++) for (let x = qx0; x < qx1; x++) grassDeco(g, x, y);
}
const FLOWER_PX = ['#ffffff', '#ffd84d', '#f49ac1', '#c4b5fd', '#ff8a8a'];
function grassDeco(g, x, y) {
  const h = hash2(x, y, 201);
  if (h > 0.9955) {                                          // tufo: base escura e três lâminas claras
    wr(g, '#3f7f35', x, y + 1, 3, 1); wr(g, '#7dbb5f', x + 1, y - 1, 1, 2); wr(g, '#8fcc6e', x, y, 1, 1); wr(g, '#6fb356', x + 2, y, 1, 1);
    return;
  }
  const patch = hash2(x >> 5, y >> 5, 203) > 0.55;           // as flores vêm em manchas, não uma por pixel
  if (hash2(x, y, 202) > (patch ? 0.9972 : 0.9994)) {
    const c = FLOWER_PX[Math.floor(hash2(x, y, 204) * FLOWER_PX.length)];
    wr(g, '#3d7d36', x, y + 2, 1, 1);
    wr(g, c, x, y - 1, 1, 1); wr(g, c, x - 1, y, 1, 1); wr(g, c, x + 1, y, 1, 1); wr(g, c, x, y + 1, 1, 1);
    wr(g, '#ffe27a', x, y, 1, 1);
  }
}

function pxEllipse(g, cx, cy, rx, ry, c) {
  g.fillStyle = c;
  for (let dy = -ry; dy <= ry; dy++) {
    const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    g.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1);
  }
}

// Novas cores de copa para o mundo aberto
TREE_COLS.green = ['#1d4a27', '#2c6a34', '#46913f', '#7cc05c'];
TREE_COLS.mata = ['#163d20', '#22562a', '#357a37', '#5c9e48'];

// ================= Tiles =================
function grassDetail(g, tx, ty, px, py, base, dark, light, flowers = true) {
  if (GRASS_TONES[base]) { for (let q = 0; q < 4; q++) wr(g, grassTone(px + (q & 1) * 8 + 4, py + (q >> 1) * 8 + 4, base), px + (q & 1) * 8, py + (q >> 1) * 8, 8, 8); }   // manchas suaves de tom
  else wr(g, base, px, py, 16, 16);
  if (hash2(tx, ty, 210) > 0.5) {                                    // um tufo por tile em metade deles
    const tx0 = px + 2 + Math.floor(hash2(tx, ty, 211) * 11), ty0 = py + 3 + Math.floor(hash2(tx, ty, 212) * 10);
    wr(g, dark, tx0, ty0 + 1, 3, 1); wr(g, light, tx0 + 1, ty0 - 1, 1, 2); wr(g, light, tx0, ty0, 1, 1);
  }
  for (let i = 0; i < 4; i++) {
    const hx = Math.floor(hash2(tx, ty, i) * 15), hy = Math.floor(hash2(tx, ty, i + 9) * 14);
    wr(g, dark, px + hx, py + hy, 1, 2);
    if (i % 2 === 0) wr(g, light, px + hx + 1, py + hy, 1, 1);
  }
  const f = hash2(tx, ty, 77);
  if (flowers && f > 0.9) {
    const fx = 2 + Math.floor(hash2(tx, ty, 78) * 11), fy = 2 + Math.floor(hash2(tx, ty, 79) * 11);
    const col = ['#ffffff', '#ffd84d', '#f9a8d4', '#c4b5fd'][Math.floor(f * 1000) % 4];
    wr(g, col, px + fx, py + fy, 1, 1); wr(g, col, px + fx - 1, py + fy + 1, 1, 1); wr(g, col, px + fx + 1, py + fy + 1, 1, 1);
    wr(g, '#ffe27a', px + fx, py + fy + 1, 1, 1);
  }
}

// Diagonais sem escadinha: na quina interna de um degrau (vizinho "de dentro" em dois lados ortogonais E na diagonal entre eles),
// o tile de fora recebe meio tile em triângulo com a borda na diagonal. Vale para asfalto entrando na calçada/grama e para calçada
// entrando na grama. Quina de cruzamento NÃO é degrau: ali as duas ruas seguem retas (R(-sx,+sy) e R(+sx,-sy)) e nada é preenchido.
const ROAD_FILL_SKIP = new Set([WT.WATER, WT.RIVER, WT.CLIFF, WT.STAIRS, WT.PLAZA]);
const WALK_FILL_ON = new Set([WT.GRASS, WT.MEADOW]);
function chamfer(g, px, py, sx, sy, fill, edge) {
  for (let i = 0; i < 15; i++) {
    const row = sy < 0 ? i : 15 - i, n = 15 - i;
    wr(g, fill, sx < 0 ? px : px + 16 - n, py + row, n, 1);
    wr(g, edge, sx < 0 ? px + n : px + 15 - n, py + row, 1, 1);
  }
}
function stepCorners(get, tx, ty, inside) {
  const I = (x, y) => inside(get(x, y)), out = [];
  for (const [sy, sx] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    if (!(I(tx, ty + sy) && I(tx + sx, ty) && I(tx + sx, ty + sy))) continue;
    if (I(tx, ty - sy) || I(tx - sx, ty)) continue;                 // beco de 1 tile entre duas faixas
    if (I(tx - sx, ty + sy) && I(tx + sx, ty - sy)) continue;       // cruzamento: as duas ruas seguem retas
    out.push([sx, sy]);
  }
  return out;
}
function drawWorldTile(g, get, tx, ty, px, py) {
  drawWorldTileBase(g, get, tx, ty, px, py);
  const t = get(tx, ty);
  if (isRoadT(t) || ROAD_FILL_SKIP.has(t)) return;
  for (const [sx, sy] of stepCorners(get, tx, ty, isRoadT)) chamfer(g, px, py, sx, sy, '#585f6b', t === WT.SIDEWALK ? '#d6d3cd' : '#4b515b');
  if (WALK_FILL_ON.has(t)) {
    for (const [sx, sy] of stepCorners(get, tx, ty, (n) => n === WT.SIDEWALK || isRoadT(n))) chamfer(g, px, py, sx, sy, '#cfc8bb', '#bbb3a5');
  }
}

function drawWorldTileBase(g, get, tx, ty, px, py) {
  const t = get(tx, ty);
  const up = get(tx, ty - 1), dn = get(tx, ty + 1), lf = get(tx - 1, ty), rt = get(tx + 1, ty);
  const h = hash2(tx, ty);
  switch (t) {
    case WT.GRASS: grassDetail(g, tx, ty, px, py, '#5aab4c', '#468f3c', '#7cc463'); break;
    case WT.MEADOW: grassDetail(g, tx, ty, px, py, (Math.floor(tx / 2) % 2) ? '#6dbb55' : '#68b550', '#55a043', '#8fd06c'); break;
    case WT.HILL: grassDetail(g, tx, ty, px, py, '#63b653', '#4c9a40', '#86cf68'); break;
    case WT.CLIFF: {
      wr(g, '#7a4a2a', px, py, 16, 16);
      for (let r = 0; r < 4; r++) {
        const off = (r + tx) % 2 ? 0 : 5;
        wr(g, '#8f5a34', px + off, py + r * 4, 9, 2);
        wr(g, '#a8744a', px + off + 1, py + r * 4, 4, 1);
        wr(g, '#5e3820', px, py + r * 4 + 3, 16, 1);
      }
      if (up !== WT.CLIFF) { wr(g, '#3f8a3a', px, py, 16, 3); wr(g, '#63b653', px, py, 16, 2); wr(g, '#2f6b2e', px, py + 3, 16, 1); }
      if (dn !== WT.CLIFF && !WT_SOLID.has(dn)) { wr(g, '#4a2c18', px, py + 14, 16, 2); }
      break;
    }
    case WT.STAIRS: {
      wr(g, '#8b8580', px, py, 16, 16);
      for (let s = 0; s < 4; s++) { wr(g, '#c7c2bc', px, py + s * 4, 16, 2); wr(g, '#a8a29e', px, py + s * 4 + 2, 16, 1); wr(g, '#6b655f', px, py + s * 4 + 3, 16, 1); }
      if (lf !== WT.STAIRS) wr(g, '#57534e', px, py, 2, 16);
      if (rt !== WT.STAIRS) wr(g, '#57534e', px + 14, py, 2, 16);
      break;
    }
    case WT.ROAD: case WT.CROSS_H: case WT.CROSS_V: {
      wr(g, '#585f6b', px, py, 16, 16);
      for (let i = 0; i < 5; i++) {
        wr(g, i % 2 ? '#4e5560' : '#656c78', px + Math.floor(hash2(tx, ty, i + 3) * 15), py + Math.floor(hash2(tx, ty, i + 13) * 15), 1, 1);
      }
      const roadUp = isRoadT(up), roadDn = isRoadT(dn), roadLf = isRoadT(lf), roadRt = isRoadT(rt);
      // meio-fio branco só junto à calçada (cidade); na estrada de terra/grama a borda é só um tom mais escuro
      const curb = (n) => (n === WT.SIDEWALK || n === WT.PLAZA ? '#d6d3cd' : '#4b515b');
      if (!roadUp) { wr(g, curb(up), px, py, 16, 1); wr(g, '#3f454e', px, py + 1, 16, 1); }
      if (!roadDn) { wr(g, '#3f454e', px, py + 14, 16, 1); wr(g, curb(dn), px, py + 15, 16, 1); }
      if (!roadLf) { wr(g, curb(lf), px, py, 1, 16); wr(g, '#3f454e', px + 1, py, 1, 16); }
      if (!roadRt) { wr(g, '#3f454e', px + 14, py, 1, 16); wr(g, curb(rt), px + 15, py, 1, 16); }
      if (t === WT.ROAD) {
        // faixa central só onde a rua é reta e tem exatamente 2 tiles de largura (nunca em diagonal ou cruzamento)
        const R = (x, y) => isRoadT(get(x, y));
        const hMid = (x) => R(x, ty) && R(x, ty - 1) && !R(x, ty - 2) && !R(x, ty + 1);
        const vMid = (y) => R(tx, y) && R(tx - 1, y) && !R(tx - 2, y) && !R(tx + 1, y);
        if (tx % 2 === 0 && hMid(tx - 1) && hMid(tx) && hMid(tx + 1)) wr(g, '#f1f5f9', px + 4, py, 8, 1);
        if (ty % 2 === 0 && vMid(ty - 1) && vMid(ty) && vMid(ty + 1)) wr(g, '#f1f5f9', px, py + 4, 1, 8);
      } else if (t === WT.CROSS_H) {
        for (let i = 0; i < 4; i++) wr(g, '#eef2f6', px + 1 + i * 4, py + 1, 2, 14);
      } else {
        for (let i = 0; i < 4; i++) wr(g, '#eef2f6', px + 1, py + 1 + i * 4, 14, 2);
      }
      break;
    }
    case WT.SIDEWALK: {
      // blocos de calçada: cada um com um tom levemente diferente. Um bloco atravessa a divisa do tile (a junta vertical
      // muda de lugar a cada fileira), então a metade da esquerda usa o tom da metade da direita do tile vizinho
      const SW = ['#cfc8bb', '#d4cdc0', '#c8c1b4', '#d2cabc', '#cbc6bc'];
      const tone = (cx, row) => SW[Math.floor(hash2(cx, ty, 60 + row) * SW.length)];
      const jt = (ty % 2) ? 3 : 11, jb = (ty % 2) ? 11 : 3;
      wr(g, tone(tx - 1, 0), px, py, jt, 7); wr(g, tone(tx, 0), px + jt + 1, py, 15 - jt, 7);
      wr(g, tone(tx - 1, 1), px, py + 8, jb, 7); wr(g, tone(tx, 1), px + jb + 1, py + 8, 15 - jb, 7);
      wr(g, '#bbb3a5', px, py + 7, 16, 1); wr(g, '#bbb3a5', px, py + 15, 16, 1);
      wr(g, '#bbb3a5', px + jt, py, 1, 7); wr(g, '#bbb3a5', px + jb, py + 8, 1, 7);
      wr(g, '#ded8cd', px, py, 16, 1);
      for (let i = 0; i < 3; i++) {                                    // pintinhas de desgaste
        const sx = Math.floor(hash2(tx, ty, 70 + i) * 15), sy = 1 + Math.floor(hash2(tx, ty, 74 + i) * 13);
        if (sy !== 7 && sx !== jt && sx !== jb) wr(g, i % 2 ? '#c2baac' : '#dcd5c8', px + sx, py + sy, 1, 1);
      }
      // grama que invade a borda (bordas orgânicas onde a calçada encontra o gramado)
      const spill = (n, vx, vy) => {
        if (n !== WT.GRASS) return;
        for (let i = 0; i < 16; i++) {
          const hh = hash2(tx * 16 + i, ty * 16 + i, 85 + (vx + 1) * 3 + (vy + 1));
          if (hh > 0.72) wr(g, hh > 0.9 ? '#74b45a' : '#5aab4c', vx ? (vx > 0 ? px + 15 : px) : px + i, vy ? (vy > 0 ? py + 15 : py) : py + i, 1, 1);
        }
      };
      spill(up, 0, -1); spill(dn, 0, 1); spill(lf, -1, 0); spill(rt, 1, 0);
      break;
    }
    case WT.PLAZA: {
      wr(g, '#e4d2aa', px, py, 16, 16);
      wr(g, '#d1bd92', px, py + 7, 16, 1); wr(g, '#d1bd92', px + 7, py, 1, 16); wr(g, '#d1bd92', px, py + 15, 16, 1); wr(g, '#d1bd92', px + 15, py, 1, 16);
      if (h > 0.6) wr(g, '#efe2c3', px + 2 + Math.floor(h * 10), py + 3, 2, 1);
      if ((tx + ty) % 4 === 0) { wr(g, '#c8a97a', px + 3, py + 3, 2, 2); wr(g, '#c8a97a', px + 11, py + 11, 2, 2); }
      break;
    }
    case WT.DIRT: {
      wr(g, '#9c4a2c', px, py, 16, 16);
      for (let i = 0; i < 6; i++) wr(g, i % 2 ? '#b5603a' : '#7e3820', px + Math.floor(hash2(tx, ty, i) * 15), py + Math.floor(hash2(tx, ty, i + 7) * 15), i % 3 ? 1 : 2, 1);
      if (up === WT.GRASS || up === WT.MEADOW) wr(g, '#4f9a42', px, py, 16, 1);
      if (dn === WT.GRASS || dn === WT.MEADOW) wr(g, '#7e3820', px, py + 15, 16, 1);
      break;
    }
    case WT.PATH: {
      wr(g, '#cbb994', px, py, 16, 16);
      for (let i = 0; i < 6; i++) wr(g, i % 2 ? '#b29f78' : '#e0d2ae', px + Math.floor(hash2(tx, ty, i) * 15), py + Math.floor(hash2(tx, ty, i + 5) * 15), 2, 1);
      break;
    }
    case WT.SAND: {
      wr(g, '#e3cf98', px, py, 16, 16);
      for (let i = 0; i < 4; i++) wr(g, i % 2 ? '#cdb77d' : '#f2e3b6', px + Math.floor(hash2(tx, ty, i) * 15), py + Math.floor(hash2(tx, ty, i + 5) * 15), 1, 1);
      break;
    }
    case WT.WATER: case WT.RIVER: {
      // Água sem "quadradinhos": a cor vai escurecendo aos poucos com a distância da margem (calculada por
      // pixel, com ruído, e não por tile), a espuma acompanha a margem de forma irregular e as ondinhas
      // ficam em lugares sorteados em vez de se repetirem em todo tile.
      const river = t === WT.RIVER;
      const pal = river ? ['#70aebb', '#61a2b0', '#5496a6', '#498b9c', '#3f8093'] : ['#6aaee2', '#5aa2da', '#4d97d1', '#418cc8', '#3880be'];
      const foam = river ? '#b9dde3' : '#c4e6f6', foam2 = river ? '#97c9d3' : '#9fd3ef';
      const shore = [];   // tiles de terra num raio de 3: [deslocamento x, deslocamento y]
      for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) if ((ox || oy) && !isWaterT(get(tx + ox, ty + oy))) shore.push([ox, oy]);
      for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
        const mx = cx * 2 + 1, my = cy * 2 + 1;
        let d = 99;
        for (const [ox, oy] of shore) {
          const dx = Math.max(ox * 16 - mx, 0, mx - (ox * 16 + 16)), dy = Math.max(oy * 16 - my, 0, my - (oy * 16 + 16));
          const dd = Math.sqrt(dx * dx + dy * dy);
          if (dd < d) d = dd;
        }
        const nz = hash2(tx * 8 + cx, ty * 8 + cy, 31);
        if (d + nz * 3 < 2.5) { wr(g, nz > 0.5 ? foam : foam2, px + cx * 2, py + cy * 2, 2, 2); continue; }
        const lvl = Math.max(0, Math.min(4, Math.floor((d + (nz - 0.5) * 12) / 11)));
        wr(g, pal[lvl], px + cx * 2, py + cy * 2, 2, 2);
      }
      // ondinhas claras em posições sorteadas
      for (let i = 0; i < 3; i++) {
        if (hash2(tx, ty, 40 + i) < 0.5) continue;
        const rx = 2 + Math.floor(hash2(tx, ty, 50 + i) * 10), ry = 2 + Math.floor(hash2(tx, ty, 60 + i) * 11);
        wr(g, river ? '#8cc3cf' : '#a3d2f2', px + rx, py + ry, 3 + (i % 2), 1);
        wr(g, river ? '#4b8a9a' : '#3b82c4', px + rx + 1, py + ry + 1, 2, 1);
      }
      break;
    }
    case WT.SOY: {
      wr(g, '#7a3a22', px, py, 16, 16);
      for (let r = 0; r < 4; r++) {
        wr(g, '#3f8f33', px, py + r * 4, 16, 3);
        for (let k = 0; k < 4; k++) {
          const lx = (k * 4 + r * 2 + tx * 3) % 16;
          wr(g, '#6cc04f', px + lx, py + r * 4, 2, 1);
          wr(g, '#2f7428', px + ((lx + 2) % 16), py + r * 4 + 2, 1, 1);
        }
      }
      break;
    }
    case WT.COTTON: {
      // Algodão: duas fileiras de pés por tile, contínuas de um tile para o outro, sobre sulcos de terra.
      // Os capulhos são poucos e suaves; a densidade muda devagar pelo campo (manchas de ~8 tiles).
      const dens = 0.3 + hash2(tx >> 3, ty >> 3, 91) * 0.3;
      const shade = hash2(tx >> 2, ty >> 2, 92) > 0.5;
      const leaf = shade ? '#5a7233' : '#55702f', leafHi = shade ? '#73903f' : '#6e8b3b', leafLo = '#3f5424';
      wr(g, '#7d4a2e', px, py, 16, 16);
      for (let r = 0; r < 2; r++) {
        const y0 = py + r * 8;
        wr(g, '#8e5838', px, y0 + 6, 16, 1);   // borda clara do sulco
        wr(g, '#683b22', px, y0 + 7, 16, 1);   // fundo do sulco
        for (let k = 0; k < 4; k++) {
          const x = px + k * 4, hh = hash2(tx * 4 + k, ty * 2 + r, 93);
          const top = hh > 0.7 ? 0 : 1;        // pés de alturas um pouco diferentes
          wr(g, leaf, x, y0 + top, 4, 5 - top);
          wr(g, leafHi, x + 1, y0 + top, 2, 1);
          wr(g, leafLo, x, y0 + 5, 4, 1);
          if (hh < 0.12) wr(g, leafLo, x + 3, y0 + 2, 1, 2);
          // capulho de algodão
          const hb = hash2(tx * 4 + k, ty * 2 + r, 94);
          if (hb < dens) {
            const bx = x + (hb * 7 | 0) % 3, by = y0 + top + ((hb * 13 | 0) % 2);
            wr(g, '#f3f1e8', bx, by, 2, 2);
            wr(g, '#cdc8b8', bx + 1, by + 1, 1, 1);
          } else if (hb < dens + 0.15) {
            wr(g, '#e6e3d6', x + 1 + ((hb * 11 | 0) % 2), y0 + top + 1, 1, 1);
          }
        }
      }
      break;
    }
    case WT.COFFEE: {
      // Café: renques verticais (copa contínua ao longo da coluna) separados por entrelinha de terra.
      // Os pés têm ~8 px de altura, com a borda da copa irregular e frutinhos vermelhos/amarelos raros.
      const tint = hash2(tx >> 1, ty >> 2, 95) > 0.5;
      const c0 = tint ? '#2c5a2a' : '#2f5e2b', c1 = tint ? '#3d7536' : '#417a38', c2 = '#5b9446', cs = '#214620';
      wr(g, '#8a4528', px, py, 16, 16);
      wr(g, '#96502f', px, py, 1, 16); wr(g, '#96502f', px + 15, py, 1, 16);   // entrelinha mais batida
      for (let i = 0; i < 2; i++) wr(g, '#74361e', px + (hash2(tx, ty, 96 + i) > 0.5 ? 0 : 15), py + Math.floor(hash2(tx, ty, 99 + i) * 15), 1, 1);
      for (let y = 0; y < 16; y++) {
        const plantY = y % 8;                 // dois pés por tile, copa arredondada
        const pinch = plantY === 0 ? 2 : (plantY === 1 || plantY === 7 ? 1 : 0);
        const seg = y >> 2;                   // irregularidade só a cada 4 px, para a borda não serrilhar
        const jl = hash2(tx, ty * 4 + seg, 97) < 0.3 ? 1 : 0, jr = hash2(tx, ty * 4 + seg, 98) < 0.3 ? 1 : 0;
        const l = 2 + pinch + jl, rr = 14 - pinch - jr;
        wr(g, c0, px + l, py + y, rr - l, 1);
        wr(g, c1, px + l, py + y, 3, 1);       // lado iluminado
        wr(g, cs, px + rr - 1, py + y, 1, 1);  // lado na sombra
      }
      for (let i = 0; i < 4; i++) {
        const lx = 4 + Math.floor(hash2(tx, ty, 110 + i) * 6), ly = 1 + Math.floor(hash2(tx, ty, 120 + i) * 14);
        wr(g, c2, px + lx, py + ly, 2, 1);
      }
      for (let i = 0; i < 2; i++) {
        const hc = hash2(tx, ty, 130 + i);
        if (hc < 0.55) continue;
        wr(g, hc > 0.85 ? '#e0b12a' : '#c9352b', px + 5 + Math.floor(hash2(tx, ty, 140 + i) * 6), py + 2 + Math.floor(hash2(tx, ty, 150 + i) * 12), 1, 1);
      }
      break;
    }
    case WT.PLOWED: {
      wr(g, '#8f3a1f', px, py, 16, 16);
      for (let r = 0; r < 16; r += 3) { wr(g, '#70301a', px, py + r, 16, 1); wr(g, '#a64b29', px, py + r + 1, 16, 1); }
      break;
    }
    case WT.FOREST: {
      wr(g, '#173f22', px, py, 16, 16);
      break;
    }
    case WT.GARDEN: {
      if (typeof drawGardenTile === 'function') { drawGardenTile(g, get, tx, ty, px, py); break; }   // canteiro novo (world-art-praca.js)
      wr(g, '#4f8f3f', px, py, 16, 16);
      for (let i = 0; i < 3; i++) {
        const gx = Math.floor(hash2(tx, ty, i) * 12) + 2, gy = Math.floor(hash2(tx, ty, i + 4) * 12) + 2;
        pxCircle(g, px + gx, py + gy, 2, '#3c7a32'); wr(g, '#6aa850', px + gx - 1, py + gy - 2, 1, 1);
      }
      if (h > 0.8) { wr(g, '#a8a29e', px + 6, py + 9, 3, 2); wr(g, '#d6d3d1', px + 6, py + 9, 2, 1); }
      break;
    }
    case WT.COURT: wr(g, '#2f6fb3', px, py, 16, 16); wr(g, '#3a7cc0', px + (h * 12) | 0, py + 6, 3, 1); break;
    case WT.PITCH: wr(g, (Math.floor(tx / 1) % 2) ? '#3f9a44' : '#48a74d', px, py, 16, 16); break;
    case WT.HORTA: {
      wr(g, '#7a3a22', px, py, 16, 16);
      for (let r = 0; r < 16; r += 4) {
        wr(g, '#5e2c18', px, py + r + 3, 16, 1);
        for (let k = 1; k < 16; k += 5) { pxCircle(g, px + k + 1, py + r + 1, 1, '#4caf50'); wr(g, '#9be07a', px + k, py + r, 1, 1); }
      }
      break;
    }
    case WT.SUCC: {
      wr(g, '#d8c08a', px, py, 16, 16);
      for (let i = 0; i < 3; i++) {
        const sx = 3 + Math.floor(hash2(tx, ty, i) * 10), sy = 3 + Math.floor(hash2(tx, ty, i + 3) * 10);
        const col = ['#4aa37a', '#7fbf7f', '#3f8f6f', '#a3c46a'][i];
        pxCircle(g, px + sx, py + sy, 2, col); wr(g, '#d4f0c8', px + sx, py + sy - 1, 1, 1);
      }
      break;
    }
    default: wr(g, '#ff00ff', px, py, 16, 16);
  }
}

// Copa da mata: segunda passada (transborda um pouco para os tiles vizinhos)
function drawForestCanopy(g, get, tx, ty, px, py) {
  const dn = get(tx, ty + 1);
  for (let i = 0; i < 2; i++) {
    const bx = px + 3 + Math.floor(hash2(tx, ty, 40 + i) * 10);
    const by = py + 3 + Math.floor(hash2(tx, ty, 50 + i) * 8);
    pxCircle(g, bx, by + 1, 7, '#1b4626');
    pxCircle(g, bx, by, 6, i ? '#2a6234' : '#275c30');
    pxCircle(g, bx - 2, by - 2, 3, '#3d7c3f');
    wr(g, '#5f9e4e', bx - 3, by - 4, 2, 1);
  }
  if (dn !== WT.FOREST) {
    for (const k of [4, 11]) { wr(g, '#3d2314', px + k, py + 11, 2, 5); wr(g, '#5e3720', px + k, py + 11, 1, 5); }
    wr(g, 'rgba(10,25,10,0.35)', px, py + 15, 16, 1);
  }
}

// ================= Decalques (pintados no chão, dentro dos blocos) =================
const DECAL_DRAW = {
  court(g, d) { // quadra poliesportiva
    const { x, y, w, h } = d;
    g.fillStyle = '#f8fafc';
    g.fillRect(x + 3, y + 3, w - 6, 1); g.fillRect(x + 3, y + h - 4, w - 6, 1); g.fillRect(x + 3, y + 3, 1, h - 6); g.fillRect(x + w - 4, y + 3, 1, h - 6);
    g.fillRect(x + Math.floor(w / 2), y + 3, 1, h - 6);
    pxCircle(g, x + Math.floor(w / 2), y + Math.floor(h / 2), 6, '#f8fafc'); pxCircle(g, x + Math.floor(w / 2), y + Math.floor(h / 2), 5, '#2f6fb3');
    g.fillStyle = '#f8fafc'; g.fillRect(x + Math.floor(w / 2), y + Math.floor(h / 2) - 5, 1, 11);
    g.fillStyle = '#f59e0b'; g.fillRect(x + 4, y + Math.floor(h / 2) - 6, 10, 12); g.fillRect(x + w - 14, y + Math.floor(h / 2) - 6, 10, 12);
  },
  pitch(g, d) { // campo de futebol
    const { x, y, w, h } = d;
    g.fillStyle = '#f1f5f9';
    g.fillRect(x + 3, y + 3, w - 6, 1); g.fillRect(x + 3, y + h - 4, w - 6, 1); g.fillRect(x + 3, y + 3, 1, h - 6); g.fillRect(x + w - 4, y + 3, 1, h - 6);
    g.fillRect(x + Math.floor(w / 2), y + 3, 1, h - 6);
    const cy = y + Math.floor(h / 2);
    pxCircle(g, x + Math.floor(w / 2), cy, 9, '#f1f5f9'); pxCircle(g, x + Math.floor(w / 2), cy, 8, '#45a24a');
    g.fillStyle = '#f1f5f9'; g.fillRect(x + Math.floor(w / 2), cy - 8, 1, 17);
    g.fillRect(x + 3, cy - 14, 14, 1); g.fillRect(x + 3, cy + 14, 14, 1); g.fillRect(x + 16, cy - 14, 1, 29);
    g.fillRect(x + w - 17, cy - 14, 14, 1); g.fillRect(x + w - 17, cy + 14, 14, 1); g.fillRect(x + w - 17, cy - 14, 1, 29);
  },
  swoosh(g, d) { // "S" gigante vermelho com contorno branco pintado no pátio do CEEP (foto de drone)
    const { x, y, w, h } = d;
    const cx = Math.round(x + w / 2), cy = Math.round(y + h / 2);
    const r = Math.floor(Math.min(w / 2, h / 2) * 0.5);       // raio de cada "barriga" do S
    const arc = (ox, oy, a0, a1, rad, col) => {
      for (let i = 0; i <= 64; i++) {
        const a = a0 + (a1 - a0) * (i / 64);
        pxCircle(g, Math.round(cx + ox + Math.cos(a) * r), Math.round(cy + oy + Math.sin(a) * r), rad, col);
      }
    };
    // barriga de cima (abre para a direita) e de baixo (abre para a esquerda)
    arc(0, -r, Math.PI * 0.25, Math.PI * 1.5, 6, '#ffffff');
    arc(0, r, -Math.PI * 0.5, Math.PI * 0.75, 6, '#ffffff');
    arc(0, -r, Math.PI * 0.25, Math.PI * 1.5, 4, '#d0202f');
    arc(0, r, -Math.PI * 0.5, Math.PI * 0.75, 4, '#d0202f');
  },
  parking(g, d) {
    g.fillStyle = '#f1f5f9';
    for (let i = 0; i <= d.w; i += 20) g.fillRect(d.x + i, d.y, 1, d.h);
  },
  alambrado(g, d) { // tela de arame em volta das quadras (postes cinza + malha)
    const { x, y, w, h } = d;
    g.fillStyle = 'rgba(203,213,225,0.55)';
    for (let i = 0; i < w; i += 3) { g.fillRect(x + i, y, 1, 2); g.fillRect(x + i, y + h - 2, 1, 2); }
    for (let i = 0; i < h; i += 3) { g.fillRect(x, y + i, 2, 1); g.fillRect(x + w - 2, y + i, 2, 1); }
    g.fillStyle = '#64748b';
    for (let i = 0; i <= w; i += 24) { g.fillRect(x + Math.min(i, w - 2), y - 1, 2, 3); g.fillRect(x + Math.min(i, w - 2), y + h - 2, 2, 3); }
  },
  halfcourt(g, d) { // meia quadra de basquete (piso verde e vermelho, como na foto 31)
    const { x, y, w, h } = d;
    g.fillStyle = '#2f8a5b'; g.fillRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle = '#b4433a'; g.fillRect(x + 2, y + Math.floor(h / 2) - 6, w - 18, 12);
    g.fillStyle = '#f8fafc';
    g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + h - 2, w - 2, 1); g.fillRect(x + 1, y + 1, 1, h - 2); g.fillRect(x + w - 2, y + 1, 1, h - 2);
    g.fillRect(x + w - 20, y + Math.floor(h / 2) - 7, 1, 14);
    pxCircle(g, x + w - 20, y + Math.floor(h / 2), 7, '#f8fafc'); pxCircle(g, x + w - 20, y + Math.floor(h / 2), 6, '#2f8a5b');
    g.fillStyle = '#b4433a'; g.fillRect(x + 2, y + Math.floor(h / 2) - 6, w - 22, 12);
    g.fillStyle = '#1d4ed8'; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1);
  },
  malhablue(g, d) { // campo de malha com mureta azul (foto 31)
    const { x, y, w, h } = d;
    g.fillStyle = '#1d4ed8'; g.fillRect(x, y + 2, w, h - 4);
    g.fillStyle = '#e9d6a8'; g.fillRect(x + 2, y + 4, w - 4, h - 8);
    for (let i = x + 6; i < x + w - 4; i += 5) { g.fillStyle = '#d4bd8a'; g.fillRect(i, y + 6, 2, h - 12); }
    g.fillStyle = '#7c5a32'; g.fillRect(x + 5, y + Math.floor(h / 2) - 1, 2, 3); g.fillRect(x + w - 7, y + Math.floor(h / 2) - 1, 2, 3);
    g.fillStyle = '#f8fafc'; g.fillRect(x + 4, y + Math.floor(h / 2), 1, 1); g.fillRect(x + w - 5, y + Math.floor(h / 2), 1, 1);
  },
  skate(g, d) { // pista de skate de concreto com rampas, caixotes laranja e corrimãos (foto 30)
    const { x, y, w, h } = d;
    g.fillStyle = '#8b9098'; g.fillRect(x, y, w, h);
    g.fillStyle = '#9ca1a9'; g.fillRect(x + 2, y + 2, w - 4, h - 4);
    for (let r = y + 6; r < y + h; r += 12) { g.fillStyle = '#7f858d'; g.fillRect(x + 2, r, w - 4, 1); }
    // rampa (quarter) no fundo
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#b2b7be' : '#a7acb4'; g.fillRect(x + 3, y + 3 + i, w - 6, 1); }
    g.fillStyle = '#d06a2c'; g.fillRect(x + 3, y + 11, w - 6, 2);
    // caixotes laranja e corrimão
    g.fillStyle = '#d06a2c'; g.fillRect(x + 6, y + h - 16, 14, 5); g.fillRect(x + w - 22, y + h - 26, 12, 5);
    g.fillStyle = '#707780'; g.fillRect(x + 6, y + h - 17, 14, 1); g.fillRect(x + w - 22, y + h - 27, 12, 1);
    g.fillStyle = '#1f2937'; g.fillRect(x + 8, y + h - 30, 22, 1); g.fillRect(x + 9, y + h - 30, 1, 4); g.fillRect(x + 28, y + h - 30, 1, 4);
    // pirâmide central
    for (let i = 0; i < 6; i++) { g.fillStyle = '#b8bcc3'; g.fillRect(x + Math.floor(w / 2) - 10 + i, y + Math.floor(h / 2) - 3 + i, 20 - i * 2, 1); }
    g.fillStyle = '#c0c6cd'; g.fillRect(x, y, w, 1); g.fillRect(x, y, 1, h);
  },
  bridge(g, d) { // ponte de concreto que atravessa o lago (fotos 25 e 26)
    const { x, y, w, h } = d;
    // Passarela baixa de concreto: sombra na água, pilares regulares e guarda-corpo fino.
    g.fillStyle = 'rgba(12,32,38,0.38)'; g.fillRect(x + 2, y + h - 1, w - 4, 4);
    for (let i = x + 5; i < x + w - 3; i += 12) {
      g.fillStyle = '#59666a'; g.fillRect(i, y + h - 1, 3, 6);
      g.fillStyle = '#aab2b0'; g.fillRect(i, y + h - 1, 1, 5);
    }
    g.fillStyle = '#858e8d'; g.fillRect(x, y + 4, w, h - 8);
    g.fillStyle = '#a8b0ad'; g.fillRect(x + 1, y + 4, w - 2, h - 9);
    g.fillStyle = '#c7ceca'; g.fillRect(x, y + 2, w, 2); g.fillRect(x, y + h - 4, w, 2);
    g.fillStyle = '#727d7c'; g.fillRect(x, y + 4, w, 1); g.fillRect(x, y + h - 5, w, 1);
    g.fillStyle = '#d8ded9'; g.fillRect(x, y + 1, w, 1); g.fillRect(x, y + h - 3, w, 1);
  },
  malha(g, d) { // cancha de malha: raia de areia com pinos
    g.fillStyle = '#b08a55'; g.fillRect(d.x, d.y + 2, d.w, d.h - 4);
    g.fillStyle = '#e9d6a8'; g.fillRect(d.x + 1, d.y + 3, d.w - 2, d.h - 6);
    g.fillStyle = '#7c5a32'; g.fillRect(d.x + 6, d.y + Math.floor(d.h / 2) - 1, 2, 2); g.fillRect(d.x + d.w - 8, d.y + Math.floor(d.h / 2) - 1, 2, 2);
  },
  pier(g, d) { // píer de madeira da Lagoa Kato (tábuas atravessadas, guias laterais e estacas)
    const { x, y, w, h } = d;
    wr(g, 'rgba(10,40,70,0.3)', x + 2, y + 2, w, h);
    wr(g, '#9a6a3c', x, y, w, h);
    for (let r = 0; r < h; r += 4) {
      wr(g, '#b7834f', x, y + r, w, 1);
      wr(g, '#7a4f2a', x, y + r + 3, w, 1);
      if (hash2(x, y + r, 5) > 0.6) wr(g, '#8a5d33', x + 3 + Math.floor(hash2(x, y + r, 6) * (w - 8)), y + r + 1, 3, 1);
    }
    wr(g, '#6b4423', x, y, 2, h); wr(g, '#6b4423', x + w - 2, y, 2, h);
    for (let r = 6; r < h; r += 16) { wr(g, '#4a2f18', x - 1, y + r, 3, 3); wr(g, '#4a2f18', x + w - 2, y + r, 3, 3); }
  },
  pierend(g, d) { // plataforma na ponta do píer, com balde e corda enrolada
    const { x, y, w, h } = d;
    wr(g, 'rgba(10,40,70,0.3)', x + 2, y + 2, w, h);
    wr(g, '#9a6a3c', x, y, w, h);
    for (let r = 0; r < h; r += 4) { wr(g, '#b7834f', x, y + r, w, 1); wr(g, '#7a4f2a', x, y + r + 3, w, 1); }
    wr(g, '#6b4423', x, y, w, 2); wr(g, '#6b4423', x, y, 2, h); wr(g, '#6b4423', x + w - 2, y, 2, h); wr(g, '#6b4423', x, y + h - 2, 16, 2); wr(g, '#6b4423', x + w - 16, y + h - 2, 16, 2);
    for (const px of [x - 1, x + w - 2]) for (const py of [y - 1, y + h - 2]) wr(g, '#4a2f18', px, py, 3, 3);
    wr(g, '#64748b', x + 5, y + 5, 5, 6); wr(g, '#94a3b8', x + 5, y + 5, 5, 1); wr(g, '#475569', x + 6, y + 4, 3, 1);
    wr(g, '#d6c7a1', x + w - 11, y + 5, 6, 1); wr(g, '#d6c7a1', x + w - 12, y + 6, 1, 4); wr(g, '#d6c7a1', x + w - 5, y + 6, 1, 4); wr(g, '#d6c7a1', x + w - 11, y + 10, 6, 1); wr(g, '#b8a87f', x + w - 10, y + 7, 4, 2);
  },
  lilies(g, d) { // aguapés / vitórias-régias
    const { x, y } = d;
    for (let i = 0; i < 3; i++) {
      const cx = x + 3 + Math.floor(hash2(x, y, 20 + i) * 10), cy = y + 3 + Math.floor(hash2(x, y, 30 + i) * 10), r = i === 0 ? 3 : 2;
      pxCircle(g, cx, cy, r, '#2f7a34'); pxCircle(g, cx - 1, cy - 1, r - 1, '#4f9a45');
      wr(g, '#4d97d1', cx, cy - r, 1, r);   // fenda da folha
      if (i === 0 && hash2(x, y, 40) > 0.4) { wr(g, '#f9a8d4', cx - 1, cy - 1, 3, 2); wr(g, '#fbcfe8', cx, cy - 2, 1, 1); wr(g, '#fde047', cx, cy - 1, 1, 1); }
    }
  },
  mosaic(g, d) { // sol estilizado no piso da praça (Asahi = sol nascente)
    const cx = d.x + Math.floor(d.w / 2), cy = d.y + Math.floor(d.h / 2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (let r = 10; r < 18; r++) { g.fillStyle = i % 2 ? '#d9a441' : '#c0392b'; g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.6), 2, 1); }
    }
    pxEllipse(g, cx, cy, 9, 6, '#f5b301'); pxEllipse(g, cx, cy, 7, 4, '#ffd84d');
  },
};

function shoshinjiDraw(g, o, env) {
      const x = o.x, y = o.y, n = env.night;
      const tile = '#b65a40', tileD = '#8f4230', tileL = '#cf7558', cream = '#efe3c8', creamD = '#d8c7a3', mar = '#7a2a22';
      const hip = (x0, y0, w, h, ridge) => {         // telhado de quatro águas visto de cima/frente
        for (let r = 0; r < h; r++) {
          const inset = Math.max(0, Math.floor((h - r) * 0.55) - (h - ridge));
          wr(g, r < 2 ? tileL : (r % 4 === 3 ? tileD : tile), x0 + Math.min(inset, w / 2 - 2), y0 + r, w - Math.min(inset, w / 2 - 2) * 2, 1);
        }
        for (let c = x0 + 4; c < x0 + w - 2; c += 5) wr(g, tileD, c, y0 + Math.floor(h * 0.45), 1, Math.ceil(h * 0.55));
        wr(g, tileD, x0, y0 + h, w, 2);
      };
      softShadow(g, x - 136, y - 2, 274, 4);
      // ---- anexo de dois andares (direita) ----
      wr(g, '#f3efe6', x + 40, y - 92, 94, 66);
      hip(x + 34, y - 122, 106, 32, 28);
      for (const wx of [x + 58, x + 104]) { wr(g, '#5b2a1c', wx, y - 80, 16, 14); wr(g, n ? '#ffe29a' : '#7a3b28', wx + 2, y - 78, 12, 10); wr(g, '#3b1d14', wx + 7, y - 78, 1, 10); }
      wr(g, '#9a3b2a', x + 44, y - 48, 88, 22); for (let c = x + 46; c < x + 132; c += 4) wr(g, '#7f2e21', c, y - 48, 1, 22);
      wr(g, '#1f2937', x + 60, y - 58, 60, 3);
      // ---- salão principal (centro) ----
      hip(x - 82, y - 152, 124, 56, 40);
      // frontão creme com ripas e moldura bordô (lado esquerdo do telhado, como na foto)
      for (let r = 0; r < 26; r++) wr(g, cream, x - 52 - Math.floor(r * 0.9), y - 140 + r, 2 + Math.floor(r * 1.8), 1);
      for (let c = -74; c <= -30; c += 3) { const t0 = Math.abs(c + 52) * 1.1; if (t0 < 24) wr(g, creamD, x + c, y - 140 + t0, 1, 26 - t0); }
      wr(g, mar, x - 76, y - 114, 48, 2); wr(g, '#fffaf0', x - 54, y - 142, 4, 3);
      // paredes de madeira creme + portas
      wr(g, cream, x - 78, y - 96, 116, 22);
      for (const bx of [x - 78, x - 50, x - 20, x + 10, x + 36]) wr(g, mar, bx, y - 96, 2, 22);
      for (const px of [x - 66, x - 36, x - 6, x + 20]) { wr(g, '#5b2a1c', px, y - 92, 10, 18); wr(g, n ? '#ffe29a' : '#8a4a32', px + 1, y - 91, 8, 16); }
      // varanda com frontão menor e letreiro branco
      hip(x - 64, y - 84, 70, 16, 12);
      for (let r = 0; r < 12; r++) wr(g, cream, x - 29 - r, y - 86 + r, 2 + r * 2, 1);
      wr(g, mar, x - 42, y - 75, 26, 1);
      wr(g, '#fffaf0', x - 58, y - 68, 56, 5); wr(g, '#1f2937', x - 54, y - 67, 48, 1); wr(g, '#1f2937', x - 50, y - 65, 40, 1);
      for (const px of [x - 60, x - 4]) wr(g, cream, px, y - 63, 3, 14);
      // ---- terraço vermelho com o sino (esquerda) ----
      wr(g, '#b4533f', x - 134, y - 76, 50, 34); wr(g, '#9a4434', x - 134, y - 44, 50, 3);
      for (let c = x - 132; c < x - 86; c += 4) wr(g, '#cbd5e1', c, y - 82, 1, 6); wr(g, '#cbd5e1', x - 134, y - 82, 50, 1);
      for (const px of [x - 124, x - 96]) wr(g, '#3b2412', px, y - 104, 3, 30);
      for (let i = 0; i < 8; i++) wr(g, i === 0 ? tileL : (i % 3 === 2 ? tileD : tile), x - 134 + i * 2, y - 114 + i, 52 - i * 4, 1);
      wr(g, '#f5f5f4', x - 136, y - 108, 4, 2); wr(g, '#f5f5f4', x - 86, y - 108, 4, 2);
      wr(g, '#a16207', x - 114, y - 100, 9, 12); wr(g, '#ca8a04', x - 113, y - 100, 2, 11); wr(g, '#713f12', x - 115, y - 89, 11, 2);
      // ---- jardim (arbustos, flores brancas, cica) e estátua ----
      const bush = (bx, by, r, c1, c2) => { pxCircle(g, bx, by, r, c1); pxCircle(g, bx - 1, by - 1, r - 2, c2); };
      bush(x - 70, y - 40, 9, '#2f6b2e', '#4c9a40'); bush(x - 52, y - 46, 8, '#3f7f2f', '#6aa84f');
      bush(x + 14, y - 40, 8, '#4d8f2e', '#9bc53d'); bush(x + 30, y - 46, 7, '#2f6b2e', '#4c9a40');
      for (let i = 0; i < 9; i++) wr(g, '#ffffff', x - 78 + Math.floor(hash2(o.tx, i, 3) * 34), y - 54 + Math.floor(hash2(o.tx, i, 4) * 16), 2, 2);
      wr(g, '#374151', x + 2, y - 44, 7, 14); wr(g, '#9ca3af', x + 3, y - 54, 5, 10); pxCircle(g, x + 5, y - 56, 2, '#9ca3af');
      // ---- muro da frente (branco com faixas escuras sobre base de pedras pretas) ----
      const wall = (x0, x1) => {
        wr(g, '#f5f1e8', x0, y - 30, x1 - x0, 10);
        wr(g, '#2b2f38', x0, y - 26, x1 - x0, 1); wr(g, '#2b2f38', x0, y - 23, x1 - x0, 1);
        for (let c = x0; c < x1; c += 14) wr(g, '#e5ded0', c, y - 32, 4, 12);
        wr(g, '#f8fafc', x0, y - 20, x1 - x0, 20);
        for (let r = 0; r < 4; r++) for (let c = x0 + (r % 2 ? 3 : 0); c < x1 - 2; c += 7) wr(g, '#262a33', c, y - 19 + r * 5, 6, 4);
        for (let c = x0; c < x1; c += 3) wr(g, '#94a3b8', c, y - 38, 1, 8);
        wr(g, '#94a3b8', x0, y - 38, x1 - x0, 1);
      };
      wall(x - 136, x - 46); wall(x - 18, x + 36);
      // escadaria vermelha larga e portão de ferro
      for (let st = 0; st < 6; st++) wr(g, st % 2 ? '#b4533f' : '#c9654e', x - 46 - st, y - 30 + st * 5, 28 + st * 2, 5);
      wr(g, '#7a2a22', x - 18, y - 30, 2, 30);
      // calçada vermelha do templo
      wr(g, '#b4533f', x - 136, y - 1, 272, 1);
    }

// ================= Objetos (prédios, árvores, mobiliário) =================
// Cada tipo: box(o) -> [x,y,w,h] ou lista [[x,y,w,h],...] de colisão em px · draw(g,o,env) · lights(o,env) -> [{x,y,r}]
// o.x = centro (px), o.y = base (px) — exceto casas, onde o.x é a borda esquerda.
const WALLS = ['#f1e9da', '#f4d6a0', '#cfe3f0', '#e8c7c0', '#d7ead0', '#f7f1e3', '#e9d8b4', '#f3e1c7', '#dfe7ef'];
// Comércios da Avenida Rio de Janeiro
const SHOPS = [
  { name: 'MERCADO', wall: '#f4f1ea', sign: '#c8102e', text: '#ffffff', awn: '#c8102e', goods: ['#ef4444', '#f59e0b', '#22c55e'], crates: true },
  { name: 'FARMACIA', wall: '#eef6ef', sign: '#16a34a', text: '#ffffff', awn: '#16a34a', goods: ['#f8fafc', '#38bdf8', '#f472b6'] },
  { name: 'PADARIA', wall: '#fbeed7', sign: '#92400e', text: '#fde68a', awn: '#b45309', goods: ['#d97706', '#fbbf24', '#78350f'], roof: '#c2563a' },
  { name: 'BOUTIQUE', wall: '#fdf2f8', sign: '#be185d', text: '#ffffff', awn: '#ec4899', goods: ['#f472b6', '#a78bfa', '#fde68a'] },
  { name: 'LANCHES', wall: '#fff4e0', sign: '#ea580c', text: '#ffffff', awn: '#f97316', goods: ['#facc15', '#ef4444', '#a16207'] },
  { name: 'BAZAR', wall: '#f3e8ff', sign: '#7c3aed', text: '#ffffff', awn: '#8b5cf6', goods: ['#f59e0b', '#ec4899', '#22d3ee'] },
  { name: 'CALCADOS', wall: '#f5f5f4', sign: '#1f2937', text: '#f5b301', awn: '#374151', goods: ['#7c2d12', '#111827', '#f8fafc'] },
  { name: 'SORVETES', wall: '#fdf2f8', sign: '#db2777', text: '#ffffff', awn: '#f472b6', goods: ['#fbcfe8', '#a7f3d0', '#fde68a'] },
  { name: 'BANCO', wall: '#e5e7eb', sign: '#f5b301', text: '#0b4ea2', awn: '#0b4ea2', goods: ['#94a3b8', '#94a3b8', '#94a3b8'], roof: '#8b929e' },
  { name: 'ACOUGUE', wall: '#fff1f2', sign: '#991b1b', text: '#ffffff', awn: '#b91c1c', goods: ['#fca5a5', '#ef4444', '#f8fafc'] },
  { name: 'FERRAGENS', wall: '#fef9c3', sign: '#a16207', text: '#ffffff', awn: '#ca8a04', goods: ['#6b7280', '#ef4444', '#2563eb'], crates: true },
  { name: 'PAPELARIA', wall: '#e0f2fe', sign: '#0369a1', text: '#ffffff', awn: '#0ea5e9', goods: ['#f43f5e', '#facc15', '#22c55e'] },
  { name: 'OTICA', wall: '#f1f5f9', sign: '#0f172a', text: '#67e8f9', awn: '#334155', goods: ['#1f2937', '#e2e8f0', '#1f2937'] },
  { name: 'PASTEL', wall: '#fffbeb', sign: '#d97706', text: '#7c2d12', awn: '#f59e0b', goods: ['#fbbf24', '#f59e0b', '#fde68a'], roof: '#cf6a45' },
  { name: 'LOTERICA', wall: '#ecfdf5', sign: '#047857', text: '#fde047', awn: '#10b981', goods: ['#fde047', '#10b981', '#f8fafc'] },
  { name: 'FLORES', wall: '#fdf4ff', sign: '#a21caf', text: '#ffffff', awn: '#d946ef', goods: ['#f472b6', '#facc15', '#22c55e'], crates: true },
  { name: 'ELETRO', wall: '#eef2ff', sign: '#1d4ed8', text: '#ffffff', awn: '#3b82f6', goods: ['#111827', '#9ca3af', '#38bdf8'], roof: '#8b929e' },
  { name: 'SALAO', wall: '#fff1f2', sign: '#e11d48', text: '#ffffff', awn: '#fb7185', goods: ['#fda4af', '#fde68a', '#f8fafc'] },
  { name: 'SUSHI', wall: '#fef2f2', sign: '#111827', text: '#ef4444', awn: '#dc2626', goods: ['#f8fafc', '#fb923c', '#16a34a'], roof: '#334155' },
  { name: 'ACAI', wall: '#f5f3ff', sign: '#581c87', text: '#ffffff', awn: '#6b21a8', goods: ['#6b21a8', '#a855f7', '#f8fafc'] },
  { name: 'RELOJOARIA', wall: '#fafaf9', sign: '#78350f', text: '#fde68a', awn: '#92400e', goods: ['#f5b301', '#d6d3d1', '#78350f'] },
  { name: 'PET SHOP', wall: '#ecfeff', sign: '#0e7490', text: '#ffffff', awn: '#06b6d4', goods: ['#f59e0b', '#22c55e', '#f43f5e'] },
];

const ROOFS = ['#c2563a', '#b54a33', '#cf6a45', '#a8442f', '#c9603e', '#7b8794'];

function drawWindow(g, x, y, w, h, night) {
  wr(g, '#f8fafc', x - 1, y - 1, w + 2, h + 2);
  wr(g, night ? '#ffd66b' : '#8fbde0', x, y, w, h);
  wr(g, night ? '#fff3b0' : '#c4e1f5', x, y, Math.max(1, w - 2), 1);
  wr(g, '#f8fafc', x + Math.floor(w / 2), y, 1, h);
}

function drawRoof(g, x, top, w, hgt, base) {
  const dark = shadeHex(base, -0.25), light = shadeHex(base, 0.18), back = shadeHex(base, 0.08);
  const backH = Math.floor(hgt * 0.38);
  // água de trás (mais estreita, recuada) e água da frente
  wr(g, back, x + 4, top, w - 8, backH);
  for (let i = 0; i < 4; i++) { wr(g, dark, x + i, top + backH - 4 + i, 4 - i, 1); wr(g, dark, x + w - 4, top + backH - 4 + i, 4 - i, 1); }
  wr(g, dark, x + 3, top + backH, w - 6, 1);
  wr(g, light, x + 3, top + backH - 1, w - 6, 1);
  wr(g, base, x, top + backH + 1, w, hgt - backH - 1);
  for (let r = top + backH + 4; r < top + hgt - 1; r += 4) wr(g, dark, x, r, w, 1);
  for (let r = top + 2; r < top + backH - 1; r += 4) wr(g, shadeHex(base, -0.1), x + 4, r, w - 8, 1);
  for (let c = 3; c < w; c += 6) wr(g, shadeHex(base, -0.12), x + c, top + backH + 1, 1, hgt - backH - 2);
  wr(g, dark, x, top + hgt - 1, w, 1);
}

const WORLD_KINDS = {
  tree: {
    box: (o) => [o.x - 4, o.y - 4, 8, 4],
    draw: (g, o) => drawTree(g, o.x, o.y, o.type || 'green'),
  },
  bush: {
    box: (o) => [o.x - 6, o.y - 5, 12, 5],
    draw: (g, o) => {
      softShadow(g, o.x - 8, o.y - 2, 16, 3);
      pxCircle(g, o.x, o.y - 7, 7, '#2c6a34'); pxCircle(g, o.x - 1, o.y - 8, 5, '#46913f'); pxCircle(g, o.x - 3, o.y - 10, 2, '#7cc05c');
      if (o.flowers) { for (let i = 0; i < 5; i++) wr(g, o.flowers, o.x - 5 + Math.floor(hash2(o.tx, o.ty, i) * 10), o.y - 12 + Math.floor(hash2(o.tx, o.ty, i + 5) * 9), 1, 1); }
    },
  },
  palm: {
    box: (o) => [o.x - 3, o.y - 4, 6, 4],
    draw: (g, o, env) => {
      const wf = (env && env.frame) || 0, sway = Math.sin(wf * 0.035 + o.x * 0.07);
      softShadow(g, o.x - 6, o.y - 2, 12, 3);
      for (let i = 0; i < 34; i++) { const bx = o.x - 1 + Math.round(Math.sin(i * 0.08) * 2); wr(g, i % 4 === 0 ? '#6b4f35' : '#8b6b4a', bx, o.y - i, 3, 1); }
      const tx = o.x + 1, ty = o.y - 36;
      const fr = [[-12, 4], [-8, -5], [0, -9], [8, -5], [12, 4], [-5, 8], [5, 8]];
      for (const [fx, fy] of fr) {
        for (let k = 0; k <= 8; k++) { const px = Math.round(tx + (fx * k) / 8 + sway * 1.8 * (k / 8) ** 2), py = Math.round(ty + (fy * k) / 8 + (k * k) / 14); wr(g, k > 5 ? '#4fb04f' : '#2f8f3f', px - 1, py, 3, 2); }
      }
      wr(g, '#7a5a2a', tx - 2, ty + 1, 2, 2); wr(g, '#7a5a2a', tx + 1, ty + 2, 2, 2);
    },
  },
  house: {
    init: (o) => { o.x = o.tx * TILE; o.y = (o.ty + 1) * TILE; o.pw = o.w * TILE; o.pd = (o.d || 4) * TILE; },
    box: (o) => [o.x, o.y - o.pd + 10, o.pw, o.pd - 10],
    draw: (g, o, env) => {
      const { x, y, pw, pd } = o;
      const wall = WALLS[o.seed % WALLS.length], roof = o.roof || ROOFS[(o.seed >> 3) % ROOFS.length];
      const wallH = 30;   // do tamanho dos personagens (~30 px)
      // Variações de cada casa: sorteadas a partir do seed (não mexem na geração do mapa)
      const v = (n) => hash2(o.seed, n, 777);
      const plain = !!o.home;
      const gx = x + pw - 26;                                  // garagem (22 px) encostada à direita
      const garageKind = !o.garage ? null : (v(3) < 0.4 ? 'closed' : v(3) < 0.75 ? 'open' : 'carport');
      const porch = !plain && pw >= 80 && v(1) < 0.4;
      const muro = !plain && v(2) < 0.45 ? (v(2) < 0.2 ? 'grade' : 'alv') : null;
      const garden = plain || v(4) < 0.55;
      const shutters = !plain && v(6) < 0.35;
      const tank = !plain && v(7) < 0.3;
      const varal = !plain && !o.garage && v(5) < 0.3;
      const doorCol = plain ? '#7a4f2a' : ['#7a4f2a', '#7a4f2a', '#1f4e79', '#3f6b3a', '#8b2e2e', '#d6d3d1'][Math.floor(v(8) * 6)];
      const carCol = ['#dc2626', '#f8fafc', '#1f2937', '#9ca3af', '#2563eb', '#16a34a', '#f5b301'][Math.floor(v(9) * 7)];
      softShadow(g, x + 3, y - 1, pw, 4);
      wr(g, wall, x, y - wallH, pw, wallH);
      wr(g, shadeHex(wall, -0.12), x, y - 4, pw, 4);
      wr(g, shadeHex(wall, -0.2), x + pw - 2, y - wallH, 2, wallH);
      // porta de 10 x 21 px, com degrau (nunca embaixo da garagem)
      const doorSpan = Math.max(1, (o.garage ? gx - 14 : x + pw - 18) - (x + 6));
      const doorX = x + 6 + ((o.seed >> 2) % doorSpan);
      wr(g, shadeHex(wall, -0.35), doorX - 1, y - 23, 12, 23);
      wr(g, shadeHex(doorCol, -0.25), doorX, y - 22, 10, 22); wr(g, doorCol, doorX + 1, y - 21, 8, 21);
      wr(g, shadeHex(doorCol, -0.25), doorX + 1, y - 15, 8, 1); wr(g, '#f5b301', doorX + 7, y - 11, 2, 2);
      wr(g, '#a8a29e', doorX - 2, y - 1, 14, 2);
      // janelas de 9 x 9 (com veneziana em algumas casas)
      const shutCol = ['#2f6b3a', '#7a4f2a', '#1f4e79'][Math.floor(v(10) * 3)];
      for (let wx = x + 4; wx < x + pw - 11; wx += 15) {
        if (wx + 11 > doorX - 2 && wx < doorX + 13) continue;
        if (o.garage && wx + 11 > gx) continue;
        drawWindow(g, wx, y - 21, 9, 9, env.night && (o.seed + wx) % 3 !== 0);
        wr(g, shadeHex(wall, -0.25), wx - 1, y - 11, 11, 1);
        if (shutters) {
          for (const sx of [wx - 3, wx + 10]) { wr(g, shutCol, sx, y - 22, 2, 11); wr(g, shadeHex(shutCol, -0.3), sx, y - 19, 2, 1); wr(g, shadeHex(shutCol, -0.3), sx, y - 15, 2, 1); }
        }
      }
      // garagem: portão fechado, aberta com carro, ou só a cobertura (carport) com carro
      const carFront = (cx, cy) => {        // carro visto de frente, 18 px de largura
        wr(g, shadeHex(carCol, -0.3), cx + 2, cy - 16, 14, 1);
        wr(g, carCol, cx + 1, cy - 15, 16, 4); wr(g, '#9cc9e8', cx + 3, cy - 14, 12, 3); wr(g, '#d8ecf7', cx + 4, cy - 14, 3, 1);
        wr(g, carCol, cx, cy - 11, 18, 7); wr(g, shadeHex(carCol, 0.2), cx, cy - 11, 18, 1);
        wr(g, '#fde68a', cx + 1, cy - 9, 3, 2); wr(g, '#fde68a', cx + 14, cy - 9, 3, 2);
        wr(g, '#374151', cx + 6, cy - 8, 6, 2); wr(g, '#1f2937', cx, cy - 4, 18, 1);
        wr(g, '#111827', cx + 1, cy - 3, 3, 3); wr(g, '#111827', cx + 14, cy - 3, 3, 3);
      };
      if (garageKind === 'closed') {
        const gc = ['#9ca3af', '#e5e7eb', '#8b6b4a'][Math.floor(v(11) * 3)];
        wr(g, gc, gx, y - 20, 22, 20); for (let r = 0; r < 20; r += 3) wr(g, shadeHex(gc, -0.18), gx, y - 20 + r, 22, 1);
      } else if (garageKind === 'open') {
        wr(g, shadeHex(wall, -0.35), gx - 1, y - 21, 24, 21);
        wr(g, '#2b2f36', gx, y - 20, 22, 20); wr(g, '#3a3f47', gx, y - 20, 22, 2);
        wr(g, '#6b7280', gx, y - 2, 22, 2);
        carFront(gx + 2, y);
      } else if (garageKind === 'carport') {
        wr(g, shadeHex(wall, -0.08), gx, y - 20, 22, 18);
        wr(g, '#9ca3af', gx - 2, y - 24, 26, 3); wr(g, '#cbd5e1', gx - 2, y - 24, 26, 1);
        wr(g, '#6b7280', gx - 1, y - 21, 2, 21); wr(g, '#6b7280', gx + 21, y - 21, 2, 21);
        wr(g, '#c7c2bc', gx, y - 3, 22, 3);
        carFront(gx + 2, y);
      }
      // varanda: piso, dois pilares, cobertura e um banquinho
      if (porch) {
        const p0 = Math.max(x + 2, doorX - 10), p1 = Math.min(o.garage ? gx - 3 : x + pw - 3, doorX + 20);
        if (p1 - p0 >= 24) {
          wr(g, '#d6cfc2', p0 - 1, y - 3, p1 - p0 + 2, 3); wr(g, '#bbb3a5', p0 - 1, y - 1, p1 - p0 + 2, 1);
          wr(g, shadeHex(roof, -0.1), p0 - 2, y - 28, p1 - p0 + 4, 4); wr(g, shadeHex(roof, -0.3), p0 - 2, y - 25, p1 - p0 + 4, 1);
          wr(g, '#f8fafc', p0, y - 24, 2, 21); wr(g, '#f8fafc', p1 - 2, y - 24, 2, 21);
          wr(g, '#d6d3d1', p0 + 1, y - 24, 1, 21); wr(g, '#d6d3d1', p1 - 1, y - 24, 1, 21);
          const bx = doorX - p0 > 12 ? p0 + 3 : doorX + 12;    // banquinho do lado que sobra espaço
          if (bx + 7 <= p1 - 2) { wr(g, '#8b5a2b', bx, y - 8, 7, 2); wr(g, '#6b4423', bx, y - 6, 1, 3); wr(g, '#6b4423', bx + 6, y - 6, 1, 3); wr(g, '#8b5a2b', bx, y - 12, 7, 1); }
        }
      }
      // jardim: canteiro com flores ao longo da fachada e arbustinhos nos cantos
      if (garden) {
        const flo = ['#f472b6', '#fde047', '#f8fafc', '#c4b5fd', '#fb923c'];
        for (let fx = x + 2; fx < x + pw - 3; fx += 3) {
          if (fx + 3 > doorX - 3 && fx < doorX + 13) continue;
          if (o.garage && fx + 3 > gx - 1) continue;
          wr(g, '#3f7a32', fx, y - 4, 3, 3);
          if (hash2(o.seed, fx, 12) > 0.5) wr(g, flo[Math.floor(hash2(o.seed, fx, 13) * 5)], fx + 1, y - 5, 1, 1);
        }
        if (!o.garage || v(12) > 0.5) { pxCircle(g, x + 2, y - 5, 4, '#2c6a34'); pxCircle(g, x + 1, y - 6, 2, '#46913f'); }
        if (!o.garage) { pxCircle(g, x + pw - 4, y - 5, 4, '#2c6a34'); pxCircle(g, x + pw - 5, y - 6, 2, '#46913f'); }
      }
      // muro baixo (alvenaria ou com grade) com portão na frente da porta e vão na garagem
      if (muro) {
        const mc = [shadeHex(wall, -0.06), '#e5e0d5', '#d6cfc2', '#c9b79c'][Math.floor(v(13) * 4)];
        const gaps = [[doorX - 3, doorX + 13]];
        if (o.garage) gaps.push([gx - 1, gx + 23]);
        const tall = muro === 'alv' ? 10 : 13;
        const seg = (a2, b2) => {
          if (b2 - a2 < 4) return;
          if (muro === 'alv') { wr(g, mc, a2, y - 8, b2 - a2, 8); wr(g, shadeHex(mc, 0.12), a2, y - 9, b2 - a2, 1); wr(g, shadeHex(mc, -0.15), a2, y - 1, b2 - a2, 1); }
          else {
            wr(g, mc, a2, y - 4, b2 - a2, 4); wr(g, shadeHex(mc, 0.12), a2, y - 5, b2 - a2, 1);
            wr(g, '#374151', a2, y - 12, b2 - a2, 1);
            for (let bx2 = a2 + 1; bx2 < b2; bx2 += 3) wr(g, '#4b5563', bx2, y - 12, 1, 7);
          }
          wr(g, shadeHex(mc, -0.2), a2, y - tall, 2, tall);   // pilarzinhos
          wr(g, shadeHex(mc, -0.2), b2 - 2, y - tall, 2, tall);
        };
        let cx = x;
        for (const [ga, gb] of gaps) { seg(cx, ga); cx = gb; }
        seg(cx, x + pw);
        // portão da frente, entreaberto
        const [ga, gb] = gaps[0];
        const pc = v(14) < 0.5 ? '#1f2937' : '#7a4f2a';
        wr(g, pc, ga + 2, y - 10, gb - ga - 4, 1); wr(g, pc, ga + 2, y - 2, gb - ga - 4, 1);
        for (let bx2 = ga + 2; bx2 < ga + 2 + Math.floor((gb - ga - 4) * 0.6); bx2 += 2) wr(g, pc, bx2, y - 10, 1, 9);
      }
      drawRoof(g, x - 3, y - pd - 6, pw + 6, pd + 6 - wallH + 3, roof);
      wr(g, 'rgba(0,0,0,0.22)', x, y - wallH + 3, pw, 2);
      // caixa-d'água azul no telhado
      if (tank) {
        const tx2 = x + 10 + Math.floor(v(15) * Math.max(1, pw - 20)), ty2 = y - pd - 1;
        wr(g, 'rgba(0,0,0,0.25)', tx2 - 5, ty2 + 4, 12, 2);
        wr(g, '#1e6f9f', tx2 - 5, ty2 - 2, 11, 7); wr(g, '#38a1db', tx2 - 5, ty2 - 4, 11, 3); wr(g, '#7cc8ee', tx2 - 3, ty2 - 4, 4, 1);
      }
      // varal no vão ao lado da casa
      if (varal) {
        const vx0 = x + pw, vx1 = x + pw + 13;
        wr(g, '#6b7280', vx1, y - 22, 1, 22); wr(g, '#9ca3af', vx0, y - 21, 13, 1);
        const cl = ['#f8fafc', '#60a5fa', '#f472b6', '#fde047', '#4ade80'];
        for (let i = 0; i < 3; i++) {
          const c = cl[Math.floor(hash2(o.seed, i, 16) * 5)], cxx = vx0 + 1 + i * 4, ch = i === 1 ? 6 : 4;
          wr(g, c, cxx, y - 20, 3, ch);
          wr(g, shadeHex(c, -0.2), cxx, y - 21 + ch, 3, 1);
        }
      }
      if (o.home) {
        wr(g, '#334155', x + pw + 1, y - 14, 1, 14); wr(g, '#0055a4', x + pw - 1, y - 19, 7, 6); wr(g, '#f5b301', x + pw, y - 17, 5, 1);
      }
    },
    lights: (o, env) => env.night ? [{ x: o.x + o.pw / 2, y: o.y - 12, r: 26 }] : [],
  },
  // Loja da Avenida Rio de Janeiro (comércio): fachada de alvenaria, vitrine, toldo listrado e letreiro
  shop: {
    init: (o) => { o.x = o.tx * TILE; o.y = (o.ty + 1) * TILE; o.pw = o.w * TILE; o.pd = 4 * TILE; },
    box: (o) => [o.x, o.y - o.pd + 10, o.pw, o.pd - 10],
    draw: (g, o, env) => {
      const { x, y, pw, pd } = o;
      const S = SHOPS[o.seed % SHOPS.length];
      const wallH = 32, n = env.night;
      softShadow(g, x + 3, y - 1, pw, 4);
      // laje plana com platibanda (comércio), vista de cima
      wr(g, '#9ca3af', x, y - pd - 2, pw, pd + 2 - wallH);
      for (let r = y - pd; r < y - wallH; r += 3) wr(g, '#8b929e', x + 2, r, pw - 4, 1);
      wr(g, S.wall, x, y - wallH - 4, pw, 5); wr(g, shadeHex(S.wall, 0.15), x, y - wallH - 4, pw, 1);
      // fachada
      wr(g, S.wall, x, y - wallH, pw, wallH);
      wr(g, shadeHex(S.wall, -0.2), x + pw - 2, y - wallH, 2, wallH);
      // letreiro
      const lw = Math.min(pw - 4, pixelTextWidth(S.name) + 6);
      wr(g, S.sign, x + (pw - lw) / 2, y - wallH - 3, lw, 7);
      drawPixelText(g, S.name, x + pw / 2 - pixelTextWidth(S.name) / 2, y - wallH - 2, S.text);
      // toldo listrado
      for (let i = 0; i < pw; i += 4) wr(g, (i / 4) % 2 ? '#f8fafc' : S.awn, x + i, y - wallH + 4, 4, 5);
      wr(g, shadeHex(S.awn, -0.25), x, y - wallH + 9, pw, 1);
      // vitrine e porta de vidro
      const glass = n ? '#ffe29a' : '#a5cfe8';
      wr(g, '#334155', x + 3, y - 12, pw - 6, 12);
      wr(g, glass, x + 4, y - 11, pw - 8, 11);
      for (let c = x + 4 + 10; c < x + pw - 6; c += 10) wr(g, '#334155', c, y - 11, 1, 11);
      wr(g, n ? '#fff3b0' : '#d8ecf7', x + 5, y - 10, 4, 1);
      // produtos na vitrine
      for (let c = x + 6; c < x + pw - 8; c += 5) wr(g, S.goods[(c >> 2) % S.goods.length], c, y - 6, 3, 3);
      wr(g, '#64748b', x, y - 1, pw, 1);
    },
    lights: (o, env) => env.night ? [{ x: o.x + o.pw / 2, y: o.y - 6, r: 26 }] : [],
  },
  // Loja da Avenida Rio de Janeiro, virada para a calçada (leste ou oeste). Vista de cima e de frente:
  // laje com platibanda e coisas no telhado (ar-condicionado, caixa d'água, claraboia), parede da frente
  // com letreiro, toldo listrado de bico, vitrine e porta, parede lateral com porta e placa suspensa
  // (bandeira) sobre a calçada, e mobília na calçada (vaso, mesa com ombrelone ou caixotes).
  shopside: {
    init: (o) => { o.x = o.tx * TILE; o.y = (o.ty + 1) * TILE; o.pw = o.w * TILE; o.pd = o.h * TILE; },
    box: (o) => [o.x, o.y - o.pd + 8, o.pw, o.pd - 8],
    draw: (g, o, env) => {
      const { x, y, pw, pd } = o;
      const S = SHOPS[o.seed % SHOPS.length], n = env.night;
      const east = o.face === 'e';
      const FH = 32 + (o.seed % 3) * 2;                          // altura da parede da frente (varia de loja para loja)
      const fw = 9;                                              // largura da parede lateral (a da calçada)
      const top = y - pd - 4, roofH = y - FH - top;
      const fx = east ? x + pw - fw : x;
      const rf = S.roof || '#a3a8b0', clay = !!S.roof && S.roof.toLowerCase() !== '#8b929e' && S.roof.toLowerCase() !== '#334155';
      const par = shadeHex(S.wall, 0.06), parD = shadeHex(S.wall, -0.16);
      softShadow(g, x + 3, y - 1, pw, 4);
      // ---- laje / telhado ----
      wr(g, rf, x, top, pw, roofH);
      for (let r = top + 4; r < top + roofH; r += 4) wr(g, shadeHex(rf, clay ? -0.16 : -0.07), x + 3, r, pw - 6, 1);
      if (clay) for (let c = 6; c < pw; c += 7) wr(g, shadeHex(rf, -0.1), x + c, top + 3, 1, roofH - 3);
      // platibanda em volta
      wr(g, par, x, top, pw, 3); wr(g, par, x, top, 3, roofH); wr(g, par, x + pw - 3, top, 3, roofH);
      wr(g, parD, x + 3, top + 3, pw - 6, 1);
      // coisas em cima do telhado (mudam de loja para loja)
      const rx0 = east ? x + 6 : x + fw + 4, rx1 = east ? x + pw - fw - 4 : x + pw - 6, ry = top + 7;
      const k = (o.seed + o.tx + o.ty) % 4, room = rx1 - rx0;
      const ac = (ax, ay) => { wr(g, '#6b7280', ax, ay, 11, 8); wr(g, '#9ca3af', ax, ay, 11, 2); wr(g, '#374151', ax + 2, ay + 3, 7, 4); pxCircle(g, ax + 5, ay + 5, 2, '#1f2937'); wr(g, '#e5e7eb', ax + 4, ay + 4, 2, 2); };
      const tank = (tx, ty) => { pxCircle(g, tx, ty + 2, 6, '#1e6f9f'); pxCircle(g, tx, ty, 6, '#38a1db'); pxCircle(g, tx - 1, ty - 1, 3, '#7cc8ee'); wr(g, '#e5e7eb', tx - 1, ty - 7, 2, 2); };
      const sky = (sx, sy) => { wr(g, '#f8fafc', sx, sy, 14, 8); wr(g, n ? '#ffe29a' : '#a5d4ee', sx + 1, sy + 1, 12, 6); wr(g, '#f8fafc', sx + 6, sy + 1, 1, 6); wr(g, '#e0f2fe', sx + 2, sy + 2, 3, 1); };
      if (room >= 26) {
        if (roofH >= 30) {          // telhado fundo: caixa d'água, ar-condicionado, claraboia
          const ay = ry + Math.min(4, roofH - 30);
          if (k === 0) { tank(rx0 + 8, ay + 8); ac(rx1 - 12, ay + 2); }
          else if (k === 1) { sky(rx0 + 2, ay + 2); sky(rx1 - 16, ay + 2); }
          else if (k === 2) { ac(rx0 + 2, ay + 2); ac(rx0 + 16, ay + 8); tank(rx1 - 8, ay + 8); }
          else { tank(rx0 + 8, ay + 8); sky(rx1 - 16, ay + 4); }
        } else if (roofH >= 15) {   // telhado raso: só peças baixas
          const ay = top + 5;
          if (k % 2 === 0) { ac(rx0 + 2, ay); sky(rx1 - 16, ay); }
          else { sky(rx0 + 2, ay); ac(rx1 - 12, ay); }
        }
      }
      // ---- parede lateral (a que dá para a calçada): porta e janela, com toldinho ----
      const sy0 = top + 3, sh = roofH - 1;
      wr(g, S.wall, fx, sy0, fw, sh);
      wr(g, shadeHex(S.wall, east ? -0.2 : 0.08), east ? fx + fw - 1 : fx, sy0, 1, sh);
      wr(g, parD, fx, sy0 + sh - 1, fw, 1);
      const sdy = sy0 + Math.floor(sh / 2) - 6;
      wr(g, '#1f2937', fx + 1, sdy, fw - 2, 13); wr(g, n ? '#fff3b0' : '#cfe6f3', fx + 2, sdy + 1, fw - 4, 11); wr(g, '#1f2937', fx + 2, sdy + 6, fw - 4, 1);
      const ox = east ? fx + fw : fx - 4;                         // toldinho sobre a porta lateral
      for (let r = sdy - 2; r < sdy + 15; r += 3) wr(g, ((r - sdy) / 3 | 0) % 2 ? '#f8fafc' : S.awn, ox, r, 4, 3);
      // ---- parede da frente (sul): letreiro, toldo de bico, vitrine e porta ----
      const fy = y - FH;
      wr(g, S.wall, x, fy, pw, FH);
      wr(g, par, x, fy - 3, pw, 3); wr(g, parD, x, fy, pw, 1);
      wr(g, shadeHex(S.wall, -0.2), x + pw - 2, fy, 2, FH);
      wr(g, shadeHex(S.wall, -0.28), x, y - 3, pw, 3);              // rodapé
      // letreiro (placa grande com o nome)
      wr(g, '#1f2937', x + 2, fy + 1, pw - 4, 9); wr(g, S.sign, x + 3, fy + 2, pw - 6, 7);
      wr(g, shadeHex(S.sign, 0.22), x + 3, fy + 2, pw - 6, 1);
      drawPixelText(g, S.name, x + pw / 2 - pixelTextWidth(S.name) / 2, fy + 3, S.text);
      if (n) wr(g, 'rgba(255,240,170,0.22)', x + 3, fy + 2, pw - 6, 7);
      // toldo listrado com bico
      for (let i = 0; i < pw; i += 5) {
        const c = (i / 5) % 2 ? '#f8fafc' : S.awn;
        wr(g, c, x + i, fy + 11, 5, 5); wr(g, c, x + i + 1, fy + 16, 3, 1);
      }
      wr(g, shadeHex(S.awn, -0.25), x, fy + 11, pw, 1);
      wr(g, 'rgba(0,0,0,0.2)', x, fy + 17, pw, 1);
      // vitrine (dois vidros) e porta de vidro
      const glass = n ? '#ffe29a' : '#a5cfe8';
      const dw = 13, dx = x + Math.floor(pw / 2) - 6, wy = fy + 18, wh = y - 3 - wy;
      wr(g, '#334155', x + 2, wy, pw - 4, wh);
      for (const [gx0, gx1] of [[x + 3, dx - 1], [dx + dw + 1, x + pw - 3]]) {
        wr(g, glass, gx0, wy + 1, gx1 - gx0, wh - 1);
        wr(g, n ? '#fff3b0' : '#d8ecf7', gx0 + 1, wy + 2, 3, 1);
        wr(g, 'rgba(255,255,255,0.35)', gx0 + 4, wy + 1, 2, wh - 1);
        wr(g, '#8b6b4a', gx0, y - 8, gx1 - gx0, 2);                 // prateleira de produtos
        for (let c = gx0 + 2; c < gx1 - 3; c += 5) wr(g, S.goods[(c >> 2) % S.goods.length], c, y - 11, 3, 3);
      }
      wr(g, '#1f2937', dx, wy, dw, wh + 3); wr(g, n ? '#fff3b0' : '#cfe6f3', dx + 1, wy + 1, dw - 2, wh + 1);
      wr(g, '#1f2937', dx + 6, wy + 1, 1, wh + 1); wr(g, '#f5b301', dx + 4, wy + 7, 1, 3); wr(g, '#f5b301', dx + 8, wy + 7, 1, 3);
      wr(g, '#64748b', x, y - 1, pw, 1);
      // ---- placa suspensa (bandeira) sobre a calçada, com a inicial da loja ----
      const bx = east ? x + pw : x - 8;
      wr(g, '#374151', east ? x + pw - 1 : x, fy + 6, 1, 3); wr(g, '#374151', bx, fy + 6, 8, 1);
      wr(g, '#1f2937', bx, fy + 7, 8, 11); wr(g, S.sign, bx + 1, fy + 8, 6, 9);
      drawPixelText(g, S.name[0], bx + 2, fy + 10, S.text);
      // ---- mobília na calçada ----
      const cx = east ? x + pw + 7 : x - 9;
      if (S.crates) {
        for (let i = 0; i < 3; i++) { const cy = y - 30 + i * 8; wr(g, '#a16207', cx - 2, cy, 5, 5); wr(g, S.goods[i % S.goods.length], cx - 1, cy, 3, 2); }
      } else if (['PADARIA', 'LANCHES', 'SORVETES', 'ACAI', 'PASTEL', 'SUSHI'].includes(S.name)) {
        softShadow(g, cx - 6, y - 6, 12, 3);
        wr(g, '#e5e7eb', cx - 1, y - 18, 2, 12); wr(g, '#9ca3af', cx - 4, y - 8, 8, 2);          // mesinha
        pxCircle(g, cx, y - 22, 7, S.awn); pxCircle(g, cx, y - 23, 6, shadeHex(S.awn, 0.15));    // ombrelone
        for (let i = -4; i <= 4; i += 4) wr(g, '#f8fafc', cx + i - 1, y - 27, 2, 8);
      } else {
        softShadow(g, cx - 5, y - 4, 10, 3);
        wr(g, '#9a4a2b', cx - 3, y - 8, 6, 5); wr(g, '#7a3a20', cx - 3, y - 4, 6, 1);              // vaso
        pxCircle(g, cx, y - 12, 4, '#2c6a34'); pxCircle(g, cx - 1, y - 13, 3, '#46913f');
        if (k % 2) { wr(g, '#f472b6', cx + 1, y - 14, 1, 1); wr(g, '#fde047', cx - 2, y - 12, 1, 1); }
      }
    },
    lights: (o, env) => env.night ? [{ x: o.x + o.pw / 2, y: o.y - 16, r: 34 }, { x: o.face === 'e' ? o.x + o.pw : o.x, y: o.y - o.pd / 2, r: 24 }] : [],
  },
  farmhouse: {
    init: (o) => { o.pw = (o.w || 6) * TILE; o.pd = 3 * TILE; o.x = o.tx * TILE + 8 - o.pw / 2; o.y = (o.ty + 1) * TILE; },
    box: (o) => [o.x, o.y - o.pd + 6, o.pw, o.pd - 6],
    draw: (g, o, env) => {
      const { x, y, pw, pd } = o;
      const wallH = 20;
      softShadow(g, x + 3, y - 1, pw, 4);
      wr(g, '#b07a4a', x, y - wallH, pw, wallH);
      for (let c = 2; c < pw; c += 4) wr(g, '#8f5e36', x + c, y - wallH, 1, wallH);
      wr(g, '#6e4426', x, y - 2, pw, 2);
      // varanda
      wr(g, '#7a4f2a', x + 2, y - 3, pw - 4, 3);
      for (let c = 4; c < pw - 2; c += 18) { wr(g, '#5b3a1f', x + c, y - wallH, 2, wallH - 2); }
      const doorX = x + Math.floor(pw / 2) - 4;
      wr(g, '#4a2c16', doorX, y - 15, 8, 13);
      drawWindow(g, x + 8, y - 14, 7, 6, env.night); drawWindow(g, x + pw - 15, y - 14, 7, 6, env.night);
      drawRoof(g, x - 4, y - pd - 6, pw + 8, pd + 6 - wallH + 4, o.roof || '#b5502f');
      wr(g, 'rgba(0,0,0,0.25)', x, y - wallH + 4, pw, 2);
      if (o.japanese) { wr(g, '#334155', x - 6, y - wallH - 2, 5, 2); wr(g, '#334155', x + pw + 1, y - wallH - 2, 5, 2); }
    },
    lights: (o, env) => env.night ? [{ x: o.x + o.pw / 2, y: o.y - 8, r: 30 }] : [],
  },
  // Igreja Matriz São José (fotos de drone e da fachada): duas torres quadradas com cúpula cinza e cruz,
  // fachada creme com frisos amarelos, frontão barroco com o mosaico de São José, escadaria dupla e a
  // coluna com a estátua do padroeiro em frente.
  church: {
    box: (o) => [o.x - 44, o.y - 30, 88, 30],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const cream = '#f4ead2', creamD = '#e3d3ad', gold = '#e9c46a', goldD = '#c9a24a', dome = '#8f9a94', domeD = '#6f7a75';
      const glass = n ? '#ffd66b' : '#4b5563';
      softShadow(g, x - 46, y - 2, 98, 4);
      // nave e telhado de barro atrás
      wr(g, '#c2553a', x - 34, y - 92, 68, 30);
      for (let r = 0; r < 30; r += 3) wr(g, '#a8442f', x - 34, y - 92 + r, 68, 1);
      wr(g, '#d9704f', x - 34, y - 92, 68, 2);
      // corpo da fachada
      wr(g, cream, x - 30, y - 64, 60, 40);
      wr(g, creamD, x - 30, y - 64, 60, 2);
      // frontão barroco com mosaico
      for (let i = 0; i < 12; i++) wr(g, i < 2 ? goldD : cream, x - 14 + Math.floor(i * 0.6), y - 76 + i, 28 - Math.floor(i * 1.2), 1);
      wr(g, cream, x - 16, y - 66, 32, 4);
      wr(g, goldD, x - 7, y - 75, 14, 12);
      wr(g, '#3b82c4', x - 6, y - 74, 12, 10); wr(g, '#f5b301', x - 2, y - 73, 4, 3); wr(g, '#8b5a2b', x - 2, y - 70, 4, 5); wr(g, '#fde68a', x - 5, y - 69, 2, 4);
      wr(g, '#f5b301', x, y - 80, 1, 5); wr(g, '#f5b301', x - 2, y - 78, 5, 1);
      // três janelas altas e porta em arco
      for (const wx of [x - 10, x - 1, x + 8]) { wr(g, goldD, wx - 1, y - 58, 4, 14); wr(g, glass, wx, y - 57, 2, 12); }
      wr(g, gold, x - 30, y - 42, 60, 2);
      wr(g, '#5b3a1f', x - 5, y - 38, 10, 14); pxCircle(g, x, y - 38, 5, '#5b3a1f'); wr(g, '#7a4f2a', x - 3, y - 38, 6, 14);
      // torres
      for (const tx of [x - 30, x + 16]) {
        wr(g, cream, tx, y - 100, 14, 76);
        wr(g, creamD, tx + 11, y - 100, 3, 76);
        for (const ry of [y - 100, y - 78, y - 54]) wr(g, gold, tx - 1, ry, 16, 2);
        wr(g, goldD, tx + 4, y - 96, 6, 12); pxCircle(g, tx + 7, y - 96, 3, goldD); wr(g, glass, tx + 5, y - 95, 4, 10);
        wr(g, goldD, tx + 4, y - 72, 6, 10); wr(g, glass, tx + 5, y - 71, 4, 8);
        // cúpula em sino
        wr(g, cream, tx + 1, y - 106, 12, 6);
        pxCircle(g, tx + 7, y - 108, 6, domeD); pxCircle(g, tx + 7, y - 109, 5, dome); wr(g, '#b7c1bb', tx + 4, y - 112, 2, 3);
        wr(g, domeD, tx + 6, y - 117, 2, 3);
        wr(g, '#f5b301', tx + 7, y - 124, 1, 8); wr(g, '#f5b301', tx + 5, y - 121, 5, 1);
      }
      // terraço com escadaria dupla
      wr(g, '#d8cbb0', x - 44, y - 24, 88, 14); wr(g, '#c7b894', x - 44, y - 24, 88, 1);
      for (const wx of [x - 24, x - 16, x + 12, x + 20]) wr(g, '#8b8478', wx, y - 20, 4, 5);
      wr(g, '#b9ab8e', x - 6, y - 20, 12, 10); wr(g, '#6b5a3f', x - 2, y - 17, 4, 7);
      for (let st = 0; st < 5; st++) {
        wr(g, st % 2 ? '#bdb6ab' : '#d6d0c6', x - 44 + st * 2, y - 10 + st * 2, 14, 2);
        wr(g, st % 2 ? '#bdb6ab' : '#d6d0c6', x + 30 - st * 2, y - 10 + st * 2, 14, 2);
      }
      wr(g, '#d6d0c6', x - 32, y - 2, 64, 2);
      // coluna com a estátua de São José
      wr(g, '#cfc8bb', x + 38, y - 26, 6, 24); wr(g, '#b8b0a2', x + 42, y - 26, 2, 24); wr(g, '#a8a29e', x + 36, y - 4, 10, 4);
      wr(g, '#e7e1d6', x + 39, y - 36, 4, 10); pxCircle(g, x + 41, y - 38, 2, '#e7e1d6');
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 50, r: 56 }, { x: o.x - 23, y: o.y - 96, r: 16 }, { x: o.x + 23, y: o.y - 96, r: 16 }] : [],
  },
  // Memorial da Imigração Japonesa (castelo) — reaproveita o castelo das fases
  castle: {
    box: (o) => [o.x - 52, o.y - 40, 104, 40],
    draw: (g, o, env) => drawCastle(g, o.x - 50, o.y, env.night, env.frame),
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 40, r: 90 }, { x: o.x + 59, y: o.y - 108, r: 10 }] : [],
  },
  antenna: { box: (o) => [o.x - 4, o.y - 4, 8, 4], draw: () => {} },
  // barreira invisível: só a caixa de colisão (mureta, corrimão, beirada) onde o desenho já mostra o obstáculo
  barreira: { box: (o) => [o.x, o.y, o.w, o.h], draw: () => {} },
  // Templo Budista Shoshinji (foto de drone, Rua Petrópolis 224): conjunto RECUADO atrás de um muro na
  // calçada (branco com faixas e base de pedras pretas de rejunte branco), escadaria vermelha e portão de
  // ferro; dentro, jardim, o sino (shōrō) num terraço vermelho no canto esquerdo, o salão com grande
  // telhado de barro de quatro águas, frontão creme e varanda com frontão menor; à direita, o anexo de
  // dois andares com portões vermelhos.
  shoshinji: {
    // Três caixas: salão (fundo) + muro esquerdo + muro direito. O vão de 22 px entre os muros
    // (x-35..x-13, desenho x0,75) é a escadaria vermelha, a única entrada pisável até o salão.
    box: (o) => [[o.x - 102, o.y - 90, 204, 66], [o.x - 102, o.y - 24, 67, 24], [o.x - 13, o.y - 24, 115, 24]],
    draw: (g, o, env) => {
      // desenhado em 3/4 do tamanho: no canvas 4x cada pixel vira 3 pixels exatos (continua nítido)
      g.save(); g.translate(o.x, o.y); g.scale(0.75, 0.75); g.translate(-o.x, -o.y);
      shoshinjiDraw(g, o, env);
      g.restore();
    },
    lights: (o, env) => env.night ? [{ x: o.x - 15, y: o.y - 60, r: 50 }, { x: o.x + 64, y: o.y - 52, r: 24 }] : [],
  },

  bell: { // sino do templo (shōrō): pavilhão de madeira escura com telhado de barro
    box: (o) => (o.hidden ? [o.x - 8, o.y - 4, 16, 4] : [o.x - 10, o.y - 6, 20, 6]),
    draw: (g, o) => {
      if (o.hidden) return;
      const { x, y } = o;
      wr(g, '#b5533a', x - 13, y - 5, 26, 5); wr(g, '#7a1f1f', x - 13, y - 5, 26, 1);
      for (const px of [x - 10, x + 8]) wr(g, '#3b2412', px, y - 28, 3, 23);
      wr(g, '#3b2412', x - 10, y - 28, 21, 2);
      for (let i = 0; i < 7; i++) wr(g, i === 0 ? '#cf6f52' : (i % 3 === 2 ? '#8f3d2a' : '#b5533a'), x - 17 + i, y - 36 + i, 34 - i * 2, 1);
      wr(g, '#f5f5f4', x - 19, y - 31, 4, 1); wr(g, '#f5f5f4', x + 15, y - 31, 4, 1);
      wr(g, '#a16207', x - 4, y - 25, 8, 11); wr(g, '#ca8a04', x - 3, y - 25, 2, 10); wr(g, '#713f12', x - 5, y - 15, 10, 2);
      wr(g, '#7a4f2a', x + 2, y - 19, 9, 2);
    },
  },
  // Igreja Tenrikyo Três Barras (fotos 16 e 17): salão baixo de paredes brancas com pilares cinza e janelões de
  // madeira, varanda com gradil sobre o piso vermelho, escadaria larga e, em cima, DOIS telhados de barro
  // curvos com pontas arrebitadas (o de baixo avança em beiral; o de cima é a grande cobertura com cumeeira
  // de ornamentos), com a placa "天理教" no frontão.
  tenrikyo: {
    box: (o) => [o.x - 62, o.y - 30, 124, 30],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const tile = o.roof || '#c9654e', tileD = shadeHex(tile, -0.2), tileL = shadeHex(tile, 0.18), tileDD = shadeHex(tile, -0.38);
      const grey = '#8a9097', greyD = '#5f656c', wall = '#f7f5ee', wallD = '#dcd7c9', wood = '#5b3a1f', woodL = '#7a4f2a';
      // telhado de barro: trapézio de cima para baixo, com beiral que se abre e vira para cima nas pontas
      const roof = (halfTop, halfBot, y0, h, flare) => {
        for (let i = 0; i < h; i++) {
          const t = h > 1 ? i / (h - 1) : 1;
          const half = Math.round(halfTop + (halfBot - halfTop) * Math.pow(t, 1.15)) + (i >= h - 3 ? (i - (h - 4)) * flare : 0);
          wr(g, i === 0 ? tileL : (i % 4 === 3 ? tileD : tile), x - half, y0 + i, half * 2, 1);
          if (i >= 2) for (let k = -12; k <= 12; k++) { const cx = k * 6; if (Math.abs(cx) < half - 1) wr(g, tileD, x + cx, y0 + i, 1, 1); }
        }
        const hb = halfBot + 2 * flare;
        wr(g, tileDD, x - hb, y0 + h, hb * 2, 1);
        wr(g, 'rgba(0,0,0,0.2)', x - hb + 3, y0 + h + 1, hb * 2 - 6, 2);
        for (const s of [-1, 1]) { wr(g, tileDD, s < 0 ? x - hb - 2 : x + hb, y0 + h - 4, 2, 3); wr(g, tileD, s < 0 ? x - hb - 1 : x + hb - 1, y0 + h - 6, 1, 2); }
      };
      softShadow(g, x - 62, y - 2, 126, 4);
      // piso vermelho (varanda) e escadaria larga no meio
      wr(g, '#b4533f', x - 58, y - 12, 116, 12); wr(g, '#c9654e', x - 58, y - 12, 116, 2); wr(g, '#8f3f2e', x - 58, y - 2, 116, 2);
      for (let st = 0; st < 4; st++) wr(g, st % 2 ? '#a14a37' : '#c45f49', x - 22 - st * 2, y - 10 + st * 2, 44 + st * 4, 2);
      // paredes brancas
      wr(g, wall, x - 52, y - 46, 104, 34); wr(g, wallD, x - 52, y - 14, 104, 2);
      // janelões de madeira com grade (dois de cada lado)
      for (const wx of [-46, -32, 22, 36]) {
        wr(g, wood, x + wx - 1, y - 40, 12, 22);
        wr(g, n ? '#ffe29a' : '#d9c7a0', x + wx, y - 39, 10, 20);
        wr(g, woodL, x + wx + 4, y - 39, 1, 20);
        for (let r = 5; r < 20; r += 5) wr(g, woodL, x + wx, y - 39 + r, 10, 1);
      }
      // entrada: porta dupla de madeira com bandeira em treliça
      wr(g, wood, x - 12, y - 42, 24, 30); wr(g, '#3b2412', x - 12, y - 42, 24, 2);
      for (let c = -10; c < 10; c += 3) wr(g, woodL, x + c, y - 40, 1, 4);
      wr(g, woodL, x - 10, y - 35, 9, 23); wr(g, woodL, x + 1, y - 35, 9, 23);
      wr(g, '#3b2412', x, y - 35, 1, 23); wr(g, '#f5b301', x - 3, y - 24, 1, 3); wr(g, '#f5b301', x + 2, y - 24, 1, 3);
      // pilares cinza
      for (const px of [-53, -17, 14, 50]) { wr(g, grey, x + px, y - 46, 4, 34); wr(g, greyD, x + px + 3, y - 46, 1, 34); }
      // gradil da varanda
      for (const [a, b] of [[-52, -24], [24, 52]]) {
        wr(g, '#e8e4d8', x + a, y - 21, b - a, 2); wr(g, '#c9c3b2', x + a, y - 19, b - a, 1);
        for (let c = a + 1; c < b; c += 4) wr(g, '#e8e4d8', x + c, y - 19, 1, 7);
      }
      // frontão de cima: parede branca com vigas e a placa
      wr(g, wall, x - 34, y - 70, 68, 14);
      wr(g, wood, x - 34, y - 70, 68, 1); wr(g, wood, x - 34, y - 62, 68, 1);
      for (let c = -30; c <= 30; c += 10) wr(g, wood, x + c, y - 70, 1, 14);
      wr(g, '#2b1d12', x - 13, y - 69, 26, 11); wr(g, '#d4af37', x - 13, y - 69, 26, 1); wr(g, '#d4af37', x - 13, y - 59, 26, 1);
      drawPixelText(g, '天理教', x - 9, y - 66, '#f5d77a');
      // telhado de baixo (beiral largo) e telhado de cima (grande cobertura)
      roof(34, 60, y - 58, 12, 1);
      roof(9, 46, y - 96, 26, 1);
      // cumeeira: capa escura, pontas douradas e ornamentos cruzados
      wr(g, tileDD, x - 12, y - 98, 24, 3); wr(g, tileD, x - 12, y - 98, 24, 1);
      for (const sx of [-13, 12]) { wr(g, '#e7c65a', x + sx, y - 100, 3, 5); wr(g, '#f8fafc', x + sx + 1, y - 106, 1, 6); wr(g, '#f8fafc', x + sx - 1, y - 104, 1, 3); wr(g, '#f8fafc', x + sx + 3, y - 104, 1, 3); }
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 24, r: 56 }, { x: o.x - 32, y: o.y - 28, r: 20 }, { x: o.x + 32, y: o.y - 28, r: 20 }] : [],
  },
  // Templo Budista Nitirem Chu Jionim (Nichiren). SEM foto pública confiável: é um desenho no estilo de um
  // templo Nichiren de bairro (não uma reprodução fiel) — trocar quando houver referência. Salão de paredes
  // creme com vigas escuras e dois janelões em arco (katōmado), porta de treliça, varanda de madeira com
  // pontas douradas, plataforma de pedra, dois telhados de telha cinza com pontas arrebitadas e
  // ornamentos (onigawara) na cumeeira, frontão curvo (karahafu) sobre a entrada, a placa "日蓮宗" e dois
  // estandartes do Daimoku (南無妙法蓮華経) ladeando o templo.
  nitirem: {
    box: (o) => [o.x - 56, o.y - 30, 112, 30],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const roofC = '#4a515d', roofL = '#7a8494', roofD = '#2f353e', roofDD = '#1a1d23';
      const wood = '#5b3a1f', woodL = '#7a4f2a', woodD = '#3b2412', cream = '#f3ead7', creamD = '#d9cdb0', gold = '#d4af37';
      const stone = '#a8a29e', stoneL = '#d6d3d1', stoneD = '#8a847d', paper = n ? '#ffe29a' : '#efe6cf';
      // telhado de telha cinza: trapézio com beiral que se abre e vira para cima nas pontas
      const roof = (halfTop, halfBot, y0, h, flare) => {
        for (let i = 0; i < h; i++) {
          const t = h > 1 ? i / (h - 1) : 1;
          const half = Math.round(halfTop + (halfBot - halfTop) * Math.pow(t, 1.15)) + (i >= h - 3 ? (i - (h - 4)) * flare : 0);
          wr(g, i === 0 ? roofL : (i % 4 === 3 ? roofD : roofC), x - half, y0 + i, half * 2, 1);
          if (i >= 2) for (let k = -12; k <= 12; k++) { const cx = k * 5; if (Math.abs(cx) < half - 1) wr(g, roofD, x + cx, y0 + i, 1, 1); }
        }
        const hb = halfBot + 2 * flare;
        wr(g, roofDD, x - hb, y0 + h, hb * 2, 1);
        wr(g, '#f3ead7', x - hb + 2, y0 + h - 1, hb * 2 - 4, 1);                     // friso branco do beiral
        wr(g, 'rgba(0,0,0,0.2)', x - hb + 3, y0 + h + 1, hb * 2 - 6, 2);
        for (const s of [-1, 1]) { wr(g, roofDD, s < 0 ? x - hb - 2 : x + hb, y0 + h - 4, 2, 3); wr(g, roofD, s < 0 ? x - hb - 1 : x + hb - 1, y0 + h - 6, 1, 2); }
      };
      // estandarte vertical do Daimoku (texto na vertical)
      const banner = (bx, h, str) => {
        wr(g, woodD, bx, y - h - 3, 1, h + 3); wr(g, woodD, bx - 1, y - h - 3, 10, 1);
        wr(g, '#f8fafc', bx + 1, y - h - 2, 8, h - 4); wr(g, '#cbd5e1', bx + 8, y - h - 2, 1, h - 4);
        let r = 0; for (const ch of str) { drawPixelText(g, ch, bx + 2, y - h + r * 7, '#111827'); r++; }
        wr(g, '#dc2626', bx + 1, y - 6, 8, 1);
      };
      softShadow(g, x - 56, y - 2, 114, 4);
      // plataforma de pedra com degraus no meio
      wr(g, stone, x - 54, y - 12, 108, 12); wr(g, stoneL, x - 54, y - 12, 108, 2); wr(g, stoneD, x - 54, y - 2, 108, 2);
      wr(g, stoneD, x - 54, y - 7, 108, 1);
      for (let c = -50; c < 52; c += 9) { wr(g, stoneD, x + c, y - 10, 1, 3); wr(g, stoneD, x + c + 4, y - 6, 1, 4); }
      for (let st = 0; st < 5; st++) wr(g, st % 2 ? '#b8b2ab' : '#cfcac4', x - 14 - st * 2, y - 10 + st * 2, 28 + st * 4, 2);
      // paredes de reboco creme
      wr(g, cream, x - 44, y - 46, 88, 34); wr(g, creamD, x - 44, y - 14, 88, 2);
      // janelões em arco (katōmado)
      for (const wx of [-41, 17]) {
        wr(g, wood, x + wx - 1, y - 41, 26, 24);
        wr(g, paper, x + wx, y - 38, 24, 20);
        for (let i = 0; i < 5; i++) { wr(g, cream, x + wx - 1, y - 41 + i, 5 - i, 1); wr(g, cream, x + wx + 24 - (4 - i), y - 41 + i, 5 - i, 1); }
        wr(g, wood, x + wx + 4, y - 40, 16, 1); wr(g, wood, x + wx + 2, y - 39, 20, 1);
        for (let c = 4; c < 24; c += 5) wr(g, '#b8a27e', x + wx + c, y - 38, 1, 20);
        for (let r = 5; r < 20; r += 5) wr(g, '#b8a27e', x + wx, y - 38 + r, 24, 1);
      }
      // porta de correr de treliça, com puxadores dourados
      wr(g, woodD, x - 12, y - 43, 24, 31); wr(g, wood, x - 11, y - 42, 22, 30);
      wr(g, paper, x - 10, y - 40, 9, 27); wr(g, paper, x + 1, y - 40, 9, 27);
      for (let r = 4; r < 27; r += 5) { wr(g, '#b8a27e', x - 10, y - 40 + r, 9, 1); wr(g, '#b8a27e', x + 1, y - 40 + r, 9, 1); }
      wr(g, '#b8a27e', x - 6, y - 40, 1, 27); wr(g, '#b8a27e', x + 5, y - 40, 1, 27);
      wr(g, woodD, x, y - 40, 1, 27); wr(g, gold, x - 3, y - 28, 2, 3); wr(g, gold, x + 1, y - 28, 2, 3);
      // pilares de madeira escura
      for (const px of [-46, -14, 11, 43]) { wr(g, wood, x + px, y - 46, 3, 34); wr(g, woodD, x + px + 2, y - 46, 1, 34); }
      // varanda de madeira com pontas douradas
      for (const [a, b] of [[-52, -16], [16, 52]]) {
        wr(g, woodD, x + a, y - 21, b - a, 2); wr(g, wood, x + a, y - 19, b - a, 1);
        for (let c = a + 2; c < b; c += 4) wr(g, wood, x + c, y - 18, 1, 6);
        wr(g, gold, x + a, y - 24, 2, 3); wr(g, gold, x + b - 2, y - 24, 2, 3);
      }
      // frontão de cima: parede creme com vigas e a placa do templo
      wr(g, cream, x - 34, y - 66, 68, 14);
      wr(g, woodD, x - 34, y - 66, 68, 1); wr(g, woodD, x - 34, y - 53, 68, 1);
      for (let c = -33; c <= 33; c += 11) wr(g, wood, x + c, y - 66, 1, 14);
      wr(g, woodD, x - 12, y - 65, 24, 11); wr(g, gold, x - 12, y - 65, 24, 1); wr(g, gold, x - 12, y - 55, 24, 1);
      drawPixelText(g, '日蓮宗', x - 9, y - 62, '#f5d77a');
      // telhado de baixo (beiral largo) e telhado de cima (grande cobertura)
      roof(36, 56, y - 54, 10, 1);
      roof(8, 44, y - 92, 26, 1);
      // cumeeira com ornamentos (onigawara) dourados nas pontas
      wr(g, roofDD, x - 10, y - 94, 20, 3); wr(g, roofD, x - 10, y - 94, 20, 1);
      for (const sx of [-14, 11]) { wr(g, roofDD, x + sx, y - 99, 4, 7); wr(g, gold, x + sx + 1, y - 98, 2, 2); wr(g, roofD, x + sx + (sx < 0 ? -1 : 4), y - 101, 1, 3); }
      // frontão curvo (karahafu) sobre a entrada, com o enfeite dourado pendurado
      for (let i = 0; i < 10; i++) {
        const half = 7 + i * 2;
        wr(g, cream, x - half, y - 61 + i, half * 2, 1);
        wr(g, roofD, x - half, y - 61 + i, 2, 1); wr(g, roofD, x + half - 2, y - 61 + i, 2, 1);
      }
      wr(g, roofL, x - 7, y - 63, 14, 2); wr(g, roofC, x - 12, y - 62, 24, 1);
      wr(g, roofDD, x - 9, y - 64, 18, 1);
      wr(g, gold, x - 1, y - 58, 3, 5); wr(g, '#a8841f', x, y - 56, 1, 3);
      // estandartes do Daimoku ao lado
      banner(x + 46, 52, '南無妙法蓮華経');
      banner(x - 55, 40, '日蓮大聖人');
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 24, r: 52 }, { x: o.x - 28, y: o.y - 28, r: 20 }, { x: o.x + 28, y: o.y - 28, r: 20 }] : [],
  },
  // Colégio Estadual de Educação Profissional Profª Maria Lydia Cescatto Bomtempo + Agência Vale do Sol
  // (fotos de drone): prédio largo de fachada branca com letreiro vermelho e faixa vermelha na base,
  // entrada de vidro no meio, logo do CEEP à direita; atrás, galpão comprido com teto em arco.
  ceep: {
    box: (o) => [o.x - 120, o.y - 52, 240, 52],
    draw: (g, o, env) => {
      const x = o.x, y = o.y, n = env.night;
      const red = '#c8102e', redD = '#9f0d24';
      softShadow(g, x - 120, y - 2, 244, 4);
      // galpão de trás com teto em arco (claraboia)
      wr(g, '#e5e7eb', x - 44, y - 132, 88, 70);
      for (let r = 0; r < 70; r++) {
        const k = Math.sin((r / 70) * Math.PI);
        wr(g, k > 0.92 ? '#f8fafc' : (r % 6 < 3 ? '#cfd4dc' : '#bfc5ce'), x - 40, y - 130 + r, 80, 1);
      }
      for (let c = -40; c < 40; c += 8) wr(g, '#aeb4bd', x + c, y - 130, 1, 70);
      wr(g, '#9ca3af', x - 44, y - 62, 88, 2);
      // blocos brancos laterais ao fundo
      for (const bx of [x - 112, x + 56]) {
        wr(g, '#f1f5f9', bx, y - 92, 56, 30); wr(g, '#cbd5e1', bx, y - 92, 56, 3);
        for (let c = 6; c < 52; c += 10) drawWindow(g, bx + c, y - 82, 5, 5, n);
        wr(g, red, bx, y - 64, 56, 2);
      }
      // laje do prédio da frente
      wr(g, '#9ca3af', x - 120, y - 64, 240, 14);
      for (let r = 0; r < 14; r += 3) wr(g, '#8b929e', x - 120, y - 64 + r, 240, 1);
      wr(g, '#d1d5db', x - 120, y - 64, 240, 2);
      // fachada branca
      wr(g, '#f8fafc', x - 120, y - 50, 240, 50);
      wr(g, '#e2e8f0', x + 116, y - 50, 4, 50);
      // letreiro vermelho contínuo
      wr(g, '#ffffff', x - 112, y - 47, 196, 9);
      drawPixelText(g, 'CENTRO ESTADUAL DE EDUCACAO PROFISSIONAL', x - 110, y - 45, red);

      // placa da Agência Vale do Sol no galpão dos fundos
      wr(g, '#0b3d6e', x - 39, y - 107, 78, 26); wr(g, '#ffffff', x - 38, y - 106, 76, 24);
      wr(g, '#f5b301', x - 38, y - 106, 76, 2);
      pxCircle(g, x - 28, y - 93, 7, '#f5b301'); pxCircle(g, x - 28, y - 93, 5, '#fcd34d');
      for (let a = 0; a < 8; a++) { const an = a * Math.PI / 4; wr(g, '#f5b301', Math.round(x - 28 + Math.cos(an) * 9), Math.round(y - 93 + Math.sin(an) * 9), 1, 1); }
      drawPixelText(g, 'AGENCIA', x - 16, y - 100, '#c8102e');
      drawPixelText(g, 'VALE DO SOL', x - 16, y - 92, '#0b3d6e');
      // janelas em fita
      for (let c = -110; c < 70; c += 14) { if (Math.abs(c) < 26) continue; drawWindow(g, x + c, y - 33, 9, 8, n); }
      // entrada de vidro central com marquise
      wr(g, '#e5e7eb', x - 24, y - 26, 48, 4); wr(g, red, x - 24, y - 22, 48, 2);
      wr(g, '#1f2937', x - 20, y - 20, 40, 20);
      for (let c = -18; c < 18; c += 9) wr(g, n ? '#ffe29a' : '#6b8aa8', x + c, y - 18, 8, 18);
      // faixa vermelha na base
      wr(g, red, x - 120, y - 7, 240, 7); wr(g, redD, x - 120, y - 1, 240, 1);
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 10, r: 64 }, { x: o.x - 80, y: o.y - 20, r: 34 }, { x: o.x + 80, y: o.y - 20, r: 34 }] : [],
  },
  fountain: {
    box: (o) => [o.x - 15, o.y - 14, 30, 14],
    draw: (g, o, env) => {
      const { x, y } = o; const f = env.frame;
      pxEllipse(g, x, y - 7, 16, 8, '#9ca3af');
      pxEllipse(g, x, y - 8, 15, 7, '#cbd5e1');
      pxEllipse(g, x, y - 8, 13, 5, '#3b82c4');
      pxEllipse(g, x, y - 9, 10, 3, '#5a9ad6');
      wr(g, '#e2e8f0', x - 2, y - 20, 4, 12); wr(g, '#94a3b8', x + 1, y - 20, 1, 12);
      pxEllipse(g, x, y - 20, 5, 2, '#cbd5e1');
      for (let i = 0; i < 8; i++) {
        const ph = (f * 0.06 + i / 8) % 1;
        const dx = Math.cos((i / 8) * Math.PI * 2) * ph * 9, dy = -8 * Math.sin(ph * Math.PI) - 20 + ph * 10;
        wr(g, '#e0f2fe', Math.round(x + dx), Math.round(y + dy), 1, 1);
      }
      wr(g, '#f0f9ff', x, y - 27 - (f % 20 < 10 ? 1 : 0), 1, 6);
    },
    act: 'fountain',
  },
  bench: {
    box: (o) => [o.x - 8, o.y - 5, 16, 5],
    draw: (g, o) => { wr(g, '#3f3f46', o.x - 7, o.y - 4, 2, 4); wr(g, '#3f3f46', o.x + 5, o.y - 4, 2, 4); wr(g, '#9a5a2c', o.x - 8, o.y - 7, 16, 3); wr(g, '#c08050', o.x - 8, o.y - 7, 16, 1); wr(g, '#7a4520', o.x - 8, o.y - 11, 16, 2); },
  },
  lamp: {
    box: (o) => [o.x - 2, o.y - 3, 4, 3],
    draw: (g, o, env) => {
      wr(g, '#1e293b', o.x - 2, o.y - 3, 4, 3); wr(g, '#334155', o.x - 1, o.y - 24, 2, 22);
      wr(g, '#334155', o.x - 1, o.y - 25, 6, 2);
      wr(g, env.night ? '#fde68a' : '#cbd5e1', o.x + 2, o.y - 24, 4, 3);
    },
    lights: (o, env) => env.night ? [{ x: o.x + 4, y: o.y - 14, r: 34 }] : [],
  },
  // Poste da Avenida Rio de Janeiro (vídeo): coluna vermelha com braço curto e DUAS luminárias redondas
  // lado a lado, que lembram lanternas japonesas
  avlamp: {
    box: (o) => [o.x - 2, o.y - 3, 4, 3],
    draw: (g, o, env) => {
      const { x, y } = o, n = env.night;
      wr(g, '#7f1d1d', x - 2, y - 3, 4, 3);
      wr(g, '#c8102e', x - 1, y - 30, 2, 28);
      wr(g, '#c8102e', x - 6, y - 31, 12, 2); wr(g, '#9f0d24', x - 1, y - 30, 1, 28);
      for (const dx of [-5, 5]) {
        wr(g, '#c8102e', x + dx - 1, y - 33, 2, 2);
        pxCircle(g, x + dx, y - 37, 3, n ? '#fff7d6' : '#f1f5f9');
        wr(g, n ? '#ffffff' : '#cbd5e1', x + dx - 1, y - 39, 2, 2);
        wr(g, '#9f0d24', x + dx - 2, y - 41, 4, 1);
      }
    },
    lights: (o, env) => env.night ? [{ x: o.x - 5, y: o.y - 37, r: 30 }, { x: o.x + 5, y: o.y - 37, r: 30 }] : [],
  },
  // Semáforo de cruzamento (luz muda com o relógio do jogo)
  semaforo: {
    box: (o) => [o.x - 2, o.y - 3, 4, 3],
    draw: (g, o, env) => {
      const { x, y } = o;
      const ph = Math.floor((env.frame || 0) / 180 + (o.tx + o.ty)) % 3; // verde, amarelo, vermelho
      wr(g, '#1f2937', x - 1, y - 28, 2, 26); wr(g, '#111827', x - 2, y - 3, 4, 3);
      wr(g, '#1f2937', x - 1, y - 29, 9, 2);
      wr(g, '#0f172a', x + 5, y - 40, 7, 18);
      wr(g, ph === 2 ? '#ef4444' : '#4b1c1c', x + 6, y - 39, 5, 4);
      wr(g, ph === 1 ? '#facc15' : '#4a3f12', x + 6, y - 34, 5, 4);
      wr(g, ph === 0 ? '#22c55e' : '#123d22', x + 6, y - 29, 5, 4);
    },
    lights: (o, env) => env.night ? [{ x: o.x + 8, y: o.y - 32, r: 10 }] : [],
  },
  toro: {
    box: (o) => [o.x - 3, o.y - 3, 7, 3],
    draw: (g, o, env) => drawPixelMatrix(g, TORO, o.x - 3, o.y - 12, false, env.night ? null : TORO_OFF),
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 7, r: 24 }] : [],
  },
  torii: {
    box: null,
    draw: (g, o) => {
      const { x, y } = o;
      // Quatro pilares e travessas vermelhas, com lanternas laterais pequenas sobre o lago.
      wr(g, 'rgba(8,32,38,0.42)', x - 25, y - 2, 50, 4);
      wr(g, '#8f241f', x - 17, y - 31, 4, 31); wr(g, '#8f241f', x + 13, y - 31, 4, 31);
      wr(g, '#d0302a', x - 22, y - 33, 4, 33); wr(g, '#d0302a', x + 18, y - 33, 4, 33);
      wr(g, '#a92320', x - 25, y - 36, 50, 4); wr(g, '#df3930', x - 29, y - 39, 58, 4);
      wr(g, '#f05a45', x - 25, y - 39, 50, 1); wr(g, '#8f241f', x - 23, y - 32, 46, 2);
      for (const dx of [-34, 34]) {
        wr(g, '#8c2b25', x + dx - 3, y - 20, 6, 2); wr(g, '#bb342c', x + dx - 2, y - 18, 4, 8);
        wr(g, '#f4d88c', x + dx - 1, y - 17, 2, 5); wr(g, '#78211d', x + dx - 3, y - 10, 6, 2);
      }
    },
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 30, r: 40 }] : [],
  },
  busstop: {
    box: (o) => [o.x - 9, o.y - 5, 18, 5],
    draw: (g, o) => {
      const { x, y } = o;
      softShadow(g, x - 9, y - 2, 20, 3);
      wr(g, '#64748b', x - 9, y - 20, 2, 20); wr(g, '#64748b', x + 7, y - 20, 2, 20);
      wr(g, '#cfe8ff', x - 7, y - 18, 14, 10); wr(g, '#9cc9e8', x - 7, y - 18, 14, 1);
      wr(g, '#9a5a2c', x - 7, y - 7, 14, 2);
      wr(g, '#0055a4', x - 11, y - 24, 22, 5); wr(g, '#f5b301', x - 11, y - 20, 22, 1);
      wr(g, '#334155', x + 10, y - 26, 1, 26); wr(g, '#f5b301', x + 8, y - 30, 6, 6); wr(g, '#0055a4', x + 9, y - 29, 4, 4);
    },
    act: 'bus',
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 14, r: 18 }] : [],
  },
  plaque: {
    box: (o) => [o.x - 4, o.y - 3, 8, 3],
    draw: (g, o) => {
      wr(g, '#5b3a1f', o.x - 1, o.y - 9, 2, 9);
      wr(g, '#3b2412', o.x - 7, o.y - 17, 14, 9); wr(g, '#d4b483', o.x - 6, o.y - 16, 12, 7);
      wr(g, '#7a5a3a', o.x - 4, o.y - 14, 8, 1); wr(g, '#7a5a3a', o.x - 4, o.y - 12, 6, 1);
    },
    act: 'read',
  },
  board: { // quadro de missões
    box: (o) => [o.x - 10, o.y - 4, 20, 4],
    draw: (g, o) => {
      const { x, y } = o;
      wr(g, '#5b3a1f', x - 9, y - 22, 2, 22); wr(g, '#5b3a1f', x + 7, y - 22, 2, 22);
      wr(g, '#7a4f2a', x - 11, y - 24, 22, 15); wr(g, '#9a6a3a', x - 10, y - 23, 20, 13);
      wr(g, '#3b2412', x - 12, y - 26, 24, 3);
      const notes = ['#fef3c7', '#fde68a', '#fecaca', '#bfdbfe', '#d9f99d'];
      for (let i = 0; i < 5; i++) { wr(g, notes[i], x - 9 + (i % 3) * 6, y - 22 + Math.floor(i / 3) * 6, 5, 5); wr(g, '#dc2626', x - 7 + (i % 3) * 6, y - 22 + Math.floor(i / 3) * 6, 1, 1); }
      pxCircle(g, x + 10, y - 26, 3, '#e11d48'); wr(g, '#fff', x + 9, y - 27, 1, 1);
    },
    act: 'board',
  },
  totem: { // totem do ranking
    box: (o) => [o.x - 6, o.y - 4, 12, 4],
    draw: (g, o, env) => {
      const { x, y } = o;
      wr(g, '#002a5c', x - 6, y - 30, 12, 30); wr(g, '#0055a4', x - 5, y - 29, 10, 28);
      wr(g, '#f5b301', x - 6, y - 30, 12, 2);
      wr(g, env.night ? '#bfe3ff' : '#9cc9e8', x - 4, y - 25, 8, 9);
      wr(g, '#f5b301', x - 2, y - 23, 4, 3); wr(g, '#f5b301', x - 1, y - 20, 2, 2); wr(g, '#f5b301', x - 2, y - 18, 4, 1);
      wr(g, '#ffd84d', x - 4, y - 12, 8, 1); wr(g, '#ffd84d', x - 4, y - 9, 6, 1); wr(g, '#ffd84d', x - 4, y - 6, 7, 1);
    },
    act: 'totem',
    lights: (o, env) => env.night ? [{ x: o.x, y: o.y - 18, r: 18 }] : [],
  },
  watertower: {
    box: (o) => [o.x - 8, o.y - 6, 16, 6],
    draw: (g, o) => {
      const { x, y } = o;
      softShadow(g, x - 4, y - 2, 20, 3);
      wr(g, '#cbd5e1', x - 3, y - 50, 6, 50); wr(g, '#94a3b8', x + 1, y - 50, 2, 50);
      wr(g, '#e2e8f0', x - 10, y - 66, 20, 16); wr(g, '#94a3b8', x + 5, y - 66, 5, 16); wr(g, '#f1f5f9', x - 10, y - 66, 20, 2);
      wr(g, '#0055a4', x - 10, y - 58, 20, 2);
    },
  },
  hay: {
    box: (o) => [o.x - 6, o.y - 5, 12, 5],
    draw: (g, o) => { pxEllipse(g, o.x, o.y - 6, 7, 6, '#c9a227'); pxEllipse(g, o.x - 1, o.y - 7, 5, 4, '#e6c24a'); wr(g, '#a07d12', o.x - 6, o.y - 6, 12, 1); },
  },
  bale: { // fardo de algodão
    box: (o) => [o.x - 8, o.y - 6, 16, 6],
    draw: (g, o) => { wr(g, '#cbd5e1', o.x - 8, o.y - 12, 16, 12); wr(g, '#f8fafc', o.x - 8, o.y - 12, 16, 4); wr(g, '#94a3b8', o.x - 8, o.y - 7, 16, 1); wr(g, '#94a3b8', o.x - 2, o.y - 12, 1, 12); },
  },
  tractor: {
    box: (o) => [o.x - 12, o.y - 8, 24, 8],
    draw: (g, o) => {
      const { x, y } = o;
      softShadow(g, x - 12, y - 2, 26, 3);
      wr(g, '#c62828', x - 10, y - 14, 20, 8); wr(g, '#e53935', x - 10, y - 14, 20, 2);
      wr(g, '#1f2937', x + 1, y - 24, 9, 10); wr(g, '#9cc9e8', x + 2, y - 23, 7, 5);
      wr(g, '#374151', x - 8, y - 18, 2, 4);
      pxCircle(g, x + 6, y - 6, 6, '#1f2937'); pxCircle(g, x + 6, y - 6, 3, '#f5b301');
      pxCircle(g, x - 7, y - 4, 4, '#1f2937'); pxCircle(g, x - 7, y - 4, 2, '#f5b301');
    },
  },
  greenhouse: { // estufa do rancho
    box: (o) => [o.x - 28, o.y - 20, 56, 20],
    draw: (g, o) => {
      const { x, y } = o;
      softShadow(g, x - 26, y - 2, 58, 3);
      wr(g, '#d1e7dd', x - 28, y - 22, 56, 22);
      for (let c = 0; c < 56; c += 7) wr(g, '#94b8a8', x - 28 + c, y - 22, 1, 22);
      for (let r = 0; r < 12; r++) wr(g, r < 2 ? '#f1f8f4' : '#e3f1ea', x - 28 + r, y - 34 + r, 56 - r * 2, 1);
      for (let k = 0; k < 6; k++) pxCircle(g, x - 22 + k * 9, y - 8, 2, '#3f8f6f');
      wr(g, '#6b8f80', x - 4, y - 14, 8, 14);
    },
  },
  pots: {
    box: (o) => [o.x - 8, o.y - 4, 16, 4],
    draw: (g, o) => {
      for (let i = 0; i < 3; i++) {
        const px = o.x - 7 + i * 6;
        wr(g, '#b45309', px, o.y - 5, 5, 5); wr(g, '#d97706', px, o.y - 5, 5, 1);
        const col = ['#4aa37a', '#7fbf7f', '#a3c46a'][i];
        pxCircle(g, px + 2, o.y - 7, 2, col); wr(g, i === 1 ? '#f472b6' : '#d4f0c8', px + 2, o.y - 9, 1, 1);
      }
    },
  },
  cactus: {
    box: (o) => [o.x - 3, o.y - 3, 6, 3],
    draw: (g, o) => { wr(g, '#2f7d4a', o.x - 2, o.y - 16, 4, 16); wr(g, '#4aa36a', o.x - 1, o.y - 16, 1, 15); wr(g, '#2f7d4a', o.x - 6, o.y - 11, 3, 2); wr(g, '#2f7d4a', o.x - 6, o.y - 14, 2, 4); wr(g, '#2f7d4a', o.x + 3, o.y - 9, 3, 2); wr(g, '#2f7d4a', o.x + 4, o.y - 12, 2, 4); wr(g, '#f472b6', o.x - 1, o.y - 18, 2, 2); },
  },
  fence: {
    init: (o) => { o.pw = (o.w || 1) * TILE; o.x = o.tx * TILE; },
    box: (o) => [o.x, o.y - 4, o.pw, 4],
    draw: (g, o) => {
      wr(g, '#7a4f2a', o.x, o.y - 9, o.pw, 2); wr(g, '#7a4f2a', o.x, o.y - 5, o.pw, 2);
      for (let c = 1; c < o.pw; c += 8) { wr(g, '#5b3a1f', o.x + c, o.y - 11, 2, 11); }
    },
  },
  // Parquinho do Parque Ikeda (fotos 28 e 29): torre-foguete amarela com cone vermelho, escorregadores
  // azul e amarelo, tubo laranja e gangorras.
  playground: {
    box: (o) => [o.x - 20, o.y - 8, 40, 8],
    draw: (g, o) => {
      const { x, y } = o;
      softShadow(g, x - 22, y - 2, 46, 4);
      // gangorras
      wr(g, '#2563eb', x - 30, y - 4, 2, 4); wr(g, '#facc15', x - 36, y - 6, 14, 2); pxCircle(g, x - 36, y - 8, 2, '#facc15'); pxCircle(g, x - 23, y - 6, 2, '#facc15');
      // escorregador azul em espiral (à esquerda)
      for (let i = 0; i < 10; i++) wr(g, '#2563eb', x - 18 + Math.round(Math.sin(i * 0.7) * 3), y - 26 + i * 2, 6, 2);
      // torre-foguete
      wr(g, '#1e3a8a', x - 7, y - 10, 12, 10); wr(g, '#dc2626', x - 8, y - 4, 3, 4); wr(g, '#dc2626', x + 3, y - 4, 3, 4);
      wr(g, '#facc15', x - 6, y - 34, 10, 24); wr(g, '#eab308', x + 2, y - 34, 2, 24);
      wr(g, '#78350f', x - 2, y - 28, 2, 3); wr(g, '#78350f', x - 2, y - 20, 2, 3);
      pxTri(g, x - 1, y - 46, 12, '#dc2626'); wr(g, '#b91c1c', x - 1, y - 46, 1, 12);
      // passarela e casinha verde
      wr(g, '#1e40af', x + 4, y - 22, 12, 2); wr(g, '#93c5fd', x + 5, y - 26, 10, 1);
      wr(g, '#b91c1c', x + 15, y - 30, 2, 30); wr(g, '#b91c1c', x + 25, y - 30, 2, 30);
      for (let i = 0; i < 5; i++) wr(g, i % 2 ? '#16a34a' : '#22c55e', x + 13 + i, y - 36 + i, 16 - i * 2, 1);
      // tubo laranja e escorregador amarelo
      pxCircle(g, x + 20, y - 8, 6, '#f97316'); pxCircle(g, x + 20, y - 8, 4, '#16a34a'); pxCircle(g, x + 20, y - 8, 3, '#fb923c');
      for (let i = 0; i < 12; i++) wr(g, '#facc15', x + 26 + i, y - 22 + i * 2 - Math.floor(i / 2), 4, 2);
    },
  },
  hoop: { // tabela de basquete
    box: (o) => [o.x - 2, o.y - 3, 4, 3],
    draw: (g, o) => {
      const { x, y } = o;
      wr(g, '#475569', x, y - 30, 2, 30);
      wr(g, '#f8fafc', x - 2, y - 34, 10, 8); wr(g, '#e11d48', x + 1, y - 31, 4, 3); wr(g, '#f8fafc', x + 2, y - 30, 2, 1);
      wr(g, '#f97316', x + 8, y - 28, 5, 1); wr(g, '#e2e8f0', x + 9, y - 27, 3, 3);
    },
  },
  minitorii: { // pequeno torii vermelho sobre o calçadão (fotos 24 e 27)
    box: null,
    draw: (g, o) => {
      const { x, y } = o;
      wr(g, '#d62828', x - 8, y - 22, 2, 22); wr(g, '#d62828', x + 6, y - 22, 2, 22);
      wr(g, '#d62828', x - 11, y - 24, 22, 2); wr(g, '#a81d1d', x - 11, y - 22, 22, 1);
      wr(g, '#d62828', x - 8, y - 18, 16, 2);
      wr(g, '#f8fafc', x - 9, y - 26, 2, 2); wr(g, '#f8fafc', x + 7, y - 26, 2, 2);
    },
  },
  redpost: { // postinho vermelho da beira do lago
    box: null,
    draw: (g, o) => { wr(g, '#d62828', o.x - 1, o.y - 9, 2, 9); wr(g, '#f87171', o.x - 1, o.y - 9, 1, 2); },
  },
  goal: {
    box: null,
    draw: (g, o) => { wr(g, '#f8fafc', o.x - 1, o.y - 30, 2, 30); wr(g, '#f8fafc', o.x - 1, o.y - 30, o.flip ? -6 : 6, 2); wr(g, 'rgba(255,255,255,0.4)', o.flip ? o.x - 6 : o.x, o.y - 28, 6, 28); },
  },
  gym: { // aparelhos de ginástica da praça
    box: (o) => [o.x - 8, o.y - 4, 16, 4],
    draw: (g, o) => { wr(g, '#f5b301', o.x - 8, o.y - 18, 2, 18); wr(g, '#f5b301', o.x + 6, o.y - 18, 2, 18); wr(g, '#0055a4', o.x - 8, o.y - 18, 16, 2); wr(g, '#0055a4', o.x - 4, o.y - 10, 8, 2); },
  },
  flag: {
    box: (o) => [o.x - 1, o.y - 2, 3, 2],
    draw: (g, o, env) => {
      wr(g, '#cbd5e1', o.x, o.y - 40, 1, 40);
      const wave = Math.floor(env.frame / 12) % 2;
      const c = o.colors || ['#16a34a', '#f5b301'];
      wr(g, c[0], o.x + 1, o.y - 40, 12, 8); wr(g, c[1], o.x + 4, o.y - 38 + wave, 6, 4);
    },
  },
  car: {
    box: (o) => (o.parked ? null : [o.x - 9, o.y - 8, 18, 8]),
    draw: (g, o) => {
      const { x, y } = o; const c = o.color || '#dc2626';
      softShadow(g, x - 9, y - 2, 20, 3);
      wr(g, c, x - 9, y - 12, 18, 10); wr(g, shadeHex(c, -0.25), x - 9, y - 4, 18, 2);
      wr(g, '#bfe3ff', x - 6, y - 16, 12, 5); wr(g, c, x - 7, y - 17, 14, 2);
      wr(g, '#111827', x - 8, y - 3, 4, 3); wr(g, '#111827', x + 4, y - 3, 4, 3);
    },
  },
  schoolbus: {
    box: (o) => [o.x - 22, o.y - 10, 44, 10],
    draw: (g, o) => {
      const { x, y } = o;
      softShadow(g, x - 22, y - 2, 46, 3);
      wr(g, '#f5b301', x - 22, y - 20, 44, 18); wr(g, '#d49b00', x - 22, y - 6, 44, 3);
      for (let c = -18; c < 18; c += 7) wr(g, '#1f2937', x + c, y - 17, 5, 6);
      wr(g, '#111827', x - 22, y - 10, 44, 2);
      drawPixelText(g, 'ESCOLAR', x - 13, y - 9, '#111827');
      wr(g, '#111827', x - 18, y - 3, 6, 3); wr(g, '#111827', x + 12, y - 3, 6, 3);
    },
  },
  bin: {
    box: (o) => [o.x - 4, o.y - 3, 8, 3],
    draw: (g, o) => { wr(g, '#15803d', o.x - 4, o.y - 11, 8, 11); wr(g, '#22c55e', o.x - 4, o.y - 11, 8, 2); wr(g, '#f8fafc', o.x - 1, o.y - 8, 2, 3); },
    act: 'bin',
  },
  // Portal para as fases de plataforma (desafios dentro dos locais)
  portal: {
    box: (o) => [o.x - 10, o.y - 4, 20, 4],
    draw: (g, o, env) => {
      const { x, y } = o; const f = env.frame;
      const r = 14 + Math.sin(f * 0.08) * 2;
      const gl = g.createRadialGradient(x, y - 16, 2, x, y - 16, r + 6);
      gl.addColorStop(0, 'rgba(255,216,77,0.5)'); gl.addColorStop(1, 'rgba(255,216,77,0)');
      g.fillStyle = gl; g.fillRect(x - 24, y - 40, 48, 48);
      wr(g, '#7a5800', x - 9, y - 22, 2, 22); wr(g, '#7a5800', x + 7, y - 22, 2, 22);
      const lbl = o.label || 'FASE';
      const w = pixelTextWidth(lbl) + 6;
      wr(g, '#002a5c', x - w / 2, y - 30, w, 11); wr(g, '#f5b301', x - w / 2, y - 30, w, 1); wr(g, '#f5b301', x - w / 2, y - 20, w, 1);
      drawPixelText(g, lbl, x - w / 2 + 3, y - 27, '#ffd84d');
      wr(g, '#f5b301', x - 2, y - 38, 4, 4); wr(g, '#fff6c4', x - 1, y - 37, 2, 2);
      for (let i = 0; i < 3; i++) { const a = f * 0.05 + i * 2.1; wr(g, '#fff1a8', Math.round(x + Math.cos(a) * 15), Math.round(y - 22 + Math.sin(a) * 8), 1, 1); }
    },
    act: 'portal',
    lights: (o) => [{ x: o.x, y: o.y - 20, r: 26 }],
  },
  // Lagoa Kato: barco a remo amarrado ao píer (balança de leve na água)
  boat: {
    box: (o) => [o.x - 11, o.y - 8, 22, 8],
    draw: (g, o, env) => {
      const x = o.x, y = o.y - 3 + (Math.floor((env.frame || 0) / 40) % 2);
      wr(g, 'rgba(10,40,70,0.3)', x - 11, y - 1, 24, 3);
      wr(g, '#d6c7a1', x - 24, y - 7, 13, 1);                          // corda até o píer
      pxEllipse(g, x, y - 5, 11, 4, '#5b3a1f');
      pxEllipse(g, x, y - 6, 10, 3, '#8b5a2b');
      pxEllipse(g, x, y - 6, 8, 2, '#b7834f');
      wr(g, '#7a4f2a', x - 4, y - 8, 2, 5); wr(g, '#7a4f2a', x + 3, y - 8, 2, 5);   // bancos
      for (let i = 0; i < 9; i++) wr(g, '#c8a27a', x - 2 + i, y - 10 + Math.floor(i / 3), 1, 1);   // remo
      wr(g, '#a3d2f2', x - 13, y, 4, 1); wr(g, '#a3d2f2', x + 10, y - 1, 4, 1);
    },
  },
  // taboas na beirada da água
  reeds: {
    draw: (g, o) => {
      const { x, y } = o;
      pxEllipse(g, x, y - 3, 7, 2, 'rgba(20,60,30,0.3)');
      for (let i = 0; i < 6; i++) {
        const bx = x - 6 + i * 2 + Math.floor(hash2(o.seed, i, 1) * 2), hgt = 8 + Math.floor(hash2(o.seed, i, 2) * 7);
        wr(g, i % 2 ? '#5f8f35' : '#46752a', bx, y - 3 - hgt, 1, hgt);
        if (hash2(o.seed, i, 3) > 0.55) { wr(g, '#6b4423', bx, y - 5 - hgt, 2, 4); wr(g, '#8b5a2b', bx, y - 5 - hgt, 1, 2); }
      }
    },
  },
  picnic: { // mesa de piquenique com bancos
    box: (o) => [o.x - 11, o.y - 6, 22, 6],
    draw: (g, o) => {
      const { x, y } = o;
      softShadow(g, x - 11, y - 2, 24, 3);
      wr(g, '#7a4520', x - 10, y - 17, 20, 2);                       // banco de trás
      wr(g, '#5b3a1f', x - 8, y - 12, 2, 10); wr(g, '#5b3a1f', x + 6, y - 12, 2, 10);
      wr(g, '#9a5a2c', x - 11, y - 14, 22, 5); wr(g, '#c08050', x - 11, y - 14, 22, 1); wr(g, '#7a4520', x - 11, y - 10, 22, 1);
      wr(g, '#9a5a2c', x - 10, y - 5, 20, 2); wr(g, '#c08050', x - 10, y - 5, 20, 1);   // banco da frente
      wr(g, '#5b3a1f', x - 9, y - 3, 1, 3); wr(g, '#5b3a1f', x + 8, y - 3, 1, 3);
      wr(g, '#dc2626', x - 3, y - 13, 6, 3); wr(g, '#f8fafc', x - 2, y - 13, 1, 1); wr(g, '#f8fafc', x + 1, y - 12, 1, 1);   // toalhinha
    },
  },
  rock: { // pedras da margem
    box: (o) => [o.x - 6, o.y - 4, 12, 4],
    draw: (g, o) => {
      const { x, y } = o, k = o.seed % 2;
      pxEllipse(g, x, y - 2, 7, 2, 'rgba(15,30,15,0.25)');
      pxEllipse(g, x - 1, y - 5, 6, 4, '#7c7670'); pxEllipse(g, x - 2, y - 6, 4, 2, '#a8a29e'); wr(g, '#d6d3d1', x - 4, y - 8, 2, 1);
      if (k) { pxEllipse(g, x + 6, y - 3, 3, 2, '#8b8580'); wr(g, '#b5afa8', x + 5, y - 5, 2, 1); }
      else { wr(g, '#4f9a42', x - 7, y - 2, 1, 2); wr(g, '#4f9a42', x + 5, y - 3, 1, 3); }
    },
  },
  plant: { // plantas do jardim do templo (regar)
    box: (o) => [o.x - 4, o.y - 3, 8, 3],
    draw: (g, o, env) => {
      const wet = env.watered && env.watered[o.id];
      pxEllipse(g, o.x, o.y - 2, 6, 2, wet ? '#5b3a1f' : '#9c7a54');
      const c = wet ? '#2f8f3f' : '#8a9a4a';
      wr(g, c, o.x - 1, o.y - 10, 2, 8); pxCircle(g, o.x - 3, o.y - 8, 2, c); pxCircle(g, o.x + 3, o.y - 9, 2, c);
      if (wet) { wr(g, '#f9a8d4', o.x - 1, o.y - 12, 2, 2); wr(g, '#fde047', o.x, o.y - 12, 1, 1); }
      else if (Math.floor(env.frame / 30) % 2) wr(g, '#60a5fa', o.x + 4, o.y - 16, 2, 3);
    },
    act: 'plant',
  },
  // Itens que podem ser recolhidos
  item: {
    flat: true,
    box: null,
    draw: (g, o, env) => {
      const bob = Math.round(Math.sin(env.frame * 0.1 + o.x) * 1);
      const { x } = o; const y = o.y - 3 + bob;
      wr(g, 'rgba(0,0,0,0.25)', x - 4, o.y - 2, 8, 2);
      if (o.item === 'lixo') {
        const v = o.var || 0;
        if (v === 0) { wr(g, '#d1d5db', x - 2, y - 7, 4, 7); wr(g, '#dc2626', x - 2, y - 5, 4, 2); }
        else if (v === 1) { wr(g, '#86efac', x - 1, y - 8, 3, 8); wr(g, '#16a34a', x - 1, y - 9, 3, 1); }
        else { pxCircle(g, x, y - 4, 3, '#f1f5f9'); wr(g, '#cbd5e1', x - 1, y - 4, 3, 1); }
      } else if (o.item === 'gato') {
        // gatinho sentado, com o rabo balançando (4 cores diferentes)
        const fur = ['#f59e0b', '#9ca3af', '#f8fafc', '#44403c'][o.var % 4 || (o.idx || 0) % 4];
        const dark = shadeHex(fur, -0.3);
        wr(g, fur, x - 4, y - 6, 8, 6); wr(g, dark, x - 4, y - 1, 8, 1);
        wr(g, fur, x - 3, y - 11, 7, 5);
        wr(g, fur, x - 3, y - 13, 2, 2); wr(g, fur, x + 2, y - 13, 2, 2);
        wr(g, '#f9a8d4', x - 2, y - 12, 1, 1); wr(g, '#f9a8d4', x + 3, y - 12, 1, 1);
        wr(g, '#111827', x - 2, y - 9, 1, 1); wr(g, '#111827', x + 2, y - 9, 1, 1); wr(g, '#f472b6', x, y - 8, 1, 1);
        const tail = Math.floor(env.frame / 12) % 2;
        wr(g, fur, x + 4, y - 3 - tail, 3, 2); wr(g, fur, x + 6, y - 6 - tail, 2, 3);
      } else if (o.item === 'peca') {
        // engrenagem dourada
        pxCircle(g, x, y - 5, 4, '#ca8a04'); pxCircle(g, x, y - 5, 3, '#facc15'); pxCircle(g, x, y - 5, 1, '#78350f');
        for (const [dx, dy] of [[0, -5], [0, 5], [-5, 0], [5, 0]]) wr(g, '#ca8a04', x + dx - 1, y - 5 + dy - 1, 2, 2);
      }
      if (Math.floor(env.frame / 20) % 3 === 0) wr(g, '#ffffff', x + 3, y - 9, 1, 1);
    },
  },
};

// ================= Personagens no mundo (4 direções) =================
// O jogo tem a sheet de 3/4 de frente do José e da Sakura; as costas são pintadas por código
// (wcBuildBack, mais abaixo), no mesmo tamanho e com o mesmo contorno.
// Moradores usam a mesma sheet recolorida (roupa, cabelo, pele e detalhes), mantendo o estilo.
const WCHAR = { base: null, back: null, variants: {}, portraits: {} };

// Recria as variantes recoloridas assim que a folha de costas terminar de carregar.
charBackImg.addEventListener('load', () => { WCHAR.back = null; WCHAR.variants = {}; });

function wcReady() { return charSheetImg.complete && charSheetImg.naturalWidth > 0; }

function wcIsSkin(r, g, b) {
  return r > 150 && g > 95 && b > 60 && r > g && g >= b && r - b > 35 && r - g < 95 && !(r > 245 && g > 235 && b > 225);
}

function wcFrames(key) {
  const set = CHAR_ANIMS[key];
  const seen = new Set();
  return [...set.idle, ...set.walk, ...(set.hurt || [])].filter((f) => {
    const k = f.x + ',' + f.y;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function wcSheetData() {
  const c = document.createElement('canvas');
  c.width = charSheetImg.naturalWidth; c.height = charSheetImg.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(charSheetImg, 0, 0);
  return { c, g, d: g.getImageData(0, 0, c.width, c.height) };
}

// Costas do José e da Sakura, pintadas por código no mesmo tamanho e paleta da sheet original.
// A sheet "de costas" tem os quadros nas MESMAS posições da char-sheet (CHAR_ANIMS vale para as duas),
// então as animações e o recolorido dos moradores funcionam sem mudança.
const WC_BACK_POSES = {
  // quadro da sheet -> pose de costas (leg: pé levantado -1 esquerdo / 1 direito; arm: balanço; br: respiração)
  male: [
    { x: 448, leg: 0, arm: 0 },
    { x: 526, leg: -1, arm: 1 },
    { x: 599, leg: 1, arm: -1 },
  ],
  female_old: [
    { x: 8, leg: 0, arm: 0 },
    { x: 77, leg: 0, arm: 0, br: 1 },
    { x: 146, leg: -1, arm: 1 },
    { x: 217, leg: 0, arm: 0 },
    { x: 289, leg: 1, arm: -1 },
  ],
};

function wcPaint(g) {
  const lin = (x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; };
  const ell = (cx, cy, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2); g.fill(); };
  const rr = (x, y, w, h, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const poly = (pts, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); g.fill(); };
  const line = (pts, c, w = 1) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); };
  return { lin, ell, rr, poly, line };
}

// José de costas: chapéu de abas largas visto por trás, nuca, lenço vermelho no pescoço,
// camisa clara com mangas dobradas, cinto, calça marrom e botas
function wcDrawJoseBack(g, w, p) {
  const { poly, line } = wcPaint(g);
  const liftL = p.leg === -1 ? 4 : 0, liftR = p.leg === 1 ? 4 : 0;
  // Botas, calças e camisa em silhuetas de pixels para combinar com a folha original.
  poly([[-15,-35],[15,-35],[17,-29],[13,-10],[4,-9],[1,-25],[-2,-9],[-13,-10],[-17,-29]], '#51311f');
  poly([[-13,-33],[-3,-33],[-4,-13],[-7,-9],[-14,-10],[-15,-28]], '#765039');
  poly([[3,-33],[13,-33],[15,-28],[14,-10],[7,-9],[4,-13]], '#68442e');
  for (const [x, lift] of [[-9,liftL],[9,liftR]]) {
    poly([[x-6,-13-lift],[x+5,-13-lift],[x+7,-5-lift],[x+4,-1-lift],[x-7,-1-lift],[x-8,-5-lift]], '#4a2919');
    line([[x-6,-3-lift],[x+5,-3-lift]], '#a16c42', 1);
  }
  // Braços junto ao corpo e mangas dobradas.
  poly([[-22,-62],[-14,-64],[-11,-54],[-13,-43],[-18,-39],[-23,-43]], '#eee6d9');
  poly([[22,-62],[14,-64],[11,-54],[13,-43],[18,-39],[23,-43]], '#ded3c3');
  line([[-20,-48],[-14,-47]], '#b8aa98', 2); line([[20,-48],[14,-47]], '#b8aa98', 2);
  // Tronco, pala e suspensórios de couro visíveis por trás.
  poly([[-14,-64],[14,-64],[17,-58],[16,-36],[12,-32],[-12,-32],[-16,-36],[-17,-58]], '#e9dfd0');
  poly([[-12,-61],[-8,-61],[-3,-38],[-7,-37]], '#765039');
  poly([[12,-61],[8,-61],[3,-38],[7,-37]], '#68442e');
  line([[-2,-60],[0,-39],[2,-60]], '#c7b9a5', 1);
  poly([[-15,-38],[15,-38],[14,-33],[-14,-33]], '#49301f');
  poly([[-3,-38],[3,-38],[3,-33],[-3,-33]], '#c18a43');
  // Lenço vermelho com as pontas caindo na nuca e ombros.
  poly([[-7,-69],[7,-69],[10,-63],[6,-59],[0,-62],[-6,-59],[-10,-63]], '#a92324');
  poly([[-7,-64],[-3,-61],[-8,-54],[-11,-57]], '#c83832');
  poly([[7,-64],[3,-61],[8,-54],[11,-57]], '#b52b29');
  // Nuca, cabelo curto e abas de couro laterais do chapéu.
  poly([[-7,-78],[-5,-84],[5,-84],[7,-78],[6,-68],[3,-65],[-3,-65],[-6,-68]], '#c88a66');
  poly([[-18,-84],[-13,-91],[-5,-94],[5,-94],[13,-91],[18,-84],[16,-73],[12,-67],[7,-65],[-7,-65],[-12,-68],[-16,-74]], '#281b18');
  poly([[-15,-83],[-11,-87],[-6,-88],[0,-86],[6,-89],[12,-86],[15,-81],[13,-73],[9,-68],[4,-67],[-4,-67],[-10,-70],[-14,-76]], '#38251f');
  line([[-10,-84],[-11,-72]], '#58392b', 2); line([[-2,-86],[-2,-68]], '#4b3025', 2); line([[7,-85],[8,-70]], '#211714', 2);
  // Chapéu de couro: copa alta e aba levantada, com faixa, costura e orelheiras.
  poly([[-32,-91],[-29,-96],[-22,-98],[-17,-96],[-16,-102],[-12,-108],[-7,-112],[7,-112],[13,-108],[17,-102],[18,-96],[24,-98],[30,-96],[33,-91],[30,-87],[20,-85],[-20,-85],[-30,-87]], '#542518');
  poly([[-30,-92],[-26,-95],[-18,-95],[-16,-100],[-12,-106],[-6,-110],[6,-110],[12,-106],[16,-100],[18,-95],[26,-95],[31,-92],[28,-89],[18,-88],[-18,-88],[-28,-89]], '#8f3c22');
  poly([[-15,-96],[-14,-101],[-10,-106],[-5,-109],[5,-109],[10,-106],[14,-101],[15,-96],[9,-94],[-9,-94]], '#b95432');
  poly([[-25,-96],[-16,-96],[-15,-93],[15,-93],[16,-96],[25,-96],[28,-92],[20,-90],[-20,-90],[-28,-92]], '#6c2d1b');
  line([[-13,-104],[-10,-108],[-5,-110],[5,-110],[10,-108],[13,-104]], '#d0784f', 2);
  line([[-27,-92],[-19,-90],[19,-90],[27,-92]], '#c16a40', 1);
  // Costuras claras nas abas e pequenos rebites laterais, sem emblema frontal.
  for (const x of [-23,-18,18,23]) g.fillRect(x,-92,2,1);
}

// Sakura de costas: cabelo preto até os ombros com a presilha de flor, quimono claro,
// faixa (obi) vermelha com o laço nas costas, tabi branco e zori
function wcDrawSakuraBack(g, w, p) {
  const { lin, ell, rr, poly, line } = wcPaint(g);
  const b = p.br || 0;
  // pés: tabi branco e sandália (o pé levantado sobe e mostra a sola)
  for (const s of [-1, 1]) {
    const up = p.leg === s ? 4 : 0, x = s * 6.5;
    if (!up) ell(x, -2, 6, 2.3, '#8a8490');
    rr(x - 4, -11 - up, 8, 10, 3, lin(0, -11, 0, -1, ['#fbf9f5', '#dcd6d0']));
    if (up) rr(x - 4.5, -3 - up, 9, 3, 1.5, '#9a94a0');
    line([[x - 3, -4 - up], [x, -7 - up], [x + 3, -4 - up]], '#4a3a48', 1);
  }
  // quimono (a barra balança com o passo)
  const sw = p.leg * 2;
  poly([[-15, -46 + b], [15, -46 + b], [17 + sw, -9], [-17 + sw, -9]], lin(-17, 0, 17, 0, ['#e2dcd5', '#fbf8f3', '#ded7d0']));
  line([[-6, -42], [-8 + sw, -10]], '#d3cbc3', 1); line([[5, -42], [7 + sw, -10]], '#d3cbc3', 1); line([[0, -40], [sw * 0.5, -10]], '#e6dfd8', 1);
  rr(-17 + sw, -11, 34, 2.5, 1, '#d2c9c1');                                           // barra
  rr(-14, -64 + b, 28, 20, 6, lin(0, -64, 0, -44, ['#fbf8f3', '#e4ddd6']));          // tronco
  // mangas largas, caindo dos lados
  for (const s of [-1, 1]) {
    const dy = p.arm * s * 2;
    poly([[s * 13, -62 + b], [s * 22, -58 + b + dy], [s * 25, -36 + dy], [s * 20, -33 + dy], [s * 14, -40 + b]], lin(s * 13, 0, s * 25, 0, ['#f3eee8', '#d8d0c8']));
    line([[s * 21.5, -55 + b + dy], [s * 23.5, -37 + dy]], '#c7beb5', 1);
    line([[s * 20, -34 + dy], [s * 24.5, -36.5 + dy]], '#cfc6bd', 1.5);
  }
  // obi vermelho com cordão dourado e o laço (taiko) nas costas
  rr(-15, -52 + b, 30, 10, 2, lin(0, -52, 0, -42, ['#e2493a', '#b0281f']));
  line([[-15, -47 + b], [15, -47 + b]], '#e9b43a', 1.2);
  rr(-10, -57 + b, 20, 17, 3, lin(0, -57, 0, -40, ['#ef6650', '#c32f26', '#a52219']));
  line([[-9, -42 + b], [9, -42 + b]], '#e9b43a', 1.2);
  rr(-2.5, -50 + b, 5, 5, 1.5, '#f2c24a'); ell(-1, -49 + b, 1.2, 1, '#fff1b8');
  line([[-8, -55 + b], [8, -55 + b]], 'rgba(255,190,170,0.6)', 1);
  // gola com o forro vermelho aparecendo na nuca
  rr(-6, -66 + b, 12, 4, 2, '#f3eee8'); rr(-4, -65 + b, 8, 2, 1, '#d9483a');
  // cabelo: bem cheio, cobrindo a cabeça e caindo até os ombros, com pontas e brilho
  ell(0, -80 + b, 25.5, 23, '#241a22');
  poly([[-25.5, -82 + b], [25.5, -82 + b], [26.5, -60 + b], [-26.5, -60 + b]], '#241a22');
  for (let i = -5; i <= 5; i++) poly([[i * 4.9 - 3, -61 + b], [i * 4.9 + 3, -61 + b], [i * 4.9 + (i % 2 ? 1 : -1), -55.5 + b - (Math.abs(i) >= 4 ? 1.5 : 0)]], '#241a22');
  for (const [x0, x1] of [[-17, -22], [-9, -11], [0, 0], [9, 11], [17, 22]]) line([[x0, -96 + b], [x1, -60 + b]], '#3a2c38', 1.2);
  ell(-6, -95 + b, 12, 4.5, 'rgba(110,90,120,0.55)'); ell(-8, -96 + b, 6, 2, 'rgba(170,150,180,0.5)');
  // presilha de flor (do lado em que ela usa, visto por trás fica à esquerda)
  const fx = -20, fy = -92 + b;
  for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5 - Math.PI / 2; ell(fx + Math.cos(a) * 3.4, fy + Math.sin(a) * 3.4, 2.8, 2.8, '#f7a8c8'); }
  ell(fx, fy, 2, 2, '#e2577f'); ell(fx - 1.5, fy - 3, 1.2, 0.9, '#fde2ec');
}

function wcBuildBack() {
  const hasBackAtlas = charBackImg.complete && charBackImg.naturalWidth > 0;
  const c = document.createElement('canvas');
  c.width = charSheetImg.naturalWidth; c.height = charSheetImg.naturalHeight;
  const g = c.getContext('2d');
  // A Sakura usa as poses traseiras da folha de arte; José mantém o desenho novo abaixo.
  if (hasBackAtlas) g.drawImage(charBackImg, 0, 0);
  // quadros que não têm versão de costas (ex.: "machucado") ficam iguais
  // a Sakura daqui é a antiga (female_old): a nova tem folha própria e usa as costas da antiga
  for (const key of ['male', 'female_old']) for (const f of CHAR_ANIMS[key].hurt || []) g.drawImage(charSheetImg, f.x, f.y, f.w, f.h, f.x, f.y, f.w, f.h);
  for (const key of ['male', 'female_old']) {
    const frames = [...CHAR_ANIMS[key].idle, ...CHAR_ANIMS[key].walk];
    const done = new Set();
    for (const f of frames) {
      if (done.has(f.x)) continue;
      done.add(f.x);
      if (key === 'female_old' && hasBackAtlas) continue;
      const pose = WC_BACK_POSES[key].find((q) => q.x === f.x) || { leg: 0, arm: 0 };
      // pinta num rascunho, endurece a borda e põe contorno escuro de 1 px (como na sheet original)
      const t = document.createElement('canvas');
      t.width = f.w; t.height = f.h;
      const tg = t.getContext('2d');
      tg.save();
      tg.translate(f.ax != null ? f.ax : f.w / 2, f.h - 1);
      (key === 'male' ? wcDrawJoseBack : wcDrawSakuraBack)(tg, f.w, pose);
      tg.restore();
      const d = tg.getImageData(0, 0, f.w, f.h), px = d.data;
      const solid = new Uint8Array(f.w * f.h);
      for (let i = 0; i < f.w * f.h; i++) {
        const a = px[i * 4 + 3];
        if (a >= 110) { solid[i] = 1; if (a < 255) { const k = 255 / a; px[i * 4] = Math.min(255, px[i * 4] * k); px[i * 4 + 1] = Math.min(255, px[i * 4 + 1] * k); px[i * 4 + 2] = Math.min(255, px[i * 4 + 2] * k); px[i * 4 + 3] = 255; } }
        else px[i * 4 + 3] = 0;
      }
      const oc = key === 'male' ? [42, 24, 16] : [38, 24, 42];
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const i = y * f.w + x;
        if (solid[i]) continue;
        if ((x > 0 && solid[i - 1]) || (x < f.w - 1 && solid[i + 1]) || (y > 0 && solid[i - f.w]) || (y < f.h - 1 && solid[i + f.w])) {
          px[i * 4] = oc[0]; px[i * 4 + 1] = oc[1]; px[i * 4 + 2] = oc[2]; px[i * 4 + 3] = 255;
        }
      }
      tg.putImageData(d, 0, 0);
      g.drawImage(t, f.x, f.y);
    }
  }
  return c;
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

// look: { base:'male'|'female', cloth:'#hex', hue:graus, hair:'#hex', skin:fator }
function wcBuildVariant(look, src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data, W0 = c.width;
  const cloth = look.cloth ? [parseInt(look.cloth.slice(1, 3), 16), parseInt(look.cloth.slice(3, 5), 16), parseInt(look.cloth.slice(5, 7), 16)] : null;
  const hair = look.hair ? [parseInt(look.hair.slice(1, 3), 16), parseInt(look.hair.slice(3, 5), 16), parseInt(look.hair.slice(5, 7), 16)] : null;
  for (const f of wcFrames(look.base)) {
    for (let y = f.y; y < f.y + f.h; y++) {
      for (let x = f.x; x < f.x + f.w; x++) {
        const i = (y * W0 + x) * 4;
        if (px[i + 3] === 0) continue;
        const r = px[i], gg = px[i + 1], b = px[i + 2];
        const [hh, s, l] = rgbToHsl(r, gg, b);
        if (wcIsSkin(r, gg, b)) {
          const k = look.skin || 1;
          px[i] = Math.min(255, r * k); px[i + 1] = Math.min(255, gg * k * (k < 1 ? 0.97 : 1)); px[i + 2] = Math.min(255, b * k * (k < 1 ? 0.93 : 1));
          continue;
        }
        if (cloth && l > 0.72 && s < 0.3) {
          const k = l / 0.95;
          px[i] = Math.min(255, cloth[0] * k); px[i + 1] = Math.min(255, cloth[1] * k); px[i + 2] = Math.min(255, cloth[2] * k);
          continue;
        }
        if (hair && l < 0.24 && (y - f.y) < f.h * 0.5) {
          // cabelo: pixels escuros no interior da cabeça (o contorno junto do transparente fica)
          const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => px[((y + dy) * W0 + x + dx) * 4 + 3] === 0);
          if (!edge) { const k = 0.55 + l * 1.6; px[i] = Math.min(255, hair[0] * k); px[i + 1] = Math.min(255, hair[1] * k); px[i + 2] = Math.min(255, hair[2] * k); continue; }
        }
        if (look.hue && s > 0.28) {
          const [nr, ng, nb] = hslToRgb((hh + look.hue / 360 + 1) % 1, s, l);
          px[i] = nr; px[i + 1] = ng; px[i + 2] = nb;
        }
      }
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}

function wcGetSheet(id, look, back) {
  if (look && look.custom === 'tuti') return tutiSheetImg.complete && tutiSheetImg.naturalWidth ? tutiSheetImg : null;
  if (!wcReady()) return null;
  if (!WCHAR.back) WCHAR.back = wcBuildBack();
  if (!look) return back ? WCHAR.back : charSheetImg;
  const k = id + (back ? ':b' : ':f');
  if (!WCHAR.variants[k]) WCHAR.variants[k] = wcBuildVariant(look, back ? WCHAR.back : charSheetImg);
  return WCHAR.variants[k];
}

function wcPortrait(id, look) {
  if (look && look.portrait) return look.portrait;
  if (WCHAR.portraits[id]) return WCHAR.portraits[id];
  const src = wcGetSheet(id, look, false);
  if (!src) return '';
  const f = CHAR_ANIMS[look.base].idle[0];
  const hh = Math.round(f.h * 0.6);
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = look.bg || '#fef3c7'; g.fillRect(0, 0, 128, 128);
  const sc = Math.min(110 / f.w, 118 / hh);
  g.drawImage(src, f.x, f.y, f.w, hh, (128 - f.w * sc) / 2, 128 - hh * sc + 6, f.w * sc, hh * sc);
  try { WCHAR.portraits[id] = c.toDataURL(); } catch (e) { WCHAR.portraits[id] = ''; }
  return WCHAR.portraits[id];
}

// Desenha um personagem (jogador ou morador) em pé no ponto (cx, by)
// Moradores da sheet assets/npc-sheet.png (4 direções: frente, costas e lado)
const npcSheetImg = new Image();
npcSheetImg.src = 'assets/npc-sheet.png?v=37';
function drawNpcChar(g, look, dir, lastH, moving, walkIdx, cx, by, frameNo) {
  if (!npcSheetImg.complete || !npcSheetImg.naturalWidth || typeof NPC_ANIMS === 'undefined') return;
  const A = NPC_ANIMS[look.npc];
  if (!A) return;
  let list, flip = false;
  // dir: 0 = baixo (frente), 1 = esquerda, 2 = direita, 3 = cima (costas)
  if (dir === 3) list = moving ? A.walkUp : A.up;
  else if (dir === 0) list = moving ? A.walkDown : A.down;
  else { list = A.side; flip = dir === 2; }      // o quadro de lado da sheet olha para a esquerda
  if (!list || !list.length) list = A.down;
  let f;
  if (moving) f = list[Math.floor(walkIdx) % list.length];
  else if (dir === 0 && A.wave && A.wave.length && Math.floor(frameNo / 90) % 5 === 0) f = A.wave[0];
  else f = list[0];
  const dw = f.w / 4, dh = f.h / 4;
  softShadow(g, Math.round(cx - 8), Math.round(by - 4), 16, 4);
  g.save();
  g.imageSmoothingEnabled = false;
  g.translate(Math.round(cx * 4) / 4, Math.round((by - (moving && walkIdx % 2 ? 0.5 : 0)) * 4) / 4);
  if (flip) g.scale(-1, 1);
  g.drawImage(npcSheetImg, f.x, f.y, f.w, f.h, -f.ax / 4, -dh, dw, dh);
  g.restore();
}

function drawWorldChar(g, id, look, dir, lastH, moving, walkIdx, cx, by, frameNo, scale = 1, running = false) {
  if (look && look.npc) { drawNpcChar(g, look, dir, lastH, moving, walkIdx, cx, by, frameNo); return; }
  const isTuti = !!(look && look.custom === 'tuti');
  const key = look ? look.base : id;
  const set = CHAR_ANIMS[key];
  const has4Dir = !!(set && set.down && set.walkDown && set.up && set.walkUp);
  // subindo (dir 3), José e Sakura aparecem de costas; descendo (dir 0), de frente
  const back = dir === 3 && !isTuti && (key === 'male' || key === 'female');
  const dirV = (isTuti || has4Dir) && (dir === 0 || dir === 3);
  let f, bob = 0;
  // Tuti e os heróis têm 4 direções próprias: frente (dir 0), costas (dir 3) e lado (1/2, espelhado)
  if (moving) {
    const wl = dirV ? (dir === 3 ? set.walkUp : set.walkDown) : (running && set.run ? set.run : set.walk);
    f = wl[walkIdx % wl.length];
    bob = f.bob || 0;
  } else if (isTuti && dir === 3) {
    f = set.up[0];
  } else if (isTuti && Math.floor(frameNo / 75) % 4 === 0) {
    f = set.wave[0];
  } else if (has4Dir && !isTuti) {
    // heróis: parado é sempre a respiração de frente (de costas só quando olhando para cima)
    const list = dir === 3 ? set.up : set.breathe ? set.idle : dir === 0 ? set.down : set.idle;
    const blinkIdx = set.breathe ? Math.floor(frameNo / 14) : (frameNo % 180) > 168 ? 1 : 0;
    f = list[blinkIdx % list.length];
  } else {
    const list = set.idle;
    f = list[Math.floor(frameNo / 42) % list.length];
  }
  let src;
  let flip = !dirV && (dir === 1 || ((dir === 0 || dir === 3) && lastH < 0));
  let fx = f.x, fy = f.y;
  if (f && f.img === 'sakura') {   // Sakura nova: folha própria; para a esquerda usa o quadro desenhado para lá (f.L)
    src = sakuraSheetImg.complete && sakuraSheetImg.naturalWidth ? sakuraSheetImg : null;
    if (flip && f.L) { fx = f.L.x; fy = f.L.y; flip = false; }
  } else if (f && f.img === 'heroes') src = heroesImg.complete && heroesImg.naturalWidth ? heroesImg : null;   // José e Sakura (heroes-v3)
  else if (f && f.img === 'back') src = charBackImg.complete && charBackImg.naturalWidth ? charBackImg : null;
  else src = wcGetSheet(id, look, back && !has4Dir);
  if (!src) return;
  const effScale = isTuti ? 1 : scale;
  const dw = (f.w / 4) * effScale, dh = (f.h / 4) * effScale;
  // sombra
  softShadow(g, Math.round(cx - 8 * effScale), Math.round(by - 4), Math.round(16 * effScale), 4);
  g.save();
  g.imageSmoothingEnabled = false;
  g.translate(Math.round(cx * 4) / 4, Math.round((by + bob * 0.25) * 4) / 4);
  if (flip) g.scale(-1, 1);
  const ax = (f.ax != null ? f.ax : f.w / 2) / 4 * effScale;
  g.drawImage(src, fx, fy, f.w, f.h, -ax, -dh, dw, dh);
  g.restore();
  // Selo dourado acima do Tuti quando parado ("PREFEITO" / "MAYOR" / "ALCALDE")
  if (isTuti && !moving) {
    const label = typeof t === 'function' ? t('w_tuti_badge') : 'PREFEITO';
    const bw = pixelTextWidth(label) + 6;
    const bx = Math.round(cx - bw / 2);
    const gy = Math.round(by - dh - 7 + Math.sin(frameNo * 0.1) * 1);
    g.fillStyle = '#002a5c'; g.fillRect(bx, gy, bw, 7);
    g.fillStyle = '#f5b301'; g.fillRect(bx, gy, bw, 1); g.fillRect(bx, gy + 6, bw, 1);
    drawPixelText(g, label, bx + 3, gy + 1, '#ffd84d');
  }
}
