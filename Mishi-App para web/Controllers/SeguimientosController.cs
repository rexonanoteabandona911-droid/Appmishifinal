using System.Data;
using System.Data.Common;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mishi_App_para_web.Models;

namespace Mishi_App_para_web.Controllers
{
    [Route("api/seguimientos")]
    [ApiController]
    public class SeguimientosController : ControllerBase
    {
        private readonly AppDbContext _context;

        public SeguimientosController(AppDbContext context)
        {
            _context = context;
        }

        private sealed class AdopcionFila
        {
            public int IdAdopcion { get; set; }
            public string NombreAdoptante { get; set; } = "Sin adoptante";
            public string NombreGato { get; set; } = "Sin gato";
        }

        private sealed class AdoptanteFila
        {
            public int IdAdoptante { get; set; }
            public int IdUsuario { get; set; }
            public string Direccion { get; set; } = string.Empty;
        }

        private sealed class SeguimientoEntrada
        {
            public int IdSeguimiento { get; set; }
            public int IdAdopcion { get; set; }
            public int IdUsuario { get; set; }
            public DateTime? Fecha { get; set; }
            public string TipoSeguimiento { get; set; } = string.Empty;
            public string EstadoGato { get; set; } = string.Empty;
            public string? Observaciones { get; set; }
        }

        private static int LeerInt(JsonElement root, params string[] nombres)
        {
            foreach (string nombre in nombres)
            {
                if (root.TryGetProperty(nombre, out JsonElement prop))
                {
                    if (prop.ValueKind == JsonValueKind.Number && prop.TryGetInt32(out int val))
                        return val;
                    if (prop.ValueKind == JsonValueKind.String && int.TryParse(prop.GetString(), out int parsed))
                        return parsed;
                }
            }
            return 0;
        }

        private static string LeerString(JsonElement root, params string[] nombres)
        {
            foreach (string nombre in nombres)
            {
                if (root.TryGetProperty(nombre, out JsonElement prop))
                {
                    if (prop.ValueKind == JsonValueKind.String)
                        return prop.GetString() ?? string.Empty;
                    if (prop.ValueKind != JsonValueKind.Null && prop.ValueKind != JsonValueKind.Undefined)
                        return prop.ToString();
                }
            }
            return string.Empty;
        }

        private static DateTime LeerFecha(JsonElement root, params string[] nombres)
        {
            string raw = LeerString(root, nombres);
            if (!string.IsNullOrWhiteSpace(raw) && DateTime.TryParse(raw, out DateTime dt))
                return dt.Date;
            return DateTime.Today;
        }

        private static SeguimientoEntrada ParsearEntrada(JsonElement body)
        {
            JsonElement root = body.ValueKind == JsonValueKind.Object && body.TryGetProperty("datos", out JsonElement inner) && inner.ValueKind == JsonValueKind.Object
                ? inner
                : body;

            return new SeguimientoEntrada
            {
                IdSeguimiento = LeerInt(root, "id_seguimiento", "IdSeguimiento", "idSeguimiento", "id", "Id"),
                IdAdopcion = LeerInt(root, "id_adopcion", "IdAdopcion", "idAdopcion"),
                IdUsuario = LeerInt(root, "id_usuario", "IdUsuario", "idUsuario"),
                Fecha = LeerFecha(root, "Fecha", "fecha"),
                TipoSeguimiento = LeerString(root, "Tipo_Seguimiento", "TipoSeguimiento", "tipo_seguimiento", "tipoSeguimiento", "tipo", "Tipo").Trim(),
                EstadoGato = LeerString(root, "Estado_Gato", "EstadoGato", "estado_gato", "estadoGato", "estado", "Estado").Trim(),
                Observaciones = LeerString(root, "Observaciones", "observaciones").Trim()
            };
        }

        private async Task<List<AdopcionFila>> LeerAdopcionesAsync()
        {
            var lista = new List<AdopcionFila>();
            DbConnection conn = _context.Database.GetDbConnection();
            bool abrirAqui = conn.State != ConnectionState.Open;

            if (abrirAqui)
                await conn.OpenAsync();

            try
            {
                using DbCommand cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT id_adopcion, Nombre_Adoptante, Nombre_Gato FROM dbo.Adopciones";

                using DbDataReader reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    lista.Add(new AdopcionFila
                    {
                        IdAdopcion = reader.GetInt32(0),
                        NombreAdoptante = reader.IsDBNull(1) ? "Sin adoptante" : reader.GetString(1),
                        NombreGato = reader.IsDBNull(2) ? "Sin gato" : reader.GetString(2)
                    });
                }
            }
            finally
            {
                if (abrirAqui && conn.State == ConnectionState.Open)
                    await conn.CloseAsync();
            }

