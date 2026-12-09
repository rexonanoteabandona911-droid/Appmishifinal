using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace MishiApi.Controllers
{
    [ApiController]
    [Route("api/adopciones")]
    public class AdopcionesController : ControllerBase
    {
        private readonly string _cs;
        private static readonly DateTime FechaMinima = new DateTime(2000, 1, 1);

        public AdopcionesController(IConfiguration config)
        {
            _cs = config.GetConnectionString("MishiApi")
                ?? config.GetConnectionString("DefaultConnection")
                ?? throw new InvalidOperationException("Falta la cadena de conexión 'MishiApi' en appsettings.json.");
        }

        public class AdopcionUnicaDto
        {
            public string nombreAdoptante { get; set; } = string.Empty;
            public string nombreGato { get; set; } = string.Empty;
            public string? fechaAdopcion { get; set; }
            public string? observaciones { get; set; }
        }

        private static (bool EsValida, DateTime Fecha, string Error) ValidarFechaAdopcion(string? fechaRaw)
        {
            if (string.IsNullOrWhiteSpace(fechaRaw))
                return (false, DateTime.Today, "Selecciona una fecha de adopción válida.");

            if (!DateTime.TryParse(fechaRaw.Trim(), out var parsed))
                return (false, DateTime.Today, "La fecha de adopción no tiene un formato válido.");

            var fecha = parsed.Date;
            var hoy = DateTime.Today;

            if (fecha < FechaMinima)
                return (false, fecha, "La fecha de adopción no puede ser anterior al 01/01/2000.");

            if (fecha > hoy)
                return (false, fecha, "La fecha de adopción no puede ser futura.");

            return (true, fecha, string.Empty);
        }

        // GET: api/adopciones
        [HttpGet]
        public async Task<IActionResult> Listar()
        {
            try
            {
                using var con = new SqlConnection(_cs);
                await con.OpenAsync();

                using var cmd = new SqlCommand(@"
                    SELECT id_adopcion,
                           Nombre_Adoptante,
                           Nombre_Gato,
                           Fecha_Adopcion,
                           Observaciones
                    FROM dbo.Adopciones
                    ORDER BY id_adopcion ASC", con);

                using var r = await cmd.ExecuteReaderAsync();
                var lista = new List<object>();
                while (await r.ReadAsync())
                {
                    lista.Add(new
                    {
                        id = r.GetInt32(0),
                        adoptante = r.IsDBNull(1) ? "" : r.GetString(1),
                        gato = r.IsDBNull(2) ? "" : r.GetString(2),
                        fechaAdopcion = r.IsDBNull(3) ? "" : r.GetDateTime(3).ToString("yyyy-MM-dd"),
                        observaciones = r.IsDBNull(4) ? "" : r.GetString(4)
                    });
                }

                return Ok(lista);
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { mensaje = "Error de base de datos al consultar adopciones: " + ex.Message });
            }
        }

        // POST: api/adopciones
        [HttpPost]
        public async Task<IActionResult> Registrar([FromBody] AdopcionUnicaDto? d)
        {
            if (d == null || string.IsNullOrWhiteSpace(d.nombreAdoptante) || string.IsNullOrWhiteSpace(d.nombreGato))
                return BadRequest(new { mensaje = "Ingresa el nombre del adoptante y el nombre del gato." });

            var validacionFecha = ValidarFechaAdopcion(d.fechaAdopcion);
            if (!validacionFecha.EsValida)
                return BadRequest(new { mensaje = validacionFecha.Error });

            try
            {
                using var con = new SqlConnection(_cs);
                await con.OpenAsync();

                var obs = string.IsNullOrWhiteSpace(d.observaciones) ? null : d.observaciones.Trim();

                using var c = new SqlCommand(@"
                    INSERT INTO dbo.Adopciones (Nombre_Adoptante, Nombre_Gato, Fecha_Adopcion, Observaciones)
                    OUTPUT INSERTED.id_adopcion
                    VALUES (@a, @g, @f, @o)", con);

                c.Parameters.Add("@a", SqlDbType.NVarChar, 150).Value = d.nombreAdoptante.Trim();
                c.Parameters.Add("@g", SqlDbType.NVarChar, 150).Value = d.nombreGato.Trim();
                c.Parameters.Add("@f", SqlDbType.Date).Value = validacionFecha.Fecha;
                c.Parameters.Add("@o", SqlDbType.NVarChar, 300).Value = (object?)obs ?? DBNull.Value;

                var idAdopcion = Convert.ToInt32(await c.ExecuteScalarAsync());
                return Ok(new { mensaje = "Adopción registrada con éxito", id = idAdopcion });
            }
            catch (SqlException ex) when (ex.Number == 2627 || ex.Number == 2601)
            {
                return BadRequest(new { mensaje = "Ya existe un registro con ese valor único en Adopciones." });
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { mensaje = "Error interno en el servidor: " + ex.Message });
            }
        }

        // PUT: api/adopciones/{id}
        [HttpPut("{id:int}")]
        public async Task<IActionResult> Actualizar(int id, [FromBody] AdopcionUnicaDto? d)
        {
            if (d == null || string.IsNullOrWhiteSpace(d.nombreAdoptante) || string.IsNullOrWhiteSpace(d.nombreGato))
                return BadRequest(new { mensaje = "Ingresa el nombre del adoptante y el nombre del gato." });

            var validacionFecha = ValidarFechaAdopcion(d.fechaAdopcion);
            if (!validacionFecha.EsValida)
                return BadRequest(new { mensaje = validacionFecha.Error });

            try
            {
                using var con = new SqlConnection(_cs);
                await con.OpenAsync();

                var obs = string.IsNullOrWhiteSpace(d.observaciones) ? null : d.observaciones.Trim();

                using var c = new SqlCommand(@"
                    UPDATE dbo.Adopciones
                    SET Nombre_Adoptante = @a,
                        Nombre_Gato = @g,
                        Fecha_Adopcion = @f,
                        Observaciones = @o
                    WHERE id_adopcion = @id", con);

                c.Parameters.Add("@id", SqlDbType.Int).Value = id;
                c.Parameters.Add("@a", SqlDbType.NVarChar, 150).Value = d.nombreAdoptante.Trim();
                c.Parameters.Add("@g", SqlDbType.NVarChar, 150).Value = d.nombreGato.Trim();
                c.Parameters.Add("@f", SqlDbType.Date).Value = validacionFecha.Fecha;
                c.Parameters.Add("@o", SqlDbType.NVarChar, 300).Value = (object?)obs ?? DBNull.Value;

                int filas = await c.ExecuteNonQueryAsync();
                if (filas == 0)
                    return NotFound(new { mensaje = "Adopción no encontrada." });

                return Ok(new { mensaje = "Adopción actualizada con éxito" });
            }
            catch (SqlException ex) when (ex.Number == 2627 || ex.Number == 2601)
            {
                return BadRequest(new { mensaje = "Ya existe un registro con ese valor único en Adopciones." });
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { mensaje = "Error interno en el servidor: " + ex.Message });
            }
        }

        // DELETE: api/adopciones/{id}
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Eliminar(int id)
        {
            try
            {
                using var con = new SqlConnection(_cs);
                await con.OpenAsync();

                using var c = new SqlCommand("DELETE FROM dbo.Adopciones WHERE id_adopcion = @id", con);
                c.Parameters.Add("@id", SqlDbType.Int).Value = id;

                int filas = await c.ExecuteNonQueryAsync();
                if (filas == 0)
                    return NotFound(new { mensaje = "Adopción no encontrada." });

                return Ok(new { mensaje = "Adopción eliminada con éxito" });
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { mensaje = "Error interno en el servidor: " + ex.Message });
            }
        }
    }
}