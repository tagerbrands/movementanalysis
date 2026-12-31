import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ColorMode3D,
  CycleAnalysisResult,
  CycleDisplayMode,
  IntervalRange,
  LyapunovResult,
  PeakAnalysisResult,
  PeakSettings,
  PoincareResult,
} from '../types/data';
import {
  CanvasJpegAsset,
  canvasToJpegAsset,
  renderCycleChartCanvas,
  renderStackedChartsCanvas,
  StackedPlotExportItem,
} from './exportChart';
import { renderBrandLogoPngDataUrl } from './brandLogo';
import { AppLang, TRANSLATIONS } from './i18n';
import { formatTooltipNumber, sanitizeFileName } from './numberFormat';

export interface PdfPlotSummaryItem {
  label: string;
  originalLabel?: string;
  inverted: boolean;
  offset?: number;
  isActive: boolean;
  pointCount: number;
}

export interface PdfVectorDefinition {
  name: string;
  formulaLabel: string;
  sources: string[];
}

export interface Pdf3DSnapshotInfo {
  asset: CanvasJpegAsset;
  xLabel: string;
  yLabel: string;
  zLabel: string;
  colorMode: ColorMode3D;
}

export interface ExportPdfReportOptions {
  fileName: string;
  sheetName: string;
  hasMultipleSheets: boolean;
  xLabel: string;
  xOriginalLabel?: string;
  interval: IntervalRange;
  isIndexMode: boolean;
  activeYLabel: string;
  activeYInverted: boolean;
  plotSummaries: PdfPlotSummaryItem[];
  stackedExportItems: StackedPlotExportItem[];
  vectorDefs: PdfVectorDefinition[];
  peakSettings: PeakSettings;
  peakAnalysis: PeakAnalysisResult;
  cycleAnalysis: CycleAnalysisResult;
  cycleDisplayMode: CycleDisplayMode;
  poincareIntervals: PoincareResult;
  lyapunovResult: LyapunovResult;
  snapshot3D: Pdf3DSnapshotInfo | null;
  snapshot3DWaterfall?: CanvasJpegAsset | null;
  lang?: AppLang;
}

const BRAND_PRIMARY: [number, number, number] = [102, 51, 102]; // #663366
const BRAND_MAGENTA: [number, number, number] = [229, 0, 125]; // #E5007D
const BRAND_BLUE: [number, number, number] = [0, 118, 224]; // #0076E0
const BRAND_TEAL: [number, number, number] = [0, 131, 135]; // #008387
const SURFACE_LIGHT: [number, number, number] = [248, 249, 251]; // #f8f9fb
const SURFACE_TINT: [number, number, number] = [245, 237, 245]; // #f5edf5
const BORDER_COLOR: [number, number, number] = [226, 232, 240]; // #e2e8f0
const TEXT_DARK: [number, number, number] = [30, 41, 59]; // #1e293b
const TEXT_MUTED: [number, number, number] = [100, 116, 139]; // #64748b

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const PAGE_TOP = 16;
const PAGE_BOTTOM = PAGE_H - 16;
const MAX_PDF_PEAKS = 120;

