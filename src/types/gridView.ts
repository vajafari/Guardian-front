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
  | 'filterValueReplacement'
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
  | {
      type: 'select' | 'multiSelect';
      options: readonly GridViewFilterOption[];
      /** The property that has the values of the options, when the column itself shows another one: the id of a record behind its title. */
      propertyName?: string;
      /**
       * Of a `multiSelect` only; without it the filter sends `contain`. `filterValueReplacement` is for a row that has several records, such as the
       * buildings of a survey: the backend then has a condition of its own for the property and puts the chosen values into it.
       */
      operator?: 'filterValueReplacement';
    };

export interface GridViewColumn<TRow extends object = GridViewRow> {
  /** Backend property name this column reads/sorts/filters by (PascalCase, e.g. "Title"). */
  propertyName: string;
  header: string;
  headerGroup?: string;
  sortable?: boolean;
  /** Initial operator. A column with only this option uses a text input. */
  filterOperator?: GridViewOperator;
  filter?: GridViewColumnFilter;
  /**
   * Date column, shown (and exported) in the UI language's calendar. 'date' = a calendar day (DateOnly / DateOnlyColumn
   * on the backend); 'dateTime' = an instant (stored in UTC) shown in local time. A dateRange filter on a 'dateTime'
   * column covers whole local days.
   * 'money' = an amount of money: shown with its digits grouped by thousands ("1,234,567", utils/money) and exported as a
   * number, so a spreadsheet can add the column up. Only money gets it — counts, areas and percentages stay plain numbers.
   */
  dataType?: 'date' | 'dateTime' | 'money';
  render?: (row: TRow) => ReactNode;
  className?: string;
  /** A column without text (a photo): it is left out of the Excel and CSV files. */
  screenOnly?: boolean;
}

export interface GridViewResponse<TRow extends object = GridViewRow> {
  rows: TRow[];
  totalRows: number;
  currentPage: number;
}
