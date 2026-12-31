import { lazy, Suspense, useEffect, useRef } from 'react';
import {
  Chart,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Download, Layers, LineChart, Loader2 } from 'lucide-react';
import { CycleAnalysisResult, CycleDisplayMode } from '../types/data';
import { CanvasJpegAsset } from '../utils/exportChart';
import { formatAxisTick, formatTooltipNumber } from '../utils/numberFormat';
import { useAppSettings } from '../utils/i18n';

const LazyWaterfall3D = lazy(() => import('./Waterfall3D'));

Chart.register(LineController, LineElement, PointElement, LinearScale, Tooltip, Filler);

interface CyclePlotProps {
  result: CycleAnalysisResult;
  yLabel: string;
  displayMode: CycleDisplayMode;
  onDisplayModeChange: (mode: CycleDisplayMode) => void;
  filterOutliers: boolean;
  onFilterOutliersChange: (enabled: boolean) => void;
  outlierTolerancePct: number;
  onOutlierToleranceChange: (pct: number) => void;
  onExportJpg: () => void;
  inverted?: boolean;
  viewMode: '2d' | '3d';
  onViewModeChange: (mode: '2d' | '3d') => void;
  playbackX: number;
  intervalMin: number;
  intervalMax: number;
  onWaterfallSnapshotReady?: (capture: (() => CanvasJpegAsset | null) | null) => void;
  onWaterfallSnapshotCaptured?: (asset: CanvasJpegAsset) => void;
}

const PCT_X = Array.from({ length: 101 }, (_, i) => i);

