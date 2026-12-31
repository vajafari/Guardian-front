import type { TFunction } from 'i18next';
import type { BuildingDoorGridRow } from '../api/buildingDoorService';
import { DOOR_IO_TYPE_OPTIONS, DOOR_USAGE_OPTIONS, type BuildingDoorFullInfo } from '../types/buildingDoor';
import type { GridViewColumn, GridViewColumnFilter } from '../types/gridView';
import { recordFilter } from './gridViewFilters';
import { rowPlaceTitle } from './installPlace';

const BOARD_DOOR_COLUMNS = [
  'DoorNumber', 'Title', 'IoType', 'DoorUsage', 'ElevatorTitle', 'ParkingTitle', 'ReaderDeviceTitle', 'ReaderCameraTitle', 'IsActive',
] as const;

/** The cells of a door in the picker of the board designer. All its doors are on one board, so there is no column for the board. */
export type BoardDoorCells = Pick<BuildingDoorGridRow,
  'Id' | 'ElevatorId' | 'ParkingId' | 'ReaderDeviceId' | 'ReaderCameraId' | typeof BOARD_DOOR_COLUMNS[number]>;
type DoorCells = BoardDoorCells & Partial<BuildingDoorGridRow>;

/**
 * The columns of `BuildingDoor/GridViewData` rows: the doors page. The boards, elevators, parkings, readers, cameras, buildings and floors that the
 * filters offer are those of `doors`.
 */
export function doorGridColumns(t: TFunction, doors: readonly DoorCells[]): GridViewColumn<DoorCells>[] {
  /** The building of the door is named too, because for example two parkings can have the same title. */
  const equipmentFilter = (kind: 'Elevator' | 'Parking' | 'ReaderDevice' | 'ReaderCamera'): GridViewColumnFilter =>
    recordFilter(doors, `${kind}Id`, [`${kind}Title`, 'BuildingTitle'], (row) => [row[`${kind}Title`], row.BuildingTitle].filter(Boolean).join(' — '));

  return [
    {
      propertyName: 'DeviceTitle', header: t('buildingDoors.fields.board'), sortable: true,
      filter: recordFilter(doors, 'DeviceId', ['DeviceTitle'], ({ DeviceTitle = '' }) => DeviceTitle),
    },
    { propertyName: 'DoorNumber', header: t('buildingDoors.fields.doorNumber'), sortable: true, filter: { type: 'number' } },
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
    { propertyName: 'ElevatorTitle', header: t('buildingDoors.fields.elevator'), sortable: true, filter: equipmentFilter('Elevator') },
    { propertyName: 'ParkingTitle', header: t('buildingDoors.fields.parking'), sortable: true, filter: equipmentFilter('Parking') },
    { propertyName: 'ReaderDeviceTitle', header: t('buildingDoors.fields.readerDevice'), sortable: true, filter: equipmentFilter('ReaderDevice') },
    { propertyName: 'ReaderCameraTitle', header: t('buildingDoors.fields.readerCamera'), sortable: true, filter: equipmentFilter('ReaderCamera') },
    {
      propertyName: 'BuildingTitle', header: t('installPlace.building'), sortable: true,
      filter: recordFilter(doors, 'BuildingId', ['BuildingTitle'], ({ BuildingTitle = '' }) => BuildingTitle),
    },
    {
      propertyName: 'BuildingFloorTitle', header: t('installPlace.floor'), sortable: true,
      filter: recordFilter(doors, 'BuildingFloorId', ['BuildingTitle', 'BuildingFloorTitle'],
        ({ BuildingTitle = '', BuildingFloorTitle = '' }) => rowPlaceTitle({ BuildingTitle, BuildingFloorTitle })),
    },
    { propertyName: 'DoorUnlockDuration', header: t('buildingDoors.fields.doorUnlockDuration'), sortable: true, filter: { type: 'number' } },
    {
      propertyName: 'IsActive', header: t('buildingDoors.fields.isActive'), sortable: true,
      filter: { type: 'select', options: [{ value: '1', label: t('common.yes') }, { value: '0', label: t('common.no') }] },
      render: (row) => t(row.IsActive ? 'common.yes' : 'common.no'),
    },
  ];
}

/** The columns of the door picker of the board designer. */
export function boardDoorColumns(t: TFunction, doors: readonly BoardDoorCells[]): GridViewColumn<BoardDoorCells>[] {
  const shown: ReadonlySet<string> = new Set(BOARD_DOOR_COLUMNS);
  return doorGridColumns(t, doors).filter(({ propertyName }) => shown.has(propertyName));
}

export function toDoorGridCells(door: BuildingDoorFullInfo): BuildingDoorGridRow {
  return {
    Id: door.id,
    DoorNumber: door.doorNumber,
    Title: door.title,
    DeviceId: door.deviceId,
    DeviceTitle: door.deviceTitle,
    IoType: door.ioType,
    DoorUsage: door.doorUsage,
    ElevatorId: door.elevatorId ?? '',
    ElevatorTitle: door.elevatorTitle ?? '',
    ParkingId: door.parkingId ?? '',
    ParkingTitle: door.parkingTitle ?? '',
    ReaderDeviceId: door.readerDeviceId ?? '',
    ReaderDeviceTitle: door.readerDeviceTitle ?? '',
    ReaderCameraId: door.readerCameraId ?? '',
    ReaderCameraTitle: door.readerCameraTitle ?? '',
    BuildingId: door.buildingId,
    BuildingTitle: door.buildingTitle,
    BuildingFloorId: door.buildingFloorId ?? '',
    BuildingFloorTitle: door.buildingFloorTitle ?? '',
    DoorUnlockDuration: door.doorUnlockDuration,
    IsActive: door.isActive,
  };
}
