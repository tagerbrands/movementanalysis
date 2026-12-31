import {
  Chart,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  ScatterController,
} from 'chart.js';
import {
  CycleAnalysisResult,
  CycleDisplayMode,
  DataPoint,
  DetectedPeak,
  IntervalRange,
} from '../types/data';
import { drawBrandLogoOnCanvas } from './brandLogo';
import { AppLang } from './i18n';
import {
  formatAxisTick,
  formatInteger,
  formatTooltipNumber,
  sanitizeFileName,
} from './numberFormat';

Chart.register(LineController, ScatterController, LineElement, PointElement, LinearScale, Filler);

export interface StackedPlotExportItem {
  points: DataPoint[];
  peaks?: DetectedPeak[];
  yLabel: string;
  color: string;
  fillColor: string;
  totalInRange: number;
  frequencyHz?: number | null;
  inverted?: boolean;
}

export interface ExportStackedChartsOptions {
  plots: StackedPlotExportItem[];
  xLabel: string;
  title: string;
  subtitle?: string;
  interval: IntervalRange;
  fileNameBase: string;
  lang?: AppLang;
}

export interface ExportCycleChartOptions {
  result: CycleAnalysisResult;
  displayMode: CycleDisplayMode;
  yLabel: string;
  title: string;
  subtitle?: string;
  fileNameBase: string;
  inverted?: boolean;
  lang?: AppLang;
}

const EXPORT_WIDTH = 2400;
const HEADER_HEIGHT = 172;
const OUTER_PAD_X = 64;
const BOTTOM_MARGIN = 48;
/** Fixed Y-axis area width so all stacked Y-axes align identically on a single vertical line */
const FIXED_Y_AXIS_WIDTH = 170;
const SHARED_X_AXIS_HEIGHT = 112;

export interface CanvasJpegAsset {
  dataUrl: string;
  width: number;
  height: number;
}

export function canvasToJpegAsset(
  canvas: HTMLCanvasElement,
  quality = 0.92
): CanvasJpegAsset {
  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width: canvas.width,
    height: canvas.height,
  };
}

function getExportCopy(lang: AppLang) {
  if (lang === 'en') {
    return {
      locale: 'en-US',
      appName: 'Data Analysis',
      intervalWord: 'Interval',
      toWord: 'to',
      chartsWord: (n: number) => `${n} charts`,
      peaksWord: (n: number) => `${n} peaks`,
      containsInverted: 'Contains inverted signal (×−1)',
      positivePeaks: 'Positive peaks',
      negativePeaks: 'Negative peaks',
      pointsWord: (n: string) => `${n} points`,
      defaultFileBase: 'charts',
      cycleModeLabel: {
        all: 'All cycles',
        summary: 'Mean ± SD',
        both: 'All cycles + mean ± SD',
      } as Record<CycleDisplayMode, string>,
      cycleWord: 'Cycle',
      meanWord: 'Mean',
      cycleXTitle: 'Normalized cycle (0–100%)',
      cyclesTitleSuffix: 'Cycles (0–100%)',
      cyclesCount: (kept: number, excluded: number) =>
        excluded > 0 ? `${kept} cycles (${excluded} excluded)` : `${kept} cycles`,
      medianDuration: 'Median duration',
      signalInverted: 'Signal inverted (×−1)',
      cycleFilePrefix: 'cycles',
    };
  }
  return {
    locale: 'nl-NL',
    appName: 'Data-analyse',
    intervalWord: 'Interval',
    toWord: 'tot',
    chartsWord: (n: number) => `${n} grafieken`,
    peaksWord: (n: number) => `${n} pieken`,
    containsInverted: 'Bevat geïnverteerd signaal (×−1)',
    positivePeaks: 'Positieve pieken',
    negativePeaks: 'Negatieve pieken',
    pointsWord: (n: string) => `${n} punten`,
    defaultFileBase: 'grafieken',
    cycleModeLabel: {
      all: 'Alle cycli',
      summary: 'Gemiddelde ± SD',
      both: 'Alle cycli + gemiddelde ± SD',
    } as Record<CycleDisplayMode, string>,
    cycleWord: 'Cyclus',
    meanWord: 'Gemiddelde',
    cycleXTitle: 'Genormaliseerde cyclus (0–100%)',
    cyclesTitleSuffix: 'Cycli (0–100%)',
    cyclesCount: (kept: number, excluded: number) =>
      excluded > 0 ? `${kept} cycli (${excluded} uitgesloten)` : `${kept} cycli`,
    medianDuration: 'Mediane duur',
    signalInverted: 'Signaal geïnverteerd (×−1)',
    cycleFilePrefix: 'cycli',
  };
}

