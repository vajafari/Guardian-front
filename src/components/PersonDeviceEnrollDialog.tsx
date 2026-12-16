import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { savePersonDeviceEnroll } from '../api/personDeviceEnrollService';
import type { DeviceFullInfo, DeviceType } from '../types/device';
import {
  PRIVILEGES,
  VERIFICATION_STYLES,
  VIRDI_AND_OPERATION,
  VIRDI_METHOD_FLAGS,
  PersonDeviceEnrollError,
  deviceProfile,
  enrollScheme,
  type EnrollProducer,
  type PersonDeviceEnroll,
  type PersonDeviceEnrollErrorCode,
  type PersonDeviceEnrollPayload,
  type SdkVersion,
} from '../types/personDeviceEnroll';
import { useProducerLabel } from '../hooks/useProducerLabel';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

/** Id of a row the backend creates (a general row is matched by person + producer + SDK instead). */
const EMPTY_ID = '00000000-0000-0000-0000-000000000000';

/** What the dialog edits: the general row of one producer + SDK, or the row of one device (new: pick the device). */
export type PersonDeviceEnrollTarget =
  | { kind: 'general'; producer: EnrollProducer; sdkVersion: SdkVersion; row: PersonDeviceEnroll | null }
  | { kind: 'device'; row: PersonDeviceEnroll | null };

