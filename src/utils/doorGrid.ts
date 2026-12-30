import type { TFunction } from 'i18next';
import type { BuildingDoorGridRow } from '../api/buildingDoorService';
import { DOOR_IO_TYPE_OPTIONS, DOOR_USAGE_OPTIONS } from '../types/buildingDoor';
import type { GridViewColumn } from '../types/gridView';

const BOARD_DOOR_COLUMNS = [
  'DoorNumber', 'Title', 'IoType', 'DoorUsage', 'ElevatorTitle', 'ParkingTitle', 'ReaderDeviceTitle', 'ReaderCameraTitle', 'IsActive',
] as const;

/** The cells of a door in the picker of the board designer. All its doors are on one board, so there is no column for the board. */
export type BoardDoorCells = Pick<BuildingDoorGridRow, 'Id' | typeof BOARD_DOOR_COLUMNS[number]>;

/** The columns of `BuildingDoor/GridViewData` rows: the doors page. */
export function doorGridColumns(t: TFunction): GridViewColumn<BoardDoorCells & Partial<BuildingDoorGridRow>>[] {
  return [
    { propertyName: 'DeviceTitle', header: t('buildingDoors.fields.board'), sortable: true, filterOperator: 'like' },
    {
      propertyName: 'DoorNumber', header: t('buildingDoors.fields.doorNumber'), sortable: true, filter: { type: 'number' },
      // A new door of the board designer may have no number yet.
      render: (row) => row.DoorNumber || '—',
    },
    { propertyName: 'Title', header: t('buildingDoors.fields.title'), sortable: true, filterOperator: 'like' },
    {
      propertyName: 'IoType', header: t('buildingDoors.fields.ioType'), sortable: true,
      filter: { type: 'multiSelect', options: DOOR_IO_TYPE_OPTIONS.map((value) => ({ value: String(value), label: t(`buildingDoors.ioTypes.${value}`) })) },
      render: (row) => t(`buildingDoors.ioTypes.${row.IoType}`),
    },
    {
      propertyName: 'DoorUsage', header: t('buildingDoors.fields.usage'), sortable: true,
      filter: { type: 'multiSelect', options: DOOR_USAGE_OPTIONS.map((value) => ({ value: String(value), label: t(`buildingDoors.usages.${value}`) })) },
      render: (row) => t(`buildingDoors.usages.${row.DoorUsage}`),
    },
    { propertyName: 'ElevatorTitle', header: t('buildingDoors.fields.elevator'), sortable: true, filterOperator: 'like' },
    { propertyName: 'ParkingTitle', header: t('buildingDoors.fields.parking'), sortable: true, filterOperator: 'like' },
    { propertyName: 'ReaderDeviceTitle', header: t('buildingDoors.fields.readerDevice'), sortable: true, filterOperator: 'like' },
    { propertyName: 'ReaderCameraTitle', header: t('buildingDoors.fields.readerCamera'), sortable: true, filterOperator: 'like' },
    { propertyName: 'BuildingTitle', header: t('installPlace.building'), sortable: true, filterOperator: 'like' },
    { propertyName: 'BuildingFloorTitle', header: t('installPlace.floor'), sortable: true, filterOperator: 'like' },
    { propertyName: 'OpenDoorDelay', header: t('buildingDoors.fields.openDoorDelay'), sortable: true, filter: { type: 'number' } },
    {
      propertyName: 'IsActive', header: t('buildingDoors.fields.isActive'), sortable: true,
      filter: { type: 'select', options: [{ value: '1', label: t('common.yes') }, { value: '0', label: t('common.no') }] },
      render: (row) => t(row.IsActive ? 'common.yes' : 'common.no'),
    },
  ];
}

/** The columns of the door picker of the board designer. */
export function boardDoorColumns(t: TFunction): GridViewColumn<BoardDoorCells>[] {
  const shown: ReadonlySet<string> = new Set(BOARD_DOOR_COLUMNS);
  return doorGridColumns(t).filter(({ propertyName }) => shown.has(propertyName));
}
