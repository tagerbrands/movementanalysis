import { CycleAnalysisResult, CycleTrace, DetectedPeak } from '../types/data';
import { computeDescriptiveStats } from './peaks';

const NORMALIZED_LENGTH = 101; // 0%, 1%, ..., 100%

/**
 * Linearly interpolates a sorted (xs, ys) segment to exactly 101 evenly spaced points (0-100%).
 */
function resampleSegmentTo101(xs: number[], ys: number[]): (number | null)[] {
  const m = xs.length;
  const result: (number | null)[] = new Array(NORMALIZED_LENGTH).fill(null);
  if (m < 2) return result;

  const startX = xs[0];
  const endX = xs[m - 1];
  const duration = endX - startX;
  if (duration <= 0) return result;

  let cursor = 0;
  for (let p = 0; p < NORMALIZED_LENGTH; p++) {
    const targetX = startX + (p / (NORMALIZED_LENGTH - 1)) * duration;

    while (cursor < m - 2 && xs[cursor + 1] < targetX) {
      cursor++;
    }

    const x0 = xs[cursor];
    const x1 = xs[cursor + 1];
    const y0 = ys[cursor];
    const y1 = ys[cursor + 1];

    if (x1 === x0) {
      result[p] = (y0 + y1) / 2;
    } else {
      const t = (targetX - x0) / (x1 - x0);
      result[p] = y0 + t * (y1 - y0);
    }
  }

  return result;
}

/**
 * Segments the active signal into cycles between consecutive detected peaks,
 * resamples each cycle to 0-100% (101 points), applies optional duration-based
 * outlier filtering relative to the median duration, and computes mean + ±1 SD bands.
 */
export function computeCyclesFromPeaks(
  xValues: (number | null)[] | null,
  yValues: (number | null)[],
  rowCount: number,
  peaks: DetectedPeak[],
  filterOutliers: boolean,
  outlierTolerancePct: number
): CycleAnalysisResult {
  const emptyCurve = new Array<number | null>(NORMALIZED_LENGTH).fill(null);

  if (peaks.length < 2) {
    return {
      cycles: [],
      keptCount: 0,
      outlierCount: 0,
      medianDuration: null,
      meanCurve: emptyCurve,
      sdCurve: emptyCurve,
      upperCurve: emptyCurve,
      lowerCurve: emptyCurve,
      durationStats: computeDescriptiveStats([]),
    };
  }

  // First pass: extract durations to compute median duration for outlier filtering
  const rawDurations: number[] = [];
  for (let i = 0; i < peaks.length - 1; i++) {
    rawDurations.push(peaks[i + 1].x - peaks[i].x);
  }

  const durationSummary = computeDescriptiveStats(rawDurations);
  const medianDuration = durationSummary.median;
  const tolFraction = Math.max(0.05, Math.min(2, outlierTolerancePct / 100));

  const cycles: CycleTrace[] = [];
  const keptDurations: number[] = [];

  for (let i = 0; i < peaks.length - 1; i++) {
    const startPeak = peaks[i];
    const endPeak = peaks[i + 1];
    const duration = endPeak.x - startPeak.x;

    const isOutlier =
      filterOutliers && medianDuration !== null && medianDuration > 0
        ? Math.abs(duration - medianDuration) / medianDuration > tolFraction
        : false;

    const segXs: number[] = [];
    const segYs: number[] = [];

    const startRow = Math.max(0, Math.min(startPeak.rowIndex, endPeak.rowIndex));
    const endRow = Math.min(rowCount - 1, Math.max(startPeak.rowIndex, endPeak.rowIndex));

    for (let r = startRow; r <= endRow; r++) {
      const x = xValues === null ? r : xValues[r];
      const y = yValues[r];
      if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
        continue;
      }
      if (x >= startPeak.x && x <= endPeak.x) {
        segXs.push(x);
        segYs.push(y);
      }
    }

    // Ensure ascending order inside segment
    let needsSort = false;
    for (let k = 1; k < segXs.length; k++) {
      if (segXs[k] < segXs[k - 1]) {
        needsSort = true;
        break;
      }
    }
    if (needsSort) {
      const pairs = segXs.map((x, idx) => ({ x, y: segYs[idx] })).sort((a, b) => a.x - b.x);
      segXs.length = 0;
      segYs.length = 0;
      for (const pair of pairs) {
        segXs.push(pair.x);
        segYs.push(pair.y);
      }
    }

    const values = resampleSegmentTo101(segXs, segYs);

    cycles.push({
      cycleIndex: i + 1,
      startX: startPeak.x,
      endX: endPeak.x,
      duration,
      isOutlier,
      values,
    });

    if (!isOutlier && duration > 0) {
      keptDurations.push(duration);
    }
  }

  const keptCycles = cycles.filter((c) => !c.isOutlier);
  const meanCurve: (number | null)[] = new Array(NORMALIZED_LENGTH).fill(null);
  const sdCurve: (number | null)[] = new Array(NORMALIZED_LENGTH).fill(null);
  const upperCurve: (number | null)[] = new Array(NORMALIZED_LENGTH).fill(null);
  const lowerCurve: (number | null)[] = new Array(NORMALIZED_LENGTH).fill(null);

  if (keptCycles.length > 0) {
    for (let p = 0; p < NORMALIZED_LENGTH; p++) {
      const vals: number[] = [];
      for (let c = 0; c < keptCycles.length; c++) {
        const v = keptCycles[c].values[p];
        if (v !== null && Number.isFinite(v)) {
          vals.push(v);
        }
      }
      if (vals.length === 0) continue;
      let sum = 0;
      for (let k = 0; k < vals.length; k++) sum += vals[k];
      const mean = sum / vals.length;
      let sd = 0;
      if (vals.length >= 2) {
        let sq = 0;
        for (let k = 0; k < vals.length; k++) {
          const d = vals[k] - mean;
          sq += d * d;
        }
        sd = Math.sqrt(sq / (vals.length - 1));
      }
      meanCurve[p] = mean;
      sdCurve[p] = sd;
      upperCurve[p] = mean + sd;
      lowerCurve[p] = mean - sd;
    }
  }

  return {
    cycles,
    keptCount: keptCycles.length,
    outlierCount: cycles.length - keptCycles.length,
    medianDuration,
    meanCurve,
    sdCurve,
    upperCurve,
    lowerCurve,
    durationStats: computeDescriptiveStats(keptDurations),
  };
}
