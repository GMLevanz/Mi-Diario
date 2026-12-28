import { root } from "./config.js";
import { el, readLocal, writeLocal } from "./utilidades.js";

// ===== Idioma de la interfaz y traducciones =====

// La interfaz se escribe en español. Cuando el idioma es inglés, un observador
// traduce lo que aparece en pantalla (textos, placeholders, títulos y avisos) con el
// diccionario EN (frases exactas) y la lista PAT (frases con datos que cambian).
// Lo que escribes tú (páginas, títulos, autores) nunca se traduce.
var LANG = (function () {
  var l = readLocal("pd_lang");
  if (l === "en" || l === "es") return l;
  return /^en/i.test(navigator.language || "") ? "en" : "es";
})();
var EN = {
  "¿Qué sonido te acompañó hoy?": "What sound stayed with you today?",
  "¿Qué te gustaría volver a hacer mañana?": "What would you like to do again tomorrow?",
  "¿Qué conversación se te quedó dando vueltas?": "Which conversation stayed on your mind?",
  "¿Qué viste al mirar por la ventana?": "What did you see out the window?",
  "¿Qué te hizo reír últimamente?": "What made you laugh recently?",
  "¿Qué te habría gustado escuchar hoy?": "What would you have liked to hear today?",
  "¿En qué momento se te pasó el tiempo volando?": "When did you lose track of time?",
  "¿Qué te gustaría decirle a alguien que echas de menos?":
    "What would you say to someone you miss?",
  "¿Qué pequeño gesto te alegró el día?": "What small gesture brightened your day?",
  "¿Cómo contarías este día en tres líneas?": "How would you describe today in three lines?",
  "Un lugar para escribir a tu ritmo.": "A place to write at your own pace.",
  "‹ Volver": "‹ Back",
  "Opciones del libro": "Book options",
  Preferencias: "Preferences",
  "Para hoy": "For today",
  "Escribir hoy": "Write today",
  Guía: "Guide",
  "Encontrar páginas": "Find pages",
  "Lectura y ambiente": "Reading and ambience",
  "Libro y privacidad": "Book and privacy",
  "Más opciones": "More options",
  "Bienvenido a Pensamientos": "Welcome to Pensamientos",
  "Qué bueno verte de nuevo": "Good to see you again",
  "Te acompaño en tu primera página. Puedes saltarte esta guía y volver a ella desde la biblioteca.":
    "I’ll walk you through your first page. You can skip this guide and find it again in the library.",
  "Te enseño dónde está cada cosa. Puedes omitir la guía y volver a abrirla cuando quieras.":
    "Let me show you around. You can skip the guide and reopen it whenever you like.",
  "Elige tu primer cuaderno": "Choose your first notebook",
  "Vuelve a tu cuaderno": "Return to your notebook",
  "Pulsa «Crear mi primer libro» y ponle un título. Si aún no sabes qué papel o tinta elegir, podrás cambiarlos después.":
    "Choose “Create my first book” and give it a title. If you’re unsure about the paper or ink, you can change them later.",
  "Toca una portada para abrir el libro. Con «Escribir hoy» te llevo a la página de hoy de tu último libro abierto.":
    "Tap a cover to open a book. Choose “Write today” and I’ll take you to today’s page in your last open book.",
  "Tus libros están cerrados. Puedes leerlos, reabrir uno desde «Opciones del libro» o empezar otro.":
    "Your books are closed. You can read them, reopen one from “Book options” or start another.",
  "Empieza con una frase": "Start with a sentence",
  "Escribe sobre los renglones. Si te cuesta empezar, prueba la pregunta del día. Tus palabras se guardan mientras escribes.":
    "Write on the lines. If you’re unsure where to begin, try today’s question. Your words are saved as you write.",
  "El resto puede esperar": "The rest can wait",
  "En «editar» puedes guardar una foto o tu voz. Cuando quieras releer algo, abre «más» y elige «Encontrar páginas».":
    "Choose “edit” to add a photo or your voice. To revisit an entry, open “more” and choose “Find pages”.",
  "La página ya no existe. Recuperar como nueva": "The page is gone. Recover as a new page",
  "Conflicto. Revisa el historial local para elegir una versión.":
    "Conflict. Review local history to choose a version.",
  "Pulsa Guardar acceso para aplicar los cambios.": "Choose Save access to apply changes.",

  "Se descartará el audio sin subir. ¿Continuar?": "The unuploaded audio will be lost. Continue?",
  "Recuperar página nueva": "Recover new page",
  "Usar borrador y editar": "Use draft and edit",
  "Conservar servidor": "Keep server version",
  "Ver contexto": "Show context",
  "Nota privada para el autor": "Private note to the author",

  Salir: "Exit",
  Archivo: "Archive",
  "La apariencia se guarda en este libro y se comparte con sus lectores.":
    "The look is saved with this book and shared with its readers.",
  "Acceso finalizado": "Access ended",
  "¿Incluir índice en el PDF?": "Include a contents page in the PDF?",
  "Guardar acceso": "Save access",
  "Revisa las fechas.": "Check the dates.",
  "Ver como invitado": "Preview as guest",
  "Sin fechas se comparte todo el libro. Guarda antes de previsualizar.":
    "Leave dates blank to share the entire book. Save before previewing.",
  Desde: "From",
  Hasta: "Through",
  Caduca: "Expires",
  "Permitir notas privadas": "Allow private notes",
  "Sin conexión": "Offline",
  "Libro cerrado · actualizar": "Book closed · refresh",
  "Cambios disponibles · actualizar": "Changes available · refresh",
  "Notas al margen": "Margin notes",
  "No se pudo conectar.": "Couldn’t connect.",
  "Sin notas.": "No notes yet.",
  "Inicia sesión para dejar una nota privada.": "Sign in to leave a private note.",
  "Enviar al autor": "Send to the author",
  Ambiente: "Ambience",
  Silencio: "Off",
  "Lluvia suave": "Soft rain",
  "Cafetería lejana": "Distant café",
  Ventilador: "Fan",
  Volumen: "Volume",
  "Solo papel": "Paper only",
  "No enviar": "Unsent",
  Colecciones: "Collections",
  Ideas: "Prompts",
  "Historial local": "Local history",
  "¿Qué detalle de hoy te gustaría guardar?": "What detail from today would you like to keep?",
  "¿Qué necesitas dejar ir?": "What do you need to let go of?",
  "¿Qué te hizo sentir en casa?": "What made you feel at home?",
  "Escribe una frase para tu yo de mañana.": "Write a line for your future self tomorrow.",
  otra: "another",
  "Solo en este dispositivo.": "Only on this device.",
  "Pasar al libro": "Add to book",
  Descartar: "Discard",
  "¿Descartar borrador?": "Discard draft?",
  "Libros leídos": "Books read",
  Lugares: "Places",
  Citas: "Quotes",
  Canciones: "Songs",
  Partidas: "Games",
  "Revisa los cambios pendientes.": "Review pending changes.",
  Pendiente: "Pending",
  Recuperado: "Recovered",

  Cápsula: "Time capsule",
  "Hoy hace un año": "One year ago today",
  "Tal día como hoy": "On this day",
  "#etiqueta": "#tag",
  "Toda la biblioteca": "Entire library",
  "#lectura #viaje": "#reading #travel",
  "Máximo tres cintas.": "Up to three ribbons.",
  "Cintas, etiquetas y cápsulas": "Ribbons, tags and time capsules",
  "Fijar con cinta": "Mark with a ribbon",
  Etiquetas: "Tags",
  "Recordar en una fecha o cumpleaños": "Remember on a date or birthday",
  "En un mes": "In a month",
  "En un año": "In a year",
  "Una palabra, ánimo o frase breve (opcional)": "One word, mood or short sentence (optional)",
  Deshacer: "Undo",
  Rehacer: "Redo",
  Clásica: "Classic",
  "Recorte limpio": "Clean cut",
  "Esquina con cinta": "Taped corner",
  "Sin marco": "Frameless",
  "Número de página o vacío para una nueva": "Page number or leave blank for a new page",
  Marco: "Frame",
  "Pie de foto": "Caption",
  "Bajar capa": "Move down",
  "Subir capa": "Move up",
  "Tamaño o formato no admitido. Fotos JPG, PNG, GIF, WebP o AVIF hasta 20 MB. Voz WAV hasta 12 MB.":
    "Unsupported size or format. JPG, PNG, GIF, WebP or AVIF photos up to 20 MB. WAV audio up to 12 MB.",
  "No se pudo subir. Revisa la conexión y los permisos de Storage.":
    "Upload failed. Check your connection and Storage permissions.",
  Reproducir: "Play",
  "No se pudo reproducir la nota.": "Couldn’t play this note.",
  Grabar: "Record",
  Reintentar: "Retry",
  "Quitar nota": "Remove note",
  "¿Quitar la nota de esta página?": "Remove this note from the page?",
  "Nota de voz · 90 s": "Voice note · 90 s",
  "Contexto o transcripción": "Context or transcript",
  "Subiendo…": "Uploading…",
  "Micrófono no disponible. Usa HTTPS y un navegador compatible.":
    "Microphone unavailable. Use HTTPS and a supported browser.",
  "No se detectó voz o el audio no es compatible.": "No voice detected or unsupported audio.",
  Detener: "Stop",
  "Grabando…": "Recording…",
  "Revisa el permiso del micrófono.": "Check your microphone permission.",
  "Tu diario personal": "Your personal journal",
  "Ver ejemplo": "View example",
  "Volver al inicio": "Back to home",
  "Libros a tu gusto": "Make it yours",
  "Elige la portada, el papel y la letra de cada libro.":
    "Choose a cover, paper and handwriting for each book.",
  "Una página al día": "A page a day",
  "Escribe a tu ritmo y vuelve a cualquier fecha.": "Write at your own pace and revisit any date.",
  "Recuerdos en fotos": "Photo memories",
  "Añade fotos junto a tus palabras.": "Keep photos alongside your words.",
  "Domingo, 12 de abril": "Sunday, April 12",
  "Lunes, 13 de abril": "Monday, April 13",
  "Al llegar al lago, papá dejó los remos en el fondo de la barca. Nos quedamos allí un buen rato, viendo cómo se deshacía la niebla.":
    "When we reached the lake, Dad set the oars down in the boat. We stayed there for a while, watching the mist lift.",
  "Esta mañana encontré una hoja de pino en el bolsillo de la chaqueta. La guardé entre las páginas de este libro.":
    "This morning I found a pine needle in my jacket pocket. I tucked it between the pages of this book.",
  "Página siguiente": "Next page",
  "Página anterior": "Previous page",
  Manuscrita: "Handwritten",
  Bolígrafo: "Ballpoint",
  Redondita: "Rounded",
  Imprenta: "Print",
  Rayado: "Ruled",
  Cuadriculado: "Grid",
  Punteado: "Dotted",
  Liso: "Plain",
  Hueso: "Bone",
  Gris: "Grey",
  "Ir al inicio": "Go to start",
  "Correo o contraseña incorrectos. Si aún no tienes cuenta, toca “Crear cuenta”.":
    "Wrong email or password. If you don’t have an account yet, tap “Create account”.",
  "Falta confirmar tu correo.": "Your email still needs to be confirmed.",
  "Ese correo ya tiene cuenta. Toca “Entrar”.": "That email already has an account. Tap “Sign in”.",
  "La contraseña es muy débil. Prueba con una más larga.":
    "The password is too weak. Try a longer one.",
  "Supabase solo envía correos a miembros de tu proyecto hasta que configures un servidor de correo propio (SMTP), o puedes desactivar “Confirm email”.":
    "Supabase only sends emails to members of your project until you set up your own mail server (SMTP), or you can turn off “Confirm email”.",
  "Se enviaron demasiados correos. Espera un rato e inténtalo de nuevo.":
    "Too many emails were sent. Wait a while and try again.",
  "Ese correo no parece válido.": "That email doesn’t look valid.",
  "El registro está desactivado en tu proyecto de Supabase.":
    "Sign-ups are turned off in your Supabase project.",
  "No hay conexión con el servidor.": "No connection to the server.",
  Entrar: "Sign in",
  "Crear cuenta": "Create account",
  "Correo electrónico": "Email",
  Contraseña: "Password",
  "Mínimo 8 caracteres": "At least 8 characters",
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
  "Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.":
    "Enter your email and we’ll send you a link to choose a new password.",
  "Enviar enlace": "Send link",
  "Volver a entrar": "Back to sign in",
  "Contraseña cambiada. Entra con tu contraseña nueva.":
    "Password changed. Sign in with your new password.",
  "Confirma tu correo": "Confirm your email",
  "Revisa tu correo": "Check your email",
  "Te enviamos un enlace para elegir una contraseña nueva.":
    "We sent you a link to choose a new password.",
  "Te enviamos un enlace para entrar.": "We sent you a link to sign in.",
  "Tu cuenta existe, pero falta confirmar el correo.":
    "Your account exists, but the email still needs to be confirmed.",
  "Te enviamos un mensaje para confirmar tu cuenta.":
    "We sent you a message to confirm your account.",
  "Reenviar correo": "Resend email",
  "Usar otro correo": "Use a different email",
  "Ábrelo desde este dispositivo. Si no aparece, mira en la carpeta de spam.":
    "Open it on this device. If it doesn’t show up, check your spam folder.",
  "Enviado de nuevo.": "Sent again.",
  "Nueva contraseña (mínimo 8)": "New password (at least 8)",
  "Guardar contraseña": "Save password",
  "Nueva contraseña": "New password",
  "Elige una contraseña nueva para tu cuenta.": "Choose a new password for your account.",
  "Usa al menos 8 caracteres.": "Use at least 8 characters.",
  "Guardando…": "Saving…",
  mostrar: "show",
  ocultar: "hide",
  "Un lugar tranquilo para escribir lo que piensas y guardar lo que no quieres olvidar.":
    "A quiet place to write what you think and keep what you don’t want to forget.",
  "Cargando…": "Loading…",
  "Este libro no existe o ya no está compartido.":
    "This book doesn’t exist or is no longer shared.",
  "No se pudo conectar. Revisa tu URL y tu clave de Supabase.":
    "Couldn’t connect. Check your Supabase URL and key.",
  "Este diario no existe o es privado.": "This diary doesn’t exist or is private.",
  "Mi biblioteca": "My library",
  Biblioteca: "Library",
  "+ nuevo libro": "+ new book",
  "sonido: sí": "sound: on",
  "sonido: no": "sound: off",
  "descargar todo": "download all",
  "importar copia": "import backup",
  "ir a mi diario": "go to my diary",
  "crear mi propio diario": "create my own diary",
  "No se pudo descargar.": "Couldn’t download.",
  "No se pudo completar.": "Couldn’t complete.",
  Cerrar: "Close",
  editar: "edit",
  compartir: "share",
  cerrar: "close",
  reabrir: "reopen",
  cerrado: "closed",
  salir: "sign out",
  pdf: "pdf",
  buscar: "search",
  "Archivo de copia de seguridad": "Backup file",
  "Importar copia": "Import backup",
  "Elige el archivo «mis-libros.json» que descargaste con «descargar todo». Sus libros se añadirán como libros nuevos; no se borra ni se cambia nada de lo que ya tienes.":
    "Choose the “mis-libros.json” file you downloaded with “download all”. Its books will be added as new books; nothing you already have is deleted or changed.",
  "El archivo es demasiado grande (máximo 25 MB).": "The file is too large (25 MB maximum).",
  "Ese archivo no es una copia válida.": "That file is not a valid backup.",
  "Ese archivo no parece una copia de Pensamientos.":
    "That file doesn’t look like a Pensamientos backup.",
  "La copia es demasiado grande para importarla de una vez.":
    "The backup is too large to import at once.",
  "No se pudo importar el archivo.": "Couldn’t import the file.",
  "Sin título": "Untitled",
  "preparando…": "preparing…",
  "No se pudo crear el PDF.": "Couldn’t create the PDF.",
  Escribir: "Writing",
  Anterior: "Previous",
  Siguiente: "Next",
  "Omitir tutorial": "Skip tutorial",
  "Crear mi primer libro": "Create my first book",
  "Tutorial de bienvenida": "Welcome tutorial",
  "Compartir enlace": "Share link",
  "Cualquier persona con el enlace puede leer este libro, sin cuenta":
    "Anyone with the link can read this book, no account needed",
  "No se pudo cambiar. ¿Ejecutaste migration_3.sql?":
    "Couldn’t change it. Did you run migration_3.sql?",
  "Compartido: solo pueden leerlo, nadie puede editarlo.":
    "Shared: they can only read it; nobody can edit it.",
  "Este libro volvió a ser privado.": "This book is private again.",
  "Enlace copiado.": "Link copied.",
  "Sin guardar…": "Unsaved…",
  Guardado: "Saved",
  "Conflicto: esta página cambió en otro dispositivo. Recarga para ver la última versión.":
    "Conflict: this page changed on another device. Reload to see the latest version.",
  "Error al guardar. Tu texto está a salvo en este dispositivo.":
    "Couldn’t save. Your text is safe on this device.",
  "fin del día": "end of day",
  "Libro cerrado · solo lectura. Toca para abrir.": "Closed book · read-only. Tap to open.",
  "Toca para abrir": "Tap to open",
  "‹ anterior": "‹ previous",
  "siguiente ›": "next ›",
  "‹ biblioteca": "‹ library",
  índice: "index",
  "+ nueva página": "+ new page",
  "ajustes del libro": "book settings",
  "libro cerrado": "closed book",
  "No se pudo guardar.": "Couldn’t save.",
  Índice: "Index",
  "Aún no hay títulos. Añádelos desde «editar» en cada página.":
    "There are no titles yet. Add them with “edit” on each page.",
  "Palabra, frase o título…": "Word, phrase or title…",
  "Buscar en este libro": "Search this book",
  "Buscando…": "Searching…",
  "No se pudo buscar.": "Couldn’t search.",
  "Sin resultados.": "No results.",
  Buscar: "Search",
  "Cualquier nombre o seudónimo": "Any name or pen name",
  Portada: "Cover",
  Tinta: "Ink",
  "Otro color de portada": "Another cover color",
  "Otro color de tinta": "Another ink color",
  Guardar: "Save",
  Cancelar: "Cancel",
  "Eliminar libro": "Delete book",
  "Elige un año entre 1900 y 2200 (puede ser futuro).":
    "Choose a year between 1900 and 2200 (it can be in the future).",
  "Última confirmación: se borrará todo el contenido de este libro.":
    "Final confirmation: all the content of this book will be deleted.",
  "No se pudo eliminar.": "Couldn’t delete.",
  "Nuevo libro": "New book",
  "Ajustes del libro": "Book settings",
  Título: "Title",
  Autor: "Author",
  "Año (pasado, actual o futuro)": "Year (past, current or future)",
  "Color de portada": "Cover color",
  Papel: "Paper",
  Letra: "Font",
  "Color de tinta": "Ink color",
  "Quitar fotografía": "Remove photo",
  Listo: "Done",
  "Finalizar el día": "Finish the day",
  "Página nueva": "New page",
  "Borrar página": "Delete page",
  "Título (opcional)": "Title (optional)",
  "Subtítulo (opcional)": "Subtitle (optional)",
  "Escribe tu pensamiento…": "Write your thought…",
  "La página está llena: el resto del texto pasará a una página nueva.":
    "The page is full: the rest of the text will go to a new page.",
  "Página llena. Para seguir escribiendo, pasa a la página siguiente.":
    "Page full. To keep writing, move on to the next page.",
  "Seguir en la página siguiente": "Continue on the next page",
  "Conflicto: esta página cambió en otro dispositivo. Tu texto sigue guardado aquí; reabre el libro para ver la versión más reciente.":
    "Conflict: this page changed on another device. Your text is still saved here; reopen the book to see the latest version.",
  "Error al guardar. Tu texto está a salvo en este dispositivo; se reintentará solo.":
    "Couldn’t save. Your text is safe on this device; it will retry on its own.",
  "No se pudo guardar. Tu texto queda en este dispositivo. ¿Salir de todos modos?":
    "Couldn’t save. Your text stays on this device. Leave anyway?",
  "No se pudo crear la página nueva. Inténtalo de nuevo.":
    "Couldn’t create the new page. Try again.",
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
  Tamaño: "Size",
  Giro: "Rotation",
  "No se pudo mover la fotografía.": "Couldn’t move the photo.",
  "Fotografía movida a una página nueva de este día.": "Photo moved to a new page of this day.",
  "Fotografías de la página": "Page photos",
  "Añadir fotografía · toca una foto para elegirla; un dedo la mueve, dos cambian tamaño y giro":
    "Add photo · tap a photo to select it; one finger moves it, two change size and rotation",
  "No se pudo guardar el fondo del libro.": "Couldn’t save the book background.",
  "Subiendo fondo…": "Uploading background…",
  "Fondo listo: elige dónde y pulsa «Aplicar fondo».":
    "Background ready: choose where and tap “Apply background”.",
  "No se pudo subir el fondo.": "Couldn’t upload the background.",
  "Esta página": "This page",
  "Todo el libro": "The whole book",
  "Igual que el libro": "Same as the book",
  "Fondo aplicado.": "Background applied.",
  "Fondo quitado.": "Background removed.",
  "Fondo y papel": "Background and paper",
  "Imagen de fondo": "Background image",
  Opacidad: "Opacity",
  "Velo de contraste": "Contrast veil",
  "Posición horizontal": "Horizontal position",
  "Posición vertical": "Vertical position",
  "Aplicar a": "Apply to",
  "Papel de esta página": "Paper for this page",
  "Mostrar la fecha en esta página": "Show the date on this page",
  "Editar página": "Edit page",
  "Nueva página": "New page",
  Fecha: "Date",
  "Recuperado de este dispositivo. Guardando…": "Recovered from this device. Saving…",
  "No se pudo leer esa imagen.": "Couldn’t read that image.",
  "Falta conectar Supabase. Revisa la URL y la clave pública en js/config.js.":
    "Supabase isn’t connected. Check the URL and public key in js/config.js.",
  "El enlace caducó o ya se usó. Pide uno nuevo.":
    "The link expired or was already used. Request a new one.",
  "No se pudo validar el enlace. Inténtalo de nuevo.": "Couldn’t validate the link. Try again.",
  "más ⋯": "more ⋯",
  apariencia: "appearance",
  Apariencia: "Appearance",
  "Del libro": "As the book",
  Claro: "Light",
  Noche: "Night",
  "Tamaño de letra": "Letter size",
  Margen: "Margin",
  "Volver al original": "Back to original",
  "Estos cambios solo afectan a cómo ves tus libros en este dispositivo; el texto guardado no se modifica.":
    "These changes only affect how you see your books on this device; your saved text is not modified.",
  "Aún no tienes libros. Crea el primero con «+ nuevo libro».":
    "You have no books yet. Create the first one with “+ new book”.",
};
var PAT = [
  [/^Días activos · (\d+)$/, (m) => "Active days · " + m[1]],
  [/^Pendientes · (\d+)$/, (m) => "Pending · " + m[1]],
  [
    /^No se pudo completar(.*)$/,
    function (m) {
      return "Couldn’t complete" + m[1];
    },
  ],
  [
    /^Reenviar en (\d+) s$/,
    function (m) {
      return "Resend in " + m[1] + " s";
    },
  ],
  [
    /^No se pudo leer tu perfil \((.*)\)\.?$/,
    function (m) {
      return "Couldn’t read your profile (" + m[1] + ").";
    },
  ],
  [
    /^No se pudo crear tu perfil \((.*)\)\.?$/,
    function (m) {
      return "Couldn’t create your profile (" + m[1] + ").";
    },
  ],
  [
    /^No se pudieron cargar los libros \((.*)\)\. ¿Ejecutaste migration\.sql en Supabase\?$/,
    function (m) {
      return "Couldn’t load the books (" + m[1] + "). Did you run migration.sql in Supabase?";
    },
  ],
  [
    /^No se pudieron cargar las páginas \((.*)\)\.?$/,
    function (m) {
      return "Couldn’t load the pages (" + m[1] + ").";
    },
  ],
  [
    /^Abrir «(.*?)»( \(cerrado\))?$/,
    function (m) {
      return "Open “" + m[1] + "”" + (m[2] ? " (closed)" : "");
    },
  ],
  [
    /^¿Cerrar «(.*)»\? Conservará todas sus páginas y fotografías, pero no podrás modificarlo hasta reabrirlo\.$/,
    function (m) {
      return (
        "Close “" +
        m[1] +
        "”? It will keep all its pages and photos, but you won’t be able to change it until you reopen it."
      );
    },
  ],
  [
    /^Compartir «(.*)»$/,
    function (m) {
      return "Share “" + m[1] + "”";
    },
  ],
  [
    /^Listo: se añadieron (\d+) libros? con (\d+) páginas?\.(?: Se omitieron (\d+) con datos no válidos\.)?$/,
    function (m) {
      return (
        "Done: added " +
        m[1] +
        (m[1] === "1" ? " book" : " books") +
        " with " +
        m[2] +
        (m[2] === "1" ? " page" : " pages") +
        "." +
        (m[3] ? " Skipped " + m[3] + " with invalid data." : "")
      );
    },
  ],
  [
    /^Creando «(.*)»…$/,
    function (m) {
      return "Creating “" + m[1] + "”…";
    },
  ],
  [
    /^Importando «(.*)»… (\d+) de (\d+) páginas$/,
    function (m) {
      return "Importing “" + m[1] + "”… " + m[2] + " of " + m[3] + " pages";
    },
  ],
  [
    /^No se pudo crear el libro «(.*)»\.$/,
    function (m) {
      return "Couldn’t create the book “" + m[1] + "”.";
    },
  ],
  [
    /^«(.*)» se importó solo en parte\. Revisa tu conexión e inténtalo de nuevo \(se creará como un libro aparte\)\.$/,
    function (m) {
      return (
        "“" +
        m[1] +
        "” was only partly imported. Check your connection and try again (it will be created as a separate book)."
      );
    },
  ],
  [
    /^Paso (\d+) de (\d+)$/,
    function (m) {
      return "Step " + m[1] + " of " + m[2];
    },
  ],
  [
    /^Casi llena · quedan (\d+) renglón(es)?$/,
    function (m) {
      return "Almost full · " + m[1] + (m[1] === "1" ? " line" : " lines") + " left";
    },
  ],
  [
    /^(\d+) renglones libres$/,
    function (m) {
      return m[1] + " lines left";
    },
  ],
  [
    /^(\d+) resultados?$/,
    function (m) {
      return m[1] + (m[1] === "1" ? " result" : " results");
    },
  ],
  [
    /^El (.*) ya está finalizado\. ¿Quieres reabrirlo\?$/,
    function (m) {
      return m[1] + " is already finished. Do you want to reopen it?";
    },
  ],
  [
    /^¿Finalizar (.*)\? La siguiente página que crees será de otra fecha\. Podrás seguir consultando y editando este día\.$/,
    function (m) {
      return (
        "Finish " +
        m[1] +
        "? The next page you create will have another date. You can keep reading and editing this day."
      );
    },
  ],
  [
    /^¿Eliminar «(.*)» con todas sus páginas\? No se puede deshacer\.$/,
    function (m) {
      return "Delete “" + m[1] + "” with all its pages? This can’t be undone.";
    },
  ],
  [
    /^¿Quitar el fondo de esta página\?$/,
    function () {
      return "Remove the background from this page?";
    },
  ],
  [
    /^¿Quitar el fondo de todo el libro\?$/,
    function () {
      return "Remove the background from the whole book?";
    },
  ],
  [
    /^continuar: «(.*)»$/,
    function (m) {
      return "continue: “" + m[1] + "”";
    },
  ],
  [
    /^(.*) · (\d+) libros?$/,
    function (m) {
      return m[1] + " · " + m[2] + (m[2] === "1" ? " book" : " books");
    },
  ],
];

