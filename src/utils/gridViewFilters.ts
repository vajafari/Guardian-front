import { isGridViewFilterValueValid, isValueFreeOperator, type GridViewFilterValue } from '../api/gridViewProtocol';
import i18n from '../i18n';
import type { GridViewColumn, GridViewColumnFilter, GridViewOperator } from '../types/gridView';
import { localDateTimeToApi, localDayStartToApi } from './dateTime';
import { queryLocalGrid } from './localGridView';

export interface GridViewFilterDraft {
  values: string[];
  operator?: GridViewOperator;
}

export const EMPTY_DRAFT: GridViewFilterDraft = { values: [] };
const TEXT_OPERATORS = ['like', 'equal', 'notEqual', 'notLike', 'startsWith', 'endsWith'] as const;

export function getGridViewColumnFilter<TRow extends object>(column: GridViewColumn<TRow>) {
  return column.filter ?? (column.filterOperator
    ? { type: 'text' as const, operators: column.filterOperator === 'like' ? TEXT_OPERATORS : undefined }
    : undefined);
}

/**
 * The list filter of a column that shows the title of another record, for example the building of a device. The choices are the records that the
 * `rows` have, in the order of their `sortBy` columns. The filter compares their ids, because two records can have the same title.
 * `propertyName` is the id column of the grid, when it is called otherwise than the id of the `rows`.
 */
export function recordFilter<TRow extends object>(
  rows: readonly TRow[], idName: keyof TRow & string, sortBy: readonly (keyof TRow & string)[], label: (row: TRow) => string,
  propertyName: string = idName,
): GridViewColumnFilter {
  const sorted = queryLocalGrid(rows, [], sortBy.map((name) => ({ propertyName: name, direction: 'asc' })), i18n.resolvedLanguage);
  const labels = new Map(sorted.map((row) => [String(row[idName] ?? ''), label(row)]));
  labels.delete('');
  return { type: 'multiSelect', propertyName, options: [...labels].map(([value, title]) => ({ value, label: title })) };
}

/** A column filtered by typing text: its search runs when Enter is pressed, not on every typed character. */
export function isTextFilterColumn<TRow extends object>(column: GridViewColumn<TRow>): boolean {
  return getGridViewColumnFilter(column)?.type === 'text';
}

/** Whether two drafts of one column filter the same way (no value and no operator is the same as no draft). */
export function isSameFilterDraft(first?: GridViewFilterDraft, second?: GridViewFilterDraft): boolean {
  const key = (draft?: GridViewFilterDraft) => {
    const values = [...(draft?.values ?? [])];
    while (values.length && !values.at(-1)) values.pop();
    return JSON.stringify([values, draft?.operator ?? null]);
  };
  return key(first) === key(second);
}

export function isRange(type: string): boolean {
  return type === 'numberRange' || type === 'dateRange' || type === 'dateTimeRange';
}

export function getGridViewFilterError<TRow extends object>(
  column: GridViewColumn<TRow>,
  draft: GridViewFilterDraft = EMPTY_DRAFT,
) {
  const filter = getGridViewColumnFilter(column);
  if (!filter) return;
  const [first, second] = draft.values;
  if (draft.values.some((value) => !isGridViewFilterValueValid(value))) return 'gridView.invalidFilter';
  if (filter.type === 'multiSelect' && draft.values.length > 1000) return 'gridView.invalidFilter';
  if (isRange(filter.type) && first && second) {
    const reversed = filter.type === 'numberRange' ? Number(first) > Number(second) : first > second;
    if (reversed) return 'gridView.invalidRange';
  }
}

/** The operator a column's filter uses: the one chosen in the filter, else the column's default. */
export function getGridViewFilterOperator<TRow extends object>(
  column: GridViewColumn<TRow>,
  draft: GridViewFilterDraft = EMPTY_DRAFT,
): GridViewOperator {
  const filter = getGridViewColumnFilter(column);
  if (filter?.type === 'multiSelect') return filter.operator ?? 'contain';
  if (filter?.type === 'select' || !filter) return 'equal';
  return draft.operator ?? column.filterOperator ?? ('operators' in filter ? filter.operators?.[0] : undefined) ?? 'equal';
}

export function getGridViewFilterConditions<TRow extends object>(
  column: GridViewColumn<TRow>,
  draft: GridViewFilterDraft = EMPTY_DRAFT,
): GridViewFilterValue[] {
  const filter = getGridViewColumnFilter(column);
  if (!filter) return [];
  const propertyName = ('propertyName' in filter && filter.propertyName) || column.propertyName;
  const [first = '', second = ''] = draft.values;
  // An instant column is filtered with instants: a day runs from local midnight to the next local midnight, and a
  // date-time range includes its whole last minute.
  const instantColumn = column.dataType === 'dateTime';
  if (filter.type === 'dateTimeRange' || (filter.type === 'dateRange' && instantColumn)) {
    const dayRange = filter.type === 'dateRange';
    return [
      { propertyName, operator: 'greaterThanOrEqual', value: dayRange ? localDayStartToApi(first) : localDateTimeToApi(first) },
      { propertyName, operator: 'lessThan', value: dayRange ? localDayStartToApi(second, 1) : localDateTimeToApi(second, 1) },
    ];
  }
  if (isRange(filter.type)) {
    return [
      { propertyName, operator: 'greaterThanOrEqual', value: first },
      { propertyName, operator: 'lessThanOrEqual', value: second },
    ];
  }
  const operator = getGridViewFilterOperator(column, draft);
  if (filter.type === 'date' && instantColumn && !isValueFreeOperator(operator)) {
    if (operator === 'equal') {
      return [
        { propertyName, operator: 'greaterThanOrEqual', value: localDayStartToApi(first) },
        { propertyName, operator: 'lessThan', value: localDayStartToApi(first, 1) },
      ];
    }
    // "after day D" starts at the next midnight; "up to day D" ends before it.
    const nextDay = operator === 'greaterThan' || operator === 'lessThanOrEqual';
    const dayOperator = operator === 'greaterThan' ? 'greaterThanOrEqual' : operator === 'lessThanOrEqual' ? 'lessThan' : operator;
    return [{ propertyName, operator: dayOperator, value: localDayStartToApi(first, nextDay ? 1 : 0) }];
  }
  if (filter.type === 'datetime-local') return [{ propertyName, operator, value: localDateTimeToApi(first) }];
  return [{ propertyName, operator, value: filter.type === 'multiSelect' ? draft.values.join(',') : first }];
}
