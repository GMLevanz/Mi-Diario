// Aplicación completa del diario. Todo va dentro de una función que se ejecuta sola
// (IIFE) para no ensuciar el espacio global del navegador.
(function () {
  /* 1) PEGA AQUÍ los dos datos de tu proyecto de Supabase (Project Settings > API) */
  // Conexión con Supabase (base de datos y cuentas de usuario).
  // url y key son los datos públicos del proyecto; google activa o no el acceso con Google.
  var CFG = {
    url: "https://warubufkwtgtrjsxqtfk.supabase.co",
    key: "sb_publishable_EWSZ_-XpRY5iVytrTPyQYA_XJ_msL2N",
    google: false,
  };
  // Cliente de Supabase. Se queda en null si aún no se han puesto las claves.
  var sb = null;
  try {
    if (!/^PEGA/.test(CFG.url)) sb = supabase.createClient(CFG.url, CFG.key);
  } catch (e) {}
  // root: contenedor donde se dibuja toda la interfaz.
  // S: estado global (usuario, perfil, libros, libro abierto, sus páginas y si el libro es mío).
  var root = document.getElementById("root"),
    S = { user: null, p: null, B: [], bk: null, E: [], mine: false };
  // ---------- Idioma: español / inglés ----------
  // El código escribe todos los textos en español. Cuando el idioma es inglés, un observador
  // traduce lo que aparece en pantalla (textos, placeholders, títulos y avisos) con el
  // diccionario EN (frases exactas) y la lista PAT (frases con datos que cambian).
  // Lo que escribes tú (páginas, títulos, autores) nunca se traduce.
  var LANG = (function () {
    var l = ld("pd_lang");
    if (l === "en" || l === "es") return l;
    return /^en/i.test(navigator.language || "") ? "en" : "es";
  })();
  var EN = {
  "Manuscrita": "Handwritten",
  "Bolígrafo": "Ballpoint",
  "Redondita": "Rounded",
  "Imprenta": "Print",
  "Rayado": "Ruled",
  "Cuadriculado": "Grid",
  "Punteado": "Dotted",
  "Liso": "Plain",
  "Hueso": "Bone",
  "Gris": "Grey",
  "Ir al inicio": "Go to start",
  "Correo o contraseña incorrectos. Si aún no tienes cuenta, toca “Crear cuenta”.": "Wrong email or password. If you don’t have an account yet, tap “Create account”.",
  "Falta confirmar tu correo.": "Your email still needs to be confirmed.",
  "Ese correo ya tiene cuenta. Toca “Entrar”.": "That email already has an account. Tap “Sign in”.",
  "La contraseña es muy débil. Prueba con una más larga.": "The password is too weak. Try a longer one.",
  "Supabase solo envía correos a miembros de tu proyecto hasta que configures un servidor de correo propio (SMTP), o puedes desactivar “Confirm email”.": "Supabase only sends emails to members of your project until you set up your own mail server (SMTP), or you can turn off “Confirm email”.",
  "Se enviaron demasiados correos. Espera un rato e inténtalo de nuevo.": "Too many emails were sent. Wait a while and try again.",
  "Ese correo no parece válido.": "That email doesn’t look valid.",
  "El registro está desactivado en tu proyecto de Supabase.": "Sign-ups are turned off in your Supabase project.",
  "No hay conexión con el servidor.": "No connection to the server.",
  "Entrar": "Sign in",
  "Crear cuenta": "Create account",
  "Correo electrónico": "Email",
  "Contraseña (mínimo 8 caracteres)": "Password (at least 8 characters)",
  "¿Olvidaste tu contraseña?": "Forgot your password?",
  "Entrar con un enlace al correo": "Sign in with an email link",
  "Tu propio cuaderno, en cualquier dispositivo.": "Your own notebook, on any device.",
  "Continuar con Google": "Continue with Google",
  "Crear mi cuenta": "Create my account",
  "Escribe un correo válido.": "Enter a valid email.",
  "La contraseña necesita al menos 8 caracteres.": "The password needs at least 8 characters.",
  "Un momento…": "One moment…",
  "¡Listo! Entrando…": "Done! Signing in…",
  "Enviando…": "Sending…",
  "Recuperar contraseña": "Reset password",
  "Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.": "Enter your email and we’ll send you a link to choose a new password.",
  "Enviar enlace": "Send link",
  "Volver a entrar": "Back to sign in",
  "Contraseña cambiada. Entra con tu contraseña nueva.": "Password changed. Sign in with your new password.",
  "Confirma tu correo": "Confirm your email",
  "Revisa tu correo": "Check your email",
  "Te enviamos un enlace para elegir una contraseña nueva.": "We sent you a link to choose a new password.",
  "Te enviamos un enlace para entrar.": "We sent you a link to sign in.",
  "Tu cuenta existe, pero falta confirmar el correo.": "Your account exists, but the email still needs to be confirmed.",
  "Te enviamos un mensaje para confirmar tu cuenta.": "We sent you a message to confirm your account.",
  "Reenviar correo": "Resend email",
  "Usar otro correo": "Use a different email",
  "Ábrelo desde este dispositivo. Si no aparece, mira en la carpeta de spam.": "Open it on this device. If it doesn’t show up, check your spam folder.",
  "Enviado de nuevo.": "Sent again.",
  "Nueva contraseña (mínimo 8)": "New password (at least 8)",
  "Guardar contraseña": "Save password",
  "Nueva contraseña": "New password",
  "Elige una contraseña nueva para tu cuenta.": "Choose a new password for your account.",
  "Usa al menos 8 caracteres.": "Use at least 8 characters.",
  "Guardando…": "Saving…",
  "mostrar": "show",
  "ocultar": "hide",
  "Varios libros, cada uno con su título, su autor, su año y su portada.": "Several books, each with its own title, author, year and cover.",
  "Escribes por días, página a página, con el espacio justo de una hoja.": "You write by day, page by page, with just the space of one sheet.",
  "Fotografías junto al texto, como recuerdos pegados en el papel.": "Photos next to the text, like memories pasted onto the paper.",
  "Cierras un libro cuando termina y lo conservas durante años.": "You close a book when it ends and keep it for years.",
  "Un lugar tranquilo para escribir lo que piensas y guardar lo que no quieres olvidar.": "A quiet place to write what you think and keep what you don’t want to forget.",
  "Cargando…": "Loading…",
  "Este libro no existe o ya no está compartido.": "This book doesn’t exist or is no longer shared.",
  "No se pudo conectar. Revisa tu URL y tu clave de Supabase.": "Couldn’t connect. Check your Supabase URL and key.",
  "Este diario no existe o es privado.": "This diary doesn’t exist or is private.",
  "Mi biblioteca": "My library",
  "Biblioteca": "Library",
  "+ nuevo libro": "+ new book",
  "sonido: sí": "sound: on",
  "sonido: no": "sound: off",
  "descargar todo": "download all",
  "importar copia": "import backup",
  "ir a mi diario": "go to my diary",
  "crear mi propio diario": "create my own diary",
  "No se pudo descargar.": "Couldn’t download.",
  "No se pudo completar.": "Couldn’t complete.",
  "Cerrar": "Close",
  "editar": "edit",
  "compartir": "share",
  "cerrar": "close",
  "reabrir": "reopen",
  "cerrado": "closed",
  "salir": "sign out",
  "pdf": "pdf",
  "buscar": "search",
  "Archivo de copia de seguridad": "Backup file",
  "Importar copia": "Import backup",
  "Elige el archivo «mis-libros.json» que descargaste con «descargar todo». Sus libros se añadirán como libros nuevos; no se borra ni se cambia nada de lo que ya tienes.": "Choose the “mis-libros.json” file you downloaded with “download all”. Its books will be added as new books; nothing you already have is deleted or changed.",
  "El archivo es demasiado grande (máximo 25 MB).": "The file is too large (25 MB maximum).",
  "Ese archivo no es una copia válida.": "That file is not a valid backup.",
  "Ese archivo no parece una copia de Pensamientos.": "That file doesn’t look like a Pensamientos backup.",
  "La copia es demasiado grande para importarla de una vez.": "The backup is too large to import at once.",
  "No se pudo importar el archivo.": "Couldn’t import the file.",
  "Sin título": "Untitled",
  "preparando…": "preparing…",
  "No se pudo crear el PDF.": "Couldn’t create the PDF.",
  "Te damos la bienvenida a Pensamientos": "Welcome to Pensamientos",
  "Un cuaderno privado y tranquilo: libros con portada, páginas de papel y tu propia letra. Este recorrido dura un minuto y puedes omitirlo cuando quieras.": "A private, quiet notebook: books with covers, paper pages and your own handwriting. This tour takes a minute and you can skip it whenever you like.",
  "Tus libros": "Your books",
  "En la biblioteca, «+ nuevo libro» crea uno con título, autor, año, portada, papel y tinta. Puedes tener todos los que quieras y cambiarlos después con «editar».": "In the library, “+ new book” creates one with a title, author, year, cover, paper and ink. You can have as many as you like and change them later with “edit”.",
  "Escribir": "Writing",
  "Abre un libro tocando su portada y escribe directamente sobre la página. Cada hoja tiene un espacio limitado: cuando se llena, el texto sigue solo en la siguiente. Todo se guarda automáticamente.": "Open a book by tapping its cover and write directly on the page. Each sheet has limited space: when it fills up, the text continues on the next one by itself. Everything is saved automatically.",
  "Pasar las páginas": "Turning pages",
  "Toca el lado izquierdo o derecho de la página, desliza el dedo o usa las flechas del teclado. Con «‹ biblioteca» vuelves a tus libros.": "Tap the left or right side of the page, swipe, or use the keyboard arrows. “‹ library” takes you back to your books.",
  "Editar una página": "Editing a page",
  "El botón «editar» de cada página permite cambiar la fecha, añadir título y subtítulo, colocar fotografías y elegir un fondo. Los títulos aparecen en el «índice», y con «buscar» encuentras cualquier palabra.": "The “edit” button on each page lets you change the date, add a title and subtitle, place photos and choose a background. Titles appear in the “index”, and “search” finds any word.",
  "Compartir y cerrar": "Sharing and closing",
  "«compartir» crea un enlace de solo lectura que puedes desactivar cuando quieras. «cerrar» un libro lo conserva intacto, sin poder modificarlo hasta que lo reabras.": "“share” creates a read-only link you can turn off whenever you like. “close” keeps a book intact, and it can’t be changed until you reopen it.",
  "Tus copias de seguridad": "Your backups",
  "En la biblioteca, «descargar todo» guarda una copia de tus libros e «importar copia» la restaura sin borrar nada. Cada libro tiene además «pdf», con el texto seleccionable (sin fotografías).": "In the library, “download all” saves a copy of your books and “import backup” restores it without deleting anything. Each book also has “pdf”, with selectable text (no photos).",
  "Anterior": "Previous",
  "Siguiente": "Next",
  "Omitir tutorial": "Skip tutorial",
  "Crear mi primer libro": "Create my first book",
  "Tutorial de bienvenida": "Welcome tutorial",
  "Compartir enlace": "Share link",
  "Cualquier persona con el enlace puede leer este libro, sin cuenta": "Anyone with the link can read this book, no account needed",
  "No se pudo cambiar. ¿Ejecutaste migration_3.sql?": "Couldn’t change it. Did you run migration_3.sql?",
  "Compartido: solo pueden leerlo, nadie puede editarlo.": "Shared: they can only read it; nobody can edit it.",
  "Este libro volvió a ser privado.": "This book is private again.",
  "Enlace copiado.": "Link copied.",
  "Sin guardar…": "Unsaved…",
  "Guardado": "Saved",
  "Conflicto: esta página cambió en otro dispositivo. Recarga para ver la última versión.": "Conflict: this page changed on another device. Reload to see the latest version.",
  "Error al guardar. Tu texto está a salvo en este dispositivo.": "Couldn’t save. Your text is safe on this device.",
  "fin del día": "end of day",
  "Libro cerrado · solo lectura. Toca para abrir.": "Closed book · read-only. Tap to open.",
  "Toca para abrir": "Tap to open",
  "‹ anterior": "‹ previous",
  "siguiente ›": "next ›",
  "‹ biblioteca": "‹ library",
  "índice": "index",
  "+ nueva página": "+ new page",
  "ajustes del libro": "book settings",
  "libro cerrado": "closed book",
  "No se pudo guardar.": "Couldn’t save.",
  "Índice": "Index",
  "Aún no hay títulos. Añádelos desde «editar» en cada página.": "There are no titles yet. Add them with “edit” on each page.",
  "Palabra, frase o título…": "Word, phrase or title…",
  "Buscar en este libro": "Search this book",
  "Buscando…": "Searching…",
  "No se pudo buscar.": "Couldn’t search.",
  "Sin resultados.": "No results.",
  "Buscar": "Search",
  "Cualquier nombre o seudónimo": "Any name or pen name",
  "Portada": "Cover",
  "Tinta": "Ink",
  "Otro color de portada": "Another cover color",
  "Otro color de tinta": "Another ink color",
  "Guardar": "Save",
  "Cancelar": "Cancel",
  "Eliminar libro": "Delete book",
  "Elige un año entre 1900 y 2200 (puede ser futuro).": "Choose a year between 1900 and 2200 (it can be in the future).",
  "Última confirmación: se borrará todo el contenido de este libro.": "Final confirmation: all the content of this book will be deleted.",
  "No se pudo eliminar.": "Couldn’t delete.",
  "Nuevo libro": "New book",
  "Ajustes del libro": "Book settings",
  "Título": "Title",
  "Autor": "Author",
  "Año (pasado, actual o futuro)": "Year (past, current or future)",
  "Color de portada": "Cover color",
  "Papel": "Paper",
  "Letra": "Font",
  "Color de tinta": "Ink color",
  "Quitar fotografía": "Remove photo",
  "Listo": "Done",
  "Finalizar el día": "Finish the day",
  "Página nueva": "New page",
  "Borrar página": "Delete page",
  "Título (opcional)": "Title (optional)",
  "Subtítulo (opcional)": "Subtitle (optional)",
  "Escribe tu pensamiento…": "Write your thought…",
  "La página está llena: el resto del texto pasará a una página nueva.": "The page is full: the rest of the text will go to a new page.",
  "Página llena. Para seguir escribiendo, pasa a la página siguiente.": "Page full. To keep writing, move on to the next page.",
  "Seguir en la página siguiente": "Continue on the next page",
  "Conflicto: esta página cambió en otro dispositivo. Tu texto sigue guardado aquí; reabre el libro para ver la versión más reciente.": "Conflict: this page changed on another device. Your text is still saved here; reopen the book to see the latest version.",
  "Error al guardar. Tu texto está a salvo en este dispositivo; se reintentará solo.": "Couldn’t save. Your text is safe on this device; it will retry on its own.",
  "No se pudo guardar. Tu texto queda en este dispositivo. ¿Salir de todos modos?": "Couldn’t save. Your text stays on this device. Leave anyway?",
  "No se pudo crear la página nueva. Inténtalo de nuevo.": "Couldn’t create the new page. Try again.",
  "Máximo 6 fotografías por página.": "Maximum 6 photos per page.",
  "Subiendo fotografía…": "Uploading photo…",
  "No se pudo subir la fotografía.": "Couldn’t upload the photo.",
  "¿Quitar esta fotografía de la página?": "Remove this photo from the page?",
  "No se pudo crear la página.": "Couldn’t create the page.",
  "¿Borrar esta página? No se puede deshacer.": "Delete this page? This can’t be undone.",
  "No se pudo borrar.": "Couldn’t delete.",
  "Al frente": "In front",
  "Detrás del texto": "Behind the text",
  "Delante del texto": "In front of the text",
  "A otra página": "To another page",
  "Aplicar fondo": "Apply background",
  "Quitar fondo": "Remove background",
  "Usar el del libro": "Use the book’s",
  "Tamaño": "Size",
  "Giro": "Rotation",
  "No se pudo mover la fotografía.": "Couldn’t move the photo.",
  "Fotografía movida a una página nueva de este día.": "Photo moved to a new page of this day.",
  "Fotografías de la página": "Page photos",
  "Añadir fotografía · toca una foto para elegirla; un dedo la mueve, dos cambian tamaño y giro": "Add photo · tap a photo to select it; one finger moves it, two change size and rotation",
  "No se pudo guardar el fondo del libro.": "Couldn’t save the book background.",
  "Subiendo fondo…": "Uploading background…",
  "Fondo listo: elige dónde y pulsa «Aplicar fondo».": "Background ready: choose where and tap “Apply background”.",
  "No se pudo subir el fondo.": "Couldn’t upload the background.",
  "Esta página": "This page",
  "Todo el libro": "The whole book",
  "Igual que el libro": "Same as the book",
  "Fondo aplicado.": "Background applied.",
  "Fondo quitado.": "Background removed.",
  "Fondo y papel": "Background and paper",
  "Imagen de fondo": "Background image",
  "Opacidad": "Opacity",
  "Velo de contraste": "Contrast veil",
  "Posición horizontal": "Horizontal position",
  "Posición vertical": "Vertical position",
  "Aplicar a": "Apply to",
  "Papel de esta página": "Paper for this page",
  "Mostrar la fecha en esta página": "Show the date on this page",
  "Editar página": "Edit page",
  "Nueva página": "New page",
  "Fecha": "Date",
  "Recuperado de este dispositivo. Guardando…": "Recovered from this device. Saving…",
  "No se pudo leer esa imagen.": "Couldn’t read that image.",
  "Falta conectar Supabase: abre este archivo y pega tu URL y tu clave en la línea CFG, al principio del script.": "Supabase isn’t connected: open this file and paste your URL and key into the CFG line at the top of the script.",
  "El enlace caducó o ya se usó. Pide uno nuevo.": "The link expired or was already used. Request a new one.",
  "No se pudo validar el enlace. Inténtalo de nuevo.": "Couldn’t validate the link. Try again.",
  "más ⋯": "more ⋯",
  "apariencia": "appearance",
  "Apariencia": "Appearance",
  "Del libro": "As the book",
  "Claro": "Light",
  "Noche": "Night",
  "Tamaño de letra": "Letter size",
  "Margen": "Margin",
  "Volver al original": "Back to original",
  "Estos cambios solo afectan a cómo ves tus libros en este dispositivo; el texto guardado no se modifica.": "These changes only affect how you see your books on this device; your saved text is not modified.",
  "Aún no tienes libros. Crea el primero con «+ nuevo libro».": "You have no books yet. Create the first one with “+ new book”."
};
  var PAT = [

  [/^No se pudo completar(.*)$/, function (m) { return "Couldn’t complete" + m[1]; }],
  [/^Reenviar en (\d+) s$/, function (m) { return "Resend in " + m[1] + " s"; }],
  [/^No se pudo leer tu perfil \((.*)\)\.?$/, function (m) { return "Couldn’t read your profile (" + m[1] + ")."; }],
  [/^No se pudo crear tu perfil \((.*)\)\.?$/, function (m) { return "Couldn’t create your profile (" + m[1] + ")."; }],
  [/^No se pudieron cargar los libros \((.*)\)\. ¿Ejecutaste migration\.sql en Supabase\?$/, function (m) { return "Couldn’t load the books (" + m[1] + "). Did you run migration.sql in Supabase?"; }],
  [/^No se pudieron cargar las páginas \((.*)\)\.?$/, function (m) { return "Couldn’t load the pages (" + m[1] + ")."; }],
  [/^Abrir «(.*?)»( \(cerrado\))?$/, function (m) { return "Open “" + m[1] + "”" + (m[2] ? " (closed)" : ""); }],
  [/^¿Cerrar «(.*)»\? Conservará todas sus páginas y fotografías, pero no podrás modificarlo hasta reabrirlo\.$/, function (m) { return "Close “" + m[1] + "”? It will keep all its pages and photos, but you won’t be able to change it until you reopen it."; }],
  [/^Compartir «(.*)»$/, function (m) { return "Share “" + m[1] + "”"; }],
  [/^Listo: se añadieron (\d+) libros? con (\d+) páginas?\.(?: Se omitieron (\d+) con datos no válidos\.)?$/, function (m) { return "Done: added " + m[1] + (m[1] === "1" ? " book" : " books") + " with " + m[2] + (m[2] === "1" ? " page" : " pages") + "." + (m[3] ? " Skipped " + m[3] + " with invalid data." : ""); }],
  [/^Creando «(.*)»…$/, function (m) { return "Creating “" + m[1] + "”…"; }],
  [/^Importando «(.*)»… (\d+) de (\d+) páginas$/, function (m) { return "Importing “" + m[1] + "”… " + m[2] + " of " + m[3] + " pages"; }],
  [/^No se pudo crear el libro «(.*)»\.$/, function (m) { return "Couldn’t create the book “" + m[1] + "”."; }],
  [/^«(.*)» se importó solo en parte\. Revisa tu conexión e inténtalo de nuevo \(se creará como un libro aparte\)\.$/, function (m) { return "“" + m[1] + "” was only partly imported. Check your connection and try again (it will be created as a separate book)."; }],
  [/^Paso (\d+) de (\d+)$/, function (m) { return "Step " + m[1] + " of " + m[2]; }],
  [/^Casi llena · quedan (\d+) renglón(es)?$/, function (m) { return "Almost full · " + m[1] + (m[1] === "1" ? " line" : " lines") + " left"; }],
  [/^(\d+) renglones libres$/, function (m) { return m[1] + " lines left"; }],
  [/^(\d+) resultados?$/, function (m) { return m[1] + (m[1] === "1" ? " result" : " results"); }],
  [/^El (.*) ya está finalizado\. ¿Quieres reabrirlo\?$/, function (m) { return m[1] + " is already finished. Do you want to reopen it?"; }],
  [/^¿Finalizar (.*)\? La siguiente página que crees será de otra fecha\. Podrás seguir consultando y editando este día\.$/, function (m) { return "Finish " + m[1] + "? The next page you create will have another date. You can keep reading and editing this day."; }],
  [/^¿Eliminar «(.*)» con todas sus páginas\? No se puede deshacer\.$/, function (m) { return "Delete “" + m[1] + "” with all its pages? This can’t be undone."; }],
  [/^¿Quitar el fondo de esta página\?$/, function () { return "Remove the background from this page?"; }],
  [/^¿Quitar el fondo de todo el libro\?$/, function () { return "Remove the background from the whole book?"; }],
  [/^continuar: «(.*)»$/, function (m) { return "continue: “" + m[1] + "”"; }],
  [/^(.*) · (\d+) libros?$/, function (m) { return m[1] + " · " + m[2] + (m[2] === "1" ? " book" : " books"); }],
];
  // Traduce un texto si el idioma es inglés (conserva los espacios de los extremos).
  function tr(s) {
    if (LANG !== "en" || typeof s !== "string") return s;
    var k = s.trim(),
      v = k ? EN[k] : undefined;
    if (v === undefined && k)
      for (var n = 0; n < PAT.length; n++) {
        var m = k.match(PAT[n][0]);
        if (m) {
          v = PAT[n][1](m);
          break;
        }
      }
    return v === undefined ? s : s.replace(k, function () { return v; });
  }
  // Los avisos del navegador también se traducen.
  var alert = function (m) {
    snd("err");
    window.alert(tr(String(m)));
  };
  var confirm = function (m) {
    return window.confirm(tr(String(m)));
  };
  // Zonas con texto del usuario (páginas, portadas, títulos, índice): no se traducen.
  var NOTR = ".tx,.idx,.bt,.ba,.by,.ct,.ca,.cy,textarea,script,style",
    ATTRS = ["placeholder", "title", "aria-label"],
    OPTS = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS },
    orig = new WeakMap(),
    oattr = new WeakMap();
  // Traduce (o devuelve al español) un nodo de texto, recordando el texto original.
  function trText(n) {
    var p = n.parentElement;
    if (!p || p.closest(NOTR)) return;
    var o = orig.get(n);
    if (o === undefined || (n.data !== o && n.data !== tr(o))) {
      o = n.data;
      orig.set(n, o);
    }
    var v = tr(o);
    if (n.data !== v) n.data = v;
  }
  // Lo mismo para placeholder, title y aria-label (menos el aria-label de los cuadros de escritura).
  function trAttrs(e) {
    ATTRS.forEach(function (a) {
      var v = e.getAttribute(a);
      if (v == null || (a === "aria-label" && e.tagName === "TEXTAREA")) return;
      var st = oattr.get(e);
      if (!st) oattr.set(e, (st = {}));
      var o = st[a];
      if (o === undefined || (v !== o && v !== tr(o))) o = st[a] = v;
      var nv = tr(o);
      if (nv !== v) e.setAttribute(a, nv);
    });
  }
  // Recorre un nodo y todo lo que contiene.
  function walk(n) {
    if (n.nodeType === 3) return trText(n);
    if (n.nodeType !== 1) return;
    trAttrs(n);
    var w = document.createTreeWalker(n, 5), x;
    while ((x = w.nextNode())) x.nodeType === 3 ? trText(x) : trAttrs(x);
  }
  var obs = new MutationObserver(function (recs) {
    recs.forEach(function (r) {
      if (r.type === "characterData") trText(r.target);
      else if (r.type === "attributes") trAttrs(r.target);
      else r.addedNodes.forEach(walk);
    });
  });
  // Botón «ES · EN» fijo arriba a la derecha (fuera de #root, para que no se borre al cambiar de pantalla).
  var lg = el("button", "lang");
  lg.type = "button";
  function paintLang() {
    lg.replaceChildren(
      el("span", LANG === "es" ? "on" : null, "ES"),
      document.createTextNode(" · "),
      el("span", LANG === "en" ? "on" : null, "EN"),
    );
    lg.setAttribute("aria-label", LANG === "es" ? "Cambiar idioma" : "Change language");
    document.documentElement.lang = LANG;
  }
  // Cambia de idioma, lo guarda en el dispositivo y vuelve a dibujar la pantalla actual (fechas incluidas).
  function setLang(l) {
    LANG = l;
    sd("pd_lang", l);
    if (l === "en") obs.observe(root, OPTS);
    else obs.disconnect();
    walk(root);
    paintLang();
    if (FW && FW.isConnected) remount();
    else if (document.querySelector(".lib")) library();
  }
  lg.onclick = function () {
    snd("tap");
    setLang(LANG === "es" ? "en" : "es");
  };
  paintLang();
  document.body.appendChild(lg);
  if (LANG === "en") obs.observe(root, OPTS);

  // Tipografías disponibles y su tamaño de letra en px.
  var FONTS = {
    Caveat: 26,
    "Shadows Into Light": 23,
    "Patrick Hand": 22,
    Newsreader: 21,
  };
  // Nombre que se muestra en los ajustes para cada tipografía.
  var FNAMES = {
    Caveat: "Manuscrita",
    "Shadows Into Light": "Bolígrafo",
    "Patrick Hand": "Redondita",
    Newsreader: "Imprenta",
  };
  // Tipos de papel y su nombre visible.
  var PAPERS = {
    lined: "Rayado",
    grid: "Cuadriculado",
    dots: "Punteado",
    plain: "Liso",
    sepia: "Hueso",
    gris: "Gris",
  };
  // Colores de portada y de tinta que se pueden elegir.
  var COVERS = ["#0b0b0b", "#14213d", "#1b3a2d", "#4a1c24", "#3a3a3c"],
    INKS = ["#243044", "#111111", "#1f4d3a", "#6b2230"];
  // Estado del lector:
  //  MQ     -> detecta pantallas estrechas (móvil)
  //  single -> true = se ve una sola página; false = libro abierto con dos
  //  i      -> índice de la página (o hoja) que se está viendo
  //  busy   -> true mientras dura la animación de pasar página
  //  el resto -> referencias a elementos de la pantalla del lector
  var MQ = matchMedia("(max-width:760px)"),
    single = MQ.matches,
    i = 0,
    busy = false,
    stage,
    cover,
    spread,
    L,
    R,
    hint,
    bar,
    prev,
    cnt,
    next;
  // Crea un elemento HTML: etiqueta, clase (opcional) y texto (opcional).
  function el(t, c, x) {
    var e = document.createElement(t);
    if (c) e.className = c;
    if (x != null) e.textContent = x;
    return e;
  }
  // Crea un botón (type=button) con clase, texto y la función que se ejecuta al pulsarlo.
  function btn(c, x, f) {
    var b = el("button", c, x);
    b.type = "button";
    if (f) b.onclick = f;
    return b;
  }
  // Comprueba que una dirección sea segura: solo se aceptan fotos guardadas en tu propio
  // almacenamiento de Supabase (así nadie puede enlazar imágenes de otros servidores).
  function ok(u) {
    return (
      typeof u === "string" &&
      u.indexOf(CFG.url + "/storage/v1/object/public/diary/") === 0
    );
  }
  // Convierte «AAAA-MM-DD» en un texto como «Martes, 15 de diciembre».
  function fmt(d) {
    var s = new Date(d + "T12:00:00").toLocaleDateString(LANG === "en" ? "en" : "es", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  // Fecha de hoy en formato «AAAA-MM-DD», con la hora local del dispositivo.
  function today() {
    var t = new Date();
    return (
      t.getFullYear() +
      "-" +
      String(t.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(t.getDate()).padStart(2, "0")
    );
  }
  // Dirección de la página sin parámetros ni #.
  function base() {
    return location.origin + location.pathname;
  }
  // Cuántas páginas avanza cada giro: 1 en móvil, 2 con el libro abierto.
  function step() {
    return single ? 1 : 2;
  }
  // Ajusta un índice al comienzo de su hoja: con el libro abierto, a la página izquierda (par).
  function align(k) {
    return single ? k : k & ~1;
  }
  // Índice de la última hoja del libro.
  function last() {
    return align(Math.max(0, S.E.length - 1));
  }

  /* medir dónde cae la línea base de la letra para que los renglones coincidan */
  function measure() {
    var p = el("div", "tx"),
      s = document.createElement("span");
    p.style.cssText =
      "position:absolute;visibility:hidden;left:0;top:0;width:200px";
    s.style.cssText = "display:inline-block;width:0;height:0";
    p.append("Hg", s);
    root.appendChild(p);
    var bl = Math.round(
      s.getBoundingClientRect().bottom - p.getBoundingClientRect().top,
    );
    p.remove();
    root.style.setProperty("--bl", bl + "px");
  }
  // Aplica al libro su tipografía, tamaño de letra, tinta y color de portada
  // como variables CSS, y vuelve a medir cuando la fuente termina de cargar.
  function theme(p) {
    var f = FONTS[p.font] ? p.font : "Caveat";
    root.style.setProperty(
      "--hf",
      f === "Newsreader"
        ? '"Newsreader",Georgia,serif'
        : '"' + f + '","Segoe Script",cursive',
    );
    applyLook(f);
    root.style.setProperty("--pen", p.ink);
    root.style.setProperty("--cv", p.cover);
    measure();
    if (document.fonts && document.fonts.load)
      document.fonts.load(FONTS[f] + 'px "' + f + '"').then(function () {
        measure();
      });
    if (document.fonts && document.fonts.ready)
      document.fonts.ready.then(measure);
    setTimeout(measure, 700);
  }

  // Pantalla sencilla con un mensaje y, si se pide, un enlace «Ir al inicio».
  function msgScreen(t, withLink) {
    root.replaceChildren();
    var p = el("p", "hint", t);
    root.appendChild(p);
    if (withLink) {
      var a = el("a", null, "Ir al inicio");
      a.href = base();
      var q = el("p", "hint");
      q.appendChild(a);
      root.appendChild(q);
    }
  }

  /* ---------- acceso ---------- */
  // true si el usuario llegó desde el enlace de «recuperar contraseña» del correo.
  var recovering = /type=recovery/.test(location.hash);
  // Traduce los errores de Supabase (acceso, registro, correo) a mensajes claros en español.
  function authErr(er) {
    var m = ((er && er.message) || "").toLowerCase(),
      c = (er && er.code) || "";
    if (c === "invalid_credentials" || m.indexOf("invalid login") > -1)
      return "Correo o contraseña incorrectos. Si aún no tienes cuenta, toca “Crear cuenta”.";
    if (c === "email_not_confirmed" || m.indexOf("not confirmed") > -1)
      return "Falta confirmar tu correo.";
    if (c === "user_already_exists" || m.indexOf("already registered") > -1)
      return "Ese correo ya tiene cuenta. Toca “Entrar”.";
    if (c === "weak_password" || m.indexOf("password should") > -1)
      return "La contraseña es muy débil. Prueba con una más larga.";
    if (
      c === "email_address_not_authorized" ||
      m.indexOf("not authorized") > -1
    )
      return "Supabase solo envía correos a miembros de tu proyecto hasta que configures un servidor de correo propio (SMTP), o puedes desactivar “Confirm email”.";
    if (
      c === "over_email_send_rate_limit" ||
      c === "over_request_rate_limit" ||
      m.indexOf("rate limit") > -1
    )
      return "Se enviaron demasiados correos. Espera un rato e inténtalo de nuevo.";
    if (
      c === "email_address_invalid" ||
      (m.indexOf("invalid") > -1 && m.indexOf("email") > -1)
    )
      return "Ese correo no parece válido.";
    if (c === "signup_disabled" || m.indexOf("signups not allowed") > -1)
      return "El registro está desactivado en tu proyecto de Supabase.";
    if (m.indexOf("fetch") > -1 || m.indexOf("network") > -1)
      return "No hay conexión con el servidor.";
    return (
      "No se pudo completar" +
      (er && er.message ? " (" + er.message + ")" : "") +
      "."
    );
  }
  // Crea un campo de texto: tipo, texto de ayuda (placeholder) y tipo de autocompletado.
  function field(type, ph, ac) {
    var x = el("input");
    x.type = type;
    x.placeholder = ph;
    x.autocomplete = ac;
    return x;
  }
  // Campo de contraseña con un botón «mostrar / ocultar». Devuelve el contenedor (w) y el campo (x).
  function pwField(ph, ac) {
    var w = el("div", "pwrap"),
      x = field("password", ph, ac),
      b = btn("eye", "mostrar", function () {
        var h = x.type === "password";
        x.type = h ? "text" : "password";
        b.textContent = h ? "ocultar" : "mostrar";
      });
    w.append(x, b);
    return { w: w, x: x };
  }
  // Envía un correo de Supabase según el tipo:
  //  signup -> reenvía la confirmación de cuenta
  //  reset  -> enlace para restablecer la contraseña
  //  otro   -> enlace mágico para entrar sin contraseña
  function sendMail(e, kind) {
    if (kind === "signup")
      return sb.auth.resend({
        type: "signup",
        email: e,
        options: { emailRedirectTo: base() },
      });
    if (kind === "reset")
      return sb.auth.resetPasswordForEmail(e, { redirectTo: base() });
    return sb.auth.signInWithOtp({
      email: e,
      options: { emailRedirectTo: base() },
    });
  }
  // Pantalla de acceso: pestañas «Entrar» / «Crear cuenta», correo, contraseña,
  // enlace por correo y recuperación. startReg abre en modo registro; notice es un aviso opcional.
  function renderAuth(startReg, notice) {
    root.replaceChildren();
    var reg = !!startReg,
      c = el("div", "auth"),
      seg = el("div", "segs"),
      bi = btn(null, "Entrar"),
      bc = btn(null, "Crear cuenta"),
      em = field("email", "Correo electrónico", "email"),
      pf = pwField("Contraseña (mínimo 8 caracteres)", "current-password"),
      go = btn("go"),
      fg = btn("lnk", "¿Olvidaste tu contraseña?"),
      lk = btn("lnk", "Entrar con un enlace al correo"),
      ms = el("p", "msg"),
      more = el("div", "more");
    em.inputMode = "email";
    em.autocapitalize = "off";
    seg.append(bi, bc);
    more.append(fg, lk);
    c.append(
      el("h1", null, "Pensamientos"),
      el("p", "sub", "Tu propio cuaderno, en cualquier dispositivo."),
      seg,
      em,
      pf.w,
      go,
    );
    if (CFG.google)
      c.appendChild(
        btn("alt", "Continuar con Google", function () {
          sb.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: base() },
          });
        }),
      );
    c.append(more, ms);
    root.appendChild(c);
    // Actualiza textos y estados de la pantalla según si se está entrando o registrando.
    function draw() {
      bi.setAttribute("aria-pressed", !reg);
      bc.setAttribute("aria-pressed", reg);
      go.textContent = reg ? "Crear mi cuenta" : "Entrar";
      fg.hidden = reg;
      pf.x.autocomplete = reg ? "new-password" : "current-password";
      ms.textContent = "";
    }
    bi.onclick = function () {
      reg = false;
      draw();
    };
    bc.onclick = function () {
      reg = true;
      draw();
    };
    // Lee y valida el correo escrito; devuelve null (y avisa) si no tiene forma de correo.
    function mail() {
      var e = em.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(e)) {
        ms.textContent = "Escribe un correo válido.";
        em.focus();
        return null;
      }
      return e;
    }
    // Botón principal: crea la cuenta o inicia sesión con correo y contraseña.
    go.onclick = async function () {
      var e = mail();
      if (!e) return;
      var p = pf.x.value;
      if (p.length < 8) {
        ms.textContent = "La contraseña necesita al menos 8 caracteres.";
        pf.x.focus();
        return;
      }
      go.disabled = true;
      ms.textContent = "Un momento…";
      try {
        if (reg) {
          var r = await sb.auth.signUp({
            email: e,
            password: p,
            options: { emailRedirectTo: base() },
          });
          if (r.error) ms.textContent = authErr(r.error);
          else if (r.data.session) ms.textContent = "¡Listo! Entrando…";
          else if (
            r.data.user &&
            r.data.user.identities &&
            r.data.user.identities.length === 0
          )
            ms.textContent = "Ese correo ya tiene cuenta. Toca “Entrar”.";
          else renderSent(e, "signup");
        } else {
          var r2 = await sb.auth.signInWithPassword({ email: e, password: p });
          if (r2.error) {
            if (
              r2.error.code === "email_not_confirmed" ||
              /not confirmed/i.test(r2.error.message || "")
            )
              renderSent(e, "signup", true);
            else ms.textContent = authErr(r2.error);
          } else ms.textContent = "¡Listo! Entrando…";
        }
      } catch (x) {
        ms.textContent = authErr(x);
      }
      go.disabled = false;
    };
    // «Entrar con un enlace al correo»: envía un enlace mágico.
    lk.onclick = async function () {
      var e = mail();
      if (!e) return;
      lk.disabled = true;
      ms.textContent = "Enviando…";
      var r = await sendMail(e, "link");
      lk.disabled = false;
      if (r.error) ms.textContent = authErr(r.error);
      else renderSent(e, "link");
    };
    // «¿Olvidaste tu contraseña?»: abre la pantalla de recuperación (conserva el correo escrito).
    fg.onclick = function () {
      renderForgot(em.value.trim());
    };
    draw();
    if (notice) ms.textContent = notice;
  }
  // Pantalla para recuperar la contraseña: solo pide el correo (si ya lo habías escrito, lo conserva).
  function renderForgot(prefill) {
    root.replaceChildren();
    var c = el("div", "auth"),
      em = field("email", "Correo electrónico", "email"),
      go = btn("go", "Enviar enlace"),
      back = btn("lnk", "Volver a entrar"),
      ms = el("p", "msg");
    em.inputMode = "email";
    em.autocapitalize = "off";
    em.value = prefill || "";
    c.append(
      el("h1", null, "Recuperar contraseña"),
      el(
        "p",
        "sub",
        "Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.",
      ),
      em,
      go,
      back,
      ms,
    );
    root.appendChild(c);
    back.onclick = function () {
      renderAuth(false);
    };
    em.onkeydown = function (ev) {
      if (ev.key === "Enter") go.click();
    };
    go.onclick = async function () {
      var e = em.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(e)) {
        ms.textContent = "Escribe un correo válido.";
        em.focus();
        return;
      }
      go.disabled = true;
      ms.textContent = "Enviando…";
      var r = await sendMail(e, "reset");
      go.disabled = false;
      if (r.error) ms.textContent = authErr(r.error);
      else renderSent(e, "reset");
    };
    em.focus();
  }
  // Pantalla que confirma que se envió un correo (confirmación, enlace o recuperación).
  function renderSent(e, kind, unconfirmed) {
    root.replaceChildren();
    var c = el("div", "auth"),
      ti = kind === "signup" ? "Confirma tu correo" : "Revisa tu correo",
      tx =
        kind === "reset"
          ? "Te enviamos un enlace para elegir una contraseña nueva."
          : kind === "link"
            ? "Te enviamos un enlace para entrar."
            : unconfirmed
              ? "Tu cuenta existe, pero falta confirmar el correo."
              : "Te enviamos un mensaje para confirmar tu cuenta.",
      ms = el("p", "msg"),
      again = btn("alt", "Reenviar correo"),
      back = btn("lnk", "Usar otro correo", function () {
        renderAuth(kind === "signup");
      });
    c.append(
      el("h1", null, ti),
      el("p", "sub", tx),
      el("p", "note", e),
      el(
        "p",
        "note",
        "Ábrelo desde este dispositivo. Si no aparece, mira en la carpeta de spam.",
      ),
      again,
      back,
      ms,
    );
    root.appendChild(c);
    // Cuenta atrás para poder reenviar el correo (45 s la primera vez, 60 s después).
    var n = unconfirmed ? 0 : 45;
    // Cada segundo actualiza el botón «Reenviar» hasta que se pueda volver a usar.
    function tick() {
      again.disabled = n > 0;
      again.textContent = n > 0 ? "Reenviar en " + n + " s" : "Reenviar correo";
      if (n > 0) {
        n--;
        setTimeout(tick, 1000);
      }
    }
    again.onclick = async function () {
      ms.textContent = "Enviando…";
      var r = await sendMail(e, kind);
      if (r.error) {
        ms.textContent = authErr(r.error);
        return;
      }
      ms.textContent = "Enviado de nuevo.";
      n = 60;
      tick();
    };
    tick();
  }
  // Pantalla para elegir una contraseña nueva (se llega desde el enlace del correo).
  function renderRecovery() {
    root.replaceChildren();
    var c = el("div", "auth"),
      pf = pwField("Nueva contraseña (mínimo 8)", "new-password"),
      go = btn("go", "Guardar contraseña"),
      ms = el("p", "msg");
    c.append(
      el("h1", null, "Nueva contraseña"),
      el("p", "sub", "Elige una contraseña nueva para tu cuenta."),
      pf.w,
      go,
      ms,
    );
    root.appendChild(c);
    go.onclick = async function () {
      var p = pf.x.value;
      if (p.length < 8) {
        ms.textContent = "Usa al menos 8 caracteres.";
        return;
      }
      go.disabled = true;
      ms.textContent = "Guardando…";
      var r = await sb.auth.updateUser({ password: p });
      if (r.error) {
        ms.textContent = authErr(r.error);
        go.disabled = false;
        return;
      }
      // Por seguridad se cierran todas las sesiones y se pide entrar con la contraseña nueva.
      try {
        await sb.auth.signOut({ scope: "global" });
      } catch (x) {}
      S.user = null;
      recovering = false;
      history.replaceState(null, "", base());
      renderAuth(false, "Contraseña cambiada. Entra con tu contraseña nueva.");
    };
  }

  /* ---------- utilidades ---------- */
  // Utilidades generales. YEAR: año actual. COV e INK2: paletas de portada y tinta
  // (más amplias que COVERS e INKS). AC: contexto de audio para los sonidos.
  var YEAR = new Date().getFullYear(),
    COV = [
      "#0b0b0b",
      "#14213d",
      "#1b3a2d",
      "#4a1c24",
      "#3a3a3c",
      "#5a4632",
      "#6b5b73",
      "#2f4b6b",
      "#d8d2c4",
    ],
    INK2 = ["#243044", "#111111", "#1f4d3a", "#6b2230", "#4a3b2a"],
    AC;
  // Espera «ms» milisegundos (se usa con await).
  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  // Convierte un objeto Date en «AAAA-MM-DD».
  function dstr(t) {
    return (
      t.getFullYear() +
      "-" +
      String(t.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(t.getDate()).padStart(2, "0")
    );
  }
  // Devuelve el color v si es un hexadecimal válido (#rrggbb); si no, el color d por defecto.
  function hx(v, d) {
    return /^#[0-9a-f]{6}$/i.test(v || "") ? v : d;
  }
  // Elige texto claro u oscuro según lo claro que sea el color de fondo h (para que se lea).
  function tc(h) {
    var n = parseInt(h.slice(1), 16),
      l = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
    return l > 150 ? "#1d1b18" : "#d9d6cf";
  }
  // Lee un valor guardado en el dispositivo (localStorage); null si no existe o falla.
  function ld(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch (e) {
      return null;
    }
  }
  // Guarda un valor en el dispositivo (localStorage); si v es null, lo borra.
  function sd(k, v) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  }
  // true si los sonidos están activados (por defecto sí).
  function soundOn() {
    try {
      return localStorage.getItem("pd_snd") !== "0";
    } catch (e) {
      return true;
    }
  }
  // ---------- Sonidos ----------
  // Todos se sintetizan al momento con Web Audio (no hay archivos de audio): ruido filtrado,
  // envolventes y pequeños «crujidos» aleatorios, así que cada hoja suena un poco distinta.
  // Se pueden desactivar con «sonido: sí / no» en la biblioteca.
  var MASTER = null,
    NOISE = {},
    lastSnd = {},
    VOL = 1; // volumen del sonido que se está generando (ver LEVEL)
  // Ajuste de volumen de cada sonido, para que todos suenen a un nivel parecido y cómodo.
  var LEVEL = { page: 9, pageback: 9, open: 10, close: 14, new: 11, photo: 30, crumple: 4, ok: 3, err: 2.5, tap: 25 };
  // Prepara el audio (una sola vez) y lo reactiva si el navegador lo dejó en pausa.
  function audio() {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      var comp = AC.createDynamicsCompressor(); // evita que se sature si suenan varios a la vez
      comp.threshold.value = -18;
      comp.ratio.value = 4;
      MASTER = AC.createGain();
      MASTER.gain.value = 0.9;
      MASTER.connect(comp);
      comp.connect(AC.destination);
    }
    if (AC.state === "suspended" && AC.resume) {
      var p = AC.resume();
      if (p && p.catch) p.catch(function () {});
    }
    return AC;
  }
  // Ruido de 2 s: «white» (agudo, como aire), «pink» (más suave, como roce de papel)
  // o «brown» (muy grave, para golpes sordos).
  function noiseBuf(kind) {
    if (NOISE[kind]) return NOISE[kind];
    var n = (AC.sampleRate * 2) | 0,
      b = AC.createBuffer(1, n, AC.sampleRate),
      a = b.getChannelData(0),
      last = 0,
      b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0,
      w;
    for (var j = 0; j < n; j++) {
      w = Math.random() * 2 - 1;
      if (kind === "brown") {
        last = (last + 0.02 * w) / 1.02;
        a[j] = last * 3.5;
      } else if (kind === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        a[j] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else a[j] = w;
    }
    return (NOISE[kind] = b);
  }
  // Ráfaga de ruido filtrado con envolvente.
  //  kind: tipo de ruido · type: filtro · f0 → f1: frecuencia inicial y final · q: resonancia
  //  t: inicio (s) · d: duración (s) · v: volumen · a: ataque (s) · pan: -1 (izq.) a 1 (der.)
  function burst(o) {
    var t0 = AC.currentTime + (o.t || 0),
      d = o.d,
      src = AC.createBufferSource(),
      f = AC.createBiquadFilter(),
      g = AC.createGain(),
      at = Math.min(o.a || 0.01, d * 0.5);
    src.buffer = noiseBuf(o.kind || "white");
    f.type = o.type || "bandpass";
    f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.v * VOL, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    src.connect(f);
    f.connect(g);
    if (o.pan && AC.createStereoPanner) {
      var p = AC.createStereoPanner();
      p.pan.value = o.pan;
      g.connect(p);
      p.connect(MASTER);
    } else g.connect(MASTER);
    src.start(t0, Math.random() * 1.2); // empieza en un punto distinto del ruido cada vez
    src.stop(t0 + d + 0.02);
  }
  // Nota suave (para avisos): f frecuencia (f1 = final), t inicio, d duración, v volumen.
  function tone(o) {
    var t0 = AC.currentTime + (o.t || 0),
      os = AC.createOscillator(),
      g = AC.createGain();
    os.type = o.type || "sine";
    os.frequency.setValueAtTime(o.f, t0);
    if (o.f1) os.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.v * VOL, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d);
    os.connect(g);
    g.connect(MASTER);
    os.start(t0);
    os.stop(t0 + o.d + 0.02);
  }
  // Pequeños crujidos del papel: n chasquidos muy cortos repartidos entre t y t+d.
  function crackle(t, d, n, v, lo, hi) {
    for (var k = 0; k < n; k++)
      burst({
        kind: "white",
        type: "bandpass",
        f0: lo + Math.random() * (hi - lo),
        q: 1.2,
        t: t + Math.random() * d,
        d: 0.004 + Math.random() * 0.012,
        v: v * 0.7 * (0.4 + Math.random() * 0.6), // crujidos discretos: que den textura sin molestar
        a: 0.001,
      });
  }
  var SOUNDS = {
    // Pasar una hoja: roce con barrido de frecuencia, crujidos y el apoyo final sobre la otra página.
    // dir = 1 (hacia delante, de grave a agudo) o -1 (hacia atrás, de agudo a grave).
    page: function (dir) {
      var r = 0.85 + Math.random() * 0.3,
        d = 0.3 * r,
        up = dir >= 0,
        pan = (up ? 1 : -1) * 0.15;
      burst({ kind: "pink", type: "bandpass", f0: up ? 1300 : 4200, f1: up ? 4200 : 1300, q: 0.7, d: d, v: 0.11, a: 0.05 * r, pan: pan });
      burst({ kind: "white", type: "highpass", f0: 5200, q: 0.5, d: d * 0.8, v: 0.025, a: 0.04, pan: pan });
      crackle(0.02, d * 0.7, 7 + ((Math.random() * 5) | 0), 0.05, 2500, 7500);
      burst({ kind: "brown", type: "lowpass", f0: 200, q: 0.7, t: d * 0.78, d: 0.09, v: 0.1, a: 0.004, pan: pan });
      burst({ kind: "white", type: "bandpass", f0: 1100, q: 1.5, t: d * 0.8, d: 0.03, v: 0.03, a: 0.002, pan: pan });
    },
    // Abrir el libro: golpe sordo de la tapa, crujido del lomo y hojas que se abren.
    open: function () {
      burst({ kind: "brown", type: "lowpass", f0: 160, q: 0.7, d: 0.2, v: 0.16, a: 0.006 });
      burst({ kind: "brown", type: "bandpass", f0: 200, f1: 330, q: 3, t: 0.02, d: 0.45, v: 0.04, a: 0.1 });
      burst({ kind: "pink", type: "bandpass", f0: 1000, f1: 3400, q: 0.7, t: 0.12, d: 0.4, v: 0.08, a: 0.1 });
      crackle(0.15, 0.35, 10, 0.045, 2000, 7000);
    },
    // Cerrar el libro: golpe grave y un soplo de aire.
    close: function () {
      burst({ kind: "brown", type: "lowpass", f0: 130, q: 0.8, d: 0.22, v: 0.22, a: 0.004 });
      burst({ kind: "white", type: "bandpass", f0: 650, q: 1.2, d: 0.05, v: 0.05, a: 0.002 });
      burst({ kind: "pink", type: "bandpass", f0: 2800, f1: 900, q: 0.7, d: 0.18, v: 0.05, a: 0.02 });
    },
    // Página o libro nuevo: una hoja limpia que se desliza y se apoya.
    new: function () {
      burst({ kind: "pink", type: "bandpass", f0: 2000, f1: 5200, q: 0.8, d: 0.17, v: 0.09, a: 0.03 });
      crackle(0.02, 0.12, 4, 0.04, 3000, 8000);
      burst({ kind: "brown", type: "lowpass", f0: 300, q: 0.7, t: 0.16, d: 0.06, v: 0.04, a: 0.003 });
    },
    // Fotografía colocada: palmadita suave y roce de papel fotográfico.
    photo: function () {
      burst({ kind: "brown", type: "lowpass", f0: 420, q: 0.7, d: 0.07, v: 0.1, a: 0.003 });
      burst({ kind: "pink", type: "bandpass", f0: 1800, f1: 2600, q: 0.8, t: 0.04, d: 0.12, v: 0.04, a: 0.02 });
    },
    // Borrar: papel que se arruga (muchos crujidos que se van espaciando).
    crumple: function () {
      var n = 26 + ((Math.random() * 10) | 0);
      for (var k = 0; k < n; k++)
        burst({
          kind: "white",
          type: "bandpass",
          f0: 2000 + Math.random() * 4500,
          q: 1.3,
          t: Math.pow(Math.random(), 1.6) * 0.5,
          d: 0.006 + Math.random() * 0.014,
          v: 0.04 + Math.random() * 0.06,
          a: 0.001,
        });
      burst({ kind: "pink", type: "lowpass", f0: 3200, q: 0.7, d: 0.5, v: 0.05, a: 0.05 });
    },
    // Hecho: dos notas suaves ascendentes (copia lista, importación, PDF, enlace copiado…).
    ok: function () {
      tone({ f: 659, d: 0.16, v: 0.05 });
      tone({ f: 880, t: 0.09, d: 0.22, v: 0.05 });
      tone({ f: 1760, t: 0.09, d: 0.14, v: 0.012, type: "triangle" });
    },
    // Error: dos golpecitos graves y descendentes.
    err: function () {
      tone({ f: 196, f1: 165, d: 0.12, v: 0.07, type: "triangle" });
      tone({ f: 165, f1: 140, t: 0.13, d: 0.16, v: 0.07, type: "triangle" });
      burst({ kind: "brown", type: "lowpass", f0: 200, q: 0.7, d: 0.1, v: 0.05, a: 0.004 });
    },
    // Toque en un botón del menú: un «tic» corto y discreto.
    tap: function () {
      burst({ kind: "white", type: "bandpass", f0: 1700, q: 1.4, d: 0.02, v: 0.05, a: 0.001 });
      tone({ f: 900, f1: 700, d: 0.03, v: 0.012 });
    },
  };
  // Reproduce un sonido por su nombre: page, pageback, open, close, new, photo, crumple, ok, err o tap.
  // Evita repetir el mismo sonido en menos de 70 ms.
  function snd(k) {
    if (!soundOn()) return;
    try {
      var now = Date.now();
      if (lastSnd[k] && now - lastSnd[k] < 70) return;
      lastSnd[k] = now;
      audio();
      VOL = LEVEL[k] || 8;
      if (k === "pageback") SOUNDS.page(-1);
      else (SOUNDS[k] || SOUNDS.open)(1);
    } catch (e) {}
  }
  // Descarga el objeto o como archivo .json con el nombre n.
  function dl(n, o) {
    var a = el("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(o, null, 2)], { type: "application/json" }),
    );
    a.download = n;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  // Envuelve un control n dentro de una etiqueta con el texto t.
  function lab(t, n) {
    var l = el("label", null, t);
    l.appendChild(n);
    return l;
  }
  // Guarda el libro b como libro actual y lo actualiza también en la lista de libros.
  function setBk(b) {
    S.bk = b;
    S.B = S.B.map(function (x) {
      return x.id === b.id ? b : x;
    });
  }
  // Fecha que se pone a una página nueva (hoy).
  function nextDate() {
    return today();
  }
  // Fecha de la página que se está viendo (o de hoy si no hay).
  function pageDay() {
    var e = S.E[Math.min(i + (single ? 0 : 1), S.E.length - 1)];
    return e ? e.d : today();
  }

  /* ---------- Pensamientos (página pública) ---------- */
  // Página pública de presentación («Pensamientos») para quien aún no ha entrado.
  function renderLanding() {
    root.replaceChildren();
    var w = el("main", "land"),
      u = el("ul"),
      c = el("div", "cta"),
      dm = el("div", "bkc demo");
    dm.style.background = "#14213d";
    dm.style.color = "#d9d6cf";
    dm.append(
      el("span", "bt", "Pensamientos"),
      el("span", "ba", "tú"),
      el("span", "by", String(YEAR)),
    );
    [
      "Varios libros, cada uno con su título, su autor, su año y su portada.",
      "Escribes por días, página a página, con el espacio justo de una hoja.",
      "Fotografías junto al texto, como recuerdos pegados en el papel.",
      "Cierras un libro cuando termina y lo conservas durante años.",
    ].forEach(function (s) {
      u.appendChild(el("li", null, s));
    });
    c.append(
      btn(null, "Crear cuenta", function () {
        renderAuth(true);
      }),
      btn("sec", "Entrar", function () {
        renderAuth(false);
      }),
    );
    w.append(
      dm,
      el("h1", null, "Pensamientos"),
      el(
        "p",
        "lead",
        "Un lugar tranquilo para escribir lo que piensas y guardar lo que no quieres olvidar.",
      ),
      u,
      c,
    );
    root.appendChild(w);
  }

  /* ---------- carga ---------- */
  // Decide qué mostrar según la dirección y la sesión:
  //  ?b=...  -> un libro compartido (se abre directamente)
  //  ?u=...  -> el diario público de otra persona
  //  sin datos y con sesión -> tu propio diario (se crea tu perfil la primera vez)
  //  sin sesión -> la página de presentación
  async function route() {
    msgScreen("Cargando…");
    var bid = new URLSearchParams(location.search).get("b");
    if (bid) {
      var bb = await sb.from("books").select("*").eq("id", bid).maybeSingle();
      if (bb.data && !(S.user && S.user.id === bb.data.user_id)) {
        S.B = [bb.data];
        S.p = null;
        S.mine = false;
        openBook(bb.data);
        return;
      }
      if (!bb.data && !S.user) {
        msgScreen("Este libro no existe o ya no está compartido.", true);
        return;
      }
    }
    // Busca el perfil del diario que toca mostrar (por «u» en la dirección o el del usuario).
    var slug = new URLSearchParams(location.search).get("u"),
      p = null,
      r;
    try {
      if (slug) {
        r = await sb
          .from("profiles")
          .select("*")
          .eq("slug", slug)
          .maybeSingle();
        p = r.data;
      } else if (S.user) {
        r = await sb
          .from("profiles")
          .select("*")
          .eq("id", S.user.id)
          .maybeSingle();
        if (r.error) {
          msgScreen("No se pudo leer tu perfil (" + r.error.message + ").");
          return;
        }
        p = r.data;
        if (!p) {
          var ins = await sb
            .from("profiles")
            .insert({
              id: S.user.id,
              slug: "u" + Math.random().toString(36).slice(2, 10),
            })
            .select("*")
            .single();
          if (ins.error) {
            msgScreen(
              "No se pudo crear tu perfil (" + ins.error.message + ").",
            );
            return;
          }
          p = ins.data;
          // Perfil recién creado = primer acceso tras crear la cuenta: se mostrará el tutorial.
          S.newUser = true;
        }
      } else {
        renderLanding();
        return;
      }
    } catch (e) {
      msgScreen("No se pudo conectar. Revisa tu URL y tu clave de Supabase.");
      return;
    }
    if (!p) {
      msgScreen("Este diario no existe o es privado.", true);
      return;
    }
    // Carga los libros del dueño del diario.
    var q = await sb
      .from("books")
      .select("*")
      .eq("user_id", p.id)
      .order("created_at");
    if (q.error) {
      msgScreen(
        "No se pudieron cargar los libros (" +
          q.error.message +
          "). ¿Ejecutaste migration.sql en Supabase?",
      );
      return;
    }
    S.p = p;
    S.B = q.data || [];
    S.mine = !!S.user && S.user.id === p.id;
    if (!S.mine && S.B.length === 1) {
      openBook(S.B[0]);
      return;
    }
    library();
    // Tutorial de bienvenida: solo tras crear la cuenta y si no se vio ya en este dispositivo.
    if (S.newUser && S.mine) {
      S.newUser = false;
      if (!ld("pd_onb:" + S.user.id)) openTour();
    }
  }
  // Descarga todas las páginas de un libro, de mil en mil (límite de Supabase),
  // ordenadas por fecha y por orden de creación.
  async function pages(bid) {
    var all = [],
      n = 0,
      r;
    do {
      r = await sb
        .from("entries")
        .select("id,d,ti,st,t,img,photos,cfg,updated_at")
        .eq("book_id", bid)
        .order("d")
        .order("created_at")
        .range(n, n + 999);
      if (r.error) return r;
      all = all.concat(r.data);
      n += 1000;
    } while (r.data.length === 1000);
    return { data: all };
  }
  // Abre un libro: carga sus páginas, dibuja el lector, aplica su tema y muestra la primera hoja.
  async function openBook(b) {
    msgScreen("Cargando…");
    S.bk = b;
    if (S.mine && S.user) sd("pd_last:" + S.user.id, b.id); // para «continuar» en la biblioteca
    var q = await pages(b.id);
    if (q.error) {
      msgScreen("No se pudieron cargar las páginas (" + q.error.message + ").");
      return;
    }
    S.E = q.data;
    mount();
    theme(b);
    i = 0;
    slots();
  }
  // Recarga las páginas del libro desde el servidor y vuelve a la página fid (si existe).
  async function reload(fid) {
    var q = await pages(S.bk.id);
    if (q.error) return;
    S.E = q.data;
    var k = -1;
    S.E.forEach(function (x, n) {
      if (x.id === fid) k = n;
    });
    i = k >= 0 ? align(k) : Math.min(i, last());
    slots();
  }

  /* ---------- biblioteca ---------- */
  // Biblioteca: estantería con los libros del diario (crear, abrir, ordenar, compartir).
  function library() {
    stage = null;
    FW = null;
    S.bk = null;
    S.E = [];
    root.replaceChildren();
    var w = el("main", "lib"),
      h = el("header"),
      sh = el("div", "shelf"),
      st = el("p", "fmsg"),
      ft = el("div", "bar");
    h.append(el("h1", null, S.mine ? "Mi biblioteca" : "Biblioteca"));
    // Fecha de hoy y número de libros; y, si hay un libro abierto antes, acceso directo para continuar.
    if (S.mine) {
      h.appendChild(el("p", "sub", fmt(today()) + " · " + S.B.length + (S.B.length === 1 ? " libro" : " libros")));
      var lastB = S.user ? ld("pd_last:" + S.user.id) : null;
      S.B.forEach(function (x) {
        if (x.id === lastB && !x.closed)
          h.appendChild(
            btn("acc cont", "continuar: «" + x.title + "»", function () {
              openBook(x);
            }),
          );
      });
    }
    // Dibuja un libro en la estantería: portada con título, autor y año,
    //     // y (si es tuyo) los botones editar, compartir y cerrar / reabrir.
    S.B.forEach(function (b) {
      var v = el("div", "vol" + (b.closed ? " shut" : "")),
        cv = hx(b.cover, "#0b0b0b"),
        c = btn("bkc", null, function () {
          openBook(b);
        });
      c.style.background = cv;
      c.style.color = tc(cv);
      c.setAttribute(
        "aria-label",
        "Abrir «" + b.title + "»" + (b.closed ? " (cerrado)" : ""),
      );
      var bt = el("span", "bt", b.title);
      bt.style.zoom = tfit(b.title);
      c.append(
        bt,
        el("span", "ba", b.author),
        el("span", "by", String(b.year)),
      );
      if (b.closed) c.appendChild(el("span", "bs", "cerrado"));
      v.appendChild(c);
      if (S.mine) {
        var a = el("div", "acts");
        if (!b.closed)
          a.appendChild(
            btn(null, "editar", function () {
              openBookEd(b);
            }),
          );
        a.appendChild(
          btn(null, "compartir", function () {
            openShare(b);
          }),
        );
        a.appendChild(
          btn(null, "pdf", function (ev) {
            exportPdf(b, ev.currentTarget);
          }),
        );
        a.appendChild(
          btn(null, b.closed ? "reabrir" : "cerrar", function () {
            toggleClose(b);
          }),
        );
        v.appendChild(a);
      }
      sh.appendChild(v);
    });
    // Tarjeta «+ nuevo libro» (solo en tu propia biblioteca).
    if (S.mine) {
      var nv = el("div", "vol new");
      nv.appendChild(
        btn("bkc", "+ nuevo libro", function () {
          openBookEd(null);
        }),
      );
      sh.appendChild(nv);
    }
    // Pie de la biblioteca: sonido sí/no, descargar todo y salir (o un enlace a tu diario si miras el de otra persona).
    if (S.mine)
      ft.append(
        btn(null, "sonido: " + (soundOn() ? "sí" : "no"), function (ev) {
          var on = !soundOn();
          try {
            localStorage.setItem("pd_snd", on ? "1" : "0");
          } catch (x) {}
          ev.currentTarget.textContent = "sonido: " + (on ? "sí" : "no");
          snd("tap");
        }),
        btn(null, "descargar todo", exportAll),
        btn(null, "importar copia", openImport),
        btn(null, "salir", async function () {
          await sb.auth.signOut();
          location.href = base();
        }),
      );
    else {
      var a2 = el(
        "a",
        "acc",
        S.user ? "ir a mi diario" : "crear mi propio diario",
      );
      a2.href = base();
      ft.appendChild(a2);
    }
    w.append(h, sh, ft);
    root.appendChild(w);
  }
  // Descarga todos tus libros y todas tus páginas en un archivo «mis-libros.json».
  async function exportAll() {
    var all = [],
      n = 0,
      r;
    do {
      r = await sb
        .from("entries")
        .select("*")
        .eq("user_id", S.user.id)
        .order("created_at")
        .range(n, n + 999);
      if (r.error) {
        alert("No se pudo descargar.");
        return;
      }
      all = all.concat(r.data);
      n += 1000;
    } while (r.data.length === 1000);
    dl("mis-libros.json", { libros: S.B, paginas: all });
    snd("ok");
  }
  // Cierra o reabre un libro (un libro cerrado se conserva pero no se puede modificar).
  async function toggleClose(b) {
    if (
      !b.closed &&
      !confirm(
        "¿Cerrar «" +
          b.title +
          "»? Conservará todas sus páginas y fotografías, pero no podrás modificarlo hasta reabrirlo.",
      )
    )
      return;
    var r = await sb
      .from("books")
      .update({
        closed: !b.closed,
        closed_at: b.closed ? b.closed_at : new Date().toISOString(),
      })
      .eq("id", b.id)
      .select("*")
      .single();
    if (r.error) {
      alert("No se pudo completar.");
      return;
    }
    snd(b.closed ? "open" : "close");
    setBk(r.data);
    library();
  }

  // ---------- Apariencia (papel, letra y margen) ----------
  // Es una preferencia de ESTE dispositivo: solo cambia cómo se ven los libros.
  // El texto y los datos guardados no se modifican nunca.
  var TONES = ["claro", "hueso", "noche"];
  // Lee la apariencia guardada: tono del papel ("" = el del libro), cambio de tamaño de letra (-4 a 4 px) y margen lateral (16 a 48 px; 0 = el original, 29).
  function look() {
    var l = ld("pd_look") || {};
    return {
      tone: TONES.indexOf(l.tone) > -1 ? l.tone : "",
      fs: l.fs ? cl(Math.round(+l.fs) || 0, -4, 4) : 0,
      mx: l.mx ? cl(Math.round(+l.mx) || 0, 16, 48) : 0,
    };
  }
  // true si la letra o el margen no son los originales (entonces no se reparte texto solo al abrir una página).
  function lookOn() {
    var l = look();
    return l.fs !== 0 || l.mx !== 0;
  }
  // Aplica la apariencia como variables CSS: tono del papel, tamaño de letra y margen.
  function applyLook(f) {
    var l = look();
    root.dataset.tone = l.tone;
    root.style.setProperty("--fs", FONTS[f] + l.fs + "px");
    if (l.mx) root.style.setProperty("--mx", l.mx + "px");
    else root.style.removeProperty("--mx");
  }
  // Ventana de apariencia, con botón para volver al original.
  function openLook() {
    var m = modal(),
      tone = el("select"),
      fs = el("input"),
      mx = el("input"),
      fv = el("span", "val"),
      mv = el("span", "val"),
      f = S.bk && FONTS[S.bk.font] ? S.bk.font : "Caveat",
      row = el("div", "row");
    [
      ["", "Del libro"],
      ["claro", "Claro"],
      ["hueso", "Hueso"],
      ["noche", "Noche"],
    ].forEach(function (o) {
      var op = el("option", null, o[1]);
      op.value = o[0];
      tone.appendChild(op);
    });
    fs.type = mx.type = "range";
    fs.min = -4;
    fs.max = 4;
    fs.step = 1;
    mx.min = 16;
    mx.max = 48;
    mx.step = 1;
    // Pone los controles según lo guardado.
    function sync() {
      var l = look();
      tone.value = l.tone;
      fs.value = l.fs;
      mx.value = l.mx || 29;
      fv.textContent = FONTS[f] + l.fs + " px";
      mv.textContent = (l.mx || 29) + " px";
    }
    // Guarda y aplica lo elegido; «redraw» vuelve a dibujar las páginas (al soltar el control).
    function change(redraw) {
      var mxv = +mx.value;
      sd("pd_look", { tone: tone.value, fs: +fs.value, mx: mxv === 29 ? 0 : mxv });
      if (S.bk) {
        applyLook(f);
        measure();
        if (redraw) slots();
      }
      sync();
    }
    tone.onchange = function () {
      change(true);
    };
    fs.oninput = mx.oninput = function () {
      change(false);
    };
    fs.onchange = mx.onchange = function () {
      change(true);
    };
    row.append(
      btn(null, "Volver al original", function () {
        sd("pd_look", null);
        if (S.bk) {
          applyLook(f);
          measure();
          slots();
        }
        sync();
      }),
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
    m.bx.append(
      el("h2", null, "Apariencia"),
      lab("Papel", tone),
      lab("Tamaño de letra", fs),
      fv,
      lab("Margen", mx),
      mv,
      el(
        "p",
        "fmsg",
        "Estos cambios solo afectan a cómo ves tus libros en este dispositivo; el texto guardado no se modifica.",
      ),
      row,
    );
    sync();
  }

  // ---------- Importar una copia de seguridad ----------
  // Comprueba que una clave exista de verdad en un objeto (sin heredar propiedades).
  function has(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }
  // Ventana para elegir el archivo «mis-libros.json» (el que crea «descargar todo»).
  // La importación SOLO AÑADE: no borra ni modifica nada de lo que ya tienes.
  function openImport() {
    var m = modal(),
      f = el("input"),
      fm = el("p", "fmsg"),
      row = el("div", "row"),
      changed = false,
      working = false,
      cx = btn(null, "Cerrar", function () {
        m.ov.remove();
        if (changed) library();
      });
    m.ov.nox = true;
    m.ov.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && !working) cx.click();
    });
    f.type = "file";
    f.accept = ".json,application/json";
    f.setAttribute("aria-label", "Archivo de copia de seguridad");
    f.onchange = async function () {
      var file = f.files[0];
      if (!file) return;
      working = true;
      f.disabled = cx.disabled = true;
      try {
        var r = await importBackup(file, function (s) {
          fm.textContent = s;
        });
        if (r.libros) changed = true;
        snd("ok");
        fm.textContent =
          "Listo: se añadieron " +
          r.libros +
          (r.libros === 1 ? " libro" : " libros") +
          " con " +
          r.paginas +
          (r.paginas === 1 ? " página" : " páginas") +
          "." +
          (r.omitidas
            ? " Se omitieron " + r.omitidas + " con datos no válidos."
            : "");
      } catch (x) {
        changed = true;
        fm.textContent = (x && x.message) || "No se pudo importar el archivo.";
      }
      f.value = "";
      working = false;
      f.disabled = cx.disabled = false;
    };
    row.append(cx);
    m.bx.append(
      el("h2", null, "Importar copia"),
      el(
        "p",
        "fmsg",
        "Elige el archivo «mis-libros.json» que descargaste con «descargar todo». Sus libros se añadirán como libros nuevos; no se borra ni se cambia nada de lo que ya tienes.",
      ),
      f,
      fm,
      row,
    );
  }
  // Lee la copia, valida cada dato y crea los libros y páginas en tu cuenta.
  // Devuelve cuántos libros y páginas se añadieron y cuántas páginas se omitieron.
  async function importBackup(file, say) {
    if (file.size > 25 * 1024 * 1024)
      throw new Error("El archivo es demasiado grande (máximo 25 MB).");
    var d;
    try {
      d = JSON.parse(await file.text());
    } catch (x) {
      throw new Error("Ese archivo no es una copia válida.");
    }
    if (!d || !Array.isArray(d.libros) || !Array.isArray(d.paginas))
      throw new Error("Ese archivo no parece una copia de Pensamientos.");
    if (d.libros.length > 200 || d.paginas.length > 20000)
      throw new Error("La copia es demasiado grande para importarla de una vez.");
    var DAY = /^\d{4}-\d{2}-\d{2}$/,
      made = { libros: 0, paginas: 0, omitidas: 0 },
      byBook = {},
      str = function (v, n) {
        return typeof v === "string" ? v.slice(0, n) : "";
      },
      when = function (v) {
        return typeof v === "string" && !isNaN(Date.parse(v));
      };
    // Agrupa las páginas por el libro al que pertenecen en el archivo.
    d.paginas.forEach(function (p) {
      if (!p || typeof p !== "object" || p.book_id == null) {
        made.omitidas++;
        return;
      }
      (byBook[p.book_id] = byBook[p.book_id] || []).push(p);
    });
    for (var bi = 0; bi < d.libros.length; bi++) {
      var b = d.libros[bi];
      if (!b || typeof b !== "object" || typeof b.title !== "string") continue;
      var title = b.title.trim().slice(0, 120) || "Sin título";
      if (
        S.B.some(function (x) {
          return (x.title || "").toLowerCase() === title.toLowerCase();
        })
      )
        title += " (importado)";
      var y = parseInt(b.year, 10),
        closed = b.closed === true,
        brow = {
          user_id: S.user.id,
          title: title,
          author: str(b.author, 120),
          year: y >= 1900 && y <= 2200 ? y : YEAR,
          cover: hx(b.cover, "#0b0b0b"),
          paper: has(PAPERS, b.paper) ? b.paper : "lined",
          font: has(FONTS, b.font) ? b.font : "Caveat",
          ink: hx(b.ink, "#243044"),
          closed: false,
          shared: false,
          done_days: (Array.isArray(b.done_days) ? b.done_days : []).filter(
            function (x) {
              return typeof x === "string" && DAY.test(x);
            },
          ),
        };
      if (b.bg && typeof b.bg === "object" && ok(b.bg.u)) brow.bg = b.bg;
      say("Creando «" + title + "»…");
      var rb = await sb.from("books").insert(brow).select("*").single();
      if (rb.error) throw new Error("No se pudo crear el libro «" + title + "».");
      var nb = rb.data;
      S.B.push(nb);
      made.libros++;
      // Páginas del libro, en el mismo orden en que se escribieron.
      var src = byBook[b.id] || [],
        rows = [],
        t0 = Date.now();
      delete byBook[b.id];
      src.forEach(function (p, n) {
        if (typeof p.d !== "string" || !DAY.test(p.d)) {
          made.omitidas++;
          return;
        }
        rows.push({
          user_id: S.user.id,
          book_id: nb.id,
          d: p.d,
          ti: str(p.ti, 200) || null,
          st: str(p.st, 200) || null,
          t: typeof p.t === "string" ? p.t : "",
          img: ok(p.img) ? p.img : null,
          photos: Array.isArray(p.photos) ? p.photos : [],
          cfg:
            p.cfg && typeof p.cfg === "object" && !Array.isArray(p.cfg)
              ? p.cfg
              : {},
          created_at: when(p.created_at)
            ? p.created_at
            : new Date(t0 + n).toISOString(),
        });
      });
      for (var j = 0; j < rows.length; j += 40) {
        var ch = rows.slice(j, j + 40),
          ins = await sb.from("entries").insert(ch);
        if (ins.error)
          throw new Error(
            "«" +
              title +
              "» se importó solo en parte. Revisa tu conexión e inténtalo de nuevo (se creará como un libro aparte).",
          );
        made.paginas += ch.length;
        say(
          "Importando «" +
            title +
            "»… " +
            Math.min(j + 40, rows.length) +
            " de " +
            rows.length +
            " páginas",
        );
      }
      // Si el libro estaba cerrado en la copia, se cierra al terminar de llenarlo.
      if (closed) {
        var rc = await sb
          .from("books")
          .update({
            closed: true,
            closed_at: when(b.closed_at)
              ? b.closed_at
              : new Date().toISOString(),
          })
          .eq("id", nb.id)
          .select("*")
          .single();
        if (!rc.error) setBk(rc.data);
      }
    }
    // Páginas de la copia que no pertenecían a ningún libro del archivo.
    Object.keys(byBook).forEach(function (k) {
      made.omitidas += byBook[k].length;
    });
    return made;
  }

  // ---------- Exportar un libro a PDF (texto real, sin imágenes) ----------
  // El PDF se escribe a mano con las fuentes estándar de cualquier lector (Times),
  // así el texto se puede seleccionar y buscar y el archivo pesa muy poco.
  // Las fotografías y fondos no se incluyen. Cada página del libro es una página del PDF.
  // Anchos de los caracteres 32–126 de Times-Roman (milésimas de la altura de letra).
  var TW = [250, 333, 408, 500, 500, 833, 778, 333, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541];
  // Signos que el PDF (codificación WinAnsi) escribe con un código propio: [código, ancho].
  var PDFSP = { "‘": [145, 333], "’": [146, 333], "“": [147, 444], "”": [148, 444], "•": [149, 350], "–": [150, 500], "—": [151, 1000], "…": [133, 1000], "€": [128, 500], "¿": [191, 444], "¡": [161, 333], "«": [171, 500], "»": [187, 500], "°": [176, 400], "·": [183, 250] };
  // Convierte un carácter en [código, ancho]; null si no hay que escribirlo (emojis, invisibles).
  function pdfEnc(c) {
    if (PDFSP[c]) return PDFSP[c];
    var k = c.charCodeAt(0);
    if (k === 0x200b || k === 0x200d || k === 0xfe0f || k === 0xfeff) return null;
    if (k >= 32 && k < 127) return [k, TW[k - 32]];
    var kb = c.normalize("NFD").charCodeAt(0);
    var w = kb >= 32 && kb < 127 ? TW[kb - 32] : 600;
    if (k >= 160 && k <= 255) return [k, w];
    if (kb >= 32 && kb < 127) return [kb, w];
    return [63, 444];
  }
  // Texto -> lista de [código, ancho].
  function pdfRun(s) {
    var out = [];
    for (var c of s) {
      var e = pdfEnc(c);
      if (e) out.push(e);
    }
    return out;
  }
  // Ancho en puntos de una línea; fac es un margen de seguridad para negrita y cursiva.
  function pdfW(line, size, fac) {
    var w = 0;
    line.forEach(function (x) {
      w += (x[1] * size * fac) / 1000;
    });
    return w;
  }
  // Escribe un texto como cadena de PDF: solo caracteres imprimibles, el resto en octal.
  function pdfStr(line) {
    return line
      .map(function (x) {
        var k = Array.isArray(x) ? x[0] : x;
        if (k === 40 || k === 41 || k === 92) return "\\" + String.fromCharCode(k);
        if (k < 32 || k > 126) return "\\" + ("00" + k.toString(8)).slice(-3);
        return String.fromCharCode(k);
      })
      .join("");
  }
  // Reparte un texto en líneas que caben en maxW puntos, respetando los saltos de línea.
  function pdfWrap(text, size, maxW, fac) {
    var lines = [],
      sp = (TW[0] * size * fac) / 1000;
    String(text || "")
      .replace(/\r/g, "")
      .replace(/\t/g, " ")
      .split("\n")
      .forEach(function (par) {
        var cur = [],
          cw = 0;
        par.split(" ").forEach(function (word) {
          if (!word) return;
          var r = pdfRun(word),
            ww = pdfW(r, size, fac);
          if (cur.length && cw + sp + ww <= maxW) {
            cur = cur.concat([[32, TW[0]]], r);
            cw += sp + ww;
            return;
          }
          if (cur.length) {
            lines.push(cur);
            cur = [];
            cw = 0;
          }
          if (ww <= maxW) {
            cur = r;
            cw = ww;
            return;
          }
          // Palabra más larga que una línea: se parte por caracteres.
          r.forEach(function (x) {
            var xw = (x[1] * size * fac) / 1000;
            if (cw + xw > maxW && cur.length) {
              lines.push(cur);
              cur = [];
              cw = 0;
            }
            cur.push(x);
            cw += xw;
          });
        });
        lines.push(cur);
      });
    return lines;
  }
  // Monta el archivo PDF completo (portada + una página por cada página del libro) como texto ASCII.
  function buildPdf(b, rows) {
    var W = 440,
      H = 680,
      M = 29,
      TOP = H - 32,
      BOT = 40,
      BW = W - 2 * M,
      pages = [],
      rgb = function (h) {
        var n = parseInt(h.slice(1), 16);
        return [n >> 16, (n >> 8) & 255, n & 255]
          .map(function (v) {
            return (v / 255).toFixed(3);
          })
          .join(" ");
      },
      put = function (F, size, x, y, line) {
        return (
          "BT /" + F + " " + size + " Tf " + x.toFixed(2) + " " + y.toFixed(2) +
          " Td (" + pdfStr(line) + ") Tj ET"
        );
      },
      ink = rgb(hx(b.ink, "#243044")) + " rg",
      grey = "0.420 0.420 0.420 rg",
      cv = hx(b.cover, "#0b0b0b"),
      cc = rgb(tc(cv)) + " rg",
      cov = [rgb(cv) + " rg 0 0 " + W + " " + H + " re f"],
      y = H * 0.6;
    // Portada: fondo del color del libro con título, autor y año centrados.
    pdfWrap(b.title, 30, W - 100, 1.1).forEach(function (l) {
      cov.push(cc + " " + put("F3", 30, (W - pdfW(l, 30, 1.1)) / 2, y, l));
      y -= 36;
    });
    y -= 8;
    [
      ["F2", 14, b.author || ""],
      ["F1", 12, String(b.year || "")],
    ].forEach(function (a) {
      var l = pdfRun(a[2]);
      if (l.length) cov.push(cc + " " + put(a[0], a[1], (W - pdfW(l, a[1], 1.05)) / 2, y, l));
      y -= 22;
    });
    pages.push(cov.join("\n"));
    // Páginas del libro: fecha, título, subtítulo y texto; el número va abajo a la derecha.
    rows.forEach(function (e, k) {
      var items = [],
        cur = [],
        py = TOP,
        num = pdfRun(String(k + 1));
      function close() {
        cur.push(grey + " " + put("F2", 14, W - 19 - pdfW(num, 14, 1.05), 16, num));
        pages.push(cur.join("\n"));
        cur = [];
        py = TOP;
      }
      if (!(e.cfg && e.cfg.nodate))
        pdfWrap(fmt(e.d), 17, BW, 1.04).forEach(function (l) {
          items.push({ F: "F2", s: 17, c: grey, l: l, ld: 32 });
        });
      if (e.ti)
        pdfWrap(e.ti, 24, BW, 1.1).forEach(function (l) {
          items.push({ F: "F3", s: 24, c: ink, l: l, ld: 32 });
        });
      if (e.st)
        pdfWrap(e.st, 17, BW, 1.04).forEach(function (l) {
          items.push({ F: "F2", s: 17, c: grey, l: l, ld: 32 });
        });
      pdfWrap(e.t, 21, BW, 1).forEach(function (l) {
        items.push({ F: "F1", s: 21, c: ink, l: l, ld: 32 });
      });
      items.forEach(function (it) {
        if (it.gap) {
          py -= it.gap;
          return;
        }
        if (py - 32 < BOT - 0.5 && cur.length) close();
        if (it.l.length) cur.push(it.c + " " + put(it.F, it.s, M, py - 24, it.l));
        py -= it.ld;
      });
      close();
    });
    // Objetos del PDF: 1 catálogo, 2 páginas, 3-5 fuentes, 6 datos, luego (página, contenido) por cada hoja.
    var N = pages.length,
      kids = [],
      objs = [],
      font = function (n) {
        return "<< /Type /Font /Subtype /Type1 /BaseFont /" + n + " /Encoding /WinAnsiEncoding >>";
      };
    for (var i = 0; i < N; i++) kids.push(7 + 2 * i + " 0 R");
    objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[2] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + N + " >>";
    objs[3] = font("Times-Roman");
    objs[4] = font("Times-Italic");
    objs[5] = font("Times-Bold");
    objs[6] =
      "<< /Title (" + pdfStr(pdfRun(b.title || "")) + ") /Author (" +
      pdfStr(pdfRun(b.author || "")) + ") /Producer (Pensamientos) >>";
    pages.forEach(function (c, n) {
      objs[7 + 2 * n] =
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W * 0.75 + " " + H * 0.75 +
        "] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents " +
        (8 + 2 * n) + " 0 R >>";
      // El diario mide 440 × 680 px; en el PDF (puntos) se escala a 0,75 para respetar su tamaño real.
      c = "0.75 0 0 0.75 0 0 cm\n" + c;
      objs[8 + 2 * n] = "<< /Length " + c.length + " >>\nstream\n" + c + "\nendstream";
    });
    var out = "%PDF-1.4\n",
      off = [];
    for (var o = 1; o < objs.length; o++) {
      off[o] = out.length;
      out += o + " 0 obj\n" + objs[o] + "\nendobj\n";
    }
    var xr = out.length;
    out += "xref\n0 " + objs.length + "\n0000000000 65535 f \n";
    for (var q = 1; q < objs.length; q++)
      out += ("0000000000" + off[q]).slice(-10) + " 00000 n \n";
    out += "trailer\n<< /Size " + objs.length + " /Root 1 0 R /Info 6 0 R >>\nstartxref\n" + xr + "\n%%EOF";
    return out;
  }
  // Descarga el PDF de un libro de la biblioteca. «button» es el botón pulsado (se desactiva mientras trabaja).
  async function exportPdf(b, button) {
    var old = button ? button.textContent : "";
    if (button) {
      button.disabled = true;
      button.textContent = "preparando…";
    }
    try {
      await flushLive();
      var q = await pages(b.id);
      if (q.error) throw q.error;
      var url = URL.createObjectURL(
          new Blob([buildPdf(b, q.data)], { type: "application/pdf" }),
        ),
        a = el("a"),
        nm =
          (b.title || "libro")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "libro";
      a.href = url;
      a.download = nm + ".pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      snd("ok");
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 5000);
    } catch (x) {
      alert("No se pudo crear el PDF.");
    }
    if (button) {
      button.disabled = false;
      button.textContent = old;
    }
  }

  // ---------- Tutorial de bienvenida ----------
  // Tarjetas del recorrido: título y texto de cada una.
  var TOUR = [
    ["Te damos la bienvenida a Pensamientos", "Un cuaderno privado y tranquilo: libros con portada, páginas de papel y tu propia letra. Este recorrido dura un minuto y puedes omitirlo cuando quieras."],
    ["Tus libros", "En la biblioteca, «+ nuevo libro» crea uno con título, autor, año, portada, papel y tinta. Puedes tener todos los que quieras y cambiarlos después con «editar»."],
    ["Escribir", "Abre un libro tocando su portada y escribe directamente sobre la página. Cada hoja tiene un espacio limitado: cuando se llena, el texto sigue solo en la siguiente. Todo se guarda automáticamente."],
    ["Pasar las páginas", "Toca el lado izquierdo o derecho de la página, desliza el dedo o usa las flechas del teclado. Con «‹ biblioteca» vuelves a tus libros."],
    ["Editar una página", "El botón «editar» de cada página permite cambiar la fecha, añadir título y subtítulo, colocar fotografías y elegir un fondo. Los títulos aparecen en el «índice», y con «buscar» encuentras cualquier palabra."],
    ["Compartir y cerrar", "«compartir» crea un enlace de solo lectura que puedes desactivar cuando quieras. «cerrar» un libro lo conserva intacto, sin poder modificarlo hasta que lo reabras."],
    ["Tus copias de seguridad", "En la biblioteca, «descargar todo» guarda una copia de tus libros e «importar copia» la restaura sin borrar nada. Cada libro tiene además «pdf», con el texto seleccionable (sin fotografías)."],
  ];
  // Muestra el tutorial. Se puede omitir en cualquier momento (botón o tecla Escape);
  // al terminar u omitir se guarda en el dispositivo y no vuelve a aparecer para esta cuenta.
  function openTour() {
    var uid = S.user.id,
      n = 0,
      m = modal(),
      tn = el("p", "tn"),
      h = el("h2"),
      tx = el("p"),
      dots = el("div", "dots"),
      row = el("div", "row"),
      back = btn(null, "Anterior", function () {
        snd("tap");
        n--;
        draw();
      }),
      fwd = btn("pri", "Siguiente", function () {
        if (n < TOUR.length - 1) {
          snd("tap");
          n++;
          draw();
        } else finish(true);
      }),
      skip = btn("skip", "Omitir tutorial", function () {
        finish(false);
      });
    m.bx.classList.add("tour");
    m.ov.nox = true;
    m.ov.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") finish(false);
    });
    // Guarda que ya se vio, cierra la ventana y, si se pide, abre el formulario de nuevo libro.
    function finish(create) {
      sd("pd_onb:" + uid, 1);
      snd(create ? "ok" : "tap");
      m.ov.remove();
      if (create) openBookEd(null);
    }
    function draw() {
      var last = n === TOUR.length - 1;
      tn.textContent = "Paso " + (n + 1) + " de " + TOUR.length;
      h.textContent = TOUR[n][0];
      tx.textContent = TOUR[n][1];
      back.hidden = n === 0;
      fwd.textContent = last ? "Crear mi primer libro" : "Siguiente";
      skip.textContent = last ? "Cerrar" : "Omitir tutorial";
      dots.replaceChildren();
      TOUR.forEach(function (x, k) {
        dots.appendChild(el("i", k === n ? "on" : null));
      });
    }
    row.append(back, fwd, skip);
    m.bx.append(tn, h, tx, dots, row);
    m.bx.setAttribute("aria-label", "Tutorial de bienvenida");
    draw();
    fwd.focus();
  }

  // FW: marco que contiene el libro abierto y lo escala para que quepa en pantalla.
  var FW = null;
  // Escala el libro (440 px una página, 880 px dos) para que quepa en la ventana sin cortarse.
  function fitStage() {
    if (!FW) return;
    var one = MQ.matches,
      nw = (one ? 440 : 880) + 18,
      nh = 698,
      k = Math.min(1, (innerWidth - 24) / nw, (innerHeight * 0.74) / nh);
    FW.style.width = nw * k + "px";
    FW.style.height = nh * k + "px";
    FW.firstChild.style.cssText =
      "position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(" +
      k +
      ");width:" +
      nw +
      "px";
  }
  addEventListener("resize", fitStage);
  // Ventana para compartir un libro: activa o desactiva el enlace público de solo lectura.
  function openShare(b) {
    b =
      S.B.filter(function (x) {
        return x.id === b.id;
      })[0] || b;
    var m = modal(),
      u = base() + "?b=" + b.id,
      lk = el("input"),
      fm = el("p", "fmsg"),
      on = el("input"),
      cp = btn(null, "Compartir enlace"),
      row = el("div", "row"),
      l = el("label", "chk");
    on.type = "checkbox";
    on.checked = !!b.shared;
    lk.type = "text";
    lk.readOnly = true;
    lk.value = u;
    lk.hidden = cp.hidden = !b.shared;
    lk.onfocus = function () {
      lk.select();
    };
    l.append(
      on,
      document.createTextNode(
        "Cualquier persona con el enlace puede leer este libro, sin cuenta",
      ),
    );
    on.onchange = async function () {
      on.disabled = true;
      var r = await sb
        .from("books")
        .update({ shared: on.checked })
        .eq("id", b.id)
        .select("*")
        .single();
      on.disabled = false;
      if (r.error) {
        on.checked = !on.checked;
        fm.textContent = "No se pudo cambiar. ¿Ejecutaste migration_3.sql?";
        return;
      }
      b = r.data;
      setBk(b);
      lk.hidden = cp.hidden = !b.shared;
      fm.textContent = b.shared
        ? "Compartido: solo pueden leerlo, nadie puede editarlo."
        : "Este libro volvió a ser privado.";
    };
    cp.onclick = async function () {
      try {
        if (navigator.share) await navigator.share({ title: b.title, url: u });
        else {
          await navigator.clipboard.writeText(u);
          fm.textContent = "Enlace copiado.";
          snd("ok");
        }
      } catch (x) {
        lk.select();
      }
    };
    row.append(
      cp,
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
    m.bx.append(el("h2", null, "Compartir «" + b.title + "»"), l, lk, fm, row);
  }
  if (document.fonts && document.fonts.addEventListener)
    document.fonts.addEventListener("loadingdone", function () {
      measure();
    });
  addEventListener("load", function () {
    measure();
  });
  // Ejecuta fn (que redibuja páginas) y devuelve el cursor al mismo punto del texto donde estaba.
  function keepFocus(fn) {
    var a = document.activeElement,
      l = a && a.tagName === "TEXTAREA" ? a.getAttribute("aria-label") : null,
      q = l ? a.selectionStart : 0;
    fn();
    if (l) {
      var t = stage.querySelector('textarea[aria-label="' + l + '"]');
      if (t) {
        t.focus();
        t.setSelectionRange(q, q);
      }
    }
  }
  // Animación visual de la hoja que gira al pasar de página (dura menos de 1,3 s).
  function flipVis(o, n) {
    var lf = el("div", "leaf"),
      fr = el("div", "face"),
      bk = el("div", "face back");
    lf.style.pointerEvents = "none";
    if (single) {
      lf.classList.add("one");
      bk.appendChild(page(-1, "r"));
      fr.appendChild(page(o, "r"));
    } else {
      lf.classList.add("fw");
      fr.appendChild(page(o + 1, "r"));
      bk.appendChild(page(o + 2, "l"));
    }
    lf.append(fr, bk);
    lf.style.transform = "rotateY(0deg)";
    spread.appendChild(lf);
    var d = false;
    function fin() {
      if (d) return;
      d = true;
      lf.remove();
    }
    lf.addEventListener("transitionend", fin);
    setTimeout(fin, 1300);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        lf.style.transform = "rotateY(-180deg)";
      });
    });
  }
  // Mide, con una página invisible, el ancho útil de texto y cuántos renglones (de 32 px) caben en una hoja.
  function geo() {
    var w = el("div"),
      pg = el("div", "page"),
      pb = el("div", "pb p-plain");
    w.style.cssText =
      "position:absolute;visibility:hidden;width:var(--pw);height:var(--ph)";
    pg.appendChild(pb);
    w.appendChild(pg);
    root.appendChild(w);
    var c = getComputedStyle(pb),
      o = {
        pw: w.offsetWidth,
        w:
          pb.clientWidth -
          parseFloat(c.paddingLeft) -
          parseFloat(c.paddingRight),
        n: Math.floor(
          (pb.clientHeight -
            parseFloat(c.paddingTop) -
            parseFloat(c.paddingBottom)) /
            32,
        ),
      };
    w.remove();
    return o;
  }
  // Factor de reducción para que un título largo quepa en la portada (entre 0,55 y 1).
  function tfit(t) {
    return Math.max(0.55, Math.min(1, 1 - ((t || "").length - 14) * 0.02));
  }
  // Muestra en la barra el estado de guardado («Guardando…», «Guardado», errores).
  function stt(t) {
    var n = document.getElementById("svs");
    if (n) n.textContent = t;
  }
  // Programa el guardado de una página 0,9 s después de la última pulsación
  // y, por seguridad, guarda una copia del texto en el dispositivo.
  function queue(e) {
    e._d = true;
    clearTimeout(e._tm);
    e._tm = setTimeout(function () {
      e._tm = null;
      push(e);
    }, 900);
    stt("Sin guardar…");
    sd(e.id ? "pd:" + e.id : "pdn:" + S.bk.id, { ts: Date.now(), t: e.t });
  }
  // Guarda la página e en Supabase (actualiza si ya existe, la crea si es nueva).
  //  - Si otra pestaña o dispositivo la cambió antes, avisa del conflicto y no la pisa.
  //  - Si falla (sin conexión), reintenta a los 8 s; el texto sigue a salvo en el dispositivo.
  async function push(e) {
    if (e._s) {
      e._again = true;
      return;
    }
    e._s = true;
    e._d = false;
    stt("Guardando…");
    var row = { d: e.d, t: e.t || "", updated_at: new Date().toISOString() },
      r;
    try {
      if (e.id) {
        r = await sb
          .from("entries")
          .update(row)
          .eq("id", e.id)
          .eq("updated_at", e.updated_at)
          .select("id,updated_at");
        if (r.error) throw r.error;
        if (!r.data.length) {
          e._s = false;
          stt(
            "Conflicto: esta página cambió en otro dispositivo. Recarga para ver la última versión.",
          );
          return;
        }
        e.updated_at = r.data[0].updated_at;
      } else {
        r = await sb
          .from("entries")
          .insert(
            Object.assign(
              {
                user_id: S.user.id,
                book_id: S.bk.id,
                ti: e.ti || null,
                st: e.st || null,
                photos: e.photos || [],
                cfg: e.cfg || {},
              },
              row,
            ),
          )
          .select("id,updated_at")
          .single();
        if (r.error) throw r.error;
        e.id = r.data.id;
        e.updated_at = r.data.updated_at;
        sd("pdn:" + S.bk.id, null);
      }
      e._s = false;
      if (e._d || e._again) {
        e._again = false;
        push(e);
        return;
      }
      sd("pd:" + e.id, null);
      stt("Guardado");
    } catch (x) {
      e._s = false;
      e._d = true;
      stt("Error al guardar. Tu texto está a salvo en este dispositivo.");
      setTimeout(function () {
        if (e._d) push(e);
      }, 8000);
    }
  }
  // Guarda dos páginas seguidas, en orden (la que se llenó y la que recibió el sobrante).
  async function chain(a, b) {
    clearTimeout(a._tm);
    a._tm = null;
    await push(a);
    await push(b);
  }
  // Espera a que termine de guardarse todo lo pendiente (se usa antes de salir o cambiar de pantalla).
  async function flushLive() {
    for (var j = 0; j < S.E.length; j++) {
      var e = S.E[j];
      while (e._s) await sleep(60);
      if (e._tm) {
        clearTimeout(e._tm);
        e._tm = null;
      }
      if (e._d) await push(e);
    }
  }
  // Si hay cambios sin guardar, el navegador pide confirmación antes de cerrar la pestaña.
  addEventListener("beforeunload", function (ev) {
    if (
      S.E.some(function (e) {
        return e._d || e._s;
      })
    ) {
      ev.preventDefault();
      ev.returnValue = "";
    }
  });
  // Al volver la conexión, reintenta guardar las páginas pendientes.
  addEventListener("online", function () {
    S.E.forEach(function (e) {
      if (e._d && !e._s) push(e);
    });
  });
  // Alto libre (múltiplo de 32 px) que le queda a la zona de escritura dentro de la hoja.
  function roomOf(ta, e) {
    var pb = ta.parentNode,
      c = getComputedStyle(pb),
      ph = 0;
    return (
      Math.floor(
        (pb.clientHeight - parseFloat(c.paddingBottom) - ph - ta.offsetTop) /
          32,
      ) * 32
    );
  }
  // Ajusta la altura del cuadro de texto a su contenido, en renglones de 32 px. Devuelve la altura del contenido.
  function grow(ta, e) {
    ta.style.minHeight = "0";
    ta.style.height = "0";
    var h = ta.scrollHeight;
    ta.style.height = Math.max(32, Math.ceil(h / 32) * 32) + "px";
    ta.style.minHeight = Math.max(0, roomOf(ta, e)) + "px";
    return h;
  }
  // Crea el cuadro de escritura de la página k. Recupera un borrador guardado en el
  // dispositivo si es más reciente que el del servidor, y detecta si el texto ya desborda.
  function liveTa(k, e) {
    var ta = el("textarea", "tx live"),
      dr = e ? (e.id ? ld("pd:" + e.id) : null) : ld("pdn:" + S.bk.id);
    ta.value = e ? e.t || "" : "";
    // (sin texto guía «Escribe aquí…»: la página en blanco se queda vacía)
    ta.setAttribute("aria-label", "Página " + (k + 1));
    if (dr && (!e || dr.ts > Date.parse(e.updated_at)) && dr.t !== ta.value) {
      ta.value = dr.t || "";
      setTimeout(function () {
        if (ta.isConnected) ta.dispatchEvent(new Event("input"));
      }, 60);
    }
    ta._v = ta.value;
    setTimeout(function () {
      if (!ta.isConnected) return;
      var e0 = S.E[k],
        h = grow(ta, e0);
      if (
        e0 &&
        h > roomOf(ta, e0) + 1 &&
        document.fonts &&
        document.fonts.status === "loaded" &&
        !lookOn() // con letra o margen distintos al original no se toca el texto guardado
      )
        fitLive(k, ta, true);
    }, 0);
    // Al escribir o pegar: ignora eventos de cuadros que ya no están en pantalla
    //       // (el navegador puede dispararlos tras redibujar la página) y reparte el texto.
    ta.oninput = function () {
      if (!ta.isConnected) return;
      if (!S.E[k])
        S.E[k] = {
          id: null,
          d: today(),
          ti: "",
          st: "",
          t: "",
          img: null,
          photos: [],
          cfg: { nodate: true },
        };
      fitLive(k, ta);
    };
    return ta;
  }
  // Reparte el texto de la página k cuando no cabe:
  //  1) si cabe, solo programa el guardado
  //  2) si no, busca por bisección cuánto texto cabe y corta en un espacio o salto de línea
  //  3) lo que sobra pasa al principio de la página siguiente (o a una página nueva)
  //  4) lleva el cursor a donde quedó. «quiet» = sin mover el cursor ni guardar.
  // La primera línea ignora llamadas de cuadros desconectados: así un pegado largo
  // rellena esta página y continúa en las siguientes en vez de moverse entero a una nueva.
  function fitLive(k, ta, quiet) {
    if (!ta.isConnected) return;
    var e = S.E[k],
      cp = ta.selectionStart,
      room = roomOf(ta, e),
      oi = i;
    e.t = ta.value;
    var h = grow(ta, e);
    if (h <= room + 1) {
      ta._v = ta.value;
      if (!quiet) queue(e);
      return;
    }
    var s = ta.value,
      lo = 0,
      hi = s.length;
    ta.style.minHeight = "0";
    while (lo < hi) {
      var m = (lo + hi + 1) >> 1;
      ta.value = s.slice(0, m);
      ta.style.height = "0";
      if (ta.scrollHeight <= room + 1) lo = m;
      else hi = m - 1;
    }
    var c = Math.max(s.lastIndexOf(" ", lo), s.lastIndexOf("\n", lo));
    if (c > 0 && c < lo && lo - c < 30) lo = c + 1;
    var rest = s.slice(lo),
      tail = rest.replace(/^\s+/, ""),
      sk = rest.length - tail.length,
      nx = S.E[k + 1],
      same = nx && nx.d === e.d,
      ne;
    ta.value = s.slice(0, lo).replace(/\s+$/, "");
    e.t = ta.value;
    ta._v = ta.value;
    if (same) {
      ne = nx;
      if (tail) nx.t = tail + (nx.t ? "\n" + nx.t : "");
    } else {
      ne = {
        id: null,
        d: e.d,
        ti: "",
        st: "",
        t: tail,
        img: null,
        photos: [],
        cfg: { nodate: true },
      };
      S.E.splice(k + 1, 0, ne);
    }
    var tg = !quiet && cp > lo ? k + 1 : k,
      cpos = cp > lo ? Math.max(0, cp - lo - sk) : Math.min(cp, e.t.length);
    if (quiet) keepFocus(slots);
    else {
      i = align(tg);
      slots();
      var t2 = stage.querySelector(
        'textarea[aria-label="Página ' + (tg + 1) + '"]',
      );
      if (t2) {
        t2.focus();
        t2.setSelectionRange(cpos, cpos);
      }
      if (oi !== i) {
        snd("page");
        flipVis(oi, i);
      }
    }
    chain(e, ne);
  }
  // Añade una página en blanco al final y pone el cursor en ella.
  function newPage() {
    snd("new");
    var k = S.E.length;
    i = single ? k : align(k);
    if (!stage.classList.contains("open")) {
      stage.classList.add("open");
      bar.hidden = false;
      hint.hidden = true;
    }
    slots();
    var t = stage.querySelector(
      'textarea[aria-label="Página ' + (k + 1) + '"]',
    );
    if (t) t.focus();
  }
  // Reduce una foto y la sube al almacenamiento de Supabase; devuelve su dirección pública.
  async function upl(file) {
    var blob = await shrink(file),
      path =
        S.user.id +
        "/" +
        (crypto.randomUUID ? crypto.randomUUID() : Date.now()) +
        ".jpg",
      r = await sb.storage
        .from("diary")
        .upload(path, blob, { contentType: "image/jpeg" });
    if (r.error) throw r.error;
    return sb.storage.from("diary").getPublicUrl(path).data.publicUrl;
  }
  // Limita el valor v al rango entre a y b.
  function cl(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  // Dibuja una fotografía pegada en la página (posición, tamaño y giro en %, grados).
  function phEl(q) {
    var im = el("img", "ph");
    im.alt = "";
    im.loading = "lazy";
    if (ok(q.u)) im.src = q.u;
    im.style.left = (+q.x || 0) + "%";
    im.style.top = (q.m ? +q.y || 0 : (384 + (+q.y || 0) * 2.56) / 6.8) + "%";
    im.style.width = (+q.w || 40) + "%";
    im.style.transform = "rotate(" + (+q.r || 0) + "deg)";
    return im;
  }
  // Dibuja la imagen de fondo de una página con su posición, opacidad y velo.
  function bgEl(c) {
    if (!c || !ok(c.u)) return null;
    var d = el("div", "bgl"),
      i1 = el("div", "bgi"),
      v = el("div", "bgv");
    i1.style.backgroundImage = 'url("' + c.u.replace(/"/g, "%22") + '")';
    i1.style.backgroundPosition = (+c.x || 0) + "% " + (+c.y || 0) + "%";
    i1.style.opacity = +c.o || 0.6;
    v.style.opacity = +c.v || 0;
    d.append(i1, v);
    return d;
  }
  /* ---------- lector ---------- */
  // Construye la página k del libro (lado izquierdo «l» o derecho «r»): fecha, título,
  // texto, fotos, número y, si es tuya y el libro está abierto, el cuadro para escribir.
  function page(k, side, ov) {
    var e = ov || S.E[k],
      ed0 =
        S.mine && !S.bk.closed && !ov && k >= 0 && (!!e || k === S.E.length),
      pp = (e && e.cfg && e.cfg.paper) || S.bk.paper,
      p = el("div", "page " + side + " k-" + pp),
      b = el("div", "pb p-" + pp),
      bg = bgEl(e && e.cfg && e.cfg.bg !== undefined ? e.cfg.bg : S.bk.bg);
    if (bg) p.appendChild(bg);
    p.appendChild(b);
    // Contenido de la página: fecha, título, subtítulo y texto (si no se está escribiendo en ella).
    if (e) {
      if (!(e.cfg && e.cfg.nodate)) b.appendChild(el("div", "tx dt", fmt(e.d)));
      if (e.ti) b.appendChild(el("div", "tx tt", e.ti));
      if (e.st) b.appendChild(el("div", "tx dt", e.st));
      if (!ed0 && e.t) b.appendChild(el("div", "tx", e.t));
      var ph =
        e.photos && e.photos.length
          ? e.photos
          : ok(e.img)
            ? [{ u: e.img, x: 5, y: 10, w: 40, r: -1.4 }]
            : [];
      // Fotografías: las «b» van detrás del texto y las «f» por delante.
      ["b", "f"].forEach(function (L2) {
        var g = ph.filter(function (q) {
          return (q.l === "f" ? "f" : "b") === L2;
        });
        if (!g.length) return;
        var f = el("div", "fig");
        g.forEach(function (q) {
          f.appendChild(phEl(q));
        });
        if (L2 === "b") p.insertBefore(f, b);
        else p.appendChild(f);
      });
      p.appendChild(el("div", "no", String(k + 1)));
      // Si el día está finalizado y esta es su última página, muestra «fin del día».
      var nx = S.E[k + 1];
      if ((S.bk.done_days || []).indexOf(e.d) > -1 && (!nx || nx.d !== e.d))
        p.appendChild(el("div", "fin", "fin del día"));
      if (!ov && S.mine && !S.bk.closed)
        p.appendChild(
          btn("ed", "editar", async function (ev) {
            ev.stopPropagation();
            await flushLive();
            openEd(k);
          }),
        );
    }
    // Si la página es editable, se añade el cuadro donde escribir.
    if (ed0) b.appendChild(liveTa(k, e));
    if (ed0 && !e)
      p.appendChild(
        btn("ed", "editar", async function (ev) {
          ev.stopPropagation();
          var ne =
            S.E[k] ||
            (S.E[k] = {
              id: null,
              d: today(),
              ti: "",
              st: "",
              t: (b.querySelector("textarea") || {}).value || "",
              img: null,
              photos: [],
              cfg: { nodate: true },
            });
          await push(ne);
          await flushLive();
          openEd(k);
        }),
      );
    return p;
  }
  // Dibuja la pantalla del lector: portada, libro (una o dos páginas), barra de navegación
  // y barra inferior (biblioteca, índice, buscar, compartir, nueva página, ajustes).
  // También conecta el clic en los bordes y el deslizamiento con el dedo para pasar de página.
  function mount() {
    root.replaceChildren();
    var cv = hx(S.bk.cover, "#0b0b0b");
    stage = el("div", "stage" + (single ? " one" : ""));
    cover = btn("cover", null, function () {
      snd("open");
      stage.classList.add("open");
      bar.hidden = false;
      hint.hidden = true;
    });
    var book = el("div", "book");
    spread = el("div", "spread");
    L = el("div", "slot");
    R = el("div", "slot");
    cover.setAttribute("aria-label", "Abrir «" + S.bk.title + "»");
    cover.style.color = tc(cv);
    var ct = el("span", "ct", S.bk.title);
    ct.style.zoom = tfit(S.bk.title);
    cover.append(
      ct,
      el("span", "ca", S.bk.author),
      el("span", "cy", String(S.bk.year)),
    );
    spread.append(L, R);
    book.appendChild(spread);
    stage.append(book, cover);
    hint = el(
      "p",
      "hint",
      S.bk.closed
        ? "Libro cerrado · solo lectura. Toca para abrir."
        : "Toca para abrir",
    );
    bar = el("div", "bar");
    bar.hidden = true;
    prev = btn(null, "‹ anterior", function () {
      go(-1);
    });
    cnt = el("span");
    next = btn(null, "siguiente ›", function () {
      go(1);
    });
    bar.append(prev, cnt, next);
    var b2 = el("div", "bar"),
      ed = S.mine && !S.bk.closed;
    if (S.mine || S.B.length > 1)
      b2.appendChild(
        btn(null, "‹ biblioteca", async function () {
          await flushLive();
          snd("close");
          library();
        }),
      );
    else {
      var a = el(
        "a",
        "acc",
        S.user ? "ir a mi diario" : "crear mi propio diario",
      );
      a.href = base();
      b2.appendChild(a);
    }
    // Barra sencilla: biblioteca, página nueva y «más ⋯»; lo demás va dentro del menú.
    var mo = el("div", "bar more"),
      mbtn = btn(null, "más ⋯", function () {
        snd("tap");
        mo.hidden = !mo.hidden;
        mbtn.setAttribute("aria-expanded", String(!mo.hidden));
      });
    mo.hidden = true;
    mbtn.setAttribute("aria-expanded", "false");
    mo.append(btn(null, "índice", openIndex), btn(null, "buscar", openSearch));
    if (S.mine)
      mo.appendChild(
        btn(null, "compartir", function () {
          openShare(S.bk);
        }),
      );
    mo.appendChild(btn(null, "apariencia", openLook));
    if (S.mine)
      mo.appendChild(
        btn(null, "pdf", function (ev) {
          exportPdf(S.bk, ev.currentTarget);
        }),
      );
    if (ed) {
      b2.append(btn("acc", "+ nueva página", newPage), mbtn);
      mo.appendChild(
        btn(null, "ajustes del libro", function () {
          openBookEd(S.bk);
        }),
      );
    } else {
      b2.appendChild(mbtn);
      if (S.bk.closed) b2.appendChild(el("span", null, "libro cerrado"));
    }
    if (ed) {
      var sv = el("span", "sv");
      sv.id = "svs";
      sv.setAttribute("aria-live", "polite");
      b2.appendChild(sv);
    }
    FW = el("div");
    FW.style.position = "relative";
    var inn = el("div");
    inn.appendChild(stage);
    FW.appendChild(inn);
    root.append(FW, hint, bar, b2, mo);
    fitStage();
    // Clic en el lado izquierdo = página anterior; en el derecho = siguiente.
    spread.onclick = function (ev) {
      if (ev.target.closest("button,textarea")) return;
      var r = spread.getBoundingClientRect(),
        x = (ev.clientX - r.left) / r.width;
      go(single ? (x < 0.3 ? -1 : 1) : x < 0.5 ? -1 : 1);
    };
    // Deslizar el dedo más de 50 px cambia de página (se ignora si el dedo empieza sobre el texto).
    var tx0 = null;
    spread.addEventListener(
      "touchstart",
      function (ev) {
        tx0 = ev.target.closest("textarea") ? null : ev.touches[0].clientX;
      },
      { passive: true },
    );
    spread.addEventListener("touchend", function (ev) {
      if (tx0 == null) return;
      var dx = ev.changedTouches[0].clientX - tx0;
      tx0 = null;
      if (Math.abs(dx) > 50) {
        ev.preventDefault();
        go(dx < 0 ? 1 : -1);
      }
    });
  }
  // Vuelve a dibujar el lector manteniendo la página actual (tras cambiar ajustes del libro).
  function remount() {
    var k = i;
    mount();
    theme(S.bk);
    i = Math.min(align(k), last());
    slots();
    stage.classList.add("open");
    bar.hidden = false;
    hint.hidden = true;
  }
  // Salta a la página k, abriendo el libro si aún estaba con la portada cerrada.
  function jump(k) {
    if (!stage.classList.contains("open")) {
      stage.classList.add("open");
      bar.hidden = false;
      hint.hidden = true;
    }
    i = align(k);
    slots();
  }
  // Finaliza o reabre un día: tras finalizarlo, la siguiente página nueva será de otra fecha.
  async function finishDay(d) {
    d = d || pageDay();
    var dn = (S.bk.done_days || []).slice();
    if (dn.indexOf(d) > -1) {
      if (
        !confirm(
          "El " +
            fmt(d).toLowerCase() +
            " ya está finalizado. ¿Quieres reabrirlo?",
        )
      )
        return false;
      dn = dn.filter(function (x) {
        return x !== d;
      });
    } else if (
      !confirm(
        "¿Finalizar " +
          fmt(d).toLowerCase() +
          "? La siguiente página que crees será de otra fecha. Podrás seguir consultando y editando este día.",
      )
    )
      return false;
    var r = await sb
      .from("books")
      .update({ done_days: dn })
      .eq("id", S.bk.id)
      .select("*")
      .single();
    if (r.error) {
      alert("No se pudo guardar.");
      return false;
    }
    setBk(r.data);
    slots();
    return true;
  }

  /* ---------- índice y búsqueda ---------- */
  // Ventana con el índice: lista las páginas que tienen título o subtítulo.
  function openIndex() {
    var m = modal(),
      ix = el("div", "idx"),
      n = 0;
    S.E.forEach(function (e, k) {
      if (!e.ti && !e.st) return;
      n++;
      var b = btn(null, null, function () {
          m.ov.remove();
          jump(k);
        }),
        l = el("span", "ixl");
      if (e.ti) l.appendChild(el("span", "it", e.ti));
      if (e.st) l.appendChild(el("span", "is", e.st));
      b.append(l, el("span", "a", e.cfg && e.cfg.nodate ? "" : fmt(e.d)));
      ix.appendChild(b);
    });
    m.bx.append(
      el("h2", null, "Índice"),
      n
        ? ix
        : el(
            "p",
            "fmsg",
            "Aún no hay títulos. Añádelos desde «editar» en cada página.",
          ),
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
  }
  // Ventana de búsqueda en el libro actual (texto, títulos y subtítulos), con espera de 0,3 s al escribir.
  function openSearch() {
    var m = modal(),
      q = el("input"),
      res = el("div", "idx"),
      fm = el("p", "fmsg"),
      tm,
      seq = 0;
    q.type = "search";
    q.placeholder = "Palabra, frase o título…";
    q.setAttribute("aria-label", "Buscar en este libro");
    q.oninput = function () {
      clearTimeout(tm);
      tm = setTimeout(run, 300);
    };
    // Lanza la búsqueda en Supabase. «seq» descarta respuestas viejas si ya se escribió otra cosa.
    async function run() {
      var s = q.value
          .trim()
          .replace(/[%,()*\\_"]/g, " ")
          .trim(),
        my = ++seq;
      res.replaceChildren();
      if (s.length < 2) {
        fm.textContent = "";
        return;
      }
      fm.textContent = "Buscando…";
      var r = await sb
        .from("entries")
        .select("id,d,ti,st,t")
        .eq("book_id", S.bk.id)
        .or(
          't.ilike."%' + s + '%",ti.ilike."%' + s + '%",st.ilike."%' + s + '%"',
        )
        .order("d")
        .limit(50);
      if (my !== seq) return;
      if (r.error) {
        fm.textContent = "No se pudo buscar.";
        return;
      }
      fm.textContent = r.data.length
        ? r.data.length + (r.data.length === 1 ? " resultado" : " resultados")
        : "Sin resultados.";
      r.data.forEach(function (e) {
        var k = S.E.findIndex(function (x) {
            return x.id === e.id;
          }),
          x = (e.t || "").toLowerCase().indexOf(s.toLowerCase()),
          sn =
            x < 0
              ? e.ti || e.st || ""
              : (x > 25 ? "…" : "") +
                e.t.slice(Math.max(0, x - 25), x + 55).replace(/\s+/g, " ") +
                "…",
          b = btn(null, null, function () {
            m.ov.remove();
            if (k > -1) jump(k);
          }),
          l = el("span", "ixl");
        l.append(el("span", "a", fmt(e.d)), el("span", null, sn));
        b.append(l, el("span", "a", "p. " + (k + 1)));
        res.appendChild(b);
      });
    }
    m.bx.append(
      el("h2", null, "Buscar"),
      q,
      fm,
      res,
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
    q.focus();
  }

  /* ---------- ventanas ---------- */
  // Crea una ventana emergente (fondo + caja) que se cierra con Escape. Devuelve ov (fondo) y bx (caja).
  function modal() {
    var ov = el("div", "ov"),
      bx = el("div", "box");
    bx.setAttribute("role", "dialog");
    bx.setAttribute("aria-modal", "true");
    ov.appendChild(bx);
    root.appendChild(ov);
    ov.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && !ov.nox) ov.remove();
    });
    return { ov: ov, bx: bx };
  }
  // Fila de botones de selección única: marca el valor elegido y lo guarda en p[key].
  function pick(p, key, vals, mk) {
    var row = el("div", "row"),
      bs = [];
    vals.forEach(function (v) {
      var b = mk(v);
      b.type = "button";
      b.setAttribute("aria-pressed", p[key] === v);
      b.onclick = function () {
        p[key] = v;
        bs.forEach(function (x) {
          x.setAttribute("aria-pressed", x === b);
        });
      };
      bs.push(b);
      row.appendChild(b);
    });
    return { row: row, bs: bs };
  }
  // Ventana para crear un libro (b = null) o cambiar sus ajustes: título, autor, año,
  // portada, papel, letra y tinta. También permite eliminar el libro (con doble confirmación).
  function openBookEd(b) {
    var neu = !b,
      p = Object.assign(
        {
          title: "",
          author: "",
          year: YEAR,
          cover: "#0b0b0b",
          paper: "lined",
          font: "Caveat",
          ink: "#243044",
        },
        b || {},
      ),
      m = modal(),
      fm = el("p", "fmsg"),
      tt = el("input"),
      au = el("input"),
      yr = el("input"),
      fs = el("select"),
      cc = el("input"),
      ci = el("input");
    tt.type = au.type = "text";
    tt.maxLength = au.maxLength = 40;
    tt.value = p.title;
    au.value = p.author || "";
    au.placeholder = "Cualquier nombre o seudónimo";
    yr.type = "number";
    yr.min = 1900;
    yr.max = 2200;
    yr.value = p.year;
    Object.keys(FONTS).forEach(function (f) {
      var o = el("option", null, FNAMES[f]);
      o.value = f;
      if (p.font === f) o.selected = true;
      fs.appendChild(o);
    });
    fs.onchange = function () {
      p.font = fs.value;
    };
    // Fábrica de botones redondos de color para elegir portada o tinta.
    function sw(l) {
      return function (v) {
        var x = el("button", "sw");
        x.style.background = v;
        x.setAttribute("aria-label", l + " " + v);
        return x;
      };
    }
    var cv = pick(p, "cover", COV, sw("Portada")),
      ik = pick(p, "ink", INK2, sw("Tinta")),
      pp = pick(p, "paper", Object.keys(PAPERS), function (v) {
        return el("button", "seg", PAPERS[v]);
      });
    cc.type = ci.type = "color";
    cc.value = hx(p.cover, "#0b0b0b");
    ci.value = hx(p.ink, "#243044");
    cc.setAttribute("aria-label", "Otro color de portada");
    ci.setAttribute("aria-label", "Otro color de tinta");
    // Los selectores de color libres desmarcan los colores predefinidos.
    cc.oninput = function () {
      p.cover = cc.value;
      cv.bs.forEach(function (x) {
        x.setAttribute("aria-pressed", false);
      });
    };
    ci.oninput = function () {
      p.ink = ci.value;
      ik.bs.forEach(function (x) {
        x.setAttribute("aria-pressed", false);
      });
    };
    cv.row.appendChild(cc);
    ik.row.appendChild(ci);
    var sv = btn("pri", "Guardar"),
      cx = btn(null, "Cancelar", function () {
        m.ov.remove();
      }),
      dx = btn(null, "Eliminar libro"),
      row = el("div", "row");
    dx.hidden = neu;
    // Guardar: valida el año y crea o actualiza el libro en Supabase.
    sv.onclick = async function () {
      var y = parseInt(yr.value, 10);
      if (!(y >= 1900 && y <= 2200)) {
        fm.textContent = "Elige un año entre 1900 y 2200 (puede ser futuro).";
        return;
      }
      sv.disabled = true;
      fm.textContent = "Guardando…";
      var f = {
          title: tt.value.trim() || "Sin título",
          author: au.value.trim(),
          year: y,
          cover: hx(p.cover, "#0b0b0b"),
          paper: p.paper,
          font: p.font,
          ink: hx(p.ink, "#243044"),
        },
        r = neu
          ? await sb
              .from("books")
              .insert(Object.assign({ user_id: S.user.id }, f))
              .select("*")
              .single()
          : await sb
              .from("books")
              .update(f)
              .eq("id", b.id)
              .select("*")
              .single();
      if (r.error) {
        fm.textContent = "No se pudo guardar.";
        sv.disabled = false;
        return;
      }
      m.ov.remove();
      if (neu) {
        snd("new");
        S.B.push(r.data);
        library();
      } else {
        setBk(r.data);
        if (stage) remount();
        else library();
      }
    };
    // Eliminar libro: pide dos confirmaciones y borra el libro con todas sus páginas.
    dx.onclick = async function () {
      if (
        !confirm(
          "¿Eliminar «" +
            b.title +
            "» con todas sus páginas? No se puede deshacer.",
        ) ||
        !confirm(
          "Última confirmación: se borrará todo el contenido de este libro.",
        )
      )
        return;
      var r = await sb.from("books").delete().eq("id", b.id);
      if (r.error) {
        fm.textContent = "No se pudo eliminar.";
        return;
      }
      snd("crumple");
      S.B = S.B.filter(function (x) {
        return x.id !== b.id;
      });
      m.ov.remove();
      library();
    };
    row.append(sv, cx, dx);
    m.bx.append(
      el("h2", null, neu ? "Nuevo libro" : "Ajustes del libro"),
      lab("Título", tt),
      lab("Autor", au),
      lab("Año (pasado, actual o futuro)", yr),
      lab("Color de portada", cv.row),
      lab("Papel", pp.row),
      lab("Letra", fs),
      lab("Color de tinta", ik.row),
      fm,
      row,
    );
    tt.focus();
  }

  /* ---------- editor de páginas con guardado automático ---------- */
  // Editor completo de una página (ventana): fecha, título, subtítulo, texto, fotografías
  // y fondo, con guardado automático. k = índice de la página (null = nueva); pre = datos iniciales.
  // Variables de estado: dirty (hay cambios), saving (guardando), conflict (otro dispositivo la cambió),
  // carry (texto sobrante que pasará a páginas nuevas).
  function openEd(k, pre) {
    var cur = k == null ? null : S.E[k],
      bid = S.bk.id,
      key = "pd:" + (cur ? cur.id : "n" + bid),
      m = modal(),
      mir = el("div", "tx"),
      e = cur
        ? Object.assign({}, cur)
        : Object.assign(
            {
              id: null,
              d: nextDate(),
              ti: "",
              st: "",
              t: "",
              img: null,
              updated_at: null,
            },
            pre || {},
          ),
      dirty = false,
      saving = false,
      conflict = false,
      tm = null,
      rt = null,
      carry = "",
      lastId = null;
    m.ov.nox = true;
    mir.style.cssText =
      "position:absolute;visibility:hidden;left:0;top:0;pointer-events:none";
    root.appendChild(mir);
    // dr: borrador guardado en el dispositivo; se usa si es más reciente que lo guardado en el servidor.
    //     // Debajo se normalizan las fotos antiguas al formato actual.
    var dr = pre ? null : ld(key);
    e.photos = (e.photos || []).map(function (q) {
      return q.m
        ? Object.assign({}, q)
        : Object.assign({}, q, { m: 1, y: (384 + (+q.y || 0) * 2.56) / 6.8 });
    });
    e.cfg = Object.assign({}, e.cfg || {});
    if (!e.photos.length && ok(e.img)) {
      e.photos = [{ u: e.img, x: 5, y: 58, w: 40, r: -1.4, m: 1, l: "b" }];
      e.img = null;
    }
    if (dr && (!cur || dr.ts > Date.parse(cur.updated_at))) {
      e.d = dr.d || e.d;
      e.ti = dr.ti || "";
      e.st = dr.st || "";
      e.t = dr.t || "";
      e.photos = dr.photos || [];
      e.cfg = dr.cfg || {};
      e.img = null;
      dirty = true;
    }
    var d = el("input"),
      ti = el("input"),
      st = el("input"),
      t = el("textarea"),
      f = el("input"),
      pv = el("img", "pv"),
      qi = btn(null, "Quitar fotografía"),
      fm = el("p", "fmsg"),
      cap = el("p", "cap"),
      row = el("div", "row"),
      bdone = btn("pri", "Listo"),
      fd = btn(null, "Finalizar el día"),
      np = btn(null, "Página nueva"),
      rm = btn(null, "Borrar página");
    d.type = "date";
    d.value = e.d;
    ti.type = st.type = "text";
    ti.maxLength = 60;
    st.maxLength = 80;
    ti.placeholder = "Título (opcional)";
    st.placeholder = "Subtítulo (opcional)";
    ti.value = e.ti || "";
    st.value = e.st || "";
    t.value = e.t || "";
    t.placeholder = "Escribe tu pensamiento…";
    f.type = "file";
    f.accept = "image/*";
    pv.alt = "";
    fm.setAttribute("aria-live", "polite");
    rm.hidden = !e.id;
    // Muestra un mensaje de estado dentro del editor.
    function stat(s) {
      fm.textContent = s;
    }
    // Cuenta cuántos renglones de 32 px ocupa el texto s en un ancho w (mide con un elemento invisible).
    function nl(s, w, c) {
      if (!s) return 0;
      mir.className = "tx" + (c ? " " + c : "");
      mir.style.width = w + "px";
      mir.textContent = s + "\u200b";
      return Math.round(mir.getBoundingClientRect().height / 32);
    }
    // Calcula el espacio de la hoja: ancho útil, renglones libres sin contar fecha, título ni subtítulo.
    function avail() {
      var G = geo(),
        r = { width: G.pw },
        w = G.w,
        tot = G.n,
        dl = e.cfg.nodate ? 0 : nl(fmt(e.d), w, "dt");
      return {
        pw: r.width,
        w: w,
        plain: tot - dl,
        free: tot - dl - nl(e.ti, w, "tt") - nl(e.st, w, "dt"),
      };
    }
    // Busca por bisección dónde cortar el texto s para que quepa en «free» renglones,
    //       // cortando preferiblemente en un espacio o salto de línea.
    function cut(s, w, free) {
      var lo = 0,
        hi = s.length;
      while (lo < hi) {
        var mid = (lo + hi + 1) >> 1;
        if (nl(s.slice(0, mid), w) <= free) lo = mid;
        else hi = mid - 1;
      }
      if (lo < s.length) {
        var c = Math.max(s.lastIndexOf(" ", lo), s.lastIndexOf("\n", lo));
        if (c > 0 && c < lo && lo - c < 30) lo = c + 1;
      }
      return lo;
    }
    // typed: true si el último cambio fue escrito a mano (no pegado); full: la página está llena.
    var typed = false,
      full = false;
    // Recorta el texto a lo que cabe en la página; si fue un pegado, el sobrante se guarda en «carry»
    //       // para repartirlo en páginas nuevas al terminar.
    function fit(nt) {
      var a = avail(),
        s = t.value;
      if (!nt && nl(s, a.w) > a.free) {
        var lo = cut(s, a.w, Math.max(a.free, 0));
        if (!typed) carry += s.slice(lo);
        s = s.slice(0, lo);
        t.value = s;
      }
      e.t = s;
      // Renglones que quedan libres; actualiza el aviso («Casi llena», «Página llena»…) y el botón de página nueva.
      var left = a.free - nl(s, a.w);
      full = left <= 0;
      cap.textContent = carry
        ? "La página está llena: el resto del texto pasará a una página nueva."
        : left <= 0
          ? "Página llena. Para seguir escribiendo, pasa a la página siguiente."
          : left <= 3
            ? "Casi llena · quedan " +
              left +
              (left === 1 ? " renglón" : " renglones")
            : left + " renglones libres";
      np.textContent =
        carry || left <= 3 ? "Seguir en la página siguiente" : "Página nueva";
      np.classList.toggle("pri", full || !!carry);
    }
    // Marca la página como modificada: guarda una copia en el dispositivo y programa el guardado a los 0,9 s.
    function touch() {
      dirty = true;
      sd(key, {
        ts: Date.now(),
        d: e.d,
        ti: e.ti,
        st: e.st,
        t: e.t,
        photos: e.photos,
        cfg: e.cfg,
      });
      stat("Sin guardar…");
      clearTimeout(tm);
      tm = setTimeout(save, 900);
    }
    // Guarda la página en Supabase (crea o actualiza). Detecta conflictos con otros dispositivos
    //       // y, si falla la conexión, reintenta solo a los 8 s.
    async function save() {
      if (saving || conflict || !dirty) return;
      if (!e.id && !e.t && !e.ti && !e.st && !e.photos.length) {
        dirty = false;
        stat("");
        return;
      }
      saving = true;
      dirty = false;
      stat("Guardando…");
      clearTimeout(rt);
      var row2 = {
          d: e.d,
          ti: e.ti || null,
          st: e.st || null,
          t: e.t || "",
          img: e.img,
          photos: e.photos,
          cfg: e.cfg,
          updated_at: new Date().toISOString(),
        },
        r;
      try {
        if (e.id) {
          r = await sb
            .from("entries")
            .update(row2)
            .eq("id", e.id)
            .eq("updated_at", e.updated_at)
            .select("id,updated_at");
          if (r.error) throw r.error;
          if (!r.data.length) {
            conflict = true;
            saving = false;
            stat(
              "Conflicto: esta página cambió en otro dispositivo. Tu texto sigue guardado aquí; reabre el libro para ver la versión más reciente.",
            );
            return;
          }
          e.updated_at = r.data[0].updated_at;
        } else {
          r = await sb
            .from("entries")
            .insert(Object.assign({ user_id: S.user.id, book_id: bid }, row2))
            .select("id,updated_at")
            .single();
          if (r.error) throw r.error;
          var old = key;
          e.id = r.data.id;
          e.updated_at = r.data.updated_at;
          key = "pd:" + e.id;
          if (!dirty) sd(old, null);
          else sd(key, ld(old));
          rm.hidden = false;
        }
        saving = false;
        if (dirty) {
          save();
          return;
        }
        sd(key, null);
        stat("Guardado");
      } catch (x) {
        saving = false;
        dirty = true;
        stat(
          "Error al guardar. Tu texto está a salvo en este dispositivo; se reintentará solo.",
        );
        rt = setTimeout(save, 8000);
      }
    }
    // Espera a que termine cualquier guardado en curso y guarda lo pendiente.
    async function flush() {
      clearTimeout(tm);
      while (saving) await sleep(80);
      await save();
      while (saving) await sleep(80);
    }
    // Reparte el texto sobrante (de un pegado largo) en páginas nuevas del mismo día, una tras otra.
    async function spill(s) {
      var a = avail(),
        free = a.plain;
      s = s.replace(/^\s+/, "");
      while (s) {
        var n = nl(s, a.w) <= free ? s.length : Math.max(cut(s, a.w, free), 1),
          r = await sb
            .from("entries")
            .insert({
              user_id: S.user.id,
              book_id: bid,
              d: e.d,
              t: s.slice(0, n).replace(/\s+$/, ""),
            })
            .select("id")
            .single();
        if (r.error) throw r.error;
        lastId = r.data.id;
        s = s.slice(n).replace(/^\s+/, "");
      }
    }
    // Limpia temporizadores, avisos del navegador y el elemento de medición al cerrar el editor.
    function cleanup() {
      clearTimeout(tm);
      clearTimeout(rt);
      removeEventListener("online", onl);
      removeEventListener("beforeunload", bu);
      mir.remove();
    }
    // Al volver la conexión reintenta guardar; al cerrar la pestaña con cambios pendientes, avisa.
    var onl = function () {
        clearTimeout(rt);
        save();
      },
      bu = function (ev) {
        if (dirty || saving) {
          ev.preventDefault();
          ev.returnValue = "";
        }
      };
    addEventListener("online", onl);
    addEventListener("beforeunload", bu);
    // Redibuja la vista previa de las fotografías.
    function show() {
      drawPh();
    }
    // «Listo»: guarda, reparte el texto sobrante en páginas nuevas, cierra el editor y recarga el libro.
    async function done() {
      bdone.disabled = true;
      await flush();
      if (dirty || conflict) {
        if (
          !confirm(
            "No se pudo guardar. Tu texto queda en este dispositivo. ¿Salir de todos modos?",
          )
        ) {
          bdone.disabled = false;
          return;
        }
      } else if (carry) {
        try {
          await spill(carry);
          carry = "";
        } catch (x) {
          stat("No se pudo crear la página nueva. Inténtalo de nuevo.");
          bdone.disabled = false;
          return;
        }
      }
      cleanup();
      m.ov.remove();
      await reload(lastId || e.id);
    }
    // Cambios en fecha, título y subtítulo: recalculan el espacio y programan el guardado.
    d.onchange = function () {
      e.d = d.value || today();
      fit();
      touch();
    };
    ti.oninput = function () {
      e.ti = ti.value;
      fit();
      touch();
    };
    st.oninput = function () {
      e.st = st.value;
      fit();
      touch();
    };
    // Con la página llena se bloquea escribir más, pero se permite pegar (el sobrante irá a otra página).
    t.onbeforeinput = function (ev) {
      var ty = ev.inputType || "";
      if (full && ty.indexOf("insert") === 0 && !/Paste|Drop/.test(ty))
        ev.preventDefault();
    };
    // Al escribir: distingue entre teclear y pegar para decidir si se descarta o se reparte el exceso.
    t.oninput = function (ev) {
      var ty = (ev && ev.inputType) || "";
      typed = ty.indexOf("insert") === 0 && !/Paste|Drop/.test(ty);
      fit();
      typed = false;
      touch();
    };
    // Subir una fotografía: se reduce, se sube a Supabase y se añade a la página (máximo 6).
    f.onchange = async function () {
      var file = f.files[0];
      if (!file) return;
      if (e.photos.length >= 6) {
        stat("Máximo 6 fotografías por página.");
        f.value = "";
        return;
      }
      stat("Subiendo fotografía…");
      try {
        var blob = await shrink(file),
          path =
            S.user.id +
            "/" +
            (crypto.randomUUID ? crypto.randomUUID() : Date.now()) +
            ".jpg",
          up = await sb.storage
            .from("diary")
            .upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        e.photos.push({
          u: sb.storage.from("diary").getPublicUrl(path).data.publicUrl,
          x: 5,
          y: 20,
          w: 40,
          r: 0,
          m: 1,
          l: "b",
        });
        snd("photo");
        sel = e.photos.length - 1;
        show();
        fit();
        touch();
      } catch (x) {
        stat("No se pudo subir la fotografía.");
      }
      f.value = "";
    };
    // Quitar la fotografía seleccionada (con confirmación).
    qi.onclick = function () {
      if (sel < 0 || !confirm("¿Quitar esta fotografía de la página?")) return;
      snd("crumple");
      e.photos.splice(sel, 1);
      sel = -1;
      drawPh();
      fit();
      touch();
    };
    // Botones del editor: Listo, Finalizar el día, Página nueva y Borrar página.
    bdone.onclick = done;
    // Finalizar el día: guarda, marca el día como cerrado y sale del editor.
    fd.onclick = async function () {
      await flush();
      if (dirty || conflict) return;
      if (await finishDay(e.d)) done();
    };
    // Página nueva / seguir en la siguiente: guarda, reparte el sobrante y abre el editor de la página siguiente.
    np.onclick = async function () {
      np.disabled = true;
      await flush();
      if (dirty || conflict) {
        np.disabled = false;
        return;
      }
      try {
        if (carry) {
          await spill(carry);
          carry = "";
        }
      } catch (x) {
        stat("No se pudo crear la página.");
        np.disabled = false;
        return;
      }
      var d0 = e.d,
        id = lastId;
      cleanup();
      m.ov.remove();
      await reload(id || e.id);
      if (id) {
        var kk = S.E.findIndex(function (x) {
          return x.id === id;
        });
        if (kk > -1) openEd(kk);
      } else openEd(null, { d: d0 });
    };
    // Borrar la página (con confirmación) y recargar el libro.
    rm.onclick = async function () {
      if (!confirm("¿Borrar esta página? No se puede deshacer.")) return;
      clearTimeout(tm);
      dirty = false;
      while (saving) await sleep(80);
      if (e.id) {
        var r = await sb.from("entries").delete().eq("id", e.id);
        if (r.error) {
          stat("No se pudo borrar.");
          return;
        }
      }
      snd("crumple");
      sd(key, null);
      cleanup();
      m.ov.remove();
      await reload(null);
    };
    // Controles de las fotografías: pts = punteros activos (arrastrar, pellizcar); sel = foto seleccionada;
    //     // tamaño, giro, capa (delante/detrás), mover a otra página y fondo de la página.
    var pts = {},
      bs = {},
      pvb = el("div", "pvb"),
      pvbox = el("div", "pvbox"),
      sel = -1,
      ctl = el("div", "row"),
      sz = el("input"),
      rz = el("input"),
      fr = btn(null, "Al frente"),
      lyr = btn(null, "Detrás del texto"),
      mv = btn(null, "A otra página"),
      d1 = el("details"),
      d2 = el("details"),
      bgc = null,
      bp = el("div", "bgp"),
      bf = el("input"),
      sc = el("select"),
      ps = el("select"),
      sl = {},
      ba = btn(null, "Aplicar fondo"),
      bq = btn(null, "Quitar fondo"),
      bh = btn(null, "Usar el del libro"),
      br = el("div", "row");
    sz.type = rz.type = "range";
    sz.min = 15;
    sz.max = 90;
    rz.min = -180;
    rz.max = 180;
    sz.setAttribute("aria-label", "Tamaño");
    rz.setAttribute("aria-label", "Giro");
    // Guarda la posición, tamaño y giro de la foto al empezar un gesto, para calcular el cambio.
    function rb(q) {
      var k = Object.keys(pts),
        p = pts[k[0]] || [0, 0];
      bs = { x: q.x, y: q.y, w: q.w, r: q.r, sx: p[0], sy: p[1] };
    }
    // Selecciona la foto n: la resalta y muestra sus controles (tamaño, giro, capa).
    function selPh(n) {
      sel = n;
      Array.prototype.forEach.call(pvb.children, function (c, k) {
        c.style.outline = k === n ? "2px solid var(--accent)" : "";
        c.style.touchAction = k === n ? "none" : "auto";
      });
      var q = e.photos[n];
      ctl.hidden = !q;
      if (q) {
        sz.value = q.w;
        rz.value = q.r;
        lyr.textContent =
          q.l === "f" ? "Delante del texto" : "Detrás del texto";
      }
    }
    // Coloca la foto dentro de la hoja, sin dejar que se salga de los bordes.
    function place(q, im) {
      var h = (im.offsetHeight / pvb.offsetHeight) * 100;
      q.x = cl(q.x, 0, 100 - q.w);
      q.y = cl(q.y, 0, Math.max(0, 100 - h));
      im.style.left = q.x + "%";
      im.style.top = q.y + "%";
    }
    // Dibuja la vista previa de la página con sus fotos, que se pueden arrastrar, girar y cambiar de tamaño.
    function drawPh() {
      pvbox.replaceChildren();
      pvbox.hidden = !e.photos.length;
      if (!e.photos.length) {
        sel = -1;
        ctl.hidden = true;
        return;
      }
      var k2 = Math.min(
          1,
          (m.bx.clientWidth - 40) / 440 || 1,
          (innerHeight * 0.6) / 680,
        ),
        wr = el("div"),
        pg = page(0, "r", Object.assign({}, e, { photos: [], img: null }));
      pvbox.style.height = 680 * k2 + "px";
      pvbox.style.width = 440 * k2 + "px";
      pvbox.style.margin = "0 auto";
      wr.style.cssText =
        "position:absolute;left:0;top:0;width:440px;height:680px;transform-origin:0 0;transform:scale(" +
        k2 +
        ")";
      pg.style.pointerEvents = "none";
      wr.appendChild(pg);
      pvbox.appendChild(wr);
      pvb = el("div", "fig");
      pvb.style.pointerEvents = "auto";
      pg.appendChild(pvb);
      if (sel < 0 && e.photos.length === 1) sel = 0;
      e.photos.forEach(function (q, n) {
        var im = phEl(q);
        im.style.pointerEvents = "auto";
        if (q.l !== "f") im.style.mixBlendMode = "multiply";
        im.style.cursor = "move";
        // Gestos sobre la foto: un dedo la arrastra; dos dedos la agrandan y la giran.
        im.onpointerdown = function (ev) {
          if (sel !== n) selPh(n);
          im.setPointerCapture(ev.pointerId);
          pts[ev.pointerId] = [ev.clientX, ev.clientY];
          rb(q);
        };
        im.onpointermove = function (v) {
          if (!pts[v.pointerId]) return;
          pts[v.pointerId] = [v.clientX, v.clientY];
          var k = Object.keys(pts),
            r = pvb.getBoundingClientRect();
          if (k.length > 1) {
            var p1 = pts[k[0]],
              p2 = pts[k[1]],
              dd = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]),
              an = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
            if (!bs.d) {
              bs.d = dd;
              bs.a = an;
            }
            q.w = cl((bs.w * dd) / bs.d, 15, 90);
            q.r = cl(
              Math.round(bs.r + ((an - bs.a) * 180) / Math.PI),
              -180,
              180,
            );
            im.style.width = q.w + "%";
            im.style.transform = "rotate(" + q.r + "deg)";
          } else if (
            Math.hypot(v.clientX - bs.sx, v.clientY - bs.sy) > 3 ||
            bs.mv
          ) {
            bs.mv = 1;
            q.x = bs.x + ((v.clientX - bs.sx) / r.width) * 100;
            q.y = bs.y + ((v.clientY - bs.sy) / r.height) * 100;
          }
          place(q, im);
          sz.value = q.w;
          rz.value = q.r;
        };
        im.onpointerup = im.onpointercancel = function (v) {
          delete pts[v.pointerId];
          var mv = bs.mv;
          rb(q);
          if (!Object.keys(pts).length && mv) touch();
        };
        pvb.appendChild(im);
      });
      selPh(sel < e.photos.length ? sel : -1);
    }
    // Controles de la foto seleccionada: tamaño, giro, capa (delante/detrás del texto) y orden.
    sz.oninput = function () {
      var q = e.photos[sel];
      if (!q) return;
      q.w = +sz.value;
      var im = pvb.children[sel];
      im.style.width = q.w + "%";
      place(q, im);
      touch();
    };
    rz.oninput = function () {
      var q = e.photos[sel];
      if (!q) return;
      q.r = +rz.value;
      pvb.children[sel].style.transform = "rotate(" + q.r + "deg)";
      touch();
    };
    lyr.onclick = function () {
      var q = e.photos[sel];
      if (!q) return;
      q.l = q.l === "f" ? "b" : "f";
      drawPh();
      touch();
    };
    fr.onclick = function () {
      if (sel < 0) return;
      e.photos.push(e.photos.splice(sel, 1)[0]);
      sel = e.photos.length - 1;
      drawPh();
      touch();
    };
    // «A otra página»: crea una página nueva del mismo día con esta foto y la quita de la actual.
    mv.onclick = async function () {
      if (sel < 0) return;
      await flush();
      var q = Object.assign({}, e.photos[sel], { x: 5, y: 5 }),
        r = await sb
          .from("entries")
          .insert({
            user_id: S.user.id,
            book_id: bid,
            d: e.d,
            t: "",
            photos: [q],
          })
          .select("id")
          .single();
      if (r.error) {
        stat("No se pudo mover la fotografía.");
        return;
      }
      e.photos.splice(sel, 1);
      sel = -1;
      drawPh();
      fit();
      touch();
      stat("Fotografía movida a una página nueva de este día.");
    };
    ctl.append(lab("Tamaño", sz), lab("Giro", rz), lyr, fr, mv, qi);
    ctl.hidden = true;
    d1.append(
      el("summary", null, "Fotografías de la página"),
      lab(
        "Añadir fotografía · toca una foto para elegirla; un dedo la mueve, dos cambian tamaño y giro",
        f,
      ),
      pvbox,
      ctl,
    );
    // Fondo de imagen: eff = fondo vigente (de la página o del libro); copy = copia editable;
    //     // drawBg = vista previa; loadSl = pone los deslizadores; rng = crea un deslizador; setBook = guarda el fondo en el libro.
    function eff() {
      var c = e.cfg.bg;
      return c === false ? null : c || S.bk.bg || null;
    }
    function copy() {
      var c = eff();
      return c ? Object.assign({}, c) : null;
    }
    function drawBg() {
      bp.replaceChildren();
      var g = bgEl(bgc);
      if (g) bp.appendChild(g);
    }
    function loadSl() {
      Object.keys(sl).forEach(function (k) {
        sl[k].value = bgc ? bgc[k] : 0;
      });
    }
    function rng(l, k, mn, mx, s) {
      var x = el("input");
      x.type = "range";
      x.min = mn;
      x.max = mx;
      x.step = s;
      x.value = 0;
      x.oninput = function () {
        if (bgc) {
          bgc[k] = +x.value;
          drawBg();
        }
      };
      sl[k] = x;
      return lab(l, x);
    }
    async function setBook(v) {
      var r = await sb
        .from("books")
        .update({ bg: v })
        .eq("id", bid)
        .select("*")
        .single();
      if (r.error) {
        stat("No se pudo guardar el fondo del libro.");
        return false;
      }
      setBk(r.data);
      slots();
      return true;
    }
    bgc = copy();
    bf.type = "file";
    bf.accept = "image/*";
    // Subir imagen de fondo con valores iniciales (opacidad 0,6 y velo 0,35).
    bf.onchange = async function () {
      var file = bf.files[0];
      if (!file) return;
      stat("Subiendo fondo…");
      try {
        bgc = { u: await upl(file), x: 50, y: 50, o: 0.6, v: 0.35 };
        loadSl();
        drawBg();
        stat("Fondo listo: elige dónde y pulsa «Aplicar fondo».");
      } catch (x) {
        stat("No se pudo subir el fondo.");
      }
      bf.value = "";
    };
    [
      ["page", "Esta página"],
      ["book", "Todo el libro"],
    ].forEach(function (o) {
      var x = el("option", null, o[1]);
      x.value = o[0];
      sc.appendChild(x);
    });
    [["", "Igual que el libro"]]
      .concat(
        Object.keys(PAPERS).map(function (k) {
          return [k, PAPERS[k]];
        }),
      )
      .forEach(function (o) {
        var x = el("option", null, o[1]);
        x.value = o[0];
        if ((e.cfg.paper || "") === o[0]) x.selected = true;
        ps.appendChild(x);
      });
    // Papel propio de esta página (o «igual que el libro»).
    ps.onchange = function () {
      if (ps.value) e.cfg.paper = ps.value;
      else delete e.cfg.paper;
      touch();
    };
    // Aplicar, quitar o restablecer el fondo (de esta página o de todo el libro).
    ba.onclick = async function () {
      if (!bgc) return;
      if (sc.value === "page") {
        e.cfg.bg = bgc;
        touch();
      } else {
        if (!(await setBook(bgc))) return;
        delete e.cfg.bg;
        touch();
      }
      stat("Fondo aplicado.");
    };
    bq.onclick = async function () {
      if (
        !confirm(
          "¿Quitar el fondo " +
            (sc.value === "page" ? "de esta página" : "de todo el libro") +
            "?",
        )
      )
        return;
      if (sc.value === "page") {
        e.cfg.bg = false;
        touch();
      } else {
        if (!(await setBook(null))) return;
        delete e.cfg.bg;
        touch();
      }
      bgc = null;
      loadSl();
      drawBg();
      stat("Fondo quitado.");
    };
    bh.onclick = function () {
      delete e.cfg.bg;
      touch();
      bgc = copy();
      loadSl();
      drawBg();
    };
    br.append(ba, bq, bh);
    d2.append(
      el("summary", null, "Fondo y papel"),
      lab("Imagen de fondo", bf),
      bp,
      rng("Opacidad", "o", 0.1, 0.9, 0.05),
      rng("Velo de contraste", "v", 0, 0.9, 0.05),
      rng("Posición horizontal", "x", 0, 100, 1),
      rng("Posición vertical", "y", 0, 100, 1),
      lab("Aplicar a", sc),
      br,
      lab("Papel de esta página", ps),
    );
    loadSl();
    drawBg();
    // Casilla «Mostrar la fecha en esta página» y montaje final de la ventana del editor.
    var cd = el("input"),
      cl2 = el("label", "chk");
    cd.type = "checkbox";
    cd.checked = !e.cfg.nodate;
    cd.onchange = function () {
      if (cd.checked) delete e.cfg.nodate;
      else e.cfg.nodate = true;
      fit();
      touch();
    };
    cl2.append(cd, document.createTextNode("Mostrar la fecha en esta página"));
    row.append(bdone, rm);
    m.bx.append(
      el("h2", null, cur ? "Editar página" : "Nueva página"),
      lab("Fecha", d),
      cl2,
      ti,
      st,
      t,
      cap,
      d1,
      d2,
      fm,
      row,
    );
    // Se mide primero con el texto oculto y luego se muestra el editor; si había un borrador
    //     // recuperado del dispositivo, se vuelve a guardar.
    t.hidden = true;
    cap.hidden = true;
    fit(true);
    show();
    if (dirty) {
      stat("Recuperado de este dispositivo. Guardando…");
      touch();
    }
    t.focus();
  }

  // Actualiza los botones «anterior / siguiente» y el contador de páginas (p. ej. «3–4 / 12»).
  function upd() {
    prev.disabled = i - step() < 0;
    next.disabled = i + step() >= S.E.length;
    if (!S.E.length) {
      cnt.textContent = "";
      return;
    }
    var a = i + 1,
      b = single ? a : Math.min(i + 2, S.E.length);
    cnt.textContent = (a === b ? a : a + "–" + b) + " / " + S.E.length;
  }
  // Dibuja las páginas visibles: una en móvil, dos con el libro abierto.
  function slots() {
    if (!stage) return;
    L.replaceChildren();
    R.replaceChildren();
    if (!single) L.appendChild(page(i, "l"));
    R.appendChild(page(single ? i : i + 1, "r"));
    upd();
  }
  // Pasa de página (dir = 1 siguiente, -1 anterior) con la animación de la hoja que gira.
  //   // Se ignora si ya hay una animación en curso (busy) o si no hay más páginas.
  function go(dir) {
    var ni = i + dir * step();
    if (busy || ni < 0 || ni >= S.E.length) return;
    busy = true;
    snd(dir < 0 ? "pageback" : "page");
    var lf = el("div", "leaf"),
      fr = el("div", "face"),
      bk = el("div", "face back"),
      s = 0,
      e2 = -180;
    if (single) {
      lf.classList.add("one");
      bk.appendChild(page(-1, "r"));
      if (dir > 0) {
        fr.appendChild(page(i, "r"));
        R.replaceChildren(page(ni, "r"));
      } else {
        fr.appendChild(page(ni, "r"));
        s = -180;
        e2 = 0;
      }
    } else if (dir > 0) {
      lf.classList.add("fw");
      fr.appendChild(page(i + 1, "r"));
      bk.appendChild(page(i + 2, "l"));
      R.replaceChildren(page(i + 3, "r"));
    } else {
      lf.classList.add("bw");
      fr.appendChild(page(i, "l"));
      bk.appendChild(page(i - 1, "r"));
      L.replaceChildren(page(i - 2, "l"));
      e2 = 180;
    }
    lf.append(fr, bk);
    lf.style.transform = "rotateY(" + s + "deg)";
    spread.appendChild(lf);
    var done = false;
    function fin() {
      if (done) return;
      done = true;
      i = ni;
      slots();
      lf.remove();
      busy = false;
    }
    lf.addEventListener("transitionend", fin);
    setTimeout(fin, 1300);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        lf.style.transform = "rotateY(" + e2 + "deg)";
      });
    });
  }
  // Flechas del teclado para pasar de página (si no se está escribiendo ni hay una ventana abierta).
  document.addEventListener("keydown", function (ev) {
    if (
      !stage ||
      !stage.classList.contains("open") ||
      document.querySelector(".ov") ||
      /TEXTAREA|INPUT/.test(document.activeElement.tagName)
    )
      return;
    if (ev.key === "ArrowRight") go(1);
    if (ev.key === "ArrowLeft") go(-1);
  });
  // Si cambia el tamaño de pantalla entre móvil y ancho, cambia entre una y dos páginas.
  MQ.addEventListener("change", function () {
    single = MQ.matches;
    i = align(i);
    if (stage) {
      stage.classList.toggle("one", single);
      slots();
    }
  });

  // Reduce una imagen a 1400 px como máximo y la convierte a JPG (calidad 0,82) para que pese menos.
  function shrink(f) {
    return new Promise(function (res, no) {
      var im = new Image();
      im.onload = function () {
        var s = Math.min(1, 1400 / Math.max(im.width, im.height)),
          c = document.createElement("canvas");
        c.width = Math.round(im.width * s);
        c.height = Math.round(im.height * s);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(
          function (b) {
            b ? res(b) : no(new Error("x"));
          },
          "image/jpeg",
          0.82,
        );
      };
      im.onerror = function () {
        no(new Error("No se pudo leer esa imagen."));
      };
      im.src = URL.createObjectURL(f);
    });
  }
  /* ---------- inicio ---------- */
  // Arranque: si faltan las claves de Supabase, avisa; si no, comprueba la sesión y muestra
  //   // la pantalla que toca (acceso, recuperar contraseña o diario).
  if (!sb) {
    msgScreen(
      "Falta conectar Supabase: abre este archivo y pega tu URL y tu clave en la línea CFG, al principio del script.",
    );
    return;
  }
  // Error que Supabase deja en la dirección cuando un enlace del correo caducó o ya se usó.
  var hashErr = new URLSearchParams(location.hash.replace(/^#/, "")).get(
    "error_code",
  );
  sb.auth.getSession().then(function (r) {
    S.user = r.data.session ? r.data.session.user : null;
    if (hashErr && !S.user) {
      history.replaceState(null, "", location.pathname + location.search);
      renderAuth(
        false,
        hashErr === "otp_expired"
          ? "El enlace caducó o ya se usó. Pide uno nuevo."
          : "No se pudo validar el enlace. Inténtalo de nuevo.",
      );
    } else if (recovering && S.user) renderRecovery();
    else route();
    // Reacciona a cambios de sesión (entrar, salir, recuperar contraseña) volviendo a cargar la pantalla.
    sb.auth.onAuthStateChange(function (ev, s) {
      var u = s ? s.user : null;
      if (ev === "PASSWORD_RECOVERY") {
        recovering = true;
        S.user = u;
        setTimeout(renderRecovery, 0);
        return;
      }
      if (recovering) return;
      if ((u && u.id) !== (S.user && S.user.id)) {
        S.user = u;
        setTimeout(route, 0);
      }
    });
  });
})();
