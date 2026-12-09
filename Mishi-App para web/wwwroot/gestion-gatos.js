// @ts-nocheck
document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    var API = '/api/gatos';
    var FECHA_MIN = '2000-01-01';
    var $ = function (id) { return document.getElementById(id); };

    var lista = [];
    var seleccionado = null;
    var nroSeleccionado = null;
    var filtro = 'todos';
    var vistaActual = 'tabla';
    var ocupado = false;

    function esc(t) {
        var d = document.createElement('div');
        d.textContent = t == null ? '' : t;
        return d.innerHTML.replace(/"/g, '&quot;');
    }
    function norm(t) {
        return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    }
    function tomar(o, claves) {
        if (!o || typeof o !== 'object') return '';
        for (var i = 0; i < claves.length; i++) {
            var v = o[claves[i]];
            if (v !== undefined && v !== null) return v;
        }
        return '';
    }
    function tomarTextoNoVacio(o, claves) {
        if (!o || typeof o !== 'object') return '';
        for (var i = 0; i < claves.length; i++) {
            var v = o[claves[i]];
            if (v !== undefined && v !== null && String(v).trim() !== '') {
                return String(v).trim();
            }
        }
        return '';
    }
    function extraerNum(val) {
        if (val === undefined || val === null || val === '') return null;
        if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? Math.trunc(val) : null;
        if (typeof val === 'object') {
            return extraerNum(val.idReporte ?? val.IdReporte ?? val.id_reporte ?? val.id ?? val.Id ?? null);
        }
        var m = String(val).match(/\d+/);
        if (!m) return null;
        var n = parseInt(m[0], 10);
        return n > 0 ? n : null;
    }
    function hoy() {
        var d = new Date();
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    function sinHora(v) {
        return v ? String(v).substring(0, 10) : '';
    }
    function bonita(iso) {
        var p = String(iso || '').split('-');
        return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
    }

    function calcularEdad(isoFecha, edadApi) {
        if (typeof edadApi === 'number' && !isNaN(edadApi) && edadApi >= 0) return edadApi;
        if (!isoFecha || !/^\d{4}-\d{2}-\d{2}$/.test(isoFecha)) return null;
        var p = isoFecha.split('-').map(Number);
        var hoyDt = new Date();
        var edad = hoyDt.getFullYear() - p[0];
        var mesDif = (hoyDt.getMonth() + 1) - p[1];
        if (mesDif < 0 || (mesDif === 0 && hoyDt.getDate() < p[2])) edad--;
        return edad >= 0 ? edad : 0;
    }

    function validarFechaEstricto(valor) {
        var str = String(valor || '').trim();
        if (!str) return { valida: true, fechaISO: null };
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
        if (!m) return { valida: false, motivo: 'formato' };

        var anio = Number(m[1]);
        var mes = Number(m[2]);
        var dia = Number(m[3]);
        var fechaObj = new Date(Date.UTC(anio, mes - 1, dia));

        if (
            fechaObj.getUTCFullYear() !== anio ||
            fechaObj.getUTCMonth() !== mes - 1 ||
            fechaObj.getUTCDate() !== dia
        ) {
            return { valida: false, motivo: 'invalida' };
        }

        if (str < FECHA_MIN) return { valida: false, motivo: 'antigua' };
        if (str > hoy()) return { valida: false, motivo: 'futura' };

        return { valida: true, fechaISO: str };
    }

    function normalizarSexoCodigo(s) {
        var t = String(s || '').trim().toUpperCase();
        if (t === 'H' || t === 'HEMBRA' || t === 'F' || t === 'FEMENINO') return 'H';
        if (t === 'M' || t === 'MACHO' || t === 'MASCULINO') return 'M';
        return '';
    }

    function formatearSexo(s) {
        var cod = normalizarSexoCodigo(s);
        if (cod === 'H') return 'Hembra';
        if (cod === 'M') return 'Macho';
        return 'No especificado';
    }

    function claseEstado(estado) {
        var n = norm(estado);
        if (n.indexOf('disponible') !== -1) return 'etq estado-ok';
        if (n.indexOf('proceso') !== -1) return 'etq estado-proceso';
        if (n.indexOf('adoptado') !== -1) return 'etq estado-adoptado';
        if (n.indexOf('tratamiento') !== -1) return 'etq estado-tratamiento';
        return 'etq';
    }

    function ordenar(arr) {
        return arr.sort(function (a, b) {
            return Number(a.id || 0) - Number(b.id || 0);
        });
    }

    function nroCorrelativo(idReal) {
        for (var i = 0; i < lista.length; i++) {
            if (String(lista[i].id) === String(idReal)) return i + 1;
        }
        return idReal;
    }

    async function llamar(metodo, url, cuerpo) {
        var op = { method: metodo, headers: {} };
        if (cuerpo !== undefined) {
            op.headers['Content-Type'] = 'application/json';
            op.body = JSON.stringify(cuerpo);
        }
        var r = await fetch(url, op);
        var txt = await r.text();
        var datos = null;
        try { datos = txt ? JSON.parse(txt) : null; } catch (e) { }
        return { ok: r.ok, status: r.status, datos: datos, texto: txt };
    }

    function mensajeError(r) {
        var d = r.datos;
        if (d) {
            if (typeof d === 'string') return d;
            if (d.mensaje) return d.mensaje + ' (error ' + r.status + ')';
            if (d.message) return d.message;
            if (d.detail) return d.detail;
            if (d.errors) {
                var m = [];
                Object.keys(d.errors).forEach(function (k) { m.push([].concat(d.errors[k]).join(' ')); });
                if (m.length) return m.join(' ');
            }
            if (d.title) return d.title + ' (error ' + r.status + ')';
        }
        if (r.status === 404) return 'No se encontró la ruta ' + API + ' (error 404).';
        if (r.status === 405) return 'El servidor no permite esta operación (error 405).';
        if (r.texto && r.texto.length < 300 && r.texto.charAt(0) !== '<') return r.texto;
        return 'El servidor respondió con el error ' + r.status + '.';
    }

    var ICONOS = { ok: 'fa-circle-check', error: 'fa-circle-xmark', warn: 'fa-triangle-exclamation' };
    function cerrarModal() { $('modalOverlay').classList.remove('abierto'); }
    function modal(tipo, titulo, mensaje, botones) {
        $('modalCaja').className = 'modal ' + tipo;
        $('modalIcono').className = 'fa-solid ' + ICONOS[tipo];
        $('modalTitulo').textContent = titulo;
        $('modalMensaje').textContent = mensaje;
        var cont = $('modalBotones');
        cont.innerHTML = '';
        (botones || [{ texto: 'Aceptar', clase: 'principal', accion: cerrarModal }]).forEach(function (b) {
            var el = document.createElement('button');
            el.type = 'button';
            el.textContent = b.texto;
            if (b.clase) el.className = b.clase;
            el.addEventListener('click', b.accion);
            cont.appendChild(el);
        });
        $('modalOverlay').classList.add('abierto');
        var p = cont.querySelector('.principal') || cont.querySelector('.peligro') || cont.querySelector('button');
        if (p) p.focus();
    }
    function advertir(titulo, mensaje, textoSi, claseSi, accion) {
        modal('warn', titulo, mensaje, [
            { texto: 'Cancelar', accion: cerrarModal },
            { texto: textoSi, clase: claseSi, accion: function () { cerrarModal(); accion(); } }
        ]);
    }
    function sinConexion() {
        modal('error', 'Sin conexión', 'No se pudo conectar con el servidor. Verifica que la API esté en ejecución.');
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && $('modalOverlay').classList.contains('abierto')) cerrarModal();
    });
    $('modalOverlay').addEventListener('click', function (e) {
        if (e.target === $('modalOverlay')) cerrarModal();
    });

    if ($('navToggle')) {
        $('navToggle').addEventListener('click', function () { $('navMenu').classList.toggle('abierto'); });
    }
    document.querySelectorAll('.dropbtn').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            var parent = btn.closest('.dropdown');
            document.querySelectorAll('.dropdown.abierto').forEach(function (otro) {
                if (otro !== parent) otro.classList.remove('abierto');
            });
            if (parent) parent.classList.toggle('abierto');
        });
    });
    document.addEventListener('click', function (e) {
        if (!e.target.closest('.navbar')) {
            document.querySelectorAll('.dropdown.abierto').forEach(function (d) { d.classList.remove('abierto'); });
            if ($('navMenu')) $('navMenu').classList.remove('abierto');
        }
    });

    async function cargarRazas() {
        var dl = $('listaRazas');
        if (!dl) return;
        try {
            var r = await llamar('GET', API + '/razas');
            if (r.ok && Array.isArray(r.datos)) {
                dl.innerHTML = r.datos.map(function (item) {
                    var nom = String(tomar(item, ['nombre', 'Nombre']) || '').trim();
                    return nom ? '<option value="' + esc(nom) + '"></option>' : '';
                }).join('');
            }
        } catch (e) { }
    }

    var GRUPOS = ['grpNombre', 'grpEstado', 'grpRaza', 'grpSexo', 'grpFechaNac', 'grpReporte'];
    function marcar(g, invalido) {
        var c = $(g);
        if (!c) return;
        c.classList.remove('invalido');
        if (invalido) {
            void c.offsetWidth;
            c.classList.add('invalido');
        }
    }
    $('txtNombre').addEventListener('input', function () { marcar('grpNombre', false); });
    $('txtFechaNac').addEventListener('input', function () { marcar('grpFechaNac', false); });

    function actualizarModo() {
        var ed = seleccionado !== null;
        var nroActual = ed ? (nroSeleccionado || nroCorrelativo(seleccionado)) : null;
        $('badgeModo').className = 'modo' + (ed ? ' editando' : '');
        $('txtModo').textContent = ed ? 'Editando gato #' + nroActual : 'Nuevo registro';
        $('btnAgregar').disabled = ed;
        $('btnModificar').disabled = !ed;
        $('btnEliminar').disabled = !ed;
    }

    function cargando(si) {
        ocupado = si;
        $('btnAgregar').classList.toggle('cargando', si);
        if (si) {
            $('btnAgregar').disabled = true;
            $('btnModificar').disabled = true;
            $('btnEliminar').disabled = true;
        } else {
            actualizarModo();
        }
    }

    function reiniciar() {
        seleccionado = null;
        nroSeleccionado = null;
        $('txtId').value = '';
        $('txtNombre').value = '';
        $('selEstado').value = 'Disponible';
        $('txtRaza').value = '';
        $('selSexo').value = '';
        $('txtFechaNac').max = hoy();
        $('txtFechaNac').value = '';
        $('txtIdReporte').value = '';
        GRUPOS.forEach(function (g) { marcar(g, false); });
        actualizarModo();
        dibujar();
    }

    function seleccionar(id, nroVisible) {
        var r = lista.filter(function (x) { return String(x.id) === String(id); })[0];
        if (!r) return;
        seleccionado = r.id;
        nroSeleccionado = nroVisible != null ? nroVisible : nroCorrelativo(r.id);
        $('txtId').value = '#' + nroSeleccionado;
        $('txtNombre').value = r.nombre || '';
        $('selEstado').value = r.estado || 'Disponible';
        $('txtRaza').value = (r.raza && r.raza !== 'No especificada') ? r.raza : '';
        $('selSexo').value = normalizarSexoCodigo(r.sexo);
        $('txtFechaNac').max = hoy();
        $('txtFechaNac').value = r.fechaNacimiento || '';
        $('txtIdReporte').value = r.idReporte != null ? String(r.idReporte) : '';
        GRUPOS.forEach(function (g) { marcar(g, false); });
        actualizarModo();
        dibujar();
        if (window.innerWidth <= 1050 && $('formGato')) {
            $('formGato').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    function leer() {
        var nombre = $('txtNombre').value.trim();
        var estado = $('selEstado').value || 'Disponible';
        var raza = $('txtRaza').value.trim();
        var sexo = $('selSexo').value;
        var fechaRaw = $('txtFechaNac').value;
        var repRaw = $('txtIdReporte').value.trim();

        var malNombre = !nombre;
        var resFecha = validarFechaEstricto(fechaRaw);
        var malFecha = !resFecha.valida;

        if (resFecha.motivo === 'formato') {
            $('errFechaNac').textContent = 'Selecciona una fecha de nacimiento válida.';
        } else if (resFecha.motivo === 'invalida') {
            $('errFechaNac').textContent = 'La fecha ingresada no existe en el calendario.';
        } else if (resFecha.motivo === 'antigua') {
            $('errFechaNac').textContent = 'La fecha no puede ser anterior al 01/01/2000.';
        } else if (resFecha.motivo === 'futura') {
            $('errFechaNac').textContent = 'La fecha de nacimiento no puede ser futura.';
        }

        marcar('grpNombre', malNombre);
        marcar('grpFechaNac', malFecha);
        if (malNombre || malFecha) return null;

        var idReporte = extraerNum(repRaw);

        return {
            nombre: nombre,
            estado: estado,
            raza: raza || null,
            sexo: sexo || null,
            fechaNacimiento: resFecha.fechaISO,
            idReporte: idReporte
        };
    }

    function describir(d) {
        var partes = ['el gato ' + d.nombre, 'estado ' + d.estado];
        if (d.raza) partes.push('raza ' + d.raza);
        if (d.sexo) partes.push('sexo ' + formatearSexo(d.sexo));
        if (d.idReporte) partes.push('reporte #' + d.idReporte);
        return partes.join(', ');
    }

    function coincide(f, r) {
        if (f === 'disponible') return norm(r.estado).indexOf('disponible') !== -1;
        if (f === 'adoptado') return norm(r.estado).indexOf('adoptado') !== -1;
        return true;
    }

    function textoReporte(r) {
        if (r.idReporte != null) return 'Reporte #' + r.idReporte;
        return 'Registro directo';
    }

    function textoDireccion(r) {
        if (r.direccionReporte) return r.direccionReporte;
        if (r.idReporte != null) return 'Dirección no registrada';
        return 'Ingreso directo al refugio';
    }

    function pajar(r, nroVisual) {
        var edadTxt = r.edad != null ? r.edad + ' anos ' + r.edad + ' años' : '';
        return norm([
            '#' + nroVisual, '#' + r.id, r.nombre, r.estado,
            r.raza, formatearSexo(r.sexo), edadTxt, bonita(r.fechaNacimiento),
            r.idReporte != null ? 'reporte #' + r.idReporte + ' reporte ' + r.idReporte : 'registro directo ingreso directo refugio',
            r.direccionReporte
        ].join(' '));
    }

    function contar(f) {
        return lista.filter(function (r) { return coincide(f, r); }).length;
    }

    function obtenerFiltrados() {
        var buscado = $('txtBuscar').value;
        var palabras = norm(buscado).split(/\s+/).filter(Boolean);
        return lista.filter(function (r, idx) {
            if (!coincide(filtro, r)) return false;
            var p = pajar(r, idx + 1);
            return palabras.every(function (w) { return p.indexOf(w) !== -1; });
        });
    }

    function resumenSexoEdad(r) {
        var sexoTxt = formatearSexo(r.sexo);
        var edadTxt = r.edad != null ? (r.edad === 1 ? '1 año' : r.edad + ' años') : 'Edad sin dato';
        return sexoTxt + ' · ' + edadTxt;
    }

    function dibujar() {
        var tbody = $('tbodyGatos');
        var cards = $('vistaTarjetas');
        var timeline = $('vistaTimeline');
        var buscado = $('txtBuscar').value;
        var palabras = norm(buscado).split(/\s+/).filter(Boolean);
        $('btnBorrarBusqueda').classList.toggle('visible', buscado.length > 0);
        $('statTotal').textContent = lista.length;
        $('statDisponible').textContent = contar('disponible');
        $('statAdoptado').textContent = contar('adoptado');

        var f = obtenerFiltrados();
        if ($('lblCantMostrada')) $('lblCantMostrada').textContent = f.length;

        if (!f.length) {
            var titulo, detalle;
            if (!lista.length) {
                titulo = 'Aún no hay gatos registrados';
                detalle = 'Registra el primer gatito con el formulario.';
            } else if (palabras.length) {
                titulo = 'Sin resultados para "' + buscado.trim() + '"';
                detalle = 'Prueba con otro nombre, estado, raza, sexo, reporte o dirección.';
            } else if (filtro === 'disponible') {
                titulo = 'No hay gatos disponibles';
                detalle = 'No se encontraron gatitos en estado Disponible.';
            } else {
                titulo = 'No hay gatos adoptados';
                detalle = 'No se encontraron gatitos en estado Adoptado.';
            }
            var vacioHtml = '<div class="vacio"><i class="fa-solid fa-cat"></i><h3>' + esc(titulo) + '</h3><p>' + esc(detalle) + '</p></div>';
            tbody.innerHTML = '<tr><td colspan="7">' + vacioHtml + '</td></tr>';
            if (cards) cards.innerHTML = vacioHtml;
            if (timeline) timeline.innerHTML = vacioHtml;
            return;
        }

        var hTabla = '';
        var hCards = '';
        var hTimeline = '';

        f.forEach(function (r, i) {
            var sel = seleccionado !== null && String(seleccionado) === String(r.id);
            var nroVisual = i + 1;
            var nombre = r.nombre || 'Sin nombre';
            var estado = r.estado || 'Disponible';
            var raza = r.raza || 'No especificada';
            var infoExtra = resumenSexoEdad(r);
            var repHtml = r.idReporte != null
                ? '<span class="etq-rep"><i class="fa-solid fa-map-location-dot"></i> ' + esc(textoReporte(r)) + '</span>'
                : '<span class="suave">Registro directo</span>';
            var dirHtml = '<span class="dir-txt">' + esc(textoDireccion(r)) + '</span>';

            hTabla += '<tr class="fila' + (sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '" data-nro="' + nroVisual + '" style="animation-delay:' + Math.min(i, 12) * 30 + 'ms">' +
                '<td class="id-num">#' + nroVisual + '</td>' +
                '<td><div class="celda-usuario"><span class="av">' + esc(nombre.charAt(0).toUpperCase()) + '</span><div><b>' + esc(nombre) + '</b><div class="sub-dato">' + esc(raza) + '</div></div></div></td>' +
                '<td><span class="' + claseEstado(estado) + '"><i class="fa-solid fa-paw"></i> ' + esc(estado) + '</span></td>' +
                '<td class="suave">' + esc(raza) + '</td>' +
                '<td class="suave">' + esc(infoExtra) + '</td>' +
                '<td>' + repHtml + '</td>' +
                '<td>' + dirHtml + '</td></tr>';

            hCards += '<article class="card-adop' + (sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '" data-nro="' + nroVisual + '">' +
                '<div class="card-adop-top"><strong>#' + nroVisual + ' · ' + esc(nombre) + '</strong><span class="' + claseEstado(estado) + '">' + esc(estado) + '</span></div>' +
                '<div class="card-adop-desc"><strong>Raza:</strong> ' + esc(raza) + '<br><strong>Detalle:</strong> ' + esc(infoExtra) + '<br><strong>Reporte:</strong> ' + esc(textoReporte(r)) + '<br><strong>Dirección:</strong> ' + esc(textoDireccion(r)) + '</div>' +
                '<div class="card-adop-foot"><span>' + esc(r.fechaNacimiento ? 'Nac.: ' + bonita(r.fechaNacimiento) : 'Sin fecha nac.') + '</span><span>Gato #' + nroVisual + '</span></div>' +
                '</article>';

            hTimeline += '<article class="tl-item' + (sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '" data-nro="' + nroVisual + '">' +
                '<div class="tl-head"><span class="etq">#' + nroVisual + ' · ' + esc(nombre) + ' (' + esc(estado) + ')</span><span class="tl-fecha">' + esc(textoReporte(r)) + '</span></div>' +
                '<div class="card-adop-desc">' + esc(raza) + ' · ' + esc(infoExtra) + '<br><strong>Dirección:</strong> ' + esc(textoDireccion(r)) + '</div>' +
                '</article>';
        });

        tbody.innerHTML = hTabla;
        if (cards) cards.innerHTML = hCards;
        if (timeline) timeline.innerHTML = hTimeline;
    }

    function manejarClickItem(e) {
        var el = e.target.closest('[data-id]');
        if (el) seleccionar(el.getAttribute('data-id'), Number(el.getAttribute('data-nro')));
    }

    $('tbodyGatos').addEventListener('click', manejarClickItem);
    if ($('vistaTarjetas')) $('vistaTarjetas').addEventListener('click', manejarClickItem);
    if ($('vistaTimeline')) $('vistaTimeline').addEventListener('click', manejarClickItem);

    document.querySelectorAll('[data-vista]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            vistaActual = btn.getAttribute('data-vista') || 'tabla';
            document.querySelectorAll('.btn-vista').forEach(function (b) { b.classList.toggle('activo', b === btn); });
            if ($('vistaTabla')) $('vistaTabla').classList.toggle('oculto', vistaActual !== 'tabla');
            if ($('vistaTarjetas')) $('vistaTarjetas').classList.toggle('oculto', vistaActual !== 'tarjetas');
            if ($('vistaTimeline')) $('vistaTimeline').classList.toggle('oculto', vistaActual !== 'timeline');
        });
    });

    $('txtBuscar').addEventListener('input', dibujar);
    $('btnBorrarBusqueda').addEventListener('click', function () {
        $('txtBuscar').value = '';
        dibujar();
        $('txtBuscar').focus();
    });

    var controles = document.querySelectorAll('[data-filtro]');
    controles.forEach(function (c) {
        c.addEventListener('click', function () {
            filtro = c.getAttribute('data-filtro');
            controles.forEach(function (x) { x.classList.toggle('activo', x.getAttribute('data-filtro') === filtro); });
            dibujar();
        });
    });

    function normalizar(x) {
        var fechaNac = sinHora(tomar(x, ['fechaNacimiento', 'FechaNacimiento', 'Fecha_Nacimiento']));
        var edadRaw = tomar(x, ['edad', 'Edad']);
        var edadNum = edadRaw !== '' && !isNaN(Number(edadRaw)) ? Number(edadRaw) : null;
        var idRep = extraerNum(tomar(x, ['idReporte', 'IdReporte', 'id_reporte', 'reporteId', 'ReporteId', 'id_reporte_callejero', 'IdReporteCallejero']));
        var dirRep = tomarTextoNoVacio(x, [
            'direccionReporte', 'DireccionReporte', 'direccion_reporte', 'Direccion_Reporte',
            'direccion', 'Direccion', 'ubicacionReporte', 'UbicacionReporte',
            'ubicacion', 'Ubicacion', 'lugarReporte', 'LugarReporte', 'lugar', 'Lugar'
        ]);
        if (!dirRep && x && typeof x === 'object') {
            var subRep = x.reporte || x.Reporte || x.reporteCallejero || x.ReporteCallejero || null;
            if (subRep && typeof subRep === 'object') {
                dirRep = tomarTextoNoVacio(subRep, ['direccion', 'Direccion', 'ubicacion', 'Ubicacion', 'lugar', 'Lugar']);
            }
        }
        return {
            id: tomar(x, ['id', 'Id', 'id_gato']),
            nombre: String(tomar(x, ['nombre', 'Nombre']) || '').trim(),
            estado: String(tomar(x, ['estado', 'Estado']) || 'Disponible').trim(),
            raza: String(tomar(x, ['raza', 'Raza', 'nombreRaza', 'NombreRaza']) || 'No especificada').trim(),
            idRaza: tomar(x, ['idRaza', 'IdRaza', 'id_raza']),
            idReporte: idRep,
            direccionReporte: dirRep,
            fechaNacimiento: fechaNac,
            edad: calcularEdad(fechaNac, edadNum),
            sexo: String(tomar(x, ['sexo', 'Sexo']) || '').trim()
        };
    }

    async function cargar() {
        $('tbodyGatos').innerHTML = '<tr class="esq"><td><div style="width:28px"></div></td><td><div style="width:75%"></div></td><td><div style="width:65%"></div></td><td><div style="width:70%"></div></td><td><div style="width:80%"></div></td><td><div style="width:75%"></div></td><td><div style="width:85%"></div></td></tr>';
        try {
            var r = await llamar('GET', API);
            if (r.ok && Array.isArray(r.datos)) {
                lista = ordenar(r.datos.map(normalizar));
                if (seleccionado !== null && !lista.some(function (x) { return String(x.id) === String(seleccionado); })) {
                    seleccionado = null;
                    nroSeleccionado = null;
                    actualizarModo();
                }
                dibujar();
                return;
            }
            lista = [];
            $('statTotal').textContent = '0';
            $('statDisponible').textContent = '0';
            $('statAdoptado').textContent = '0';
            if ($('lblCantMostrada')) $('lblCantMostrada').textContent = '0';
            errorTabla(mensajeError(r));
        } catch (e) {
            lista = [];
            $('statTotal').textContent = '0';
            $('statDisponible').textContent = '0';
            $('statAdoptado').textContent = '0';
            if ($('lblCantMostrada')) $('lblCantMostrada').textContent = '0';
            errorTabla('No hay conexión con el servidor. Verifica que la API esté en ejecución.');
        }
    }

    function errorTabla(msg) {
        $('tbodyGatos').innerHTML = '<tr><td colspan="7"><div class="vacio"><i class="fa-solid fa-plug-circle-xmark"></i><h3>No se pudo cargar la lista</h3><p>' + esc(msg) +
            '</p><button type="button" class="chip" id="btnReintentar"><i class="fa-solid fa-rotate-right"></i> Reintentar</button></div></td></tr>';
        if ($('btnReintentar')) $('btnReintentar').addEventListener('click', cargar);
    }

    function agregar() {
        if (ocupado) return;
        var d = leer();
        if (!d) return;
        advertir('¿Agregar gato?', 'Vas a registrar ' + describir(d) + '.',
            'Sí, agregar', 'principal', function () { ejecutarAgregar(d); });
    }

    async function ejecutarAgregar(d) {
        cargando(true);
        try {
            var r = await llamar('POST', API, d);
            if (r.ok) {
                reiniciar();
                modal('ok', '¡Gato registrado!', 'El gatito ' + d.nombre + ' se registró con éxito.');
                await cargarRazas();
                await cargar();
            } else {
                modal('error', 'No se pudo registrar', mensajeError(r));
            }
        } catch (e) { sinConexion(); }
        cargando(false);
    }

    function modificar() {
        if (ocupado) return;
        if (seleccionado === null) { modal('warn', 'Selecciona un gato', 'Elige un gato de la tabla para modificarlo.'); return; }
        var d = leer();
        if (!d) return;
        var id = seleccionado;
        var nro = nroSeleccionado || nroCorrelativo(id);
        advertir('¿Modificar gato?', 'Vas a modificar el gato #' + nro + ': quedará como ' + describir(d) + '.',
            'Sí, modificar', 'principal', function () { ejecutarModificar(id, d); });
    }

    async function ejecutarModificar(id, d) {
        cargando(true);
        try {
            var r = await llamar('PUT', API + '/' + id, d);
            if (r.ok) {
                reiniciar();
                modal('ok', '¡Actualizado!', 'El gatito ' + d.nombre + ' se modificó con éxito.');
                await cargarRazas();
                await cargar();
            } else {
                modal('error', 'No se pudo actualizar', mensajeError(r));
            }
        } catch (e) { sinConexion(); }
        cargando(false);
    }

    function eliminar() {
        if (ocupado) return;
        if (seleccionado === null) { modal('warn', 'Selecciona un gato', 'Elige un gato de la tabla para eliminarlo.'); return; }
        var id = seleccionado;
        var nro = nroSeleccionado || nroCorrelativo(id);
        var r0 = lista.filter(function (x) { return String(x.id) === String(id); })[0] || {};
        advertir('¿Eliminar gato?',
            'Vas a eliminar el gato #' + nro + ' (' + (r0.nombre || '') + '). Esta acción no se puede deshacer.',
            'Sí, eliminar', 'peligro', function () { ejecutarEliminar(id, r0); });
    }

    async function ejecutarEliminar(id, r0) {
        cargando(true);
        try {
            var r = await llamar('DELETE', API + '/' + id);
            if (r.ok) {
                reiniciar();
                modal('ok', '¡Eliminado!', 'El gatito ' + (r0.nombre || '') + ' se eliminó con éxito.');
                await cargar();
            } else {
                modal('error', 'No se pudo eliminar', mensajeError(r));
            }
        } catch (e) { sinConexion(); }
        cargando(false);
    }

    function construirPDFBlob(datos) {
        if (!window.jspdf || !window.jspdf.jsPDF) return null;
        var jsPDF = window.jspdf.jsPDF;
        var doc = new jsPDF({ orientation: 'landscape' });

        doc.setFontSize(16);
        doc.setTextColor(60, 9, 108);
        doc.text('Adopta Amor - Listado de Gatos', 14, 16);

        doc.setFontSize(10);
        doc.setTextColor(90, 90, 90);
        doc.text('Generado: ' + bonita(hoy()) + ' | Total: ' + datos.length, 14, 23);

        var filas = datos.map(function (r, idx) {
            return [
                idx + 1,
                r.nombre || 'Sin nombre',
                r.estado || 'Disponible',
                r.raza || 'No especificada',
                resumenSexoEdad(r),
                textoReporte(r),
                textoDireccion(r)
            ];
        });

        if (typeof doc.autoTable === 'function') {
            doc.autoTable({
                startY: 28,
                head: [['#', 'Nombre', 'Estado', 'Raza', 'Sexo / Edad', 'Reporte callejero', 'Dirección']],
                body: filas,
                headStyles: { fillColor: [60, 9, 108] },
                styles: { fontSize: 8.5 }
            });
        }

        return doc.output('blob');
    }

    function descargarBlob(blob, nombreArchivo) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = nombreArchivo;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function exportarPDF() {
        var datos = obtenerFiltrados();
        if (!datos.length) { modal('warn', 'Sin datos', 'No hay gatos para exportar en PDF.'); return; }
        var blob = construirPDFBlob(datos);
        if (blob) descargarBlob(blob, 'gatos_adopta_amor.pdf');
        else window.print();
    }

    function exportarExcel() {
        var datos = obtenerFiltrados();
        if (!datos.length) { modal('warn', 'Sin datos', 'No hay gatos para exportar en Excel.'); return; }

        var filas = datos.map(function (r, idx) {
            return '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td>' + esc(r.nombre || 'Sin nombre') + '</td>' +
                '<td>' + esc(r.estado || 'Disponible') + '</td>' +
                '<td>' + esc(r.raza || 'No especificada') + '</td>' +
                '<td>' + esc(resumenSexoEdad(r)) + '</td>' +
                '<td>' + esc(textoReporte(r)) + '</td>' +
                '<td>' + esc(textoDireccion(r)) + '</td>' +
                '</tr>';
        }).join('');

        var htmlExcel = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
            '<head><meta charset="UTF-8"></head><body><table border="1">' +
            '<thead><tr style="background:#3c096c;color:#fff;font-weight:bold;">' +
            '<th>#</th><th>Nombre</th><th>Estado</th><th>Raza</th><th>Sexo / Edad</th><th>Reporte callejero</th><th>Dirección</th>' +
            '</tr></thead><tbody>' + filas + '</tbody></table></body></html>';

        descargarBlob(new Blob(['\uFEFF' + htmlExcel], { type: 'application/vnd.ms-excel;charset=utf-8;' }), 'gatos_adopta_amor.xls');
    }

    async function compartirWhatsApp() {
        var datos = obtenerFiltrados();
        if (!datos.length) { modal('warn', 'Sin datos', 'No hay gatos para compartir por WhatsApp.'); return; }

        var nombreDoc = 'gatos_adopta_amor.pdf';
        var pdfBlob = construirPDFBlob(datos);
        var resumen = datos.slice(0, 10).map(function (r, idx) {
            return '#' + (idx + 1) + ' ' + (r.nombre || 'Sin nombre') + ' (' + (r.estado || 'Disponible') + ' · ' + textoReporte(r) + ' · ' + textoDireccion(r) + ')';
        }).join('\n');

        var textoMensaje = '*Listado de Gatos - Adopta Amor*\nTotal: ' + datos.length + '\n\n' + resumen;

        if (pdfBlob && navigator.canShare) {
            var archivo = new File([pdfBlob], nombreDoc, { type: 'application/pdf' });
            if (navigator.canShare({ files: [archivo] })) {
                try {
                    await navigator.share({
                        title: 'Listado de Gatos - Adopta Amor',
                        text: textoMensaje,
                        files: [archivo]
                    });
                    return;
                } catch (e) { }
            }
        }

        if (pdfBlob) descargarBlob(pdfBlob, nombreDoc);
        var msg = textoMensaje + '\n\n📎 *Documento descargado (' + nombreDoc + ') listo para adjuntar.*';
        window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener,noreferrer');
    }

    $('formGato').addEventListener('submit', function (e) {
        e.preventDefault();
        if (!$('btnAgregar').disabled) agregar();
    });
    $('btnModificar').addEventListener('click', modificar);
    $('btnEliminar').addEventListener('click', eliminar);
    $('btnLimpiar').addEventListener('click', function () { if (!ocupado) reiniciar(); });
    if ($('btnExportPDF')) $('btnExportPDF').addEventListener('click', exportarPDF);
    if ($('btnExportExcel')) $('btnExportExcel').addEventListener('click', exportarExcel);
    if ($('btnExportWhatsApp')) $('btnExportWhatsApp').addEventListener('click', compartirWhatsApp);

    $('txtFechaNac').max = hoy();
    actualizarModo();
    cargarRazas();
    cargar();
});
    