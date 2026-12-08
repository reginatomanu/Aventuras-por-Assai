'use strict';
// Minigames das cenas: Pedidos do Tanabata (Parque Ikeda), Lanternas da Tenrikyo e Bon Odori (Shoshinji).
// game.js e world.js falam só com Minigame (start/stop/music/relayout/update/draw/active); daqui sai o jogo certo pelo id
// do portal (cidade.js: addMinigame(m, null, id)). Carregar depois dos arquivos de cada minigame e antes de world.js.

const MINI_GAMES = { tanabata: MiniTanabata, lanternas: MiniLanternas, bonodori: MiniBonOdori };
// Lugar de cada minigame: o desafio do lugar no Passaporte (SPOT_CHALLENGE, game.js) e o rótulo do portal
const MINI_INFO = {
  tanabata: { place: 'ikeda', label: 'TANABATA' },
  lanternas: { place: 'tenrikyo', label: 'LANTERNAS' },
  bonodori: { place: 'budista', label: 'BON ODORI' },
};

const Minigame = (() => {
  let cur = null, curId = null;
  return {
    start(id, exitCb) { curId = MINI_GAMES[id] ? id : 'tanabata'; cur = MINI_GAMES[curId]; cur.start(curId, exitCb); },
    stop() { if (cur) cur.stop(); },
    music() { if (cur) cur.music(); },
    relayout() { if (cur) cur.relayout(); },
    update() { if (cur) cur.update(); },
    draw(g) { if (cur) cur.draw(g); },
    get active() { return !!(cur && cur.active); },
    get id() { return curId; },
    info: () => (cur ? cur.info() : null),
  };
})();
