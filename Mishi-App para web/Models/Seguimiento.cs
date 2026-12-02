using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mishi_App_para_web.Models
{
    [Table("Seguimientos")]
    public class Seguimiento
    {
        [Key]
        [Column("id_seguimiento")]
        public int IdSeguimiento { get; set; }

        [Required]
        [Column("id_adopcion")]
        public int IdAdopcion { get; set; }

        [Required]
        [Column("id_usuario")]
        public int IdUsuario { get; set; }

        [Required]
        [Column("Fecha", TypeName = "date")]
        public DateTime Fecha { get; set; }

        [Required]
        [StringLength(20)]
        [Column("Tipo_Seguimiento")]
        public string TipoSeguimiento { get; set; } = string.Empty;

        [Required]
        [StringLength(30)]
        [Column("Estado_Gato")]
        public string EstadoGato { get; set; } = string.Empty;

        [StringLength(500)]
        [Column("Observaciones")]
        public string? Observaciones { get; set; }
    }
}
