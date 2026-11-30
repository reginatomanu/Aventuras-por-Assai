'use strict';
// Dados do mundo aberto — o município de Assaí em um mapa só.
// Coordenadas em TILES de 16 px. Mapa de 200 x 140 tiles (3200 x 2240 px).
// Para mover ruas, prédios ou moradores, basta editar este arquivo.
//
// Fontes dos textos: site de turismo da Prefeitura (turismo.assai.pr.gov.br, páginas Início,
// Patrimônio Cultural, Natureza e Lazer, Turismo Rural e História) e a Proposta de Mundo Aberto.
// Todos os textos ainda precisam de revisão da Secretaria de Cultura e Turismo.

const WORLD_MW = 200, WORLD_MH = 140;

function buildAssaiMap(m) {
  const T = WT;
  m.fill(T.GRASS);

  // ---------- Pastos e gramados mais claros ----------
  for (let i = 0; i < 30; i++) m.ellipse(m.rand(4, 196), m.rand(4, 136), m.rand(3, 8), m.rand(2, 6), T.MEADOW);

  // ---------- Lavouras ----------
  // Cafezais ao norte ("Ouro Verde", anos 1940–50)
  m.rect(20, 4, 60, 28, T.COFFEE); m.rect(40, 4, 41, 28, T.DIRT);
  m.rect(64, 4, 92, 29, T.COFFEE); m.rect(78, 4, 79, 29, T.DIRT);
  // Soja e trigo (depois de 1975)
  m.rect(98, 4, 124, 20, T.SOY);
  m.rect(46, 34, 60, 62, T.SOY);
  m.rect(4, 70, 26, 106, T.SOY);
  m.rect(28, 92, 48, 106, T.SOY);
  m.rect(140, 22, 166, 40, T.SOY);
  m.rect(140, 42, 166, 51, T.PLOWED);
  m.rect(134, 102, 150, 110, T.SOY);
  m.rect(134, 88, 156, 96, T.COFFEE);
  // Algodão ao sul ("Ouro Branco", Capital do Algodão)
  m.rect(84, 116, 140, 136, T.COTTON); m.rect(112, 116, 113, 136, T.DIRT);
  m.rect(4, 116, 26, 136, T.COTTON);
  m.rect(54, 116, 78, 136, T.COTTON);

  // ---------- Mata e Rio Tibagi (leste) ----------
  for (let y = 0; y < WORLD_MH; y++) {
    const cx = 191 + Math.round(Math.sin(y * 0.07) * 3);
    const fx = 171 + Math.round(Math.sin(y * 0.11 + 1) * 2);
    for (let x = fx; x < cx - 4; x++) m.set(x, y, T.FOREST);
    m.set(cx - 4, y, T.SAND);
    for (let x = cx - 3; x <= cx + 3; x++) m.set(x, y, T.RIVER);
    m.set(cx + 4, y, T.SAND);
    for (let x = cx + 5; x < WORLD_MW; x++) m.set(x, y, T.FOREST);
  }
  // Borda do município (mata)
  m.rect(0, 0, WORLD_MW - 1, 1, T.FOREST); m.rect(0, WORLD_MH - 2, WORLD_MW - 1, WORLD_MH - 1, T.FOREST); m.rect(0, 0, 1, WORLD_MH - 1, T.FOREST);

  // ---------- Morro do Castelo (ponto mais alto do município) ----------
  const HX = 110, HY = 34;
  m.ellipse(HX, HY, 17, 12, T.FOREST);
  m.ellipse(HX, HY + 1, 15, 11, T.CLIFF, (x, y) => y >= HY);
  m.ellipse(HX, HY, 14, 9, T.HILL);
  m.rect(104, 35, 116, 41, T.PLAZA);
  m.rect(109, 42, 111, 46, T.STAIRS);

  // ---------- Ruas do centro ----------
  m.rect(62, 36, 92, 37, T.ROAD);      // Rua de cima
  m.rect(62, 47, 140, 48, T.ROAD);     // Rua do Memorial
  m.rect(62, 65, 160, 66, T.ROAD);     // Rua da Matriz (segue até o Colégio)
  m.rect(62, 83, 140, 84, T.ROAD);     // Rua do Templo
  m.rect(78, 36, 79, 112, T.ROAD);     // Avenida dos Ipês (acesso principal)
  m.rect(101, 47, 102, 96, T.ROAD);
  m.rect(128, 10, 129, 84, T.ROAD);    // saída para a PR-090
  m.rect(128, 10, 168, 11, T.ROAD);    // Rodovia PR-090
  m.rect(2, 111, 140, 112, T.ROAD);    // Rodovia de acesso
  m.rect(101, 97, 102, 110, T.DIRT);
  // Faixas de pedestre (a travessia da Dona Kiyoko)
  m.rect(96, 65, 97, 66, T.CROSS_H);
  m.rect(101, 70, 102, 71, T.CROSS_V);
  m.rect(78, 56, 79, 57, T.CROSS_V);

  // ---------- Estradas de terra roxa ----------
  m.rect(8, 65, 61, 66, T.DIRT);       // estrada oeste
  m.rect(30, 54, 31, 64, T.DIRT);      // Lagoa Kato
  m.rect(14, 31, 15, 64, T.DIRT);      // Sítio Ballarini
  m.rect(44, 67, 45, 78, T.DIRT);      // Rancho Suculentas
  m.rect(40, 113, 41, 124, T.DIRT);    // Estância Félix
  m.rect(128, 85, 129, 100, T.DIRT);   // rumo ao Sítio Kobo
  m.rect(128, 99, 160, 100, T.DIRT);
  m.rect(159, 101, 160, 112, T.DIRT);
  m.rect(172, 63, 172, 64, T.FOREST); m.rect(172, 67, 172, 68, T.FOREST);
  m.rect(161, 65, 172, 66, T.DIRT);    // rumo à Mata do Tibagi
  m.rect(173, 65, 183, 66, T.PATH);    // trilha dentro da mata
  m.rect(178, 61, 183, 70, T.MEADOW);  // clareira do mirante

  // ---------- Praça da Matriz ----------
  m.rect(84, 50, 99, 63, T.PLAZA);
  m.rect(85, 60, 87, 62, T.GARDEN); m.rect(96, 60, 98, 62, T.GARDEN);
  m.decal(88, 56, 96, 61, 'mosaic');

  // ---------- Templo Budista Shoshinji ----------
  m.rect(104, 68, 116, 81, T.GARDEN);
  m.rect(109, 75, 111, 82, T.PATH);
  m.rect(105, 76, 115, 77, T.PATH);

  // ---------- Praça esportiva ----------
  m.rect(117, 68, 127, 82, T.MEADOW);
  m.rect(118, 68, 126, 72, T.COURT); m.decal(118, 68, 126, 72, 'court');
  m.rect(118, 74, 126, 81, T.PITCH); m.decal(118, 74, 126, 81, 'pitch');

  // ---------- Parque Mitsuo Ikeda ----------
  m.rect(52, 87, 76, 108, T.MEADOW);
  m.ellipse(64, 98, 10, 7, T.PATH);
  m.ellipse(64, 98, 8, 5, T.WATER);
  m.rect(68, 88, 75, 92, T.COURT); m.decal(68, 88, 75, 92, 'court');
  m.rect(54, 104, 62, 105, T.MEADOW); m.decal(54, 104, 62, 105, 'malha');
  m.rect(64, 105, 65, 108, T.PATH);

  // ---------- Colégio Estadual de Educação Profissional + Agência Vale do Sol ----------
  m.rect(138, 52, 160, 64, T.MEADOW);
  m.rect(138, 61, 160, 64, T.PLAZA);
  m.decal(145, 61, 153, 63, 'swoosh');
  m.decal(154, 62, 160, 64, 'parking');

  // ---------- Igreja Tenrikyo Três Barras (PR-090) ----------
  m.rect(141, 2, 159, 7, T.GARDEN);
  m.rect(143, 8, 157, 9, T.PLAZA);

  // ---------- Lagoa Kato ----------
  m.ellipse(28, 46, 10, 7, T.SAND);
  m.ellipse(28, 46, 9, 6, T.WATER);
  m.rect(26, 53, 31, 53, T.SAND);

  // ---------- Zona rural: sítios ----------
  m.rect(8, 27, 22, 31, T.MEADOW);                    // Sítio Ballarini
  m.rect(36, 79, 54, 88, T.MEADOW); m.rect(38, 84, 52, 87, T.SUCC); // Rancho Suculentas
  m.rect(28, 124, 52, 135, T.MEADOW);                 // Estância Félix
  m.ellipse(40, 130, 10, 4, T.PATH); m.ellipse(40, 130, 8, 3, T.MEADOW);
  m.rect(150, 104, 168, 124, T.MEADOW); m.rect(150, 116, 166, 122, T.HORTA); // Sítio Kobo

  // ---------- Calçadas: grama encostada nas ruas da cidade ----------
  m.sidewalks(60, 30, 162, 98);

  // =================== OBJETOS ===================
  const tree = (x, y, type) => m.obj('tree', x, y, { type });

  // Memorial da Imigração Japonesa (castelo) + antenas, como na foto de drone
  m.obj('castle', HX, HY, { id: 'memorial', name: 'Memorial da Imigração Japonesa' });
  m.obj('antenna', HX + 4, HY, {}); m.obj('antenna', HX + 4, HY - 1, {});
  m.obj('plaque', 106, 40, { id: 'pl_memorial' });
  m.obj('toro', 105, 38); m.obj('toro', 115, 38);
  m.obj('portal', 107, 46, { stage: 3, label: 'FASE 1-3' });
  m.obj('busstop', 114, 46, { stop: 'memorial' });
  for (const [x, y] of [[104, 29], [116, 29], [102, 37], [118, 37]]) tree(x, y, 'sakura');

  // Praça da Matriz
  m.obj('church', 92, 53, { id: 'matriz' });
  m.obj('fountain', 92, 58, {});
  m.obj('board', 86, 56, { id: 'board' });
  m.obj('totem', 98, 56, { id: 'totem' });
  m.obj('plaque', 96, 54, { id: 'pl_matriz' });
  m.obj('busstop', 99, 64, { stop: 'praca' });
  for (const [x, y] of [[85, 51], [99, 51], [86, 61], [97, 61]]) m.obj('palm', x, y);
  m.obj('bench', 89, 62); m.obj('bench', 95, 62); m.obj('bench', 85, 58); m.obj('bench', 99, 59);
  m.obj('lamp', 88, 55); m.obj('lamp', 96, 58); m.obj('lamp', 84, 63); m.obj('lamp', 91, 63);

  // Caixa d'água do centro
  m.obj('watertower', 136, 44);

  // Templo Shoshinji
  m.obj('shoshinji', 110, 73, { id: 'shoshinji' });
  m.obj('bell', 114, 79, { id: 'sino' });
  m.obj('plaque', 108, 81, { id: 'pl_shoshinji' });
  m.obj('toro', 107, 78); m.obj('toro', 113, 78);
  m.obj('plant', 105, 80, { id: 'p1' }); m.obj('plant', 106, 78, { id: 'p2' }); m.obj('plant', 115, 81, { id: 'p3' });
  tree(104, 69, 'sakura'); tree(116, 70, 'green'); tree(105, 74, 'green');

  // Praça esportiva
  m.obj('goal', 118, 77, { flip: false }); m.obj('goal', 126, 77, { flip: true });
  m.obj('gym', 117, 73); m.obj('gym', 127, 73);
  m.obj('bench', 122, 82);

  // Parque Mitsuo Ikeda: lago com torii na água
  m.obj('torii', 64, 95, {});
  for (const [x, y] of [[54, 96], [74, 96], [58, 91], [70, 104]]) m.obj('toro', x, y);
  for (const [x, y, ty] of [[53, 89, 'sakura'], [56, 108, 'ipe-rosa'], [75, 107, 'ipe-amarelo'], [53, 100, 'ipe-branco'], [67, 88, 'sakura'], [76, 94, 'green'], [60, 88, 'green']]) tree(x, y, ty);
  m.obj('bench', 60, 102); m.obj('bench', 68, 102);
  m.obj('bin', 62, 106, { id: 'bin_parque' });
  m.obj('plaque', 66, 107, { id: 'pl_ikeda' });
  m.obj('portal', 72, 101, { stage: 2, label: 'FASE 1-2' });
  m.obj('busstop', 75, 109, { stop: 'parque' });

  // Avenida dos Ipês (acesso principal) — ipês dos dois lados
  const ipes = ['ipe-amarelo', 'ipe-branco', 'ipe-rosa', 'sakura'];
  let k = 0;
  for (let y = 86; y <= 109; y += 3) { tree(77, y, ipes[k % 4]); tree(80, y + 1, ipes[(k + 2) % 4]); k++; }
  for (let y = 38; y <= 42; y += 4) { tree(77, y, 'ipe-amarelo'); tree(80, y + 2, 'ipe-branco'); }
  m.obj('portal', 83, 104, { stage: 1, label: 'FASE 1-1' });
  m.obj('plaque', 82, 109, { id: 'pl_bemvindo' });

  // Colégio + Vale do Sol (foto: prédio branco com faixa vermelha, "S" no pátio, ônibus escolar)
  m.obj('ceep', 149, 59, { id: 'ceep' });
  m.obj('flag', 139, 61, { colors: ['#16a34a', '#f5b301'] }); m.obj('flag', 140, 61, { colors: ['#0b4ea2', '#16a34a'] }); m.obj('flag', 141, 61, { colors: ['#0055a4', '#f5b301'] });
  m.obj('schoolbus', 157, 64, {});
  m.obj('car', 155, 62, { color: '#f8fafc' }); m.obj('car', 160, 62, { color: '#dc2626' });
  m.obj('plaque', 143, 63, { id: 'pl_valedosol' });
  m.obj('plantspot', 138, 63, { id: 'plantspot' });
  m.obj('ipe', 138, 63, { id: 'ipe' });
  m.obj('busstop', 150, 67, { stop: 'valedosol' });
  tree(138, 53, 'green'); tree(160, 54, 'green');

  // Igreja Tenrikyo Três Barras
  m.obj('tenrikyo', 150, 7, { id: 'tenrikyo' });
  m.obj('plaque', 145, 9, { id: 'pl_tenrikyo' });
  m.obj('busstop', 147, 12, { stop: 'tenrikyo' });
  tree(142, 4, 'sakura'); tree(158, 4, 'sakura');

  // Lagoa Kato
  for (const [x, y, ty] of [[17, 41, 'green'], [19, 51, 'ipe-rosa'], [38, 42, 'green'], [36, 52, 'ipe-amarelo'], [28, 38, 'green'], [22, 38, 'green']]) tree(x, y, ty);
  m.obj('bench', 28, 55); m.obj('plaque', 25, 55, { id: 'pl_kato' });
  m.obj('busstop', 33, 63, { stop: 'kato' });

  // Sítio Ballarini
  m.obj('farmhouse', 14, 29, { w: 6, roof: '#a8442f' });
  m.obj('fence', 17, 31, { w: 5 }); m.obj('hay', 20, 29); m.obj('hay', 21, 30); m.obj('tractor', 9, 31);
  m.obj('plaque', 12, 32, { id: 'pl_ballarini' });
  m.obj('busstop', 16, 36, { stop: 'ballarini' });

  // Rancho Suculentas
  m.obj('greenhouse', 40, 82, {});
  m.obj('farmhouse', 50, 82, { w: 5, roof: '#c9603e' });
  for (const [x, y] of [[39, 86], [43, 87], [47, 86], [51, 87]]) m.obj('pots', x, y);
  for (const [x, y] of [[41, 85], [49, 85], [37, 87]]) m.obj('cactus', x, y);
  m.obj('plaque', 46, 80, { id: 'pl_suculentas' });
  m.obj('busstop', 46, 77, { stop: 'suculentas' });

  // Estância Félix: redes e trilha ecológica
  m.obj('farmhouse', 36, 127, { w: 6, roof: '#b5502f' });
  m.obj('hammock', 45, 128, {}); m.obj('hammock', 46, 132, {});
  for (const [x, y] of [[30, 125], [50, 125], [31, 134], [50, 134], [40, 133]]) tree(x, y, 'green');
  m.obj('plaque', 43, 125, { id: 'pl_felix' });
  m.obj('busstop', 42, 123, { stop: 'felix' });

  // Sítio Kobo: horta e tradição agrícola japonesa
  m.obj('farmhouse', 157, 115, { w: 6, roof: '#7b8794', japanese: true });
  m.obj('fence', 150, 123, { w: 17 });
  m.obj('hay', 165, 110); m.obj('tractor', 152, 108);
  m.obj('plaque', 161, 115, { id: 'pl_kobo' });
  m.obj('busstop', 162, 104, { stop: 'kobo' });

  // Lavouras: fardos de algodão, trator, casa de colono
  m.obj('bale', 100, 115); m.obj('bale', 102, 115); m.obj('bale', 101, 114);
  m.obj('tractor', 120, 114);
  m.obj('farmhouse', 90, 115, { w: 4, roof: '#c2563a' });
  m.obj('bale', 18, 115); m.obj('hay', 150, 41);

  // Mata do Tibagi: tronco caído fecha a trilha até ajudar a comunidade
  m.obj('gate', 172, 66, { id: 'gate' });
  m.obj('plaque', 170, 64, { id: 'pl_gate' });
  m.obj('busstop', 166, 67, { stop: 'mata' });
  m.obj('plaque', 182, 63, { id: 'pl_tibagi' });
  m.obj('bench', 180, 69);

  // Casa da família + bairros com casas de telhado de barro
  m.houseBlocks([
    [62, 31, 92, 35], [62, 38, 77, 46], [80, 38, 91, 46], [62, 49, 77, 64], [103, 49, 127, 64], [130, 49, 136, 64],
    [130, 38, 140, 46], [62, 67, 77, 82], [80, 67, 100, 82], [130, 67, 140, 82], [80, 85, 100, 96], [103, 85, 127, 96], [130, 85, 140, 96],
  ], { home: [62, 49, 77, 64] });

  // Postes nas ruas do centro
  for (const y of [46, 64, 82]) for (let x = 64; x <= 138; x += 8) m.lamp(x, y);
  for (let y = 50; y <= 108; y += 8) m.lamp(80, y);

  // ---------- Zonas (nome que aparece ao entrar; "main" contam para "Conhecer Assaí") ----------
  m.zone('memorial', 'Memorial da Imigração Japonesa', 94, 22, 126, 46, { main: true, short: 'CASTELO', bus: 'memorial' });
  m.zone('praca', 'Praça da Matriz', 84, 49, 99, 64, { main: true, short: 'MATRIZ', bus: 'praca' });
  m.zone('shoshinji', 'Templo Budista Shoshinji', 103, 67, 116, 82, { main: true, short: 'TEMPLO' });
  m.zone('esportes', 'Praça Esportiva', 117, 67, 127, 82, { main: true });
  m.zone('parque', 'Parque Mitsuo Ikeda', 52, 87, 76, 110, { main: true, short: 'IKEDA', bus: 'parque' });
  m.zone('avenida', 'Avenida dos Ipês', 77, 85, 80, 112, {});
  m.zone('valedosol', 'Colégio e Agência Vale do Sol', 137, 52, 161, 67, { main: true, short: 'VALE DO SOL', bus: 'valedosol' });
  m.zone('tenrikyo', 'Igreja Tenrikyo Três Barras', 139, 0, 161, 12, { main: true, short: 'TENRIKYO', bus: 'tenrikyo' });
  m.zone('kato', 'Lagoa Kato', 16, 37, 42, 64, { main: true, short: 'L. KATO', bus: 'kato' });
  m.zone('ballarini', 'Sítio Ballarini', 6, 24, 24, 37, { main: true, short: 'BALLARINI', bus: 'ballarini' });
  m.zone('suculentas', 'Rancho Suculentas', 36, 74, 54, 88, { main: true, short: 'SUCULENTAS', bus: 'suculentas' });
  m.zone('felix', 'Estância Félix', 28, 122, 52, 136, { main: true, short: 'FELIX', bus: 'felix' });
  m.zone('kobo', 'Sítio Kobo', 150, 101, 168, 124, { main: true, short: 'KOBO', bus: 'kobo' });
  m.zone('mata', 'Mata do Tibagi', 161, 60, 177, 72, { short: 'MATA', bus: 'mata' });
  m.zone('tibagi', 'Mirante do Rio Tibagi', 178, 58, 190, 72, { main: true, short: 'TIBAGI' });
  m.zone('algodao', 'Lavouras de Algodão', 0, 113, 140, 139, { short: 'ALGODAO' });
  m.zone('cafe', 'Cafezais', 18, 2, 94, 29, { short: 'CAFE' });
  m.zone('soja', 'Plantações de Soja', 0, 66, 50, 110, { short: 'SOJA' });
  m.zone('centro', 'Centro de Assaí', 60, 30, 142, 98, {});
  m.zone('rural', 'Zona Rural de Assaí', 0, 0, WORLD_MW - 1, WORLD_MH - 1, {});
}

