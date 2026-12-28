import { CFG, db, state } from "./config.js";
import { clamp, el } from "./utilidades.js";

// ===== Fotografías y fondos =====

// Reduce una imagen a 1400 px como máximo y la convierte a JPG (calidad 0,82) para que pese menos.
function shrink(f) {
  if (f.size > 20 * 1024 * 1024 || !/^image\/(jpeg|png|webp|gif|avif)$/i.test(f.type))
    return Promise.reject({ status: 413 });
  return new Promise(function (res, no) {
    var im = new Image();
    im.onload = function () {
      URL.revokeObjectURL(im.src);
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
      URL.revokeObjectURL(im.src);
      no({ status: 415 });
    };
    im.src = URL.createObjectURL(f);
  });
}

// Reduce una foto y la sube al almacenamiento de Supabase; devuelve su dirección pública.
async function uploadPhoto(file) {
  var blob = await shrink(file),
    path = state.user.id + "/" + (crypto.randomUUID ? crypto.randomUUID() : Date.now()) + ".jpg",
    r = await db.storage.from("diary").upload(path, blob, { contentType: "image/jpeg" });
  if (r.error) throw r.error;
  return db.storage.from("diary").getPublicUrl(path).data.publicUrl;
}

// Dibuja una fotografía pegada en la página (posición, tamaño y giro en %, grados).
function photoElement(q) {
  let im = el("div", "ph"),
    frame = el("div", "crop"),
    pic = el("img");
  im.dataset.frame = +q.frame || 0;
  pic.alt = "";
  pic.draggable = false;
  if (isDiaryImage(q.u)) pic.src = q.u;
  pic.style.transform = "scale(" + clamp(+q.zoom || 1, 1, 4) + ")";
  pic.style.transformOrigin = clamp(q.cx ?? 50, 0, 100) + "% " + clamp(q.cy ?? 50, 0, 100) + "%";
  frame.append(pic);
  im.append(frame);
  if (q.caption) im.append(el("span", "raw", q.caption));

  im.style.left = (+q.x || 0) + "%";
  im.style.top = (q.m ? +q.y || 0 : (384 + (+q.y || 0) * 2.56) / 6.8) + "%";
  im.style.width = (+q.w || 40) + "%";
  im.style.transform = "rotate(" + (+q.r || 0) + "deg)";
  return im;
}

// Dibuja la imagen de fondo de una página con su posición, opacidad y velo.
function backgroundElement(c) {
  if (!c || !isDiaryImage(c.u)) return null;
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

// Comprueba que una dirección sea segura: solo se aceptan fotos guardadas en tu propio
// almacenamiento de Supabase (así nadie puede enlazar imágenes de otros servidores).
function isDiaryImage(u) {
  return typeof u === "string" && u.indexOf(CFG.url + "/storage/v1/object/public/diary/") === 0;
}

export { backgroundElement, isDiaryImage, photoElement, uploadPhoto };
