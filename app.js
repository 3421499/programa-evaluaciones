// ── Firebase SDK (módulos ESM) ──────────────────────────────────────────────
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import {
  getFirestore, collection, getDocs, addDoc, updateDoc,
  deleteDoc, doc, query, orderBy
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

// ── 🔴 REEMPLAZA CON TU CONFIGURACIÓN DE FIREBASE ────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyAVxAKN8dSFpdx0SlobL3UJ8uCaifhcq6M",
  authDomain:        "programa-evaluaciones-gm.firebaseapp.com",
  projectId:         "programa-evaluaciones-gm",
  storageBucket:     "programa-evaluaciones-gm.firebasestorage.app",
  messagingSenderId: "607195543123",
  appId:             "1:607195543123:web:aef3908c44b7f17c1eb8a6"
};
// ─────────────────────────────────────────────────────────────────────────────

const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);

// ── Estado local ─────────────────────────────────────────────────────────────
let pacientes         = [];
let modalPacienteId   = null;
let editPacienteId    = null;
let editEvalIndex     = null;

// ── Helpers de fecha ─────────────────────────────────────────────────────────
function addWeeks(dateStr, w) {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + w * 7);
  return d.toISOString().split("T")[0];
}

function formatDate(ds) {
  if (!ds) return "—";
  const [y, m, d] = ds.split("-");
  return `${d}/${m}/${y}`;
}

function ordinal(n) {
  const s = ["","1ª","2ª","3ª","4ª","5ª","6ª","7ª","8ª","9ª","10ª"];
  return (s[n] || n + "ª") + " evaluación";
}

function initials(name) {
  return name.split(" ").slice(0, 2).map(w => w[0] || "").join("").toUpperCase();
}

function evalStatus(dateStr) {
  if (!dateStr) return { label: "Sin fecha", cls: "badge-future" };
  const hoy  = new Date(); hoy.setHours(0,0,0,0);
  const d    = new Date(dateStr + "T12:00:00");
  const diff = Math.ceil((d - hoy) / (1000 * 60 * 60 * 24));
  if (diff < 0)  return { label: "Realizada",       cls: "badge-done"   };
  if (diff === 0) return { label: "Hoy",             cls: "badge-today"  };
  if (diff <= 7)  return { label: `En ${diff} días`, cls: "badge-soon"   };
  return { label: formatDate(dateStr), cls: "badge-future" };
}

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(msg) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2800);
}

// ── Firestore: cargar ─────────────────────────────────────────────────────────
async function cargarPacientes() {
  try {
    const q   = query(collection(db, "pacientes"), orderBy("creadoEn", "desc"));
    const snap = await getDocs(q);
    pacientes  = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.error("Error cargando pacientes:", e);
  }
  updateStats();
  renderLista();
}

// ── Firestore: guardar paciente ───────────────────────────────────────────────
window.guardarPaciente = async function () {
  const nombre = document.getElementById("f-nombre").value.trim();
  const fecha  = document.getElementById("f-fecha").value;
  if (!nombre || !fecha) { alert("Completa nombre y fecha de evaluación inicial."); return; }

  const nuevo = {
    nombre,
    rut:        document.getElementById("f-rut").value.trim(),
    tel:        document.getElementById("f-tel").value.trim(),
    email:      document.getElementById("f-email").value.trim(),
    creadoEn:   new Date().toISOString(),
    evaluaciones: [
      { num: 1, fecha, hora: document.getElementById("f-hora").value, obs: document.getElementById("f-obs").value.trim() },
      { num: 2, fecha: addWeeks(fecha, 6), hora: "", obs: "" }
    ]
  };

  try {
    const ref = await addDoc(collection(db, "pacientes"), nuevo);
    pacientes.unshift({ id: ref.id, ...nuevo });
    showToast("Paciente guardado. 2ª evaluación programada para el " + formatDate(addWeeks(fecha, 6)));
  } catch (e) {
    alert("Error al guardar: " + e.message); return;
  }

  // Limpiar form
  ["f-nombre","f-rut","f-tel","f-email","f-hora","f-obs"].forEach(id => document.getElementById(id).value = "");
  document.getElementById("f-fecha").value = new Date().toISOString().split("T")[0];

  updateStats();
  switchTab("lista");
  renderLista();
};