function getPdfCopy(lang: AppLang) {
  const t = TRANSLATIONS[lang];
  if (lang === 'en') {
    return {
      locale: 'en-US',
      appName: 'Data Analysis',
      reportTitle: 'Analysis report',
      subjectFor: (f: string) => `Analysis report for ${f}`,
      exportDate: 'Export date',
      sheetLabel: 'Sheet',
      chartsCount: (n: number) => `${n} chart(s)`,
      pageOf: (p: number, total: number) => `Page ${p} of ${total}`,
      secOverview: 'Overview & settings',
      origLabel: (s: string) => `original: ${s}`,
      origShort: (s: string) => `orig. ${s}`,
      invertedLabel: 'inverted x -1',
      activeForAnalysis: 'active for analysis',
      ofWord: 'of',
      noResultant: 'No resultant created',
      directionLabel: {
        positive: 'Positive',
        negative: 'Negative',
        both: 'Both (positive and negative)',
      } as Record<PeakSettings['direction'], string>,
      cycleModeLabel: {
        all: 'All cycles',
        summary: 'Mean +/- SD',
        both: 'All cycles + mean +/- SD',
      } as Record<CycleDisplayMode, string>,
      peakParams: (s: PeakSettings, fmt: (v: number | null | undefined) => string) =>
        s.enabled
          ? `On | Direction: ${s.direction === 'positive' ? 'Positive' : s.direction === 'negative' ? 'Negative' : 'Both (positive and negative)'} | Min. height: ${
              s.minHeight !== null ? fmt(s.minHeight) : 'none'
            } | Min. distance: ${fmt(s.minDistance)} ${
              s.minDistanceUnit === 'seconds' ? 's' : 'samples'
            } | Min. prominence: ${
              s.minProminence !== null ? fmt(s.minProminence) : 'none'
            }`
          : 'Disabled',
      intervalText: (min: string, max: string, dur: string, unit: string) =>
        `${min} to ${max} (duration: ${dur} ${unit})`,
      rowFile: 'File name',
      rowInterval: 'Active time interval',
      rowTimeline: 'Timeline (X-axis)',
      rowSignals: 'Signals (Y-axes)',
      rowResultant: 'Resultant definition',
      rowPeaks: 'Peak detection',
      secKpi: 'KPIs & descriptive statistics',
      kpiPeaks: 'Peak count',
      kpiFreq: 'Global frequency',
      kpiMeanSig: 'Mean signal value',
      kpiMeanPeak: 'Mean peak value',
      statsHead: ['Series', 'Count', 'Mean', 'Median', 'SD', 'Min', 'Max'],
      rowSignal: (lbl: string) => `Signal (${lbl})`,
      rowDetectedPeaks: 'Detected peaks',
      rowIntervals: (unit: string) => `Peak-to-peak intervals (${unit})`,
      secStability: 'Stability',
      na: 'N/A',
      unitRatio: 'ratio',
      stabilityHead: ['Metric', 'Description', 'Value', 'Unit / Notation'],
      descSd1: t.descSd1,
      descSd2: t.descSd2,
      descRatio: t.descRatio,
      descLyapunov: t.descLyapunov,
      stabilityCaption: t.stabilityCaption,
      stabilityNaNote:
        '* "N/A" indicates that there are insufficient peaks or cycles within the active time interval for a reliable calculation of this metric.',
      stackedCaptionMulti: (n: number, min: string, max: string) =>
        `Combined view of ${n} stacked charts over the shared time interval ${min} to ${max}. Peak markers are shown on the active analysis signal.`,
      stackedCaptionSingle: (lbl: string, min: string, max: string) =>
        `Line chart of ${lbl} over the time interval ${min} to ${max}.`,
      stackedHeadingMulti: (n: number) => `Time-series charts (${n} stacked)`,
      stackedHeadingSingle: (lbl: string) => `Time-series chart - ${lbl}`,
      invertedShort: 'inverted x -1',
      cycleKeptExcluded: (kept: number, out: number) =>
        out > 0
          ? `${kept} kept, ${out} excluded as outlier`
          : `${kept} kept cycles`,
      cycleCaption: (mode: string, outText: string, med: string, inv: boolean) =>
        `View: ${mode}. ${outText}. Median cycle duration: ${med}.${inv ? ' Based on the inverted signal (x -1).' : ''}`,
      cycleHeading: 'Cycle analysis (0-100%)',
      colorCycle: 'per cycle',
      colorTime: 'time progression',
      snap3DCaption: (x: string, y: string, z: string, m: string) =>
        `Snapshot of the 3D trajectory plot (X: ${x}, Y: ${y}, Z: ${z}; color mode: ${m}).`,
      snap3DHeading: '3D plot (snapshot)',
      waterfallCaption: (lbl: string, kept: number) =>
        `Snapshot of the 3D waterfall landscape (${lbl}, ${kept} cycles, normalized phase 0-100%).`,
      waterfallHeading: '3D waterfall (Cycles)',
      secPeaksList: 'Detected peak values',
      noPeaksMsg:
        'No peaks were detected with the current peak detection settings within the active interval.',
      peaksDisabledMsg:
        'Peak detection is disabled. Enable peak detection to include peak values in the report.',
      truncatedMsg: (max: number, total: number) =>
        `This report shows the first ${max} of ${total} detected peaks. Use the Excel export for the full list.`,
      peaksHead: (xLabel: string, yLabel: string) => [
        'No.',
        'Row',
        `Time (${xLabel})`,
        `Value (${yLabel})`,
        'Direction',
        'Prominence',
        'Interval',
      ],
      posWord: 'Positive',
      negWord: 'Negative',
      filePrefix: 'report',
    };
  }

  return {
    locale: 'nl-NL',
    appName: 'Data-analyse',
    reportTitle: 'Analyserapport',
    subjectFor: (f: string) => `Analyserapport voor ${f}`,
    exportDate: 'Exportdatum',
    sheetLabel: 'Tabblad',
    chartsCount: (n: number) => `${n} grafiek(en)`,
    pageOf: (p: number, total: number) => `Pagina ${p} van ${total}`,
    secOverview: 'Overzicht & instellingen',
    origLabel: (s: string) => `oorspronkelijk: ${s}`,
    origShort: (s: string) => `oorspr. ${s}`,
    invertedLabel: 'geïnverteerd x -1',
    activeForAnalysis: 'actief voor analyse',
    ofWord: 'van',
    noResultant: 'Geen resultante aangemaakt',
    directionLabel: {
      positive: 'Positief',
      negative: 'Negatief',
      both: 'Beide (positief en negatief)',
    } as Record<PeakSettings['direction'], string>,
    cycleModeLabel: {
      all: 'Alle cycli',
      summary: 'Gemiddelde +/- SD',
      both: 'Alle cycli + gemiddelde +/- SD',
    } as Record<CycleDisplayMode, string>,
    peakParams: (s: PeakSettings, fmt: (v: number | null | undefined) => string) =>
      s.enabled
        ? `Aan | Richting: ${s.direction === 'positive' ? 'Positief' : s.direction === 'negative' ? 'Negatief' : 'Beide (positief en negatief)'} | Min. hoogte: ${
            s.minHeight !== null ? fmt(s.minHeight) : 'geen'
          } | Min. afstand: ${fmt(s.minDistance)} ${
            s.minDistanceUnit === 'seconds' ? 's' : 'samples'
          } | Min. prominentie: ${
            s.minProminence !== null ? fmt(s.minProminence) : 'geen'
          }`
        : 'Uitgeschakeld',
    intervalText: (min: string, max: string, dur: string, unit: string) =>
      `${min} tot ${max} (duur: ${dur} ${unit})`,
    rowFile: 'Bestandsnaam',
    rowInterval: 'Actief tijdsinterval',
    rowTimeline: 'Tijdlijn (X-as)',
    rowSignals: 'Signalen (Y-assen)',
    rowResultant: 'Resultante-definitie',
    rowPeaks: 'Piekdetectie',
    secKpi: "KPI's & beschrijvende statistieken",
    kpiPeaks: 'Aantal pieken',
    kpiFreq: 'Globale frequentie',
    kpiMeanSig: 'Gem. signaalwaarde',
    kpiMeanPeak: 'Gem. piekwaarde',
    statsHead: ['Reeks', 'Aantal', 'Gemiddelde', 'Mediaan', 'SD', 'Min', 'Max'],
    rowSignal: (lbl: string) => `Signaal (${lbl})`,
    rowDetectedPeaks: 'Gedetecteerde pieken',
    rowIntervals: (unit: string) => `Piek-tot-piek intervallen (${unit})`,
    secStability: 'Stabiliteit',
    na: 'n.v.t.',
    unitRatio: 'verhouding',
    stabilityHead: ['Uitkomstmaat', 'Toelichting', 'Waarde', 'Eenheid / Notatie'],
    descSd1: t.descSd1,
    descSd2: t.descSd2,
    descRatio: t.descRatio,
    descLyapunov: t.descLyapunov,
    stabilityCaption: t.stabilityCaption,
    stabilityNaNote:
      '* "n.v.t." geeft aan dat er binnen het actieve tijdsinterval onvoldoende pieken of cycli aanwezig zijn voor een betrouwbare berekening van deze uitkomstmaat.',
    stackedCaptionMulti: (n: number, min: string, max: string) =>
      `Gecombineerde weergave van ${n} gestapelde grafieken over het gedeelde tijdsinterval ${min} tot ${max}. Piekmarkers worden getoond op het actieve analysesignaal.`,
    stackedCaptionSingle: (lbl: string, min: string, max: string) =>
      `Lijngrafiek van ${lbl} over het tijdsinterval ${min} tot ${max}.`,
    stackedHeadingMulti: (n: number) => `Tijdreeksgrafieken (${n} gestapeld)`,
    stackedHeadingSingle: (lbl: string) => `Tijdreeksgrafiek - ${lbl}`,
    invertedShort: 'geïnverteerd x -1',
    cycleKeptExcluded: (kept: number, out: number) =>
      out > 0
        ? `${kept} behouden, ${out} uitgesloten als outlier`
        : `${kept} behouden cycli`,
    cycleCaption: (mode: string, outText: string, med: string, inv: boolean) =>
      `Weergave: ${mode}. ${outText}. Mediane cyclusduur: ${med}.${inv ? ' Gebaseerd op het geïnverteerde signaal (x -1).' : ''}`,
    cycleHeading: 'Cyclusanalyse (0-100%)',
    colorCycle: 'per cyclus',
    colorTime: 'tijdverloop',
    snap3DCaption: (x: string, y: string, z: string, m: string) =>
      `Momentopname van de 3D-trajectgrafiek (X: ${x}, Y: ${y}, Z: ${z}; kleurmodus: ${m}).`,
    snap3DHeading: '3D-grafiek (momentopname)',
    waterfallCaption: (lbl: string, kept: number) =>
      `Momentopname van het 3D-waterval-landschap (${lbl}, ${kept} cycli, genormaliseerde fase 0-100%).`,
    waterfallHeading: '3D-waterval (Cycli)',
    secPeaksList: 'Gedetecteerde piekwaarden',
    noPeaksMsg:
      'Er zijn geen pieken gedetecteerd met de huidige piekdetectie-instellingen binnen het actieve interval.',
    peaksDisabledMsg:
      'Piekdetectie is uitgeschakeld. Schakel piekdetectie in om piekwaarden op te nemen in het rapport.',
    truncatedMsg: (max: number, total: number) =>
      `In dit rapport worden de eerste ${max} van ${total} gedetecteerde pieken weergegeven. Gebruik de Excel-export voor de volledige lijst.`,
    peaksHead: (xLabel: string, yLabel: string) => [
      'Nr.',
      'Rij',
      `Tijdstip (${xLabel})`,
      `Waarde (${yLabel})`,
      'Richting',
      'Prominentie',
      'Interval',
    ],
    posWord: 'Positief',
    negWord: 'Negatief',
    filePrefix: 'rapport',
  };
}

