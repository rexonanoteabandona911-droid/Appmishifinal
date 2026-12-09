"use strict";

const API_HISTORIAL = "/api/HistorialMedico";
const API_PASAPORTES = "/api/pasaportes";

const GATOS_RESPALDO = [
    { id: 1, nombre: "Felipe", raza: "Siamés", fotoUrl: "img/felipe.png", personalidad: "Muy cariñoso, le encanta la compañía humana, es sumamente curioso y le gusta jugar con juguetes interactivos." },
    { id: 2, nombre: "Pelusa", raza: "Angora", fotoUrl: "img/pelusa.png", personalidad: "Tranquila, hogareña, disfruta de las siestas largas bajo el sol y es ideal para departamentos u hogares calmados." },
    { id: 3, nombre: "Garfield", raza: "Angora", fotoUrl: "img/garfield.png", personalidad: "Divertido, comelón, amigable con otros animales y muy relajado ante la presencia de visitas." },
    { id: 4, nombre: "Linda", raza: "Persa", fotoUrl: "img/linda.png", personalidad: "Elegante, noble, un poco tímida al principio pero extremadamente leal y dulce con su dueña." },
    { id: 5, nombre: "Luciana", raza: "Mestizo", fotoUrl: "img/luciana.png", personalidad: "Tierna, atenta y muy agradecida, ideal para compartir momentos tranquilos en casa." },
    { id: 6, nombre: "Minnie", raza: "Mestizo", fotoUrl: "img/minnie.png", personalidad: "Juguetona, dulce y sociable, siempre lista para explorar cada rincón." },
    { id: 7, nombre: "Sorbete", raza: "Mestizo", fotoUrl: "img/sorbete.png", personalidad: "Simpático, curioso y cariñoso, se adapta rápido a nuevas rutinas." },
    { id: 8, nombre: "Kimby", raza: "Persa", fotoUrl: "img/kimby.png", personalidad: "Serena, afectuosa y elegante, disfruta de la compañía cercana y los mimos." },
    { id: 9, nombre: "Rubén", raza: "Mestizo", fotoUrl: "img/Rúben.png", personalidad: "Muy activo, juguetón, le fascina correr por la casa y escalar rascadores altos." },
    { id: 10, nombre: "Panchito", raza: "Mestizo", fotoUrl: "img/panchito.png", personalidad: "Alegre, protector, sociable y siempre recibe a las personas con un tierno maullido." },
    { id: 11, nombre: "Pantalones", raza: "Mestizo", fotoUrl: "img/pantalones.png", personalidad: "Dormilón, tierno, busca caricias constantemente y se acurruca por las noches." },
    { id: 12, nombre: "Linda", raza: "Siamés", fotoUrl: "img/linda.png", personalidad: "Dulce, observadora y afectuosa, disfruta de la calma y la compañía cercana." },
    { id: 13, nombre: "Capuchino", raza: "Siamés", fotoUrl: "img/capuchino.png", personalidad: "Inteligente, observador, vocaliza cuando quiere atención y aprende rápido dónde usar su arenero." },
    { id: 14, nombre: "Despeinado", raza: "Angora", fotoUrl: "img/despeinado.png", personalidad: "Aventurero, travieso, con una melena única y gran energía para jugar todo el día." },
    { id: 15, nombre: "Mishi", raza: "Angora", fotoUrl: "img/mishi.png", personalidad: "Dulce, hogareña, rescatada con mucho amor y lista para dar afecto incondicional." },
    { id: 16, nombre: "Mandarino", raza: "Mestizo", fotoUrl: "img/mandarino.png", personalidad: "Vibrante, carismático, color naranja brillante y un temperamento muy alegre." }
];

let mishis = [];
let gatoIdDestino = null;

document.addEventListener("DOMContentLoaded", async () => {
    const params = new URLSearchParams(window.location.search);
    gatoIdDestino = params.get("gatoId");

    configurarEventosUI();
    await cargarMishis();
});

