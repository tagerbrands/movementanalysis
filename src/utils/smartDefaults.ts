import { ColumnMeta } from '../types/data';
import { isLikelyTimeHeader } from './fileParser';

/**
 * Extracts a normalized prefix + axis letter ('x' | 'y' | 'z') if a column name
 * looks like an axis component such as "ACC.X", "ACC_Y [m/s²]", "gyro z", "Mag-X", etc.
 */
function parseAxisTripleToken(header: string): { prefix: string; axis: 'x' | 'y' | 'z' } | null {
  // Strip bracketed or parenthesized units at the end, e.g. "ACC.X [m/s²]" -> "ACC.X"
  const stripped = header.replace(/\s*[\[(][^\])]*[\])]\s*$/g, '').trim();
  const match = stripped.match(/^(.*?)[._\s-]+([xyz])$/i);
  if (match && match[1].trim().length > 0) {
    return {
      prefix: match[1].trim().toLowerCase(),
      axis: match[2].toLowerCase() as 'x' | 'y' | 'z',
    };
  }
  // Compact form like "AccX", "GyroY", "MagZ"
  const compact = stripped.match(/^([a-z]{2,})([XYZ])$/);
  if (compact) {
    return {
      prefix: compact[1].toLowerCase(),
      axis: compact[2].toLowerCase() as 'x' | 'y' | 'z',
    };
  }
  return null;
}

/**
 * Finds the smartest default 2- or 3-column X/Y/Z triple for resultant vector creation
 * (or 3D plotting). Prefers ACC X/Y/Z, then GYRO X/Y/Z, then any matched prefix X/Y/Z,
 * and falls back to the first 3 numeric non-time columns.
 */
export function findSmartXYZDefaults(columns: ColumnMeta[]): string[] {
  const numeric = columns.filter((c) => c.isNumeric && !c.isVirtual);
  if (numeric.length === 0) return [];

  // 1. Explicitly prioritize columns containing acc.x, acc.y, acc.z (including numbered variants like acc.x1)
  const accGroups = new Map<string, Partial<Record<'x' | 'y' | 'z', string>>>();
  const accFirst: Partial<Record<'x' | 'y' | 'z', string>> = {};
  for (const col of numeric) {
    const match = col.header.match(/acc\.([xyz])(\d*)/i);
    if (!match) continue;
    const axis = match[1].toLowerCase() as 'x' | 'y' | 'z';
    const numKey = match[2] ?? '';
    const group = accGroups.get(numKey) ?? {};
    if (!group[axis]) group[axis] = col.id;
    accGroups.set(numKey, group);
    if (!accFirst[axis]) accFirst[axis] = col.id;
  }

  for (const entry of accGroups.values()) {
    if (entry.x && entry.y && entry.z) {
      return [entry.x, entry.y, entry.z];
    }
  }
  if (accFirst.x && accFirst.y && accFirst.z) {
    return [accFirst.x, accFirst.y, accFirst.z];
  }

  // 2. General X/Y/Z triple detection (prefers ACC, then GYRO, then any matching prefix)
  const groups = new Map<string, Partial<Record<'x' | 'y' | 'z', string>>>();
  for (const col of numeric) {
    const token = parseAxisTripleToken(col.header);
    if (!token) continue;
    const entry = groups.get(token.prefix) ?? {};
    if (!entry[token.axis]) {
      entry[token.axis] = col.id;
    }
    groups.set(token.prefix, entry);
  }

  const completeTriples: { prefix: string; ids: [string, string, string]; score: number }[] = [];
  for (const [prefix, entry] of groups.entries()) {
    if (entry.x && entry.y && entry.z) {
      let score = 1;
      if (prefix.includes('acc')) score = 3;
      else if (prefix.includes('gyro') || prefix.includes('gyr')) score = 2;
      completeTriples.push({ prefix, ids: [entry.x, entry.y, entry.z], score });
    }
  }

  if (completeTriples.length > 0) {
    completeTriples.sort((a, b) => b.score - a.score);
    return completeTriples[0].ids;
  }

  // 3. Fallback to first 3 numeric non-time columns (or 2 if only 2 exist)
  const nonTime = numeric.filter((c) => !isLikelyTimeHeader(c.header));
  const pool = nonTime.length >= 2 ? nonTime : numeric;
  return pool.slice(0, Math.min(3, pool.length)).map((c) => c.id);
}

