# Aventuras por Assaí

Um jogo de aventura em mundo aberto e plataforma 2D em **Pixel Art** com densidade uniforme (384×216 nativo), ambientado nas paisagens de **Assaí (PR)** nas cores **Azul França** e **Amarelo Imperial**.

**Jogue agora pelo navegador (PC e Celular):**  
**[https://reginatomanu.github.io/Aventuras-por-Assai/](https://reginatomanu.github.io/Aventuras-por-Assai/)**

---

## Mundo aberto: todo o município de Assaí

O jogo começa num mapa de cima (vista 3/4, estilo RPG 16-bit) com a **geografia real de Assaí**: a grade de ruas, as quadras, praças, o Lago Ikeda, o Ribeirão Peroba, as rodovias, as matas e as lavouras saem do OpenStreetMap e de imagem de satélite. O mapa é girado 24° para a grade de ruas da cidade ficar reta na tela; o miolo da cidade usa 6 m por tile e a zona rural 13 m por tile.

- **Centro (nas posições reais):** Memorial da Imigração Japonesa (castelo) no morro, Praça e Igreja Matriz São José (duas torres), Templo Budista Shoshinji, Parque Mitsuo Ikeda ("Zerinho", lago com torii e passarela), Parque do Bairro Eldorado, Avenida Rio de Janeiro com ipês e o Colégio Estadual de Educação Profissional com a Agência de Inovação Vale do Sol.
- **Arredores:** Igreja Tenrikyo Três Barras, Templo Budista Nitirem, Lagoa Kato, Estância Félix, Sítio Kobo, sítios do roteiro rural, cafezais, soja, algodão e terra roxa, e a trilha na mata até o mirante do vale do Tibagi.
- **Relógio e dias:** 10 minutos do jogo a cada 7 segundos, de 6h às 2h; pôr do sol, noite com luzes acesas e música que muda com a hora. Dormir em casa salva o jogo.
- **Guia da cidade (NPC Tuti):** recebe o jogador na chegada a Assaí, pode caminhar junto comentando cada ponto turístico, levar direto aos principais locais da cidade ou dar dicas contextuais do que fazer a seguir.
- **Moradores e missões de cuidado:** moradores com falas baseadas na história oficial da cidade e 5 missões que dão **Corações da Comunidade** (lago limpo, travessia segura, jardim do templo, achados e perdidos, plantar um ipê). Com 3 corações a trilha do Tibagi abre.
- **Ajuda em dupla:** José puxa prosa com os mais velhos da lavoura e Sakura lê os painéis em japonês, cada um com bônus próprio.
- **Ônibus circular** entre os lugares já descobertos e **mapa do município** (tecla M) com névoa nos lugares não visitados.
- **Fases de plataforma** viram desafios dentro dos locais, por portais dourados: 1-1 na Avenida dos Ipês, 1-2 no Parque Ikeda e 1-3 na subida do Memorial.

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
```

---

## Controles

- **Mapa aberto (PC):** Setas ou WASD para andar · Shift para correr · Espaço, E ou Enter para conversar e interagir · M para o mapa · P ou Esc para pausar.
- **Mapa aberto (celular):** cruz de 4 direções, botão de correr (liga/desliga) e botão de conversar.
- **PC:** Setas ou `A` / `D` para mover · `Espaço`, `Seta para cima` ou `W` para pular · `P` ou `Esc` para pausar.
- **Celular / Tablet:** botões virtuais de esquerda, direita e pulo (tamanho, opacidade e modo canhoto ajustáveis nas Configurações).
