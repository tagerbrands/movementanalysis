import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Plus, Sigma, Trash2, X } from 'lucide-react';
import {
  ColumnMeta,
  PeakAnalysisResult,
  PeakDirection,
  PeakDistanceUnit,
  PeakSettings,
  VectorSignalDef,
} from '../types/data';
import { computeRangeStep, formatTooltipNumber, parseNumericValue } from '../utils/numberFormat';
import { findSmartXYZDefaults } from '../utils/smartDefaults';
import { useAppSettings } from '../utils/i18n';

interface ChartSidebarProps {
  settings: PeakSettings;
  analysis: PeakAnalysisResult;
  yBounds: { min: number; max: number };
  activePlotLabel: string;
  onSettingsChange: (next: PeakSettings) => void;
  onThresholdAdjust: (height: number | null) => void;
  /** Resultant vector creation */
  sourceColumns: ColumnMeta[];
  vectors: VectorSignalDef[];
  activeYColId: string;
  onAddVector: (def: VectorSignalDef) => void;
  onRemoveVector: (id: string) => void;
  onSelectVector: (id: string) => void;
}

export function ChartSidebar({
  settings,
  analysis,
  yBounds,
  activePlotLabel,
  onSettingsChange,
  onThresholdAdjust,
  sourceColumns,
  vectors,
  activeYColId,
  onAddVector,
  onRemoveVector,
  onSelectVector,
}: ChartSidebarProps) {
  const { t } = useAppSettings();
  const [heightDraft, setHeightDraft] = useState(
    settings.minHeight !== null ? String(settings.minHeight) : ''
  );
  const [distDraft, setDistDraft] = useState(String(settings.minDistance));
  const [promDraft, setPromDraft] = useState(
    settings.minProminence !== null ? String(settings.minProminence) : ''
  );
  const [focusedHeight, setFocusedHeight] = useState(false);

  // Resultante creator state (smart X/Y/Z defaults)
  const [isResultantOpen, setIsResultantOpen] = useState(false);
  const numericCols = useMemo(
    () => sourceColumns.filter((c) => c.isNumeric && !c.isVirtual),
    [sourceColumns]
  );
  const smartIds = useMemo(() => findSmartXYZDefaults(sourceColumns), [sourceColumns]);
  const [vecDim, setVecDim] = useState<2 | 3>(smartIds.length >= 3 ? 3 : 2);
  const [vecA, setVecA] = useState(smartIds[0] ?? '');
  const [vecB, setVecB] = useState(smartIds[1] ?? smartIds[0] ?? '');
  const [vecC, setVecC] = useState(smartIds[2] ?? smartIds[1] ?? smartIds[0] ?? '');
  const [vecName, setVecName] = useState('');

  // Refresh smart X/Y/Z defaults whenever the sheet columns change
  useEffect(() => {
    setVecDim(smartIds.length >= 3 ? 3 : 2);
    setVecA(smartIds[0] ?? '');
    setVecB(smartIds[1] ?? smartIds[0] ?? '');
    setVecC(smartIds[2] ?? smartIds[1] ?? smartIds[0] ?? '');
  }, [smartIds]);

  useEffect(() => {
    if (!focusedHeight) {
      setHeightDraft(settings.minHeight !== null ? String(settings.minHeight) : '');
    }
  }, [settings.minHeight, focusedHeight]);

  useEffect(() => {
    setDistDraft(String(settings.minDistance));
  }, [settings.minDistance]);

  useEffect(() => {
    setPromDraft(settings.minProminence !== null ? String(settings.minProminence) : '');
  }, [settings.minProminence]);

  const sliderBounds = useMemo(() => {
    const rawMin = Number.isFinite(yBounds.min) ? yBounds.min : 0;
    const rawMax = Number.isFinite(yBounds.max) ? yBounds.max : 1;
    if (settings.direction === 'both') {
      const absMax = Math.max(Math.abs(rawMin), Math.abs(rawMax), 1);
      return { min: 0, max: absMax };
    }
    return rawMax > rawMin ? { min: rawMin, max: rawMax } : { min: rawMin - 1, max: rawMax + 1 };
  }, [yBounds.min, yBounds.max, settings.direction]);

  const sliderStep = useMemo(
    () => computeRangeStep(sliderBounds.min, sliderBounds.max),
    [sliderBounds.min, sliderBounds.max]
  );

  const sliderValue = useMemo(() => {
    if (settings.minHeight !== null && Number.isFinite(settings.minHeight)) {
      return Math.max(sliderBounds.min, Math.min(sliderBounds.max, settings.minHeight));
    }
    return (sliderBounds.min + sliderBounds.max) / 2;
  }, [settings.minHeight, sliderBounds.min, sliderBounds.max]);

  const applyHeight = (nextHeight: number | null) => {
    onSettingsChange({ ...settings, minHeight: nextHeight });
    onThresholdAdjust(nextHeight);
  };

  const commitHeightDraft = (raw: string) => {
    if (raw.trim() === '') {
      applyHeight(null);
      return;
    }
    const parsed = parseNumericValue(raw);
    if (parsed !== null) {
      applyHeight(parsed);
    } else {
      setHeightDraft(settings.minHeight !== null ? String(settings.minHeight) : '');
    }
  };

  const handleSliderHeight = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const rounded = Number(parsed.toPrecision(4));
    setHeightDraft(String(rounded));
    applyHeight(rounded);
  };

  const commitDistance = (raw: string) => {
    const parsed = parseNumericValue(raw);
    if (parsed !== null && parsed >= 0) {
      onSettingsChange({ ...settings, minDistance: parsed });
    } else {
      setDistDraft(String(settings.minDistance));
    }
  };

  const commitProminence = (raw: string) => {
    if (raw.trim() === '') {
      onSettingsChange({ ...settings, minProminence: null });
      return;
    }
    const parsed = parseNumericValue(raw);
    if (parsed !== null && parsed >= 0) {
      onSettingsChange({ ...settings, minProminence: parsed });
    } else {
      setPromDraft(settings.minProminence !== null ? String(settings.minProminence) : '');
    }
  };

  const selectedVecIds = vecDim === 3 ? [vecA, vecB, vecC] : [vecA, vecB];
  const vecIsValid =
    numericCols.length >= 2 &&
    selectedVecIds.every(Boolean) &&
    new Set(selectedVecIds).size === vecDim;

  const autoVecName = useMemo(() => {
    const parts = selectedVecIds
      .map((id) => numericCols.find((c) => c.id === id)?.header ?? '')
      .filter(Boolean)
      .map((h) => h.replace(/\s*[\[(][^\])]*[\])]\s*$/, '').trim());
    return parts.length > 0 ? `‖${parts.join(', ')}‖` : t.resultantDefault;
  }, [selectedVecIds, numericCols, t.resultantDefault]);

  const handleCreateVector = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vecIsValid) return;
    onAddVector({
      id: `vec_${Date.now()}`,
      name: vecName.trim() || autoVecName,
      sourceColIds: selectedVecIds,
    });
    setVecName('');
    setIsResultantOpen(false);
  };

  return (
    <aside
      aria-label={t.sidebarAria}
      className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5"
    >
      {/* Top action: Creëer resultante */}
      <div className="flex flex-col gap-2.5 pb-4 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setIsResultantOpen((prev) => !prev)}
          disabled={numericCols.length < 2}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-md border px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-45 whitespace-nowrap ${
            isResultantOpen
              ? 'border-[#0076E0] bg-[#ebf5fe] text-[#0076E0]'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Sigma className="h-4 w-4" aria-hidden="true" />
          {t.createResultant}
        </button>

        {isResultantOpen && (
          <form
            onSubmit={handleCreateVector}
            className="flex flex-col gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 p-3"
          >
            <div className="flex items-center justify-between">
              <div className="inline-flex rounded bg-white border border-slate-200 p-0.5">
                <button
                  type="button"
                  onClick={() => setVecDim(2)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    vecDim === 2 ? 'bg-[#663366] text-white' : 'text-slate-600'
                  }`}
                >
                  {t.axes2}
                </button>
                <button
                  type="button"
                  disabled={numericCols.length < 3}
                  onClick={() => setVecDim(3)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium disabled:opacity-40 ${
                    vecDim === 3 ? 'bg-[#663366] text-white' : 'text-slate-600'
                  }`}
                >
                  {t.axes3}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsResultantOpen(false)}
                aria-label={t.closeResultant}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {[
              { label: 'X', value: vecA, setter: setVecA },
              { label: 'Y', value: vecB, setter: setVecB },
              ...(vecDim === 3 ? [{ label: 'Z', value: vecC, setter: setVecC }] : []),
            ].map((axis) => (
              <label key={axis.label} className="flex items-center gap-2 text-xs">
                <span className="w-3 font-mono font-semibold text-slate-500">{axis.label}</span>
                <div className="relative min-w-0 flex-1">
                  <select
                    value={axis.value}
                    onChange={(e) => axis.setter(e.target.value)}
                    aria-label={t.resultantAxisAria(axis.label)}
                    className="w-full appearance-none truncate rounded border border-slate-300 bg-white pl-2 pr-6 py-1 text-xs text-slate-900 focus:border-[#0076E0] focus:outline-none"
                  >
                    {numericCols.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.displayLabel}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
              </label>
            ))}

            <input
              type="text"
              value={vecName}
              onChange={(e) => setVecName(e.target.value)}
              placeholder={autoVecName}
              aria-label={t.resultantNameAria}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0076E0] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!vecIsValid}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#663366] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#532953] disabled:bg-slate-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t.calculate} {vecDim === 3 ? '√(x²+y²+z²)' : '√(x²+y²)'}
            </button>
          </form>
        )}

        {vectors.length > 0 && (
          <div className="flex flex-col gap-1">
            {vectors.map((vec) => (
              <div
                key={vec.id}
                className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50"
              >
                <button
                  type="button"
                  onClick={() => onSelectVector(vec.id)}
                  className={`truncate font-medium ${
                    activeYColId === vec.id ? 'text-[#0076E0]' : 'text-slate-700 hover:text-[#0076E0]'
                  }`}
                >
                  {vec.name}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveVector(vec.id)}
                  aria-label={t.removeVectorAria(vec.name)}
                  className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Piekdetectie section directly underneath */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#663366]">{t.peakDetection}</h3>
          <p className="text-[11px] text-slate-400 truncate">{activePlotLabel}</p>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0">
          <span className="text-xs font-medium text-slate-600">
            {settings.enabled ? t.on : t.off}
          </span>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => onSettingsChange({ ...settings, enabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 accent-[#663366] focus:ring-[#0076E0]/30"
          />
        </label>
      </div>

      {/* Piekrichting */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-slate-600">{t.peakDirection}</span>
        <div className="grid grid-cols-3 rounded-md bg-slate-100 p-0.5">
          {(
            [
              { value: 'positive', label: t.dirPositive },
              { value: 'negative', label: t.dirNegative },
              { value: 'both', label: t.dirBoth },
            ] as { value: PeakDirection; label: string }[]
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={!settings.enabled}
              onClick={() => onSettingsChange({ ...settings, direction: opt.value })}
              className={`rounded px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-45 whitespace-nowrap ${
                settings.direction === opt.value
                  ? 'bg-[#663366] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Minimale piekhoogte */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="min-peak-height" className="text-xs font-medium text-slate-600">
            {t.minPeakHeight}
          </label>
          {settings.minHeight !== null && settings.enabled && (
            <button
              type="button"
              onClick={() => {
                setHeightDraft('');
                applyHeight(null);
              }}
              className="text-[11px] font-medium text-[#0076E0] hover:underline"
            >
              {t.clear}
            </button>
          )}
        </div>

        <input
          id="min-peak-height"
          type="text"
          inputMode="decimal"
          disabled={!settings.enabled}
          value={heightDraft}
          placeholder={t.noThreshold}
          onFocus={() => setFocusedHeight(true)}
          onChange={(e) => {
            const raw = e.target.value;
            setHeightDraft(raw);
            if (raw.trim() === '') {
              applyHeight(null);
              return;
            }
            const parsed = parseNumericValue(raw);
            if (parsed !== null) {
              applyHeight(parsed);
            }
          }}
          onBlur={(e) => {
            setFocusedHeight(false);
            commitHeightDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitHeightDraft(e.currentTarget.value);
              e.currentTarget.blur();
            }
          }}
          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 focus:border-[#0076E0] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20 disabled:bg-slate-50 disabled:text-slate-400"
        />

        <div className="flex flex-col gap-1">
          <input
            type="range"
            min={sliderBounds.min}
            max={sliderBounds.max}
            step={sliderStep}
            value={sliderValue}
            disabled={!settings.enabled}
            aria-label={t.minHeightSliderAria}
            onChange={(e) => handleSliderHeight(e.target.value)}
            className="w-full h-1.5 cursor-pointer appearance-none rounded-full bg-slate-200 accent-[#E5007D] disabled:opacity-40"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
            <span>{formatTooltipNumber(sliderBounds.min)}</span>
            <span>{formatTooltipNumber(sliderBounds.max)}</span>
          </div>
        </div>
      </div>

      {/* Minimale afstand */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="min-peak-dist" className="text-xs font-medium text-slate-600">
          {t.minDistance}
        </label>
        <div className="flex gap-1.5">
          <input
            id="min-peak-dist"
            type="text"
            inputMode="decimal"
            disabled={!settings.enabled}
            value={distDraft}
            onChange={(e) => setDistDraft(e.target.value)}
            onBlur={(e) => commitDistance(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDistance(e.currentTarget.value);
                e.currentTarget.blur();
              }
            }}
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#0076E0] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20 disabled:bg-slate-50 disabled:text-slate-400"
          />
          <select
            value={settings.minDistanceUnit}
            disabled={!settings.enabled}
            onChange={(e) =>
              onSettingsChange({
                ...settings,
                minDistanceUnit: e.target.value as PeakDistanceUnit,
              })
            }
            aria-label={t.minDistanceUnitAria}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 focus:border-[#0076E0] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="seconds">s</option>
            <option value="samples">{t.samplesUnit}</option>
          </select>
        </div>
      </div>

      {/* Prominentie */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="min-peak-prom" className="text-xs font-medium text-slate-600">
          {t.prominenceOptional}
        </label>
        <input
          id="min-peak-prom"
          type="text"
          inputMode="decimal"
          disabled={!settings.enabled}
          value={promDraft}
          placeholder={t.optional}
          onChange={(e) => setPromDraft(e.target.value)}
          onBlur={(e) => commitProminence(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitProminence(e.currentTarget.value);
              e.currentTarget.blur();
            }
          }}
          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 focus:border-[#0076E0] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20 disabled:bg-slate-50 disabled:text-slate-400"
        />
      </div>

      {/* Compact live summary */}
      <div className="flex items-center justify-between text-xs border-t border-slate-100 pt-3 font-mono tabular-nums">
        <span className="text-slate-600 font-sans">
          <span className="font-mono font-semibold text-[#663366]">
            {settings.enabled ? analysis.peaks.length : 0}
          </span>{' '}
          {t.peaksWord}
        </span>
        <span className="font-semibold text-[#008387]">
          {settings.enabled && analysis.frequencyHz !== null
            ? `${formatTooltipNumber(analysis.frequencyHz)} Hz`
            : '—'}
        </span>
      </div>
    </aside>
  );
}
