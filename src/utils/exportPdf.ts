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

const DIRECTION_LABEL: Record<PeakSettings['direction'], string> = {
  positive: 'Positief',
  negative: 'Negatief',
  both: 'Beide (positief en negatief)',
};

const CYCLE_MODE_LABEL: Record<CycleDisplayMode, string> = {
  all: 'Alle cycli',
  summary: 'Gemiddelde +/- SD',
  both: 'Alle cycli + gemiddelde +/- SD',
};

const STABILITY_DESCRIPTIONS = {
  sd1: 'Meet de sterkte waarin opeenvolgende cycli van elkaar verschillen. Een hogere waarde betekent meer variatie tussen opeenvolgende cycli.',
  sd2: 'Meet de mate waarin de cycli over de gehele meetreeks variëren. Een hogere waarde betekent meer variatie gedurende de gehele meting.',
  ratio:
    'Geeft de verhouding weer tussen kortetermijn- en langetermijnvariabiliteit. Een hogere waarde wijst erop dat variatie tussen opvolgende cycli kleiner zijn dan de variatie van cycli die over de gehele meetreeks plaatsvindt.',
  lyapunov:
    'Geeft aan hoe snel kleine verschillen tussen vergelijkbare bewegingstrajecten groter worden. Hoe lager deze waarde, hoe hoger de lokale dynamische stabiliteit.',
};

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

