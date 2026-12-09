using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

[ApiController]
[Route("api/pasaportes")]
public class PasaportesController : ControllerBase
{
    private readonly string _cs;

    public PasaportesController(IConfiguration config)
    {
        _cs = config.GetConnectionString("MishiApi")
            ?? "Server=kimby-pc\\sqlexpress;Database=MishiApi;Trusted_Connection=True;TrustServerCertificate=True";
    }

    [HttpGet("gatos")]
    public async Task<IActionResult> ObtenerGatos()
    {
        var lista = new List<object>();

        try
        {
            using var con = new SqlConnection(_cs);
            await con.OpenAsync();

            const string sql = @"
                SELECT g.Id,
                       g.Nombre,
                       g.Estado,
                       g.id_raza,
                       g.Fecha_Nacimiento,
                       g.Sexo,
                       g.CodigoQR,
                       g.NivelEnergia,
                       g.ToleranciaSoledad,
                       g.AptoNinos,
                       g.AptoOtrasMascotas
                FROM dbo.Gatos g
                ORDER BY g.Id";

            using var cmd = new SqlCommand(sql, con);
            using var r = await cmd.ExecuteReaderAsync();

            while (await r.ReadAsync())
            {
                int id = r.GetInt32(0);
                string codigoQr = r.IsDBNull(6) || string.IsNullOrWhiteSpace(r.GetString(6))
                    ? $"MISHI-{id:D4}"
                    : r.GetString(6);

                lista.Add(new
                {
                    id,
                    nombre = r.IsDBNull(1) ? "" : r.GetString(1),
                    estado = r.IsDBNull(2) ? "Disponible" : r.GetString(2),
                    idRaza = r.IsDBNull(3) ? (int?)null : r.GetInt32(3),
                    fechaNacimiento = r.IsDBNull(4) ? null : r.GetDateTime(4).ToString("yyyy-MM-dd"),
                    sexo = r.IsDBNull(5) ? "" : r.GetString(5),
                    codigoQR = codigoQr,
                    nivelEnergia = r.IsDBNull(7) ? (byte?)null : r.GetByte(7),
                    toleranciaSoledad = r.IsDBNull(8) ? "" : r.GetString(8),
                    aptoNinos = !r.IsDBNull(9) && r.GetBoolean(9),
                    aptoOtrasMascotas = !r.IsDBNull(10) && r.GetBoolean(10)
                });
            }

            return Ok(lista);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { mensaje = "Error al consultar dbo.Gatos: " + ex.Message });
        }
    }

    [HttpGet("vacunas")]
    public async Task<IActionResult> ObtenerVacunas()
    {
        var lista = new List<object>();

        try
        {
            using var con = new SqlConnection(_cs);
            await con.OpenAsync();

            const string sql = "SELECT id_vacuna, Nombre, Descripcion FROM dbo.Vacunas ORDER BY id_vacuna";
            using var cmd = new SqlCommand(sql, con);
            using var r = await cmd.ExecuteReaderAsync();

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
        catch (Exception ex)
        {
            return StatusCode(500, new { mensaje = "Error al consultar dbo.Vacunas: " + ex.Message });
        }
    }
}
