import {
  DescriptiveStats,
  DetectedPeak,
  PeakAnalysisResult,
  PeakSettings,
} from '../types/data';

/**
 * Computes central tendency and dispersion statistics (sample SD, n-1 when n >= 2).
 */
export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  const n = values.length;
  if (n === 0) {
    return { count: 0, mean: null, median: null, sd: null, min: null, max: null };
  }

  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (let i = 0; i < n; i++) {
    const v = values[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }

  const mean = sum / n;

  let sd = 0;
  if (n >= 2) {
    let sqDiffSum = 0;
    for (let i = 0; i < n; i++) {
      const diff = values[i] - mean;
      sqDiffSum += diff * diff;
    }
    sd = Math.sqrt(sqDiffSum / (n - 1));
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const median = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  return { count: n, mean, median, sd, min, max };
}

interface RawPoint {
  rowIndex: number;
  x: number;
  y: number;
}

interface CandidatePeak extends RawPoint {
  localIdx: number;
  direction: 'positive' | 'negative';
  prominence: number;
}

/**
 * Computes topological prominence of a local extremum within a contiguous array of values.
 * For a positive peak, measures the minimum drop to reach a higher peak (or edge).
 * For a negative peak, measures the minimum rise to reach a deeper valley (or edge).
 */
function computeProminence(
  ys: number[],
  idx: number,
  direction: 'positive' | 'negative'
): number {
  const val = ys[idx];
  const n = ys.length;

  if (direction === 'positive') {
    let leftMin = val;
    for (let i = idx - 1; i >= 0; i--) {
      if (ys[i] > val) break;
      if (ys[i] < leftMin) leftMin = ys[i];
    }

    let rightMin = val;
    for (let i = idx + 1; i < n; i++) {
      if (ys[i] > val) break;
      if (ys[i] < rightMin) rightMin = ys[i];
    }

    const refBase = Math.max(leftMin, rightMin);
    return Math.max(0, val - refBase);
  }

  // Negative peak (valley)
  let leftMax = val;
  for (let i = idx - 1; i >= 0; i--) {
    if (ys[i] < val) break;
    if (ys[i] > leftMax) leftMax = ys[i];
  }

  let rightMax = val;
  for (let i = idx + 1; i < n; i++) {
    if (ys[i] < val) break;
    if (ys[i] > rightMax) rightMax = ys[i];
  }

  const refBase = Math.min(leftMax, rightMax);
  return Math.max(0, refBase - val);
}

/**
 * Detects positive, negative, or bidirectional peaks within the active interval [xMin, xMax].
 * Uses greedy amplitude-ordered non-maximum suppression to enforce minDistance cleanly.
 * Computes only global frequency: count / intervalDuration.
 */
export function detectPeaksInInterval(
  xValues: (number | null)[] | null,
  yValues: (number | null)[],
  rowCount: number,
  xMin: number,
  xMax: number,
  settings: PeakSettings
): PeakAnalysisResult {
  const intervalDuration = Math.max(0, xMax - xMin);

  // Extract valid points in interval preserving index
  const points: RawPoint[] = [];
  const signalYs: number[] = [];

  for (let r = 0; r < rowCount; r++) {
    const x = xValues === null ? r : xValues[r];
    const y = yValues[r];
    if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
      continue;
    }
    if (x >= xMin && x <= xMax) {
      points.push({ rowIndex: r, x, y });
      signalYs.push(y);
    }
  }

  const signalStats = computeDescriptiveStats(signalYs);

  if (!settings.enabled || points.length < 3) {
    return {
      peaks: [],
      signalStats,
      peakStats: computeDescriptiveStats([]),
      intervalStats: computeDescriptiveStats([]),
      intervalDuration,
      frequencyHz: null,
    };
  }

  // Ensure monotonic order by X for peak neighborhood checks
  let sortedPoints = points;
  let sortedYs = signalYs;
  let isSorted = true;
  for (let i = 1; i < points.length; i++) {
    if (points[i].x < points[i - 1].x) {
      isSorted = false;
      break;
    }
  }
  if (!isSorted) {
    sortedPoints = [...points].sort((a, b) => a.x - b.x);
    sortedYs = sortedPoints.map((p) => p.y);
  }

  const n = sortedPoints.length;
  const candidates: CandidatePeak[] = [];

  const wantPositive = settings.direction === 'positive' || settings.direction === 'both';
  const wantNegative = settings.direction === 'negative' || settings.direction === 'both';

  const checkHeightPositive = (y: number) => {
    if (settings.minHeight === null || !Number.isFinite(settings.minHeight)) return true;
    return y >= settings.minHeight;
  };

  const checkHeightNegative = (y: number) => {
    if (settings.minHeight === null || !Number.isFinite(settings.minHeight)) return true;
    const threshold =
      settings.direction === 'both'
        ? -Math.abs(settings.minHeight)
        : settings.minHeight > 0
          ? -settings.minHeight
          : settings.minHeight;
    return y <= threshold;
  };

  // Detect local maxima and minima (handling flat plateaus by choosing midpoint)
  for (let i = 1; i < n - 1; i++) {
    const prev = sortedYs[i - 1];
    const curr = sortedYs[i];
    const next = sortedYs[i + 1];

    if (wantPositive && curr >= prev && curr >= next && (curr > prev || curr > next)) {
      // Handle flat plateau: find end index of equal height
      let endIdx = i;
      while (endIdx < n - 1 && sortedYs[endIdx + 1] === curr) {
        endIdx++;
      }
      if (endIdx < n - 1 && sortedYs[endIdx + 1] < curr) {
        const midIdx = Math.floor((i + endIdx) / 2);
        if (checkHeightPositive(curr)) {
          const prom = computeProminence(sortedYs, midIdx, 'positive');
          if (
            settings.minProminence === null ||
            !Number.isFinite(settings.minProminence) ||
            prom >= settings.minProminence
          ) {
            candidates.push({
              ...sortedPoints[midIdx],
              localIdx: midIdx,
              direction: 'positive',
              prominence: prom,
            });
          }
        }
        i = endIdx;
        continue;
      }
    }

    if (wantNegative && curr <= prev && curr <= next && (curr < prev || curr < next)) {
      let endIdx = i;
      while (endIdx < n - 1 && sortedYs[endIdx + 1] === curr) {
        endIdx++;
      }
      if (endIdx < n - 1 && sortedYs[endIdx + 1] > curr) {
        const midIdx = Math.floor((i + endIdx) / 2);
        if (checkHeightNegative(curr)) {
          const prom = computeProminence(sortedYs, midIdx, 'negative');
          if (
            settings.minProminence === null ||
            !Number.isFinite(settings.minProminence) ||
            prom >= settings.minProminence
          ) {
            candidates.push({
              ...sortedPoints[midIdx],
              localIdx: midIdx,
              direction: 'negative',
              prominence: prom,
            });
          }
        }
        i = endIdx;
      }
    }
  }

  // Sort candidates strongest-first for non-maximum suppression
  candidates.sort((a, b) => {
    const scoreA =
      settings.direction === 'negative' ? -a.y : settings.direction === 'both' ? Math.abs(a.y) : a.y;
    const scoreB =
      settings.direction === 'negative' ? -b.y : settings.direction === 'both' ? Math.abs(b.y) : b.y;
    return scoreB - scoreA;
  });

  const minDist = Math.max(0, Number.isFinite(settings.minDistance) ? settings.minDistance : 0);
  const kept: CandidatePeak[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    let tooClose = false;

    if (minDist > 0) {
      for (let j = 0; j < kept.length; j++) {
        const other = kept[j];
        const dist =
          settings.minDistanceUnit === 'seconds'
            ? Math.abs(cand.x - other.x)
            : Math.abs(cand.localIdx - other.localIdx);
        if (dist < minDist) {
          tooClose = true;
          break;
        }
      }
    }

    if (!tooClose) {
      kept.push(cand);
    }
  }

  // Sort chronologically by X
  kept.sort((a, b) => a.x - b.x);

  const peaks: DetectedPeak[] = [];
  const peakYs: number[] = [];
  const intervals: number[] = [];

  for (let i = 0; i < kept.length; i++) {
    const p = kept[i];
    const intervalFromPrev = i > 0 ? p.x - kept[i - 1].x : null;
    if (intervalFromPrev !== null && intervalFromPrev >= 0) {
      intervals.push(intervalFromPrev);
    }
    peakYs.push(p.y);
    peaks.push({
      peakNumber: i + 1,
      rowIndex: p.rowIndex,
      x: p.x,
      y: p.y,
      direction: p.direction,
      prominence: p.prominence,
      intervalFromPrev,
    });
  }

  const frequencyHz =
    intervalDuration > 0 && peaks.length > 0 ? peaks.length / intervalDuration : null;

  return {
    peaks,
    signalStats,
    peakStats: computeDescriptiveStats(peakYs),
    intervalStats: computeDescriptiveStats(intervals),
    intervalDuration,
    frequencyHz,
  };
}
