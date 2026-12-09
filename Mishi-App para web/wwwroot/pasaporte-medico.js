"use strict";

const API = "/api/HistorialMedico";
const API_PASAPORTES = "/api/pasaportes";
const PAGINA_PASAPORTES = "pasaportes-mishis.html";

const GATOS_RESPALDO = [
    { id: 1, nombre: "Felipe", estado: "Disponible", codigoQR: "MISHI-0001" },
    { id: 2, nombre: "Pelusa", estado: "Disponible", codigoQR: "MISHI-0002" },
    { id: 3, nombre: "Garfield", estado: "Disponible", codigoQR: "MISHI-0003" },
    { id: 4, nombre: "Linda", estado: "Disponible", codigoQR: "MISHI-0004" },
    { id: 5, nombre: "Luciana", estado: "Disponible", codigoQR: "MISHI-0005" },
    { id: 6, nombre: "Minnie", estado: "Disponible", codigoQR: "MISHI-0006" },
    { id: 7, nombre: "Sorbete", estado: "Disponible", codigoQR: "MISHI-0007" },
    { id: 8, nombre: "Kimby", estado: "Disponible", codigoQR: "MISHI-0008" },
    { id: 9, nombre: "Rubén", estado: "Disponible", codigoQR: "MISHI-0009" },
    { id: 10, nombre: "Panchito", estado: "Disponible", codigoQR: "MISHI-0010" },
    { id: 11, nombre: "Pantalones", estado: "Disponible", codigoQR: "MISHI-0011" },
    { id: 12, nombre: "Linda", estado: "Disponible", codigoQR: "MISHI-0012" },
    { id: 13, nombre: "Capuchino", estado: "Disponible", codigoQR: "MISHI-0013" },
    { id: 14, nombre: "Despeinado", estado: "Disponible", codigoQR: "MISHI-0014" },
    { id: 15, nombre: "Mishi", estado: "Disponible", codigoQR: "MISHI-0015" },
    { id: 16, nombre: "Mandarino", estado: "Disponible", codigoQR: "MISHI-0016" }
];

let gatosCargados = [];
let vacunasCargadas = [];
let registros = [];
let editandoId = null;
let qrActual = null;
let mostrarAlertas = false;

document.addEventListener("DOMContentLoaded", iniciar);

function elemento(id) {
    return document.getElementById(id);
}

function fechaHoy() {
    const fecha = new Date();
    fecha.setMinutes(fecha.getMinutes() - fecha.getTimezoneOffset());
    return fecha.toISOString().slice(0, 10);
}

async function peticion(url, opciones = {}) {
    const respuesta = await fetch(url, {
        ...opciones,
        headers: {
            "Content-Type": "application/json",
            ...(opciones.headers || {})
        }
    });

    const texto = await respuesta.text();
    let datos = null;

    try {
        datos = texto ? JSON.parse(texto) : null;
    } catch {
        datos = null;
    }

    if (!respuesta.ok) {
        throw new Error(
            datos?.mensaje ||
            datos?.title ||
            texto ||
            `Error ${respuesta.status}`
        );
    }

    return datos;
}

async function obtenerGatosDesdeApi() {
    const rutas = [
        `${API_PASAPORTES}/gatos`,
        "/api/Gatos",
        "/api/gatos",
        `${API}/gatos`
    ];

    for (const ruta of rutas) {
        try {
            const datos = await peticion(ruta, { method: "GET" });
            if (Array.isArray(datos) && datos.length > 0) {
                return datos;
            }
        } catch {
            // Intenta la siguiente ruta o respaldo local
        }
    }

    return GATOS_RESPALDO;
}

