# Planejamento: Assaí reconhecível (mapa real, casas reais, morros)

Documento mestre do Ciclo 4 (revisão do mapa). Substitui o plano anterior no que trata de mapa, casas e relevo.
Dono: game-director. Executores: ver "Tarefas".

## 1. Diagnóstico (com números)

O arquivo `edificacoes_assai.shp` (pegadas reais das construções) mostra por que o mapa atual "não tem lógica":

| | Assaí real | Jogo hoje |
|---|---|---|
| Construções no recorte do mapa | **7.652** (4.627 só no miolo) | ~707 casas |
| Casas por quarteirão (120 m × 120 m) | ~24, em lotes pequenos | 5 a 12 "casões" |
| Tamanho típico (mediana) | 12 m × 12 m (151 m²) | 30 m de largura (5 tiles × 6 m) |
| Onde ficam | borda do quarteirão + miolo ocupado; comércio colado na avenida | preenchimento em fileiras por sorteio (`houseBlocks`) |
| Orientação | frente para a rua mais próxima | 340 de 707 de costas ou sem rua |

Conclusão: **não é um problema de ajuste; a lógica de gerar casas por sorteio deve ser abandonada.** As casas passam a vir dos dados reais.
Verificação feita: as pegadas projetadas na grade do jogo encaixam nas ruas do OSM (as ruas e os prédios batem), então a mesma projeção serve para os dois.

Outros fatos medidos no mapa atual (varredura do world-designer): ruas desconectadas e córregos cortando ruas (Ikeda, cemitério, Eldorado), mata dentro de asfalto na diagonal (155-163, 26-38), 16 portas bloqueadas, 29 bolsões murados, 17 sítios sem acesso.

## 2. Princípios

1. **Dado real primeiro, invenção por último.** Ruas = OSM; construções = shapefile; solo = satélite; relevo = modelo de elevação; marcos = fichas em `docs/pesquisa/`.
2. **Tudo gerado por script e reproduzível** (`tools/`), nada de coordenada solta à mão.
3. **Todo ponto de interesse tem posição, entrada e acesso validados por teste automático.**
4. **Incerto é marcado** (`// INCERTO – revisar Sec. Cultura e Turismo`) e nunca inventado como fato.
5. **Reconhecível a olho:** a pessoa deve achar a própria rua, a própria quadra, a praça, a avenida e sua escola.

## 3. Dados e ferramentas (o que já existe agora)

- `assets/src/edificacoes_assai.shp`: pegadas reais (cópia do arquivo enviado).
- `tools/extract_buildings.py` → `assets/src/buildings.json`: 7.652 prédios no sistema girado do jogo, em **metros** (u, v, largura, altura, desvio angular, área). Independe da escala do mapa.
- `assets/src/osm-assai.json`: ruas, lagos, córregos.
- `docs/pesquisa/`: fichas (Prefeitura, escolas, Centro de Eventos, centro de idosos, Av. Rio de Janeiro etc.).
- **Falta:** modelo de elevação (ver seção 5). Sem ele, morro é invenção.

## 4. Casas e quarteirões a partir dos dados reais

