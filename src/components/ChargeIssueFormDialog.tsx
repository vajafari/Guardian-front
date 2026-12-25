import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addChargeIssue, previewChargeIssue } from '../api/chargeIssueService';
import { searchAccountingEntities, searchFiscalPeriods, searchFiscalYears } from '../api/finReferenceDataService';
import { ChargeIssueError, type ChargeIssueErrorCode, type ChargeIssuePreview } from '../types/chargeIssue';
import type { FinAccountingEntity, FinFiscalPeriod, FinFiscalYear } from '../types/finReferenceData';
import { Button, FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { CheckTile, FormSection, FormSectionColumn, FormSectionColumns } from './FormSection';
import { DateInput } from './DateInput';
import { useDateFormat } from '../hooks/useDateFormat';
import { SearchableSelect } from './SearchableSelect';
import { formatMoney } from '../utils/money';

interface ChargeIssueFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onIssued: () => void;
}

export function ChargeIssueFormDialog({ isOpen, onClose, onIssued }: ChargeIssueFormDialogProps) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [fiscalYearId, setFiscalYearId] = useState('');
  const [fiscalPeriodId, setFiscalPeriodId] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [description, setDescription] = useState('');
  const [excludeRent, setExcludeRent] = useState(false);
  const [runLateFee, setRunLateFee] = useState(false);

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [fiscalYears, setFiscalYears] = useState<FinFiscalYear[]>([]);
  const [fiscalPeriods, setFiscalPeriods] = useState<FinFiscalPeriod[]>([]);

  const [preview, setPreview] = useState<ChargeIssuePreview | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ChargeIssueErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setFiscalYearId('');
    setFiscalPeriodId('');
    setDocumentDate('');
    setDescription('');
    setExcludeRent(false);
    setRunLateFee(false);
    setFiscalYears([]);
    setFiscalPeriods([]);
    setPreview(null);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      searchAccountingEntities().then(setAccountingEntities);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    setFiscalYearId('');
    setFiscalPeriods([]);
    setFiscalPeriodId('');
    setPreview(null);
    if (accountingEntityId) {
      searchFiscalYears(accountingEntityId).then(setFiscalYears);
    } else {
      setFiscalYears([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId]);

  useEffect(() => {
    setFiscalPeriodId('');
    setPreview(null);
    if (fiscalYearId) {
      searchFiscalPeriods(fiscalYearId).then(setFiscalPeriods);
    } else {
      setFiscalPeriods([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiscalYearId]);

  const invalidatePreview = () => setPreview(null);

  const buildPayload = () => ({
    accountingEntityId,
    fiscalPeriodId,
    documentDate: documentDate || null,
    description: description || null,
    excludeRent,
    runLateFee,
  });

  const handlePreview = async () => {
    setError(null);
    setIsPreviewing(true);
    try {
      const result = await previewChargeIssue(buildPayload());
      setPreview(result);
    } catch (err) {
      setError(err instanceof ChargeIssueError ? err.code : 'unknown');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!preview) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await addChargeIssue(buildPayload());
      onIssued();
      onClose();
    } catch (err) {
      setError(err instanceof ChargeIssueError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={900} title={t('chargeIssues.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`chargeIssues.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('chargeIssues.saving') : t('chargeIssues.issueButton')} isSubmitting={isSubmitting} submitDisabled={!preview}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('chargeIssues.formSections.document')}>
            <FormItem label={t('chargeIssues.fields.accountingEntity')} htmlFor="chargeIssueAccountingEntity">
              <SearchableSelect
                id="chargeIssueAccountingEntity"
                value={accountingEntityId}
                onChange={(value) => {
                  setAccountingEntityId(value);
                  invalidatePreview();
                }}
                required
              >
                <option value="">—</option>
                {accountingEntities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('chargeIssues.fields.documentDate')} htmlFor="chargeIssueDocumentDate">
              <DateInput
                id="chargeIssueDocumentDate"
                value={documentDate}
                onChange={(next) => {
                  setDocumentDate(next);
                  invalidatePreview();
                }}
              />
            </FormItem>
            <FormItem label={t('chargeIssues.fields.description')} htmlFor="chargeIssueDescription" className="@sm:col-span-2">
              <Input
                id="chargeIssueDescription"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  invalidatePreview();
                }}
              />
            </FormItem>
          </FormSection>

          <FormSection title={t('chargeIssues.formSections.period')}>
            <FormItem label={t('chargeIssues.fields.fiscalYear')} htmlFor="chargeIssueFiscalYear">
              <SearchableSelect
                id="chargeIssueFiscalYear"
                value={fiscalYearId}
                onChange={(value) => {
                  setFiscalYearId(value);
                  invalidatePreview();
                }}
                disabled={!accountingEntityId}
                required
              >
                <option value="">—</option>
                {fiscalYears.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('chargeIssues.fields.fiscalPeriod')} htmlFor="chargeIssueFiscalPeriod">
              <SearchableSelect
                id="chargeIssueFiscalPeriod"
                value={fiscalPeriodId}
                onChange={(value) => {
                  setFiscalPeriodId(value);
                  invalidatePreview();
                }}
                disabled={!fiscalYearId}
                required
              >
                <option value="">—</option>
                {fiscalPeriods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('chargeIssues.formSections.options')}>
            <CheckTile
              checked={excludeRent}
              onChange={(checked) => {
                setExcludeRent(checked);
                invalidatePreview();
              }}
            >
              {t('chargeIssues.fields.excludeRent')}
            </CheckTile>
            <CheckTile
              checked={runLateFee}
              onChange={(checked) => {
                setRunLateFee(checked);
                invalidatePreview();
              }}
            >
              {t('chargeIssues.fields.runLateFee')}
            </CheckTile>
          </FormSection>

          <FormSection title={t('chargeIssues.preview.title')}>
            <div className="min-w-0 @sm:col-span-2">
              <Button
                type="button"
                variant="default"
                block
                loading={isPreviewing}
                disabled={!fiscalPeriodId}
                onClick={handlePreview}
              >
                {isPreviewing ? t('chargeIssues.previewing') : t('chargeIssues.previewButton')}
              </Button>

              {preview && (
                <div className="mt-4 overflow-x-auto">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm mb-3">
                    <div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('chargeIssues.fields.dueDate')}</div>
                      <div>{formatDate(preview.dueDate)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('chargeIssues.fields.totalAmount')}</div>
                      <div>{formatMoney(preview.totalAmount)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('chargeIssues.preview.receivables')}</div>
                      <div>
                        {t('chargeIssues.preview.receivablesSummary', {
                          count: preview.receivableCount,
                          total: formatMoney(preview.receivableTotal),
                        })}
                      </div>
                    </div>
                    {runLateFee && (
                      <div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{t('chargeIssues.preview.lateFees')}</div>
                        <div>
                          {t('chargeIssues.preview.lateFeesSummary', {
                            count: preview.lateFeeCount,
                            total: formatMoney(preview.lateFeeTotal),
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {preview.components.length > 0 && (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                          <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                            {t('chargeIssues.preview.componentTitle')}
                          </th>
                          <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                            {t('chargeIssues.preview.effectiveAmount')}
                          </th>
                          <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                            {t('chargeIssues.preview.issuedTotal')}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.components.map((component, index) => (
                          <tr key={index} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                            <td className="py-1 px-2">{component.title}</td>
                            <td className="py-1 px-2">{formatMoney(component.effectiveAmount)}</td>
                            <td className="py-1 px-2">{formatMoney(component.issuedTotal)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>
    </FormDialogFrame>
  );
}
