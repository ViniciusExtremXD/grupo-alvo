# Grupo Alvo · site

Página única em que a rolagem conduz um filme 3D: anéis de metal viram um alvo, recebem a flecha, levam aos resultados e terminam como o "O" de ALVO. WebGL2 puro, sem bibliotecas; o Vite só empacota.

| Arquivo | O que é |
|---|---|
| `index.html` | Todo o conteúdo, legível também sem o filme |
| `src/film.js` | O roteiro: tempos, câmera, anéis, textos (a lista de capítulos está no topo) |
| `src/scene.js` | A cena 3D do computador (shader) e a luz com as cores do logo |
| `src/scene-lite.js` | A mesma cena em malhas, bem mais leve: celular, tablet e computador que não acompanha |
| `src/extras.js` | Print e vídeo ampliados, formulário que abre o WhatsApp |
| `src/track.js`, `src/config.js` | Meta Pixel e número do WhatsApp |

- **Celular (até 860 px):** o texto vem primeiro, dentro do anel ou no alto, e o filme é mais curto. O ritmo fica em `PACE`, no `film.js`; `data-in-m`/`data-out-m` mudam os tempos só no celular.
- **Conteúdo corrido** (depoimentos, dúvidas, formulário) fica na "folha" clara entre o filme e o final.
- **O filme sempre liga**, mesmo com "reduzir movimento" no aparelho (decisão do Vinícius, 21/12/2026). Só abre a versão parada quem não tem WebGL2 ou placa de vídeo; `?movimento=1` força o filme até sem placa.
- **Medição** só roda em alvomkt.com. Eventos: PageView, Contact (WhatsApp), Lead (formulário), ViewContent (resultados) e Instagram.
- **Publicação:** push na `main` publica em alvomkt.com pelo GitHub Actions.
- **Prévia:** `VITE_SITE_URL=https://viniciusextremxd.github.io/grupo-alvo-previa/ npx vite build --outDir <pasta>`; fora do domínio do cliente a página sai com `noindex`.
