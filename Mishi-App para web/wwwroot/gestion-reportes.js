// Gestión de Reportes y Rescate - Adopta Amor
document.addEventListener('DOMContentLoaded', iniciarGestionReportes);

function iniciarGestionReportes() {
    const $ = id => document.getElementById(id);
    const API = '/api/reportes-calles';

    const form = $('formReporte');
    const campos = {
        id: $('txtId'), usuario: $('selUsuario'), rescatista: $('selRescatista'),
        direccion: $('txtDireccion'), descripcion: $('txtDescripcion'),
        cantidad: $('txtCantidad'), fecha: $('txtFecha'), estado: $('selEstado'),
        atencion: $('txtAtencion')
    };
    const btnAgregar = $('btnAgregar'), btnModificar = $('btnModificar');
    const btnEliminar = $('btnEliminar'), btnLimpiar = $('btnLimpiar');
    const tbody = $('tbodyReportes');
    let reportes = [], seleccionado = null, filtro = 'todos', vistaActual = 'tabla', ocupado = false;

    function hoyISO() {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function esFechaValidaISO(str) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
        const [y, m, d] = str.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        return dt.getFullYear() === y && (dt.getMonth() + 1) === m && dt.getDate() === d;
    }

    // CLASIFICADOR AUTOMÁTICO DE URGENCIA DE RESCATE
    function calcularUrgencia(descripcion = '', direccion = '', cantidad = 1) {
        const texto = `${descripcion} ${direccion}`.toLowerCase();
        const criticas = ['herid', 'atropell', 'sangr', 'fractur', 'agoniz', 'peligro', 'carretera', 'quemad', 'venen', 'grave'];
        const moderadas = ['cachorr', 'bebe', 'bebé', 'enferm', 'desnutr', 'flaco', 'lluvia', 'solo', 'asustad', 'cojea'];

        if (criticas.some(p => texto.includes(p)) || Number(cantidad) >= 4) {
            return { nivel: 'Crítico', clase: 'critico' };
        }
        if (moderadas.some(p => texto.includes(p)) || Number(cantidad) >= 2) {
            return { nivel: 'Moderado', clase: 'moderado' };
        }
        return { nivel: 'Preventivo', clase: 'preventivo' };
    }

    function actualizarTriajeFormulario() {
        const u = calcularUrgencia(campos.descripcion.value, campos.direccion.value, campos.cantidad.value);
        const banner = $('triajeBanner');
        const lbl = $('triajeNivel');
        if (banner && lbl) {
            banner.className = `triaje-banner ${u.clase}`;
            lbl.textContent = u.nivel;
        }
    }

    function ordenarReportes(arr) {
        return [...arr].sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
    }

    function nroCorrelativo(idReal) {
        const idx = reportes.findIndex(x => Number(x.id) === Number(idReal));
        return idx >= 0 ? idx + 1 : idReal;
    }

    async function peticion(url, opciones = {}) {
        const respuesta = await fetch(url, {
            ...opciones,
            headers: { ...(opciones.body ? { 'Content-Type': 'application/json' } : {}), ...(opciones.headers || {}) }
        });
        const texto = await respuesta.text();
        let datos = null;
        try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
        if (!respuesta.ok) {
            throw new Error(datos?.mensaje || datos?.title || (typeof datos === 'string' ? datos : `Error HTTP ${respuesta.status}`));
        }
        return datos;
    }

    function modal(tipo, titulo, mensaje, botones) {
        const overlay = $('modalOverlay'), caja = $('modalCaja');
        if (!overlay || !caja) { alert(`${titulo}\n\n${mensaje}`); return; }
        caja.className = `modal ${tipo}`;
        $('modalTitulo').textContent = titulo;
        $('modalMensaje').textContent = mensaje;
        $('modalIcono').className = tipo === 'ok' ? 'fa-solid fa-circle-check' :
            tipo === 'warn' ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-circle-xmark';
        const cont = $('modalBotones');
        cont.replaceChildren();
        botones.forEach(b => {
            const el = document.createElement('button');
            el.type = 'button'; el.textContent = b.texto;
            if (b.principal) el.classList.add('principal');
            if (b.peligro) el.classList.add('peligro');
            el.addEventListener('click', b.accion);
            cont.appendChild(el);
        });
        overlay.classList.add('abierto');
    }

    function cerrarModal() { $('modalOverlay')?.classList.remove('abierto'); }
    function error(m) { modal('error', 'No se pudo completar', m, [{ texto: 'Cerrar', principal: true, accion: cerrarModal }]); }
    function marcar(id, mal) { $(id)?.classList.toggle('invalido', !!mal); }
    function limpiarErrores() {
        ['grpUsuario', 'grpDireccion', 'grpCantidad', 'grpFecha', 'grpEstado', 'grpAtencion'].forEach(x => marcar(x, false));
    }

    function datosFormulario() {
        return {
            idUsuario: Number(campos.usuario.value) || null,
            idRescatista: Number(campos.rescatista.value) || null,
            direccion: campos.direccion.value.trim(),
            descripcion: campos.descripcion.value.trim() || null,
            cantidadGatos: Number(campos.cantidad.value),
            fechaReporte: campos.fecha.value,
            estado: campos.estado.value,
            fechaAtencion: campos.atencion.value || null
        };
    }

    function validar(d) {
        limpiarErrores();
        const hoy = hoyISO();
        let ok = true;

        if (!d.idUsuario) { marcar('grpUsuario', true); ok = false; }
        if (d.direccion.length < 3 || d.direccion.length > 200) { marcar('grpDireccion', true); ok = false; }
        if (!Number.isInteger(d.cantidadGatos) || d.cantidadGatos < 1 || d.cantidadGatos > 999) { marcar('grpCantidad', true); ok = false; }

        if (!d.fechaReporte || !esFechaValidaISO(d.fechaReporte) || d.fechaReporte > hoy || d.fechaReporte < '2000-01-01') {
            marcar('grpFecha', true);
            ok = false;
        }

        if (!d.estado) { marcar('grpEstado', true); ok = false; }

        if (d.fechaAtencion) {
            if (!esFechaValidaISO(d.fechaAtencion) || d.fechaAtencion < d.fechaReporte || d.fechaAtencion > hoy) {
                marcar('grpAtencion', true);
                ok = false;
            }
        }

        if (!ok) {
            modal('warn', 'Revisa el formulario', 'Completa los campos obligatorios y verifica que las fechas sean reales y no futuras.', [
                { texto: 'Entendido', principal: true, accion: cerrarModal }
            ]);
        }
        return ok;
    }

    async function cargarCatalogos() {
        const [usuarios, rescatistas] = await Promise.all([
            peticion(`${API}/usuarios`), peticion(`${API}/rescatistas`)
        ]);
        campos.usuario.innerHTML = '<option value="">Selecciona quién reporta</option>';
        usuarios.forEach(u => {
            const o = document.createElement('option'); o.value = u.id; o.textContent = u.nombre || `Usuario ${u.id}`;
            campos.usuario.appendChild(o);
        });
        campos.rescatista.innerHTML = '<option value="">Sin asignar</option>';
        rescatistas.forEach(r => {
            const o = document.createElement('option'); o.value = r.id;
            o.textContent = r.zona ? `${r.nombre} — ${r.zona}` : r.nombre;
            campos.rescatista.appendChild(o);
        });
    }

    function listaFiltrada() {
        const q = ($('txtBuscar')?.value || '').trim().toLowerCase();
        return reportes.filter(r => {
            const e = (r.estado || '').toLowerCase();
            const urg = calcularUrgencia(r.descripcion, r.direccion, r.cantidadGatos);
            const filtroOk =
                filtro === 'todos' ||
                (filtro === 'urgente' && urg.clase === 'critico') ||
                (filtro === 'pendiente' && e === 'pendiente') ||
                (filtro === 'proceso' && e === 'en proceso') ||
                (filtro === 'atendido' && e === 'atendido');

            return filtroOk && [
                r.id, r.reportante, r.rescatista, r.zona, r.direccion,
                r.descripcion, r.estado, r.fechaReporte, urg.nivel
            ].join(' ').toLowerCase().includes(q);
        });
    }

    // RESCATE RÁPIDO EN 1 CLIC
    async function rescateRapido(r, e) {
        e.stopPropagation();
        if (ocupado) return;
        const nuevoEstado = (r.estado || '').toLowerCase() === 'pendiente' ? 'En proceso' : 'Atendido';
        const fechaAt = nuevoEstado === 'Atendido' ? (r.fechaAtencion || hoyISO()) : (r.fechaAtencion || null);

        ocupado = true;
        try {
            await peticion(`${API}/${r.id}`, {
                method: 'PUT',
                body: JSON.stringify({
                    idUsuario: r.idUsuario,
                    idRescatista: r.idRescatista,
                    direccion: r.direccion,
                    descripcion: r.descripcion,
                    cantidadGatos: r.cantidadGatos,
                    fechaReporte: r.fechaReporte,
                    estado: nuevoEstado,
                    fechaAtencion: fechaAt
                })
            });
            await cargarReportes();
            modal('ok', 'Rescate actualizado', `El reporte pasó a estado "${nuevoEstado}".`, [
                { texto: 'Aceptar', principal: true, accion: cerrarModal }
            ]);
        } catch (ex) {
            error(ex.message);
        } finally {
            ocupado = false;
        }
    }

    function escaparHTML(v) {
        return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[c]);
    }

    function claseEstado(estLower) {
        return estLower === 'pendiente' ? 'pend' :
            estLower === 'atendido' ? 'aten' :
                estLower === 'en proceso' ? 'proc' :
                    estLower === 'cancelado' ? 'canc' : 'otro';
    }

    function actualizarTabla() {
        $('statTotal').textContent = reportes.length;
        $('statUrg').textContent = reportes.filter(r => calcularUrgencia(r.descripcion, r.direccion, r.cantidadGatos).clase === 'critico').length;
        $('statPend').textContent = reportes.filter(r => (r.estado || '').toLowerCase() === 'pendiente').length;
        $('statAtend').textContent = reportes.filter(r => (r.estado || '').toLowerCase() === 'atendido').length;

        const lista = listaFiltrada();
        const cards = $('vistaTarjetas');
        const timeline = $('vistaTimeline');
        $('lblCantMostrada').textContent = lista.length;
        tbody.replaceChildren();

        if (!lista.length) {
            const msg = reportes.length ? 'No hay reportes que coincidan con la búsqueda.' : 'Todavía no hay reportes registrados.';
            const tr = document.createElement('tr'), td = document.createElement('td');
            td.colSpan = 8; td.className = 'vacio';
            td.textContent = msg;
            tr.appendChild(td); tbody.appendChild(tr);
            const vacioHtml = `<div class="vacio"><p>${escaparHTML(msg)}</p></div>`;
            if (cards) cards.innerHTML = vacioHtml;
            if (timeline) timeline.innerHTML = vacioHtml;
            return;
        }

        let hCards = '';
        let hTimeline = '';

        lista.forEach((r, idx) => {
            const esSel = Number(seleccionado) === Number(r.id);
            const tr = document.createElement('tr');
            tr.className = 'fila' + (esSel ? ' sel' : '');
            tr.addEventListener('click', () => seleccionar(r.id));

            const urg = calcularUrgencia(r.descripcion, r.direccion, r.cantidadGatos);
            const estLower = String(r.estado || '').toLowerCase();
            const estClase = claseEstado(estLower);
            const rescatistaTxt = r.rescatista || 'Sin asignar';
            const direccionTxt = r.direccion || 'Sin dirección';
            const fechaTxt = r.fechaReporte || '';
            const gatosNum = r.cantidadGatos ?? 0;
            const descTxt = r.descripcion || 'Sin descripción registrada.';

            const tdNum = document.createElement('td');
            tdNum.className = 'id-num';
            tdNum.textContent = idx + 1;

            const tdUrg = document.createElement('td');
            const spUrg = document.createElement('span');
            spUrg.className = `badge-urgencia ${urg.clase}`;
            spUrg.textContent = urg.nivel;
            tdUrg.appendChild(spUrg);

            const tdDir = document.createElement('td');
            tdDir.innerHTML = `<strong>${escaparHTML(direccionTxt)}</strong><br><small style="opacity:.7">${escaparHTML(fechaTxt)}</small>`;

            const tdDesc = document.createElement('td');
            tdDesc.className = 'td-desc';
            tdDesc.textContent = descTxt;

            const tdRes = document.createElement('td');
            tdRes.textContent = rescatistaTxt;

            const tdCat = document.createElement('td');
            tdCat.className = 'gatos';
            tdCat.textContent = gatosNum;

            const tdEst = document.createElement('td');
            const spEst = document.createElement('span');
            spEst.className = 'estado ' + estClase;
            spEst.textContent = r.estado || 'Sin estado';
            tdEst.appendChild(spEst);

            const tdAcc = document.createElement('td');
            if (estLower === 'pendiente' || estLower === 'en proceso') {
                const btnR = document.createElement('button');
                btnR.type = 'button';
                btnR.className = 'btn-rescate-rapido';
                btnR.textContent = estLower === 'pendiente' ? 'Iniciar rescate' : 'Marcar atendido';
                btnR.addEventListener('click', ev => rescateRapido(r, ev));
                tdAcc.appendChild(btnR);
            } else {
                tdAcc.textContent = 'Completado';
                tdAcc.style.opacity = '.6';
            }

            tr.append(tdNum, tdUrg, tdDir, tdDesc, tdRes, tdCat, tdEst, tdAcc);
            tbody.appendChild(tr);

            hCards += `<article class="card-rep${esSel ? ' sel' : ''}" data-id="${escaparHTML(r.id)}">` +
                `<div class="card-rep-top"><strong>#${idx + 1} · ${escaparHTML(direccionTxt)}</strong><span class="badge-urgencia ${urg.clase}">${escaparHTML(urg.nivel)}</span></div>` +
                `<div class="card-rep-desc">${escaparHTML(descTxt)}</div>` +
                `<div class="card-rep-foot"><span><i class="fa-solid fa-hand-holding-heart"></i> ${escaparHTML(rescatistaTxt)} · <b class="gatos">${escaparHTML(gatosNum)}</b> gato(s)</span><span class="estado ${estClase}">${escaparHTML(r.estado || 'Sin estado')}</span></div>` +
                `</article>`;

            hTimeline += `<article class="tl-item${esSel ? ' sel' : ''}" data-id="${escaparHTML(r.id)}">` +
                `<div class="tl-head"><span class="badge-urgencia ${urg.clase}">#${idx + 1} · ${escaparHTML(urg.nivel)} · ${escaparHTML(direccionTxt)}</span><span class="tl-fecha">${escaparHTML(fechaTxt)}</span></div>` +
                `<div class="card-rep-desc">${escaparHTML(descTxt)} · <b>Rescatista:</b> ${escaparHTML(rescatistaTxt)} · <b>Estado:</b> ${escaparHTML(r.estado || 'Sin estado')}</div>` +
                `</article>`;
        });

        if (cards) cards.innerHTML = hCards;
        if (timeline) timeline.innerHTML = hTimeline;
    }

    function seleccionar(id) {
        const r = reportes.find(x => Number(x.id) === Number(id)); if (!r) return;
        seleccionado = r.id;
        campos.id.value = nroCorrelativo(r.id);
        campos.usuario.value = String(r.idUsuario ?? '');
        campos.rescatista.value = r.idRescatista == null ? '' : String(r.idRescatista);
        campos.direccion.value = r.direccion || '';
        campos.descripcion.value = r.descripcion || '';
        campos.cantidad.value = r.cantidadGatos ?? 1;
        campos.fecha.value = r.fechaReporte || '';
        campos.estado.value = r.estado || 'Pendiente';
        campos.atencion.value = r.fechaAtencion || '';

        $('txtModo').textContent = 'Editando registro';
        $('badgeModo').classList.add('editando');
        btnAgregar.disabled = true;
        btnModificar.disabled = false;
        btnEliminar.disabled = false;
        actualizarTriajeFormulario();
        actualizarTabla();
    }

    function limpiarFormulario() {
        form.reset();
        campos.id.value = '';
        campos.cantidad.value = 1;
        campos.estado.value = 'Pendiente';
        campos.fecha.max = hoyISO();
        campos.atencion.max = hoyISO();
        seleccionado = null;
        $('txtModo').textContent = 'Nuevo registro';
        $('badgeModo').classList.remove('editando');
        btnAgregar.disabled = false;
        btnModificar.disabled = true;
        btnEliminar.disabled = true;
        limpiarErrores();
        actualizarTriajeFormulario();
        actualizarTabla();
    }

    async function cargarReportes() {
        const datos = await peticion(API) || [];
        reportes = ordenarReportes(datos);
        actualizarTabla();
    }

    async function guardar(e) {
        e?.preventDefault(); if (ocupado) return;
        const d = datosFormulario(); if (!validar(d)) return;
        ocupado = true; btnAgregar.disabled = true;
        try {
            await peticion(API, { method: 'POST', body: JSON.stringify(d) });
            await cargarReportes(); limpiarFormulario();
            modal('ok', 'Reporte registrado', 'El reporte se guardó correctamente.', [{ texto: 'Aceptar', principal: true, accion: cerrarModal }]);
        } catch (ex) { error(ex.message); } finally { ocupado = false; btnAgregar.disabled = false; }
    }

    async function modificar() {
        if (ocupado) return; if (!seleccionado) { error('Selecciona un reporte de la tabla.'); return; }
        const d = datosFormulario(); if (!validar(d)) return;
        ocupado = true; btnModificar.disabled = true;
        try {
            await peticion(`${API}/${seleccionado}`, { method: 'PUT', body: JSON.stringify(d) });
            await cargarReportes(); limpiarFormulario();
            modal('ok', 'Reporte actualizado', 'Los cambios se guardaron correctamente.', [{ texto: 'Aceptar', principal: true, accion: cerrarModal }]);
        } catch (ex) { error(ex.message); } finally { ocupado = false; btnModificar.disabled = false; }
    }

    async function eliminar() {
        if (ocupado || !seleccionado) return;
        const id = seleccionado; ocupado = true;
        try {
            await peticion(`${API}/${id}`, { method: 'DELETE' });
            await cargarReportes(); limpiarFormulario();
            modal('ok', 'Reporte eliminado', 'El reporte se eliminó correctamente.', [{ texto: 'Aceptar', principal: true, accion: cerrarModal }]);
        } catch (ex) { error(ex.message); } finally { ocupado = false; }
    }

    // GENERAR DOCUMENTO PDF REAL (Blob + descarga directa)
    function construirPDFBlob(lista) {
        if (!window.jspdf || !window.jspdf.jsPDF) return null;
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: 'landscape' });

        doc.setFontSize(16);
        doc.setTextColor(60, 9, 108);
        doc.text('Adopta Amor - Reporte de Rescates en Calle', 14, 16);

        doc.setFontSize(10);
        doc.setTextColor(90, 90, 90);
        doc.text(`Generado: ${hoyISO()} | Total de reportes: ${lista.length}`, 14, 23);

        const filas = lista.map((r, idx) => [
            idx + 1,
            calcularUrgencia(r.descripcion, r.direccion, r.cantidadGatos).nivel,
            r.direccion || '',
            r.descripcion || 'Sin descripción',
            r.rescatista || 'Sin asignar',
            r.cantidadGatos ?? 0,
            r.fechaReporte || '',
            r.estado || ''
        ]);

        if (typeof doc.autoTable === 'function') {
            doc.autoTable({
                startY: 28,
                head: [['#', 'Urgencia', 'Dirección', 'Descripción', 'Rescatista', 'Gatos', 'Fecha', 'Estado']],
                body: filas,
                headStyles: { fillColor: [60, 9, 108] },
                styles: { fontSize: 8 }
            });
        }

        return doc.output('blob');
    }

    function descargarBlob(blob, nombreArchivo) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nombreArchivo;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function descargarPDF() {
        const lista = listaFiltrada();
        if (!lista.length) { error('No hay reportes para descargar en PDF.'); return; }

        const blob = construirPDFBlob(lista);
        if (blob) {
            descargarBlob(blob, 'reportes_rescate_adopta_amor.pdf');
        } else {
            window.print();
        }
    }

    // DESCARGAR EXCEL (.XLS / HTML TABULAR COMPATIBLE CON EXCEL)
    function descargarExcel() {
        const lista = listaFiltrada();
        if (!lista.length) { error('No hay reportes para descargar en Excel.'); return; }

        const filas = lista.map((r, idx) => `
            <tr>
                <td>${idx + 1}</td>
                <td>${escaparHTML(calcularUrgencia(r.descripcion, r.direccion, r.cantidadGatos).nivel)}</td>
                <td>${escaparHTML(r.direccion || '')}</td>
                <td>${escaparHTML(r.descripcion || 'Sin descripción')}</td>
                <td>${escaparHTML(r.reportante || '')}</td>
                <td>${escaparHTML(r.rescatista || 'Sin asignar')}</td>
                <td>${r.cantidadGatos ?? 0}</td>
                <td>${escaparHTML(r.fechaReporte || '')}</td>
                <td>${escaparHTML(r.estado || '')}</td>
                <td>${escaparHTML(r.fechaAtencion || '')}</td>
            </tr>
        `).join('');

        const tablaExcel = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
            <head><meta charset="UTF-8"></head>
            <body>
                <table border="1">
                    <thead>
                        <tr style="background:#3c096c;color:#ffffff;font-weight:bold;">
                            <th>#</th><th>Urgencia</th><th>Dirección</th><th>Descripción</th>
                            <th>Reportante</th><th>Rescatista</th><th>Gatos</th>
                            <th>Fecha Reporte</th><th>Estado</th><th>Fecha Atención</th>
                        </tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </body>
            </html>`;

        const blob = new Blob(['\uFEFF' + tablaExcel], { type: 'application/vnd.ms-excel;charset=utf-8;' });
        descargarBlob(blob, 'reportes_rescate_adopta_amor.xls');
    }

    // ENVIAR DOCUMENTO POR WHATSAPP
    async function enviarDocumentoWhatsApp() {
        const lista = listaFiltrada();
        if (!lista.length) { error('No hay reportes para enviar por WhatsApp.'); return; }

        const nombreDoc = 'reportes_rescate_adopta_amor.pdf';
        const pdfBlob = construirPDFBlob(lista);
        const resumen = lista.slice(0, 10).map((r, idx) =>
            `#${idx + 1} [${calcularUrgencia(r.descripcion, r.direccion, r.cantidadGatos).nivel}] ${r.direccion} (${r.cantidadGatos} gato/s) - ${r.estado}`
        ).join('\n');

        const textoMensaje = `*Reporte de Rescates - Adopta Amor*\nTotal: ${lista.length} reporte(s)\n\n${resumen}`;

        if (pdfBlob && navigator.canShare) {
            const archivo = new File([pdfBlob], nombreDoc, { type: 'application/pdf' });
            if (navigator.canShare({ files: [archivo] })) {
                try {
                    await navigator.share({
                        title: 'Reportes de Rescate - Adopta Amor',
                        text: textoMensaje,
                        files: [archivo]
                    });
                    return;
                } catch {
                    // Si cancela o falla el share nativo, continúa con descarga + WhatsApp Web
                }
            }
        }

        if (pdfBlob) {
            descargarBlob(pdfBlob, nombreDoc);
        }

        const mensajeCompleto = `${textoMensaje}\n\n📎 *Documento descargado (${nombreDoc}) listo para adjuntar.*`;
        window.open(`https://wa.me/?text=${encodeURIComponent(mensajeCompleto)}`, '_blank', 'noopener,noreferrer');
    }

    form.addEventListener('submit', guardar);
    btnModificar.addEventListener('click', modificar);
    btnEliminar.addEventListener('click', () => {
        if (!seleccionado) { error('Selecciona un reporte de la tabla.'); return; }
        const nro = nroCorrelativo(seleccionado);
        modal('warn', '¿Eliminar reporte?', `Se eliminará el reporte #${nro}.`, [
            { texto: 'Cancelar', accion: cerrarModal },
            { texto: 'Sí, eliminar', principal: true, peligro: true, accion: () => { cerrarModal(); eliminar(); } }
        ]);
    });
    btnLimpiar.addEventListener('click', limpiarFormulario);

    $('btnExportPDF')?.addEventListener('click', descargarPDF);
    $('btnExportExcel')?.addEventListener('click', descargarExcel);
    $('btnExportWhatsApp')?.addEventListener('click', enviarDocumentoWhatsApp);

    function manejarClickVistaItem(e) {
        const el = e.target.closest('[data-id]');
        if (el) seleccionar(el.getAttribute('data-id'));
    }

    if ($('vistaTarjetas')) $('vistaTarjetas').addEventListener('click', manejarClickVistaItem);
    if ($('vistaTimeline')) $('vistaTimeline').addEventListener('click', manejarClickVistaItem);

    document.querySelectorAll('[data-vista]').forEach(btn => {
        btn.addEventListener('click', () => {
            vistaActual = btn.dataset.vista || 'tabla';
            document.querySelectorAll('.btn-vista').forEach(b => b.classList.toggle('activo', b === btn));
            if ($('vistaTabla')) $('vistaTabla').classList.toggle('oculto', vistaActual !== 'tabla');
            if ($('vistaTarjetas')) $('vistaTarjetas').classList.toggle('oculto', vistaActual !== 'tarjetas');
            if ($('vistaTimeline')) $('vistaTimeline').classList.toggle('oculto', vistaActual !== 'timeline');
        });
    });

    ['txtDireccion', 'txtDescripcion', 'txtCantidad'].forEach(id => {
        $(id)?.addEventListener('input', actualizarTriajeFormulario);
    });

    ['selUsuario', 'txtDireccion', 'txtCantidad', 'txtFecha', 'selEstado', 'txtAtencion'].forEach(id => {
        const mapa = { selUsuario: 'grpUsuario', txtDireccion: 'grpDireccion', txtCantidad: 'grpCantidad', txtFecha: 'grpFecha', selEstado: 'grpEstado', txtAtencion: 'grpAtencion' };
        $(id)?.addEventListener('change', () => marcar(mapa[id], false));
        $(id)?.addEventListener('input', () => marcar(mapa[id], false));
    });

    $('txtBuscar').addEventListener('input', () => {
        $('btnBorrarBusqueda').classList.toggle('visible', !!$('txtBuscar').value);
        actualizarTabla();
    });
    $('btnBorrarBusqueda').addEventListener('click', () => {
        $('txtBuscar').value = '';
        $('btnBorrarBusqueda').classList.remove('visible');
        actualizarTabla();
    });

    document.querySelectorAll('[data-filtro]').forEach(b => b.addEventListener('click', () => {
        filtro = b.dataset.filtro;
        document.querySelectorAll('[data-filtro]').forEach(x => x.classList.remove('activo'));
        document.querySelectorAll(`[data-filtro="${filtro}"]`).forEach(x => x.classList.add('activo'));
        actualizarTabla();
    }));

    $('navToggle')?.addEventListener('click', () => $('navMenu')?.classList.toggle('abierto'));
    document.querySelectorAll('.dropbtn').forEach(btn => {
        btn.addEventListener('click', e => {
            e.preventDefault();
            const parent = btn.closest('.dropdown');
            document.querySelectorAll('.dropdown.abierto').forEach(otro => {
                if (otro !== parent) otro.classList.remove('abierto');
            });
            if (parent) parent.classList.toggle('abierto');
        });
    });
    document.addEventListener('click', e => {
        if (!e.target.closest('.navbar')) {
            document.querySelectorAll('.dropdown.abierto').forEach(d => d.classList.remove('abierto'));
            if ($('navMenu')) $('navMenu').classList.remove('abierto');
        }
    });

    (async () => {
        try {
            await cargarCatalogos();
            await cargarReportes();
            limpiarFormulario();
        } catch (ex) {
            tbody.innerHTML = `<tr><td colspan="8" class="vacio">No se pudieron cargar los datos.</td></tr>`;
            error(ex.message);
        }
    })();
}