import { useEffect, useRef } from 'react';
import {
  Chart,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  Plugin,
  PointElement,
  ScatterController,
  Tooltip,
} from 'chart.js';
import { DataPoint, DetectedPeak, IntervalRange, PeakDirection } from '../types/data';
import { formatAxisTick, formatTooltipNumber } from '../utils/numberFormat';
import { useAppSettings } from '../utils/i18n';

Chart.register(LineController, ScatterController, LineElement, PointElement, LinearScale, Tooltip, Filler);

export interface PlaybackOverlayState {
  current: DataPoint | null;
  trail: DataPoint[];
}

export interface ThresholdLineState {
  value: number;
  direction: PeakDirection;
  opacity: number;
}

export interface DistanceIntervalState {
  /** Width of the interval expressed in X-axis units */
  widthX: number;
  /** Formatted label text, e.g. "0,45 s" or "12 samples" */
  label: string;
  opacity: number;
}

interface TimeSeriesChartProps {
  points: DataPoint[];
  peaks: DetectedPeak[];
  xLabel: string;
  yLabel: string;
  interval: IntervalRange;
  isMonotonic: boolean;
  lineColor?: string;
  fillColor?: string;
  heightClass?: string;
  showXTicks?: boolean;
  /** Enforces identical Y-axis gutter width so stacked charts align on the exact same vertical line */
  fixedYAxisWidth?: number;
  playbackState?: PlaybackOverlayState | null;
  thresholdState?: ThresholdLineState | null;
  distanceState?: DistanceIntervalState | null;
}

