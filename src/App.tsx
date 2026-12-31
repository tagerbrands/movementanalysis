import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  FlipVertical2,
  Globe,
  Loader2,
  Moon,
  PanelRightOpen,
  Plus,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { AxisLabelPicker, AxisPickerOption } from './components/AxisLabelPicker';
import { BrandLogo } from './components/BrandLogo';
import { ChartSidebar } from './components/ChartSidebar';
import { CyclePlot } from './components/CyclePlot';
import { FileUploadBar } from './components/FileUploadBar';
import { IntervalSelector } from './components/IntervalSelector';
import { PeakControlsPanel } from './components/PeakControlsPanel';
import { PlaybackBar } from './components/PlaybackBar';
import { PoincarePlot } from './components/PoincarePlot';

const LazyPlot3D = lazy(() => import('./components/Plot3D'));
import {
  DistanceIntervalState,
  PlaybackOverlayState,
  ThresholdLineState,
  TimeSeriesChart,
} from './components/TimeSeriesChart';
import { computeCyclesFromPeaks } from './math/cycles';
import { computeShortTermLyapunov } from './math/lyapunov';
import { detectPeaksInInterval } from './math/peaks';
import { computePoincare } from './math/poincare';
import { buildVectorColumn } from './math/vector';
import {
  ColorMode3D,
  ColumnMeta,
  CycleDisplayMode,
  DataPoint,
  IntervalRange,
  LoadedWorkbook,
  ParsedSheet,
  PeakDistanceUnit,
  PeakSettings,
  ROW_INDEX_ID,
  VectorSignalDef,
} from './types/data';
import { downsampleLTTB, extractPointsInRange } from './utils/decimation';
import {
  CanvasJpegAsset,
  exportCycleChartAsJpg,
  exportStackedChartsAsJpg,
} from './utils/exportChart';
import { exportAnalysisToExcel } from './utils/exportExcel';
import { exportAnalysisReportPdf, Pdf3DSnapshotInfo } from './utils/exportPdf';
import {
  findDefaultYAxisId,
  findSmartXAxisId,
  parseDataFile,
} from './utils/fileParser';
import { AppLang, AppSettingsContext, TRANSLATIONS } from './utils/i18n';
import { formatInteger, formatTooltipNumber } from './utils/numberFormat';
import { createSampleWorkbook } from './utils/sampleData';
import {
  computeSmartPeakDefaults,
  findAutoResultantVectors,
  findSmartXYZDefaults,
} from './utils/smartDefaults';

const MAX_PLOTS = 4;
const INTERACTIVE_MAX_POINTS = 2500;
const EXPORT_MAX_POINTS = 4500;
const THRESHOLD_HOLD_MS = 450;
const THRESHOLD_FADE_MS = 1800;

const TRACE_COLORS = [
  { line: '#663366', fill: 'rgba(102, 51, 102, 0.055)' },
  { line: '#0076E0', fill: 'rgba(0, 118, 224, 0.055)' },
  { line: '#008387', fill: 'rgba(0, 131, 135, 0.055)' },
  { line: '#EE7425', fill: 'rgba(238, 116, 37, 0.055)' },
];

type AnalysisTab = 'peaks' | 'cycles' | 'poincare' | '3d';

interface PlotSlot {
  id: string;
  yColId: string;
  inverted: boolean;
  offset: number;
}

function transformNumericValues(
  values: (number | null)[],
  inverted: boolean,
  offset: number
): (number | null)[] {
  if (!inverted && offset === 0) return values;
  const out = new Array<number | null>(values.length);
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || !Number.isFinite(v)) {
      out[i] = null;
    } else {
      const base = inverted ? (v === 0 ? 0 : -v) : v;
      const shifted = base + offset;
      out[i] = shifted === 0 ? 0 : shifted;
    }
  }
  return out;
}

function formatOffsetLabel(offset: number): string {
  if (!Number.isFinite(offset) || offset === 0) return '';
  return offset > 0 ? `+${formatTooltipNumber(offset)}` : formatTooltipNumber(offset);
}

function formatTransformSuffix(inverted: boolean, offset: number): string {
  const parts: string[] = [];
  if (inverted) parts.push('×−1');
  if (offset !== 0) parts.push(formatOffsetLabel(offset));
  return parts.length > 0 ? ` (${parts.join(', ')})` : '';
}

function getXBounds(sheet: ParsedSheet, xColId: string): IntervalRange {
  if (xColId === ROW_INDEX_ID) {
    return { min: 0, max: Math.max(0, sheet.rowCount - 1) };
  }
  const col = sheet.columns.find((c) => c.id === xColId);
  if (!col || col.min === null || col.max === null) {
    return { min: 0, max: Math.max(0, sheet.rowCount - 1) };
  }
  return { min: col.min, max: col.max };
}

function computePlaybackOverlay(
  pts: DataPoint[],
  playbackX: number,
  trailDuration: number
): PlaybackOverlayState | null {
  if (pts.length === 0) return null;

  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].x < playbackX) lo = mid + 1;
    else hi = mid;
  }

  const current = pts[lo];
  const trailStartX = current.x - trailDuration;
  let startIdx = lo;
  while (startIdx > 0 && pts[startIdx - 1].x >= trailStartX) {
    startIdx--;
  }

  const rawTrailCount = lo - startIdx + 1;
  const step = rawTrailCount > 120 ? Math.ceil(rawTrailCount / 120) : 1;
  const trail: DataPoint[] = [];
  for (let i = startIdx; i <= lo; i += step) {
    trail.push(pts[i]);
  }
  if (trail[trail.length - 1] !== current) {
    trail.push(current);
  }

  return { current, trail };
}

const LANG_STORAGE_KEY = 'data_analyse_lang';
const THEME_STORAGE_KEY = 'data_analyse_theme';

