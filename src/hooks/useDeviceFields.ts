import { useEffect, useState } from 'react';
import { getFirstUnusedDeviceNumber } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { DEFAULT_TIME_ZONE } from '../data/timeZones';
import { matchesDeviceLicence } from '../types/applicationInfo';
import type { InstallPlace } from '../types/building';
import {
  deviceKindOf, hasNetworkAddress, PRODUCER_VIRDI, PUSH_CONNECTION, STANDALONE_CONNECTION,
  type ConnectionMode, type Device, type DeviceErrorCode, type DeviceFullInfo, type DeviceKind, type DevicePayload, type DeviceType, type Producer, type TimeZone,
} from '../types/device';
import { normalizeDigits } from '../utils/dateTime';
import { readDeviceSettings, writeDeviceSettings, type DeviceSettings } from '../utils/deviceSettings';
import { validateDevicePayload } from '../utils/deviceValidation';

const DEFAULT_TCP_PORT = '4370';
const DEFAULT_CONNECT_TIMEOUT = '5000';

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

/**
 * A device that is registered already. The board designer saves a new board later, so the form itself has to refuse the number and the
 * serial number of these devices.
 */
export type ReservedDevice = Pick<Device, 'deviceNumber' | 'serialNumber' | 'isActive'>;

interface DeviceFieldsOptions {
  /** The form is open: its lists are read and the fields start again from `device` or `draft`. */
  isOpen: boolean;
  kind: DeviceKind;
  /** The saved device to edit; its number, type, building and connect timeout never change. */
  device: DeviceFullInfo | null;
  /** A device that was filled in but is not saved yet (board designer). */
  draft?: DevicePayload;
  /** Only these device types may be chosen (the board models of the designer). */
  allowedDeviceTypeIds?: readonly string[];
  reservedDevices?: readonly ReservedDevice[];
}

export interface DeviceFieldsState {
  values: DeviceFieldValues;
  change: (patch: Partial<DeviceFieldValues>) => void;
  isSaved: boolean;
  /** The producer of the chosen type, or undefined while nothing is chosen. */
  producer: Producer | undefined;
  /** The types to choose from: those of this kind that the licence allows. A saved device has only its own type. */
  deviceTypes: Pick<DeviceType, 'id' | 'title'>[];
  isVirdi: boolean;
  isLoadingTypes: boolean;
  catalogFailed: boolean;
  licenceUnknown: boolean;
  retryCatalog: () => void;
  retryLicence: () => void;
  /** The device to save, with the code of its first field that is not right. */
  build: () => { payload: DevicePayload; issue: DeviceErrorCode | null };
}

function initialValues(current: Device | undefined): DeviceFieldValues {
  return {
    title: current?.title ?? '',
    deviceNumber: current ? String(current.deviceNumber) : '',
    deviceTypeId: current?.deviceTypeId ?? '',
    place: { buildingId: current?.buildingId ?? '', buildingFloorId: current?.buildingFloorId ?? null },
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
 * The state of the fields of a board or a reader (`DeviceFields`). For a new device it reads the device types and suggests a free number.
 * It builds the device to save.
 */
export function useDeviceFields({
  isOpen, kind, device, draft, allowedDeviceTypeIds, reservedDevices = [],
}: DeviceFieldsOptions): DeviceFieldsState {
  const { info, status: licenceStatus, reload: retryLicence } = useApplicationInfo();
  const [values, setValues] = useState(() => initialValues(device ?? draft));
  const [allDeviceTypes, setAllDeviceTypes] = useState<DeviceType[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [catalogAttempt, setCatalogAttempt] = useState(0);

  const isSaved = device !== null;

  useEffect(() => {
    if (!isOpen) return;
    setValues(initialValues(device ?? draft));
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
    if (!isOpen || isSaved) return;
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
  }, [isOpen, isSaved, catalogAttempt]);

  const activeProducers = info?.activeProducers;
  const licensedDeviceTypes = typeof activeProducers === 'number' && catalogStatus === 'ready'
    ? allDeviceTypes.filter((type) => deviceKindOf(type.producerNumber) === kind
      && (!allowedDeviceTypeIds || allowedDeviceTypeIds.includes(type.id))
      && matchesDeviceLicence(type, activeProducers, info?.supremaProducerVersions ?? []))
    : [];
  const deviceTypes = device ? [{ id: device.deviceTypeId, title: device.deviceTypeTitle }] : licensedDeviceTypes;
  const producer = device?.producerNumber ?? allDeviceTypes.find((type) => type.id === values.deviceTypeId)?.producerNumber;
  const isVirdi = producer === PRODUCER_VIRDI;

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
      deviceSettingInJson: producer
        ? writeDeviceSettings(current?.deviceSettingInJson ?? null, values.settings, producer)
        : current?.deviceSettingInJson || '{}',
      tcpPort: Number(values.tcpPort),
      connectTimeout: Number(values.connectTimeout),
      timeZone: values.timeZone,
      deviceDescription: values.deviceDescription || null,
      // What was typed for another type before must not stay on a simple reader.
      ...(hasNetworkAddress(producer) ? {} : { devicePassword: null, connectionMode: STANDALONE_CONNECTION, deviceIp: null, tcpPort: 0 }),
    };
    const serial = payload.isActive && payload.serialNumber?.toLowerCase();
    let issue: DeviceErrorCode | null = null;
    if (!deviceTypes.some((type) => type.id === payload.deviceTypeId)) {
      issue = 'device-type-not-licensed';
    } else if (reservedDevices.some((entry) => entry.deviceNumber === payload.deviceNumber)) {
      issue = 'device-number-already-exists';
    } else if (serial && reservedDevices.some((entry) => entry.isActive && entry.serialNumber?.trim().toLowerCase() === serial)) {
      issue = 'serial-number-must-be-unique';
    }
    return { payload, issue: validateDevicePayload(payload, producer) ?? issue };
  };

  return {
    values,
    change: (patch) => setValues((current) => ({ ...current, ...patch })),
    isSaved,
    producer,
    deviceTypes,
    isVirdi,
    isLoadingTypes: !isSaved && (licenceStatus === 'loading' || catalogStatus === 'loading'),
    catalogFailed: !isSaved && catalogStatus === 'failed',
    licenceUnknown: !isSaved && catalogStatus === 'ready' && licenceStatus !== 'loading' && typeof activeProducers !== 'number',
    retryCatalog: () => setCatalogAttempt((attempt) => attempt + 1),
    retryLicence,
    build,
  };
}