// Pontos do ônibus circular (viagem rápida entre lugares já descobertos)
const WORLD_BUS = {
  praca: 'Praça da Matriz', memorial: 'Memorial (Castelo)', parque: 'Parque Mitsuo Ikeda', valedosol: 'Vale do Sol',
  tenrikyo: 'Tenrikyo Três Barras', kato: 'Lagoa Kato', ballarini: 'Sítio Ballarini', suculentas: 'Rancho Suculentas',
  felix: 'Estância Félix', kobo: 'Sítio Kobo', mata: 'Mata do Tibagi',
};

// Aparência dos moradores (a sheet do José/Sakura recolorida)
const WORLD_LOOKS = {
  kiyoko: { base: 'female', cloth: '#c4b5fd', hue: 210, hair: '#c9c9cf', skin: 0.98, bg: '#ede9fe' },
  rosa: { base: 'female', cloth: '#86efac', hue: 120, hair: '#5b3a1f', skin: 0.78, bg: '#dcfce7' },
  hideo: { base: 'male', cloth: '#fdba74', hue: 25, hair: '#3f3f46', skin: 0.95, bg: '#ffedd5' },
  severino: { base: 'male', cloth: '#bfdbfe', hue: 40, hair: '#9ca3af', skin: 0.72, bg: '#dbeafe' },
  julio: { base: 'male', cloth: '#93c5fd', hue: 200, hair: '#1f2937', skin: 0.82, bg: '#dbeafe' },
  neide: { base: 'female', cloth: '#f9a8d4', hue: 300, hair: '#7c4a2a', skin: 0.88, bg: '#fce7f3' },
  akemi: { base: 'female', cloth: '#fecaca', hue: 0, hair: '#111827', skin: 1, bg: '#fee2e2' },
  tadashi: { base: 'male', cloth: '#d9f99d', hue: 90, hair: '#d1d5db', skin: 0.95, bg: '#ecfccb' },
  zeca: { base: 'male', cloth: '#fde68a', hue: 160, hair: '#3b2416', skin: 0.85, bg: '#fef9c3' },
  lurdes: { base: 'female', cloth: '#fdba74', hue: 30, hair: '#9ca3af', skin: 0.8, bg: '#ffedd5' },
  ana: { base: 'female', cloth: '#a3b18a', hue: 100, hair: '#3b2416', skin: 0.9, bg: '#ecfccb' },
  leo: { base: 'male', cloth: '#fcd34d', hue: 220, hair: '#1f2937', skin: 0.8, bg: '#fef3c7' },
  bia: { base: 'female', cloth: '#67e8f9', hue: 180, hair: '#5b3a1f', skin: 0.9, bg: '#cffafe' },
  yumi: { base: 'female', cloth: '#fbcfe8', hue: 320, hair: '#111827', skin: 1, bg: '#fce7f3' },
  joaquim: { base: 'male', cloth: '#e7e5e4', hue: 15, hair: '#e5e7eb', skin: 0.85, bg: '#f5f5f4' },
  mariko: { base: 'female', cloth: '#e0e7ff', hue: 240, hair: '#d1d5db', skin: 0.98, bg: '#e0e7ff' },
};

