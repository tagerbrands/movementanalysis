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

  // Score complete X/Y/Z triples, preferring ACC then GYRO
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

  // Fallback to first 3 numeric non-time columns (or 2 if only 2 exist)
  const nonTime = numeric.filter((c) => !isLikelyTimeHeader(c.header));
  const pool = nonTime.length >= 2 ? nonTime : numeric;
  return pool.slice(0, Math.min(3, pool.length)).map((c) => c.id);
}
