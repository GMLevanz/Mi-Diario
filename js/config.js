// ===== Configuración y estado de la sesión =====

const CFG = {
  url: "https://warubufkwtgtrjsxqtfk.supabase.co",
  key: "sb_publishable_EWSZ_-XpRY5iVytrTPyQYA_XJ_msL2N",
  google: false,
};

// Cliente de Supabase. Se queda en null si aún no se han puesto las claves.
let db = null;
try {
  if (!/^PEGA/.test(CFG.url)) db = window.supabase.createClient(CFG.url, CFG.key);
} catch (e) {}
const root = document.getElementById("root"),
  state = { user: null, profile: null, books: [], book: null, pages: [], isOwner: false };

// ===== Tipografías, papel y colores =====

// Tipografías disponibles y su tamaño de letra en px.
const FONT_SIZES = {
  Caveat: 26,
  "Shadows Into Light": 23,
  "Patrick Hand": 22,
  Newsreader: 21,
};

// Nombre que se muestra en los ajustes para cada tipografía.
const FONT_LABELS = {
  Caveat: "Manuscrita",
  "Shadows Into Light": "Bolígrafo",
  "Patrick Hand": "Redondita",
  Newsreader: "Imprenta",
};

// Tipos de papel y su nombre visible.
const PAPERS = {
  lined: "Rayado",
  grid: "Cuadriculado",
  dots: "Punteado",
  plain: "Liso",
  sepia: "Hueso",
  gris: "Gris",
};

// ===== Año y paletas del editor =====

const YEAR = new Date().getFullYear(),
  COVER_PALETTE = [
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
  INK_PALETTE = ["#243044", "#111111", "#1f4d3a", "#6b2230", "#4a3b2a"];

// Guarda el libro b como libro actual y lo actualiza también en la lista de libros.
function setCurrentBook(b) {
  state.book = b;
  state.books = state.books.map(function (x) {
    return x.id === b.id ? b : x;
  });
}

export {
  CFG,
  COVER_PALETTE,
  FONT_LABELS,
  FONT_SIZES,
  INK_PALETTE,
  PAPERS,
  YEAR,
  db,
  root,
  setCurrentBook,
  state,
};
