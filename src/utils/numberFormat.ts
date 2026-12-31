/**
 * Converts a 0-based column index to an Excel-style column letter (0 -> A, 25 -> Z, 26 -> AA).
 */
export function indexToColumnLetter(index: number): string {
  let n = index;
  let letter = '';
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

/**
 * Robustly parses numeric values from Excel/CSV cells.
 * Supports dot decimals (12.34), comma decimals (12,34), thousands separators, and scientific notation.
 */
export function parseNumericValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }

  if (typeof raw === 'boolean') return null;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === 'NaN' || trimmed === 'N/A' || trimmed === 'null') {
      return null;
    }

    // Remove spaces / non-breaking spaces used as thousands separators
    let normalized = trimmed.replace(/[\s\u00A0]/g, '');

    const hasComma = normalized.includes(',');
    const hasDot = normalized.includes('.');

    if (hasComma && hasDot) {
      // Whichever separator appears last is the decimal mark
      const lastComma = normalized.lastIndexOf(',');
      const lastDot = normalized.lastIndexOf('.');
      if (lastComma > lastDot) {
        normalized = normalized.replace(/\./g, '').replace(',', '.');
      } else {
        normalized = normalized.replace(/,/g, '');
      }
    } else if (hasComma) {
      const commaParts = normalized.split(',');
      if (commaParts.length === 2) {
        normalized = normalized.replace(',', '.');
      } else {
        // Multiple commas -> thousands separators
        normalized = normalized.replace(/,/g, '');
      }
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/**
 * Formats integer counts in the given locale (e.g. nl-NL: 12500 -> "12.500", en-US: "12,500").
 */
export function formatInteger(value: number, locale = 'nl-NL'): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

/**
 * Formats axis ticks concisely and crisply without excessive decimals.
 */
export function formatAxisTick(value: number, locale = 'nl-NL'): string {
  if (!Number.isFinite(value)) return '';
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 1e6 || (abs > 0 && abs < 1e-3)) {
    return value.toExponential(2);
  }
  if (abs >= 1000) {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  }
  if (abs >= 1) {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(value);
}

/**
 * Formats tooltip coordinates with high precision.
 */
export function formatTooltipNumber(value: number, locale = 'nl-NL'): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 1e7 || (abs > 0 && abs < 1e-4)) {
    return value.toExponential(4);
  }
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(value);
}

/**
 * Formats a number for clean display in interval inputs / subtitles.
 */
export function formatInputNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 1000) return String(Number(value.toFixed(2)));
  if (abs >= 1) return String(Number(value.toFixed(3)));
  return String(Number(value.toFixed(5)));
}

/**
 * Computes a sensible step size for numeric range sliders and inputs.
 */
export function computeRangeStep(min: number, max: number): number {
  const span = Math.abs(max - min);
  if (!Number.isFinite(span) || span <= 0) return 1;
  const rawStep = span / 1000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  if (normalized < 1.5) return magnitude;
  if (normalized < 3.5) return 2 * magnitude;
  if (normalized < 7.5) return 5 * magnitude;
  return 10 * magnitude;
}

/**
 * Sanitizes a string for use in a downloaded filename.
 */
export function sanitizeFileName(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}
