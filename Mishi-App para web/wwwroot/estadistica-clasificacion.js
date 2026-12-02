// Estadística y clasificación felina
// 4 Tablas:
// 1) Gatos (Id, Nombre, Estado, id_raza, id_reporte, Fecha_Nacimiento, Sexo)
// 2) Raza (id_raza, Nombre, Descripcion)
// 3) Reportes_Calle (id_reporte, Direccion, Cantidad_Gatos, Fecha_Reporte, Estado)
// 4) Gato_Vacuna (id_gato_vacuna, id_gato, id_vacuna, Fecha_Aplicacion, Proxima_Dosis)

document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    const API = '/api/EstadisticaFelina';
    const FECHA_MIN = '2000-01-01';
    const ESTADOS_VALIDOS = ['Disponible', 'En proceso', 'Adoptado', 'En tratamiento'];
    const $ = id => document.getElementById(id);

    let lista = [];
    let razasMap = {};
    let reportesMap = {};
    let vacunasMap = {};
    let seleccionado = null;
    let filtro = 'todos';
    let vistaActual = 'tabla';
    let ocupado = false;

    // -----------------------------------------
    // FUNCIONES GENERALES
    // -----------------------------------------

    function esc(valor) {
        const elemento = document.createElement('div');
        elemento.textContent = valor == null ? '' : String(valor);
        return elemento.innerHTML.replace(/"/g, '&quot;');
    }

    function normalizarTexto(valor) {
        return String(valor || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
    }

    function hoy() {
        const fecha = new Date();

        return fecha.getFullYear() + '-' +
            String(fecha.getMonth() + 1).padStart(2, '0') + '-' +
            String(fecha.getDate()).padStart(2, '0');
    }

    function fechaCorta(valor) {
        return valor ? String(valor).substring(0, 10) : '';
    }

    function fechaBonita(valor) {
        const partes = fechaCorta(valor).split('-');

        if (partes.length !== 3) return '';

        return partes[2] + '/' + partes[1] + '/' + partes[0];
    }

    function validarFechaEstricto(valor) {
        const str = String(valor || '').trim();
        if (!str) return { valida: true, fechaISO: null };

        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
        if (!match) return { valida: false, motivo: 'formato' };

        const anio = Number(match[1]);
        const mes = Number(match[2]);
        const dia = Number(match[3]);
        const fechaObj = new Date(Date.UTC(anio, mes - 1, dia));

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

    function calcularEtapaEdad(fechaNac) {
        const corta = fechaCorta(fechaNac);
        if (!corta) return { etapa: 'Edad N/D', detalle: 'Sin fecha nac.' };

        const nac = new Date(corta + 'T00:00:00');
        const actual = new Date();
        const meses = (actual.getFullYear() - nac.getFullYear()) * 12 + (actual.getMonth() - nac.getMonth());

        if (meses < 0) return { etapa: 'Edad N/D', detalle: fechaBonita(corta) };
        if (meses < 6) return { etapa: 'Cachorro', detalle: meses + (meses === 1 ? ' mes' : ' meses') };
        if (meses < 12) return { etapa: 'Juvenil', detalle: meses + ' meses' };

        const anios = Math.floor(meses / 12);
        if (anios >= 7) return { etapa: 'Senior', detalle: anios + ' años' };
        return { etapa: 'Adulto', detalle: anios + (anios === 1 ? ' año' : ' años') };
    }

    function textoSexo(sexo) {
        if (sexo === 'H') return 'Hembra';
        if (sexo === 'M') return 'Macho';
        return 'Sin especificar';
    }

    function claseEstado(estado) {
        if (estado === 'Disponible') return 'ok';
        if (estado === 'Adoptado') return 'info';
        if (estado === 'En proceso') return 'warn';
        if (estado === 'En tratamiento') return 'err';
        return '';
    }

    // -----------------------------------------
    // CONEXIÓN CON EL CONTROLLER
    // -----------------------------------------

    async function llamar(metodo, url, cuerpo) {
        const opciones = {
            method: metodo,
            headers: {}
        };

        if (cuerpo !== undefined) {
            opciones.headers['Content-Type'] = 'application/json';
            opciones.body = JSON.stringify(cuerpo);
        }

        const respuesta = await fetch(url, opciones);
        const texto = await respuesta.text();

        let datos = null;

        try {
            datos = texto ? JSON.parse(texto) : null;
        } catch (error) {
            datos = null;
        }

        return {
            ok: respuesta.ok,
            status: respuesta.status,
            datos: datos,
            texto: texto
        };
    }

    function mensajeError(respuesta) {
        const datos = respuesta.datos;

        if (datos) {
            if (typeof datos === 'string') return datos;

            if (datos.mensaje) return datos.mensaje;
            if (datos.message) return datos.message;
            if (datos.detail) return datos.detail;

            if (datos.errors) {
                return Object.values(datos.errors).flat().join(' ');
            }

            if (datos.title) return datos.title;
        }

        if (respuesta.status === 404) {
            return 'No se encontró la ruta ' + API +
                '. Verifica que EstadisticaFelinaController esté en el proyecto.';
        }

        if (respuesta.status === 405) {
            return 'El servidor no permite esta operación. Revisa el método del controller.';
        }

        if (respuesta.texto && respuesta.texto.length < 300 &&
            respuesta.texto.charAt(0) !== '<') {
            return respuesta.texto;
        }

        return 'El servidor respondió con el error ' + respuesta.status + '.';
    }

    // -----------------------------------------
    // VENTANAS MODALES
    // -----------------------------------------

    const ICONOS = {
        ok: 'fa-circle-check',
        error: 'fa-circle-xmark',
        warn: 'fa-triangle-exclamation',
        info: 'fa-circle-question'
    };

    function cerrarModal() {
        $('modalOverlay').classList.remove('abierto');
    }

    function modal(tipo, titulo, mensaje, botones) {
        $('modalCaja').className = 'modal ' + tipo;
        $('modalIcono').className = 'fa-solid ' + ICONOS[tipo];
        $('modalTitulo').textContent = titulo;
        $('modalMensaje').textContent = mensaje;

        const contenedor = $('modalBotones');
        contenedor.innerHTML = '';

        const opciones = botones || [
            {
                texto: 'Aceptar',
                clase: 'principal',
                accion: cerrarModal
            }
        ];

        opciones.forEach(function (opcion) {
            const boton = document.createElement('button');

            boton.type = 'button';
            boton.textContent = opcion.texto;

            if (opcion.clase) {
                boton.className = opcion.clase;
            }

            boton.addEventListener('click', opcion.accion);

            contenedor.appendChild(boton);
        });

        $('modalOverlay').classList.add('abierto');

        const primero =
            contenedor.querySelector('.principal') ||
            contenedor.querySelector('.peligro') ||
            contenedor.querySelector('button');

        if (primero) primero.focus();
    }

    function confirmar(tipo, titulo, mensaje, textoSi, claseSi, accion) {
        modal(tipo, titulo, mensaje, [
            {
                texto: 'Cancelar',
                accion: cerrarModal
            },
            {
                texto: textoSi,
                clase: claseSi,
                accion: function () {
                    cerrarModal();
                    accion();
                }
            }
        ]);
    }

    $('modalOverlay').addEventListener('click', function (e) {
        if (e.target === $('modalOverlay')) {
            cerrarModal();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (
            e.key === 'Escape' &&
            $('modalOverlay').classList.contains('abierto')
        ) {
            cerrarModal();
        }
    });

    // -----------------------------------------
    // MENÚ RESPONSIVE
    // -----------------------------------------

    if ($('navToggle')) {
        $('navToggle').addEventListener('click', function () {
            $('navMenu').classList.toggle('abierto');
        });
    }

    // -----------------------------------------
    // CARGAR RAZAS, REPORTES Y VACUNAS (TABLAS 2, 3 Y 4)
    // -----------------------------------------

    function llenarRazas(razas) {
        const select = $('selRaza');
        const valorActual = select.value;
        razasMap = {};

        select.innerHTML = '<option value="">Sin raza asignada / Mestizo</option>';

        razas.forEach(function (raza) {
            const id = raza.idRaza ?? raza.IdRaza ?? raza.id_raza ?? raza.id ?? raza.Id;
            const nombre = raza.nombre ?? raza.Nombre ?? ('Raza #' + id);
            razasMap[String(id)] = nombre;

            const opcion = document.createElement('option');
            opcion.value = id;
            opcion.textContent = nombre;
            select.appendChild(opcion);
        });

        if (valorActual && razasMap[String(valorActual)]) {
            select.value = valorActual;
        }

        $('ayudaRaza').classList.toggle('visible', razas.length === 0);
        if (razas.length === 0) {
            $('ayudaRaza').textContent = 'Aún no hay razas registradas en la tabla Raza.';
        }
    }

    async function cargarRazas() {
        try {
            const respuesta = await llamar('GET', API + '/razas');
            if (!respuesta.ok || !Array.isArray(respuesta.datos)) {
                throw new Error(mensajeError(respuesta));
            }
            llenarRazas(respuesta.datos);
        } catch (error) {
            $('selRaza').innerHTML = '<option value="">No se pudieron cargar las razas</option>';
            $('ayudaRaza').textContent = error.message || 'Error al cargar razas.';
            $('ayudaRaza').classList.add('visible');
        }
    }

    function llenarReportes(reportes) {
        const select = $('selReporte');
        const valorActual = select.value;
        reportesMap = {};

        select.innerHTML = '<option value="">Sin reporte de calle asociado</option>';

        reportes.forEach(function (rep) {
            const id = rep.idReporte ?? rep.IdReporte ?? rep.id_reporte ?? rep.id ?? rep.Id;
            const dir = rep.direccion ?? rep.Direccion ?? 'Sin dirección';
            const fecha = fechaBonita(rep.fechaReporte ?? rep.FechaReporte ?? rep.Fecha_Reporte);
            const etiqueta = '#' + id + ' - ' + dir + (fecha ? ' (' + fecha + ')' : '');

            reportesMap[String(id)] = etiqueta;

            const opcion = document.createElement('option');
            opcion.value = id;
            opcion.textContent = etiqueta;
            select.appendChild(opcion);
        });

        if (valorActual && reportesMap[String(valorActual)]) {
            select.value = valorActual;
        }

        $('ayudaReporte').classList.toggle('visible', reportes.length === 0);
        if (reportes.length === 0) {
            $('ayudaReporte').textContent = 'Aún no hay reportes registrados en Reportes_Calle.';
        }
    }

    async function cargarReportes() {
        try {
            const respuesta = await llamar('GET', API + '/reportes');
            if (!respuesta.ok || !Array.isArray(respuesta.datos)) {
                throw new Error(mensajeError(respuesta));
            }
            llenarReportes(respuesta.datos);
        } catch (error) {
            $('selReporte').innerHTML = '<option value="">No se pudieron cargar los reportes</option>';
            $('ayudaReporte').textContent = error.message || 'Error al cargar reportes.';
            $('ayudaReporte').classList.add('visible');
        }
    }

    function obtenerIdsVacunasSeleccionadas() {
        return Array.from($('menuVacunas').querySelectorAll('input[type="checkbox"]:checked'))
            .map(function (cb) { return Number(cb.value); })
            .filter(function (v) { return v > 0; });
    }

    function establecerIdsVacunasSeleccionadas(ids) {
        const conjunto = new Set((ids || []).map(Number));
        $('menuVacunas').querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
            cb.checked = conjunto.has(Number(cb.value));
        });
        actualizarTextoVacunas();
    }

    function actualizarTextoVacunas() {
        const seleccionadas = obtenerIdsVacunasSeleccionadas()
            .map(function (id) { return vacunasMap[String(id)] || ('Vacuna #' + id); });

        $('lblVacunasSeleccionadas').textContent = seleccionadas.length > 0
            ? seleccionadas.join(', ')
            : 'Seleccionar vacunas...';
    }

    function llenarVacunas(vacunas) {
        const seleccionadasPrevias = obtenerIdsVacunasSeleccionadas();
        vacunasMap = {};
        let html = '';

        vacunas.forEach(function (v) {
            const id = v.idVacuna ?? v.IdVacuna ?? v.id_vacuna ?? v.id ?? v.Id;
            const nombre = v.nombre ?? v.Nombre ?? ('Vacuna #' + id);
            vacunasMap[String(id)] = nombre;
            const checked = seleccionadasPrevias.includes(Number(id)) ? ' checked' : '';

            html +=
                '<label class="combo-opcion">' +
                '<input type="checkbox" value="' + esc(id) + '"' + checked + '>' +
                '<span>' + esc(nombre) + '</span>' +
                '</label>';
        });

        $('menuVacunas').innerHTML = html || '<div class="suave" style="padding:8px 12px;font-size:.8rem">Sin vacunas disponibles</div>';
        actualizarTextoVacunas();

        $('ayudaVacunas').classList.toggle('visible', vacunas.length === 0);
        if (vacunas.length === 0) {
            $('ayudaVacunas').textContent = 'Aún no hay vacunas registradas en el catálogo Vacunas.';
        }
    }

    async function cargarVacunas() {
        try {
            const respuesta = await llamar('GET', API + '/vacunas');
            if (!respuesta.ok || !Array.isArray(respuesta.datos)) {
                throw new Error(mensajeError(respuesta));
            }
            llenarVacunas(respuesta.datos);
        } catch (error) {
            $('menuVacunas').innerHTML = '<div class="suave" style="padding:8px 12px;font-size:.8rem">No se pudieron cargar las vacunas</div>';
            $('ayudaVacunas').textContent = error.message || 'Error al cargar vacunas.';
            $('ayudaVacunas').classList.add('visible');
        }
    }

    // -----------------------------------------
    // NORMALIZAR DATOS DE LAS 4 TABLAS
    // -----------------------------------------

    function normalizar(gato) {
        const idRaza = gato.idRaza ?? gato.IdRaza ?? gato.id_raza ?? null;
        const idReporte = gato.idReporte ?? gato.IdReporte ?? gato.id_reporte ?? null;
        const fechaNac = fechaCorta(gato.fechaNacimiento ?? gato.FechaNacimiento ?? gato.Fecha_Nacimiento);
        const infoEdad = calcularEtapaEdad(fechaNac);
        const idsVacunas = Array.isArray(gato.idsVacunas) ? gato.idsVacunas.map(Number) : [];
        const vacunas = Array.isArray(gato.vacunas)
            ? gato.vacunas
            : idsVacunas.map(id => vacunasMap[String(id)] || ('Vacuna #' + id));

        return {
            id: gato.id ?? gato.Id,
            nombre: gato.nombre ?? gato.Nombre ?? '',
            estado: gato.estado ?? gato.Estado ?? 'Disponible',
            idRaza: idRaza,
            raza: gato.raza ?? gato.Raza ?? gato.nombreRaza ?? (idRaza ? (razasMap[String(idRaza)] || ('Raza #' + idRaza)) : 'Sin especificar'),
            idReporte: idReporte,
            reporte: gato.reporte ?? gato.Reporte ?? gato.direccionReporte ?? (idReporte ? (reportesMap[String(idReporte)] || ('Reporte #' + idReporte)) : ''),
            fechaNacimiento: fechaNac,
            etapa: infoEdad.etapa,
            detalleEdad: infoEdad.detalle,
            sexo: String(gato.sexo ?? gato.Sexo ?? '').trim().toUpperCase(),
            idsVacunas: idsVacunas,
            vacunas: vacunas,
            fechaAplicacionVacuna: fechaCorta(gato.fechaAplicacionVacuna),
            proximaDosisVacuna: fechaCorta(gato.proximaDosisVacuna)
        };
    }

    // -----------------------------------------
    // ESTADÍSTICAS Y FILTROS
    // -----------------------------------------

    function coincideFiltro(gato) {
        if (filtro === 'disponibles') return gato.estado === 'Disponible';
        if (filtro === 'adoptados') return gato.estado === 'Adoptado';
        if (filtro === 'vacunados') return gato.vacunas.length > 0;
        if (filtro === 'tratamiento') return gato.estado === 'En tratamiento';
        if (filtro === 'rescatados') return gato.idReporte !== null && gato.idReporte !== '';
        if (filtro === 'hembras') return gato.sexo === 'H';
        if (filtro === 'machos') return gato.sexo === 'M';
        return true;
    }

    function actualizarEstadisticas() {
        $('statTotal').textContent = lista.length;
        $('statDisponibles').textContent = lista.filter(g => g.estado === 'Disponible').length;
        $('statVacunados').textContent = lista.filter(g => g.vacunas.length > 0).length;
        $('statRescatados').textContent = lista.filter(g => g.idReporte !== null && g.idReporte !== '').length;
    }

    function obtenerFiltrados() {
        const buscador = $('txtBuscar').value;
        const palabras = normalizarTexto(buscador)
            .split(/\s+/)
            .filter(Boolean);

        return lista
            .filter(coincideFiltro)
            .filter(function (gato) {
                const contenido = normalizarTexto([
                    gato.id,
                    gato.nombre,
                    gato.raza,
                    gato.vacunas.join(' '),
                    fechaBonita(gato.fechaAplicacionVacuna),
                    fechaBonita(gato.proximaDosisVacuna),
                    gato.reporte,
                    gato.estado,
                    gato.sexo,
                    textoSexo(gato.sexo),
                    gato.etapa,
                    gato.detalleEdad,
                    fechaBonita(gato.fechaNacimiento)
                ].join(' '));

                return palabras.every(function (palabra) {
                    return contenido.includes(palabra);
                });
            });
    }

    // -----------------------------------------
    // CAMBIAR ENTRE LOS 3 FORMATOS DE VISTA
    // -----------------------------------------

    function cambiarVista(nuevaVista) {
        vistaActual = nuevaVista;

        document.querySelectorAll('[data-vista]').forEach(function (btn) {
            btn.classList.toggle('activo', btn.dataset.vista === vistaActual);
        });

        $('vistaTabla').classList.toggle('oculto', vistaActual !== 'tabla');
        $('vistaTarjetas').classList.toggle('oculto', vistaActual !== 'tarjetas');
        $('vistaEstadisticas').classList.toggle('oculto', vistaActual !== 'estadisticas');

        dibujar();
    }

    // -----------------------------------------
    // RENDERIZAR PANEL ESTADÍSTICO (FORMATO 3)
    // -----------------------------------------

    function generarBloqueBarras(titulo, icono, conteos, total) {
        const entradas = Object.entries(conteos).sort((a, b) => b[1] - a[1]);
        let html = '<div class="bloque-stat"><h3><i class="fa-solid ' + icono + '"></i> ' + esc(titulo) + '</h3>';

        entradas.forEach(function (par) {
            const etiqueta = par[0];
            const cant = par[1];
            const pct = total > 0 ? Math.round((cant / total) * 100) : 0;

            html +=
                '<div class="barra-item">' +
                '<div class="barra-info"><span>' + esc(etiqueta) + '</span><b>' + cant + ' (' + pct + '%)</b></div>' +
                '<div class="barra-pista"><div class="barra-relleno" style="width:' + pct + '%"></div></div>' +
                '</div>';
        });

        html += '</div>';
        return html;
    }

    function dibujarEstadisticasDetalladas(datos) {
        const total = datos.length;
        const porRaza = {};
        const porEstado = {};
        const porSexo = { 'Hembras (H)': 0, 'Machos (M)': 0, 'Sin especificar': 0 };
        const porEtapa = {};
        const porOrigen = { 'Rescatados de calle (con reporte)': 0, 'Ingreso directo (sin reporte)': 0 };
        const porVacuna = { 'Con esquema de vacunación': 0, 'Sin vacunas registradas': 0 };

        datos.forEach(function (g) {
            const raza = g.raza || 'Sin especificar';
            porRaza[raza] = (porRaza[raza] || 0) + 1;

            const est = g.estado || 'Disponible';
            porEstado[est] = (porEstado[est] || 0) + 1;

            if (g.sexo === 'H') porSexo['Hembras (H)']++;
            else if (g.sexo === 'M') porSexo['Machos (M)']++;
            else porSexo['Sin especificar']++;

            porEtapa[g.etapa] = (porEtapa[g.etapa] || 0) + 1;

            if (g.idReporte) porOrigen['Rescatados de calle (con reporte)']++;
            else porOrigen['Ingreso directo (sin reporte)']++;

            if (g.vacunas.length > 0) porVacuna['Con esquema de vacunación']++;
            else porVacuna['Sin vacunas registradas']++;
        });

        $('vistaEstadisticas').innerHTML =
            generarBloqueBarras('Clasificación por Raza', 'fa-dna', porRaza, total) +
            generarBloqueBarras('Distribución por Estado', 'fa-heart-pulse', porEstado, total) +
            generarBloqueBarras('Cobertura de Vacunación (Gato_Vacuna)', 'fa-syringe', porVacuna, total) +
            generarBloqueBarras('Distribución por Sexo', 'fa-venus-mars', porSexo, total) +
            generarBloqueBarras('Clasificación por Etapa Etaria', 'fa-cake-candles', porEtapa, total) +
            generarBloqueBarras('Origen (Reportes_Calle)', 'fa-map-location-dot', porOrigen, total);
    }

    // -----------------------------------------
    // DIBUJAR LOS 3 FORMATOS Y BUSCAR
    // -----------------------------------------

    function dibujar() {
        const buscador = $('txtBuscar').value;
        const palabras = normalizarTexto(buscador)
            .split(/\s+/)
            .filter(Boolean);

        $('btnBorrarBusqueda').classList.toggle(
            'visible',
            buscador.length > 0
        );

        actualizarEstadisticas();

        const filtrados = obtenerFiltrados();
        $('lblCantMostrada').textContent = filtrados.length;

        if (filtrados.length === 0) {
            let titulo = 'No hay felinos registrados';
            let detalle = 'Registra el primer gatito con el formulario para generar estadísticas.';

            if (lista.length > 0 && palabras.length > 0) {
                titulo = 'Sin resultados para "' + buscador.trim() + '"';
                detalle = 'Prueba con otro nombre, raza, vacuna, estado o reporte.';
            } else if (lista.length > 0 && filtro !== 'todos') {
                titulo = 'Sin felinos en este filtro';
                detalle = 'Cambia el filtro superior para visualizar todos los registros.';
            }

            const bloqueVacio =
                '<div class="vacio">' +
                '<i class="fa-solid fa-cat"></i>' +
                '<h3>' + esc(titulo) + '</h3>' +
                '<p>' + esc(detalle) + '</p>' +
                '</div>';

            $('tbodyGatos').innerHTML = '<tr><td colspan="7">' + bloqueVacio + '</td></tr>';
            $('vistaTarjetas').innerHTML = bloqueVacio;
            $('vistaEstadisticas').innerHTML = bloqueVacio;
            return;
        }

        let htmlTabla = '';
        let htmlCards = '';

        filtrados.forEach(function (gato) {
            const seleccionadoActual =
                seleccionado !== null &&
                String(seleccionado) === String(gato.id);

            const inicial = gato.nombre.charAt(0).toUpperCase();
            const sexoFmt = textoSexo(gato.sexo);
            const reporteHtml = gato.reporte
                ? esc(gato.reporte)
                : '<span class="nd">Sin reporte</span>';

            const fechaApTxt = gato.fechaAplicacionVacuna
                ? fechaBonita(gato.fechaAplicacionVacuna)
                : 'N/D';
            const proxDosisTxt = gato.proximaDosisVacuna
                ? fechaBonita(gato.proximaDosisVacuna)
                : 'N/D';

            const vacunasHtml = gato.vacunas.length > 0
                ? '<div class="vac-info">' +
                '<span class="etq ok"><i class="fa-solid fa-syringe"></i> ' + esc(gato.vacunas.join(', ')) + '</span>' +
                '<div class="vac-fechas">' +
                '<span><b>Aplicación:</b> ' + esc(fechaApTxt) + '</span>' +
                '<span><b>Próxima dosis:</b> ' + esc(proxDosisTxt) + '</span>' +
                '</div>' +
                '</div>'
                : '<div class="vac-info">' +
                '<span class="nd">Sin vacunas</span>' +
                '<div class="vac-fechas">' +
                '<span><b>Aplicación:</b> —</span>' +
                '<span><b>Próxima dosis:</b> —</span>' +
                '</div>' +
                '</div>';

            const clsEst = claseEstado(gato.estado);

            htmlTabla +=
                '<tr class="fila' + (seleccionadoActual ? ' sel' : '') + '" data-id="' + esc(gato.id) + '">' +
                '<td class="id-num">#' + esc(gato.id) + '</td>' +
                '<td><div class="celda-usuario"><span class="av">' + esc(inicial) + '</span><b>' + esc(gato.nombre) + '</b></div></td>' +
                '<td class="suave"><i class="fa-solid fa-dna" style="color:var(--soft-pink);margin-right:6px;"></i>' + esc(gato.raza) + '</td>' +
                '<td class="suave">' + esc(sexoFmt) + ' · <small style="color:var(--info)">' + esc(gato.etapa) + ' (' + esc(gato.detalleEdad) + ')</small></td>' +
                '<td>' + vacunasHtml + '</td>' +
                '<td>' + reporteHtml + '</td>' +
                '<td><span class="etq ' + clsEst + '">' + esc(gato.estado) + '</span></td>' +
                '</tr>';

            htmlCards +=
                '<article class="card-med' + (seleccionadoActual ? ' sel' : '') + '" data-id="' + esc(gato.id) + '">' +
                '<div class="card-med-top">' +
                '<div class="celda-usuario"><span class="av">' + esc(inicial) + '</span><div><b>' + esc(gato.nombre) + '</b><div class="id-num" style="font-size:.72rem">#' + esc(gato.id) + ' · ' + esc(gato.raza) + '</div></div></div>' +
                '<span class="etq ' + clsEst + '">' + esc(gato.estado) + '</span>' +
                '</div>' +
                '<div class="card-med-desc">' +
                '<div><b>Sexo:</b> ' + esc(sexoFmt) + ' · <b>Etapa:</b> ' + esc(gato.etapa) + ' (' + esc(gato.detalleEdad) + ')</div>' +
                '<div><b>Vacunas:</b> ' + (gato.vacunas.length ? esc(gato.vacunas.join(', ')) : 'Sin vacunas') + '</div>' +
                '<div><b>Fecha aplicación:</b> ' + esc(fechaApTxt) + ' · <b>Próxima dosis:</b> ' + esc(proxDosisTxt) + '</div>' +
                '<div><b>Origen:</b> ' + reporteHtml + '</div>' +
                '</div>' +
                '<div class="card-med-foot">' +
                '<span><i class="fa-solid fa-cake-candles" style="color:var(--soft-pink)"></i> ' + esc(fechaBonita(gato.fechaNacimiento) || 'Nac. N/D') + '</span>' +
                '<span><i class="fa-solid fa-pen-to-square" style="color:var(--info)"></i> Clic para editar</span>' +
                '</div>' +
                '</article>';
        });

        $('tbodyGatos').innerHTML = htmlTabla;
        $('vistaTarjetas').innerHTML = htmlCards;
        dibujarEstadisticasDetalladas(filtrados);
    }

    // -----------------------------------------
    // SELECCIONAR REGISTRO DE CUALQUIER VISTA
    // -----------------------------------------

    function seleccionar(id) {
        const gato = lista.find(function (x) {
            return String(x.id) === String(id);
        });

        if (!gato) return;

        seleccionado = gato.id;

        $('txtId').value = gato.id;
        $('txtNombre').value = gato.nombre;
        $('selRaza').value = gato.idRaza ?? '';
        $('selReporte').value = gato.idReporte ?? '';
        $('selSexo').value = gato.sexo || '';
        $('txtFechaNac').max = hoy();
        $('txtFechaNac').value = gato.fechaNacimiento || '';
        $('selEstado').value = gato.estado || 'Disponible';

        establecerIdsVacunasSeleccionadas(gato.idsVacunas);
        $('txtFechaVacuna').max = hoy();
        $('txtFechaVacuna').value = gato.fechaAplicacionVacuna || '';
        $('txtProxDosis').value = gato.proximaDosisVacuna || '';

        [
            'grpNombre',
            'grpRaza',
            'grpReporte',
            'grpFechaVacuna',
            'grpSexo',
            'grpFechaNac',
            'grpEstado'
        ].forEach(function (idGrupo) {
            marcar(idGrupo, false);
        });

        actualizarModo();
        dibujar();

        if (window.innerWidth <= 1050) {
            $('formClasificacion').scrollIntoView({
                behavior: 'smooth',
                block: 'center'
            });
        }
    }

    // -----------------------------------------
    // VALIDAR CAMPOS (SEGÚN CONSTRAINTS DE SQL)
    // -----------------------------------------

    function marcar(id, invalido) {
        const elemento = $(id);
        if (!elemento) return;

        elemento.classList.remove('invalido');
        if (invalido) {
            void elemento.offsetWidth;
            elemento.classList.add('invalido');
        }
    }

    function leerFormulario() {
        const resFecha = validarFechaEstricto($('txtFechaNac').value);
        const resFechaVac = validarFechaEstricto($('txtFechaVacuna').value);
        const valRaza = $('selRaza').value;
        const valReporte = $('selReporte').value;
        const valSexo = $('selSexo').value;
        const idsVacunas = obtenerIdsVacunasSeleccionadas();
        const valProxDosis = $('txtProxDosis').value;

        const datos = {
            nombre: $('txtNombre').value.trim(),
            estado: $('selEstado').value,
            idRaza: valRaza ? Number(valRaza) : null,
            idReporte: valReporte ? Number(valReporte) : null,
            fechaNacimiento: resFecha.valida ? resFecha.fechaISO : null,
            sexo: valSexo || null,
            idsVacunas: idsVacunas,
            fechaAplicacionVacuna: idsVacunas.length > 0
                ? (resFechaVac.valida && resFechaVac.fechaISO ? resFechaVac.fechaISO : hoy())
                : null,
            proximaDosisVacuna: idsVacunas.length > 0 && valProxDosis ? valProxDosis : null
        };

        if (!resFecha.valida) {
            if (resFecha.motivo === 'invalida') {
                $('errFechaNac').textContent = 'La fecha ingresada no existe en el calendario.';
            } else if (resFecha.motivo === 'antigua') {
                $('errFechaNac').textContent = 'La fecha no puede ser anterior al 01/01/2000.';
            } else if (resFecha.motivo === 'futura') {
                $('errFechaNac').textContent = 'La fecha de nacimiento no puede ser futura.';
            } else {
                $('errFechaNac').textContent = 'Selecciona una fecha válida.';
            }
        }

        const errores = {
            grpNombre: !datos.nombre || datos.nombre.length > 100,
            grpFechaNac: !resFecha.valida,
            grpFechaVacuna: idsVacunas.length > 0 && !resFechaVac.valida,
            grpSexo: datos.sexo !== null && datos.sexo !== 'H' && datos.sexo !== 'M',
            grpEstado: !ESTADOS_VALIDOS.includes(datos.estado)
        };

        Object.keys(errores).forEach(function (grupo) {
            marcar(grupo, errores[grupo]);
        });

        if (Object.values(errores).some(Boolean)) {
            modal(
                'warn',
                'Revisa el formulario',
                'Completa el nombre del gato y verifica que las fechas, sexo (H/M) y estado cumplan con la base de datos.'
            );
            return null;
        }

        return datos;
    }

    // -----------------------------------------
    // MODO NUEVO O EDICIÓN
    // -----------------------------------------

    function actualizarModo() {
        const editando = seleccionado !== null;

        $('badgeModo').className = 'modo' + (editando ? ' editando' : '');
        $('txtModo').textContent = editando
            ? 'Editando gato #' + seleccionado
            : 'Nuevo registro';

        $('btnAgregar').disabled = editando || ocupado;
        $('btnModificar').disabled = !editando || ocupado;
        $('btnEliminar').disabled = !editando || ocupado;
    }

    function cargando(estado) {
        ocupado = estado;
        $('btnAgregar').classList.toggle('cargando', estado);
        actualizarModo();
    }

    // -----------------------------------------
    // LIMPIAR FORMULARIO
    // -----------------------------------------

    function reiniciar() {
        seleccionado = null;

        $('txtId').value = '';
        $('txtNombre').value = '';
        $('selRaza').value = '';
        $('selReporte').value = '';
        $('selSexo').value = '';
        $('txtFechaNac').max = hoy();
        $('txtFechaNac').value = '';
        $('selEstado').value = 'Disponible';

        establecerIdsVacunasSeleccionadas([]);
        $('txtFechaVacuna').max = hoy();
        $('txtFechaVacuna').value = '';
        $('txtProxDosis').value = '';

        [
            'grpNombre',
            'grpRaza',
            'grpReporte',
            'grpFechaVacuna',
            'grpSexo',
            'grpFechaNac',
            'grpEstado'
        ].forEach(function (idGrupo) {
            marcar(idGrupo, false);
        });

        actualizarModo();
        dibujar();
    }

    // -----------------------------------------
    // EXPORTAR PDF, EXCEL Y COMPARTIR WHATSAPP
    // -----------------------------------------

    function construirPDFBlob(datos) {
        if (!window.jspdf || !window.jspdf.jsPDF) return null;
        const jsPDF = window.jspdf.jsPDF;
        const doc = new jsPDF({ orientation: 'landscape' });

        doc.setFontSize(16);
        doc.setTextColor(60, 9, 108);
        doc.text('Adopta Amor - Estadística y Clasificación Felina', 14, 16);

        doc.setFontSize(10);
        doc.setTextColor(90, 90, 90);
        doc.text('Generado: ' + fechaBonita(hoy()) + ' | Total felinos: ' + datos.length, 14, 23);

        const filas = datos.map(function (g) {
            return [
                '#' + g.id,
                g.nombre,
                g.raza,
                textoSexo(g.sexo),
                g.etapa + ' (' + g.detalleEdad + ')',
                g.vacunas.length ? g.vacunas.join(', ') : 'Sin vacunas',
                g.fechaAplicacionVacuna ? fechaBonita(g.fechaAplicacionVacuna) : '—',
                g.proximaDosisVacuna ? fechaBonita(g.proximaDosisVacuna) : '—',
                g.reporte || 'Sin reporte',
                g.estado
            ];
        });

        if (typeof doc.autoTable === 'function') {
            doc.autoTable({
                startY: 28,
                head: [['ID', 'Nombre', 'Raza', 'Sexo', 'Etapa / Edad', 'Vacunas', 'Aplicación', 'Próxima dosis', 'Reporte Calle', 'Estado']],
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

    function exportarPDF() {
        const datos = obtenerFiltrados();
        if (!datos.length) {
            modal('warn', 'Sin datos', 'No hay registros felinos para exportar en PDF.');
            return;
        }
        const blob = construirPDFBlob(datos);
        if (blob) descargarBlob(blob, 'estadistica_clasificacion_felina.pdf');
        else window.print();
    }

    function exportarExcel() {
        const datos = obtenerFiltrados();
        if (!datos.length) {
            modal('warn', 'Sin datos', 'No hay registros felinos para exportar en Excel.');
            return;
        }

        const filas = datos.map(function (g) {
            return '<tr>' +
                '<td>#' + esc(g.id) + '</td>' +
                '<td>' + esc(g.nombre) + '</td>' +
                '<td>' + esc(g.raza) + '</td>' +
                '<td>' + esc(textoSexo(g.sexo)) + '</td>' +
                '<td>' + esc(g.etapa + ' (' + g.detalleEdad + ')') + '</td>' +
                '<td>' + esc(g.vacunas.length ? g.vacunas.join(', ') : 'Sin vacunas') + '</td>' +
                '<td>' + esc(g.fechaAplicacionVacuna ? fechaBonita(g.fechaAplicacionVacuna) : '—') + '</td>' +
                '<td>' + esc(g.proximaDosisVacuna ? fechaBonita(g.proximaDosisVacuna) : '—') + '</td>' +
                '<td>' + esc(g.reporte || 'Sin reporte') + '</td>' +
                '<td>' + esc(g.estado) + '</td>' +
                '</tr>';
        }).join('');

        const htmlExcel = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
            '<head><meta charset="UTF-8"></head><body><table border="1">' +
            '<thead><tr style="background:#3c096c;color:#fff;font-weight:bold;">' +
            '<th>ID</th><th>Nombre</th><th>Raza</th><th>Sexo</th><th>Etapa / Edad</th><th>Vacunas</th><th>Fecha aplicación</th><th>Próxima dosis</th><th>Reporte Calle</th><th>Estado</th>' +
            '</tr></thead><tbody>' + filas + '</tbody></table></body></html>';

        descargarBlob(
            new Blob(['\uFEFF' + htmlExcel], { type: 'application/vnd.ms-excel;charset=utf-8;' }),
            'estadistica_clasificacion_felina.xls'
        );
    }

    async function compartirWhatsApp() {
        const datos = obtenerFiltrados();
        if (!datos.length) {
            modal('warn', 'Sin datos', 'No hay registros felinos para compartir por WhatsApp.');
            return;
        }

        const nombreDoc = 'estadistica_clasificacion_felina.pdf';
        const pdfBlob = construirPDFBlob(datos);
        const resumen = datos.slice(0, 10).map(function (g) {
            return '#' + g.id + ' ' + g.nombre + ' · ' + g.raza + ' (' + textoSexo(g.sexo) + ') [' + g.estado + ']';
        }).join('\n');

        const textoMensaje = '*Estadística y Clasificación Felina - Adopta Amor*\nTotal: ' + datos.length + '\n\n' + resumen;

        if (pdfBlob && navigator.canShare) {
            const archivo = new File([pdfBlob], nombreDoc, { type: 'application/pdf' });
            if (navigator.canShare({ files: [archivo] })) {
                try {
                    await navigator.share({
                        title: 'Estadística y Clasificación Felina - Adopta Amor',
                        text: textoMensaje,
                        files: [archivo]
                    });
                    return;
                } catch (e) { }
            }
        }

        if (pdfBlob) descargarBlob(pdfBlob, nombreDoc);
        const msg = textoMensaje + '\n\n📎 *Documento descargado (' + nombreDoc + ') listo para adjuntar.*';
        window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener,noreferrer');
    }

    // -----------------------------------------
    // CARGAR TODOS LOS GATOS (ORDEN ASCENDENTE 1..N)
    // -----------------------------------------

    async function cargar() {
        const cargandoHtml =
            '<div class="vacio">' +
            '<i class="fa-solid fa-spinner fa-spin"></i>' +
            '<h3>Cargando clasificación felina...</h3>' +
            '</div>';

        $('tbodyGatos').innerHTML = '<tr><td colspan="7">' + cargandoHtml + '</td></tr>';
        $('vistaTarjetas').innerHTML = cargandoHtml;
        $('vistaEstadisticas').innerHTML = cargandoHtml;

        try {
            const respuesta = await llamar('GET', API);

            if (!respuesta.ok || !Array.isArray(respuesta.datos)) {
                throw new Error(mensajeError(respuesta));
            }

            lista = respuesta.datos
                .map(normalizar)
                .sort(function (a, b) {
                    return Number(a.id) - Number(b.id);
                });

            if (
                seleccionado !== null &&
                !lista.some(function (x) {
                    return String(x.id) === String(seleccionado);
                })
            ) {
                seleccionado = null;
                actualizarModo();
            }

            dibujar();

        } catch (error) {
            const errHtml =
                '<div class="vacio">' +
                '<i class="fa-solid fa-plug-circle-xmark"></i>' +
                '<h3>No se pudo cargar la lista</h3>' +
                '<p>' + esc(error.message || 'Verifica la conexión con el servidor.') + '</p>' +
                '<button type="button" class="chip" id="btnReintentar">' +
                '<i class="fa-solid fa-rotate-right"></i> Reintentar' +
                '</button>' +
                '</div>';

            $('tbodyGatos').innerHTML = '<tr><td colspan="7">' + errHtml + '</td></tr>';
            $('vistaTarjetas').innerHTML = errHtml;
            $('vistaEstadisticas').innerHTML = errHtml;

            const botonReintentar = $('btnReintentar');
            if (botonReintentar) {
                botonReintentar.addEventListener('click', cargar);
            }
        }
    }

    // -----------------------------------------
    // AGREGAR GATO
    // -----------------------------------------

    async function agregar() {
        if (ocupado) return;

        const datos = leerFormulario();
        if (!datos) return;

        confirmar(
            'info',
            '¿Registrar felino?',
            'Vas a agregar a ' + datos.nombre + ' en la clasificación felina.',
            'Sí, agregar',
            'principal',
            async function () {
                cargando(true);

                try {
                    const respuesta = await llamar('POST', API, datos);

                    if (!respuesta.ok) {
                        throw new Error(mensajeError(respuesta));
                    }

                    reiniciar();
                    await cargar();

                    modal(
                        'ok',
                        '¡Felino registrado!',
                        'La ficha de ' + datos.nombre + ' se guardó correctamente.'
                    );

                } catch (error) {
                    modal(
                        'error',
                        'No se pudo registrar',
                        error.message || 'Ocurrió un error al guardar.'
                    );
                } finally {
                    cargando(false);
                }
            }
        );
    }

    // -----------------------------------------
    // MODIFICAR GATO
    // -----------------------------------------

    async function modificar() {
        if (ocupado) return;

        if (seleccionado === null) {
            modal(
                'warn',
                'Selecciona un registro',
                'Elige un gatito de la tabla para modificar su clasificación.'
            );
            return;
        }

        const datos = leerFormulario();
        if (!datos) return;

        const id = seleccionado;

        confirmar(
            'info',
            '¿Modificar clasificación?',
            'Se actualizarán los datos del gato #' + id + ' (' + datos.nombre + ').',
            'Sí, modificar',
            'principal',
            async function () {
                cargando(true);

                try {
                    const respuesta = await llamar('PUT', API + '/' + id, datos);

                    if (!respuesta.ok) {
                        throw new Error(mensajeError(respuesta));
                    }

                    reiniciar();
                    await cargar();

                    modal(
                        'ok',
                        '¡Clasificación actualizada!',
                        'Los cambios se guardaron correctamente.'
                    );

                } catch (error) {
                    modal(
                        'error',
                        'No se pudo modificar',
                        error.message || 'Ocurrió un error al modificar.'
                    );
                } finally {
                    cargando(false);
                }
            }
        );
    }

    // -----------------------------------------
    // ELIMINAR GATO
    // -----------------------------------------

    async function eliminar() {
        if (ocupado) return;

        if (seleccionado === null) {
            modal(
                'warn',
                'Selecciona un registro',
                'Elige un gatito de la tabla para eliminarlo.'
            );
            return;
        }

        const id = seleccionado;
        const gato = lista.find(function (x) {
            return String(x.id) === String(id);
        });

        confirmar(
            'warn',
            '¿Eliminar registro?',
            'Se eliminará al gato #' + id +
            ' (' + (gato ? gato.nombre : '') + '). Esta acción no se puede deshacer.',
            'Sí, eliminar',
            'peligro',
            async function () {
                cargando(true);

                try {
                    const respuesta = await llamar('DELETE', API + '/' + id);

                    if (!respuesta.ok) {
                        throw new Error(mensajeError(respuesta));
                    }

                    reiniciar();
                    await cargar();

                    modal(
                        'ok',
                        '¡Registro eliminado!',
                        'El felino se eliminó correctamente.'
                    );

                } catch (error) {
                    modal(
                        'error',
                        'No se pudo eliminar',
                        error.message || 'Ocurrió un error al eliminar.'
                    );
                } finally {
                    cargando(false);
                }
            }
        );
    }

    // -----------------------------------------
    // BOTÓN LIMPIAR
    // -----------------------------------------

    function limpiar() {
        if (ocupado) return;

        confirmar(
            'info',
            '¿Limpiar formulario?',
            'Se vaciarán los campos y se cancelará la edición actual.',
            'Sí, limpiar',
            'principal',
            reiniciar
        );
    }

    // -----------------------------------------
    // EVENTOS
    // -----------------------------------------

    $('formClasificacion').addEventListener('submit', function (e) {
        e.preventDefault();
        if (!$('btnAgregar').disabled) {
            agregar();
        }
    });

    $('btnModificar').addEventListener('click', modificar);
    $('btnEliminar').addEventListener('click', eliminar);
    $('btnLimpiar').addEventListener('click', limpiar);

    $('btnMenuVacunas').addEventListener('click', function (e) {
        e.stopPropagation();
        const abierto = $('comboVacunas').classList.toggle('abierto');
        $('btnMenuVacunas').setAttribute('aria-expanded', abierto ? 'true' : 'false');
    });

    $('menuVacunas').addEventListener('change', actualizarTextoVacunas);

    document.addEventListener('click', function (e) {
        if (!$('comboVacunas').contains(e.target)) {
            $('comboVacunas').classList.remove('abierto');
            $('btnMenuVacunas').setAttribute('aria-expanded', 'false');
        }
    });

    if ($('btnExportPDF')) $('btnExportPDF').addEventListener('click', exportarPDF);
    if ($('btnExportExcel')) $('btnExportExcel').addEventListener('click', exportarExcel);
    if ($('btnExportWhatsApp')) $('btnExportWhatsApp').addEventListener('click', compartirWhatsApp);

    document.querySelectorAll('[data-vista]').forEach(function (boton) {
        boton.addEventListener('click', function () {
            cambiarVista(boton.dataset.vista);
        });
    });

    $('tbodyGatos').addEventListener('click', function (e) {
        const fila = e.target.closest('tr.fila');
        if (fila) seleccionar(fila.dataset.id);
    });

    $('vistaTarjetas').addEventListener('click', function (e) {
        const card = e.target.closest('.card-med');
        if (card) seleccionar(card.dataset.id);
    });

    $('txtBuscar').addEventListener('input', dibujar);

    $('btnBorrarBusqueda').addEventListener('click', function () {
        $('txtBuscar').value = '';
        dibujar();
        $('txtBuscar').focus();
    });

    document.querySelectorAll('[data-filtro]').forEach(function (boton) {
        boton.addEventListener('click', function () {
            filtro = boton.dataset.filtro;

            document.querySelectorAll('[data-filtro]').forEach(function (elemento) {
                elemento.classList.toggle(
                    'activo',
                    elemento.dataset.filtro === filtro
                );
            });

            dibujar();
        });
    });

    const campos = [
        ['txtNombre', 'grpNombre'],
        ['selRaza', 'grpRaza'],
        ['selReporte', 'grpReporte'],
        ['txtFechaVacuna', 'grpFechaVacuna'],
        ['selSexo', 'grpSexo'],
        ['txtFechaNac', 'grpFechaNac'],
        ['selEstado', 'grpEstado']
    ];

    campos.forEach(function (campo) {
        $(campo[0]).addEventListener('input', function () {
            marcar(campo[1], false);
        });

        $(campo[0]).addEventListener('change', function () {
            marcar(campo[1], false);
        });
    });

    // -----------------------------------------
    // INICIAR FORMULARIO
    // -----------------------------------------

    $('txtFechaNac').max = hoy();
    $('txtFechaVacuna').max = hoy();
    actualizarModo();

    Promise.all([cargarRazas(), cargarReportes(), cargarVacunas()]).then(function () {
        cargar();
    });
});