# Aventuras por Assaí

Jogo de aventura em mundo aberto + plataforma 2D em pixel art (384×216), JavaScript puro no navegador, sem build, ambientado em Assaí (PR). Veja `README.md` para a visão completa.

Servidor local: `python -m http.server 8765` na raiz (ou `.claude/launch.json`).

Save state (dev): abra com `?dev=1`; **F8** baixa um PNG da tela com o estado do jogo dentro (cena, posição, hora, objetos por perto, localStorage). Ler: `python tools/ler_estado.py arquivo.png`. Arrastar o PNG para a página restaura o estado.

## Equipe de agentes (`.claude/agents/`)

| Agente | Dono de |
|---|---|
| `game-director` | plano, prioridades, aprovação final (não edita código) |
| `software-architect` | `js/game.js`, `js/world.js`, `js/audio.js`, mecânica de `js/i18n.js`, `index.html`, `style.css` |
| `geographic-researcher` | `docs/pesquisa/` (fichas dos locais reais) |
| `world-designer` | `tools/build_world_map.py`, `js/world-map.js` (gerado), posições/zonas/objetos em `js/world-data.js` |
| `art-director` | `js/world-art*.js`, desenho em `js/sprites.js`, `assets/*.png`, `tools/build_*atlas/portraits.py`, `docs/arte/` |
| `narrative-designer` | `js/quests.js`, textos/falas em `js/world-data.js` e `js/i18n.js`, `docs/narrativa/` |
| `qa-tester` | só testa e reporta; não edita |

### Fluxo de um ciclo
1. `game-director` planeja: tarefas, donos, arquivos, dependências.
2. Ordem típica: pesquisa → mapa → arte → história → código → QA.
3. Cada agente edita **apenas** seus arquivos; precisou de mudança em arquivo alheio, pede ao Game Director.
4. `qa-tester` valida; `game-director` aprova (`APROVADO`/`DEVOLVIDO`).
5. Commit/push só quando o usuário pedir.

Observação: subagentes não criam outros subagentes. Para o `game-director` delegar sozinho, rode a sessão como ele (`claude --agent game-director`); caso contrário ele devolve o plano e a sessão principal dispara os demais.

## Regras gerais
- Textos para o jogador em PT, EN e ES.
- Fatos sobre Assaí só com fonte; incertos são marcados como tal e revisados pela Secretaria de Cultura e Turismo.
- Funciona em PC e celular; paleta Azul França e Amarelo Imperial.
