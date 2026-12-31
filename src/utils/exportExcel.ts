import ExcelJS from 'exceljs';
import {
  ColumnMeta,
  CycleAnalysisResult,
  IntervalRange,
  LyapunovResult,
  PeakAnalysisResult,
  PeakSettings,
  PoincareResult,
  ROW_INDEX_ID,
} from '../types/data';
import { renderBrandLogoPngDataUrl } from './brandLogo';
import { AppLang, TRANSLATIONS } from './i18n';
import { sanitizeFileName } from './numberFormat';

export interface ExcelPlotSummaryItem {
  colId: string;
  label: string;
  originalLabel?: string;
  inverted: boolean;
  offset?: number;
  isActive: boolean;
}

export interface ExcelVectorDefinition {
  name: string;
  formulaLabel: string;
  sources: string[];
}

export interface ExportExcelOptions {
  fileName: string;
  sheetName: string;
  hasMultipleSheets: boolean;
  xColId: string;
  xLabel: string;
  xOriginalLabel?: string;
  xValues: (number | null)[] | null;
  rowCount: number;
  allColumns: ColumnMeta[];
  yLabel: string;
  inverted: boolean;
  interval: IntervalRange;
  isIndexMode: boolean;
  plotSummaries: ExcelPlotSummaryItem[];
  vectorDefs: ExcelVectorDefinition[];
  peakSettings: PeakSettings;
  analysis: PeakAnalysisResult;
  cycleAnalysis: CycleAnalysisResult;
  poincareIntervals: PoincareResult;
  poincareAmplitudes: PoincareResult;
  lyapunovResult: LyapunovResult;
  lang?: AppLang;
}

// App brand palette (ARGB hex without '#' for ExcelJS)
const C_PRIMARY = 'FF663366';
const C_MAGENTA = 'FFE5007D';
const C_BLUE = 'FF0076E0';
const C_TEAL = 'FF008387';
const C_GREEN = 'FF339933';
const C_TINT = 'FFF5EDF5';
const C_ZEBRA = 'FFF8F9FB';
const C_BLUE_TINT = 'FFEBF4FD';
const C_BORDER = 'FFD8DEE6';
const C_BORDER_STRONG = 'FF663366';
const C_WHITE = 'FFFFFFFF';
const C_TEXT = 'FF1E293B';
const C_MUTED = 'FF64748B';

const FONT_NAME = 'Calibri';

const THIN_BORDER: Partial<ExcelJS.Border> = {
  style: 'thin',
  color: { argb: C_BORDER },
};

const ALL_THIN_BORDERS: Partial<ExcelJS.Borders> = {
  top: THIN_BORDER,
  left: THIN_BORDER,
  bottom: THIN_BORDER,
  right: THIN_BORDER,
};

const SECTION_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: C_BORDER } },
  left: { style: 'medium', color: { argb: C_BORDER_STRONG } },
  bottom: { style: 'thin', color: { argb: C_BORDER_STRONG } },
  right: { style: 'thin', color: { argb: C_BORDER } },
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: C_PRIMARY } },
  left: { style: 'thin', color: { argb: 'FF844D84' } },
  bottom: { style: 'medium', color: { argb: C_MAGENTA } },
  right: { style: 'thin', color: { argb: 'FF844D84' } },
};

const BLUE_HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: C_BLUE } },
  left: { style: 'thin', color: { argb: 'FF3A94E8' } },
  bottom: { style: 'medium', color: { argb: C_TEAL } },
  right: { style: 'thin', color: { argb: 'FF3A94E8' } },
};

