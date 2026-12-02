USE [BDHIS_MINSA]
-- ====================================================================
-- Creador			:	Martin Juan Gerardo Jaramillo Morales
-- Apoyo			:	
-- Fecha Creación	:	20200618
-- Descripcion		:	Elimina todas las tablas para que no existan errores al momento de crearlas.
-- ====================================================================
GO
PRINT '=================>>>>>>>>> INICIO DE PROCESO HISMINSA_LOCAL_004_SCRIPT_VISTAS_TABLAS_MAESTRAS_ARCHIVOS_PLANOS <<<<<<<<<================='
GO
IF OBJECT_ID('[dbo].[V_DIM_MAESTRO_PERSONAL]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_DIM_MAESTRO_PERSONAL
    PRINT 'SE ELIMINO V_DIM_MAESTRO_PERSONAL'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_TRAMAHIS_DTSG]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_TRAMAHIS_DTSG
    PRINT 'SE ELIMINO V_TRAMAHIS_DTSG'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_CONSOLIDADO_NUEVA_TRAMA_HISMINSA]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
    PRINT 'SE ELIMINO V_CONSOLIDADO_NUEVA_TRAMA_HISMINSA'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[T_DIM_MAESTRO_PERSONAL]', 'U') IS NOT NULL
BEGIN
    DROP TABLE T_DIM_MAESTRO_PERSONAL
    PRINT 'SE ELIMINO T_DIM_MAESTRO_PERSONAL'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA]', 'U') IS NOT NULL
BEGIN
    DROP TABLE T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
    PRINT 'SE ELIMINO T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[TRAMAHIS_DTSG]', 'U') IS NOT NULL
BEGIN
    DROP TABLE TRAMAHIS_DTSG
    PRINT 'SE ELIMINO TRAMAHIS_DTSG'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_ATENCIONES_ATENDIDOS]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_ATENCIONES_ATENDIDOS
    PRINT 'SE ELIMINO V_REPORTE_ATENCIONES_ATENDIDOS'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_PRODUCCION_ATENCION_DIARIO]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_PRODUCCION_ATENCION_DIARIO
    PRINT 'SE ELIMINO V_REPORTE_PRODUCCION_ATENCION_DIARIO'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='	
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_PRODUCCION_ATENCION]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_PRODUCCION_ATENCION
    PRINT 'SE ELIMINO V_REPORTE_PRODUCCION_ATENCION'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_PRODUCCION_DIGITADOR_DIARIO]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_PRODUCCION_DIGITADOR_DIARIO
    PRINT 'SE ELIMINO V_REPORTE_PRODUCCION_DIGITADOR_DIARIO'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_PRODUCCION_DIGITADOR]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_PRODUCCION_DIGITADOR
    PRINT 'SE ELIMINO V_REPORTE_PRODUCCION_DIGITADOR'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_REPORTE40A]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_REPORTE40A
    PRINT 'SE ELIMINO V_REPORTE_REPORTE40A'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_ATENCIONES_ATENDIDOS_GRUPO_ETAREO]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_ATENCIONES_ATENDIDOS_GRUPO_ETAREO
    PRINT 'SE ELIMINO V_REPORTE_ATENCIONES_ATENDIDOS_GRUPO_ETAREO'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
IF OBJECT_ID('[dbo].[V_REPORTE_MORBILIDAD]', 'V') IS NOT NULL
BEGIN
    DROP VIEW V_REPORTE_MORBILIDAD
    PRINT 'SE ELIMINO V_REPORTE_MORBILIDAD'
    PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
