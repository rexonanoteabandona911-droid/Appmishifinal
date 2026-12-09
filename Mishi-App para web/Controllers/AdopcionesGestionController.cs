using System.Data;
using System.Globalization;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace Mishi_App_para_web.Controllers
{
    [ApiController]
    [Route("api/gestion-adopciones")]
    public class AdopcionesGestionController : ControllerBase
    {
        private readonly string _cs;

        public AdopcionesGestionController(IConfiguration config)
        {
            _cs = config.GetConnectionString("MishiApi")
                ?? config.GetConnectionString("DefaultConnection")
                ?? config.GetConnectionString("MishiDb")
                ?? config.GetConnectionString("ConexionSql")
                ?? throw new InvalidOperationException("No se encontró la cadena de conexión MishiApi en appsettings.json.");
        }

        [HttpGet]
        public async Task<IActionResult> Listar([FromQuery] string? buscar = null, [FromQuery] string? filtro = null)
        {
            try
            {
                var lista = new List<Dictionary<string, object?>>();

                const string sql = @"
                    SELECT
                        a.id_adopcion,
                        a.id_solicitud,
                        a.Nombre_Adoptante,
                        a.Nombre_Gato,
                        a.Fecha_Adopcion,
                        a.Observaciones,
                        s.Estado AS Estado_Solicitud,
                        s.Fecha AS Fecha_Solicitud,
                        s.UsuarioId AS UsuarioId_Solicitud,
                        s.id_gato AS IdGato_Solicitud
                    FROM dbo.Adopciones a
                    LEFT JOIN dbo.Solicitudes s ON a.id_solicitud = s.Id
                    ORDER BY a.id_adopcion DESC;";

                using var conn = new SqlConnection(_cs);
                await conn.OpenAsync();

                using var cmd = new SqlCommand(sql, conn);
                using var reader = await cmd.ExecuteReaderAsync();

                while (await reader.ReadAsync())
                {
                    var fila = new Dictionary<string, object?>
                    {
                        ["id_adopcion"] = reader["id_adopcion"] == DBNull.Value ? 0 : Convert.ToInt32(reader["id_adopcion"]),
                        ["id_solicitud"] = reader["id_solicitud"] == DBNull.Value ? null : Convert.ToInt32(reader["id_solicitud"]),
                        ["nombre_Adoptante"] = reader["Nombre_Adoptante"] == DBNull.Value ? "" : reader["Nombre_Adoptante"].ToString(),
                        ["nombre_Gato"] = reader["Nombre_Gato"] == DBNull.Value ? "" : reader["Nombre_Gato"].ToString(),
                        ["fecha_Adopcion"] = reader["Fecha_Adopcion"] == DBNull.Value
                            ? null
                            : Convert.ToDateTime(reader["Fecha_Adopcion"]).ToString("yyyy-MM-dd"),
                        ["observaciones"] = reader["Observaciones"] == DBNull.Value ? "" : reader["Observaciones"].ToString(),
                        ["estado_Solicitud"] = reader["Estado_Solicitud"] == DBNull.Value ? null : reader["Estado_Solicitud"].ToString(),
                        ["fecha_Solicitud"] = reader["Fecha_Solicitud"] == DBNull.Value
                            ? null
                            : Convert.ToDateTime(reader["Fecha_Solicitud"]).ToString("yyyy-MM-dd"),
                        ["usuarioId_Solicitud"] = reader["UsuarioId_Solicitud"] == DBNull.Value ? null : Convert.ToInt32(reader["UsuarioId_Solicitud"]),
                        ["id_gato"] = reader["IdGato_Solicitud"] == DBNull.Value ? null : Convert.ToInt32(reader["IdGato_Solicitud"])
                    };

                    if (!string.IsNullOrWhiteSpace(buscar))
                    {
                        var q = buscar.Trim().ToLowerInvariant();
                        var coincide =
                            (fila["nombre_Adoptante"]?.ToString()?.ToLowerInvariant().Contains(q) ?? false) ||
                            (fila["nombre_Gato"]?.ToString()?.ToLowerInvariant().Contains(q) ?? false) ||
                            (fila["observaciones"]?.ToString()?.ToLowerInvariant().Contains(q) ?? false) ||
                            (fila["estado_Solicitud"]?.ToString()?.ToLowerInvariant().Contains(q) ?? false) ||
                            (fila["id_adopcion"]?.ToString()?.Contains(q) ?? false) ||
                            (fila["id_solicitud"]?.ToString()?.Contains(q) ?? false);

                        if (!coincide) continue;
                    }

                    if (!string.IsNullOrWhiteSpace(filtro))
                    {
                        var f = filtro.Trim().ToLowerInvariant();
                        var obsTexto = fila["observaciones"]?.ToString()?.ToLowerInvariant() ?? "";
                        var estadoSol = fila["estado_Solicitud"]?.ToString()?.ToLowerInvariant() ?? "";

                        if (f == "con-observaciones" && string.IsNullOrWhiteSpace(obsTexto)) continue;
                        if (f == "sin-observaciones" && !string.IsNullOrWhiteSpace(obsTexto)) continue;
                        if (f == "aprobada" && estadoSol != "aprobada") continue;
                        if (f == "pendiente" && estadoSol != "pendiente") continue;
                    }

                    lista.Add(fila);
                }

                return Ok(lista);
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { message = $"Error SQL ({ex.Number}): {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Error al listar adopciones: " + ObtenerDetalleExcepcion(ex) });
            }
        }

        [HttpGet("solicitudes")]
        public async Task<IActionResult> ListarSolicitudes()
        {
            try
            {
                var lista = new List<object>();

                using var conn = new SqlConnection(_cs);
                await conn.OpenAsync();

                var exprUsuario = await ConstruirExpresionNombreAsync(conn, "Usuarios", "u");
                var exprGato = await ConstruirExpresionNombreAsync(conn, "Gatos", "g");

                string sql = $@"
                    SELECT
                        s.Id,
                        s.UsuarioId,
                        s.id_gato,
                        s.Fecha,
                        s.Estado,
                        {exprUsuario} AS Nombre_Adoptante,
                        {exprGato} AS Nombre_Gato
                    FROM dbo.Solicitudes s
                    LEFT JOIN dbo.Usuarios u ON s.UsuarioId = u.Id
                    LEFT JOIN dbo.Gatos g ON s.id_gato = g.Id
                    ORDER BY s.Id ASC;";

                using var cmd = new SqlCommand(sql, conn);
                using var reader = await cmd.ExecuteReaderAsync();

                while (await reader.ReadAsync())
                {
                    lista.Add(new
                    {
                        id = reader["Id"] == DBNull.Value ? 0 : Convert.ToInt32(reader["Id"]),
                        usuarioId = reader["UsuarioId"] == DBNull.Value ? 0 : Convert.ToInt32(reader["UsuarioId"]),
                        id_gato = reader["id_gato"] == DBNull.Value ? 0 : Convert.ToInt32(reader["id_gato"]),
                        fecha = reader["Fecha"] == DBNull.Value
                            ? null
                            : Convert.ToDateTime(reader["Fecha"]).ToString("yyyy-MM-dd"),
                        estado = reader["Estado"] == DBNull.Value ? "Pendiente" : reader["Estado"].ToString(),
                        nombre_Adoptante = reader["Nombre_Adoptante"] == DBNull.Value ? "" : reader["Nombre_Adoptante"].ToString(),
                        nombre_Gato = reader["Nombre_Gato"] == DBNull.Value ? "" : reader["Nombre_Gato"].ToString()
                    });
                }

                return Ok(lista);
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { message = $"Error SQL ({ex.Number}): {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Error al listar solicitudes: " + ObtenerDetalleExcepcion(ex) });
            }
        }

        [HttpGet("{id:int}")]
        public async Task<IActionResult> ObtenerPorId(int id)
        {
            if (id <= 0)
                return BadRequest(new { message = "El ID de adopción no es válido." });

            try
            {
                const string sql = @"
                    SELECT
                        a.id_adopcion,
                        a.id_solicitud,
                        a.Nombre_Adoptante,
                        a.Nombre_Gato,
                        a.Fecha_Adopcion,
                        a.Observaciones,
                        s.Estado AS Estado_Solicitud,
                        s.Fecha AS Fecha_Solicitud,
                        s.UsuarioId AS UsuarioId_Solicitud,
                        s.id_gato AS IdGato_Solicitud
                    FROM dbo.Adopciones a
                    LEFT JOIN dbo.Solicitudes s ON a.id_solicitud = s.Id
                    WHERE a.id_adopcion = @Id;";

                using var conn = new SqlConnection(_cs);
                await conn.OpenAsync();

                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;

                using var reader = await cmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                    return NotFound(new { message = "No se encontró la adopción indicada." });

                return Ok(new
                {
                    id_adopcion = reader["id_adopcion"] == DBNull.Value ? 0 : Convert.ToInt32(reader["id_adopcion"]),
                    id_solicitud = reader["id_solicitud"] == DBNull.Value ? (int?)null : Convert.ToInt32(reader["id_solicitud"]),
                    nombre_Adoptante = reader["Nombre_Adoptante"] == DBNull.Value ? "" : reader["Nombre_Adoptante"].ToString(),
                    nombre_Gato = reader["Nombre_Gato"] == DBNull.Value ? "" : reader["Nombre_Gato"].ToString(),
                    fecha_Adopcion = reader["Fecha_Adopcion"] == DBNull.Value
                        ? null
                        : Convert.ToDateTime(reader["Fecha_Adopcion"]).ToString("yyyy-MM-dd"),
                    observaciones = reader["Observaciones"] == DBNull.Value ? "" : reader["Observaciones"].ToString(),
                    estado_Solicitud = reader["Estado_Solicitud"] == DBNull.Value ? null : reader["Estado_Solicitud"].ToString(),
                    fecha_Solicitud = reader["Fecha_Solicitud"] == DBNull.Value
                        ? null
                        : Convert.ToDateTime(reader["Fecha_Solicitud"]).ToString("yyyy-MM-dd"),
                    usuarioId_Solicitud = reader["UsuarioId_Solicitud"] == DBNull.Value ? (int?)null : Convert.ToInt32(reader["UsuarioId_Solicitud"]),
                    id_gato = reader["IdGato_Solicitud"] == DBNull.Value ? (int?)null : Convert.ToInt32(reader["IdGato_Solicitud"])
                });
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { message = $"Error SQL ({ex.Number}): {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Error al obtener la adopción: " + ObtenerDetalleExcepcion(ex) });
            }
        }

        [HttpPost]
        public async Task<IActionResult> Crear([FromBody] JsonElement? body)
        {
            if (body == null || body.Value.ValueKind != JsonValueKind.Object)
                return BadRequest(new { message = "No se recibieron datos JSON válidos para crear la adopción." });

            var root = body.Value;

            string adoptante = LeerTexto(root, "nombre_Adoptante", "Nombre_Adoptante", "NombreAdoptante", "nombreAdoptante");
            string gato = LeerTexto(root, "nombre_Gato", "Nombre_Gato", "NombreGato", "nombreGato");
            string fechaRaw = LeerTexto(root, "fecha_Adopcion", "Fecha_Adopcion", "FechaAdopcion", "fechaAdopcion");
            string obsRaw = LeerTexto(root, "observaciones", "Observaciones");
            int? idSolicitud = LeerEnteroNulo(root, "id_solicitud", "IdSolicitud", "idSolicitud");

            if (string.IsNullOrWhiteSpace(adoptante) || string.IsNullOrWhiteSpace(gato))
                return BadRequest(new { message = "Debes ingresar el nombre del adoptante y el nombre del gato." });

            var validacionFecha = ValidarFechaAdopcion(fechaRaw);
            if (!validacionFecha.EsValida)
                return BadRequest(new { message = validacionFecha.Error });

            try
            {
                using var conn = new SqlConnection(_cs);
                await conn.OpenAsync();

                if (idSolicitud.HasValue && !await ExisteSolicitudAsync(conn, idSolicitud.Value))
                    return BadRequest(new { message = $"La solicitud #{idSolicitud.Value} no existe." });

                adoptante = LimitarLongitud(adoptante, 120)!;
                gato = LimitarLongitud(gato, 100)!;
                var obs = LimitarLongitud(string.IsNullOrWhiteSpace(obsRaw) ? null : obsRaw.Trim(), 300);

                const string sql = @"
                    INSERT INTO dbo.Adopciones
                        (id_solicitud, Nombre_Adoptante, Nombre_Gato, Fecha_Adopcion, Observaciones)
                    OUTPUT INSERTED.id_adopcion
                    VALUES
                        (@id_solicitud, @Nombre_Adoptante, @Nombre_Gato, @Fecha_Adopcion, @Observaciones);";

                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.Add("@id_solicitud", SqlDbType.Int).Value = (object?)idSolicitud ?? DBNull.Value;
                cmd.Parameters.Add("@Nombre_Adoptante", SqlDbType.NVarChar, 120).Value = adoptante;
                cmd.Parameters.Add("@Nombre_Gato", SqlDbType.NVarChar, 100).Value = gato;
                cmd.Parameters.Add("@Fecha_Adopcion", SqlDbType.Date).Value = validacionFecha.Fecha;
                cmd.Parameters.Add("@Observaciones", SqlDbType.NVarChar, 300).Value = (object?)obs ?? DBNull.Value;

                var nuevoIdObj = await cmd.ExecuteScalarAsync();
                var nuevoId = nuevoIdObj != null && nuevoIdObj != DBNull.Value ? Convert.ToInt32(nuevoIdObj) : 0;

                return StatusCode(201, new
                {
                    id_adopcion = nuevoId,
                    message = "Adopción registrada correctamente."
                });
            }
            catch (SqlException ex) when (ex.Number == 2627 || ex.Number == 2601)
            {
                return BadRequest(new { message = "Ya existe un registro duplicado en Adopciones." });
            }
            catch (SqlException ex) when (ex.Number == 547)
            {
                return BadRequest(new { message = "La solicitud vinculada no existe o infringe una restricción en Adopciones." });
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { message = $"Error SQL ({ex.Number}): {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Error al registrar la adopción: " + ObtenerDetalleExcepcion(ex) });
            }
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> Modificar(int id, [FromBody] JsonElement? body)
        {
            if (id <= 0)
                return BadRequest(new { message = "El ID de adopción no es válido." });

            if (body == null || body.Value.ValueKind != JsonValueKind.Object)
                return BadRequest(new { message = "No se recibieron datos JSON válidos para actualizar la adopción." });

            var root = body.Value;

            string adoptante = LeerTexto(root, "nombre_Adoptante", "Nombre_Adoptante", "NombreAdoptante", "nombreAdoptante");
            string gato = LeerTexto(root, "nombre_Gato", "Nombre_Gato", "NombreGato", "nombreGato");
            string fechaRaw = LeerTexto(root, "fecha_Adopcion", "Fecha_Adopcion", "FechaAdopcion", "fechaAdopcion");
            string obsRaw = LeerTexto(root, "observaciones", "Observaciones");
            int? idSolicitud = LeerEnteroNulo(root, "id_solicitud", "IdSolicitud", "idSolicitud");

            if (string.IsNullOrWhiteSpace(adoptante) || string.IsNullOrWhiteSpace(gato))
                return BadRequest(new { message = "Debes ingresar el nombre del adoptante y el nombre del gato." });

            var validacionFecha = ValidarFechaAdopcion(fechaRaw);
            if (!validacionFecha.EsValida)
                return BadRequest(new { message = validacionFecha.Error });

            try
            {
                using var conn = new SqlConnection(_cs);
                await conn.OpenAsync();

                if (!await ExisteAdopcionAsync(conn, id))
                    return NotFound(new { message = "No se encontró la adopción indicada." });

                if (idSolicitud.HasValue && !await ExisteSolicitudAsync(conn, idSolicitud.Value))
                    return BadRequest(new { message = $"La solicitud #{idSolicitud.Value} no existe." });

                adoptante = LimitarLongitud(adoptante, 120)!;
                gato = LimitarLongitud(gato, 100)!;
                var obs = LimitarLongitud(string.IsNullOrWhiteSpace(obsRaw) ? null : obsRaw.Trim(), 300);

                const string sql = @"
                    UPDATE dbo.Adopciones
                    SET
                        id_solicitud = @id_solicitud,
                        Nombre_Adoptante = @Nombre_Adoptante,
                        Nombre_Gato = @Nombre_Gato,
                        Fecha_Adopcion = @Fecha_Adopcion,
                        Observaciones = @Observaciones
                    WHERE id_adopcion = @Id;";

                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;
                cmd.Parameters.Add("@id_solicitud", SqlDbType.Int).Value = (object?)idSolicitud ?? DBNull.Value;
                cmd.Parameters.Add("@Nombre_Adoptante", SqlDbType.NVarChar, 120).Value = adoptante;
                cmd.Parameters.Add("@Nombre_Gato", SqlDbType.NVarChar, 100).Value = gato;
                cmd.Parameters.Add("@Fecha_Adopcion", SqlDbType.Date).Value = validacionFecha.Fecha;
                cmd.Parameters.Add("@Observaciones", SqlDbType.NVarChar, 300).Value = (object?)obs ?? DBNull.Value;

                var filas = await cmd.ExecuteNonQueryAsync();
                if (filas == 0)
                    return NotFound(new { message = "No se encontró la adopción indicada." });

                return Ok(new { message = "Adopción actualizada correctamente." });
            }
            catch (SqlException ex) when (ex.Number == 2627 || ex.Number == 2601)
            {
                return BadRequest(new { message = "Ya existe un registro con ese valor único en Adopciones." });
            }
            catch (SqlException ex) when (ex.Number == 547)
            {
                return BadRequest(new { message = "La solicitud seleccionada no existe o infringe una restricción en Adopciones." });
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { message = $"Error SQL ({ex.Number}): {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Error al modificar la adopción: " + ObtenerDetalleExcepcion(ex) });
            }
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Eliminar(int id)
        {
            if (id <= 0)
                return BadRequest(new { message = "El ID de adopción no es válido." });

            try
            {
                const string sql = "DELETE FROM dbo.Adopciones WHERE id_adopcion = @Id;";

                using var conn = new SqlConnection(_cs);
                await conn.OpenAsync();

                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;

                var filas = await cmd.ExecuteNonQueryAsync();
                if (filas == 0)
                    return NotFound(new { message = "No se encontró la adopción indicada." });

                return Ok(new { message = "Adopción eliminada correctamente." });
            }
            catch (SqlException ex) when (ex.Number == 547)
            {
                return BadRequest(new { message = "No se puede eliminar la adopción porque tiene registros relacionados." });
            }
            catch (SqlException ex)
            {
                return StatusCode(500, new { message = $"Error SQL ({ex.Number}): {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Error al eliminar la adopción: " + ObtenerDetalleExcepcion(ex) });
            }
        }

        private static async Task<string> ConstruirExpresionNombreAsync(SqlConnection conn, string tabla, string alias)
        {
            const string sqlCols = @"
                SELECT COLUMN_NAME
                FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = @Tabla;";

            using var cmd = new SqlCommand(sqlCols, conn);
            cmd.Parameters.Add("@Tabla", SqlDbType.NVarChar, 128).Value = tabla;

            var cols = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                cols.Add(reader.GetString(0));
            }

            if (cols.Contains("Nombres") && cols.Contains("Apellidos"))
                return $"LTRIM(RTRIM(CONCAT(ISNULL({alias}.[Nombres], ''), ' ', ISNULL({alias}.[Apellidos], ''))))";

            if (cols.Contains("Nombre") && cols.Contains("Apellido"))
                return $"LTRIM(RTRIM(CONCAT(ISNULL({alias}.[Nombre], ''), ' ', ISNULL({alias}.[Apellido], ''))))";

            string[] candidatos = { "NombreCompleto", "Nombre_Completo", "Nombre", "Nombres", "Usuario", "Name" };
            foreach (var c in candidatos)
            {
                if (cols.Contains(c))
                    return $"ISNULL(CAST({alias}.[{c}] AS NVARCHAR(200)), '')";
            }

            return "''";
        }

        private static async Task<bool> ExisteAdopcionAsync(SqlConnection conn, int idAdopcion)
        {
            const string sql = "SELECT COUNT(1) FROM dbo.Adopciones WHERE id_adopcion = @Id;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@Id", SqlDbType.Int).Value = idAdopcion;
            var res = await cmd.ExecuteScalarAsync();
            return res != null && res != DBNull.Value && Convert.ToInt32(res) > 0;
        }

        private static async Task<bool> ExisteSolicitudAsync(SqlConnection conn, int idSolicitud)
        {
            const string sql = "SELECT COUNT(1) FROM dbo.Solicitudes WHERE Id = @IdSolicitud;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@IdSolicitud", SqlDbType.Int).Value = idSolicitud;
            var res = await cmd.ExecuteScalarAsync();
            return res != null && res != DBNull.Value && Convert.ToInt32(res) > 0;
        }

        private static string LeerTexto(JsonElement root, params string[] nombres)
        {
            foreach (var nombre in nombres)
            {
                if (!root.TryGetProperty(nombre, out var prop)) continue;

                if (prop.ValueKind == JsonValueKind.String)
                {
                    var valor = prop.GetString()?.Trim();
                    if (!string.IsNullOrWhiteSpace(valor))
                        return valor;
                }
                else if (prop.ValueKind == JsonValueKind.Number)
                {
                    return prop.GetRawText().Trim();
                }
            }
            return string.Empty;
        }

        private static int? LeerEnteroNulo(JsonElement root, params string[] nombres)
        {
            foreach (var nombre in nombres)
            {
                if (!root.TryGetProperty(nombre, out var prop)) continue;

                if (prop.ValueKind == JsonValueKind.Number && prop.TryGetInt32(out var n) && n > 0)
                    return n;

                if (prop.ValueKind == JsonValueKind.String)
                {
                    var texto = prop.GetString()?.Trim();
                    if (!string.IsNullOrWhiteSpace(texto) && int.TryParse(texto, out var parsed) && parsed > 0)
                        return parsed;
                }
            }
            return null;
        }

        private static string? LimitarLongitud(string? texto, int max)
        {
            if (string.IsNullOrEmpty(texto)) return texto;
            return texto.Length <= max ? texto : texto[..max];
        }

        private static (bool EsValida, DateTime Fecha, string Error) ValidarFechaAdopcion(string? fechaTexto)
        {
            if (string.IsNullOrWhiteSpace(fechaTexto))
                return (false, DateTime.MinValue, "Debes indicar la fecha de adopción.");

            var formatos = new[] { "yyyy-MM-dd", "dd/MM/yyyy", "MM/dd/yyyy", "yyyy/MM/dd" };
            if (!DateTime.TryParseExact(
                    fechaTexto.Trim(),
                    formatos,
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.None,
                    out var fecha) &&
                !DateTime.TryParse(fechaTexto.Trim(), CultureInfo.CurrentCulture, DateTimeStyles.None, out fecha))
            {
                return (false, DateTime.MinValue, "El formato de la fecha de adopción no es válido.");
            }

            fecha = fecha.Date;

            if (fecha.Year < 1900)
                return (false, DateTime.MinValue, "La fecha de adopción no puede ser anterior al año 1900.");

            if (fecha > DateTime.Today)
                return (false, DateTime.MinValue, "La fecha de adopción no puede ser una fecha futura.");

            return (true, fecha, string.Empty);
        }

        private static string ObtenerDetalleExcepcion(Exception ex)
        {
            var partes = new List<string>();
            Exception? actual = ex;
            while (actual != null)
            {
                partes.Add(actual.Message);
                actual = actual.InnerException;
            }
            return string.Join(" -> ", partes);
        }
    }
}