function getExcelCopy(lang: AppLang) {
  const t = TRANSLATIONS[lang];
  if (lang === 'en') {
    return {
      locale: 'en-US',
      appName: 'Data Analysis',
      wbComments: 'Multi-tab analysis report exported from Data Analysis',
      defaultSheet: 'Sheet',
      defaultCol: (letter: string) => `Column ${letter}`,
      dupColSuffix: (letter: string) => `column ${letter}`,
      sheets: {
        summary: 'Summary',
        numeric: 'Numeric_Data',
        peaks: 'Peaks',
        cycles: 'Cycles_0_100',
        stability: 'Stability',
      },
      directionLabel: {
        positive: 'Positive',
        negative: 'Negative',
        both: 'Both (positive and negative)',
      } as Record<PeakSettings['direction'], string>,
      summaryBanner: 'DATA ANALYSIS — SUMMARY & SETTINGS',
      summarySubtitle: (f: string, dt: string) => `Source file: ${f}  |  Export date: ${dt}`,
      exportDate: 'Export date',
      sourceFile: 'Source file',
      intervalStart: 'Time interval start',
      intervalEnd: 'Time interval end',
      intervalDuration: (unit: string) => `Interval duration (${unit})`,
      timelineAxis: 'Timeline (X-axis)',
      origPrefix: (s: string) => `original: ${s}`,
      yes: 'Yes',
      yesInv: 'Yes (× −1)',
      no: 'No',
      none: 'None',
      na: 'N/A',
      enabled: 'Enabled',
      disabled: 'Disabled',
      secPlots: 'ACTIVE CHARTS & SIGNAL INVERSIONS',
      plotCols: ['Chart no.', 'Display name', 'Original name', 'Signal inversion', 'Offset', 'Active for analysis'],
      secResultants: 'RESULTANT DEFINITIONS',
      resultantCols: ['Name', 'Formula', 'Source columns'],
      status: 'Status',
      noResultant: 'No resultant created',
      secPeakSettings: 'PEAK DETECTION SETTINGS',
      peakDirection: 'Peak direction',
      minPeakHeight: 'Minimum peak height',
      minDistance: 'Minimum distance',
      minProminence: 'Minimum prominence',
      secSignalStats: 'SIGNAL STATISTICS (ACTIVE INTERVAL)',
      activeSignal: 'Active signal',
      pointCount: 'Number of data points',
      mean: 'Mean',
      median: 'Median',
      sd: 'Standard deviation (SD)',
      min: 'Minimum',
      max: 'Maximum',
      secPeakStats: 'PEAK STATISTICS',
      peakCount: 'Peak count',
      globalFreq: 'Global frequency (Hz)',
      meanPeak: 'Mean peak value',
      medianPeak: 'Median peak value',
      sdPeak: 'SD peak value',
      minPeak: 'Minimum peak value',
      maxPeak: 'Maximum peak value',
      secIntervalStats: 'PEAK-TO-PEAK INTERVALS',
      intervalCount: 'Interval count',
      meanInterval: 'Mean interval',
      medianInterval: 'Median interval',
      sdInterval: 'SD interval',
      minInterval: 'Minimum interval',
      maxInterval: 'Maximum interval',
      secCycles: 'CYCLE ANALYSIS (0–100%)',
      keptCycles: 'Kept cycles',
      excludedOutliers: 'Excluded outliers',
      medianCycleDur: 'Median cycle duration',
      excludedCycleList: 'Excluded outlier cycles',
      cycleLabel: (idx: number) => `Cycle ${idx}`,
      cycleDurNote: (idx: number, dur: number) => `Cycle ${idx} (duration ${dur})`,
      secStability: 'STABILITY (POINCARÉ INTERVALS & LYAPUNOV)',
      stabilityCols: ['Metric', 'Value', 'Unit / Notation', 'Description'],
      unitRatio: 'ratio',
      descSd1: t.descSd1,
      descSd2: t.descSd2,
      descRatio: t.descRatio,
      descLyapunov: t.descLyapunov,
      rowIndexHeader: 'Row_index',
      peakHeaders: (xLabel: string, yDisplay: string) => [
        'Peak_no',
        'Row_index',
        `Time (${xLabel})`,
        `Peak value (${yDisplay})`,
        'Direction',
        'Prominence',
        'Interval_prev_peak',
      ],
      posWord: 'Positive',
      negWord: 'Negative',
      cycleHeaders: [
        'Cycle (%)',
        'Mean',
        'SD',
        'Mean + SD',
        'Mean - SD',
      ],
      outlierTag: 'outlier',
      stabGroupIntervals: (unit: string) => `Poincaré Intervals (${unit})`,
      stabGroupAmps: (yDisplay: string) => `Poincaré Peak Amplitudes (${yDisplay})`,
      stabHeaders: (unit: string, yDisplay: string) => [
        'Point_no',
        `I_n (${unit})`,
        `I_n+1 (${unit})`,
        'Identity_line_Y',
        '',
        'Point_no_amp',
        `A_n (${yDisplay})`,
        `A_n+1 (${yDisplay})`,
        'Identity_line_Y_amp',
      ],
      filePrefix: 'data_analysis',
      defaultSignal: 'signal',
    };
  }

  return {
    locale: 'nl-NL',
    appName: 'Data-analyse',
    wbComments: 'Multi-tab analyserapport geëxporteerd vanuit Data-analyse',
    defaultSheet: 'Blad',
    defaultCol: (letter: string) => `Kolom ${letter}`,
    dupColSuffix: (letter: string) => `kolom ${letter}`,
    sheets: {
      summary: 'Samenvatting',
      numeric: 'Numerieke_Data',
      peaks: 'Pieken',
      cycles: 'Cycli_0_100',
      stability: 'Stabiliteit',
    },
    directionLabel: {
      positive: 'Positief',
      negative: 'Negatief',
      both: 'Beide (positief en negatief)',
    } as Record<PeakSettings['direction'], string>,
    summaryBanner: 'DATA-ANALYSE — SAMENVATTING & INSTELLINGEN',
    summarySubtitle: (f: string, dt: string) => `Bronbestand: ${f}  |  Exportdatum: ${dt}`,
    exportDate: 'Exportdatum',
    sourceFile: 'Bronbestand',
    intervalStart: 'Tijdsinterval start',
    intervalEnd: 'Tijdsinterval eind',
    intervalDuration: (unit: string) => `Intervalduur (${unit})`,
    timelineAxis: 'Tijdlijn (X-as)',
    origPrefix: (s: string) => `oorspronkelijk: ${s}`,
    yes: 'Ja',
    yesInv: 'Ja (× −1)',
    no: 'Nee',
    none: 'Geen',
    na: 'n.v.t.',
    enabled: 'Ingeschakeld',
    disabled: 'Uitgeschakeld',
    secPlots: 'ACTIEVE GRAFIEKEN & SIGNAALINVERSIES',
    plotCols: ['Grafiek nr.', 'Weergavenaam', 'Oorspronkelijke naam', 'Signaalinversie', 'Offset', 'Actief voor analyse'],
    secResultants: 'RESULTANTE-DEFINITIES',
    resultantCols: ['Naam', 'Formule', 'Bronkolommen'],
    status: 'Status',
    noResultant: 'Geen resultante aangemaakt',
    secPeakSettings: 'PIEKDETECTIE-INSTELLINGEN',
    peakDirection: 'Piekrichting',
    minPeakHeight: 'Minimale piekhoogte',
    minDistance: 'Minimale afstand',
    minProminence: 'Minimale prominentie',
    secSignalStats: 'SIGNAALSTATISTIEKEN (ACTIEF INTERVAL)',
    activeSignal: 'Actief signaal',
    pointCount: 'Aantal meetpunten',
    mean: 'Gemiddelde',
    median: 'Mediaan',
    sd: 'Standaarddeviatie (SD)',
    min: 'Minimum',
    max: 'Maximum',
    secPeakStats: 'PIEKSTATISTIEKEN',
    peakCount: 'Aantal pieken',
    globalFreq: 'Globale frequentie (Hz)',
    meanPeak: 'Gemiddelde piekwaarde',
    medianPeak: 'Mediaan piekwaarde',
    sdPeak: 'SD piekwaarde',
    minPeak: 'Minimum piekwaarde',
    maxPeak: 'Maximum piekwaarde',
    secIntervalStats: 'PIEK-TOT-PIEK INTERVALLEN',
    intervalCount: 'Aantal intervallen',
    meanInterval: 'Gemiddeld interval',
    medianInterval: 'Mediaan interval',
    sdInterval: 'SD interval',
    minInterval: 'Minimum interval',
    maxInterval: 'Maximum interval',
    secCycles: 'CYCLUSANALYSE (0–100%)',
    keptCycles: 'Behouden cycli',
    excludedOutliers: 'Uitgesloten outliers',
    medianCycleDur: 'Mediane cyclusduur',
    excludedCycleList: 'Uitgesloten outlier-cycli',
    cycleLabel: (idx: number) => `Cyclus ${idx}`,
    cycleDurNote: (idx: number, dur: number) => `Cyclus ${idx} (duur ${dur})`,
    secStability: 'STABILITEIT (POINCARÉ-INTERVALLEN & LYAPUNOV)',
    stabilityCols: ['Uitkomstmaat', 'Waarde', 'Eenheid / Notatie', 'Toelichting'],
    unitRatio: 'verhouding',
    descSd1: t.descSd1,
    descSd2: t.descSd2,
    descRatio: t.descRatio,
    descLyapunov: t.descLyapunov,
    rowIndexHeader: 'Rij_index',
    peakHeaders: (xLabel: string, yDisplay: string) => [
      'Piek_nr',
      'Rij_index',
      `Tijdstip (${xLabel})`,
      `Piekwaarde (${yDisplay})`,
      'Richting',
      'Prominentie',
      'Interval_vorige_piek',
    ],
    posWord: 'Positief',
    negWord: 'Negatief',
    cycleHeaders: [
      'Cyclus (%)',
      'Gemiddelde',
      'SD',
      'Gemiddelde + SD',
      'Gemiddelde - SD',
    ],
    outlierTag: 'outlier',
    stabGroupIntervals: (unit: string) => `Poincaré-intervallen (${unit})`,
    stabGroupAmps: (yDisplay: string) => `Poincaré-piekamplitudes (${yDisplay})`,
    stabHeaders: (unit: string, yDisplay: string) => [
      'Punt_nr',
      `I_n (${unit})`,
      `I_n+1 (${unit})`,
      'Identiteitslijn_Y',
      '',
      'Punt_nr_amp',
      `A_n (${yDisplay})`,
      `A_n+1 (${yDisplay})`,
      'Identiteitslijn_Y_amp',
    ],
    filePrefix: 'data_analyse',
    defaultSignal: 'signaal',
  };
}

