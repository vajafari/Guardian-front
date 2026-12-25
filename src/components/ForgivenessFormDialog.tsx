import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addForgiveness } from '../api/forgivenessService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchOpenReceivablesByParty, type ReceivableSummary } from '../api/receivableService';
import { ForgivenessError, type ForgivenessErrorCode, type ForgivenessKind } from '../types/forgiveness';
import type { FinAccountingEntity } from '../types/finReferenceData';
import { PartyPickerField } from './PartyPickerField';
import { FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection } from './FormSection';
import { DateInput } from './DateInput';
import { useDateFormat } from '../hooks/useDateFormat';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';
import { formatMoney } from '../utils/money';
import { MoneyInput } from './MoneyInput';

const FORGIVENESS_KINDS: ForgivenessKind[] = [1, 2];

interface ForgivenessFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ForgivenessFormDialog({ isOpen, onClose, onSaved }: ForgivenessFormDialogProps) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [forgivenessKind, setForgivenessKind] = useState<ForgivenessKind>(1);
  const [partyId, setPartyId] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [description, setDescription] = useState('');
  const [allocationAmounts, setAllocationAmounts] = useState<Record<string, string>>({});

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [openReceivables, setOpenReceivables] = useState<ReceivableSummary[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ForgivenessErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setForgivenessKind(1);
    setPartyId('');
    setDocumentDate(todayIsoDate());
    setDescription('');
    setAllocationAmounts({});
    setOpenReceivables([]);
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
    setOpenReceivables([]);
    setAllocationAmounts({});
    if (accountingEntityId && partyId) {
      searchOpenReceivablesByParty(accountingEntityId, partyId).then(setOpenReceivables);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId, partyId]);

  const handleAllocationAmountChange = (receivableId: string, value: string) => {
    setAllocationAmounts((current) => ({ ...current, [receivableId]: value }));
  };

  const allocationTotal = Object.values(allocationAmounts).reduce((sum, value) => sum + (Number(value) || 0), 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      accountingEntityId,
      documentDate,
      forgivenessKind,
      partyId,
      description: description.trim(),
      lines: openReceivables
        .filter((receivable) => Number(allocationAmounts[receivable.id]) > 0)
        .map((receivable) => ({ receivableId: receivable.id, amount: Number(allocationAmounts[receivable.id]) })),
    };

    try {
      await addForgiveness(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ForgivenessError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={800} title={t('forgivenesses.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`forgivenesses.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('forgivenesses.saving') : t('forgivenesses.save')} isSubmitting={isSubmitting}>
      <FormSection title={t('forgivenesses.formSections.document')}>
        <FormItem label={t('forgivenesses.fields.accountingEntity')} htmlFor="forgivenessAccountingEntity">
          <SearchableSelect
            id="forgivenessAccountingEntity"
            value={accountingEntityId}
            onChange={(value) => setAccountingEntityId(value)}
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
        <FormItem label={t('forgivenesses.fields.forgivenessKind')} htmlFor="forgivenessKind">
          <SearchableSelect
            id="forgivenessKind"
            value={forgivenessKind}
            onChange={(nextValue) => setForgivenessKind(Number(nextValue) as ForgivenessKind)}
            required
          >
            {FORGIVENESS_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`forgivenesses.forgivenessKinds.${kind}`)}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('forgivenesses.fields.documentDate')} htmlFor="forgivenessDocumentDate">
          <DateInput
            id="forgivenessDocumentDate"
            value={documentDate}
            onChange={setDocumentDate}
            required
          />
        </FormItem>
        <FormItem label={t('forgivenesses.fields.description')} htmlFor="forgivenessDescription">
          <Input id="forgivenessDescription" value={description} onChange={(event) => setDescription(event.target.value)} required />
        </FormItem>
      </FormSection>

      <FormSection title={t('forgivenesses.formSections.party')}>
        <PartyPickerField isOpen={isOpen} onResolved={setPartyId} className="@sm:col-span-2" />
      </FormSection>

      {partyId && (
        <FormSection title={t('forgivenesses.allocation.title')}>
          <div className="min-w-0 overflow-x-auto @sm:col-span-2">
            {openReceivables.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('forgivenesses.allocation.noOpenReceivables')}</p>
            ) : (
              <>
                <table className="w-full text-sm mb-2">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                      <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t('forgivenesses.allocation.receivableTitle')}
                      </th>
                      <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t('forgivenesses.allocation.dueDate')}
                      </th>
                      <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t('forgivenesses.allocation.openAmount')}
                      </th>
                      <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t('forgivenesses.allocation.forgiveAmount')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {openReceivables.map((receivable) => (
                      <tr key={receivable.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                        <td className="py-1 px-2">{receivable.title}</td>
                        <td className="py-1 px-2">{formatDate(receivable.dueDate)}</td>
                        <td className="py-1 px-2">{formatMoney(receivable.openAmount)}</td>
                        <td className="py-1 px-2">
                          <MoneyInput
                            min={0}
                            max={receivable.openAmount}
                            value={allocationAmounts[receivable.id] ?? ''}
                            onValueChange={(next) => handleAllocationAmountChange(receivable.id, next)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t('forgivenesses.allocation.forgivenTotal', { total: formatMoney(allocationTotal) })}
                </p>
              </>
            )}
          </div>
        </FormSection>
      )}
    </FormDialogFrame>
  );
}
