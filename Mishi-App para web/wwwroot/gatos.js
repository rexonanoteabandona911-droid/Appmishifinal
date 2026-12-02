// @ts-nocheck
// gatos.js
var GATOS = [
    { nombre: 'Felipe', raza: 'Siamés', img: 'img/felipe.png' },
    { nombre: 'Pelusa', raza: 'Angora', img: 'img/pelusa.png' },
    { nombre: 'Garfield', raza: 'Angora', img: 'img/garfield.png' },
    { nombre: 'Linda', raza: 'Persa', img: 'img/linda.png' },
    { nombre: 'Luciana', raza: 'Mestizo', img: 'img/luciana.png' },
    { nombre: 'Minnie', raza: 'Mestizo', img: 'img/minnie.png' },
    { nombre: 'Sorbete', raza: 'Mestizo', img: 'img/sorbete.png' },
    { nombre: 'Kimby', raza: 'Persa', img: 'img/kimby.png' },
    { nombre: 'Rubén', raza: 'Mestizo', img: 'img/ruben.png' },
    { nombre: 'Panchito', raza: 'Mestizo', img: 'img/panchito.png' },
    { nombre: 'Pantalones', raza: 'Mestizo', img: 'img/pantalones.png' },
    { nombre: 'Linda', raza: 'Siamés', img: 'img/linda.png' },
    { nombre: 'Capuchino', raza: 'Siamés', img: 'img/capuchino.png' },
    { nombre: 'Despeinado', raza: 'Angora', img: 'img/despeinado.png' },
    { nombre: 'Mishi', raza: 'Angora', img: 'img/mishi.png' },
    { nombre: 'Mandarino', raza: 'Mestizo', img: 'img/mandarino.png' }
];

var catalogo = GATOS.slice();
var estado = { texto: '', raza: 'todas' };
var favoritos = [];

