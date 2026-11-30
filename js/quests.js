'use strict';
// =====================================================================================================
// Missões do mundo aberto — "Cuidar de Pessoas" (e de animais).
// Cada missão é uma lista de PASSOS. O motor (js/world.js) segue os passos e mostra o objetivo atual no HUD,
// no mapa e com a seta-guia do Tuti. Para mudar o roteiro, basta editar este arquivo.
//
// Tipos de passo:
//   { talk: 'npcId', lines: [...] }              falar com um morador
//   { goto: 'zonaId', text }                      chegar a um lugar (zona do mapa)
//   { collect: 'item', n, near: 'zonaId', text }  pegar N itens espalhados perto da zona
//   { follow: 'npcId', to: 'zonaId', text }       acompanhar um morador até um lugar
//   { use: 'objId', text }                         interagir com um objeto (ex.: a fonte)
// Ao concluir: { reward: { hearts, score } } e, se `bonus`, abre uma fase de plataforma de pontos extras.
// =====================================================================================================

const QUESTS = [
  // ----------------------------------- ROTA PRINCIPAL: CUIDAR DE PESSOAS -----------------------------------
  {
    id: 'q1', main: true, chapter: 1, title: 'Boas-vindas a Assaí', giver: 'tuti',
    desc: 'O Tuti quer te apresentar a cidade. Comece pela Praça da Matriz, o coração de Assaí.',
    steps: [
      { talk: 'tuti', lines: ['Bem-vindo a Assaí! Aqui o nosso lema é "Cuidar de Pessoas".', 'Vamos começar pela Praça da Matriz. Eu vou na frente, é só seguir a setinha dourada!'] },
      { goto: 'praca', text: 'Vá até a Praça da Matriz' },
      { talk: 'severino', lines: ['Ô, chegou gente nova! Eu sou o Severino, sanfoneiro aqui da praça.', 'Vim do Nordeste moço, igual a família do José. Assaí recebeu a gente de braço aberto.', 'Quer cuidar das pessoas daqui? Começa pela Dona Kiyoko, que mora perto do templo. Ela precisa de ajuda!'] },
    ],
    reward: { hearts: 1, score: 300 },
  },
  {
    id: 'q2', main: true, chapter: 2, title: 'Travessia segura', giver: 'kiyoko',
    desc: 'Acompanhe a Dona Kiyoko pela faixa de pedestres até o Templo Shoshinji.',
    steps: [
      { talk: 'kiyoko', lines: ['Que bom te ver! Eu queria ir ao Templo Shoshinji rezar, mas a rua tem tanto carro...', 'Você me acompanha? Vamos pela faixa de pedestres, viu?'] },
      { follow: 'kiyoko', to: 'shoshinji', text: 'Leve a Dona Kiyoko até o Templo Shoshinji' },
      { talk: 'kiyoko', lines: ['Chegamos! Obrigada, você tem um coração de ouro.', 'Este templo foi erguido em 1948 pela comunidade, tábua por tábua. Cuidar uns dos outros é a nossa tradição.'] },
    ],
    reward: { hearts: 1, score: 500 }, bonus: true,
  },
  {
    id: 'q3', main: true, chapter: 3, title: 'Os gatinhos da praça', giver: 'cida',
    desc: 'A Dona Cida cuida dos animais de rua. Encontre os 4 gatinhos perdidos perto da praça.',
    steps: [
      { talk: 'cida', lines: ['Ai, que aflição! Eu cuido dos bichinhos de rua aqui da praça.', 'Fugiram 4 gatinhos da caixa de adoção. Você me ajuda a achar? Eles se escondem atrás das árvores e bancos.'] },
      { collect: 'gato', n: 4, near: 'praca', text: 'Encontre os gatinhos perdidos' },
      { talk: 'cida', lines: ['Todos aqui, sãos e salvos! Agora eles vão para famílias que vão cuidar deles.', 'Cuidar de pessoas também é cuidar de quem não tem voz. Obrigada!'] },
    ],
    reward: { hearts: 1, score: 600 }, bonus: true,
  },
  {
    id: 'q4', main: true, chapter: 4, title: 'Parque limpo, peixes felizes', giver: 'mari',
    desc: 'A fotógrafa Mari encontrou lixo em volta do lago do Parque Ikeda. Recolha tudo.',
    steps: [
      { talk: 'mari', lines: ['Oi! Eu fotografo o Parque Ikeda para mostrar Assaí para o mundo.', 'Mas tem lixo em volta do lago, perto do torii... Os peixes e as garças sofrem com isso. Me ajuda a limpar?'] },
      { collect: 'lixo', n: 6, near: 'parque', text: 'Recolha o lixo em volta do lago' },
      { talk: 'mari', lines: ['Olha que foto linda agora! O lago brilhando e o torii vermelho refletindo.', 'Quando a gente cuida do lugar, cuida de todo mundo que vive nele.'] },
    ],
    reward: { hearts: 1, score: 700 }, bonus: true,
  },
  {
    id: 'q5', main: true, chapter: 5, title: 'A memória da cidade', giver: 'kenji',
    desc: 'O Prof. Kenji, guia do Memorial, quer que você conheça a história dos pioneiros.',
    steps: [
      { talk: 'kenji', lines: ['Bem-vindo ao Memorial da Imigração Japonesa! O castelo tem 25 metros, inspirado no de Himeji.', 'Em 1932, pioneiros japoneses abriram a mata do vale do Tibagi. Depois vieram famílias do Nordeste e de todo o Brasil.', 'Vá até a Praça da Matriz e conte ao Seu Severino o que aprendeu: história boa é história compartilhada!'] },
      { talk: 'severino', lines: ['Japoneses, nordestinos, paranaenses... todo mundo plantando junto! É isso que é Assaí.', 'Ó, vou tocar uma pra comemorar!'] },
    ],
    reward: { hearts: 1, score: 600 },
  },
  {
    id: 'q6', main: true, chapter: 6, title: 'Comunidade inteligente', giver: 'davi',
    desc: 'O Davi, estudante do CEEP, precisa de ajuda para levar sementes ao Seu Tonho na lavoura.',
    steps: [
      { talk: 'davi', lines: ['E aí! Eu estudo no CEEP, junto da Agência de Inovação Vale do Sol.', 'A gente criou um sensor que avisa quando a lavoura precisa de água. Pode levar este kit de sementes e o sensor para o Seu Tonho, na lavoura de algodão?'] },
      { goto: 'algodao', text: 'Leve o kit até a lavoura de algodão' },
      { talk: 'tonho', lines: ['Opa, o sensor do pessoal do Vale do Sol! Isso aqui economiza água que é uma beleza.', 'Nos anos 1960 Assaí era a Capital do Algodão. Hoje a gente planta com tecnologia, cuidando da terra.'] },
    ],
    reward: { hearts: 1, score: 800 }, bonus: true,
  },
  {
    id: 'q7', main: true, chapter: 7, title: 'Assaí que cuida', giver: 'tuti',
    desc: 'Volte à Praça da Matriz: a cidade preparou uma surpresa para você.',
    steps: [
      { goto: 'praca', text: 'Volte para a Praça da Matriz' },
      { talk: 'tuti', lines: ['Você ajudou a Dona Kiyoko, os gatinhos, o lago, a lavoura e ainda aprendeu nossa história.', 'É isso que significa "Cuidar de Pessoas": cuidar de quem está do nosso lado, dos animais e do lugar onde a gente vive.', 'Assaí agradece! Você agora é Embaixador da cidade. Continue explorando: ainda tem muita gente precisando de uma mão!'] },
    ],
    reward: { hearts: 2, score: 1500 },
  },

  // ------------------------------------------- SECUNDÁRIAS ----------------------------------------------
  {
    id: 's1', main: false, title: 'Jardim do templo', giver: 'kiyoko', unlock: 'q2',
    desc: 'Encha o regador na fonte da praça e regue as 3 plantas do jardim do Templo Shoshinji.',
    steps: [
      { talk: 'kiyoko', lines: ['O jardim do templo está com sede. Encha o regador na fonte da praça e regue as 3 plantas, por favor?'] },
      { use: 'fountain', text: 'Encha o regador na fonte da Praça da Matriz' },
      { collect: 'planta', n: 3, near: 'shoshinji', text: 'Regue as plantas do jardim do templo' },
    ],
    reward: { hearts: 1, score: 400 },
  },
  {
    id: 's2', main: false, title: 'Flores para a Matriz', giver: 'yumi', unlock: 'q1',
    desc: 'A Yumi, da floricultura, precisa entregar um buquê na Igreja Matriz.',
    steps: [
      { talk: 'yumi', lines: ['Oi! Eu tenho a floricultura aqui na Avenida Rio de Janeiro.', 'Preciso entregar este buquê de ipês brancos na Igreja Matriz para a missa, mas não posso deixar a loja. Leva pra mim?'] },
      { use: 'matriz', text: 'Entregue o buquê na Igreja Matriz' },
      { talk: 'yumi', lines: ['Entregou? Que maravilha! Leve esta muda de ipê de presente.'] },
    ],
    reward: { hearts: 1, score: 400 },
  },
  {
    id: 's3', main: false, title: 'Foto do castelo', giver: 'mari', unlock: 'q4',
    desc: 'A Mari quer uma foto do Memorial ao entardecer. Vá até lá depois das 17h.',
    steps: [
      { talk: 'mari', lines: ['A luz mais bonita do castelo é no fim da tarde. Vai lá depois das 17h e me conta como estava?'] },
      { goto: 'memorial', after: 17, text: 'Visite o Memorial depois das 17h' },
      { talk: 'mari', lines: ['O céu laranja atrás do castelo branco... perfeito! Obrigada!'] },
    ],
    reward: { hearts: 0, score: 500 },
  },
  {
    id: 's4', main: false, title: 'Robô do Vale do Sol', giver: 'davi', unlock: 'q6',
    desc: 'Ajude o Davi a recuperar 3 peças do robô que caíram pelo pátio do CEEP.',
    steps: [
      { talk: 'davi', lines: ['Nosso robô desmontou no pátio! Acha as 3 peças pra mim? São engrenagens douradas.'] },
      { collect: 'peca', n: 3, near: 'valedosol', text: 'Recolha as peças do robô no pátio do CEEP' },
      { talk: 'davi', lines: ['Robô consertado! Tecnologia a serviço das pessoas, é assim que a gente faz.'] },
    ],
    reward: { hearts: 1, score: 500 }, bonus: true,
  },
];

