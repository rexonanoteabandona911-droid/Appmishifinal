using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mishi_App_para_web.Models
{
    [Table("Adopciones")]
    public class Adopcion
    {
        [Key]
        [Column("id_adopcion")]
        public int IdAdopcion { get; set; }

        [Column("id_solicitud")]
        public int? IdSolicitud { get; set; }

        [StringLength(120)]
        [Column("Nombre_Adoptante")]
        public string? NombreAdoptante { get; set; }

        [StringLength(100)]
        [Column("Nombre_Gato")]
        public string? NombreGato { get; set; }

        [Required]
        [Column("Fecha_Adopcion", TypeName = "date")]
        public DateTime FechaAdopcion { get; set; }

        [StringLength(300)]
        [Column("Observaciones")]
        public string? Observaciones { get; set; }
    }
}

