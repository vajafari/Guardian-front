import type { TFunction } from 'i18next';
import type { DeviceGridRow } from '../api/deviceService';
import { DEVICE_PRODUCERS, hasNetworkAddress, type DeviceFullInfo, type Producer } from '../types/device';
import type { GridViewColumn } from '../types/gridView';
import { recordFilter } from './gridViewFilters';
import { rowPlaceTitle } from './installPlace';

/** The cells of a device: a row of `Device/GridViewData`, or a reader in its picker. */
export type DeviceGridCells = Pick<DeviceGridRow,
  'Id' | 'Title' | 'DeviceNumber' | 'ProducerNumber' | 'DeviceTypeId' | 'DeviceTypeTitle' | 'DoorId' | 'DoorTitle' | 'BuildingId' | 'BuildingTitle'
  | 'BuildingFloorId' | 'BuildingFloorTitle' | 'BuildingFloorActualNumber' | 'ConnectionMode' | 'IsActive'>;

/**
 * The columns of the devices page and of the reader picker. The types, doors, buildings and floors that the filters offer are those of `devices`.
 * `producers` are the choices of the producer filter.
 */
export function deviceGridColumns(
  t: TFunction, devices: readonly DeviceGridCells[], producers: readonly Producer[] = DEVICE_PRODUCERS,
): GridViewColumn<DeviceGridCells>[] {
  return [
    {
      propertyName: 'Title',
      header: t('devices.fields.title'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'DeviceNumber',
      header: t('devices.fields.deviceNumber'),
      sortable: true,
      filterOperator: 'equal',
    },
    {
      propertyName: 'ProducerNumber',
      header: t('devices.fields.producer'),
      sortable: true,
      filter: {
        type: 'multiSelect',
        options: producers.map((producer) => ({ value: String(producer), label: t(`applicationInfo.producers.${producer}`) })),
      },
      render: (row) => t(`applicationInfo.producers.${row.ProducerNumber}`),
    },
    {
      propertyName: 'DeviceTypeTitle',
      header: t('devices.fields.deviceType'),
      sortable: true,
      filter: recordFilter(devices, 'DeviceTypeId', ['DeviceTypeTitle'], (row) => row.DeviceTypeTitle),
    },
    {
      propertyName: 'DoorTitle',
      header: t('devices.fields.door'),
      sortable: true,
      filter: recordFilter(devices, 'DoorId', ['DoorTitle', 'BuildingTitle'], (row) => `${row.DoorTitle} — ${row.BuildingTitle}`),
      render: (row) => row.DoorTitle || '—',
    },
    {
      propertyName: 'BuildingTitle',
      header: t('installPlace.building'),
      sortable: true,
      filter: recordFilter(devices, 'BuildingId', ['BuildingTitle'], (row) => row.BuildingTitle),
    },
    {
      propertyName: 'BuildingFloorTitle',
      header: t('installPlace.floor'),
      sortable: true,
      filter: recordFilter(devices, 'BuildingFloorId', ['BuildingTitle', 'BuildingFloorActualNumber'], rowPlaceTitle),
      render: (row) => row.BuildingFloorTitle || '—',
    },
    {
      propertyName: 'ConnectionMode',
      header: t('devices.fields.connectionMode'),
      render: (row) => (hasNetworkAddress(row.ProducerNumber) ? t(`devices.connectionModes.${row.ConnectionMode}`) : '—'),
    },
    {
      propertyName: 'IsActive',
      header: t('devices.fields.isActive'),
      sortable: true,
      render: (row) => (row.IsActive ? t('persons.detail.yes') : t('persons.detail.no')),
    },
  ];
}

export function toDeviceGridCells(device: DeviceFullInfo): DeviceGridCells {
  return {
    Id: device.id,
    Title: device.title,
    DeviceNumber: device.deviceNumber,
    ProducerNumber: device.producerNumber,
    DeviceTypeId: device.deviceTypeId,
    DeviceTypeTitle: device.deviceTypeTitle,
    DoorId: device.doorId ?? '',
    DoorTitle: device.doorTitle ?? '',
    BuildingId: device.buildingId,
    BuildingTitle: device.buildingTitle,
    BuildingFloorId: device.buildingFloorId ?? '',
    BuildingFloorTitle: device.buildingFloorTitle ?? '',
    BuildingFloorActualNumber: device.buildingFloorActualNumber ?? '',
    ConnectionMode: device.connectionMode,
    IsActive: device.isActive,
  };
}
