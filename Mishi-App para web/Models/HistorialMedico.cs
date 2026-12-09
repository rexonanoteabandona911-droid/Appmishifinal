using Microsoft.AspNetCore.Mvc;
using Mishi_App_para_web.Models;
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mishi_App_para_web.Models
{
    [Table("Historial_medico", Schema = "dbo")]
    public class HistorialMedico
    {
        [Key]
        [Column("id_historial")]
        public int IdHistorial { get; set; }

        [Required]
        [Column("id_gato")]
        public int IdGato { get; set; }

        [Required]
        [Column("Fecha", TypeName = "date")]
        public DateTime Fecha { get; set; }

        [Required]
        [StringLength(30)]
        [Column("Tipo_Registro")]
        public string TipoRegistro { get; set; } = string.Empty;

        [Required]
        [StringLength(300)]
        [Column("Descripcion")]
        public string Descripcion { get; set; } = string.Empty;

        [StringLength(100)]
        [Column("Veterinario")]
        public string? Veterinario { get; set; }

        [Required]
        [StringLength(30)]
        [Column("TipoEvento")]
        public string TipoEvento { get; set; } = "Consulta";

        [Required]
        [Column("FechaAplicacion", TypeName = "date")]
        public DateTime FechaAplicacion { get; set; }

        [Column("FechaProximoRefuerzo", TypeName = "date")]
        public DateTime? FechaProximoRefuerzo { get; set; }
    }
}
       
