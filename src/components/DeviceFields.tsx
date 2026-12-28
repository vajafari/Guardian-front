import { useTranslation } from 'react-i18next';
import type { DeviceFieldsState } from '../hooks/useDeviceFields';
import type { ConnectionMode, DeviceErrorCode } from '../types/device';
import { TIME_ZONE_VALUES } from '../data/timeZones';
import { deviceSettingKeysOf, type DeviceSettingKey } from '../utils/deviceSettings';
import { DEVICE_TEXT_LIMITS, MAX_DEVICE_INTEGER, MAX_DEVICE_TCP_PORT } from '../utils/deviceValidation';
import { CheckTile } from './FormSection';
import { SearchableSelect } from './SearchableSelect';
import { FormItem, Input } from './ui';

const CONNECTION_MODES: readonly ConnectionMode[] = [1, 2];
/** Settings whose name alone does not say what they do. */
const HINTED_SETTINGS: ReadonlySet<DeviceSettingKey> = new Set(['isAutomaticDataCollectActive', 'isMasterDevice']);

interface DeviceFieldsProps {
  state: DeviceFieldsState;
  section: 'identity' | 'connection' | 'configuration';
  /** Start of the ids of the fields: `device` gives `deviceTitle`, `deviceIp`, ... */
  idPrefix: string;
  /** The refused field, to mark it. */
  error?: DeviceErrorCode | null;
  onErrorFixed?: () => void;
}

/**
 * One group of the fields of a device (`useDeviceFields`), for a grid of form items (`FormSection`): of a board in the device form, of
 * a reader in the door form.
 */
