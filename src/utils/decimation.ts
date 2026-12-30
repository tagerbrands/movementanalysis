import { DataPoint } from '../types/data';

/**
 * Extracts valid (x, y) pairs within [xMin, xMax] from aligned column arrays.
 * Preserves original order and skips null/non-finite points cleanly.
 */
export function extractPointsInRange(
  xValues: (number | null)[] | null,
  yValues: (number | null)[],
  rowCount: number,
  xMin: number,
  xMax: number,
  isMonotonicAscending: boolean
): DataPoint[] {
  const points: DataPoint[] = [];

  if (rowCount === 0 || yValues.length === 0) {
    return points;
  }

  // Row index mode (always strictly ascending: 0..rowCount-1)
  if (xValues === null) {
    const startIdx = Math.max(0, Math.floor(xMin));
    const endIdx = Math.min(rowCount - 1, Math.ceil(xMax));
    for (let i = startIdx; i <= endIdx; i++) {
      const y = yValues[i];
      if (y !== null && Number.isFinite(y)) {
        points.push({ x: i, y });
      }
    }
    return points;
  }

  // Fast path: use binary search when X is ascending
  if (isMonotonicAscending && rowCount > 256) {
    let lo = 0;
    let hi = rowCount - 1;
    let startIdx = rowCount;

    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const vx = xValues[mid];
      if (vx !== null && vx >= xMin) {
        startIdx = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    for (let i = startIdx; i < rowCount; i++) {
      const x = xValues[i];
      if (x === null || !Number.isFinite(x)) continue;
      if (x > xMax) break;
      const y = yValues[i];
      if (y !== null && Number.isFinite(y)) {
        points.push({ x, y });
      }
    }
    return points;
  }

  // General path: works for unsorted or non-monotonic X axes
  for (let i = 0; i < rowCount; i++) {
    const x = xValues[i];
    const y = yValues[i];
    if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
      continue;
    }
    if (x >= xMin && x <= xMax) {
      points.push({ x, y });
    }
  }

  return points;
}

/**
 * Largest-Triangle-Three-Buckets (LTTB) downsampling algorithm.
 * Preserves visual peaks, valleys, and overall waveform geometry while
 * keeping chart rendering fast even with 50,000+ rows.
 */
export function downsampleLTTB(data: DataPoint[], threshold: number): DataPoint[] {
  const dataLength = data.length;
  if (threshold >= dataLength || threshold <= 2) {
    return data;
  }

  const sampled: DataPoint[] = new Array(threshold);
  let sampledIndex = 0;

  // Bucket size (leave room for first and last data points)
  const bucketSize = (dataLength - 2) / (threshold - 2);

  let a = 0; // Always include the first point
  sampled[sampledIndex++] = data[a];

  for (let i = 0; i < threshold - 2; i++) {
    // Calculate average point for the next bucket
    const avgRangeStart = Math.floor((i + 1) * bucketSize) + 1;
    const avgRangeEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, dataLength);
    const avgRangeLength = Math.max(1, avgRangeEnd - avgRangeStart);

    let avgX = 0;
    let avgY = 0;
    for (let j = avgRangeStart; j < avgRangeEnd; j++) {
      avgX += data[j].x;
      avgY += data[j].y;
    }
    avgX /= avgRangeLength;
    avgY /= avgRangeLength;

    // Range for current bucket
    const rangeOffs = Math.floor(i * bucketSize) + 1;
    const rangeTo = Math.min(Math.floor((i + 1) * bucketSize) + 1, dataLength);

    const pointAX = data[a].x;
    const pointAY = data[a].y;

    let maxArea = -1;
    let nextA = rangeOffs;

    for (let j = rangeOffs; j < rangeTo; j++) {
      const area =
        Math.abs((pointAX - avgX) * (data[j].y - pointAY) - (pointAX - data[j].x) * (avgY - pointAY)) *
        0.5;
      if (area > maxArea) {
        maxArea = area;
        nextA = j;
      }
    }

    sampled[sampledIndex++] = data[nextA];
    a = nextA;
  }

  // Always include the last point
  sampled[sampledIndex] = data[dataLength - 1];
  return sampled;
}
