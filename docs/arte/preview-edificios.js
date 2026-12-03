'use strict';
// Preview de arte (ferramenta de revisao; nao faz parte do jogo). Veja preview-edificios.html.
(() => {
  const q = new URLSearchParams(location.search);
  const sec = q.get('sec') || 'casas', Z = +q.get('z') || 3;
  const cv = document.getElementById('c'), out = document.getElementById('o');
  const GRASS = '#5aab4c', ROADC = '#585f6b', SIDE = '#cfc8bb';
  let ctx, W = 400, H = 300;
  const T = 16;
  function setup(w, h) { W = w; H = h; cv.width = w * Z; cv.height = h * Z; cv.style.width = w * Z + 'px'; ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.scale(Z, Z); }
  const mk = (k, tx, ty, props) => { const kind = WORLD_KINDS[k]; const o = { k, tx, ty, x: tx * T + 8, y: (ty + 1) * T, ...props }; kind.init(o); o.kind = kind; return o; };
  const env = (n) => ({ night: !!n, frame: 0 });
  const label = (t, x, y, c = '#fff') => drawPixelText(ctx, t, x, y, c, '#000');
  const bg = (c = GRASS) => { ctx.fillStyle = c; ctx.fillRect(0, 0, W, H); };
  // noite: escurece tudo e "fura" o escuro nos retangulos de janela (igual ao que o motor deve fazer)
  function nightPass(objs, dk = 0.64) {
    const lc = document.createElement('canvas'); lc.width = W; lc.height = H; const g = lc.getContext('2d');
    g.fillStyle = `rgba(10,16,48,${dk})`; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    for (const o of objs) {
      if (!o.kind.glow) continue;
      const gl = o.kind.glow(o, env(true));
      for (let i = 0; i < gl.length; i += 5) { if (!gl[i + 4]) continue; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(o.x + gl[i] - 1, o.y + gl[i + 1] - 1, gl[i + 2] + 2, gl[i + 3] + 2); g.fillStyle = 'rgba(0,0,0,0.95)'; g.fillRect(o.x + gl[i], o.y + gl[i + 1], gl[i + 2], gl[i + 3]); }
    }
    ctx.drawImage(lc, 0, 0);
  }
  const defSize = (def) => ({ w: WORLD_BUILD.clamp(def.sz === 'P' ? 3 : 4, def.w[0], def.w[1]), d: WORLD_BUILD.clamp(def.sz === 'G' ? 4 : 3, def.d[0], def.d[1]) });

  function houses(night) {
    const HM = WORLD_BUILD.HOUSE_MODELS, cw = 6 * T + 8, ch = 6 * T + 10;
    setup(cw * 4, ch * 3 + 4); bg();
    const objs = [];
    HM.forEach((def, i) => {
      const { w, d } = defSize(def), cx = (i % 4) * cw, cy = Math.floor(i / 4) * ch;
      const tx = Math.floor(cx / T) + 1, ty = Math.floor((cy + 5 * T) / T);
      ctx.fillStyle = SIDE; ctx.fillRect(cx, cy + 5 * T + 8 - 8, cw, 8 + 8);
      const o = mk('house_r' + i, tx, ty, { w, d, face: 0, seed: 100 + i * 7, pal: i % 3, wi: (i >> 1) % 3, acc: i % 3 });
      o.kind.draw(ctx, o, env(night)); objs.push(o);
      label(`r${i} ${def.n} ${w}x${d}`, cx + 3, cy + 1);
    });
    if (night) nightPass(objs);
    out.textContent = 'max rects/casa: ' + WORLD_BUILD.stats.maxRects + ' sprites: ' + WORLD_BUILD.stats.sprites;
  }

  function faces(night) {
    const picks = [0, 2, 4, 6, 8, 10, 11];
    const HM = WORLD_BUILD.HOUSE_MODELS, cw = 6 * T + 4, ch = 6 * T + 4;
    setup(cw * 4, ch * picks.length); bg();
    const objs = [];
    picks.forEach((m, r) => {
      const def = HM[m], { w, d } = defSize(def);
      for (let f = 0; f < 4; f++) {
        const cx = f * cw, cy = r * ch, tx = Math.floor(cx / T) + 1, ty = Math.floor((cy + 5 * T) / T);
        ctx.fillStyle = SIDE; ctx.fillRect(cx, cy + 5 * T, cw, 8);
        const o = mk('house_r' + m, tx, ty, { w, d, face: f, seed: 50 + m, pal: m % 3, wi: 0, acc: m % 3 });
        o.kind.draw(ctx, o, env(night)); objs.push(o);
        label('r' + m + ' ' + 'SNEW'[f], cx + 3, cy + 1);
      }
    });
    if (night) nightPass(objs);
  }

  // bairro de teste: pegadas reais (buildings.json) mapeadas para tiles de 10 m
  async function street(night) {
    const r = await fetch('../../assets/src/buildings.json'); const j = await r.json();
    const U0 = +q.get('u') || -60, V0 = +q.get('v') || -520, TW = +q.get('tw') || 70, TH = +q.get('th') || 44;
    const occ = new Set(), list = [];
    const bs = j.b.filter((b) => b[0] >= U0 * 10 / 10 && b[0] < U0 + TW * 10 && b[1] >= V0 && b[1] < V0 + TH * 10).sort((a, b) => b[5] - a[5]);
    for (const b of bs) {
      const area = b[5]; if (area < 40) continue;
      const w = WORLD_BUILD.clamp(Math.round(Math.max(b[2], b[3]) / 8), 2, 5), d = WORLD_BUILD.clamp(Math.round(Math.min(b[2], b[3]) / 8), 2, 4);
      const tx = Math.floor((b[0] - U0) / 10), ty = Math.floor((b[1] - V0) / 10) + 1;
      let ok = ty - d >= 0 && tx >= 0 && tx + w < TW;
      for (let y = ty - d; y <= ty + 1 && ok; y++) for (let x = tx - 1; x <= tx + w && ok; x++) if (occ.has(x * 1000 + y)) ok = false;
      if (!ok) continue;
      for (let y = ty - d + 1; y <= ty; y++) for (let x = tx; x < tx + w; x++) occ.add(x * 1000 + y);
      const type = area >= 400 ? 1 : 0;
      list.push({ tx, ty, w, d, type, face: Math.floor(hash2(tx, ty, 5) * 4), seed: Math.floor(hash2(tx, ty, 6) * 1e9) });
    }
    const res = WORLD_BUILD.assign(list);
    const v = WORLD_BUILD.verify(list, res, 9);
    setup(TW * T, (TH + 3) * T); bg();
    const objs = list.map((b, i) => mk(res[i].k, b.tx, b.ty, res[i].props)).sort((a, b) => a.y - b.y);
    for (const o of objs) o.kind.draw(ctx, o, env(night));
    if (night) nightPass(objs);
    const kinds = {}; res.forEach((x) => { kinds[x.k] = (kinds[x.k] || 0) + 1; });
    out.textContent = `construcoes: ${list.length}  vizinhos iguais (<=9 tiles): ${v.bad} de ${v.pairs} pares\n` + JSON.stringify(kinds) + `\nmax rects: ${WORLD_BUILD.stats.maxRects} sprites: ${WORLD_BUILD.stats.sprites} construidos: ${WORLD_BUILD.stats.built}`;
  }

  function family(prefix, n, sizes, night, faceList = [0]) {
    const ks = Object.keys(WORLD_KINDS).filter((k) => k.startsWith(prefix));
    const cw = 6 * T + 6, ch = 6 * T;
    setup(cw * Math.max(2, Math.min(4, ks.length)), ch * Math.ceil(ks.length * faceList.length / 4) + 8); bg();
    const objs = []; let i = 0;
    for (const k of ks) for (const f of faceList) {
      const cx = (i % 4) * cw, cy = Math.floor(i / 4) * ch, tx = Math.floor(cx / T) + 1, ty = Math.floor((cy + 5 * T) / T);
      ctx.fillStyle = SIDE; ctx.fillRect(cx, cy + 5 * T, cw, 8);
      const sz = sizes[i % sizes.length];
      const o = mk(k, tx, ty, { w: sz[0], d: sz[1], face: f, seed: 31 + i * 5, nm: i * 3 + 1, label: sz[2] });
      o.kind.draw(ctx, o, env(night)); objs.push(o);
      label(k + ' ' + sz[0] + 'x' + sz[1] + ' ' + 'SNEW'[f], cx + 3, cy + 1);
      i++;
    }
    if (night) nightPass(objs);
    out.textContent = 'max rects: ' + WORLD_BUILD.stats.maxRects;
  }

  const SEC = {
    casas: () => houses(false),
    noite: () => houses(true),
    faces: () => faces(false),
    facesn: () => faces(true),
    rua: () => street(false),
    ruan: () => street(true),
    comercio: () => family('shop_', 6, [[3, 3], [4, 3], [3, 4], [2, 3], [5, 3], [4, 4]], false),
    comercion: () => family('shop_', 6, [[3, 3], [4, 3], [3, 4], [2, 3], [5, 3], [4, 4]], true),
    comerciof: () => family('shop_', 6, [[4, 3]], false, [0, 1, 2, 3]),
    galpao: () => family('shed_', 3, [[4, 3], [5, 3], [3, 2]], false),
    deco: () => family('deco_', 3, [[2, 2], [3, 2], [3, 3]], false),
    marcos: () => { if (window.PREVIEW_CIVIC) window.PREVIEW_CIVIC(setup, ctx, mk, env, label); },
    relevo: () => { if (window.PREVIEW_RELIEF) window.PREVIEW_RELIEF({ setup: (w, h) => { setup(w, h); return ctx; }, mk, env, label, out }); },
    sombra: () => { if (window.PREVIEW_SHADE) window.PREVIEW_SHADE({ setup: (w, h) => { setup(w, h); return ctx; }, label }); },
  };
  (SEC[sec] || SEC.casas)();
})();
