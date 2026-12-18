/** Entrada do site: liga o filme quando o aparelho aguenta; senão, fica a versão parada. */
import { startFilm } from "./film.js";
import { initTrack, watchResults } from "./track.js";
import { initViewer, initForm } from "./extras.js";

initTrack();
initViewer();
initForm();

// Quem desliga animações ou não tem placa de vídeo vê a versão parada, com um botão para ligar o filme.
const KEY = "alvo-movimento";
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const asked = saved() === "1" || /[?&]movimento=1/.test(location.search);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!((asked || !calm) && startFilm(asked))) {
  watchResults();
  const b = document.querySelector(".motion");
  if (window.WebGL2RenderingContext) {
    b.hidden = false;
    b.addEventListener("click", () => {
      try { localStorage.setItem(KEY, "1"); } catch { /* navegação privada */ }
      b.hidden = true;
      scrollTo(0, 0);
      startFilm(true);
    });
  }
}