// Moradores: posição (tile), raio de passeio e horário em que ficam na rua.
const WORLD_NPCS = [
  { id: 'kiyoko', name: 'Dona Kiyoko', x: 93, y: 63, wander: 2, hours: [7, 20] },
  { id: 'yumi', name: 'Yumi', x: 89, y: 59, wander: 3, hours: [8, 21] },
  { id: 'akemi', name: 'Akemi, guia do Memorial', x: 110, y: 39, wander: 3, hours: [9, 17], closed: [1] },
  { id: 'hideo', name: 'Sr. Hideo', x: 108, y: 79, wander: 2, hours: [7, 18] },
  { id: 'leo', name: 'Léo', x: 122, y: 77, wander: 3, hours: [8, 19] },
  { id: 'bia', name: 'Bia', x: 121, y: 70, wander: 2, hours: [8, 19] },
  { id: 'rosa', name: 'Rosa, guarda do parque', x: 60, y: 106, wander: 3, hours: [6, 21] },
  { id: 'julio', name: 'Prof. Júlio', x: 147, y: 63, wander: 2, hours: [8, 18] },
  { id: 'mariko', name: 'Dona Mariko', x: 152, y: 9, wander: 2, hours: [8, 17] },
  { id: 'joaquim', name: 'Seu Joaquim', x: 72, y: 30, wander: 3, hours: [6, 18] },
  { id: 'zeca', name: 'Zeca', x: 18, y: 32, wander: 2, hours: [6, 18] },
  { id: 'neide', name: 'Dona Neide', x: 44, y: 84, wander: 2, hours: [8, 17] },
  { id: 'lurdes', name: 'Dona Lurdes', x: 41, y: 129, wander: 2, hours: [7, 20] },
  { id: 'severino', name: 'Seu Severino', x: 104, y: 114, wander: 3, hours: [6, 18] },
  { id: 'tadashi', name: 'Seu Tadashi', x: 152, y: 113, wander: 2, hours: [6, 18] },
  { id: 'ana', name: 'Ana, guarda florestal', x: 169, y: 67, wander: 1, hours: [7, 19] },
];

