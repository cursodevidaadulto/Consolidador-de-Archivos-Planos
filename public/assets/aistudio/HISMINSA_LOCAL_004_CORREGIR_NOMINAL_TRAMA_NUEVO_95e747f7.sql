USE [BDHIS_MINSA]
----Concatenar Codigo Unico-------
Update Nominal_Trama_Nuevo set Cod_primario = CAST (Id_Cita as varchar) + CAST(Id_Correlativo_Item as varchar)
----Eliminar Registros Duplicados-----
DELETE T
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Cod_primario
              ORDER BY (SELECT NULL)
            )
FROM Nominal_Trama_Nuevo
) AS T
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'

----Eliminar Registradores Duplicados-----
DELETE R
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Id_Registrador
              ORDER BY (SELECT NULL)
            )
FROM MAESTRO_REGISTRADOR
) AS R
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'

----Eliminar Personal Duplicados-----
DELETE P
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Id_Personal
              ORDER BY (SELECT NULL)
            )
FROM MAESTRO_PERSONAL
) AS P
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'

----Eliminar Paciente Duplicados-----
DELETE PC
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Id_Paciente
              ORDER BY (SELECT NULL)
            )
FROM MAESTRO_PACIENTE
) AS PC
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'
