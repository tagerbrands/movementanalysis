import { ColumnMeta, VectorSignalDef } from '../types/data';

/**
 * Computes a virtual ColumnMeta representing the Euclidean norm of 2 or 3 numeric columns:
 * sqrt(x² + y²) or sqrt(x² + y² + z²).
 * Assumes all source columns share the same time axis (no interpolation).
 */
export function buildVectorColumn(
  def: VectorSignalDef,
  columns: ColumnMeta[],
  rowCount: number
): ColumnMeta | null {
  if (def.sourceColIds.length < 2 || def.sourceColIds.length > 3) {
    return null;
  }

  const sources = def.sourceColIds
    .map((id) => columns.find((c) => c.id === id))
    .filter((c): c is ColumnMeta => Boolean(c));

  if (sources.length !== def.sourceColIds.length) {
    return null;
  }

  const numericValues: (number | null)[] = new Array(rowCount);
  let validNumericCount = 0;
  let min: number | null = null;
  let max: number | null = null;

  for (let r = 0; r < rowCount; r++) {
    let sumSq = 0;
    let valid = true;

    for (let k = 0; k < sources.length; k++) {
      const val = sources[k].numericValues[r];
      if (val === null || !Number.isFinite(val)) {
        valid = false;
        break;
      }
      sumSq += val * val;
    }

    if (!valid) {
      numericValues[r] = null;
      continue;
    }

    const norm = Math.sqrt(sumSq);
    numericValues[r] = norm;
    validNumericCount++;
    if (min === null || norm < min) min = norm;
    if (max === null || norm > max) max = norm;
  }

  if (validNumericCount === 0) {
    return null;
  }

  return {
    id: def.id,
    index: -1,
    letter: '‖v‖',
    header: def.name,
    displayLabel: `${def.name} (vector)`,
    isDuplicate: false,
    isVirtual: true,
    isNumeric: true,
    isNumericForX: false,
    numericValues,
    validNumericCount,
    min,
    max,
    isMonotonicAscending: false,
  };
}