CREATE VIEW V_CONSOLIDADO_NUEVA_TRAMA_HISMINSA AS
SELECT
--ATENCION 
NTN.Id_Cita,
NTN.Cod_primario,
NTN.Anio,
NTN.Mes,
NTN.Dia,
NTN.Fecha_Atencion,
NTN.Lote,
NTN.Num_Pag,
NTN.Num_Reg,
NTN.Id_Ups,
MHU.Descripcion_Ups,
--ESTABLECIMIENTO
NTN.Id_Establecimiento,
MHES.Codigo_Unico,
MHES.Red,
MHES.MicroRed Descripcion_MicroRed,
MHES.Nombre_Establecimiento,
--PACIENTE
NTN.Id_Paciente,
MPA.Id_Tipo_Documento_Paciente,
MPA.Numero_Documento_Paciente,
MPA.Apellido_Paterno_Paciente,
MPA.Apellido_Materno_Paciente,
MPA.Nombres_Paciente,
MPA.Fecha_Nacimiento_Paciente,
--PERSONAL
NTN.Id_Personal,
HTDPE.Id_Tipo_Documento Tipo_Doc_Personal,
HTDPE.Abrev_Tipo_Doc Abrev_Tipo_Doc_Personal,
MP.Numero_Documento_Personal,
MP.Apellido_Paterno_Personal,
MP.Apellido_Materno_Personal,
MP.Nombres_Personal,
MP.Fecha_Nacimiento_Personal,
MHCC.Id_Condicion,
MHCC.Descripcion_Condicion,
--MHPR.Id_Profesion,
MHPR.Descripcion_Profesion,
MHC.Id_Colegio,
MHC.Descripcion_Colegio,
MP.Numero_Colegiatura,
--REGISTRADOR
NTN.Id_Registrador,
HTDRE.Id_Tipo_Documento Tipo_Doc_Registrador,
HTDRE.Abrev_Tipo_Doc Abrev_Tipo_Doc_Registrador,
MR.Numero_Documento_Registrador,
MR.Apellido_Paterno_Registrador,
MR.Apellido_Materno_Registrador,
MR.Nombres_Registrador,
MR.Fecha_Nacimiento_Registrador,
--ATENCION
NTN.Id_Financiador,
NTN.Id_Condicion_Establecimiento,
NTN.Id_Condicion_Servicio,
--NTN.Ubigeo_Inei,
NTN.Edad_Reg,
NTN.Tipo_Edad,
NTN.Anio_Actual_Paciente,
NTN.Mes_Actual_Paciente,
NTN.Dia_Actual_Paciente,
NTN.Id_Turno,
NTN.Codigo_Item,
MCC.Descripcion_Item,
LEFT(NTN.Codigo_Item,3) Codigo_Item_F,
NTN.Tipo_Diagnostico,
NTN.Valor_Lab,
NTN.Id_Correlativo_Item,
NTN.Id_Correlativo_Lab,
NTN.Peso,
NTN.Talla,
NTN.Hemoglobina,
NTN.Perimetro_Abdominal,
NTN.Perimetro_Cefalico,
NTN.Id_Otra_Condicion,
NTN.Id_Centro_Poblado,
MHCP.Descripcion_Centro_Poblado,
NTN.Fecha_Ultima_Regla,
NTN.Fecha_Solicitud_Hb,
NTN.Fecha_Resultado_Hb,
NTN.Fecha_Registro,
NTN.Fecha_Modificacion,
MPA.Id_Pais,
NTN.gruporiesgo_desc,
NTN.condicion_gestante,
NTN.peso_pregestacional,
NULL Id_Gruporiesgo,
--VALORES NUEVO
CONVERT(VARCHAR(6), NTN.Fecha_Atencion, 112) Id_Periodo,
MPA.Genero,
MPA.Id_Etnia,
MHE.Descripcion_Etnia,
MHF.Descripcion_Financiador,
MPA.Historia_Clinica,
MP.Id_Profesion,
MCC.Fg_Tipo,
CASE WHEN (NTN.Id_Paciente LIKE 'A%') THEN NTN.Id_Paciente ELSE MPA.Ficha_Familiar END Ficha_Familiar,
DATEDIFF(DAY, MPA.Fecha_Nacimiento_Paciente, NTN.Fecha_Atencion) Edad_Dias_Paciente_FechaAtencion, 
DATEDIFF(MONTH, MPA.Fecha_Nacimiento_Paciente, NTN.Fecha_Atencion) Edad_Meses_Paciente_FechaAtencion, 
DATEDIFF(YEAR, MPA.Fecha_Nacimiento_Paciente, NTN.Fecha_Atencion) Edad_Anios_Paciente_FechaAtencion,
DATEDIFF(DAY, MPA.Fecha_Nacimiento_Paciente, GETDATE()) Edad_Dias_Paciente_FechaActual, 
DATEDIFF(MONTH, MPA.Fecha_Nacimiento_Paciente, GETDATE()) Edad_Meses_Paciente_FechaActual, 
DATEDIFF(YEAR, MPA.Fecha_Nacimiento_Paciente, GETDATE()) Edad_Anios_Paciente_FechaActual,
CASE 	WHEN (NTN.Tipo_Edad='D' AND NTN.Edad_Reg BETWEEN 1 AND 29 ) THEN '01 a 29 días'
		WHEN (NTN.Tipo_Edad='M' AND NTN.Edad_Reg BETWEEN 1 AND 11 ) THEN '01 a 11 meses'
		WHEN (NTN.Tipo_Edad='A' AND NTN.Edad_Reg BETWEEN 1 AND 4 ) THEN '01 a 04 años'
		WHEN (NTN.Tipo_Edad='A' AND NTN.Edad_Reg BETWEEN 5 AND 11 ) THEN '05 a 11 años'
		WHEN (NTN.Tipo_Edad='A' AND NTN.Edad_Reg BETWEEN 12 AND 17 ) THEN '12 a 17 años'
		WHEN (NTN.Tipo_Edad='A' AND NTN.Edad_Reg BETWEEN 18 AND 29 ) THEN '18 a 29 años'
		WHEN (NTN.Tipo_Edad='A' AND NTN.Edad_Reg BETWEEN 30 AND 59 ) THEN '30 a 59 años'
		WHEN (NTN.Tipo_Edad='A' AND NTN.Edad_Reg > 59) THEN '60 años a más'
