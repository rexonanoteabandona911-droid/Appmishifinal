(function () {
    var STORAGE_KEY = 'mishi_visto_reciente_items';
    var SEED_KEY = 'mishi_visto_reciente_seed_cargado';

    function datosIniciales() {
        var ahora = Date.now();
        return [
            {
                titulo: 'Ficha de Luna',
                pantalla: 'Ficha de gato',
                url: 'gatos.html?id=1',
                timestamp: ahora - 19 * 60 * 1000
            },
            {
                titulo: 'Gatos en adopción',
                pantalla: 'Adopciones',
                url: 'adopciones.html',
                timestamp: ahora - 3 * 60 * 60 * 1000
            },
            {
                titulo: 'Guía de cuidados',
                pantalla: 'Cuidados',
                url: 'cuidados.html',
                timestamp: ahora - 24 * 60 * 60 * 1000
            }
        ];
    }

    function leerVisitas() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (raw !== null) {
                var parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [];
            }
            if (!localStorage.getItem(SEED_KEY)) {
                var iniciales = datosIniciales();
                localStorage.setItem(STORAGE_KEY, JSON.stringify(iniciales));
                localStorage.setItem(SEED_KEY, '1');
                return iniciales;
            }
            return [];
        } catch (_) {
            return [];
        }
    }

    function guardarVisitas(items) {
        try {
            // Guarda todos los registros visitados (hasta 200 para evitar desbordar localStorage)
            localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 200)));
            localStorage.setItem(SEED_KEY, '1');
        } catch (_) { }
    }

    function detectarCategoria(url, titulo) {
        var u = (url || '').toLowerCase();
        var t = (titulo || '').toLowerCase();

        if (u.indexOf('login') !== -1 || u.indexOf('registro') !== -1 || u.indexOf('perfil') !== -1) {
            return 'Formulario de acceso';
        }
        if (u.indexOf('donacion') !== -1 || t.indexOf('donaci') !== -1) {
            return 'Formulario de donaciones';
        }
        if (u.indexOf('adopcion') !== -1 || t.indexOf('adopci') !== -1) {
            return 'Formulario de adopción';
        }
        if (u.indexOf('gatos.html') !== -1 || t.indexOf('ficha') !== -1 || t.indexOf('gato') !== -1) {
            return 'Ficha de gato';
        }
        if (u.indexOf('gestion-') !== -1 || u.indexOf('seguimientos') !== -1 || u.indexOf('estadistica') !== -1) {
            return 'Formulario de gestión';
        }
        if (u.indexOf('pasaporte') !== -1 || u.indexOf('purrfect') !== -1 || u.indexOf('historial-navegacion') !== -1) {
            return 'Experiencia';
        }
        return 'Formulario / Pantalla';
    }

    function obtenerUrlRelativa() {
        var pathname = window.location.pathname || '';
        var archivo = pathname.split('/').pop() || 'index.html';
        return archivo + (window.location.search || '');
    }

    function obtenerTituloLimpio() {
        var h1 = document.querySelector('h1');
        var raw = (h1 && h1.textContent.trim()) || document.title || 'Pantalla';
        return raw.replace(/\s*[·|-]\s*(Mishi|Adopta Amor).*$/i, '').trim() || 'Pantalla';
    }

    // Registra cada visita con fecha y hora exacta (evitando duplicados inmediatos de la misma página en menos de 2 seg)
    window.registrarVisitaMishi = function (titulo, pantalla, url) {
        if (!titulo || !url) return;
        var ahora = Date.now();
        var items = leerVisitas();
        var ultimo = items[0];

        if (ultimo && ultimo.url === url && (ahora - Number(ultimo.timestamp || 0)) < 2000) {
            return;
        }

        items.unshift({
            titulo: titulo,
            pantalla: pantalla || detectarCategoria(url, titulo),
            url: url,
            timestamp: ahora
        });
        guardarVisitas(items);
    };

    function registrarPaginaActual() {
        var urlActual = obtenerUrlRelativa();
        var tituloActual = obtenerTituloLimpio();
        var categoria = detectarCategoria(urlActual, tituloActual);
        window.registrarVisitaMishi(tituloActual, categoria, urlActual);
    }

    function formatearTiempoRelativo(ts) {
        var diffSeg = Math.max(0, Math.floor((Date.now() - Number(ts || Date.now())) / 1000));
        if (diffSeg < 60) return 'hace un momento';
        var min = Math.floor(diffSeg / 60);
        if (min < 60) return 'hace ' + min + ' min';
        var horas = Math.floor(min / 60);
        if (horas < 24) return 'hace ' + horas + ' h';
        var dias = Math.floor(horas / 24);
        return 'hace ' + dias + ' d';
    }

    function formatearFechaHoraExacta(ts) {
        var fecha = new Date(Number(ts || Date.now()));
        if (isNaN(fecha.getTime())) return '';
        return fecha.toLocaleString('es-SV', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    }

    function escaparHtml(texto) {
        return String(texto || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function iniciarUI() {
        var navToggle = document.getElementById('navToggle');
        var navMenu = document.getElementById('navMenu');
        var listaEl = document.getElementById('listaVisitas');
        var contadorEl = document.getElementById('contadorHistorial');
        var btnLimpiar = document.getElementById('btnLimpiarHistorial');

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

        function render() {
            if (!listaEl || !contadorEl || !btnLimpiar) return;
            var items = leerVisitas();
            contadorEl.textContent = String(items.length);
            btnLimpiar.disabled = items.length === 0;

            if (!items.length) {
                listaEl.innerHTML = '<div class="vacio-msg">No hay formularios o pantallas visitadas recientemente.</div>';
                return;
            }

            listaEl.innerHTML = items.map(function (v, idx) {
                var fechaHora = formatearFechaHoraExacta(v.timestamp);
                var relativo = formatearTiempoRelativo(v.timestamp);

                return '' +
                    '<article class="visita-fila">' +
                    '<div class="visita-izq">' +
                    '<div class="icono-huella" aria-hidden="true"><i class="fa-solid fa-paw"></i></div>' +
                    '<div class="visita-info">' +
                    '<div class="visita-titulo-linea">' +
                    '<a class="visita-titulo" href="' + escaparHtml(v.url) + '">' + escaparHtml(v.titulo) + '</a>' +
                    '<span class="etiqueta-pantalla">' + escaparHtml(v.pantalla) + '</span>' +
                    '</div>' +
                    '<div class="visita-url">' + escaparHtml(v.url) + '</div>' +
                    '</div>' +
                    '</div>' +
                    '<div class="visita-der">' +
                    '<div style="text-align:right;">' +
                    '<div class="visita-tiempo" style="font-weight:600;color:#374151;">' + escaparHtml(fechaHora) + '</div>' +
                    '<div class="visita-tiempo" style="font-size:0.74rem;">' + escaparHtml(relativo) + '</div>' +
                    '</div>' +
                    '<button type="button" class="btn-quitar" data-idx="' + idx + '" aria-label="Quitar ' + escaparHtml(v.titulo) + '" title="Quitar">&times;</button>' +
                    '</div>' +
                    '</article>';
            }).join('');

            listaEl.querySelectorAll('.btn-quitar').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var i = Number(btn.dataset.idx);
                    var actual = leerVisitas();
                    actual.splice(i, 1);
                    guardarVisitas(actual);
                    render();
                });
            });
        }

        if (btnLimpiar) {
            btnLimpiar.addEventListener('click', function () {
                guardarVisitas([]);
                render();
            });
        }

        render();
    }

    window.addEventListener('DOMContentLoaded', function () {
        registrarPaginaActual();
        iniciarUI();
    });
})();