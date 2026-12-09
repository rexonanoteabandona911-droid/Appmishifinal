using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mishi_App_para_web;
using Mishi_App_para_web.Models;

namespace Mishi_App_para_web.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class DonacionesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public DonacionesController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Donacion>>> GetDonaciones()
        {
            var donaciones = await _context.Donaciones
                .AsNoTracking()
                .OrderBy(d => d.Id)
                .ToListAsync();

            return Ok(donaciones);
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<Donacion>> GetDonacion(int id)
        {
            if (id <= 0)
            {
                return BadRequest(new { message = "El ID de la donación no es válido." });
            }

            var donacion = await _context.Donaciones
                .AsNoTracking()
                .FirstOrDefaultAsync(d => d.Id == id);

            if (donacion == null)
            {
                return NotFound(new { message = "No se encontró la donación." });
            }

            return Ok(donacion);
        }

        private async Task<(bool EsValido, int? UsuarioIdNormalizado, string Error)> ValidarUsuarioIdAsync(int? usuarioId)
        {
            if (!usuarioId.HasValue || usuarioId.Value <= 0)
            {
                return (true, null, string.Empty);
            }

            var existeUsuario = await _context.Usuarios.AnyAsync(u => u.Id == usuarioId.Value);
            if (!existeUsuario)
            {
                return (false, null, $"El usuario con ID {usuarioId.Value} no existe.");
            }

            return (true, usuarioId.Value, string.Empty);
        }

        private static string? NormalizarObservaciones(string? obs)
        {
            if (string.IsNullOrWhiteSpace(obs))
                return null;

            var limpio = obs.Trim();
            return limpio.Length > 200 ? limpio[..200] : limpio;
        }

        private static string NormalizarTipoInsumo(string tipo)
        {
            var limpio = tipo.Trim();
            return limpio.Length > 60 ? limpio[..60] : limpio;
        }

        [HttpPost]
        public async Task<ActionResult<Donacion>> PostDonacion([FromBody] Donacion? donacion)
        {
            if (donacion == null)
            {
                return BadRequest(new { message = "No se recibieron datos válidos para registrar la donación." });
            }

            if (string.IsNullOrWhiteSpace(donacion.TipoInsumo))
            {
                return BadRequest(new { message = "Debes ingresar el tipo de insumo." });
            }

            if (donacion.Cantidad <= 0)
            {
                return BadRequest(new { message = "La cantidad debe ser mayor que cero." });
            }

            var validacionUsuario = await ValidarUsuarioIdAsync(donacion.UsuarioId);
            if (!validacionUsuario.EsValido)
            {
                return BadRequest(new { message = validacionUsuario.Error });
            }

            donacion.Id = 0;
            donacion.UsuarioId = validacionUsuario.UsuarioIdNormalizado;
            donacion.TipoInsumo = NormalizarTipoInsumo(donacion.TipoInsumo);
            donacion.Observaciones = NormalizarObservaciones(donacion.Observaciones);

            if (donacion.FechaDonacion == default || donacion.FechaDonacion.Year < 2000)
            {
                donacion.FechaDonacion = DateTime.Now;
            }

            try
            {
                _context.Donaciones.Add(donacion);
                await _context.SaveChangesAsync();

                return CreatedAtAction(nameof(GetDonacion), new { id = donacion.Id }, donacion);
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "No se pudo guardar la donación por una restricción de base de datos.",
                    detail = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> PutDonacion(int id, [FromBody] Donacion? datos)
        {
            if (id <= 0)
            {
                return BadRequest(new { message = "El ID de la donación no es válido." });
            }

            if (datos == null)
            {
                return BadRequest(new { message = "No se recibieron datos válidos para actualizar la donación." });
            }

            if (datos.Id != 0 && id != datos.Id)
            {
                return BadRequest(new { message = "El ID de la ruta no coincide con el registro." });
            }

            if (string.IsNullOrWhiteSpace(datos.TipoInsumo))
            {
                return BadRequest(new { message = "Debes ingresar el tipo de insumo." });
            }

            if (datos.Cantidad <= 0)
            {
                return BadRequest(new { message = "La cantidad debe ser mayor que cero." });
            }

            var validacionUsuario = await ValidarUsuarioIdAsync(datos.UsuarioId);
            if (!validacionUsuario.EsValido)
            {
                return BadRequest(new { message = validacionUsuario.Error });
            }

            var donacion = await _context.Donaciones.FindAsync(id);
            if (donacion == null)
            {
                return NotFound(new { message = "No se encontró la donación." });
            }

            donacion.UsuarioId = validacionUsuario.UsuarioIdNormalizado;
            donacion.TipoInsumo = NormalizarTipoInsumo(datos.TipoInsumo);
            donacion.Cantidad = datos.Cantidad;
            donacion.FechaDonacion = (datos.FechaDonacion == default || datos.FechaDonacion.Year < 2000)
                ? donacion.FechaDonacion
                : datos.FechaDonacion;
            donacion.Observaciones = NormalizarObservaciones(datos.Observaciones);

            try
            {
                await _context.SaveChangesAsync();
                return NoContent();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "No se pudo actualizar la donación por una restricción de base de datos.",
                    detail = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteDonacion(int id)
        {
            if (id <= 0)
            {
                return BadRequest(new { message = "El ID de la donación no es válido." });
            }

            var donacion = await _context.Donaciones.FindAsync(id);
            if (donacion == null)
            {
                return NotFound(new { message = "No se encontró la donación." });
            }

            try
            {
                _context.Donaciones.Remove(donacion);
                await _context.SaveChangesAsync();
                return NoContent();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "No se pudo eliminar la donación por una restricción de base de datos.",
                    detail = ex.InnerException?.Message ?? ex.Message
                });
            }
        }
    }
}