async function cargarCatalogoVacunas() {
    const grupo = elemento("grupoVacunasDb");
    if (!grupo) return;

    const rutas = [
        `${API_PASAPORTES}/vacunas`,
        "/api/Vacunas",
        "/api/vacunas"
    ];

    for (const ruta of rutas) {
        try {
            const datos = await peticion(ruta, { method: "GET" });
            if (Array.isArray(datos) && datos.length > 0) {
                vacunasCargadas = datos;
                grupo.innerHTML = "";
                datos.forEach(v => {
                    const nombre = v.nombre ?? v.Nombre ?? "";
                    const desc = v.descripcion ?? v.Descripcion ?? "";
                    if (!nombre) return;
                    const opt = document.createElement("option");
                    opt.value = nombre;
                    opt.textContent = desc ? `${nombre} (${desc})` : nombre;
                    grupo.appendChild(opt);
                });
                return;
            }
        } catch {
            // Continúa si la ruta no existe
        }
    }
}

async function iniciar() {
    elemento("navToggle")?.addEventListener("click", () => {
        elemento("navMenu")?.classList.toggle("abierto");
    });

    document.querySelectorAll(".dropdown > .dropbtn").forEach(enlace => {
        enlace.addEventListener("click", e => {
            if (window.innerWidth <= 900) {
                e.preventDefault();
                enlace.parentElement.classList.toggle("abierto");
            }
        });
    });

    const campoFecha = elemento("fechaAplicacion");
    if (campoFecha) campoFecha.value = fechaHoy();

    elemento("gatoPasaporte")?.addEventListener("change", async () => {
        limpiarFormulario(false, true);
        actualizarFichaMishi();
        generarQR();
        await cargarHistorial();
    });

    elemento("pasaporteForm")?.addEventListener("submit", guardarRegistro);
    elemento("btnNuevo")?.addEventListener("click", () => limpiarFormulario(true, false));

    elemento("btnAlertas")?.addEventListener("click", () => {
        mostrarAlertas = !mostrarAlertas;
        renderizarHistorial();

        const btnAlertas = elemento("btnAlertas");
        if (btnAlertas) {
            btnAlertas.innerHTML = mostrarAlertas
                ? '<i class="fa-solid fa-list"></i> VER TODOS'
                : '<i class="fa-solid fa-bell"></i> REFUERZOS ≤ 7 DÍAS';
        }
    });

    elemento("btnDescargarQR")?.addEventListener("click", descargarQR);

    const parametros = new URLSearchParams(location.search);

    await Promise.all([
        cargarGatos(parametros.get("gatoId")),
        cargarCatalogoVacunas()
    ]);

    await cargarHistorial();
}

async function cargarGatos(idSeleccionado = null) {
    const select = elemento("gatoPasaporte");
    if (!select) return;

    try {
        gatosCargados = await obtenerGatosDesdeApi();
        select.innerHTML = "";

        gatosCargados.forEach((gato, idx) => {
            const id = gato.id ?? gato.Id ?? (idx + 1);
            const nombre = gato.nombre ?? gato.Nombre ?? "Mishi";
            const estado = gato.estado ?? gato.Estado ?? "";
            const opcion = document.createElement("option");

            opcion.value = id;
            opcion.textContent = estado ? `${nombre} (#${id} · ${estado})` : `${nombre} (#${id})`;
            select.appendChild(opcion);
        });

        if (idSeleccionado &&
            gatosCargados.some(g => String(g.id ?? g.Id) === String(idSeleccionado))) {
            select.value = idSeleccionado;
        } else if (select.options.length > 0) {
            select.selectedIndex = 0;
        }
    } catch (error) {
        gatosCargados = GATOS_RESPALDO;
        select.innerHTML = "";
        GATOS_RESPALDO.forEach(gato => {
            const opcion = document.createElement("option");
            opcion.value = gato.id;
            opcion.textContent = `${gato.nombre} (#${gato.id})`;
            select.appendChild(opcion);
        });
        mensaje("Mostrando lista de respaldo (" + error.message + ").");
    } finally {
        actualizarFichaMishi();
        generarQR();
    }
}

