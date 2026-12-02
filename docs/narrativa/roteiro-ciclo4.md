# Roteiro do Ciclo 4: "Cuidar de Pessoas"

Documento de narrativa (narrative-designer). Não altera código. Base para reescrever `js/quests.js`, falas em `js/world-data.js` e `js/i18n.js`.
Falas em PT (original). EN/ES na implementação. Balões com no máximo ~2 linhas de ~34 caracteres.

## 1. Fio da história (o porquê do jogador)

Sakura e José chegam a Assaí para ajudar a Tuti a montar o **Álbum da Cidade**: um caderno de "carimbos" que a cidade vai mostrar na festa de encerramento. Cada lugar visitado dá um carimbo quando o jogador **ajuda alguém ali**. Regra do álbum: "só ganha carimbo quem cuida de alguém".

- Motivação do jogador: completar o álbum (progresso visível no HUD: "Álbum 3/9").
- Encadeamento: cada missão termina com um NPC indicando a próxima pessoa e o próximo lugar ("A Dona Cida está precisando de ajuda no parque").
- Ordem geográfica: centro (Praça) → oeste (Parque Ikeda) → norte (Memorial) → leste/sul (Shoshinji) → saída da cidade (CEEP/Vale do Sol) → zona rural (Tenrikyo, Lagoa) → volta à Praça. Sem cruzar a cidade à toa.

Formato do objetivo no HUD: **"O que fazer agora: ..."** (curto, verbo no início).

## 2. Capítulos

### Capítulo 1: Bem-vindo a Assaí (tutorial)
Local: Praça da Matriz. ID de local: `praca` (zona), objetos `matriz`, `board`, `totem`, placa `pl_matriz`, NPC `tuti`. Ficha: `praca-da-matriz.md`, `igreja-matriz-sao-jose.md` (só visual; nada de história da igreja).
O que o lugar significa: o coração da cidade, onde as pessoas se encontram.

| Etapa | Tipo | O que fazer agora | Ensina |
|---|---|---|---|
| 1.1 | talk | Fale com a Tuti (botão A / tecla E) | conversar |
| 1.2 | goto | Ande até o totem da praça | mover (joystick/setas) |
| 1.3 | use | Leia a placa da praça | interagir com objetos |
| 1.4 | collect | Junte 3 folhetos que o vento levou | coletar |
| 1.5 | talk | Entregue os folhetos à Tuti | fechar missão |

Falas principais:
- Tuti: "Oi! Eu sou a Tuti. Que bom que você veio!"
- Tuti: "Vamos montar o Álbum da Cidade. Cada ajuda vale um carimbo."
- Tuti: "Use o joystick (ou as setas) para andar até o totem."
- Sakura/José (4ª parede, só na 1ª vez): "Ei, você aí do outro lado da tela! Vamos juntos?"
- Placa: "Praça da Matriz: o ponto de encontro da cidade."
- Tuti: "Opa! O vento levou meus folhetos. Me ajuda a juntar?"
- Tuti: "Primeiro carimbo! Agora a Dona Kiyoko precisa de você, ali na avenida."
Recompensa: carimbo "Praça", abre o mapa.

### Capítulo 2: Travessia segura
Local: avenida próxima à praça. ID: zona `avenida`, NPC `kiyoko` (proposto, se ainda não existir).
O que significa: cuidar de quem anda mais devagar; cidade para todas as idades.

| Etapa | Tipo | O que fazer agora |
|---|---|---|
| 2.1 | talk | Fale com a Dona Kiyoko na avenida |
| 2.2 | follow | Acompanhe a Dona Kiyoko pela faixa |
| 2.3 | talk | Fale com ela do outro lado |

Falas:
- Kiyoko: "Ah, menina/menino... essa avenida é tão larga!"
- Kiyoko: "Me dá o braço? A gente atravessa na faixa."
- Kiyoko: "Pronto! Obrigada. Sabe quem precisa de ajuda? A Cida, lá no Zerinho."
- Tuti: "Zerinho é o apelido do Parque Ikeda. Fica a oeste!"
Gancho futuro: a Dona Kiyoko frequenta o centro de cuidados aos idosos (Cap. 8, aguardando ficha).

### Capítulo 3: Os gatinhos da Dona Cida
Local: Parque Ikeda ("Zerinho"). ID: zona `parque`, objeto `bin_parque`, placa `pl_ikeda`, NPC `cida`. Ficha: `parque-ikeda-zerinho.md`. Usar só "Parque Ikeda"; **não** usar "Mitsuo" (sem fonte).
O que significa: lugar de lazer da família, lago, torii vermelho, pista de caminhada.

| Etapa | Tipo | O que fazer agora |
|---|---|---|
| 3.1 | talk | Fale com a Dona Cida no Parque Ikeda |
| 3.2 | collect | Encontre os 3 gatinhos escondidos |
| 3.3 | talk | Leve os gatinhos à Dona Cida |
| 3.4 | use | Jogue o lixo na lixeira do parque |

