window.addEventListener('load', function () {
    var navToggle = document.getElementById('navToggle');
    if (navToggle) {
        navToggle.addEventListener('click', function () {
            document.getElementById('navMenu').classList.toggle('abierto');
        });
    }

    var eventos = [];
    document.getElementById('fechaAplicacion').value = new Date().toISOString().split('T')[0];

    function renderQR() {
        var opt = document.getElementById('gatoPasaporte').selectedOptions[0];
        var codigo = opt.dataset.qr || 'MISHI-0001';
        document.getElementById('codigoQR').textContent = codigo;

        var canvas = document.getElementById('qrCanvas');
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        var n = 21, cell = Math.floor((canvas.width - 16) / n), pad = 8, seed = 0;
        for (var i = 0; i < codigo.length; i++) seed = (seed * 31 + codigo.charCodeAt(i)) % 997;

        ctx.fillStyle = '#10002b';
        for (var r = 0; r < n; r++) {
            for (var c = 0; c < n; c++) {
                var corner = (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
                var dark = corner
                    ? ((r === 0 || r === 6 || c === 0 || c === 6) || (r >= 2 && r <= 4 && c >= 2 && c <= 4))
                    : (((r * 19 + c * 29 + seed) % 3) === 0);
                if (dark) ctx.fillRect(pad + c * cell, pad + r * cell, cell - 1, cell - 1);
            }
        }
    }

    function renderLista(soloProximos) {
        var cont = document.getElementById('listaEventos');
        var hoy = new Date();
        var limite = new Date();
        limite.setDate(hoy.getDate() + 7);

        var items = eventos.filter(function (ev) {
            if (!soloProximos) return true;
            if (!ev.refuerzo) return false;
            var f = new Date(ev.refuerzo + 'T00:00:00');
            return f <= limite;
        });

        if (!items.length) {
            cont.innerHTML = '<div class="fila-evento">' + (soloProximos ? 'Sin refuerzos en los próximos 7 días.' : 'Sin eventos registrados aún.') + '</div>';
            return;
        }

        cont.innerHTML = items.map(function (ev) {
            return '<div class="fila-evento"><strong>' + ev.gato + ' · ' + ev.tipo + '</strong><br>' +
                '<span style="color:rgba(255,255,255,.75)">Aplicación: ' + ev.aplicacion +
                (ev.refuerzo ? ' · Refuerzo: ' + ev.refuerzo : '') +
                (ev.vet ? ' · ' + ev.vet : '') + '</span></div>';
        }).join('');
    }

    document.getElementById('gatoPasaporte').addEventListener('change', renderQR);
    renderQR();
    renderLista(false);

    document.getElementById('pasaporteForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var opt = document.getElementById('gatoPasaporte').selectedOptions[0];
        eventos.unshift({
            gato: opt.text,
            tipo: document.getElementById('tipoEvento').value,
            aplicacion: document.getElementById('fechaAplicacion').value,
            refuerzo: document.getElementById('fechaRefuerzo').value,
            vet: document.getElementById('veterinario').value.trim(),
            obs: document.getElementById('observaciones').value.trim()
        });
        renderLista(false);
        document.getElementById('estadoPasaporte').textContent = 'Registro clínico agregado.';
    });

    document.getElementById('btnAlertas').addEventListener('click', function () {
        renderLista(true);
        document.getElementById('estadoPasaporte').textContent = 'Filtro de alertas (≤ 7 días) aplicado.';
    });
});