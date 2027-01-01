import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  HiOutlineCheck, HiOutlineDocumentText, HiOutlineKey, HiOutlineLogin, HiOutlineServer, HiOutlineStatusOnline, HiOutlineTruck, HiOutlineUsers,
} from 'react-icons/hi';
import { getFinNumberFormats, getSystemSetting, saveFinNumberFormats, saveSystemSetting } from '../api/systemSettingService';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { hasFlag, MODULE_ACCOUNTING, MODULE_PARKING } from '../types/applicationInfo';
import {
  FIN_NUMBER_FORMAT_MAX_LENGTH, FIN_NUMBER_FORMAT_PATTERN, LOGIN_RETRY_CAPTCHA, LOGIN_RETRY_LOCK, LOGIN_RETRY_NOTHING, SYSTEM_SETTING_LIMITS,
  SystemSettingError, type FinNumberFormat, type SystemSetting, type SystemSettingErrorCode, type SystemSettingFlag, type SystemSettingNumber,
} from '../types/systemSetting';
import { finNumberExample } from '../utils/finNumberFormat';
import { CheckTile } from './FormSection';
import { NativeSelect } from './NativeSelect';
import { SettingCard } from './SettingCard';
import { Alert, Button, FormItem, Input, Spinner } from './ui';

const NUMBER_FIELDS = Object.keys(SYSTEM_SETTING_LIMITS) as SystemSettingNumber[];
/** What the lock starts with when it is turned on and nothing was set before. */
const DEFAULT_MAX_RETRY = 5;
const DEFAULT_LOCK_MINUTES = 15;

/** The settings as typed: a number stays text, so that it can be cleared and typed again. */
type SettingDraft = Omit<SystemSetting, SystemSettingNumber> & Record<SystemSettingNumber, string>;

function toDraft(setting: SystemSetting): SettingDraft {
  const numbers = Object.fromEntries(NUMBER_FIELDS.map((field) => [field, String(setting[field])])) as Record<SystemSettingNumber, string>;
  return { ...setting, ...numbers };
}

function fromDraft(draft: SettingDraft): SystemSetting {
  const numbers = Object.fromEntries(NUMBER_FIELDS.map((field) => [field, Number(draft[field])])) as Record<SystemSettingNumber, number>;
  return { ...draft, ...numbers };
}

const isSameDraft = (a: SettingDraft, b: SettingDraft) => (Object.keys(a) as Array<keyof SettingDraft>).every((key) => a[key] === b[key]);
const isSameFormats = (a: FinNumberFormat[], b: FinNumberFormat[]) => a.every((row, index) => row.format === b[index].format);

