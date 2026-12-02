USE [BDHIS_MINSA]
-- ====================================================================
-- Creador			:	Martin Juan Gerardo Jaramillo Morales
-- Apoyo			:	
-- Fecha Creación	:	20200618
-- Descripcion		:	Elimina todas las tablas para que no existan errores al momento de crearlas.
-- ====================================================================
GO
CREATE VIEW V_REPORTE_ATENCIONES_ATENDIDOS AS
SELECT 
rp.Numero_Documento_Personal,
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.Descripcion_Ups,
rp.Apellido_Paterno_Personal + ' ' + rp.Apellido_Materno_Personal + ' ' + rp.Nombres_Personal as Apellidos_y_Nombres,
rp.Descripcion_Profesion,
rp.Anio,
rp.Mes,
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=1 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_1',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=2 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_2',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=3 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_3',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=4 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_4',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=5 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_5',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=6 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_6',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=7 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_7',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=8 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_8',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=9 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_9',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=10 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_10',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=11 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_11',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=12 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_12',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=13 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_13',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=14 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_14',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=15 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_15',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=16 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_16',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=17 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_17',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=18 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_18',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=19 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_19',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=20 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_20',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=21 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_21',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=22 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_22',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=23 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_23',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=24 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_24',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=25 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_25',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=26 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_26',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=27 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_27',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=28 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_28',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=29 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_29',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=30 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_30',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=31 AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_EESS_31',			
SUM(CASE WHEN (	rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) Atendidos_EESS_Total,
					
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=1 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_1',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=2 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_2',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=3 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_3',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=4 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_4',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=5 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_5',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=6 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_6',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=7 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_7',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=8 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_8',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=9 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_9',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=10 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_10',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=11 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_11',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=12 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_12',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=13 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_13',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=14 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_14',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=15 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_15',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=16 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_16',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=17 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_17',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=18 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_18',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=19 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_19',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=20 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_20',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=21 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_21',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=22 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_22',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=23 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_23',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=24 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_24',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=25 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_25',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=26 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_26',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=27 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_27',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=28 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_28',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=29 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_29',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=30 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_30',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=31 AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicios_31',	
SUM(CASE WHEN (	rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) Atendidos_Servicios_Total,

SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=1 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_1',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=2 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_2',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=3 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_3',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=4 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_4',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=5 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_5',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=6 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_6',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=7 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_7',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=8 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_8',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=9 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_9',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=10 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_10',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=11 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_11',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=12 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_12',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=13 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_13',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=14 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_14',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=15 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_15',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=16 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_16',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=17 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_17',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=18 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_18',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=19 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_19',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=20 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_20',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=21 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_21',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=22 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_22',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=23 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_23',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=24 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_24',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=25 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_25',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=26 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_26',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=27 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_27',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=28 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_28',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=29 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_29',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=30 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_30',
SUM(CASE WHEN ( rp.Id_Paciente IS NOT NULL AND rp.Dia=31 AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones_31',	
SUM(CASE WHEN (	rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) Atenciones_Total
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA rp
WHERE  rp.Id_Correlativo_Item=1 AND rp.Id_Correlativo_Lab=1 AND rp.Id_Paciente IS NOT NULL and rp.Anio in('2024','2025','2026') AND rp.Codigo_Unico NOT IN ('000004210', '000004223')
GROUP BY 
rp.Numero_Documento_Personal,
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.Descripcion_Ups,
rp.Apellido_Paterno_Personal,
rp.Apellido_Materno_Personal,
rp.Nombres_Personal,
rp.Descripcion_Profesion,
rp.Anio,
rp.Mes
GO
PRINT 'VISTA CREADA V_REPORTE_ATENCIONES_ATENDIDOS'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_REPORTE_PRODUCCION_ATENCION_DIARIO AS
SELECT
rp.Numero_Documento_Personal,
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.Anio,
FORMAT(rp.Fecha_Atencion,'dd') as Dia_Atencion,
FORMAT(rp.Fecha_Atencion,'MM') as Mes_Atención,
rp.Descripcion_Ups,
rp.Apellido_Paterno_Personal + ' ' + rp.Apellido_Materno_Personal + ' ' + rp.Nombres_Personal as Apellidos_y_Nombres,
rp.Descripcion_Profesion,
rp.Fecha_Atencion,
rp.Id_Turno,
COUNT(rp.Id_Cita) Cantidad_Atenciones
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA rp
WHERE rp.Id_Correlativo_Item=1 AND rp.Id_Correlativo_Lab=1 AND rp.Codigo_Unico NOT IN ('000004210', '000004223')
GROUP BY
rp.Numero_Documento_Personal,
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.Anio,
rp.Descripcion_Ups,
rp.Apellido_Paterno_Personal,
rp.Apellido_Materno_Personal,
rp.Nombres_Personal,
rp.Descripcion_Profesion,
rp.Fecha_Atencion,
rp.Id_Turno
GO
PRINT 'VISTA CREADA V_REPORTE_PRODUCCION_ATENCION_DIARIO'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_REPORTE_PRODUCCION_ATENCION AS
SELECT
rp.Id_Establecimiento,
rp.Anio,
rp.Mes,
rp.Id_Ups,
rp.Id_Personal,
COUNT(rp.Id_Cita) Cantidad_Atenciones
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA rp
WHERE rp.Id_Correlativo_Item=1 AND rp.Id_Correlativo_Lab=1 AND rp.Codigo_Unico NOT IN ('000004210', '000004223')
GROUP BY 
rp.Id_Establecimiento,
rp.Anio,
rp.Mes,
rp.Id_Ups,
rp.Id_Personal
GO
PRINT 'VISTA CREADA V_REPORTE_PRODUCCION_ATENCION'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_REPORTE_PRODUCCION_DIGITADOR_DIARIO AS
SELECT
rp.Id_Establecimiento,
rp.Descripcion_MicroRed,
rp.Nombre_Establecimiento,
rp.Anio,
rp.Mes,
rp.Id_Registrador,
rp.Numero_Documento_Registrador,
rp.Apellido_Paterno_Registrador + ' ' + rp.Apellido_Materno_Registrador + ' ' + rp.Nombres_Registrador as Apellidos_y_Nombres,
CONVERT(VARCHAR,rp.Fecha_Registro,120) Fecha_Digitacion,
CONVERT(VARCHAR,rp.Fecha_Registro,108) Hora_Digitacion,
rp.Lote,
FORMAT(rp.Fecha_Registro,'dd') as Dia_Digitacion,
FORMAT(rp.Fecha_Registro,'MM') as Mes_Digitacion,
FORMAT(rp.Fecha_Registro,'yyyy') as Año_Digitacion,
rp.Num_Pag,
COUNT (rp.Id_Cita) Cantidad_Reg
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA rp
WHERE rp.Id_Correlativo_Item=1 AND rp.Id_Correlativo_Lab=1 AND rp.Codigo_Unico NOT IN ('000004210', '000004223')
GROUP BY
rp.Id_Establecimiento,
rp.Descripcion_MicroRed,
rp.Nombre_Establecimiento,
rp.Anio,
rp.Mes,
rp.Id_Registrador,
rp.Numero_Documento_Registrador,
rp.Apellido_Paterno_Registrador,
rp.Apellido_Materno_Registrador,
rp.Nombres_Registrador,
rp.Fecha_Registro,
rp.Lote,
rp.Num_Pag
GO
PRINT 'VISTA CREADA V_REPORTE_PRODUCCION_DIGITADOR_DIARIO'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_REPORTE_PRODUCCION_DIGITADOR AS
SELECT
rp.Id_Establecimiento,
rp.Descripcion_MicroRed,
rp.Nombre_Establecimiento,
rp.Anio,
rp.Mes,
rp.Id_Registrador,
rp.Apellidos_y_Nombres,
rp.Dia_Digitacion,
rp.Mes_Digitacion,
rp.Año_Digitacion,
rp.Lote,
COUNT (rp.Cantidad_Reg) Registros
FROM V_REPORTE_PRODUCCION_DIGITADOR_DIARIO rp
WHERE rp.Año_Digitacion in ('2023','2024','2025','2026')
GROUP BY
rp.Id_Establecimiento,
rp.Descripcion_MicroRed,
rp.Nombre_Establecimiento,
rp.Anio,
rp.Mes,
rp.Id_Registrador,
rp.Apellidos_y_Nombres,
rp.Dia_Digitacion,
rp.Mes_Digitacion,
rp.Año_Digitacion,
rp.Lote,
rp.Cantidad_Reg
GO
PRINT 'VISTA CREADA V_REPORTE_PRODUCCION_DIGITADOR'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_REPORTE_REPORTE40A AS
SELECT
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Codigo_Unico,
rp.Nombre_Establecimiento,
rp.Id_Personal,
rp.Anio,
rp.Mes,
rp.Apellido_Paterno_Personal + ' ' + rp.Apellido_Materno_Personal + ' ' + rp.Nombres_Personal as Apellidos_y_Nombres,
rp.Numero_Documento_Personal,
rp.Descripcion_Profesion,
SUM(CASE WHEN (rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) Atendidos_EESS_Total,				
SUM(CASE WHEN (rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) Atendidos_Servicios_Total,
SUM(CASE WHEN (rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) Atenciones_Total,
SUM(CASE WHEN (rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Servicio IN ('N') ) THEN 1 ELSE 0 END) Nuevo_Servicio_Total,
SUM(CASE WHEN (rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Servicio IN ('C') ) THEN 1 ELSE 0 END) Continuador_Servicio_Total,
SUM(CASE WHEN (rp.Id_Paciente IS NOT NULL AND rp.Id_Condicion_Servicio IN ('R') ) THEN 1 ELSE 0 END) Reingresante_Servicio_Total,
SUM(CASE WHEN (rp.Id_Paciente LIKE 'APP%' ) THEN 1 ELSE 0 END) APP_Total,
SUM(CASE WHEN (rp.Id_Paciente LIKE 'AAA%' ) THEN 1 ELSE 0 END) AAA_Total
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA rp
WHERE rp.Id_Correlativo_Item=1 AND rp.Id_Correlativo_Lab=1 AND rp.Codigo_Unico NOT IN ('000004210', '000004223')
GROUP BY
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Codigo_Unico,
rp.Nombre_Establecimiento,
rp.Id_Personal,
rp.Anio,
rp.Mes,
rp.Apellido_Paterno_Personal,
rp.Apellido_Materno_Personal,
rp.Nombres_Personal,
rp.Numero_Documento_Personal,
rp.Descripcion_Profesion
GO
PRINT 'VISTA CREADA V_REPORTE_REPORTE40A'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_REPORTE_ATENCIONES_ATENDIDOS_GRUPO_ETAREO AS
SELECT 
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.Descripcion_Ups,
--rp.Id_Personal,
rp.Anio,
rp.Mes,
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 29 días' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 01 a 29 días M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 29 días' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 01 a 29 días F',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 11 meses' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 01 a 11 meses M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 11 meses' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 01 a 11 meses F',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 04 años' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 01 a 04 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 04 años' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 01 a 04 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='05 a 11 años' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 05 a 11 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='05 a 11 años' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 05 a 11 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='12 a 17 años' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 12 a 17 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='12 a 17 años' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 12 a 17 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='18 a 29 años' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 18 a 29 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='18 a 29 años' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 18 a 29 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='30 a 59 años' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 30 a 59 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='30 a 59 años' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 30 a 59 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='60 años a más' AND rp.Genero='M' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 60 años a más M',
SUM(CASE WHEN ( rp.Grupo_Edad='60 años a más' AND rp.Genero='F' AND	rp.Id_Condicion_Establecimiento IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos 60 años a más F',
SUM(CASE WHEN (	rp.Id_Condicion_Establecimiento IN ('N', 'R') AND rp.Genero='M' ) THEN 1 ELSE 0 END) Atendidos_Total_M,
SUM(CASE WHEN (	rp.Id_Condicion_Establecimiento IN ('N', 'R') AND rp.Genero='F' ) THEN 1 ELSE 0 END) Atendidos_Total_F,

SUM(CASE WHEN ( rp.Grupo_Edad='01 a 29 días' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 01 a 29 días M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 29 días' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 01 a 29 días F',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 11 meses' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 01 a 11 meses M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 11 meses' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 01 a 11 meses F',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 04 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 01 a 04 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 04 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 01 a 04 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='05 a 11 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 05 a 11 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='05 a 11 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 05 a 11 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='12 a 17 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 12 a 17 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='12 a 17 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 12 a 17 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='18 a 29 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 18 a 29 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='18 a 29 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 18 a 29 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='30 a 59 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 30 a 59 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='30 a 59 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 30 a 59 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='60 años a más' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 60 años a más M',
SUM(CASE WHEN ( rp.Grupo_Edad='60 años a más' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R') ) THEN 1 ELSE 0 END) 'Atendidos_Servicio 60 años a más F',
SUM(CASE WHEN (	rp.Id_Condicion_Servicio IN ('N', 'R') AND rp.Genero='M' ) THEN 1 ELSE 0 END) Atendidos_Servicios_Total_M,
SUM(CASE WHEN (	rp.Id_Condicion_Servicio IN ('N', 'R') AND rp.Genero='F' ) THEN 1 ELSE 0 END) Atendidos_Servicios_Total_F,

SUM(CASE WHEN ( rp.Grupo_Edad='01 a 29 días' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 01 a 29 días M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 29 días' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 01 a 29 días F',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 11 meses' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 01 a 11 meses M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 11 meses' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 01 a 11 meses F',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 04 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 01 a 04 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='01 a 04 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 01 a 04 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='05 a 11 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 05 a 11 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='05 a 11 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 05 a 11 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='12 a 17 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 12 a 17 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='12 a 17 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 12 a 17 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='18 a 29 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 18 a 29 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='18 a 29 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 18 a 29 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='30 a 59 años' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 30 a 59 años M',
SUM(CASE WHEN ( rp.Grupo_Edad='30 a 59 años' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 30 a 59 años F',
SUM(CASE WHEN ( rp.Grupo_Edad='60 años a más' AND rp.Genero='M' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 60 años a más M',
SUM(CASE WHEN ( rp.Grupo_Edad='60 años a más' AND rp.Genero='F' AND	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') ) THEN 1 ELSE 0 END) 'Atenciones 60 años a más F',
SUM(CASE WHEN (	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') AND rp.Genero='M' ) THEN 1 ELSE 0 END) Atenciones_Total_M,
SUM(CASE WHEN (	rp.Id_Condicion_Servicio IN ('N', 'R', 'C') AND rp.Genero='F' ) THEN 1 ELSE 0 END) Atenciones_Total_F
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA rp
WHERE  rp.Id_Correlativo_Item=1 AND rp.Id_Correlativo_Lab=1 AND rp.Id_Paciente IS NOT NULL AND rp.Codigo_Unico NOT IN ('000004210', '000004223')
GROUP BY 
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.Descripcion_Ups,
--rp.Id_Personal,
rp.Anio,
rp.Mes
GO
CREATE VIEW V_REPORTE_MORBILIDAD AS
SELECT 
rp.Anio,
rp.Mes,
rp.red,
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.genero,
rp.Id_Etnia,
rp.Descripcion_Financiador,
rp.Id_Ups,
rp.Descripcion_Ups,
rp.Codigo_Item,
rp.Descripcion_Item,
rp.Grupo_Edad,
COUNT(distinct rp.Id_Cita) Casos
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA rp
WHERE  Anio in ('2022', '2023','2024','2025','2026') AND rp.Fg_Tipo='CX' AND rp.Tipo_Diagnostico='D' AND NOT SUBSTRING(rp.Codigo_Item,1,1) IN ('U','Z') AND rp.Codigo_Item<>'9999' AND rp.Genero IS NOT NULL AND rp.Codigo_Unico NOT IN ('000004210', '000004223')
GROUP BY 
rp.Anio,
rp.Mes,
rp.red,
rp.Descripcion_MicroRed,
rp.Id_Establecimiento,
rp.Nombre_Establecimiento,
rp.genero,
rp.Id_Etnia,
rp.Descripcion_Financiador,
rp.Id_Ups,
rp.Descripcion_Ups,
rp.Codigo_Item,
rp.Descripcion_Item,
rp.Grupo_Edad
GO
PRINT 'V_REPORTE_MORBILIDAD'
GO
PRINT '=================>>>>>>>>> FIN DE PROCESO HISMINSA_LOCAL_004_SCRIPT_VISTAS_TABLAS_MAESTRAS_ARCHIVOS_PLANOS <<<<<<<<<================='
GO
PRINT '=================>>>>>>>>>'
PRINT '=================>>>>>>>>>'
PRINT '=================>>>>>>>>>'
PRINT '=================>>>>>>>>>'
PRINT '=================>>>>>>>>> CREACION DE INDICES <<<<<<<<<================='
IF EXISTS(SELECT * FROM sys.indexes WHERE OBJECT_ID = OBJECT_ID('T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA') AND NAME ='IDX_CITA_TRAMA_TMP')
BEGIN
	DROP INDEX IDX_CITA_TRAMA_TMP ON CITA_TRAMA_TMP WITH ( ONLINE = OFF )
END

IF NOT EXISTS(SELECT * FROM sys.indexes WHERE OBJECT_ID = OBJECT_ID('T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA') AND NAME ='IDX_Codigo_Item_Tipo_Diagnostico_Valor_Lab_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA')
BEGIN
    CREATE NONCLUSTERED INDEX IDX_Codigo_Item_Tipo_Diagnostico_Valor_Lab_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
    ON [dbo].[T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA] ([Codigo_Item],[Tipo_Diagnostico],[Valor_Lab])
    INCLUDE ([Id_Cita])
END

IF NOT EXISTS(SELECT * FROM sys.indexes WHERE OBJECT_ID = OBJECT_ID('T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA') AND NAME ='IDX_Valor_Lab_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA')
BEGIN
	CREATE NONCLUSTERED INDEX IDX_Valor_Lab_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
	ON [dbo].[T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA] ([Valor_Lab])
END

IF NOT EXISTS(SELECT * FROM sys.indexes WHERE OBJECT_ID = OBJECT_ID('T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA') AND NAME ='IDX_Tipo_Diagnostico_Id_Correlativo_Lab_Codigo_Item_F_Genero_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA')
BEGIN
	CREATE NONCLUSTERED INDEX IDX_Tipo_Diagnostico_Id_Correlativo_Lab_Codigo_Item_F_Genero_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
	ON [dbo].[T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA] ([Tipo_Diagnostico],[Id_Correlativo_Lab],[Codigo_Item_F],[Genero])
	INCLUDE ([Id_Cita],[Fecha_Atencion],[Id_Establecimiento],[Id_Paciente],[Id_Personal],[Id_Financiador],[Edad_Reg],[Id_Etnia],[Id_Profesion],[Ficha_Familiar])
END

IF NOT EXISTS(SELECT * FROM sys.indexes WHERE OBJECT_ID = OBJECT_ID('T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA') AND NAME ='IDX_Codigo_Item_F_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA')
BEGIN
	CREATE NONCLUSTERED INDEX IDX_Codigo_Item_F_T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
	ON [dbo].[T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA] ([Codigo_Item_F])
	INCLUDE ([Id_Cita])
END