/**
 * Converts Unicode math symbols to clean Latin-1/ASCII equivalents so built-in
 * Helvetica in jsPDF renders every character crisply without garbled glyphs.
 */
function pdfSafe(input: string): string {
  return input
    .replace(/−/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/×/g, 'x')
    .replace(/±/g, '+/-')
    .replace(/‖/g, '|')
    .replace(/√/g, 'sqrt')
    .replace(/²/g, '^2')
    .replace(/·/g, '|')
    .replace(/λₛ/g, 'lambda_s')
    .replace(/ₙ/g, 'n')
    .replace(/₊₁/g, '+1')
    .replace(/…/g, '...')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const internal = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return internal.lastAutoTable?.finalY ?? fallback;
}

function drawSectionHeading(doc: jsPDF, title: string, y: number): number {
  doc.setFillColor(...BRAND_PRIMARY);
  doc.rect(MARGIN_X, y, 2.2, 5.2, 'F');
  doc.setTextColor(...BRAND_PRIMARY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(pdfSafe(title), MARGIN_X + 4.2, y + 4);
  return y + 7.5;
}

function drawVisualCard(
  doc: jsPDF,
  currentY: number,
  heading: string,
  asset: CanvasJpegAsset,
  caption: string,
  maxImageHeight: number
): number {
  const innerPad = 3;
  const availW = CONTENT_W - innerPad * 2;
  const aspect = asset.width > 0 && asset.height > 0 ? asset.height / asset.width : 0.56;
  let drawW = availW;
  let drawH = drawW * aspect;
  if (drawH > maxImageHeight) {
    drawH = maxImageHeight;
    drawW = drawH / aspect;
  }

  const headingH = 7.5;
  const captionLines = doc.splitTextToSize(pdfSafe(caption), CONTENT_W - 2);
  const captionH = captionLines.length * 3.8 + 2;
  const totalBlockH = headingH + drawH + innerPad * 2 + captionH + 4;

  // Never slice a chart across a page boundary
  let y = currentY;
  if (y + totalBlockH > PAGE_BOTTOM) {
    doc.addPage();
    y = PAGE_TOP;
  }

  y = drawSectionHeading(doc, heading, y);

  // Clean bordered white frame around visual
  const boxH = drawH + innerPad * 2;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 1.8, 1.8, 'FD');

  const imgX = MARGIN_X + (CONTENT_W - drawW) / 2;
  doc.addImage(asset.dataUrl, 'JPEG', imgX, y + innerPad, drawW, drawH, undefined, 'FAST');

  y += boxH + 3.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(captionLines, MARGIN_X, y);

  return y + captionH + 4;
}

