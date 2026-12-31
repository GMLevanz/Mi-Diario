"use strict";

function crearSonidos() {
  let AC;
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
  var LEVEL = {
    page: 9,
    pageback: 9,
    open: 10,
    close: 14,
    new: 11,
    photo: 30,
    crumple: 4,
    ok: 3,
    err: 2.5,
    tap: 25,
  };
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
      b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0,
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
      d = o.d * (0.93 + Math.random() * 0.14),
      src = AC.createBufferSource(),
      f = AC.createBiquadFilter(),
      g = AC.createGain(),
      at = Math.min(o.a || 0.01, d * 0.5);
    src.buffer = noiseBuf(o.kind || "white");
    f.type = o.type || "bandpass";
    f.Q.value = o.q || 0.8;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    f.frequency.setValueAtTime(o.f0 * (0.92 + Math.random() * 0.16), t0);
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
        q: 0.8 + Math.random(),
        pan: (Math.random() - 0.5) * 0.45,
        t: t + Math.random() * d,
        d: 0.004 + Math.random() * 0.012,
        v: v * 0.7 * (0.4 + Math.random() * 0.6), // crujidos discretos: que den textura sin molestar
        a: 0.001,
      });
  }
  var SOUNDS = {
    paste() {
      burst({ kind: "pink", d: 0.14, f0: 2700, f1: 570, v: 0.025 });
    },
    erase() {
      burst({ d: 0.064, f0: 800, f1: 2200, v: 0.007 });
    },
    sealed() {
      SOUNDS.open();
      burst({ kind: "brown", d: 0.42, f0: 150, f1: 380, v: 0.08 });
    },
    resolved() {
      SOUNDS.ok();
      crackle(0.04, 0.12, 6, 0.009, 500, 2100);
    },
    // Pasar una hoja: roce con barrido de frecuencia, crujidos y el apoyo final sobre la otra página.
    // dir = 1 (hacia delante, de grave a agudo) o -1 (hacia atrás, de agudo a grave).
    page: function (dir) {
      var r = 0.85 + Math.random() * 0.3,
        d = 0.3 * r,
        up = dir >= 0,
        pan = (up ? 1 : -1) * 0.15;
      burst({
        kind: "pink",
        type: "bandpass",
        f0: up ? 1300 : 4200,
        f1: up ? 4200 : 1300,
        q: 0.7,
        d: d,
        v: 0.11,
        a: 0.05 * r,
        pan: pan,
      });
      burst({
        kind: "white",
        type: "highpass",
        f0: 5200,
        q: 0.5,
        d: d * 0.8,
        v: 0.025,
        a: 0.04,
        pan: pan,
      });
      crackle(0.02, d * 0.7, 7 + ((Math.random() * 5) | 0), 0.05, 2500, 7500);
      burst({
        kind: "brown",
        type: "lowpass",
        f0: 200,
        q: 0.7,
        t: d * 0.78,
        d: 0.09,
        v: 0.1,
        a: 0.004,
        pan: pan,
      });
      burst({
        kind: "white",
        type: "bandpass",
        f0: 1100,
        q: 1.5,
        t: d * 0.8,
        d: 0.03,
        v: 0.03,
        a: 0.002,
        pan: pan,
      });
    },
    // Abrir el libro: golpe sordo de la tapa, crujido del lomo y hojas que se abren.
    open: function () {
      burst({ kind: "brown", type: "lowpass", f0: 160, q: 0.7, d: 0.2, v: 0.16, a: 0.006 });
      burst({
        kind: "brown",
        type: "bandpass",
        f0: 200,
        f1: 330,
        q: 3,
        t: 0.02,
        d: 0.45,
        v: 0.04,
        a: 0.1,
      });
      burst({
        kind: "pink",
        type: "bandpass",
        f0: 1000,
        f1: 3400,
        q: 0.7,
        t: 0.12,
        d: 0.4,
        v: 0.08,
        a: 0.1,
      });
      crackle(0.15, 0.35, 10, 0.045, 2000, 7000);
    },
    // Cerrar el libro: golpe grave y un soplo de aire.
    close: function () {
      burst({ kind: "brown", type: "lowpass", f0: 130, q: 0.8, d: 0.22, v: 0.22, a: 0.004 });
      burst({ kind: "white", type: "bandpass", f0: 650, q: 1.2, d: 0.05, v: 0.05, a: 0.002 });
      burst({
        kind: "pink",
        type: "bandpass",
        f0: 2800,
        f1: 900,
        q: 0.7,
        d: 0.18,
        v: 0.05,
        a: 0.02,
      });
    },
    // Página o libro nuevo: una hoja limpia que se desliza y se apoya.
    new: function () {
      burst({
        kind: "pink",
        type: "bandpass",
        f0: 2000,
        f1: 5200,
        q: 0.8,
        d: 0.17,
        v: 0.09,
        a: 0.03,
      });
      crackle(0.02, 0.12, 4, 0.04, 3000, 8000);
      burst({
        kind: "brown",
        type: "lowpass",
        f0: 300,
        q: 0.7,
        t: 0.16,
        d: 0.06,
        v: 0.04,
        a: 0.003,
      });
    },
    // Fotografía colocada: palmadita suave y roce de papel fotográfico.
    photo: function () {
      burst({ kind: "brown", type: "lowpass", f0: 420, q: 0.7, d: 0.07, v: 0.1, a: 0.003 });
      burst({
        kind: "pink",
        type: "bandpass",
        f0: 1800,
        f1: 2600,
        q: 0.8,
        t: 0.04,
        d: 0.12,
        v: 0.04,
        a: 0.02,
      });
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
      if (["page", "pageback", "open", "close", "photo", "crumple"].includes(k))
        burst({
          kind: "pink",
          d: 0.12 + Math.random() * 0.19,
          t: 0.015,
          f0: 350 + Math.random() * 230,
          f1: 1800,
          v: 0.008,
        });
      if (k === "pageback") SOUNDS.page(-1);
      else (SOUNDS[k] || SOUNDS.open)(1);
    } catch (e) {}
  }
  return {audio, noiseBuf, snd, soundOn};
}
