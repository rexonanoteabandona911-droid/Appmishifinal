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

    // 4 tablas conectadas: Seguimientos, Adopciones, Usuarios y Gatos
    var API_SEGUIMIENTOS = '/api/seguimientos';
    var API_ADOPCIONES = '/api/Adopciones';
    var API_USUARIOS = '/api/Usuarios';
    var API_GATOS = '/api/Gatos';

    var adopciones = [];
    var usuarios = [];
    var gatos = [];
    var seguimientos = [];
    var seleccionadoId = null;
    var filtroActual = 'todos';
    var vistaActual = 'tabla';
    var cargando = false;

    var form = document.getElementById('formSeguimiento');
    var txtId = document.getElementById('txtId');
    var selAdopcion = document.getElementById('selAdopcion');
    var selUsuario = document.getElementById('selUsuario');
    var txtFecha = document.getElementById('txtFecha');
    var selTipo = document.getElementById('selTipo');
    var selEstado = document.getElementById('selEstado');
    var txtObservaciones = document.getElementById('txtObservaciones');

    var ayudaAdopcion = document.getElementById('ayudaAdopcion');
    var ayudaUsuario = document.getElementById('ayudaUsuario');
    var infoVinculo = document.getElementById('infoVinculo');
    var lblGatoVinculado = document.getElementById('lblGatoVinculado');
    var lblAdoptanteVinculado = document.getElementById('lblAdoptanteVinculado');
    var lblFichaGato = document.getElementById('lblFichaGato');

    var btnAgregar = document.getElementById('btnAgregar');
    var btnModificar = document.getElementById('btnModificar');
    var btnEliminar = document.getElementById('btnEliminar');
    var btnLimpiar = document.getElementById('btnLimpiar');
    var badgeModo = document.getElementById('badgeModo');
    var txtModo = document.getElementById('txtModo');
    var txtBuscar = document.getElementById('txtBuscar');
    var btnBorrarBusqueda = document.getElementById('btnBorrarBusqueda');
    var tbody = document.getElementById('tbodySeguimientos');
    var vistaTabla = document.getElementById('vistaTabla');
    var vistaTarjetas = document.getElementById('vistaTarjetas');
    var vistaEstadisticas = document.getElementById('vistaEstadisticas');

    var modalOverlay = document.getElementById('modalOverlay');
    var modalCaja = document.getElementById('modalCaja');
    var modalIcono = document.getElementById('modalIcono');
    var modalTitulo = document.getElementById('modalTitulo');
    var modalMensaje = document.getElementById('modalMensaje');
    var modalBotones = document.getElementById('modalBotones');

    function hoyIso() {
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    if (txtFecha) {
        txtFecha.max = hoyIso();
        if (!txtFecha.value) txtFecha.value = hoyIso();
    }

    function esc(v) {
        return String(v == null ? '' : v)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function escCsv(v) {
        var s = String(v == null ? '' : v).replace(/"/g, '""');
        return '"' + s + '"';
    }

    function norm(v) {
        return String(v || '').trim().toLowerCase();
    }

    function cerrarModal() {
        if (modalOverlay) modalOverlay.classList.remove('abierto');
    }

    function abrirModal(opts) {
        var tipo = opts.tipo || 'ok';
        var titulo = opts.titulo || 'Aviso';
        var mensaje = opts.mensaje || '';
        var botones = opts.botones || [{ texto: 'Aceptar', clase: 'principal', alClick: cerrarModal }];

        if (!modalOverlay || !modalCaja || !modalIcono || !modalTitulo || !modalMensaje || !modalBotones) {
            if (botones[0] && botones[0].alClick) botones[0].alClick();
            return;
        }

        modalCaja.className = 'modal ' + tipo;
        if (tipo === 'error') {
            modalIcono.className = 'fa-solid fa-circle-xmark';
        } else if (tipo === 'warn') {
            modalIcono.className = 'fa-solid fa-triangle-exclamation';
        } else if (tipo === 'info') {
            modalIcono.className = 'fa-solid fa-circle-info';
        } else {
            modalIcono.className = 'fa-solid fa-circle-check';
        }

        modalTitulo.textContent = titulo;
        modalMensaje.textContent = mensaje;
        modalBotones.innerHTML = '';

        botones.forEach(function (b) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = b.texto;
            if (b.clase) btn.className = b.clase;
            btn.addEventListener('click', function () {
                cerrarModal();
                if (typeof b.alClick === 'function') b.alClick();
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

    function mostrarAyudaSelect(el, count, nombreCatalogo) {
        if (!el) return;
        if (count === 0) {
            el.textContent = 'No se encontraron registros en ' + nombreCatalogo + '.';
            el.classList.add('visible');
        } else {
            el.textContent = '';
            el.classList.remove('visible');
        }
    }

    function normalizarAdopcion(a) {
        return {
            id: Number(a.id_adopcion != null ? a.id_adopcion : (a.idAdopcion != null ? a.idAdopcion : (a.id != null ? a.id : a.Id))),
            gato: a.Nombre_Gato || a.nombre_gato || a.nombreGato || a.gato || a.Gato ||
                (a.gatoObj && (a.gatoObj.Nombre || a.gatoObj.nombre)) || '',
            adoptante: a.Nombre_Adoptante || a.nombre_adoptante || a.nombreAdoptante || a.adoptante || a.Adoptante ||
                (a.adoptanteObj && (a.adoptanteObj.Nombre || a.adoptanteObj.nombre)) || ''
        };
    }

    function normalizarUsuario(u) {
        return {
            id: Number(u.Id != null ? u.Id : (u.id != null ? u.id : u.id_usuario)),
            nombre: u.Nombre || u.nombre || u.Nombre_Usuario || u.nombre_usuario || u.nombreUsuario || u.usuario || ''
        };
    }

    function normalizarGato(g) {
        var sexoRaw = String(g.Sexo || g.sexo || '').trim().toUpperCase();
        var sexoTxt = sexoRaw === 'H' ? 'Hembra' : (sexoRaw === 'M' ? 'Macho' : '');
        var estadoBd = g.Estado || g.estado || '';
        var tolerancia = g.ToleranciaSoledad || g.toleranciaSoledad || '';
        var resumen = [sexoTxt, estadoBd ? ('BD: ' + estadoBd) : '', tolerancia ? ('Tol: ' + tolerancia) : '']
            .filter(Boolean)
            .join(' · ');
        return {
            id: Number(g.Id != null ? g.Id : (g.id != null ? g.id : g.id_gato)),
            nombre: g.Nombre || g.nombre || '',
            estadoBd: estadoBd,
            sexo: sexoTxt,
            tolerancia: tolerancia,
            fichaTexto: resumen || 'Registrado'
        };
    }

    function buscarGato(nombreGato) {
        var objetivo = norm(nombreGato);
        if (!objetivo) return null;
        return gatos.find(function (g) {
            return norm(g.nombre) === objetivo;
        }) || null;
    }

    function normalizarSeguimiento(s) {
        var idSeg = Number(
            s.id_seguimiento != null ? s.id_seguimiento :
                (s.idSeguimiento != null ? s.idSeguimiento :
                    (s.IdSeguimiento != null ? s.IdSeguimiento :
                        (s.id != null ? s.id : s.Id)))
        );
        var idAd = Number(
            s.id_adopcion != null ? s.id_adopcion :
                (s.idAdopcion != null ? s.idAdopcion :
                    (s.IdAdopcion != null ? s.IdAdopcion :
                        (s.adopcion && (s.adopcion.id_adopcion || s.adopcion.idAdopcion || s.adopcion.id) || 0)))
        );
        var idUs = Number(
            s.id_usuario != null ? s.id_usuario :
                (s.idUsuario != null ? s.idUsuario :
                    (s.IdUsuario != null ? s.IdUsuario :
                        (s.usuario && (s.usuario.Id || s.usuario.id || s.usuario.id_usuario) || 0)))
        );

        var adMatch = adopciones.find(function (a) { return Number(a.id) === idAd; });
        var usMatch = usuarios.find(function (u) { return Number(u.id) === idUs; });

        var gatoNombre = s.Nombre_Gato || s.nombre_gato || s.nombreGato || s.gato || s.Gato ||
            (s.adopcion && (s.adopcion.Nombre_Gato || s.adopcion.nombre_gato || s.adopcion.nombreGato || s.adopcion.gato)) ||
            (adMatch && adMatch.gato) || 'Sin dato';

        var adoptanteNombre = s.Nombre_Adoptante || s.nombre_adoptante || s.nombreAdoptante || s.adoptante || s.Adoptante ||
            (s.adopcion && (s.adopcion.Nombre_Adoptante || s.adopcion.nombre_adoptante || s.adopcion.nombreAdoptante || s.adopcion.adoptante)) ||
            (adMatch && adMatch.adoptante) || 'Sin dato';

        var responsableNombre = s.Nombre_Responsable || s.nombre_responsable || s.nombreResponsable ||
            s.responsable || s.Responsable || s.Nombre_Usuario || s.NombreUsuario || s.nombre_usuario || s.nombreUsuario ||
            (typeof s.usuario === 'string' ? s.usuario : '') ||
            (s.usuario && (s.usuario.Nombre || s.usuario.nombre || s.usuario.Nombre_Usuario || s.usuario.nombreUsuario)) ||
            (usMatch && usMatch.nombre) || 'Sin asignar';

        var gatoMatch = buscarGato(gatoNombre);

        return {
            id: idSeg,
            idAdopcion: idAd,
            idUsuario: idUs,
            gato: gatoNombre,
            fichaGato: gatoMatch ? gatoMatch.fichaTexto : 'No vinculada',
            adoptante: adoptanteNombre,
            responsable: responsableNombre,
            fecha: String(s.Fecha || s.fecha || hoyIso()).slice(0, 10),
            tipo: s.Tipo_Seguimiento || s.TipoSeguimiento || s.tipo_seguimiento || s.tipoSeguimiento || s.tipo || s.Tipo || 'Llamada',
            estado: s.Estado_Gato || s.EstadoGato || s.estado_gato || s.estadoGato || s.estado || s.Estado || 'Excelente',
            observaciones: s.Observaciones || s.observaciones || ''
        };
    }

    function enriquecerSeguimientos(lista) {
        return lista.map(function (item) {
            var adMatch = adopciones.find(function (a) { return Number(a.id) === Number(item.idAdopcion); });
            var usMatch = usuarios.find(function (u) { return Number(u.id) === Number(item.idUsuario); });
            var nombreGato = (item.gato && item.gato !== 'Sin dato') ? item.gato : ((adMatch && adMatch.gato) || 'Sin dato');
            var gatoMatch = buscarGato(nombreGato);

            return Object.assign({}, item, {
                gato: nombreGato,
                fichaGato: gatoMatch ? gatoMatch.fichaTexto : (item.fichaGato || 'No vinculada'),
                adoptante: (item.adoptante && item.adoptante !== 'Sin dato') ? item.adoptante : ((adMatch && adMatch.adoptante) || 'Sin dato'),
                responsable: (item.responsable && item.responsable !== 'Sin asignar') ? item.responsable : ((usMatch && usMatch.nombre) || 'Sin asignar')
            });
        });
    }

    function actualizarInfoVinculo() {
        if (!infoVinculo || !selAdopcion) return;
        var idAd = Number(selAdopcion.value);
        if (!idAd) {
            infoVinculo.classList.remove('visible');
            return;
        }
        var ad = adopciones.find(function (a) { return Number(a.id) === idAd; });
        var gatoNom = ad && ad.gato ? ad.gato : ('Adopción #' + idAd);
        var adopNom = ad && ad.adoptante ? ad.adoptante : 'No especificado';
        var gatoMatch = buscarGato(gatoNom);

        if (lblGatoVinculado) lblGatoVinculado.textContent = gatoNom;
        if (lblAdoptanteVinculado) lblAdoptanteVinculado.textContent = adopNom;
        if (lblFichaGato) {
            lblFichaGato.textContent = gatoMatch
                ? ('ID #' + gatoMatch.id + ' · ' + gatoMatch.fichaTexto)
                : 'Sin coincidencia en dbo.Gatos';
        }
        infoVinculo.classList.add('visible');
    }

    function poblarAdopciones() {
        if (!selAdopcion) return;
        var valorPrevio = selAdopcion.value;
        var ordenadas = adopciones.slice().sort(function (a, b) {
            return Number(a.id) - Number(b.id);
        });

        selAdopcion.innerHTML = '<option value="">Selecciona una adopción...</option>' +
            ordenadas.map(function (a) {
                var partes = ['Adopción #' + a.id];
                if (a.adoptante) partes.push(a.adoptante);
                if (a.gato) partes.push(a.gato);
                return '<option value="' + esc(a.id) + '">' + esc(partes.join(' - ')) + '</option>';
            }).join('');

        if (valorPrevio) selAdopcion.value = valorPrevio;
        mostrarAyudaSelect(ayudaAdopcion, ordenadas.length, 'dbo.Adopciones');
        actualizarInfoVinculo();
    }

    function poblarUsuarios() {
        if (!selUsuario) return;
        var valorPrevio = selUsuario.value;
        var ordenados = usuarios.slice().sort(function (a, b) {
            return Number(a.id) - Number(b.id);
        });

        selUsuario.innerHTML = '<option value="">Selecciona un usuario responsable...</option>' +
            ordenados.map(function (u) {
                return '<option value="' + esc(u.id) + '">' + esc(u.nombre || ('Usuario #' + u.id)) + '</option>';
            }).join('');

        if (valorPrevio) selUsuario.value = valorPrevio;
        mostrarAyudaSelect(ayudaUsuario, ordenados.length, 'dbo.Usuarios');
    }

    function cargarCatalogos() {
        var reqAdopciones = fetch(API_ADOPCIONES)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                adopciones = Array.isArray(data) ? data.map(normalizarAdopcion) : [];
                poblarAdopciones();
            })
            .catch(function () {
                adopciones = [];
                poblarAdopciones();
            });

        var reqUsuarios = fetch(API_USUARIOS)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                usuarios = Array.isArray(data) ? data.map(normalizarUsuario) : [];
                poblarUsuarios();
            })
            .catch(function () {
                usuarios = [];
                poblarUsuarios();
            });

        var reqGatos = fetch(API_GATOS)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                gatos = Array.isArray(data) ? data.map(normalizarGato) : [];
            })
            .catch(function () {
                gatos = [];
            });

        Promise.all([reqAdopciones, reqUsuarios, reqGatos]).then(function () {
            if (seguimientos.length) {
                seguimientos = enriquecerSeguimientos(seguimientos);
                renderTodo();
            } else {
                actualizarInfoVinculo();
            }
        });
    }

    function cargarSeguimientos() {
        fetch(API_SEGUIMIENTOS)
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (data) {
                var lista = Array.isArray(data) ? data.map(normalizarSeguimiento) : [];
                seguimientos = enriquecerSeguimientos(lista);
                renderTodo();
            })
            .catch(function () {
                seguimientos = [];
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

        if (!selAdopcion.value) {
            document.getElementById('grpAdopcion').classList.add('invalido');
            valido = false;
        }
        if (!selUsuario.value) {
            document.getElementById('grpUsuario').classList.add('invalido');
            valido = false;
        }
        if (!txtFecha.value || txtFecha.value > hoyIso()) {
            document.getElementById('grpFecha').classList.add('invalido');
            valido = false;
        }
        if (!selTipo.value) {
            document.getElementById('grpTipo').classList.add('invalido');
            valido = false;
        }
        if (!selEstado.value) {
            document.getElementById('grpEstado').classList.add('invalido');
            valido = false;
        }
        if (txtObservaciones.value.length > 500) {
            document.getElementById('grpObservaciones').classList.add('invalido');
            valido = false;
        }

        return valido;
    }

    function resetearCampos(mostrarModalInfo) {
        seleccionadoId = null;
        if (txtId) txtId.value = '';
        if (selAdopcion) selAdopcion.value = '';
        if (selUsuario) selUsuario.value = '';
        if (txtFecha) txtFecha.value = hoyIso();
        if (selTipo) selTipo.value = '';
        if (selEstado) selEstado.value = '';
        if (txtObservaciones) txtObservaciones.value = '';
        limpiarErrores();
        actualizarInfoVinculo();
        if (btnModificar) btnModificar.disabled = true;
        if (btnEliminar) btnEliminar.disabled = true;
        if (badgeModo) badgeModo.classList.remove('editando');
        if (txtModo) txtModo.textContent = 'Nuevo registro';
        renderTodo();

        if (mostrarModalInfo) {
            abrirModal({
                tipo: 'ok',
                titulo: 'Formulario limpio',
                mensaje: 'Se restablecieron los campos del formulario para registrar un nuevo seguimiento.'
            });
        }
    }

    function seleccionar(item) {
        seleccionadoId = item.id;
        if (txtId) txtId.value = item.id;
        if (selAdopcion) selAdopcion.value = String(item.idAdopcion || '');
        if (selUsuario) selUsuario.value = String(item.idUsuario || '');
        if (txtFecha) txtFecha.value = item.fecha;
        if (selTipo) selTipo.value = item.tipo;
        if (selEstado) selEstado.value = item.estado;
        if (txtObservaciones) txtObservaciones.value = item.observaciones || '';
        limpiarErrores();
        actualizarInfoVinculo();
        if (btnModificar) btnModificar.disabled = false;
        if (btnEliminar) btnEliminar.disabled = false;
        if (badgeModo) badgeModo.classList.add('editando');
        if (txtModo) txtModo.textContent = 'Editando #' + item.id;
        renderTodo();
    }

    function claseEstado(estado) {
        var e = norm(estado);
        if (e.indexOf('excelente') !== -1) return 'etq ok';
        if (e.indexOf('requiere') !== -1 || e.indexOf('atención') !== -1 || e.indexOf('atencion') !== -1) return 'etq err';
        if (e.indexOf('regular') !== -1) return 'etq warn';
        return 'etq info';
    }

    function iniciales(nombre) {
        var partes = String(nombre || 'SG').trim().split(/\s+/);
        return ((partes[0] && partes[0][0]) || '') + ((partes[1] && partes[1][0]) || '') || 'SG';
    }

    function actualizarResumen() {
        var total = seguimientos.length;
        var excelente = seguimientos.filter(function (s) {
            return norm(s.estado).indexOf('excelente') !== -1;
        }).length;
        var atencion = seguimientos.filter(function (s) {
            var e = norm(s.estado);
            return e.indexOf('regular') !== -1 || e.indexOf('requiere') !== -1 || e.indexOf('atención') !== -1 || e.indexOf('atencion') !== -1;
        }).length;
        var visitas = seguimientos.filter(function (s) {
            var t = norm(s.tipo);
            return t.indexOf('visita') !== -1 || t.indexOf('veterinario') !== -1;
        }).length;

        var elTotal = document.getElementById('statTotal');
        var elExcelente = document.getElementById('statExcelente');
        var elAtencion = document.getElementById('statAtencion');
        var elVisitas = document.getElementById('statVisitas');

        if (elTotal) elTotal.textContent = total;
        if (elExcelente) elExcelente.textContent = excelente;
        if (elAtencion) elAtencion.textContent = atencion;
        if (elVisitas) elVisitas.textContent = visitas;
    }

    function obtenerFiltrados() {
        var q = norm(txtBuscar && txtBuscar.value ? txtBuscar.value : '');

        return seguimientos
            .filter(function (s) {
                var e = norm(s.estado);
                var t = norm(s.tipo);

                if (filtroActual === 'excelente' && e.indexOf('excelente') === -1) return false;
                if (filtroActual === 'regular' && e.indexOf('regular') === -1) return false;
                if (filtroActual === 'requiere' && e.indexOf('requiere') === -1 && e.indexOf('atención') === -1 && e.indexOf('atencion') === -1) return false;
                if (filtroActual === 'atencion' && e.indexOf('regular') === -1 && e.indexOf('requiere') === -1 && e.indexOf('atención') === -1 && e.indexOf('atencion') === -1) return false;
                if (filtroActual === 'llamada' && t.indexOf('llamada') === -1) return false;
                if (filtroActual === 'visita' && t.indexOf('visita') === -1 && t.indexOf('veterinario') === -1) return false;
                if (filtroActual === 'veterinario' && t.indexOf('veterinario') === -1) return false;

                if (!q) return true;
                return [s.id, s.idAdopcion, s.gato, s.fichaGato, s.adoptante, s.responsable, s.fecha, s.tipo, s.estado, s.observaciones]
                    .join(' ')
                    .toLowerCase()
                    .indexOf(q) !== -1;
            })
            .sort(function (a, b) {
                return Number(a.id) - Number(b.id);
            });
    }

    function renderTabla(lista) {
        if (!tbody) return;
        if (!lista.length) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:28px;color:rgba(255,255,255,.72);">No hay seguimientos registrados con este filtro.</td></tr>';
            return;
        }

        tbody.innerHTML = lista.map(function (s) {
            var sel = Number(s.id) === Number(seleccionadoId) ? ' fila sel' : ' fila';
            return '<tr class="' + sel + '" data-id="' + s.id + '">' +
                '<td><span class="id-num">#' + esc(s.id) + '</span></td>' +
                '<td><div class="celda-usuario"><div class="av">' + esc(iniciales(s.gato)) + '</div><strong>' + esc(s.gato) + '</strong></div></td>' +
                '<td><span class="suave">' + esc(s.fichaGato || 'No vinculada') + '</span></td>' +
                '<td>' + esc(s.adoptante) + '</td>' +
                '<td><span class="suave">' + esc(s.responsable || 'Sin asignar') + '</span></td>' +
                '<td>' + esc(s.fecha) + '</td>' +
                '<td><span class="etq info">' + esc(s.tipo) + '</span></td>' +
                '<td><span class="' + claseEstado(s.estado) + '">' + esc(s.estado) + '</span></td>' +
                '<td><span class="suave">' + esc(s.observaciones || 'Sin observaciones') + '</span></td>' +
                '</tr>';
        }).join('');

        tbody.querySelectorAll('tr[data-id]').forEach(function (tr) {
            tr.addEventListener('click', function () {
                var id = Number(tr.getAttribute('data-id'));
                var item = seguimientos.find(function (x) { return Number(x.id) === id; });
                if (item) seleccionar(item);
            });
        });
    }

    function renderTarjetas(lista) {
        if (!vistaTarjetas) return;
        if (!lista.length) {
            vistaTarjetas.innerHTML = '<div class="vacio"><i class="fa-solid fa-clipboard-check"></i><h3>Sin resultados</h3><p>No hay seguimientos que coincidan con el filtro.</p></div>';
            return;
        }

        vistaTarjetas.innerHTML = lista.map(function (s) {
            var sel = Number(s.id) === Number(seleccionadoId) ? ' card-med sel' : ' card-med';
            return '<article class="' + sel + '" data-id="' + s.id + '">' +
                '<div class="card-med-top"><strong>#' + esc(s.id) + ' · ' + esc(s.gato) + '</strong><span class="' + claseEstado(s.estado) + '">' + esc(s.estado) + '</span></div>' +
                '<div class="card-med-desc">' +
                '<div><strong>Adoptante:</strong> ' + esc(s.adoptante) + '</div>' +
                '<div><strong>Ficha Gatos:</strong> ' + esc(s.fichaGato || 'No vinculada') + '</div>' +
                '<div><strong>Responsable:</strong> ' + esc(s.responsable || 'Sin asignar') + '</div>' +
                '<div><strong>Tipo:</strong> ' + esc(s.tipo) + ' · <strong>Fecha:</strong> ' + esc(s.fecha) + '</div>' +
                '<div style="margin-top:6px;">' + esc(s.observaciones || 'Sin observaciones') + '</div>' +
                '</div>' +
                '<div class="card-med-foot"><span>Adopción #' + esc(s.idAdopcion) + '</span><span>Clic para editar</span></div>' +
                '</article>';
        }).join('');

        vistaTarjetas.querySelectorAll('[data-id]').forEach(function (card) {
            card.addEventListener('click', function () {
                var id = Number(card.getAttribute('data-id'));
                var item = seguimientos.find(function (x) { return Number(x.id) === id; });
                if (item) seleccionar(item);
            });
        });
    }

    function renderBarras(titulo, icono, mapa, total) {
        var entradas = Object.keys(mapa).map(function (k) {
            return { etiqueta: k, cantidad: mapa[k] };
        }).sort(function (a, b) {
            return b.cantidad - a.cantidad;
        });

        var htmlItems = entradas.length ? entradas.map(function (item) {
            var pct = total > 0 ? Math.round((item.cantidad / total) * 100) : 0;
            return '<div class="barra-item">' +
                '<div class="barra-info"><span>' + esc(item.etiqueta) + '</span><strong>' + item.cantidad + ' (' + pct + '%)</strong></div>' +
                '<div class="barra-pista"><div class="barra-relleno" style="width:' + pct + '%"></div></div>' +
                '</div>';
        }).join('') : '<p class="nd">Sin datos disponibles.</p>';

        return '<div class="bloque-stat"><h3><i class="' + icono + '"></i> ' + esc(titulo) + '</h3>' + htmlItems + '</div>';
    }

    function renderEstadisticas(lista) {
        if (!vistaEstadisticas) return;
        var total = lista.length;
        var porEstado = {};
        var porTipo = {};
        var porResponsable = {};

        lista.forEach(function (s) {
            var est = s.estado || 'Sin estado';
            var tip = s.tipo || 'Sin tipo';
            var resp = s.responsable || 'Sin asignar';
            porEstado[est] = (porEstado[est] || 0) + 1;
            porTipo[tip] = (porTipo[tip] || 0) + 1;
            porResponsable[resp] = (porResponsable[resp] || 0) + 1;
        });

        vistaEstadisticas.innerHTML =
            renderBarras('Por estado del gato', 'fa-solid fa-heart-pulse', porEstado, total) +
            renderBarras('Por tipo de seguimiento', 'fa-solid fa-clipboard-check', porTipo, total) +
            renderBarras('Por usuario responsable', 'fa-solid fa-user-check', porResponsable, total);
    }

    function renderTodo() {
        actualizarResumen();
        var lista = obtenerFiltrados();
        var lblCant = document.getElementById('lblCantMostrada');
        if (lblCant) lblCant.textContent = lista.length;

        if (vistaTabla) vistaTabla.classList.toggle('oculto', vistaActual !== 'tabla');
        if (vistaTarjetas) vistaTarjetas.classList.toggle('oculto', vistaActual !== 'tarjetas');
        if (vistaEstadisticas) vistaEstadisticas.classList.toggle('oculto', vistaActual !== 'estadisticas');

        renderTabla(lista);
        renderTarjetas(lista);
        renderEstadisticas(lista);
    }

    function construirPayload() {
        var idAd = Number(selAdopcion.value);
        var idUs = Number(selUsuario.value);
        var fechaVal = txtFecha.value;
        var tipoVal = selTipo.value;
        var estadoVal = selEstado.value;
        var obsVal = txtObservaciones.value.trim() || null;

        return {
            IdAdopcion: idAd,
            IdUsuario: idUs,
            Fecha: fechaVal,
            TipoSeguimiento: tipoVal,
            EstadoGato: estadoVal,
            Observaciones: obsVal,
            id_adopcion: idAd,
            id_usuario: idUs,
            Tipo_Seguimiento: tipoVal,
            Estado_Gato: estadoVal,
            observaciones: obsVal
        };
    }

    function leerErrorRespuesta(r, mensajePorDefecto) {
        return r.text().then(function (texto) {
            if (!texto) return mensajePorDefecto;
            try {
                var obj = JSON.parse(texto);
                if (obj && obj.mensaje) return obj.mensaje;
                if (obj && obj.title) return obj.title;
                if (obj && obj.errors) {
                    var claves = Object.keys(obj.errors);
                    if (claves.length && Array.isArray(obj.errors[claves[0]]) && obj.errors[claves[0]].length) {
                        return obj.errors[claves[0]][0];
                    }
                }
            } catch (_) {
                // Texto plano
            }
            return texto.length > 220 ? mensajePorDefecto : texto;
        }).catch(function () {
            return mensajePorDefecto;
        });
    }

    if (selAdopcion) {
        selAdopcion.addEventListener('change', actualizarInfoVinculo);
    }

    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            if (cargando) return;
            if (!validarFormulario()) {
                abrirModal({
                    tipo: 'error',
                    titulo: 'Campos incompletos',
                    mensaje: 'Completa todos los campos obligatorios antes de registrar el seguimiento.'
                });
                return;
            }

            setCargando(true);
            fetch(API_SEGUIMIENTOS, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(construirPayload())
            })
                .then(function (r) {
                    if (!r.ok) {
                        return leerErrorRespuesta(r, 'No se pudo registrar el seguimiento en el servidor.')
                            .then(function (msg) { throw new Error(msg); });
                    }
                    return r.json().catch(function () { return {}; });
                })
                .then(function () {
                    setCargando(false);
                    resetearCampos(false);
                    cargarSeguimientos();
                    abrirModal({
                        tipo: 'ok',
                        titulo: 'Seguimiento agregado',
                        mensaje: 'El seguimiento post-adopción se guardó correctamente en la base de datos.'
                    });
                })
                .catch(function (err) {
                    setCargando(false);
                    abrirModal({
                        tipo: 'error',
                        titulo: 'Error al guardar',
                        mensaje: (err && err.message) || 'No se pudo registrar el seguimiento en el servidor.'
                    });
                });
        });
    }

    if (btnModificar) {
        btnModificar.addEventListener('click', function () {
            if (!seleccionadoId || cargando || !validarFormulario()) return;
            var idEdit = Number(seleccionadoId);
            var payload = construirPayload();
            payload.IdSeguimiento = idEdit;
            payload.id_seguimiento = idEdit;

            setCargando(true);
            fetch(API_SEGUIMIENTOS + '/' + idEdit, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
                .then(function (r) {
                    if (!r.ok) {
                        return leerErrorRespuesta(r, 'No se pudieron guardar los cambios en el servidor.')
                            .then(function (msg) { throw new Error(msg); });
                    }
                    return r.json().catch(function () { return {}; });
                })
                .then(function () {
                    setCargando(false);
                    cargarSeguimientos();
                    abrirModal({
                        tipo: 'ok',
                        titulo: 'Seguimiento modificado',
                        mensaje: 'Los cambios del seguimiento #' + idEdit + ' se guardaron correctamente.'
                    });
                })
                .catch(function (err) {
                    setCargando(false);
                    abrirModal({
                        tipo: 'error',
                        titulo: 'Error al modificar',
                        mensaje: (err && err.message) || 'No se pudieron guardar los cambios en el servidor.'
                    });
                });
        });
    }

    if (btnEliminar) {
        btnEliminar.addEventListener('click', function () {
            if (!seleccionadoId || cargando) return;
            var idBorrar = Number(seleccionadoId);

            abrirModal({
                tipo: 'warn',
                titulo: 'Eliminar seguimiento',
                mensaje: '¿Seguro que deseas eliminar el seguimiento #' + idBorrar + '?',
                botones: [
                    { texto: 'Cancelar', clase: '' },
                    {
                        texto: 'Eliminar',
                        clase: 'peligro',
                        alClick: function () {
                            setCargando(true);
                            fetch(API_SEGUIMIENTOS + '/' + idBorrar, { method: 'DELETE' })
                                .then(function (r) {
                                    if (!r.ok) {
                                        return leerErrorRespuesta(r, 'No se pudo eliminar el seguimiento en el servidor.')
                                            .then(function (msg) { throw new Error(msg); });
                                    }
                                    return r.json().catch(function () { return {}; });
                                })
                                .then(function () {
                                    setCargando(false);
                                    resetearCampos(false);
                                    cargarSeguimientos();
                                    abrirModal({
                                        tipo: 'ok',
                                        titulo: 'Seguimiento eliminado',
                                        mensaje: 'El seguimiento #' + idBorrar + ' fue eliminado correctamente.'
                                    });
                                })
                                .catch(function (err) {
                                    setCargando(false);
                                    abrirModal({
                                        tipo: 'error',
                                        titulo: 'Error al eliminar',
                                        mensaje: (err && err.message) || 'No se pudo eliminar el seguimiento en el servidor.'
                                    });
                                });
                        }
                    }
                ]
            });
        });
    }

    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', function () {
            resetearCampos(true);
        });
    }

    if (txtBuscar) {
        txtBuscar.addEventListener('input', function () {
            if (btnBorrarBusqueda) {
                btnBorrarBusqueda.classList.toggle('visible', txtBuscar.value.length > 0);
            }
            renderTodo();
        });
    }

    if (btnBorrarBusqueda) {
        btnBorrarBusqueda.addEventListener('click', function () {
            txtBuscar.value = '';
            btnBorrarBusqueda.classList.remove('visible');
            renderTodo();
        });
    }

    function aplicarFiltro(nuevoFiltro) {
        filtroActual = nuevoFiltro || 'todos';
        document.querySelectorAll('.chip[data-filtro]').forEach(function (ch) {
            ch.classList.toggle('activo', ch.getAttribute('data-filtro') === filtroActual);
        });
        document.querySelectorAll('.stat[data-filtro]').forEach(function (st) {
            st.classList.toggle('activo', st.getAttribute('data-filtro') === filtroActual);
        });
        renderTodo();
    }

    document.querySelectorAll('.chip[data-filtro]').forEach(function (ch) {
        ch.addEventListener('click', function () {
            aplicarFiltro(ch.getAttribute('data-filtro'));
        });
    });

    document.querySelectorAll('.stat[data-filtro]').forEach(function (st) {
        st.addEventListener('click', function () {
            aplicarFiltro(st.getAttribute('data-filtro'));
        });
    });

    document.querySelectorAll('.btn-vista[data-vista]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            vistaActual = btn.getAttribute('data-vista') || 'tabla';
            document.querySelectorAll('.btn-vista[data-vista]').forEach(function (b) {
                b.classList.toggle('activo', b === btn);
            });
            renderTodo();
        });
    });

    var btnExportWhatsApp = document.getElementById('btnExportWhatsApp');
    var btnExportPDF = document.getElementById('btnExportPDF');
    var btnExportExcel = document.getElementById('btnExportExcel');

    if (btnExportWhatsApp) {
        btnExportWhatsApp.addEventListener('click', function () {
            var lista = obtenerFiltrados();
            if (!lista.length) {
                abrirModal({ tipo: 'warn', titulo: 'Sin datos', mensaje: 'No hay registros para compartir en WhatsApp.' });
                return;
            }
            var lineas = ['*Seguimientos Post-Adopción - Adopta Amor* (' + lista.length + ')'];
            lista.slice(0, 15).forEach(function (s) {
                lineas.push('• #' + s.id + ' | ' + s.gato + ' (' + s.estado + ') - ' + s.tipo + ' [' + s.fecha + ']');
            });
            window.open('https://wa.me/?text=' + encodeURIComponent(lineas.join('\n')), '_blank');
        });
    }

    if (btnExportExcel) {
        btnExportExcel.addEventListener('click', function () {
            var lista = obtenerFiltrados();
            if (!lista.length) {
                abrirModal({ tipo: 'warn', titulo: 'Sin datos', mensaje: 'No hay registros para exportar a Excel/CSV.' });
                return;
            }
            var encabezados = ['ID', 'Gato', 'Ficha Gatos', 'Adoptante', 'Responsable', 'Fecha', 'Tipo', 'Estado', 'Observaciones'];
            var filas = lista.map(function (s) {
                return [s.id, s.gato, s.fichaGato, s.adoptante, s.responsable, s.fecha, s.tipo, s.estado, s.observaciones || '']
                    .map(escCsv).join(',');
            });
            var csv = '\uFEFF' + [encabezados.map(escCsv).join(',')].concat(filas).join('\n');
            var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = 'seguimientos-post-adopcion.csv';
            a.click();
            URL.revokeObjectURL(url);
        });
    }

    if (btnExportPDF) {
        btnExportPDF.addEventListener('click', function () {
            var lista = obtenerFiltrados();
            if (!lista.length) {
                abrirModal({ tipo: 'warn', titulo: 'Sin datos', mensaje: 'No hay registros para exportar a PDF.' });
                return;
            }
            if (!window.jspdf || !window.jspdf.jsPDF) {
                abrirModal({ tipo: 'error', titulo: 'PDF no disponible', mensaje: 'No se cargó la librería jsPDF.' });
                return;
            }
            var doc = new window.jspdf.jsPDF({ orientation: 'landscape' });
            doc.setFontSize(14);
            doc.text('Seguimientos Post-Adopción - Adopta Amor', 14, 15);
            doc.autoTable({
                startY: 22,
                head: [['ID', 'Gato', 'Ficha Gatos', 'Adoptante', 'Responsable', 'Fecha', 'Tipo', 'Estado', 'Observaciones']],
                body: lista.map(function (s) {
                    return [s.id, s.gato, s.fichaGato, s.adoptante, s.responsable, s.fecha, s.tipo, s.estado, s.observaciones || ''];
                })
            });
            doc.save('seguimientos-post-adopcion.pdf');
        });
    }

    cargarCatalogos();
    cargarSeguimientos();
});