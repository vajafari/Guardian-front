import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCheck } from 'react-icons/hi';
import { getVisitorValidationQuery, saveVisitorValidationQuery } from '../api/visitorSettingService';
import { VISITOR_QUERY_MAX_LENGTH, VISITOR_QUERY_PARAMETERS, VisitorSettingError, type VisitorSettingErrorCode } from '../types/visitorSetting';
import { FormSection } from './FormSection';
import { Alert, Button, FormContainer, FormItem, Input, Spinner } from './ui';

const SAMPLE = `SELECT 2 AS AlarmType,
       N'این واحد در همین زمان ۵ میهمان دیگر هم دارد' AS Message
FROM core.VisitorForm
WHERE BuildingUnitId = @BuildingUnitId
  AND Status = 2
  AND StartDateTime < @EndDateTimeUtc AND EndDateTime > @StartDateTimeUtc
  AND (@Id IS NULL OR Id <> @Id)
HAVING COUNT(*) >= 5`;

/**
 * The query «خطاها و هشدارها» that runs before a guest form is saved. It reads the whole database, so only the system admin has it.
 * The server tries it once before it keeps it; the answer of the database to a broken query is shown as it is.
 */
export function VisitorValidationQueryForm() {
  const { t } = useTranslation();
  const [query, setQuery] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<VisitorSettingErrorCode | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    getVisitorValidationQuery()
      .then((saved) => isCurrent && setQuery(saved ?? ''))
      .catch((err) => isCurrent && setError(err instanceof VisitorSettingError ? err.code : 'load-failed'));
    return () => {
      isCurrent = false;
    };
  }, []);

  const change = (text: string) => {
    setIsSaved(false);
    setError(null);
    setQueryError(null);
    setQuery(text);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaved(false);
    setError(null);
    setQueryError(null);
    setIsSaving(true);
    try {
      const result = await saveVisitorValidationQuery(query ?? '');
      if (result.isSaved) setIsSaved(true);
      else setQueryError(result.errorMessage ?? '');
    } catch (err) {
      setError(err instanceof VisitorSettingError ? err.code : 'unknown');
    } finally {
      setIsSaving(false);
    }
  };

  if (query === null) {
    return error ? <Alert type="danger">{t(`visitorSettings.errors.${error}`)}</Alert> : <div className="flex justify-center py-8"><Spinner size={24} /></div>;
  }
  return (
    <form onSubmit={handleSubmit} className="max-w-3xl">
      <FormContainer>
        <FormSection title={t('visitorSettings.query.title')} disabled={isSaving}>
          <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('visitorSettings.query.intro')}</p>
          <FormItem label={t('visitorSettings.query.label')} htmlFor="visitorValidationQuery" className="@sm:col-span-2">
            <Input id="visitorValidationQuery" textArea rows={8} dir="ltr" spellCheck={false} maxLength={VISITOR_QUERY_MAX_LENGTH}
              className="min-h-40 font-mono text-xs" value={query} onChange={(event) => change(event.target.value)} />
          </FormItem>
          <details className="min-w-0 @sm:col-span-2">
            <summary className="cursor-pointer text-sm text-gray-700 dark:text-gray-200">{t('visitorSettings.query.help')}</summary>
            <dl className="mt-3 grid gap-x-4 gap-y-2 text-xs @sm:grid-cols-[auto_1fr]">
              {VISITOR_QUERY_PARAMETERS.map((name) => (
                <div key={name} className="contents">
                  <dt dir="ltr" className="font-mono text-gray-900 rtl:text-right dark:text-gray-100">{name}</dt>
                  <dd className="text-gray-600 dark:text-gray-300">{t(`visitorSettings.query.parameters.${name.slice(1)}`)}</dd>
                </div>
              ))}
            </dl>
            <p className="mb-2 mt-4 text-xs text-gray-600 dark:text-gray-300">{t('visitorSettings.query.sample')}</p>
            <pre dir="ltr" className="overflow-x-auto rounded-lg bg-gray-100 p-3 text-xs text-gray-800 dark:bg-gray-700 dark:text-gray-100">{SAMPLE}</pre>
          </details>
        </FormSection>
      </FormContainer>

      {error && <Alert type="danger" className="mt-4">{t(`visitorSettings.errors.${error}`)}</Alert>}
      {queryError !== null && (
        <Alert type="danger" className="mt-4">
          <p>{t('visitorSettings.query.notSaved')}</p>
          <p dir="ltr" className="mt-1 whitespace-pre-line text-xs [overflow-wrap:anywhere]">{queryError}</p>
        </Alert>
      )}
      {isSaved && <Alert type="success" className="mt-4">{t(query.trim() ? 'visitorSettings.query.saved' : 'visitorSettings.query.turnedOff')}</Alert>}
      <div className="mt-4 flex justify-end">
        <Button variant="solid" type="submit" icon={<HiOutlineCheck />} loading={isSaving}>
          {t(isSaving ? 'visitorSettings.query.saving' : 'visitorSettings.query.save')}
        </Button>
      </div>
    </form>
  );
}