// Lixo do lago do Parque Ikeda (missão "Lago limpo")
const WORLD_TRASH = [[55, 98], [58, 93], [70, 93], [73, 99], [69, 104], [57, 103]];

// Capítulos do Modo História (painéis do Memorial). Fatos da Proposta de Mundo Aberto.
const WORLD_CHAPTERS = [
  ['1. A entrada na mata (1932)', 'Em 1º de maio de 1932, pioneiros japoneses liderados por Miyuki Saito, com apoio da colonizadora BRATAC, abriram a trilha na mata do vale do Rio Tibagi. A BRATAC comprou a Fazenda Três Barras, com 13.600 alqueires.'],
  ['2. O sol nascente (1932)', 'O nome Assaí vem de "Asahi", que quer dizer sol nascente em japonês. As ruas foram marcadas no morro e as terras planas ficaram para a lavoura.'],
  ['3. Terra roxa e algodão (1934)', 'Em 1934, Heiju Akagui bateu o recorde de 360 arrobas de algodão por alqueire na terra roxa de Assaí.'],
  ['4. O templo da comunidade (1948)', 'O Templo Budista Shoshinji foi inaugurado em 13 de outubro de 1948, construído todo em madeira com a ajuda dos fiéis. É o templo budista em atividade mais antigo do Paraná.'],
  ['5. Ouro Verde e a chegada do José (1950–1960)', 'Foi o auge do café ("Ouro Verde") e depois do algodão ("Ouro Branco"): Assaí ficou conhecida como Capital do Algodão, com seis usinas. A vinda de famílias do Nordeste ainda está em pesquisa para este capítulo.'],
  ['6. A Geada Negra (1975)', 'Na noite de 18 de julho de 1975 a Geada Negra destruiu os cafezais. A cidade se reinventou com soja, milho e trigo mecanizados, e mais tarde com uva Itália e horticultura.'],
  ['7. O primeiro Tanabata (1978)', 'Em 1978 Assaí fez a primeira Festa do Tanabata do Brasil: os pedidos são escritos em tiras de papel e pendurados no bambu.'],
  ['8. O castelo (2018)', 'O Memorial da Imigração Japonesa foi inaugurado em maio de 2018, nos 110 anos da imigração. Tem 25 metros e foi inspirado no castelo de Himeji, no Japão.'],
  ['9. Vale do Sol (hoje)', 'Assaí entrou para a lista das comunidades mais inteligentes do mundo e virou referência com a Agência de Inovação Vale do Sol.'],
];