export function DeviceFields({ state, section, idPrefix, error, onErrorFixed }: DeviceFieldsProps) {
  const { t } = useTranslation();
  const { values, change } = state;
  const id = (name: string) => `${idPrefix}${name}`;

  if (section === 'identity') {
    return (
      <>
        <FormItem label={t('devices.fields.title')} htmlFor={id('Title')} asterisk>
          <Input id={id('Title')} value={values.title} maxLength={DEVICE_TEXT_LIMITS.title} onChange={(event) => change({ title: event.target.value })} required />
        </FormItem>
        <FormItem label={t('devices.fields.deviceNumber')} htmlFor={id('Number')} asterisk>
          <Input id={id('Number')} type="number" min={1} max={MAX_DEVICE_INTEGER} value={values.deviceNumber}
            onChange={(event) => change({ deviceNumber: event.target.value })} required disabled={state.isSaved} />
        </FormItem>
        <FormItem label={t('devices.fields.deviceType')} htmlFor={id('Type')} asterisk>
          <SearchableSelect id={id('Type')} value={values.deviceTypeId} onChange={(deviceTypeId) => change({ deviceTypeId })}
            loading={state.isLoadingTypes} disabled={!state.deviceTypes.length} required>
            <option value="">—</option>
            {state.savedDeviceType && <option value={state.savedDeviceType.id} disabled>{state.savedDeviceType.title}</option>}
            {state.deviceTypes.map((deviceType) => <option key={deviceType.id} value={deviceType.id}>{deviceType.title}</option>)}
          </SearchableSelect>
          {!state.isLoadingTypes && state.catalogFailed && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
              <span>{t('devices.catalogError')}</span>
              <button className="text-primary underline" type="button" onClick={state.retryCatalog}>{t('devices.retry')}</button>
            </div>
          )}
          {!state.isLoadingTypes && state.licenceUnknown && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
              <span>{t('devices.deviceLicenceUnavailable')}</span>
              <button className="text-primary underline" type="button" onClick={state.retryLicence}>{t('devices.retry')}</button>
            </div>
          )}
          {!state.isLoadingTypes && !state.catalogFailed && !state.licenceUnknown && !state.deviceTypes.length && (
            <p className="mt-1 text-xs">{t('devices.noLicensedDeviceTypes')}</p>
          )}
        </FormItem>
        <FormItem label={t('devices.fields.location')} htmlFor={id('Location')} asterisk>
          <SearchableSelect id={id('Location')} value={values.locationId} onChange={(locationId) => change({ locationId })} required>
            <option value="">—</option>
            {state.savedLocation && <option value={state.savedLocation.id}>{state.savedLocation.title}</option>}
            {state.locations.map((location) => <option key={location.id} value={location.id}>{location.title}</option>)}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('devices.fields.serialNumber')} htmlFor={id('SerialNumber')}>
          <Input id={id('SerialNumber')} value={values.serialNumber} maxLength={DEVICE_TEXT_LIMITS.serialNumber}
            onChange={(event) => change({ serialNumber: event.target.value })} />
        </FormItem>
        <CheckTile checked={values.isActive} onChange={(isActive) => change({ isActive })}>{t('devices.fields.isActive')}</CheckTile>
        <FormItem label={t('devices.fields.deviceDescription')} htmlFor={id('Description')} className="@sm:col-span-2">
          <Input id={id('Description')} textArea rows={2} maxLength={DEVICE_TEXT_LIMITS.deviceDescription} value={values.deviceDescription}
            onChange={(event) => change({ deviceDescription: event.target.value })} />
        </FormItem>
      </>
    );
  }

  if (section === 'connection') {
    return (
      <>
        <FormItem label={t('devices.fields.connectionMode')} htmlFor={id('ConnectionMode')}>
          {/* A Virdi terminal always connects by itself, so the server saves Push for it. */}
          <SearchableSelect id={id('ConnectionMode')} value={state.isVirdi ? 2 : values.connectionMode} disabled={state.isVirdi} allowEmpty={false}
            onChange={(value) => change({ connectionMode: Number(value) as ConnectionMode })}>
            {CONNECTION_MODES.map((value) => <option key={value} value={value}>{t(`devices.connectionModes.${value}`)}</option>)}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('devices.fields.deviceIp')} htmlFor={id('Ip')} asterisk>
          <Input id={id('Ip')} dir="ltr" inputMode="decimal" value={values.deviceIp} placeholder="192.168.1.201" required
            invalid={error === 'ip-invalid'} aria-invalid={error === 'ip-invalid'}
            onChange={(event) => {
              change({ deviceIp: event.target.value });
              if (error === 'ip-invalid') onErrorFixed?.();
            }} />
        </FormItem>
        <FormItem label={t('devices.fields.tcpPort')} htmlFor={id('TcpPort')} asterisk>
          <Input id={id('TcpPort')} type="number" min={1} max={MAX_DEVICE_TCP_PORT} value={values.tcpPort}
            onChange={(event) => change({ tcpPort: event.target.value })} required />
        </FormItem>
        <FormItem label={t('devices.fields.connectTimeout')} htmlFor={id('ConnectTimeout')}>
          <Input id={id('ConnectTimeout')} type="number" min={0} max={MAX_DEVICE_INTEGER} value={values.connectTimeout}
            onChange={(event) => change({ connectTimeout: event.target.value })} disabled={state.isSaved} />
        </FormItem>
        <FormItem label={t('devices.fields.devicePassword')} htmlFor={id('Password')}>
          <Input id={id('Password')} value={values.devicePassword} maxLength={DEVICE_TEXT_LIMITS.devicePassword}
            onChange={(event) => change({ devicePassword: event.target.value })} />
        </FormItem>
      </>
    );
  }

  const settingKeys = state.deviceType ? deviceSettingKeysOf(state.deviceType.producerNumber) : [];
  return (
    <>
      <FormItem label={t('devices.fields.timeZone')} htmlFor={id('TimeZone')} className="@sm:col-span-2">
        <SearchableSelect id={id('TimeZone')} value={values.timeZone} onChange={(value) => change({ timeZone: Number(value) })} allowEmpty={false}>
          {TIME_ZONE_VALUES.map((value) => <option key={value} value={value}>{t(`devices.timeZones.${value}`)}</option>)}
        </SearchableSelect>
      </FormItem>
      {settingKeys.length === 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('devices.chooseTypeForSettings')}</p>
      )}
      {settingKeys.map((key) => (
        <CheckTile key={key} checked={values.settings[key]} onChange={(checked) => change({ settings: { ...values.settings, [key]: checked } })}>
          {t(`devices.settings.${key}`)}
        </CheckTile>
      ))}
      {settingKeys.some((key) => HINTED_SETTINGS.has(key)) && (
        <div className="space-y-1 text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">
          {settingKeys.filter((key) => HINTED_SETTINGS.has(key)).map((key) => <p key={key}>{t(`devices.settingHints.${key}`)}</p>)}
        </div>
      )}
    </>
  );
}
