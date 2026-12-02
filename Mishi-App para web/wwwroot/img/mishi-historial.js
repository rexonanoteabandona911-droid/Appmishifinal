function detectarPantalla() {
    var path = (window.location.pathname || '').toLowerCase();
    var params = new URLSearchParams(window.location.search || '');

    if (params.get('id') && path.indexOf('gato') !== -1) return 'Ficha de gato';
    if (path.indexOf('gestion-gatos') !== -1) return 'Gestión Gatos';
    if (path.indexOf('gatos') !== -1) return 'Catálogo';
    if (path.indexOf('gestion-adopciones') !== -1) return 'Gestión Adopciones';
    if (path.indexOf('adopcion') !== -1) return 'Adopción';
    if (path.indexOf('donaciones') !== -1) return 'Donaciones';
    if (path.indexOf('gestion-usuarios') !== -1) return 'Gestión Usuarios';
    if (path.indexOf('gestion-solicitudes') !== -1) return 'Gestión Solicitudes';
    if (path.indexOf('gestion-reportes') !== -1) return 'Gestión Reportes';
    if (path.indexOf('gestion-vacunas') !== -1) return 'Gestión Vacunas';
    if (path.indexOf('gestion-historiales') !== -1) return 'Historial Médico';
    if (path.indexOf('seguimientos') !== -1) return 'Seguimientos Post-Adopción';
    if (path.indexOf('estadistica') !== -1) return 'Estadística Felina';
    if (path.indexOf('purrfect') !== -1) return 'Purr-fect Match';
    if (path.indexOf('pasaporte') !== -1) return 'Pasaporte Médico';
    if (path.indexOf('login') !== -1) return 'Login';
    if (path.indexOf('registro') !== -1) return 'Registro';
    if (path.indexOf('perfil') !== -1) return 'Perfil';
    if (path.indexOf('index') !== -1 || path === '/' || path === '') return 'Inicio';
    return 'Formulario / Pantalla';
}