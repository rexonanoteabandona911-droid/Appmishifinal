using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

[ApiController]
[Route("api/EstadisticaFelina")]
public class EstadisticaFelinaController : ControllerBase
{
    private readonly string cs;

    private static readonly string[] EstadosValidos =
    {
        "Disponible",
        "En proceso",
        "Adoptado",
        "En tratamiento"
    };

    private sealed record VacunaGatoItem(
        int IdVacuna,
        string Nombre,
        DateTime? FechaAp,
        DateTime? ProxDosis
    );

    public EstadisticaFelinaController(IConfiguration config)
    {
        cs = config.GetConnectionString("MishiApi")
            ?? "Data Source=KIMBY-PC\\SQLEXPRESS;Initial Catalog=MishiApi;Integrated Security=True;Encrypt=True;Trust Server Certificate=True;";
    }

    public class GatoClasificacionDto
    {
        public string nombre { get; set; } = string.Empty;
        public string estado { get; set; } = "Disponible";
        public int? idRaza { get; set; }
        public int? idReporte { get; set; }
        public DateTime? fechaNacimiento { get; set; }
        public string? sexo { get; set; }
        public List<int>? idsVacunas { get; set; }
        public DateTime? fechaAplicacionVacuna { get; set; }
        public DateTime? proximaDosisVacuna { get; set; }
    }

    private static (bool EsValida, DateTime? Fecha, string Error) ValidarFechaNacimiento(DateTime? fechaRaw)
    {
        if (!fechaRaw.HasValue || fechaRaw.Value == default)
            return (true, null, string.Empty);

        var fecha = fechaRaw.Value.Date;
        var fechaMinima = new DateTime(2000, 1, 1);
        var hoy = DateTime.Today;

        if (fecha < fechaMinima)
            return (false, null, "La fecha de nacimiento no puede ser anterior al 01/01/2000.");

        if (fecha > hoy)
            return (false, null, "La fecha de nacimiento no puede ser futura.");

        return (true, fecha, string.Empty);
    }