function actualizarFichaMishi() {
    const ficha = elemento("fichaMishi");
    const select = elemento("gatoPasaporte");
    if (!ficha || !select) return;

    const id = select.value;
    const gato = gatosCargados.find(g => String(g.id ?? g.Id) === String(id));
    if (!gato) {
        ficha.innerHTML = "";
        return;
    }

    const pills = [];
    const estado = gato.estado ?? gato.Estado;
    const sexo = gato.sexo ?? gato.Sexo;
    const energia = gato.nivelEnergia ?? gato.NivelEnergia;
    const soledad = gato.toleranciaSoledad ?? gato.ToleranciaSoledad;

    if (estado) pills.push(`<span class="ficha-pill"><i class="fa-solid fa-tag"></i> ${estado}</span>`);
    if (sexo) pills.push(`<span class="ficha-pill"><i class="fa-solid fa-venus-mars"></i> ${sexo === "H" ? "Hembra" : sexo === "M" ? "Macho" : sexo}</span>`);
    if (energia) pills.push(`<span class="ficha-pill"><i class="fa-solid fa-bolt"></i> Energía ${energia}/5</span>`);
    if (soledad) pills.push(`<span class="ficha-pill"><i class="fa-solid fa-house-user"></i> Soledad: ${soledad}</span>`);

    ficha.innerHTML = pills.join("");
}

function generarQR() {
    const select = elemento("gatoPasaporte");
    const contenedor = elemento("qrContainer");
    const codigoLabel = elemento("codigoQR");
    const linkPasaportes = elemento("btnAbrirPasaportes");

    if (!select || !contenedor) return;

    const idGato = select.value;
    const nombre = select.selectedOptions[0]?.textContent || "";

    contenedor.innerHTML = "";
    qrActual = null;

    if (!idGato) {
        contenedor.innerHTML = '<span style="color:#333;font-size:11px">Selecciona un gato</span>';
        if (codigoLabel) codigoLabel.textContent = "PASAPORTE";
        if (linkPasaportes) linkPasaportes.href = PAGINA_PASAPORTES;
        return;
    }

    const gatoActual = gatosCargados.find(g => String(g.id ?? g.Id) === String(idGato));
    const codigoDb = gatoActual?.codigoQR ?? gatoActual?.CodigoQR;
    const codigo = codigoDb && String(codigoDb).trim() !== ""
        ? String(codigoDb).trim()
        : "MISHI-" + String(idGato).padStart(4, "0");

    const destino = new URL(PAGINA_PASAPORTES, window.location.href);
    destino.searchParams.set("gatoId", idGato);

    if (linkPasaportes) {
        linkPasaportes.href = destino.toString();
    }

    if (codigoLabel) codigoLabel.textContent = codigo;

    if (typeof QRCode === "undefined") {
        contenedor.innerHTML = '<span style="color:#333;font-size:11px;padding:6px">No cargó QRCode.js</span>';
        return;
    }

    qrActual = new QRCode(contenedor, {
        text: destino.toString(),
        width: 140,
        height: 140,
        colorDark: "#16052e",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
    });

    contenedor.title = "Abrir pasaportes de mishis en " + nombre;
}

function descargarQR() {
    const contenedor = elemento("qrContainer");
    const select = elemento("gatoPasaporte");
    if (!contenedor || !select) return;

    const imagen = contenedor.querySelector("img");
    const canvas = contenedor.querySelector("canvas");

    let direccionImagen = null;

    if (imagen && imagen.src) {
        direccionImagen = imagen.src;
    } else if (canvas) {
        direccionImagen = canvas.toDataURL("image/png");
    }

    if (!direccionImagen) {
        mensaje("Selecciona un gato para descargar su QR.");
        return;
    }

    const enlace = document.createElement("a");
    enlace.href = direccionImagen;
    enlace.download = "QR-pasaporte-" + select.value + ".png";
    enlace.click();
}

