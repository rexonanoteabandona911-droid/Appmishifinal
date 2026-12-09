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

    var form = document.getElementById('matchForm');
    var selGato = document.getElementById('gatoCandidato');
    var inputHoras = document.getElementById('horasFuera');
    var selVivienda = document.getElementById('tipoVivienda');
    var selEnergia = document.getElementById('energiaDeseada');
    var chkExp = document.getElementById('expGatos');
    var chkNinos = document.getElementById('hayNinos');
    var chkMascotas = document.getElementById('hayMascotas');
    var lblPorcentaje = document.getElementById('porcentajeMatch');
    var barraMatch = document.getElementById('barraMatch');
    var detalleMatch = document.getElementById('detalleMatch');
    var estadoMatch = document.getElementById('estadoMatch');

    var STORAGE_KEY = 'mishi_purrfect_match_preferencias';

    function cargarGatosApi() {
        fetch('/api/Gatos')
            .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
            .then(function (lista) {
                if (!Array.isArray(lista) || !lista.length) return;
                selGato.innerHTML = lista.map(function (g, idx) {
                    var id = g.Id != null ? g.Id : (g.id != null ? g.id : (idx + 1));
                    var nombre = g.Nombre || g.nombre || ('Gato #' + id);
                    var energia = Number(g.Energia || g.energia || ((id % 4) + 2));
                    var soledad = g.Soledad || g.soledad || (energia >= 4 ? 'Baja' : (energia === 3 ? 'Media' : 'Alta'));
                    var ninos = g.AptoNinos != null ? (g.AptoNinos ? '1' : '0') : (energia >= 5 ? '0' : '1');
                    var mascotas = g.AptoMascotas != null ? (g.AptoMascotas ? '1' : '0') : '1';

                    return '<option value="' + id + '" data-energia="' + energia + '" data-soledad="' + soledad + '" data-ninos="' + ninos + '" data-mascotas="' + mascotas + '">' +
                        nombre + ' (Energía ' + energia + '/5 · Soledad ' + soledad + ')' +
                        '</option>';
                }).join('');
                actualizarVistaMatch();
            })
            .catch(function () {
                // Mantiene las opciones iniciales si la API no está disponible
            });
    }

    function calcularCompatibilidad() {
        var opt = selGato.options[selGato.selectedIndex];
        var energiaGato = Number((opt && opt.dataset.energia) || 3);
        var soledad = String((opt && opt.dataset.soledad) || 'Media').toLowerCase();
        var aptoNinos = ((opt && opt.dataset.ninos) || '1') === '1';
        var aptoMascotas = ((opt && opt.dataset.mascotas) || '1') === '1';

        var energiaDeseada = Number(selEnergia.value || 3);
        var horas = Math.max(0, Math.min(24, Number(inputHoras.value || 0)));
        var vivienda = selVivienda.value;

        var puntaje = 100;
        var notas = [];

        var diffEnergia = Math.abs(energiaGato - energiaDeseada);
        if (diffEnergia > 0) {
            puntaje -= diffEnergia * 10;
            notas.push('Diferencia de energía de ' + diffEnergia + ' punto(s)');
        }

        if (soledad === 'baja' && horas > 6) {
            puntaje -= Math.min(25, (horas - 6) * 4);
            notas.push('Necesita compañía y pasa ' + horas + 'h solo');
        } else if (soledad === 'media' && horas > 8) {
            puntaje -= Math.min(18, (horas - 8) * 3);
            notas.push('Muchas horas solo para su nivel de apego');
        } else if (horas > 12) {
            puntaje -= 12;
        }

        if (vivienda === 'parcial') {
            puntaje -= 15;
            notas.push('Patio sin malla requiere supervisión');
        } else if (vivienda === 'sin_proteccion') {
            puntaje -= 30;
            notas.push('Se recomienda instalar mallas de seguridad');
        }

        if (chkExp.checked) {
            puntaje += 5;
        } else if (energiaGato >= 4) {
            puntaje -= 8;
            notas.push('Gato muy activo para primerizo');
        }

        if (chkNinos.checked && !aptoNinos) {
            puntaje -= 18;
            notas.push('Prefiere hogares tranquilos sin niños pequeños');
        }

        if (chkMascotas.checked && !aptoMascotas) {
            puntaje -= 18;
            notas.push('Se adapta mejor como gato único');
        }

        var porcentaje = Math.max(5, Math.min(100, Math.round(puntaje)));
        var resumen = porcentaje >= 80
            ? '¡Excelente conexión! ' + (notas.length ? notas.join(' · ') + '.' : 'Tu hogar encaja muy bien con su rutina.')
            : porcentaje >= 55
                ? 'Compatibilidad buena con ajustes: ' + (notas.join(' · ') || 'revisa tiempos de juego y adaptación.')
                : 'Compatibilidad baja: ' + (notas.join(' · ') || 'considera otro perfil felino o adecuar el espacio.');

        return {
            porcentaje: porcentaje,
            detalle: resumen,
            gatoId: selGato.value,
            gatoTexto: opt ? opt.textContent.trim() : '',
            horasFuera: horas,
            vivienda: vivienda,
            energiaDeseada: energiaDeseada,
            experiencia: chkExp.checked,
            hayNinos: chkNinos.checked,
            hayMascotas: chkMascotas.checked
        };
    }

    function actualizarVistaMatch() {
        var res = calcularCompatibilidad();
        lblPorcentaje.textContent = res.porcentaje + '%';
        barraMatch.style.width = res.porcentaje + '%';
        detalleMatch.textContent = res.detalle;
        return res;
    }

    [selGato, inputHoras, selVivienda, selEnergia, chkExp, chkNinos, chkMascotas].forEach(function (el) {
        el.addEventListener('change', actualizarVistaMatch);
        el.addEventListener('input', actualizarVistaMatch);
    });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var resultado = actualizarVistaMatch();

        try {
            var guardados = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            guardados.unshift(Object.assign({}, resultado, { fecha: new Date().toLocaleString() }));
            localStorage.setItem(STORAGE_KEY, JSON.stringify(guardados.slice(0, 10)));
        } catch (_) { }

        estadoMatch.textContent = 'Preferencia calculada (' + resultado.porcentaje + '%) y guardada correctamente.';
    });

    cargarGatosApi();
    actualizarVistaMatch();
});