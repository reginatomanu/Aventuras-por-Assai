// ================= Save state de desenvolvimento (só com ?dev=1 na URL) =================
// F8: baixa um PNG da tela com o estado do jogo gravado DENTRO da imagem (chunk iTXt "assai-state", JSON em UTF-8):
//     cena, posição (px e tile), direção, hora, idioma, personagem, zona, objetivo, objetos por perto e todo o
//     localStorage do jogo (chaves assai_*). A imagem continua normal: abre em qualquer visualizador.
// Arrastar um desses PNGs para a página: grava o localStorage da imagem, recarrega e volta à mesma cena e posição.
// Ler pelo terminal: python tools/ler_estado.py arquivo.png
(function () {
  if (!/[?&]dev=1\b/.test(location.search)) return;
  const KEY = 'assai-state', RESUME = 'assai_dev_resume';

  // ---- PNG: CRC32 e chunk iTXt antes do IEND ----
  const CRC = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
  const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = new TextEncoder(), dec = new TextDecoder();

  function addText(png, text) {
    const kw = enc.encode(KEY), body = enc.encode(text);
    const data = new Uint8Array(kw.length + 5 + body.length);   // keyword \0 flag(0) método(0) idioma\0 tradução\0 texto
    data.set(kw, 0); data.set(body, kw.length + 5);
    const type = enc.encode('iTXt'), chunk = new Uint8Array(12 + data.length), dv = new DataView(chunk.buffer);
    dv.setUint32(0, data.length); chunk.set(type, 4); chunk.set(data, 8);
    const td = new Uint8Array(4 + data.length); td.set(type, 0); td.set(data, 4);
    dv.setUint32(8 + data.length, crc32(td));
    const iend = png.length - 12, out = new Uint8Array(png.length + chunk.length);
    out.set(png.subarray(0, iend), 0); out.set(chunk, iend); out.set(png.subarray(iend), iend + chunk.length);
    return out;
  }
  function readText(png) {
    const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
    for (let p = 8; p + 12 <= png.length;) {
      const len = dv.getUint32(p), type = dec.decode(png.subarray(p + 4, p + 8)), d = png.subarray(p + 8, p + 8 + len);
      if (type === 'iTXt' || type === 'tEXt') {
        const z = d.indexOf(0);
        if (dec.decode(d.subarray(0, z)) === KEY) {
          if (type === 'tEXt') return dec.decode(d.subarray(z + 1));
          let q = z + 3; q = d.indexOf(0, q) + 1; q = d.indexOf(0, q) + 1;   // pula idioma e tradução
          return dec.decode(d.subarray(q));
        }
      }
      p += 12 + len;
    }
    return null;
  }

  // ---- O que vai na imagem ----
  function snapshot() {
    if (typeof World !== 'undefined' && World.isActive && World.isActive()) World.save();   // grava x, y e dir atuais em S
    const S = World.state, pos = World.pos(), meta = {
      versao: 1, quando: new Date().toISOString(), url: location.href, tela: state,
      cena: typeof CUR_SCENE !== 'undefined' ? CUR_SCENE : null, idioma: LANG, personagem: selectedCharacter,
    };
    if (S && pos) {
      const d = World.debug(), px = pos.x * TILE, py = pos.y * TILE, tx = Math.floor(px / TILE), ty = Math.floor((py - 1) / TILE);
      const z = d.zones.find((q) => tx >= q.x0 && tx <= q.x1 && ty >= q.y0 && ty <= q.y1);
      const hm = Math.floor(S.min);
      Object.assign(meta, {
        jogador: { px: Math.round(px * 10) / 10, py: Math.round(py * 10) / 10, tile: [tx, ty], dir: ['baixo', 'esquerda', 'direita', 'cima'][S.dir] || S.dir },
        hora: String(Math.floor(hm / 60)).padStart(2, '0') + ':' + String(hm % 60).padStart(2, '0'), dia: S.day,
        zona: z ? z.id : null, mapa: [d.MW, d.MH], objetivo: World.target(),
        perto: d.objects.map((o) => ({ k: o.k, id: o.id, tile: [o.tx, o.ty], dist: Math.round(Math.hypot(o.x - px, o.y - py) / TILE * 10) / 10 }))
          .filter((o) => o.dist <= 6).sort((a, b) => a.dist - b.dist).slice(0, 25),
        moradores: d.npcs.map((n) => ({ id: n.id, tile: [Math.floor(n.x / TILE), Math.floor((n.y - 1) / TILE)] })),
        save: S,
      });
    }
    const ls = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('assai_') && k !== RESUME) ls[k] = localStorage.getItem(k); }
    meta.localStorage = ls;
    return meta;
  }

  async function saveState() {
    const meta = snapshot();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const png = addText(new Uint8Array(await blob.arrayBuffer()), JSON.stringify(meta, null, 1));
    const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
    a.download = `assai-${meta.cena || 'menu'}-${(meta.hora || '').replace(':', 'h')}-${stamp}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    flash('ESTADO SALVO');
  }

  async function loadState(file) {
    const text = readText(new Uint8Array(await file.arrayBuffer()));
    if (!text) { flash('PNG SEM ESTADO'); return; }
    let meta; try { meta = JSON.parse(text); } catch (e) { flash('ESTADO INVÁLIDO'); return; }
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k.startsWith('assai_')) localStorage.removeItem(k); }
    for (const [k, v] of Object.entries(meta.localStorage || {})) localStorage.setItem(k, v);
    if (meta.cena && meta.jogador) sessionStorage.setItem(RESUME, JSON.stringify({ cena: meta.cena, personagem: meta.personagem, px: meta.jogador.px, py: meta.jogador.py, min: meta.save && meta.save.min }));
    location.reload();
  }

  // Depois do recarregamento: entra na cena salva e põe o jogador no mesmo ponto e hora
  function resume() {
    const raw = sessionStorage.getItem(RESUME);
    if (!raw) return;
    sessionStorage.removeItem(RESUME);
    try {
      const r = JSON.parse(raw);
      if (r.personagem === 'male' || r.personagem === 'female') selectedCharacter = r.personagem;
      spotFresh = false;
      enterSpot(r.cena);
      const go = () => {
        if (state !== 'world') { setTimeout(go, 100); return; }
        World.teleport((r.px - 8) / TILE, (r.py + 2) / TILE - 1, r.min != null ? r.min / 60 : null);
        flash('ESTADO CARREGADO');
      };
      go();
    } catch (e) { console.warn('save state: falhou ao retomar', e); }
  }

  function flash(msg) {
    const el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9999;padding:6px 12px;background:#0055a4;color:#f5c400;font:bold 14px monospace;border:2px solid #f5c400;pointer-events:none';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  window.addEventListener('keydown', (e) => { if (e.code === 'F8') { e.preventDefault(); saveState(); } }, true);
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f && f.type === 'image/png') loadState(f);
  });
  window.addEventListener('load', () => setTimeout(resume, 300));
  window.DevState = { save: saveState, load: loadState, snapshot, readText, addText };
})();
