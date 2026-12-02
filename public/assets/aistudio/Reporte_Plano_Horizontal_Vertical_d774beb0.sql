USE BDHIS_MINSA
GO
IF OBJECT_ID('[dbo].[V_REPORTE_PLANO_HORIZONTAL]', 'V') IS NOT NULL
BEGIN
	DROP VIEW V_REPORTE_PLANO_HORIZONTAL
	PRINT 'SE ELIMINO V_REPORTE_PLANO_HORIZONTAL'
	PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
CREATE VIEW V_REPORTE_PLANO_HORIZONTAL AS
SELECT DISTINCT A.Id_Cita
      ,A.Anio
      ,A.Mes
      ,A.Dia
      ,A.Lote
      ,A.Num_Pag
      ,A.Num_Reg
      ,A.Descripcion_Ups
      ,A.Codigo_Unico
      ,A.Red
      ,A.Descripcion_MicroRed
      ,A.Nombre_Establecimiento
      ,A.Numero_Documento_Paciente
      ,A.Apellido_Paterno_Paciente
      ,A.Apellido_Materno_Paciente
      ,A.Nombres_Paciente
      ,A.Fecha_Nacimiento_Paciente
      ,A.Historia_Clinica
      ,A.Id_Paciente
      ,A.Tipo_Doc_Personal
      ,A.Numero_Documento_Personal
      ,A.Apellido_Paterno_Personal
      ,A.Apellido_Materno_Personal
      ,A.Nombres_Personal
      ,A.Descripcion_Profesion
      ,A.Id_Financiador
      ,A.Id_Condicion_Establecimiento
      ,A.Id_Condicion_Servicio
      ,A.Edad_Reg
      ,A.Tipo_Edad
      ,A.Id_Turno
      ,A.Peso
      ,A.Talla
      ,A.Hemoglobina
      ,A.Perimetro_Abdominal
      ,A.Perimetro_Cefalico
      ,A.Fecha_Ultima_Regla
      ,A.Fecha_Solicitud_Hb
      ,A.Fecha_Resultado_Hb
      ,A.Fecha_Registro
      ,A.Fecha_Modificacion
      ,A.gruporiesgo_desc
      ,A.condicion_gestante
      ,A.peso_pregestacional
      ,A.Genero
      ,A.Descripcion_Etnia
      ,A.Grupo_Edad
      -----Diagnosticos
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=1)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 1'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=1)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 1'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=1)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 1'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=2)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 2'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=2)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 2'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=2)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 2'      
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=3)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 3'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=3)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 3'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=3)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 3' 
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=4)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 4'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=4)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 4'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=4)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 4'       
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=5)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 5'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=5)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 5'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=5)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 5' 
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=6)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 6'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=6)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 6'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=6)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 6' 
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=7)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 7'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=7)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 7'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=7)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 7'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=8)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 8'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=8)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 8'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=8)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 8'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=9)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 9'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=9)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 9'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=9)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 9'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=10)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 10'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=10)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 10'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=10)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 10' 
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=11)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 11'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=11)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 11'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=11)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 11' 
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=12)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 12'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=12)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 12'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=12)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 12' 
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=13)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 13'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=13)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 13'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=13)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 13'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=14)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 14'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=14)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 14'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=14)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 14'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=15)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 15'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=15)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 15'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=15)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 15'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=16)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 16'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=16)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 16'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=16)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 16'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=17)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 17'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=17)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 17'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=17)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 17'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=18)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 18'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=18)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 18'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=18)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 18'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=19)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 19'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=19)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 19'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=19)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 19'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=20)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 20'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=20)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 20'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=20)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 20'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=21)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 21'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=21)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 21'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=21)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 21'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=22)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 22'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=22)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 22'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=22)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 22'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=23)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 23'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=23)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 23'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=23)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 23'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=24)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 24'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=24)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 24'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=24)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 24'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=25)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 25'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=25)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 25'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=25)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 25'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=26)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 26'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=26)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 26'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=26)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 26'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=27)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 27'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=27)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 27'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=27)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 27'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=28)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 28'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=28)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 28'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=28)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 28'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=29)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 29'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=29)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 29'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=29)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 29'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=30)THEN A.Codigo_Item ELSE NULL END)'Codigo_Item 30'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=30)THEN A.Valor_Lab ELSE NULL END)'Valor_Lab 30'
      ,MAX(CASE WHEN (A.Id_Correlativo_Item=30)THEN A.Tipo_Diagnostico ELSE NULL END)'Tipo_Diagnostico 30'
  FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA A
  WHERE A.Id_Correlativo_Item BETWEEN 1 AND 23
    AND Anio=2026 AND Mes=11
    --AND A.Id_Cita IN (985408356)
  GROUP BY
       A.Id_Cita
      ,A.Anio
      ,A.Mes
      ,A.Dia
      ,A.Lote
      ,A.Num_Pag
      ,A.Num_Reg
      ,A.Descripcion_Ups
      ,A.Codigo_Unico
      ,A.Red
      ,A.Descripcion_MicroRed
      ,A.Nombre_Establecimiento
      ,A.Numero_Documento_Paciente
      ,A.Apellido_Paterno_Paciente
      ,A.Apellido_Materno_Paciente
      ,A.Nombres_Paciente
      ,A.Fecha_Nacimiento_Paciente
      ,A.Historia_Clinica
      ,A.Id_Paciente
      ,A.Tipo_Doc_Personal
      ,A.Numero_Documento_Personal
      ,A.Apellido_Paterno_Personal
      ,A.Apellido_Materno_Personal
      ,A.Nombres_Personal
      ,A.Descripcion_Profesion
      ,A.Id_Financiador
      ,A.Id_Condicion_Establecimiento
      ,A.Id_Condicion_Servicio
      ,A.Edad_Reg
      ,A.Tipo_Edad
      ,A.Id_Turno
      ,A.Peso
      ,A.Talla
      ,A.Hemoglobina
      ,A.Perimetro_Abdominal
      ,A.Perimetro_Cefalico
      ,A.Fecha_Ultima_Regla
      ,A.Fecha_Solicitud_Hb
      ,A.Fecha_Resultado_Hb
      ,A.Fecha_Registro
      ,A.Fecha_Modificacion
      ,A.gruporiesgo_desc
      ,A.condicion_gestante
      ,A.peso_pregestacional
      ,A.Genero
      ,A.Descripcion_Etnia
      ,A.Grupo_Edad
GO
PRINT 'VISTA CREADA V_REPORTE_PLANO_HORIZONTAL'

GO
IF OBJECT_ID('[dbo].[V_REPORTE_PLANO_VERTICAL]', 'V') IS NOT NULL
BEGIN
	DROP VIEW V_REPORTE_PLANO_VERTICAL
	PRINT 'SE ELIMINO V_REPORTE_PLANO_VERTICAL'
	PRINT '=================>>>>>>>>> <<<<<<<<<================='
END
GO
CREATE VIEW V_REPORTE_PLANO_VERTICAL AS
SELECT DISTINCT *
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
where anio in ('2026') AND MES IN ('11')

GO
PRINT 'VISTA CREADA V_REPORTE_PLANO_VERTICAL'


