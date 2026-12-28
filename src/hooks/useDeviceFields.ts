import { useEffect, useState } from 'react';
import { getFirstUnusedDeviceNumber } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { DEFAULT_TIME_ZONE } from '../data/timeZones';
import { matchesDeviceLicence } from '../types/applicationInfo';
import type { InstallPlace } from '../types/building';
import {
  deviceKindOf, PRODUCER_VIRDI, PUSH_CONNECTION,
  type ConnectionMode, type Device, type DeviceErrorCode, type DeviceKind, type DevicePayload, type DeviceType, type TimeZone,
} from '../types/device';
import { normalizeDigits } from '../utils/dateTime';
import { readDeviceSettings, writeDeviceSettings, type DeviceSettings } from '../utils/deviceSettings';
import { validateDevicePayload } from '../utils/deviceValidation';

const DEFAULT_TCP_PORT = '4370';
const DEFAULT_CONNECT_TIMEOUT = '5000';
const NO_PLACE: InstallPlace = { buildingId: '', buildingFloorId: null };

/** The fields as they are typed; numbers stay text until the device is built. */
export interface DeviceFieldValues {
  title: string;
  deviceNumber: string;
  deviceTypeId: string;
  place: InstallPlace;
  serialNumber: string;
  isActive: boolean;
  deviceDescription: string;
  connectionMode: ConnectionMode;
  deviceIp: string;
  tcpPort: string;
  connectTimeout: string;
  devicePassword: string;
  timeZone: TimeZone;
  settings: DeviceSettings;
}

/** While the place of a new device is not chosen (`null`), the form shows and saves `defaultPlace`. */
type TypedValues = Omit<DeviceFieldValues, 'place'> & { place: InstallPlace | null };

/** Another device of the same unsaved form (board designer); its number and serial number are taken. */
export type ReservedDevice = Pick<Device, 'deviceNumber' | 'serialNumber' | 'isActive'>;

interface DeviceFieldsOptions {
  /** The form is open: its lists are read and the fields start again from `device` or `draft`. */
  isOpen: boolean;
  kind: DeviceKind;
  /** The saved device to edit; its number and connect timeout never change. */
  device: Device | null;
  /** A device that was filled in but is not saved yet (board designer). */
  draft?: DevicePayload;
  /** The title that a new device starts with. */
  defaultTitle?: string;
  /** Where a new device is while its place is not chosen; it may change with the rest of the form (the board of a door). */
  defaultPlace?: InstallPlace;
  /** The name of the saved type, for a type that the licence does not allow any more. */
  savedTypeTitle?: string | null;
  /** Only these device types may be chosen (the board models of the designer). */
  allowedDeviceTypeIds?: readonly string[];
  reservedDevices?: readonly ReservedDevice[];
}

export interface DeviceFieldsState {
  values: DeviceFieldValues;
  change: (patch: Partial<DeviceFieldValues>) => void;
  isSaved: boolean;
  /** The chosen type, or undefined while nothing is chosen (or the types are being read). */
  deviceType: DeviceType | undefined;
  /** The types of this kind that the licence allows. */
  deviceTypes: DeviceType[];
  /** The saved type when it is not one of `deviceTypes` any more: shown, not choosable. */
  savedDeviceType: { id: string; title: string } | null;
  isVirdi: boolean;
  isLoadingTypes: boolean;
  catalogFailed: boolean;
  licenceUnknown: boolean;
  retryCatalog: () => void;
  retryLicence: () => void;
  /** The device to save, with the code of its first field that is not right. */
  build: () => { payload: DevicePayload; issue: DeviceErrorCode | null };
}

function initialValues(current: Device | undefined, defaultTitle = ''): TypedValues {
  return {
    title: current?.title ?? defaultTitle,
    deviceNumber: current ? String(current.deviceNumber) : '',
    deviceTypeId: current?.deviceTypeId ?? '',
    place: current ? { buildingId: current.buildingId, buildingFloorId: current.buildingFloorId } : null,
    serialNumber: current?.serialNumber ?? '',
    isActive: current?.isActive ?? true,
    deviceDescription: current?.deviceDescription ?? '',
    connectionMode: current?.connectionMode ?? 1,
    deviceIp: current?.deviceIp ?? '',
    tcpPort: current ? String(current.tcpPort) : DEFAULT_TCP_PORT,
    connectTimeout: current ? String(current.connectTimeout) : DEFAULT_CONNECT_TIMEOUT,
    devicePassword: current?.devicePassword ?? '',
    timeZone: current?.timeZone ?? DEFAULT_TIME_ZONE,
    settings: readDeviceSettings(current?.deviceSettingInJson ?? null),
  };
}

/**
 * The state of the device fields (`DeviceFields`): a board in the device form, and the reader of a door in the door form and in the
 * board designer. It reads the device types, suggests a free number for a new device and builds the device to save.
 */
