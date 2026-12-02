import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Loader2,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AttentionRecordRow,
  AttentionSearchFilters,
  PatientSearchResult,
} from '../types/his.types';
import { getPatientAllAttentions } from '../services/hisStorageService';
import { exportConsultaAtencionesToExcel } from '../services/exportService';
import { getMonthCatalogEntry } from '../services/hisParser';

interface PatientAttentionsModalProps {
  patient: PatientSearchResult | null;
  activeFilters: AttentionSearchFilters;
  onClose: () => void;
}

type SortMode = 'date_desc' | 'date_asc' | 'estab' | 'item';

export function PatientAttentionsModal({
  patient,
  activeFilters,
  onClose,
}: PatientAttentionsModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [attentions, setAttentions] = useState<AttentionRecordRow[]>([]);
  const [internalQuery, setInternalQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('date_desc');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!patient) return;
    let cancelled = false;

    setIsLoading(true);
    setErrorMsg(null);
    setInternalQuery('');
    setSortMode('date_desc');

    getPatientAllAttentions(patient, activeFilters)
      .then((res) => {
        if (cancelled) return;
        setHeaders(res.headers);
        setAttentions(res.attentions);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudieron recuperar las atenciones del paciente.'
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [patient, activeFilters]);

  const filteredAndSorted = useMemo(() => {
    const q = internalQuery.trim().toLowerCase();
    const list = q
      ? attentions.filter((a) =>
          [
            a.fechaAtencion,
            a.codigoItem,
            a.descripcionItem,
            a.nombreEstablecimiento,
            a.descripcionMicroRed,
            a.descripcionUps,
            a.tipoDiagnostico,
            a.valorLab,
            a.personalNombreCompleto,
            a.lote,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : [...attentions];

    list.sort((a, b) => {
      if (sortMode === 'date_asc') {
        const cmp = (a.fechaAtencion || '').localeCompare(b.fechaAtencion || '');
        if (cmp !== 0) return cmp;
        return Number(a.idCorrelativoItem || 0) - Number(b.idCorrelativoItem || 0);
      }
      if (sortMode === 'estab') {
        const cmp = (a.nombreEstablecimiento || '').localeCompare(
          b.nombreEstablecimiento || '',
          'es'
        );
        if (cmp !== 0) return cmp;
        return (b.fechaAtencion || '').localeCompare(a.fechaAtencion || '');
      }
      if (sortMode === 'item') {
        const cmp = (a.codigoItem || '').localeCompare(b.codigoItem || '');
        if (cmp !== 0) return cmp;
        return (b.fechaAtencion || '').localeCompare(a.fechaAtencion || '');
      }
      const cmp = (b.fechaAtencion || '').localeCompare(a.fechaAtencion || '');
      if (cmp !== 0) return cmp;
      return Number(a.idCorrelativoItem || 0) - Number(b.idCorrelativoItem || 0);
    });

    return list;
  }, [attentions, internalQuery, sortMode]);

  if (!patient) return null;

  const handleExportPatientExcel = async () => {
    setIsExporting(true);
    setErrorMsg(null);
    try {
      await exportConsultaAtencionesToExcel({
        headers,
        rows: filteredAndSorted.map((a) => a.rawRow),
        filters: activeFilters,
        totalPatients: 1,
        singlePatient: patient,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo exportar las atenciones del paciente.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-modal-title"
    >
      <div className="his-card w-full max-w-6xl max-h-[90vh] bg-white flex flex-col overflow-hidden">
        {/* Top patient identification banner */}
        <div className="px-5 py-3.5 his-header-gradient flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-emerald-300 shrink-0" aria-hidden="true" />
              <h3 id="patient-modal-title" className="text-base font-bold text-white truncate">
                {patient.fullName}
              </h3>
            </div>
            <div className="text-xs text-sky-100/95 font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>DNI / Doc: {patient.dni || 'No registrado'}</span>
              <span>·</span>
              <span>Id_Paciente: {patient.idPaciente || '—'}</span>
              <span>·</span>
              <span>Fec. Nac: {patient.fechaNac || '—'}</span>
              <span>·</span>
              <span>Género: {patient.genero || '—'}</span>
              <span>·</span>
              <span>H.C.: {patient.historiaClinica || '—'}</span>
              {patient.descFinanciador && (
                <>
                  <span>·</span>
                  <span>Financiador: {patient.descFinanciador}</span>
                </>
              )}
              {patient.descEtnia && (
                <>
                  <span>·</span>
                  <span>Etnia: {patient.descEtnia}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded cursor-pointer shrink-0"
            aria-label="Cerrar historial del paciente"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-3 border-b border-[var(--gris-300)] bg-[var(--gris-100)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs text-[var(--gris-900)]">
              Total de atenciones encontradas:{' '}
              <strong className="font-mono tabular-nums text-[var(--azul-900)] text-sm">
                {filteredAndSorted.length.toLocaleString('es-PE')}
              </strong>
              {internalQuery.trim() && filteredAndSorted.length !== attentions.length && (
                <span className="text-[var(--gris-600)] font-mono tabular-nums ml-1">
                  (de {attentions.length.toLocaleString('es-PE')})
                </span>
              )}
            </div>

            <span className="text-[11px] text-[var(--gris-600)] font-mono tabular-nums">
              Períodos: {patient.periods.join(', ')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[var(--gris-600)] absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={internalQuery}
                onChange={(e) => setInternalQuery(e.target.value)}
                placeholder="Filtrar ítem, establecimiento, Dx..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] text-[var(--gris-900)] w-64"
              />
            </div>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Ordenar atenciones"
              className="px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] text-[var(--gris-900)]"
            >
              <option value="date_desc">Orden: Fecha (más reciente)</option>
              <option value="date_asc">Orden: Fecha (más antigua)</option>
              <option value="estab">Orden: Establecimiento</option>
              <option value="item">Orden: Código de Ítem</option>
            </select>

            <button
              type="button"
              disabled={isLoading || isExporting || filteredAndSorted.length === 0}
              onClick={handleExportPatientExcel}
              className="his-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Exportar a Excel
            </button>
          </div>
        </div>

        {/* Scrollable table body */}
        <div className="flex-1 overflow-auto p-4">
          {errorMsg && (
            <div className="mb-3 p-3 rounded bg-[var(--rojo-100)] border border-[var(--rojo-600)]/30 text-xs text-[var(--rojo-600)]">
              {errorMsg}
            </div>
          )}

          {isLoading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--gris-600)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
              Recuperando todas las atenciones del paciente...
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--gris-600)]">
              No se encontraron atenciones que coincidan con el criterio actual.
            </div>
          ) : (
            <table className="his-table text-[11px]">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Fecha Atención</th>
                  <th className="whitespace-nowrap">Período</th>
                  <th className="whitespace-nowrap">Establecimiento / Microred</th>
                  <th className="whitespace-nowrap">UPSS</th>
                  <th className="whitespace-nowrap">Ítem (CIE-10 / CPT)</th>
                  <th className="whitespace-nowrap">Descripción del Ítem</th>
                  <th className="whitespace-nowrap">Dx</th>
                  <th className="whitespace-nowrap">Lab</th>
                  <th className="whitespace-nowrap">Edad Reg</th>
                  <th className="whitespace-nowrap">Peso / Talla / Hb</th>
                  <th className="whitespace-nowrap">Lote / Pág / Reg</th>
                  <th className="whitespace-nowrap">Personal de Salud</th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSorted.map((att) => {
                  const monthNum = parseInt(att.mes || '0', 10);
                  const monthLabel =
                    monthNum >= 1 && monthNum <= 12
                      ? getMonthCatalogEntry(monthNum).shortLabel
                      : att.mes;
                  const anthropometry = [
                    att.peso ? `P:${att.peso}` : '',
                    att.talla ? `T:${att.talla}` : '',
                    att.hemoglobina ? `Hb:${att.hemoglobina}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr key={att.id}>
                      <td className="whitespace-nowrap font-mono tabular-nums font-semibold text-[var(--gris-900)]">
                        {att.fechaAtencion || `${att.anio}-${att.mes}-${att.dia}`}
                      </td>
                      <td className="whitespace-nowrap font-mono tabular-nums text-[var(--gris-600)]">
                        {att.anio} {monthLabel}
                      </td>
                      <td className="min-w-[180px]">
                        <div className="font-medium text-[var(--gris-900)]">
                          {att.nombreEstablecimiento || att.codigoUnico || att.idEstablecimiento || '—'}
                        </div>
                        {att.descripcionMicroRed && (
                          <div className="text-[10px] text-[var(--gris-600)]">
                            MR: {att.descripcionMicroRed}
                          </div>
                        )}
                      </td>
                      <td className="min-w-[140px]">
                        {att.descripcionUps || att.idUps || '—'}
                      </td>
                      <td className="whitespace-nowrap font-mono font-bold text-[var(--azul-900)]">
                        {att.codigoItem || '—'}
                      </td>
                      <td className="min-w-[210px] text-[var(--gris-900)]">
                        {att.descripcionItem || '—'}
                      </td>
                      <td className="whitespace-nowrap font-mono font-semibold text-center">
                        {att.tipoDiagnostico || '—'}
                      </td>
                      <td className="whitespace-nowrap font-mono">
                        {att.valorLab || '—'}
                      </td>
                      <td className="whitespace-nowrap font-mono tabular-nums">
                        {att.edadReg ? `${att.edadReg} ${att.tipoEdad}` : '—'}
                      </td>
                      <td className="whitespace-nowrap font-mono tabular-nums text-[var(--gris-600)]">
                        {anthropometry || '—'}
                      </td>
                      <td className="whitespace-nowrap font-mono tabular-nums text-[var(--gris-600)]">
                        {[att.lote, att.numPag, att.numReg].filter(Boolean).join('/') || '—'}
                      </td>
                      <td className="min-w-[170px]">
                        <div className="text-[var(--gris-900)]">
                          {att.personalNombreCompleto || '—'}
                        </div>
                        {att.profesion && (
                          <div className="text-[10px] text-[var(--gris-600)]">{att.profesion}</div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--gris-300)] bg-[var(--gris-100)] flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--gris-600)]">
            Información extraída exclusivamente de los reportes consolidados almacenados localmente.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="his-btn-secondary px-4 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
