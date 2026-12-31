import { isValidElement, type ReactNode } from 'react';
import { isValueFreeOperator, type GridViewFilterGroup, type GridViewFilterValue, type GridViewSortValue } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewRow } from '../types/gridView';
import { apiValueToIsoDate, formatApiDate, formatApiDateTime, parseApiValue } from './dateTime';
import { formatMoney } from './money';

const COMPARISONS = new Set(['equal', 'notEqual', 'greaterThan', 'greaterThanOrEqual', 'lessThan', 'lessThanOrEqual']);

/** A date row value against a date filter value: by calendar day for a day filter, by instant otherwise. */
function compareDates(raw: string, filter: string): number | null {
  const filterValue = parseApiValue(filter);
  if (!filterValue) return null;
  if (filterValue.kind === 'date') {
    const day = apiValueToIsoDate(raw);
    return day ? Math.sign(day.localeCompare(filterValue.iso)) : null;
  }
  const rawValue = parseApiValue(raw);
  if (!rawValue) return null;
  const time = rawValue.kind === 'date' ? new Date(`${rawValue.iso}T00:00`).getTime() : rawValue.date.getTime();
  return Math.sign(time - filterValue.date.getTime());
}

function matches(raw: unknown, { operator, value }: GridViewFilterValue): boolean {
  const filter = value.trim().toLowerCase();
  if (!filter && !isValueFreeOperator(operator)) return true;
  if (typeof raw === 'string' && COMPARISONS.has(operator) && /^\d{4}-\d{2}-\d{2}/.test(filter)) {
    const comparison = compareDates(raw, value.trim());
    if (comparison !== null) {
      switch (operator) {
        case 'equal': return comparison === 0;
        case 'notEqual': return comparison !== 0;
        case 'greaterThan': return comparison > 0;
        case 'greaterThanOrEqual': return comparison >= 0;
        case 'lessThan': return comparison < 0;
        default: return comparison <= 0;
      }
    }
  }
  const text = String(raw ?? '').toLowerCase();
  const numeric = typeof raw === 'number' || typeof raw === 'boolean';
  const comparable = numeric ? Number(filter) : filter;
  const actual = numeric ? Number(raw) : text;

  switch (operator) {
    case 'equal': return raw != null && actual === comparable;
    case 'notEqual': return raw != null && actual !== comparable;
    case 'contain':
    case 'filterValueReplacement': return filter.split(',').includes(text);
    case 'notContain': return !filter.split(',').includes(text);
    case 'like':
    case 'fullTextSearchContain': return text.includes(filter);
    case 'notLike': return !text.includes(filter);
    case 'startsWith': return text.startsWith(filter);
    case 'notStartsWith': return !text.startsWith(filter);
    case 'endsWith': return text.endsWith(filter);
    case 'notEndsWith': return !text.endsWith(filter);
    case 'greaterThan': return raw != null && actual > comparable;
    case 'greaterThanOrEqual': return raw != null && actual >= comparable;
    case 'lessThan': return raw != null && actual < comparable;
    case 'lessThanOrEqual': return raw != null && actual <= comparable;
    case 'isNull': return raw == null;
    case 'isNotNull': return raw != null;
    case 'bitwiseAnd': return (Number(raw) & Number(filter)) === Number(filter);
    case 'bitwiseOr': return (Number(raw) & Number(filter)) !== 0;
  }
}

export function queryLocalGrid<TRow extends object>(
  rows: readonly TRow[],
  filters: readonly GridViewFilterGroup[],
  sort: readonly GridViewSortValue[],
  locale: string | undefined,
): TRow[] {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return rows.filter((row) => filters.every((group) => {
    const conditions = Array.isArray(group) ? group : [group as GridViewFilterValue];
    return conditions.some((condition) => matches((row as GridViewRow)[condition.propertyName], condition));
  })).sort((left, right) => {
    for (const { propertyName, direction } of sort) {
      const a = (left as GridViewRow)[propertyName];
      const b = (right as GridViewRow)[propertyName];
      const comparison = typeof a === 'number' && typeof b === 'number'
        ? a - b
        : collator.compare(String(a ?? ''), String(b ?? ''));
      if (comparison) return direction === 'asc' ? comparison : -comparison;
    }
    return 0;
  });
}

