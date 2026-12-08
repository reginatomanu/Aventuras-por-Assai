# Estratégia: o "toque especial" de Aventuras por Assaí

Dezembro de 2026. Documento de direção: o que o jogo quer ser e em que ordem chegar lá. Pendências miúdas continuam em `docs/PENDENCIAS.md`.

## A ideia em uma frase

**Cada lugar de Assaí é uma visita guiada pelo Tuti: ele conta a história do lugar, você faz alguma coisa que só existe ali e vence o desafio de plataforma.** Visitou tudo, ouviu tudo e venceu tudo: Assaí inteira no seu passaporte.

O toque especial vem de três coisas que nenhum jogo genérico tem:
1. **História de verdade, contada com carinho.** Fatos com fonte (`docs/pesquisa/`), em frases curtas, na voz do Tuti.
2. **Um gesto de cada lugar.** Tocar o sino do Shoshinji, pegar os pedidos do Tanabata no Zerinho... coisas que a pessoa vai querer fazer de verdade quando visitar.
3. **O Tuti como anfitrião.** Ele espera você em cada lugar, conta a história e comemora. É o rosto do jogo. (Por enquanto fica parado: só vai acompanhar o jogador quando o sprite tiver a caminhada pronta.)

## Cada lugar tem quatro peças

| Peça | O que é | Situação hoje |
|---|---|---|
| **História** | Placa (E na plaquinha) + "Me conta a história daqui" com o Tuti | Feito nos 5 lugares (`PLACE_INFO` em `js/cidade.js`) |
| **Gesto** | Uma interação só daquele lugar | Sino (Shoshinji) e Tanabata (Ikeda). Faltam Matriz, Memorial e Tenrikyo |
| **Desafio** | Fase de plataforma ou minigame nostálgico com o tema do lugar | Fases: 1-1 Matriz (Avenida dos Ipês), 1-2 Ikeda, 1-3 Memorial. Minigames: Lanternas da Tenrikyo (memória, estilo anos 80) e Bon Odori no Shoshinji (ritmo, estilo fliperama de dança). Só três fases de plataforma, por decisão de 07/12/2026 |
| **Carimbo** | Marca no Passaporte de Assaí: história ouvida + desafio vencido (o gesto conta como extra) | Feito em 07/12/2026 |

## Etapas

### Etapa 1: pontas soltas (feita em 07/12/2026)
- Totem do ranking voltou, na Praça da Matriz.
- Tutorial fala só do que existe (Tuti, placas, portais, menu ☰).
- A fase 1-1 continua sendo a "Avenida dos Ipês", com o portal na Igreja Matriz.
- Conquistas impossíveis saíram da lista; "Conhecer Assaí" só libera depois dos 5 lugares (antes liberava na 1ª visita).
- Placas e o Tuti com a história de cada lugar, em PT, EN e ES.

### Etapa 2: o passaporte e os gestos (em andamento)
- **Passaporte de Assaí (feito):** tela com um carimbo por lugar (história ouvida + desafio vencido; o gesto aparece como extra), selo no card do lugar e, com os 5 carimbos, o Tuti comemora o final do passeio. Quando os gestos dos outros lugares existirem, dá para passar a exigi-los também.
- **Gestos que faltam** (ideias, todas a confirmar com a pesquisa):
  - Matriz: a fonte da praça acende as luzes coloridas (o desenho já tem luzes à noite).
  - Memorial: os painéis da história (café até os anos 1950, capital do algodão nos anos 1960), lidos por dentro, como capítulos.
  - Tenrikyo: acender as lanternas de pedra da escada.
- **Tuti mais vivo:** comemora quando você ganha 3 estrelas, lembra de lugares que faltam, dá bom-dia e boa-noite conforme o relógio (hoje o relógio anda mas não muda nada).

### Etapa 3: novas regiões
Ordem sugerida (cada uma precisa da ficha de pesquisa antes de virar cena):
1. **Avenida Rio de Janeiro com os ipês.** Ficha pronta, foto em `assets/places/ipes.jpg`. Ganha uma fase nova.
2. **Sítio de café e algodão (zona rural).** Conta o ciclo econômico, que já tem fonte; como é paisagem genérica, depende pouco de foto exata.
3. **Rancho das Suculentas.** O card já existe ("em breve"), mas falta a ficha: o que é, onde fica, se recebe visitantes.

Para depois, por falta de dados: Lagoa Kato (nome não confirmado), Templo Nitirem, Prefeitura, Centro de Eventos.

**Fotos do Google Maps:** servem como referência para desenhar. Não vão para os cards nem para o jogo (direitos autorais de quem fotografou). Para cada lugar, guardar junto o nome, o endereço e o link de onde a foto foi vista.

**Caminho de um lugar novo:** fotos de referência → ficha em `docs/pesquisa/` → cena em `js/cidade.js` e arte → textos (`PLACE_INFO`) → fase → QA → Secretaria.

### Etapa 4: arte do Tuti e dos personagens
- O Tuti já tem sprite (`assets/tuti-sheet.png`): frente parada, lado andando (2 passos), aceno, microfone e costas (pintadas por código a partir da frente). O que falta para ele andar bonito nas cenas: caminhada de frente e de costas com passos de verdade e mais passos de lado. Especificação em "Sprite do Tuti", abaixo.
- Densidade de pixel: personagens e cenários devem usar a mesma régua (1 px do jogo = 4 px da folha).

### Etapa 5: qualidade e lançamento
- Teste em celular de verdade (toque, áudio no iOS, desempenho).
- Revisão da Secretaria de Cultura e Turismo: textos de história e religião (Matriz, Shoshinji, Tenrikyo).
- Licença das fotos dos cards (`assets/fotos/`).
- Japonês: completar os 63+ textos que faltam ou tirar o idioma (a regra do projeto é PT/EN/ES).
- Limpeza: 9 arquivos de código que não são mais carregados, imagens sem uso e sistemas do mapa antigo (ônibus, dormir, missões). Reescrever `docs/PENDENCIAS.md`.

## Sprite do Tuti: como mandar

Se fizer num app externo (Aseprite, Piskel, LibreSprite, Pixilart...):

- **Tamanho:** desenhe o Tuti com **28 px de altura** (da sola à cabeça) num quadro de **16 × 32 px**, ou exporte já ampliado **4×** (64 × 128 px por quadro). O jogo usa 1 px do mundo = 4 px da folha.
- **Fundo transparente**, sem antisserrilhado (pixels duros, sem borda borrada), PNG.
- **Pés na mesma linha** em todos os quadros (a base do quadro), centralizado.
- **Quadros, em linhas:**
  1. Frente: parado + 4 passos de caminhada
  2. Costas: parado + 4 passos
  3. Lado (virado para a direita): parado + 4 passos; o lado esquerdo o jogo espelha sozinho
  4. Extras: acenando, falando ao microfone
- **Cores:** as atuais (camisa Azul França, crachá amarelo, calça jeans, cabelo grisalho nas laterais). O retrato `assets/portrait-tuti.png` é a referência de rosto.
- Pode mandar uma folha só com tudo, ou um PNG por quadro com o nome do quadro (`frente_passo1.png`...). Eu monto a folha e ligo no jogo.
