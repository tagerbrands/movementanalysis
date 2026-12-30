import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { IntervalRange } from '../types/data';
import { computeRangeStep, formatInputNumber, parseNumericValue } from '../utils/numberFormat';
import { useAppSettings } from '../utils/i18n';

interface IntervalSelectorProps {
  bounds: IntervalRange;
  value: IntervalRange;
  xLabel: string;
  onChange: (next: IntervalRange) => void;
  onReset: () => void;
  isZoomed: boolean;
}

export function IntervalSelector({
  bounds,
  value,
  xLabel,
  onChange,
  onReset,
  isZoomed,
}: IntervalSelectorProps) {
  const { t } = useAppSettings();
  const [minDraft, setMinDraft] = useState(() => formatInputNumber(value.min));
  const [maxDraft, setMaxDraft] = useState(() => formatInputNumber(value.max));
  const [focusedField, setFocusedField] = useState<'min' | 'max' | null>(null);

  // Sync text drafts whenever slider or axis changes (unless user is actively typing in that box)
  useEffect(() => {
    if (focusedField !== 'min') {
      setMinDraft(formatInputNumber(value.min));
    }
  }, [value.min, focusedField]);

  useEffect(() => {
    if (focusedField !== 'max') {
      setMaxDraft(formatInputNumber(value.max));
    }
  }, [value.max, focusedField]);

  const span = Math.max(bounds.max - bounds.min, 1e-9);
  const step = useMemo(() => computeRangeStep(bounds.min, bounds.max), [bounds.min, bounds.max]);
  const minGap = Math.max(step, span * 0.001);

  const leftPct = Math.max(0, Math.min(100, ((value.min - bounds.min) / span) * 100));
  const rightPct = Math.max(0, Math.min(100, ((value.max - bounds.min) / span) * 100));

  const isDisabled = bounds.max <= bounds.min;

  const commitMin = (raw: string) => {
    const parsed = parseNumericValue(raw);
    if (parsed === null) {
      setMinDraft(formatInputNumber(value.min));
      return;
    }
    const clamped = Math.max(bounds.min, Math.min(parsed, value.max - minGap));
    onChange({ min: clamped, max: value.max });
    setMinDraft(formatInputNumber(clamped));
  };

  const commitMax = (raw: string) => {
    const parsed = parseNumericValue(raw);
    if (parsed === null) {
      setMaxDraft(formatInputNumber(value.max));
      return;
    }
    const clamped = Math.min(bounds.max, Math.max(parsed, value.min + minGap));
    onChange({ min: value.min, max: clamped });
    setMaxDraft(formatInputNumber(clamped));
  };

  const handleSliderMin = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(parsed, value.max - minGap);
    onChange({ min: Math.max(bounds.min, clamped), max: value.max });
  };

  const handleSliderMax = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(parsed, value.min + minGap);
    onChange({ min: value.min, max: Math.min(bounds.max, clamped) });
  };

  return (
    <div className="border-t border-slate-200 pt-5 mt-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-6">
        {/* Numeric inputs: Van X and Tot X */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span className="font-medium whitespace-nowrap">{t.fromX}</span>
            <input
              type="text"
              inputMode="decimal"
              value={minDraft}
              disabled={isDisabled}
              aria-label={`${t.fromX} (${xLabel})`}
              onFocus={() => setFocusedField('min')}
              onChange={(e) => setMinDraft(e.target.value)}
              onBlur={(e) => {
                setFocusedField(null);
                commitMin(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitMin(e.currentTarget.value);
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setMinDraft(formatInputNumber(value.min));
                  e.currentTarget.blur();
                }
              }}
              className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 transition-colors focus:border-[#0076E0] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20 disabled:bg-slate-50 disabled:text-slate-400"
            />
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span className="font-medium whitespace-nowrap">{t.toX}</span>
            <input
              type="text"
              inputMode="decimal"
              value={maxDraft}
              disabled={isDisabled}
              aria-label={`${t.toX} (${xLabel})`}
              onFocus={() => setFocusedField('max')}
              onChange={(e) => setMaxDraft(e.target.value)}
              onBlur={(e) => {
                setFocusedField(null);
                commitMax(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitMax(e.currentTarget.value);
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setMaxDraft(formatInputNumber(value.max));
                  e.currentTarget.blur();
                }
              }}
              className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 transition-colors focus:border-[#0076E0] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20 disabled:bg-slate-50 disabled:text-slate-400"
            />
          </label>
        </div>

        {/* Dual-thumb range slider */}
        <div className="flex-1 min-w-[200px] py-1">
          <div className="relative h-6 flex items-center">
            {/* Base track */}
            <div className="w-full h-1.5 rounded-full bg-slate-200" />
            {/* Active interval track */}
            <div
              className="absolute h-1.5 rounded-full bg-[#0076E0] pointer-events-none"
              style={{
                left: `${leftPct}%`,
                width: `${Math.max(0, rightPct - leftPct)}%`,
              }}
            />
            {/* Min thumb */}
            <input
              type="range"
              min={bounds.min}
              max={bounds.max}
              step={step}
              value={value.min}
              disabled={isDisabled}
              aria-label={t.intervalStartAria}
              onChange={(e) => handleSliderMin(e.target.value)}
              className={`dual-range-input absolute inset-0 w-full h-full ${
                leftPct > 90 ? 'z-30' : 'z-20'
              }`}
            />
            {/* Max thumb */}
            <input
              type="range"
              min={bounds.min}
              max={bounds.max}
              step={step}
              value={value.max}
              disabled={isDisabled}
              aria-label={t.intervalEndAria}
              onChange={(e) => handleSliderMax(e.target.value)}
              className="dual-range-input absolute inset-0 w-full h-full z-20"
            />
          </div>
          <div className="flex justify-between text-xs font-mono tabular-nums text-slate-400 mt-1">
            <span>{formatInputNumber(bounds.min)}</span>
            <span className="font-sans text-slate-500">
              {xLabel}
            </span>
            <span>{formatInputNumber(bounds.max)}</span>
          </div>
        </div>

        {/* Reset zoom button */}
        <div className="shrink-0 flex justify-end">
          <button
            type="button"
            onClick={onReset}
            disabled={!isZoomed}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.resetZoom}
          </button>
        </div>
      </div>
    </div>
  );
}