/**
 * Ensures an Excel worksheet name is valid: max 31 chars and no \ / ? * [ ] :
 */
function safeSheetName(raw: string, fallback = 'Sheet'): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, '_').trim();
  return (cleaned || fallback).slice(0, 31);
}

/**
 * Produces a strictly unique header string while preserving the original header text.
 */
function makeUniqueHeader(
  baseHeader: string,
  letter: string,
  used: Set<string>,
  defaultCol: (l: string) => string,
  dupColSuffix: (l: string) => string
): string {
  const trimmed = baseHeader.trim() || defaultCol(letter);
  if (!used.has(trimmed)) {
    used.add(trimmed);
    return trimmed;
  }
  const withLetter = letter ? `${trimmed} (${dupColSuffix(letter)})` : `${trimmed} (2)`;
  if (!used.has(withLetter)) {
    used.add(withLetter);
    return withLetter;
  }
  let counter = 2;
  while (used.has(`${trimmed} (${counter})`)) {
    counter++;
  }
  const numbered = `${trimmed} (${counter})`;
  used.add(numbered);
  return numbered;
}

function roundNum(val: number | null | undefined, digits = 6): number | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const factor = 10 ** digits;
  const rounded = Math.round(val * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

function invertVal(val: number | null): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  return val === 0 ? 0 : -val;
}

/** Estimates wrapped line count for clean Excel row heights */
function estimateWrappedHeight(text: string, colWidthChars: number, lineHeight = 14.5): number {
  if (!text) return 20;
  const usableChars = Math.max(12, Math.floor(colWidthChars * 1.05));
  const paragraphs = text.split('\n');
  let lines = 0;
  for (const p of paragraphs) {
    lines += Math.max(1, Math.ceil(p.length / usableChars));
  }
  return Math.max(20, lines * lineHeight + 8);
}

