import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addUnidentifiedDeposit } from '../api/unidentifiedDepositService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchCashAccountsByEntity } from '../api/cashAccountService';
import { UnidentifiedDepositError, type UnidentifiedDepositErrorCode } from '../types/unidentifiedDeposit';
import type { CashAccount } from '../types/cashAccount';
import type { FinAccountingEntity } from '../types/finReferenceData';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';

interface UnidentifiedDepositFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function UnidentifiedDepositFormDialog({ isOpen, onClose, onSaved }: UnidentifiedDepositFormDialogProps) {
  const { t } = useTranslation();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [cashAccountId, setCashAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [description, setDescription] = useState('');

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<UnidentifiedDepositErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setCashAccountId('');
    setAmount('');
    setDocumentDate(todayIsoDate());
    setBankReference('');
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
    setCashAccountId('');
    setCashAccounts([]);
    if (accountingEntityId) {
      searchCashAccountsByEntity(accountingEntityId).then(setCashAccounts);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      accountingEntityId,
      documentDate,
      cashAccountId,
      amount: Number(amount),
      bankReference: bankReference.trim() || null,
      description: description.trim() || null,
    };

    try {
      await addUnidentifiedDeposit(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof UnidentifiedDepositError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={600}>
      <h4 className="mb-4">{t('unidentifiedDeposits.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`unidentifiedDeposits.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('unidentifiedDeposits.fields.accountingEntity')} htmlFor="unidentifiedDepositAccountingEntity">
              <SearchableSelect
                id="unidentifiedDepositAccountingEntity"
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
            <FormItem label={t('unidentifiedDeposits.fields.cashAccount')} htmlFor="unidentifiedDepositCashAccount">
              <SearchableSelect
                id="unidentifiedDepositCashAccount"
                value={cashAccountId}
                onChange={(value) => setCashAccountId(value)}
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('unidentifiedDeposits.fields.amount')} htmlFor="unidentifiedDepositAmount">
              <Input id="unidentifiedDepositAmount" type="number" min={1} value={amount} onChange={(event) => setAmount(event.target.value)} required />
            </FormItem>
            <FormItem label={t('unidentifiedDeposits.fields.documentDate')} htmlFor="unidentifiedDepositDocumentDate">
              <DateInput
                id="unidentifiedDepositDocumentDate"
                value={documentDate}
                onChange={setDocumentDate}
                required
              />
            </FormItem>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('unidentifiedDeposits.fields.bankReference')} htmlFor="unidentifiedDepositBankReference">
              <Input
                id="unidentifiedDepositBankReference"
                value={bankReference}
                onChange={(event) => setBankReference(event.target.value)}
              />
            </FormItem>
            <FormItem label={t('unidentifiedDeposits.fields.description')} htmlFor="unidentifiedDepositDescription">
              <Input id="unidentifiedDepositDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
            </FormItem>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('unidentifiedDeposits.saving') : t('unidentifiedDeposits.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