function fmtNum(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  return formatTooltipNumber(val);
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

function addPageHeadersAndFooters(doc: jsPDF, fileName: string, dateText: string): void {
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
      pdfSafe(`Data-analyse  |  ${fileName}  |  ${dateText}`),
      MARGIN_X,
      PAGE_H - 7.5
    );
    doc.text(
      `Pagina ${p} van ${totalPages}`,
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
  } = options;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setProperties({
    title: pdfSafe(`Data-analyse - ${activeYLabel}`),
    subject: pdfSafe(`Analyserapport voor ${fileName}`),
    creator: 'Data-analyse',
  });

  const now = new Date();
  const dateText = now.toLocaleString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // ---------------------------------------------------------------------------
  // PAGINA 1: Header Banner + Overzicht & Instellingen + KPI's + Stabiliteit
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

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('Data-analyse', MARGIN_X, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(240, 232, 240);
  doc.text(pdfSafe(`Analyserapport  |  ${fileName}`), MARGIN_X, 18.5);

  doc.setFontSize(8.2);
  doc.setTextColor(235, 225, 235);
  doc.text(pdfSafe(`Exportdatum: ${dateText}`), PAGE_W - MARGIN_X, 11.5, { align: 'right' });
  doc.text(
    pdfSafe(hasMultipleSheets ? `Tabblad: ${sheetName}` : `${plotSummaries.length} grafiek(en)`),
    PAGE_W - MARGIN_X,
    18.5,
    { align: 'right' }
  );

  let y = bannerH + 9;

  // Section 1: Overzicht & Instellingen
  y = drawSectionHeading(doc, 'Overzicht & instellingen', y);

  const xRenamedNote =
    xOriginalLabel && xOriginalLabel !== xLabel
      ? `${xLabel} (oorspronkelijk: ${xOriginalLabel})`
      : xLabel;

  const yLinesText = plotSummaries
    .map((p, idx) => {
      const parts: string[] = [];
      if (p.originalLabel && p.originalLabel !== p.label) {
        parts.push(`oorspr. ${p.originalLabel}`);
      }
      if (p.inverted) parts.push('geïnverteerd x -1');
      if (p.offset && p.offset !== 0) {
        parts.push(`offset ${p.offset > 0 ? '+' : ''}${fmtNum(p.offset)}`);
      }
      if (p.isActive) parts.push('actief voor analyse');
      const suffix = parts.length > 0 ? ` (${parts.join(', ')})` : '';
      return `${idx + 1}. ${p.label}${suffix}`;
    })
    .join('\n');

  const resultantText =
    vectorDefs.length > 0
      ? vectorDefs
          .map((v) => `${v.name}: ${v.formulaLabel} van ${v.sources.join(', ')}`)
          .join('\n')
      : 'Geen resultante aangemaakt';

  const peakParamsText = peakSettings.enabled
    ? `Aan | Richting: ${DIRECTION_LABEL[peakSettings.direction]} | Min. hoogte: ${
        peakSettings.minHeight !== null ? fmtNum(peakSettings.minHeight) : 'geen'
      } | Min. afstand: ${fmtNum(peakSettings.minDistance)} ${
        peakSettings.minDistanceUnit === 'seconds' ? 's' : 'samples'
      } | Min. prominentie: ${
        peakSettings.minProminence !== null ? fmtNum(peakSettings.minProminence) : 'geen'
      }`
    : 'Uitgeschakeld';

  const intervalText = `${fmtNum(interval.min)} tot ${fmtNum(interval.max)} (duur: ${fmtNum(
    peakAnalysis.intervalDuration
  )} ${isIndexMode ? 'samples' : 's'})`;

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
      ['Bestandsnaam', pdfSafe(hasMultipleSheets ? `${fileName} (tabblad: ${sheetName})` : fileName)],
      ['Actief tijdsinterval', pdfSafe(intervalText)],
      ['Tijdlijn (X-as)', pdfSafe(xRenamedNote)],
      ['Signalen (Y-assen)', pdfSafe(yLinesText)],
      ['Resultante-definitie', pdfSafe(resultantText)],
      ['Piekdetectie', pdfSafe(peakParamsText)],
    ],
  });

  y = getLastTableY(doc, y + 36) + 7;

  // Section 2: KPI's & Statistieken
  y = drawSectionHeading(doc, "KPI's & beschrijvende statistieken", y);

  const kpis = [
    {
      label: 'Aantal pieken',
      value: peakSettings.enabled ? String(peakAnalysis.peaks.length) : '-',
      accent: BRAND_MAGENTA,
    },
    {
      label: 'Globale frequentie',
      value:
        peakSettings.enabled && peakAnalysis.frequencyHz !== null
          ? `${fmtNum(peakAnalysis.frequencyHz)} Hz`
          : '-',
      accent: BRAND_TEAL,
    },
    {
      label: 'Gem. signaalwaarde',
      value: fmtNum(peakAnalysis.signalStats.mean),
      accent: BRAND_PRIMARY,
    },
    {
      label: 'Gem. piekwaarde',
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
    head: [['Reeks', 'Aantal', 'Gemiddelde', 'Mediaan', 'SD', 'Min', 'Max']],
    body: [
      [
        pdfSafe(`Signaal (${activeYInverted ? `${activeYLabel} x -1` : activeYLabel})`),
        String(peakAnalysis.signalStats.count),
        fmtNum(peakAnalysis.signalStats.mean),
        fmtNum(peakAnalysis.signalStats.median),
        fmtNum(peakAnalysis.signalStats.sd),
        fmtNum(peakAnalysis.signalStats.min),
        fmtNum(peakAnalysis.signalStats.max),
      ],
      [
        'Gedetecteerde pieken',
        peakSettings.enabled ? String(peakAnalysis.peakStats.count) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.mean) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.median) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.sd) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.min) : '-',
        peakSettings.enabled ? fmtNum(peakAnalysis.peakStats.max) : '-',
      ],
      [
        pdfSafe(`Piek-tot-piek intervallen (${isIndexMode ? 'samples' : 's'})`),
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

  // Section 3: Stabiliteit
  y = drawSectionHeading(doc, 'Stabiliteit', y);

  const intervalUnit = isIndexMode ? 'samples' : 's';
  const fmtMetric = (v: number | null | undefined) =>
    v !== null && v !== undefined && Number.isFinite(v) ? formatTooltipNumber(v) : 'n.v.t.';

  const stabilityRows = [
    ['SD1', STABILITY_DESCRIPTIONS.sd1, fmtMetric(poincareIntervals.sd1), intervalUnit],
    ['SD2', STABILITY_DESCRIPTIONS.sd2, fmtMetric(poincareIntervals.sd2), intervalUnit],
    ['SD1/SD2', STABILITY_DESCRIPTIONS.ratio, fmtMetric(poincareIntervals.ratio), 'verhouding'],
    [
      'Short-term Largest Lyapunov Exponent',
      STABILITY_DESCRIPTIONS.lyapunov,
      fmtMetric(lyapunovResult.value),
      `lambda_s (${lyapunovResult.unit})`,
    ],
  ].map((row) => row.map(pdfSafe));

  const hasNA = stabilityRows.some((r) => r[2] === 'n.v.t.');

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
    head: [['Uitkomstmaat', 'Toelichting', 'Waarde', 'Eenheid / Notatie']],
    body: stabilityRows,
  });

  y = getLastTableY(doc, y + 36) + 2.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...TEXT_MUTED);
  const stabilityCaption = doc.splitTextToSize(
    pdfSafe(
      'De tabel toont SD1, SD2 en SD1/SD2 op basis van de Poincaré-intervallen en de Short-term Largest Lyapunov Exponent (Rosenstein-schatting) op het actieve tijdsinterval.'
    ),
    CONTENT_W
  );
  doc.text(stabilityCaption, MARGIN_X, y);
  y += stabilityCaption.length * 3.4 + 1.2;

  if (hasNA) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(...TEXT_MUTED);
    const footnote = doc.splitTextToSize(
      pdfSafe(
        '* "n.v.t." geeft aan dat er binnen het actieve tijdsinterval onvoldoende pieken of cycli aanwezig zijn voor een betrouwbare berekening van deze uitkomstmaat.'
      ),
      CONTENT_W
    );
    doc.text(footnote, MARGIN_X, y);
    y += footnote.length * 3.3 + 2;
  }

  // ---------------------------------------------------------------------------
  // VISUALS: Gestapelde grafieken, Cyclusgrafiek (0-100%), 3D-snapshot
  // (Always placed whole without slicing across page boundaries)
  // ---------------------------------------------------------------------------
  doc.addPage();
  y = PAGE_TOP;

  // 1. Gestapelde tijdreeksgrafieken (exact same renderer as JPG export)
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
      fileNameBase: 'rapport',
    });

    if (stackedCanvas) {
      const asset = canvasToJpegAsset(stackedCanvas, 0.92);
      const caption =
        stackedExportItems.length > 1
          ? `Gecombineerde weergave van ${stackedExportItems.length} gestapelde grafieken over het gedeelde tijdsinterval ${fmtNum(
              interval.min
            )} tot ${fmtNum(interval.max)}. Piekmarkers worden getoond op het actieve analysesignaal.`
          : `Lijngrafiek van ${
              activeYInverted ? `${activeYLabel} (geïnverteerd x -1)` : activeYLabel
            } over het tijdsinterval ${fmtNum(interval.min)} tot ${fmtNum(interval.max)}.`;
      y = drawVisualCard(
        doc,
        y,
        stackedExportItems.length > 1
          ? `Tijdreeksgrafieken (${stackedExportItems.length} gestapeld)`
          : `Tijdreeksgrafiek - ${activeYInverted ? `${activeYLabel} (x -1)` : activeYLabel}`,
        asset,
        caption,
        130
      );
    }
  }

  // 2. Cyclusgrafiek (0-100%)
  if (cycleAnalysis.keptCount > 0) {
    const cycleSubtitle = hasMultipleSheets ? `${fileName} | ${sheetName}` : fileName;
    const cycleCanvas = renderCycleChartCanvas({
      result: cycleAnalysis,
      displayMode: cycleDisplayMode,
      yLabel: activeYLabel,
      title: activeYLabel,
      subtitle: cycleSubtitle,
      fileNameBase: 'cycli',
      inverted: activeYInverted,
    });

    if (cycleCanvas) {
      const asset = canvasToJpegAsset(cycleCanvas, 0.92);
      const outlierText =
        cycleAnalysis.outlierCount > 0
          ? `${cycleAnalysis.keptCount} behouden, ${cycleAnalysis.outlierCount} uitgesloten als outlier`
          : `${cycleAnalysis.keptCount} behouden cycli`;
      const caption = `Weergave: ${CYCLE_MODE_LABEL[cycleDisplayMode]}. ${outlierText}. Mediane cyclusduur: ${fmtNum(
        cycleAnalysis.medianDuration
      )}.${activeYInverted ? ' Gebaseerd op het geïnverteerde signaal (x -1).' : ''}`;
      y = drawVisualCard(doc, y, 'Cyclusanalyse (0-100%)', asset, caption, 108);
    }
  }

  // 3. 3D-grafiek snapshot (Traject, indien beschikbaar)
  if (snapshot3D) {
    const modeLabel = snapshot3D.colorMode === 'cycle' ? 'per cyclus' : 'tijdverloop';
    const caption = `Momentopname van de 3D-trajectgrafiek (X: ${snapshot3D.xLabel}, Y: ${snapshot3D.yLabel}, Z: ${snapshot3D.zLabel}; kleurmodus: ${modeLabel}).`;
    y = drawVisualCard(doc, y, '3D-grafiek (momentopname)', snapshot3D.asset, caption, 112);
  }

  // 4. 3D-waterval snapshot (Cycli 3D Waterval, indien bezocht/vastgelegd)
  if (snapshot3DWaterfall) {
    const caption = `Momentopname van het 3D-waterval-landschap (${
      activeYInverted ? `${activeYLabel} (x -1)` : activeYLabel
    }, ${cycleAnalysis.keptCount} cycli, genormaliseerde fase 0-100%).`;
    y = drawVisualCard(
      doc,
      y,
      '3D-waterval (Cycli)',
      snapshot3DWaterfall,
      caption,
      112
    );
  }

  // ---------------------------------------------------------------------------
  // PIEKWAARDEN: Compacte tabel (begrensd op MAX_PDF_PEAKS + verwijzing Excel)
  // ---------------------------------------------------------------------------
  if (y + 52 > PAGE_BOTTOM) {
    doc.addPage();
    y = PAGE_TOP;
  } else {
    y += 3;
  }

  y = drawSectionHeading(doc, 'Gedetecteerde piekwaarden', y);

  if (!peakSettings.enabled || peakAnalysis.peaks.length === 0) {
    doc.setFillColor(...SURFACE_TINT);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.2);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 13, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(...TEXT_DARK);
    doc.text(
      pdfSafe(
        peakSettings.enabled
          ? 'Er zijn geen pieken gedetecteerd met de huidige piekdetectie-instellingen binnen het actieve interval.'
          : 'Piekdetectie is uitgeschakeld. Schakel piekdetectie in om piekwaarden op te nemen in het rapport.'
      ),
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
        pdfSafe(
          `In dit rapport worden de eerste ${MAX_PDF_PEAKS} van ${totalPeaks} gedetecteerde pieken weergegeven. Gebruik de Excel-export in het tabblad "Pieken & Statistieken" voor de volledige lijst.`
        ),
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
        [
          'Nr.',
          'Rij',
          pdfSafe(`Tijdstip (${xLabel})`),
          pdfSafe(`Waarde (${activeYInverted ? `${activeYLabel} x -1` : activeYLabel})`),
          'Richting',
          'Prominentie',
          'Interval',
        ],
      ],
      body: shownPeaks.map((p) => [
        String(p.peakNumber),
        String(p.rowIndex),
        fmtNum(p.x),
        fmtNum(p.y),
        p.direction === 'positive' ? 'Positief' : 'Negatief',
        fmtNum(p.prominence),
        p.intervalFromPrev !== null ? fmtNum(p.intervalFromPrev) : '-',
      ]),
    });
  }

  addPageHeadersAndFooters(doc, fileName, dateText);

  const safeBase = sanitizeFileName(activeYLabel || fileName || 'rapport');
  const safeStart = String(Number(interval.min.toFixed(2))).replace('.', '_');
  const safeEnd = String(Number(interval.max.toFixed(2))).replace('.', '_');
  doc.save(`rapport_${safeBase}_${safeStart}-${safeEnd}.pdf`);
}
