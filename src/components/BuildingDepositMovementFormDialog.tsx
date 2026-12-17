import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addBuildingDepositMovement } from '../api/buildingDepositMovementService';
import { searchCashAccountsByEntity } from '../api/cashAccountService';
import { searchFunds } from '../api/finReferenceDataService';
import { searchOpenReceivablesByParty, type ReceivableSummary } from '../api/receivableService';
import { BuildingDepositMovementError, type BuildingDepositMovementErrorCode, type BuildingDepositMovementKind } from '../types/buildingDepositMovement';
import type { BuildingDepositFullInfo } from '../types/buildingDeposit';
import type { CashAccount } from '../types/cashAccount';
import type { FinFund } from '../types/finReferenceData';
import { FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection } from './FormSection';
import { DateInput } from './DateInput';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';

const MOVEMENT_KINDS: BuildingDepositMovementKind[] = [1, 2, 3, 4];

interface BuildingDepositMovementFormDialogProps {
  isOpen: boolean;
  buildingDeposit: BuildingDepositFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function BuildingDepositMovementFormDialog({ isOpen, buildingDeposit, onClose, onSaved }: BuildingDepositMovementFormDialogProps) {
  const { t } = useTranslation();
  const [movementKind, setMovementKind] = useState<BuildingDepositMovementKind>(1);
  const [amount, setAmount] = useState('');
  const [cashAccountId, setCashAccountId] = useState('');
  const [fundId, setFundId] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [description, setDescription] = useState('');
  const [settlementAmounts, setSettlementAmounts] = useState<Record<string, string>>({});

  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  const [funds, setFunds] = useState<FinFund[]>([]);
  const [openReceivables, setOpenReceivables] = useState<ReceivableSummary[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<BuildingDepositMovementErrorCode | null>(null);

  const isSettled = movementKind === 4;
  const settlementTotal = Object.values(settlementAmounts).reduce((sum, value) => sum + (Number(value) || 0), 0);

  const reset = () => {
    setMovementKind(1);
    setAmount('');
    setCashAccountId('');
    setFundId('');
    setDocumentDate(todayIsoDate());
    setDescription('');
    setSettlementAmounts({});
    setError(null);
  };

  useEffect(() => {
    if (isOpen && buildingDeposit) {
      reset();
      searchCashAccountsByEntity(buildingDeposit.accountingEntityId).then(setCashAccounts);
      searchFunds().then(setFunds);
      searchOpenReceivablesByParty(buildingDeposit.accountingEntityId, buildingDeposit.partyId).then(setOpenReceivables);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, buildingDeposit]);

  useEffect(() => {
    setCashAccountId('');
    setFundId('');
    setSettlementAmounts({});
    if (movementKind !== 1) {
      setAmount('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movementKind]);

  const handleSettlementAmountChange = (receivableId: string, value: string) => {
    setSettlementAmounts((current) => ({ ...current, [receivableId]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!buildingDeposit) return;
    setError(null);
    setIsSubmitting(true);

    const settlements = openReceivables
      .filter((receivable) => Number(settlementAmounts[receivable.id]) > 0)
      .map((receivable) => ({ receivableId: receivable.id, amount: Number(settlementAmounts[receivable.id]) }));

    const payload = {
      buildingDepositId: buildingDeposit.id,
      documentDate,
      movementKind,
      amount: isSettled ? settlementTotal : Number(amount),
      cashAccountId: movementKind === 1 || movementKind === 2 ? cashAccountId || null : null,
      fundId: movementKind === 3 ? fundId || null : null,
      description: description.trim() || null,
      settlements: isSettled ? settlements : [],
    };

    try {
      await addBuildingDepositMovement(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof BuildingDepositMovementError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={720} title={t('buildingDeposits.movements.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`buildingDeposits.movements.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('buildingDeposits.movements.saving') : t('buildingDeposits.movements.save')} isSubmitting={isSubmitting}>
      <FormSection title={t('buildingDeposits.movements.formSections.movement')}>
        <FormItem label={t('buildingDeposits.movements.fields.movementKind')} htmlFor="buildingDepositMovementKind">
          <SearchableSelect
            id="buildingDepositMovementKind"
            value={movementKind}
            onChange={(nextValue) => setMovementKind(Number(nextValue) as BuildingDepositMovementKind)}
            required
          >
            {MOVEMENT_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`buildingDeposits.movements.movementKinds.${kind}`)}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('buildingDeposits.movements.fields.documentDate')} htmlFor="buildingDepositMovementDocumentDate">
          <DateInput
            id="buildingDepositMovementDocumentDate"
            value={documentDate}
            onChange={setDocumentDate}
            required
          />
        </FormItem>
        <FormItem label={t('buildingDeposits.movements.fields.description')} htmlFor="buildingDepositMovementDescription" className="@sm:col-span-2">
          <Input id="buildingDepositMovementDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
        </FormItem>
      </FormSection>

      {isSettled && (
        <FormSection title={t('buildingDeposits.movements.settlements.title')}>
          <div className="min-w-0 overflow-x-auto @sm:col-span-2">
            {openReceivables.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('buildingDeposits.movements.settlements.noOpenReceivables')}</p>
            ) : (
              <>
                <table className="w-full text-sm mb-2">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                      <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t('buildingDeposits.movements.settlements.receivableTitle')}
                      </th>
                      <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t('buildingDeposits.movements.settlements.openAmount')}
                      </th>
                      <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t('buildingDeposits.movements.settlements.allocateAmount')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {openReceivables.map((receivable) => (
                      <tr key={receivable.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                        <td className="py-1 px-2">{receivable.title}</td>
                        <td className="py-1 px-2">{receivable.openAmount.toLocaleString()}</td>
                        <td className="py-1 px-2">
                          <Input
                            type="number"
                            min={0}
                            max={receivable.openAmount}
                            value={settlementAmounts[receivable.id] ?? ''}
                            onChange={(event) => handleSettlementAmountChange(receivable.id, event.target.value)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t('buildingDeposits.movements.settlements.allocatedTotal', { total: settlementTotal.toLocaleString() })}
                </p>
              </>
            )}
          </div>
        </FormSection>
      )}

      <FormSection title={t('buildingDeposits.movements.formSections.payment')}>
        {(movementKind === 1 || movementKind === 2) && (
          <FormItem label={t('buildingDeposits.movements.fields.cashAccount')} htmlFor="buildingDepositMovementCashAccount">
            <SearchableSelect
              id="buildingDepositMovementCashAccount"
              value={cashAccountId}
              onChange={(value) => setCashAccountId(value)}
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

        {movementKind === 3 && (
          <FormItem label={t('buildingDeposits.movements.fields.fund')} htmlFor="buildingDepositMovementFund">
            <SearchableSelect
              id="buildingDepositMovementFund"
              value={fundId}
              onChange={(value) => setFundId(value)}
              required
            >
              <option value="">—</option>
              {funds.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
        )}

        <FormItem label={t('buildingDeposits.movements.fields.amount')} htmlFor="buildingDepositMovementAmount">
          <Input
            id="buildingDepositMovementAmount"
            type="number"
            min={1}
            max={movementKind !== 1 ? buildingDeposit?.heldAmount : undefined}
            value={isSettled ? settlementTotal : amount}
            onChange={(event) => setAmount(event.target.value)}
            disabled={isSettled}
            required
          />
        </FormItem>
      </FormSection>
    </FormDialogFrame>
  );
}