export function PersonDeviceEnrollDialog({ target: openTarget, personId, devices, deviceTypes, save = savePersonDeviceEnroll,
  onClose, onSaved }: {
  /** Null = closed. */
  target: PersonDeviceEnrollTarget | null;
  personId: string;
  /** Saves the row; by default on the backend (a new person's form keeps it until the person is saved). */
  save?: (payload: PersonDeviceEnrollPayload, isNew: boolean) => Promise<void>;
  /** The devices that may still get a row of their own (for a new device row). */
  devices: readonly DeviceFullInfo[];
  deviceTypes: readonly DeviceType[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const producerLabel = useProducerLabel();
  const [deviceId, setDeviceId] = useState('');
  const [verificationStyle, setVerificationStyle] = useState('');
  const [virdiFlags, setVirdiFlags] = useState(0);
  const [privilege, setPrivilege] = useState('');
  const [rfCardNumber, setRfCardNumber] = useState('');
  const [devicePassword, setDevicePassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<PersonDeviceEnrollErrorCode | null>(null);

  // The fields are filled from each newly opened target while rendering; the last target stays shown while the dialog closes.
  const [target, setTarget] = useState<PersonDeviceEnrollTarget | null>(null);
  if (openTarget && openTarget !== target) {
    const source = openTarget.row;
    setTarget(openTarget);
    setDeviceId(source?.deviceId ?? '');
    setVerificationStyle(source?.verificationStyle != null ? String(source.verificationStyle) : '');
    setVirdiFlags(source?.verificationStyle ?? 0);
    setPrivilege(source?.privilege != null ? String(source.privilege) : '');
    setRfCardNumber(source?.rfCardNumber ?? '');
    setDevicePassword(source?.devicePassword ?? '');
    setError(null);
  }
  const row = target?.row ?? null;
  const isNewDeviceRow = target?.kind === 'device' && !row;

  // A device row takes the producer + SDK of its device; the backend overwrites them from the device anyway.
  const profile = target?.kind === 'general'
    ? { producer: target.producer, sdkVersion: target.sdkVersion }
    : row ? { producer: row.producerNumber, sdkVersion: row.sdkVersion }
      : deviceProfile(devices.find((device) => device.id === deviceId), deviceTypes);
  const scheme = profile ? enrollScheme(profile.producer, profile.sdkVersion) : null;

  const changeDevice = (id: string) => {
    setDeviceId(id);
    // The choices belong to the device's producer: keep none from another one.
    setVerificationStyle('');
    setVirdiFlags(0);
    setPrivilege('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target || !profile || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    // Empty choices are sent as null: the backend fills a general row's defaults.
    const style = scheme === 'virdi' ? (virdiFlags & ~VIRDI_AND_OPERATION ? virdiFlags : null)
      : verificationStyle === '' ? null : Number(verificationStyle);
    try {
      await save({
        id: row?.id ?? EMPTY_ID,
        personId,
        deviceId: target.kind === 'general' ? null : deviceId,
        producerNumber: profile.producer,
        sdkVersion: profile.sdkVersion,
        isDisabledOnHardware: row?.isDisabledOnHardware ?? null,
        devicePassword: devicePassword.trim() || null,
        privilege: privilege === '' ? null : Number(privilege),
        verificationStyle: style,
        rfCardNumber: rfCardNumber.trim() || null,
      }, !row);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof PersonDeviceEnrollError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  // An empty choice: the device's default on a general row; on a device row, the general row's value (field by field).
  const emptyChoice = t(target?.kind === 'device' ? 'persons.device.inheritChoice' : 'persons.device.defaultChoice');
  const toggleVirdiFlag = (flag: number, checked: boolean) => setVirdiFlags((flags) => (checked ? flags | flag : flags & ~flag));
  const editingDevice = row?.deviceId ? devices.find((device) => device.id === row.deviceId) : undefined;
  const title = !target ? ''
    : target.kind === 'general'
      ? t('persons.device.generalDialogTitle', { producer: producerLabel(target.producer, target.sdkVersion) })
      : row ? withObjectName(t('persons.device.deviceEditTitle'), editingDevice?.title) : t('persons.device.deviceAddTitle');

  return (
    <Dialog isOpen={openTarget !== null} onClose={onClose} onRequestClose={onClose} width={560}>
      <h4 className="mb-1">{title}</h4>
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
        {t(target?.kind === 'device' ? 'persons.device.deviceDialogHint' : 'persons.device.generalDialogHint')}
      </p>
      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && <Alert type="danger" className="mb-4">{t(`persons.device.errors.${error}`)}</Alert>}

          {target?.kind === 'device' && (
            <FormItem label={t('persons.device.fields.device')} htmlFor="enrollDevice" asterisk={isNewDeviceRow}>
              {isNewDeviceRow ? (
                <SearchableSelect
                  id="enrollDevice"
                  value={deviceId}
                  onChange={(value) => changeDevice(value)}
                  required
                >
                  <option value="">—</option>
                  {devices.map((device) => {
                    const deviceTypeProfile = deviceProfile(device, deviceTypes);
                    return (
                      <option key={device.id} value={device.id}>
                        {`${device.deviceNumber} - ${device.title}`}
                        {deviceTypeProfile ? ` (${producerLabel(deviceTypeProfile.producer, deviceTypeProfile.sdkVersion)})` : ''}
                      </option>
                    );
                  })}
                </SearchableSelect>
              ) : (
                <Input id="enrollDevice" value={editingDevice ? `${editingDevice.deviceNumber} - ${editingDevice.title}` : '—'} disabled />
              )}
              {isNewDeviceRow && devices.length === 0 && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('persons.device.noFreeDevice')}</p>
              )}
            </FormItem>
          )}

          {target?.kind === 'device' && profile && (
            <p className="mb-4 text-sm">
              <span className="text-gray-500 dark:text-gray-400">{t('persons.device.fields.producer')}: </span>
              {producerLabel(profile.producer, profile.sdkVersion)}
            </p>
          )}

          {scheme && scheme !== 'virdi' && (
            <FormItem label={t('persons.device.fields.verificationStyle')} htmlFor="enrollVerificationStyle">
              <select id="enrollVerificationStyle" className="input" value={verificationStyle}
                onChange={(event) => setVerificationStyle(event.target.value)}>
                <option value="">{emptyChoice}</option>
                {VERIFICATION_STYLES[scheme].map((value) => (
                  <option key={value} value={value}>{t(`persons.device.verificationStyles.${scheme}.${value}`)}</option>
                ))}
              </select>
            </FormItem>
          )}

          {scheme === 'virdi' && (
            <fieldset className="mb-4 min-w-0 rounded-lg border border-gray-200 px-4 pb-3 pt-1 dark:border-gray-700">
              <legend className="px-1 text-sm font-semibold">{t('persons.device.fields.verificationStyle')}</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {VIRDI_METHOD_FLAGS.map((flag) => (
                  <label key={flag} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="accent-primary" checked={(virdiFlags & flag) !== 0}
                      onChange={(event) => toggleVirdiFlag(flag, event.target.checked)} />
                    {t(`persons.device.virdiFlags.${flag}`)}
                  </label>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-primary" checked={(virdiFlags & VIRDI_AND_OPERATION) !== 0}
                  onChange={(event) => toggleVirdiFlag(VIRDI_AND_OPERATION, event.target.checked)} />
                {t('persons.device.virdiFlags.1')}
              </label>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t('persons.device.virdiHint')}</p>
            </fieldset>
          )}

          {scheme && (
            <FormItem label={t('persons.device.fields.privilege')} htmlFor="enrollPrivilege">
              <select id="enrollPrivilege" className="input" value={privilege} onChange={(event) => setPrivilege(event.target.value)}>
                <option value="">{emptyChoice}</option>
                {PRIVILEGES[scheme].map((value) => (
                  <option key={value} value={value}>{t(`persons.device.privileges.${scheme}.${value}`)}</option>
                ))}
              </select>
            </FormItem>
          )}

          <div className="grid gap-x-4 sm:grid-cols-2">
            <FormItem label={t('persons.device.fields.rfCardNumber')} htmlFor="enrollCardNumber">
              <Input id="enrollCardNumber" dir="ltr" autoComplete="off" maxLength={100} value={rfCardNumber}
                onChange={(event) => setRfCardNumber(event.target.value)} />
            </FormItem>
            <FormItem label={t('persons.device.fields.devicePassword')} htmlFor="enrollPassword">
              <Input id="enrollPassword" dir="ltr" autoComplete="off" maxLength={200} value={devicePassword}
                onChange={(event) => setDevicePassword(event.target.value)} />
            </FormItem>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="plain" onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting} disabled={!profile}>
              {isSubmitting ? t('persons.device.saving') : t('persons.device.save')}
            </Button>
          </div>
        </FormContainer>
      </form>
    </Dialog>
  );
}