function configurarEventosUI() {
    document.getElementById("navToggle")?.addEventListener("click", () => {
        document.getElementById("navMenu")?.classList.toggle("abierto");
    });

    const input = document.getElementById("searchInput");
    const btnLimpiar = document.getElementById("btnLimpiar");
    const btnReset = document.getElementById("btnReset");

    input?.addEventListener("input", () => {
        btnLimpiar?.classList.toggle("visible", input.value.trim().length > 0);
        renderizarGrid();
    });

    btnLimpiar?.addEventListener("click", () => {
        input.value = "";
        btnLimpiar.classList.remove("visible");
        renderizarGrid();
    });

    btnReset?.addEventListener("click", () => {
        input.value = "";
        btnLimpiar?.classList.remove("visible");
        gatoIdDestino = null;
        renderizarGrid();
    });

    document.getElementById("btnCerrarModal")?.addEventListener("click", cerrarModal);
    document.getElementById("modalDetalle")?.addEventListener("click", (e) => {
        if (e.target.id === "modalDetalle") cerrarModal();
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") cerrarModal();
    });
}

function obtenerFotoGato(gato, indiceFallback = 0) {
    const fotoApi = gato.fotoUrl ?? gato.FotoUrl ?? gato.foto ?? gato.Foto ?? gato.imagenUrl ?? gato.ImagenUrl ?? gato.img ?? "";
    if (fotoApi && String(fotoApi).trim() !== "") {
        return String(fotoApi).trim();
    }

    const id = gato.id ?? gato.Id ?? gato.id_gato;
    const porId = GATOS_RESPALDO.find(g => String(g.id) === String(id));
    if (porId) return porId.fotoUrl;

    const nombre = String(gato.nombre ?? gato.Nombre ?? "").trim().toLowerCase();
    const porNombre = GATOS_RESPALDO.find(g => g.nombre.toLowerCase() === nombre);
    if (porNombre) return porNombre.fotoUrl;

    return GATOS_RESPALDO[indiceFallback % GATOS_RESPALDO.length].fotoUrl;
}

async function obtenerGatosDesdeApi() {
    const rutas = [
        `${API_PASAPORTES}/gatos`,
        "/api/Gatos",
        "/api/gatos",
        `${API_HISTORIAL}/gatos`
    ];

    for (const ruta of rutas) {
        try {
            const resp = await fetch(ruta, { method: "GET" });
            if (!resp.ok) continue;
            const data = await resp.json();
            if (Array.isArray(data) && data.length > 0) {
                return data;
            }
        } catch {
            // Intenta con la siguiente ruta o respaldo local
        }
    }

    return GATOS_RESPALDO;
}

async function cargarMishis() {
    const sub = document.getElementById("subtituloPasaportes");
    mishis = await obtenerGatosDesdeApi();

    if (sub) {
        sub.textContent = `Pasaportes disponibles: ${mishis.length} mishis. Toca una tarjeta para ver su historial médico.`;
    }

    renderizarGrid();

    if (gatoIdDestino) {
        const encontrado = mishis.find(g => String(g.id ?? g.Id ?? g.id_gato) === String(gatoIdDestino));
        if (encontrado) {
            await abrirPasaporte(encontrado);
        }
    }
}

function renderizarGrid() {
    const grid = document.getElementById("grid");
    const vacio = document.getElementById("vacio");
    const contador = document.getElementById("contadorMishis");
    const texto = (document.getElementById("searchInput")?.value || "").trim().toLowerCase();

    const filtrados = mishis.filter(g => {
        const id = String(g.id ?? g.Id ?? g.id_gato ?? "");
        const codigo = ("MISHI-" + id.padStart(4, "0")).toLowerCase();
        const nombre = String(g.nombre ?? g.Nombre ?? "").toLowerCase();
        const raza = String(g.raza ?? g.Raza ?? "").toLowerCase();
        if (!texto) return true;
        return nombre.includes(texto) || codigo.includes(texto) || raza.includes(texto) || id === texto;
    });

    if (contador) {
        contador.innerHTML = `Mostrando <b>${filtrados.length}</b> mishis`;
    }

    grid.innerHTML = "";
    vacio.classList.toggle("visible", filtrados.length === 0);

    filtrados.forEach((g, idx) => {
        const id = g.id ?? g.Id ?? g.id_gato ?? (idx + 1);
        const nombre = g.nombre ?? g.Nombre ?? "Mishi";
        const raza = g.raza ?? g.Raza ?? "";
        const codigo = "MISHI-" + String(id).padStart(4, "0");
        const foto = obtenerFotoGato(g, idx);
        const esDestacado = gatoIdDestino && String(id) === String(gatoIdDestino);

        const card = document.createElement("article");
        card.className = "cat-card" + (esDestacado ? " destacado" : "");
        card.style.setProperty("--i", idx);

        card.innerHTML = `
            <div class="cat-image-wrapper">
                <img src="${foto}" alt="${nombre}" onerror="this.outerHTML='<i class=\\'fa-solid fa-cat sin-foto\\'></i>'">
            </div>
            ${raza ? `<span class="badge"><i class="fa-solid fa-paw"></i> ${raza}</span>` : ""}
            <div class="cat-info">
                <h3>${nombre}</h3>
                <div class="codigo-mishi">${codigo} · #${id}</div>
            </div>
            <button type="button" class="card-adopt">
                <i class="fa-solid fa-id-card"></i> VER PASAPORTE
            </button>
        `;

        card.addEventListener("click", () => abrirPasaporte(g, idx));
        grid.appendChild(card);
    });
}

