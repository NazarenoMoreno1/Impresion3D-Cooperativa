// ================================================================
// LÓGICA DE LA VISTA PÚBLICA (alumnos)
// - Formulario de pedido con subida de archivo a Firebase Storage
//   y registro en Firestore.
// - Notificación automática por email vía EmailJS (gratis, sin
//   backend y sin necesitar el plan pago de Firebase). Ver README.md.
// - Buscador de estado de pedido por email, en tiempo real (onSnapshot).
// ================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, setDoc, query, where, orderBy,
  onSnapshot, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getStorage, ref, uploadBytesResumable, getDownloadURL,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import emailjs from "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/+esm";
import { firebaseConfig } from "./firebase-config.js";
import { EMAILJS_PUBLIC_KEY, EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, NOTIFY_EMAIL } from "./email-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

if (EMAILJS_PUBLIC_KEY !== "TU_PUBLIC_KEY") {
  emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
}

const ALLOWED_EXT = ["stl", "obj", "3mf"];
const MAX_FILE_MB = 50;

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $all = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

function fmtBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 ** 2).toFixed(1) + " MB";
}
function fmtDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" });
}
function toast(msg) {
  const el = $("#toast");
  $("#toast-msg").textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 3400);
}
function refreshIcons() { if (window.lucide) lucide.createIcons(); }

/* ================================================================
   FORMULARIO DE PEDIDO
   ================================================================ */
