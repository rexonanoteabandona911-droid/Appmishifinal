// @ts-nocheck
// gestion-vacunas.js -> CRUD de Gato_Vacuna + PDF, Excel, Documento WhatsApp, acción rápida y vistas Tabla/Tarjetas/Línea de tiempo
document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    var API = '/api/GatoVacuna';
    var $ = function (id) { return document.getElementById(id); };

    var lista = [];
    var seleccionado = null;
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
    function hoy() {
        var d = new Date();
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    function sumarDiasISO(baseISO, cantDias) {
        var base = baseISO && /^\d{4}-\d{2}-\d{2}$/.test(baseISO)
            ? new Date(baseISO + 'T00:00:00')
            : new Date(hoy() + 'T00:00:00');
        base.setDate(base.getDate() + Number(cantDias || 0));
        return base.getFullYear() + '-' + ('0' + (base.getMonth() + 1)).slice(-2) + '-' + ('0' + base.getDate()).slice(-2);
    }
    function sinHora(v) {
        return v ? String(v).substring(0, 10) : '';
    }
    function bonita(iso) {
        var p = String(iso || '').split('-');
        return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
    }
    function dias(f) {
        return f ? Math.round((new Date(f + 'T00:00:00') - new Date(hoy() + 'T00:00:00')) / 86400000) : null;
    }
    function textoSelect(id) {
        var s = $(id);
        return (s && s.selectedIndex >= 0 && s.options[s.selectedIndex]) ? s.options[s.selectedIndex].text : '';
    }

    function actualizarBannerVacuna() {
        var banner = $('bannerVacuna');
        var lbl = $('txtEstadoVacuna');
        if (!banner || !lbl) return;

        var proxVal = $('txtProxima') ? $('txtProxima').value : '';
        var d = dias(proxVal);

        if (d !== null && d < 0) {
            banner.className = 'estado-vacuna-banner venc';
            lbl.textContent = 'Dosis vencida (' + Math.abs(d) + 'd)';
        } else if (d !== null && d <= 30) {
            banner.className = 'estado-vacuna-banner prox';
            lbl.textContent = d === 0 ? 'Vence hoy' : ('Próxima en ' + d + ' días');
        } else {
            banner.className = 'estado-vacuna-banner ok';
            lbl.textContent = proxVal ? 'Programada al día' : 'Al día';
        }
    }

    function ordenar(arr) {
        return arr.sort(function (a, b) {
            var fa = a.fechaAplicacion || '';
            var fb = b.fechaAplicacion || '';
            if (fa !== fb) return fa < fb ? -1 : 1;

            var pa = a.proximaDosis || '9999-12-31';
            var pb = b.proximaDosis || '9999-12-31';
            if (pa !== pb) return pa < pb ? -1 : 1;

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
        var r = await fetch(url, op), txt = await r.text(), datos = null;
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
        if (r.status === 404) return 'No se encontró la ruta ' + API + ' (error 404). Verifica que GatoVacunaController esté en el proyecto y reinicia la API.';
        if (r.status === 405) return 'El servidor no permite esta operación (error 405).';
        if (r.texto && r.texto.length < 300 && r.texto.charAt(0) !== '<') return r.texto;
        return 'El servidor respondió con el error ' + r.status + '.';
    }

    var ICONOS = { ok: 'fa-circle-check', error: 'fa-circle-xmark', warn: 'fa-triangle-exclamation', info: 'fa-circle-question' };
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
    function confirmar(tipo, titulo, mensaje, textoSi, claseSi, accion) {
        modal(tipo, titulo, mensaje, [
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

    function llenar(selectId, ayudaId, datos, vacio) {
        var h = '<option value="">' + esc(vacio) + '</option>';
        datos.forEach(function (x) {
            h += '<option value="' + esc(tomar(x, ['id', 'Id'])) + '">' + esc(tomar(x, ['nombre', 'Nombre'])) + '</option>';
        });
        var actual = $(selectId).value;
        $(selectId).innerHTML = h;
        $(selectId).value = actual;
        $(ayudaId).classList.toggle('visible', datos.length === 0);
        if (datos.length === 0) $(ayudaId).textContent = 'No hay registros en esta tabla. Agrégalos primero.';
    }

    async function cargarListas() {
        async function pedir(ruta, selectId, ayudaId, vacio) {
            try {
                var r = await llamar('GET', API + ruta);
                if (r.ok && Array.isArray(r.datos)) {
                    llenar(selectId, ayudaId, r.datos, vacio);
                    return;
                }
                $(selectId).innerHTML = '<option value="">No se pudo cargar</option>';
                $(ayudaId).textContent = mensajeError(r);
                $(ayudaId).classList.add('visible');
            } catch (e) {
                $(selectId).innerHTML = '<option value="">Sin conexión</option>';
                $(ayudaId).textContent = 'No hay conexión con el servidor.';
                $(ayudaId).classList.add('visible');
            }
        }
        await Promise.all([
            pedir('/gatos', 'selGato', 'ayudaGato', 'Selecciona el gato'),
            pedir('/vacunas', 'selVacuna', 'ayudaVacuna', 'Selecciona la vacuna')
        ]);
    }

    var GRUPOS = ['grpGato', 'grpVacuna', 'grpFecha', 'grpProxima'];
    function marcar(g, invalido) {
        var c = $(g);
        if (!c) return;
        c.classList.remove('invalido');
        if (invalido) {
            void c.offsetWidth;
            c.classList.add('invalido');
        }
    }
    if ($('selGato')) $('selGato').addEventListener('input', function () { marcar('grpGato', false); });
    if ($('selVacuna')) $('selVacuna').addEventListener('input', function () { marcar('grpVacuna', false); });
    if ($('txtFecha')) {
        $('txtFecha').addEventListener('input', function () {
            marcar('grpFecha', false);
            marcar('grpProxima', false);
        });
    }
    if ($('txtProxima')) {
        $('txtProxima').addEventListener('input', function () {
            marcar('grpProxima', false);
            actualizarBannerVacuna();
        });
    }
    if ($('btnHoyAplicacion')) {
        $('btnHoyAplicacion').addEventListener('click', function () {
            if ($('txtFecha')) {
                $('txtFecha').max = hoy();
                $('txtFecha').value = hoy();
                marcar('grpFecha', false);
                marcar('grpProxima', false);
            }
        });
    }
    document.querySelectorAll('[data-sumar-dias]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var cant = Number(btn.getAttribute('data-sumar-dias') || 0);
            var base = ($('txtFecha') && $('txtFecha').value) ? $('txtFecha').value : hoy();
            if ($('txtProxima')) {
                $('txtProxima').value = sumarDiasISO(base, cant);
                marcar('grpProxima', false);
                actualizarBannerVacuna();
            }
        });
    });

    function actualizarModo() {
        var ed = seleccionado !== null;
        $('badgeModo').className = 'modo' + (ed ? ' editando' : '');
        $('txtModo').textContent = ed ? 'Editando registro #' + nroCorrelativo(seleccionado) : 'Nuevo registro';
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
        if ($('txtId')) $('txtId').value = '';
        if ($('selGato')) $('selGato').value = '';
        if ($('selVacuna')) $('selVacuna').value = '';
        if ($('txtFecha')) {
            $('txtFecha').max = hoy();
            $('txtFecha').value = hoy();
        }
        if ($('txtProxima')) $('txtProxima').value = '';
        actualizarBannerVacuna();
        GRUPOS.forEach(function (g) { marcar(g, false); });
        actualizarModo();
        dibujar();
    }

    function seleccionar(id) {
        var r = lista.filter(function (x) { return String(x.id) === String(id); })[0];
        if (!r) return;
        seleccionado = r.id;
        if ($('txtId')) $('txtId').value = nroCorrelativo(r.id);
        if ($('selGato')) $('selGato').value = r.idGato;
        if ($('selVacuna')) $('selVacuna').value = r.idVacuna;
        if ($('txtFecha')) $('txtFecha').value = r.fechaAplicacion;
        if ($('txtProxima')) $('txtProxima').value = r.proximaDosis;
        actualizarBannerVacuna();
        GRUPOS.forEach(function (g) { marcar(g, false); });
        actualizarModo();
        dibujar();
        if (window.innerWidth <= 1050 && $('formVacuna')) {
            $('formVacuna').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    function leer() {
        var v = {
            idGato: $('selGato').value,
            idVacuna: $('selVacuna').value,
            fecha: $('txtFecha').value,
            proxima: $('txtProxima').value
        };
        var malGato = !v.idGato, malVac = !v.idVacuna, malFecha = !v.fecha, malProx = false;
        $('errFecha').textContent = 'Selecciona la fecha de aplicación.';
        if (v.fecha && v.fecha > hoy()) {
            malFecha = true;
            $('errFecha').textContent = 'La fecha de aplicación no puede ser futura.';
        }
        if (v.proxima && v.fecha && v.proxima <= v.fecha) malProx = true;
        marcar('grpGato', malGato);
        marcar('grpVacuna', malVac);
        marcar('grpFecha', malFecha);
        marcar('grpProxima', malProx);
        if (malGato || malVac || malFecha || malProx) return null;

        var rep = lista.some(function (r) {
            return String(r.id) !== String(seleccionado === null ? '' : seleccionado) &&
                String(r.idGato) === String(v.idGato) &&
                String(r.idVacuna) === String(v.idVacuna) &&
                r.fechaAplicacion === v.fecha;
        });
        if (rep) {
            modal('warn', 'Registro duplicado', 'Ese gato ya tiene registrada esa vacuna en esa fecha.');
            return null;
        }
        return {
            idGato: +v.idGato,
            idVacuna: +v.idVacuna,
            fechaAplicacion: v.fecha,
            proximaDosis: v.proxima || null
        };
    }

    function describir(d, gato, vacuna) {
        return 'la vacuna ' + vacuna + ' del gato ' + gato + ', aplicada el ' + bonita(d.fechaAplicacion) +
            (d.proximaDosis ? ' y con próxima dosis el ' + bonita(d.proximaDosis) : ' (sin próxima dosis)');
    }

    function coincide(f, r) {
        var d = dias(r.proximaDosis);
        if (f === 'proximas') return d !== null && d >= 0 && d <= 30;
        if (f === 'vencidas') return d !== null && d < 0;
        return true;
    }

    function pajar(r) {
        return norm(['#' + r.id, r.gato, r.vacuna, bonita(r.fechaAplicacion), r.fechaAplicacion, bonita(r.proximaDosis), r.proximaDosis].join(' '));
    }

    function obtenerListaFiltrada() {
        var buscado = $('txtBuscar').value;
        var palabras = norm(buscado).split(/\s+/).filter(Boolean);
        return lista.filter(function (r) {
            if (!coincide(filtro, r)) return false;
            var p = pajar(r);
            return palabras.every(function (w) { return p.indexOf(w) !== -1; });
        });
    }

    function numeroDosis(r) {
        return lista.filter(function (x) {
            return String(x.idGato) === String(r.idGato) &&
                String(x.idVacuna) === String(r.idVacuna) &&
                (x.fechaAplicacion < r.fechaAplicacion || (x.fechaAplicacion === r.fechaAplicacion && Number(x.id) <= Number(r.id)));
        }).length;
    }

    function textoProximaPlano(r) {
        var d = dias(r.proximaDosis);
        if (d === null) return 'Sin próxima dosis';
        if (d < 0) return 'Vencida (' + bonita(r.proximaDosis) + ')';
        if (d <= 30) return 'Próxima (' + bonita(r.proximaDosis) + ')';
        return bonita(r.proximaDosis);
    }

    async function accionRapidaVacuna(r, ev) {
        ev.stopPropagation();
        if (ocupado) return;
        var d = dias(r.proximaDosis);
        var nuevaProxima = sumarDiasISO(hoy(), 30);
        var payload = {
            idGato: Number(r.idGato),
            idVacuna: Number(r.idVacuna),
            fechaAplicacion: (d !== null && d < 0) ? hoy() : r.fechaAplicacion,
            proximaDosis: nuevaProxima
        };

        cargando(true);
        try {
            var res = await llamar('PUT', API + '/' + r.id, payload);
            if (res.ok) {
                modal('ok', 'Dosis actualizada', 'Próxima dosis programada para el ' + bonita(nuevaProxima) + '.');
                await cargar();
            } else {
                modal('error', 'No se pudo actualizar', mensajeError(res));
            }
        } catch (e) {
            sinConexion();
        }
        cargando(false);
    }

    function dibujar() {
        var tbody = $('tbodyVacunas');
        var cards = $('vistaTarjetas');
        var timeline = $('vistaTimeline');
        var buscado = $('txtBuscar').value;
        var palabras = norm(buscado).split(/\s+/).filter(Boolean);
        $('btnBorrarBusqueda').classList.toggle('visible', buscado.length > 0);
        $('statTotal').textContent = lista.length;
        $('statProx').textContent = lista.filter(function (r) { return coincide('proximas', r); }).length;
        $('statVenc').textContent = lista.filter(function (r) { return coincide('vencidas', r); }).length;

        var f = obtenerListaFiltrada();
        $('lblCantMostrada').textContent = f.length;

        if (!f.length) {
            var titulo, detalle;
            if (!lista.length) {
                titulo = 'Aún no hay vacunas registradas';
                detalle = 'Registra la primera vacuna con el formulario.';
            } else if (palabras.length) {
                titulo = 'Sin resultados para "' + buscado.trim() + '"';
                detalle = 'Prueba con otro nombre de gato, vacuna o fecha, o cambia el filtro.';
            } else if (filtro === 'proximas') {
                titulo = 'No hay dosis próximas';
                detalle = 'Ninguna dosis vence en los próximos 30 días.';
            } else if (filtro === 'vencidas') {
                titulo = 'No hay dosis vencidas';
                detalle = 'Todas las próximas dosis están al día.';
            } else {
                titulo = 'Sin coincidencias';
                detalle = 'Prueba con otra búsqueda o cambia el filtro.';
            }
            var vacioHtml = '<div class="vacio"><i class="fa-solid fa-syringe"></i><h3>' + esc(titulo) + '</h3><p>' + esc(detalle) + '</p></div>';
            tbody.innerHTML = '<tr><td colspan="6">' + vacioHtml + '</td></tr>';
            if (cards) cards.innerHTML = vacioHtml;
            if (timeline) timeline.innerHTML = vacioHtml;
            return;
        }

        tbody.replaceChildren();
        var hCards = '';
        var hTimeline = '';

        f.forEach(function (r, i) {
            var sel = seleccionado !== null && String(seleccionado) === String(r.id);
            var nroOrden = i + 1;
            var nombreGato = r.gato || ('Gato #' + r.idGato);
            var nombreVacuna = r.vacuna || ('Vacuna #' + r.idVacuna);
            var dosisNum = numeroDosis(r);
            var d = dias(r.proximaDosis), prox, proxBadge;
            if (d === null) {
                prox = '<span class="nd">Sin próxima dosis</span>';
                proxBadge = '<span class="nd">Sin próxima dosis</span>';
            } else if (d < 0) {
                prox = '<span class="estado venc"><i class="fa-solid fa-triangle-exclamation"></i> Vencida · ' + bonita(r.proximaDosis) + '</span>';
                proxBadge = prox;
            } else if (d <= 30) {
                prox = '<span class="estado prox"><i class="fa-solid fa-clock"></i> ' + bonita(r.proximaDosis) + '</span>';
                proxBadge = prox;
            } else {
                prox = '<span class="suave">' + bonita(r.proximaDosis) + '</span>';
                proxBadge = '<span class="suave">Próxima: ' + bonita(r.proximaDosis) + '</span>';
            }

            var tr = document.createElement('tr');
            tr.className = 'fila' + (sel ? ' sel' : '');
            tr.setAttribute('data-id', r.id);
            tr.addEventListener('click', function () { seleccionar(r.id); });

            var tdId = document.createElement('td');
            tdId.className = 'id-num';
            tdId.textContent = '#' + nroOrden;

            var tdGato = document.createElement('td');
            tdGato.innerHTML = '<div class="celda-usuario"><span class="av">' + esc(nombreGato.charAt(0).toUpperCase()) + '</span><b>' + esc(nombreGato) + '</b></div>';

            var tdVac = document.createElement('td');
            tdVac.innerHTML = '<span class="etq"><i class="fa-solid fa-syringe"></i> ' + esc(nombreVacuna) + '</span><small class="desc">Dosis nº ' + dosisNum + '</small>';

            var tdFec = document.createElement('td');
            tdFec.className = 'suave';
            tdFec.textContent = bonita(r.fechaAplicacion);

            var tdProx = document.createElement('td');
            tdProx.innerHTML = prox;

            var tdAcc = document.createElement('td');
            var btnAcc = document.createElement('button');
            btnAcc.type = 'button';
            btnAcc.className = 'btn-accion-rapida';
            btnAcc.textContent = (d !== null && d < 0) ? 'Aplicar hoy +30d' : 'Refuerzo +30d';
            btnAcc.addEventListener('click', function (ev) { accionRapidaVacuna(r, ev); });
            tdAcc.appendChild(btnAcc);

            tr.append(tdId, tdGato, tdVac, tdFec, tdProx, tdAcc);
            tbody.appendChild(tr);

            hCards += '<article class="card-vac' + (sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '">' +
                '<div class="card-vac-top"><strong>#' + esc(nroOrden) + ' · ' + esc(nombreGato) + '</strong><span class="etq"><i class="fa-solid fa-syringe"></i> ' + esc(nombreVacuna) + '</span></div>' +
                '<div class="card-vac-desc"><b>Dosis nº ' + dosisNum + '</b> · Aplicada el <b>' + esc(bonita(r.fechaAplicacion)) + '</b></div>' +
                '<div class="card-vac-foot">' + proxBadge + '<span>Registro #' + esc(nroOrden) + '</span></div>' +
                '</article>';

            hTimeline += '<article class="tl-item' + (sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '">' +
                '<div class="tl-head"><span class="etq">#' + esc(nroOrden) + ' · ' + esc(nombreGato) + ' — ' + esc(nombreVacuna) + ' (Dosis nº ' + dosisNum + ')</span><span class="tl-fecha">' + esc(bonita(r.fechaAplicacion)) + '</span></div>' +
                '<div class="card-vac-desc"><b>Próxima dosis:</b> ' + esc(textoProximaPlano(r)) + '</div>' +
                '</article>';
        });

        if (cards) cards.innerHTML = hCards;
        if (timeline) timeline.innerHTML = hTimeline;
    }

    function manejarClickVistaItem(e) {
        var el = e.target.closest('[data-id]');
        if (el) seleccionar(el.getAttribute('data-id'));
    }

    if ($('vistaTarjetas')) $('vistaTarjetas').addEventListener('click', manejarClickVistaItem);
    if ($('vistaTimeline')) $('vistaTimeline').addEventListener('click', manejarClickVistaItem);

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
        return {
            id: tomar(x, ['id', 'Id', 'id_gato_vacuna']),
            idGato: tomar(x, ['idGato', 'IdGato', 'id_gato']),
            gato: tomar(x, ['gato', 'Gato']),
            idVacuna: tomar(x, ['idVacuna', 'IdVacuna', 'id_vacuna']),
            vacuna: tomar(x, ['vacuna', 'Vacuna']),
            fechaAplicacion: sinHora(tomar(x, ['fechaAplicacion', 'FechaAplicacion', 'Fecha_Aplicacion'])),
            proximaDosis: sinHora(tomar(x, ['proximaDosis', 'ProximaDosis', 'Proxima_Dosis']))
        };
    }

    async function cargar() {
        $('tbodyVacunas').innerHTML = '<tr><td colspan="6"><div class="vacio"><i class="fa-solid fa-spinner fa-spin"></i><h3>Cargando vacunas...</h3></div></td></tr>';
        try {
            var r = await llamar('GET', API);
            if (r.ok && Array.isArray(r.datos)) {
                lista = ordenar(r.datos.map(normalizar));
                if (seleccionado !== null && !lista.some(function (x) { return String(x.id) === String(seleccionado); })) {
                    seleccionado = null;
                    actualizarModo();
                }
                dibujar();
                return;
            }
            errorTabla(mensajeError(r));
        } catch (e) {
            errorTabla('No hay conexión con el servidor. Verifica que la API esté en ejecución.');
        }
    }

    function errorTabla(msg) {
        $('tbodyVacunas').innerHTML = '<tr><td colspan="6"><div class="vacio"><i class="fa-solid fa-plug-circle-xmark"></i><h3>No se pudo cargar la lista</h3><p>' + esc(msg) +
            '</p><button type="button" class="chip" id="btnReintentar"><i class="fa-solid fa-rotate-right"></i> Reintentar</button></div></td></tr>';
        if ($('btnReintentar')) $('btnReintentar').addEventListener('click', function () { cargarListas().then(cargar); });
    }

    function agregar() {
        if (ocupado) return;
        var d = leer();
        if (!d) return;
        var gato = textoSelect('selGato'), vacuna = textoSelect('selVacuna');
        confirmar('info', '¿Agregar vacuna?', 'Vas a registrar ' + describir(d, gato, vacuna) + '.',
            'Sí, agregar', 'principal', function () { ejecutarAgregar(d, gato, vacuna); });
    }

    async function ejecutarAgregar(d, gato, vacuna) {
        cargando(true);
        try {
            var r = await llamar('POST', API, d);
            if (r.ok) {
                reiniciar();
                modal('ok', '¡Vacuna registrada!', 'La vacuna ' + vacuna + ' de ' + gato + ' se registró con éxito.');
                await cargar();
            } else {
                console.error('POST falló:', r.status, r.texto);
                modal('error', 'No se pudo registrar', mensajeError(r));
            }
        } catch (e) {
            console.error(e);
            sinConexion();
        }
        cargando(false);
    }

    function modificar() {
        if (ocupado) return;
        if (seleccionado === null) {
            modal('warn', 'Selecciona un registro', 'Elige un registro de la tabla para modificarlo.');
            return;
        }
        var d = leer();
        if (!d) return;
        var id = seleccionado, nro = nroCorrelativo(id), gato = textoSelect('selGato'), vacuna = textoSelect('selVacuna');
        confirmar('info', '¿Modificar registro?', 'Vas a modificar el registro #' + nro + ': quedará ' + describir(d, gato, vacuna) + '.',
            'Sí, modificar', 'principal', function () { ejecutarModificar(id, d, gato, vacuna); });
    }

    async function ejecutarModificar(id, d, gato, vacuna) {
        cargando(true);
        try {
            var r = await llamar('PUT', API + '/' + id, d);
            if (r.ok) {
                reiniciar();
                modal('ok', '¡Actualizado!', 'El registro de la vacuna ' + vacuna + ' de ' + gato + ' se modificó con éxito.');
                await cargar();
            } else {
                console.error('PUT falló:', r.status, r.texto);
                modal('error', 'No se pudo actualizar', mensajeError(r));
            }
        } catch (e) {
            console.error(e);
            sinConexion();
        }
        cargando(false);
    }

    function eliminar() {
        if (ocupado) return;
        if (seleccionado === null) {
            modal('warn', 'Selecciona un registro', 'Elige un registro de la tabla para eliminarlo.');
            return;
        }
        var id = seleccionado;
        var r0 = lista.filter(function (x) { return String(x.id) === String(id); })[0] || {};
        confirmar('warn', '¿Eliminar registro?',
            'Vas a eliminar la vacuna ' + (r0.vacuna || '') + ' del gato ' + (r0.gato || '') + ' (aplicada el ' + bonita(r0.fechaAplicacion) + '). Esta acción no se puede deshacer.',
            'Sí, eliminar', 'peligro', function () { ejecutarEliminar(id, r0); });
    }

    async function ejecutarEliminar(id, r0) {
        cargando(true);
        try {
            var r = await llamar('DELETE', API + '/' + id);
            if (r.ok) {
                reiniciar();
                modal('ok', '¡Eliminado!', 'La vacuna ' + (r0.vacuna || '') + ' de ' + (r0.gato || '') + ' se eliminó con éxito.');
                await cargar();
            } else {
                console.error('DELETE falló:', r.status, r.texto);
                modal('error', 'No se pudo eliminar', mensajeError(r));
            }
        } catch (e) {
            console.error(e);
            sinConexion();
        }
        cargando(false);
    }

    function limpiar() {
        if (ocupado) return;
        var msg = seleccionado !== null
            ? 'Dejarás de editar el registro #' + nroCorrelativo(seleccionado) + ' y se vaciarán todos los campos del formulario.'
            : 'Se borrarán los datos que escribiste en el formulario.';
        confirmar('info', '¿Limpiar formulario?', msg, 'Sí, limpiar', 'principal', reiniciar);
    }

    // PDF, EXCEL Y DOCUMENTO POR WHATSAPP
    function construirPDFBlob(datos) {
        if (!window.jspdf || !window.jspdf.jsPDF) return null;
        var jsPDF = window.jspdf.jsPDF;
        var doc = new jsPDF({ orientation: 'landscape' });

        doc.setFontSize(16);
        doc.setTextColor(60, 9, 108);
        doc.text('Adopta Amor - Historial de Vacunas', 14, 16);

        doc.setFontSize(10);
        doc.setTextColor(90, 90, 90);
        doc.text('Generado: ' + bonita(hoy()) + ' | Total: ' + datos.length, 14, 23);

        var filas = datos.map(function (r, idx) {
            return [
                idx + 1,
                r.gato || ('Gato #' + r.idGato),
                (r.vacuna || ('Vacuna #' + r.idVacuna)) + ' (Dosis #' + numeroDosis(r) + ')',
                bonita(r.fechaAplicacion) || '—',
                textoProximaPlano(r)
            ];
        });

        if (typeof doc.autoTable === 'function') {
            doc.autoTable({
                startY: 28,
                head: [['#', 'Gato', 'Vacuna', 'Aplicación', 'Próxima dosis']],
                body: filas,
                headStyles: { fillColor: [60, 9, 108] },
                styles: { fontSize: 9 }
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

    function descargarPDF() {
        var datos = obtenerListaFiltrada();
        if (!datos.length) { modal('warn', 'Sin datos', 'No hay vacunas para exportar en PDF.'); return; }
        var blob = construirPDFBlob(datos);
        if (blob) descargarBlob(blob, 'vacunas_adopta_amor.pdf');
        else window.print();
    }

    function descargarExcel() {
        var datos = obtenerListaFiltrada();
        if (!datos.length) { modal('warn', 'Sin datos', 'No hay vacunas para exportar en Excel.'); return; }

        var filas = datos.map(function (r, idx) {
            return '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td>' + esc(r.gato || ('Gato #' + r.idGato)) + '</td>' +
                '<td>' + esc((r.vacuna || ('Vacuna #' + r.idVacuna)) + ' (Dosis #' + numeroDosis(r) + ')') + '</td>' +
                '<td>' + esc(bonita(r.fechaAplicacion) || '—') + '</td>' +
                '<td>' + esc(textoProximaPlano(r)) + '</td>' +
                '</tr>';
        }).join('');

        var htmlExcel = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
            '<head><meta charset="UTF-8"></head><body><table border="1">' +
            '<thead><tr style="background:#3c096c;color:#fff;font-weight:bold;">' +
            '<th>#</th><th>Gato</th><th>Vacuna</th><th>Aplicación</th><th>Próxima Dosis</th>' +
            '</tr></thead><tbody>' + filas + '</tbody></table></body></html>';

        descargarBlob(new Blob(['\uFEFF' + htmlExcel], { type: 'application/vnd.ms-excel;charset=utf-8;' }), 'vacunas_adopta_amor.xls');
    }

    async function enviarDocumentoWhatsApp() {
        var datos = obtenerListaFiltrada();
        if (!datos.length) { modal('warn', 'Sin datos', 'No hay vacunas para enviar por WhatsApp.'); return; }

        var nombreDoc = 'vacunas_adopta_amor.pdf';
        var pdfBlob = construirPDFBlob(datos);
        var resumen = datos.slice(0, 10).map(function (r, idx) {
            return '#' + (idx + 1) + ' ' + (r.gato || 'Gato') + ' - ' + (r.vacuna || 'Vacuna') + ' (' + textoProximaPlano(r) + ')';
        }).join('\n');

        var textoMensaje = '*Historial de Vacunas - Adopta Amor*\nTotal: ' + datos.length + '\n\n' + resumen;

        if (pdfBlob && navigator.canShare) {
            var archivo = new File([pdfBlob], nombreDoc, { type: 'application/pdf' });
            if (navigator.canShare({ files: [archivo] })) {
                try {
                    await navigator.share({
                        title: 'Historial de Vacunas - Adopta Amor',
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

    $('formVacuna').addEventListener('submit', function (e) {
        e.preventDefault();
        if (!$('btnAgregar').disabled) agregar();
    });
    $('btnModificar').addEventListener('click', modificar);
    $('btnEliminar').addEventListener('click', eliminar);
    $('btnLimpiar').addEventListener('click', limpiar);
    if ($('btnExportPDF')) $('btnExportPDF').addEventListener('click', descargarPDF);
    if ($('btnExportExcel')) $('btnExportExcel').addEventListener('click', descargarExcel);
    if ($('btnExportWhatsApp')) $('btnExportWhatsApp').addEventListener('click', enviarDocumentoWhatsApp);

    if ($('txtFecha')) {
        $('txtFecha').max = hoy();
        $('txtFecha').value = hoy();
    }
    actualizarBannerVacuna();
    actualizarModo();
    cargarListas().then(cargar);
});