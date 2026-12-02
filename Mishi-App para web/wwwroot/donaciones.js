// ============================================================
// GESTIÓN DE DONACIONES - ADOPTA AMOR
// Compatible con donaciones.html + PDF, Excel, Documento WhatsApp y 3 innovaciones
// ============================================================
"use strict";

const API_URL = "/api/Donaciones";
const $ = id => document.getElementById(id);

let donaciones = [];
let seleccionadoId = null;
let filtroActual = "todos";
let solicitudEnCurso = false;

document.addEventListener("DOMContentLoaded", iniciarModulo);

function iniciarModulo() {
    const ids = [
        "formDonacion", "txtId", "txtUsuarioId", "txtTipoInsumo", "txtCantidad",
        "txtFechaDonacion", "txtObservaciones", "btnAgregar", "btnModificar",
        "btnEliminar", "btnLimpiar", "txtBuscar", "btnBorrarBusqueda",
        "tbodyDonaciones", "lblCantMostrada", "statTotal", "statCantidad",
        "modalOverlay", "modalCaja", "modalIcono", "modalTitulo", "modalMensaje", "modalBotones"
    ];
    const faltantes = ids.filter(id => !$(id));
    if (faltantes.length) {
        console.error("Faltan elementos en donaciones.html:", faltantes);
        alert("No se pudo iniciar Donaciones. Faltan elementos HTML: " + faltantes.join(", "));
        return;
    }

    if ($("navToggle") && $("navMenu")) {
        $("navToggle").addEventListener("click", () => $("navMenu").classList.toggle("abierto"));
    }

    $("formDonacion").addEventListener("submit", agregarDonacion);
    $("btnModificar").addEventListener("click", modificarDonacion);
    $("btnEliminar").addEventListener("click", eliminarDonacion);
    $("btnLimpiar").addEventListener("click", limpiarFormulario);

    if ($("btnAhora")) {
        $("btnAhora").addEventListener("click", () => {
            cargarFechaActual();
            $("grpFecha")?.classList.remove("invalido");
        });
    }

    if ($("txtObservaciones")) {
        $("txtObservaciones").addEventListener("input", () => {
            actualizarContadorObs();
            actualizarBannerDonacion();
        });
    }

    if ($("txtTipoInsumo")) {
        $("txtTipoInsumo").addEventListener("input", () => {
            $("grpTipoInsumo")?.classList.remove("invalido");
            actualizarBannerDonacion();
        });
    }

    $("txtBuscar").addEventListener("input", () => { actualizarBotonBusqueda(); renderizarTabla(); });
    $("btnBorrarBusqueda").addEventListener("click", () => {
        $("txtBuscar").value = "";
        actualizarBotonBusqueda();
        renderizarTabla();
        $("txtBuscar").focus();
    });

    document.querySelectorAll("[data-filtro]").forEach(el => {
        el.addEventListener("click", () => {
            const f = el.getAttribute("data-filtro");
            if (f === "cantidad") {
                filtroActual = "todos";
                $("txtBuscar").value = "";
                actualizarBotonBusqueda();
            } else {
                filtroActual = f || "todos";
            }
            sincronizarFiltros();
            renderizarTabla();
        });
    });

    if ($("btnExportPDF")) $("btnExportPDF").addEventListener("click", descargarPDF);
    if ($("btnExportExcel")) $("btnExportExcel").addEventListener("click", descargarExcel);
    if ($("btnExportWhatsApp")) $("btnExportWhatsApp").addEventListener("click", enviarDocumentoWhatsApp);

    $("modalOverlay").addEventListener("click", e => { if (e.target === $("modalOverlay")) cerrarModal(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") cerrarModal(); });

    [["txtUsuarioId", "grpUsuario"], ["txtTipoInsumo", "grpTipoInsumo"], ["txtCantidad", "grpCantidad"], ["txtFechaDonacion", "grpFecha"]].forEach(([inputId, groupId]) => {
        $(inputId).addEventListener("input", () => $(groupId).classList.remove("invalido"));
        $(inputId).addEventListener("change", () => $(groupId).classList.remove("invalido"));
    });

    cargarFechaActual();
    actualizarContadorObs();
    actualizarBannerDonacion();
    actualizarBotonBusqueda();
    sincronizarFiltros();
    cargarDonaciones();
}

function actualizarContadorObs() {
    const txt = $("txtObservaciones");
    const lbl = $("lblContadorObs");
    if (!txt || !lbl) return;
    const maxLen = txt.maxLength && txt.maxLength > 0 ? txt.maxLength : 200;
    lbl.textContent = `${txt.value.length} / ${maxLen}`;
}

function actualizarBannerDonacion() {
    const banner = $("bannerDonacion");
    const lbl = $("txtEstadoDonacion");
    if (!banner || !lbl) return;

    const texto = `${$("txtTipoInsumo")?.value || ""} ${$("txtObservaciones")?.value || ""}`.toLowerCase();
    const esPrioritario = ["alimento", "comida", "croqueta", "medicina", "medicamento", "vacuna", "arena", "veterinar", "cirug", "emergenc", "urgenc"]
        .some(k => texto.includes(k));

    if (esPrioritario) {
        banner.className = "estado-donacion-banner alerta";
        lbl.textContent = "Alta prioridad / Insumo clave";
    } else {
        banner.className = "estado-donacion-banner normal";
        lbl.textContent = "Donación estándar";
    }
}

async function leerRespuesta(response) {
    const texto = await response.text();
    let data = null;
    if (texto) {
        try { data = JSON.parse(texto); } catch { data = texto; }
    }
    if (!response.ok) throw new Error(mensajeError(data, response.status));
    return data;
}

function mensajeError(data, status) {
    if (typeof data === "string" && data.trim()) return data;
    if (data && typeof data === "object") {
        if (data.message) return data.message;
        if (data.title) return data.title;
        if (data.error) return data.error;
        if (data.errors) {
            const mensajes = Object.values(data.errors).flat().filter(Boolean);
            if (mensajes.length) return mensajes.join(" ");
        }
        if (data.detail) return data.detail;
    }
    if (status === 400) return "Los datos enviados no son válidos. Revisa los campos.";
    if (status === 404) return "No se encontró el registro o la dirección de la API.";
    if (status === 500) return "Ocurrió un error interno en el servidor.";
    return `No se pudo completar la operación. Código HTTP: ${status}.`;
}

function prop(obj, camel, pascal) {
    return obj?.[camel] ?? obj?.[pascal];
}

function ordenarDonaciones(arr) {
    return [...arr].sort((a, b) => Number(prop(a, "id", "Id") || 0) - Number(prop(b, "id", "Id") || 0));
}

function nroCorrelativo(idReal) {
    const idx = donaciones.findIndex(x => Number(prop(x, "id", "Id")) === Number(idReal));
    return idx >= 0 ? idx + 1 : idReal;
}

function mostrarModal(titulo, mensaje, tipo = "info", acciones = null) {
    $("modalCaja").className = `modal ${tipo}`;
    $("modalTitulo").textContent = titulo;
    $("modalMensaje").textContent = mensaje;
    const iconos = { ok: "fa-circle-check", error: "fa-circle-xmark", warn: "fa-triangle-exclamation", info: "fa-circle-info" };
    $("modalIcono").className = `fa-solid ${iconos[tipo] || iconos.info}`;
    const contenedor = $("modalBotones");
    contenedor.replaceChildren();
    (acciones || [{ texto: "ACEPTAR", clase: "principal", accion: cerrarModal }]).forEach(a => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.textContent = a.texto;
        boton.className = a.clase || "";
        boton.addEventListener("click", async () => { cerrarModal(); if (a.accion) await a.accion(); });
        contenedor.appendChild(boton);
    });
    $("modalOverlay").classList.add("abierto");
}

function cerrarModal() {
    $("modalOverlay")?.classList.remove("abierto");
}

async function cargarDonaciones(mostrarError = true) {
    try {
        const response = await fetch(API_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
        const data = await leerRespuesta(response);
        donaciones = Array.isArray(data) ? ordenarDonaciones(data) : [];
        renderizarTabla();
        actualizarResumen();
        return true;
    } catch (error) {
        console.error("Error cargando donaciones:", error);
        donaciones = [];
        renderizarTabla();
        actualizarResumen();
        if (mostrarError) mostrarModal("No se pudieron cargar las donaciones", error.message + " Comprueba que DonacionesController esté ejecutándose.", "error");
        return false;
    }
}

function esEsteMesDonacion(valorFecha) {
    if (!valorFecha) return false;
    const f = new Date(valorFecha);
    if (Number.isNaN(f.getTime())) return false;
    const ahora = new Date();
    return f.getFullYear() === ahora.getFullYear() && f.getMonth() === ahora.getMonth();
}

function tieneObservacionesDonacion(d) {
    return String(prop(d, "observaciones", "Observaciones") ?? "").trim().length > 0;
}

function obtenerListaFiltrada() {
    const buscar = ($("txtBuscar").value || "").trim().toLocaleLowerCase("es");
    return donaciones.filter(d => {
        if (filtroActual === "mes" && !esEsteMesDonacion(prop(d, "fechaDonacion", "FechaDonacion"))) return false;
        if (filtroActual === "notas" && !tieneObservacionesDonacion(d)) return false;
        if (!buscar) return true;
        return [
            prop(d, "id", "Id"),
            prop(d, "usuarioId", "UsuarioId"),
            prop(d, "tipoInsumo", "TipoInsumo"),
            prop(d, "cantidad", "Cantidad"),
            prop(d, "fechaDonacion", "FechaDonacion"),
            prop(d, "observaciones", "Observaciones")
        ].some(v => String(v ?? "").toLocaleLowerCase("es").includes(buscar));
    });
}

function sincronizarFiltros() {
    document.querySelectorAll("[data-filtro]").forEach(el => {
        el.classList.toggle("activo", el.getAttribute("data-filtro") === filtroActual);
    });
}

function renderizarTabla() {
    const tbody = $("tbodyDonaciones");
    if (!tbody) return;
    const lista = obtenerListaFiltrada();

    $("lblCantMostrada").textContent = lista.length;
    if (!lista.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="vacio"><i class="fa-solid fa-magnifying-glass"></i><h3>No hay donaciones</h3><p>No se encontraron registros con ese filtro o búsqueda.</p></td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map((d, idx) => {
        const id = Number(prop(d, "id", "Id"));
        const nroOrden = idx + 1;
        const usuario = prop(d, "usuarioId", "UsuarioId");
        const tipo = prop(d, "tipoInsumo", "TipoInsumo") ?? "";
        const cantidad = Number(prop(d, "cantidad", "Cantidad") ?? 0);
        const fecha = prop(d, "fechaDonacion", "FechaDonacion");
        const observaciones = String(prop(d, "observaciones", "Observaciones") ?? "").trim();
        const celdaObs = observaciones
            ? `<span class="etq obs" title="${escaparHtml(observaciones)}"><i class="fa-solid fa-comment-dots"></i><span>${escaparHtml(observaciones)}</span></span>`
            : `<span class="suave">—</span>`;

        return `<tr class="fila ${id === Number(seleccionadoId) ? "sel" : ""}" data-id="${id}"><td class="id-num">#${nroOrden}</td><td class="suave">${escaparHtml(usuario ?? "—")}</td><td><span class="etq"><i class="fa-solid fa-box-open"></i> ${escaparHtml(tipo)}</span></td><td class="suave">${Number.isFinite(cantidad) ? cantidad.toFixed(2) : "0.00"}</td><td class="suave">${escaparHtml(formatearFecha(fecha))}</td><td>${celdaObs}</td></tr>`;
    }).join("");

    tbody.querySelectorAll("tr[data-id]").forEach(fila => fila.addEventListener("click", () => seleccionarDonacion(Number(fila.dataset.id))));
}

function actualizarResumen() {
    $("statTotal").querySelector("b").textContent = donaciones.length;
    if ($("statMes")) {
        $("statMes").querySelector("b").textContent = donaciones.filter(d => esEsteMesDonacion(prop(d, "fechaDonacion", "FechaDonacion"))).length;
    }
    const suma = donaciones.reduce((total, d) => total + Number(prop(d, "cantidad", "Cantidad") || 0), 0);
    $("statCantidad").querySelector("b").textContent = suma.toFixed(2);
}

function actualizarBotonBusqueda() {
    $("btnBorrarBusqueda").classList.toggle("visible", Boolean($("txtBuscar").value.trim()));
}

function seleccionarDonacion(id) {
    const d = donaciones.find(x => Number(prop(x, "id", "Id")) === id);
    if (!d) return;
    seleccionadoId = id;
    $("txtId").value = nroCorrelativo(id);
    const uid = prop(d, "usuarioId", "UsuarioId");
    $("txtUsuarioId").value = uid == null ? "" : uid;
    $("txtTipoInsumo").value = prop(d, "tipoInsumo", "TipoInsumo") ?? "";
    $("txtCantidad").value = prop(d, "cantidad", "Cantidad") ?? "";
    $("txtFechaDonacion").value = fechaParaInput(prop(d, "fechaDonacion", "FechaDonacion"));
    $("txtObservaciones").value = prop(d, "observaciones", "Observaciones") ?? "";
    actualizarContadorObs();
    actualizarBannerDonacion();
    $("txtModo").textContent = `Modificando #${nroCorrelativo(id)}`;
    $("badgeModo").classList.add("editando");
    $("btnAgregar").disabled = true;
    $("btnModificar").disabled = false;
    $("btnEliminar").disabled = false;
    limpiarErrores();
    renderizarTabla();
}

function obtenerDatos() {
    const fecha = $("txtFechaDonacion").value.trim();
    const rawUsuario = $("txtUsuarioId").value.trim();
    return {
        usuarioId: rawUsuario ? Number(rawUsuario) : null,
        tipoInsumo: $("txtTipoInsumo").value.trim(),
        cantidad: Number($("txtCantidad").value),
        fechaDonacion: fecha ? `${fecha}:00` : "",
        observaciones: $("txtObservaciones").value.trim() || null
    };
}

function validar(d) {
    limpiarErrores();
    if (!d.tipoInsumo) return errorCampo("grpTipoInsumo", "Ingresa el tipo de insumo.", "txtTipoInsumo");
    if (d.tipoInsumo.length > 60) return errorCampo("grpTipoInsumo", "El tipo de insumo no puede superar 60 caracteres.", "txtTipoInsumo");
    if (!Number.isFinite(d.cantidad) || d.cantidad <= 0 || d.cantidad > 99999999.99) return errorCampo("grpCantidad", "La cantidad debe ser mayor que cero y no superar 99999999.99.", "txtCantidad");
    const tsFecha = Date.parse(d.fechaDonacion);
    if (!d.fechaDonacion || Number.isNaN(tsFecha)) return errorCampo("grpFecha", "Selecciona la fecha y hora de la donación.", "txtFechaDonacion");
    if (tsFecha > Date.now() + 60000) return errorCampo("grpFecha", "La fecha de donación no puede ser futura.", "txtFechaDonacion");
    if (d.observaciones && d.observaciones.length > 200) {
        mostrarModal("Revisa las observaciones", "Las observaciones no pueden superar 200 caracteres.", "warn");
        $("txtObservaciones").focus();
        return false;
    }
    return true;
}

function errorCampo(grupo, mensaje, input) {
    $(grupo).classList.add("invalido");
    mostrarModal("Revisa los datos", mensaje, "warn");
    $(input).focus();
    return false;
}

function limpiarErrores() {
    ["grpUsuario", "grpTipoInsumo", "grpCantidad", "grpFecha"].forEach(id => $(id)?.classList.remove("invalido"));
}

async function agregarDonacion(evento) {
    evento.preventDefault();
    if (solicitudEnCurso) return;
    const datos = obtenerDatos();
    if (!validar(datos)) return;
    await ejecutarOperacion(async () => {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(datos)
        });
        await leerRespuesta(response);
        const actualizado = await cargarDonaciones(false);
        limpiarFormulario();
        mostrarModal("¡Donación registrada!", actualizado ? "La nueva donación se guardó correctamente en la base de datos." : "La donación se guardó, pero no se pudo actualizar la tabla.", "ok");
    }, "No se pudo agregar la donación");
}

async function modificarDonacion() {
    if (seleccionadoId === null) {
        mostrarModal("Selecciona una donación", "Haz clic en una fila de la tabla para modificarla.", "warn");
        return;
    }
    if (solicitudEnCurso) return;
    const datos = obtenerDatos();
    if (!validar(datos)) return;
    await ejecutarOperacion(async () => {
        const response = await fetch(`${API_URL}/${seleccionadoId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ id: seleccionadoId, ...datos })
        });
        await leerRespuesta(response);
        const actualizado = await cargarDonaciones(false);
        limpiarFormulario();
        mostrarModal("¡Donación actualizada!", actualizado ? "Los datos de la donación se modificaron correctamente." : "La donación se modificó, pero no se pudo actualizar la tabla.", "ok");
    }, "No se pudo modificar la donación");
}

function eliminarDonacion() {
    if (seleccionadoId === null) {
        mostrarModal("Selecciona una donación", "Haz clic en una fila de la tabla para eliminarla.", "warn");
        return;
    }
    const id = seleccionadoId;
    const nro = nroCorrelativo(id);
    mostrarModal("¿Eliminar donación?", `¿Seguro que deseas eliminar la donación #${nro}? Esta acción no se puede deshacer.`, "warn", [
        { texto: "CANCELAR", clase: "", accion: () => { } },
        { texto: "ELIMINAR", clase: "peligro", accion: () => confirmarEliminar(id) }
    ]);
}

async function confirmarEliminar(id) {
    if (solicitudEnCurso) return;
    await ejecutarOperacion(async () => {
        const response = await fetch(`${API_URL}/${id}`, { method: "DELETE" });
        await leerRespuesta(response);
        const actualizado = await cargarDonaciones(false);
        limpiarFormulario();
        mostrarModal("¡Donación eliminada!", actualizado ? "La donación se eliminó correctamente de la base de datos." : "La donación se eliminó, pero no se pudo actualizar la tabla.", "ok");
    }, "No se pudo eliminar la donación");
}

async function ejecutarOperacion(operacion, tituloError) {
    solicitudEnCurso = true;
    $("btnAgregar").disabled = true;
    $("btnModificar").disabled = true;
    $("btnEliminar").disabled = true;
    $("btnAgregar").classList.add("cargando");
    try { await operacion(); }
    catch (error) { console.error(tituloError, error); mostrarModal(tituloError, error.message, "error"); }
    finally {
        solicitudEnCurso = false;
        $("btnAgregar").classList.remove("cargando");
        const editando = seleccionadoId !== null;
        $("btnAgregar").disabled = editando;
        $("btnModificar").disabled = !editando;
        $("btnEliminar").disabled = !editando;
    }
}

function limpiarFormulario() {
    $("formDonacion").reset();
    seleccionadoId = null;
    $("txtId").value = "";
    actualizarContadorObs();
    actualizarBannerDonacion();
    $("txtModo").textContent = "Nuevo registro";
    $("badgeModo").classList.remove("editando");
    $("btnAgregar").disabled = false;
    $("btnModificar").disabled = true;
    $("btnEliminar").disabled = true;
    limpiarErrores();
    cargarFechaActual();
    renderizarTabla();
}

function cargarFechaActual() {
    const ahora = new Date();
    const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000);
    $("txtFechaDonacion").max = local.toISOString().slice(0, 16);
    $("txtFechaDonacion").value = local.toISOString().slice(0, 16);
}

function fechaParaInput(valor) {
    if (!valor) return "";
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return "";
    const local = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}

function formatearFecha(valor) {
    if (!valor) return "—";
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return String(valor);
    return fecha.toLocaleString("es-SV", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function escaparHtml(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
}

// ============================================================
// EXPORTACIÓN PDF, EXCEL Y DOCUMENTO WHATSAPP
// ============================================================
function construirPDFBlob(datos) {
    if (!window.jspdf || !window.jspdf.jsPDF) return null;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "landscape" });

    const suma = datos.reduce((acc, d) => acc + Number(prop(d, "cantidad", "Cantidad") || 0), 0);
    doc.setFontSize(16);
    doc.setTextColor(60, 9, 108);
    doc.text("Adopta Amor - Historial de Donaciones", 14, 16);

    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(`Generado: ${new Date().toLocaleDateString("es-SV")} | Registros: ${datos.length} | Cantidad total: ${suma.toFixed(2)}`, 14, 23);

    const filas = datos.map((d, idx) => [
        idx + 1,
        prop(d, "usuarioId", "UsuarioId") ?? "—",
        prop(d, "tipoInsumo", "TipoInsumo") ?? "",
        Number(prop(d, "cantidad", "Cantidad") || 0).toFixed(2),
        formatearFecha(prop(d, "fechaDonacion", "FechaDonacion")),
        String(prop(d, "observaciones", "Observaciones") ?? "").trim() || "Sin observaciones"
    ]);

    if (typeof doc.autoTable === "function") {
        doc.autoTable({
            startY: 28,
            head: [["#", "Usuario ID", "Tipo de insumo", "Cantidad", "Fecha donación", "Observaciones"]],
            body: filas,
            headStyles: { fillColor: [60, 9, 108] },
            styles: { fontSize: 9 }
        });
    }

    return doc.output("blob");
}

function descargarBlob(blob, nombreArchivo) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function descargarPDF() {
    const datos = obtenerListaFiltrada();
    if (!datos.length) {
        mostrarModal("Sin datos", "No hay donaciones para exportar en PDF.", "warn");
        return;
    }
    const blob = construirPDFBlob(datos);
    if (blob) descargarBlob(blob, "donaciones_adopta_amor.pdf");
    else window.print();
}

function descargarExcel() {
    const datos = obtenerListaFiltrada();
    if (!datos.length) {
        mostrarModal("Sin datos", "No hay donaciones para exportar en Excel.", "warn");
        return;
    }

    const filas = datos.map((d, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${escaparHtml(prop(d, "usuarioId", "UsuarioId") ?? "—")}</td>
        <td>${escaparHtml(prop(d, "tipoInsumo", "TipoInsumo") ?? "")}</td>
        <td>${Number(prop(d, "cantidad", "Cantidad") || 0).toFixed(2)}</td>
        <td>${escaparHtml(formatearFecha(prop(d, "fechaDonacion", "FechaDonacion")))}</td>
        <td>${escaparHtml(String(prop(d, "observaciones", "Observaciones") ?? "").trim() || "Sin observaciones")}</td>
    </tr>`).join("");

    const htmlExcel = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="UTF-8"></head><body><table border="1">
        <thead><tr style="background:#3c096c;color:#fff;font-weight:bold;">
        <th>#</th><th>Usuario ID</th><th>Tipo de Insumo</th><th>Cantidad</th><th>Fecha Donación</th><th>Observaciones</th>
        </tr></thead><tbody>${filas}</tbody></table></body></html>`;

    descargarBlob(new Blob(["\uFEFF" + htmlExcel], { type: "application/vnd.ms-excel;charset=utf-8;" }), "donaciones_adopta_amor.xls");
}

async function enviarDocumentoWhatsApp() {
    const datos = obtenerListaFiltrada();
    if (!datos.length) {
        mostrarModal("Sin datos", "No hay donaciones para enviar por WhatsApp.", "warn");
        return;
    }

    const nombreDoc = "donaciones_adopta_amor.pdf";
    const pdfBlob = construirPDFBlob(datos);
    const suma = datos.reduce((acc, d) => acc + Number(prop(d, "cantidad", "Cantidad") || 0), 0);
    const resumen = datos.slice(0, 10).map((d, idx) => {
        const tipo = prop(d, "tipoInsumo", "TipoInsumo") ?? "Insumo";
        const cant = Number(prop(d, "cantidad", "Cantidad") || 0).toFixed(2);
        const fec = formatearFecha(prop(d, "fechaDonacion", "FechaDonacion"));
        return `#${idx + 1} ${tipo} (${cant}) - ${fec}`;
    }).join("\n");

    const textoMensaje = `*Historial de Donaciones - Adopta Amor*\nTotal registros: ${datos.length} | Cantidad acumulada: ${suma.toFixed(2)}\n\n${resumen}`;

    if (pdfBlob && navigator.canShare) {
        const archivo = new File([pdfBlob], nombreDoc, { type: "application/pdf" });
        if (navigator.canShare({ files: [archivo] })) {
            try {
                await navigator.share({
                    title: "Historial de Donaciones - Adopta Amor",
                    text: textoMensaje,
                    files: [archivo]
                });
                return;
            } catch (e) { }
        }
    }

    if (pdfBlob) descargarBlob(pdfBlob, nombreDoc);
    const msg = `${textoMensaje}\n\n📎 *Documento descargado (${nombreDoc}) listo para adjuntar.*`;
    window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
}