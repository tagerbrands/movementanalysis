import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { ColumnMeta, LoadedWorkbook, ParsedSheet, ROW_INDEX_ID } from '../types/data';
import { indexToColumnLetter, parseNumericValue } from './numberFormat';

/**
 * Checks if a column header looks like a time / X-axis column.
 * Matches: time, tijd, sec, x[s], x [s], timestamp, duration, duur, or standalone "t".
 */
export function isLikelyTimeHeader(header: string): boolean {
  const lower = header.trim().toLowerCase();
  if (!lower) return false;

  if (
    lower.includes('time') ||
    lower.includes('tijd') ||
    lower.includes('sec') ||
    lower.includes('x[s]') ||
    lower.includes('x [s]') ||
    lower.includes('timestamp') ||
    lower.includes('duration') ||
    lower.includes('duur')
  ) {
    return true;
  }

  // Standalone "t" or "t[s]", "t(s)", "t [ms]", "t_sec", etc.
  if (/^t(\s*[\[(/_-]|\s|$)/i.test(lower)) {
    return true;
  }

  return false;
}

/**
 * Selects the smartest default X-axis column for a given Y-axis column:
 * 1. If the column directly to the left of Y looks like a time column and is numeric, select it.
 * 2. Otherwise fall back to preferredFallbackId (or first numeric column, or row index).
 */
export function findSmartXAxisId(
  sheet: ParsedSheet,
  yColId: string,
  fallbackToFirstColumn = true
): string | null {
  const yIdx = sheet.columns.findIndex((c) => c.id === yColId);

  if (yIdx > 0) {
    const leftCol = sheet.columns[yIdx - 1];
    if (leftCol.isNumericForX && isLikelyTimeHeader(leftCol.header)) {
      return leftCol.id;
    }
  }

  if (!fallbackToFirstColumn) {
    return null;
  }

  // Fallback: first column if usable as numeric X, otherwise any time-like numeric column, else row index
  if (sheet.columns.length > 0 && sheet.columns[0].isNumericForX && sheet.columns[0].id !== yColId) {
    return sheet.columns[0].id;
  }

  const anyTimeCol = sheet.columns.find((c) => c.isNumericForX && isLikelyTimeHeader(c.header));
  if (anyTimeCol) {
    return anyTimeCol.id;
  }

  return ROW_INDEX_ID;
}

/**
 * Chooses the best default Y-axis column when opening a sheet:
 * prefers the first numeric column that isn't a time column (if available).
 */
export function findDefaultYAxisId(sheet: ParsedSheet): string {
  const numericCols = sheet.columns.filter((c) => c.isNumeric);
  if (numericCols.length === 0) return '';

  const nonTimeNumeric = numericCols.find((c) => !isLikelyTimeHeader(c.header));
  return nonTimeNumeric ? nonTimeNumeric.id : numericCols[0].id;
}

/**
 * Converts a 2D array of rows (first row = headers) into a ParsedSheet.
 * Guarantees unique internal column IDs ("col_0", "col_1", ...) so duplicate
 * headers like multiple "X[s]" columns never overwrite each other.
 */
export function buildParsedSheet(name: string, rawRows: unknown[][]): ParsedSheet {
  if (!rawRows || rawRows.length === 0) {
    return {
      name,
      rowCount: 0,
      columns: [],
      duplicateHeaderCount: 0,
    };
  }

  // Determine the header row (first non-empty row)
  let headerRowIndex = 0;
  while (
    headerRowIndex < rawRows.length &&
    (!rawRows[headerRowIndex] ||
      rawRows[headerRowIndex].every((cell) => cell === null || cell === undefined || String(cell).trim() === ''))
  ) {
    headerRowIndex++;
  }

  if (headerRowIndex >= rawRows.length) {
    return {
      name,
      rowCount: 0,
      columns: [],
      duplicateHeaderCount: 0,
    };
  }

  const headerRow = rawRows[headerRowIndex];
  const dataStartIndex = headerRowIndex + 1;

  // Determine maximum column width across header and data rows
  let colCount = headerRow.length;
  for (let r = dataStartIndex; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (row && row.length > colCount) {
      colCount = row.length;
    }
  }

  // Collect non-empty data rows (skip completely empty trailing/blank lines)
  const dataRows: unknown[][] = [];
  for (let r = dataStartIndex; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row) continue;
    let hasValue = false;
    for (let c = 0; c < colCount; c++) {
      const cell = row[c];
      if (cell !== null && cell !== undefined && String(cell).trim() !== '') {
        hasValue = true;
        break;
      }
    }
    if (hasValue) {
      dataRows.push(row);
    }
  }

  // Extract raw headers and detect duplicates (case-sensitive & trimmed)
  const rawHeaders: string[] = [];
  const headerCounts = new Map<string, number>();

  for (let c = 0; c < colCount; c++) {
    const rawCell = headerRow[c];
    const trimmed =
      rawCell === null || rawCell === undefined ? '' : String(rawCell).trim();
    const header = trimmed || `Kolom ${indexToColumnLetter(c)}`;
    rawHeaders.push(header);
    headerCounts.set(header, (headerCounts.get(header) ?? 0) + 1);
  }

  const duplicateHeaderCount = Array.from(headerCounts.values()).filter((n) => n > 1).length;
  const rowCount = dataRows.length;

  const columns: ColumnMeta[] = [];

  for (let c = 0; c < colCount; c++) {
    const header = rawHeaders[c];
    const letter = indexToColumnLetter(c);
    const isDuplicate = (headerCounts.get(header) ?? 0) > 1;
    const displayLabel = isDuplicate ? `${header} (kolom ${letter})` : header;

    const numericValues: (number | null)[] = new Array(rowCount);
    let validNumericCount = 0;
    let nonEmptyCount = 0;
    let min: number | null = null;
    let max: number | null = null;
    let prevValidX: number | null = null;
    let isMonotonicAscending = true;

    for (let r = 0; r < rowCount; r++) {
      const cell = dataRows[r][c];
      if (cell !== null && cell !== undefined && String(cell).trim() !== '') {
        nonEmptyCount++;
      }

      const num = parseNumericValue(cell);
      numericValues[r] = num;

      if (num !== null) {
        validNumericCount++;
        if (min === null || num < min) min = num;
        if (max === null || num > max) max = num;
        if (prevValidX !== null && num < prevValidX) {
          isMonotonicAscending = false;
        }
        prevValidX = num;
      }
    }

    const numericRatio = nonEmptyCount > 0 ? validNumericCount / nonEmptyCount : 0;
    const isNumeric = validNumericCount > 0 && numericRatio >= 0.5;
    const isNumericForX = validNumericCount >= 2 && numericRatio >= 0.5;

    columns.push({
      id: `col_${c}`,
      index: c,
      letter,
      header,
      displayLabel,
      isDuplicate,
      isNumeric,
      isNumericForX,
      numericValues,
      validNumericCount,
      min,
      max,
      isMonotonicAscending: validNumericCount > 0 ? isMonotonicAscending : false,
    });
  }

  return {
    name,
    rowCount,
    columns,
    duplicateHeaderCount,
  };
}

/**
 * Parses an uploaded CSV, XLS, or XLSX file entirely client-side.
 */
export async function parseDataFile(file: File): Promise<LoadedWorkbook> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
    return parseCsvFile(file);
  }

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    return parseExcelFile(file, lowerName.endsWith('.xls') ? 'xls' : 'xlsx');
  }

  throw new Error(
    'Niet-ondersteund bestandstype. Upload een .xlsx-, .xls- of .csv-bestand.'
  );
}

