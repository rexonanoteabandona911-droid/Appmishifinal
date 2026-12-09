const API = '/api/gestion-adopciones';
const qs = s => document.querySelector(s);
const qsa = s => document.querySelectorAll(s);

let registros = [];
let solicitudesMap = {};
let seleccionado = null;
let filtroActual = 'todos';
let vistaActual = 'tabla';

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[m]));

const iniciales = n => (n || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

function extraerNumeroId(val) {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return Number.isFinite(val) ? Math.trunc(val) : 0;
    if (typeof val === 'object') {
        return extraerNumeroId(
            val.id_adopcion ?? val.IdAdopcion ?? val.idAdopcion ??
            val.id ?? val.Id ?? val.id_solicitud ?? val.IdSolicitud ?? val.idSolicitud ??
            val.value ?? val.Value ?? 0
        );
    }
    const match = String(val).match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
}

function leerTextoCampo(obj, llaves, fallback = '') {
    if (!obj || typeof obj !== 'object') return fallback;
    for (const k of llaves) {
        const val = obj[k];
        if (val !== null && val !== undefined && String(val).trim() !== '') {
            if (typeof val === 'object') {
                const sub = leerTextoCampo(val, ['nombre', 'Nombre', 'nombreCompleto', 'NombreCompleto', 'titulo', 'Titulo', 'name'], '');
                if (sub) return sub;
            } else {
                return String(val).trim();
            }
        }
    }
    return fallback;
}

async function extraerMensajeError(res, fallback) {
    const raw = await res.text().catch(() => '');
    if (!raw) return `${fallback} (HTTP ${res.status}).`;
    try {
        const json = JSON.parse(raw);
        return json.message || json.detail || json.title || raw;
    } catch {
        return `${fallback} (HTTP ${res.status}): ${raw}`;
    }
}

function hoyISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function aISO(f) {
    if (!f) return '';
    if (f instanceof Date && !isNaN(f)) {
        return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
    }
    const s = String(f).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const dt = new Date(s);
    if (!isNaN(dt)) {
        return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }
    return '';
}

function formatoFecha(f) {
    const iso = aISO(f);
    if (!iso) return f || '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

function actualizarContadorObs() {
    const len = qs('#txtObservaciones').value.length;
    qs('#lblContadorObs').textContent = `${len} / 300`;
}

function actualizarBannerSeguimiento() {
    const obs = qs('#txtObservaciones').value.trim().toLowerCase();
    const banner = qs('#bannerSeguimiento');
    const txt = qs('#txtEstadoSeguimiento');
    if (!banner || !txt) return;

    banner.classList.remove('alerta', 'normal');
    if (obs.includes('alerta') || obs.includes('revision') || obs.includes('revisión') || obs.includes('pendiente') || obs.includes('problema') || obs.includes('enfermo')) {
        banner.classList.add('alerta');
        txt.textContent = 'Requiere revisión';
    } else {
        banner.classList.add('normal');
        txt.textContent = 'Hogar estable';
    }
}

function construirEtiquetaSolicitud(idNum, nombreAdoptante, nombreGato, usuarioId = 0) {
    const ad = String(nombreAdoptante || '').trim();
    const gt = String(nombreGato || '').trim();
    const solicitante = ad || (usuarioId ? `Usuario #${usuarioId}` : '');
    if (solicitante && gt) return `Solicitud #${idNum} - ${solicitante} (${gt})`;
    if (solicitante) return `Solicitud #${idNum} - ${solicitante}`;
    if (gt) return `Solicitud #${idNum} - ${gt}`;
    return `Solicitud #${idNum}`;
}

function obtenerTextoSolicitud(idSolicitud, fallbackNombreAdoptante, fallbackNombreGato) {
    const numId = extraerNumeroId(idSolicitud);
    if (!numId) return 'Registro directo';

    const info = solicitudesMap[numId];
    if (info) {
        return construirEtiquetaSolicitud(
            numId,
            info.nombreAdoptante || fallbackNombreAdoptante,
            info.nombreGato || fallbackNombreGato,
            info.usuarioId || 0
        );
    }

    return construirEtiquetaSolicitud(numId, fallbackNombreAdoptante, fallbackNombreGato, 0);
}

function normalizarSolicitudItem(s) {
    const idNum = extraerNumeroId(
        s.id ?? s.Id ?? s.id_solicitud ?? s.idSolicitud ?? s.IdSolicitud ?? s.solicitudId ?? s.SolicitudId
    );

    const usuarioId = extraerNumeroId(s.usuarioId ?? s.UsuarioId ?? s.usuario_id ?? 0);

    const nombreAdoptante = leerTextoCampo(s, [
        'nombre_Adoptante', 'nombreAdoptante', 'NombreAdoptante', 'nombre_adoptante',
        'nombreSolicitante', 'NombreSolicitante', 'nombre_solicitante',
        'solicitanteNombre', 'SolicitanteNombre', 'solicitante', 'Solicitante',
        'usuarioNombre', 'UsuarioNombre', 'nombreUsuario', 'NombreUsuario',
        'adoptante', 'Adoptante', 'usuario', 'Usuario', 'nombre', 'Nombre'
    ], '');

    const nombreGato = leerTextoCampo(s, [
        'nombre_Gato', 'nombreGato', 'NombreGato', 'nombre_gato',
        'gatoNombre', 'GatoNombre', 'mascotaNombre', 'MascotaNombre',
        'gato', 'Gato', 'mascota', 'Mascota'
    ], '');

    const etiquetaBackend = leerTextoCampo(s, ['texto', 'Texto', 'etiqueta', 'Etiqueta'], '');

    return {
        id: idNum,
        usuarioId,
        nombreAdoptante,
        nombreGato,
        etiqueta: etiquetaBackend || construirEtiquetaSolicitud(idNum, nombreAdoptante, nombreGato, usuarioId)
    };
}

function normalizarItem(x) {
    const rawSol = x.id_solicitud ?? x.idSolicitud ?? x.IdSolicitud ?? x.solicitudId ?? x.SolicitudId ?? null;
    const numSol = extraerNumeroId(rawSol);
    const idSolicitud = numSol > 0 ? numSol : null;

    const id = extraerNumeroId(
        x.id_adopcion ?? x.IdAdopcion ?? x.idAdopcion ?? x.id ?? x.Id ?? x.adopcionId ?? x.AdopcionId
    );

    const nombreAdoptante = leerTextoCampo(x, [
        'nombre_Adoptante', 'Nombre_Adoptante', 'nombreAdoptante', 'NombreAdoptante', 'nombre_adoptante',
        'adoptanteNombre', 'AdoptanteNombre', 'nombreSolicitante', 'NombreSolicitante',
        'solicitante', 'Solicitante', 'adoptante', 'Adoptante', 'usuarioNombre', 'UsuarioNombre'
    ], '');

    const nombreGato = leerTextoCampo(x, [
        'nombre_Gato', 'Nombre_Gato', 'nombreGato', 'NombreGato', 'nombre_gato',
        'gatoNombre', 'GatoNombre', 'mascotaNombre', 'MascotaNombre',
        'gato', 'Gato', 'mascota', 'Mascota'
    ], '');

    const fechaAdopcion = leerTextoCampo(x, [
        'fecha_Adopcion', 'Fecha_Adopcion', 'fechaAdopcion', 'FechaAdopcion', 'fecha_adopcion', 'fecha', 'Fecha'
    ], '');

    const observaciones = leerTextoCampo(x, [
        'observaciones', 'Observaciones', 'observacion', 'Observacion', 'notas', 'Notas'
    ], '');

    const solicitudTexto = obtenerTextoSolicitud(idSolicitud, nombreAdoptante, nombreGato);

    return {
        id,
        nombreAdoptante,
        nombreGato,
        fechaAdopcion,
        observaciones,
        idSolicitud,
        solicitudTexto
    };
}

function reasignarCorrelativos() {
    registros = registros.map((r, idx) => ({
        ...r,
        correlativo: idx + 1,
        solicitudTexto: obtenerTextoSolicitud(r.idSolicitud, r.nombreAdoptante, r.nombreGato)
    }));
}

function obtenerCorrelativo(reg) {
    if (!reg) return '';
    if (reg.correlativo) return reg.correlativo;
    const idx = registros.findIndex(item => extraerNumeroId(item.id) === extraerNumeroId(reg.id));
    return idx >= 0 ? idx + 1 : reg.id;
}

function mostrarModal({ tipo = 'info', titulo = '', mensaje = '', botones = [] }) {
    const caja = qs('#modalCaja');
    const iconos = {
        ok: 'fa-circle-check',
        error: 'fa-circle-xmark',
        warn: 'fa-triangle-exclamation',
        info: 'fa-circle-info'
    };
    caja.className = `modal ${tipo}`;
    qs('#modalIcono').className = `fa-solid ${iconos[tipo] || iconos.info}`;
    qs('#modalTitulo').textContent = titulo;
    qs('#modalMensaje').textContent = mensaje;

    const cont = qs('#modalBotones');
    cont.innerHTML = '';
    botones.forEach(b => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = b.texto;
        if (b.clase) btn.className = b.clase;
        btn.addEventListener('click', () => {
            cerrarModal();
            if (b.accion) b.accion();
        });
        cont.appendChild(btn);
    });

    qs('#modalOverlay').classList.add('abierto');
}

function cerrarModal() {
    qs('#modalOverlay').classList.remove('abierto');
}

function alerta(mensaje, titulo = 'Aviso', tipo = 'info') {
    return new Promise(resolve => {
        mostrarModal({
            tipo,
            titulo,
            mensaje,
            botones: [{ texto: 'Aceptar', clase: 'principal', accion: resolve }]
        });
    });
}

function confirmar(mensaje, titulo = 'Confirmar acción', { textoOk = 'Confirmar', peligro = false } = {}) {
    return new Promise(resolve => {
        mostrarModal({
            tipo: peligro ? 'warn' : 'info',
            titulo,
            mensaje,
            botones: [
                { texto: 'Cancelar', accion: () => resolve(false) },
                { texto: textoOk, clase: peligro ? 'peligro' : 'principal', accion: () => resolve(true) }
            ]
        });
    });
}

function limpiarErrores() {
    qsa('.campo').forEach(c => c.classList.remove('invalido'));
}

function validar() {
    limpiarErrores();
    let ok = true;

    const adoptante = qs('#txtAdoptante').value.trim();
    const gato = qs('#txtGato').value.trim();
    const fecha = qs('#txtFecha').value;

    if (!adoptante) {
        qs('#grpAdoptante').classList.add('invalido');
        ok = false;
    }
    if (!gato) {
        qs('#grpGato').classList.add('invalido');
        ok = false;
    }
    if (!fecha) {
        qs('#errFecha').textContent = 'Selecciona la fecha de adopción.';
        qs('#grpFecha').classList.add('invalido');
        ok = false;
    } else if (fecha > hoyISO()) {
        qs('#errFecha').textContent = 'La fecha de adopción no puede ser futura.';
        qs('#grpFecha').classList.add('invalido');
        ok = false;
    }

    return ok;
}

function leerFormulario() {
    const solVal = qs('#selSolicitud').value;
    const idSolicitud = solVal ? extraerNumeroId(solVal) : null;
    const idSolValido = idSolicitud && idSolicitud > 0 ? idSolicitud : null;

    return {
        id_solicitud: idSolValido,
        nombre_Adoptante: qs('#txtAdoptante').value.trim(),
        nombre_Gato: qs('#txtGato').value.trim(),
        fecha_Adopcion: qs('#txtFecha').value,
        observaciones: qs('#txtObservaciones').value.trim()
    };
}

function actualizarModo() {
    const editando = seleccionado !== null && extraerNumeroId(seleccionado.id) > 0;
    const corr = editando ? obtenerCorrelativo(seleccionado) : '';
    qs('#badgeModo').classList.toggle('editando', editando);
    qs('#txtModo').textContent = editando ? `Editando adopción #${corr}` : 'Nuevo registro';
    qs('#btnAgregar').disabled = editando;
    qs('#btnModificar').disabled = !editando;
    qs('#btnEliminar').disabled = !editando;
}

function limpiarFormulario() {
    seleccionado = null;
    qs('#txtId').value = '';
    qs('#txtAdoptante').value = '';
    qs('#txtGato').value = '';
    qs('#txtFecha').value = hoyISO();
    qs('#selSolicitud').value = '';
    qs('#txtObservaciones').value = '';
    limpiarErrores();
    actualizarContadorObs();
    actualizarBannerSeguimiento();
    actualizarModo();
    renderizarVistaActual();
}

function seleccionarRegistro(reg) {
    if (!reg || extraerNumeroId(reg.id) <= 0) return;
    seleccionado = reg;
    qs('#txtId').value = obtenerCorrelativo(reg);
    qs('#txtAdoptante').value = reg.nombreAdoptante || '';
    qs('#txtGato').value = reg.nombreGato || '';
    qs('#txtFecha').value = aISO(reg.fechaAdopcion) || hoyISO();

    const solSelect = qs('#selSolicitud');
    const solNum = extraerNumeroId(reg.idSolicitud);
    if (solNum > 0) {
        const existeOpcion = Array.from(solSelect.options).some(opt => extraerNumeroId(opt.value) === solNum);
        if (!existeOpcion) {
            const optExtra = document.createElement('option');
            optExtra.value = String(solNum);
            optExtra.textContent = obtenerTextoSolicitud(solNum, reg.nombreAdoptante, reg.nombreGato);
            solSelect.appendChild(optExtra);
        }
        solSelect.value = String(solNum);
    } else {
        solSelect.value = '';
    }

    qs('#txtObservaciones').value = reg.observaciones || '';
    limpiarErrores();
    actualizarContadorObs();
    actualizarBannerSeguimiento();
    actualizarModo();
    renderizarVistaActual();
}

function esEsteMes(fechaStr) {
    const iso = aISO(fechaStr);
    if (!iso) return false;
    const ahora = new Date();
    const [y, m] = iso.split('-').map(Number);
    return y === ahora.getFullYear() && m === (ahora.getMonth() + 1);
}

function tieneObservaciones(obs) {
    const t = String(obs || '').trim().toLowerCase();
    return t.length > 0 && t !== 'ninguno' && t !== 'ninguna' && t !== 'sin observaciones';
}

function actualizarEstadisticas() {
    qs('#statTotal').textContent = registros.length;
    qs('#statMes').textContent = registros.filter(r => esEsteMes(r.fechaAdopcion)).length;
    qs('#statNotas').textContent = registros.filter(r => tieneObservaciones(r.observaciones)).length;
}

function registrosFiltrados() {
    const q = (qs('#txtBuscar').value || '').trim().toLowerCase();

    return registros.filter(r => {
        if (filtroActual === 'mes' && !esEsteMes(r.fechaAdopcion)) return false;
        if (filtroActual === 'notas' && !tieneObservaciones(r.observaciones)) return false;

        if (!q) return true;
        const corr = obtenerCorrelativo(r);
        const texto = [
            `#${corr}`,
            corr,
            `#${r.id}`,
            r.id,
            r.nombreAdoptante,
            r.nombreGato,
            r.solicitudTexto,
            r.idSolicitud ? `solicitud #${r.idSolicitud}` : 'registro directo',
            formatoFecha(r.fechaAdopcion),
            r.observaciones
        ].join(' ').toLowerCase();

        return texto.includes(q);
    });
}

function cambiarVista(vista) {
    vistaActual = vista;
    qsa('.btn-vista').forEach(btn => {
        btn.classList.toggle('activo', btn.dataset.vista === vista);
    });
    qs('#vistaTabla').classList.toggle('oculto', vista !== 'tabla');
    qs('#vistaTarjetas').classList.toggle('oculto', vista !== 'tarjetas');
    qs('#vistaTimeline').classList.toggle('oculto', vista !== 'timeline');
    renderizarVistaActual();
}

function renderSolicitudBadge(r) {
    if (r.idSolicitud) {
        return `<span class="etq-sol"><i class="fa-solid fa-file-lines"></i> ${esc(r.solicitudTexto)}</span>`;
    }
    return `<span class="suave">Registro directo</span>`;
}

function renderizarTabla(lista) {
    const tbody = qs('#tbodyAdopciones');
    if (!lista.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="vacio">
                    <i class="fa-solid fa-cat"></i>
                    <p>No se encontraron adopciones con los filtros actuales.</p>
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = lista.map(r => {
        const isSel = seleccionado && extraerNumeroId(seleccionado.id) === extraerNumeroId(r.id);
        const corr = obtenerCorrelativo(r);
        const obsHtml = tieneObservaciones(r.observaciones)
            ? `<span class="etq obs"><i class="fa-solid fa-comment-dots"></i> ${esc(r.observaciones)}</span>`
            : `<span class="suave">Sin observaciones</span>`;

        const adoptanteMostrar = r.nombreAdoptante || 'Sin nombre';
        const gatoMostrar = r.nombreGato || 'Sin nombre';
        const fechaMostrar = formatoFecha(r.fechaAdopcion) || 'Sin fecha';

        return `
            <tr class="fila ${isSel ? 'sel' : ''}" data-id="${esc(r.id)}">
                <td class="id-num">#${esc(corr)}</td>
                <td>
                    <div class="celda-usuario">
                        <span class="av">${esc(iniciales(adoptanteMostrar))}</span>
                        <b>${esc(adoptanteMostrar)}</b>
                    </div>
                </td>
                <td><span class="etq"><i class="fa-solid fa-cat"></i> ${esc(gatoMostrar)}</span></td>
                <td>${renderSolicitudBadge(r)}</td>
                <td class="suave">${esc(fechaMostrar)}</td>
                <td>${obsHtml}</td>
            </tr>`;
    }).join('');

    tbody.querySelectorAll('tr.fila').forEach(tr => {
        tr.addEventListener('click', () => {
            const reg = registros.find(item => extraerNumeroId(item.id) === extraerNumeroId(tr.dataset.id));
            if (reg) seleccionarRegistro(reg);
        });
    });
}

function renderizarTarjetas(lista) {
    const cont = qs('#vistaTarjetas');
    if (!lista.length) {
        cont.innerHTML = `<div class="vacio" style="grid-column:1/-1"><i class="fa-solid fa-cat"></i><p>No se encontraron adopciones para mostrar.</p></div>`;
        return;
    }

    cont.innerHTML = lista.map(r => {
        const isSel = seleccionado && extraerNumeroId(seleccionado.id) === extraerNumeroId(r.id);
        const corr = obtenerCorrelativo(r);
        const obsTexto = tieneObservaciones(r.observaciones) ? r.observaciones : 'Sin observaciones registradas.';
        const adoptanteMostrar = r.nombreAdoptante || 'Sin nombre';
        const gatoMostrar = r.nombreGato || 'Sin nombre';
        const fechaMostrar = formatoFecha(r.fechaAdopcion) || 'Sin fecha';

        return `
            <div class="card-adop ${isSel ? 'sel' : ''}" data-id="${esc(r.id)}">
                <div class="card-adop-top">
                    <span class="id-num">#${esc(corr)}</span>
                    <span class="etq"><i class="fa-solid fa-cat"></i> ${esc(gatoMostrar)}</span>
                </div>
                <div class="card-adop-body">
                    <div class="celda-usuario">
                        <span class="av">${esc(iniciales(adoptanteMostrar))}</span>
                        <b>${esc(adoptanteMostrar)}</b>
                    </div>
                </div>
                <div>${renderSolicitudBadge(r)}</div>
                <div class="card-adop-obs">${esc(obsTexto)}</div>
                <div class="card-adop-foot">
                    <span><i class="fa-solid fa-calendar-days"></i> ${esc(fechaMostrar)}</span>
                    <span>Clic para editar</span>
                </div>
            </div>`;
    }).join('');

    cont.querySelectorAll('.card-adop').forEach(card => {
        card.addEventListener('click', () => {
            const reg = registros.find(item => extraerNumeroId(item.id) === extraerNumeroId(card.dataset.id));
            if (reg) seleccionarRegistro(reg);
        });
    });
}

function renderizarTimeline(lista) {
    const cont = qs('#vistaTimeline');
    if (!lista.length) {
        cont.innerHTML = `<div class="vacio"><i class="fa-solid fa-clock"></i><p>No hay adopciones en este rango o filtro.</p></div>`;
        return;
    }

    cont.innerHTML = lista.map(r => {
        const isSel = seleccionado && extraerNumeroId(seleccionado.id) === extraerNumeroId(r.id);
        const corr = obtenerCorrelativo(r);
        const obsTexto = tieneObservaciones(r.observaciones) ? r.observaciones : 'Sin observaciones adicionales.';
        const adoptanteMostrar = r.nombreAdoptante || 'Sin nombre';
        const gatoMostrar = r.nombreGato || 'Sin nombre';
        const fechaMostrar = formatoFecha(r.fechaAdopcion) || 'Sin fecha';

        return `
            <div class="tl-item ${isSel ? 'sel' : ''}" data-id="${esc(r.id)}">
                <div class="tl-head">
                    <span class="tl-fecha"><i class="fa-solid fa-calendar-check"></i> ${esc(fechaMostrar)} · Adopción #${esc(corr)}</span>
                    <span class="etq"><i class="fa-solid fa-cat"></i> ${esc(gatoMostrar)}</span>
                </div>
                <div style="margin-bottom:6px;"><b>Adoptante:</b> ${esc(adoptanteMostrar)}</div>
                <div style="margin-bottom:8px;">${renderSolicitudBadge(r)}</div>
                <div class="card-adop-obs">${esc(obsTexto)}</div>
            </div>`;
    }).join('');

    cont.querySelectorAll('.tl-item').forEach(item => {
        item.addEventListener('click', () => {
            const reg = registros.find(itemData => extraerNumeroId(itemData.id) === extraerNumeroId(item.dataset.id));
            if (reg) seleccionarRegistro(reg);
        });
    });
}

function renderizarVistaActual() {
    const lista = registrosFiltrados();
    qs('#lblCantMostrada').textContent = lista.length;

    if (vistaActual === 'tabla') renderizarTabla(lista);
    else if (vistaActual === 'tarjetas') renderizarTarjetas(lista);
    else renderizarTimeline(lista);
}

function aplicarFiltro(nuevoFiltro) {
    filtroActual = nuevoFiltro;
    qsa('.chip').forEach(c => c.classList.toggle('activo', c.dataset.filtro === nuevoFiltro));
    qsa('.stat').forEach(s => s.classList.toggle('activo', s.dataset.filtro === nuevoFiltro));
    renderizarVistaActual();
}

async function cargarSolicitudes() {
    const select = qs('#selSolicitud');
    const valorPrevio = select.value;

    try {
        const res = await fetch(`${API}/solicitudes`);
        if (!res.ok) throw new Error(await extraerMensajeError(res, 'Error al consultar solicitudes'));
        const data = await res.json();
        const lista = Array.isArray(data)
            ? data
            : (data.items || data.data || data.solicitudes || []);

        solicitudesMap = {};
        const normalizadas = lista
            .map(normalizarSolicitudItem)
            .filter(s => s.id > 0);

        normalizadas.forEach(s => {
            solicitudesMap[s.id] = {
                id: s.id,
                usuarioId: s.usuarioId,
                nombreAdoptante: s.nombreAdoptante,
                nombreGato: s.nombreGato
            };
        });

        normalizadas.sort((a, b) => a.id - b.id);

        let optionsHtml = '<option value="">Registro directo (sin solicitud)</option>';
        normalizadas.forEach(s => {
            optionsHtml += `<option value="${s.id}">${esc(s.etiqueta)}</option>`;
        });

        select.innerHTML = optionsHtml;
        if (valorPrevio) {
            select.value = valorPrevio;
        }
        reasignarCorrelativos();
    } catch (err) {
        console.error('Error al cargar solicitudes:', err);
    }
}

async function cargarAdopciones() {
    try {
        const res = await fetch(API);
        if (!res.ok) throw new Error(await extraerMensajeError(res, 'Error al consultar adopciones'));
        const data = await res.json();
        const lista = Array.isArray(data)
            ? data
            : (data.items || data.data || data.adopciones || []);

        registros = lista.map(normalizarItem).filter(r => r.id > 0);
        registros.sort((a, b) => extraerNumeroId(a.id) - extraerNumeroId(b.id));
        reasignarCorrelativos();

        if (seleccionado) {
            const actualizada = registros.find(r => extraerNumeroId(r.id) === extraerNumeroId(seleccionado.id));
            if (actualizada) {
                seleccionado = actualizada;
                qs('#txtId').value = obtenerCorrelativo(actualizada);
            } else {
                seleccionado = null;
                qs('#txtId').value = '';
                actualizarModo();
            }
        }

        actualizarEstadisticas();
        renderizarVistaActual();
    } catch (err) {
        console.error('Error al cargar adopciones:', err);
        await alerta(err.message || 'No se pudo cargar el historial de adopciones desde el servidor.', 'Error de conexión', 'error');
    }
}

async function agregarAdopcion(e) {
    e.preventDefault();
    if (!validar()) return;

    const btn = qs('#btnAgregar');
    btn.classList.add('cargando');
    btn.disabled = true;

    try {
        const payload = leerFormulario();
        const res = await fetch(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            throw new Error(await extraerMensajeError(res, 'No se pudo registrar la adopción'));
        }

        const creado = await res.json().catch(() => null);
        await cargarSolicitudes();
        await cargarAdopciones();

        const idCreado = extraerNumeroId(creado?.id_adopcion ?? creado?.id ?? creado?.Id ?? creado?.idAdopcion ?? creado?.IdAdopcion);
        if (idCreado > 0) {
            const regCreado = registros.find(r => extraerNumeroId(r.id) === idCreado);
            if (regCreado) seleccionarRegistro(regCreado);
            else limpiarFormulario();
        } else {
            limpiarFormulario();
        }

        await alerta('La adopción se registró correctamente.', 'Registro guardado', 'ok');
    } catch (err) {
        console.error('Error al agregar:', err);
        await alerta(err.message || 'No se pudo registrar la adopción. Verifica los datos e inténtalo de nuevo.', 'Error al guardar', 'error');
    } finally {
        btn.classList.remove('cargando');
        actualizarModo();
    }
}

async function modificarAdopcion() {
    const idNum = extraerNumeroId(seleccionado?.id);
    if (!seleccionado || idNum <= 0) {
        await alerta('Selecciona primero una adopción válida de la lista antes de modificar.', 'Sin selección', 'warn');
        return;
    }
    if (!validar()) return;

    const corr = obtenerCorrelativo(seleccionado);
    const btn = qs('#btnModificar');
    btn.classList.add('cargando');
    btn.disabled = true;

    try {
        const payload = leerFormulario();
        const res = await fetch(`${API}/${encodeURIComponent(idNum)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            throw new Error(await extraerMensajeError(res, 'No se pudieron guardar los cambios de la adopción'));
        }

        await cargarSolicitudes();
        await cargarAdopciones();

        const regActualizado = registros.find(r => extraerNumeroId(r.id) === idNum);
        if (regActualizado) seleccionarRegistro(regActualizado);

        await alerta(`La adopción #${corr} se actualizó correctamente.`, 'Cambios guardados', 'ok');
    } catch (err) {
        console.error('Error al modificar:', err);
        await alerta(err.message || 'No se pudieron guardar los cambios de la adopción.', 'Error al actualizar', 'error');
    } finally {
        btn.classList.remove('cargando');
        actualizarModo();
    }
}

async function eliminarAdopcion() {
    const idNum = extraerNumeroId(seleccionado?.id);
    if (!seleccionado || idNum <= 0) return;

    const corr = obtenerCorrelativo(seleccionado);
    const ok = await confirmar(
        `¿Deseas eliminar la adopción #${corr} de ${seleccionado.nombreAdoptante} y el gato ${seleccionado.nombreGato}?`,
        'Eliminar adopción',
        { textoOk: 'Eliminar', peligro: true }
    );
    if (!ok) return;

    const btn = qs('#btnEliminar');
    btn.classList.add('cargando');
    btn.disabled = true;

    try {
        const res = await fetch(`${API}/${encodeURIComponent(idNum)}`, {
            method: 'DELETE'
        });

        if (!res.ok) {
            throw new Error(await extraerMensajeError(res, 'No se pudo eliminar el registro de adopción'));
        }

        limpiarFormulario();
        await cargarSolicitudes();
        await cargarAdopciones();
        await alerta('La adopción fue eliminada correctamente.', 'Registro eliminado', 'ok');
    } catch (err) {
        console.error('Error al eliminar:', err);
        await alerta(err.message || 'No se pudo eliminar el registro de adopción.', 'Error al eliminar', 'error');
    } finally {
        btn.classList.remove('cargando');
        actualizarModo();
    }
}

function exportarWhatsApp() {
    const lista = registrosFiltrados();
    if (!lista.length) {
        alerta('No hay adopciones visibles para enviar por WhatsApp.', 'Sin datos', 'warn');
        return;
    }

    const lineas = [
        '*ADOPTA AMOR - HISTORIAL DE ADOPCIONES*',
        `Total mostrados: ${lista.length}`,
        ''
    ];

    lista.forEach(r => {
        const corr = obtenerCorrelativo(r);
        lineas.push(
            `• *#${corr}* | Adoptante: ${r.nombreAdoptante} | Gato: ${r.nombreGato} | Solicitud: ${r.solicitudTexto} | Fecha: ${formatoFecha(r.fechaAdopcion)}${tieneObservaciones(r.observaciones) ? ` | Obs: ${r.observaciones}` : ''}`
        );
    });

    const url = `https://wa.me/?text=${encodeURIComponent(lineas.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
}

function exportarPDF() {
    const lista = registrosFiltrados();
    if (!lista.length) {
        alerta('No hay adopciones visibles para exportar a PDF.', 'Sin datos', 'warn');
        return;
    }

    const jsPDFCtor = window.jspdf && window.jspdf.jsPDF;
    if (!jsPDFCtor) {
        alerta('La librería jsPDF no está disponible en este momento.', 'Error PDF', 'error');
        return;
    }

    const doc = new jsPDFCtor({ orientation: 'landscape' });
    doc.setFontSize(15);
    doc.text('Adopta Amor - Historial de Adopciones', 14, 15);
    doc.setFontSize(10);
    doc.text(`Generado: ${formatoFecha(hoyISO())} · Registros mostrados: ${lista.length}`, 14, 22);

    const filas = lista.map(r => [
        `#${obtenerCorrelativo(r)}`,
        r.nombreAdoptante,
        r.nombreGato,
        r.solicitudTexto,
        formatoFecha(r.fechaAdopcion),
        r.observaciones || 'Sin observaciones'
    ]);

    if (typeof doc.autoTable === 'function') {
        doc.autoTable({
            startY: 27,
            head: [['#', 'Adoptante', 'Gato', 'Solicitud vinculada', 'Fecha', 'Observaciones']],
            body: filas,
            styles: { fontSize: 8.5, cellPadding: 3 },
            headStyles: { fillColor: [124, 58, 237] }
        });
    } else {
        let y = 32;
        filas.forEach(f => {
            doc.text(f.join(' | '), 14, y);
            y += 7;
        });
    }

    doc.save(`historial-adopciones-${hoyISO()}.pdf`);
}

function exportarExcel() {
    const lista = registrosFiltrados();
    if (!lista.length) {
        alerta('No hay adopciones visibles para exportar a Excel.', 'Sin datos', 'warn');
        return;
    }

    const encabezado = ['#', 'Nombre del adoptante', 'Nombre del gato', 'Solicitud vinculada', 'Fecha de adopción', 'Observaciones'];
    const escaparCsv = val => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lineas = [
        encabezado.map(escaparCsv).join(','),
        ...lista.map(r => [
            `#${obtenerCorrelativo(r)}`,
            r.nombreAdoptante,
            r.nombreGato,
            r.solicitudTexto,
            formatoFecha(r.fechaAdopcion),
            r.observaciones || 'Sin observaciones'
        ].map(escaparCsv).join(','))
    ];

    const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(blob);
    enlace.download = `historial-adopciones-${hoyISO()}.csv`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(enlace.href);
}

function configurarMenu() {
    const toggle = qs('#navToggle');
    const menu = qs('#navMenu');
    if (toggle && menu) {
        toggle.addEventListener('click', () => menu.classList.toggle('abierto'));
    }

    qsa('.navbar .dropdown > .dropbtn').forEach(btn => {
        btn.addEventListener('click', e => {
            if (window.innerWidth <= 980) {
                e.preventDefault();
                btn.parentElement.classList.toggle('abierto');
            }
        });
    });
}

function configurarEventos() {
    configurarMenu();

    qs('#formAdopcion').addEventListener('submit', agregarAdopcion);
    qs('#btnModificar').addEventListener('click', modificarAdopcion);
    qs('#btnEliminar').addEventListener('click', eliminarAdopcion);
    qs('#btnLimpiar').addEventListener('click', limpiarFormulario);

    qs('#btnHoy').addEventListener('click', () => {
        qs('#txtFecha').value = hoyISO();
        qs('#grpFecha').classList.remove('invalido');
    });

    qs('#txtObservaciones').addEventListener('input', () => {
        actualizarContadorObs();
        actualizarBannerSeguimiento();
    });

    qs('#txtBuscar').addEventListener('input', () => {
        const tieneTexto = qs('#txtBuscar').value.trim().length > 0;
        qs('#btnBorrarBusqueda').classList.toggle('visible', tieneTexto);
        renderizarVistaActual();
    });

    qs('#btnBorrarBusqueda').addEventListener('click', () => {
        qs('#txtBuscar').value = '';
        qs('#btnBorrarBusqueda').classList.remove('visible');
        renderizarVistaActual();
        qs('#txtBuscar').focus();
    });

    qsa('.chip').forEach(c => c.addEventListener('click', () => aplicarFiltro(c.dataset.filtro)));
    qsa('.stat').forEach(s => s.addEventListener('click', () => aplicarFiltro(s.dataset.filtro)));
    qsa('.btn-vista').forEach(b => b.addEventListener('click', () => cambiarVista(b.dataset.vista)));

    qs('#btnExportWhatsApp').addEventListener('click', exportarWhatsApp);
    qs('#btnExportPDF').addEventListener('click', exportarPDF);
    qs('#btnExportExcel').addEventListener('click', exportarExcel);

    qs('#modalOverlay').addEventListener('click', e => {
        if (e.target === qs('#modalOverlay')) cerrarModal();
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    qs('#txtFecha').max = hoyISO();
    qs('#txtFecha').value = hoyISO();
    actualizarContadorObs();
    actualizarBannerSeguimiento();
    actualizarModo();
    configurarEventos();

    await cargarSolicitudes();
    await cargarAdopciones();
});
