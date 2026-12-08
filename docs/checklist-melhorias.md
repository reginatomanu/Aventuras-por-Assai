# Checklist de melhorias — 08/12/2026

Levantada jogando as 5 cenas (início de cada uma) e lendo `js/cidade.js`, `js/world.js` e as caixas `box:` de `js/world-art-*.js`.
✅ = visto no jogo · 🔎 = suspeita vinda do código, conferir jogando.

## 1. Onde o jogador nasce (spawn) — `WORLD_SPOTS.start` em `js/cidade.js`
- [x] ✅ **Budista**: o jogador nasce atrás do portal "BON ODORI" e da plaquinha "E USAR"; o sprite fica escondido pela placa. Afastar o start (ou o portal) uns 3 tiles. (`cidade.js:297`)
- [x] ✅ **Ikeda**: nasce no meio do caminho vermelho, com o Tuti logo em frente bloqueando a passagem pelo torii. Tuti para o lado do caminho. (`cidade.js:127`)
- [x] ✅ **Memorial**: o Tuti fica parado em frente à escadaria/portal vermelho, bem na passagem. Mesmo ajuste.
- [x] ✅ **Tenrikyo**: Tuti no meio do caminho de cascalho, entre o jogador e o templo.
- [x] 🔎 Regra geral: `addPlaceExtras` usa `[0,-3]` como primeira opção do Tuti = sempre bem na frente do jogador. Trocar a ordem para preferir os lados (`[-3,-2]`, `[3,-2]`).
- [x] 🔎 `addMinigame`/`takeSpotNearStart` só testam o tile (`WT_SOLID`/água), não a caixa de colisão dos objetos: portal e placa podem cair encostados em poste, árvore ou no jogador. Testar também `blockedStatic` e uma distância mínima do start.
- [ ] Olhar o jogador de frente para o ponto turístico ao nascer (hoje às vezes nasce de costas/de lado).

## 2. Barreiras invisíveis — caixas `box:` vs. desenho
- [ ] ✅ **Budista**: a rua (asfalto) não deixa andar e a calçada é estreita; se é limite da cena, deixar claro (meio-fio, grade, carro estacionado) em vez de parede invisível.
- [x] 🔎 **Tenrikyo, templo** (conferido: ok) (`world-art-tenrikyo.js:64`): 3 caixas de até 170 px de altura; o bloco do meio começa 30 px acima do pé, então a escada da frente provavelmente já bate antes do degrau.
- [ ] 🔎 **Tenrikyo, casa** (`world-art-tenrikyo.js:243`): caixa de 48 px de profundidade inteira — o comentário diz que é proposital, mas confere se a grama atrás não fica parecendo acessível.
- [ ] 🔎 **Matriz** (`world-art-matriz.js:66`): caixa 112×118 px; testar se o jogador para antes do topo da escadaria ou se encosta nas laterais da igreja.
- [ ] 🔎 **Budista, templo** (`world-art-budista.js:99`): caixa 232×90 — maior que o prédio? E o muro (`:437`, 60 px de altura) deveria ter abertura no portão branco e na escada.
- [ ] 🔎 **Memorial**: castelo 192×40 (`world-art-memorial.js:174`) e a cerca (`:319`, caixa de 70 px de largura fixa — não acompanha o `w` desenhado).
- [ ] 🔎 **Ikeda**: lago é `RX/RY` elíptico (`world-art-praca.js:263` / `IKEDA`); conferir margens onde a pedra desenhada não coincide com a elipse.
- [ ] 🔎 Árvores e palmeiras: a caixa é só o tronco (ok), mas `CANOPY` reserva tiles em volta — ver se algo some/bloqueia sem motivo.
- [ ] 🔎 `FOREST` é tile sólido: em Ikeda a "mata" das bordas pode parecer grama comum. Marcar visualmente ou trocar por árvores com caixa.
- [x] Ferramenta: modo dev (`?dev=1`), tecla **F9** desenha tiles sólidos (vermelho), caixas dos objetos (amarelo) e os pés do jogador (ciano).
- [x] ✅ **Memorial**: barreira invisível na faixa de concreto entre a escada de baixo e o jardim de pedras — removida (o desenho mostra piso).
- [x] ✅ **Tenrikyo**: a escadaria já é andável até a porta (testado segurando W); o overlay só dava a impressão de bloqueio.

## 3. Visual
- [x] Etiqueta "PREFEITO" do Tuti: não é erro, ele é o prefeito no jogo (`w_tuti_name`).
- [x] "Sakura muda ao andar": não é erro de sprite; o teste entrou nas cenas sem escolher personagem e o save da cena trouxe o José.
- [x] Rótulos dos portais por cima do jogador: profundidade está certa (só cobre quem está atrás); o caso vinha do spawn do Budista, já corrigido.
- [x] Balão do Tuti ao entrar: agora aparece 2,5 s depois, primeiro o jogador vê o prédio e o nome do lugar.
- [ ] ✅ **Budista**: rua cinza lisa ocupa ~25% da tela sem nenhum detalhe (faixa, bueiro, meio-fio com sombra).
- [ ] ✅ **Memorial**: metade esquerda é só grama plana; faltam elementos (árvores, lanternas de pedra) — e a escadaria do castelo some atrás do HUD/balão.
- [ ] ✅ **Tenrikyo**: grama com bolinhas repetidas em padrão visível; variar a textura. Vasos/arbustos nas laterais muito pequenos frente ao prédio.
- [ ] ✅ **Matriz**: chafariz bonito, mas as duas laterais de grama estão vazias; postes vermelhos encostados no caminho principal.
- [ ] 🔎 Sombras: os personagens não têm sombra de chão consistente com a dos objetos.
- [ ] Paleta: rótulos dos portais em azul+amarelo ok; conferir o texto pequeno (ex.: "1-3") legível no celular.