// Itens de "coletar" e como aparecem no mapa
const QUEST_ITEMS = {
  gato: { label: 'gatinho', sfx: 'select' },
  lixo: { label: 'lixo', sfx: 'coin' },
  planta: { label: 'planta regada', sfx: 'coin', fixed: true },
  peca: { label: 'peça do robô', sfx: 'coin' },
};

// Moradores novos (sheet assets/npc-sheet.png): nome, lugar (zona) e horário em que ficam na rua
const NPC_CAST = {
  yumi: { name: 'Yumi, da floricultura', zone: 'avenida', hours: [8, 19], wander: 2, bg: '#dcfce7' },
  davi: { name: 'Davi, estudante do CEEP', zone: 'valedosol', hours: [7, 19], wander: 2, bg: '#dbeafe' },
  tonho: { name: 'Seu Tonho, agricultor', zone: 'algodao', hours: [6, 18], wander: 2, bg: '#fee2e2' },
  cida: { name: 'Dona Cida, protetora dos animais', zone: 'praca', hours: [7, 20], wander: 2, bg: '#ffedd5' },
  kenji: { name: 'Prof. Kenji, guia do Memorial', zone: 'memorial', hours: [8, 18], wander: 2, bg: '#e0e7ff' },
  severino: { name: 'Seu Severino, sanfoneiro', zone: 'praca', hours: [7, 22], wander: 1, bg: '#fef3c7' },
  kiyoko: { name: 'Dona Kiyoko', zone: 'shoshinji', hours: [6, 20], wander: 1, bg: '#f3e8ff' },
  mari: { name: 'Mari, fotógrafa', zone: 'parque', hours: [7, 19], wander: 3, bg: '#e0f2fe' },
};