### 4.1 Escala: DECISÃO DA USUÁRIA = MAPA MENOR, PROPORCIONAL, COM ESPAÇO RESERVADO PARA OS MARCOS
(substitui a proposta de 4 m, que o protótipo mostrou viável mas que deixava o mapa maior; a usuária quer o mapa reduzido)
- **Redução proporcional:** a posição relativa dos lugares (direção e razão de distâncias entre Praça, Memorial, Templo, Zerinho/Ikeda, Rodoviária, Fórum, Hospital, Ginásio, Vale do Sol, Nitirem, Tenrikyo, Lagoa Kato etc.) segue a cidade real. A escala é uniforme no miolo, e as áreas rurais vazias são comprimidas (como já faz a classe `Axis`).
- **Meta:** miolo a **8 a 10 m por tile** (hoje 6) e zona rural a ≥ 20 m por tile; mapa total ≤ ~300 × 300 tiles (hoje 464 × 479; ~1/3 dos tiles). Atravessar a cidade fica mais rápido (bom para crianças e idosos), e o relevo fica mais visível (a inclinação real de 13 % vira ~1,3 m por tile).
- **Espaço reservado (slots de marcos):** cada marco ganha um lote reservado no tamanho REAL da sua pegada (escolas ≈ 117 m × 117 m = ~12 × 12 tiles a 10 m; hospital, ginásio, estádios, rodoviária, fórum, prefeitura, centro de eventos, centro de convivência do idoso, Zerinho/Parque Ikeda, Memorial, templo budista, Matriz, cemitério etc.). Ruas e casas se encaixam em volta; **nenhuma casa ou rua invade um slot**, e todo slot tem entrada voltada para a rua e calçada livre.
- **Casas em escala menor que as reais:** a 8 a 10 m por tile, uma casa real (12 m) viraria 1 tile, ilegível. Por isso as casas passam a ser **representativas**: cada quarteirão recebe o número e a disposição de casas proporcionais à densidade real do shapefile (pegadas vizinhas fundidas em frentes de lote de 3 × 3 tiles), sempre de frente para a rua. Marcos mantêm o tamanho real.
- **Ruas:** largura mínima de 2 a 3 tiles (exagero legível); a Av. Rio de Janeiro, de 5 a 6 com canteiro (conferir com a ficha).
- Protótipo medido (software-architect): o custo por quadro depende dos objetos visíveis, não do tamanho do mapa; a escala maior só reduz o custo. Mapa menor = menos memória e geração de chunks mais rápida.

### 4.2 Regras de transformação pegada → casa
1. Cada pegada vira um objeto: posição e tamanho vêm do retângulo mínimo; largura/altura arredondadas para tiles inteiros (mínimo 2×2).
2. **Frente = lado voltado para a rua mais próxima** (máscara de ruas). Porta no centro da frente, com calçada livre na frente (validado).
3. Pegadas sobrepostas ou sobre rua são deslocadas ou descartadas (cada descarte registrado em relatório).
4. **Tipo por tamanho e lugar:**
   - < 40 m²: edícula, garagem, quiosque (decoração, sem porta);
   - 40 a 400 m²: residência (modelo por sorteio determinístico);
   - ≥ 400 m² ou colada na Av. Rio de Janeiro/Praça: comércio ou galpão (fachada de loja);
   - marcos (Prefeitura, escolas, igreja, hospital, estádio etc.): arte própria, posição vinda da ficha.
5. **Variedade garantida:** pelo menos 12 modelos de residência (telhado cerâmico, cinza, fibrocimento; platibanda; sobrado; casa com garagem; muro/grade/portão; jardim), 3 paletas de parede e vizinhos nunca iguais (verificação automática).
6. Quintais e miolo do quarteirão com árvores (mangueira, ipê, bananeira), varal, caixa d'água, conforme densidade real.
7. Saída: `js/world-buildings.js` gerado (lista compacta de construções já em tiles) e consumido por `world.js` no lugar de `houseBlocks`.

### 4.3 Ruas
- Refazer a rasterização com larguras reais por classe (local 3 tiles com calçada, coletora 4, Av. Rio de Janeiro 6 a 7 com canteiro central, só onde a ficha/foto confirmar).
- Trocar as diagonais em "escadinha" por tiles de transição desenhados (sem mata dentro do asfalto).
- Córrego atravessando rua → ponte; fim de rua → retorno ou cruzamento real (sem tocos).
- Teste automático: todo tile de rua conectado à malha principal; todo POI alcançável.

## 5. Relevo: como simular os morros

