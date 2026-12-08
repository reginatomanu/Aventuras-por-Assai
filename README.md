# Aventuras por Assaí

Um jogo de aventura e plataforma 2D em **Pixel Art** (384×216 nativo), ambientado nos pontos turísticos de **Assaí (PR)**, a Terra do Sol Nascente, nas cores **Azul França** e **Amarelo Imperial**.

**Jogue agora pelo navegador (PC e Celular):**  
**[https://reginatomanu.github.io/Aventuras-por-Assai/](https://reginatomanu.github.io/Aventuras-por-Assai/)**

---

## Como o jogo funciona

1. Escolha **Sakura** ou **José**.
2. Escolha um lugar de Assaí na tela de fotos (cada card mostra a foto real, o código da fase e as estrelas conquistadas).
3. Passeie pelo lugar, desenhado a partir de fotos. O **Tuti, o guia de Assaí**, espera você perto da chegada em todos os lugares:
   - **Converse com o Tuti** para ouvir a história do lugar ("Me conta a história daqui") e saber o que dá pra fazer ali.
   - **Leia a placa** do lugar (E ou o botão grande perto da plaquinha).
   - **Entre no portal dourado** para jogar a fase de plataforma do lugar.
4. No menu (☰), as setas « » levam ao lugar anterior ou ao próximo, sem voltar à tela de fotos.
5. **Passaporte de Assaí** (botão PASSAPORTE na tela inicial ou o livrinho no menu ☰): cada lugar dá um carimbo quando você **ouve a história** (placa ou Tuti) e **vence o desafio** do portal (a fase de plataforma ou o minigame do lugar, com pelo menos 1 estrela). Tocar o sino do Shoshinji e jogar o Tanabata aparecem como extras. Com os 5 carimbos, o Tuti comemora o final do passeio e o card de cada lugar ganha o selo.

### Lugares abertos

| Lugar | O que tem | Desafio |
|---|---|---|
| **Igreja Matriz São José** (praça) | fonte de jatos, São José na coluna, palmeiras imperiais, **totem do ranking** | 1-1 |
| **Parque Ikeda ("Zerinho")** | lago com o torii vermelho e a passarela; minigame **Pedidos do Tanabata** | 1-2 |
| **Memorial da Imigração Japonesa** ("Castelo Japonês") | o castelo de 25 m no alto do morro, escadaria e jardim | 1-3 |
| **Igreja Tenrikyo Três Barras** | o templo na zona rural, torii de pedra e lanternas; minigame **Lanternas da Tenrikyo** | MEMÓRIA |
| **Templo Budista Shoshinji** | o templo de madeira de 1948 e o **campanário com o sino** (dá para tocar); minigame **Bon Odori** | RITMO |
| Rancho das Suculentas | em breve | — |

Os textos de história usam só fatos com fonte (`docs/pesquisa/`) e ainda precisam de revisão da Secretaria de Cultura e Turismo. Direção do projeto e próximos passos: `docs/ESTRATEGIA.md`.

**Arquivos principais:** `js/cidade.js` (as cenas, as placas, o Tuti e a história de cada lugar em `PLACE_INFO`), `js/world-art-*.js` (pixel art de cada cena), `js/world.js` (motor das cenas: andar, conversar, salvar), `js/game.js` (menu, tela de fotos, fases de plataforma, ranking e conquistas), os minigames (`js/minigames.js` escolhe entre `js/minigame-tanabata.js`, `js/minigame-lanternas.js` e `js/minigame-bonodori.js`; peças comuns em `js/minigame-kit.js`) e `js/i18n.js` (textos em PT, EN, ES e JA parcial). O mapa aberto antigo (`js/world-data.js`, `js/world-map.js`) continua na pasta, mas não é mais carregado.

## Recursos das fases

- **2 Personagens jogáveis:** **Sakura** e **José**, com diálogo de abertura quebrando a 4ª parede.
- **3 Fases de plataforma:**
  1. **1-1 — Avenida dos Ipês (Dia), portal na Igreja Matriz:** cerejeiras, ipês brancos e amarelos, Toriis e cidade ao fundo com efeito paralaxe.
  2. **1-2 — Parque Ikeda (Entardecer):** laguinho com Torii iluminado, plataformas móveis e lanternas no alto.
  3. **1-3 — Rumo ao Castelo (Noite):** noite estrelada com lanternas iluminando o caminho até o **Castelo Japonês de Assaí**.
- **3 Minigames nostálgicos** (controles: setas/WASD; no celular, os 4 botões da fase):
  - **Pedidos do Tanabata (Parque Ikeda):** pegue os pedidos de papel com a cesta e desvie das folhas secas. Assaí fez a primeira Festa do Tanabata do Brasil, em 1978.
  - **Lanternas da Tenrikyo:** jogo da memória no estilo dos brinquedos eletrônicos dos anos 80. As quatro lanternas de pedra acendem numa sequência e você repete; cada rodada ganha uma luz. Estrelas com 5, 8 e 12 rodadas.
  - **Bon Odori (Shoshinji):** jogo de ritmo no estilo dos fliperamas de dança, com setas caindo no compasso do taiko (o templo organiza o Bon Odori). Estrelas ao terminar a música com 50%, 75% e 90% de acertos.
- **Sistema de Pontuação e 3 Estrelas:**
  - Flores de Sakura: **+50 pts**
  - Lanternas Japonesas (acendem e soltam luzes ao bater a cabeça): **+300 pts** (douradas: **+500 pts**)
  - Bichinhos (derrotados pulando em cima): **+400 pts**
  - Tropeçar em um bichinho: perde **1 coração** e **-150 pts**
  - **3 Estrelas por fase:** concluir a fase, bater o tempo meta e atingir 60% da pontuação base.
- **Conquistas:** Iluminador (todas as lanternas da fase), Guardião de Assaí (todos os bichinhos da fase), Três Estrelas, Intocável (vencer o Castelo sem perder coração), Conhecer Assaí (visitar todos os lugares abertos) e Passaporte de Assaí (todos os carimbos).
- **Trilha Sonora & Áudio 8-bit:** música procedural em escala pentatônica japonesa + efeitos sonoros com volumes independentes.
- **Configurações completas:** idioma (**Português**, **English**, **Español**), volume de música e SFX separados, tamanho do HUD, exibição/tamanho/opacidade dos botões touch, modo canhoto e tela cheia.
- **Ranking:** registre a pontuação no totem da Praça da Matriz e veja a lista no botão RANKING da tela inicial. Pronto para integração em aplicativos: funciona localmente via `localStorage` e expõe `window.AventurasAssai` para integração com contas de usuários externos.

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
| `stage` | código da fase (`1-1`, `1-2`, `1-3`) | pontuação da fase = `meta.base + meta.timeBonus` | `{ stars, par, frames, noDamage, secret, base, timeBonus, lanterns, lanternsTotal, goldenLanterns, enemies, enemiesTotal, flowers, flowersTotal, hits }` | 1ª vez: 300 + 50 por estrela; depois, só a diferença do recorde, com teto de 300 por dia |
| `minigame` | `tanabata`, `lanternas`, `bonodori` | pontos da partida | Tanabata: `{ frames, maxCombo, lives, caught, stars, leaves, hearts, maxMult }`; Lanternas: `{ frames, rounds, stars }`; Bon Odori: `{ frames, perfect, good, miss, maxCombo, cleared, stars }` | 1 a cada 10 pontos do minigame, teto de 300 por dia (por jogador, somando os três) |

#### `meta` do `stage`

| Campo | Significado |
|---|---|
| `base` | pontos da fase **sem** o bônus de tempo (nunca negativo) |
| `timeBonus` | bônus de tempo: `max(0, floor((par - frames/60) * 20))`. `value` continua sendo `base + timeBonus` |
| `lanterns` / `lanternsTotal` | lanternas acesas / existentes na fase |
| `goldenLanterns` | hoje sempre `false` (as lanternas douradas, que valem 500 em vez de 300, eram da fase bônus, que saiu do jogo) |
| `enemies` / `enemiesTotal` | bichinhos derrotados / existentes |
| `flowers` / `flowersTotal` | flores de sakura pegas / existentes |
| `hits` | vezes que o jogador levou dano na fase (`noDamage` = `hits === 0`) |
| `stars`, `par`, `frames`, `secret` | como antes (`frames` a 60 por segundo; `secret`: vem sempre `false`, a fase secreta saiu do jogo; campo mantido por compatibilidade) |

A `base` é recalculável exatamente a partir dos contadores (confere com o código, `hitLantern`, `hurt` e a pisada em `js/game.js`):

```
raw  = lanterns * (goldenLanterns ? 500 : 300) + enemies * 400 + flowers * 50
     + (lanterns == lanternsTotal ? 500 : 0)      // todas as lanternas
     + (enemies  == enemiesTotal  ? 500 : 0)      // todos os bichinhos
     - 50 * hits
base = max(0, raw)
```

Limites que o app deve impor (`<=` em todos): `lanterns <= lanternsTotal`, `enemies <= enemiesTotal`, `flowers <= flowersTotal`, `timeBonus <= floor(par * 20)`, `value == base + timeBonus`, `stars` de acordo com `1 + (frames/60 <= par) + (raw >= 0.6 * (lanternsTotal*unit + enemiesTotal*400 + flowersTotal*50))`. Os totais devem bater com a tabela abaixo (não confie neles se vierem diferentes).

Tabela por fase (derivada dos dados estáticos de `STAGES` em `js/game.js`; **teórica**: supõe tudo alcançável e `hits = 0`; o jogo não prova que 100% é jogável em toda fase):

| `id` | Lanternas (valor) | Inimigos | Flores | `par` (s) | `base` máxima | `timeBonus` máximo (teto teórico: exige tempo 0; na prática 10–25% menor) | Limiar de 3ª estrela (`raw >=`) |
|---|---|---|---|---|---|---|---|
| `1-1` | 8 (300) | 5 | 15 | 75 | 6150 | 1500 | 3090 |
| `1-2` | 7 (300) | 6 | 16 | 85 | 6300 | 1700 | 3180 |
| `1-3` | 8 (300) | 7 | 15 | 100 | 6950 | 2000 | 3570 |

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

#### `meta` dos outros minigames

**Lanternas da Tenrikyo** (`js/minigame-lanternas.js`): a rodada `k` vale `10 * k` pontos, então `pts = 5 * rounds * (rounds + 1)` exatamente. `stars` = quantos de 5, 8 e 12 são `<= rounds`. Cada rodada leva pelo menos a exibição da sequência mais os toques, então `frames` cresce com `rounds` (rodadas muito rápidas são suspeitas).

**Bon Odori** (`js/minigame-bonodori.js`): cada acerto vale `100` (PERFEITO) ou `50` (BOM) vezes `mult = min(4, 1 + floor(combo / 10))`, logo `100*perfect + 50*good <= pts <= 4 * (100*perfect + 50*good)`. Uma música tem cerca de 70 a 90 setas (`perfect + good + miss`). `stars` = 0 se `cleared` é `false` (a energia acabou); senão, quantos de 0,5, 0,75 e 0,9 são `<=` a fração de acertos `(perfect + good) / (perfect + good + miss)`.

#### Como o app deve usar isso (importante)

- **Não ranqueie por `entry.eventPoints` (ranking) nem por `resultado.eventPoints` (`onGameEnd`).** São só a estimativa local para mostrar ao jogador; vêm do navegador e são forjáveis (basta editar o `localStorage` ou o objeto). **Recalcule os pontos no servidor a partir dos eventos** de `onPointsEvent`.
- **Defina `onPointsEvent` antes de o jogo começar** (antes de carregar `game.js` ou logo que `window.AventurasAssai` existir). Eventos emitidos antes de o callback existir **se perdem**; os emitidos antes de `setPlayer` saem com `playerId: null` (o app deve descartá-los ou atribuí-los só se a sessão for a mesma de um `setPlayer` posterior).
- **Valide o `id` contra as listas abaixo**; id desconhecido = descarte.
- **Deduplique**: `place`, `quest`, `heart`, `achievement` e a 1ª `stage` valem uma vez por `(playerId, type, id)`. O jogo reemite `place` depois de "Novo jogo" (o progresso local é apagado), então a mesma zona pode chegar de novo para o mesmo jogador. `seq` e `sessionId` ajudam a detectar repetição.
- Aplique o teto diário (fuso America/Sao_Paulo) no servidor e use os limites acima para `stage` e `minigame`.

Ids válidos hoje:

| `type` | ids |
|---|---|
| `place` | `matriz`, `ikeda`, `memorial`, `tenrikyo`, `budista` (um por cenário). O mapa aberto antigo ainda tem outras zonas em `js/world-data.js` (`praca`, `parque`, `kato`, `cafe`, `soja`, `algodao`, `ipes`, `avenida`, `cemiterio`, ...), mas as cenas atuais não as alcançam |
| `stage` | `1-1`, `1-2`, `1-3` |
| `achievement` | `lanterns`, `enemies`, `stars`, `nohit`, `explorer`, `passport` (`heart`, `hearts5` e `tibagi` eram do mapa aberto e não são mais emitidos) |
| `quest` | `q1`..`q7` (principais), `s1`..`s4` (secundárias) — as cenas atuais não têm missões; código pronto |
| `heart` | id da missão que deu o coração (idem: sem origem nas cenas atuais) |
| `minigame` | `tanabata`, `lanternas`, `bonodori` |

Observações: `meta.seconds` da missão é tempo real desde que ela começou (`null` em save antigo) e serve só como mínimo plausível; `meta.frames` é a duração em quadros (60 por segundo). O "dia" é o dia civil em America/Sao_Paulo. O contador local fica em `localStorage` (`assai_pts_once`: o que já foi concedido, por jogador; `assai_pts_day`: consumo do teto do dia) e só serve para mostrar "faltam X pontos hoje" no fim do minigame.

---

## Controles

- **Nos lugares (PC):** Setas ou WASD para andar · Shift para correr · E (ou Espaço/Enter) para conversar com o Tuti, ler placas e entrar nos portais · P ou Esc para pausar.
- **Nos lugares (celular):** cruz de 4 direções, botão de correr (liga/desliga), botão de conversar e o menu ☰ para trocar de lugar.
- **Nas fases (PC):** Setas ou `A` / `D` para mover · `Espaço`, `Seta para cima` ou `W` para pular · `P` ou `Esc` para pausar.
- **Nas fases (celular/tablet):** botões virtuais de esquerda, direita e pulo (tamanho, opacidade e modo canhoto ajustáveis nas Configurações).
