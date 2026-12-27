import type { TFunction } from 'i18next';
import type { BuildingSpaceGridRow } from '../api/buildingSpaceService';
import { SPACE_NATURE_OPTIONS, SPACE_TYPE_OPTIONS } from '../types/buildingSpace';
import type { GridViewColumn } from '../types/gridView';

/** The columns of `BuildingSpace/GridView` rows: the spaces page and the contract form's space picker. */
export function buildingSpaceGridColumns(t: TFunction): GridViewColumn<BuildingSpaceGridRow>[] {
  return [
    {
      propertyName: 'Title',
      header: t('buildingSpaces.fields.title'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'SpaceNumber',
      header: t('buildingSpaces.fields.spaceNumber'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'SpaceType',
      header: t('buildingSpaces.fields.spaceType'),
      filter: {
        type: 'multiSelect',
        options: SPACE_TYPE_OPTIONS.map((value) => ({ value: String(value), label: t(`buildingSpaces.spaceTypes.${value}`) })),
      },
      render: (row) => t(`buildingSpaces.spaceTypes.${row.SpaceType}`),
    },
    {
      propertyName: 'SpaceNature',
      header: t('buildingSpaces.fields.spaceNature'),
      filter: {
        type: 'multiSelect',
        options: SPACE_NATURE_OPTIONS.map((value) => ({ value: String(value), label: t(`buildingSpaces.spaceNatures.${value}`) })),
      },
      render: (row) => t(`buildingSpaces.spaceNatures.${row.SpaceNature}`),
    },
    {
      propertyName: 'BuildingTitle',
      header: t('buildingSpaces.fields.building'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'BuildingFloorTitle',
      header: t('buildingSpaces.fields.buildingFloor'),
      filterOperator: 'like',
      render: (row) => row.BuildingFloorTitle || '—',
    },
    {
      propertyName: 'OwnerBuildingUnitTitle',
      header: t('buildingSpaces.fields.ownerBuildingUnit'),
      filterOperator: 'like',
      render: (row) => row.OwnerBuildingUnitTitle || '—',
    },
    {
      propertyName: 'AccessLevelTitle',
      header: t('buildingSpaces.fields.accessLevel'),
      sortable: true,
      filterOperator: 'like',
      render: (row) => row.AccessLevelTitle || '—',
    },
    {
      propertyName: 'IsActive',
      header: t('buildingSpaces.fields.isActive'),
      sortable: true,
      filter: {
        type: 'select',
        options: [
          { value: '1', label: t('common.yes') },
          { value: '0', label: t('common.no') },
        ],
      },
      render: (row) => (row.IsActive ? t('persons.detail.yes') : t('persons.detail.no')),
    },
  ];
}