function normalizar(t) {
    return String(t || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

function escapar(t) {
    var d = document.createElement('div');
    d.textContent = t == null ? '' : String(t);
    return d.innerHTML;
}

function resolverImg(valor, nombre) {
    var ruta = String(valor || '').trim();
    if (ruta) {
        if (/^(https?:\/\/|data:|\/|\.\.?\/|img\/)/i.test(ruta)) {
            return ruta;
        }
        return 'img/' + ruta;
    }
    var slug = normalizar(nombre).replace(/[^a-z0-9]+/g, '');
    return slug ? 'img/' + slug + '.png' : '';
}

function idGato(g) {
    return normalizar(g.nombre) + '-' + normalizar(g.raza);
}

function cargarFavoritos() {
    try {
        var guardados = JSON.parse(localStorage.getItem('gatosFavoritos') || '[]');
        favoritos = Array.isArray(guardados) ? guardados : [];
    } catch (e) {
        favoritos = [];
    }
}

function guardarFavoritos() {
    try {
        localStorage.setItem('gatosFavoritos', JSON.stringify(favoritos));
    } catch (e) { }
}

function normalizarItemApi(g, idx) {
    var nombre = g.Nombre || g.nombre || ('Gatito #' + (idx + 1));
    var raza = g.Raza || g.raza || 'Mestizo';
    var imgBruta =
        g.Url_Foto || g.url_foto || g.urlFoto ||
        g.Foto_Url || g.foto_url || g.fotoUrl ||
        g.Ruta_Foto || g.ruta_foto || g.rutaFoto ||
        g.Foto || g.foto || g.Imagen || g.imagen || '';

    var baseLocal = GATOS.find(function (item) {
        return normalizar(item.nombre) === normalizar(nombre);
    });

    return {
        nombre: nombre,
        raza: raza,
        img: resolverImg(imgBruta || (baseLocal && baseLocal.img) || '', nombre)
    };
}

function crearTarjetas() {
    var grid = document.getElementById('grid');
    if (!grid) return;

    var html = '';
    catalogo.forEach(function (g, i) {
        var id = idGato(g);
        var esFav = favoritos.indexOf(id) !== -1;
        var rutaImg = resolverImg(g.img, g.nombre);

        html +=
            '<article class="cat-card" style="--i:' + Math.min(i, 14) + '"' +
            ' data-id="' + escapar(id) + '"' +
            ' data-nombre="' + escapar(normalizar(g.nombre)) + '"' +
            ' data-raza="' + escapar(normalizar(g.raza)) + '">' +
            '<button type="button" class="fav' + (esFav ? ' activo' : '') + '" aria-label="Marcar como favorito" title="Favorito">' +
            '<i class="fa-' + (esFav ? 'solid' : 'regular') + ' fa-heart"></i></button>' +
            '<div class="cat-image-wrapper">' +
            (rutaImg
                ? '<img src="' + escapar(rutaImg) + '" alt="' + escapar(g.nombre) + '" loading="lazy">'
                : '<i class="fa-solid fa-paw sin-foto"></i>') +
            '</div>' +
            '<div class="cat-info">' +
            '<span class="badge"><i class="fa-solid fa-paw"></i> ' + escapar(g.raza) + '</span>' +
            '<h3>' + escapar(g.nombre) + '</h3>' +
            '</div>' +
            '<a href="Adopcion.html?gato=' + encodeURIComponent(g.nombre) + '" class="btn-adopt">' +
            '<i class="fa-solid fa-heart"></i> Adoptar</a>' +
            '</article>';
    });

    grid.innerHTML = html;
}

function crearFiltros() {
    var filtrosEl = document.getElementById('filtros');
    if (!filtrosEl) return;

    var razas = [];
    catalogo.forEach(function (g) {
        if (g.raza && razas.indexOf(g.raza) === -1) razas.push(g.raza);
    });

    var html = '<button type="button" class="chip' + (estado.raza === 'todas' ? ' activo' : '') + '" data-raza="todas"><i class="fa-solid fa-border-all"></i> Todos</button>';
    razas.forEach(function (r) {
        var normRaza = normalizar(r);
        var act = estado.raza === normRaza ? ' activo' : '';
        html += '<button type="button" class="chip' + act + '" data-raza="' + escapar(normRaza) + '">' + escapar(r) + '</button>';
    });
    html += '<button type="button" class="chip' + (estado.raza === 'favoritos' ? ' activo' : '') + '" data-raza="favoritos"><i class="fa-solid fa-heart"></i> Favoritos</button>';
    html += '<span class="contador" id="contador"></span>';

    filtrosEl.innerHTML = html;
}

function filtrarGatos() {
    var inputElem = document.getElementById('searchInput');
    if (!inputElem) return;

    estado.texto = normalizar(inputElem.value);
    var btnLimpiar = document.getElementById('btnLimpiar');
    if (btnLimpiar) {
        btnLimpiar.classList.toggle('visible', inputElem.value.length > 0);
    }

    var cards = document.querySelectorAll('.cat-card');
    var visibles = 0;

    for (var i = 0; i < cards.length; i++) {
        var card = cards[i];
        var nombre = card.getAttribute('data-nombre') || '';
        var raza = card.getAttribute('data-raza') || '';
        var id = card.getAttribute('data-id');

        var coincideTexto = nombre.indexOf(estado.texto) !== -1 || raza.indexOf(estado.texto) !== -1;
        var coincideRaza = estado.raza === 'todas' ||
            (estado.raza === 'favoritos' ? favoritos.indexOf(id) !== -1 : raza === estado.raza);

        if (coincideTexto && coincideRaza) {
            card.style.display = 'flex';
            visibles++;
        } else {
            card.style.display = 'none';
        }
    }

    var contadorEl = document.getElementById('contador');
    if (contadorEl) {
        contadorEl.innerHTML = 'Mostrando <b>' + visibles + '</b> de <b>' + cards.length + '</b> gatitos';
    }

    var vacio = document.getElementById('vacio');
    if (vacio) {
        vacio.classList.toggle('visible', visibles === 0);
        var h3 = vacio.querySelector('h3');
        var p = vacio.querySelector('p');
        if (h3 && p) {
            if (visibles === 0 && estado.raza === 'favoritos' && !estado.texto) {
                h3.textContent = 'Aún no tienes favoritos';
                p.textContent = 'Toca el corazón de un gatito para guardarlo aquí.';
            } else {
                h3.textContent = 'No encontramos ese gatito';
                p.textContent = 'Prueba con otro nombre o raza, o quita los filtros.';
            }
        }
    }
}

function seleccionarRaza(raza) {
    estado.raza = raza || 'todas';
    var chips = document.querySelectorAll('#filtros .chip');
    for (var i = 0; i < chips.length; i++) {
        chips[i].classList.toggle('activo', chips[i].getAttribute('data-raza') === estado.raza);
    }
    filtrarGatos();
}

function reiniciar() {
    var buscador = document.getElementById('searchInput');
    if (buscador) buscador.value = '';
    seleccionarRaza('todas');
}

function configurarMenu() {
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
}

function intentarCargarApi() {
    fetch('/api/Gatos')
        .then(function (r) {
            if (!r.ok) throw new Error();
            return r.json();
        })
        .then(function (data) {
            if (Array.isArray(data) && data.length > 0) {
                catalogo = data.map(normalizarItemApi);
                crearTarjetas();
                crearFiltros();
                filtrarGatos();
            }
        })
        .catch(function () {
            // Mantiene el arreglo local GATOS sin interrumpir la vista
        });
}

document.addEventListener('DOMContentLoaded', function () {
    configurarMenu();
    cargarFavoritos();
    crearTarjetas();
    crearFiltros();

    var buscador = document.getElementById('searchInput');
    if (buscador) {
        buscador.addEventListener('input', filtrarGatos);
        buscador.addEventListener('keyup', filtrarGatos);
    }

    var btnLimpiar = document.getElementById('btnLimpiar');
    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', function () {
            if (buscador) {
                buscador.value = '';
                buscador.focus();
            }
            filtrarGatos();
        });
    }

    var btnReset = document.getElementById('btnReset');
    if (btnReset) {
        btnReset.addEventListener('click', reiniciar);
    }

    var filtrosEl = document.getElementById('filtros');
    if (filtrosEl) {
        filtrosEl.addEventListener('click', function (e) {
            var chip = e.target.closest('.chip');
            if (chip) seleccionarRaza(chip.getAttribute('data-raza'));
        });
    }

    var grid = document.getElementById('grid');
    if (grid) {
        grid.addEventListener('click', function (e) {
            var boton = e.target.closest('.fav');
            if (!boton) return;

            var card = boton.closest('.cat-card');
            if (!card) return;

            var id = card.getAttribute('data-id');
            var pos = favoritos.indexOf(id);
            var activo = pos === -1;

            if (activo) favoritos.push(id);
            else favoritos.splice(pos, 1);

            guardarFavoritos();

            boton.classList.toggle('activo', activo);
            var icono = boton.querySelector('i');
            if (icono) {
                icono.className = 'fa-' + (activo ? 'solid' : 'regular') + ' fa-heart';
            }

            if (estado.raza === 'favoritos') filtrarGatos();
        });

        grid.addEventListener('error', function (e) {
            if (!e.target || e.target.tagName !== 'IMG') return;
            var marco = e.target.parentNode;
            if (marco) {
                marco.innerHTML = '<i class="fa-solid fa-paw sin-foto"></i>';
            }
        }, true);
    }

    filtrarGatos();
    intentarCargarApi();
});
