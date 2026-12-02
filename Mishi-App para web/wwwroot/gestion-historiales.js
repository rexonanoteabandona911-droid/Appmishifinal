window.addEventListener('load', function () {
    var navToggle = document.getElementById('navToggle');
    var navMenu = document.getElementById('navMenu');

    if (navToggle && navMenu) {
        navToggle.addEventListener('click', function () {
            navMenu.classList.toggle('abierto');
        });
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
            document.querySelectorAll('.dropdown.abierto').forEach(function (d) {
                d.classList.remove('abierto');
            });
            if (navMenu) navMenu.classList.remove('abierto');
        }
    });

    // 4 tablas: Historial_medico, Gatos, Adopciones y Usuarios
    var API_HISTORIALES = '/api/HistorialMedico';
    var API_GATOS = '/api/Gatos';
    var API_ADOPCIONES = '/api/Adopciones';
    var API_USUARIOS = '/api/Usuarios';

    var gatos = [];
    var adopciones = [];
    var usuarios = [];
    var historiales = [];
    var seleccionadoId = null;
    var filtroActual = 'todos';
    var vistaActual = 'tabla';
    var cargando = false;

    var form = document.getElementById('formHistorial');
    var txtId = document.getElementById('txtId');
    var selGato = document.getElementById('selGato');
    var ayudaGato = document.getElementById('ayudaGato');
    var txtFecha = document.getElementById('txtFecha');
    var txtTipo = document.getElementById('txtTipo');
    var txtDescripcion = document.getElementById('txtDescripcion');
    var txtVeterinario = document.getElementById('txtVeterinario');
    var btnAgregar = document.getElementById('btnAgregar');
    var btnModificar = document.getElementById('btnModificar');
    var btnEliminar = document.getElementById('btnEliminar');
    var btnLimpiar = document.getElementById('btnLimpiar');
    var badgeModo = document.getElementById('badgeModo');
    var txtModo = document.getElementById('txtModo');
    var txtBuscar = document.getElementById('txtBuscar');
    var btnBorrarBusqueda = document.getElementById('btnBorrarBusqueda');

    var modalOverlay = document.getElementById('modalOverlay');
    var modalCaja = document.getElementById('modalCaja');
    var modalIcono = document.getElementById('modalIcono');
    var modalTitulo = document.getElementById('modalTitulo');
    var modalMensaje = document.getElementById('modalMensaje');
    var modalBotones = document.getElementById('modalBotones');

    function hoyIso() {
        var d = new Date();
        var m = String(d.getMonth() + 1).padStart(2, '0');
        var dia = String(d.getDate()).padStart(2, '0');
        return d.getFullYear() + '-' + m + '-' + dia;
    }

    if (txtFecha) {
        txtFecha.max = hoyIso();
        if (!txtFecha.value) txtFecha.value = hoyIso();
    }

    function norm(v) {
        return String(v || '').trim().toLowerCase();
    }

    function cerrarModal() {
        if (modalOverlay) modalOverlay.classList.remove('abierto');
    }

    function mostrarModal(tipo, titulo, mensaje, botones) {
        if (!modalOverlay || !modalCaja || !modalIcono || !modalTitulo || !modalMensaje || !modalBotones) return;
        modalCaja.className = 'modal ' + tipo;
        var iconos = {
            ok: 'fa-circle-check',
            error: 'fa-circle-xmark',
            warn: 'fa-triangle-exclamation',
            info: 'fa-circle-info'
        };
        modalIcono.className = 'fa-solid ' + (iconos[tipo] || 'fa-circle-info');
        modalTitulo.textContent = titulo;
        modalMensaje.textContent = mensaje;
        modalBotones.innerHTML = '';

        (botones || [{ texto: 'Aceptar', clase: 'principal', accion: cerrarModal }]).forEach(function (b) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = b.texto;
            if (b.clase) btn.className = b.clase;
            btn.addEventListener('click', function () {
                cerrarModal();
                if (typeof b.accion === 'function') b.accion();
            });
            modalBotones.appendChild(btn);
        });

        modalOverlay.classList.add('abierto');
    }

    if (modalOverlay) {
        modalOverlay.addEventListener('click', function (e) {
            if (e.target === modalOverlay) cerrarModal();
        });
    }

    function setCargando(estado) {
        cargando = estado;
        if (btnAgregar) {
            btnAgregar.disabled = estado;
            btnAgregar.classList.toggle('cargando', estado);
        }
        if (btnModificar) btnModificar.disabled = estado || !seleccionadoId;
        if (btnEliminar) btnEliminar.disabled = estado || !seleccionadoId;
    }

    function escaparHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function iniciales(nombre) {
        var partes = String(nombre || 'G').trim().split(/\s+/);
        return ((partes[0] || '')[0] || '') + ((partes[1] || '')[0] || '');
    }

    function normalizarGato(g) {
        return {
            id: Number(g.Id != null ? g.Id : (g.id != null ? g.id : g.id_gato)),
            nombre: g.Nombre || g.nombre || '',
            estado: g.Estado || g.estado || ''
        };
    }

    function normalizarAdopcion(a) {
        return {
            id: Number(a.id_adopcion != null ? a.id_adopcion : (a.idAdopcion != null ? a.idAdopcion : (a.id != null ? a.id : a.Id))),
            gato: a.Nombre_Gato || a.nombre_gato || a.nombreGato || a.gato || '',
            adoptante: a.Nombre_Adoptante || a.nombre_adoptante || a.nombreAdoptante || a.adoptante || ''
        };
    }

    function normalizarUsuario(u) {
        return {
            id: Number(u.Id != null ? u.Id : (u.id != null ? u.id : u.id_usuario)),
            nombre: u.Nombre || u.nombre || ''
        };
    }

    function resolverGato(idGato, nombreGato) {
        return gatos.find(function (g) { return Number(g.id) === Number(idGato); }) ||
            gatos.find(function (g) { return norm(g.nombre) === norm(nombreGato); }) ||
            null;
    }

    function resolverAdopcion(nombreGato) {
        var objetivo = norm(nombreGato);
        if (!objetivo) return null;
        return adopciones.find(function (a) { return norm(a.gato) === objetivo; }) || null;
    }

    function resolverUsuario(vetNombre) {
        var objetivo = norm(vetNombre);
        if (!objetivo) return null;
        return usuarios.find(function (u) { return norm(u.nombre) === objetivo; }) || null;
    }

    function normalizarHistorial(h) {
        var idHist = Number(
            h.IdHistorial != null ? h.IdHistorial :
                (h.id_historial != null ? h.id_historial :
                    (h.idHistorial != null ? h.idHistorial :
                        (h.id != null ? h.id : h.Id)))
        );
        var idGato = Number(h.IdGato != null ? h.IdGato : (h.id_gato != null ? h.id_gato : (h.idGato || 0)));
        var nombreRaw = h.Gato || h.NombreGato || h.Nombre_Gato || h.nombre_gato || h.nombreGato || '';
        var gatoMatch = resolverGato(idGato, nombreRaw);
        var nombreGato = (gatoMatch && gatoMatch.nombre) || nombreRaw || ('Gato #' + idGato);
        var adopMatch = resolverAdopcion(nombreGato);
        var vetTexto = String(h.Veterinario || h.veterinario || '').trim();
        var usrMatch = resolverUsuario(vetTexto);

        return {
            id: idHist,
            idGato: idGato || (gatoMatch && gatoMatch.id) || 0,
            nombreGato: nombreGato,
            estadoGato: h.EstadoGato || h.estadoGato || (gatoMatch && gatoMatch.estado) || '',
            idAdopcion: h.IdAdopcion || (adopMatch && adopMatch.id) || null,
            adoptante: h.NombreAdoptante || h.nombreAdoptante || (adopMatch && adopMatch.adoptante) || 'Sin adopción',
            idUsuario: h.IdUsuario || (usrMatch && usrMatch.id) || null,
            usuarioNombre: h.NombreUsuario || h.nombreUsuario || (usrMatch && usrMatch.nombre) || '',
            fecha: String(h.Fecha || h.fecha || hoyIso()).slice(0, 10),
            tipo: h.TipoRegistro || h.Tipo_Registro || h.tipoRegistro || h.tipo_registro || h.tipo || 'Consulta',
            descripcion: h.Descripcion || h.Descripción || h.descripcion || '',
            veterinario: vetTexto
        };
    }

    function enriquecerConTablas(lista) {
        return lista.map(function (item) {
            var gatoMatch = resolverGato(item.idGato, item.nombreGato);
            var nombreGato = (gatoMatch && gatoMatch.nombre) || item.nombreGato;
            var adopMatch = resolverAdopcion(nombreGato);
            var usrMatch = resolverUsuario(item.veterinario);

            return Object.assign({}, item, {
                idGato: item.idGato || (gatoMatch && gatoMatch.id) || 0,
                nombreGato: nombreGato,
                estadoGato: (gatoMatch && gatoMatch.estado) || item.estadoGato || '',
                idAdopcion: (adopMatch && adopMatch.id) || item.idAdopcion || null,
                adoptante: (adopMatch && adopMatch.adoptante) || item.adoptante || 'Sin adopción',
                idUsuario: (usrMatch && usrMatch.id) || item.idUsuario || null,
                usuarioNombre: (usrMatch && usrMatch.nombre) || item.usuarioNombre || ''
            });
        });
    }

    function poblarSelectGatos() {
        if (!selGato) return;
        var prev = selGato.value;
        var ordenados = gatos.slice().sort(function (a, b) { return Number(a.id) - Number(b.id); });

        selGato.innerHTML = '<option value="">Selecciona un gato...</option>' +
            ordenados.map(function (g) {
                return '<option value="' + g.id + '">' + escaparHtml(g.nombre + ' (#' + g.id + ')') + '</option>';
            }).join('');

        if (prev) selGato.value = prev;

        if (ayudaGato) {
            ayudaGato.textContent = '';
            ayudaGato.classList.remove('visible');
        }
    }

    if (selGato) {
        selGato.addEventListener('change', function () {
            if (!ayudaGato) return;
            var g = resolverGato(selGato.value, '');
            if (!g) {
                ayudaGato.textContent = '';
                ayudaGato.classList.remove('visible');
                return;
            }
            var adop = resolverAdopcion(g.nombre);
            var partes = [];
            if (g.estado) partes.push('Estado: ' + g.estado);
            if (adop && adop.adoptante) partes.push('Adoptante: ' + adop.adoptante);
            ayudaGato.textContent = partes.join(' · ');
            ayudaGato.classList.toggle('visible', partes.length > 0);
        });
    }

    function cargarCuatroTablas() {
        var pGatos = fetch(API_GATOS)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                gatos = Array.isArray(data) ? data.map(normalizarGato) : [];
                poblarSelectGatos();
            })
            .catch(function () {
                gatos = [];
                poblarSelectGatos();
            });

        var pAdopciones = fetch(API_ADOPCIONES)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                adopciones = Array.isArray(data) ? data.map(normalizarAdopcion) : [];
            })
            .catch(function () {
                adopciones = [];
            });

        var pUsuarios = fetch(API_USUARIOS)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                usuarios = Array.isArray(data) ? data.map(normalizarUsuario) : [];
            })
            .catch(function () {
                usuarios = [];
            });

        var pHistoriales = fetch(API_HISTORIALES)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                historiales = Array.isArray(data) ? data.map(normalizarHistorial) : [];
            })
            .catch(function () {
                historiales = [];
            });

        Promise.all([pGatos, pAdopciones, pUsuarios, pHistoriales]).then(function () {
            historiales = enriquecerConTablas(historiales);
            renderTodo();
        });
    }

    function cargarHistoriales() {
        fetch(API_HISTORIALES)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                var lista = Array.isArray(data) ? data.map(normalizarHistorial) : [];
                historiales = enriquecerConTablas(lista);
                renderTodo();
            })
            .catch(function () {
                historiales = [];
                renderTodo();
            });
    }

    function limpiarErrores() {
        document.querySelectorAll('.campo.invalido').forEach(function (c) {
            c.classList.remove('invalido');
        });
    }

    function validarFormulario() {
        limpiarErrores();
        var valido = true;

        if (!selGato.value) {
            document.getElementById('grpGato').classList.add('invalido');
            valido = false;
        }
        if (!txtFecha.value || txtFecha.value > hoyIso()) {
            document.getElementById('grpFecha').classList.add('invalido');
            valido = false;
        }
        if (!txtTipo.value.trim() || txtTipo.value.trim().length > 30) {
            document.getElementById('grpTipo').classList.add('invalido');
            valido = false;
        }
        if (!txtDescripcion.value.trim() || txtDescripcion.value.trim().length > 300) {
            document.getElementById('grpDescripcion').classList.add('invalido');
            valido = false;
        }
        if (txtVeterinario.value.trim().length > 100) {
            document.getElementById('grpVeterinario').classList.add('invalido');
            valido = false;
        }

        return valido;
    }

    function limpiarFormulario() {
        seleccionadoId = null;
        txtId.value = '';
        selGato.value = '';
        if (ayudaGato) {
            ayudaGato.textContent = '';
            ayudaGato.classList.remove('visible');
        }
        txtFecha.value = hoyIso();
        txtTipo.value = '';
        txtDescripcion.value = '';
        txtVeterinario.value = '';
        limpiarErrores();
        btnModificar.disabled = true;
        btnEliminar.disabled = true;
        badgeModo.classList.remove('editando');
        txtModo.textContent = 'Nuevo registro';
        renderTodo();
    }

    function seleccionarItem(item) {
        seleccionadoId = item.id;
        txtId.value = item.id;
        selGato.value = String(item.idGato || '');
        if (selGato.value) selGato.dispatchEvent(new Event('change'));
        txtFecha.value = item.fecha;
        txtTipo.value = item.tipo;
        txtDescripcion.value = item.descripcion;
        txtVeterinario.value = item.veterinario || '';
        limpiarErrores();
        btnModificar.disabled = false;
        btnEliminar.disabled = false;
        badgeModo.classList.add('editando');
        txtModo.textContent = 'Editando #' + item.id;
        renderTodo();
    }

    function obtenerFiltrados() {
        var q = (txtBuscar.value || '').trim().toLowerCase();
        var mesActual = hoyIso().slice(0, 7);

        return historiales
            .filter(function (h) {
                if (filtroActual === 'mes' && String(h.fecha || '').slice(0, 7) !== mesActual) return false;
                if (filtroActual === 'veterinario' && !String(h.veterinario || '').trim()) return false;

                if (!q) return true;
                return [h.id, h.nombreGato, h.estadoGato, h.adoptante, h.usuarioNombre, h.fecha, h.tipo, h.descripcion, h.veterinario]
                    .join(' ')
                    .toLowerCase()
                    .indexOf(q) !== -1;
            })
            .sort(function (a, b) {
                return Number(a.id) - Number(b.id);
            });
    }

    function actualizarResumen() {
        var mesActual = hoyIso().slice(0, 7);
        document.getElementById('statTotal').textContent = historiales.length;
        document.getElementById('statMes').textContent = historiales.filter(function (h) {
            return String(h.fecha || '').slice(0, 7) === mesActual;
        }).length;
        document.getElementById('statVeterinario').textContent = historiales.filter(function (h) {
            return String(h.veterinario || '').trim().length > 0;
        }).length;
    }

    function renderTodo() {
        actualizarResumen();
        var lista = obtenerFiltrados();
        document.getElementById('lblCantMostrada').textContent = lista.length;

        var tbody = document.getElementById('tbodyHistoriales');
        var cards = document.getElementById('vistaTarjetas');
        var timeline = document.getElementById('vistaTimeline');

        if (!lista.length) {
            var vacioHtml = '<div class="vacio"><i class="fa-solid fa-notes-medical"></i><h3>Sin registros médicos</h3><p>No hay resultados con los filtros actuales.</p></div>';
            tbody.innerHTML = '<tr><td colspan="6">' + vacioHtml + '</td></tr>';
            cards.innerHTML = vacioHtml;
            timeline.innerHTML = vacioHtml;
            return;
        }

        tbody.innerHTML = lista.map(function (h) {
            var sel = Number(h.id) === Number(seleccionadoId) ? ' sel' : '';
            var detalleAdop = h.adoptante && h.adoptante !== 'Sin adopción' ? ('Adop: ' + h.adoptante) : (h.estadoGato || '');
            return '<tr class="fila' + sel + '" data-id="' + h.id + '">' +
                '<td class="id-num">#' + escaparHtml(h.id) + '</td>' +
                '<td><div class="celda-usuario"><span class="av">' + escaparHtml(iniciales(h.nombreGato)) + '</span><div><strong>' + escaparHtml(h.nombreGato) + '</strong>' + (detalleAdop ? '<div class="desc">' + escaparHtml(detalleAdop) + '</div>' : '') + '</div></div></td>' +
                '<td class="suave">' + escaparHtml(h.fecha) + '</td>' +
                '<td><span class="etq">' + escaparHtml(h.tipo) + '</span></td>' +
                '<td><span class="desc">' + escaparHtml(h.descripcion) + '</span></td>' +
                '<td>' + (h.veterinario ? '<span class="suave">' + escaparHtml(h.veterinario) + '</span>' : '<span class="nd">No especificado</span>') + '</td>' +
                '</tr>';
        }).join('');

        cards.innerHTML = lista.map(function (h) {
            var sel = Number(h.id) === Number(seleccionadoId) ? ' sel' : '';
            return '<article class="card-med' + sel + '" data-id="' + h.id + '">' +
                '<div class="card-med-top"><strong>' + escaparHtml(h.nombreGato) + '</strong><span class="etq">' + escaparHtml(h.tipo) + '</span></div>' +
                '<div class="card-med-desc">' + escaparHtml(h.descripcion) + '</div>' +
                '<div class="card-med-foot"><span>' + escaparHtml(h.fecha) + ' · ' + escaparHtml(h.adoptante) + '</span><span>' + escaparHtml(h.veterinario || 'Sin vet.') + '</span></div>' +
                '</article>';
        }).join('');

        timeline.innerHTML = lista.map(function (h) {
            var sel = Number(h.id) === Number(seleccionadoId) ? ' sel' : '';
            return '<article class="tl-item' + sel + '" data-id="' + h.id + '">' +
                '<div class="tl-head"><span class="etq">' + escaparHtml(h.nombreGato) + ' · ' + escaparHtml(h.tipo) + '</span><span class="tl-fecha">' + escaparHtml(h.fecha) + '</span></div>' +
                '<div class="card-med-desc">' + escaparHtml(h.descripcion) + '</div>' +
                '</article>';
        }).join('');

        document.querySelectorAll('[data-id]').forEach(function (el) {
            el.addEventListener('click', function () {
                var id = Number(el.getAttribute('data-id'));
                var encontrado = historiales.find(function (x) { return Number(x.id) === id; });
                if (encontrado) seleccionarItem(encontrado);
            });
        });
    }

    function construirPayload() {
        return {
            IdGato: Number(selGato.value),
            Fecha: txtFecha.value,
            TipoRegistro: txtTipo.value.trim(),
            Descripcion: txtDescripcion.value.trim(),
            Veterinario: txtVeterinario.value.trim() || null
        };
    }

    function leerErrorRespuesta(r, defMsg) {
        return r.text().then(function (txt) {
            if (!txt) return defMsg;
            try {
                var obj = JSON.parse(txt);
                if (obj && obj.mensaje) return obj.mensaje;
                if (obj && obj.title) return obj.title;
            } catch (_) { }
            return txt.length > 220 ? defMsg : txt;
        }).catch(function () { return defMsg; });
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (cargando) return;
        if (!validarFormulario()) {
            mostrarModal('error', 'Campos incompletos', 'Revisa los campos marcados antes de guardar.');
            return;
        }

        setCargando(true);
        fetch(API_HISTORIALES, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(construirPayload())
        })
            .then(function (r) {
                if (!r.ok) return leerErrorRespuesta(r, 'No se pudo guardar el historial médico.').then(function (m) { throw new Error(m); });
                return r.json().catch(function () { return {}; });
            })
            .then(function () {
                setCargando(false);
                limpiarFormulario();
                cargarHistoriales();
                mostrarModal('ok', 'Registro guardado', 'El historial médico se agregó correctamente.');
            })
            .catch(function (err) {
                setCargando(false);
                mostrarModal('error', 'Error al guardar', err.message);
            });
    });

    btnModificar.addEventListener('click', function () {
        if (!seleccionadoId || cargando || !validarFormulario()) return;
        var idEdit = Number(seleccionadoId);

        setCargando(true);
        fetch(API_HISTORIALES + '/' + idEdit, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(construirPayload())
        })
            .then(function (r) {
                if (!r.ok) return leerErrorRespuesta(r, 'No se pudo actualizar el historial médico.').then(function (m) { throw new Error(m); });
                return r.json().catch(function () { return {}; });
            })
            .then(function () {
                setCargando(false);
                cargarHistoriales();
                mostrarModal('ok', 'Registro actualizado', 'Los cambios del historial #' + idEdit + ' se guardaron.');
            })
            .catch(function (err) {
                setCargando(false);
                mostrarModal('error', 'Error al modificar', err.message);
            });
    });

    btnEliminar.addEventListener('click', function () {
        if (!seleccionadoId || cargando) return;
        var idBorrar = Number(seleccionadoId);

        mostrarModal('warn', 'Confirmar eliminación', '¿Deseas eliminar el historial #' + idBorrar + '?', [
            { texto: 'Cancelar', clase: '' },
            {
                texto: 'Eliminar',
                clase: 'peligro',
                accion: function () {
                    setCargando(true);
                    fetch(API_HISTORIALES + '/' + idBorrar, { method: 'DELETE' })
                        .then(function (r) {
                            if (!r.ok) return leerErrorRespuesta(r, 'No se pudo eliminar el historial médico.').then(function (m) { throw new Error(m); });
                            return r.json().catch(function () { return {}; });
                        })
                        .then(function () {
                            setCargando(false);
                            limpiarFormulario();
                            cargarHistoriales();
                            mostrarModal('ok', 'Eliminado', 'El registro médico #' + idBorrar + ' fue eliminado.');
                        })
                        .catch(function (err) {
                            setCargando(false);
                            mostrarModal('error', 'Error al eliminar', err.message);
                        });
                }
            }
        ]);
    });

    btnLimpiar.addEventListener('click', limpiarFormulario);

    txtBuscar.addEventListener('input', function () {
        btnBorrarBusqueda.classList.toggle('visible', txtBuscar.value.length > 0);
        renderTodo();
    });

    btnBorrarBusqueda.addEventListener('click', function () {
        txtBuscar.value = '';
        btnBorrarBusqueda.classList.remove('visible');
        renderTodo();
    });

    document.querySelectorAll('[data-filtro]').forEach(function (el) {
        el.addEventListener('click', function () {
            filtroActual = el.getAttribute('data-filtro') || 'todos';
            document.querySelectorAll('.chip, .stat').forEach(function (item) {
                item.classList.toggle('activo', item.getAttribute('data-filtro') === filtroActual);
            });
            renderTodo();
        });
    });

    document.querySelectorAll('[data-vista]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            vistaActual = btn.getAttribute('data-vista') || 'tabla';
            document.querySelectorAll('.btn-vista').forEach(function (b) {
                b.classList.toggle('activo', b === btn);
            });
            document.getElementById('vistaTabla').classList.toggle('oculto', vistaActual !== 'tabla');
            document.getElementById('vistaTarjetas').classList.toggle('oculto', vistaActual !== 'tarjetas');
            document.getElementById('vistaTimeline').classList.toggle('oculto', vistaActual !== 'timeline');
        });
    });

    document.getElementById('btnExportWhatsApp').addEventListener('click', function () {
        var lista = obtenerFiltrados();
        var texto = 'Historiales Médicos - Adopta Amor:\n' + lista.map(function (h) {
            return '- [' + h.fecha + '] ' + h.nombreGato + ' (' + h.tipo + '): ' + h.descripcion;
        }).join('\n');
        window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
    });

    document.getElementById('btnExportExcel').addEventListener('click', function () {
        var lista = obtenerFiltrados();
        var filas = [['ID', 'Gato', 'Estado Gato', 'Adoptante', 'Fecha', 'Tipo', 'Descripcion', 'Veterinario']].concat(lista.map(function (h) {
            return [h.id, h.nombreGato, h.estadoGato, h.adoptante, h.fecha, h.tipo, h.descripcion, h.veterinario || ''];
        }));
        var csv = '\uFEFF' + filas.map(function (r) {
            return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
        }).join('\n');
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'historiales-medicos.csv';
        a.click();
        URL.revokeObjectURL(url);
    });

    document.getElementById('btnExportPDF').addEventListener('click', function () {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            mostrarModal('info', 'PDF no disponible', 'No se cargó la librería jsPDF.');
            return;
        }
        var doc = new window.jspdf.jsPDF();
        doc.text('Historiales Médicos - Adopta Amor', 14, 16);
        var lista = obtenerFiltrados().map(function (h) {
            return [String(h.id), h.nombreGato, h.fecha, h.tipo, h.descripcion, h.veterinario || '-'];
        });
        if (typeof doc.autoTable === 'function') {
            doc.autoTable({
                head: [['ID', 'Gato', 'Fecha', 'Tipo', 'Descripción', 'Veterinario']],
                body: lista,
                startY: 22
            });
        }
        doc.save('historiales-medicos.pdf');
    });

    cargarCuatroTablas();
});