// Placas de informação (o que aparece ao ler cada placa)
const WORLD_PLAQUES = {
  pl_memorial: ['MEMORIAL DA IMIGRAÇÃO JAPONESA', 'Inaugurado em maio de 2018, no ponto mais alto do município. Quatro andares inspirados no castelo de Himeji, no Japão, com vista de 360° da cidade.', 'Abre de terça a domingo, das 9h às 17h. Aqui também fica a Secretaria de Cultura e Turismo.'],
  pl_matriz: ['IGREJA MATRIZ SÃO JOSÉ', 'O coração da cidade, na praça arborizada. Repare nos vitrais bem cuidados!', 'Aberta todos os dias, das 7h às 19h. Tem as festividades do padroeiro São José.'],
  pl_shoshinji: ['TEMPLO BUDISTA SHOSHINJI', 'Inaugurado em 13 de outubro de 1948, todo em madeira, construído com a ajuda dos fiéis.', 'É o templo budista em atividade mais antigo do Paraná. Visitas aos sábados e domingos, das 9h às 16h, com agendamento.'],
  pl_ikeda: ['PARQUE MITSUO IKEDA', 'A principal área verde da cidade: lago, pistas de caminhada, quadras e as tradicionais canchas de malha.', 'Aberto todos os dias, das 6h às 21h.'],
  pl_bemvindo: ['BEM-VINDO A ASSAÍ!', 'Assaí foi fundada em 1932 por imigrantes japoneses, com a colonizadora BRATAC. O município foi instalado em 28 de janeiro de 1944.', 'Censo 2022: 13.797 habitantes. Cuidar de pessoas é o nosso lema!'],
  pl_valedosol: ['AGÊNCIA DE INOVAÇÃO VALE DO SOL', 'Agência de Inovação e Transformação Digital de Assaí, no Colégio Estadual de Educação Profissional.', 'Assaí é reconhecida como Comunidade Inteligente: tecnologia para cuidar das pessoas.'],
  pl_tenrikyo: ['IGREJA TENRIKYO TRÊS BARRAS', 'Fundada em 26 de janeiro de 1950, às margens da PR-090.', 'Prédio de alvenaria com as linhas de telhado da arquitetura japonesa. Visitas internas com agendamento.'],
  pl_kato: ['LAGOA KATO', 'Lagoa tranquila que reflete o pôr do sol. Ótima para fotos!', 'Não é permitido nadar. No fim da tarde, leve repelente. Aberta das 6h às 19h.'],
  pl_ballarini: ['SÍTIO BALLARINI', 'Sítio de família com paisagem do campo e a tradição campeira.', 'Refeições e visitas nos fins de semana, com reserva.'],
  pl_suculentas: ['RANCHO SUCULENTAS', 'Jardim rústico com muitas suculentas e cactos.', 'Tem plantio guiado e venda de mudas. De sexta a domingo, com agendamento.'],
  pl_felix: ['ESTÂNCIA FÉLIX', 'Lazer completo: redes, trilhas ecológicas e comida caipira.', 'Boa para grupos grandes. Fins de semana e feriados, com reserva.'],
  pl_kobo: ['SÍTIO KOBO', 'Estrada rural, km 5. Une a cultura rural brasileira com as tradições agrícolas japonesas.', 'Degustação de produtos da roça, conversa sobre a agricultura japonesa e histórias dos pioneiros. De sexta a domingo, com agendamento.'],
  pl_gate: ['TRILHA DA MATA DO TIBAGI', 'Uma árvore caiu na trilha. A guarda florestal Ana só libera a passagem para quem já ajudou a comunidade.'],
  pl_tibagi: ['MIRANTE DO RIO TIBAGI', 'Foi por este vale que os pioneiros chegaram em 1932, na antiga Fazenda Três Barras.', 'Daqui começa o Capítulo 1 do Modo História: "A entrada na mata".'],
};

