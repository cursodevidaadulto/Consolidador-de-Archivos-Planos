USE [BDHIS_MINSA]
----Eliminar Registros Duplicados-----
DELETE TN
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Cod_primario
              ORDER BY (SELECT NULL)
            )
FROM T_CONSOLIDADO_NUEVA_TRAMA_HISMINSA
) AS TN
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'

----Eliminar Duplicados T_DIM_MAESTRO_PERSONAL-----
DELETE DIMMP
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Id_Personal
              ORDER BY (SELECT NULL)
            )
FROM T_DIM_MAESTRO_PERSONAL
) AS DIMMP
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'

----Eliminar Duplicados MAESTRO_HIS_ESTABLECIMIENTO-----
DELETE MHE
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Id_Establecimiento
              ORDER BY (SELECT NULL)
            )
FROM MAESTRO_HIS_ESTABLECIMIENTO
) AS MHE
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'

----Eliminar Registros Duplicados TRAMAHIS_DTSG-----
DELETE TDTSG
FROM
(
SELECT *
, DupRank = ROW_NUMBER() OVER (
              PARTITION BY Cod_primario
              ORDER BY (SELECT NULL)
            )
FROM TRAMAHIS_DTSG
) AS TDTSG
WHERE DupRank > 1 
PRINT '<===================Registros Duplicados Eliminados===================>'