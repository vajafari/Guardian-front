import type { ReactNode } from 'react';

/**
 * Mirrors Guardian.Shared.GridViewModels.MdsGridViewOperatorEnum (numeric values
 * are sent to the backend as-is — see gridViewProtocol.ts).
 */
export type GridViewOperator =
  | 'equal'
  | 'notEqual'
  | 'contain'
  | 'notContain'
  | 'like'
  | 'notLike'
  | 'startsWith'
  | 'notStartsWith'
  | 'endsWith'
  | 'notEndsWith'
  | 'greaterThan'
  | 'greaterThanOrEqual'
  | 'lessThan'
  | 'lessThanOrEqual'
  | 'isNull'
  | 'isNotNull'
  | 'bitwiseAnd'
  | 'bitwiseOr'
  | 'fullTextSearchContain';

export type GridViewSortDirection = 'asc' | 'desc';

/** A GridView data row as returned by MdsGridViewHelper: PascalCase keys, native JSON value types. */
export type GridViewRow = Record<string, unknown>;

export interface GridViewFilterOption {
  label: string;
  value: string;
}

export type GridViewColumnFilter =
  | { type: 'text' | 'number' | 'date' | 'datetime-local'; operators?: readonly GridViewOperator[] }
  | { type: 'numberRange' | 'dateRange' | 'dateTimeRange' }
  | { type: 'select' | 'multiSelect'; options: readonly GridViewFilterOption[] };

export interface GridViewColumn<TRow extends object = GridViewRow> {
  /** Backend property name this column reads/sorts/filters by (PascalCase, e.g. "Title"). */
  propertyName: string;
  header: string;
  headerGroup?: string;
  sortable?: boolean;
  /** Initial operator. A column with only this option uses a text input. */
  filterOperator?: GridViewOperator;
  filter?: GridViewColumnFilter;
  render?: (row: TRow) => ReactNode;
  className?: string;
}

export interface GridViewResponse<TRow extends object = GridViewRow> {
  rows: TRow[];
  totalRows: number;
  currentPage: number;
}
