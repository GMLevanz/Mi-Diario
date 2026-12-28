import { db, root, state } from "./config.js";
import { alert, confirm, tr } from "./idioma.js";
import {
  btn,
  choices,
  clamp,
  el,
  fold,
  input,
  labelField,
  panel,
  uploadError,
} from "./utilidades.js";

// ===== Efectos de sonido =====

let audioContext;

// true si los sonidos están activados (por defecto sí).
function soundOn() {
  try {
    return localStorage.getItem("pd_snd") !== "0";
  } catch (e) {
    return true;
  }
}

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
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    var comp = audioContext.createDynamicsCompressor(); // evita que se sature si suenan varios a la vez
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    MASTER = audioContext.createGain();
    MASTER.gain.value = 0.9;
    MASTER.connect(comp);
    comp.connect(audioContext.destination);
  }
  if (audioContext.state === "suspended" && audioContext.resume) {
    var p = audioContext.resume();
    if (p && p.catch) p.catch(function () {});
  }
  return audioContext;
}

// Ruido de 2 s: «white» (agudo, como aire), «pink» (más suave, como roce de papel)
// o «brown» (muy grave, para golpes sordos).
function noiseBuf(kind) {
  if (NOISE[kind]) return NOISE[kind];
  var n = (audioContext.sampleRate * 2) | 0,
    b = audioContext.createBuffer(1, n, audioContext.sampleRate),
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
  var t0 = audioContext.currentTime + (o.t || 0),
    d = o.d * (0.93 + Math.random() * 0.14),
    src = audioContext.createBufferSource(),
    f = audioContext.createBiquadFilter(),
    g = audioContext.createGain(),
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
  if (o.pan && audioContext.createStereoPanner) {
    var p = audioContext.createStereoPanner();
    p.pan.value = o.pan;
    g.connect(p);
    p.connect(MASTER);
  } else g.connect(MASTER);
  src.start(t0, Math.random() * 1.2); // empieza en un punto distinto del ruido cada vez
  src.stop(t0 + d + 0.02);
}

