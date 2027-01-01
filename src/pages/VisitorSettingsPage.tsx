import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCheck } from 'react-icons/hi';
import { getVisitorSetting, saveVisitorSetting } from '../api/visitorSettingService';
import { CheckTile, FormSection } from '../components/FormSection';
import { VisitorValidationQueryForm } from '../components/VisitorValidationQueryForm';
import { Alert, Button, Card, FormContainer, FormItem, Input, Spinner } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import {
  VISITOR_IDENTIFICATION_TYPES, VISITOR_MAX_DEFAULT_DURATION_IN_HOURS, VISITOR_MAX_DURATION_IN_DAYS, VisitorSettingError,
  type VisitorIdentificationType, type VisitorSetting, type VisitorSettingErrorCode,
} from '../types/visitorSetting';

type DurationField = 'defaultDurationInHours' | 'maxDurationInDays' | 'recurringMaxDurationInDays';

/** The guest settings of the whole system: the identification methods in use, the end of an entry, its maximum length, and the query of the system admin. */
export function VisitorSettingsPage() {
  const { t } = useTranslation();
  const { canEdit, isSystemAdmin } = useMenuAccess();
  const readOnly = !canEdit(menuCodesForPath('/visitor-settings'));
  const [identificationTypes, setIdentificationTypes] = useState<VisitorIdentificationType[]>([]);
  const [isEndDateTimeRequired, setIsEndDateTimeRequired] = useState(false);
  // As typed, so that a number can be cleared and typed again.
  const [durations, setDurations] = useState<Record<DurationField, string>>({
    defaultDurationInHours: '', maxDurationInDays: '', recurringMaxDurationInDays: '',
  });
  const [loadVersion, setLoadVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<VisitorSettingErrorCode | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<VisitorSettingErrorCode | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const fill = (setting: VisitorSetting) => {
    setIdentificationTypes(setting.identificationTypes);
    setIsEndDateTimeRequired(setting.isEndDateTimeRequired);
    setDurations({
      defaultDurationInHours: String(setting.defaultDurationInHours),
      maxDurationInDays: String(setting.maxDurationInDays),
      recurringMaxDurationInDays: String(setting.recurringMaxDurationInDays),
    });
  };

  useEffect(() => {
    let isCurrent = true;
    getVisitorSetting()
      .then((setting) => isCurrent && fill(setting))
      .catch((err) => isCurrent && setLoadError(err instanceof VisitorSettingError ? err.code : 'load-failed'))
      .finally(() => isCurrent && setIsLoading(false));
    return () => {
      isCurrent = false;
    };
  }, [loadVersion]);

  const retry = () => {
    setLoadError(null);
    setIsLoading(true);
    setLoadVersion((version) => version + 1);
  };

  // «Saved» belongs to what is on the page: the next change takes it away.
  const change = (apply: () => void) => {
    setIsSaved(false);
    setError(null);
    apply();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaved(false);
    if (identificationTypes.length === 0) {
      setError('identification-required');
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await saveVisitorSetting({
        identificationTypes,
        isEndDateTimeRequired,
        defaultDurationInHours: Number(durations.defaultDurationInHours),
        maxDurationInDays: Number(durations.maxDurationInDays),
        recurringMaxDurationInDays: Number(durations.recurringMaxDurationInDays),
      });
      setIsSaved(true);
    } catch (err) {
      setError(err instanceof VisitorSettingError ? err.code : 'unknown');
    } finally {
      setIsSaving(false);
    }
  };

  const durationField = (field: DurationField, max: number) => (
    <FormItem label={t(`visitorSettings.fields.${field}`)} htmlFor={field} asterisk>
      <Input id={field} type="number" min={1} max={max} step={1} required value={durations[field]}
        onChange={(event) => change(() => setDurations((current) => ({ ...current, [field]: event.target.value })))} />
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(`visitorSettings.hints.${field}`)}</p>
    </FormItem>
  );

  return (
    <Card>
      <h1 className="mb-2">{t('visitorSettings.title')}</h1>
      <p className="mb-5 text-sm text-gray-600 dark:text-gray-300">{t('visitorSettings.intro')}</p>

      {isLoading ? <div className="flex justify-center py-8"><Spinner size={24} /></div> : loadError ? (
        <>
          <Alert type="danger" className="mb-4">{t(`visitorSettings.errors.${loadError}`)}</Alert>
          <Button type="button" onClick={retry}>{t('visitorSettings.retry')}</Button>
        </>
      ) : (
        <form onSubmit={handleSubmit} className="max-w-3xl">
          <FormContainer className="space-y-4">
            <FormSection title={t('visitorSettings.sections.identification')} disabled={readOnly || isSaving}>
              <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('visitorSettings.identificationHint')}</p>
              {VISITOR_IDENTIFICATION_TYPES.map((type) => (
                <CheckTile key={type} checked={identificationTypes.includes(type)}
                  onChange={(checked) => change(() => setIdentificationTypes((current) => (
                    checked ? [...current, type] : current.filter((value) => value !== type))))}>
                  {t(`visitorSettings.identificationTypes.${type}`)}
                </CheckTile>
              ))}
            </FormSection>

            <FormSection title={t('visitorSettings.sections.end')} disabled={readOnly || isSaving}>
              <CheckTile className="@sm:col-span-2" checked={isEndDateTimeRequired} onChange={(checked) => change(() => setIsEndDateTimeRequired(checked))}>
                {t('visitorSettings.fields.isEndDateTimeRequired')}
              </CheckTile>
              {durationField('defaultDurationInHours', VISITOR_MAX_DEFAULT_DURATION_IN_HOURS)}
            </FormSection>

            <FormSection title={t('visitorSettings.sections.maximum')} disabled={readOnly || isSaving}>
              {durationField('maxDurationInDays', VISITOR_MAX_DURATION_IN_DAYS)}
              {durationField('recurringMaxDurationInDays', VISITOR_MAX_DURATION_IN_DAYS)}
            </FormSection>
          </FormContainer>

          {error && <Alert type="danger" className="mt-4">{t(`visitorSettings.errors.${error}`)}</Alert>}
          {isSaved && <Alert type="success" className="mt-4">{t('visitorSettings.saved')}</Alert>}
          <div className="mt-4 flex justify-end">
            <Button variant="solid" type="submit" icon={<HiOutlineCheck />} loading={isSaving}>
              {t(isSaving ? 'visitorSettings.saving' : 'visitorSettings.save')}
            </Button>
          </div>
        </form>
      )}

      {isSystemAdmin && !isLoading && !loadError && <div className="mt-8"><VisitorValidationQueryForm /></div>}
    </Card>
  );
}