Falas:
- Cida: "Meus três gatinhos fugiram pro parque!"
- Cida: "Um adora o torii vermelho. Olha perto da água."
- Placa: "Parque Ikeda, o Zerinho: lago, pista e torii."
- Cida: "Todos aqui! Mas olha esse lixo perto do lago..."
- Cida: "A Mari fotografa o lago. Ela vai gostar de saber."
Ponte: a missão do lago limpo com a Mari acontece aqui mesmo (sem nova viagem).

### Capítulo 4: O lago limpo com a Mari
Local: Lago do Parque Ikeda. ID: zona `parque`, NPC `mari`.
O que significa: cuidar da natureza que todos usam.

| Etapa | Tipo | O que fazer agora |
|---|---|---|
| 4.1 | talk | Fale com a Mari na beira do lago |
| 4.2 | collect | Recolha 5 lixos na volta do lago |
| 4.3 | use | Tire a foto do lago limpo |

Falas:
- Mari: "Quero fotografar o lago, mas tem lixo boiando."
- Mari: "Me ajuda? A pista dá a volta inteira no lago."
- Mari: "Que lindo! Essa foto vai pro Álbum."
- Mari: "Agora sobe até o castelo. O Prof. Kenji te espera."

### Capítulo 5: A memória da cidade
Local: Memorial da Imigração Japonesa ("Castelo Japonês"). ID: zona `memorial`, objeto `memorial`, placa `pl_memorial`, NPC `kenji`. Ficha: `memorial-imigracao-japonesa.md`, `00-fatos-historicos.md`.
O que significa: guardar a história de quem construiu a cidade. **Texto sensível: revisão da Secretaria de Cultura e Turismo.**

| Etapa | Tipo | O que fazer agora |
|---|---|---|
| 5.1 | goto | Suba o morro até o Memorial |
| 5.2 | talk | Fale com o Prof. Kenji |
| 5.3 | collect | Ache as 3 peças da exposição (café, algodão, nome da cidade) |
| 5.4 | talk | Responda à pergunta do Prof. Kenji |

Falas (só fatos confirmados):
- Kenji: "Bem-vindo! Daqui de cima se vê a cidade toda."
- Kenji: "Este castelo foi feito em 2018, nos 110 anos da imigração."
- Kenji: "Ele foi inspirado no Castelo de Himeji, no Japão."
- Kenji: "Assaí vem de Assailand: sol nascente + terra."
- Kenji: "Primeiro veio o café. Depois, o algodão."
- Pergunta: "O que quer dizer Assaí?" (Sol nascente / Rio grande / Terra fria)
- Kenji: "Isso! Agora vá ao Shoshinji. O som do sino te guia."
Proibido: "ponto mais alto do município" (usar "da cidade"), "maio de 2018", "seis usinas", nomes de pioneiros sem fonte.

### Capítulo 6: O templo de madeira (Shoshinji)
Local: Templo Budista Shoshinji. ID: zona `shoshinji`, objetos `shoshinji`, `sino`, `p1`/`p2`/`p3`, placa `pl_shoshinji`. Ficha: `templo-shoshinji.md`. **Religião: tom de respeito, sem ritual nem doutrina; revisão da Secretaria e, se possível, da comunidade do templo.** O sino não está confirmado: tratar como "o sininho da Tuti" se a Secretaria não confirmar.
O que significa: comunidade que constrói junto; Bon Odori.

| Etapa | Tipo | O que fazer agora |
|---|---|---|
| 6.1 | goto | Vá até o Templo Shoshinji |
| 6.2 | use | Leia a placa do templo |
| 6.3 | collect | Junte as 3 lanternas do Bon Odori (p1, p2, p3) |
| 6.4 | talk | Fale com o Seu Severino na calçada |

Falas:
- Placa: "Templo Shoshinji, inaugurado em 1948."
- Placa: "Feito em madeira, com a ajuda da comunidade."
- Tuti: "Aqui tem Bon Odori, uma dança em roda em julho."
- Severino: "Lanterna, sanfona... toda festa junta a gente!"
- Severino: "O Davi do CEEP tá apurado. Passa lá?"
Nota: Severino aproxima tradições diferentes sem sugerir origem não confirmada (não afirmar "nordestinos" como fato).

### Capítulo 7: O sensor do Vale do Sol
Locais: CEEP / Vale do Sol → lavoura do Seu Tonho. IDs: objeto `ceep`, placa `pl_valedosol`, zonas `valedosol` e `algodao`, NPCs `davi`, `tonho`.
O que significa: cidade inteligente (Smart21 do ICF); tecnologia que ajuda quem planta.

| Etapa | Tipo | O que fazer agora |
|---|---|---|
| 7.1 | talk | Fale com o Davi no CEEP |
| 7.2 | collect | Pegue o sensor no Vale do Sol |
| 7.3 | goto | Leve o sensor à lavoura do Seu Tonho |
| 7.4 | use | Instale o sensor na terra |
| 7.5 | talk | Fale com o Seu Tonho |

