import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eraser, Search, X } from 'lucide-react';
import type {
  AttentionColumnFilterValue,
  NumericFilterOperator,
} from '../types/his.types';
import {
  isColumnFilterActive,
  type AttentionColumnMeta,
  type DistinctColumnOption,
} from '../services/attentionFilters';

interface ColumnFilterPopoverProps {
  column: AttentionColumnMeta;
  anchorRect: DOMRect;
  currentFilter?: AttentionColumnFilterValue;
  options: DistinctColumnOption[];
  onApply: (nextFilter: AttentionColumnFilterValue | undefined) => void;
  onClose: () => void;
}

const POPOVER_WIDTH = 276;
const POPOVER_MAX_HEIGHT = 400;

export function ColumnFilterPopover({
  column,
  anchorRect,
  currentFilter,
  options,
  onApply,
  onClose,
}: ColumnFilterPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);

  const [textVal, setTextVal] = useState(currentFilter?.text ?? '');
  const [selectedValues, setSelectedValues] = useState<string[]>(
    currentFilter?.selectedValues ?? []
  );
  const [dateFrom, setDateFrom] = useState(currentFilter?.dateFrom ?? '');
  const [dateTo, setDateTo] = useState(currentFilter?.dateTo ?? '');
  const [numOp, setNumOp] = useState<NumericFilterOperator>(
    currentFilter?.numOp ?? 'eq'
  );
  const [numVal, setNumVal] = useState(currentFilter?.numVal ?? '');
  const [numMax, setNumMax] = useState(currentFilter?.numMax ?? '');
  const [emptyMode, setEmptyMode] = useState<'all' | 'non_empty' | 'empty'>(
    currentFilter?.emptyMode ?? 'all'
  );
  const [optionSearch, setOptionSearch] = useState('');

  // Clamp fixed position to viewport so all 19 column popovers remain visible
  const positionStyle = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

    let left = anchorRect.left;
    if (left + POPOVER_WIDTH > vw - 12) {
      left = Math.max(12, anchorRect.right - POPOVER_WIDTH);
    }
    if (left < 12) left = 12;

    let top = anchorRect.bottom + 6;
    if (top + POPOVER_MAX_HEIGHT > vh - 12 && anchorRect.top > POPOVER_MAX_HEIGHT) {
      top = Math.max(12, anchorRect.top - POPOVER_MAX_HEIGHT - 6);
    }

    return {
      top: `${top}px`,
      left: `${left}px`,
      width: `${POPOVER_WIDTH}px`,
    };
  }, [anchorRect]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const filteredOptions = useMemo(() => {
    const q = optionSearch.trim().toLowerCase();
    const base = q
      ? options.filter((o) => o.label.toLowerCase().includes(q))
      : options;
    return base.slice(0, 120);
  }, [options, optionSearch]);

  const toggleOption = (val: string) => {
    setSelectedValues((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  };

  const handleSelectAllFiltered = () => {
    const visibleVals = filteredOptions.map((o) => o.value);
    setSelectedValues((prev) => Array.from(new Set([...prev, ...visibleVals])));
  };

  const handleClearChecklist = () => {
    setSelectedValues([]);
  };

  const buildFilterObject = (): AttentionColumnFilterValue | undefined => {
    const draft: AttentionColumnFilterValue = {};
    if (textVal.trim()) draft.text = textVal.trim();
    if (selectedValues.length > 0) draft.selectedValues = selectedValues;
    if (dateFrom) draft.dateFrom = dateFrom;
    if (dateTo) draft.dateTo = dateTo;
    if (numVal.trim() !== '' || (numOp === 'range' && numMax.trim() !== '')) {
      draft.numOp = numOp;
      if (numVal.trim() !== '') draft.numVal = numVal.trim();
      if (numOp === 'range' && numMax.trim() !== '') draft.numMax = numMax.trim();
    }
    if (emptyMode !== 'all') draft.emptyMode = emptyMode;

    return isColumnFilterActive(draft) ? draft : undefined;
  };

  const handleApply = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onApply(buildFilterObject());
    onClose();
  };

  const handleClear = () => {
    onApply(undefined);
    onClose();
  };

  return (
    <div
      ref={popoverRef}
      style={positionStyle}
      className="fixed z-[80] bg-white border border-[var(--gris-300)] rounded-[var(--radio)] shadow-lg flex flex-col overflow-hidden text-xs text-[var(--gris-900)]"
      role="dialog"
      aria-label={`Filtrar por ${column.label}`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="px-3 py-2 bg-[var(--gris-100)] border-b border-[var(--gris-300)] flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--azul-900)] truncate">
          Filtrar: {column.label}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 text-[var(--gris-600)] hover:text-[var(--gris-900)] rounded cursor-pointer shrink-0"
          aria-label="Cerrar filtro"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleApply} className="p-3 space-y-2.5 max-h-[340px] overflow-y-auto">
        {/* Date filter controls */}
        {column.filterType === 'date' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[var(--gris-600)]">
                  Desde
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-white font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[var(--gris-600)]">
                  Hasta
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-white font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--gris-600)]">
                Coincidencia parcial
              </label>
              <input
                type="text"
                value={textVal}
                onChange={(e) => setTextVal(e.target.value)}
                placeholder="Ej. 2026-09 o 15/09"
                className="w-full px-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-white font-mono"
              />
            </div>
          </div>
        )}

        {/* Numeric filter controls */}
        {column.filterType === 'number' && (
          <div className="space-y-2">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--gris-600)]">
                Condición numérica
              </label>
              <select
                value={numOp}
                onChange={(e) => setNumOp(e.target.value as NumericFilterOperator)}
                className="w-full px-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-white"
              >
                <option value="eq">Igual a (=)</option>
                <option value="gt">Mayor que (&gt;)</option>
                <option value="gte">Mayor o igual (&ge;)</option>
                <option value="lt">Menor que (&lt;)</option>
                <option value="lte">Menor o igual (&le;)</option>
                <option value="range">Rango (entre)</option>
              </select>
            </div>

            <div className={numOp === 'range' ? 'grid grid-cols-2 gap-2' : ''}>
              <input
                type="number"
                step="any"
                value={numVal}
                onChange={(e) => setNumVal(e.target.value)}
                placeholder={numOp === 'range' ? 'Mínimo' : 'Valor numérico'}
                className="w-full px-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-white font-mono tabular-nums"
              />
              {numOp === 'range' && (
                <input
                  type="number"
                  step="any"
                  value={numMax}
                  onChange={(e) => setNumMax(e.target.value)}
                  placeholder="Máximo"
                  className="w-full px-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-white font-mono tabular-nums"
                />
              )}
            </div>
          </div>
        )}

        {/* Partial text search for text columns */}
        {column.filterType === 'text' && (
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[var(--gris-600)]">
              Buscar texto (contiene)
            </label>
            <div className="relative">
              <Search
                className="w-3 h-3 text-[var(--gris-600)] absolute left-2 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                autoFocus
                value={textVal}
                onChange={(e) => setTextVal(e.target.value)}
                placeholder={`Filtrar ${column.label.toLowerCase()}...`}
                className="w-full pl-7 pr-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-white"
              />
            </div>
          </div>
        )}

        {/* Empty / non-empty quick state for text & number columns */}
        {(column.filterType === 'text' || column.filterType === 'number') && (
          <div className="flex items-center gap-1 pt-0.5">
            {(
              [
                { key: 'all', label: 'Todos' },
                { key: 'non_empty', label: 'Con dato' },
                { key: 'empty', label: 'En blanco' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setEmptyMode(opt.key)}
                className={`flex-1 py-1 text-[11px] rounded border cursor-pointer transition-colors ${
                  emptyMode === opt.key
                    ? 'bg-[var(--azul-100)] border-[var(--azul-500)] text-[var(--azul-900)] font-semibold'
                    : 'bg-white border-[var(--gris-300)] text-[var(--gris-600)] hover:bg-[var(--gris-100)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Distinct values checklist */}
        {options.length > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-[var(--gris-300)]">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-[var(--gris-600)]">
                Valores ({options.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="text-[var(--azul-700)] hover:underline cursor-pointer"
                >
                  Todos
                </button>
                <span className="text-[var(--gris-300)]">|</span>
                <button
                  type="button"
                  onClick={handleClearChecklist}
                  className="text-[var(--gris-600)] hover:underline cursor-pointer"
                >
                  Ninguno
                </button>
              </div>
            </div>

            {options.length > 5 && (
              <div className="relative">
                <Search
                  className="w-3 h-3 text-[var(--gris-600)] absolute left-2 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={optionSearch}
                  onChange={(e) => setOptionSearch(e.target.value)}
                  placeholder="Buscar en lista..."
                  className="w-full pl-7 pr-2 py-1 text-[11px] border border-[var(--gris-300)] rounded bg-[var(--gris-100)]"
                />
              </div>
            )}

            <div className="max-h-36 overflow-y-auto border border-[var(--gris-300)] rounded divide-y divide-[var(--gris-100)]">
              {filteredOptions.length === 0 ? (
                <div className="p-2 text-[11px] text-[var(--gris-600)] text-center">
                  Sin opciones coincidentes
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const checked = selectedValues.includes(opt.value);
                  return (
                    <label
                      key={opt.value}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 hover:bg-[var(--gris-100)] cursor-pointer text-[11px]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOption(opt.value)}
                          className="rounded border-[var(--gris-300)] text-[var(--azul-700)] shrink-0"
                        />
                        <span className="truncate text-[var(--gris-900)]" title={opt.label}>
                          {opt.label}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[10px] text-[var(--gris-600)] shrink-0">
                        {opt.count}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Action footer */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--gris-300)]">
          <button
            type="button"
            onClick={handleClear}
            className="his-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
          >
            <Eraser className="w-3 h-3" aria-hidden="true" />
            Limpiar
          </button>
          <button
            type="submit"
            className="his-btn-primary inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3 h-3" aria-hidden="true" />
            Aplicar
          </button>
        </div>
      </form>
    </div>
  );
}