            return lista.OrderBy(x => x.IdAdopcion).ToList();
        }

        private async Task<List<AdoptanteFila>> LeerAdoptantesAsync()
        {
            var lista = new List<AdoptanteFila>();
            DbConnection conn = _context.Database.GetDbConnection();
            bool abrirAqui = conn.State != ConnectionState.Open;

            if (abrirAqui)
                await conn.OpenAsync();

            try
            {
                using DbCommand cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT id_adoptante, id_usuario, Direccion FROM dbo.Adoptantes";

                using DbDataReader reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    lista.Add(new AdoptanteFila
                    {
                        IdAdoptante = reader.GetInt32(0),
                        IdUsuario = reader.GetInt32(1),
                        Direccion = reader.IsDBNull(2) ? string.Empty : reader.GetString(2)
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

        private async Task<bool> ExisteAdopcionAsync(int idAdopcion)
        {
            DbConnection conn = _context.Database.GetDbConnection();
            bool abrirAqui = conn.State != ConnectionState.Open;

            if (abrirAqui)
                await conn.OpenAsync();

            try
            {
                using DbCommand cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT COUNT(1) FROM dbo.Adopciones WHERE id_adopcion = @id";

                DbParameter param = cmd.CreateParameter();
                param.ParameterName = "@id";
                param.Value = idAdopcion;
                cmd.Parameters.Add(param);

                object? valor = await cmd.ExecuteScalarAsync();
                return Convert.ToInt32(valor) > 0;
            }
            finally
            {
                if (abrirAqui && conn.State == ConnectionState.Open)
                    await conn.CloseAsync();
            }
        }

        private static void AplicarCamposAEntidad(Seguimiento entidad, SeguimientoEntrada entrada)
        {
            entidad.IdAdopcion = entrada.IdAdopcion;
            entidad.IdUsuario = entrada.IdUsuario;
            entidad.Fecha = (entrada.Fecha ?? DateTime.Today).Date;
            entidad.TipoSeguimiento = entrada.TipoSeguimiento;
            entidad.EstadoGato = entrada.EstadoGato;
            entidad.Observaciones = string.IsNullOrWhiteSpace(entrada.Observaciones) ? null : entrada.Observaciones;
        }

        // LISTAR SEGUIMIENTOS (ORDEN ASCENDENTE POR ID)
        [HttpGet]
        public async Task<IActionResult> ObtenerTodos()
        {
            var adopciones = await LeerAdopcionesAsync();
            var adoptantes = await LeerAdoptantesAsync();

            var mapaAdopciones = adopciones.ToDictionary(a => a.IdAdopcion);
            var mapaAdoptantesPorUsuario = adoptantes.ToDictionary(ad => ad.IdUsuario);

            var seguimientos = await (
                from s in _context.Seguimientos
                join u in _context.Usuarios
                    on s.IdUsuario equals u.Id
                orderby s.IdSeguimiento ascending
                select new
                {
                    s.IdSeguimiento,
                    s.IdAdopcion,
                    s.IdUsuario,
                    s.Fecha,
                    s.TipoSeguimiento,
                    s.EstadoGato,
                    s.Observaciones,
                    NombreUsuario = u.Nombre
                }
            ).ToListAsync();

            var resultado = seguimientos.Select(s =>
            {
                mapaAdopciones.TryGetValue(s.IdAdopcion, out var adop);
                mapaAdoptantesPorUsuario.TryGetValue(s.IdUsuario, out var adoptante);

                return new
                {
                    s.IdSeguimiento,
                    s.IdAdopcion,
                    s.IdUsuario,
                    IdAdoptante = adoptante?.IdAdoptante,
                    DireccionAdoptante = adoptante?.Direccion ?? "",
                    s.Fecha,
                    s.TipoSeguimiento,
                    s.EstadoGato,
                    s.Observaciones,
                    NombreAdoptante = adop?.NombreAdoptante ?? "Sin adoptante",
                    NombreGato = adop?.NombreGato ?? "Sin gato",
                    s.NombreUsuario
                };
            });

            return Ok(resultado);
        }

        // LISTAS PARA LOS SELECT
        [HttpGet("opciones")]
        public async Task<IActionResult> ObtenerOpciones()
        {
            var adopcionesRaw = await LeerAdopcionesAsync();

            var adopciones = adopcionesRaw.Select(a => new
            {
                id = a.IdAdopcion,
                nombre = $"Adopción #{a.IdAdopcion} - {a.NombreAdoptante} - {a.NombreGato}"
            }).ToList();

            var usuarios = await _context.Usuarios
                .OrderBy(u => u.Nombre)
                .Select(u => new
                {
                    id = u.Id,
                    nombre = u.Nombre
                })
                .ToListAsync();

            return Ok(new
            {
                adopciones,
                usuarios
            });
        }

        // AGREGAR
        [HttpPost]
        public async Task<IActionResult> Agregar([FromBody] JsonElement body)
        {
            if (body.ValueKind != JsonValueKind.Object)
                return BadRequest(new { mensaje = "El formato JSON enviado no es válido." });

            SeguimientoEntrada entrada = ParsearEntrada(body);

            if (entrada.IdAdopcion <= 0)
                return BadRequest(new { mensaje = "Debes seleccionar una adopción válida." });

            if (entrada.IdUsuario <= 0)
                return BadRequest(new { mensaje = "Debes seleccionar un usuario responsable válido." });

            if (string.IsNullOrWhiteSpace(entrada.TipoSeguimiento))
                return BadRequest(new { mensaje = "Debes seleccionar el tipo de seguimiento." });

            if (string.IsNullOrWhiteSpace(entrada.EstadoGato))
                return BadRequest(new { mensaje = "Debes seleccionar el estado del gato." });

            if (!await ExisteAdopcionAsync(entrada.IdAdopcion))
                return BadRequest(new { mensaje = "La adopción seleccionada no existe en la base de datos." });

            bool existeUsuario = await _context.Usuarios.AnyAsync(u => u.Id == entrada.IdUsuario);
            if (!existeUsuario)
                return BadRequest(new { mensaje = "El usuario responsable seleccionado no existe en la base de datos." });

            var nuevoSeguimiento = new Seguimiento();
            AplicarCamposAEntidad(nuevoSeguimiento, entrada);

            try
            {
                _context.Seguimientos.Add(nuevoSeguimiento);
                await _context.SaveChangesAsync();

                return Ok(new
                {
                    mensaje = "Seguimiento registrado correctamente.",
                    id = nuevoSeguimiento.IdSeguimiento
                });
            }
            catch (DbUpdateException ex)
            {
                string detalle = ex.InnerException?.Message ?? ex.Message;
                return BadRequest(new { mensaje = $"Error en base de datos al guardar: {detalle}" });
            }
        }

        // MODIFICAR
        [HttpPut("{id}")]
        public async Task<IActionResult> Modificar(int id, [FromBody] JsonElement body)
        {
            if (body.ValueKind != JsonValueKind.Object)
                return BadRequest(new { mensaje = "El formato JSON enviado no es válido." });

            SeguimientoEntrada entrada = ParsearEntrada(body);

            var seguimiento = await _context.Seguimientos.FindAsync(id);
            if (seguimiento == null)
                return NotFound(new { mensaje = "No se encontró el seguimiento." });

            if (entrada.IdAdopcion <= 0 || !await ExisteAdopcionAsync(entrada.IdAdopcion))
                return BadRequest(new { mensaje = "La adopción seleccionada no existe en la base de datos." });

            bool existeUsuario = await _context.Usuarios.AnyAsync(u => u.Id == entrada.IdUsuario);
            if (entrada.IdUsuario <= 0 || !existeUsuario)
                return BadRequest(new { mensaje = "El usuario responsable seleccionado no existe en la base de datos." });

            if (string.IsNullOrWhiteSpace(entrada.TipoSeguimiento) || string.IsNullOrWhiteSpace(entrada.EstadoGato))
                return BadRequest(new { mensaje = "Tipo de seguimiento y estado del gato son obligatorios." });

            AplicarCamposAEntidad(seguimiento, entrada);

            try
            {
                await _context.SaveChangesAsync();
                return Ok(new { mensaje = "Seguimiento modificado correctamente." });
            }
            catch (DbUpdateException ex)
            {
                string detalle = ex.InnerException?.Message ?? ex.Message;
                return BadRequest(new { mensaje = $"Error en base de datos al modificar: {detalle}" });
            }
        }

        // ELIMINAR
        [HttpDelete("{id}")]
        public async Task<IActionResult> Eliminar(int id)
        {
            var seguimiento = await _context.Seguimientos.FindAsync(id);
            if (seguimiento == null)
                return NotFound(new { mensaje = "No se encontró el seguimiento." });

            try
            {
                _context.Seguimientos.Remove(seguimiento);
                await _context.SaveChangesAsync();
                return Ok(new { mensaje = "Seguimiento eliminado correctamente." });
            }
            catch (DbUpdateException ex)
            {
                string detalle = ex.InnerException?.Message ?? ex.Message;
                return BadRequest(new { mensaje = $"Error en base de datos al eliminar: {detalle}" });
            }
        }
    }
}