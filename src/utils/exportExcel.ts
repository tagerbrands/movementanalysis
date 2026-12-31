import * as XLSX from 'xlsx';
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
}

const DIRECTION_LABEL: Record<PeakSettings['direction'], string> = {
  positive: 'Positief',
  negative: 'Negatief',
  both: 'Beide (positief en negatief)',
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
 * Ensures an Excel worksheet name is valid: max 31 chars and no \ / ? * [ ] :
 */
function safeSheetName(raw: string): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, '_').trim();
  return (cleaned || 'Blad').slice(0, 31);
}

/**
 * Produces a strictly unique header string while preserving the original header text.
 */
function makeUniqueHeader(
  baseHeader: string,
  letter: string,
  used: Set<string>
): string {
  const trimmed = baseHeader.trim() || `Kolom ${letter}`;
  if (!used.has(trimmed)) {
    used.add(trimmed);
    return trimmed;
  }
  const withLetter = letter ? `${trimmed} (kolom ${letter})` : `${trimmed} (2)`;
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

function roundNum(val: number | null | undefined, digits = 6): number | '' {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  const factor = 10 ** digits;
  const rounded = Math.round(val * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

function invertVal(val: number | null): number | '' {
  if (val === null || !Number.isFinite(val)) return '';
  return val === 0 ? 0 : -val;
}

/**
 * Exports the complete active analysis as a 5-tab client-side .xlsx workbook via SheetJS:
 * 1. Samenvatting
 * 2. Numerieke_Data
 * 3. Pieken
 * 4. Cycli_0_100
 * 5. Stabiliteit
 */
export async function exportAnalysisToExcel(options: ExportExcelOptions): Promise<void> {
  // Yield briefly so the UI loading indicator paints cleanly before workbook serialization
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => window.setTimeout(resolve, 25));
  });

  const {
    fileName,
    sheetName,
    hasMultipleSheets,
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
  } = options;

  const yDisplayLabel = inverted ? `${yLabel} (× −1)` : yLabel;
  const intervalUnit = isIndexMode ? 'samples' : 's';
  const exportDate = new Date().toLocaleString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `Data-analyse — ${yDisplayLabel}`,
    Author: 'Data-analyse',
    Comments: 'Multi-tab analyserapport geëxporteerd vanuit Data-analyse',
  };

  // ===========================================================================
  // TAB 1: Samenvatting
  // ===========================================================================
  const excludedCycles = cycleAnalysis.cycles.filter((c) => c.isOutlier);
  const excludedCyclesNote =
    excludedCycles.length > 0
      ? excludedCycles
          .map((c) => `Cyclus ${c.cycleIndex} (duur ${Number(c.duration.toFixed(4))})`)
          .join(', ')
      : 'Geen';

  const summaryRows: (string | number)[][] = [
    ['DATA-ANALYSE — SAMENVATTING & INSTELLINGEN'],
    ['Exportdatum', exportDate],
    ['Bronbestand', fileName],
    ['Actief tabblad', hasMultipleSheets ? sheetName : `${sheetName} (enige tabblad)`],
    ['Tijdsinterval start', roundNum(interval.min)],
    ['Tijdsinterval eind', roundNum(interval.max)],
    [`Intervalduur (${intervalUnit})`, roundNum(analysis.intervalDuration)],
    [
      'Tijdlijn (X-as)',
      xOriginalLabel && xOriginalLabel !== xLabel
        ? `${xLabel} (oorspronkelijk: ${xOriginalLabel})`
        : xLabel,
    ],
    [],
    ['ACTIEVE GRAFIEKEN & SIGNAALINVERSIES'],
    ['Grafiek nr.', 'Weergavenaam', 'Oorspronkelijke naam', 'Signaalinversie', 'Offset', 'Actief voor analyse'],
    ...plotSummaries.map((p, idx) => [
      idx + 1,
      p.inverted ? `${p.label} (× −1)` : p.label,
      p.originalLabel ?? p.label,
      p.inverted ? 'Ja (× −1)' : 'Nee',
      p.offset ?? 0,
      p.isActive ? 'Ja' : 'Nee',
    ]),
    [],
    ['RESULTANTE-DEFINITIES'],
  ];

  if (vectorDefs.length > 0) {
    summaryRows.push(['Naam', 'Formule', 'Bronkolommen']);
    for (const vec of vectorDefs) {
      summaryRows.push([vec.name, vec.formulaLabel, vec.sources.join(', ')]);
    }
  } else {
    summaryRows.push(['Status', 'Geen resultante aangemaakt']);
  }

  summaryRows.push(
    [],
    ['PIEKDETECTIE-INSTELLINGEN'],
    ['Status', peakSettings.enabled ? 'Ingeschakeld' : 'Uitgeschakeld'],
    ['Piekrichting', DIRECTION_LABEL[peakSettings.direction]],
    [
      'Minimale piekhoogte',
      peakSettings.minHeight !== null ? peakSettings.minHeight : 'Geen',
    ],
    [
      'Minimale afstand',
      `${peakSettings.minDistance} ${peakSettings.minDistanceUnit === 'seconds' ? 's' : 'samples'}`,
    ],
    [
      'Minimale prominentie',
      peakSettings.minProminence !== null ? peakSettings.minProminence : 'Geen',
    ],
    [],
    ['SIGNAALSTATISTIEKEN (ACTIEF INTERVAL)'],
    ['Actief signaal', yDisplayLabel],
    ['Aantal meetpunten', analysis.signalStats.count],
    ['Gemiddelde', roundNum(analysis.signalStats.mean)],
    ['Mediaan', roundNum(analysis.signalStats.median)],
    ['Standaarddeviatie (SD)', roundNum(analysis.signalStats.sd)],
    ['Minimum', roundNum(analysis.signalStats.min)],
    ['Maximum', roundNum(analysis.signalStats.max)],
    [],
    ['PIEKSTATISTIEKEN'],
    ['Aantal pieken', peakSettings.enabled ? analysis.peakStats.count : 0],
    [
      'Globale frequentie (Hz)',
      peakSettings.enabled && analysis.frequencyHz !== null
        ? roundNum(analysis.frequencyHz)
        : 'n.v.t.',
    ],
    ['Gemiddelde piekwaarde', peakSettings.enabled ? roundNum(analysis.peakStats.mean) : ''],
    ['Mediaan piekwaarde', peakSettings.enabled ? roundNum(analysis.peakStats.median) : ''],
    ['SD piekwaarde', peakSettings.enabled ? roundNum(analysis.peakStats.sd) : ''],
    ['Minimum piekwaarde', peakSettings.enabled ? roundNum(analysis.peakStats.min) : ''],
    ['Maximum piekwaarde', peakSettings.enabled ? roundNum(analysis.peakStats.max) : ''],
    [],
    ['PIEK-TOT-PIEK INTERVALLEN'],
    ['Aantal intervallen', peakSettings.enabled ? analysis.intervalStats.count : 0],
    ['Gemiddeld interval', peakSettings.enabled ? roundNum(analysis.intervalStats.mean) : ''],
    ['Mediaan interval', peakSettings.enabled ? roundNum(analysis.intervalStats.median) : ''],
    ['SD interval', peakSettings.enabled ? roundNum(analysis.intervalStats.sd) : ''],
    ['Minimum interval', peakSettings.enabled ? roundNum(analysis.intervalStats.min) : ''],
    ['Maximum interval', peakSettings.enabled ? roundNum(analysis.intervalStats.max) : ''],
    [],
    ['CYCLUSANALYSE (0–100%)'],
    ['Aantal behouden cycli', cycleAnalysis.keptCount],
    ['Aantal uitgesloten outliers', cycleAnalysis.outlierCount],
    ['Mediane cyclusduur', cycleAnalysis.medianDuration !== null ? roundNum(cycleAnalysis.medianDuration) : 'n.v.t.'],
    ['Uitgesloten outlier-cycli', excludedCyclesNote],
    [],
    ['STABILITEIT (POINCARÉ-INTERVALLEN & LYAPUNOV)'],
    ['Uitkomstmaat', 'Waarde', 'Eenheid / Notatie', 'Toelichting'],
    [
      'SD1',
      poincareIntervals.sd1 !== null ? roundNum(poincareIntervals.sd1) : 'n.v.t.',
      intervalUnit,
      STABILITY_DESCRIPTIONS.sd1,
    ],
    [
      'SD2',
      poincareIntervals.sd2 !== null ? roundNum(poincareIntervals.sd2) : 'n.v.t.',
      intervalUnit,
      STABILITY_DESCRIPTIONS.sd2,
    ],
    [
      'SD1/SD2',
      poincareIntervals.ratio !== null ? roundNum(poincareIntervals.ratio) : 'n.v.t.',
      'verhouding',
      STABILITY_DESCRIPTIONS.ratio,
    ],
    [
      'Short-term Largest Lyapunov Exponent',
      lyapunovResult.value !== null ? roundNum(lyapunovResult.value) : 'n.v.t.',
      `λₛ (${lyapunovResult.unit})`,
      STABILITY_DESCRIPTIONS.lyapunov,
    ]
  );

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [
    { wch: 36 },
    { wch: 28 },
    { wch: 22 },
    { wch: 52 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, summarySheet, safeSheetName('Samenvatting'));

  // ===========================================================================
  // TAB 2: Numerieke_Data (active interval, duplicate-safe headers, inversions & resultants)
  // ===========================================================================
  const usedHeaders = new Set<string>();
  const numHeaders: string[] = [];

  // Always include row index column first
  numHeaders.push(makeUniqueHeader('Rij_index', '', usedHeaders));

  // Include active X-axis column if it's not row index itself
  const hasExplicitXCol = xColId !== ROW_INDEX_ID && xValues !== null;
  if (hasExplicitXCol) {
    const xMeta = allColumns.find((c) => c.id === xColId);
    numHeaders.push(makeUniqueHeader(xLabel, xMeta?.letter ?? 'X', usedHeaders));
  }

  // Track which column IDs are plotted normal vs inverted so inversions match the UI faithfully
  interface ExportNumericColSpec {
    col: ColumnMeta;
    invert: boolean;
    offset: number;
    header: string;
  }

  const colSpecs: ExportNumericColSpec[] = [];
  const plotTransformsMap = new Map<string, { invert: boolean; offset: number; headerSuffix: string }[]>();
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
    // Skip duplicating the exact X column ID (other duplicate-named X[s] columns ARE kept!)
    if (hasExplicitXCol && col.id === xColId) continue;

    const transforms = plotTransformsMap.get(col.id);
    if (transforms && transforms.length > 0) {
      for (const tr of transforms) {
        const header = makeUniqueHeader(`${col.header}${tr.headerSuffix}`, col.letter, usedHeaders);
        colSpecs.push({ col, invert: tr.invert, offset: tr.offset, header });
        numHeaders.push(header);
      }
    } else {
      const header = makeUniqueHeader(col.header, col.letter, usedHeaders);
      colSpecs.push({ col, invert: false, offset: 0, header });
      numHeaders.push(header);
    }
  }

  const numericAoa: (string | number)[][] = [numHeaders];
  for (let r = 0; r < rowCount; r++) {
    const xVal = xValues === null ? r : xValues[r];
    if (xVal === null || !Number.isFinite(xVal)) continue;
    if (xVal < interval.min || xVal > interval.max) continue;

    const row: (string | number)[] = [r];
    if (hasExplicitXCol) {
      row.push(xVal);
    }
    for (const spec of colSpecs) {
      const v = spec.col.numericValues[r];
      if (v === null || !Number.isFinite(v)) {
        row.push('');
      } else {
        const base = spec.invert ? invertVal(v) : v;
        if (typeof base === 'number') {
          const shifted = base + spec.offset;
          row.push(shifted === 0 ? 0 : shifted);
        } else {
          row.push(base);
        }
      }
    }
    numericAoa.push(row);
  }

  const numericSheet = XLSX.utils.aoa_to_sheet(numericAoa);
  numericSheet['!cols'] = numHeaders.map((h) => ({ wch: Math.max(14, Math.min(34, h.length + 4)) }));
  XLSX.utils.book_append_sheet(wb, numericSheet, safeSheetName('Numerieke_Data'));

  // ===========================================================================
  // TAB 3: Pieken (clean header + empty body when no peaks)
  // ===========================================================================
  const peakHeaders = [
    'Piek_nr',
    'Rij_index',
    `Tijdstip (${xLabel})`,
    `Piekwaarde (${yDisplayLabel})`,
    'Richting',
    'Prominentie',
    'Interval_vorige_piek',
  ];

  const peakAoa: (string | number)[][] = [peakHeaders];
  if (peakSettings.enabled) {
    for (const p of analysis.peaks) {
      peakAoa.push([
        p.peakNumber,
        p.rowIndex,
        roundNum(p.x),
        roundNum(p.y),
        p.direction === 'positive' ? 'Positief' : 'Negatief',
        roundNum(p.prominence),
        p.intervalFromPrev !== null ? roundNum(p.intervalFromPrev) : '',
      ]);
    }
  }

  const peaksSheet = XLSX.utils.aoa_to_sheet(peakAoa);
  peaksSheet['!cols'] = peakHeaders.map((h) => ({ wch: Math.max(12, Math.min(30, h.length + 4)) }));
  XLSX.utils.book_append_sheet(wb, peaksSheet, safeSheetName('Pieken'));

  // ===========================================================================
  // TAB 4: Cycli_0_100 (101 rows, 0%..100%, Gemiddelde, SD, +/- SD, Cyclus 1..N)
  // ===========================================================================
  const cycleHeaders = [
    'Cyclus (%)',
    'Gemiddelde',
    'SD',
    'Gemiddelde + SD',
    'Gemiddelde - SD',
    ...cycleAnalysis.cycles.map((c) =>
      c.isOutlier ? `Cyclus ${c.cycleIndex} (outlier)` : `Cyclus ${c.cycleIndex}`
    ),
  ];

  const cycleAoa: (string | number)[][] = [cycleHeaders];
  if (cycleAnalysis.cycles.length > 0) {
    for (let pct = 0; pct <= 100; pct++) {
      const row: (string | number)[] = [
        pct,
        roundNum(cycleAnalysis.meanCurve[pct]),
        roundNum(cycleAnalysis.sdCurve[pct]),
        roundNum(cycleAnalysis.upperCurve[pct]),
        roundNum(cycleAnalysis.lowerCurve[pct]),
      ];
      for (const c of cycleAnalysis.cycles) {
        row.push(roundNum(c.values[pct]));
      }
      cycleAoa.push(row);
    }
  }

  const cycleSheet = XLSX.utils.aoa_to_sheet(cycleAoa);
  cycleSheet['!cols'] = cycleHeaders.map((h) => ({ wch: Math.max(13, Math.min(24, h.length + 3)) }));
  XLSX.utils.book_append_sheet(wb, cycleSheet, safeSheetName('Cycli_0_100'));

  // ===========================================================================
  // TAB 5: Stabiliteit (exact plotted Poincaré points: intervals + amplitudes)
  // ===========================================================================
  const stabHeaders = [
    'Punt_nr',
    `I_n (${intervalUnit})`,
    `I_n+1 (${intervalUnit})`,
    'Identiteitslijn_Y',
    '',
    'Punt_nr_amp',
    `A_n (${yDisplayLabel})`,
    `A_n+1 (${yDisplayLabel})`,
    'Identiteitslijn_Y_amp',
  ];

  const stabAoa: (string | number)[][] = [stabHeaders];
  const maxStabRows = Math.max(poincareIntervals.points.length, poincareAmplitudes.points.length);
  for (let i = 0; i < maxStabRows; i++) {
    const intPt = poincareIntervals.points[i];
    const ampPt = poincareAmplitudes.points[i];
    stabAoa.push([
      intPt ? intPt.index : '',
      intPt ? roundNum(intPt.x) : '',
      intPt ? roundNum(intPt.y) : '',
      intPt ? roundNum(intPt.x) : '',
      '',
      ampPt ? ampPt.index : '',
      ampPt ? roundNum(ampPt.x) : '',
      ampPt ? roundNum(ampPt.y) : '',
      ampPt ? roundNum(ampPt.x) : '',
    ]);
  }

  const stabSheet = XLSX.utils.aoa_to_sheet(stabAoa);
  stabSheet['!cols'] = [
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 4 },
    { wch: 12 },
    { wch: 22 },
    { wch: 22 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, stabSheet, safeSheetName('Stabiliteit'));

  // Download file
  const safeSignal = sanitizeFileName(yLabel || 'signaal');
  const safeStart = String(Number(interval.min.toFixed(2))).replace('.', '_');
  const safeEnd = String(Number(interval.max.toFixed(2))).replace('.', '_');
  XLSX.writeFile(wb, `data_analyse_${safeSignal}_${safeStart}-${safeEnd}.xlsx`);
}
