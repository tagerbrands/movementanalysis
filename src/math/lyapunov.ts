import { DetectedPeak, LyapunovResult } from '../types/data';

const MAX_RESAMPLED_POINTS = 1000;
const EMBEDDING_DIM = 5;
const MIN_CYCLES_REQUIRED = 3;

/**
 * Uniformly resamples a sorted (xs, ys) time series to n points using linear interpolation.
 */
function resampleUniform(xs: number[], ys: number[], n: number): { ys: number[]; dt: number } | null {
  const m = xs.length;
  if (m < 2 || n < 2) return null;

  const startX = xs[0];
  const endX = xs[m - 1];
  const span = endX - startX;
  if (!Number.isFinite(span) || span <= 0) return null;

  const dt = span / (n - 1);
  const out = new Array<number>(n);

  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const target = startX + i * dt;
    while (cursor < m - 2 && xs[cursor + 1] < target) {
      cursor++;
    }
    const x0 = xs[cursor];
    const x1 = xs[cursor + 1];
    const y0 = ys[cursor];
    const y1 = ys[cursor + 1];
    if (x1 === x0) {
      out[i] = (y0 + y1) / 2;
    } else {
      out[i] = y0 + ((target - x0) / (x1 - x0)) * (y1 - y0);
    }
  }

  return { ys: out, dt };
}

/**
 * Finds the first local minimum (or zero crossing fallback) of the normalized autocorrelation
 * to choose a reasonable delay tau for Takens phase-space reconstruction.
 */
function estimateDelayTau(z: number[], maxLag: number): number {
  const n = z.length;
  const upper = Math.min(maxLag, Math.floor(n / 4));
  if (upper < 3) return 1;

  const acf = new Array<number>(upper + 1);
  acf[0] = 1;

  for (let lag = 1; lag <= upper; lag++) {
    let sum = 0;
    const count = n - lag;
    for (let i = 0; i < count; i++) {
      sum += z[i] * z[i + lag];
    }
    acf[lag] = sum / count;
  }

  // First local minimum
  for (let lag = 2; lag < upper; lag++) {
    if (acf[lag] <= acf[lag - 1] && acf[lag] <= acf[lag + 1]) {
      return lag;
    }
  }

  // Fallback: first zero crossing
  for (let lag = 1; lag <= upper; lag++) {
    if (acf[lag] <= 0) {
      return lag;
    }
  }

  return Math.max(1, Math.round(upper / 2));
}

/**
 * Estimates dominant period (in samples) via autocorrelation peak when peaks are unavailable.
 */
function estimatePeriodFromAcf(z: number[], minLag: number, maxLag: number): number | null {
  const n = z.length;
  const upper = Math.min(maxLag, Math.floor(n / 3));
  if (upper <= minLag + 2) return null;

  let bestLag = -1;
  let bestVal = 0.2; // Require at least modest periodicity

  // Find first drop below zero before searching for next positive peak
  let passedZero = false;
  for (let lag = 1; lag <= upper; lag++) {
    let sum = 0;
    const count = n - lag;
    for (let i = 0; i < count; i++) {
      sum += z[i] * z[i + lag];
    }
    const r = sum / count;
    if (!passedZero && r < 0.1) {
      passedZero = true;
    }
    if (passedZero && lag >= minLag && r > bestVal) {
      bestVal = r;
      bestLag = lag;
    }
  }

  return bestLag > 0 ? bestLag : null;
}

/**
 * Ordinary least-squares linear regression slope for points (x_i, y_i).
 */
function linearSlope(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3) return null;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }

  if (den <= 1e-12) return null;
  const slope = num / den;
  return Number.isFinite(slope) ? slope : null;
}

/**
 * Estimates the Short-term Largest Lyapunov Exponent (Rosenstein et al., 1993)
 * on the active interval [xMin, xMax].
 * Always fails safely by returning { value: null, ... } when there are insufficient data or cycles.
 */
