// ================================================================
// LÓGICA DEL PANEL DE ADMINISTRACIÓN (solo cooperativa)
// - Login con Firebase Auth (email/contraseña).
// - Listado de pedidos en tiempo real (onSnapshot) desde Firestore.
// - Cambio de estado, descarga de archivo, exportación a CSV, logout.
// ================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, query, orderBy, onSnapshot, doc, updateDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const STATUSES = ["Pendiente", "En Impresión", "Listo para retirar", "Cancelado"];
const STATUS_CLASS = {
  "Pendiente": "badge-Pendiente",
  "En Impresión": "badge-EnImpresion",
  "Listo para retirar": "badge-Listo",
  "Cancelado": "badge-Cancelado",
};

function fmtBytes(bytes) {
  if (!bytes) return "-";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 ** 2).toFixed(1) + " MB";
}
function fmtDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" });
}
function refreshIcons() { if (window.lucide) lucide.createIcons(); }

let currentOrders = [];
let unsubscribeOrders = null;

/* ================================================================
   AUTENTICACIÓN
   ================================================================ */
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#admin-email").value.trim();
  const pass = $("#admin-pass").value;
  const errEl = $("#login-error");
  const btn = $("#login-btn");

  errEl.textContent = "";
  btn.disabled = true;
  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    errEl.textContent = "Email o contraseña incorrectos.";
    console.error(err);
  } finally {
    btn.disabled = false;
  }
});

$("#logout-btn").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  if (user) {
    $("#view-login").hidden = true;
    $("#view-dashboard").hidden = false;
    $("#admin-email-label").textContent = user.email;
    startOrdersListener();
  } else {
    $("#view-login").hidden = false;
    $("#view-dashboard").hidden = true;
    if (unsubscribeOrders) { unsubscribeOrders(); unsubscribeOrders = null; }
  }
});

/* ================================================================
   LISTADO DE PEDIDOS (tiempo real)
   ================================================================ */
function startOrdersListener() {
  const q = query(collection(db, "pedidos"), orderBy("createdAt", "desc"));
  unsubscribeOrders = onSnapshot(q, (snap) => {
    currentOrders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderStats();
    renderTable();
  }, (err) => {
    console.error(err);
    $("#table-body").innerHTML = `<tr><td colspan="7" class="py-8 text-center text-sm text-red-500">Error al cargar los pedidos.</td></tr>`;
  });
}

function renderStats() {
  const counts = { "Pendiente": 0, "En Impresión": 0, "Listo para retirar": 0, "Cancelado": 0 };
  currentOrders.forEach(o => counts[o.status] !== undefined && counts[o.status]++);
  $("#stat-total").textContent = currentOrders.length;
  $("#stat-pendiente").textContent = counts["Pendiente"];
  $("#stat-impresion").textContent = counts["En Impresión"];
  $("#stat-listo").textContent = counts["Listo para retirar"];
}

function renderTable() {
  const tbody = $("#table-body");
  if (!currentOrders.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-sm text-slate-400">Todavía no hay pedidos.</td></tr>`;
    return;
  }

  tbody.innerHTML = currentOrders.map(o => `
    <tr class="border-b border-slate-100 last:border-0">
      <td class="py-3 pr-4">
        <p class="text-sm font-semibold text-innova-dark">${o.nombre || "-"}</p>
        <p class="text-xs text-slate-400">${o.curso || "-"}</p>
      </td>
      <td class="py-3 pr-4 text-sm text-slate-600">${o.email || "-"}</td>
      <td class="py-3 pr-4 text-sm text-slate-600">${fmtDate(o.fecha)}</td>
      <td class="py-3 pr-4 text-sm text-slate-600">
        ${o.fileURL
          ? `<a href="${o.fileURL}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-innova-blue font-medium hover:underline">
               <i data-lucide="download" class="w-3.5 h-3.5"></i> ${o.fileName || "archivo"}
             </a>`
          : `<span class="text-slate-300">-</span>`}
        <div class="text-[11px] text-slate-400">${fmtBytes(o.fileSize)}</div>
      </td>
      <td class="py-3 pr-4">
        <span class="badge ${STATUS_CLASS[o.status] || "badge-Pendiente"}"><span class="badge-dot"></span>${o.status}</span>
      </td>
      <td class="py-3 pr-4">
        <select data-id="${o.id}" class="js-status-select text-xs font-medium rounded-lg border border-slate-200 py-2 px-2 focus:outline-none focus:border-innova-blue">
          ${STATUSES.map(s => `<option value="${s}" ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </td>
    </tr>
  `).join("");

  document.querySelectorAll(".js-status-select").forEach(sel => {
    sel.addEventListener("change", async () => {
      try {
        await updateDoc(doc(db, "pedidos", sel.dataset.id), { status: sel.value });
      } catch (err) {
        console.error(err);
        alert("No se pudo actualizar el estado del pedido.");
      }
    });
  });

  refreshIcons();
}

/* ================================================================
   EXPORTAR A CSV
   ================================================================ */
function csvEscape(value) {
  const str = String(value ?? "");
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

$("#export-csv").addEventListener("click", () => {
  const headers = ["Nombre", "Curso", "Email", "Fecha de entrega", "Archivo", "Estado"];
  const rows = currentOrders.map(o => [
    o.nombre, o.curso, o.email, o.fecha, o.fileName, o.status,
  ]);
  const csv = [headers, ...rows].map(row => row.map(csvEscape).join(",")).join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pedidos-innovatec-${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

document.addEventListener("DOMContentLoaded", refreshIcons);