export function CyclePlot({
  result,
  yLabel,
  displayMode,
  onDisplayModeChange,
  filterOutliers,
  onFilterOutliersChange,
  outlierTolerancePct,
  onOutlierToleranceChange,
  onExportJpg,
  inverted = false,
  viewMode,
  onViewModeChange,
  playbackX,
  intervalMin,
  intervalMax,
  onWaterfallSnapshotReady,
  onWaterfallSnapshotCaptured,
}: CyclePlotProps) {
  const { t, isDark } = useAppSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'line'> | null>(null);

  useEffect(() => {
    if (viewMode !== '2d') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const keptCycles = result.cycles.filter((c) => !c.isOutlier);
    const datasets: Array<Record<string, unknown>> = [];

    const showAll = displayMode === 'all' || displayMode === 'both';
    const showSummary = displayMode === 'summary' || displayMode === 'both';

    if (showAll) {
      for (let i = 0; i < keptCycles.length; i++) {
        const cycle = keptCycles[i];
        datasets.push({
          label: `Cyclus ${cycle.cycleIndex}`,
          data: cycle.values.map((y, idx) => (y === null ? null : { x: PCT_X[idx], y })),
          borderColor: isDark ? 'rgba(94, 176, 255, 0.32)' : 'rgba(0, 118, 224, 0.28)',
          borderWidth: 1.25,
          pointRadius: 0,
          pointHoverRadius: 0,
          tension: 0,
          spanGaps: true,
          order: 3,
        });
      }
    }

    if (showSummary && keptCycles.length > 0) {
      datasets.push({
        label: '−1 SD',
        data: result.lowerCurve.map((y, idx) => (y === null ? null : { x: PCT_X[idx], y })),
        borderColor: isDark ? 'rgba(212, 148, 212, 0.35)' : 'rgba(102, 51, 102, 0.24)',
        borderWidth: 1,
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false,
        spanGaps: true,
        order: 2,
      });

      datasets.push({
        label: '+1 SD',
        data: result.upperCurve.map((y, idx) => (y === null ? null : { x: PCT_X[idx], y })),
        borderColor: isDark ? 'rgba(212, 148, 212, 0.35)' : 'rgba(102, 51, 102, 0.24)',
        borderWidth: 1,
        borderDash: [4, 4],
        backgroundColor: isDark ? 'rgba(212, 148, 212, 0.16)' : 'rgba(102, 51, 102, 0.14)',
        pointRadius: 0,
        fill: '-1',
        spanGaps: true,
        order: 2,
      });

      datasets.push({
        label: t.cycleMean,
        data: result.meanCurve.map((y, idx) => (y === null ? null : { x: PCT_X[idx], y })),
        borderColor: isDark ? '#e0a8e0' : '#663366',
        borderWidth: 2.5,
        pointRadius: 0,
        pointHoverRadius: 4,
        spanGaps: true,
        order: 1,
      });
    }

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const chart = new Chart(canvas, {
      type: 'line',
      data: {
        datasets: datasets as never,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        parsing: false,
        interaction: {
          mode: 'nearest',
          axis: 'x',
          intersect: false,
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            backgroundColor: '#1f1623',
            titleColor: '#cbd5e1',
            bodyColor: '#f8fafc',
            borderColor: '#663366',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            filter: (item) =>
              item.dataset.label === t.cycleMean ||
              item.dataset.label === '+1 SD' ||
              item.dataset.label === '−1 SD' ||
              keptCycles.length <= 5,
            callbacks: {
              title: (items) =>
                items.length ? t.cyclePhaseTitle(Math.round(items[0].parsed.x ?? 0)) : '',
              label: (item) =>
                `${item.dataset.label}: ${formatTooltipNumber(item.parsed.y ?? 0)}`,
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: 100,
            title: {
              display: true,
              text: t.cycleXTitle,
              color: isDark ? '#cbd5e1' : '#334155',
              font: {
                family: '"Plus Jakarta Sans", system-ui, sans-serif',
                size: 12,
                weight: 600,
              },
              padding: { top: 8 },
            },
            ticks: {
              stepSize: 10,
              color: isDark ? '#94a3b8' : '#64748b',
              font: {
                family: '"JetBrains Mono", ui-monospace, monospace',
                size: 11,
              },
              callback: (v) => `${v}%`,
            },
            grid: { color: isDark ? '#232836' : '#f1f5f9' },
            border: { color: isDark ? '#3d4559' : '#cbd5e1' },
          },
          y: {
            type: 'linear',
            title: {
              display: true,
              text: inverted ? `${yLabel} (×−1)` : yLabel,
              color: isDark ? '#cbd5e1' : '#334155',
              font: {
                family: '"Plus Jakarta Sans", system-ui, sans-serif',
                size: 12,
                weight: 600,
              },
              padding: { bottom: 8 },
            },
            ticks: {
              color: isDark ? '#94a3b8' : '#64748b',
              maxTicksLimit: 7,
              font: {
                family: '"JetBrains Mono", ui-monospace, monospace',
                size: 11,
              },
              callback: (v) => formatAxisTick(Number(v)),
            },
            grid: { color: isDark ? '#2a3040' : '#e2e8f0' },
            border: { color: isDark ? '#3d4559' : '#cbd5e1' },
          },
        },
      },
    });

    chartRef.current = chart;
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
  }, [result, yLabel, displayMode, inverted, isDark, t, viewMode]);

  return (
    <div className="flex flex-col gap-4">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
            {/* 2D Overlay | 3D Waterval view toggle */}
            <div className="inline-flex rounded-md border border-[#663366]/25 bg-[#f5edf5]/60 p-0.5 self-start">
              <button
                type="button"
                onClick={() => onViewModeChange('2d')}
                aria-pressed={viewMode === '2d'}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === '2d'
                    ? 'bg-[#663366] text-white shadow-sm'
                    : 'text-[#663366] hover:bg-[#f5edf5]'
                }`}
              >
                <LineChart className="h-3.5 w-3.5" aria-hidden="true" />
                {t.view2DOverlay}
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('3d')}
                aria-pressed={viewMode === '3d'}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === '3d'
                    ? 'bg-[#663366] text-white shadow-sm'
                    : 'text-[#663366] hover:bg-[#f5edf5]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {t.mode3DWaterfall}
              </button>
            </div>

            {viewMode === '2d' && (
              <div className="inline-flex rounded-md bg-slate-100 p-0.5 self-start">
                {(
                  [
                    { id: 'all', label: t.modeAll },
                    { id: 'summary', label: t.modeSummary },
                    { id: 'both', label: t.modeBoth },
                  ] as { id: CycleDisplayMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onDisplayModeChange(mode.id)}
                    className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      displayMode === mode.id
                        ? 'bg-[#663366] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {viewMode === '2d' && (
            <button
              type="button"
              onClick={onExportJpg}
              disabled={result.keptCount === 0}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-[#E5007D] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#c4006b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5007D]/40 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.jpgExport}
            </button>
          )}
      </div>

      {/* Chart / Lazy 3D Waterfall / Empty state */}
      {viewMode === '3d' ? (
        <Suspense
          fallback={
            <div className="flex h-[400px] sm:h-[440px] items-center justify-center gap-2 rounded-md border border-slate-200 bg-slate-50/50 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#663366]" aria-hidden="true" />
              {t.loading3D}
            </div>
          }
        >
          <LazyWaterfall3D
            result={result}
            yLabel={yLabel}
            inverted={inverted}
            playbackX={playbackX}
            intervalMin={intervalMin}
            intervalMax={intervalMax}
            onBackToTrajectory={() => onViewModeChange('2d')}
            backLabel={t.backTo2D}
            onSnapshotReady={onWaterfallSnapshotReady}
            onSnapshotCaptured={onWaterfallSnapshotCaptured}
          />
        </Suspense>
      ) : result.keptCount === 0 ? (
        <div className="flex h-[280px] items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/50 px-6 text-center text-sm text-slate-500">
          {t.cyclesEmpty}
        </div>
      ) : (
        <div className="relative h-[320px] sm:h-[360px] w-full">
          <canvas ref={canvasRef} aria-label={t.cyclesAria(yLabel)} />
        </div>
      )}

      {/* Outlier filter underneath the chart */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filterOutliers}
              onChange={(e) => onFilterOutliersChange(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#0076E0] focus:ring-[#0076E0]/30"
            />
            <span className="font-medium text-slate-700">{t.excludeOutliers}</span>
          </label>

          <select
            value={outlierTolerancePct}
            disabled={!filterOutliers}
            onChange={(e) => onOutlierToleranceChange(Number(e.target.value))}
            aria-label={t.outlierToleranceAria}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800 focus:border-[#0076E0] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value={15}>{t.toleranceMedian(15)}</option>
            <option value={25}>{t.toleranceMedian(25)}</option>
            <option value={35}>{t.toleranceMedian(35)}</option>
            <option value={50}>{t.toleranceMedian(50)}</option>
          </select>

          <span className="font-mono tabular-nums text-slate-500">
            {t.keptCount(result.keptCount)}
            {result.outlierCount > 0 ? ` · ${t.excludedCount(result.outlierCount)}` : ''}
          </span>
        </div>

        {result.keptCount > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
            <span>
              <span className="font-sans text-slate-400">{t.cycleMedianDur}</span>
              {result.medianDuration !== null ? formatTooltipNumber(result.medianDuration) : '—'}
            </span>
            <span>
              <span className="font-sans text-slate-400">{t.cycleMeanDurKept}</span>
              {result.durationStats.mean !== null
                ? formatTooltipNumber(result.durationStats.mean)
                : '—'}
            </span>
            <span>
              <span className="font-sans text-slate-400">{t.cycleSdDur}</span>
              {result.durationStats.sd !== null
                ? formatTooltipNumber(result.durationStats.sd)
                : '—'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
