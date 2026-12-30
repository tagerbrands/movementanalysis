import { useEffect, useRef } from 'react';
import {
  Chart,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  ScatterController,
  Tooltip,
} from 'chart.js';
import { LyapunovResult, PoincareResult } from '../types/data';
import { formatAxisTick, formatTooltipNumber } from '../utils/numberFormat';
import { useAppSettings } from '../utils/i18n';

Chart.register(ScatterController, LineController, LineElement, PointElement, LinearScale, Tooltip);

interface PoincarePlotProps {
  /** Interval-based Poincaré result (I_{n+1} vs I_n) */
  intervalResult: PoincareResult;
  /** Amplitude-based Poincaré result (A_{n+1} vs A_n) */
  amplitudeResult: PoincareResult;
  /** Rosenstein Short-term Largest Lyapunov Exponent result */
  lyapunovResult: LyapunovResult;
  xUnitLabel: string;
  yLabel: string;
  isIndexMode: boolean;
}

function buildEllipsePoints(
  meanX: number,
  meanY: number,
  sd1: number,
  sd2: number
): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const angle = Math.PI / 4;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const steps = 64;

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const localLong = sd2 * Math.cos(theta);
    const localShort = sd1 * Math.sin(theta);
    pts.push({
      x: meanX + localLong * cos - localShort * sin,
      y: meanY + localLong * sin + localShort * cos,
    });
  }
  return pts;
}

function formatMetricValue(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'n.v.t.';
  return formatTooltipNumber(val);
}