// Traduce un texto si el idioma es inglés (conserva los espacios de los extremos).
function tr(s, language = LANG) {
  if (language !== "en" || typeof s !== "string") return s;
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
  return v === undefined
    ? s
    : s.replace(k, function () {
        return v;
      });
}

// Los avisos del navegador también se traducen.
let languageSound;
var alert = function (m) {
  languageSound("err");
  window.alert(tr(String(m)));
};
var confirm = function (m) {
  return window.confirm(tr(String(m)));
};

// Zonas con texto del usuario (páginas, portadas, títulos, índice): no se traducen.
var USER_CONTENT = ".raw,.tx,.idx,.bt,.ba,.by,.ct,.ca,.cy,textarea,script,style",
  ATTRS = ["placeholder", "title", "aria-label"],
  translationOptions = {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  },
  originalText = new WeakMap(),
  originalAttributes = new WeakMap();

// Traduce (o devuelve al español) un nodo de texto, recordando el texto original.
function trText(n) {
  var p = n.parentElement;
  if (!p || p.closest(USER_CONTENT)) return;
  var o = originalText.get(n);
  if (o === undefined || (n.data !== o && n.data !== tr(o, "en"))) {
    o = n.data;
    originalText.set(n, o);
  }
  var v = tr(o);
  if (n.data !== v) n.data = v;
}