async function abrirPasaporte(gato, indiceFallback = 0) {
    const id = gato.id ?? gato.Id ?? gato.id_gato;
    const nombre = gato.nombre ?? gato.Nombre ?? "Mishi";
    const codigo = "MISHI-" + String(id).padStart(4, "0");
    const foto = obtenerFotoGato(gato, indiceFallback);

    document.getElementById("modalName").textContent = nombre;
    document.getElementById("modalCodigo").innerHTML = `<i class="fa-solid fa-qrcode"></i> ${codigo}`;

    const imgBox = document.getElementById("modalImageBox");
    imgBox.innerHTML = `<img id="modalImg" src="${foto}" alt="${nombre}" onerror="this.outerHTML='<i class=\\'fa-solid fa-cat sin-foto\\'></i>'">`;

    const btnReg = document.getElementById("btnRegistrarEvento");
    if (btnReg) {
        btnReg.href = `pasaporte-medico_2.html?gatoId=${encodeURIComponent(id)}`;
    }

    const lista = document.getElementById("modalVaccines");
    lista.innerHTML = `<li>Cargando historial médico de ${nombre}...</li>`;

    const modal = document.getElementById("modalDetalle");
    modal.classList.add("abierto");
    modal.setAttribute("aria-hidden", "false");

    try {
        const resp = await fetch(`${API_HISTORIAL}/gato/${encodeURIComponent(id)}`);
        if (!resp.ok) throw new Error(`Error ${resp.status}`);
        const eventos = await resp.json();

        if (!Array.isArray(eventos) || eventos.length === 0) {
            lista.innerHTML = `<li>Este mishi todavía no tiene eventos médicos registrados.</li>`;
            return;
        }

        lista.innerHTML = eventos.map(ev => {
            const tipo = ev.tipoEvento ?? ev.TipoEvento ?? ev.tipoRegistro ?? ev.Tipo_Registro ?? "Evento médico";
            const fecha = String(ev.fechaAplicacion ?? ev.FechaAplicacion ?? ev.fecha ?? ev.Fecha ?? "").slice(0, 10);
            const refuerzo = String(ev.fechaProximoRefuerzo ?? ev.FechaProximoRefuerzo ?? "").slice(0, 10);
            const vet = ev.veterinario ?? ev.Veterinario ?? "";
            const desc = ev.descripcion ?? ev.Descripcion ?? "";

            return `
                <li>
                    <strong>${tipo}</strong> — ${fecha || "Sin fecha"}
                    ${refuerzo ? `<div><small>Próximo refuerzo: ${refuerzo}</small></div>` : ""}
                    ${vet ? `<div><small>Veterinario/Clínica: ${vet}</small></div>` : ""}
                    ${desc ? `<div><small>${desc}</small></div>` : ""}
                </li>
            `;
        }).join("");
    } catch (err) {
        lista.innerHTML = `<li>No se pudo consultar el historial: ${err.message}</li>`;
    }
}

function cerrarModal() {
    const modal = document.getElementById("modalDetalle");
    modal?.classList.remove("abierto");
    modal?.setAttribute("aria-hidden", "true");
}
