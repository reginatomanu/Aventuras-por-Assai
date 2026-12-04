# Aventuras por Assaí

Um jogo de aventura em mundo aberto e plataforma 2D em **Pixel Art** com densidade uniforme (384×216 nativo), ambientado nas paisagens de **Assaí (PR)** nas cores **Azul França** e **Amarelo Imperial**.

**Jogue agora pelo navegador (PC e Celular):**  
**[https://reginatomanu.github.io/Aventuras-por-Assai/](https://reginatomanu.github.io/Aventuras-por-Assai/)**

---

## Mundo aberto: todo o município de Assaí

O jogo começa num mapa de cima (vista 3/4, estilo RPG 16-bit) com a **geografia real de Assaí**: a grade de ruas, as quadras, praças, o Lago Ikeda, o Ribeirão Peroba, as rodovias, as matas e as lavouras saem do OpenStreetMap e de imagem de satélite. O mapa é girado 24° para a grade de ruas da cidade ficar reta na tela; o miolo da cidade usa 6 m por tile e a zona rural 13 m por tile.

- **Centro (nas posições reais):** Memorial da Imigração Japonesa (castelo) no morro, Praça e Igreja Matriz São José (duas torres), Templo Budista Shoshinji, Parque Mitsuo Ikeda ("Zerinho", lago com torii e passarela), Avenida Rio de Janeiro com ipês e o Colégio Estadual de Educação Profissional com a Agência de Inovação Vale do Sol.
- **Arredores:** Igreja Tenrikyo Três Barras, Templo Budista Nitirem, Lagoa Kato, cafezais, soja, algodão e terra roxa.
- **Relógio e dias:** 10 minutos do jogo a cada 7 segundos, de 6h às 2h; pôr do sol, noite com luzes acesas e música que muda com a hora. Dormir em casa salva o jogo.
- **Guia da cidade (NPC Tuti):** recebe o jogador na chegada a Assaí, pode caminhar junto comentando cada ponto turístico, levar direto aos principais locais da cidade ou dar dicas contextuais do que fazer a seguir.
- **Missões "Cuidar de Pessoas":** rota principal com 7 capítulos (boas-vindas, travessia segura com a Dona Kiyoko, os gatinhos da Dona Cida, o lago limpo com a Mari, a memória da cidade com o Prof. Kenji, o sensor do Vale do Sol para o Seu Tonho e o encerramento) e missões secundárias que vão sendo desbloqueadas. O roteiro fica em `js/quests.js`.
- **Quadro de missões** (botão de pergaminho ou na praça): mostra todas as missões e deixa escolher qual seguir. A missão escolhida aparece no HUD, com uma estrela dourada em cima do objetivo, uma seta na borda da tela com a distância e um losango no mapa.
- **Tuti, o guia:** já chega junto no começo e acompanha o jogador, comentando cada passo da missão.
- **Fase bônus:** ao concluir algumas missões, uma fase de plataforma curta, cheia de flores, para ganhar pontos extras.
- **Moradores:** Yumi (floricultura), Davi (estudante do CEEP), Seu Tonho (agricultor), Dona Cida (protetora dos animais), Prof. Kenji (guia do Memorial), Seu Severino (sanfoneiro), Dona Kiyoko e Mari (fotógrafa), com sprites de 4 direções (`assets/npc-sheet.png`, gerada por `tools/build_npc_atlas.py`).
- **Ônibus circular** entre os lugares já descobertos, **mapa do município** (tecla M) clicável para viajar e aba de **pontos turísticos** com fotos.
- **Fases de plataforma** viram desafios dentro dos locais, por portais dourados: 1-1 na Avenida Rio de Janeiro, 1-2 no Parque Ikeda e 1-3 na subida do Memorial.

Arquivos: `js/world-map.js` (terreno gerado por `python tools/build_world_map.py` a partir de `assets/src/osm-assai.json` e `assets/src/landcover.png`; ruas © colaboradores do OpenStreetMap, ODbL), `js/world-data.js` (prédios, moradores, falas e placas, posicionados pelos pontos reais), `js/world-art.js` (pixel art dos tiles e prédios) e `js/world.js` (motor do mapa). Os textos ainda precisam de revisão da Secretaria de Cultura e Turismo.

## Recursos das fases

- **2 Personagens jogáveis:** **Sakura** e **José**, com diálogo de abertura quebrando a 4ª parede.
- **3 Fases + 1 Fase Secreta:**
  1. **1-1 — Avenida dos Ipês (Dia):** cerejeiras, ipês brancos e amarelos, Toriis e cidade ao fundo com efeito paralaxe.
  2. **1-2 — Parque Ikeda (Entardecer):** laguinho com Torii iluminado, plataformas móveis e uma passagem escondida para a fase secreta (desbloqueada ao acender todas as lanternas).
  3. **1-3 — Rumo ao Castelo (Noite):** noite estrelada com lanternas iluminando o caminho até o **Castelo Japonês de Assaí**.
  4. **Jardim Secreto:** fase bônus repleta de flores de sakura e lanternas douradas.
- **Sistema de Pontuação e 3 Estrelas:**
  - Flores de Sakura: **+50 pts**
  - Lanternas Japonesas (acendem e soltam luzes ao bater a cabeça): **+300 pts** (douradas: **+500 pts**)
  - Bichinhos (derrotados pulando em cima): **+400 pts**
  - Tropeçar em um bichinho: perde **1 coração** e **-150 pts**
  - **3 Estrelas por fase:** concluir a fase, bater o tempo meta e atingir 60% da pontuação base.
- **Conquistas:** Iluminador (todas as lanternas da fase), Guardião de Assaí (todos os bichinhos da fase), Explorador (fase secreta), Três Estrelas e Intocável.
- **Trilha Sonora & Áudio 8-bit:** música procedural em escala pentatônica japonesa + efeitos sonoros com volumes independentes.
- **Configurações completas:** idioma (**Português**, **English**, **Español**), volume de música e SFX separados, tamanho do HUD, exibição/tamanho/opacidade dos botões touch, modo canhoto e tela cheia.
- **Ranking pronto para integração em aplicativos:** funciona localmente via `localStorage` e expõe `window.AventurasAssai` para integração com contas de usuários externos.

---

## Integração com Aplicativo Externo

```js
// Define o jogador logado no app hospedeiro
window.AventurasAssai.setPlayer({ id: 'user-123', name: 'Manu' });

// Conecta o ranking ao seu backend
window.AventurasAssai.setRankingProvider({
  async submit(entry) { /* envia para sua API */ },
  async fetchTop(limit) { /* retorna array ordenado por score */ },
});

// Callbacks opcionais
window.AventurasAssai.onGameEnd = (result) => { console.log(result); };
window.AventurasAssai.onAchievement = (id) => { console.log('Conquista:', id); };

// Pontos do evento: o jogo reporta EVENTOS; o app valida, aplica tetos e deduplica (a fonte da verdade é o app)
window.AventurasAssai.onPointsEvent = (ev) => { /* { type, id, value, playerId, sessionId, seq, ts, meta } */ };
window.AventurasAssai.getEventPoints();   // estimativa local dos pontos do evento do jogador atual (só para mostrar)
```

Erro (exceção ou Promise rejeitada) em qualquer callback vai só para o console: não derruba o jogo.

### Pontos do evento (`onPointsEvent`)

Há dois números: `score` (HUD e diversão, sem teto) e `eventPoints` (estimativa local do que o app vai validar, com teto diário). O ranking local e o `onGameEnd` carregam os dois (`score` continua sendo o campo de ordenação). Detalhes e anti-fraude em `docs/pontos.md`.

`ev.seq` cresce a cada evento da sessão e `ev.sessionId` é fixo por carregamento da página; `ev.ts` é a hora do aparelho (informativa: use a do servidor). O jogo **sempre** reporta o evento, mesmo que o ponto já tenha sido concedido antes: quem deduplica é o app.

| `type` | `id` | `value` | `meta` | Pontos (estimativa local) |
|---|---|---|---|---|
| `place` | id da zona | `null` | `{}` | 100, uma vez por jogador |
| `quest` | id da missão | recompensa da missão (informativo) | `{ steps, seconds }` | valor da missão, uma vez |
| `heart` | id da missão | `null` | `{}` | 500, uma vez |
| `achievement` | id da conquista | `null` | `{}` | 200, uma vez |
| `stage` | código da fase (`1-1`, `1-2`, `1-3`, `BÔNUS`, `★`) | pontuação da fase = `meta.base + meta.timeBonus` | `{ stars, par, frames, noDamage, secret, base, timeBonus, lanterns, lanternsTotal, goldenLanterns, enemies, enemiesTotal, flowers, flowersTotal, hits }` | 1ª vez: 300 + 50 por estrela; depois, só a diferença do recorde, com teto de 300 por dia |
| `minigame` | `tanabata` | pontos da partida | `{ frames, maxCombo, lives, caught, stars, leaves, hearts, maxMult }` | 1 a cada 10 pontos do minigame, teto de 300 por dia |

#### `meta` do `stage`

| Campo | Significado |
|---|---|
| `base` | pontos da fase **sem** o bônus de tempo (nunca negativo) |
| `timeBonus` | bônus de tempo: `max(0, floor((par - frames/60) * 20))`. **Na rota secreta (`secret: true`) o bônus não existe: vem `0`**. `value` continua sendo `base + timeBonus` |
| `lanterns` / `lanternsTotal` | lanternas acesas / existentes na fase |
| `goldenLanterns` | `true` nas fases `BÔNUS` e `★` (lanterna vale 500 em vez de 300) |
| `enemies` / `enemiesTotal` | bichinhos derrotados / existentes |
| `flowers` / `flowersTotal` | flores de sakura pegas / existentes |
| `hits` | vezes que o jogador levou dano na fase (`noDamage` = `hits === 0`) |
| `stars`, `par`, `frames`, `secret` | como antes (`frames` a 60 por segundo; `secret`: a fase foi concluída pelo portal secreto) |

A `base` é recalculável exatamente a partir dos contadores (confere com o código, `hitLantern`, `hurt` e a pisada em `js/game.js`):

```
raw  = lanterns * (goldenLanterns ? 500 : 300) + enemies * 400 + flowers * 50
     + (lanterns == lanternsTotal ? 500 : 0)      // todas as lanternas
     + (enemies  == enemiesTotal  ? 500 : 0)      // todos os bichinhos
     - 50 * hits
base = max(0, raw)
```

Limites que o app deve impor (`<=` em todos): `lanterns <= lanternsTotal`, `enemies <= enemiesTotal`, `flowers <= flowersTotal`, `timeBonus <= floor(par * 20)` (0 se `secret`), `value == base + timeBonus`, `stars` de acordo com `1 + (frames/60 <= par) + (raw >= 0.6 * (lanternsTotal*unit + enemiesTotal*400 + flowersTotal*50))`. Os totais devem bater com a tabela abaixo (não confie neles se vierem diferentes).

Tabela por fase (derivada dos dados estáticos de `STAGES` em `js/game.js`; **teórica**: supõe tudo alcançável e `hits = 0`; o jogo não prova que 100% é jogável em toda fase):

| `id` | Lanternas (valor) | Inimigos | Flores | `par` (s) | `base` máxima | `timeBonus` máximo (teto teórico: exige tempo 0; na prática 10–25% menor) | Limiar de 3ª estrela (`raw >=`) |
|---|---|---|---|---|---|---|---|
| `1-1` | 8 (300) | 5 | 15 | 75 | 6150 | 1500 | 3090 |
| `1-2` | 7 (300) | 6 | 16 | 85 | 6300 | 1700 | 3180 |
| `1-3` | 8 (300) | 7 | 15 | 100 | 6950 | 2000 | 3570 |
| `BÔNUS` | 6 (500) | 2 | 95 | 40 | 9550 | 800 | 5130 |
| `★` | 4 (500) | 3 | 51 | 45 | 6750 | 900 | 3450 |

A rota secreta sai da fase `1-2` e chega ao app como `id: "1-2"` com `secret: true`: só vale a `base` (sem bônus de tempo).

#### `meta` do `minigame` (Tanabata)

| Campo | Significado |
|---|---|
| `frames` | duração da partida em quadros (60 por segundo) |
| `caught` | pedidos de papel pegos (cada um vale 10 × multiplicador) |
| `stars` | estrelas douradas pegas (cada uma vale **50** × multiplicador) |
| `leaves` | folhas secas que acertaram a cesta e tiraram uma vida (folha que bate durante a invulnerabilidade curta pós-dano não conta) |
| `hearts` | corações pegos (devolvem uma vida) |
| `maxCombo` / `maxMult` | maior sequência de capturas sem perder e maior multiplicador atingido (`maxMult = min(5, 1 + floor(maxCombo / 5))`, de 1 a 5) |
| `lives` | vidas restantes ao fim. A partida só termina com 0 vidas, então vale **sempre 0** (mantido por compatibilidade; use `leaves`) |

Regra real (`update()` em `js/minigame-tanabata.js`): cada captura soma `(10 papel | 50 estrela) × mult`, com `mult = min(5, 1 + floor(combo / 5))` e `combo` contado já com a captura atual. Logo, a fórmula de limite do `value` (pontos da partida, `pts`) que o código sustenta é:

```
10*caught + 50*stars  <=  pts  <=  maxMult * (10*caught + 50*stars)
```

(a estrela vale 50 por captura, então o termo é `50 * stars`; usar 40 subestimaria o limite). Outras condições coerentes: `maxMult == min(5, 1 + floor(maxCombo / 5))`; `maxCombo <= caught + stars`; `3 <= leaves <= 3 + hearts` (o evento só sai quando a 3ª vida acaba, e cada coração devolve no máximo uma); e a taxa máxima de itens: no máximo 1 item novo a cada 13 quadros, o primeiro aos 40, portanto `caught + stars + leaves + hearts <= (frames >= 40 ? 1 + floor((frames - 40) / 13) : 0)`. Conversão do evento: 1 ponto a cada 10 de `pts`, teto de 300 por dia.

#### Como o app deve usar isso (importante)

- **Não ranqueie por `entry.eventPoints` (ranking) nem por `resultado.eventPoints` (`onGameEnd`).** São só a estimativa local para mostrar ao jogador; vêm do navegador e são forjáveis (basta editar o `localStorage` ou o objeto). **Recalcule os pontos no servidor a partir dos eventos** de `onPointsEvent`.
- **Defina `onPointsEvent` antes de o jogo começar** (antes de carregar `game.js` ou logo que `window.AventurasAssai` existir). Eventos emitidos antes de o callback existir **se perdem**; os emitidos antes de `setPlayer` saem com `playerId: null` (o app deve descartá-los ou atribuí-los só se a sessão for a mesma de um `setPlayer` posterior).
- **Valide o `id` contra as listas abaixo**; id desconhecido = descarte.
- **Deduplique**: `place`, `quest`, `heart`, `achievement` e a 1ª `stage` valem uma vez por `(playerId, type, id)`. O jogo reemite `place` depois de "Novo jogo" (o progresso local é apagado), então a mesma zona pode chegar de novo para o mesmo jogador. `seq` e `sessionId` ajudam a detectar repetição.
- **Trate `secret`**: `stage` com `secret: true` não tem bônus de tempo (`timeBonus = 0`).
- Aplique o teto diário (fuso America/Sao_Paulo) no servidor e use os limites acima para `stage` e `minigame`.

Ids válidos hoje:

| `type` | ids |
|---|---|
| `place` | `matriz`, `ikeda`, `memorial`, `tenrikyo` (um por cenário). O mapa aberto antigo ainda tem outras zonas em `js/world-data.js` (`praca`, `parque`, `kato`, `cafe`, `soja`, `algodao`, `ipes`, `avenida`, `cemiterio`, ...), mas as cenas atuais não as alcançam |
| `stage` | `1-1`, `1-2`, `1-3`, `BÔNUS`, `★` |
| `achievement` | `lanterns`, `enemies`, `secret`, `stars`, `nohit`, `heart`, `hearts5`, `explorer`, `tibagi` (as quatro últimas dependem do mapa aberto e hoje não são alcançáveis) |
| `quest` | `q1`..`q7` (principais), `s1`..`s4` (secundárias) — as cenas atuais não têm missões; código pronto |
| `heart` | id da missão que deu o coração (idem: sem origem nas cenas atuais) |
| `minigame` | `tanabata` |

Observações: `meta.seconds` da missão é tempo real desde que ela começou (`null` em save antigo) e serve só como mínimo plausível; `meta.frames` é a duração em quadros (60 por segundo). O "dia" é o dia civil em America/Sao_Paulo. O contador local fica em `localStorage` (`assai_pts_once`: o que já foi concedido, por jogador; `assai_pts_day`: consumo do teto do dia) e só serve para mostrar "faltam X pontos hoje" no fim do minigame.

---

## Controles

- **Mapa aberto (PC):** Setas ou WASD para andar · Shift para correr · E (ou Espaço/Enter) para conversar e interagir · M para o mapa · P ou Esc para pausar.
- **Mapa aberto (celular):** cruz de 4 direções, botão de correr (liga/desliga) e botão de conversar.
- **PC:** Setas ou `A` / `D` para mover · `Espaço`, `Seta para cima` ou `W` para pular · `P` ou `Esc` para pausar.
- **Celular / Tablet:** botões virtuais de esquerda, direita e pulo (tamanho, opacidade e modo canhoto ajustáveis nas Configurações).
