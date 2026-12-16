import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addForgiveness } from '../api/forgivenessService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchOpenReceivablesByParty, type ReceivableSummary } from '../api/receivableService';
import { ForgivenessError, type ForgivenessErrorCode, type ForgivenessKind } from '../types/forgiveness';
import type { FinAccountingEntity } from '../types/finReferenceData';
import { PartyPickerField } from './PartyPickerField';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';
import { useDateFormat } from '../hooks/useDateFormat';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';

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
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={720}>
      <h4 className="mb-4">{t('forgivenesses.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`forgivenesses.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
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
              <select
                id="forgivenessKind"
                className="input"
                value={forgivenessKind}
                onChange={(event) => setForgivenessKind(Number(event.target.value) as ForgivenessKind)}
                required
              >
                {FORGIVENESS_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`forgivenesses.forgivenessKinds.${kind}`)}
                  </option>
                ))}
              </select>
            </FormItem>
          </div>

          <PartyPickerField isOpen={isOpen} onResolved={setPartyId} />

          {partyId && (
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3 mb-4">
              <h5 className="mb-2">{t('forgivenesses.allocation.title')}</h5>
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
                          <td className="py-1 px-2">{receivable.openAmount.toLocaleString()}</td>
                          <td className="py-1 px-2">
                            <Input
                              type="number"
                              min={0}
                              max={receivable.openAmount}
                              value={allocationAmounts[receivable.id] ?? ''}
                              onChange={(event) => handleAllocationAmountChange(receivable.id, event.target.value)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {t('forgivenesses.allocation.forgivenTotal', { total: allocationTotal.toLocaleString() })}
                  </p>
                </>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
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
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('forgivenesses.saving') : t('forgivenesses.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