Assaí tem relevo ondulado: o centro e o Memorial ficam em cota mais alta e os córregos e a Lagoa Ikeda em fundos de vale. Não há dado de altitude no projeto; **precisamos de um modelo de elevação** (SRTM/Copernicus/terrain tiles, resolução ~10-30 m, dado aberto) para o jogo não inventar morro onde não existe.

### 5.1 Modelo de altura
- Mapa de altura em **níveis discretos** (1 nível ≈ 4 m reais; até ~12 níveis), gerado do DEM e suavizado: `tools/build_world_map.py` ganha a camada `height[y][x]` (guardada em `js/world-map.js`).
- Suavização que respeita ruas: a rua não "degrau-a-degrau"; segue a curva de nível, e a diferença se concentra entre o fundo do lote e a rua (como na vida real: muro de arrimo).

### 5.2 Como aparece na tela (visão de cima)
Em ordem de custo/benefício:

1. **Relevo por sombreamento (barato, alto impacto):** cada tile recebe um tom conforme a altura e a inclinação (cima = mais claro e quente, vale = mais frio/escuro) com leve hachura de encosta. Dá leitura de "morro" mesmo em terreno plano de tiles.
2. **Degraus de terreno (média):** onde a altura muda ≥ 1 nível, usa os tiles que já existem (`CLIFF`, `STAIRS`, `HILL`) como **barranco/talude** com 1 a 2 tiles de face; **muros de arrimo** ao longo de ruas inclinadas; **escadarias** onde a rua cruza o desnível (o Memorial e o Shoshinji já usam isso).
3. **Altura na tela (a avaliar em protótipo):** deslocar o desenho verticalmente em ~6 px por nível, com a face do barranco preenchendo o vão, como em jogos de "plataformas de terra" 16-bit. Personagem, NPCs e casas sobem e descem junto. Vantagem: o morro "aparece". Risco: tapar o que está atrás; revisar ordenação (`sortY`) e colisão. Decisão de go/no-go depois do protótipo.

### 5.3 Jogabilidade do relevo
- Subir rua íngreme: velocidade 85 % (descer 100 %); indicador no minimapa de "subida".
- Só se muda de nível por **rampa (rua em declive) ou escada**; barranco bloqueia (já é sólido).
- Cada lote pode ter um nível próprio; casas de fundo ficam em terraço mais alto.
- Os pontos altos viram "mirantes" naturais (missões de foto, panorama da cidade).
- Os marcos que estão em morro real (Memorial, etc.) ficam em platô com escadaria.

### 5.4 Dados de elevação (JÁ BAIXADOS, autorizado pela usuária)
- Fonte: AWS Terrain Tiles (Terrarium), z14, ~9 m/pixel, dado aberto. 9 arquivos em `assets/src/dem/`.
- `tools/build_dem.py` amostra a altitude em cada tile do mapa → `assets/src/height.npy` (float32, MH × MW, já suavizado).
- Valores reais (m): Praça da Matriz 586; Memorial 591; Shoshinji 564; Hospital 566; Fórum 577; Nitirem 592; Cemitério 559; Estádio Municipal 549; Rodoviária 540; Ginásio 539; **Parque Ikeda/Lagoa 535 (fundo de vale, ~50 m abaixo do centro)**; Eldorado 519; Vale do Sol 513; Tenrikyo 512; Lagoa Kato 674 (a parte mais alta do mapa; mín. 487, máx. 704).
- No miolo: amplitude de ~100 m, inclinação mediana 13 %, 90 % dos tiles abaixo de 21 %, máxima ~30 %. O centro fica no alto (espigão) e desce para o Parque Ikeda a oeste e para o Vale do Sol ao sul.
- Observação: o DEM tem ruído de ~30 m de resolução; suavizar e quantizar em níveis de ~4 m antes de usar. Conferir com o relato dos moradores (ruas mais íngremes) e com os córregos do OSM (devem ficar nos fundos de vale).

## 6. Pontos de interesse e Av. Rio de Janeiro

