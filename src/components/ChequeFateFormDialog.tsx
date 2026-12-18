import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addChequeFate } from '../api/chequeFateService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchCashAccountsByEntity } from '../api/cashAccountService';
import { searchChequesByEntity } from '../api/chequeService';
import { ChequeFateError, type ChequeFateErrorCode, type ChequeFateKind } from '../types/chequeFate';
import type { ChequeDirection, ChequeFullInfo, ChequeStatus } from '../types/cheque';
import type { CashAccount } from '../types/cashAccount';
import type { FinAccountingEntity } from '../types/finReferenceData';
import { FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection, FormSectionColumn, FormSectionColumns } from './FormSection';
import { DateInput } from './DateInput';
import { useDateFormat } from '../hooks/useDateFormat';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';
import { formatMoney } from '../utils/money';
import { MoneyInput } from './MoneyInput';

const CHEQUE_DIRECTIONS: ChequeDirection[] = [1, 2];
const ALL_FATE_KINDS: ChequeFateKind[] = [1, 2, 3, 4];

function allowedFateKinds(direction: ChequeDirection): ChequeFateKind[] {
  return direction === 1 ? ALL_FATE_KINDS : ([2, 3, 4] as ChequeFateKind[]);
}

/** Which ChequeStatus values a cheque must currently be in to be eligible for this direction+fateKind combo. */
function allowedStatuses(direction: ChequeDirection, fateKind: ChequeFateKind): ChequeStatus[] {
  if (direction === 2) return [1]; // Issued: only ever Pending in this pass (no PartyPayment yet)
  switch (fateKind) {
    case 1: // Deposited
      return [1];
    case 3: // Bounced
      return [1, 2, 6];
    default: // Cleared, Returned
      return [1, 2];
  }
}

