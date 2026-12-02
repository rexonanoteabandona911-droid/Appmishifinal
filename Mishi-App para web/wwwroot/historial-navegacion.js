window.addEventListener('load', function () {
    var STORAGE_KEY = 'mishi_visto_reciente_items';
    var SEED_KEY = 'mishi_visto_reciente_seed_cargado';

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
            parent.classList.toggle('abierto');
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
                return JSON.parse(raw);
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
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 15)));
    }

    window.registrarVisitaMishi = function (titulo, pantalla, url) {
        if (!titulo || !url) return;
        var items = leerVisitas().filter(function (v) {
            return !(v.titulo === titulo && v.url === url);
        });
        items.unshift({
            titulo: titulo,
            pantalla: pantalla || 'Pantalla',
            url: url,
            timestamp: Date.now()
        });
        guardarVisitas(items);
        render();
    };

    document.querySelectorAll('.navbar a[href]').forEach(function (enlace) {
        var href = enlace.getAttribute('href');
        if (!href || href === '#' || href.indexOf('historial-navegacion.html') !== -1) return;

        enlace.addEventListener('click', function () {
            var texto = enlace.textContent.trim();
            window.registrarVisitaMishi(texto, 'Navegación', href);
        });
    });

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

    function escaparHtml(texto) {
        return String(texto || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function render() {
        var items = leerVisitas();
        contadorEl.textContent = String(items.length);
        btnLimpiar.disabled = items.length === 0;

        if (!items.length) {
            listaEl.innerHTML = '<div class="vacio-msg">No hay pantallas visitadas recientemente.</div>';
            return;
        }

        listaEl.innerHTML = items.map(function (v, idx) {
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
                '<span class="visita-tiempo">' + formatearTiempoRelativo(v.timestamp) + '</span>' +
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

    btnLimpiar.addEventListener('click', function () {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
        render();
    });

    render();
});