- Av. Rio de Janeiro: traçado e cruzamentos na ordem real do OSM (22 cruzamentos, transversais a ~120 m); canteiro central, ipês e comércio conforme a ficha; Prefeitura (R. Rio de Janeiro, 720, posição provável) na quadra correta quando a ficha for confirmada.
- Escolas: Barão do Rio Branco (quadra inteira entre R. Brasil, Petrópolis, Lisboa e Washington Luiz) e Conselheiro Carrão (≈560 m ao norte da praça) nas posições reais do OSM.
- Centro de Eventos e centro de idosos: sem fonte confirmada → posição provisória marcada; **depende de informação da moradora/Secretaria**.
- Cada marco com **placa legível**, entrada voltada para a rua e arte que lembre o prédio (precisa de foto).

## 7. Tarefas (ordem de execução)

| # | Dono | Tarefa | Arquivos | Pronto quando |
|---|---|---|---|---|
| 1 | software-architect | Protótipo de escala 4 m e de altura na tela; medir FPS/memória em celular simulado; decidir 4 m vs 6 m e Tier 2 do relevo | `js/world.js` (protótipo) | relatório com números e recomendação |
| 2 | geographic-researcher / usuária | Baixar e processar DEM (com autorização); fichas com foto/endereço da Prefeitura, Centro de Eventos, centro de idosos | `assets/src/dem*`, `docs/pesquisa/` | altitude por ponto + incertos marcados |
| 3 | world-designer | Novo `build_world_map.py`: ruas com larguras reais, pontes, avenida fiel, altura, marcos; `buildings.json` → `js/world-buildings.js` | `tools/*`, `js/world-map.js`, `js/world-buildings.js`, `js/world-data.js` | relatório de validação sem erros (conectividade, portas, sobreposição) |
| 4 | software-architect | `world.js` passa a ler `world-buildings.js` (sem `houseBlocks`), colisão por altura/rampa, velocidade em subida, `buildReach` com objetos, gancho da seta de destino | `js/world.js` | 0 bolsões murados; todas as portas alcançáveis |
| 5 | art-director | ≥ 12 modelos de casa em 3 tamanhos, comércio, galpão, muros, jardins; tiles de relevo (barranco, talude, arrimo, escada, sombreamento); fachadas dos marcos | `js/world-art*.js`, `docs/arte/` | vizinhos nunca iguais; amostra visual aprovada |
| 6 | narrative-designer | Ajustar roteiro aos locais finais e à nova escala; objetivo e rota geográfica | `js/quests.js`, textos | 3 idiomas completos |
| 7 | qa-tester | Percorrer ruas e portas, todas as missões em PC e celular, comparar marcos com fichas | relatório | zero bloqueadores |
| 8 | game-director | Aprovar | — | APROVADO/DEVOLVIDO |

Paralelismo: 1 e 2 juntos; 3 depende de 1 e 2; 4 e 5 depois de 3 (5 pode começar os modelos de casa antes); 6 depois de 3; 7 e 8 no fim.
Conflitos de arquivo: `world.js` só no 1 e no 4; `world-data.js` e `build_world_map.py` só no 3; `world-art*.js` só no 5.

## 8. Riscos e decisões

1. **Escala 4 m**: pode pesar no celular. Mitigação: protótipo medido; plano B 6 m com fusão de lotes.
2. **DEM**: depende de autorização de download; sem ele, só sombreamento genérico.
3. **Dados incertos** (Centro de Eventos, centro de idosos, fachadas): ficam provisórios e marcados.
4. **Save antigo e IDs de missão** mudam com o mapa novo: migrar o save e preservar IDs de lugar.
5. **Escopo grande:** se apertar, cortar nesta ordem: altura na tela (5.2-3), variedade extra de modelos; nunca cortar ruas corretas, casas reais, portas alcançáveis e marcos.
6. Informação sobre religião e imigração (capítulos 5 e 6) deve ser revisada pela Secretaria de Cultura e Turismo.