interface ChequeFateFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ChequeFateFormDialog({ isOpen, onClose, onSaved }: ChequeFateFormDialogProps) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [chequeDirection, setChequeDirection] = useState<ChequeDirection>(1);
  const [fateKind, setFateKind] = useState<ChequeFateKind>(1);
  const [cashAccountId, setCashAccountId] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [description, setDescription] = useState('');
  const [selectedChequeIds, setSelectedChequeIds] = useState<string[]>([]);
  const [clearedAmounts, setClearedAmounts] = useState<Record<string, string>>({});

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  const [eligibleCheques, setEligibleCheques] = useState<ChequeFullInfo[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ChequeFateErrorCode | null>(null);

  const needsBankAccount = fateKind === 1 || fateKind === 2;

  const reset = () => {
    setAccountingEntityId('');
    setChequeDirection(1);
    setFateKind(1);
    setCashAccountId('');
    setDocumentDate(todayIsoDate());
    setDescription('');
    setSelectedChequeIds([]);
    setClearedAmounts({});
    setCashAccounts([]);
    setEligibleCheques([]);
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
    setCashAccounts([]);
    if (accountingEntityId) {
      searchCashAccountsByEntity(accountingEntityId).then((accounts) => setCashAccounts(accounts.filter((a) => a.cashAccountType === 1)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId]);

  useEffect(() => {
    setSelectedChequeIds([]);
    setClearedAmounts({});
    setEligibleCheques([]);
    if (accountingEntityId) {
      searchChequesByEntity(accountingEntityId, { direction: chequeDirection, statuses: allowedStatuses(chequeDirection, fateKind) }).then(
        setEligibleCheques,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId, chequeDirection, fateKind]);

  const handleDirectionChange = (newDirection: ChequeDirection) => {
    setChequeDirection(newDirection);
    if (!allowedFateKinds(newDirection).includes(fateKind)) {
      setFateKind(2);
    }
  };

  const toggleCheque = (chequeId: string) => {
    setSelectedChequeIds((current) =>
      current.includes(chequeId) ? current.filter((id) => id !== chequeId) : [...current, chequeId],
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      accountingEntityId,
      documentDate,
      chequeDirection,
      fateKind,
      description: description.trim() || null,
      items: selectedChequeIds.map((chequeId) => ({
        chequeId,
        cashAccountId: needsBankAccount ? cashAccountId || null : null,
        clearedAmount: clearedAmounts[chequeId] ? Number(clearedAmounts[chequeId]) : null,
      })),
    };

    try {
      await addChequeFate(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ChequeFateError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={900} title={t('chequeFates.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`chequeFates.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('chequeFates.saving') : t('chequeFates.save')} isSubmitting={isSubmitting}
      submitDisabled={selectedChequeIds.length === 0}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('chequeFates.formSections.document')}>
            <FormItem label={t('chequeFates.fields.accountingEntity')} htmlFor="chequeFateAccountingEntity">
              <SearchableSelect
                id="chequeFateAccountingEntity"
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
            <FormItem label={t('chequeFates.fields.documentDate')} htmlFor="chequeFateDocumentDate">
              <DateInput
                id="chequeFateDocumentDate"
                value={documentDate}
                onChange={setDocumentDate}
                required
              />
            </FormItem>
            <FormItem label={t('chequeFates.fields.description')} htmlFor="chequeFateDescription" className="@sm:col-span-2">
              <Input id="chequeFateDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('chequeFates.formSections.fate')}>
            <FormItem label={t('chequeFates.fields.chequeDirection')} htmlFor="chequeFateDirection">
              <div className="flex items-center gap-4 h-full">
                {CHEQUE_DIRECTIONS.map((direction) => (
                  <label key={direction} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="chequeFateDirection"
                      checked={chequeDirection === direction}
                      onChange={() => handleDirectionChange(direction)}
                    />
                    {t(`cheques.directions.${direction}`)}
                  </label>
                ))}
              </div>
            </FormItem>
            <FormItem label={t('chequeFates.fields.fateKind')} htmlFor="chequeFateKind">
              <SearchableSelect
                id="chequeFateKind"
                value={fateKind}
                onChange={(nextValue) => setFateKind(Number(nextValue) as ChequeFateKind)}
                required
              >
                {allowedFateKinds(chequeDirection).map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`chequeFates.fateKinds.${kind}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            {needsBankAccount && (
              <FormItem label={t('chequeFates.fields.cashAccount')} htmlFor="chequeFateCashAccount" className="@sm:col-span-2">
                <SearchableSelect
                  id="chequeFateCashAccount"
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
            )}
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>

      <FormSection title={t('chequeFates.selectCheques')}>
        <div className="min-w-0 overflow-x-auto @sm:col-span-2">
          {eligibleCheques.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('chequeFates.noEligibleCheques')}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-1 px-2 w-8"></th>
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('cheques.fields.chequeNumber')}
                  </th>
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('cheques.fields.party')}
                  </th>
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('cheques.fields.dueDate')}
                  </th>
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('cheques.fields.amount')}
                  </th>
                  {fateKind === 2 && (
                    <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('chequeFates.partialClearAmount')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {eligibleCheques.map((cheque) => (
                  <tr key={cheque.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                    <td className="py-1 px-2">
                      <input
                        type="checkbox"
                        checked={selectedChequeIds.includes(cheque.id)}
                        onChange={() => toggleCheque(cheque.id)}
                      />
                    </td>
                    <td className="py-1 px-2">{cheque.chequeNumber}</td>
                    <td className="py-1 px-2">{cheque.partyDisplayName}</td>
                    <td className="py-1 px-2">{formatDate(cheque.dueDate)}</td>
                    <td className="py-1 px-2">{formatMoney(cheque.amount)}</td>
                    {fateKind === 2 && (
                      <td className="py-1 px-2">
                        <MoneyInput
                          min={0}
                          max={cheque.amount}
                          disabled={!selectedChequeIds.includes(cheque.id)}
                          value={clearedAmounts[cheque.id] ?? ''}
                          onValueChange={(next) =>
                            setClearedAmounts((current) => ({ ...current, [cheque.id]: next }))
                          }
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </FormSection>
    </FormDialogFrame>
  );
}
