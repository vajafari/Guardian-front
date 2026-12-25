import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getFirstUnusedDeviceNumber, saveDevice } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { listLocations } from '../api/locationService';
import {
  DeviceError,
  DEVICE_MODULE_FLAGS,
  PRODUCER_VIRDI,
  type ConnectionMode,
  type DeviceErrorCode,
  type DeviceDraft,
  type DeviceFullInfo,
  type DevicePayload,
  type DeviceType,
  type IoType,
} from '../types/device';
import type { Location } from '../types/location';
import { hasFlag, matchesDeviceLicence } from '../types/applicationInfo';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { DEFAULT_TIME_ZONE, TIME_ZONE_VALUES } from '../data/timeZones';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { FormTabList, FormTabPanel } from './FormTabs';
import { useFormTabs } from '../hooks/useFormTabs';
import { withObjectName } from '../utils/objectTitle';
import { normalizeDigits } from '../utils/dateTime';
import { DEVICE_TEXT_LIMITS, MAX_DEVICE_INTEGER, MAX_DEVICE_TCP_PORT, validateDevicePayload } from '../utils/deviceValidation';
import { SearchableSelect } from './SearchableSelect';

interface DeviceFormDialogProps {
  isOpen: boolean;
  device: DeviceFullInfo | null;
  onClose: () => void;
  onSaved?: () => void;
  onPrepare?: (draft: DeviceDraft) => void;
  initialDraft?: DeviceDraft;
  allowedDeviceTypeIds?: readonly string[];
  reservedDevices?: readonly Pick<DevicePayload, 'deviceNumber' | 'serialNumber' | 'isActive'>[];
}

const CONNECTION_MODE_OPTIONS: ConnectionMode[] = [1, 2];
const IO_TYPE_OPTIONS: IoType[] = [0, 1, 2, 3];
const DEVICE_TABS = ['identity', 'connection', 'configuration'] as const;
const FIELD_GRID_CLASS = 'grid min-w-0 gap-x-5 gap-y-3 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0';

