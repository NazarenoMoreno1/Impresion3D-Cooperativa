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
import {
  getAuth, onAuthStateChanged, signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import emailjs from "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/+esm";
import { firebaseConfig } from "./firebase-config.js";
import {
  EMAILJS_PUBLIC_KEY, EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, NOTIFY_EMAIL, LOGO_URL,
} from "./email-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);
const auth = getAuth(app);

// ¿Firebase tiene credenciales reales cargadas? (si no, el enlace a /admin
// se mantiene oculto en la vista pública).
const FIREBASE_READY =
  !!firebaseConfig?.apiKey && firebaseConfig.apiKey !== "TU_API_KEY";

// EmailJS sólo se considera "listo" si las 3 credenciales fueron completadas
// en js/email-config.js. Mientras tanto, el pedido se guarda igual y sólo se
// omite el aviso por correo (con un warning claro en consola).
const EMAILJS_READY =
  !!EMAILJS_PUBLIC_KEY && EMAILJS_PUBLIC_KEY !== "TU_PUBLIC_KEY" &&
  !!EMAILJS_SERVICE_ID && EMAILJS_SERVICE_ID !== "TU_SERVICE_ID" &&
  !!EMAILJS_TEMPLATE_ID && EMAILJS_TEMPLATE_ID !== "TU_TEMPLATE_ID";

if (EMAILJS_READY) {
  emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
} else {
  console.warn(
    "[EmailJS] Aviso por correo DESACTIVADO: completá js/email-config.js " +
    "(EMAILJS_PUBLIC_KEY / EMAILJS_SERVICE_ID / EMAILJS_TEMPLATE_ID). Ver README.md, sección 2."
  );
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
    if (!EMAILJS_READY) {
      console.warn("[EmailJS] Sin credenciales: se omitió el aviso por correo. Ver js/email-config.js y README.md.");
      return;
    }
    await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
      to_email: NOTIFY_EMAIL,       // destinatario (campo "To email" del template)
      reply_to: pedido.email,       // responder-a: escribe directo al alumno
      logo_url: LOGO_URL,           // logo del encabezado del correo
      nombre: pedido.nombre,
      curso: pedido.curso,
      email: pedido.email,
      fecha: fmtDate(pedido.fecha),
      archivo: pedido.fileURL
        ? `${pedido.fileName} (${fmtBytes(pedido.fileSize)})`
        : `${pedido.fileName} — archivo no adjunto (Firebase sin configurar)`,
      archivo_url: pedido.fileURL || "#",
      estado: pedido.status,
      fecha_envio: new Date().toLocaleString("es-AR"),
    });
    console.info("[EmailJS] Aviso de nuevo pedido enviado a", NOTIFY_EMAIL);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validateAll()) { toast("Revisá los campos marcados en rojo."); return; }

    // Sin credenciales de Firebase no se puede subir el archivo ni guardar el
    // pedido. Si EmailJS SÍ está configurado, igual mandamos un aviso de
    // PRUEBA (solo datos del formulario, sin link de archivo) para verificar
    // que el correo llega — el pedido no se guarda. Si tampoco hay EmailJS,
    // cortamos con un mensaje claro en vez de quedar "Enviando..." colgado.
    if (!FIREBASE_READY) {
      if (!EMAILJS_READY) {
        toast("Falta configurar js/firebase-config.js (y js/email-config.js). Ver README.");
        console.error("[Config] Firebase y EmailJS sin configurar: no hay nada que enviar.");
        return;
      }
      const btnT = $("#submit-btn");
      btnT.disabled = true;
      btnT.innerHTML = '<span style="display:flex;align-items:center;gap:.5rem;"><i data-lucide="loader-2" class="w-4 h-4 spin"></i> Enviando...</span>';
      refreshIcons();
      try {
        await sendNotificationEmail({
          nombre: $("#f-nombre").value.trim(),
          curso: $("#f-curso").value,
          email: $("#f-email").value.trim(),
          fecha: $("#f-fecha").value,
          fileName: selectedFile ? selectedFile.name : "(sin archivo)",
          fileSize: selectedFile ? selectedFile.size : 0,
          fileURL: "",
          status: "Pendiente",
        });
        showSuccess();
        resetForm();
        toast("Aviso de PRUEBA enviado. Sin Firebase el pedido no se guarda ni se sube el archivo.");
      } catch (err) {
        console.error("[EmailJS] Falló el envío de prueba:", err);
        toast("No se pudo enviar el email de prueba. Revisá js/email-config.js y la consola (F12).");
      } finally {
        btnT.disabled = false;
        btnT.innerHTML = '<span style="display:flex;align-items:center;gap:.5rem;"><i data-lucide="send" class="w-4 h-4"></i> Enviar Pedido</span>';
        refreshIcons();
      }
      return;
    }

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
        // Guarda de tiempo: si la subida se estanca (red, CORS, reglas de
        // Storage mal configuradas) el SDK reintenta sin cortar nunca. A los
        // 90 s cancelamos y devolvemos un error legible.
        const timer = setTimeout(() => {
          try { uploadTask.cancel(); } catch (_) {}
          reject(new Error("La subida del archivo tardó demasiado. Revisá la conexión y las reglas de Storage."));
        }, 90000);

        uploadTask.on("state_changed",
          (snap) => {
            const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
            $("#dz-progress").style.width = pct + "%";
          },
          (err) => { clearTimeout(timer); reject(err); },
          () => { clearTimeout(timer); resolve(); }
        );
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

      // 4) El pedido ya quedó guardado de forma segura. Mostramos el éxito
      //    SIN esperar al correo, para no bloquear al alumno ni marcar como
      //    "error" un pedido que en realidad se registró bien.
      showSuccess();
      resetForm();

      // 5) Aviso por email a la cooperativa: best-effort. El pedido ya está
      //    guardado, así que pase lo que pase con el correo no se pierde.
      if (!EMAILJS_READY) {
        console.warn("[EmailJS] Pedido guardado, pero el aviso por correo NO se envió: faltan credenciales en js/email-config.js. Ver README.md, sección 2.");
        toast("Pedido registrado. Falta configurar el envío de email (js/email-config.js).");
      } else {
        sendNotificationEmail(pedido).catch((mailErr) => {
          console.error("[EmailJS] No se pudo enviar el aviso por correo:", mailErr);
          toast("Pedido registrado. El aviso por email a la cooperativa quedó pendiente.");
        });
      }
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
  colors: ["#10B981", "#0F172A", "#1E3A8A", "#F59E0B", "#34D399"],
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

