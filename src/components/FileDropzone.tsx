import { useRef, useState, type DragEvent } from 'react';
import { Upload, FolderOpen, Cloud } from 'lucide-react';

interface FileDropzoneProps {
  title: string;
  subtitle: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFilesSelected: (files: File[]) => void;
  onOpenGoogleDrive?: () => void;
  driveLabel?: string;
}

export function FileDropzone({
  title,
  subtitle,
  accept = '.csv,.txt,.tsv,.xlsx,.xlsm,.xlsb,.xls',
  multiple = true,
  disabled = false,
  onFilesSelected,
  onOpenGoogleDrive,
  driveLabel = 'Importar desde Google Drive',
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;

    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      onFilesSelected(multiple ? dropped : [dropped[0]]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 0) {
      onFilesSelected(selected);
    }
    e.target.value = '';
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`his-dropzone p-5 text-center ${isDragging ? 'his-dropzone-active' : ''} ${
        disabled ? 'opacity-60 pointer-events-none' : ''
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleInputChange}
        className="hidden"
      />

      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-[var(--azul-100)] text-[var(--azul-700)] flex items-center justify-center">
          <Upload className="w-5 h-5" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--gris-900)]">{title}</p>
          <p className="text-xs text-[var(--gris-600)]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="his-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-4 h-4" aria-hidden="true" />
            Seleccionar desde computadora
          </button>

          {onOpenGoogleDrive && (
            <button
              type="button"
              disabled={disabled}
              onClick={onOpenGoogleDrive}
              className="his-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Cloud className="w-4 h-4 text-[var(--azul-500)]" aria-hidden="true" />
              {driveLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