// Conversa quando não há missão ativa com o morador
const NPC_CHAT = {
  yumi: ['Ipê branco floresce em agosto e setembro. A rua fica toda branquinha!', 'Flor bonita é flor bem cuidada: sol, água e carinho.'],
  davi: ['Assaí está entre as comunidades mais inteligentes do mundo! Tecnologia para cuidar das pessoas.', 'No CEEP tem curso de agronegócio, enfermagem, desenvolvimento de sistemas...'],
  tonho: ['Terra roxa boa assim não tem igual. Algodão, soja, café... tudo dá!', 'Na noite de 18 de julho de 1975 veio a Geada Negra e queimou os cafezais. A gente se reinventou.'],
  cida: ['Já castrou e vacinou o seu bichinho? Cuidar também é prevenir!', 'Quem adota um animal ganha um amigo pra vida toda.'],
  kenji: ['O nome Assaí vem de "Asahi": sol nascente, em japonês.', 'A primeira Festa do Tanabata do Brasil foi aqui, em 1978!'],
  severino: ['Xote, baião e forró... a sanfona une todo mundo na praça!', 'Nos anos 1950 e 60 veio muita família nordestina trabalhar no café e no algodão.'],
  kiyoko: ['Meus pais chegaram quando tudo era mata. Hoje olha essa cidade!', 'Já foi na Festa do Tanabata? A gente pendura os pedidos no bambu.'],
  mari: ['Minha foto favorita: o torii vermelho no lago ao pôr do sol.', 'Os ipês brancos da Rua Manoel Ribas são o cartão-postal de agosto!'],
};