/* ================================================================
   ACCESO AL PANEL DE ADMINISTRACIÓN (dinámico según Firebase Auth)
   - El enlace del header arranca con [hidden]: invisible para todos.
   - onAuthStateChanged: si hay un usuario de la cooperativa con sesión
     iniciada, se muestra el enlace a /admin. Al cerrar sesión (acá o en
     el propio panel) desaparece solo, sin recargar la página.
   ================================================================ */
const AdminNav = (() => {
  function init() {
    const nav = $("#admin-nav");
    if (!nav) return;

    $("#admin-logout")?.addEventListener("click", async () => {
      try {
        await signOut(auth);
        toast("Sesión de administración cerrada.");
      } catch (err) {
        console.error(err);
      }
    });

    // Sin credenciales de Firebase el enlace queda oculto (no hay sesión posible).
    if (!FIREBASE_READY) return;

    try {
      onAuthStateChanged(auth, (user) => {
        nav.hidden = !user;
        document.body.classList.toggle("is-authed", !!user);
        if (user) refreshIcons();
      });
    } catch (err) {
      console.warn("[Auth] No se pudo inicializar la sesión:", err);
    }
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", () => {
  $("#year").textContent = new Date().getFullYear();
  Form.init();
  StatusLookup.init();
  AdminNav.init();
  refreshIcons();
});
