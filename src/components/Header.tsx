import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  AlertCircle,
  Loader2,
  LogOut,
  ShieldCheck,
  Layers,
  Archive,
  Search,
} from 'lucide-react';
import type { ActiveAppModule, SystemOverallState } from '../types/his.types';

interface HeaderProps {
  systemState: SystemOverallState;
  lastProcessedAt: string | null;
  appVersion: string;
  driveUser: User | null;
  isDriveLoading: boolean;
  activeModule: ActiveAppModule;
  storedReportsCount: number;
  onChangeModule: (mod: ActiveAppModule) => void;
  onDriveSignIn: () => void;
  onDriveSignOut: () => void;
}

function getStateIcon(state: SystemOverallState) {
  switch (state) {
    case 'Consolidado generado':
    case 'Listo para consolidar':
      return <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />;
    case 'Procesando':
      return <Loader2 className="w-4 h-4 text-sky-200 animate-spin shrink-0" aria-hidden="true" />;
    case 'Validación con errores críticos':
      return <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />;
    case 'Validación con advertencias':
    case 'Maestros incompletos':
      return <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />;
    default:
      return <Clock className="w-4 h-4 text-sky-200 shrink-0" aria-hidden="true" />;
  }
}

export function Header({
  systemState,
  lastProcessedAt,
  appVersion,
  driveUser,
  isDriveLoading,
  activeModule,
  storedReportsCount,
  onChangeModule,
  onDriveSignIn,
  onDriveSignOut,
}: HeaderProps) {
  const formattedTimestamp = lastProcessedAt
    ? new Date(lastProcessedAt).toLocaleString('es-PE', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Pendiente de ejecución';

  return (
    <header className="his-header-gradient border-b border-[var(--azul-900)]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              CONSOLIDADOR WEB DE ARCHIVOS PLANOS HIS-MINSA
            </h1>
            <p className="text-sm text-sky-100/90">
              Sistema independiente de procesamiento mensual, almacenamiento persistente y consulta de atenciones HIS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {driveUser ? (
              <div className="flex items-center gap-3 bg-white/10 border border-white/20 rounded-[var(--radio)] px-3 py-1.5">
                <div className="text-xs text-white leading-tight">
                  <div className="font-medium truncate max-w-[180px]">
                    {driveUser.displayName || driveUser.email}
                  </div>
                  <div className="text-sky-200 text-[11px]">Google Drive conectado</div>
                </div>
                <button
                  type="button"
                  onClick={onDriveSignOut}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90 hover:text-white px-2.5 py-1.5 rounded border border-white/25 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Desconectar cuenta de Google Drive"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Desconectar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onDriveSignIn}
                disabled={isDriveLoading}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span>{isDriveLoading ? 'Conectando...' : 'Conectar Google Drive'}</span>
                </div>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-sky-100">
          <div className="inline-flex items-center gap-2">
            {getStateIcon(systemState)}
            <span className="text-sky-200">Estado general:</span>
            <span className="font-semibold text-white">{systemState}</span>
          </div>

          <span className="text-white/30" aria-hidden="true">
            ·
          </span>

          <div className="inline-flex items-center gap-1.5">
            <span className="text-sky-200">Procesamiento:</span>
            <span className="font-mono tabular-nums text-white">{formattedTimestamp}</span>
          </div>

          <span className="text-white/30" aria-hidden="true">
            ·
          </span>

          <div className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            <span className="text-sky-200">Procesamiento local en navegador</span>
          </div>

          <span className="text-white/30" aria-hidden="true">
            ·
          </span>

          <div className="inline-flex items-center gap-1.5">
            <span className="text-sky-200">Versión:</span>
            <span className="font-mono tabular-nums text-white">{appVersion}</span>
          </div>
        </div>

        <nav
          aria-label="Módulos principales del sistema"
          className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={() => onChangeModule('consolidador')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-[var(--radio)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'consolidador'
                ? 'bg-white text-[var(--azul-900)] shadow-sm'
                : 'text-sky-100 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            Consolidador Mensual HIS
          </button>

          <button
            type="button"
            onClick={() => onChangeModule('archivos')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-[var(--radio)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'archivos'
                ? 'bg-white text-[var(--azul-900)] shadow-sm'
                : 'text-sky-100 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Archivos Generados y Almacenados</span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                activeModule === 'archivos' ? 'text-[var(--azul-700)]' : 'text-sky-200'
              }`}
            >
              ({storedReportsCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeModule('consultas')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-[var(--radio)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'consultas'
                ? 'bg-white text-[var(--azul-900)] shadow-sm'
                : 'text-sky-100 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            CONSULTAS DE ATENCIONES
          </button>
        </nav>
      </div>
    </header>
  );
}
