import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addCashTransfer } from '../api/cashTransferService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchCashAccountsByEntity } from '../api/cashAccountService';
import { CashTransferError, type CashTransferErrorCode } from '../types/cashTransfer';
import type { CashAccount } from '../types/cashAccount';
import type { FinAccountingEntity } from '../types/finReferenceData';
import { FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection } from './FormSection';
import { DateInput } from './DateInput';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';
import { MoneyInput } from './MoneyInput';

interface CashTransferFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function CashTransferFormDialog({ isOpen, onClose, onSaved }: CashTransferFormDialogProps) {
  const { t } = useTranslation();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [sourceCashAccountId, setSourceCashAccountId] = useState('');
  const [destinationCashAccountId, setDestinationCashAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [description, setDescription] = useState('');

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<CashTransferErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setSourceCashAccountId('');
    setDestinationCashAccountId('');
    setAmount('');
    setDocumentDate(todayIsoDate());
    setDescription('');
    setCashAccounts([]);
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
    setSourceCashAccountId('');
    setDestinationCashAccountId('');
    setCashAccounts([]);
    if (accountingEntityId) {
      searchCashAccountsByEntity(accountingEntityId).then(setCashAccounts);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId]);

  const handleSourceChange = (newSourceId: string) => {
    setSourceCashAccountId(newSourceId);
    if (newSourceId === destinationCashAccountId) {
      setDestinationCashAccountId('');
    }
  };

  const destinationOptions = cashAccounts.filter((account) => account.id !== sourceCashAccountId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      accountingEntityId,
      documentDate,
      sourceCashAccountId,
      destinationCashAccountId,
      amount: Number(amount),
      description: description.trim() || null,
    };

    try {
      await addCashTransfer(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof CashTransferError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={640} title={t('cashTransfers.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`cashTransfers.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('cashTransfers.saving') : t('cashTransfers.save')} isSubmitting={isSubmitting}>
      <FormSection title={t('cashTransfers.formSections.document')}>
        <FormItem label={t('cashTransfers.fields.accountingEntity')} htmlFor="cashTransferAccountingEntity">
          <SearchableSelect
            id="cashTransferAccountingEntity"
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
        <FormItem label={t('cashTransfers.fields.documentDate')} htmlFor="cashTransferDocumentDate">
          <DateInput
            id="cashTransferDocumentDate"
            value={documentDate}
            onChange={setDocumentDate}
            required
          />
        </FormItem>
        <FormItem label={t('cashTransfers.fields.description')} htmlFor="cashTransferDescription" className="@sm:col-span-2">
          <Input id="cashTransferDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
        </FormItem>
      </FormSection>

      <FormSection title={t('cashTransfers.formSections.transfer')}>
        <FormItem label={t('cashTransfers.fields.source')} htmlFor="cashTransferSource">
          <SearchableSelect
            id="cashTransferSource"
            value={sourceCashAccountId}
            onChange={(value) => handleSourceChange(value)}
            disabled={!accountingEntityId}
            required
          >
            <option value="">—</option>
            {cashAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('cashTransfers.fields.destination')} htmlFor="cashTransferDestination">
          <SearchableSelect
            id="cashTransferDestination"
            value={destinationCashAccountId}
            onChange={(value) => setDestinationCashAccountId(value)}
            disabled={!sourceCashAccountId}
            required
          >
            <option value="">—</option>
            {destinationOptions.map((account) => (
              <option key={account.id} value={account.id}>
                {account.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('cashTransfers.fields.amount')} htmlFor="cashTransferAmount">
          <MoneyInput id="cashTransferAmount" min={1} value={amount} onValueChange={setAmount} required />
        </FormItem>
      </FormSection>
    </FormDialogFrame>
  );
}