async function guardarRegistro(evento) {
    evento.preventDefault();

    const idGato = Number(elemento("gatoPasaporte")?.value);
    const fecha = elemento("fechaAplicacion")?.value;
    const refuerzo = elemento("fechaRefuerzo")?.value || null;
    const seleccionEvento = elemento("tipoEvento")?.value || "Vacuna";

    if (!idGato || !fecha) {
        mensaje("Selecciona un gato y una fecha.");
        return;
    }

    if (refuerzo && refuerzo < fecha) {
        mensaje("El refuerzo no puede ser anterior a la aplicación.");
        return;
    }

    const vacunaEncontrada = vacunasCargadas.find(
        v => String(v.nombre ?? v.Nombre).toLowerCase() === seleccionEvento.toLowerCase()
    );

    const datos = {
        idGato: idGato,
        idVacuna: vacunaEncontrada ? (vacunaEncontrada.idVacuna ?? vacunaEncontrada.id_vacuna) : null,
        fecha: fecha,
        fechaAplicacion: fecha,
        fechaProximoRefuerzo: refuerzo,
        tipoRegistro: "Pasaporte médico",
        tipoEvento: seleccionEvento,
        descripcion: elemento("observaciones")?.value.trim() || "",
        veterinario: elemento("veterinario")?.value.trim() || ""
    };

    try {
        const url = editandoId ? `${API}/${editandoId}` : API;

        await peticion(url, {
            method: editandoId ? "PUT" : "POST",
            body: JSON.stringify(datos)
        });

        mensaje(
            editandoId
                ? "Registro actualizado correctamente."
                : "Registro guardado correctamente."
        );

        limpiarFormulario(false, true);
        await cargarHistorial();
    } catch (error) {
        mensaje("No se pudo guardar: " + error.message);
    }
}

async function cargarHistorial() {
    const idGato = elemento("gatoPasaporte")?.value;

    if (!idGato) {
        registros = [];
        renderizarHistorial();
        return;
    }

    try {
        const data = await peticion(`${API}/gato/${encodeURIComponent(idGato)}`);
        registros = Array.isArray(data) ? data : [];
        renderizarHistorial();
    } catch {
        registros = [];
        renderizarHistorial();
    }
}

function renderizarHistorial() {
    const contenedor = elemento("listaEventos");
    const contador = elemento("contador");
    if (!contenedor) return;

    const hoy = fechaHoy();
    let lista = [...registros];

    if (mostrarAlertas) {
        const limite = new Date();
        limite.setDate(limite.getDate() + 7);

        const fechaLimite = new Date(
            limite.getTime() - limite.getTimezoneOffset() * 60000
        ).toISOString().slice(0, 10);

        lista = lista.filter(r => {
            const fecha = soloFecha(r.fechaProximoRefuerzo ?? r.FechaProximoRefuerzo);
            return fecha && fecha >= hoy && fecha <= fechaLimite;
        });
    }

    if (contador) {
        contador.textContent =
            lista.length + (lista.length === 1 ? " registro" : " registros");
    }

    contenedor.innerHTML = "";

    if (lista.length === 0) {
        const vacio = document.createElement("div");
        vacio.className = "vacio";
        vacio.textContent = mostrarAlertas
            ? "No hay refuerzos durante los próximos 7 días."
            : "Este gato todavía no tiene eventos registrados.";

        contenedor.appendChild(vacio);
        return;
    }

    lista.forEach(registro => {
        const idHist = registro.idHistorial ?? registro.id_historial;
        const idGato = registro.idGato ?? registro.id_gato;
        const tipoEv = registro.tipoEvento ?? registro.TipoEvento ?? registro.tipoRegistro ?? registro.Tipo_Registro ?? "Evento";
        const fApp = soloFecha(registro.fechaAplicacion ?? registro.FechaAplicacion ?? registro.fecha ?? registro.Fecha);
        const fRef = soloFecha(registro.fechaProximoRefuerzo ?? registro.FechaProximoRefuerzo);
        const vet = registro.veterinario ?? registro.Veterinario ?? "";
        const desc = registro.descripcion ?? registro.Descripcion ?? "";

        const fila = document.createElement("div");
        fila.className = "evento";

        const informacion = document.createElement("div");

        const titulo = document.createElement("strong");
        titulo.textContent = tipoEv;

        const detalle = document.createElement("small");
        detalle.textContent =
            `Aplicación: ${fApp}` +
            (fRef ? ` · Refuerzo: ${fRef}` : "") +
            (vet ? ` · ${vet}` : "") +
            (desc ? ` · ${desc}` : "");

        informacion.append(titulo, detalle);

        const acciones = document.createElement("div");
        acciones.className = "evento-acciones";

        const editar = document.createElement("button");
        editar.type = "button";
        editar.className = "btn btn-secundario btn-pequeno";
        editar.innerHTML = '<i class="fa-solid fa-pen"></i>';
        editar.title = "Modificar";

        editar.addEventListener("click", () => {
            editarRegistro({
                idHistorial: idHist,
                idGato: idGato,
                tipoEvento: tipoEv,
                fechaAplicacion: fApp,
                fechaProximoRefuerzo: fRef,
                veterinario: vet,
                descripcion: desc
            });
        });

        const eliminar = document.createElement("button");
        eliminar.type = "button";
        eliminar.className = "btn btn-eliminar btn-pequeno";
        eliminar.innerHTML = '<i class="fa-solid fa-trash"></i>';
        eliminar.title = "Eliminar";

        eliminar.addEventListener("click", () => {
            eliminarRegistro(idHist);
        });

        acciones.append(editar, eliminar);
        fila.append(informacion, acciones);
        contenedor.appendChild(fila);
    });
}