function addPageHeadersAndFooters(
  doc: jsPDF,
  appName: string,
  fileName: string,
  dateText: string,
  pageOf: (p: number, total: number) => string
): void {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Subtle accent stripe on continuation pages (page 1 has the full brand banner)
    if (p > 1) {
      doc.setFillColor(...BRAND_PRIMARY);
      doc.rect(0, 0, PAGE_W * 0.72, 1.8, 'F');
      doc.setFillColor(...BRAND_MAGENTA);
      doc.rect(PAGE_W * 0.72, 0, PAGE_W * 0.16, 1.8, 'F');
      doc.setFillColor(...BRAND_BLUE);
      doc.rect(PAGE_W * 0.88, 0, PAGE_W * 0.12, 1.8, 'F');
    }

    // Footer rule & text
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_H - 11.5, PAGE_W - MARGIN_X, PAGE_H - 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      pdfSafe(`${appName}  |  ${fileName}  |  ${dateText}`),
      MARGIN_X,
      PAGE_H - 7.5
    );
    doc.text(
      pageOf(p, totalPages),
      PAGE_W - MARGIN_X,
      PAGE_H - 7.5,
      { align: 'right' }
    );
  }
}

/**
 * Generates and downloads a complete, 100% client-side PDF analysis report
 * reusing the exact same offscreen canvas renderers as the JPG exports.
 */
