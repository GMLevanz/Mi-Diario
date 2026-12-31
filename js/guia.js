"use strict";

// La guía señala controles reales. Las acciones se reciben desde el lector.
function crearGuia({
    root, S, el, btn, ready, openEd, readerTools, suggest, newPage,
    openIndex, openSearch, archive, scratch, collections, historyView,
    quiet, openLook, ambience, openShare, exportPdf, downloadTour, tourPreferences, finishTour,
    getTour, getStage, getIndex
}) {
  // Pasos colocados junto al control real. Las ventanas del editor tienen su
  // propia salida para completar el guardado local antes de abrir la decisión.
  function coachAt(parent, steps, exit, end = exit) {
    const tour = getTour();
    const panel = el("aside","coach");
    const label = el("strong"), copy = el("span");
    const previous = btn(null,"Atrás",()=>show(step-1));
    const next = btn("advance","Siguiente",()=>show(step+1));
    const skip = btn(null,"Omitir guía",exit);
    const controls = el("div");
    let step = 0, action;
    label.setAttribute("aria-live", "polite");
    copy.setAttribute("aria-live", "polite");
    controls.append(previous,next,skip);
    panel.append(label, copy, controls);
    parent.prepend(panel);
    function show(n) {
      if (!panel.isConnected || !tour) return;
      if (n === steps.length) return end();
      steps[step][0]?.classList.remove("coached");
      step = n;
      const [target,title,text,button,run] = steps[n];
      label.textContent = title + " · " + (n+1) + " / " + steps.length;
      copy.textContent = text;
      previous.hidden = !step;
      next.textContent = step === steps.length-1 ? "Terminar" : "Siguiente";
      action?.remove();
      if (button) {
        action = btn("tryAction",button,async () => {
          action.disabled = true;
          try { await run(); }
          finally { action.disabled = false; }
        });
        controls.prepend(action);
      }
      if (target?.tagName === "DETAILS") target.open = true;
      target?.classList.add("coached");
      if (step && target) {
        const anchor = target.tagName === "DETAILS" ? target.querySelector("summary") : target;
        anchor.scrollIntoView({block:"center"});
      }
      else if (parent !== root) parent.scrollTop = 0;
      else root.scrollTop = 0;
      if (parent === root) {
        tour.readerStep = n;
        if (document.scrollingElement.scrollTop > 0) panel.scrollIntoView({block:"nearest"});
      }
    }
    show(parent === root ? tour.readerStep || 0 : 0);
    return from => { if (step === from && step+1 < steps.length) show(step+1); };
  }

  function readerCoach() {
    const tour = getTour(), stage = getStage();
    if (!tour || root.querySelector(":scope > .coach")) return;
    const edit = async () => {
      if (!(await ready())) return;
      const k = Math.min(getIndex(), S.E.length - 1);
      openEd(k < 0 ? null : k);
    };
    const menu = () => readerTools(true);
    const steps = [
      [
        null, "Tu página",
        "Escribe en los renglones o pega un texto. Si no cabe, se crearán nuevas hojas. Los cambios siguen en esta pestaña hasta que decidas conservarlos.",
        "Dame una idea",()=>suggest(true)
      ],
      [
        null, "Editar",
        "Pulsa «editar» en la hoja que quieras modificar. Te guiaré por las fotos, la voz y el papel.",
        "Editar página",edit
      ],
      [
        null, "Recorrer el libro",
        "Usa las flechas para pasar de página. «+ nueva página» abre otra hoja. Finaliza o reabre el día desde el editor.",
        "+ nueva página",newPage
      ],
      [
        null, "Más opciones",
        "En «más ⋯» se reúnen la búsqueda, la escritura, la lectura y las opciones privadas. Cierra el menú para seguir.",
        "más ⋯",menu
      ],
      [
        null, "Índice",
        "En «Encontrar páginas», el índice abre una entrada por fecha o título.",
        "Abrir índice",openIndex
      ],
      [
        null, "Buscar",
        "Busca una palabra que hayas escrito y toca el resultado para volver a la página.",
        "Buscar",openSearch
      ],
      [
        null, "Archivo y recuerdos",
        "Prueba el calendario y filtra por etiquetas o cintas. En la biblioteca, Archivo incluye todos tus libros. Allí también verás recuerdos y cápsulas cuando llegue su fecha.",
        "Archivo",()=>archive(false)
      ],
      [
        null, "No enviar",
        "Escribe aparte. Usa «Pasar al libro» si quieres incluir el texto al terminar la guía.",
        "No enviar",scratch
      ],
      [
        null, "Colecciones",
        "Abre una lista de libros, lugares, citas, canciones o partidas. Pulsa Intro para añadir otra línea.",
        "Colecciones",collections
      ],
      [
        null, "Historial local",
        "Aquí puedes revisar cambios pendientes o comparar dos versiones antes de resolver un conflicto.",
        "Ver historial",historyView
      ],
      [
        null, "Solo papel",
        "Oculta los controles para concentrarte. Pulsa «Salir» para continuar el recorrido.",
        "Solo papel",()=>quiet(true)
      ],
      [
        null, "Apariencia",
        "Ajusta la letra, el tono y los márgenes de lectura. Revisa cómo quedan los renglones.",
        "Apariencia",openLook
      ],
      [
        null, "Ambiente",
        "Prueba un sonido de fondo y regula su volumen. Elige Silencio para detenerlo.",
        "Ambiente",ambience
      ],
      [
        null, "Compartir y notas",
        "En «Libro y privacidad», puedes elegir fechas, caducidad y notas al margen. El enlace contiene la clave del libro. Separa los textos privados en otro libro. Durante la guía no se publica nada.",
        "Ver controles",()=>openShare(S.bk)
      ],
      [
        null, "Descargar PDF",
        "«Más › Libro y privacidad › pdf» descarga texto, con índice opcional y sin adjuntos. El PDF no se cifra y seguirá en el dispositivo aunque descartes el libro.",
        "Descargar PDF",()=>exportPdf(S.bk)
      ],
      [
        null, "Copia de seguridad",
        "En «Biblioteca › Preferencias › descargar todo» obtienes un JSON sin cifrar con textos y referencias a archivos. Conserva también los originales. Durante la guía puedes descargar solo el texto de este libro.",
        "Descargar JSON de la guía",downloadTour
      ],
      [
        null, "Restaurar una copia",
        "En Preferencias, elige «importar copia» y selecciona tu JSON. La importación crea libros separados. Antes de limpiar adjuntos, sincroniza todos tus dispositivos.",
        "Ver preferencias",tourPreferences
      ],
      [
        null, "Tu biblioteca",
        "Toca una portada para leer. En «Opciones del libro» puedes editar, cerrar, reabrir o descargar. «Para hoy» ofrece preguntas y «otra» las cambia. Vuelve a esta guía cuando quieras."
      ],
      [
        null, "Cuenta y privacidad",
        "En Preferencias puedes ajustar el sonido, bloquear el diario o cerrar sesión. En un equipo compartido cierra todas las pestañas. Conserva tu frase fuera del diario."
      ]
    ];
    const advance = coachAt(root,steps,finishTour);
    stage.addEventListener("input",event=>{
      if (event.target.matches(".live")) advance(0);
    },{once:true});
  }


  return {coachAt, readerCoach};
}