// ── Firestore: agregar evaluación ─────────────────────────────────────────────
window.abrirModal = function (pid) {
  modalPacienteId = pid;
  const p       = pacientes.find(x => x.id === pid);
  const nextNum = p.evaluaciones.length + 1;
  document.getElementById("modal-title").textContent = "Agregar " + ordinal(nextNum);
  const ultima = p.evaluaciones[p.evaluaciones.length - 1];
  document.getElementById("m-fecha").value = ultima?.fecha ? addWeeks(ultima.fecha, 6) : "";
  document.getElementById("m-hora").value  = "";
  document.getElementById("m-obs").value   = "";
  document.getElementById("modal-bg").classList.add("open");
};

window.cerrarModal = function () {
  document.getElementById("modal-bg").classList.remove("open");
  modalPacienteId = null;
};

window.guardarEval = async function () {
  const fecha = document.getElementById("m-fecha").value;
  if (!fecha) { alert("Selecciona una fecha."); return; }
  const p = pacientes.find(x => x.id === modalPacienteId);
  if (!p) return;

  const nueva = { num: p.evaluaciones.length + 1, fecha, hora: document.getElementById("m-hora").value, obs: document.getElementById("m-obs").value.trim() };
  p.evaluaciones.push(nueva);

  try {
    await updateDoc(doc(db, "pacientes", p.id), { evaluaciones: p.evaluaciones });
    showToast(ordinal(nueva.num) + " guardada para el " + formatDate(fecha));
  } catch (e) { alert("Error: " + e.message); p.evaluaciones.pop(); return; }

  cerrarModal();
  updateStats();
  renderLista();
};

// ── Firestore: editar evaluación ──────────────────────────────────────────────
window.abrirEdicion = function (pid, idx) {
  editPacienteId = pid;
  editEvalIndex  = idx;
  const p = pacientes.find(x => x.id === pid);
  const e = p.evaluaciones[idx];
  document.getElementById("modal-edit-title").textContent = "Editar " + ordinal(e.num);
  document.getElementById("me-fecha").value = e.fecha || "";
  document.getElementById("me-hora").value  = e.hora  || "";
  document.getElementById("me-obs").value   = e.obs   || "";
  document.getElementById("modal-edit-bg").classList.add("open");
};

window.cerrarModalEdit = function () {
  document.getElementById("modal-edit-bg").classList.remove("open");
  editPacienteId = null; editEvalIndex = null;
};

window.guardarEdicion = async function () {
  const fecha = document.getElementById("me-fecha").value;
  if (!fecha) { alert("Selecciona una fecha."); return; }
  const p = pacientes.find(x => x.id === editPacienteId);
  const e = p.evaluaciones[editEvalIndex];
  const anterior = { ...e };

  e.fecha = fecha;
  e.hora  = document.getElementById("me-hora").value;
  e.obs   = document.getElementById("me-obs").value.trim();

  try {
    await updateDoc(doc(db, "pacientes", p.id), { evaluaciones: p.evaluaciones });
    showToast("Evaluación actualizada.");
  } catch (err) {
    alert("Error: " + err.message);
    Object.assign(e, anterior);
    return;
  }

  cerrarModalEdit();
  updateStats();
  renderLista();
};

// ── Firestore: eliminar paciente ──────────────────────────────────────────────
window.eliminarPaciente = async function (pid) {
  if (!confirm("¿Eliminar este paciente y todas sus evaluaciones? Esta acción no se puede deshacer.")) return;
  try {
    await deleteDoc(doc(db, "pacientes", pid));
    pacientes = pacientes.filter(x => x.id !== pid);
    showToast("Paciente eliminado.");
  } catch (e) { alert("Error: " + e.message); return; }
  updateStats(); renderLista();
};