/** The tab «تنظیمات سیستم»: the rows of core.SystemConfig that an admin may change, one card per subject and one save for all of them. */
export function SystemSettingsPanel({ readOnly }: { readOnly: boolean }) {
  const { t } = useTranslation();
  const { info } = useApplicationInfo();
  const [saved, setSaved] = useState<{ setting: SettingDraft; formats: FinNumberFormat[] }>();
  const [draft, setDraft] = useState<SettingDraft>();
  const [formats, setFormats] = useState<FinNumberFormat[]>([]);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadError, setLoadError] = useState<SystemSettingErrorCode | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<SystemSettingErrorCode | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([getSystemSetting(), getFinNumberFormats()])
      .then(([setting, numberFormats]) => {
        if (!isCurrent) return;
        setSaved({ setting: toDraft(setting), formats: numberFormats });
        setDraft(toDraft(setting));
        setFormats(numberFormats);
      })
      .catch((err) => isCurrent && setLoadError(err instanceof SystemSettingError ? err.code : 'load-failed'));
    return () => {
      isCurrent = false;
    };
  }, [loadVersion]);

  if (loadError) {
    return (
      <Alert type="danger">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t(`systemSettings.errors.${loadError}`)}</span>
          <Button type="button" size="sm" onClick={() => { setLoadError(null); setLoadVersion((version) => version + 1); }}>
            {t('systemSettings.retry')}
          </Button>
        </div>
      </Alert>
    );
  }
  if (!saved || !draft) return <div className="flex justify-center py-8"><Spinner size={24} /></div>;

  const isLicensed = (module: number) => info === null || hasFlag(info.modules, module);
  const isSettingChanged = !isSameDraft(draft, saved.setting);
  const areFormatsChanged = !isSameFormats(formats, saved.formats);
  const isChanged = isSettingChanged || areFormatsChanged;

  const change = (values: Partial<SettingDraft>) => {
    setIsSaved(false);
    setError(null);
    setDraft({ ...draft, ...values });
  };

  const changeRetryMode = (loginRetryMode: number) => change({
    loginRetryMode,
    ...(loginRetryMode === LOGIN_RETRY_LOCK && Number(draft.loginMaxRetryCount) < 1 && { loginMaxRetryCount: String(DEFAULT_MAX_RETRY) }),
    ...(loginRetryMode === LOGIN_RETRY_LOCK && Number(draft.loginInactiveTimeInMinutes) < 1 && { loginInactiveTimeInMinutes: String(DEFAULT_LOCK_MINUTES) }),
  });

  const changeFormat = (formType: number, format: string) => {
    setIsSaved(false);
    setError(null);
    setFormats(formats.map((row) => (row.formType === formType ? { formType, format } : row)));
  };

  const discard = () => {
    setError(null);
    setDraft(saved.setting);
    setFormats(saved.formats);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSaved(false);
    setIsSaving(true);
    try {
      // Two endpoints: what the first one saved stays saved when the second one fails.
      let current = saved;
      if (isSettingChanged) {
        const setting = fromDraft(draft);
        await saveSystemSetting(setting);
        current = { ...current, setting: toDraft(setting) };
        setSaved(current);
        setDraft(current.setting);
      }
      if (areFormatsChanged) {
        await saveFinNumberFormats(formats.filter((row, index) => row.format !== current.formats[index].format));
        setSaved({ ...current, formats });
      }
      setIsSaved(true);
    } catch (err) {
      setError(err instanceof SystemSettingError ? err.code : 'unknown');
    } finally {
      setIsSaving(false);
    }
  };

  const numberField = (field: SystemSettingNumber) => {
    const [min, max] = SYSTEM_SETTING_LIMITS[field];
    const hintId = `${field}-hint`;
    return (
      <FormItem label={t(`systemSettings.fields.${field}`)} htmlFor={field} asterisk>
        <Input id={field} type="number" min={min} max={max} step={1} required value={draft[field]} aria-describedby={hintId}
          onChange={(event) => change({ [field]: event.target.value })} />
        <p id={hintId} className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(`systemSettings.hints.${field}`)}</p>
      </FormItem>
    );
  };

  const flagField = (field: SystemSettingFlag) => (
    <CheckTile className="@sm:col-span-2" checked={draft[field]} onChange={(checked) => change({ [field]: checked })}>
      <span className="min-w-0 py-1">
        <span className="block">{t(`systemSettings.fields.${field}`)}</span>
        <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{t(`systemSettings.hints.${field}`)}</span>
      </span>
    </CheckTile>
  );

  const card = (section: string, icon: ReactNode, children: ReactNode) => (
    <SettingCard key={section} title={t(`systemSettings.sections.${section}.title`)} description={t(`systemSettings.sections.${section}.description`)}
      icon={icon} disabled={readOnly || isSaving}>
      {children}
    </SettingCard>
  );

  const retryModes = [LOGIN_RETRY_NOTHING, LOGIN_RETRY_LOCK];
  // The sign-in page has no captcha yet, so that choice is offered only to an installation that already has it.
  if (saved.setting.loginRetryMode === LOGIN_RETRY_CAPTCHA) retryModes.push(LOGIN_RETRY_CAPTCHA);

  return (
    <form onSubmit={handleSubmit} className="@container">
      <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">{t(readOnly ? 'systemSettings.introReadOnly' : 'systemSettings.intro')}</p>

      <div className="grid items-start gap-4 @4xl:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          {card('password', <HiOutlineKey />, <>
            {numberField('passwordMinLength')}
            {numberField('passwordValidDuplicateCharacterCount')}
            <fieldset className="min-w-0 @sm:col-span-2">
              <legend className="mb-2 text-sm text-gray-700 dark:text-gray-200">{t('systemSettings.passwordContent')}</legend>
              <div className="grid gap-2 @sm:grid-cols-2">
                {(['passwordUppercase', 'passwordLowercase', 'passwordNumbers', 'passwordSymbols'] as const).map((field) => (
                  <CheckTile key={field} checked={draft[field]} onChange={(checked) => change({ [field]: checked })}>
                    {t(`systemSettings.fields.${field}`)}
                  </CheckTile>
                ))}
              </div>
            </fieldset>
            {numberField('passwordChangeDateIntervalInDays')}
          </>)}

          {card('login', <HiOutlineLogin />, <>
            <FormItem label={t('systemSettings.fields.loginRetryMode')} htmlFor="loginRetryMode" className="@sm:col-span-2">
              <NativeSelect id="loginRetryMode" value={draft.loginRetryMode} onChange={(event) => changeRetryMode(Number(event.target.value))}>
                {retryModes.map((mode) => <option key={mode} value={mode}>{t(`systemSettings.loginRetryModes.${mode}`)}</option>)}
              </NativeSelect>
            </FormItem>
            {draft.loginRetryMode !== LOGIN_RETRY_NOTHING && numberField('loginMaxRetryCount')}
            {draft.loginRetryMode === LOGIN_RETRY_LOCK && numberField('loginInactiveTimeInMinutes')}
            {numberField('disableInactiveUserIntervalInDays')}
          </>)}

          {card('persons', <HiOutlineUsers />, <>
            {flagField('personUniqueIdentificationCodeIsMandatory')}
            {flagField('validatePersonNationalCodeOnSave')}
          </>)}
        </div>

        <div className="grid min-w-0 gap-4">
          {card('devices', <HiOutlineServer />, <>
            {flagField('isAutoSyncActive')}
            {numberField('hardwareEventSendIntervalInMinute')}
          </>)}

          {card('traffic', <HiOutlineStatusOnline />, <>
            {numberField('attendanceRegisterIntervalInSeconds')}
            {flagField('saveInvalidAttendance')}
          </>)}

          {isLicensed(MODULE_PARKING) && card('parking', <HiOutlineTruck />, <>
            {numberField('attendanceRegisterIntervalForParkingInSeconds')}
            {numberField('openDoorEventProcessIntervalInSecond')}
            {flagField('isParkingAntiPassbackActive')}
            {flagField('addInvalidAttendanceOnInvalidCarVerificationStyle')}
          </>)}
        </div>

        {isLicensed(MODULE_ACCOUNTING) && <div className="min-w-0 @4xl:col-span-2">
          {card('finNumbers', <HiOutlineDocumentText />, <div className="grid gap-x-5 gap-y-4 @sm:col-span-2 @sm:grid-cols-2 @3xl:grid-cols-3">
            {formats.map(({ formType, format }) => {
              const id = `number-format-${formType}`;
              const example = finNumberExample(format);
              return (
                <FormItem key={formType} label={t(`systemSettings.formTypes.${formType}`, { defaultValue: String(formType) })} htmlFor={id} asterisk
                  className="mb-0 min-w-0">
                  <Input id={id} dir="ltr" required maxLength={FIN_NUMBER_FORMAT_MAX_LENGTH} pattern={FIN_NUMBER_FORMAT_PATTERN}
                    title={t('systemSettings.errors.number-format-invalid')} value={format} aria-describedby={`${id}-example`}
                    onChange={(event) => changeFormat(formType, event.target.value)} />
                  <p id={`${id}-example`} className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {example ? <>{t('systemSettings.numberExample')} <bdi dir="ltr">{example}</bdi></> : t('systemSettings.numberExampleNone')}
                  </p>
                </FormItem>
              );
            })}
          </div>)}
        </div>}
      </div>

      {error && <Alert type="danger" className="mt-4">{t(`systemSettings.errors.${error}`)}</Alert>}
      {isSaved && !isChanged && <Alert type="success" className="mt-4">{t('systemSettings.saved')}</Alert>}
      {!readOnly && (
        // With unsaved changes the bar stays in view; the offsets take it over the padding of the page's scroll area (DashboardLayout).
        <div className={`mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 bg-white py-3 dark:border-gray-700 dark:bg-gray-800 ${
          isChanged ? 'sticky -bottom-4 z-10 sm:-bottom-6 md:-bottom-8' : ''}`}>
          <span className="me-auto text-xs text-gray-500 dark:text-gray-400" role="status">{isChanged ? t('systemSettings.unsaved') : ''}</span>
          <Button type="button" onClick={discard} disabled={!isChanged || isSaving}>{t('systemSettings.discard')}</Button>
          <Button variant="solid" type="submit" icon={<HiOutlineCheck />} disabled={!isChanged} loading={isSaving}>
            {t(isSaving ? 'systemSettings.saving' : 'systemSettings.save')}
          </Button>
        </div>
      )}
    </form>
  );
}
