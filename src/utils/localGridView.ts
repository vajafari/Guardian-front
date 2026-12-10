import { isValueFreeOperator, type GridViewFilterGroup, type GridViewFilterValue, type GridViewSortValue } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewRow } from '../types/gridView';

function matches(raw: unknown, { operator, value }: GridViewFilterValue): boolean {
  const filter = value.trim().toLowerCase();
  if (!filter && !isValueFreeOperator(operator)) return true;
  const text = String(raw ?? '').toLowerCase();
  const numeric = typeof raw === 'number' || typeof raw === 'boolean';
  const comparable = numeric ? Number(filter) : filter;
  const actual = numeric ? Number(raw) : text;

  switch (operator) {
    case 'equal': return raw != null && actual === comparable;
    case 'notEqual': return raw != null && actual !== comparable;
    case 'contain': return filter.split(',').includes(text);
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

export function localGridExcel<TRow extends object>(rows: readonly TRow[], columns: readonly GridViewColumn<TRow>[]): Blob {
  // XML 1.0 prohibits these control characters in cell text.
  // eslint-disable-next-line no-control-regex
  const escapeXml = (value: string) => value.replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const cell = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
    ? `<Cell><Data ss:Type="Number">${value}</Data></Cell>`
    : `<Cell><Data ss:Type="String">${escapeXml(String(value ?? ''))}</Data></Cell>`;
  const header = `<Row>${columns.map(({ header: title }) => cell(title)).join('')}</Row>`;
  const body = rows.map((row) => `<Row>${columns.map(({ propertyName }) => cell((row as GridViewRow)[propertyName])).join('')}</Row>`);
  return new Blob([
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    '<Worksheet ss:Name="Data"><Table>', header, ...body, '</Table></Worksheet></Workbook>',
  ], { type: 'application/xml;charset=utf-8' });
}
