# Pendências e testes a fazer

Lista viva mantida pela sessão principal entre os ciclos. Marque `[x]` ao resolver.

## Decisões do usuário / Game Director
- [x] Ranking: o que conta como "fim de jogo" -> hoje só a 1ª chegada ao castelo (1-3) dispara `onGameEnd`; não há mais game over por morte e o totem grava o ranking quando o jogador quiser (ver `docs/pontos.md`). Reabrir só se o usuário quiser outro critério.
- [ ] Corações: limite 5 vs. 11 distribuídos (redistribuir ou subir para 7).
- [ ] Idioma JA: manter ou remover (regra do projeto é PT/EN/ES).
- [ ] Citar pioneiros reais (Miyuki Saito, Heiju Akagui) — depende de fonte e da Secretaria.
- [ ] Viagem pelo mapa-múndi: hoje grátis, instantânea e libera lugares não descobertos.
- [ ] Abrir diálogo desliga a corrida de toque (efeito colateral do Ciclo 1) — aceitar ou não.

## Técnico (software-architect)
- [ ] Canvas nativo 384×216 (hoje 1536×864 com scale 4) + cache de luzes + índice espacial de objetos.
- [ ] Pré-geração de chunks vizinhos (engasgo ao cruzar borda).
- [ ] Migração de save (`v` sempre 1).
- [ ] i18n de dados (`tl()`), dias da semana `WEEK` (world.js:10), "★ BÔNUS" (world.js:909).
- [ ] Campo `next` das fases ignorado.
- [ ] Código morto: `qState`, `curStep`, `hourNow`, minimapa antigo, game.js:729.
- [ ] NPCs desenhados por cima do jogador; avisos "Novo lugar" sobre o personagem; HUD cortando texto.
- [ ] Pausa da fase bônus sem "Voltar ao mundo".

## Mundo (world-designer)
- [ ] Exportar `WORLD_SCALE_AXES` em `tools/build_world_map.py` (a seta-guia já lê).
- [ ] Sino do Shoshinji dentro da caixa do templo (world-data.js:99).
- [ ] `WORLD_CITY` cobre ~70% do mapa; zona "Centro" engole bairros.
- [ ] Buracos nas fases 1-1/1-2/1-3 (com software-architect).
- [ ] Áreas vazias (faixa leste), Kato isolada, Nitirem sem ônibus, sem lavoura de soja.
- [ ] Casas de sítio com frente bloqueada; zonas sobrepostas (ipes/avenida).
- [x] Ciclo 3: Matriz (church_w, fachada para oeste, 30 m → 1 m), ginásio (64 → 2 m), rodoviária (24 → 4 m), Nitirem (52 → 37 m), sino tocável, escadaria do Shoshinji pisável, zonas Ikeda/cemitério/Tenrikyo/Vale do Sol/Ipês.
- [ ] Fórum: posição real não confirmada (continua a 97 m da Praça do Fórum). Shoshinji e hospital ~33-35 m (quarteirão não comporta).
- [ ] Zona da Av. Rio de Janeiro não segue a curva (HUD "Centro" em x~183): precisa de várias caixas por zona (software-architect + world-designer).
- [ ] Spot do Shoshinji cai no asfalto (subir 1 linha).
- [ ] `fit('nitirem')` no gerador ainda usa o ponto antigo (world-data compensa).
- [ ] NPC parado em cima de um ponto de ônibus rouba o E do menu do ônibus.
- [ ] `sortY` só considera o jogador (NPC na escadaria da Matriz ficaria atrás).
- [ ] Tipo antigo `church` sem uso.
- [ ] Testes não feitos do Ciclo 3: noite, EN/ES, celular físico.
- [ ] POIs reais faltando: Escola Japonesa Minorigakuen, Col. Barão do Rio Branco, Sociedade dos Amigos, AABB, Kingo Koguishi, Parque Eldorado, Ribeirão Peróba.

## Arte (art-director)
- [ ] Smoothing e escala fracionária no pulo (sprites.js:72-78).
- [ ] Densidade de pixel mista (personagens 4x), paleta-mestra, atlas quantizados.
- [ ] NPCs com 2 frames de caminhada; costas do José/Sakura pintadas por código.
- [ ] Assets mortos: assets/char-anims.js, char-sheet-lo.png, riku/sora.

## Narrativa (narrative-designer)
- [ ] Textos de missões/falas/placas só em PT.
- [ ] Gênero fixo masculino com Sakura; Severino fala do José em 3ª pessoa.
- [ ] Contradições: onde mora a Kiyoko; onde ficam os ipês.
- [ ] Fatos sem fonte nas falas: usar `docs/pesquisa/00-fatos-historicos.md` (Ciclo 2).
- [ ] Data do município: 01/01/1944 (IBGE), não 28/01.
- [ ] Memorial: "ponto mais alto da cidade" (não "do município"); tirar "maio".
- [ ] "Mitsuo Ikeda" sem fonte (um guia diz "Manoel Ikeda"); "13.600 alqueires" sem fonte (Wikipédia cita 12.000).
- [ ] Ipês: não citar o nome da via até a Secretaria confirmar; "agosto" sem fonte.
- [ ] Tirar ou marcar: Saito, Akagui, "seis usinas", nordestinos, "às margens da PR-090" (Tenrikyo).

## Secretaria de Cultura e Turismo (ver docs/pesquisa/README.md)
- [ ] Licença das fotos em `assets/places/`; nome e endereço do Nitirem (CNPJ diz Rua Manoel Ribas); rua dos ipês; horários do Memorial; história da Matriz.

## Testes ainda não feitos
- [ ] Celular físico real: multitoque, troca de aba real, interrupção de áudio no iOS.
- [ ] Rota completa q3→q7 e secundárias s1–s4 até o fim (q4 depende de ≥6 lixos; q6 depende da zona `algodao`).
- [ ] Fases 1-2, 1-3, secreta; ônibus; dormir; ciclo noite (visual e desempenho).
- [ ] Desempenho real (fps) em celular médio, de dia e à noite.
- [ ] Movimentação e colisão em quinas (só revisadas em código).
- [ ] Limpar save/ranking de teste "QA Teste" do localStorage do preview.