// ── UI: stats ─────────────────────────────────────────────────────────────────
function updateStats() {
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const mes = hoy.getMonth(), anio = hoy.getFullYear();
  let pendientes = 0, esteMes = 0;
  pacientes.forEach(p => {
    p.evaluaciones.forEach(ev => {
      if (!ev.fecha) return;
      const d = new Date(ev.fecha + "T12:00:00");
      if (d >= hoy) pendientes++;
      if (d.getMonth() === mes && d.getFullYear() === anio) esteMes++;
    });
  });
  document.getElementById("stat-total").textContent     = pacientes.length;
  document.getElementById("stat-pendientes").textContent = pendientes;
  document.getElementById("stat-mes").textContent        = esteMes;
}

// ── UI: tabs ──────────────────────────────────────────────────────────────────
window.switchTab = function (t) {
  document.getElementById("tab-lista").style.display = t === "lista" ? "block" : "none";
  document.getElementById("tab-nuevo").style.display = t === "nuevo" ? "block" : "none";
  document.getElementById("tab-btn-lista").classList.toggle("active", t === "lista");
  document.getElementById("tab-btn-nuevo").classList.toggle("active", t === "nuevo");
};

// ── UI: lista ─────────────────────────────────────────────────────────────────
window.renderLista = function () {
  const q        = document.getElementById("search-input").value.toLowerCase().trim();
  const filtered = pacientes.filter(p =>
    !q || p.nombre.toLowerCase().includes(q) || (p.rut && p.rut.toLowerCase().includes(q))
  );
  const el = document.getElementById("lista-pacientes");

  if (!filtered.length) {
    el.innerHTML = `<div class="empty">
      <i class="ti ti-user-off" style="font-size:30px;display:block;margin-bottom:8px"></i>
      ${pacientes.length ? `Sin resultados para "<strong>${q}</strong>"` : 'Aún no hay pacientes registrados.<br><span style="font-size:12px">Usa "Nueva evaluación" para agregar el primero.</span>'}
    </div>`;
    return;
  }

  el.innerHTML = filtered.map(p => {
    const evHtml = p.evaluaciones.map((ev, idx) => {
      const s = evalStatus(ev.fecha);
      return `
        <div class="eval-item">
          <div class="eval-num">${ev.num}</div>
          <div class="eval-info">
            <div class="eval-label">${ordinal(ev.num)}</div>
            <div class="eval-date">${ev.hora ? ev.hora + " · " : ""}${formatDate(ev.fecha)}</div>
            ${ev.obs ? `<div class="eval-obs">${ev.obs.substring(0,80)}${ev.obs.length>80?"…":""}</div>` : ""}
          </div>
          <span class="eval-badge ${s.cls}">${s.label}</span>
          <div class="eval-actions">
            <button class="btn-icon" onclick="abrirEdicion('${p.id}',${idx})" title="Editar">
              <i class="ti ti-edit" aria-hidden="true"></i>
            </button>
          </div>
        </div>`;
    }).join("");

    const contacto = [p.rut, p.tel].filter(Boolean).join(" · ");

    return `
      <div class="patient-card">
        <div class="patient-header">
          <div class="avatar">${initials(p.nombre)}</div>
          <div style="flex:1">
            <div class="patient-name">${p.nombre}</div>
            <div class="patient-sub">${contacto || "Sin datos de contacto"}</div>
          </div>
          <button class="btn-icon danger" onclick="eliminarPaciente('${p.id}')" title="Eliminar paciente">
            <i class="ti ti-trash" aria-hidden="true"></i>
          </button>
        </div>
        <div class="eval-list">${evHtml}</div>
        <div class="card-actions">
          <button class="btn-secondary" onclick="abrirModal('${p.id}')">
            <i class="ti ti-calendar-plus" aria-hidden="true"></i>
            Agregar evaluación
          </button>
          ${p.email ? `<button class="btn-secondary" onclick="alert('Recordatorio enviado a ${p.email}')">
            <i class="ti ti-mail" aria-hidden="true"></i> Recordatorio
          </button>` : ""}
        </div>
      </div>`;
  }).join("");
};

// ── Init ──────────────────────────────────────────────────────────────────────
document.getElementById("f-fecha").value = new Date().toISOString().split("T")[0];
cargarPacientes();