    // GET: api/EstadisticaFelina/razas (Tabla 2: dbo.Raza)
    [HttpGet("razas")]
    public async Task<IActionResult> ListarRazas()
    {
        using var con = new SqlConnection(cs);
        await con.OpenAsync();

        using var cmd = new SqlCommand(@"
            SELECT id_raza, Nombre, Descripcion
            FROM dbo.Raza
            ORDER BY Nombre ASC", con);

        using var r = await cmd.ExecuteReaderAsync();
        var lista = new List<object>();

        while (await r.ReadAsync())
        {
            lista.Add(new
            {
                idRaza = r.GetInt32(0),
                nombre = r.IsDBNull(1) ? "" : r.GetString(1),
                descripcion = r.IsDBNull(2) ? "" : r.GetString(2)
            });
        }

        return Ok(lista);
    }

    // GET: api/EstadisticaFelina/reportes (Tabla 3: dbo.Reportes_Calle)
    [HttpGet("reportes")]
    public async Task<IActionResult> ListarReportes()
    {
        using var con = new SqlConnection(cs);
        await con.OpenAsync();

        using var cmd = new SqlCommand(@"
            SELECT id_reporte, Direccion, Cantidad_Gatos, Fecha_Reporte, Estado
            FROM dbo.Reportes_Calle
            ORDER BY id_reporte ASC", con);

        using var r = await cmd.ExecuteReaderAsync();
        var lista = new List<object>();

        while (await r.ReadAsync())
        {
            lista.Add(new
            {
                idReporte = r.GetInt32(0),
                direccion = r.IsDBNull(1) ? "" : r.GetString(1),
                cantidadGatos = r.IsDBNull(2) ? 0 : r.GetInt32(2),
                fechaReporte = r.IsDBNull(3) ? (DateTime?)null : r.GetDateTime(3),
                estado = r.IsDBNull(4) ? "" : r.GetString(4)
            });
        }

        return Ok(lista);
    }

    // GET: api/EstadisticaFelina/vacunas (Catálogo para Tabla 4: dbo.Gato_Vacuna)
    [HttpGet("vacunas")]
    public async Task<IActionResult> ListarVacunas()
    {
        using var con = new SqlConnection(cs);
        await con.OpenAsync();

        using var cmd = new SqlCommand(@"
            SELECT id_vacuna, Nombre, Descripcion
            FROM dbo.Vacunas
            ORDER BY Nombre ASC", con);

        using var r = await cmd.ExecuteReaderAsync();
        var lista = new List<object>();

        while (await r.ReadAsync())
        {
            lista.Add(new
            {
                idVacuna = r.GetInt32(0),
                nombre = r.IsDBNull(1) ? "" : r.GetString(1),
                descripcion = r.IsDBNull(2) ? "" : r.GetString(2)
            });
        }

        return Ok(lista);
    }

    // GET: api/EstadisticaFelina (Tablas 1, 2, 3 y 4 integradas, orden 1..N)
    [HttpGet]
    public async Task<IActionResult> Listar()
    {
        using var con = new SqlConnection(cs);
        await con.OpenAsync();

        var vacunasPorGato = new Dictionary<int, List<VacunaGatoItem>>();
        using (var cmdVac = new SqlCommand(@"
            SELECT gv.id_gato, gv.id_vacuna, v.Nombre, gv.Fecha_Aplicacion, gv.Proxima_Dosis
            FROM dbo.Gato_Vacuna gv
            INNER JOIN dbo.Vacunas v ON gv.id_vacuna = v.id_vacuna
            ORDER BY gv.Fecha_Aplicacion DESC", con))
        using (var rv = await cmdVac.ExecuteReaderAsync())
        {
            while (await rv.ReadAsync())
            {
                int idG = rv.GetInt32(0);
                int idV = rv.GetInt32(1);
                string nomV = rv.IsDBNull(2) ? $"Vacuna #{idV}" : rv.GetString(2);
                DateTime? fAp = rv.IsDBNull(3) ? null : rv.GetDateTime(3);
                DateTime? fProx = rv.IsDBNull(4) ? null : rv.GetDateTime(4);

                if (!vacunasPorGato.ContainsKey(idG))
                    vacunasPorGato[idG] = new List<VacunaGatoItem>();

                vacunasPorGato[idG].Add(new VacunaGatoItem(idV, nomV, fAp, fProx));
            }
        }

        using var cmd = new SqlCommand(@"
            SELECT g.Id,
                   g.Nombre,
                   g.Estado,
                   g.id_raza,
                   r.Nombre AS NombreRaza,
                   g.id_reporte,
                   rc.Direccion AS DireccionReporte,
                   g.Fecha_Nacimiento,
                   g.Sexo
            FROM dbo.Gatos g
            LEFT JOIN dbo.Raza r ON g.id_raza = r.id_raza
            LEFT JOIN dbo.Reportes_Calle rc ON g.id_reporte = rc.id_reporte
            ORDER BY g.Id ASC", con);

        using var r = await cmd.ExecuteReaderAsync();
        var lista = new List<object>();

        while (await r.ReadAsync())
        {
            int idGato = r.GetInt32(0);
            int? idRaza = r.IsDBNull(3) ? null : r.GetInt32(3);
            string nombreRaza = !r.IsDBNull(4)
                ? r.GetString(4)
                : (idRaza.HasValue ? $"Raza #{idRaza}" : "Sin especificar");

            int? idReporte = r.IsDBNull(5) ? null : r.GetInt32(5);
            string reporteTxt = idReporte.HasValue
                ? $"#{idReporte} - {(r.IsDBNull(6) ? "Sin dirección" : r.GetString(6))}"
                : "";

            string? sexo = r.IsDBNull(8) ? null : r.GetString(8).Trim();

            var vacunasGato = vacunasPorGato.TryGetValue(idGato, out var listVac)
                ? listVac
                : new List<VacunaGatoItem>();

            var primeraVacuna = vacunasGato.FirstOrDefault();

            lista.Add(new
            {
                id = idGato,
                nombre = r.IsDBNull(1) ? "" : r.GetString(1),
                estado = r.IsDBNull(2) ? "Disponible" : r.GetString(2),
                idRaza = idRaza,
                raza = nombreRaza,
                idReporte = idReporte,
                reporte = reporteTxt,
                fechaNacimiento = r.IsDBNull(7) ? (DateTime?)null : r.GetDateTime(7),
                sexo = string.IsNullOrEmpty(sexo) ? null : sexo,
                idsVacunas = vacunasGato.Select(x => x.IdVacuna).Distinct().ToList(),
                vacunas = vacunasGato.Select(x => x.Nombre).Distinct().ToList(),
                fechaAplicacionVacuna = primeraVacuna?.FechaAp,
                proximaDosisVacuna = primeraVacuna?.ProxDosis
            });
        }

        return Ok(lista);
    }

    private static async Task GuardarGatoVacunasAsync(
        SqlConnection con,
        SqlTransaction tx,
        int idGato,
        GatoClasificacionDto d)
    {
        if (d.idsVacunas == null || d.idsVacunas.Count == 0) return;

        DateTime fechaAplicacion = (d.fechaAplicacionVacuna ?? DateTime.Today).Date;
        DateTime? proximaDosis = d.proximaDosisVacuna.HasValue
            ? d.proximaDosisVacuna.Value.Date
            : (DateTime?)null;

        foreach (var idVacuna in d.idsVacunas.Where(v => v > 0).Distinct())
        {
            using var cv = new SqlCommand(@"
                IF NOT EXISTS (
                    SELECT 1 FROM dbo.Gato_Vacuna
                    WHERE id_gato = @idGato AND id_vacuna = @idVacuna AND Fecha_Aplicacion = @fechaAplicacion
                )
                INSERT INTO dbo.Gato_Vacuna (id_gato, id_vacuna, Fecha_Aplicacion, Proxima_Dosis)
                VALUES (@idGato, @idVacuna, @fechaAplicacion, @proximaDosis)", con, tx);

            cv.Parameters.AddWithValue("@idGato", idGato);
            cv.Parameters.AddWithValue("@idVacuna", idVacuna);
            cv.Parameters.AddWithValue("@fechaAplicacion", fechaAplicacion);
            cv.Parameters.AddWithValue("@proximaDosis", (object?)proximaDosis ?? DBNull.Value);
            await cv.ExecuteNonQueryAsync();
        }
    }

    // POST: api/EstadisticaFelina
    [HttpPost]
    public async Task<IActionResult> Registrar([FromBody] GatoClasificacionDto d)
    {
        if (d == null || string.IsNullOrWhiteSpace(d.nombre))
            return BadRequest(new { mensaje = "Ingresa el nombre del gato." });

        if (d.nombre.Trim().Length > 100)
            return BadRequest(new { mensaje = "El nombre no puede superar 100 caracteres." });

        var estado = string.IsNullOrWhiteSpace(d.estado) ? "Disponible" : d.estado.Trim();
        if (!EstadosValidos.Contains(estado))
            return BadRequest(new { mensaje = "Estado no válido." });

        string? sexo = string.IsNullOrWhiteSpace(d.sexo) ? null : d.sexo.Trim().ToUpper();
        if (sexo != null && sexo != "H" && sexo != "M")
            return BadRequest(new { mensaje = "El sexo debe ser 'H' o 'M'." });

        var validacionFecha = ValidarFechaNacimiento(d.fechaNacimiento);
        if (!validacionFecha.EsValida)
            return BadRequest(new { mensaje = validacionFecha.Error });

        try
        {
            using var con = new SqlConnection(cs);
            await con.OpenAsync();
            using var tx = (SqlTransaction)await con.BeginTransactionAsync();

            try
            {
                using var c = new SqlCommand(@"
                    INSERT INTO dbo.Gatos (Nombre, Estado, id_raza, id_reporte, Fecha_Nacimiento, Sexo)
                    OUTPUT INSERTED.Id
                    VALUES (@nombre, @estado, @idRaza, @idReporte, @fechaNac, @sexo)", con, tx);

                c.Parameters.AddWithValue("@nombre", d.nombre.Trim());
                c.Parameters.AddWithValue("@estado", estado);
                c.Parameters.AddWithValue("@idRaza", (object?)d.idRaza ?? DBNull.Value);
                c.Parameters.AddWithValue("@idReporte", (object?)d.idReporte ?? DBNull.Value);
                c.Parameters.AddWithValue("@fechaNac", (object?)validacionFecha.Fecha ?? DBNull.Value);
                c.Parameters.AddWithValue("@sexo", (object?)sexo ?? DBNull.Value);

                var idGato = Convert.ToInt32(await c.ExecuteScalarAsync());
                await GuardarGatoVacunasAsync(con, tx, idGato, d);

                await tx.CommitAsync();
                return Ok(new { mensaje = "Clasificación felina registrada con éxito", id = idGato });
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }
        catch (SqlException ex) when (ex.Number == 547)
        {
            return BadRequest(new { mensaje = "La raza, el reporte de calle o la vacuna seleccionada no existe." });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { mensaje = "Error interno en el servidor: " + ex.Message });
        }
    }

    // PUT: api/EstadisticaFelina/{id}
    [HttpPut("{id}")]
    public async Task<IActionResult> Actualizar(int id, [FromBody] GatoClasificacionDto d)
    {
        if (d == null || string.IsNullOrWhiteSpace(d.nombre))
            return BadRequest(new { mensaje = "Ingresa el nombre del gato." });

        if (d.nombre.Trim().Length > 100)
            return BadRequest(new { mensaje = "El nombre no puede superar 100 caracteres." });

        var estado = string.IsNullOrWhiteSpace(d.estado) ? "Disponible" : d.estado.Trim();
        if (!EstadosValidos.Contains(estado))
            return BadRequest(new { mensaje = "Estado no válido." });

        string? sexo = string.IsNullOrWhiteSpace(d.sexo) ? null : d.sexo.Trim().ToUpper();
        if (sexo != null && sexo != "H" && sexo != "M")
            return BadRequest(new { mensaje = "El sexo debe ser 'H' o 'M'." });

        var validacionFecha = ValidarFechaNacimiento(d.fechaNacimiento);
        if (!validacionFecha.EsValida)
            return BadRequest(new { mensaje = validacionFecha.Error });

        try
        {
            using var con = new SqlConnection(cs);
            await con.OpenAsync();
            using var tx = (SqlTransaction)await con.BeginTransactionAsync();

            try
            {
                using var c = new SqlCommand(@"
                    UPDATE dbo.Gatos
                    SET Nombre = @nombre,
                        Estado = @estado,
                        id_raza = @idRaza,
                        id_reporte = @idReporte,
                        Fecha_Nacimiento = @fechaNac,
                        Sexo = @sexo
                    WHERE Id = @id", con, tx);

                c.Parameters.AddWithValue("@id", id);
                c.Parameters.AddWithValue("@nombre", d.nombre.Trim());
                c.Parameters.AddWithValue("@estado", estado);
                c.Parameters.AddWithValue("@idRaza", (object?)d.idRaza ?? DBNull.Value);
                c.Parameters.AddWithValue("@idReporte", (object?)d.idReporte ?? DBNull.Value);
                c.Parameters.AddWithValue("@fechaNac", (object?)validacionFecha.Fecha ?? DBNull.Value);
                c.Parameters.AddWithValue("@sexo", (object?)sexo ?? DBNull.Value);

                int filas = await c.ExecuteNonQueryAsync();
                if (filas == 0)
                {
                    await tx.RollbackAsync();
                    return NotFound(new { mensaje = "Registro felino no encontrado." });
                }

                using (var delVac = new SqlCommand("DELETE FROM dbo.Gato_Vacuna WHERE id_gato = @id", con, tx))
                {
                    delVac.Parameters.AddWithValue("@id", id);
                    await delVac.ExecuteNonQueryAsync();
                }

                await GuardarGatoVacunasAsync(con, tx, id, d);

                await tx.CommitAsync();
                return Ok(new { mensaje = "Clasificación felina actualizada con éxito" });
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }
        catch (SqlException ex) when (ex.Number == 547)
        {
            return BadRequest(new { mensaje = "La raza, el reporte de calle o la vacuna seleccionada no existe." });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { mensaje = "Error interno en el servidor: " + ex.Message });
        }
    }

    // DELETE: api/EstadisticaFelina/{id}
    [HttpDelete("{id}")]
    public async Task<IActionResult> Eliminar(int id)
    {
        try
        {
            using var con = new SqlConnection(cs);
            await con.OpenAsync();
            using var tx = (SqlTransaction)await con.BeginTransactionAsync();

            try
            {
                using (var delVac = new SqlCommand("DELETE FROM dbo.Gato_Vacuna WHERE id_gato = @id", con, tx))
                {
                    delVac.Parameters.AddWithValue("@id", id);
                    await delVac.ExecuteNonQueryAsync();
                }

                using var c = new SqlCommand("DELETE FROM dbo.Gatos WHERE Id = @id", con, tx);
                c.Parameters.AddWithValue("@id", id);

                int filas = await c.ExecuteNonQueryAsync();
                if (filas == 0)
                {
                    await tx.RollbackAsync();
                    return NotFound(new { mensaje = "Registro felino no encontrado." });
                }

                await tx.CommitAsync();
                return Ok(new { mensaje = "Registro felino eliminado con éxito" });
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }
        catch (SqlException ex) when (ex.Number == 547)
        {
            return BadRequest(new { mensaje = "No se puede eliminar este gato porque tiene registros relacionados en otras tablas." });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { mensaje = "Error interno en el servidor: " + ex.Message });
        }
    }
}