const Form = (() => {
  let selectedFile = null;

  function validateField(sel, isValid, msg) {
    const input = $(sel);
    const field = input.closest(".field");
    const ok = isValid(input.value);
    field.classList.toggle("is-valid", ok && input.value.length > 0);
    field.classList.toggle("is-invalid", !ok && input.value.length > 0);
    $(".field-error", field).textContent = (!ok && input.value.length > 0) ? msg : "";
    return ok;
  }

  function acceptFile(file) {
    const ext = file.name.split(".").pop().toLowerCase();
    const errEl = $("#file-error");

    if (!ALLOWED_EXT.includes(ext)) {
      errEl.textContent = "Formato no permitido. Usá .stl, .obj o .3mf.";
      return;
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      errEl.textContent = `El archivo supera el máximo de ${MAX_FILE_MB}MB.`;
      return;
    }
    errEl.textContent = "";
    selectedFile = file;

    $("#dz-empty").hidden = true;
    $("#dz-file").hidden = false;
    $("#dropzone").classList.add("has-file");
    $("#dz-filename").textContent = file.name;
    $("#dz-filesize").textContent = fmtBytes(file.size);
    $("#dz-progress").style.width = "0%";
    refreshIcons();
  }

  function resetFile() {
    selectedFile = null;
    $("#f-file").value = "";
    $("#dz-empty").hidden = false;
    $("#dz-file").hidden = true;
    $("#dropzone").classList.remove("has-file");
    $("#dz-progress").style.width = "0%";
    $("#file-error").textContent = "";
  }

  function initDropzone() {
    const dz = $("#dropzone");
    const input = $("#f-file");

    dz.addEventListener("click", () => input.click());
    ["dragenter", "dragover"].forEach(evt =>
      dz.addEventListener(evt, (e) => { e.preventDefault(); dz.classList.add("dragover"); })
    );
    ["dragleave", "drop"].forEach(evt =>
      dz.addEventListener(evt, (e) => { e.preventDefault(); dz.classList.remove("dragover"); })
    );
    dz.addEventListener("drop", (e) => {
      if (e.dataTransfer.files.length) acceptFile(e.dataTransfer.files[0]);
    });
    input.addEventListener("change", (e) => {
      if (e.target.files.length) acceptFile(e.target.files[0]);
    });
    $("#dz-remove").addEventListener("click", (e) => { e.stopPropagation(); resetFile(); });
  }

  function validateAll() {
    const nameOk = validateField("#f-nombre", v => v.trim().length >= 3, "Ingresá tu nombre y apellido completo.");
    const emailOk = validateField("#f-email", v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Ingresá un email válido.");
    const fechaOk = validateField("#f-fecha", v => !!v, "Seleccioná una fecha.");
    const cursoOk = !!$("#f-curso").value;
    if (!cursoOk) $(".field-error", $("#f-curso").closest(".field")).textContent = "Seleccioná el curso.";

    let fileOk = true;
    if (!selectedFile) {
      $("#file-error").textContent = "Subí tu archivo 3D antes de continuar.";
      fileOk = false;
    }
    return nameOk && emailOk && fechaOk && cursoOk && fileOk;
  }

  function resetForm() {
    $("#order-form").reset();
    $all(".field", $("#order-form")).forEach(f => f.classList.remove("is-valid", "is-invalid"));
    $all(".field-error").forEach(e => e.textContent = "");
    $("#f-curso").classList.remove("has-value");
    resetFile();
  }

  function showSuccess() {
    const overlay = $("#success-overlay");
    overlay.hidden = false;
    const circle = $(".check-circle"), mark = $(".check-mark");
    [circle, mark].forEach(el => { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; });
    Confetti.burst();
  }

  async function sendNotificationEmail(pedido) {
    if (EMAILJS_PUBLIC_KEY === "TU_PUBLIC_KEY") {
      console.warn("[EmailJS] No configurado: se omitió el envío de email. Ver js/email-config.js y README.md.");
      return;
    }
    await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
      to_email: NOTIFY_EMAIL,
      nombre: pedido.nombre,
      curso: pedido.curso,
      email: pedido.email,
      fecha: fmtDate(pedido.fecha),
      archivo: `${pedido.fileName} (${fmtBytes(pedido.fileSize)})`,
      archivo_url: pedido.fileURL,
      estado: pedido.status,
      fecha_envio: new Date().toLocaleString("es-AR"),
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validateAll()) { toast("Revisá los campos marcados en rojo."); return; }

    const btn = $("#submit-btn");
    btn.disabled = true;
    btn.innerHTML = '<span style="display:flex;align-items:center;gap:.5rem;"><i data-lucide="loader-2" class="w-4 h-4 spin"></i> Enviando...</span>';
    refreshIcons();

    try {
      // 1) Pre-generar el ID del pedido del lado del cliente (sin escribir
      //    aún en Firestore) para poder nombrar la ruta del archivo en Storage.
      const newDocRef = doc(collection(db, "pedidos"));

      // 2) Subir el archivo 3D a Storage con progreso real.
      const filePath = `pedidos/${newDocRef.id}/${selectedFile.name}`;
      const storageRef = ref(storage, filePath);
      const uploadTask = uploadBytesResumable(storageRef, selectedFile);

      await new Promise((resolve, reject) => {
        uploadTask.on("state_changed", (snap) => {
          const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
          $("#dz-progress").style.width = pct + "%";
        }, reject, resolve);
      });

      const fileURL = await getDownloadURL(storageRef);

      // 3) Recién ahora se escribe el pedido completo en Firestore, en una
      //    sola operación (evita pedidos "huérfanos" sin archivo si algo falla).
      const pedido = {
        nombre: $("#f-nombre").value.trim(),
        curso: $("#f-curso").value,
        email: $("#f-email").value.trim(),
        fecha: $("#f-fecha").value,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        filePath,
        fileURL,
        status: "Pendiente",
        createdAt: serverTimestamp(),
      };
      await setDoc(newDocRef, pedido);

      // 4) Disparar la notificación por email a la cooperativa.
      await sendNotificationEmail(pedido);

      showSuccess();
      resetForm();
    } catch (err) {
      console.error(err);
      toast("Ocurrió un error al enviar el pedido. Intentá nuevamente.");
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span style="display:flex;align-items:center;gap:.5rem;"><i data-lucide="send" class="w-4 h-4"></i> Enviar Pedido</span>';
      refreshIcons();
    }
  }

  function init() {
    const today = new Date().toISOString().split("T")[0];
    $("#f-fecha").setAttribute("min", today);

    $("#f-nombre").addEventListener("input", () => validateField("#f-nombre", v => v.trim().length >= 3, "Ingresá tu nombre y apellido completo."));
    $("#f-email").addEventListener("input", () => validateField("#f-email", v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Ingresá un email válido."));
    $("#f-fecha").addEventListener("change", () => validateField("#f-fecha", v => !!v, "Seleccioná una fecha."));
    $("#f-curso").addEventListener("change", (e) => {
      e.target.classList.toggle("has-value", !!e.target.value);
      validateField("#f-curso", v => !!v, "Seleccioná el curso.");
    });

    initDropzone();
    $("#order-form").addEventListener("submit", handleSubmit);
    $("#close-success").addEventListener("click", () => { $("#success-overlay").hidden = true; });
  }

  return { init };
})();

/* ================================================================
   CONFETI (celebración al enviar)
   ================================================================ */
const Confetti = {
  colors: ["#234083", "#2FA84F", "#E1BA22", "#122144"],
  burst(count = 46) {
    for (let i = 0; i < count; i++) {
      const piece = document.createElement("div");
      piece.style.position = "fixed";
      piece.style.top = "-5vh";
      piece.style.left = Math.random() * 100 + "vw";
      piece.style.width = "9px";
      piece.style.height = "16px";
      piece.style.zIndex = 70;
      piece.style.background = this.colors[Math.floor(Math.random() * this.colors.length)];
      piece.style.borderRadius = Math.random() > .5 ? "50%" : "2px";
      const duration = (2.2 + Math.random() * 1.4);
      piece.style.animation = `confettiFall ${duration}s linear forwards`;
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), duration * 1000 + 100);
    }
  }
};
// keyframes inyectados una sola vez
const style = document.createElement("style");
style.textContent = `@keyframes confettiFall{0%{transform:translateY(-10vh) rotate(0deg);opacity:1;}100%{transform:translateY(110vh) rotate(540deg);opacity:0;}}`;
document.head.appendChild(style);