// Missões de cuidado: cada uma dá 1 Coração da Comunidade
const WORLD_MISSIONS = [
  { id: 'lixo', title: 'Lago limpo', giver: 'Rosa (Parque Ikeda)', desc: 'Recolha o lixo em volta do lago do Parque Ikeda e jogue na lixeira.' },
  { id: 'travessia', title: 'Travessia segura', giver: 'Dona Kiyoko (Praça da Matriz)', desc: 'Acompanhe a Dona Kiyoko pela faixa de pedestres até o Templo Shoshinji.' },
  { id: 'jardim', title: 'Jardim do templo', giver: 'Sr. Hideo (Templo Shoshinji)', desc: 'Encha o regador na fonte da praça e regue as 3 plantas do jardim do templo.' },
  { id: 'chapeu', title: 'Achados e perdidos', giver: 'Seu Severino (lavoura de algodão)', desc: 'Encontre o chapéu de palha que o Seu Severino perdeu perto da Lagoa Kato.' },
  { id: 'ipe', title: 'Plante um ipê', giver: 'Prof. Júlio (Vale do Sol)', desc: 'Busque uma muda no Rancho Suculentas e plante no canteiro do Vale do Sol.' },
];

// Conversas dos moradores. w = API do mundo (ver World.api em world.js).
const WORLD_TALK = {
  kiyoko(w) {
    const s = w.m('travessia');
    if (s === 0) {
      w.say(['Ah, que bom te ver! Eu queria ir ao Templo Shoshinji, mas essa rua tem tanto carro...', 'Você me acompanha até lá? Vamos pela faixa de pedestres, viu?'], {
        choices: [['Claro, vamos juntos!', () => { w.setM('travessia', 1); w.follow('kiyoko'); w.say('Obrigada! Vou bem atrás de você. O templo fica do outro lado da rua, à direita.'); }], ['Agora não posso', () => w.say('Tudo bem, fico aqui na praça mais um pouco.')]],
      });
    } else if (s === 1) w.say('Estou logo atrás de você! O templo fica passando a faixa, do outro lado da rua.');
    else w.say(w.pick(['Obrigada de novo pela ajuda! Cuidar de pessoas é o que faz Assaí ser Assaí.', 'Meus pais chegaram aqui quando tudo era mata. Hoje olha só essa praça!', 'Já foi na Festa do Tanabata? A gente pendura os pedidos no bambu.']));
  },
  yumi(w) {
    w.say(w.pick([
      ['Sabia que a primeira Festa do Tanabata do Brasil foi aqui em Assaí, em 1978?', 'A gente escreve um pedido numa tira de papel e pendura no bambu. Qual seria o seu pedido para a cidade?'],
      ['Tem também o Bon Odori, a festa com dança em roda para celebrar a cultura e a gratidão.'],
      ['Nas escolas daqui tem aula de português, inglês e japonês. Eu já sei contar até cem em japonês!'],
    ]));
  },
  akemi(w) {
    w.say(['Bem-vindos ao Memorial da Imigração Japonesa! O castelo tem 25 metros e foi inspirado no castelo de Himeji, no Japão.', 'Lá dentro ficam os painéis da história da cidade. Quer ver os capítulos?'], {
      choices: [['Ver os painéis', () => w.chapters()], ['Depois', () => w.say('Volte quando quiser! Abrimos de terça a domingo, das 9h às 17h.')]],
    });
  },
  hideo(w) {
    const s = w.m('jardim');
    if (s === 0) {
      w.say(['Olá! Este templo foi erguido em 1948, tábua por tábua, pela comunidade.', 'Hoje o jardim está com sede. Você me ajuda a regar as plantas? A fonte da Praça da Matriz tem água boa.'], {
        choices: [['Eu ajudo!', () => { w.setM('jardim', 1); w.give('regador', 0); w.say('Leve este regador. Encha na fonte da praça e regue as 3 plantas murchas do jardim.'); }], ['Agora não', () => w.say('Sem pressa. As plantas esperam.')]],
      });
    } else if (s === 1) {
      if (w.wateredCount() >= 3) { w.setM('jardim', 3); w.take('regador', 99); w.heart('jardim'); w.say('Olha como as flores abriram! Muito obrigado. Quem cuida do jardim cuida da comunidade.'); }
      else w.say(`Já regou ${w.wateredCount()} de 3 plantas. A fonte da praça enche o regador.`);
    } else w.say(w.pick(['O sino do templo toca nas cerimônias. O som vai longe!', 'Madeira bem cuidada dura muitas gerações. Este templo é a prova.', 'Volte no fim de semana: as visitas são aos sábados e domingos, com agendamento.']));
  },
  leo(w) {
    w.say(w.pick([
      ['Logo vai ter o Desafio da Temporada: uma caça ao tesouro por toda Assaí, igual para todo mundo!', 'Quem encontrar mais itens e ajudar mais gente sobe no ranking do totem da praça.'],
      ['Aposto corrida até a trave! ...Brincadeira, os minijogos de competição ainda estão sendo montados.'],
    ]));
  },
  bia(w) {
    w.say(w.pick([['Eu treino aqui depois da aula. Essa quadra é a melhor da cidade!'], ['No Parque Ikeda também tem quadra e as canchas de malha. Meu avô joga malha toda semana.']]));
  },
  rosa(w) {
    const s = w.m('lixo');
    if (s === 0) {
      w.say(['Bom dia! Eu cuido do Parque Mitsuo Ikeda.', 'Alguém deixou lixo em volta do lago... Você me ajuda a recolher? São 6 pedaços.'], {
        choices: [['Vou recolher!', () => { w.setM('lixo', 1); w.spawnTrash(); w.say('Obrigada! Depois é só jogar tudo na lixeira verde perto da placa.'); }], ['Agora não', () => w.say('Tudo bem. O parque abre das 6h às 21h.')]],
      });
    } else if (s === 1) w.say(`Faltam ${w.trashLeft()} pedaços de lixo. Depois jogue na lixeira verde!`);
    else w.say(w.pick(['O lago está brilhando! Os peixinhos agradecem.', 'À noite as lanternas de pedra acendem em volta do lago. Fica lindo!', 'Já viu o torii dentro d\'água? É o cartão-postal do parque.']));
  },
  julio(w) {
    const s = w.m('ipe');
    if (s === 0) {
      w.say(['Olá! Aqui funciona a Agência de Inovação Vale do Sol, junto do Colégio Estadual de Educação Profissional.', 'Comunidade inteligente também é comunidade verde. Quer plantar um ipê no canteiro aqui do lado?'], {
        choices: [['Quero plantar!', () => { w.setM('ipe', 1); w.say('Ótimo! A Dona Neide, do Rancho Suculentas, separou uma muda. Fica na estrada de terra a oeste da cidade.'); }], ['Depois', () => w.say('Estarei aqui. Também temos desafios de lógica e energia solar chegando!')]],
      });
    } else if (s === 1) w.say(w.has('muda') ? 'Você trouxe a muda! Plante no canteiro marcado, à esquerda do prédio.' : 'A muda está com a Dona Neide, no Rancho Suculentas, a oeste da cidade.');
    else w.say(w.pick([
      ['Quando o ipê crescer, vai ficar todo amarelo. Leva uns dias!'],
      ['Em breve: montar um circuito de energia solar, programar um robô com setas e acertar o tempo de um semáforo inteligente.'],
      ['Assaí ficou entre as comunidades mais inteligentes do mundo. Tecnologia para cuidar das pessoas!'],
    ]));
  },
  neide(w) {
    const s = w.m('ipe');
    if (s === 1 && !w.has('muda') && !w.flag('ipePlanted')) { w.give('muda', 1); w.say(['Ah, você veio buscar a muda do Prof. Júlio! Aqui está um ipê-amarelo novinho.', 'Plante com carinho e regue nos primeiros dias.']); }
    else w.say(w.pick([['Aqui no rancho tem suculenta e cacto de tudo quanto é jeito. Tem até plantio guiado!'], ['Suculenta gosta de sol e pouca água. Já gente gosta de sol e muita conversa!']]));
  },
  severino(w) {
    const s = w.m('chapeu');
    if (s === 0) {
      const lines = ['Ô, tudo bom? Eu trabalho na lavoura desde moço.', 'Perdi meu chapéu de palha ontem, lá pelos lados da Lagoa Kato. Era do meu pai...'];
      if (w.isJose) lines.push('(José puxa uma prosa com o Seu Severino, que conta mais da roça.)', 'Nos anos 1960 Assaí era a Capital do Algodão: tinha seis usinas! O algodão era o "Ouro Branco".');
      w.say(lines, {
        choices: [['Eu procuro pra você!', () => { w.setM('chapeu', 1); w.say('Deus te pague! A Lagoa Kato fica a oeste, seguindo a estrada de terra roxa.'); }], ['Agora não', () => w.say('Tá certo. Qualquer coisa, tô por aqui no algodoal.')]],
      });
      if (w.isJose) w.bonus('severino_prosa', 100);
    } else if (s === 1) {
      if (w.has('chapeu')) { w.take('chapeu'); w.setM('chapeu', 3); w.heart('chapeu'); w.say(['Meu chapéu! Você achou! Muito obrigado, de coração.', 'Com ele na cabeça, o sol da roça nem pega.']); }
      else w.say('Deve estar na beira da Lagoa Kato, a oeste. É um chapéu de palha com fita vermelha.');
    } else w.say(w.pick([['Algodão bom nasce da terra roxa. Essa terra é um tesouro!'], ['Depois das geadas, a cidade plantou soja, milho e trigo. A roça sabe se reinventar.']]));
  },
  joaquim(w) {
    const lines = w.pick([
      ['Isto aqui é cafezal. Nos anos 1940 e 1950 o café era o "Ouro Verde" de Assaí.', 'Mas na noite de 18 de julho de 1975 veio a Geada Negra e queimou os cafezais numa noite só.'],
      ['Depois da geada a cidade mudou: veio a soja, o milho, o trigo, e depois até uva Itália.'],
    ]);
    if (w.isJose) lines.push('(Seu Joaquim gosta da prosa do José e conta que o pai dele também veio de longe para trabalhar na roça.)');
    w.say(lines);
    if (w.isJose) w.bonus('joaquim_prosa', 100);
  },
  zeca(w) { w.say(w.pick([['Aqui no sítio a gente mantém a tradição campeira. No fim de semana tem comida boa, com reserva!'], ['O trator é velho, mas não falha. Igual eu!']])); },
  lurdes(w) {
    w.say(w.pick([['Bem-vindos à Estância Félix! Pode deitar na rede, que o tempo passa devagar.'], ['Hoje tem comida caipira: arroz, feijão tropeiro e doce de abóbora.'], ['A trilha ecológica dá a volta toda no bosque. Vai com calma!']]));
  },
  tadashi(w) {
    const lines = w.pick([
      ['Aqui no sítio a gente mistura a roça brasileira com a tradição agrícola japonesa.', 'Meu avô contava dos pioneiros que chegaram em 1932, abrindo a mata do Tibagi.'],
      ['A horta japonesa é bem caprichada: cada canteiro no seu tempo.'],
    ]);
    w.say(lines);
  },
  mariko(w) {
    const lines = ['Esta é a Igreja Tenrikyo Três Barras, fundada em 26 de janeiro de 1950.'];
    if (!w.isJose) lines.push('(Sakura lê a placa em japonês e explica: "três barras" era o nome da fazenda onde Assaí começou!)');
    lines.push('Repare nas linhas do telhado: é arquitetura japonesa em alvenaria.');
    w.say(lines);
    if (!w.isJose) w.bonus('mariko_leitura', 100);
  },
  ana(w) {
    const gate = w.flag('gateOpen');
    if (gate) { w.say('A trilha está livre. Vá até o mirante do Rio Tibagi, mas não saia do caminho!'); return; }
    if (w.hearts >= 3) {
      w.openGate();
      w.say(['Você já ajudou muita gente na cidade. Merece conhecer a mata!', 'Pronto, tirei o tronco da trilha. Siga até o mirante do Rio Tibagi.']);
    } else w.say([`Uma árvore caiu na trilha. Só levo até o Rio Tibagi quem já ajudou a comunidade: você tem ${w.hearts} de 3 corações.`, 'O quadro de missões da Praça da Matriz mostra quem precisa de ajuda.']);
  },
};