Falas:
- Davi: "Fiz um sensor que mede a água da terra!"
- Davi: "O Vale do Sol fica aqui dentro do CEEP."
- Tonho: "Sensor? No meu tempo era olhar pro céu, uai."
- Tonho: "Olha só... diz que precisa de água. Acertou!"
- Tonho: "Volta pra praça. A Tuti tá chamando todo mundo."
Fato: Assaí entre as 21 comunidades inteligentes do mundo (ICF, 2024 e 2025), Vale do Sol em 2022. Pode ser dito pela Tuti.

### Capítulo 8: Encerramento na Praça
Local: Praça da Matriz. ID: zona `praca`, NPC `tuti` + todos os NPCs ajudados.

| Etapa | Tipo | O que fazer agora |
|---|---|---|
| 8.1 | goto | Volte para a Praça da Matriz |
| 8.2 | talk | Mostre o Álbum para a Tuti |

Falas:
- Tuti: "Olha só quanta gente você ajudou!"
- Kiyoko: "Atravessei sem medo." / Cida: "Gatinhos em casa." / Kenji: "E a história guardada."
- Tuti: "Assaí é assim: aqui a gente cuida de pessoas."
- Sakura/José (4ª parede): "Valeu por jogar com a gente! Até a próxima."
Libera: missões secundárias e fase bônus.

(Ordem em quests.js: capítulos 2-4 podem continuar como q2-q4; o tutorial absorve q1; Shoshinji vira capítulo próprio. Mapear ids antigos → novos com o Game Director antes de renumerar.)

## 3. Missões secundárias (após o Cap. 5)

| Missão | Local / ID | Ficha | Resumo |
|---|---|---|---|
| S-Tenrikyo | `tenrikyo`, `pl_tenrikyo` | `tenrikyo-tres-barras.md` | Yumi leva flores à comunidade de Três Barras (fundada em 26/01/1950). Respeito religioso; revisão. |
| S-Lagoa | `pl_kato` | `lagoa-kato.md` (fraca) | Mari fotografa pássaros. O nome "Lagoa Kato" só como fala de personagem ("o pessoal chama de..."), até confirmação. |
| S-Nitirem | `nitirem`, `pl_nitirem` | `templo-nitirem.md` (fraca) | Deixar em espera até a Secretaria confirmar nome e posição. |
| S-Ipês | a definir | `ipes-...md` (não resolvido) | Yumi conta a "lenda" da florada branca; sem rua nem mês. |

## 4. Lugares aguardando ficha (espaços reservados)

Nenhum fato será escrito antes da ficha do geographic-researcher. Falas abaixo são só esqueleto.

| Lugar | ID proposto | Status | Ideia de missão | Encaixe |
|---|---|---|---|---|
| Prefeitura (Av. Rio de Janeiro) | `prefeitura` (zona), `pl_prefeitura` | **aguardando ficha** | "A carta da cidade": entregar ao balcão as ideias dos moradores coletadas no caminho. Ensina que a cidade ouve as pessoas. | Entre Cap. 1 e 2 (perto do centro) ou secundária |
| Centro de Eventos | `centro_eventos`, `pl_centro_eventos` | **aguardando ficha** | "Preparar a festa": montar o palco para o encerramento (substitui ou complementa o Cap. 8). | Antes do Cap. 8 |
| Centro de cuidados aos idosos | `centro_idosos`, `pl_centro_idosos` | **aguardando ficha** (nome oficial pendente) | "Tarde de histórias": levar a Dona Kiyoko e ouvir lembranças (lendas contadas, não fatos). Retratar idosos ativos, sem tom de pena. | Continuação do Cap. 2 |
| Colégio Barão do Rio Branco | `colegio_barao`, `pl_colegio_barao` | **aguardando ficha** | "Recreio cuidadoso": ajudar alunos a achar material perdido; um aluno indica o próximo lugar. | Secundária, centro |
| Colégio Carrão | `colegio_carrao`, `pl_colegio_carrao` | **aguardando ficha** (nome oficial completo pendente) | "Feira de ciências": Davi apresenta o sensor aos alunos (eco do Cap. 7). | Pós-Cap. 7 |

Esqueleto de fala (placeholder, não implementar sem ficha):
- Placa: "[Nome oficial]: [o que é, 1 linha confirmada]."
- NPC: "[Pedido curto ligado ao lugar]."

## 5. Regras de texto
- Frases curtas, palavras do dia a dia, sem ironia difícil; leitura para crianças de ~8 anos.
- Nada de estereótipo nipo-brasileiro (sem sotaque escrito, sem "arigatô" forçado); religiões só descritas por fatos de ficha.
- Fato incerto = fala de personagem marcada como lenda ("dizem que...").
- Personagens fictícios; nenhum nome de pessoa real (inclui pioneiros não confirmados).