export async function exportAnalysisReportPdf(
  options: ExportPdfReportOptions
): Promise<void> {
  // Yield briefly so the button's loading indicator paints cleanly before canvas rendering
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => window.setTimeout(resolve, 25));
  });

  const {
    fileName,
    sheetName,
    hasMultipleSheets,
    xLabel,
    xOriginalLabel,
    interval,
    isIndexMode,
    activeYLabel,
    activeYInverted,
    plotSummaries,
    stackedExportItems,
    vectorDefs,
    peakSettings,
    peakAnalysis,
    cycleAnalysis,
    cycleDisplayMode,
    poincareIntervals,
    lyapunovResult,
    snapshot3D,
    snapshot3DWaterfall,
    lang = 'nl',
  } = options;

  const copy = getPdfCopy(lang);
  const { locale } = copy;
  const fmtNum = (val: number | null | undefined): string => {
    if (val === null || val === undefined || !Number.isFinite(val)) return '-';
    return formatTooltipNumber(val, locale);
  };

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setProperties({
    title: pdfSafe(`${copy.appName} - ${activeYLabel}`),
    subject: pdfSafe(copy.subjectFor(fileName)),
    creator: copy.appName,
  });

  const now = new Date();
  const dateText = now.toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // ---------------------------------------------------------------------------
  // PAGE 1: Header Banner + Overview & Settings + KPIs + Stability
  // ---------------------------------------------------------------------------
  const bannerH = 26;
  doc.setFillColor(...BRAND_PRIMARY);
  doc.rect(0, 0, PAGE_W, bannerH, 'F');

  // Brand accent stripe directly below header
  doc.setFillColor(...BRAND_MAGENTA);
  doc.rect(0, bannerH, PAGE_W * 0.62, 1.5, 'F');
  doc.setFillColor(...BRAND_BLUE);
  doc.rect(PAGE_W * 0.62, bannerH, PAGE_W * 0.22, 1.5, 'F');
  doc.setFillColor(...BRAND_TEAL);
  doc.rect(PAGE_W * 0.84, bannerH, PAGE_W * 0.16, 1.5, 'F');

  const logoPng = renderBrandLogoPngDataUrl('onDark', 128);
  let titleOffsetX = MARGIN_X;
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', MARGIN_X, 5.2, 8.2, 8.2);
    titleOffsetX = MARGIN_X + 10.2;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(copy.appName, titleOffsetX, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(240, 232, 240);
  doc.text(pdfSafe(`${copy.reportTitle}  |  ${fileName}`), MARGIN_X, 18.5);

  doc.setFontSize(8.2);
  doc.setTextColor(235, 225, 235);
  doc.text(pdfSafe(`${copy.exportDate}: ${dateText}`), PAGE_W - MARGIN_X, 11.5, { align: 'right' });
  doc.text(
    pdfSafe(hasMultipleSheets ? `${copy.sheetLabel}: ${sheetName}` : copy.chartsCount(plotSummaries.length)),
    PAGE_W - MARGIN_X,
    18.5,
    { align: 'right' }
  );

  let y = bannerH + 9;

  // Section 1: Overview & settings
  y = drawSectionHeading(doc, copy.secOverview, y);

  const xRenamedNote =
    xOriginalLabel && xOriginalLabel !== xLabel
      ? `${xLabel} (${copy.origLabel(xOriginalLabel)})`
      : xLabel;

  const yLinesText = plotSummaries
    .map((p, idx) => {
      const parts: string[] = [];
      if (p.originalLabel && p.originalLabel !== p.label) {
        parts.push(copy.origShort(p.originalLabel));
      }
      if (p.inverted) parts.push(copy.invertedLabel);
      if (p.offset && p.offset !== 0) {
        parts.push(`offset ${p.offset > 0 ? '+' : ''}${fmtNum(p.offset)}`);
      }
      if (p.isActive) parts.push(copy.activeForAnalysis);
      const suffix = parts.length > 0 ? ` (${parts.join(', ')})` : '';
      return `${idx + 1}. ${p.label}${suffix}`;
    })
    .join('\n');

  const resultantText =
    vectorDefs.length > 0
      ? vectorDefs
          .map((v) => `${v.name}: ${v.formulaLabel} ${copy.ofWord} ${v.sources.join(', ')}`)
          .join('\n')
      : copy.noResultant;

  const peakParamsText = copy.peakParams(peakSettings, fmtNum);
  const intervalText = copy.intervalText(
    fmtNum(interval.min),
    fmtNum(interval.max),
    fmtNum(peakAnalysis.intervalDuration),
    isIndexMode ? 'samples' : 's'
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      cellPadding: 2.3,
      textColor: TEXT_DARK,
      lineColor: BORDER_COLOR,
      lineWidth: 0.2,
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', fillColor: SURFACE_LIGHT, textColor: BRAND_PRIMARY },
      1: { cellWidth: CONTENT_W - 46 },
    },
    body: [
      [copy.rowFile, pdfSafe(hasMultipleSheets ? `${fileName} (${copy.sheetLabel.toLowerCase()}: ${sheetName})` : fileName)],
      [copy.rowInterval, pdfSafe(intervalText)],
      [copy.rowTimeline, pdfSafe(xRenamedNote)],
      [copy.rowSignals, pdfSafe(yLinesText)],
      [copy.rowResultant, pdfSafe(resultantText)],
      [copy.rowPeaks, pdfSafe(peakParamsText)],
    ],
  });

  y = getLastTableY(doc, y + 36) + 7;

  // Section 2: KPIs & Statistics
  y = drawSectionHeading(doc, copy.secKpi, y);

  const kpis = [
    {
      label: copy.kpiPeaks,
      value: peakSettings.enabled ? String(peakAnalysis.peaks.length) : '-',
      accent: BRAND_MAGENTA,
    },
    {
      label: copy.kpiFreq,
      value:
        peakSettings.enabled && peakAnalysis.frequencyHz !== null
          ? `${fmtNum(peakAnalysis.frequencyHz)} Hz`
          : '-',
      accent: BRAND_TEAL,
    },
    {
      label: copy.kpiMeanSig,
      value: fmtNum(peakAnalysis.signalStats.mean),
      accent: BRAND_PRIMARY,
    },
    {
      label: copy.kpiMeanPeak,
      value: peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.mean) : '-',
      accent: BRAND_BLUE,
    },
  ];

  const kpiGap = 3.2;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiH = 16.5;
  kpis.forEach((kpi, idx) => {
    const x = MARGIN_X + idx * (kpiW + kpiGap);
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, kpiW, kpiH, 1.5, 1.5, 'FD');

    doc.setFillColor(...kpi.accent);
    doc.rect(x, y, kpiW, 1.2, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(pdfSafe(kpi.label), x + 3, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...TEXT_DARK);
    doc.text(pdfSafe(kpi.value), x + 3, y + 12.6);
  });

  y += kpiH + 4;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'striped',
    headStyles: {
      fillColor: BRAND_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.8,
      fontStyle: 'bold',
      cellPadding: 2.1,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2,
      textColor: TEXT_DARK,
      lineColor: BORDER_COLOR,
      lineWidth: 0.15,
    },
    alternateRowStyles: { fillColor: SURFACE_LIGHT },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold' },
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
    head: [copy.statsHead],
    body: [
      [
        pdfSafe(copy.rowSignal(activeYInverted ? `${activeYLabel} x -1` : activeYLabel)),
        String(peakAnalysis.signalStats.count),
        fmtNum(peakAnalysis.signalStats.mean),
        fmtNum(peakAnalysis.signalStats.median),
        fmtNum(peakAnalysis.signalStats.sd),
        fmtNum(peakAnalysis.signalStats.min),
        fmtNum(peakAnalysis.signalStats.max),
      ],
      [
        copy.rowDetectedPeaks,
        peakSettings.enabled ? String(peakAnalysis.peakStats.count) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.mean) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.median) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.sd) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.min) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.max) : '-',
      ],
      [
        pdfSafe(copy.rowIntervals(isIndexMode ? 'samples' : 's')),
        peakSettings.enabled ? String(peakAnalysis.intervalStats.count) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.intervalStats.mean) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.intervalStats.median) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.intervalStats.sd) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.intervalStats.min) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.intervalStats.max) : '-',
      ],
    ],
  });

  y = getLastTableY(doc, y + 26) + 7;

  // Section 3: Stability
  y = drawSectionHeading(doc, copy.secStability, y);

  const intervalUnit = isIndexMode ? 'samples' : 's';
  const fmtMetric = (v: number | null | undefined) =>
    v !== null && v !== undefined && Number.isFinite(v) ? formatTooltipNumber(v, locale) : copy.na;

  const stabilityRows = [
    ['SD1', copy.descSd1, fmtMetric(poincareIntervals.sd1), intervalUnit],
    ['SD2', copy.descSd2, fmtMetric(poincareIntervals.sd2), intervalUnit],
    ['SD1/SD2', copy.descRatio, fmtMetric(poincareIntervals.ratio), copy.unitRatio],
    [
      'Short-term Largest Lyapunov Exponent',
      copy.descLyapunov,
      fmtMetric(lyapunovResult.value),
      `lambda_s (${lyapunovResult.unit})`,
    ],
  ].map((row) => row.map(pdfSafe));

  const hasNA = stabilityRows.some((r) => r[2] === copy.na);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    headStyles: {
      fillColor: BRAND_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.8,
      fontStyle: 'bold',
      cellPadding: 2.1,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.6,
      cellPadding: 2.2,
      textColor: TEXT_DARK,
      lineColor: BORDER_COLOR,
      lineWidth: 0.15,
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold' },
      1: { cellWidth: CONTENT_W - 83 },
      2: { cellWidth: 21, halign: 'right', fontStyle: 'bold', textColor: BRAND_PRIMARY },
      3: { cellWidth: 24, textColor: TEXT_MUTED },
    },
    head: [copy.stabilityHead],
    body: stabilityRows,
  });

  y = getLastTableY(doc, y + 36) + 2.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...TEXT_MUTED);
  const stabilityCaption = doc.splitTextToSize(pdfSafe(copy.stabilityCaption), CONTENT_W);
  doc.text(stabilityCaption, MARGIN_X, y);
  y += stabilityCaption.length * 3.4 + 1.2;

  if (hasNA) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(...TEXT_MUTED);
    const footnote = doc.splitTextToSize(pdfSafe(copy.stabilityNaNote), CONTENT_W);
    doc.text(footnote, MARGIN_X, y);
    y += footnote.length * 3.3 + 2;
  }

  // ---------------------------------------------------------------------------
  // VISUALS: Stacked charts, Cycle chart (0-100%), 3D snapshots
  // ---------------------------------------------------------------------------
  doc.addPage();
  y = PAGE_TOP;

  // 1. Stacked time-series charts
  if (stackedExportItems.length > 0) {
    const subtitleParts = [fileName];
    if (hasMultipleSheets) subtitleParts.push(sheetName);
    const stackedTitle =
      stackedExportItems.length === 1
        ? stackedExportItems[0].inverted
          ? `${stackedExportItems[0].yLabel} (x -1)`
          : stackedExportItems[0].yLabel
        : stackedExportItems
            .map((e) => (e.inverted ? `${e.yLabel} (x -1)` : e.yLabel))
            .join(' | ');

    const stackedCanvas = renderStackedChartsCanvas({
      plots: stackedExportItems,
      xLabel,
      title: stackedTitle,
      subtitle: subtitleParts.join(' | '),
      interval,
      fileNameBase: copy.filePrefix,
      lang,
    });

    if (stackedCanvas) {
      const asset = canvasToJpegAsset(stackedCanvas, 0.92);
      const caption =
        stackedExportItems.length > 1
          ? copy.stackedCaptionMulti(
              stackedExportItems.length,
              fmtNum(interval.min),
              fmtNum(interval.max)
            )
          : copy.stackedCaptionSingle(
              activeYInverted ? `${activeYLabel} (${copy.invertedShort})` : activeYLabel,
              fmtNum(interval.min),
              fmtNum(interval.max)
            );
      y = drawVisualCard(
        doc,
        y,
        stackedExportItems.length > 1
          ? copy.stackedHeadingMulti(stackedExportItems.length)
          : copy.stackedHeadingSingle(activeYInverted ? `${activeYLabel} (x -1)` : activeYLabel),
        asset,
        caption,
        130
      );
    }
  }

  // 2. Cycle chart (0-100%)
  if (cycleAnalysis.keptCount > 0) {
    const cycleSubtitle = hasMultipleSheets ? `${fileName} | ${sheetName}` : fileName;
    const cycleCanvas = renderCycleChartCanvas({
      result: cycleAnalysis,
      displayMode: cycleDisplayMode,
      yLabel: activeYLabel,
      title: activeYLabel,
      subtitle: cycleSubtitle,
      fileNameBase: lang === 'en' ? 'cycles' : 'cycli',
      inverted: activeYInverted,
      lang,
    });

    if (cycleCanvas) {
      const asset = canvasToJpegAsset(cycleCanvas, 0.92);
      const outlierText = copy.cycleKeptExcluded(
        cycleAnalysis.keptCount,
        cycleAnalysis.outlierCount
      );
      const caption = copy.cycleCaption(
        copy.cycleModeLabel[cycleDisplayMode],
        outlierText,
        fmtNum(cycleAnalysis.medianDuration),
        activeYInverted
      );
      y = drawVisualCard(doc, y, copy.cycleHeading, asset, caption, 108);
    }
  }

  // 3. 3D trajectory snapshot (if available)
  if (snapshot3D) {
    const modeLabel = snapshot3D.colorMode === 'cycle' ? copy.colorCycle : copy.colorTime;
    const caption = copy.snap3DCaption(
      snapshot3D.xLabel,
      snapshot3D.yLabel,
      snapshot3D.zLabel,
      modeLabel
    );
    y = drawVisualCard(doc, y, copy.snap3DHeading, snapshot3D.asset, caption, 112);
  }

  // 4. 3D waterfall snapshot (if available)
  if (snapshot3DWaterfall) {
    const caption = copy.waterfallCaption(
      activeYInverted ? `${activeYLabel} (x -1)` : activeYLabel,
      cycleAnalysis.keptCount
    );
    y = drawVisualCard(doc, y, copy.waterfallHeading, snapshot3DWaterfall, caption, 112);
  }

  // ---------------------------------------------------------------------------
  // PEAK VALUES: Compact table (capped at MAX_PDF_PEAKS)
  // ---------------------------------------------------------------------------
  if (y + 52 > PAGE_BOTTOM) {
    doc.addPage();
    y = PAGE_TOP;
  } else {
    y += 3;
  }

  y = drawSectionHeading(doc, copy.secPeaksList, y);

  if (!peakSettings.enabled || peakAnalysis.peaks.length === 0) {
    doc.setFillColor(...SURFACE_TINT);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.2);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 13, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(...TEXT_DARK);
    doc.text(
      pdfSafe(peakSettings.enabled ? copy.noPeaksMsg : copy.peaksDisabledMsg),
      MARGIN_X + 4,
      y + 8
    );
  } else {
    const totalPeaks = peakAnalysis.peaks.length;
    const isTruncated = totalPeaks > MAX_PDF_PEAKS;
    const shownPeaks = isTruncated ? peakAnalysis.peaks.slice(0, MAX_PDF_PEAKS) : peakAnalysis.peaks;

    if (isTruncated) {
      doc.setFillColor(...SURFACE_TINT);
      doc.setDrawColor(...BRAND_MAGENTA);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, 10, 1.2, 1.2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...BRAND_PRIMARY);
      doc.text(
        pdfSafe(copy.truncatedMsg(MAX_PDF_PEAKS, totalPeaks)),
        MARGIN_X + 3,
        y + 6.2
      );
      y += 12.5;
    }

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, bottom: 16 },
      theme: 'striped',
      headStyles: {
        fillColor: BRAND_PRIMARY,
        textColor: [255, 255, 255],
        fontSize: 7.4,
        fontStyle: 'bold',
        cellPadding: 1.8,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: 1.5,
        textColor: TEXT_DARK,
        lineColor: BORDER_COLOR,
        lineWidth: 0.12,
      },
      alternateRowStyles: { fillColor: SURFACE_LIGHT },
      columnStyles: {
        0: { cellWidth: 12, halign: 'right' },
        1: { cellWidth: 16, halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { cellWidth: 20 },
        5: { halign: 'right' },
        6: { halign: 'right' },
      },
      head: [
        copy
          .peaksHead(xLabel, activeYInverted ? `${activeYLabel} x -1` : activeYLabel)
          .map(pdfSafe),
      ],
      body: shownPeaks.map((p) => [
        String(p.peakNumber),
        String(p.rowIndex),
        fmtNum(p.x),
        fmtNum(p.y),
        p.direction === 'positive' ? copy.posWord : copy.negWord,
        fmtNum(p.prominence),
        p.intervalFromPrev !== null ? fmtNum(p.intervalFromPrev) : '-',
      ]),
    });
  }

  addPageHeadersAndFooters(doc, copy.appName, fileName, dateText, copy.pageOf);

  const safeBase = sanitizeFileName(activeYLabel || fileName || copy.filePrefix);
  const safeStart = String(Number(interval.min.toFixed(2))).replace('.', '_');
  const safeEnd = String(Number(interval.max.toFixed(2))).replace('.', '_');
  doc.save(`${copy.filePrefix}_${safeBase}_${safeStart}-${safeEnd}.pdf`);
}
