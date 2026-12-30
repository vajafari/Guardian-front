import type { TFunction } from 'i18next';
import type { CameraGridRow } from '../api/cameraService';
import type { CameraListItem } from '../types/camera';
import type { GridViewColumn } from '../types/gridView';

const PICKER_COLUMNS = ['Title', 'BuildingTitle', 'BuildingFloorTitle', 'DoorTitle', 'IsActive'] as const;

/** The cells of a camera in its picker: fewer than on the cameras page, because this list has no address, recorder or producer. */
export type CameraPickerCells = Pick<CameraGridRow, 'Id' | typeof PICKER_COLUMNS[number]>;

/** The columns of `Camera/GridViewData` rows: the cameras page. */
export function cameraGridColumns(t: TFunction): GridViewColumn<CameraPickerCells & Partial<CameraGridRow>>[] {
  return [
    {
      propertyName: 'Title',
      header: t('cameras.fields.title'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'IpAddress',
      header: t('cameras.fields.ipAddress'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'Port',
      header: t('cameras.fields.port'),
      sortable: true,
      filterOperator: 'equal',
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
      propertyName: 'CameraProducer',
      header: t('cameras.fields.cameraProducer'),
      render: (row) => t(`cameras.cameraProducers.${row.CameraProducer}`),
    },
    {
      propertyName: 'CameraTask',
      header: t('cameras.fields.cameraTask'),
      render: (row) => t(`cameras.cameraTasks.${row.CameraTask}`),
    },
    {
      propertyName: 'DoorTitle',
      header: t('cameras.fields.door'),
      sortable: true,
      filterOperator: 'like',
    },
    {
      propertyName: 'NetworkVideoRecorderTitle',
      header: t('cameras.fields.networkVideoRecorder'),
      sortable: true,
      filterOperator: 'like',
      render: (row) => row.NetworkVideoRecorderTitle || '—',
    },
    {
      propertyName: 'ChannelNumber',
      header: t('cameras.fields.channelNumber'),
      sortable: true,
      filterOperator: 'equal',
      render: (row) => row.ChannelNumber || '—',
    },
    {
      propertyName: 'IsActive',
      header: t('cameras.fields.isActive'),
      sortable: true,
      render: (row) => (row.IsActive ? t('persons.detail.yes') : t('persons.detail.no')),
    },
  ];
}

/** The columns of the camera picker. */
export function cameraPickerColumns(t: TFunction): GridViewColumn<CameraPickerCells>[] {
  const shown: ReadonlySet<string> = new Set(PICKER_COLUMNS);
  return cameraGridColumns(t).filter(({ propertyName }) => shown.has(propertyName));
}

export function toCameraPickerCells(camera: CameraListItem): CameraPickerCells {
  return {
    Id: camera.id,
    Title: camera.title,
    BuildingTitle: camera.buildingTitle,
    BuildingFloorTitle: camera.buildingFloorTitle ?? '',
    DoorTitle: camera.doorTitle ?? '',
    IsActive: camera.isActive,
  };
}