END Grupo_Edad
FROM NOMINAL_TRAMA_NUEVO NTN
LEFT JOIN MAESTRO_PACIENTE MPA ON MPA.Id_Paciente=NTN.Id_Paciente
LEFT JOIN MAESTRO_PERSONAL MP ON MP.Id_Personal=NTN.Id_Personal
LEFT JOIN MAESTRO_REGISTRADOR MR ON MR.Id_Registrador=NTN.Id_Registrador
LEFT JOIN MAESTRO_HIS_CIE_CPMS MCC ON MCC.Codigo_Item=NTN.Codigo_Item
LEFT JOIN MAESTRO_HIS_ESTABLECIMIENTO MHES ON MHES.Id_Establecimiento=NTN.Id_Establecimiento
LEFT JOIN MAESTRO_HIS_TIPO_DOC HTDPE ON HTDPE.Id_Tipo_Documento=MP.Id_Tipo_Documento_Personal
LEFT JOIN MAESTRO_HIS_TIPO_DOC HTDRE ON HTDRE.Id_Tipo_Documento=MR.Id_Tipo_Documento_Registrador
LEFT JOIN MAESTRO_HIS_PROFESION MHPR ON MHPR.Id_Profesion=MP.Id_Profesion
LEFT JOIN MAESTRO_HIS_COLEGIO MHC ON MHC.Id_Colegio=MP.Id_Colegio
LEFT JOIN MAESTRO_HIS_CONDICION_CONTRATO MHCC ON MHCC.Id_Condicion=MP.Id_Condicion
LEFT JOIN MAESTRO_HIS_UPS MHU ON MHU.Id_Ups=NTN.Id_Ups
LEFT JOIN MAESTRO_HIS_FINANCIADOR MHF ON MHF.Id_Financiador=NTN.Id_Financiador
LEFT JOIN MAESTRO_HIS_ETNIA MHE ON MHE.Id_Etnia=MPA.Id_Etnia
LEFT JOIN MAESTRO_HIS_CENTRO_POBLADO MHCP ON MHCP.Id_Centro_Poblado=NTN.Id_Centro_Poblado
GO
PRINT 'VISTA CREADA V_CONSOLIDADO_NUEVA_TRAMA_HISMINSA'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
SELECT *INTO T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
FROM V_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
GO
PRINT 'TABLA CREADA T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_TRAMAHIS_DTSG AS
SELECT
MHE.Codigo_Unico renaes,
MHE.Codigo_Sector cod_sector,
MHE.Codigo_Disa cod_disa,
MHE.Codigo_Red cod_red,
MHE.Codigo_MicroRed cod_microred,
NULL id_punto,
CONVERT(VARCHAR(8),NTN.Fecha_Atencion, 112) periodo,
CONVERT(VARCHAR(6),NTN.Fecha_Atencion, 112) aniomes,
CONVERT(VARCHAR(6),NTN.Fecha_Atencion, 112) aniomeshh,
CASE WHEN (NTN.Id_Paciente LIKE 'A%') THEN NTN.Ficha_Familiar ELSE NTN.Id_Paciente END fichafam,
NULL ubigeo,
NTN.Edad_Reg edad_reg,
NTN.Tipo_Edad id_tipedad_reg,
NTN.Genero genero,
NTN.Id_Condicion_Establecimiento id_tipcond_estab,
NTN.Id_Condicion_Servicio id_tipcond_serv,
NTN.Id_Financiador id_financiador,
NTN.Id_Etnia id_etnia,
NTN.Id_Cita id_cita,
NTN.Cod_primario,
NTN.Id_Personal id_profesional,
NTN.Id_Ups id_ups,
NTN.Id_Profesion id_profesion,
NULL clasificacion,
--CASE WHEN (EXISTS (SELECT Id_lote FROM MAESTRO_HIS_SISTEMA WHERE Id_lote=NTN.Lote AND Id_lote IS NOT NULL) ) THEN MHS.Id_Sistema  ELSE 1 END fgdig,
NULL fgdig,
CASE WHEN (NTN.Id_Paciente LIKE 'A%') THEN NULL ELSE NTN.Id_Paciente END id_persona,
NTN.Id_Establecimiento id_establecimiento,
NTN.Id_Correlativo_Item rownum,
NULL id_corr_diag,
NTN.Codigo_Item cod_item,
NTN.Tipo_Diagnostico id_tipitem,
NTN.Fg_Tipo fg_tipo,
NTN.Valor_Lab valor_lab,
NULL id_corr_lab,
NTN.Id_Correlativo_Lab I_ROWNUM_LAB,
NULL id_gruporiesgo,
NULL id_comorbilidad,
MPE.Id_Colegio id_colegio,
NULL etapa,
NTN.Codigo_Item_F cod_item_f,
NTN.Perimetro_Cefalico pc,
NTN.Perimetro_Abdominal perimetro_abdominal,
NTN.Peso peso,
NTN.Talla talla,
NTN.Hemoglobina hb,
NULL fecha_exfisico,
NTN.Fecha_Resultado_Hb fecha_resultado_h,
NTN.Fecha_Solicitud_Hb fecha_solicitud_h,
NULL id_progact,
NTN.Id_Registrador id_digitador,
NTN.Lote nom_lote,
NTN.Num_Pag num_pag,
NTN.Num_Reg num_reg,
NTN.Historia_Clinica nro_hcl,
NTN.Ficha_Familiar fichafamiliar,
NTN.Fecha_Registro fecha_registro,
NTN.Id_Turno turno,
NTN.Fecha_Modificacion fecha_modificacion,
NTN.Id_Pais pais,
NTN.Anio_Actual_Paciente anio_actual_paciente,
NTN.Mes_Actual_Paciente mes_actual_paciente,
NTN.Dia_Actual_Paciente dia_actual_paciente,
NTN.Id_Otra_Condicion id_otra_condicion,
NTN.Fecha_Ultima_Regla fecha_ultima_regla,
NTN.Id_Centro_Poblado V_ID_CENTRO_POBLADO
--NULL codigo_lab,
--NTN.gruporiesgo_desc,
--NULL fecha_creacion,
--NTN.condicion_gestante,
--NTN.peso_pregestacional
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA NTN
INNER JOIN MAESTRO_HIS_ESTABLECIMIENTO MHE ON MHE.Id_Establecimiento=NTN.Id_Establecimiento
LEFT JOIN MAESTRO_PACIENTE MPA ON MPA.Id_Paciente=NTN.Id_Paciente
LEFT JOIN MAESTRO_PERSONAL MPE ON MPE.Id_Personal = NTN.Id_Personal
--LEFT JOIN MAESTRO_HIS_SISTEMA MHS ON MHS.Id_lote=NTN.Lote AND MHS.Id_lote IS NOT NULL
WHERE
NTN.Anio=2026
GO
PRINT 'VISTA CREADA V_TRAMAHIS_DTSG'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
SELECT *INTO TRAMAHIS_DTSG
FROM V_TRAMAHIS_DTSG
GO
PRINT 'TABLA CREADA TRAMAHIS_DTSG'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
CREATE VIEW V_DIM_MAESTRO_PERSONAL AS
SELECT
MP.Id_Personal,
MP.Id_Tipo_Documento_Personal,
MP.Numero_Documento_Personal,
CONCAT(MP.Apellido_Paterno_Personal, ' ',MP.Apellido_Materno_Personal, ' ', MP.Nombres_Personal) Personal,
--MP.Apellido_Paterno_Personal,
--MP.Apellido_Materno_Personal,
--MP.Nombres_Personal,
MP.Fecha_Nacimiento_Personal,
MP.Id_Condicion,
MP.Id_Profesion,
MP.Id_Colegio,
MP.Numero_Colegiatura,
ME.Codigo_Unico Renaes
FROM MAESTRO_PERSONAL MP
LEFT JOIN MAESTRO_HIS_ESTABLECIMIENTO ME ON ME.Id_Establecimiento=MP.Id_Establecimiento
GO
PRINT 'VISTA CREADA V_DIM_MAESTRO_PERSONAL'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
SELECT *INTO T_DIM_MAESTRO_PERSONAL
FROM V_DIM_MAESTRO_PERSONAL
GO
PRINT 'TABLA CREADA T_DIM_MAESTRO_PERSONAL'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO
EXEC usp_GENERAR_TABLA_DIMPERIODO
GO
PRINT 'GENERACION DE TABLA DimPeriodo'
PRINT '=================>>>>>>>>> <<<<<<<<<================='
GO

PRINT '=================>>>>>>>>> FIN DE PROCESO HISMINSA_LOCAL_004_SCRIPT_VISTAS_TABLAS_MAESTRAS_ARCHIVOS_PLANOS <<<<<<<<<================='
