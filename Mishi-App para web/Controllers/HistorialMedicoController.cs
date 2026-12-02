using System;
using System.Collections.Generic;
using System.Data;
using System.Data.Common;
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

        private sealed class AdopcionRow
        {
            public int IdAdopcion { get; set; }
            public string NombreAdoptante { get; set; } = string.Empty;
            public string NombreGato { get; set; } = string.Empty;
            public DateTime? FechaAdopcion { get; set; }
        }

        private async Task<List<AdopcionRow>> ObtenerAdopcionesAsync()
        {
            var lista = new List<AdopcionRow>();
            DbConnection conn = _context.Database.GetDbConnection();
            bool abrirAqui = conn.State != ConnectionState.Open;

            if (abrirAqui)
                await conn.OpenAsync();

            try
            {
                using DbCommand cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT id_adopcion, Nombre_Adoptante, Nombre_Gato, Fecha_Adopcion FROM dbo.Adopciones";

                using DbDataReader reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    lista.Add(new AdopcionRow
                    {
                        IdAdopcion = reader.GetInt32(0),
                        NombreAdoptante = reader.IsDBNull(1) ? string.Empty : reader.GetString(1),
                        NombreGato = reader.IsDBNull(2) ? string.Empty : reader.GetString(2),
                        FechaAdopcion = reader.IsDBNull(3) ? null : reader.GetDateTime(3)
                    });
                }
            }
            finally
            {
                if (abrirAqui && conn.State == ConnectionState.Open)
                    await conn.CloseAsync();
            }

            return lista;
        }

        // GET: api/HistorialMedico
        [HttpGet]
        public async Task<IActionResult> ObtenerTodos()
        {
            var adopciones = await ObtenerAdopcionesAsync();
            var usuarios = await _context.Usuarios
                .AsNoTracking()
                .OrderBy(u => u.Id)
                .Select(u => new { u.Id, u.Nombre, u.Rol })
                .ToListAsync();

            var historialesGatos = await (
                from h in _context.Set<HistorialMedico>().AsNoTracking()
                join g in _context.Gatos.AsNoTracking()
                    on h.IdGato equals g.Id
                orderby h.IdHistorial ascending
                select new
                {
                    h.IdHistorial,
                    h.IdGato,
                    Gato = g.Nombre,
                    EstadoGato = g.Estado,
                    SexoGato = g.Sexo,
                    h.Fecha,
                    h.TipoRegistro,
                    h.Descripcion,
                    h.Veterinario
                }
            ).ToListAsync();

            var resultado = historialesGatos.Select(h =>
            {
                var adop = adopciones.FirstOrDefault(a =>
                    string.Equals(a.NombreGato.Trim(), h.Gato.Trim(), StringComparison.OrdinalIgnoreCase));

                string vetTexto = (h.Veterinario ?? string.Empty).Trim();
                var usuarioMatch = usuarios.FirstOrDefault(u =>
                    !string.IsNullOrWhiteSpace(vetTexto) &&
                    string.Equals(u.Nombre.Trim(), vetTexto, StringComparison.OrdinalIgnoreCase));

                return new HistorialMedicoDto
                {
                    IdHistorial = h.IdHistorial,
                    IdGato = h.IdGato,
                    Gato = h.Gato,
                    EstadoGato = h.EstadoGato,
                    SexoGato = h.SexoGato ?? string.Empty,
                    IdAdopcion = adop?.IdAdopcion,
                    NombreAdoptante = adop != null && !string.IsNullOrWhiteSpace(adop.NombreAdoptante)
                        ? adop.NombreAdoptante
                        : "Sin adopción",
                    IdUsuario = usuarioMatch?.Id,
                    NombreUsuario = usuarioMatch?.Nombre ?? string.Empty,
                    Fecha = h.Fecha,
                    TipoRegistro = h.TipoRegistro,
                    Descripcion = h.Descripcion,
                    Veterinario = vetTexto
                };
            });

            return Ok(resultado);
        }

        // GET: api/HistorialMedico/gatos
        [HttpGet("gatos")]
        public async Task<IActionResult> ObtenerGatos()
        {
            var gatos = await _context.Gatos
                .AsNoTracking()
                .OrderBy(g => g.Id)
                .Select(g => new
                {
                    id = g.Id,
                    nombre = g.Nombre,
                    estado = g.Estado,
                    sexo = g.Sexo
                })
                .ToListAsync();

            return Ok(gatos);
        }

        // GET: api/HistorialMedico/usuarios
        [HttpGet("usuarios")]
        public async Task<IActionResult> ObtenerUsuarios()
        {
            var listaUsuarios = await _context.Usuarios
                .AsNoTracking()
                .OrderBy(u => u.Nombre)
                .Select(u => new
                {
                    id = u.Id,
                    nombre = u.Nombre,
                    rol = u.Rol
                })
                .ToListAsync();

            return Ok(listaUsuarios);
        }

        // POST: api/HistorialMedico
        [HttpPost]
        public async Task<IActionResult> Crear([FromBody] HistorialMedicoEntrada entrada)
        {
            var error = await Validar(entrada);
            if (error != null)
                return BadRequest(new { mensaje = error });

            var registro = new HistorialMedico
            {
                IdGato = entrada.IdGato,
                Fecha = entrada.Fecha.Date,
                TipoRegistro = entrada.TipoRegistro.Trim(),
                Descripcion = entrada.Descripcion.Trim(),
                Veterinario = string.IsNullOrWhiteSpace(entrada.Veterinario)
                    ? null
                    : entrada.Veterinario.Trim()
            };

            try
            {
                _context.Set<HistorialMedico>().Add(registro);
                await _context.SaveChangesAsync();

                return Ok(new
                {
                    mensaje = "Historial médico registrado correctamente.",
                    id = registro.IdHistorial
                });
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new { mensaje = ex.InnerException?.Message ?? ex.Message });
            }
        }

        // PUT: api/HistorialMedico/5
        [HttpPut("{id:int}")]
        public async Task<IActionResult> Modificar(int id, [FromBody] HistorialMedicoEntrada entrada)
        {
            var registro = await _context.Set<HistorialMedico>().FindAsync(id);
            if (registro == null)
                return NotFound(new { mensaje = "No se encontró el historial médico." });

            var error = await Validar(entrada);
            if (error != null)
                return BadRequest(new { mensaje = error });

            registro.IdGato = entrada.IdGato;
            registro.Fecha = entrada.Fecha.Date;
            registro.TipoRegistro = entrada.TipoRegistro.Trim();
            registro.Descripcion = entrada.Descripcion.Trim();
            registro.Veterinario = string.IsNullOrWhiteSpace(entrada.Veterinario)
                ? null
                : entrada.Veterinario.Trim();

            try
            {
                await _context.SaveChangesAsync();
                return Ok(new { mensaje = "Historial médico actualizado correctamente." });
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new { mensaje = ex.InnerException?.Message ?? ex.Message });
            }
        }

        // DELETE: api/HistorialMedico/5
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Eliminar(int id)
        {
            var registro = await _context.Set<HistorialMedico>().FindAsync(id);
            if (registro == null)
                return NotFound(new { mensaje = "No se encontró el historial médico." });

            try
            {
                _context.Set<HistorialMedico>().Remove(registro);
                await _context.SaveChangesAsync();
                return Ok(new { mensaje = "Historial médico eliminado correctamente." });
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new { mensaje = ex.InnerException?.Message ?? ex.Message });
            }
        }

        private async Task<string?> Validar(HistorialMedicoEntrada entrada)
        {
            if (entrada == null)
                return "No se recibieron datos del formulario.";

            if (entrada.IdGato <= 0)
                return "Selecciona un gato válido.";

            if (!await _context.Gatos.AnyAsync(g => g.Id == entrada.IdGato))
                return "El gato seleccionado no existe en dbo.Gatos.";

            if (entrada.Fecha == default)
                return "Selecciona la fecha del registro.";

            if (string.IsNullOrWhiteSpace(entrada.TipoRegistro))
                return "Escribe el tipo de registro.";

            if (entrada.TipoRegistro.Trim().Length > 30)
                return "El tipo de registro no puede superar 30 caracteres.";

            if (string.IsNullOrWhiteSpace(entrada.Descripcion))
                return "Escribe la descripción del historial.";

            if (entrada.Descripcion.Trim().Length > 300)
                return "La descripción no puede superar 300 caracteres.";

            if (entrada.Veterinario?.Trim().Length > 100)
                return "El veterinario no puede superar 100 caracteres.";

            return null;
        }
    }

    public class HistorialMedicoEntrada
    {
        public int IdGato { get; set; }
        public DateTime Fecha { get; set; }
        public string TipoRegistro { get; set; } = string.Empty;
        public string Descripcion { get; set; } = string.Empty;
        public string? Veterinario { get; set; }
    }

    public class HistorialMedicoDto
    {
        public int IdHistorial { get; set; }
        public int IdGato { get; set; }
        public string Gato { get; set; } = string.Empty;
        public string EstadoGato { get; set; } = string.Empty;
        public string SexoGato { get; set; } = string.Empty;
        public int? IdAdopcion { get; set; }
        public string NombreAdoptante { get; set; } = "Sin adopción";
        public int? IdUsuario { get; set; }
        public string NombreUsuario { get; set; } = string.Empty;
        public DateTime Fecha { get; set; }
        public string TipoRegistro { get; set; } = string.Empty;
        public string Descripcion { get; set; } = string.Empty;
        public string? Veterinario { get; set; }
    }
}
