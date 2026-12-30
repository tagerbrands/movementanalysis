import { DetectedPeak, PoincareMode, PoincarePoint, PoincareResult } from '../types/data';

/**
 * Interval- or amplitude-based Poincaré analysis (X_{n+1} vs X_n).
 * Calculates SD1 (short-term, perpendicular to identity line),
 * SD2 (long-term, along identity line), and SD1/SD2 ratio.
 */
export function computePoincare(peaks: DetectedPeak[], mode: PoincareMode): PoincareResult {
  const series: number[] = [];

  if (mode === 'intervals') {
    for (let i = 0; i < peaks.length; i++) {
      const interval = peaks[i].intervalFromPrev;
      if (interval !== null && Number.isFinite(interval) && interval > 0) {
        series.push(interval);
      }
    }
  } else {
    for (let i = 0; i < peaks.length; i++) {
      const y = peaks[i].y;
      if (Number.isFinite(y)) {
        series.push(y);
      }
    }
  }

  if (series.length < 2) {
    return {
      mode,
      points: [],
      meanX: null,
      meanY: null,
      sd1: null,
      sd2: null,
      ratio: null,
      minVal: null,
      maxVal: null,
    };
  }

  const points: PoincarePoint[] = [];
  let sumX = 0;
  let sumY = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let i = 0; i < series.length - 1; i++) {
    const x = series[i];
    const y = series[i + 1];
    points.push({ x, y, index: i + 1 });
    sumX += x;
    sumY += y;
    if (x < minVal) minVal = x;
    if (y < minVal) minVal = y;
    if (x > maxVal) maxVal = x;
    if (y > maxVal) maxVal = y;
  }

  const n = points.length;
  const meanX = sumX / n;
  const meanY = sumY / n;

  // Project onto rotated axes:
  // u = (y - x) / sqrt(2) -> SD1 (perpendicular to identity line y = x)
  // v = (y + x) / sqrt(2) -> SD2 (parallel to identity line y = x)
  const INV_SQRT2 = Math.SQRT1_2;
  let sumU = 0;
  let sumV = 0;
  const us = new Array<number>(n);
  const vs = new Array<number>(n);

  for (let i = 0; i < n; i++) {
    const u = (points[i].y - points[i].x) * INV_SQRT2;
    const v = (points[i].y + points[i].x) * INV_SQRT2;
    us[i] = u;
    vs[i] = v;
    sumU += u;
    sumV += v;
  }

  const meanU = sumU / n;
  const meanV = sumV / n;

  let sd1 = 0;
  let sd2 = 0;
  if (n >= 2) {
    let sqU = 0;
    let sqV = 0;
    for (let i = 0; i < n; i++) {
      const du = us[i] - meanU;
      const dv = vs[i] - meanV;
      sqU += du * du;
      sqV += dv * dv;
    }
    sd1 = Math.sqrt(sqU / (n - 1));
    sd2 = Math.sqrt(sqV / (n - 1));
  }

  const ratio = sd2 > 1e-12 ? sd1 / sd2 : null;

  return {
    mode,
    points,
    meanX,
    meanY,
    sd1,
    sd2,
    ratio,
    minVal: Number.isFinite(minVal) ? minVal : null,
    maxVal: Number.isFinite(maxVal) ? maxVal : null,
  };
}