// Lo mismo para placeholder, title y aria-label (menos el aria-label de los cuadros de escritura).
function trAttrs(e) {
  ATTRS.forEach(function (a) {
    var v = e.getAttribute(a);
    if (v == null || (a === "aria-label" && e.tagName === "TEXTAREA")) return;
    var st = originalAttributes.get(e);
    if (!st) originalAttributes.set(e, (st = {}));
    var o = st[a];
    if (o === undefined || (v !== o && v !== tr(o, "en"))) o = st[a] = v;
    var nv = tr(o);
    if (nv !== v) e.setAttribute(a, nv);
  });
}

// Recorre un nodo y todo lo que contiene.
function walk(n) {
  if (n.nodeType === 3) return trText(n);
  if (n.nodeType !== 1) return;
  trAttrs(n);
  var w = document.createTreeWalker(n, 5),
    x;
  while ((x = w.nextNode())) x.nodeType === 3 ? trText(x) : trAttrs(x);
}
var translationObserver = new MutationObserver(function (recs) {
  recs.forEach(function (r) {
    if (r.type === "characterData") trText(r.target);
    else if (r.type === "attributes") trAttrs(r.target);
    else r.addedNodes.forEach(walk);
  });
});

// Botón «ES · EN» fijo arriba a la derecha (fuera de #root, para que no se borre al cambiar de pantalla).
var languageButton = el("button", "lang");
languageButton.type = "button";

