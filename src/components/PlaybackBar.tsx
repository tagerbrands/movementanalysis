import { Pause, Play, RotateCcw } from 'lucide-react';
import { IntervalRange } from '../types/data';
import { computeRangeStep, formatTooltipNumber } from '../utils/numberFormat';
import { useAppSettings } from '../utils/i18n';

interface PlaybackBarProps {
  bounds: IntervalRange;
  currentX: number;
  isPlaying: boolean;
  speed: number;
  trailSeconds: number;
  xLabel: string;
  onTogglePlay: () => void;
  onReset: () => void;
  onScrub: (x: number) => void;
  onSpeedChange: (speed: number) => void;
  onTrailChange: (trailFrac: number) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4];

export function PlaybackBar({
  bounds,
  currentX,
  isPlaying,
  speed,
  trailSeconds,
  xLabel,
  onTogglePlay,
  onReset,
  onScrub,
  onSpeedChange,
  onTrailChange,
}: PlaybackBarProps) {
  const { t } = useAppSettings();
  const span = Math.max(bounds.max - bounds.min, 1e-9);
  const step = computeRangeStep(bounds.min, bounds.max);
  const isDisabled = bounds.max <= bounds.min;

  return (
    <div className="border-t border-slate-100 pt-4 mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
      {/* Transport controls */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={isDisabled}
          aria-label={isPlaying ? t.pausePlayback : t.startPlayback}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#008387] text-white transition-colors hover:bg-[#006d70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008387]/35 disabled:opacity-40"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 ml-0.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onReset}
          disabled={isDisabled}
          aria-label={t.resetPlayback}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/30 disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div className="ml-1 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap min-w-[100px]">
          <span>{formatTooltipNumber(currentX)}</span>
          <span className="text-slate-400"> / {formatTooltipNumber(bounds.max)}</span>
        </div>
      </div>

      {/* Scrub slider */}
      <div className="flex-1 min-w-[160px] flex items-center">
        <input
          type="range"
          min={bounds.min}
          max={bounds.max}
          step={step}
          value={Math.max(bounds.min, Math.min(bounds.max, currentX))}
          disabled={isDisabled}
          aria-label={t.playbackPosAria(xLabel)}
          onChange={(e) => onScrub(Number(e.target.value))}
          className="w-full h-1.5 cursor-pointer appearance-none rounded-full bg-slate-200 accent-[#008387] disabled:opacity-40"
        />
      </div>

      {/* Speed & subtle trail controls */}
      <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs text-slate-600">
        <label className="flex items-center gap-1.5">
          <span className="whitespace-nowrap">{t.speed}</span>
          <select
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            aria-label={t.playbackSpeedAria}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            {SPEED_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}×
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="whitespace-nowrap">{t.trail}</span>
          <select
            value={Math.round((trailSeconds / span) * 100) || 6}
            onChange={(e) => onTrailChange(Number(e.target.value) / 100)}
            aria-label={t.trailLengthAria}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            <option value={2}>{t.trailShort}</option>
            <option value={6}>{t.trailSubtle}</option>
            <option value={12}>{t.trailLong}</option>
            <option value={20}>{t.trailExtra}</option>
          </select>
        </label>
      </div>
    </div>
  );
}
