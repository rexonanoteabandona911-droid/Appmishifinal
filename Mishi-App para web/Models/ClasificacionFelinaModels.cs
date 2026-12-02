using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AdoptaAmor.Models
{
    [Table("Gatos")]
    public class Gato
    {
        [Key]
        [Column("Id")]
        public int Id { get; set; }

        [Required]
        [MaxLength(100)]
        [Column("Nombre")]
        public string Nombre { get; set; } = string.Empty;

        [Required]
        [MaxLength(50)]
        [Column("Estado")]
        public string Estado { get; set; } = "Disponible";

        [Column("id_raza")]
        public int? IdRaza { get; set; }

        [Column("id_reporte")]
        public int? IdReporte { get; set; }

        [Column("Fecha_Nacimiento", TypeName = "date")]
        public DateTime? FechaNacimiento { get; set; }

        [MaxLength(1)]
        [Column("Sexo", TypeName = "char(1)")]
        public string? Sexo { get; set; }

        [ForeignKey(nameof(IdRaza))]
        public Raza? Raza { get; set; }

        [ForeignKey(nameof(IdReporte))]
        public ReporteCalle? ReporteCalle { get; set; }
    }

    [Table("Raza")]
    public class Raza
    {
        [Key]
        [Column("id_raza")]
        public int IdRaza { get; set; }

        [Required]
        [MaxLength(40)]
        [Column("Nombre")]
        public string Nombre { get; set; } = string.Empty;

        [MaxLength(200)]
        [Column("Descripcion")]
        public string? Descripcion { get; set; }

        [Column("id_usuario")]
        public int? IdUsuario { get; set; }

        public ICollection<Gato> Gatos { get; set; } = new List<Gato>();
    }

    [Table("Reportes_Calle")]
    public class ReporteCalle
    {
        [Key]
        [Column("id_reporte")]
        public int IdReporte { get; set; }

        [Column("id_usuario")]
        public int? IdUsuario { get; set; }

        [Column("id_rescatista")]
        public int? IdRescatista { get; set; }

        [Required]
        [MaxLength(250)]
        [Column("Direccion")]
        public string Direccion { get; set; } = string.Empty;

        [MaxLength(500)]
        [Column("Descripcion")]
        public string? Descripcion { get; set; }

        [Column("Cantidad_Gatos")]
        public int? CantidadGatos { get; set; }

        [Column("Fecha_Reporte")]
        public DateTime? FechaReporte { get; set; }

        [Required]
        [MaxLength(20)]
        [Column("Estado")]
        public string Estado { get; set; } = string.Empty;

        [Column("Fecha_Atencion")]
        public DateTime? FechaAtencion { get; set; }

        public ICollection<Gato> Gatos { get; set; } = new List<Gato>();
    }
    public class GatoClasificacionDto
    {
        [Required(ErrorMessage = "El nombre del gato es obligatorio.")]
        [MaxLength(100, ErrorMessage = "El nombre no puede superar 100 caracteres.")]
        public string Nombre { get; set; } = string.Empty;

        [Required(ErrorMessage = "El estado es obligatorio.")]
        [MaxLength(50)]
        public string Estado { get; set; } = "Disponible";

        public int? IdRaza { get; set; }

        public int? IdReporte { get; set; }

        public DateTime? FechaNacimiento { get; set; }

        [MaxLength(1)]
        public string? Sexo { get; set; }
    }
}