export function DeviceFormDialog({ isOpen, device, onClose, onSaved, onPrepare, initialDraft, allowedDeviceTypeIds, reservedDevices = [] }: DeviceFormDialogProps) {
  const { t } = useTranslation();
  const { info, status: licenceStatus, reload: reloadLicence } = useApplicationInfo();
  const titleId = useId();
  const tabs = useFormTabs(titleId, DEVICE_TABS);
  const [deviceNumber, setDeviceNumber] = useState('');
  const [deviceTypeId, setDeviceTypeId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [title, setTitle] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [devicePassword, setDevicePassword] = useState('');
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(1);
  const [deviceIp, setDeviceIp] = useState('');
  const [tcpPort, setTcpPort] = useState('4370');
  const [connectTimeout, setConnectTimeout] = useState('5000');
  const [moduleFlags, setModuleFlags] = useState<string[]>(['1']);
  const [ioType, setIoType] = useState<IoType>(0);
  const [timeZone, setTimeZone] = useState(DEFAULT_TIME_ZONE);
  const [isActive, setIsActive] = useState(true);
  const [deviceDescription, setDeviceDescription] = useState('');

  const [deviceTypes, setDeviceTypes] = useState<DeviceType[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [catalogAttempt, setCatalogAttempt] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<DeviceErrorCode | null>(null);

  const isEdit = device !== null;
  const isVirdiDeviceType = deviceTypes.find((deviceType) => deviceType.id === deviceTypeId)?.producerNumber === PRODUCER_VIRDI;
  const activeProducers = info?.activeProducers;
  const licensedDeviceTypes = typeof activeProducers === 'number' && catalogStatus === 'ready'
    ? deviceTypes.filter((type) => (!allowedDeviceTypeIds || allowedDeviceTypeIds.includes(type.id))
      && matchesDeviceLicence(type, activeProducers, info?.supremaProducerVersions ?? [])) : [];
  const showCurrentType = device && !licensedDeviceTypes.some((type) => type.id === device.deviceTypeId);
  const loadingTypes = licenceStatus === 'loading' || catalogStatus === 'loading';
  const availableModules = DEVICE_MODULE_FLAGS.filter((flag) => hasFlag(info?.modules ?? 0, flag));
  const editableModuleMask = availableModules.reduce<number>((mask, flag) => mask | flag, 0);
  const selectedModuleFlags = moduleFlags.filter((flag) => hasFlag(editableModuleMask, Number(flag)));

  const reset = () => {
    const current = device ?? initialDraft?.payload;
    tabs.setActiveTab('identity');
    setDeviceNumber(current ? String(current.deviceNumber) : '');
    setDeviceTypeId(current?.deviceTypeId ?? '');
    setLocationId(current?.locationId ?? '');
    setTitle(current?.title ?? '');
    setSerialNumber(current?.serialNumber ?? '');
    setDevicePassword(current?.devicePassword ?? '');
    setConnectionMode(current?.connectionMode ?? 1);
    setDeviceIp(current?.deviceIp ?? '');
    setTcpPort(current ? String(current.tcpPort) : '4370');
    setConnectTimeout(current ? String(current.connectTimeout) : '5000');
    setModuleFlags(
      current ? DEVICE_MODULE_FLAGS.filter((flag) => hasFlag(current.moduleId, flag)).map(String) : ['1'],
    );
    setIoType(current?.ioType ?? 0);
    setTimeZone(current?.timeZone ?? DEFAULT_TIME_ZONE);
    setIsActive(current?.isActive ?? true);
    setDeviceDescription(current?.deviceDescription ?? '');
    setError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    reset();
    let active = true;
    if (!device && !initialDraft) {
      getFirstUnusedDeviceNumber().then((n) => {
        if (!active) return;
        const used = new Set(reservedDevices.map((entry) => entry.deviceNumber));
        while (used.has(n)) n += 1;
        setDeviceNumber((current) => current || String(n));
      }).catch(() => {
        // The field stays empty and editable if the number could not be fetched.
      });
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, device, initialDraft]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCatalogStatus('loading');
    Promise.all([listDeviceTypes(), listLocations()])
      .then(([deviceTypesResult, locationsResult]) => {
        if (!active) return;
        setDeviceTypes(
          [...deviceTypesResult].sort(
            (a, b) => a.producerNumber - b.producerNumber || a.sdkVersion - b.sdkVersion || a.title.localeCompare(b.title),
          ),
        );
        setLocations(locationsResult);
        setCatalogStatus('ready');
      }).catch(() => {
        if (active) setCatalogStatus('failed');
      });
    return () => { active = false; };
  }, [isOpen, catalogAttempt]);

  const showError = (code: DeviceErrorCode) => {
    setError(code);
    if (['ip-invalid', 'tcp-port-invalid', 'connection-mode-invalid', 'connect-timeout-invalid', 'device-password-too-long'].includes(code)) {
      tabs.setActiveTab('connection');
    } else if (['missing-fields', 'number-invalid', 'title-invalid', 'device-type-not-licensed', 'device-type-not-found',
      'device-number-already-exists', 'serial-number-must-be-unique', 'serial-number-too-long', 'description-too-long'].includes(code)) {
      tabs.setActiveTab('identity');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const chosenType = licensedDeviceTypes.find((type) => type.id === deviceTypeId);
    if (deviceTypeId !== device?.deviceTypeId && !chosenType) {
      showError('device-type-not-licensed');
      return;
    }
    const savedModuleMask = device?.moduleId ?? 0;
    const selectedModuleMask = selectedModuleFlags.reduce((mask, flag) => mask | Number(flag), 0);
    const payload: DevicePayload = {
      id: device?.id ?? initialDraft?.payload.id ?? crypto.randomUUID(),
      deviceNumber: Number(deviceNumber),
      deviceTypeId,
      locationId,
      title: title.trim(),
      isActive,
      serialNumber: serialNumber.trim() || null,
      devicePassword: devicePassword || null,
      connectionMode,
      connectionType: 1 as const,
      deviceIp: normalizeDigits(deviceIp).trim() || null,
      deviceSettingInJson: '{}',
      tcpPort: Number(tcpPort),
      connectTimeout: Number(connectTimeout),
      moduleId: (savedModuleMask & ~editableModuleMask) | selectedModuleMask,
      ioType,
      timeZone,
      deviceDescription: deviceDescription || null,
    };

    const issue = validateDevicePayload(payload);
    if (issue) return showError(issue);

    if (onPrepare && chosenType) {
      if (reservedDevices.some((entry) => entry.deviceNumber === payload.deviceNumber)) return showError('device-number-already-exists');
      const activeSerial = payload.isActive && payload.serialNumber?.toLowerCase();
      if (activeSerial && reservedDevices.some((entry) => entry.isActive && entry.serialNumber?.trim().toLowerCase() === activeSerial)) {
        return showError('serial-number-must-be-unique');
      }
      onPrepare({ payload, deviceTypeTitle: chosenType.title });
      onClose();
      return;
    }

    setIsSubmitting(true);
    try {
      await saveDevice(payload, isEdit);
      onSaved?.();
      onClose();
    } catch (err) {
      showError(err instanceof DeviceError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={660}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(36rem,calc(100dvh-2rem))] flex-col p-4 sm:my-6 sm:h-[min(37rem,calc(100dvh-3rem))] sm:p-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{(isEdit ? withObjectName(t('devices.editTitle'), device?.title) : t('devices.addTitle'))}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`devices.sections.${tab}`)} />

        <FormTabPanel state={tabs} tab="identity">
          <FormContainer size="sm" className="@container">
            <div className={FIELD_GRID_CLASS}>
              <FormItem label={t('devices.fields.title')} htmlFor="deviceTitle" asterisk>
                <Input id="deviceTitle" value={title} maxLength={DEVICE_TEXT_LIMITS.title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('devices.fields.deviceNumber')} htmlFor="deviceNumber" asterisk>
                <Input
                  id="deviceNumber"
                  type="number"
                  min={1}
                  max={MAX_DEVICE_INTEGER}
                  value={deviceNumber}
                  onChange={(event) => setDeviceNumber(event.target.value)}
                  required
                  disabled={isEdit}
                />
              </FormItem>
              <FormItem label={t('devices.fields.deviceType')} htmlFor="deviceType" asterisk>
                <SearchableSelect
                  id="deviceType"
                  value={deviceTypeId}
                  onChange={setDeviceTypeId}
                  loading={loadingTypes}
                  disabled={!licensedDeviceTypes.length}
                  required
                >
                  <option value="">—</option>
                  {showCurrentType && (
                    <option value={device.deviceTypeId} disabled>
                      {deviceTypes.find((type) => type.id === device.deviceTypeId)?.title || device.deviceTypeTitle}
                    </option>
                  )}
                  {licensedDeviceTypes.map((deviceType) => (
                    <option key={deviceType.id} value={deviceType.id}>
                      {deviceType.title}
                    </option>
                  ))}
                </SearchableSelect>
                {!loadingTypes && catalogStatus === 'failed' && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
                    <span>{t('devices.loadError')}</span>
                    <button className="text-primary underline" type="button" onClick={() => setCatalogAttempt((attempt) => attempt + 1)}>
                      {t('devices.retry')}
                    </button>
                  </div>
                )}
                {!loadingTypes && catalogStatus === 'ready' && typeof activeProducers !== 'number' && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
                    <span>{t('devices.deviceLicenceUnavailable')}</span>
                    <button className="text-primary underline" type="button" onClick={reloadLicence}>{t('devices.retry')}</button>
                  </div>
                )}
                {!loadingTypes && catalogStatus === 'ready' && typeof activeProducers === 'number' && !licensedDeviceTypes.length && (
                  <p className="mt-1 text-xs">{t('devices.noLicensedDeviceTypes')}</p>
                )}
              </FormItem>
              <FormItem label={t('devices.fields.location')} htmlFor="deviceLocation" asterisk>
                <SearchableSelect
                  id="deviceLocation"
                  value={locationId}
                  onChange={(value) => setLocationId(value)}
                  required
                >
                  <option value="">—</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('devices.fields.serialNumber')} htmlFor="deviceSerialNumber">
                <Input id="deviceSerialNumber" value={serialNumber} maxLength={DEVICE_TEXT_LIMITS.serialNumber} onChange={(event) => setSerialNumber(event.target.value)} />
              </FormItem>
              <label className="flex min-w-0 items-center gap-2 self-end py-3 text-sm text-gray-600 dark:text-gray-300">
                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                {t('devices.fields.isActive')}
              </label>
              <FormItem label={t('devices.fields.deviceDescription')} htmlFor="deviceDescription" className="@sm:col-span-2">
                <Input
                  id="deviceDescription"
                  textArea
                  rows={2}
                  maxLength={DEVICE_TEXT_LIMITS.deviceDescription}
                  value={deviceDescription}
                  onChange={(event) => setDeviceDescription(event.target.value)}
                />
              </FormItem>
            </div>
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="connection">
          <FormContainer size="sm" className="@container">
            <div className={FIELD_GRID_CLASS}>
              <FormItem label={t('devices.fields.connectionMode')} htmlFor="connectionMode">
                <SearchableSelect
                  id="connectionMode"
                  value={connectionMode}
                  onChange={(nextValue) => setConnectionMode(Number(nextValue) as ConnectionMode)}
                  disabled={isEdit && isVirdiDeviceType} allowEmpty={false}>
                  {CONNECTION_MODE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`devices.connectionModes.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('devices.fields.deviceIp')} htmlFor="deviceIp" asterisk>
                <Input id="deviceIp" dir="ltr" inputMode="decimal" value={deviceIp} placeholder="192.168.1.201" required
                  invalid={error === 'ip-invalid'} aria-invalid={error === 'ip-invalid'}
                  onChange={(event) => {
                    setDeviceIp(event.target.value);
                    if (error === 'ip-invalid') setError(null);
                  }} />
              </FormItem>
              <FormItem label={t('devices.fields.tcpPort')} htmlFor="tcpPort" asterisk>
                <Input id="tcpPort" type="number" min={1} max={MAX_DEVICE_TCP_PORT} value={tcpPort}
                  onChange={(event) => setTcpPort(event.target.value)} required />
              </FormItem>
              <FormItem label={t('devices.fields.connectTimeout')} htmlFor="connectTimeout">
                <Input
                  id="connectTimeout"
                  type="number"
                  min={0}
                  max={MAX_DEVICE_INTEGER}
                  value={connectTimeout}
                  onChange={(event) => setConnectTimeout(event.target.value)}
                  disabled={isEdit}
                />
              </FormItem>
              <FormItem label={t('devices.fields.devicePassword')} htmlFor="devicePassword">
                <Input id="devicePassword" value={devicePassword} maxLength={DEVICE_TEXT_LIMITS.devicePassword} onChange={(event) => setDevicePassword(event.target.value)} />
              </FormItem>
            </div>
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="configuration">
          <FormContainer size="sm" className="@container">
            <div className={FIELD_GRID_CLASS}>
              <FormItem label={t('devices.fields.ioType')} htmlFor="ioType">
                <SearchableSelect id="ioType" value={ioType} onChange={(nextValue) => setIoType(Number(nextValue) as IoType)} allowEmpty={false}>
                  {IO_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`devices.ioTypes.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('devices.fields.timeZone')} htmlFor="timeZone">
                <SearchableSelect id="timeZone" value={timeZone} onChange={(nextValue) => setTimeZone(Number(nextValue))} allowEmpty={false}>
                  {TIME_ZONE_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {t(`devices.timeZones.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('devices.fields.moduleId')} htmlFor="moduleId" className="@sm:col-span-2">
                <MultiSelectDropdown
                  id="moduleId"
                  inline
                  disabled={!availableModules.length}
                  options={availableModules.map((value) => ({ value: String(value), label: t(`devices.moduleFlags.${value}`) }))}
                  selectedValues={selectedModuleFlags}
                  onChange={setModuleFlags}
                />
                {licenceStatus !== 'loading' && !availableModules.length && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
                    <span>{t(typeof info?.modules === 'number' ? 'devices.noLicensedDeviceModules' : 'devices.moduleLicenceUnavailable')}</span>
                    {typeof info?.modules !== 'number' && (
                      <button className="text-primary underline" type="button" onClick={reloadLicence}>{t('devices.retry')}</button>
                    )}
                  </div>
                )}
              </FormItem>
            </div>
          </FormContainer>
        </FormTabPanel>

        <div className="mt-4 shrink-0 border-t border-gray-200 pt-4 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`devices.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
            {t(onPrepare ? 'boardDesigner.useDevice' : isSubmitting ? 'devices.saving' : 'devices.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