/**
 * Renders 1 to 4 stacked time-series plots onto a single high-resolution offscreen <canvas>
 * with identical Y-axis alignment, pure white background, metadata header, peak markers,
 * and one shared bottom X-axis. Reused by both JPG export and PDF report generation.
 */
export function renderStackedChartsCanvas(
  options: ExportStackedChartsOptions
): HTMLCanvasElement | null {
  const {
    plots,
    xLabel,
    title,
    subtitle,
    interval,
    lang = 'nl',
  } = options;

  if (plots.length === 0) return null;
  const copy = getExportCopy(lang);
  const { locale } = copy;

  const count = plots.length;
  const subplotBodyHeight = count === 1 ? 940 : count === 2 ? 520 : count === 3 ? 400 : 340;
  const subplotGap = count === 1 ? 0 : 34;
  const totalHeight =
    HEADER_HEIGHT +
    count * subplotBodyHeight +
    (count - 1) * subplotGap +
    SHARED_X_AXIS_HEIGHT +
    BOTTOM_MARGIN;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = EXPORT_WIDTH;
  finalCanvas.height = totalHeight;
  const ctx = finalCanvas.getContext('2d');
  if (!ctx) return null;

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, EXPORT_WIDTH, totalHeight);

  // Top brand accent stripe
  ctx.fillStyle = '#663366';
  ctx.fillRect(0, 0, EXPORT_WIDTH * 0.78, 10);
  ctx.fillStyle = '#E5007D';
  ctx.fillRect(EXPORT_WIDTH * 0.78, 0, EXPORT_WIDTH * 0.14, 10);
  ctx.fillStyle = '#0076E0';
  ctx.fillRect(EXPORT_WIDTH * 0.92, 0, EXPORT_WIDTH * 0.08, 10);

  // Metadata header with brand cyclone logo
  const logoSize = 48;
  const headerTextX = OUTER_PAD_X + 20;
  drawBrandLogoOnCanvas(ctx, headerTextX, 46, logoSize, 'onLight');

  ctx.fillStyle = '#663366';
  ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(
    title,
    headerTextX + logoSize + 14,
    48,
    EXPORT_WIDTH - OUTER_PAD_X * 2 - 40 - logoSize - 14
  );

  const metaParts: string[] = [copy.appName];
  if (subtitle) metaParts.push(subtitle);
  metaParts.push(
    `${copy.intervalWord} ${xLabel}: ${formatTooltipNumber(interval.min, locale)} ${copy.toWord} ${formatTooltipNumber(interval.max, locale)}`
  );
  if (count > 1) {
    metaParts.push(copy.chartsWord(count));
  }
  const activeWithPeaks = plots.find((p) => p.peaks && p.peaks.length > 0);
  if (activeWithPeaks && activeWithPeaks.peaks) {
    const hzText =
      activeWithPeaks.frequencyHz !== null && activeWithPeaks.frequencyHz !== undefined
        ? ` (${formatTooltipNumber(activeWithPeaks.frequencyHz, locale)} Hz)`
        : '';
    metaParts.push(`${copy.peaksWord(activeWithPeaks.peaks.length)}${hzText}`);
  }
  if (plots.some((p) => p.inverted)) {
    metaParts.push(copy.containsInverted);
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(metaParts.join('  ·  '), OUTER_PAD_X + 20, 110, EXPORT_WIDTH - OUTER_PAD_X * 2 - 40);

  const chartWidth = EXPORT_WIDTH - OUTER_PAD_X * 2;
  let currentY = HEADER_HEIGHT;

  for (let i = 0; i < count; i++) {
    const item = plots[i];
    const isBottom = i === count - 1;
    const canvasHeight = isBottom ? subplotBodyHeight + SHARED_X_AXIS_HEIGHT : subplotBodyHeight;

    const subCanvas = document.createElement('canvas');
    subCanvas.width = chartWidth;
    subCanvas.height = canvasHeight;

    const posPeaks = (item.peaks ?? [])
      .filter((p) => p.direction === 'positive')
      .map((p) => ({ x: p.x, y: p.y }));
    const negPeaks = (item.peaks ?? [])
      .filter((p) => p.direction === 'negative')
      .map((p) => ({ x: p.x, y: p.y }));

    const datasets: Array<Record<string, unknown>> = [
      {
        type: 'line',
        label: item.yLabel,
        data: item.points,
        borderColor: item.color,
        borderWidth: count >= 3 ? 2.8 : 3.4,
        backgroundColor: item.fillColor,
        fill: true,
        pointRadius: item.points.length <= 80 ? 4 : 0,
        pointBackgroundColor: item.color,
        tension: 0,
        spanGaps: false,
        order: 3,
      },
    ];

    if (posPeaks.length > 0) {
      datasets.push({
        type: 'scatter',
        label: copy.positivePeaks,
        data: posPeaks,
        backgroundColor: '#E5007D',
        borderColor: '#ffffff',
        borderWidth: 2.5,
        pointRadius: count >= 3 ? 9 : 11,
        pointStyle: 'triangle',
        order: 1,
      });
    }

    if (negPeaks.length > 0) {
      datasets.push({
        type: 'scatter',
        label: copy.negativePeaks,
        data: negPeaks,
        backgroundColor: '#EE7425',
        borderColor: '#ffffff',
        borderWidth: 2.5,
        pointRadius: count >= 3 ? 9 : 11,
        pointStyle: 'triangle',
        pointRotation: 180,
        order: 2,
      });
    }

    const chart = new Chart(subCanvas, {
      type: 'line',
      data: {
        datasets: datasets as never,
      },
      options: {
        responsive: false,
        animation: false,
        devicePixelRatio: 1,
        parsing: false,
        normalized: false,
        layout: {
          padding: {
            top: 22,
            right: 28,
            bottom: isBottom ? 10 : 8,
            left: 12,
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
        },
        scales: {
          x: {
            type: 'linear',
            min: interval.min,
            max: interval.max,
            title: {
              display: isBottom,
              text: xLabel,
              color: '#334155',
              font: {
                family: '"Plus Jakarta Sans", system-ui, sans-serif',
                size: 28,
                weight: 600,
              },
              padding: { top: 20 },
            },
            ticks: {
              display: isBottom,
              color: '#475569',
              maxTicksLimit: 10,
              font: {
                family: '"JetBrains Mono", ui-monospace, monospace',
                size: 22,
              },
              padding: 12,
              callback: (val) => formatAxisTick(Number(val), locale),
            },
            grid: {
              color: '#e2e8f0',
              lineWidth: 1.5,
            },
            border: {
              color: '#cbd5e1',
              width: 2,
            },
          },
          y: {
            type: 'linear',
            afterFit: (axis) => {
              // Enforce identical Y-axis gutter width across every stacked plot
              axis.width = FIXED_Y_AXIS_WIDTH;
            },
            title: {
              display: true,
              text: item.inverted ? `${item.yLabel} (×−1)` : item.yLabel,
              color: item.color,
              font: {
                family: '"Plus Jakarta Sans", system-ui, sans-serif',
                size: count >= 3 ? 22 : 26,
                weight: 600,
              },
              padding: { bottom: 14 },
            },
            ticks: {
              color: '#475569',
              maxTicksLimit: count >= 3 ? 5 : 7,
              font: {
                family: '"JetBrains Mono", ui-monospace, monospace',
                size: 20,
              },
              padding: 12,
              callback: (val) => formatAxisTick(Number(val), locale),
            },
            grid: {
              color: '#e2e8f0',
              lineWidth: 1.5,
            },
            border: {
              color: '#cbd5e1',
              width: 2,
            },
          },
        },
      },
    });

    ctx.drawImage(subCanvas, OUTER_PAD_X, currentY);

    // Subtle right-aligned count caption for each subplot
    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      copy.pointsWord(formatInteger(item.totalInRange, locale)),
      EXPORT_WIDTH - OUTER_PAD_X - 28,
      currentY + 4
    );
    ctx.textAlign = 'left';

    chart.destroy();
    currentY += canvasHeight + subplotGap;
  }

  return finalCanvas;
}

