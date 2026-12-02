window.addEventListener('load', function () {
    var navToggle = document.getElementById('navToggle');
    if (navToggle) {
        navToggle.addEventListener('click', function () {
            document.getElementById('navMenu').classList.toggle('abierto');
        });
    }

    var KEY = 'mishi_historial_reciente';
    function leer() {
        try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (_) { return []; }
    }
    function guardar(arr) {
        localStorage.setItem(KEY, JSON.stringify(arr.slice(0, 10)));
    }

    function render() {
        var arr = leer();
        var cont = document.getElementById('listaVisitas');
        if (!arr.length) {
            cont.innerHTML = '<div class="item-visita"><span>No hay visitas recientes registradas.</span></div>';
            return;
        }
        cont.innerHTML = arr.map(function (v) {
            return '<div class="item-visita"><div><strong>' + v.titulo + '</strong> <span style="color:var(--soft-pink)">(' + v.pantalla + ')</span><br>' +
                '<span style="font-size:.74rem; color:rgba(255,255,255,.7)">' + v.fecha + '</span></div>' +
                '<a href="' + v.url + '">Ir <i class="fa-solid fa-arrow-up-right-from-square"></i></a></div>';
        }).join('');
    }

    document.getElementById('historialForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var arr = leer();
        arr.unshift({
            pantalla: document.getElementById('pantalla').value,
            titulo: document.getElementById('tituloMostrado').value.trim(),
            url: document.getElementById('urlDestino').value.trim() || '#',
            idRef: document.getElementById('idReferencia').value || null,
            fecha: new Date().toLocaleString()
        });
        guardar(arr);
        render();
        document.getElementById('estadoHistorial').textContent = 'Visita guardada en el historial.';
    });

    document.getElementById('btnLimpiar').addEventListener('click', function () {
        localStorage.removeItem(KEY);
        render();
        document.getElementById('estadoHistorial').textContent = 'Historial limpiado.';
    });

    render();
});