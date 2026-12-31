import type { TFunction } from 'i18next';
import type { CameraGridRow } from '../api/cameraService';
import type { CameraListItem } from '../types/camera';
import type { GridViewColumn } from '../types/gridView';
import { recordFilter } from './gridViewFilters';
import { rowPlaceTitle } from './installPlace';

const PICKER_COLUMNS = ['Title', 'BuildingTitle', 'BuildingFloorTitle', 'DoorTitle', 'IsActive'] as const;

/** The cells of a camera of `Camera/GetAllCameras`: fewer than those of the cameras page, because this list has no address or producer. */
export type CameraCells = Pick<CameraGridRow, 'Id' | 'BuildingId' | 'BuildingFloorId' | 'DoorId' | 'NetworkVideoRecorderId' | 'NetworkVideoRecorderTitle'
  | typeof PICKER_COLUMNS[number]>;

/**
 * The columns of `Camera/GridViewData` rows: the cameras page. The buildings, floors, doors and video recorders that the filters offer are those
 * of `cameras`.
 */
export function cameraGridColumns(t: TFunction, cameras: readonly CameraCells[]): GridViewColumn<CameraCells & Partial<CameraGridRow>>[] {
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
      filter: recordFilter(cameras, 'BuildingId', ['BuildingTitle'], (row) => row.BuildingTitle),
    },
    {
      propertyName: 'BuildingFloorTitle',
      header: t('installPlace.floor'),
      sortable: true,
      filter: recordFilter(cameras, 'BuildingFloorId', ['BuildingTitle', 'BuildingFloorTitle'], rowPlaceTitle),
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
      filter: recordFilter(cameras, 'DoorId', ['DoorTitle', 'BuildingTitle'], (row) => `${row.DoorTitle} — ${row.BuildingTitle}`),
    },
    {
      propertyName: 'NetworkVideoRecorderTitle',
      header: t('cameras.fields.networkVideoRecorder'),
      sortable: true,
      filter: recordFilter(cameras, 'NetworkVideoRecorderId', ['NetworkVideoRecorderTitle'], (row) => row.NetworkVideoRecorderTitle),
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
export function cameraPickerColumns(t: TFunction, cameras: readonly CameraCells[]): GridViewColumn<CameraCells>[] {
  const shown: ReadonlySet<string> = new Set(PICKER_COLUMNS);
  return cameraGridColumns(t, cameras).filter(({ propertyName }) => shown.has(propertyName));
}

export function toCameraCells(camera: CameraListItem): CameraCells {
  return {
    Id: camera.id,
    Title: camera.title,
    BuildingId: camera.buildingId,
    BuildingTitle: camera.buildingTitle,
    BuildingFloorId: camera.buildingFloorId ?? '',
    BuildingFloorTitle: camera.buildingFloorTitle ?? '',
    DoorId: camera.doorId ?? '',
    DoorTitle: camera.doorTitle ?? '',
    NetworkVideoRecorderId: camera.networkVideoRecorderId ?? '',
    NetworkVideoRecorderTitle: camera.networkVideoRecorderTitle ?? '',
    IsActive: camera.isActive,
  };
}