// Nota suave (para avisos): f frecuencia (f1 = final), t inicio, d duración, v volumen.
function tone(o) {
  var t0 = audioContext.currentTime + (o.t || 0),
    os = audioContext.createOscillator(),
    g = audioContext.createGain();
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
function playSound(k) {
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

// ===== Ambiente =====

// Ambiente independiente de los efectos breves
let room,
  volume = 0.22,
  scene = 0;

function stopRoom() {
  if (room) {
    room.sources.forEach((s) => s.stop());
    room.g.disconnect();
    room = null;
  }
  scene = 0;
}

function ambience() {
  let m = panel("Ambiente"),
    list = choices(["Silencio", "Lluvia suave", "Cafetería lejana", "Ventilador", "Noche"]),
    level = input("range");
  list.value = scene;
  level.value = volume * 100;
  level.oninput = () => {
    volume = level.value / 100;
    if (room) room.g.gain.setTargetAtTime(volume, audioContext.currentTime, 0.08);
  };
  list.onchange = () => {
    stopRoom();
    scene = +list.value;
    if (!scene) return;
    audio();
    let g = audioContext.createGain();
    room = { sources: [], g };
    g.gain.value = volume;
    g.connect(audioContext.destination);
    function layer(kind, freq, q, gain, rate) {
      let s = audioContext.createBufferSource(),
        f = audioContext.createBiquadFilter(),
        a = audioContext.createGain(),
        l = audioContext.createOscillator(),
        mod = audioContext.createGain();
      s.buffer = noiseBuf(kind);
      s.loop = true;
      f.type = "bandpass";
      f.frequency.value = freq;
      f.Q.value = q;
      a.gain.value = gain;
      l.frequency.value = rate;
      mod.gain.value = gain * 0.38;
      l.connect(mod).connect(a.gain);
      s.connect(f).connect(a).connect(g);
      s.start();
      l.start();
      room.sources.push(s, l);
    }
    layer("brown", scene === 3 ? 118 : 340, 1, 0.53, 0.083);
    if (scene === 1) layer("pink", 2600, 0.65, 0.62, 0.19);
    if (scene === 2)
      [310, 560, 910, 1500].forEach((f, k) => layer("pink", f, 4, 0.56, 0.39 + k * 0.18));
    if (scene === 3) layer("pink", 185, 9, 0.8, 2.1);
    if (scene === 4) layer("white", 4300, 65, 0.14, 3.4);
  };
  m.bx.append(list, labelField("Volumen", level), m.close);
}

// ===== Grabación y reproducción de voz =====

// Voz. El navegador decodifica el formato nativo de MediaRecorder.
// Se conservan 120 ms a cada lado de la voz, sin cortar pausas internas.

function encodeVoice(buffer) {
  let a = buffer.getChannelData(0),
    rate = buffer.sampleRate,
    start = 0,
    end = a.length;
  while (start < end && Math.abs(a[start]) < 0.012) start++;
  if (start === end) return null;
  while (end > start && Math.abs(a[end - 1]) < 0.012) end--;
  a = a.subarray(Math.max(0, start - Math.floor(0.12 * rate)), end + Math.floor(0.12 * rate));
  let bytes = a.length * 2,
    v = new DataView(new ArrayBuffer(44 + bytes)),
    bars = Array(32).fill(0);
  function ascii(p, s) {
    [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
  }
  ascii(0, "RIFF");
  ascii(8, "WAVEfmt ");
  ascii(36, "data");
  for (let [p, x] of [
    [4, 36 + bytes],
    [16, 16],
    [24, rate],
    [28, rate * 2],
    [40, bytes],
  ])
    v.setUint32(p, x, true);
  for (let [p, x] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    v.setUint16(p, x, true);
  for (let i = 0; i < a.length; i++) {
    let k = Math.floor((i * 32) / a.length);
    bars[k] = Math.max(bars[k], Math.abs(a[i]));
    v.setInt16(44 + i * 2, clamp(a[i], -1, 1) * 32767, true);
  }
  let peak = Math.max(...bars);
  return {
    blob: new Blob([v.buffer], { type: "audio/wav" }),
    meta: {
      bars: bars.map((x) => Math.round((x / peak) * 16)),
      seconds: Math.max(1, Math.round(a.length / rate)),
    },
  };
}

function duration(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
let playing;

function player(v) {
  let b = btn("voice"),
    icon = el("span", null, "▷"),
    wave = el("span", "wave"),
    sound;
  b.title = v.note || "Reproducir";
  b.setAttribute("aria-label", tr("Reproducir") + " " + duration(v.seconds));
  for (let h of Array.isArray(v.bars) ? v.bars.slice(0, 32) : []) {
    let bar = el("i");
    bar.style.height = clamp(+h || 2, 2, 16) + "px";
    wave.append(bar);
  }
  b.append(icon, wave, el("span", null, duration(v.seconds)));
  b.onclick = async () => {
    if (sound && !sound.paused) {
      sound.pause();
      return;
    }
    b.disabled = true;
    try {
      if (!sound) {
        if (!/^[a-f0-9-]+\/[a-f0-9-]+\.wav$/i.test(v.path)) throw Error();
        let r = await db.storage.from("diary-voice").download(v.path);
        if (r.error) throw r.error;
        if (!b.isConnected) return;
        sound = new Audio(URL.createObjectURL(r.data));
        sound.onpause = () => (icon.textContent = "▷");
        let observer = new MutationObserver(() => {
          if (!b.isConnected) {
            observer.disconnect();
            sound.pause();
            URL.revokeObjectURL(sound.src);
            if (playing === sound) playing = null;
          }
        });
        observer.observe(root, { childList: true, subtree: true });
      }
      playing?.pause();
      playing = sound;
      await sound.play();
      icon.textContent = "Ⅱ";
    } catch {
      alert("No se pudo reproducir la nota.");
    } finally {
      b.disabled = false;
    }
  };
  return b;
}

function recorder(e, touch, actions) {
  let rec,
    stream,
    timer,
    pending,
    recBtn = btn(null, "Grabar"),
    retry = btn(null, "Reintentar", upload),
    note = input("text", e.cfg.voice?.note || ""),
    sample = el("div"),
    msg = el("p", "cap"),
    remove = btn(null, "Quitar nota", () => {
      if (!confirm("¿Quitar la nota de esta página?")) return;
      delete e.cfg.voice;
      note.value = "";
      show();
      touch();
    });
  let box = fold("Nota de voz · 90 s", sample, note, recBtn, retry, remove, msg);
  note.maxLength = 160;
  note.placeholder = "Contexto o transcripción";
  note.oninput = () => {
    if (e.cfg.voice) {
      e.cfg.voice = { ...e.cfg.voice, note: note.value };
      touch();
    }
  };
  function show() {
    sample.replaceChildren();
    remove.hidden = !e.cfg.voice;
    retry.hidden = !pending;
    if (e.cfg.voice) sample.append(player(e.cfg.voice));
  }

  function lock(b) {
    for (let x of [...actions, recBtn, retry, remove]) x.disabled = b;
    if (!b && pending) for (let x of actions.slice(1)) x.disabled = true;
  }

  function release() {
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  let observer = new MutationObserver(() => {
    if (!box.isConnected) {
      observer.disconnect();
      release();
    }
  });
  observer.observe(root, { childList: true, subtree: true });
  async function upload() {
    if (!pending) return;
    lock(true);
    msg.textContent = "Subiendo…";
    try {
      let path = state.user.id + "/" + crypto.randomUUID() + ".wav",
        r = await db.storage
          .from("diary-voice")
          .upload(path, pending.blob, { contentType: "audio/wav" });
      if (r.error) throw r.error;
      if (!box.isConnected) return;
      e.cfg.voice = { ...pending.meta, path, note: note.value };
      pending = null;
      touch();
      msg.textContent = "";
    } catch (x) {
      msg.textContent = uploadError(x);
    } finally {
      lock(false);
      show();
    }
  }
  recBtn.onclick = async () => {
    if (rec?.state === "recording") {
      recBtn.disabled = true;
      rec.stop();
      release();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      msg.textContent = "Micrófono no disponible. Usa HTTPS y un navegador compatible.";
      return;
    }
    lock(true);
    try {
      audio();
      playing?.pause();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!box.isConnected) return release();
      let chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        release();
        lock(true);
        recBtn.textContent = "Grabar";
        if (!box.isConnected) return;
        try {
          let data = await audioContext.decodeAudioData(await new Blob(chunks).arrayBuffer());
          pending = encodeVoice(data);
          if (!pending) throw Error();
          await upload();
        } catch {
          msg.textContent = "No se detectó voz o el audio no es compatible.";
          lock(false);
        }
      };
      rec.start();
      recBtn.textContent = "Detener";
      recBtn.disabled = false;
      msg.textContent = "Grabando…";
      timer = setTimeout(() => recBtn.click(), 90000);
    } catch {
      release();
      lock(false);
      msg.textContent = "Revisa el permiso del micrófono.";
    }
  };
  box.hasPending = () => !!pending;
  show();
  return box;
}

export { ambience, playSound, player, recorder, soundOn, stopRoom };