/** Applies solid fill color to an Excel cell */
function setFill(cell: ExcelJS.Cell, argb: string): void {
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

/**
 * Computes generous column widths from header + sampled data values with min/max clamps.
 */
function autoFitColumns(
  ws: ExcelJS.Worksheet,
  colCount: number,
  options?: {
    startRow?: number;
    minWidth?: number;
    maxWidth?: number;
    padding?: number;
    skipCols?: Set<number>;
  }
): void {
  const startRow = options?.startRow ?? 1;
  const minWidth = options?.minWidth ?? 12;
  const maxWidth = options?.maxWidth ?? 38;
  const padding = options?.padding ?? 4;
  const skipCols = options?.skipCols;
  const sampleLimit = Math.min(ws.rowCount, startRow + 250);

  for (let c = 1; c <= colCount; c++) {
    if (skipCols?.has(c)) continue;
    let longest = 0;
    for (let r = startRow; r <= sampleLimit; r++) {
      const val = ws.getRow(r).getCell(c).value;
      if (val === null || val === undefined) continue;
      let text = '';
      if (typeof val === 'number') {
        text = Number.isInteger(val) ? String(val) : val.toFixed(4);
      } else {
        text = String(val);
      }
      if (text.length > longest) longest = text.length;
    }
    const width = Math.max(minWidth, Math.min(maxWidth, longest + padding));
    ws.getColumn(c).width = width;
  }
}

/**
 * Exports the complete active analysis as a styled, 5-tab client-side .xlsx workbook via ExcelJS.
 * All visual styling follows the app palette (#663366, #E5007D, #0076E0, #008387, #339933).
 */
export async function exportAnalysisToExcel(options: ExportExcelOptions): Promise<void> {
  // Yield briefly so the UI loading indicator paints cleanly before workbook serialization
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => window.setTimeout(resolve, 25));
  });

  const {
    fileName,
    xColId,
    xLabel,
    xOriginalLabel,
    xValues,
    rowCount,
    allColumns,
    yLabel,
    inverted,
    interval,
    isIndexMode,
    plotSummaries,
    vectorDefs,
    peakSettings,
    analysis,
    cycleAnalysis,
    poincareIntervals,
    poincareAmplitudes,
    lyapunovResult,
    lang = 'nl',
  } = options;

  const copy = getExcelCopy(lang);
  const yDisplayLabel = inverted ? `${yLabel} (× −1)` : yLabel;
  const intervalUnit = isIndexMode ? 'samples' : 's';
  const exportDate = new Date().toLocaleString(copy.locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const wb = new ExcelJS.Workbook();
  wb.creator = copy.appName;
  wb.title = `${copy.appName} — ${yDisplayLabel}`;
  wb.description = copy.wbComments;
  wb.created = new Date();

  // ===========================================================================
  // TAB 1: Samenvatting / Summary
  // ===========================================================================
  const wsSummary = wb.addWorksheet(safeSheetName(copy.sheets.summary, copy.defaultSheet), {
    properties: { tabColor: { argb: C_PRIMARY } },
    views: [{ showGridLines: false }],
  });

  // Explicit column widths tailored for Summary layout (A..F)
  const SUMMARY_COL_WIDTHS = [32, 24, 24, 20, 16, 22];
  // Column D is wide enough when holding stability description? Even better: merge D:F for description!
  // Total D+E+F width = 20 + 16 + 22 = 58 chars — crisp and balanced with zero overflow!
  SUMMARY_COL_WIDTHS.forEach((w, idx) => {
    wsSummary.getColumn(idx + 1).width = w;
  });

  const SUMMARY_TOTAL_COLS = 6;
  let curRow = 1;

  // Title banner with brand cyclone logo
  const logoPngUrl = renderBrandLogoPngDataUrl('onDark', 96);
  const logoBase64 = logoPngUrl ? logoPngUrl.replace(/^data:image\/png;base64,/, '') : null;

  wsSummary.mergeCells(curRow, 1, curRow, SUMMARY_TOTAL_COLS);
  const bannerCell = wsSummary.getCell(curRow, 1);
  bannerCell.value = copy.summaryBanner;
  bannerCell.font = { name: FONT_NAME, size: 15, bold: true, color: { argb: C_WHITE } };
  bannerCell.alignment = {
    vertical: 'middle',
    horizontal: 'left',
    indent: logoBase64 ? 5 : 1,
  };
  for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
    setFill(wsSummary.getCell(curRow, c), C_PRIMARY);
  }
  wsSummary.getRow(curRow).height = 32;
  if (logoBase64) {
    const logoImgId = wb.addImage({
      base64: logoBase64,
      extension: 'png',
    });
    wsSummary.addImage(logoImgId, {
      tl: { col: 0.08, row: curRow - 1 + 0.19 },
      ext: { width: 26, height: 26 },
      editAs: 'oneCell',
    });
  }
  curRow++;

  // Subtitle row under banner
  wsSummary.mergeCells(curRow, 1, curRow, SUMMARY_TOTAL_COLS);
  const subCell = wsSummary.getCell(curRow, 1);
  subCell.value = copy.summarySubtitle(fileName, exportDate);
  subCell.font = { name: FONT_NAME, size: 9.5, italic: false, color: { argb: 'FFF0E8F0' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
    setFill(wsSummary.getCell(curRow, c), C_PRIMARY);
  }
  wsSummary.getRow(curRow).height = 19;
  curRow++;

  // Brand accent stripe (magenta | blue | teal)
  const stripeColors = [C_MAGENTA, C_MAGENTA, C_MAGENTA, C_BLUE, C_BLUE, C_TEAL];
  for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
    setFill(wsSummary.getCell(curRow, c), stripeColors[c - 1]);
  }
  wsSummary.getRow(curRow).height = 4.5;
  curRow++;

  // Blank spacer
  wsSummary.getRow(curRow).height = 10;
  curRow++;

  const addSectionHeader = (title: string) => {
    wsSummary.mergeCells(curRow, 1, curRow, SUMMARY_TOTAL_COLS);
    const cell = wsSummary.getCell(curRow, 1);
    cell.value = title;
    cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: C_PRIMARY } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
      const cc = wsSummary.getCell(curRow, c);
      setFill(cc, C_TINT);
      cc.border = {
        top: SECTION_BORDER.top,
        bottom: SECTION_BORDER.bottom,
        left: c === 1 ? SECTION_BORDER.left : undefined,
        right: c === SUMMARY_TOTAL_COLS ? SECTION_BORDER.right : undefined,
      };
    }
    wsSummary.getRow(curRow).height = 23;
    curRow++;
  };

  let kvStripe = 0;
  const addKeyValueRow = (label: string, value: string | number | null, numFmt?: string) => {
    const row = wsSummary.getRow(curRow);
    const bg = kvStripe % 2 === 1 ? C_ZEBRA : C_WHITE;
    kvStripe++;

    const labelCell = row.getCell(1);
    labelCell.value = label;
    labelCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C_PRIMARY } };
    labelCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
    setFill(labelCell, C_ZEBRA);
    labelCell.border = ALL_THIN_BORDERS;

    wsSummary.mergeCells(curRow, 2, curRow, SUMMARY_TOTAL_COLS);
    const valCell = row.getCell(2);
    valCell.value = value ?? '';
    const isNum = typeof value === 'number';
    valCell.font = { name: FONT_NAME, size: 10, color: { argb: C_TEXT } };
    valCell.alignment = {
      vertical: 'middle',
      horizontal: isNum ? 'left' : 'left',
      indent: 1,
      wrapText: true,
    };
    if (isNum && numFmt) {
      valCell.numFmt = numFmt;
    }
    for (let c = 2; c <= SUMMARY_TOTAL_COLS; c++) {
      const cc = row.getCell(c);
      setFill(cc, bg);
      cc.border = ALL_THIN_BORDERS;
    }
    const textForHeight = typeof value === 'string' ? value : '';
    row.height = Math.max(20, estimateWrappedHeight(textForHeight, 95, 14));
    curRow++;
  };

  const addSpacer = () => {
    wsSummary.getRow(curRow).height = 10;
    curRow++;
    kvStripe = 0;
  };

  const addSubTableHeader = (headers: string[], fillArgb = C_PRIMARY, borderStyle = HEADER_BORDER) => {
    const row = wsSummary.getRow(curRow);
    headers.forEach((h, i) => {
      const cell = row.getCell(i + 1);
      cell.value = h;
      cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C_WHITE } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      setFill(cell, fillArgb);
      cell.border = borderStyle;
    });
    row.height = 24;
    curRow++;
  };

  // Overview KV block (Note: 'Actief tabblad' / 'Active sheet' intentionally omitted)
  addKeyValueRow(copy.exportDate, exportDate);
  addKeyValueRow(copy.sourceFile, fileName);
  addKeyValueRow(copy.intervalStart, roundNum(interval.min), '0.######');
  addKeyValueRow(copy.intervalEnd, roundNum(interval.max), '0.######');
  addKeyValueRow(copy.intervalDuration(intervalUnit), roundNum(analysis.intervalDuration), '0.######');
  addKeyValueRow(
    copy.timelineAxis,
    xOriginalLabel && xOriginalLabel !== xLabel
      ? `${xLabel} (${copy.origPrefix(xOriginalLabel)})`
      : xLabel
  );
  addSpacer();

  // Active Charts & Signal Inversions
  addSectionHeader(copy.secPlots);
  addSubTableHeader(copy.plotCols);
  plotSummaries.forEach((p, idx) => {
    const row = wsSummary.getRow(curRow);
    const bg = idx % 2 === 1 ? C_ZEBRA : C_WHITE;
    const vals: (string | number)[] = [
      idx + 1,
      p.inverted ? `${p.label} (× −1)` : p.label,
      p.originalLabel ?? p.label,
      p.inverted ? copy.yesInv : copy.no,
      p.offset ?? 0,
      p.isActive ? copy.yes : copy.no,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = {
        name: FONT_NAME,
        size: 10,
        bold: cIdx === 1 && p.isActive,
        color: { argb: cIdx === 5 && p.isActive ? C_GREEN : C_TEXT },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: cIdx === 0 || cIdx === 4 ? 'right' : cIdx === 3 || cIdx === 5 ? 'center' : 'left',
        wrapText: true,
      };
      if (cIdx === 0) cell.numFmt = '0';
      if (cIdx === 4) cell.numFmt = '0.######';
      setFill(cell, p.isActive && cIdx === 5 ? 'FFECF8EE' : bg);
      cell.border = ALL_THIN_BORDERS;
    });
    row.height = 20;
    curRow++;
  });
  addSpacer();

  // Resultant definitions
  addSectionHeader(copy.secResultants);
  if (vectorDefs.length > 0) {
    // Merge cols 3..6 for Source columns
    const hRow = wsSummary.getRow(curRow);
    [copy.resultantCols[0], copy.resultantCols[1], copy.resultantCols[2]].forEach((h, i) => {
      const colStart = i === 2 ? 3 : i + 1;
      if (i === 2) wsSummary.mergeCells(curRow, 3, curRow, SUMMARY_TOTAL_COLS);
      const cell = hRow.getCell(colStart);
      cell.value = h;
      cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C_WHITE } };
      cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    });
    for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
      setFill(hRow.getCell(c), C_PRIMARY);
      hRow.getCell(c).border = HEADER_BORDER;
    }
    hRow.height = 22;
    curRow++;

    vectorDefs.forEach((vec, idx) => {
      const row = wsSummary.getRow(curRow);
      const bg = idx % 2 === 1 ? C_ZEBRA : C_WHITE;
      row.getCell(1).value = vec.name;
      row.getCell(2).value = vec.formulaLabel;
      wsSummary.mergeCells(curRow, 3, curRow, SUMMARY_TOTAL_COLS);
      row.getCell(3).value = vec.sources.join(', ');
      for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
        const cc = row.getCell(c);
        cc.font = { name: FONT_NAME, size: 10, bold: c === 1, color: { argb: C_TEXT } };
        cc.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
        setFill(cc, bg);
        cc.border = ALL_THIN_BORDERS;
      }
      row.height = 20;
      curRow++;
    });
  } else {
    addKeyValueRow(copy.status, copy.noResultant);
  }
  addSpacer();

  // Peak detection settings
  addSectionHeader(copy.secPeakSettings);
  addKeyValueRow(copy.status, peakSettings.enabled ? copy.enabled : copy.disabled);
  addKeyValueRow(copy.peakDirection, copy.directionLabel[peakSettings.direction]);
  addKeyValueRow(
    copy.minPeakHeight,
    peakSettings.minHeight !== null ? peakSettings.minHeight : copy.none,
    peakSettings.minHeight !== null ? '0.######' : undefined
  );
  addKeyValueRow(
    copy.minDistance,
    `${peakSettings.minDistance} ${peakSettings.minDistanceUnit === 'seconds' ? 's' : 'samples'}`
  );
  addKeyValueRow(
    copy.minProminence,
    peakSettings.minProminence !== null ? peakSettings.minProminence : copy.none,
    peakSettings.minProminence !== null ? '0.######' : undefined
  );
  addSpacer();

  // Signal statistics
  addSectionHeader(copy.secSignalStats);
  addKeyValueRow(copy.activeSignal, yDisplayLabel);
  addKeyValueRow(copy.pointCount, analysis.signalStats.count, '#,##0');
  addKeyValueRow(copy.mean, roundNum(analysis.signalStats.mean), '0.######');
  addKeyValueRow(copy.median, roundNum(analysis.signalStats.median), '0.######');
  addKeyValueRow(copy.sd, roundNum(analysis.signalStats.sd), '0.######');
  addKeyValueRow(copy.min, roundNum(analysis.signalStats.min), '0.######');
  addKeyValueRow(copy.max, roundNum(analysis.signalStats.max), '0.######');
  addSpacer();

  // Peak statistics
  addSectionHeader(copy.secPeakStats);
  addKeyValueRow(copy.peakCount, peakSettings.enabled ? analysis.peakStats.count : 0, '#,##0');
  addKeyValueRow(
    copy.globalFreq,
    peakSettings.enabled && analysis.frequencyHz !== null
      ? roundNum(analysis.frequencyHz)
      : copy.na,
    peakSettings.enabled && analysis.frequencyHz !== null ? '0.######' : undefined
  );
  addKeyValueRow(
    copy.meanPeak,
    peakSettings.enabled ? roundNum(analysis.peakStats.mean) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.medianPeak,
    peakSettings.enabled ? roundNum(analysis.peakStats.median) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.sdPeak,
    peakSettings.enabled ? roundNum(analysis.peakStats.sd) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.minPeak,
    peakSettings.enabled ? roundNum(analysis.peakStats.min) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.maxPeak,
    peakSettings.enabled ? roundNum(analysis.peakStats.max) : '',
    '0.######'
  );
  addSpacer();

  // Peak-to-peak intervals
  addSectionHeader(copy.secIntervalStats);
  addKeyValueRow(copy.intervalCount, peakSettings.enabled ? analysis.intervalStats.count : 0, '#,##0');
  addKeyValueRow(
    copy.meanInterval,
    peakSettings.enabled ? roundNum(analysis.intervalStats.mean) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.medianInterval,
    peakSettings.enabled ? roundNum(analysis.intervalStats.median) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.sdInterval,
    peakSettings.enabled ? roundNum(analysis.intervalStats.sd) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.minInterval,
    peakSettings.enabled ? roundNum(analysis.intervalStats.min) : '',
    '0.######'
  );
  addKeyValueRow(
    copy.maxInterval,
    peakSettings.enabled ? roundNum(analysis.intervalStats.max) : '',
    '0.######'
  );
  addSpacer();

  // Cycle analysis
  const excludedCycles = cycleAnalysis.cycles.filter((c) => c.isOutlier);
  const excludedCyclesNote =
    excludedCycles.length > 0
      ? excludedCycles
          .map((c) => copy.cycleDurNote(c.cycleIndex, Number(c.duration.toFixed(4))))
          .join(', ')
      : copy.none;

  addSectionHeader(copy.secCycles);
  addKeyValueRow(copy.keptCycles, cycleAnalysis.keptCount, '#,##0');
  addKeyValueRow(copy.excludedOutliers, cycleAnalysis.outlierCount, '#,##0');
  addKeyValueRow(
    copy.medianCycleDur,
    cycleAnalysis.medianDuration !== null ? roundNum(cycleAnalysis.medianDuration) : copy.na,
    cycleAnalysis.medianDuration !== null ? '0.######' : undefined
  );
  addKeyValueRow(copy.excludedCycleList, excludedCyclesNote);
  addSpacer();

  // Stability section (Metric | Value | Unit | Description merged across D:F)
  addSectionHeader(copy.secStability);
  const stHead = wsSummary.getRow(curRow);
  stHead.getCell(1).value = copy.stabilityCols[0];
  stHead.getCell(2).value = copy.stabilityCols[1];
  stHead.getCell(3).value = copy.stabilityCols[2];
  wsSummary.mergeCells(curRow, 4, curRow, SUMMARY_TOTAL_COLS);
  stHead.getCell(4).value = copy.stabilityCols[3];
  for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
    const cc = stHead.getCell(c);
    cc.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C_WHITE } };
    cc.alignment = {
      vertical: 'middle',
      horizontal: c === 2 ? 'right' : c === 3 ? 'center' : 'left',
      indent: c === 2 || c === 3 ? 0 : 1,
    };
    setFill(cc, C_PRIMARY);
    cc.border = HEADER_BORDER;
  }
  stHead.height = 24;
  curRow++;

  const stabilityData: Array<[string, number | string, string, string]> = [
    [
      'SD1',
      poincareIntervals.sd1 !== null ? (roundNum(poincareIntervals.sd1) ?? copy.na) : copy.na,
      intervalUnit,
      copy.descSd1,
    ],
    [
      'SD2',
      poincareIntervals.sd2 !== null ? (roundNum(poincareIntervals.sd2) ?? copy.na) : copy.na,
      intervalUnit,
      copy.descSd2,
    ],
    [
      'SD1/SD2',
      poincareIntervals.ratio !== null ? (roundNum(poincareIntervals.ratio) ?? copy.na) : copy.na,
      copy.unitRatio,
      copy.descRatio,
    ],
    [
      'Short-term Largest Lyapunov Exponent',
      lyapunovResult.value !== null ? (roundNum(lyapunovResult.value) ?? copy.na) : copy.na,
      `λₛ (${lyapunovResult.unit})`,
      copy.descLyapunov,
    ],
  ];

  stabilityData.forEach(([metric, val, unit, desc], idx) => {
    const row = wsSummary.getRow(curRow);
    const bg = idx % 2 === 1 ? C_ZEBRA : C_WHITE;
    const isNum = typeof val === 'number';

    const cMetric = row.getCell(1);
    cMetric.value = metric;
    cMetric.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C_TEXT } };
    cMetric.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };

    const cVal = row.getCell(2);
    cVal.value = val;
    cVal.font = {
      name: FONT_NAME,
      size: 10,
      bold: true,
      color: { argb: isNum ? C_PRIMARY : C_MUTED },
    };
    cVal.alignment = { vertical: 'middle', horizontal: isNum ? 'right' : 'center' };
    if (isNum) cVal.numFmt = '0.######';

    const cUnit = row.getCell(3);
    cUnit.value = unit;
    cUnit.font = { name: FONT_NAME, size: 9.5, color: { argb: C_MUTED } };
    cUnit.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    wsSummary.mergeCells(curRow, 4, curRow, SUMMARY_TOTAL_COLS);
    const cDesc = row.getCell(4);
    cDesc.value = desc;
    cDesc.font = { name: FONT_NAME, size: 9.5, color: { argb: C_TEXT } };
    cDesc.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };

    for (let c = 1; c <= SUMMARY_TOTAL_COLS; c++) {
      const cc = row.getCell(c);
      setFill(cc, bg);
      cc.border = ALL_THIN_BORDERS;
    }

    // D+E+F merged width is 58 chars — ensure zero clipping
    row.height = Math.max(30, estimateWrappedHeight(desc, 56, 14.5));
    curRow++;
  });

  // ===========================================================================
  // TAB 2: Numerieke_Data / Numeric_Data
  // ===========================================================================
  const usedHeaders = new Set<string>();
  const numHeaders: string[] = [];

  numHeaders.push(
    makeUniqueHeader(copy.rowIndexHeader, '', usedHeaders, copy.defaultCol, copy.dupColSuffix)
  );

  const hasExplicitXCol = xColId !== ROW_INDEX_ID && xValues !== null;
  if (hasExplicitXCol) {
    const xMeta = allColumns.find((c) => c.id === xColId);
    numHeaders.push(
      makeUniqueHeader(xLabel, xMeta?.letter ?? 'X', usedHeaders, copy.defaultCol, copy.dupColSuffix)
    );
  }

  interface ExportNumericColSpec {
    col: ColumnMeta;
    invert: boolean;
    offset: number;
    header: string;
  }

  const colSpecs: ExportNumericColSpec[] = [];
  const plotTransformsMap = new Map<
    string,
    { invert: boolean; offset: number; headerSuffix: string }[]
  >();
  for (const p of plotSummaries) {
    const offset = p.offset ?? 0;
    const key = `${p.inverted ? 'inv' : 'norm'}_${offset}`;
    const list = plotTransformsMap.get(p.colId) ?? [];
    if (!list.some((x) => `${x.invert ? 'inv' : 'norm'}_${x.offset}` === key)) {
      const tags: string[] = [];
      if (p.inverted) tags.push('× -1');
      if (offset !== 0) tags.push(`offset ${offset > 0 ? '+' : ''}${offset}`);
      list.push({
        invert: p.inverted,
        offset,
        headerSuffix: tags.length > 0 ? ` (${tags.join(', ')})` : '',
      });
      plotTransformsMap.set(p.colId, list);
    }
  }

  for (const col of allColumns) {
    if (!col.isNumeric) continue;
    if (hasExplicitXCol && col.id === xColId) continue;

    const transforms = plotTransformsMap.get(col.id);
    if (transforms && transforms.length > 0) {
      for (const tr of transforms) {
        const header = makeUniqueHeader(
          `${col.header}${tr.headerSuffix}`,
          col.letter,
          usedHeaders,
          copy.defaultCol,
          copy.dupColSuffix
        );
        colSpecs.push({ col, invert: tr.invert, offset: tr.offset, header });
        numHeaders.push(header);
      }
    } else {
      const header = makeUniqueHeader(
        col.header,
        col.letter,
        usedHeaders,
        copy.defaultCol,
        copy.dupColSuffix
      );
      colSpecs.push({ col, invert: false, offset: 0, header });
      numHeaders.push(header);
    }
  }

  const wsNumeric = wb.addWorksheet(safeSheetName(copy.sheets.numeric, copy.defaultSheet), {
    properties: { tabColor: { argb: C_BLUE } },
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const numHeaderRow = wsNumeric.addRow(numHeaders);
  numHeaderRow.height = 24;
  numHeaderRow.eachCell((cell) => {
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C_WHITE } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    setFill(cell, C_PRIMARY);
    cell.border = HEADER_BORDER;
  });

  let numDataIdx = 0;
  for (let r = 0; r < rowCount; r++) {
    const xVal = xValues === null ? r : xValues[r];
    if (xVal === null || !Number.isFinite(xVal)) continue;
    if (xVal < interval.min || xVal > interval.max) continue;

    const rowValues: (number | null)[] = [r];
    if (hasExplicitXCol) {
      rowValues.push(xVal);
    }
    for (const spec of colSpecs) {
      const v = spec.col.numericValues[r];
      if (v === null || !Number.isFinite(v)) {
        rowValues.push(null);
      } else {
        const base = spec.invert ? invertVal(v) : v;
        if (typeof base === 'number') {
          const shifted = base + spec.offset;
          rowValues.push(shifted === 0 ? 0 : shifted);
        } else {
          rowValues.push(null);
        }
      }
    }

    const row = wsNumeric.addRow(rowValues);
    const isEven = numDataIdx % 2 === 1;
    // Apply lightweight zebra & borders for reasonable row counts; keep fast for huge datasets
    const applyFullStyle = rowCount <= 25000;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: FONT_NAME, size: 9.5, color: { argb: C_TEXT } };
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
      cell.numFmt = colNumber === 1 ? '0' : '0.######';
      if (applyFullStyle) {
        if (isEven) setFill(cell, C_ZEBRA);
        cell.border = ALL_THIN_BORDERS;
      }
    });
    numDataIdx++;
  }

  wsNumeric.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, wsNumeric.rowCount), column: numHeaders.length },
  };
  autoFitColumns(wsNumeric, numHeaders.length, { startRow: 1, minWidth: 13, maxWidth: 32, padding: 5 });

  // ===========================================================================
  // TAB 3: Pieken / Peaks
  // ===========================================================================
  const peakHeaders = copy.peakHeaders(xLabel, yDisplayLabel);
  const wsPeaks = wb.addWorksheet(safeSheetName(copy.sheets.peaks, copy.defaultSheet), {
    properties: { tabColor: { argb: C_MAGENTA } },
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const pHeadRow = wsPeaks.addRow(peakHeaders);
  pHeadRow.height = 24;
  pHeadRow.eachCell((cell) => {
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C_WHITE } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    setFill(cell, C_PRIMARY);
    cell.border = HEADER_BORDER;
  });

  if (peakSettings.enabled) {
    analysis.peaks.forEach((p, idx) => {
      const row = wsPeaks.addRow([
        p.peakNumber,
        p.rowIndex,
        roundNum(p.x),
        roundNum(p.y),
        p.direction === 'positive' ? copy.posWord : copy.negWord,
        roundNum(p.prominence),
        p.intervalFromPrev !== null ? roundNum(p.intervalFromPrev) : null,
      ]);
      const bg = idx % 2 === 1 ? C_ZEBRA : C_WHITE;
      row.height = 19;
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cell.font = {
          name: FONT_NAME,
          size: 9.5,
          bold: colNumber === 1,
          color: { argb: colNumber === 4 ? C_PRIMARY : C_TEXT },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNumber === 5 ? 'center' : 'right',
        };
        if (colNumber === 1 || colNumber === 2) cell.numFmt = '0';
        else if (colNumber !== 5) cell.numFmt = '0.######';
        setFill(cell, bg);
        cell.border = ALL_THIN_BORDERS;
      });
    });
  }

  wsPeaks.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, wsPeaks.rowCount), column: peakHeaders.length },
  };
  autoFitColumns(wsPeaks, peakHeaders.length, { startRow: 1, minWidth: 12, maxWidth: 32, padding: 5 });

  // ===========================================================================
  // TAB 4: Cycli_0_100 / Cycles_0_100
  // ===========================================================================
  const cycleHeaders = [
    ...copy.cycleHeaders,
    ...cycleAnalysis.cycles.map((c) =>
      c.isOutlier
        ? `${copy.cycleLabel(c.cycleIndex)} (${copy.outlierTag})`
        : copy.cycleLabel(c.cycleIndex)
    ),
  ];

  const wsCycles = wb.addWorksheet(safeSheetName(copy.sheets.cycles, copy.defaultSheet), {
    properties: { tabColor: { argb: C_TEAL } },
    views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }],
  });

  const cHeadRow = wsCycles.addRow(cycleHeaders);
  cHeadRow.height = 24;
  cHeadRow.eachCell((cell, colNumber) => {
    const isSummaryCol = colNumber <= 5;
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: C_WHITE } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    const isOutlierHeader =
      colNumber > 5 && cycleAnalysis.cycles[colNumber - 6]?.isOutlier;
    setFill(cell, isOutlierHeader ? 'FF94A3B8' : isSummaryCol ? C_PRIMARY : C_BLUE);
    cell.border = isSummaryCol ? HEADER_BORDER : BLUE_HEADER_BORDER;
  });

  if (cycleAnalysis.cycles.length > 0) {
    for (let pct = 0; pct <= 100; pct++) {
      const rowValues: (number | null)[] = [
        pct,
        roundNum(cycleAnalysis.meanCurve[pct]),
        roundNum(cycleAnalysis.sdCurve[pct]),
        roundNum(cycleAnalysis.upperCurve[pct]),
        roundNum(cycleAnalysis.lowerCurve[pct]),
      ];
      for (const c of cycleAnalysis.cycles) {
        rowValues.push(roundNum(c.values[pct]));
      }
      const row = wsCycles.addRow(rowValues);
      const isEven = pct % 2 === 1;
      row.height = 18;
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const isPctCol = colNumber === 1;
        const isMeanCol = colNumber === 2;
        cell.font = {
          name: FONT_NAME,
          size: 9.5,
          bold: isPctCol || isMeanCol,
          color: { argb: isPctCol || isMeanCol ? C_PRIMARY : C_TEXT },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: isPctCol ? 'center' : 'right',
        };
        cell.numFmt = isPctCol ? '0"%"' : '0.######';
        if (isMeanCol) setFill(cell, C_TINT);
        else if (isEven) setFill(cell, C_ZEBRA);
        cell.border = ALL_THIN_BORDERS;
      });
    }
  }

  autoFitColumns(wsCycles, cycleHeaders.length, { startRow: 1, minWidth: 12, maxWidth: 24, padding: 4 });

  // ===========================================================================
  // TAB 5: Stabiliteit / Stability (Intervals & Amplitudes side-by-side)
  // ===========================================================================
  const wsStab = wb.addWorksheet(safeSheetName(copy.sheets.stability, copy.defaultSheet), {
    properties: { tabColor: { argb: C_GREEN } },
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  // Group banner row (Row 1)
  wsStab.mergeCells(1, 1, 1, 4);
  const g1 = wsStab.getCell(1, 1);
  g1.value = copy.stabGroupIntervals(intervalUnit);
  g1.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: C_PRIMARY } };
  g1.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 1; c <= 4; c++) {
    setFill(wsStab.getCell(1, c), C_TINT);
    wsStab.getCell(1, c).border = ALL_THIN_BORDERS;
  }

  wsStab.mergeCells(1, 6, 1, 9);
  const g2 = wsStab.getCell(1, 6);
  g2.value = copy.stabGroupAmps(yDisplayLabel);
  g2.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: C_BLUE } };
  g2.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 6; c <= 9; c++) {
    setFill(wsStab.getCell(1, c), C_BLUE_TINT);
    wsStab.getCell(1, c).border = ALL_THIN_BORDERS;
  }
  wsStab.getRow(1).height = 23;

  // Column header row (Row 2)
  const stabHeaders = copy.stabHeaders(intervalUnit, yDisplayLabel);
  const sHeadRow = wsStab.addRow(stabHeaders);
  sHeadRow.height = 24;
  sHeadRow.eachCell((cell, colNumber) => {
    if (colNumber === 5) return;
    const isAmp = colNumber >= 6;
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: C_WHITE } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    setFill(cell, isAmp ? C_BLUE : C_PRIMARY);
    cell.border = isAmp ? BLUE_HEADER_BORDER : HEADER_BORDER;
  });

  const maxStabRows = Math.max(poincareIntervals.points.length, poincareAmplitudes.points.length);
  for (let i = 0; i < maxStabRows; i++) {
    const intPt = poincareIntervals.points[i];
    const ampPt = poincareAmplitudes.points[i];
    const row = wsStab.addRow([
      intPt ? intPt.index : null,
      intPt ? roundNum(intPt.x) : null,
      intPt ? roundNum(intPt.y) : null,
      intPt ? roundNum(intPt.x) : null,
      null,
      ampPt ? ampPt.index : null,
      ampPt ? roundNum(ampPt.x) : null,
      ampPt ? roundNum(ampPt.y) : null,
      ampPt ? roundNum(ampPt.x) : null,
    ]);
    const isEven = i % 2 === 1;
    row.height = 19;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      if (colNumber === 5) return;
      const isIdx = colNumber === 1 || colNumber === 6;
      cell.font = { name: FONT_NAME, size: 9.5, bold: isIdx, color: { argb: C_TEXT } };
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
      cell.numFmt = isIdx ? '0' : '0.######';
      if (isEven) setFill(cell, C_ZEBRA);
      cell.border = ALL_THIN_BORDERS;
    });
  }

  wsStab.getColumn(5).width = 4;
  autoFitColumns(wsStab, 9, {
    startRow: 2,
    minWidth: 12,
    maxWidth: 28,
    padding: 4,
    skipCols: new Set([5]),
  });

  // Trigger client-side download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeSignal = sanitizeFileName(yLabel || copy.defaultSignal);
  const safeStart = String(Number(interval.min.toFixed(2))).replace('.', '_');
  const safeEnd = String(Number(interval.max.toFixed(2))).replace('.', '_');
  link.href = url;
  link.download = `${copy.filePrefix}_${safeSignal}_${safeStart}-${safeEnd}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