export default function App() {
  const [lang, setLang] = useState<AppLang>(() => {
    try {
      return window.localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'nl';
    } catch {
      return 'nl';
    }
  });
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors (e.g., private browsing)
    }
  }, [isDark]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t.appTitle;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors (e.g., private browsing)
    }
  }, [lang, t.appTitle]);

  const settingsContextValue = useMemo(
    () => ({ lang, isDark, t }),
    [lang, isDark, t]
  );

  const [workbook, setWorkbook] = useState<LoadedWorkbook | null>(null);
  const [activeSheet, setActiveSheet] = useState<ParsedSheet | null>(null);
  const [xColId, setXColId] = useState<string>(ROW_INDEX_ID);
  const [plots, setPlots] = useState<PlotSlot[]>([]);
  const [activePlotId, setActivePlotId] = useState<string>('');
  const [interval, setInterval] = useState<IntervalRange>({ min: 0, max: 1 });
  const [isLoading, setIsLoading] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Session-only custom display names (never mutates raw source data)
  const [columnRenames, setColumnRenames] = useState<Record<string, string>>({});

  // Virtual Euclidean norm vectors
  const [vectors, setVectors] = useState<VectorSignalDef[]>([]);

  // Analysis tab state
  const [activeTab, setActiveTab] = useState<AnalysisTab>('peaks');

  // Peak detection settings
  const [peakSettings, setPeakSettings] = useState<PeakSettings>({
    enabled: true,
    direction: 'positive',
    minHeight: null,
    minDistance: 0.45,
    minDistanceUnit: 'seconds',
    minProminence: null,
  });

  // Live fading horizontal threshold line state
  const [thresholdVisual, setThresholdVisual] = useState<{ value: number; opacity: number } | null>(
    null
  );
  const thresholdHoldTimerRef = useRef<number | null>(null);
  const thresholdFadeRafRef = useRef<number | null>(null);

  // Live fading minimum-distance interval band state
  const [distanceVisual, setDistanceVisual] = useState<{
    value: number;
    unit: PeakDistanceUnit;
    opacity: number;
  } | null>(null);
  const distanceHoldTimerRef = useRef<number | null>(null);
  const distanceFadeRafRef = useRef<number | null>(null);

  // Right sidebar collapse state
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Editable centered chart title (session-only override)
  const [customChartTitle, setCustomChartTitle] = useState<string | null>(null);
  const [isEditingChartTitle, setIsEditingChartTitle] = useState(false);
  const [chartTitleDraft, setChartTitleDraft] = useState('');
  const topFileInputRef = useRef<HTMLInputElement | null>(null);

  // Cycle overlay settings
  const [cycleDisplayMode, setCycleDisplayMode] = useState<CycleDisplayMode>('both');
  const [cycleViewMode, setCycleViewMode] = useState<'2d' | '3d'>('2d');
  const [filterOutliers, setFilterOutliers] = useState(true);
  const [outlierTolerancePct, setOutlierTolerancePct] = useState(25);

  // 3D plot settings
  const [axes3D, setAxes3D] = useState<[string, string, string]>(['', '', '']);
  const [colorMode3D, setColorMode3D] = useState<ColorMode3D>('time');

  // Synchronized timeline playback state
  const [playbackX, setPlaybackX] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [trailFraction, setTrailFraction] = useState(0.02);
  const rafRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number | null>(null);

  // Live & cached 3D snapshot capture for PDF reports
  const capture3DRef = useRef<(() => CanvasJpegAsset | null) | null>(null);
  const cached3DSnapshotRef = useRef<Pdf3DSnapshotInfo | null>(null);
  const captureWaterfallRef = useRef<(() => CanvasJpegAsset | null) | null>(null);
  const cachedWaterfallSnapshotRef = useRef<CanvasJpegAsset | null>(null);

  const clearThresholdTimers = useCallback(() => {
    if (thresholdHoldTimerRef.current !== null) {
      window.clearTimeout(thresholdHoldTimerRef.current);
      thresholdHoldTimerRef.current = null;
    }
    if (thresholdFadeRafRef.current !== null) {
      cancelAnimationFrame(thresholdFadeRafRef.current);
      thresholdFadeRafRef.current = null;
    }
  }, []);

  const clearDistanceTimers = useCallback(() => {
    if (distanceHoldTimerRef.current !== null) {
      window.clearTimeout(distanceHoldTimerRef.current);
      distanceHoldTimerRef.current = null;
    }
    if (distanceFadeRafRef.current !== null) {
      cancelAnimationFrame(distanceFadeRafRef.current);
      distanceFadeRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearThresholdTimers();
      clearDistanceTimers();
    };
  }, [clearThresholdTimers, clearDistanceTimers]);

  const handleThresholdAdjust = useCallback(
    (height: number | null) => {
      clearThresholdTimers();

      if (height === null || !Number.isFinite(height)) {
        setThresholdVisual(null);
        return;
      }

      setThresholdVisual({ value: height, opacity: 1 });

      thresholdHoldTimerRef.current = window.setTimeout(() => {
        const fadeStart = performance.now();
        const step = (now: number) => {
          const progress = Math.min(1, (now - fadeStart) / THRESHOLD_FADE_MS);
          const easedOpacity = Math.pow(1 - progress, 1.8);
          if (progress >= 1 || easedOpacity <= 0.01) {
            setThresholdVisual(null);
            thresholdFadeRafRef.current = null;
            return;
          }
          setThresholdVisual({ value: height, opacity: easedOpacity });
          thresholdFadeRafRef.current = requestAnimationFrame(step);
        };
        thresholdFadeRafRef.current = requestAnimationFrame(step);
      }, THRESHOLD_HOLD_MS);
    },
    [clearThresholdTimers]
  );

  const handleDistanceAdjust = useCallback(
    (distance: number, unit: PeakDistanceUnit) => {
      clearDistanceTimers();

      if (!Number.isFinite(distance) || distance <= 0) {
        setDistanceVisual(null);
        return;
      }

      setDistanceVisual({ value: distance, unit, opacity: 1 });

      distanceHoldTimerRef.current = window.setTimeout(() => {
        const fadeStart = performance.now();
        const step = (now: number) => {
          const progress = Math.min(1, (now - fadeStart) / THRESHOLD_FADE_MS);
          const easedOpacity = Math.pow(1 - progress, 1.8);
          if (progress >= 1 || easedOpacity <= 0.01) {
            setDistanceVisual(null);
            distanceFadeRafRef.current = null;
            return;
          }
          setDistanceVisual({ value: distance, unit, opacity: easedOpacity });
          distanceFadeRafRef.current = requestAnimationFrame(step);
        };
        distanceFadeRafRef.current = requestAnimationFrame(step);
      }, THRESHOLD_HOLD_MS);
    },
    [clearDistanceTimers]
  );

  const applySheet = useCallback(
    (sheet: ParsedSheet, enablePeaksByDefault = false) => {
      const defaultY = findDefaultYAxisId(sheet);
      const defaultX = defaultY
        ? findSmartXAxisId(sheet, defaultY, true) ?? ROW_INDEX_ID
        : ROW_INDEX_ID;
      const bounds = getXBounds(sheet, defaultX);
      const span = Math.max(bounds.max - bounds.min, 0);

      const accY = sheet.columns.find((c) => /acc[_\s-]?y/i.test(c.header) && c.isNumeric);
      const chosenY = accY ? accY.id : defaultY;
      const initialSlot: PlotSlot = { id: 'plot_1', yColId: chosenY, inverted: false, offset: 0 };

      const smart3D = findSmartXYZDefaults(sheet.columns);
      const fallback3D = sheet.columns.filter((c) => c.isNumeric).map((c) => c.id);
      const p3 = smart3D.length >= 3 ? smart3D : fallback3D;

      clearThresholdTimers();
      clearDistanceTimers();
      cached3DSnapshotRef.current = null;
      cachedWaterfallSnapshotRef.current = null;
      setThresholdVisual(null);
      setDistanceVisual(null);
      setActiveSheet(sheet);
      setVectors(findAutoResultantVectors(sheet.columns));
      setColumnRenames({});
      setCustomChartTitle(null);
      setIsEditingChartTitle(false);
      setPlots([initialSlot]);
      setActivePlotId(initialSlot.id);
      setXColId(defaultX);
      setInterval(bounds);
      setPlaybackX(bounds.min);
      setIsPlaying(false);
      setAxes3D([p3[0] ?? '', p3[1] ?? p3[0] ?? '', p3[2] ?? p3[1] ?? p3[0] ?? '']);
      setError(null);

      const chosenCol = sheet.columns.find((c) => c.id === chosenY);
      const smartPeak = computeSmartPeakDefaults(
        chosenCol,
        span,
        sheet.rowCount,
        defaultX === ROW_INDEX_ID
      );
      setPeakSettings({
        enabled: true,
        direction: 'positive',
        minHeight: enablePeaksByDefault && accY ? 12 : smartPeak.minHeight,
        minDistance: smartPeak.minDistance,
        minDistanceUnit: smartPeak.minDistanceUnit,
        minProminence: null,
      });
    },
    [clearThresholdTimers, clearDistanceTimers]
  );

  const handleFileSelect = useCallback(
    async (file: File) => {
      setIsLoading(true);
      setError(null);
      try {
        const loaded = await parseDataFile(file);
        const firstSheet = loaded.loadSheet(loaded.sheetNames[0]);
        if (firstSheet.rowCount === 0 || firstSheet.columns.length === 0) {
          throw new Error(t.errNoUsableData);
        }
        setWorkbook(loaded);
        applySheet(firstSheet, false);
      } catch (err) {
        setError(err instanceof Error ? err.message : t.errParseFailed);
      } finally {
        setIsLoading(false);
      }
    },
    [applySheet, t.errNoUsableData, t.errParseFailed]
  );

  const handleSheetChange = useCallback(
    (sheetName: string) => {
      if (!workbook) return;
      try {
        const nextSheet = workbook.loadSheet(sheetName);
        applySheet(nextSheet, workbook.fileType === 'sample');
      } catch (err) {
        setError(err instanceof Error ? err.message : t.errSheetLoadFailed);
      }
    },
    [workbook, applySheet, t.errSheetLoadFailed]
  );

  const handleLoadSample = useCallback(() => {
    setError(null);
    const sample = createSampleWorkbook();
    const firstSheet = sample.loadSheet(sample.sheetNames[0]);
    setWorkbook(sample);
    applySheet(firstSheet, true);
  }, [applySheet]);

  // Apply custom session renames cleanly without touching raw source columns
  const allColumns = useMemo<ColumnMeta[]>(() => {
    if (!activeSheet) return [];
    const virtualCols = vectors
      .map((def) => buildVectorColumn(def, activeSheet.columns, activeSheet.rowCount))
      .filter((c): c is NonNullable<typeof c> => c !== null);
    const merged = [...activeSheet.columns, ...virtualCols];

    return merged.map((col) => {
      const custom = columnRenames[col.id];
      if (!custom) return col;
      return {
        ...col,
        header: custom,
        displayLabel: col.isDuplicate
          ? `${custom} (${lang === 'nl' ? 'kolom' : 'column'} ${col.letter})`
          : custom,
      };
    });
  }, [activeSheet, vectors, columnRenames, lang]);

  const rawSheetColumns = useMemo(
    () => allColumns.filter((c) => !c.isVirtual),
    [allColumns]
  );

  const handleRenameColumn = useCallback((id: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    setColumnRenames((prev) => ({ ...prev, [id]: trimmed }));
  }, []);

  const activePlotSlot = useMemo(
    () => plots.find((p) => p.id === activePlotId) ?? plots[0] ?? null,
    [plots, activePlotId]
  );

  const handleAddVector = useCallback(
    (def: VectorSignalDef) => {
      setVectors((prev) => [...prev, def]);
      if (activePlotSlot) {
        setPlots((prev) =>
          prev.map((p) => (p.id === activePlotSlot.id ? { ...p, yColId: def.id } : p))
        );
      }
    },
    [activePlotSlot]
  );

  const handleRemoveVector = useCallback(
    (id: string) => {
      setVectors((prev) => prev.filter((v) => v.id !== id));
      setColumnRenames((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      const fallback = activeSheet ? findDefaultYAxisId(activeSheet) : '';
      setPlots((prev) => prev.map((p) => (p.yColId === id ? { ...p, yColId: fallback } : p)));
      setAxes3D((prev) => [
        prev[0] === id ? fallback : prev[0],
        prev[1] === id ? fallback : prev[1],
        prev[2] === id ? fallback : prev[2],
      ]);
    },
    [activeSheet]
  );

  const handleSelectVectorOnActive = useCallback(
    (id: string) => {
      if (!activePlotSlot) return;
      setPlots((prev) =>
        prev.map((p) => (p.id === activePlotSlot.id ? { ...p, yColId: id } : p))
      );
    },
    [activePlotSlot]
  );

  const handleXChange = useCallback(
    (nextXId: string) => {
      if (!activeSheet) return;
      const bounds = getXBounds(activeSheet, nextXId);
      setXColId(nextXId);
      setInterval(bounds);
      setPlaybackX(bounds.min);
      setIsPlaying(false);
    },
    [activeSheet]
  );

  const handlePlotYChange = useCallback(
    (plotId: string, nextYId: string) => {
      if (!activeSheet) return;
      setPlots((prev) =>
        prev.map((p) => (p.id === plotId ? { ...p, yColId: nextYId } : p))
      );
      setActivePlotId(plotId);

      // Smart X-axis pairing when user selects a real column directly right of a time column
      const smartLeftX = findSmartXAxisId(activeSheet, nextYId, false);
      if (smartLeftX && smartLeftX !== xColId) {
        const bounds = getXBounds(activeSheet, smartLeftX);
        setXColId(smartLeftX);
        setInterval(bounds);
        setPlaybackX(bounds.min);
        setIsPlaying(false);
      }
    },
    [activeSheet, xColId]
  );

  const handleAddPlot = useCallback(() => {
    if (!activeSheet || plots.length >= MAX_PLOTS) return;
    const numericCols = allColumns.filter((c) => c.isNumeric);
    const usedIds = new Set(plots.map((p) => p.yColId));
    const nextCol =
      numericCols.find((c) => !usedIds.has(c.id)) ??
      numericCols[plots.length % Math.max(1, numericCols.length)];
    if (!nextCol) return;

    const newId = `plot_${Date.now()}`;
    setPlots((prev) => [...prev, { id: newId, yColId: nextCol.id, inverted: false, offset: 0 }]);
  }, [activeSheet, plots, allColumns]);

  const handleTogglePlotInvert = useCallback((plotId: string) => {
    setPlots((prev) =>
      prev.map((p) => (p.id === plotId ? { ...p, inverted: !p.inverted } : p))
    );
  }, []);

  const handlePlotOffsetChange = useCallback((plotId: string, nextOffset: number) => {
    const clean = Number.isFinite(nextOffset) && nextOffset !== 0 ? nextOffset : 0;
    setPlots((prev) =>
      prev.map((p) => (p.id === plotId ? { ...p, offset: clean } : p))
    );
  }, []);

  const handleRemovePlot = useCallback(
    (plotId: string) => {
      setPlots((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((p) => p.id !== plotId);
        if (activePlotId === plotId) {
          setActivePlotId(next[0].id);
        }
        return next;
      });
    },
    [activePlotId]
  );

  const handleIntervalChange = useCallback((next: IntervalRange) => {
    setInterval(next);
    setPlaybackX((curr) => Math.max(next.min, Math.min(next.max, curr)));
  }, []);

  const xColumn = useMemo(
    () =>
      xColId !== ROW_INDEX_ID ? allColumns.find((c) => c.id === xColId) ?? null : null,
    [allColumns, xColId]
  );

  const xLabel =
    xColId === ROW_INDEX_ID
      ? columnRenames[ROW_INDEX_ID] ?? t.rowIndexLabel
      : xColumn?.header ?? 'X';

  const xBounds = useMemo<IntervalRange>(() => {
    if (!activeSheet) return { min: 0, max: 1 };
    return getXBounds(activeSheet, xColId);
  }, [activeSheet, xColId]);

  const isZoomed = useMemo(() => {
    const span = Math.max(xBounds.max - xBounds.min, 1e-9);
    const tol = span * 0.0005;
    return interval.min > xBounds.min + tol || interval.max < xBounds.max - tol;
  }, [interval.min, interval.max, xBounds.min, xBounds.max]);

  const xValues = xColId === ROW_INDEX_ID ? null : xColumn?.numericValues ?? null;
  const isXMonotonic = xColId === ROW_INDEX_ID ? true : Boolean(xColumn?.isMonotonicAscending);

  // Build points (with true per-plot signal inversion) for every stacked plot over the shared interval
  const plotDataList = useMemo(() => {
    if (!activeSheet) return [];
    const maxPts = plots.length >= 3 ? 1800 : INTERACTIVE_MAX_POINTS;

    return plots.map((slot, idx) => {
      const col = allColumns.find((c) => c.id === slot.yColId) ?? null;
      const palette = TRACE_COLORS[idx % TRACE_COLORS.length];
      const effectiveValues = col
        ? transformNumericValues(col.numericValues, slot.inverted, slot.offset)
        : [];
      const rangePoints = col
        ? extractPointsInRange(
            xValues,
            effectiveValues,
            activeSheet.rowCount,
            interval.min,
            interval.max,
            isXMonotonic
          )
        : [];
      const displayPoints = downsampleLTTB(rangePoints, maxPts);
      return {
        slot,
        col,
        effectiveValues,
        color: palette.line,
        fillColor: palette.fill,
        rangePoints,
        displayPoints,
        isDownsampled: displayPoints.length < rangePoints.length,
      };
    });
  }, [activeSheet, plots, allColumns, xValues, interval.min, interval.max, isXMonotonic]);

  const activePlotEntry = useMemo(
    () =>
      plotDataList.find((p) => p.slot.id === activePlotSlot?.id) ?? plotDataList[0] ?? null,
    [plotDataList, activePlotSlot]
  );

  const activeYCol = activePlotEntry?.col ?? null;
  const activeYInverted = Boolean(activePlotEntry?.slot.inverted);
  const activeYOffset = activePlotEntry?.slot.offset ?? 0;
  const activeYValues = activePlotEntry?.effectiveValues ?? [];
  const activeYLabel = activeYCol?.header ?? 'Y';
  const activeYLabelWithOffset =
    activeYOffset !== 0 ? `${activeYLabel} (${formatOffsetLabel(activeYOffset)})` : activeYLabel;
  const activeYDisplayLabel = `${activeYLabel}${formatTransformSuffix(activeYInverted, activeYOffset)}`;

  const activeYBounds = useMemo(() => {
    const pts = activePlotEntry?.rangePoints ?? [];
    if (pts.length === 0) {
      if (activeYCol?.min !== null && activeYCol?.min !== undefined && activeYCol?.max !== null && activeYCol?.max !== undefined) {
        const minBase = activeYInverted ? -activeYCol.max : activeYCol.min;
        const maxBase = activeYInverted ? -activeYCol.min : activeYCol.max;
        return { min: minBase + activeYOffset, max: maxBase + activeYOffset };
      }
      return { min: 0, max: 1 };
    }
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const y = pts[i].y;
      if (y < min) min = y;
      if (y > max) max = y;
    }
    return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : { min: 0, max: 1 };
  }, [activePlotEntry, activeYCol?.min, activeYCol?.max, activeYInverted, activeYOffset]);

  // Analysis computations strictly bound to the active plot's true (possibly inverted) values and shared interval
  const peakAnalysis = useMemo(() => {
    if (!activeSheet || !activeYCol) {
      return detectPeaksInInterval(null, [], 0, 0, 0, { ...peakSettings, enabled: false });
    }
    return detectPeaksInInterval(
      xValues,
      activeYValues,
      activeSheet.rowCount,
      interval.min,
      interval.max,
      peakSettings
    );
  }, [activeSheet, xValues, activeYCol, activeYValues, interval.min, interval.max, peakSettings]);

  const cycleAnalysis = useMemo(() => {
    if (!activeSheet || !activeYCol || peakAnalysis.peaks.length < 2) {
      return computeCyclesFromPeaks(null, [], 0, [], filterOutliers, outlierTolerancePct);
    }
    return computeCyclesFromPeaks(
      xValues,
      activeYValues,
      activeSheet.rowCount,
      peakAnalysis.peaks,
      filterOutliers,
      outlierTolerancePct
    );
  }, [
    activeSheet,
    xValues,
    activeYCol,
    activeYValues,
    peakAnalysis.peaks,
    filterOutliers,
    outlierTolerancePct,
  ]);

  const poincareIntervals = useMemo(
    () => computePoincare(peakAnalysis.peaks, 'intervals'),
    [peakAnalysis.peaks]
  );

  const poincareAmplitudes = useMemo(
    () => computePoincare(peakAnalysis.peaks, 'amplitudes'),
    [peakAnalysis.peaks]
  );

  const lyapunovResult = useMemo(() => {
    if (!activeSheet || !activeYCol) {
      return {
        value: null,
        unit: xColId === ROW_INDEX_ID ? '1/sample' : '1/s',
        cyclesUsed: 0,
      };
    }
    return computeShortTermLyapunov(
      xValues,
      activeYValues,
      activeSheet.rowCount,
      interval.min,
      interval.max,
      peakAnalysis.peaks,
      xColId === ROW_INDEX_ID
    );
  }, [
    activeSheet,
    xValues,
    activeYCol,
    activeYValues,
    interval.min,
    interval.max,
    peakAnalysis.peaks,
    xColId,
  ]);

  // Synchronized playback loop
  const intervalSpan = Math.max(interval.max - interval.min, 0);
  const trailDuration = intervalSpan * trailFraction;

  useEffect(() => {
    if (!isPlaying || intervalSpan <= 0) {
      lastFrameTimeRef.current = null;
      return;
    }

    const baseUnitsPerSecond = intervalSpan > 120 || xColId === ROW_INDEX_ID ? intervalSpan / 20 : 1;

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const dtSec = Math.min((now - lastFrameTimeRef.current) / 1000, 0.1);
      lastFrameTimeRef.current = now;

      setPlaybackX((prev) => {
        const next = prev + dtSec * baseUnitsPerSecond * playbackSpeed;
        if (next >= interval.max) {
          return interval.min;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
    };
  }, [isPlaying, interval.min, interval.max, intervalSpan, playbackSpeed, xColId]);

  const thresholdOverlay = useMemo<ThresholdLineState | null>(() => {
    if (!thresholdVisual || !peakSettings.enabled) return null;
    return {
      value: thresholdVisual.value,
      direction: peakSettings.direction,
      opacity: thresholdVisual.opacity,
    };
  }, [thresholdVisual, peakSettings.enabled, peakSettings.direction]);

  const distanceOverlay = useMemo<DistanceIntervalState | null>(() => {
    if (!distanceVisual || !peakSettings.enabled || distanceVisual.value <= 0) return null;
    const sampleCount = activePlotEntry?.rangePoints.length ?? 0;
    const span = Math.max(interval.max - interval.min, 0);
    const widthX =
      distanceVisual.unit === 'samples'
        ? sampleCount > 1 && span > 0
          ? distanceVisual.value * (span / (sampleCount - 1))
          : distanceVisual.value
        : distanceVisual.value;
    if (!Number.isFinite(widthX) || widthX <= 0) return null;
    const unitLabel = distanceVisual.unit === 'samples' ? t.samplesUnit : 's';
    return {
      widthX,
      label: `${formatTooltipNumber(distanceVisual.value)} ${unitLabel}`,
      opacity: distanceVisual.opacity,
    };
  }, [
    distanceVisual,
    peakSettings.enabled,
    activePlotEntry?.rangePoints.length,
    interval.min,
    interval.max,
    t.samplesUnit,
  ]);

  // Picker options with inline rename support
  const xPickerOptions = useMemo<AxisPickerOption[]>(() => {
    const opts: AxisPickerOption[] = [
      {
        id: ROW_INDEX_ID,
        label: columnRenames[ROW_INDEX_ID] ?? t.rowIndexLabel,
        rawName: t.rowIndexLabel,
      },
    ];
    for (const col of rawSheetColumns) {
      opts.push({
        id: col.id,
        label: col.displayLabel,
        rawName: col.header,
        disabled: !col.isNumericForX,
        meta: col.isNumericForX ? undefined : t.textMeta,
      });
    }
    return opts;
  }, [rawSheetColumns, columnRenames, t.rowIndexLabel, t.textMeta]);

  const yPickerOptions = useMemo<AxisPickerOption[]>(() => {
    return allColumns
      .filter((c) => c.isNumeric)
      .map((col) => ({
        id: col.id,
        label: col.displayLabel,
        rawName: col.header,
        meta: col.isVirtual ? t.vectorMeta : undefined,
      }));
  }, [allColumns, t.vectorMeta]);

  const handleResetZoom = useCallback(() => {
    setInterval(xBounds);
    setPlaybackX((curr) => Math.max(xBounds.min, Math.min(xBounds.max, curr)));
  }, [xBounds]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && playbackX >= interval.max) {
        setPlaybackX(interval.min);
      }
      return !prev;
    });
  }, [playbackX, interval.min, interval.max]);

  const handleResetPlayback = useCallback(() => {
    setIsPlaying(false);
    setPlaybackX(interval.min);
  }, [interval.min]);

  const handleExportJpg = useCallback(() => {
    if (!workbook || !activeSheet) return;
    const exportItems = plotDataList
      .filter((item) => item.col && item.rangePoints.length > 0)
      .map((item) => {
        const isActive = item.slot.id === activePlotEntry?.slot.id;
        return {
          points: downsampleLTTB(item.rangePoints, EXPORT_MAX_POINTS),
          peaks: isActive && peakSettings.enabled ? peakAnalysis.peaks : [],
          frequencyHz: isActive && peakSettings.enabled ? peakAnalysis.frequencyHz : null,
          yLabel:
            item.slot.offset !== 0
              ? `${item.col!.header} (${formatOffsetLabel(item.slot.offset)})`
              : item.col!.header,
          color: item.color,
          fillColor: item.fillColor,
          totalInRange: item.rangePoints.length,
          inverted: item.slot.inverted,
        };
      });

    if (exportItems.length === 0) return;

    const subtitleParts: string[] = [workbook.fileName];
    if (workbook.sheetNames.length > 1) {
      subtitleParts.push(activeSheet.name);
    }

    const defaultTitle =
      exportItems.length === 1
        ? exportItems[0].inverted
          ? `${exportItems[0].yLabel} (×−1)`
          : exportItems[0].yLabel
        : exportItems
            .map((e) => (e.inverted ? `${e.yLabel} (×−1)` : e.yLabel))
            .join('  ·  ');
    const title = customChartTitle?.trim() || defaultTitle;

    exportStackedChartsAsJpg({
      plots: exportItems,
      xLabel,
      title,
      subtitle: subtitleParts.join('  ·  '),
      interval,
      fileNameBase:
        exportItems.length === 1
          ? exportItems[0].yLabel
          : lang === 'en'
            ? `stack_${exportItems.length}_charts`
            : `stack_${exportItems.length}_grafieken`,
      lang,
    });
  }, [
    workbook,
    activeSheet,
    plotDataList,
    activePlotEntry,
    peakSettings.enabled,
    peakAnalysis.peaks,
    peakAnalysis.frequencyHz,
    xLabel,
    interval,
    customChartTitle,
    lang,
  ]);

  const handleExportCyclesJpg = useCallback(() => {
    if (!workbook || !activeSheet || !activeYCol || cycleAnalysis.keptCount === 0) return;

    const subtitleParts: string[] = [workbook.fileName];
    if (workbook.sheetNames.length > 1) {
      subtitleParts.push(activeSheet.name);
    }

    exportCycleChartAsJpg({
      result: cycleAnalysis,
      displayMode: cycleDisplayMode,
      yLabel: activeYLabelWithOffset,
      title: activeYLabelWithOffset,
      subtitle: subtitleParts.join('  ·  '),
      fileNameBase: activeYCol.header,
      inverted: activeYInverted,
      lang,
    });
  }, [workbook, activeSheet, activeYCol, activeYLabelWithOffset, cycleAnalysis, cycleDisplayMode, activeYInverted, lang]);

  const handleExportExcel = useCallback(async () => {
    if (!workbook || !activeSheet || !activeYCol || isExportingExcel) return;
    setIsExportingExcel(true);
    setError(null);
    try {
      const plotSummaries = plotDataList
        .filter((item) => item.col)
        .map((item) => {
          const rawCol = activeSheet.columns.find((c) => c.id === item.col!.id);
          return {
            colId: item.col!.id,
            label: item.col!.header,
            originalLabel: rawCol?.header,
            inverted: item.slot.inverted,
            offset: item.slot.offset,
            isActive: item.slot.id === activePlotEntry?.slot.id,
          };
        });

      const vectorDefs = vectors.map((v) => {
        const renamed = columnRenames[v.id] ?? v.name;
        const sourceNames = v.sourceColIds.map(
          (id) => allColumns.find((c) => c.id === id)?.header ?? id
        );
        return {
          name: renamed,
          formulaLabel:
            v.sourceColIds.length === 3 ? '√(x² + y² + z²)' : '√(x² + y²)',
          sources: sourceNames,
        };
      });

      const xOriginalLabel =
        xColId === ROW_INDEX_ID
          ? t.rowIndexLabel
          : activeSheet.columns.find((c) => c.id === xColId)?.header;

      await exportAnalysisToExcel({
        fileName: workbook.fileName,
        sheetName: activeSheet.name,
        hasMultipleSheets: workbook.sheetNames.length > 1,
        xColId,
        xLabel,
        xOriginalLabel,
        xValues,
        rowCount: activeSheet.rowCount,
        allColumns,
        yLabel: activeYLabelWithOffset,
        inverted: activeYInverted,
        interval,
        isIndexMode: xColId === ROW_INDEX_ID,
        plotSummaries,
        vectorDefs,
        peakSettings,
        analysis: peakAnalysis,
        cycleAnalysis,
        poincareIntervals,
        poincareAmplitudes,
        lyapunovResult,
        lang,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `${t.errExcelPrefix} ${err.message}`
          : t.errExcelGeneric
      );
    } finally {
      setIsExportingExcel(false);
    }
  }, [
    workbook,
    activeSheet,
    activeYCol,
    isExportingExcel,
    plotDataList,
    activePlotEntry,
    vectors,
    columnRenames,
    allColumns,
    xColId,
    xLabel,
    xValues,
    activeYLabelWithOffset,
    activeYInverted,
    interval,
    peakSettings,
    peakAnalysis,
    cycleAnalysis,
    poincareIntervals,
    poincareAmplitudes,
    lyapunovResult,
    lang,
    t.rowIndexLabel,
    t.errExcelPrefix,
    t.errExcelGeneric,
  ]);

  const get3DSnapshotInfo = useCallback((): Pdf3DSnapshotInfo | null => {
    const colX = allColumns.find((c) => c.id === axes3D[0]);
    const colY = allColumns.find((c) => c.id === axes3D[1]);
    const colZ = allColumns.find((c) => c.id === axes3D[2]);
    if (capture3DRef.current && colX && colY && colZ) {
      const liveAsset = capture3DRef.current();
      if (liveAsset) {
        const info: Pdf3DSnapshotInfo = {
          asset: liveAsset,
          xLabel: colX.header,
          yLabel: colY.header,
          zLabel: colZ.header,
          colorMode: colorMode3D,
        };
        cached3DSnapshotRef.current = info;
        return info;
      }
    }
    return cached3DSnapshotRef.current;
  }, [allColumns, axes3D, colorMode3D]);

  const getWaterfallSnapshot = useCallback((): CanvasJpegAsset | null => {
    if (captureWaterfallRef.current) {
      const live = captureWaterfallRef.current();
      if (live) {
        cachedWaterfallSnapshotRef.current = live;
        return live;
      }
    }
    return cachedWaterfallSnapshotRef.current;
  }, []);

  const handleCycleViewModeChange = useCallback(
    (nextMode: '2d' | '3d') => {
      if (cycleViewMode === '3d' && nextMode !== '3d') {
        getWaterfallSnapshot();
      }
      setCycleViewMode(nextMode);
    },
    [cycleViewMode, getWaterfallSnapshot]
  );

  const handleTabChange = useCallback(
    (nextTab: AnalysisTab) => {
      if (activeTab === '3d' && nextTab !== '3d') {
        get3DSnapshotInfo();
      }
      if (activeTab === 'cycles' && cycleViewMode === '3d' && nextTab !== 'cycles') {
        getWaterfallSnapshot();
      }
      setActiveTab(nextTab);
    },
    [activeTab, cycleViewMode, get3DSnapshotInfo, getWaterfallSnapshot]
  );

  const handleExportPdf = useCallback(async () => {
    if (!workbook || !activeSheet || !activeYCol || isExportingPdf) return;
    setIsExportingPdf(true);
    setError(null);
    try {
      const stackedExportItems = plotDataList
        .filter((item) => item.col && item.rangePoints.length > 0)
        .map((item) => {
          const isActive = item.slot.id === activePlotEntry?.slot.id;
          return {
            points: downsampleLTTB(item.rangePoints, EXPORT_MAX_POINTS),
            peaks: isActive && peakSettings.enabled ? peakAnalysis.peaks : [],
            frequencyHz: isActive && peakSettings.enabled ? peakAnalysis.frequencyHz : null,
            yLabel:
              item.slot.offset !== 0
                ? `${item.col!.header} (${formatOffsetLabel(item.slot.offset)})`
                : item.col!.header,
            color: item.color,
            fillColor: item.fillColor,
            totalInRange: item.rangePoints.length,
            inverted: item.slot.inverted,
          };
        });

      const plotSummaries = plotDataList
        .filter((item) => item.col)
        .map((item) => {
          const rawCol = activeSheet.columns.find((c) => c.id === item.col!.id);
          return {
            label: item.col!.header,
            originalLabel: rawCol?.header,
            inverted: item.slot.inverted,
            offset: item.slot.offset,
            isActive: item.slot.id === activePlotEntry?.slot.id,
            pointCount: item.rangePoints.length,
          };
        });

      const vectorDefs = vectors.map((v) => {
        const renamed = columnRenames[v.id] ?? v.name;
        const sourceNames = v.sourceColIds.map(
          (id) => allColumns.find((c) => c.id === id)?.header ?? id
        );
        return {
          name: renamed,
          formulaLabel: v.sourceColIds.length === 3 ? 'sqrt(x^2 + y^2 + z^2)' : 'sqrt(x^2 + y^2)',
          sources: sourceNames,
        };
      });

      const xOriginalLabel =
        xColId === ROW_INDEX_ID
          ? t.rowIndexLabel
          : activeSheet.columns.find((c) => c.id === xColId)?.header;

      await exportAnalysisReportPdf({
        fileName: workbook.fileName,
        sheetName: activeSheet.name,
        hasMultipleSheets: workbook.sheetNames.length > 1,
        xLabel,
        xOriginalLabel,
        interval,
        isIndexMode: xColId === ROW_INDEX_ID,
        activeYLabel: activeYLabelWithOffset,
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
        snapshot3D: get3DSnapshotInfo(),
        snapshot3DWaterfall: getWaterfallSnapshot(),
        lang,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `${t.errPdfPrefix} ${err.message}`
          : t.errPdfGeneric
      );
    } finally {
      setIsExportingPdf(false);
    }
  }, [
    workbook,
    activeSheet,
    activeYCol,
    isExportingPdf,
    plotDataList,
    activePlotEntry,
    peakSettings,
    peakAnalysis,
    vectors,
    columnRenames,
    allColumns,
    xColId,
    xLabel,
    interval,
    activeYLabelWithOffset,
    activeYInverted,
    cycleAnalysis,
    cycleDisplayMode,
    poincareIntervals,
    lyapunovResult,
    get3DSnapshotInfo,
    getWaterfallSnapshot,
    lang,
    t.rowIndexLabel,
    t.errPdfPrefix,
    t.errPdfGeneric,
  ]);

  const handle3DAxisChange = useCallback((axis: 'x' | 'y' | 'z', colId: string) => {
    setAxes3D((prev) => {
      if (axis === 'x') return [colId, prev[1], prev[2]];
      if (axis === 'y') return [prev[0], colId, prev[2]];
      return [prev[0], prev[1], colId];
    });
  }, []);

  const canExportAny = plotDataList.some((item) => item.col && item.rangePoints.length > 0);
  const subplotHeightClass =
    plots.length === 1
      ? 'h-[380px] sm:h-[420px] lg:h-[450px]'
      : plots.length === 2
        ? 'h-[230px] sm:h-[250px]'
        : plots.length === 3
          ? 'h-[190px] sm:h-[205px]'
          : 'h-[165px] sm:h-[180px]';

  return (
    <AppSettingsContext.Provider value={settingsContextValue}>
      <div className="min-h-screen bg-[#f8f9fb] text-slate-900 flex flex-col">
        {/* Primary brand header (#663366) */}
        <header className="bg-[#663366] text-white">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
            <h1 className="inline-flex items-center gap-1.5 text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
              <BrandLogo size={24} variant="onDark" />
              <span>{t.appTitle}</span>
            </h1>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'nl' ? 'en' : 'nl'))}
                aria-label={t.languageSwitchLabel}
                title={t.languageSwitchLabel}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium text-white/90 transition-colors hover:bg-white/20 whitespace-nowrap"
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === 'nl' ? 'EN' : 'NL'}
              </button>
              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                aria-label={isDark ? t.themeToLight : t.themeToDark}
                title={isDark ? t.themeToLight : t.themeToDark}
                aria-pressed={isDark}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white/90 transition-colors hover:bg-white/20"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <div className="flex h-[3px] w-full" aria-hidden="true">
            <div className="flex-[7] bg-[#E5007D]" />
            <div className="flex-[3] bg-[#0076E0]" />
            <div className="flex-[2] bg-[#008387]" />
            <div className="flex-1 bg-[#EE7425]" />
          </div>
        </header>

        {/* Hidden file input triggered by 'Ander bestand' in the top menu bar */}
        <input
          ref={topFileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="sr-only"
          aria-label={t.chooseFileAria}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelect(file);
            e.target.value = '';
          }}
        />

        {/* Top action bar: file buttons left, export buttons centered (hidden on home screen) */}
        {activeSheet && (
          <nav
            aria-label={t.exportsAria}
            className="border-b border-slate-200 bg-white/90 px-5 py-2.5 sm:px-8"
          >
            <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-2.5 md:grid-cols-[1fr_auto_1fr]">
              {/* Left-aligned file actions */}
              <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
                <button
                  type="button"
                  onClick={() => topFileInputRef.current?.click()}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.otherFile}
                </button>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap"
                >
                  {t.loadSampleData}
                </button>
              </div>

              {/* Centered export actions */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportJpg}
                  disabled={!canExportAny}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#E5007D] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#c4006b] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.jpgExport}
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={!canExportAny || isExportingPdf}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#663366] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#532953] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  {isExportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {t.pdfExport}
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={!canExportAny || isExportingExcel}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#257D25] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1e661e] dark:bg-[#2a862a] dark:hover:bg-[#237023] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  {isExportingExcel ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {t.excelExport}
                </button>
              </div>

              {/* Right spacer to keep exports strictly centered on desktop */}
              <div className="hidden md:block" aria-hidden="true" />
            </div>
          </nav>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-6 sm:px-8 sm:py-7">
          <div className="flex flex-col gap-5">
          {!activeSheet && (
            <>
              <section className="rounded-lg border border-slate-200 bg-white px-5 py-4 text-center sm:px-6">
                <p className="text-sm font-medium text-slate-700 sm:text-base">
                  {t.datasetIntroPrompt}
                </p>
              </section>

              <FileUploadBar
                workbook={workbook}
                activeSheetName=""
                rowCount={0}
                columnCount={0}
                isLoading={isLoading}
                error={error}
                onFileSelect={handleFileSelect}
                onSheetChange={handleSheetChange}
                onLoadSample={handleLoadSample}
              />
            </>
          )}

          {activeSheet && error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:px-5"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* 2. Gestapelde hoofdgrafieken (1–4) met directe as-selectie + rechter zijmenu */}
          {activeSheet && (
            <>
              <div
                className={`grid grid-cols-1 gap-5 items-start ${
                  isSidebarOpen ? 'lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_320px]' : ''
                }`}
              >
                <section
                  aria-label={t.chartsAria}
                  className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 sm:p-6"
                >
                  {/* Top metadata row: loaded filename left (+ sheet selector), + & sidebar toggle right */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <div className="flex items-center gap-2 min-w-0 text-xs text-slate-500">
                        {isLoading ? (
                          <Loader2
                            className="h-3.5 w-3.5 shrink-0 animate-spin text-[#663366]"
                            aria-hidden="true"
                          />
                        ) : (
                          <FileSpreadsheet
                            className="h-3.5 w-3.5 shrink-0 text-[#663366]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate font-medium text-slate-700 max-w-[260px] sm:max-w-[420px]">
                          {workbook?.fileName}
                        </span>
                      </div>
                      {workbook && workbook.sheetNames.length > 1 && (
                        <div className="relative shrink-0">
                          <select
                            value={activeSheet.name}
                            onChange={(e) => handleSheetChange(e.target.value)}
                            aria-label={t.chooseSheetAria}
                            className="appearance-none rounded-md border border-slate-300 bg-white pl-2.5 pr-7 py-0.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-400 focus:border-[#0076E0] focus:outline-none"
                          >
                            {workbook.sheetNames.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleAddPlot}
                        disabled={plots.length >= MAX_PLOTS}
                        aria-label={t.addChartAria}
                        title={`${t.addChartAria} (${plots.length}/${MAX_PLOTS})`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#663366]/35 bg-[#f5edf5]/60 text-sm font-semibold text-[#663366] transition-colors hover:bg-[#f5edf5] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {!isSidebarOpen && (
                        <button
                          type="button"
                          onClick={() => setIsSidebarOpen(true)}
                          aria-label={t.showSidebar}
                          title={t.showSidebar}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#663366]"
                        >
                          <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Centered editable chart title directly above the chart */}
                  <div className="mb-3 flex justify-center px-2">
                    {isEditingChartTitle ? (
                      <input
                        type="text"
                        autoFocus
                        value={chartTitleDraft}
                        aria-label={t.editChartTitleAria}
                        onChange={(e) => setChartTitleDraft(e.target.value)}
                        onBlur={() => {
                          const trimmed = chartTitleDraft.trim();
                          setCustomChartTitle(trimmed || null);
                          setIsEditingChartTitle(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const trimmed = chartTitleDraft.trim();
                            setCustomChartTitle(trimmed || null);
                            setIsEditingChartTitle(false);
                          } else if (e.key === 'Escape') {
                            setIsEditingChartTitle(false);
                          }
                        }}
                        className="w-full max-w-md rounded-md border border-[#0076E0] bg-white px-3 py-1 text-center text-base font-semibold tracking-tight text-[#663366] focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const currentTitle =
                            customChartTitle ??
                            (plots.length === 1 ? activeYDisplayLabel : t.nCharts(plots.length));
                          setChartTitleDraft(currentTitle);
                          setIsEditingChartTitle(true);
                        }}
                        title={t.editChartTitleAria}
                        aria-label={t.editChartTitleAria}
                        className="max-w-full rounded px-2 py-0.5 text-center text-base font-semibold tracking-tight text-[#663366] transition-colors hover:bg-[#f5edf5]/60 truncate"
                      >
                        {customChartTitle ??
                          (plots.length === 1 ? activeYDisplayLabel : t.nCharts(plots.length))}
                      </button>
                    )}
                  </div>

                  {/* Stacked plots with aligned Y-axes and clickable axis labels */}
                  <div className="flex flex-col gap-3">
                    {plotDataList.map((entry, idx) => {
                      const isActivePlot = entry.slot.id === activePlotSlot?.id;
                      const isBottomPlot = idx === plotDataList.length - 1;
                      const colLabel = entry.col?.header ?? t.pickSignal;
                      const overlay = computePlaybackOverlay(
                        entry.rangePoints,
                        playbackX,
                        trailDuration
                      );

                      return (
                        <div
                          key={entry.slot.id}
                          onClick={() => {
                            if (plots.length > 1) setActivePlotId(entry.slot.id);
                          }}
                          className={`relative rounded-md transition-colors ${
                            plots.length > 1
                              ? isActivePlot
                                ? 'bg-[#f5edf5]/25 ring-1 ring-[#663366]/30 p-2'
                                : 'hover:bg-slate-50/70 p-2 cursor-pointer'
                              : ''
                          }`}
                        >
                          {/* Subtle per-plot header/corner controls (invert toggle on every plot) */}
                          {plots.length > 1 ? (
                            <div className="mb-1 flex items-center justify-between gap-2 pl-9 pr-1 text-[11px]">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="inline-block h-2 w-2 rounded-full shrink-0"
                                  style={{ backgroundColor: entry.color }}
                                  aria-hidden="true"
                                />
                                <span className="font-medium text-slate-700 truncate">
                                  {colLabel}
                                  {formatTransformSuffix(entry.slot.inverted, entry.slot.offset)}
                                </span>
                                {isActivePlot && (
                                  <span className="text-[#E5007D] font-medium shrink-0">
                                    {t.activeForAnalysis}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono tabular-nums text-slate-400 mr-0.5">
                                  {entry.isDownsampled
                                    ? `${formatInteger(entry.displayPoints.length)} / ${formatInteger(entry.rangePoints.length)}`
                                    : `${formatInteger(entry.rangePoints.length)}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleTogglePlotInvert(entry.slot.id);
                                  }}
                                  aria-pressed={entry.slot.inverted}
                                  aria-label={t.invertSignalAria(colLabel)}
                                  title={
                                    entry.slot.inverted
                                      ? t.invertActiveTitle
                                      : t.invertInactiveTitle
                                  }
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors whitespace-nowrap ${
                                    entry.slot.inverted
                                      ? 'border-[#0076E0]/50 bg-[#ebf5fe] text-[#0076E0]'
                                      : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-800'
                                  }`}
                                >
                                  <FlipVertical2 className="h-3 w-3" aria-hidden="true" />
                                  {t.invertButtonLabel}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemovePlot(entry.slot.id);
                                  }}
                                  aria-label={t.closeChartAria(colLabel)}
                                  className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                                >
                                  <X className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mb-1 flex items-center justify-end pr-1">
                              <button
                                type="button"
                                onClick={() => handleTogglePlotInvert(entry.slot.id)}
                                aria-pressed={entry.slot.inverted}
                                aria-label={t.invertSignalAria(colLabel)}
                                title={
                                  entry.slot.inverted
                                    ? t.invertActiveTitle
                                    : t.invertInactiveTitle
                                }
                                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  entry.slot.inverted
                                    ? 'border-[#0076E0]/50 bg-[#ebf5fe] text-[#0076E0]'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-800'
                                }`}
                              >
                                <FlipVertical2 className="h-3 w-3" aria-hidden="true" />
                                {t.invertButtonLabel}
                              </button>
                            </div>
                          )}

                          <div className="flex items-center gap-1.5 min-w-0">
                            {/* Clickable vertical Y-axis label */}
                            <AxisLabelPicker
                              label={`${colLabel}${formatTransformSuffix(entry.slot.inverted, entry.slot.offset)}`}
                              value={entry.slot.yColId}
                              options={yPickerOptions}
                              orientation="y"
                              colorClass={idx === 0 ? 'text-[#663366]' : 'text-slate-700'}
                              pickerTitle={t.pickOrRenameY}
                              onSelect={(nextId) => handlePlotYChange(entry.slot.id, nextId)}
                              onRename={handleRenameColumn}
                            />

                            <div className="flex-1 min-w-0">
                              {entry.rangePoints.length > 0 ? (
                                <TimeSeriesChart
                                  points={entry.displayPoints}
                                  peaks={
                                    isActivePlot && peakSettings.enabled ? peakAnalysis.peaks : []
                                  }
                                  xLabel={xLabel}
                                  yLabel={`${colLabel}${formatTransformSuffix(entry.slot.inverted, entry.slot.offset)}`}
                                  interval={interval}
                                  isMonotonic={isXMonotonic}
                                  lineColor={entry.color}
                                  fillColor={entry.fillColor}
                                  heightClass={subplotHeightClass}
                                  showXTicks={isBottomPlot}
                                  fixedYAxisWidth={66}
                                  playbackState={overlay}
                                  thresholdState={isActivePlot ? thresholdOverlay : null}
                                  distanceState={isActivePlot ? distanceOverlay : null}
                                />
                              ) : (
                                <div
                                  className={`flex ${subplotHeightClass} items-center justify-center rounded border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500`}
                                >
                                  {t.noValidPoints}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Shared clickable X-axis label directly beneath bottom plot */}
                    <div className="flex items-center justify-center pl-14 pt-0.5">
                      <AxisLabelPicker
                        label={xLabel}
                        value={xColId}
                        options={xPickerOptions}
                        orientation="x"
                        colorClass="text-slate-700"
                        pickerTitle={t.pickOrRenameX}
                        onSelect={handleXChange}
                        onRename={handleRenameColumn}
                      />
                    </div>
                  </div>

                  {/* Single shared interval slider & synchronized playback bar */}
                  <IntervalSelector
                    bounds={xBounds}
                    value={interval}
                    xLabel={xLabel}
                    onChange={handleIntervalChange}
                    onReset={handleResetZoom}
                    isZoomed={isZoomed}
                  />

                  <PlaybackBar
                    bounds={interval}
                    currentX={playbackX}
                    isPlaying={isPlaying}
                    speed={playbackSpeed}
                    trailSeconds={trailDuration}
                    xLabel={xLabel}
                    onTogglePlay={handleTogglePlay}
                    onReset={handleResetPlayback}
                    onScrub={(x) => {
                      setIsPlaying(false);
                      setPlaybackX(x);
                    }}
                    onSpeedChange={setPlaybackSpeed}
                    onTrailChange={setTrailFraction}
                  />
                </section>

                {/* Rechter zijmenu: Creëer resultante bovenaan, offset & piekdetectie eronder */}
                {isSidebarOpen && (
                  <ChartSidebar
                    settings={peakSettings}
                    yBounds={activeYBounds}
                    activePlotLabel={activeYDisplayLabel}
                    activePlotOffset={activeYOffset}
                    xIntervalSpan={Math.max(interval.max - interval.min, 0)}
                    visibleSampleCount={activePlotEntry?.rangePoints.length ?? 0}
                    onPlotOffsetChange={(nextOffset) => {
                      if (activePlotSlot) {
                        handlePlotOffsetChange(activePlotSlot.id, nextOffset);
                      }
                    }}
                    onSettingsChange={setPeakSettings}
                    onThresholdAdjust={handleThresholdAdjust}
                    onDistanceAdjust={handleDistanceAdjust}
                    onHideSidebar={() => setIsSidebarOpen(false)}
                    sourceColumns={rawSheetColumns}
                    vectors={vectors}
                    activeYColId={activePlotSlot?.yColId ?? ''}
                    onAddVector={handleAddVector}
                    onRemoveVector={handleRemoveVector}
                    onSelectVector={handleSelectVectorOnActive}
                  />
                )}
              </div>

              {/* 3. Vervolganalyses (modulaire tabbladen) */}
              <section
                aria-label={t.analysesAria}
                className="rounded-lg border border-slate-200 bg-white"
              >
                <div
                  role="tablist"
                  aria-label={t.tabPartsAria}
                  className="flex items-center gap-1 overflow-x-auto rounded-t-lg border-b border-slate-200 bg-slate-50/70 px-4 pt-2 sm:px-6"
                >
                  {(
                    [
                      { id: 'peaks', label: t.tabPeaks },
                      { id: 'cycles', label: t.tabCycles },
                      { id: 'poincare', label: t.tabStability },
                      { id: '3d', label: t.tab3D },
                    ] as { id: AnalysisTab; label: string }[]
                  ).map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => handleTabChange(tab.id)}
                        className={`border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'border-[#663366] text-[#663366]'
                            : 'border-transparent text-slate-600 hover:text-[#663366]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="p-5 sm:p-6">
                  {activeTab === 'peaks' && (
                    <PeakControlsPanel analysis={peakAnalysis} />
                  )}

                  {activeTab === 'cycles' && (
                    <CyclePlot
                      result={cycleAnalysis}
                      yLabel={activeYLabelWithOffset}
                      displayMode={cycleDisplayMode}
                      onDisplayModeChange={setCycleDisplayMode}
                      filterOutliers={filterOutliers}
                      onFilterOutliersChange={setFilterOutliers}
                      outlierTolerancePct={outlierTolerancePct}
                      onOutlierToleranceChange={setOutlierTolerancePct}
                      onExportJpg={handleExportCyclesJpg}
                      inverted={activeYInverted}
                      viewMode={cycleViewMode}
                      onViewModeChange={handleCycleViewModeChange}
                      playbackX={playbackX}
                      intervalMin={interval.min}
                      intervalMax={interval.max}
                      onWaterfallSnapshotReady={(fn) => {
                        captureWaterfallRef.current = fn;
                      }}
                      onWaterfallSnapshotCaptured={(asset) => {
                        cachedWaterfallSnapshotRef.current = asset;
                      }}
                    />
                  )}

                  {activeTab === 'poincare' && (
                    <PoincarePlot
                      intervalResult={poincareIntervals}
                      amplitudeResult={poincareAmplitudes}
                      lyapunovResult={lyapunovResult}
                      xUnitLabel={xLabel}
                      yLabel={activeYDisplayLabel}
                      isIndexMode={xColId === ROW_INDEX_ID}
                    />
                  )}

                  {activeTab === '3d' && (
                    <Suspense
                      fallback={
                        <div className="flex h-[400px] sm:h-[440px] items-center justify-center gap-2 rounded-md border border-slate-200 bg-slate-50/50 text-sm text-slate-500">
                          <Loader2
                            className="h-4 w-4 animate-spin text-[#663366]"
                            aria-hidden="true"
                          />
                          {t.loading3D}
                        </div>
                      }
                    >
                      <LazyPlot3D
                        columns={allColumns}
                        xColId={axes3D[0]}
                        yColId={axes3D[1]}
                        zColId={axes3D[2]}
                        onAxisChange={handle3DAxisChange}
                        timeValues={xValues}
                        rowCount={activeSheet.rowCount}
                        intervalMin={interval.min}
                        intervalMax={interval.max}
                        peaks={peakSettings.enabled ? peakAnalysis.peaks : []}
                        colorMode={colorMode3D}
                        onColorModeChange={setColorMode3D}
                        playbackX={playbackX}
                        trailDuration={trailDuration}
                        onSnapshotReady={(fn) => {
                          capture3DRef.current = fn;
                        }}
                      />
                    </Suspense>
                  )}
                </div>
              </section>
            </>
          )}
          </div>
        </main>
      </div>
    </AppSettingsContext.Provider>
  );
}
