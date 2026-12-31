import type { TFunction } from 'i18next';
import type { DeviceGridRow } from '../api/deviceService';
import { DEVICE_PRODUCERS, hasNetworkAddress, type DeviceFullInfo, type Producer } from '../types/device';
import type { GridViewColumn } from '../types/gridView';

/** The cells of a device: a row of `Device/GridViewData`, or a reader in its picker. */
export type DeviceGridCells = Pick<DeviceGridRow,
  'Id' | 'Title' | 'DeviceNumber' | 'ProducerNumber' | 'DeviceTypeTitle' | 'DoorTitle' | 'BuildingTitle' | 'BuildingFloorTitle' | 'ConnectionMode' | 'IsActive'>;

/** The columns of the devices page and of the reader picker. `producers` are the choices of the producer filter. */
export function deviceGridColumns(t: TFunction, producers: readonly Producer[] = DEVICE_PRODUCERS): GridViewColumn<DeviceGridCells>[] {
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
      filterOperator: 'like',
    },
    {
      propertyName: 'DoorTitle',
      header: t('devices.fields.door'),
      sortable: true,
      filterOperator: 'like',
      render: (row) => row.DoorTitle || '—',
    },
    {
      propertyName: 'BuildingTitle',
      header: t('installPlace.building'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'BuildingFloorTitle',
      header: t('installPlace.floor'),
      sortable: true,
      filterOperator: 'like',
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
    DeviceTypeTitle: device.deviceTypeTitle,
    DoorTitle: device.doorTitle ?? '',
    BuildingTitle: device.buildingTitle,
    BuildingFloorTitle: device.buildingFloorTitle ?? '',
    ConnectionMode: device.connectionMode,
    IsActive: device.isActive,
  };
}