function createOverlayPlugin(
  playbackRef: React.MutableRefObject<PlaybackOverlayState | null>,
  thresholdRef: React.MutableRefObject<ThresholdLineState | null>,
  thresholdLabelFnRef: React.MutableRefObject<(val: string) => string>,
  distanceRef: React.MutableRefObject<DistanceIntervalState | null>,
  distanceLabelFnRef: React.MutableRefObject<(val: string) => string>
): Plugin<'line'> {
  return {
    id: 'interactiveOverlays',
    afterDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      if (!chartArea || !scales.x || !scales.y) return;

      const xScale = scales.x;
      const yScale = scales.y;

      // 1. Live fading horizontal peak-height threshold line (#E5007D)
      const threshold = thresholdRef.current;
      if (threshold && threshold.opacity > 0.01 && Number.isFinite(threshold.value)) {
        const yLines: number[] = [];
        if (threshold.direction === 'positive') {
          yLines.push(threshold.value);
        } else if (threshold.direction === 'negative') {
          yLines.push(threshold.value > 0 ? -threshold.value : threshold.value);
        } else {
          const absVal = Math.abs(threshold.value);
          yLines.push(absVal);
          if (absVal > 0) yLines.push(-absVal);
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(chartArea.left, chartArea.top, chartArea.width, chartArea.height);
        ctx.clip();

        for (const yVal of yLines) {
          const py = yScale.getPixelForValue(yVal);
          if (!Number.isFinite(py) || py < chartArea.top - 2 || py > chartArea.bottom + 2) {
            continue;
          }

          ctx.beginPath();
          ctx.moveTo(chartArea.left, py);
          ctx.lineTo(chartArea.right, py);
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = `rgba(229, 0, 125, ${Math.min(1, threshold.opacity).toFixed(3)})`;
          ctx.stroke();

          const labelText = thresholdLabelFnRef.current(formatTooltipNumber(yVal));
          ctx.setLineDash([]);
          ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
          const textW = ctx.measureText(labelText).width;
          const padX = 7;
          const boxW = textW + padX * 2;
          const boxH = 20;
          const boxX = chartArea.right - boxW - 6;
          const boxY = py - boxH - 4 < chartArea.top ? py + 4 : py - boxH - 4;

          ctx.fillStyle = `rgba(229, 0, 125, ${(Math.min(1, threshold.opacity) * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 4);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, threshold.opacity).toFixed(3)})`;
          ctx.textBaseline = 'middle';
          ctx.fillText(labelText, boxX + padX, boxY + boxH / 2);
        }

        ctx.restore();
      }

      // 1b. Live fading minimum-distance interval band (#0076E0)
      const dist = distanceRef.current;
      if (dist && dist.opacity > 0.01 && Number.isFinite(dist.widthX) && dist.widthX > 0) {
        const xMin = xScale.min;
        const xMax = xScale.max;
        const centerX = (xMin + xMax) / 2;
        const xStart = centerX - dist.widthX / 2;
        const xEnd = centerX + dist.widthX / 2;
        const pxStart = xScale.getPixelForValue(xStart);
        const pxEnd = xScale.getPixelForValue(xEnd);
        const op = Math.min(1, dist.opacity);

        if (Number.isFinite(pxStart) && Number.isFinite(pxEnd)) {
          const left = Math.min(pxStart, pxEnd);
          const right = Math.max(pxStart, pxEnd);
          const bandW = Math.max(right - left, 2);

          ctx.save();
          ctx.beginPath();
          ctx.rect(chartArea.left, chartArea.top, chartArea.width, chartArea.height);
          ctx.clip();

          // Soft vertical band highlighting the minimum-distance window
          ctx.fillStyle = `rgba(0, 118, 224, ${(op * 0.13).toFixed(3)})`;
          ctx.fillRect(left, chartArea.top, bandW, chartArea.height);

          // Dashed boundary lines on left and right edges
          ctx.beginPath();
          ctx.moveTo(left, chartArea.top);
          ctx.lineTo(left, chartArea.bottom);
          ctx.moveTo(right, chartArea.top);
          ctx.lineTo(right, chartArea.bottom);
          ctx.lineWidth = 1.75;
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = `rgba(0, 118, 224, ${(op * 0.88).toFixed(3)})`;
          ctx.stroke();

          // Solid horizontal double-ended dimension bar near the top of the chart
          const barY = Math.min(chartArea.bottom - 20, chartArea.top + 38);
          ctx.setLineDash([]);
          ctx.lineWidth = 2;
          ctx.strokeStyle = `rgba(0, 118, 224, ${op.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(left, barY);
          ctx.lineTo(right, barY);
          // End ticks
          ctx.moveTo(left, barY - 6);
          ctx.lineTo(left, barY + 6);
          ctx.moveTo(right, barY - 6);
          ctx.lineTo(right, barY + 6);
          ctx.stroke();

          // Arrow heads when wide enough
          if (bandW >= 26) {
            const ah = 5;
            ctx.beginPath();
            ctx.moveTo(left + ah, barY - ah * 0.7);
            ctx.lineTo(left, barY);
            ctx.lineTo(left + ah, barY + ah * 0.7);
            ctx.moveTo(right - ah, barY - ah * 0.7);
            ctx.lineTo(right, barY);
            ctx.lineTo(right - ah, barY + ah * 0.7);
            ctx.stroke();
          }

          // Label badge centered on the interval bar (or clamped inside chartArea)
          const labelText = distanceLabelFnRef.current(dist.label);
          ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
          const textW = ctx.measureText(labelText).width;
          const padX = 7;
          const boxW = textW + padX * 2;
          const boxH = 20;
          const rawBoxX = (left + right) / 2 - boxW / 2;
          const boxX = Math.max(
            chartArea.left + 6,
            Math.min(chartArea.right - boxW - 6, rawBoxX)
          );
          const boxY = Math.max(chartArea.top + 6, barY - boxH - 8);

          ctx.fillStyle = `rgba(0, 118, 224, ${(op * 0.94).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 4);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 255, 255, ${op.toFixed(3)})`;
          ctx.textBaseline = 'middle';
          ctx.fillText(labelText, boxX + padX, boxY + boxH / 2);

          ctx.restore();
        }
      }

      // 2. Hover crosshair (#0076E0)
      const active = chart.tooltip?.getActiveElements();
      if (active && active.length > 0) {
        const hoverX = active[0].element.x;
        if (hoverX >= chartArea.left && hoverX <= chartArea.right) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(hoverX, chartArea.top);
          ctx.lineTo(hoverX, chartArea.bottom);
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(0, 118, 224, 0.42)';
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Synchronized playback trail & subtle moving dot (#008387)
      const playback = playbackRef.current;
      if (!playback || !playback.current) return;

      const { current, trail } = playback;

      ctx.save();
      ctx.beginPath();
      ctx.rect(chartArea.left, chartArea.top, chartArea.width, chartArea.height);
      ctx.clip();

      const px = xScale.getPixelForValue(current.x);
      const py = yScale.getPixelForValue(current.y);

      if (px >= chartArea.left && px <= chartArea.right) {
        ctx.beginPath();
        ctx.moveTo(px, chartArea.top);
        ctx.lineTo(px, chartArea.bottom);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(0, 131, 135, 0.30)';
        ctx.stroke();
      }

      if (trail.length >= 2) {
        const total = trail.length - 1;
        for (let i = 0; i < total; i++) {
          const a = trail[i];
          const b = trail[i + 1];
          const frac = (i + 1) / total;
          const ax = xScale.getPixelForValue(a.x);
          const ay = yScale.getPixelForValue(a.y);
          const bx = xScale.getPixelForValue(b.x);
          const by = yScale.getPixelForValue(b.y);

          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.lineWidth = 1.5 + frac * 2.4;
          ctx.lineCap = 'round';
          ctx.strokeStyle = `rgba(0, 131, 135, ${(0.12 + frac * 0.72).toFixed(3)})`;
          ctx.stroke();
        }
      }

      if (
        Number.isFinite(px) &&
        Number.isFinite(py) &&
        px >= chartArea.left - 8 &&
        px <= chartArea.right + 8
      ) {
        ctx.beginPath();
        ctx.arc(px, py, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 131, 135, 0.18)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#008387';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      ctx.restore();
    },
  };
}

export function TimeSeriesChart({
  points,
  peaks,
  xLabel,
  yLabel,
  interval,
  isMonotonic,
  lineColor = '#663366',
  fillColor = 'rgba(102, 51, 102, 0.055)',
  heightClass = 'h-[360px] sm:h-[400px] lg:h-[420px]',
  showXTicks = true,
  fixedYAxisWidth = 64,
  playbackState = null,
  thresholdState = null,
  distanceState = null,
}: TimeSeriesChartProps) {
  const { t, isDark } = useAppSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'line'> | null>(null);
  const labelsRef = useRef({ xLabel, yLabel });
  labelsRef.current = { xLabel, yLabel };
  const thresholdLabelFnRef = useRef(t.thresholdLabel);
  thresholdLabelFnRef.current = t.thresholdLabel;
  const distanceLabelFnRef = useRef(t.distanceIntervalLabel);
  distanceLabelFnRef.current = t.distanceIntervalLabel;
  const playbackRef = useRef<PlaybackOverlayState | null>(playbackState);
  playbackRef.current = playbackState;
  const thresholdRef = useRef<ThresholdLineState | null>(thresholdState);
  thresholdRef.current = thresholdState;
  const distanceRef = useRef<DistanceIntervalState | null>(distanceState);
  distanceRef.current = distanceState;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const positivePeaks = peaks
      .filter((p) => p.direction === 'positive')
      .map((p) => ({ x: p.x, y: p.y }));
    const negativePeaks = peaks
      .filter((p) => p.direction === 'negative')
      .map((p) => ({ x: p.x, y: p.y }));

    const overlayPlugin = createOverlayPlugin(
      playbackRef,
      thresholdRef,
      thresholdLabelFnRef,
      distanceRef,
      distanceLabelFnRef
    );

    const chart = new Chart(canvas, {
      type: 'line',
      data: {
        datasets: [
          {
            type: 'line',
            label: yLabel,
            data: points,
            borderColor: lineColor,
            borderWidth: 1.85,
            backgroundColor: fillColor,
            fill: true,
            pointRadius: points.length <= 80 ? 3 : 0,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: '#0076E0',
            pointHoverBorderColor: '#ffffff',
            pointHoverBorderWidth: 2,
            tension: 0,
            spanGaps: false,
            order: 3,
          },
          {
            type: 'scatter',
            label: 'Positieve piek',
            data: positivePeaks,
            backgroundColor: '#E5007D',
            borderColor: '#ffffff',
            borderWidth: 1.5,
            pointRadius: 5.5,
            pointHoverRadius: 7.5,
            pointStyle: 'triangle',
            order: 1,
          },
          {
            type: 'scatter',
            label: 'Negatieve piek',
            data: negativePeaks,
            backgroundColor: '#EE7425',
            borderColor: '#ffffff',
            borderWidth: 1.5,
            pointRadius: 5.5,
            pointHoverRadius: 7.5,
            pointStyle: 'triangle',
            pointRotation: 180,
            order: 2,
          },
        ] as never,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        parsing: false,
        normalized: isMonotonic,
        interaction: {
          mode: 'nearest',
          axis: 'x',
          intersect: false,
        },
        layout: {
          padding: { top: 6, right: 10, bottom: 2, left: 0 },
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
            displayColors: true,
            boxWidth: 8,
            boxHeight: 8,
            titleFont: {
              family: '"Plus Jakarta Sans", system-ui, sans-serif',
              size: 11,
              weight: 500,
            },
            bodyFont: {
              family: '"JetBrains Mono", ui-monospace, monospace',
              size: 12,
              weight: 500,
            },
            callbacks: {
              title(items) {
                if (!items.length) return '';
                const xVal = items[0].parsed.x;
                return `${labelsRef.current.xLabel}: ${formatTooltipNumber(xVal ?? 0)}`;
              },
              label(item) {
                const yVal = item.parsed.y;
                const dsLabel = item.dataset.label || labelsRef.current.yLabel;
                return ` ${dsLabel}: ${formatTooltipNumber(yVal ?? 0)}`;
              },
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: interval.min,
            max: interval.max,
            title: { display: false },
            ticks: {
              display: showXTicks,
              color: '#64748b',
              maxTicksLimit: 10,
              font: {
                family: '"JetBrains Mono", ui-monospace, monospace',
                size: 11,
              },
              callback: (val) => formatAxisTick(Number(val)),
            },
            grid: { color: '#f1f5f9' },
            border: { color: '#cbd5e1' },
          },
          y: {
            type: 'linear',
            afterFit: (axis) => {
              axis.width = fixedYAxisWidth;
            },
            title: { display: false },
            ticks: {
              color: '#64748b',
              maxTicksLimit: 6,
              font: {
                family: '"JetBrains Mono", ui-monospace, monospace',
                size: 11,
              },
              callback: (val) => formatAxisTick(Number(val)),
            },
            grid: { color: '#e2e8f0' },
            border: { color: '#cbd5e1' },
          },
        },
      },
      plugins: [overlayPlugin],
    });

    chartRef.current = chart;
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
  }, []);

  // Incremental updates
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const signalDs = chart.data.datasets[0] as unknown as {
      data: DataPoint[];
      label: string;
      borderColor: string;
      backgroundColor: string;
      pointRadius: number;
    };
    const effectiveLineColor =
      isDark && lineColor.toLowerCase() === '#663366' ? '#d494d4' : lineColor;
    const effectiveFillColor =
      isDark && lineColor.toLowerCase() === '#663366'
        ? 'rgba(212, 148, 212, 0.10)'
        : fillColor;
    signalDs.data = points;
    signalDs.label = yLabel;
    signalDs.borderColor = effectiveLineColor;
    signalDs.backgroundColor = effectiveFillColor;
    signalDs.pointRadius = points.length <= 80 ? 3 : 0;

    const posDs = chart.data.datasets[1] as unknown as { data: DataPoint[]; label: string };
    posDs.label = t.positivePeak;
    posDs.data = peaks
      .filter((p) => p.direction === 'positive')
      .map((p) => ({ x: p.x, y: p.y }));

    const negDs = chart.data.datasets[2] as unknown as { data: DataPoint[]; label: string };
    negDs.label = t.negativePeak;
    negDs.data = peaks
      .filter((p) => p.direction === 'negative')
      .map((p) => ({ x: p.x, y: p.y }));

    const tickColor = isDark ? '#94a3b8' : '#64748b';
    const gridX = isDark ? '#232836' : '#f1f5f9';
    const gridY = isDark ? '#2a3040' : '#e2e8f0';
    const borderCol = isDark ? '#3d4559' : '#cbd5e1';

    if (chart.options.scales?.x) {
      chart.options.scales.x.min = interval.min;
      chart.options.scales.x.max = interval.max;
      if (chart.options.scales.x.ticks) {
        chart.options.scales.x.ticks.display = showXTicks;
        chart.options.scales.x.ticks.color = tickColor;
      }
      if (chart.options.scales.x.grid) chart.options.scales.x.grid.color = gridX;
      if (chart.options.scales.x.border) chart.options.scales.x.border.color = borderCol;
    }

    if (chart.options.scales?.y) {
      if (chart.options.scales.y.ticks) chart.options.scales.y.ticks.color = tickColor;
      if (chart.options.scales.y.grid) chart.options.scales.y.grid.color = gridY;
      if (chart.options.scales.y.border) chart.options.scales.y.border.color = borderCol;
    }

    chart.options.normalized = isMonotonic;
    chart.update('none');
  }, [
    points,
    peaks,
    xLabel,
    yLabel,
    interval.min,
    interval.max,
    isMonotonic,
    lineColor,
    fillColor,
    showXTicks,
    fixedYAxisWidth,
    isDark,
    t.positivePeak,
    t.negativePeak,
  ]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.draw();
  }, [playbackState, thresholdState, distanceState, t.thresholdLabel, t.distanceIntervalLabel]);

  return (
    <div className={`relative w-full ${heightClass}`}>
      <canvas
        ref={canvasRef}
        aria-label={t.chartAriaLabel(yLabel, xLabel)}
      />
    </div>
  );
}