function paintLang() {
  document.getElementById("leaveQuiet").textContent = tr("Salir");
  languageButton.replaceChildren(
    el("span", LANG === "es" ? "on" : null, "ES"),
    document.createTextNode(" · "),
    el("span", LANG === "en" ? "on" : null, "EN"),
  );
  languageButton.setAttribute("aria-label", LANG === "es" ? "Cambiar idioma" : "Change language");
  document.documentElement.lang = LANG;
  document.title =
    LANG === "es" ? "Pensamientos · Diario personal" : "Pensamientos · Personal journal";
}

// Convierte «AAAA-MM-DD» en un texto como «Martes, 15 de diciembre».
function formatDate(d) {
  var s = new Date(d + "T12:00:00").toLocaleDateString(LANG === "en" ? "en" : "es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Cambia de idioma, lo guarda en el dispositivo y vuelve a dibujar la pantalla actual (fechas incluidas).
function setLang(l, refreshView) {
  LANG = l;
  writeLocal("pd_lang", l);
  if (l === "en") translationObserver.observe(root, translationOptions);
  else translationObserver.disconnect();
  walk(root);
  paintLang();
  if (document.querySelector(".ov,dialog[open]")) return;
  refreshView();
}

function initLanguage(refreshView, sound) {
  languageSound = sound;
  languageButton.onclick = function () {
    languageSound("tap");
    setLang(LANG === "es" ? "en" : "es", refreshView);
  };
  paintLang();
  document.body.appendChild(languageButton);
  if (LANG === "en") translationObserver.observe(root, translationOptions);
}

export { LANG, alert, confirm, formatDate, initLanguage, tr };