/* ================================================================
   BUSCADOR DE ESTADO DE PEDIDO (público, por email, en tiempo real)
   ================================================================ */
const StatusLookup = (() => {
  let unsubscribe = null;
  const STATUS_LABEL = {
    "Pendiente": "Pendiente",
    "En Impresión": "En Impresión",
    "Listo para retirar": "Listo para retirar",
    "Cancelado": "Cancelado",
  };
  const STATUS_CLASS = {
    "Pendiente": "badge-Pendiente",
    "En Impresión": "badge-EnImpresion",
    "Listo para retirar": "badge-Listo",
    "Cancelado": "badge-Cancelado",
  };

  function render(list) {
    const box = $("#lookup-results");
    if (!list.length) {
      box.innerHTML = `<p class="text-sm text-slate-400 text-center py-4">No encontramos pedidos con ese email.</p>`;
      return;
    }
    box.innerHTML = list.map(p => `
      <div class="flex items-center justify-between gap-3 py-3 border-b border-slate-100 last:border-0">
        <div class="min-w-0">
          <p class="text-sm font-semibold truncate">${p.fileName || "Pedido"}</p>
          <p class="text-xs text-slate-400">${p.curso || ""} · ${p.fecha ? fmtDate(p.fecha) : ""}</p>
        </div>
        <span class="badge ${STATUS_CLASS[p.status] || "badge-Pendiente"} shrink-0">
          <span class="badge-dot"></span>${STATUS_LABEL[p.status] || p.status}
        </span>
      </div>
    `).join("");
  }

  function init() {
    $("#lookup-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const email = $("#lookup-email").value.trim();
      if (!email) return;

      if (unsubscribe) unsubscribe();
      $("#lookup-results").innerHTML = `<p class="text-sm text-slate-400 text-center py-4">Buscando...</p>`;
      $("#lookup-results-wrap").hidden = false;

      const q = query(collection(db, "pedidos"), where("email", "==", email), orderBy("createdAt", "desc"));
      unsubscribe = onSnapshot(q, (snap) => {
        render(snap.docs.map(d => d.data()));
      }, (err) => {
        console.error(err);
        $("#lookup-results").innerHTML = `<p class="text-sm text-red-500 text-center py-4">No se pudo consultar el estado. Intentá más tarde.</p>`;
      });
    });
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", () => {
  $("#year").textContent = new Date().getFullYear();
  Form.init();
  StatusLookup.init();
  refreshIcons();
});
