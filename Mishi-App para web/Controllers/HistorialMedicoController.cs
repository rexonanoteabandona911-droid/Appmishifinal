using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mishi_App_para_web;
using Mishi_App_para_web.Models;

namespace Mishi_App_para_web.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class HistorialMedicoController : ControllerBase
    {
        private readonly AppDbContext _context;

        public HistorialMedicoController(AppDbContext context)
        {
            _context = context;
        }

        // LISTAR TODOS LOS HISTORIALES (PARA LA TABLA / FORMULARIO)
        [HttpGet]
        public async Task<IActionResult> ObtenerTodos()
        {
            var registros = await (
                from h in _context.HistorialesMedicos.AsNoTracking()
                join g in _context.Gatos.AsNoTracking() on h.IdGato equals g.Id into gj
                from gato in gj.DefaultIfEmpty()
                orderby h.IdHistorial
                select new
                {
                    idHistorial = h.IdHistorial,
                    idGato = h.IdGato,
                    nombreGato = gato != null ? gato.Nombre : ("Gato #" + h.IdGato),
                    estadoGato = gato != null ? gato.Estado : null,
                    fecha = h.Fecha,
                    tipoRegistro = !string.IsNullOrWhiteSpace(h.TipoRegistro) ? h.TipoRegistro : h.TipoEvento,
                    descripcion = h.Descripcion,
                    veterinario = h.Veterinario,
                    tipoEvento = h.TipoEvento,
                    fechaAplicacion = h.FechaAplicacion,
                    fechaProximoRefuerzo = h.FechaProximoRefuerzo
                }
            ).ToListAsync();

            return Ok(registros);
        }

        // CONSULTAR HISTORIAL DE UN GATO
        [HttpGet("gato/{idGato}")]
        public async Task<IActionResult> ObtenerPorGato(int idGato)
        {
            var registros = await _context.HistorialesMedicos
                .AsNoTracking()
                .Where(h => h.IdGato == idGato)
                .OrderByDescending(h => h.FechaAplicacion)
                .Select(h => new
                {
                    idHistorial = h.IdHistorial,
                    idGato = h.IdGato,
                    fecha = h.Fecha,
                    tipoRegistro = !string.IsNullOrWhiteSpace(h.TipoRegistro) ? h.TipoRegistro : h.TipoEvento,
                    descripcion = h.Descripcion,
                    veterinario = h.Veterinario,
                    tipoEvento = h.TipoEvento,
                    fechaAplicacion = h.FechaAplicacion,
                    fechaProximoRefuerzo = h.FechaProximoRefuerzo
                })
                .ToListAsync();

            return Ok(registros);
        }

        // GUARDAR
        [HttpPost]
        public async Task<IActionResult> Guardar([FromBody] HistorialMedicoEntrada datos)
        {
            if (datos == null)
                return BadRequest(new { mensaje = "Datos incorrectos." });

            if (!await _context.Gatos.AnyAsync(g => g.Id == datos.IdGato))
                return BadRequest(new { mensaje = "El gato no existe." });

            DateTime fecha = datos.Fecha != default
                ? datos.Fecha
                : datos.FechaAplicacion;

            if (fecha == default)
                return BadRequest(new { mensaje = "Debes indicar la fecha." });

            string tipoRegistro = !string.IsNullOrWhiteSpace(datos.TipoRegistro)
                ? datos.TipoRegistro.Trim()
                : (datos.TipoEvento ?? string.Empty).Trim();

            if (string.IsNullOrWhiteSpace(tipoRegistro))
                return BadRequest(new { mensaje = "Indica el tipo de registro." });

            if (tipoRegistro.Length > 30)
                return BadRequest(new { mensaje = "El tipo de registro supera los 30 caracteres." });

            if (string.IsNullOrWhiteSpace(datos.Descripcion))
                return BadRequest(new { mensaje = "Escribe una descripción." });

            if (datos.Descripcion.Trim().Length > 300)
                return BadRequest(new { mensaje = "La descripción supera los 300 caracteres." });

            if (!string.IsNullOrWhiteSpace(datos.Veterinario) && datos.Veterinario.Trim().Length > 100)
                return BadRequest(new { mensaje = "El nombre del veterinario supera los 100 caracteres." });

            DateTime fechaAplicacion = datos.FechaAplicacion != default
                ? datos.FechaAplicacion
                : fecha;

            if (datos.FechaProximoRefuerzo.HasValue &&
                datos.FechaProximoRefuerzo.Value.Date < fechaAplicacion.Date)
                return BadRequest(new { mensaje = "El refuerzo no puede ser anterior a la aplicación." });

            string tipoEvento = !string.IsNullOrWhiteSpace(datos.TipoEvento)
                ? datos.TipoEvento.Trim()
                : tipoRegistro;

            var registro = new HistorialMedico
            {
                IdGato = datos.IdGato,
                Fecha = fecha.Date,
                FechaAplicacion = fechaAplicacion.Date,
                FechaProximoRefuerzo = datos.FechaProximoRefuerzo?.Date,
                TipoRegistro = tipoRegistro,
                TipoEvento = tipoEvento.Length > 30 ? tipoEvento.Substring(0, 30) : tipoEvento,
                Descripcion = datos.Descripcion.Trim(),
                Veterinario = string.IsNullOrWhiteSpace(datos.Veterinario)
                    ? null
                    : datos.Veterinario.Trim()
            };

            _context.HistorialesMedicos.Add(registro);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                mensaje = "Registro guardado correctamente.",
                id = registro.IdHistorial
            });
        }

        // MODIFICAR
        [HttpPut("{id}")]
        public async Task<IActionResult> Modificar(int id, [FromBody] HistorialMedicoEntrada datos)
        {
            var registro = await _context.HistorialesMedicos.FindAsync(id);

            if (registro == null)
                return NotFound(new { mensaje = "Registro no encontrado." });

            if (datos == null || !await _context.Gatos.AnyAsync(g => g.Id == datos.IdGato))
                return BadRequest(new { mensaje = "Selecciona un gato válido." });

            DateTime fecha = datos.Fecha != default
                ? datos.Fecha
                : datos.FechaAplicacion;

            if (fecha == default)
                return BadRequest(new { mensaje = "Completa la fecha del registro." });

            string tipoRegistro = !string.IsNullOrWhiteSpace(datos.TipoRegistro)
                ? datos.TipoRegistro.Trim()
                : (datos.TipoEvento ?? string.Empty).Trim();

            if (string.IsNullOrWhiteSpace(tipoRegistro))
                return BadRequest(new { mensaje = "Completa el tipo de registro." });

            if (tipoRegistro.Length > 30 ||
                string.IsNullOrWhiteSpace(datos.Descripcion) ||
                datos.Descripcion.Trim().Length > 300 ||
                (!string.IsNullOrWhiteSpace(datos.Veterinario) && datos.Veterinario.Trim().Length > 100))
                return BadRequest(new { mensaje = "Revisa la longitud de los campos." });

            DateTime fechaAplicacion = datos.FechaAplicacion != default
                ? datos.FechaAplicacion
                : fecha;

            if (datos.FechaProximoRefuerzo.HasValue &&
                datos.FechaProximoRefuerzo.Value.Date < fechaAplicacion.Date)
                return BadRequest(new { mensaje = "El refuerzo no puede ser anterior a la aplicación." });

            string tipoEvento = !string.IsNullOrWhiteSpace(datos.TipoEvento)
                ? datos.TipoEvento.Trim()
                : tipoRegistro;

            registro.IdGato = datos.IdGato;
            registro.Fecha = fecha.Date;
            registro.FechaAplicacion = fechaAplicacion.Date;
            registro.FechaProximoRefuerzo = datos.FechaProximoRefuerzo?.Date;
            registro.TipoRegistro = tipoRegistro;
            registro.TipoEvento = tipoEvento.Length > 30 ? tipoEvento.Substring(0, 30) : tipoEvento;
            registro.Descripcion = datos.Descripcion.Trim();
            registro.Veterinario = string.IsNullOrWhiteSpace(datos.Veterinario)
                ? null
                : datos.Veterinario.Trim();

            await _context.SaveChangesAsync();

            return Ok(new { mensaje = "Registro actualizado correctamente." });
        }

        // ELIMINAR
        [HttpDelete("{id}")]
        public async Task<IActionResult> Eliminar(int id)
        {
            var registro = await _context.HistorialesMedicos.FindAsync(id);

            if (registro == null)
                return NotFound(new { mensaje = "Registro no encontrado." });

            _context.HistorialesMedicos.Remove(registro);
            await _context.SaveChangesAsync();

            return Ok(new { mensaje = "Registro eliminado correctamente." });
        }
    }

    public class HistorialMedicoEntrada
    {
        public int IdGato { get; set; }
        public DateTime Fecha { get; set; }
        public DateTime FechaAplicacion { get; set; }
        public DateTime? FechaProximoRefuerzo { get; set; }
        public string? TipoRegistro { get; set; }
        public string? TipoEvento { get; set; }
        public string Descripcion { get; set; } = string.Empty;
        public string? Veterinario { get; set; }
    }
}