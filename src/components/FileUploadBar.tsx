import { useRef, useState } from 'react';
import { AlertCircle, ChevronDown, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { LoadedWorkbook } from '../types/data';
import { formatInteger } from '../utils/numberFormat';
import { useAppSettings } from '../utils/i18n';

interface FileUploadBarProps {
  workbook: LoadedWorkbook | null;
  activeSheetName: string;
  rowCount: number;
  columnCount: number;
  duplicateHeaderCount: number;
  isLoading: boolean;
  error: string | null;
  onFileSelect: (file: File) => void;
  onSheetChange: (sheetName: string) => void;
  onLoadSample: () => void;
}

const ACCEPTED_EXTENSIONS = '.xlsx,.xls,.csv';

export function FileUploadBar({
  workbook,
  activeSheetName,
  rowCount,
  columnCount,
  duplicateHeaderCount,
  isLoading,
  error,
  onFileSelect,
  onSheetChange,
  onLoadSample,
}: FileUploadBarProps) {
  const { t } = useAppSettings();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelect(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelect(file);
    }
    // Reset input value so selecting the same file again re-triggers onChange
    e.target.value = '';
  };

  const openFilePicker = () => {
    inputRef.current?.click();
  };

  return (
    <section
      aria-label={t.uploadAria}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-lg border transition-colors ${
        isDragging
          ? 'border-[#0076E0] bg-[#ebf5fe]/70'
          : 'border-slate-200 bg-white'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_EXTENSIONS}
        onChange={handleInputChange}
        className="sr-only"
        aria-label={t.chooseFileAria}
      />

      {!workbook ? (
        /* Spacious empty-state upload dropzone */
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center sm:px-10">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#663366]" aria-hidden="true" />
            ) : (
              <Upload className="h-5 w-5 text-[#663366]" aria-hidden="true" />
            )}
          </div>

          <h2 className="text-base font-semibold text-slate-900">
            {isLoading
              ? t.readingFile
              : isDragging
                ? t.dropToImport
                : t.dragDropPrompt}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t.supportedFormats}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openFilePicker}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-md bg-[#663366] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#532953] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663366]/40 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t.chooseFile}
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {t.loadSampleData}
            </button>
          </div>
        </div>
      ) : (
        /* Compact loaded-file strip with optional multi-sheet selector */
        <div className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3 min-w-0 sm:items-center">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#663366]" aria-hidden="true" />
              ) : (
                <FileSpreadsheet className="h-4 w-4 text-[#663366]" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="truncate text-sm font-semibold text-slate-900 max-w-[320px] sm:max-w-[440px]">
                  {workbook.fileName}
                </span>
                <span className="text-xs text-slate-500 whitespace-nowrap font-mono tabular-nums">
                  {formatInteger(rowCount)} {t.rows}
                </span>
                <span className="text-xs text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-slate-500 whitespace-nowrap font-mono tabular-nums">
                  {columnCount} {t.columns}
                </span>
                {duplicateHeaderCount > 0 && (
                  <>
                    <span className="text-xs text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      {t.duplicatesDistinguished}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {workbook.sheetNames.length > 1 && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <span className="font-medium whitespace-nowrap">{t.sheet}</span>
                <div className="relative">
                  <select
                    value={activeSheetName}
                    onChange={(e) => onSheetChange(e.target.value)}
                    aria-label={t.chooseSheetAria}
                    className="appearance-none rounded-md border border-slate-300 bg-white pl-3 pr-8 py-1.5 text-sm font-medium text-slate-900 transition-colors hover:border-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {workbook.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                </div>
              </label>
            )}

            <button
              type="button"
              onClick={openFilePicker}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {t.otherFile}
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              disabled={isLoading}
              className="inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {t.loadSampleData}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 border-t border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:px-5 rounded-b-lg"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}