function editarRegistro(registro) {
    editandoId = registro.idHistorial;

    const select = elemento("gatoPasaporte");
    if (select) select.value = registro.idGato;
    if (elemento("tipoEvento")) elemento("tipoEvento").value = registro.tipoEvento || "Vacuna";
    if (elemento("fechaAplicacion")) elemento("fechaAplicacion").value = soloFecha(registro.fechaAplicacion || registro.fecha);
    if (elemento("fechaRefuerzo")) elemento("fechaRefuerzo").value = soloFecha(registro.fechaProximoRefuerzo);
    if (elemento("veterinario")) elemento("veterinario").value = registro.veterinario || "";
    if (elemento("observaciones")) elemento("observaciones").value = registro.descripcion || "";

    const btnGuardar = elemento("btnGuardar");
    if (btnGuardar) {
        btnGuardar.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> ACTUALIZAR REGISTRO';
    }

    mensaje("Modificando registro #" + editandoId);
    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function eliminarRegistro(id) {
    if (!confirm("¿Deseas eliminar este registro médico?")) {
        return;
    }

    try {
        await peticion(`${API}/${id}`, {
            method: "DELETE"
        });

        mensaje("Registro eliminado correctamente.");
        await cargarHistorial();
    } catch (error) {
        mensaje("Error al eliminar: " + error.message);
    }
}

function limpiarFormulario(mostrarMensaje = true, mantenerGato = false) {
    const select = elemento("gatoPasaporte");
    const form = elemento("pasaporteForm");
    const gatoActual = select ? select.value : "";

    form?.reset();
    if (mantenerGato && gatoActual && select) {
        select.value = gatoActual;
    }

    const campoFecha = elemento("fechaAplicacion");
    if (campoFecha) campoFecha.value = fechaHoy();
    editandoId = null;

    const btnGuardar = elemento("btnGuardar");
    if (btnGuardar) {
        btnGuardar.innerHTML = '<i class="fa-solid fa-notes-medical"></i> GUARDAR REGISTRO';
    }

    if (mostrarMensaje) {
        mensaje("Formulario limpio.");
    }
}

function soloFecha(valor) {
    return valor ? String(valor).slice(0, 10) : "";
}

function mensaje(texto) {
    const estado = elemento("estadoPasaporte");
    if (estado) estado.textContent = texto;
}