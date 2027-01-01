import type { TFunction } from 'i18next';
import type { BuildingUnitGridRow } from '../api/buildingUnitService';
import type { GridViewSortValue } from '../api/gridViewProtocol';
import type { BuildingFullInfo } from '../types/buildingFloor';
import type { GridViewColumn } from '../types/gridView';
import { buildingFilter, floorFilter } from './recordFilters';

const UNIT_TYPES = [1, 2, 3, 4, 5] as const;

/** Buildings alphabetically, then their floors by floor number (not by title) and their units by number. */
export const buildingUnitGridSort: readonly GridViewSortValue[] = [
  { propertyName: 'BuildingTitle', direction: 'asc' },
  { propertyName: 'FloorActualNumber', direction: 'asc' },
  { propertyName: 'Title', direction: 'asc' },
];

/**
 * The columns of `BuildingUnit/GridView` rows: the units page and the unit picker. The filters offer the `buildings` and their floors
 * (`searchBuildingsWithFloors`).
 */
export function buildingUnitGridColumns(t: TFunction, buildings: readonly BuildingFullInfo[], withVisitors = false): GridViewColumn<BuildingUnitGridRow>[] {
  return [
    {
      propertyName: 'BuildingTitle',
      header: t('buildingUnits.fields.building'),
      sortable: true,
      filter: buildingFilter(buildings),
    },
    {
      // Shown by its title, but sorted by its number: sorted as text, "طبقه 10" would come before "طبقه 2".
      propertyName: 'FloorActualNumber',
      header: t('buildingUnits.fields.buildingFloor'),
      sortable: true,
      filter: floorFilter(buildings),
      render: (row) => row.FloorTitle,
    },
    {
      propertyName: 'Title',
      header: t('buildingUnits.fields.title'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'UnitType',
      header: t('buildingUnits.fields.unitType'),
      sortable: true,
      filter: {
        type: 'multiSelect',
        options: UNIT_TYPES.map((value) => ({ value: String(value), label: t(`buildingUnits.unitTypes.${value}`) })),
      },
      render: (row) => t(`buildingUnits.unitTypes.${row.UnitType}`),
    },
    {
      propertyName: 'BuildingArea',
      header: t('buildingUnits.fields.buildingArea'),
      sortable: true,
      filter: { type: 'numberRange' },
      className: 'tabular-nums',
    },
    {
      propertyName: 'ResidancePersons',
      header: t('buildingUnits.fields.residancePersons'),
      sortable: true,
      filter: { type: 'numberRange' },
      className: 'tabular-nums',
    },
    {
      propertyName: 'IsEmpty',
      header: t('buildingUnits.fields.isEmpty'),
      sortable: true,
      filter: {
        type: 'select',
        options: [
          { value: '1', label: t('common.yes') },
          { value: '0', label: t('common.no') },
        ],
      },
      render: (row) => (row.IsEmpty ? t('persons.detail.yes') : t('persons.detail.no')),
    },
    {
      propertyName: 'AccessLevelTitle',
      header: t('buildingUnits.fields.accessLevel'),
      sortable: true,
      filterOperator: 'like',
      render: (row) => row.AccessLevelTitle || '—',
    },
    ...(withVisitors ? [{
      propertyName: 'VisitorAccessLevelTitle',
      header: t('buildingUnits.fields.visitorAccessLevel'),
      sortable: true,
      filterOperator: 'like' as const,
      render: (row: BuildingUnitGridRow) => row.VisitorAccessLevelTitle || '—',
    }] : []),
  ];
}
