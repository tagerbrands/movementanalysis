export const ROW_INDEX_ID = '__row_index__';

export interface ColumnMeta {
  /** Strictly unique internal identifier, e.g. "col_0", "col_1", "vec_0" */
  id: string;
  /** Original 0-based column index in the source file (-1 for virtual vector columns) */
  index: number;
  /** Excel-style column letter, e.g. "A", "B", "AA" (or "‖v‖" for vector signals) */
  letter: string;
  /** Exact original header text preserved from the file */
  header: string;
  /** Display label; adds column letter only when header duplicates exist */
  displayLabel: string;
  /** True when the column contains duplicate header text within the sheet */
  isDuplicate: boolean;
  /** True when the column was computed virtually via Euclidean norm */
  isVirtual?: boolean;
  /** True when the column has enough numeric values to plot on the Y-axis */
  isNumeric: boolean;
  /** True when the column values represent parseable numeric values for X-axis */
  isNumericForX: boolean;
  /** Pre-parsed numeric values aligned by row index (null for empty/non-numeric) */
  numericValues: (number | null)[];
  /** Count of valid finite numeric entries */
  validNumericCount: number;
  /** Precomputed min/max across valid numeric entries (null when none) */
  min: number | null;
  max: number | null;
  /** True if valid numeric values are non-decreasing (enables fast binary search) */
  isMonotonicAscending: boolean;
}

export interface ParsedSheet {
  name: string;
  rowCount: number;
  columns: ColumnMeta[];
  /** Number of columns containing duplicate header names */
  duplicateHeaderCount: number;
}

export interface LoadedWorkbook {
  fileName: string;
  fileType: 'xlsx' | 'xls' | 'csv' | 'sample';
  sheetNames: string[];
  /** Lazy or cached loader returning a parsed sheet by name */
  loadSheet: (sheetName: string) => ParsedSheet;
}

export interface DataPoint {
  x: number;
  y: number;
}

export interface IntervalRange {
  min: number;
  max: number;
}

/* ---------- Vector Norm (Resultant) ---------- */

export interface VectorSignalDef {
  id: string;
  name: string;
  sourceColIds: string[]; // 2 or 3 column IDs
}

/* ---------- Peak Detection & Statistics ---------- */

export type PeakDirection = 'positive' | 'negative' | 'both';
export type PeakDistanceUnit = 'seconds' | 'samples';

export interface PeakSettings {
  enabled: boolean;
  direction: PeakDirection;
  /** Optional minimum amplitude threshold (interpreted per direction) */
  minHeight: number | null;
  /** Minimum distance between adjacent peaks */
  minDistance: number;
  minDistanceUnit: PeakDistanceUnit;
  /** Optional minimum topological prominence */
  minProminence: number | null;
}

export interface DetectedPeak {
  /** 1-based peak number within the detected set */
  peakNumber: number;
  /** Original row index in the sheet */
  rowIndex: number;
  /** X-axis value (time or index) */
  x: number;
  /** Y-axis value (amplitude) */
  y: number;
  /** Peak direction classification */
  direction: 'positive' | 'negative';
  /** Computed prominence relative to neighboring valleys/peaks */
  prominence: number;
  /** Interval (X difference) from the previous detected peak (null for first peak) */
  intervalFromPrev: number | null;
}

export interface DescriptiveStats {
  count: number;
  mean: number | null;
  median: number | null;
  sd: number | null;
  min: number | null;
  max: number | null;
}

export interface PeakAnalysisResult {
  peaks: DetectedPeak[];
  signalStats: DescriptiveStats;
  peakStats: DescriptiveStats;
  intervalStats: DescriptiveStats;
  intervalDuration: number;
  /** Strictly global frequency: peak count / interval duration (in s / X units) */
  frequencyHz: number | null;
}

/* ---------- Cycle Segmentation & 0-100% Normalization ---------- */

export type CycleDisplayMode = 'all' | 'summary' | 'both';

export interface CycleTrace {
  cycleIndex: number; // 1-based
  startX: number;
  endX: number;
  duration: number;
  isOutlier: boolean;
  /** Normalized 101-point array corresponding to 0%, 1%, ..., 100% */
  values: (number | null)[];
}

export interface CycleAnalysisResult {
  cycles: CycleTrace[];
  keptCount: number;
  outlierCount: number;
  medianDuration: number | null;
  /** 101-point mean curve over kept cycles */
  meanCurve: (number | null)[];
  /** 101-point ±1 SD curve over kept cycles */
  sdCurve: (number | null)[];
  /** 101-point upper (mean + SD) */
  upperCurve: (number | null)[];
  /** 101-point lower (mean - SD) */
  lowerCurve: (number | null)[];
  /** Cycle duration stats for kept cycles */
  durationStats: DescriptiveStats;
}

/* ---------- Poincaré Analysis ---------- */

export type PoincareMode = 'intervals' | 'amplitudes';

export interface PoincarePoint {
  x: number; // I_n or A_n
  y: number; // I_{n+1} or A_{n+1}
  index: number; // 1-based pair index
}

export interface PoincareResult {
  mode: PoincareMode;
  points: PoincarePoint[];
  meanX: number | null;
  meanY: number | null;
  sd1: number | null;
  sd2: number | null;
  ratio: number | null; // SD1 / SD2
  minVal: number | null;
  maxVal: number | null;
}

/* ---------- Short-term Largest Lyapunov Exponent ---------- */

export interface LyapunovResult {
  value: number | null;
  unit: string;
  cyclesUsed: number;
  reason?: string;
}

/* ---------- 3D Plot ---------- */

export type ColorMode3D = 'time' | 'cycle';
