import type { GridViewOperator, GridViewSortDirection } from '../types/gridView';

/**
 * Wire-format encoders for Guardian's GridView query protocol
 * (Guardian.Shared.Helpers.MdsGridViewHelper / MdsGridViewConditions on the backend).
 *
 * Each AND group starts with "α". Alternatives within the group are joined by
 * "β". Sort fields also use "β", with "¤" separating a field from its direction.
 */

const OPERATOR_CODES: Record<GridViewOperator, number> = {
  equal: 1,
  notEqual: 2,
  contain: 3,
  notContain: 4,
  like: 5,
  notLike: 6,
  startsWith: 7,
  notStartsWith: 8,
  endsWith: 9,
  notEndsWith: 10,
  greaterThan: 11,
  greaterThanOrEqual: 12,
  lessThan: 13,
  lessThanOrEqual: 14,
  isNull: 15,
  isNotNull: 16,
  bitwiseAnd: 17,
  bitwiseOr: 18,
  filterValueReplacement: 19,
  fullTextSearchContain: 20,
};

const SORT_DIRECTION_CODES: Record<GridViewSortDirection, number> = {
  asc: 1,
  desc: 2,
};

export interface GridViewFilterValue {
  propertyName: string;
  operator: GridViewOperator;
  value: string;
}

export interface GridViewSortValue {
  propertyName: string;
  direction: GridViewSortDirection;
}

/** A single condition or a group of alternatives for the same AND clause. */
export type GridViewFilterGroup = GridViewFilterValue | readonly GridViewFilterValue[];

export function isValueFreeOperator(operator: GridViewOperator): boolean {
  return operator === 'isNull' || operator === 'isNotNull';
}

export function isGridViewFilterValueValid(value: string): boolean {
  // The backend splits on these delimiters after URL decoding and has no escaping syntax.
  return !/[αβ¤=]/u.test(value);
}

function isFilterGroup(group: GridViewFilterGroup): group is readonly GridViewFilterValue[] {
  return Array.isArray(group);
}

export function buildConditionString(filters: readonly GridViewFilterGroup[]): string {
  return filters
    .map((group) => (isFilterGroup(group) ? group : [group])
      .map(({ propertyName, operator, value }) => {
        const conditionValue = isValueFreeOperator(operator) ? 'null' : value.trim();
        if (!conditionValue) return '';
        if (!/^[\w.]+$/u.test(propertyName) || !isGridViewFilterValueValid(conditionValue)) {
          throw new Error('Invalid grid filter');
        }
        if ((operator === 'contain' || operator === 'notContain' || operator === 'filterValueReplacement') && conditionValue.split(',').length > 1000) {
          throw new Error('Too many values in grid filter');
        }
        return `${propertyName}=${conditionValue}¤${OPERATOR_CODES[operator]}`;
      })
      .filter(Boolean)
      .join('β'))
    .filter(Boolean)
    .map((group) => `α${group}`)
    .join('');
}

export function buildSortString(sort: readonly GridViewSortValue[]): string {
  return sort.map(({ propertyName, direction }) => {
    if (!/^[\w.]+$/u.test(propertyName)) throw new Error('Invalid grid sort');
    return `${propertyName}¤${SORT_DIRECTION_CODES[direction]}`;
  }).join('β');
}

export interface GridViewQueryParams {
  C: string;
  S: string;
  P: number;
  I: number;
}

export function buildGridViewQueryParams(
  filters: readonly GridViewFilterGroup[],
  sort: readonly GridViewSortValue[],
  page: number,
  itemsPerPage: number,
): GridViewQueryParams {
  return {
    C: buildConditionString(filters),
    S: buildSortString(sort),
    P: page,
    I: itemsPerPage,
  };
}