function SinglePoincareChart({
  title,
  result,
  xTitle,
  yTitle,
  tooltipTitle,
  emptyMessage,
}: {
  title: string;
  result: PoincareResult;
  xTitle: string;
  yTitle: string;
  tooltipTitle: string;
  emptyMessage: string;
}) {
  const { t, isDark } = useAppSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'scatter'> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || result.points.length === 0 || result.minVal === null || result.maxVal === null) {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
      return;
    }

    const span = Math.max(result.maxVal - result.minVal, 1e-6);
    const pad = span * 0.14;
    const boundMin = result.minVal - pad;
    const boundMax = result.maxVal + pad;

    const identityLine = [
      { x: boundMin, y: boundMin },
      { x: boundMax, y: boundMax },
    ];

    const datasets: Array<Record<string, unknown>> = [
      {
        type: 'line',
        label: 'Identiteitslijn (y = x)',
        data: identityLine,
        borderColor: '#94a3b8',
        borderWidth: 1.5,
        borderDash: [6, 5],
        pointRadius: 0,
        pointHoverRadius: 0,
        order: 3,
      },
      {
        type: 'scatter',
        label: tooltipTitle,
        data: result.points.map((p) => ({ x: p.x, y: p.y })),
        backgroundColor: 'rgba(0, 118, 224, 0.72)',
        borderColor: isDark ? '#5eb0ff' : '#663366',
        borderWidth: 1,
        pointRadius: 5,
        pointHoverRadius: 7,
        order: 1,
      },
    ];

    if (
      result.meanX !== null &&
      result.meanY !== null &&
      result.sd1 !== null &&
      result.sd2 !== null &&
      result.points.length >= 2
    ) {
      datasets.push({
        type: 'line',
        label: 'SD1/SD2-ellips',
        data: buildEllipsePoints(result.meanX, result.meanY, result.sd1, result.sd2),
        borderColor: isDark ? 'rgba(45, 212, 191, 0.85)' : 'rgba(0, 131, 135, 0.85)',
        backgroundColor: isDark ? 'rgba(45, 212, 191, 0.12)' : 'rgba(0, 131, 135, 0.09)',
        borderWidth: 1.5,
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: true,
        order: 2,
      });
    }

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const chart = new Chart(canvas, {
      type: 'scatter',
      data: { datasets: datasets as never },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        parsing: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1f1623',
            titleColor: '#cbd5e1',
            bodyColor: '#f8fafc',
            borderColor: '#663366',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            filter: (item) => item.dataset.type === 'scatter',
            callbacks: {
              title: () => tooltipTitle,
              label: (item) =>
                `(${formatTooltipNumber(item.parsed.x ?? 0)}, ${formatTooltipNumber(item.parsed.y ?? 0)})`,
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: boundMin,
            max: boundMax,
            title: {
              display: true,
              text: xTitle,
              color: isDark ? '#cbd5e1' : '#334155',
              font: {
                family: '"Plus Jakarta Sans", system-ui, sans-serif',
                size: 12,
                weight: 600,
              },
              padding: { top: 6 },
            },
            ticks: {
              color: isDark ? '#94a3b8' : '#64748b',
              maxTicksLimit: 6,
              font: {
                family: '"JetBrains Mono", ui-monospace, monospace',
                size: 11,
              },
              callback: (v) => formatAxisTick(Number(v)),
            },
            grid: { color: isDark ? '#232836' : '#f1f5f9' },
            border: { color: isDark ? '#3d4559' : '#cbd5e1' },
          },
          y: {
            type: 'linear',
            min: boundMin,
            max: boundMax,
            title: {
              display: true,
              text: yTitle,
              color: isDark ? '#cbd5e1' : '#334155',
              font: {
                family: '"Plus Jakarta Sans", system-ui, sans-serif',
                size: 12,
                weight: 600,
              },
              padding: { bottom: 6 },
            },
            ticks: {
              color: isDark ? '#94a3b8' : '#64748b',
              maxTicksLimit: 6,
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
  }, [result, xTitle, yTitle, tooltipTitle, isDark]);

  return (
    <div className="flex flex-col gap-2 min-w-0 w-full max-w-[440px] mx-auto">
      <div className="flex flex-col items-center gap-0.5 text-center">
        <h4 className="text-sm font-semibold text-[#663366]">{title}</h4>
        <span className="text-[11px] font-mono tabular-nums text-slate-400">
          {t.pairsCount(result.points.length)}
        </span>
      </div>

      {result.points.length === 0 ? (
        <div className="flex aspect-square w-full items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/50 px-5 text-center text-xs text-slate-500">
          {emptyMessage}
        </div>
      ) : (
        <div className="relative aspect-square w-full">
          <canvas ref={canvasRef} aria-label={title} />
        </div>
      )}
    </div>
  );
}

export function PoincarePlot({
  intervalResult,
  amplitudeResult,
  lyapunovResult,
  xUnitLabel,
  yLabel,
  isIndexMode,
}: PoincarePlotProps) {
  const { t } = useAppSettings();
  const intervalUnit = isIndexMode ? 'samples' : 's';

  const rows = [
    {
      id: 'sd1',
      label: 'SD1',
      description: t.descSd1,
      value: formatMetricValue(intervalResult.sd1),
      unit: intervalUnit,
    },
    {
      id: 'sd2',
      label: 'SD2',
      description: t.descSd2,
      value: formatMetricValue(intervalResult.sd2),
      unit: intervalUnit,
    },
    {
      id: 'ratio',
      label: 'SD1/SD2',
      description: t.descRatio,
      value: formatMetricValue(intervalResult.ratio),
      unit: t.unitRatio,
    },
    {
      id: 'lyapunov',
      label: 'Short-term Largest Lyapunov Exponent',
      description: t.descLyapunov,
      value: formatMetricValue(lyapunovResult.value),
      unit: `λₛ (${lyapunovResult.unit})`,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Section heading */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h3 className="text-base font-semibold text-[#663366]">{t.stabilityTitle}</h3>
        <span className="text-xs text-slate-500 font-mono tabular-nums">
          {t.intervalPairsCount(intervalResult.points.length)}
          {lyapunovResult.cyclesUsed > 0 && ` · ${t.cyclesAnalyzed(lyapunovResult.cyclesUsed)}`}
        </span>
      </div>

      {/* Results table with description in the last column */}
      <div className="flex flex-col gap-2 min-w-0">
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pl-4 pr-3 w-[24%] min-w-[160px]">{t.colMetric}</th>
                <th className="py-2.5 px-3 text-right w-[13%] whitespace-nowrap">{t.colValue}</th>
                <th className="py-2.5 px-3 w-[16%] whitespace-nowrap">{t.colUnit}</th>
                <th className="py-2.5 pl-3 pr-4 w-[47%] min-w-[230px]">{t.colDescription}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const isUnavailable = row.value === 'n.v.t.';
                return (
                  <tr key={row.id} className="align-top hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 pl-4 pr-3 text-sm font-semibold text-slate-900">
                      {row.label}
                    </td>
                    <td
                      className={`py-3 px-3 text-right text-sm font-mono tabular-nums whitespace-nowrap ${
                        isUnavailable ? 'text-slate-400' : 'font-semibold text-[#663366]'
                      }`}
                    >
                      {row.value}
                    </td>
                    <td className="py-3 px-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                      {row.unit}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-xs leading-relaxed text-slate-600">
                      {row.description}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Exact required caption directly underneath the table */}
        <p className="text-xs text-slate-500">
          {t.stabilityCaption}
        </p>
      </div>

      {/* Square Poincaré charts side by side underneath the table */}
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 items-start">
        <SinglePoincareChart
          title={t.poincareIntervalsTitle}
          result={intervalResult}
          xTitle={t.poincareIntervalX(xUnitLabel)}
          yTitle={t.poincareIntervalY(xUnitLabel)}
          tooltipTitle={t.poincareIntervalTooltip}
          emptyMessage={t.poincareIntervalEmpty}
        />

        <SinglePoincareChart
          title={t.poincareAmplitudesTitle}
          result={amplitudeResult}
          xTitle={t.poincareAmplitudeX(yLabel)}
          yTitle={t.poincareAmplitudeY(yLabel)}
          tooltipTitle={t.poincareAmplitudeTooltip}
          emptyMessage={t.poincareAmplitudeEmpty}
        />
      </div>
    </div>
  );
}
