import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addLateFeeRun, previewLateFeeRun } from '../api/lateFeeRunService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { LateFeeRunError, type LateFeeRunErrorCode, type LateFeeRunPreview } from '../types/lateFeeRun';
import type { FinAccountingEntity } from '../types/finReferenceData';
import { Button, FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection } from './FormSection';
import { DateInput } from './DateInput';
import { SearchableSelect } from './SearchableSelect';
import { formatMoney } from '../utils/money';

interface LateFeeRunFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onIssued: () => void;
}

export function LateFeeRunFormDialog({ isOpen, onClose, onIssued }: LateFeeRunFormDialogProps) {
  const { t } = useTranslation();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [description, setDescription] = useState('');

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);

  const [preview, setPreview] = useState<LateFeeRunPreview | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<LateFeeRunErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setDocumentDate('');
    setDescription('');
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

  const invalidatePreview = () => setPreview(null);

  const buildPayload = () => ({
    accountingEntityId,
    documentDate,
    description: description || null,
  });

  const handlePreview = async () => {
    setError(null);
    setIsPreviewing(true);
    try {
      const result = await previewLateFeeRun(buildPayload());
      setPreview(result);
    } catch (err) {
      setError(err instanceof LateFeeRunError ? err.code : 'unknown');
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
      await addLateFeeRun(buildPayload());
      onIssued();
      onClose();
    } catch (err) {
      setError(err instanceof LateFeeRunError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={640} title={t('lateFeeRuns.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`lateFeeRuns.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('lateFeeRuns.saving') : t('lateFeeRuns.runButton')} isSubmitting={isSubmitting} submitDisabled={!preview}>
      <FormSection title={t('lateFeeRuns.formSections.run')}>
        <FormItem label={t('lateFeeRuns.fields.accountingEntity')} htmlFor="lateFeeRunAccountingEntity">
          <SearchableSelect
            id="lateFeeRunAccountingEntity"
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
        <FormItem label={t('lateFeeRuns.fields.documentDate')} htmlFor="lateFeeRunDocumentDate">
          <DateInput
            id="lateFeeRunDocumentDate"
            value={documentDate}
            onChange={(next) => {
              setDocumentDate(next);
              invalidatePreview();
            }}
            required
          />
        </FormItem>
        <FormItem label={t('lateFeeRuns.fields.description')} htmlFor="lateFeeRunDescription" className="@sm:col-span-2">
          <Input
            id="lateFeeRunDescription"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              invalidatePreview();
            }}
          />
        </FormItem>
      </FormSection>

      <FormSection title={t('lateFeeRuns.preview.title')}>
        <div className="@sm:col-span-2">
          <Button
            type="button"
            variant="default"
            block
            loading={isPreviewing}
            disabled={!accountingEntityId || !documentDate}
            onClick={handlePreview}
          >
            {isPreviewing ? t('lateFeeRuns.previewing') : t('lateFeeRuns.previewButton')}
          </Button>
          {preview && (
            <p className="mt-3 text-sm">
              {t('lateFeeRuns.preview.summary', { count: preview.feeCount, total: formatMoney(preview.feeTotal) })}
            </p>
          )}
        </div>
      </FormSection>
    </FormDialogFrame>
  );
}