async function parseCsvFile(file: File): Promise<LoadedWorkbook> {
  return new Promise((resolve, reject) => {
    Papa.parse<unknown[]>(file, {
      header: false, // Critical: array mode prevents duplicate headers from overwriting each other!
      skipEmptyLines: 'greedy',
      dynamicTyping: false, // Keep raw strings so EU comma-decimals parse reliably
      delimitersToGuess: [',', ';', '\t', '|'],
      complete: (results) => {
        if (!results.data || results.data.length === 0) {
          reject(new Error('Het CSV-bestand bevat geen leesbare gegevens.'));
          return;
        }

        const sheetName = file.name.replace(/\.(csv|txt)$/i, '') || 'Gegevens';
        const parsedSheet = buildParsedSheet(sheetName, results.data);

        if (parsedSheet.rowCount === 0 || parsedSheet.columns.length === 0) {
          reject(new Error('Geen datarijen gevonden in het CSV-bestand.'));
          return;
        }

        resolve({
          fileName: file.name,
          fileType: 'csv',
          sheetNames: [sheetName],
          loadSheet: () => parsedSheet,
        });
      },
      error: (err) => {
        reject(new Error(`Kon CSV-bestand niet lezen: ${err.message}`));
      },
    });
  });
}

async function parseExcelFile(file: File, fileType: 'xlsx' | 'xls'): Promise<LoadedWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    raw: true,
    dense: true,
  });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Het Excel-bestand bevat geen tabbladen.');
  }

  const sheetCache = new Map<string, ParsedSheet>();

  const loadSheet = (sheetName: string): ParsedSheet => {
    const cached = sheetCache.get(sheetName);
    if (cached) return cached;

    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) {
      throw new Error(`Tabblad "${sheetName}" niet gevonden.`);
    }

    // Array-of-arrays mode prevents SheetJS from auto-renaming or overwriting duplicate headers
    const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: null,
      raw: true,
      blankrows: false,
    });

    const parsed = buildParsedSheet(sheetName, rows);
    sheetCache.set(sheetName, parsed);
    return parsed;
  };

  return {
    fileName: file.name,
    fileType,
    sheetNames: [...workbook.SheetNames],
    loadSheet,
  };
}
