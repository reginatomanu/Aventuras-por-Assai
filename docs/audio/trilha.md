# Trilha sonora: tema original "Aurora de Assaí"

Tema **original**, composto para o jogo. Não usa a melodia do Hino de Assaí nem de outra música existente
(o hino só entra se a Prefeitura/Câmara fornecer partitura e a autorização de uso).

Código: `js/audio.js` (`TRACKS`). Uma melodia de 8 compassos (64 passos de colcheia), em ré maior pentatônico com um sol de passagem.
Harmonia: D | Bm | G | A, D | Bm | G A | D. A frase A sobe e termina em suspenso (A); a B responde mais aguda e volta para casa em D.

| Faixa | Onde toca | Andamento | Caráter |
|---|---|---|---|
| `title` | tela inicial e pausa | 88 bpm | serena, arpejo suave e sininho |
| `town` | mapa/cenas de dia (6h–17h30) | 100 bpm | passeio, baixo em pulso, chimbal leve |
| `day` | fases de plataforma de dia | 128 bpm | melodia em quadrada, baixo caminhando, marcha |
| `sunset` | entardecer (17h30–19h30) | 100 bpm | o tema uma quarta abaixo, saudoso |
| `night` | noite e Tanabata | 80 bpm | notas longas, sininhos agudos |
| `secret` | fase secreta | 148 bpm | tema uma oitava acima, arpejo agudo |

Prévias para ouvir fora do jogo: `tema-assai-<faixa>.wav` nesta pasta (renderizadas por `Audio8.renderTrack`, mono 22 kHz, uma volta cada).
Não são carregadas pelo jogo, que gera tudo em tempo real.
