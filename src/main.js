/** Entrada do site: o filme sempre liga; só fica a versão parada sem WebGL2 ou placa de vídeo. */
import { startFilm } from "./film.js";
import { initTrack, watchResults } from "./track.js";
import { initViewer, initForm } from "./extras.js";

initTrack();
initViewer();
initForm();

// O filme sempre liga, mesmo com "reduzir movimento" no aparelho. Só fica parado quem não tem WebGL2 ou placa de vídeo.
// ?movimento=1 força o filme até sem placa (para teste).
if (!startFilm(/[?&]movimento=1/.test(location.search))) watchResults();