/**
 * Automatically detects consecutive columns matching `acc.x#`, `acc.y#`, `acc.z#`
 * (case-insensitive, same trailing number `#`, optional unit suffix in brackets/parens)
 * and builds virtual resultant definitions named `Resultante#`.
 */
export function findAutoResultantVectors(
  columns: ColumnMeta[]
): { id: string; name: string; sourceColIds: string[] }[] {
  const results: { id: string; name: string; sourceColIds: string[] }[] = [];

  const matchAccAxis = (header: string): { axis: 'x' | 'y' | 'z'; num: string } | null => {
    const stripped = header.replace(/\s*[\[(][^\])]*[\])]\s*$/g, '').trim();
    const m = stripped.match(/^acc\.([xyz])(\d+)$/i);
    if (!m) return null;
    return { axis: m[1].toLowerCase() as 'x' | 'y' | 'z', num: m[2] };
  };

  for (let i = 0; i <= columns.length - 3; i++) {
    const cX = columns[i];
    const cY = columns[i + 1];
    const cZ = columns[i + 2];
    if (!cX.isNumeric || !cY.isNumeric || !cZ.isNumeric) continue;
    if (cX.isVirtual || cY.isVirtual || cZ.isVirtual) continue;

    const tX = matchAccAxis(cX.header);
    const tY = matchAccAxis(cY.header);
    const tZ = matchAccAxis(cZ.header);

    if (
      tX &&
      tY &&
      tZ &&
      tX.axis === 'x' &&
      tY.axis === 'y' &&
      tZ.axis === 'z' &&
      tX.num === tY.num &&
      tY.num === tZ.num
    ) {
      results.push({
        id: `vec_auto_${tX.num}_${i}`,
        name: `Resultante${tX.num}`,
        sourceColIds: [cX.id, cY.id, cZ.id],
      });
      i += 2; // Skip y and z of the consumed triple
    }
  }

  return results;
}

/**
 * Computes sensible default peak detection parameters (enabled, minHeight, minDistance)
 * for any newly loaded sheet/signal.
 */
export function computeSmartPeakDefaults(
  col: ColumnMeta | undefined,
  span: number,
  rowCount: number,
  isIndexMode: boolean
): { minHeight: number | null; minDistance: number; minDistanceUnit: 'seconds' | 'samples' } {
  const minDistance = isIndexMode
    ? Math.max(5, Math.min(50, Math.round(rowCount * 0.02)))
    : span > 0
      ? Math.max(0.1, Number(Math.min(span * 0.04, 0.5).toFixed(2)))
      : 0.45;
  const minDistanceUnit: 'seconds' | 'samples' = isIndexMode ? 'samples' : 'seconds';

  if (!col) {
    return { minHeight: null, minDistance, minDistanceUnit };
  }

  // Compute mean and SD over valid finite values
  let count = 0;
  let sum = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let i = 0; i < col.numericValues.length; i++) {
    const v = col.numericValues[i];
    if (v !== null && Number.isFinite(v)) {
      sum += v;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
      count++;
    }
  }

  if (count < 3 || maxVal <= minVal) {
    return { minHeight: null, minDistance, minDistanceUnit };
  }

  const mean = sum / count;
  let sqDiff = 0;
  for (let i = 0; i < col.numericValues.length; i++) {
    const v = col.numericValues[i];
    if (v !== null && Number.isFinite(v)) {
      const d = v - mean;
      sqDiff += d * d;
    }
  }
  const sd = Math.sqrt(sqDiff / count);

  // Place threshold cleanly above the baseline (mean + 0.65 * SD) while staying below true peaks
  const rawThreshold = mean + 0.65 * sd;
  const clamped = Math.min(rawThreshold, minVal + (maxVal - minVal) * 0.85);
  const minHeight = Number(clamped.toPrecision(3));

  return { minHeight, minDistance, minDistanceUnit };
}

