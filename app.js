import { startSession } from "./js/acceso.js";
import { playSound } from "./js/audio.js";
import { library, route } from "./js/biblioteca.js";
import { initSaving } from "./js/guardado.js";
import { initLanguage } from "./js/idioma.js";
import { initReader, readerFrame, remount } from "./js/lector.js";

// Iniciar los controles una sola vez, antes de abrir la sesión.
initLanguage(() => {
  if (readerFrame?.isConnected) remount();
  else if (document.querySelector(".lib")) library();
}, playSound);
initReader();
initSaving();
startSession(route);