export function computeShortTermLyapunov(
  xValues: (number | null)[] | null,
  yValues: (number | null)[],
  rowCount: number,
  xMin: number,
  xMax: number,
  peaks: DetectedPeak[],
  isIndexMode: boolean
): LyapunovResult {
  const unit = isIndexMode ? '1/sample' : '1/s';

  const rawX: number[] = [];
  const rawY: number[] = [];

  for (let r = 0; r < rowCount; r++) {
    const x = xValues === null ? r : xValues[r];
    const y = yValues[r];
    if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
      continue;
    }
    if (x >= xMin && x <= xMax) {
      rawX.push(x);
      rawY.push(y);
    }
  }

  if (rawX.length < 120) {
    return { value: null, unit, cyclesUsed: 0, reason: 'Onvoldoende datapunten' };
  }

  // Ensure ascending order by X
  let sortedX = rawX;
  let sortedY = rawY;
  let isSorted = true;
  for (let i = 1; i < rawX.length; i++) {
    if (rawX[i] < rawX[i - 1]) {
      isSorted = false;
      break;
    }
  }
  if (!isSorted) {
    const pairs = rawX.map((x, idx) => ({ x, y: rawY[idx] })).sort((a, b) => a.x - b.x);
    sortedX = pairs.map((p) => p.x);
    sortedY = pairs.map((p) => p.y);
  }

  const targetN = Math.min(sortedX.length, MAX_RESAMPLED_POINTS);
  const resampled = resampleUniform(sortedX, sortedY, targetN);
  if (!resampled) {
    return { value: null, unit, cyclesUsed: 0, reason: 'Ongeldig tijdsinterval' };
  }

  const { ys, dt } = resampled;
  const n = ys.length;

  // Standardize signal to zero mean, unit variance
  let sum = 0;
  for (let i = 0; i < n; i++) sum += ys[i];
  const mean = sum / n;

  let sqSum = 0;
  for (let i = 0; i < n; i++) {
    const d = ys[i] - mean;
    sqSum += d * d;
  }
  const sd = Math.sqrt(sqSum / n);
  if (!Number.isFinite(sd) || sd < 1e-10) {
    return { value: null, unit, cyclesUsed: 0, reason: 'Signaal is vrijwel constant' };
  }

  const z = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    z[i] = (ys[i] - mean) / sd;
  }

  // Determine average cycle period in samples (prefer detected peak intervals if >= 3 intervals)
  let periodSamples: number | null = null;
  let cyclesUsed = 0;

  const validIntervals = peaks
    .map((p) => p.intervalFromPrev)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);

  if (validIntervals.length >= MIN_CYCLES_REQUIRED) {
    const sortedInt = [...validIntervals].sort((a, b) => a - b);
    const mid = Math.floor(sortedInt.length / 2);
    const medianInterval =
      sortedInt.length % 2 === 0
        ? (sortedInt[mid - 1] + sortedInt[mid]) / 2
        : sortedInt[mid];
    if (medianInterval > 0) {
      periodSamples = medianInterval / dt;
      cyclesUsed = validIntervals.length;
    }
  }

  if (periodSamples === null) {
    const acfPeriod = estimatePeriodFromAcf(z, 6, Math.floor(n / 3));
    if (acfPeriod !== null) {
      periodSamples = acfPeriod;
      cyclesUsed = Math.floor(n / acfPeriod);
    }
  }

  if (periodSamples === null || periodSamples < 6 || n / periodSamples < MIN_CYCLES_REQUIRED) {
    return { value: null, unit, cyclesUsed, reason: 'Onvoldoende cycli' };
  }

  const m = EMBEDDING_DIM;
  const maxTau = Math.max(2, Math.round(periodSamples * 0.35));
  const tau = Math.min(maxTau, estimateDelayTau(z, maxTau));
  const numVectors = n - (m - 1) * tau;

  if (numVectors < 60) {
    return { value: null, unit, cyclesUsed, reason: 'Onvoldoende ingebedde vectoren' };
  }

  const maxStep = Math.max(4, Math.min(Math.round(periodSamples), Math.floor(numVectors * 0.25)));
  const fitStep = Math.max(4, Math.min(maxStep, Math.round(periodSamples * 0.6)));
  const numRef = numVectors - maxStep;

  if (numRef < 30) {
    return { value: null, unit, cyclesUsed, reason: 'Onvoldoende referentiepunten' };
  }

  // Theiler window excludes temporally close points along the same trajectory
  const theiler = Math.max(3, Math.round(periodSamples * 0.75));

  // Subsample reference indices if very large to keep computation brisk (< 30 ms)
  const refStride = numRef > 450 ? Math.ceil(numRef / 450) : 1;

  // Find nearest neighbor for each reference vector
  const divSum = new Float64Array(fitStep + 1);
  const divCount = new Int32Array(fitStep + 1);

  for (let j = 0; j < numRef; j += refStride) {
    let bestIdx = -1;
    let bestDistSq = Infinity;

    for (let k = 0; k < numRef; k++) {
      if (Math.abs(k - j) <= theiler) continue;
      let dSq = 0;
      for (let d = 0; d < m; d++) {
        const diff = z[j + d * tau] - z[k + d * tau];
        dSq += diff * diff;
        if (dSq >= bestDistSq) break;
      }
      if (dSq < bestDistSq && dSq > 1e-18) {
        bestDistSq = dSq;
        bestIdx = k;
      }
    }

    if (bestIdx < 0) continue;

    for (let step = 0; step <= fitStep; step++) {
      let dSq = 0;
      const ja = j + step;
      const ka = bestIdx + step;
      for (let d = 0; d < m; d++) {
        const diff = z[ja + d * tau] - z[ka + d * tau];
        dSq += diff * diff;
      }
      if (dSq > 1e-18) {
        divSum[step] += 0.5 * Math.log(dSq); // log(sqrt(dSq))
        divCount[step]++;
      }
    }
  }

  const ts: number[] = [];
  const avgLogDiv: number[] = [];
  for (let step = 0; step <= fitStep; step++) {
    if (divCount[step] >= 10) {
      ts.push(step * dt);
      avgLogDiv.push(divSum[step] / divCount[step]);
    }
  }

  const slope = linearSlope(ts, avgLogDiv);
  if (slope === null || !Number.isFinite(slope) || Math.abs(slope) > 100) {
    return { value: null, unit, cyclesUsed, reason: 'Geen stabiele schatting mogelijk' };
  }

  return {
    value: slope,
    unit,
    cyclesUsed,
  };
}
