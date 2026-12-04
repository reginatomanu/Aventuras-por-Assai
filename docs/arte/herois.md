# Heróis (Sakura e José): sprites em 8 direções

Gerados por código em pixel art cel-shaded, a partir do mascote institucional (cabeção chibi, contorno escuro, boina com sol e borlas / kimono branco longo com obi e flor). A pose parada frontal de cada herói mede 128 px de altura no atlas; os quadros de ação variam para acomodar a pose.

- `tools/hero_render.py`: motor (elipsoides, sombreamento em 4 tons, contorno, redução para pixel).
- `tools/hero_chars.py`: bonecos de Sakura e José (cores, rosto, roupas).
- `tools/hero_anims.py`: poses de cada animação.
- `tools/build_hero_atlas.py`: gera `assets/hero-sakura.png`, `assets/hero-jose.png` e `assets/hero-anims.js`.
- `js/hero.js`: escolhe clipe/direção/quadro e desenha (plataforma e mundo aberto).

Regenerar: `python tools/build_hero_atlas.py` (≈30 s). Depois suba o `?v=` do `hero-anims.js` e do PNG.

Animações: idle, look, walk, run, jump, fall, land, hurt, skid (só lado), celebrate, wave, talk, interact.
Direções: S, SE, E, NE, N, NW, W, SW. Nas vistas laterais a cabeça gira para a tela (rosto visível, como no zip).
Para mudar uma pose, edite `hero_anims.py`; para mudar roupa/cor, `hero_chars.py`.

Prévia: `docs/arte/herois-preview.png`.

Não cobre: moradores (`npc-sheet.png`) e o Tuti, que seguem com os sheets antigos.