export function useDeviceFields({
  isOpen, kind, device, draft, defaultTitle, defaultPlace, savedTypeTitle, allowedDeviceTypeIds, reservedDevices = [],
}: DeviceFieldsOptions): DeviceFieldsState {
  const { info, status: licenceStatus, reload: retryLicence } = useApplicationInfo();
  const [typedValues, setValues] = useState(() => initialValues(device ?? draft, defaultTitle));
  const [allDeviceTypes, setAllDeviceTypes] = useState<DeviceType[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [catalogAttempt, setCatalogAttempt] = useState(0);

  const isSaved = device !== null;
  const values: DeviceFieldValues = { ...typedValues, place: typedValues.place ?? defaultPlace ?? NO_PLACE };

  useEffect(() => {
    if (!isOpen) return;
    setValues(initialValues(device ?? draft, defaultTitle));
    if (device || draft) return;
    let active = true;
    getFirstUnusedDeviceNumber().then((firstUnused) => {
      if (!active) return;
      const taken = new Set(reservedDevices.map((entry) => entry.deviceNumber));
      let number = firstUnused;
      while (taken.has(number)) number += 1;
      setValues((current) => (current.deviceNumber ? current : { ...current, deviceNumber: String(number) }));
    }).catch(() => {
      // The field stays empty and editable if the number could not be fetched.
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, device, draft]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCatalogStatus('loading');
    listDeviceTypes().then((deviceTypesResult) => {
      if (!active) return;
      setAllDeviceTypes([...deviceTypesResult].sort((first, second) =>
        first.producerNumber - second.producerNumber || first.sdkVersion - second.sdkVersion || first.title.localeCompare(second.title)));
      setCatalogStatus('ready');
    }).catch(() => {
      if (active) setCatalogStatus('failed');
    });
    return () => { active = false; };
  }, [isOpen, catalogAttempt]);

  const activeProducers = info?.activeProducers;
  const deviceTypes = typeof activeProducers === 'number' && catalogStatus === 'ready'
    ? allDeviceTypes.filter((type) => deviceKindOf(type.producerNumber) === kind
      && (!allowedDeviceTypeIds || allowedDeviceTypeIds.includes(type.id))
      && matchesDeviceLicence(type, activeProducers, info?.supremaProducerVersions ?? []))
    : [];
  const deviceType = allDeviceTypes.find((type) => type.id === values.deviceTypeId);
  const isVirdi = deviceType?.producerNumber === PRODUCER_VIRDI;

  const savedTitle = device && (allDeviceTypes.find((type) => type.id === device.deviceTypeId)?.title ?? savedTypeTitle);

  const build = () => {
    const current = device ?? draft;
    const payload: DevicePayload = {
      id: current?.id ?? crypto.randomUUID(),
      deviceNumber: Number(values.deviceNumber),
      deviceTypeId: values.deviceTypeId,
      ...values.place,
      title: values.title.trim(),
      isActive: values.isActive,
      serialNumber: values.serialNumber.trim() || null,
      devicePassword: values.devicePassword || null,
      connectionMode: isVirdi ? PUSH_CONNECTION : values.connectionMode,
      connectionType: 1,
      deviceIp: normalizeDigits(values.deviceIp).trim() || null,
      deviceSettingInJson: deviceType
        ? writeDeviceSettings(current?.deviceSettingInJson ?? null, values.settings, deviceType.producerNumber)
        : current?.deviceSettingInJson || '{}',
      tcpPort: Number(values.tcpPort),
      connectTimeout: Number(values.connectTimeout),
      timeZone: values.timeZone,
      deviceDescription: values.deviceDescription || null,
    };
    const serial = payload.isActive && payload.serialNumber?.toLowerCase();
    let issue: DeviceErrorCode | null = null;
    if (payload.deviceTypeId !== device?.deviceTypeId && !deviceTypes.some((type) => type.id === payload.deviceTypeId)) {
      issue = 'device-type-not-licensed';
    } else if (reservedDevices.some((entry) => entry.deviceNumber === payload.deviceNumber)) {
      issue = 'device-number-already-exists';
    } else if (serial && reservedDevices.some((entry) => entry.isActive && entry.serialNumber?.trim().toLowerCase() === serial)) {
      issue = 'serial-number-must-be-unique';
    }
    return { payload, issue: validateDevicePayload(payload) ?? issue };
  };

  return {
    values,
    change: (patch) => setValues((current) => ({ ...current, ...patch })),
    isSaved,
    deviceType,
    deviceTypes,
    savedDeviceType: device && savedTitle && !deviceTypes.some((type) => type.id === device.deviceTypeId)
      ? { id: device.deviceTypeId, title: savedTitle } : null,
    isVirdi,
    isLoadingTypes: licenceStatus === 'loading' || catalogStatus === 'loading',
    catalogFailed: catalogStatus === 'failed',
    licenceUnknown: catalogStatus === 'ready' && licenceStatus !== 'loading' && typeof activeProducers !== 'number',
    retryCatalog: () => setCatalogAttempt((attempt) => attempt + 1),
    retryLicence,
    build,
  };
}
