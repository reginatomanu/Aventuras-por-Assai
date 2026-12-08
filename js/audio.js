// Áudio 8-bit — trilha sonora procedural + efeitos (canais separados)
const Audio8 = (() => {
  let ctx = null, master, musicGain, sfxGain;
  let musicVol = 0.5, sfxVol = 0.7;
  let track = null, step = 0, nextTime = 0, timer = null;
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        musicGain = ctx.createGain();
        sfxGain = ctx.createGain();
        musicGain.connect(master);
        sfxGain.connect(master);
        apply();
      } catch (e) {   // sem áudio (limite de contextos, política do navegador): o jogo segue mudo em vez de lançar
        ctx = null;
        return null;
      }
    }
    // 'interrupted' é o estado do Safari/iOS após ligação, Siri ou troca de app: também precisa de resume()
    if ((ctx.state === 'suspended' || ctx.state === 'interrupted') && !document.hidden) try { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* retoma no próximo gesto */ }
    return ctx;
  }

  function apply() {
    if (!ctx) return;
    musicGain.gain.value = musicVol * 0.55;
    sfxGain.gain.value = sfxVol;
  }

  // Volume fora de 0..1 ou não numérico (NaN, texto, undefined) nunca chega ao AudioParam: ele lança TypeError com valor não finito
  const vol = (v, def) => (typeof v === 'number' && isFinite(v) ? Math.min(1, Math.max(0, v)) : def);
  function setVolumes(m, s) { musicVol = vol(m, 0.5); sfxVol = vol(s, 0.7); apply(); }

  function note(freq, start, dur, type, vol, dest, c = ctx) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g);
    g.connect(dest);
    o.start(start);
    o.stop(start + dur + 0.03);
  }

  function blip(freqs, gap, dur, type = 'square', vol = 0.12) {
    if (!ensure() || sfxVol <= 0) return;
    const t0 = ctx.currentTime;
    freqs.forEach((f, i) => note(f, t0 + i * gap, dur, type, vol, sfxGain));
  }

  const sfx = {
    jump: () => blip([392, 587], 0.05, 0.1, 'square', 0.09),
    coin: () => blip([988, 1319], 0.06, 0.12, 'square', 0.09),
    lantern: () => blip([659, 880, 1319, 1760], 0.05, 0.18, 'triangle', 0.18),
    stomp: () => blip([300, 150], 0.05, 0.1, 'sawtooth', 0.1),
    hurt: () => blip([220, 110], 0.1, 0.24, 'sawtooth', 0.12),
    talk: () => blip([540, 680], 0.06, 0.08, 'square', 0.08),
    select: () => blip([660, 880], 0.04, 0.07, 'square', 0.08),
    stageClear: () => blip([523, 659, 784, 1047], 0.1, 0.2, 'square', 0.1),
    win: () => blip([523, 659, 784, 1047, 1319, 1568], 0.11, 0.24, 'square', 0.1),
    achievement: () => blip([784, 988, 1175, 1568], 0.08, 0.22, 'triangle', 0.16),
    secret: () => blip([392, 494, 587, 784, 988, 1175], 0.07, 0.2, 'triangle', 0.16),
    gameover: () => blip([392, 330, 262, 196], 0.16, 0.32, 'triangle', 0.16),
    // minigames: taiko do Bon Odori (forte no tempo 1) e o erro curto
    taiko: (strong) => blip(strong ? [130, 82] : [98, 70], 0.025, strong ? 0.24 : 0.16, 'sine', strong ? 0.34 : 0.22),
    buzz: () => blip([140, 104], 0.07, 0.2, 'sawtooth', 0.12),
  };
  // Uma nota só (lanternas do jogo da memória, setas do Bon Odori)
  const tone = (freq, dur = 0.2, type = 'triangle', v = 0.16) => blip([freq], 0, dur, type, v);

  // ================= Trilha sonora: tema original "Aurora de Assaí" =================
  // Uma melodia só (8 compassos = 64 passos de colcheia, em ré maior pentatônico com um sol de passagem), composta para o jogo,
  // e várias versões dela: tela inicial, mapa de dia, entardecer, noite, fase de plataforma e fase secreta. Harmonia: D | Bm | G | A,
  // D | Bm | G A | D. A frase A sobe como o sol e termina em suspenso (A); a B responde mais aguda e volta para casa em D.
  // Cada faixa é { bpm, voices: [{ n: 64 notas MIDI (0 = pausa), type, vol, hold }], drums: 'k.h.s.h.' }; hold = quantos passos
  // de pausa a nota segura depois de tocar. Nada aqui copia música existente.
  const T_MEL = [
    74, 0, 78, 0, 81, 0, 78, 76,    // D
    74, 0, 71, 0, 74, 0, 78, 0,     // Bm
    83, 0, 81, 0, 79, 0, 78, 79,    // G
    81, 0, 78, 0, 76, 0, 0, 0,      // A  (suspenso)
    78, 0, 81, 0, 86, 0, 81, 78,    // D  (resposta, mais aguda)
    83, 0, 81, 0, 78, 0, 74, 0,     // Bm
    79, 0, 83, 0, 81, 0, 76, 0,     // G | A
    74, 0, 76, 0, 74, 0, 0, 0,      // D  (volta para casa)
  ];
  const ROOTS = [50, 50, 47, 47, 43, 43, 45, 45, 50, 50, 47, 47, 43, 45, 50, 50];   // raiz do acorde a cada meio compasso (4 passos)
  const TRIAD = { 50: [0, 4, 7], 47: [0, 3, 7], 43: [0, 4, 7], 45: [0, 4, 7] };      // D, Bm, G, A
  const shift = (arr, semis) => arr.map((n) => (n ? n + semis : 0));
  function bassLine(style, semis = 0) {
    const out = new Array(64).fill(0);
    ROOTS.forEach((r, k) => {
      const i = k * 4, b = r + semis;
      if (style === 'sustain') out[i] = b;
      else if (style === 'pulse') { out[i] = b; out[i + 2] = k % 2 ? b + 7 : b; }
      else if (style === 'walk') { out[i] = b; out[i + 1] = b + 7; out[i + 2] = b + 12; out[i + 3] = b + 7; }
    });
    return out;
  }
  function arpLine(semis = 0, oct = 12, every = 1) {      // acorde em arpejo (colcheias); every = 2 deixa só um passo sim, um não
    const out = new Array(64).fill(0), seq = [0, 1, 2, 1];
    ROOTS.forEach((r, k) => { for (let j = 0; j < 4; j++) if ((k * 4 + j) % every === 0) out[k * 4 + j] = r + semis + oct + TRIAD[r][seq[j]]; });
    return out;
  }
  const bell = (arr, semis = 12) => arr.map((n, i) => (n && i % 8 === 0 ? n + semis : 0));   // sininho nas cabeças de compasso

  const TRACKS = {
    // tela inicial: serena, o tema inteiro em triângulo com arpejo suave e sininho
    title: { bpm: 88, drums: '', voices: [
      { n: T_MEL, type: 'triangle', vol: 0.075, hold: 2 }, { n: arpLine(0, 12, 2), type: 'sine', vol: 0.035 },
      { n: bassLine('sustain'), type: 'triangle', vol: 0.15, hold: 3 }, { n: bell(T_MEL), type: 'sine', vol: 0.03, hold: 1 }] },
    // mapa de dia: o mesmo tema, andamento de passeio, baixo em pulso e um chimbal leve
    town: { bpm: 100, drums: 'k...h...', drumVol: 0.6, voices: [
      { n: T_MEL, type: 'triangle', vol: 0.075, hold: 1 }, { n: arpLine(0, 12), type: 'square', vol: 0.025 },
      { n: bassLine('pulse'), type: 'triangle', vol: 0.15, hold: 1 }] },
    // fase de dia: mais rápida, melodia em quadrada, baixo caminhando e marcha na caixa
    day: { bpm: 128, drums: 'k.h.s.h.', voices: [
      { n: T_MEL, type: 'square', vol: 0.06, hold: 0 }, { n: arpLine(0, 12), type: 'triangle', vol: 0.04 },
      { n: bassLine('walk'), type: 'triangle', vol: 0.14, hold: 0 }] },
    // entardecer: o tema uma quarta abaixo, lento e saudoso (as luzes da praça acendendo)
    sunset: { bpm: 100, drums: 'k...h...', drumVol: 0.45, voices: [
      { n: shift(T_MEL, -5), type: 'triangle', vol: 0.08, hold: 2 }, { n: arpLine(-5, 12, 2), type: 'square', vol: 0.022 },
      { n: bassLine('sustain', -5), type: 'triangle', vol: 0.15, hold: 3 }] },
    // noite: devagar, notas longas, arpejo de seno e sininhos no alto
    night: { bpm: 80, drums: '', voices: [
      { n: T_MEL, type: 'triangle', vol: 0.07, hold: 3 }, { n: arpLine(0, 12, 2), type: 'sine', vol: 0.03 },
      { n: bassLine('sustain'), type: 'triangle', vol: 0.13, hold: 3 }, { n: bell(T_MEL, 24), type: 'sine', vol: 0.025, hold: 1 }] },
    // fase secreta: tema uma oitava acima, rápido, arpejo agudo e marcha forte
    secret: { bpm: 148, drums: 'k.hhs.h.', voices: [
      { n: shift(T_MEL, 12), type: 'square', vol: 0.045, hold: 0 }, { n: arpLine(0, 24), type: 'triangle', vol: 0.035 },
      { n: bassLine('walk'), type: 'triangle', vol: 0.14, hold: 0 }] },
  };

  // Percussão sintética: bumbo (seno que cai), caixa e chimbal (ruído filtrado)
  let noiseBuf = null;
  function noiseFor(c) {
    if (c !== ctx) { const b = c.createBuffer(1, c.sampleRate * 0.2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    return noiseBuf;
  }
  function drum(kind, start, vol, dest, c = ctx) {
    const g = c.createGain();
    g.connect(dest);
    if (kind === 'k') {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, start); o.frequency.exponentialRampToValueAtTime(45, start + 0.1);
      g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(0.2 * vol, start + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
      o.connect(g); o.start(start); o.stop(start + 0.16);
    } else {
      const src = c.createBufferSource(), f = c.createBiquadFilter();
      src.buffer = noiseFor(c);
      f.type = kind === 's' ? 'bandpass' : 'highpass';
      f.frequency.value = kind === 's' ? 1800 : 7000;
      const dur = kind === 's' ? 0.1 : 0.04, peak = (kind === 's' ? 0.07 : 0.035) * vol;
      g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(peak, start + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(f); f.connect(g); src.start(start); src.stop(start + dur + 0.02);
    }
  }

  // Toca o passo i de uma faixa no instante t (usado pelo agendador ao vivo e pela renderização offline)
  function playStep(tr, i, t, spb, dest, c = ctx) {
    for (const v of tr.voices) {
      const m = v.n[i % v.n.length];
      if (!m) continue;
      let h = 0;
      while (h < (v.hold || 0) && !v.n[(i + 1 + h) % v.n.length]) h++;
      note(midi(m), t, spb * (1 + h) * 0.92, v.type, v.vol, dest, c);
    }
    if (tr.drums) { const d = tr.drums[i % tr.drums.length]; if (d && d !== '.') drum(d, t, tr.drumVol || 1, dest, c); }
  }

  function schedule() {
    if (!track || !ctx) return;
    const spb = 60 / track.bpm / 2;
    // Contexto parado (aba oculta, iOS interrompido) ou timer atrasado: as notas que "venceram" seriam todas tocadas de
    // uma vez ao voltar. Pula para agora em vez de despejar a rajada.
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.15) {
      playStep(track, step, nextTime, spb, musicGain);
      step++;
      nextTime += spb;
    }
  }

  // Renderiza uma faixa inteira (loops voltas) num AudioBuffer, sem tocar: serve para conferir/ouvir a trilha fora do jogo
  async function renderTrack(name, loops = 1, rate = 22050) {
    const tr = TRACKS[name];
    if (!tr) return null;
    const spb = 60 / tr.bpm / 2, steps = 64 * loops, off = new OfflineAudioContext(1, Math.ceil((steps * spb + 1.5) * rate), rate);
    const g = off.createGain();
    g.gain.value = 0.9;
    g.connect(off.destination);
    for (let i = 0; i < steps; i++) playStep(tr, i, i * spb, spb, g, off);
    return off.startRendering();
  }

  function playMusic(name) {
    if (!ensure()) return;
    if (track === TRACKS[name] && timer) return;
    stopMusic();
    track = TRACKS[name] || null;
    if (!track) return;
    step = 0;
    nextTime = ctx.currentTime + 0.06;
    timer = setInterval(schedule, 25);
  }

  function stopMusic() {
    if (timer) clearInterval(timer);
    timer = null;
    track = null;
  }

  // Aba oculta: suspende o contexto em QUALQUER estado do jogo (menu, fase, mundo, pausa); ao voltar, retoma. Antes só o
  // jogo em andamento pausava e o menu continuava tocando música em segundo plano.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    try {
      const r = document.hidden ? (ctx.state === 'running' ? ctx.suspend() : null) : (ctx.state !== 'running' && ctx.state !== 'closed' ? ctx.resume() : null);
      if (r && r.catch) r.catch(() => {});
    } catch (e) { /* navegador sem suspend/resume: segue como está */ }
  });

  return { ensure, setVolumes, sfx, tone, playMusic, stopMusic, renderTrack, tracks: TRACKS };
})();