/**
 * The value a cell shows: a date column in the UI language's calendar, a money column grouped by thousands (both null when
 * empty), other values unchanged.
 */
export function gridCellValue<TRow extends object>(column: GridViewColumn<TRow>, row: TRow, language: string | undefined): unknown {
  const raw = (row as GridViewRow)[column.propertyName];
  if (!column.dataType) return raw;
  if (raw == null || raw === '') return null;
  if (column.dataType === 'money') return formatMoney(raw as number | string);
  const text = String(raw);
  return (column.dataType === 'dateTime' ? formatApiDateTime(text, language) : formatApiDate(text, language)) || text;
}

/** The text a rendered cell shows (strings and numbers inside elements, in order). */
function nodeText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'bigint') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return '';
}

// Bidi marks and isolates only order the text on screen; a file gets the plain text.
// eslint-disable-next-line no-control-regex
const BIDI_CONTROLS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;

/**
 * The value an export (Excel, CSV) puts in a cell: what the cell shows — its render's text (a translated status, a title
 * looked up by id, ...), else the value with dates in the UI language's calendar — without bidi controls. Numbers stay numbers,
 * and so does a money column: its cell shows the amount grouped, the file gets the number itself.
 */
export function gridExportValue<TRow extends object>(column: GridViewColumn<TRow>, row: TRow, language: string | undefined): string | number | null {
  if (column.dataType === 'money' && !column.render) {
    const raw = (row as GridViewRow)[column.propertyName];
    const amount = raw == null || raw === '' ? NaN : Number(raw);
    return Number.isFinite(amount) ? amount : null;
  }
  const value: unknown = column.render ? column.render(row) : gridCellValue(column, row, language);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value == null) return null;
  const text = (typeof value === 'object' ? nodeText(value as ReactNode) : String(value)).replace(BIDI_CONTROLS, '');
  return text;
}

/** Rows as CSV: UTF-8 with a byte order mark (so Excel reads Persian text), every field quoted, CRLF line ends. */
export function localGridCsv<TRow extends object>(
  rows: readonly TRow[],
  columns: readonly GridViewColumn<TRow>[],
  language?: string,
): Blob {
  const field = (value: unknown) => (typeof value === 'number' ? String(value) : `"${String(value ?? '').replaceAll('"', '""')}"`);
  const lines = [
    columns.map(({ header }) => field(header)).join(','),
    ...rows.map((row) => columns.map((column) => field(gridExportValue(column, row, language))).join(',')),
  ];
  return new Blob(['\uFEFF', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

export function localGridExcel<TRow extends object>(
  rows: readonly TRow[],
  columns: readonly GridViewColumn<TRow>[],
  language?: string,
): Blob {
  // XML 1.0 prohibits these control characters in cell text.
  // eslint-disable-next-line no-control-regex
  const escapeXml = (value: string) => value.replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const cell = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
    ? `<Cell><Data ss:Type="Number">${value}</Data></Cell>`
    : `<Cell><Data ss:Type="String">${escapeXml(String(value ?? ''))}</Data></Cell>`;
  const header = `<Row>${columns.map(({ header: title }) => cell(title)).join('')}</Row>`;
  const body = rows.map((row) => `<Row>${columns.map((column) => cell(gridExportValue(column, row, language))).join('')}</Row>`);
  return new Blob([
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    '<Worksheet ss:Name="Data"><Table>', header, ...body, '</Table></Worksheet></Workbook>',
  ], { type: 'application/xml;charset=utf-8' });
}
