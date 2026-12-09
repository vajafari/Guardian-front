import { isGridViewFilterValueValid, type GridViewFilterValue } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewOperator } from '../types/gridView';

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

export function getGridViewFilterConditions<TRow extends object>(
  column: GridViewColumn<TRow>,
  draft: GridViewFilterDraft = EMPTY_DRAFT,
): GridViewFilterValue[] {
  const filter = getGridViewColumnFilter(column);
  if (!filter) return [];
  const { propertyName } = column;
  const [first = '', second = ''] = draft.values;
  if (isRange(filter.type)) {
    return [
      { propertyName, operator: 'greaterThanOrEqual', value: first },
      { propertyName, operator: 'lessThanOrEqual', value: second },
    ];
  }
  const operator = filter.type === 'multiSelect' ? 'contain'
    : filter.type === 'select' ? 'equal'
    : draft.operator ?? column.filterOperator ?? ('operators' in filter ? filter.operators?.[0] : undefined) ?? 'equal';
  return [{ propertyName, operator, value: filter.type === 'multiSelect' ? draft.values.join(',') : first }];
}