/**
 * Composes 1 to 4 stacked time-series plots into a single high-resolution JPG download.
 */
export function exportStackedChartsAsJpg(options: ExportStackedChartsOptions): void {
  const canvas = renderStackedChartsCanvas(options);
  if (!canvas) return;
  const copy = getExportCopy(options.lang ?? 'nl');
  const safeName = sanitizeFileName(options.fileNameBase || copy.defaultFileBase);
  const safeMin = String(Number(options.interval.min.toFixed(2))).replace('.', '_');
  const safeMax = String(Number(options.interval.max.toFixed(2))).replace('.', '_');
  triggerJpgDownload(canvas, `${safeName}_${safeMin}-${safeMax}.jpg`);
}

/**
 * Renders the 0-100% normalized cycle overlay chart (reflecting signal inversion when enabled)
 * onto a high-resolution (2400 x 1350 px) offscreen <canvas> on a white background.
 * Reused by both JPG export and PDF report generation.
 */
export function renderCycleChartCanvas(
  options: ExportCycleChartOptions
): HTMLCanvasElement | null {
  const {
    result,
    displayMode,
    yLabel,
    title,
    subtitle,
    inverted = false,
    lang = 'nl',
  } = options;
  const keptCycles = result.cycles.filter((c) => !c.isOutlier);
  if (keptCycles.length === 0) return null;

  const copy = getExportCopy(lang);
  const { locale } = copy;

  const exportHeight = 1350;
  const padX = 96;
  const plotWidth = EXPORT_WIDTH - padX * 2;
  const plotHeight = exportHeight - HEADER_HEIGHT - 72;

  const plotCanvas = document.createElement('canvas');
  plotCanvas.width = plotWidth;
  plotCanvas.height = plotHeight;

  const datasets: Array<Record<string, unknown>> = [];
  const showAll = displayMode === 'all' || displayMode === 'both';
  const showSummary = displayMode === 'summary' || displayMode === 'both';

  if (showAll) {
    for (let i = 0; i < keptCycles.length; i++) {
      const cycle = keptCycles[i];
      datasets.push({
        label: `${copy.cycleWord} ${cycle.cycleIndex}`,
        data: cycle.values.map((y, idx) => (y === null ? null : { x: idx, y })),
        borderColor: 'rgba(0, 118, 224, 0.30)',
        borderWidth: 2.5,
        pointRadius: 0,
        tension: 0,
        spanGaps: true,
        order: 3,
      });
    }
  }

  if (showSummary) {
    datasets.push({
      label: '−1 SD',
      data: result.lowerCurve.map((y, idx) => (y === null ? null : { x: idx, y })),
      borderColor: 'rgba(102, 51, 102, 0.25)',
      borderWidth: 2,
      borderDash: [8, 8],
      pointRadius: 0,
      fill: false,
      spanGaps: true,
      order: 2,
    });
    datasets.push({
      label: '+1 SD',
      data: result.upperCurve.map((y, idx) => (y === null ? null : { x: idx, y })),
      borderColor: 'rgba(102, 51, 102, 0.25)',
      borderWidth: 2,
      borderDash: [8, 8],
      backgroundColor: 'rgba(102, 51, 102, 0.14)',
      pointRadius: 0,
      fill: '-1',
      spanGaps: true,
      order: 2,
    });
    datasets.push({
      label: copy.meanWord,
      data: result.meanCurve.map((y, idx) => (y === null ? null : { x: idx, y })),
      borderColor: '#663366',
      borderWidth: 5,
      pointRadius: 0,
      spanGaps: true,
      order: 1,
    });
  }

  const tempChart = new Chart(plotCanvas, {
    type: 'line',
    data: {
      datasets: datasets as never,
    },
    options: {
      responsive: false,
      animation: false,
      devicePixelRatio: 1,
      parsing: false,
      layout: {
        padding: { top: 12, right: 24, bottom: 8, left: 8 },
      },
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false },
      },
      scales: {
        x: {
          type: 'linear',
          min: 0,
          max: 100,
          title: {
            display: true,
            text: copy.cycleXTitle,
            color: '#334155',
            font: {
              family: '"Plus Jakarta Sans", system-ui, sans-serif',
              size: 28,
              weight: 600,
            },
            padding: { top: 20 },
          },
          ticks: {
            stepSize: 10,
            color: '#475569',
            font: {
              family: '"JetBrains Mono", ui-monospace, monospace',
              size: 22,
            },
            padding: 12,
            callback: (v) => `${v}%`,
          },
          grid: { color: '#e2e8f0', lineWidth: 1.5 },
          border: { color: '#cbd5e1', width: 2 },
        },
        y: {
          type: 'linear',
          title: {
            display: true,
            text: inverted ? `${yLabel} (×−1)` : yLabel,
            color: '#334155',
            font: {
              family: '"Plus Jakarta Sans", system-ui, sans-serif',
              size: 28,
              weight: 600,
            },
            padding: { bottom: 20 },
          },
          ticks: {
            color: '#475569',
            maxTicksLimit: 8,
            font: {
              family: '"JetBrains Mono", ui-monospace, monospace',
              size: 22,
            },
            padding: 14,
            callback: (v) => formatAxisTick(Number(v), locale),
          },
          grid: { color: '#e2e8f0', lineWidth: 1.5 },
          border: { color: '#cbd5e1', width: 2 },
        },
      },
    },
  });

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = EXPORT_WIDTH;
  finalCanvas.height = exportHeight;
  const ctx = finalCanvas.getContext('2d');
  if (!ctx) {
    tempChart.destroy();
    return null;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, EXPORT_WIDTH, exportHeight);

  ctx.fillStyle = '#663366';
  ctx.fillRect(0, 0, EXPORT_WIDTH * 0.78, 10);
  ctx.fillStyle = '#E5007D';
  ctx.fillRect(EXPORT_WIDTH * 0.78, 0, EXPORT_WIDTH * 0.14, 10);
  ctx.fillStyle = '#0076E0';
  ctx.fillRect(EXPORT_WIDTH * 0.92, 0, EXPORT_WIDTH * 0.08, 10);

  const cycleLogoSize = 48;
  drawBrandLogoOnCanvas(ctx, padX, 44, cycleLogoSize, 'onLight');

  ctx.fillStyle = '#663366';
  ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `${title} — ${copy.cyclesTitleSuffix}`,
    padX + cycleLogoSize + 14,
    46,
    EXPORT_WIDTH - padX * 2 - cycleLogoSize - 14
  );

  const parts: string[] = [copy.appName];
  if (subtitle) parts.push(subtitle);
  parts.push(copy.cycleModeLabel[displayMode]);
  parts.push(copy.cyclesCount(result.keptCount, result.outlierCount));
  if (result.medianDuration !== null) {
    parts.push(`${copy.medianDuration}: ${formatTooltipNumber(result.medianDuration, locale)}`);
  }
  if (inverted) {
    parts.push(copy.signalInverted);
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(parts.join('  ·  '), padX, 108, EXPORT_WIDTH - padX * 2);

  ctx.drawImage(plotCanvas, padX, HEADER_HEIGHT);
  tempChart.destroy();

  return finalCanvas;
}

/**
 * Downloads the 0-100% normalized cycle overlay chart as a high-resolution JPG.
 */
export function exportCycleChartAsJpg(options: ExportCycleChartOptions): void {
  const canvas = renderCycleChartCanvas(options);
  if (!canvas) return;
  const copy = getExportCopy(options.lang ?? 'nl');
  const safeName = sanitizeFileName(options.fileNameBase || options.yLabel || copy.cycleFilePrefix);
  triggerJpgDownload(canvas, `${copy.cycleFilePrefix}_${safeName}.jpg`);
}

function triggerJpgDownload(canvas: HTMLCanvasElement, downloadName: string): void {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = downloadName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
