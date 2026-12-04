# Mecânica de pontos (jogo dentro do app de eventos)

Status: **implementado** (valores e tetos aprovados pelo usuário; ver "Implementação" no fim). Decisões já tomadas pelo usuário:
- Finalidade: **ranking do evento + prêmios** (brindes/sorteio).
- Confiança: o **jogo reporta eventos**; o app aplica regras, tetos e deduplicação.
- Repetição: pontos únicos contam uma vez; atividades repetíveis têm **teto por dia**; recorde pessoal continua livre.

## 1. Dois números separados

| | `score` (já existe) | `eventPoints` (novo) |
|---|---|---|
| Serve para | HUD e diversão dentro do jogo | ranking e prêmios do app |
| Quem calcula | o jogo | o app (o jogo mostra uma estimativa local) |
| Tem teto | não | sim (por dia) |

O `score` atual continua como está. O ranking do evento passa a usar `eventPoints`.

## 2. O jogo reporta eventos, não totais

Novo gancho, ao lado dos atuais (`onGameEnd`, `onAchievement`):

```js
window.AventurasAssai.onPointsEvent = (ev) => { /* app recebe e valida */ };
// ev = { type, id, value, playerId, sessionId, seq, ts, meta }
```

- `seq` cresce a cada evento da sessão e `sessionId` identifica a sessão, para o app detectar repetição e reordenação.
- `ts` é a hora do aparelho (só informativa; o app deve usar a hora do servidor).
- `callHost` já protege o jogo de erro do app (`js/game.js`, `callHost`).

| `type` | `id` | `value` | `meta` (para o app validar) |
|---|---|---|---|
| `place` | id da zona | — | — |
| `quest` | id da missão | — | passos, tempo |
| `heart` | id da missão | — | — |
| `stage` | código (1-1, 1-2, 1-3, BÔNUS, ★) | — | estrelas, `par`, tempo em quadros, sem dano |
| `minigame` | `tanabata` | pontos da partida | duração em quadros, combo máximo, vidas |
| `achievement` | id da conquista | — | — |

## 3. Tabela de pontos proposta (a aprovar)

Pontos que valem **uma vez por jogador**, para todo o evento:

| Evento | Pontos |
|---|---|
| Lugar descoberto (`place`) | 100 (já é assim hoje) |
| Missão concluída (`quest`) | valor da missão (já existe em `js/quests.js`) |
| Coração (`heart`) | 500 (já é assim hoje) |
| Conquista (`achievement`) | 200 |
| Fase concluída pela 1ª vez (`stage`) | 300 + 50 por estrela |

Pontos **repetíveis com teto diário**:

| Atividade | Conversão | Teto por dia |
|---|---|---|
| Tanabata | 1 ponto do evento a cada 10 do minigame | 300 |
| Fase já concluída antes | só se bater o recorde da fase: a diferença | 300 |

O recorde pessoal do minigame (`assai_mini_best`) segue livre e não vale pontos do evento. O "dia" é o dia do servidor, no fuso de Assaí (America/Sao_Paulo).

## 4. Anti-fraude (o que o app deve conferir)

O jogo roda no navegador, então qualquer valor enviado por ele pode ser alterado. Por isso o app deve:
1. Aceitar cada `(playerId, type, id)` único uma só vez, para `place`, `quest`, `heart`, `achievement` e a 1ª `stage`.
2. Limitar `minigame` pela duração: pontos ≤ duração em quadros × taxa máxima possível (a taxa teórica dá para calcular a partir do spawn mínimo de 13 quadros e do multiplicador ×5).
3. Rejeitar `seq` repetido, fora de ordem ou `sessionId` desconhecido.
4. Aplicar o teto diário e converter pontos só do lado do servidor.

Limite honesto: com tudo isso, um jogador determinado ainda consegue forjar eventos plausíveis. Para prêmios de valor, o app pode somar uma prova de presença (QR no local do evento) ou sorteio entre os melhores, em vez de prêmio fixo para o 1º do ranking.

## 5. Implementação (o que ficou diferente da proposta)

Feito em `js/game.js` (`reportPoints`, `onPointsEvent`, `getEventPoints`), `js/world.js` (lugar, missão, coração), `js/minigame-tanabata.js` (`finish()` e tela de fim) e `README.md` (seção de integração). Diferenças e decisões:

- **`value`**: lugar, coração e conquista vão com `null`; missão leva a recompensa (informativo, o app usa a própria tabela); fase leva a **pontuação da fase** (pontos + bônus de tempo), necessária para o app calcular "a diferença do recorde"; minigame leva os pontos da partida.
- **`meta` extra**: fase ganhou `secret` (concluída pela fase secreta); `noDamage` é por fase (não da sessão inteira). Minigame leva `lives`, mas o jogo só termina com 0 vidas, então hoje sempre vale 0.
- **Teto diário por atividade**: 300 para o Tanabata e 300 (separado) para fases já concluídas. A tabela da seção 3 lista um teto em cada linha. **Decidido pelo usuário: o teto é por atividade** (máximo de 600 pontos repetíveis por dia por jogador). Para mudar para um teto único, seria a constante `EVENT_DAILY_CAP` e a chave do contador (`reportPoints`).
- **Recorde de fase**: a 1ª conclusão grava a pontuação como recorde. Nas seguintes, a diferença vale até o teto do dia; o que passou do teto continua disponível no dia seguinte (o recorde local só avança pelo que foi concedido).
- **Armazenamento**: `assai_pts_once` guarda `{ done, rec, total }` por jogador (`playerId` do app ou `local`); `assai_pts_day` guarda `{ day, used }` e zera quando o dia (America/Sao_Paulo) muda. Os dois toleram JSON corrompido (viram vazio). Trocar de jogador (`setPlayer`) troca o contador: o que foi ganho como `local` não passa para a conta.
- **Sempre reporta**: o evento vai ao app mesmo se o ponto já tinha sido concedido; localmente só soma na 1ª vez.
- **Não reportado**: itens de missão (+50), bônus em dupla (`api.bonus`), lanternas/bichinhos e bônus de tempo das fases entram só no `score`/pontuação da fase. Missões e `heart` não chegam hoje ao jogador, porque as cenas atuais não têm moradores nem missões (o código está pronto e só foi revisado, não exercitado).
- **Minigame**: o `score` do HUD continua somando a partida inteira; os pontos do evento respeitam o teto. A tela de fim mostra "pontos do evento +N" e "faltam X hoje" (ou "teto do dia atingido"). Partida abandonada no meio pelo menu de pausa não gera evento (nem soma no `score`, como antes).
- **Fim de jogo** (pendência de `docs/PENDENCIAS.md`): hoje só a 1ª chegada ao castelo (fase 1-3) chama `endGame(true)`/`onGameEnd`; não existe mais game over por morte (a fase volta do checkpoint). O ranking pode ser gravado a qualquer hora pelo totem da Praça da Matriz.

