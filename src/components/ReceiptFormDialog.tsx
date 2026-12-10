import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { addReceipt } from '../api/receiptService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchCashAccountsByEntity } from '../api/cashAccountService';
import { searchOpenReceivablesByParty, type ReceivableSummary } from '../api/receivableService';
import { searchUnidentifiedDepositsByEntity } from '../api/unidentifiedDepositService';
import { ReceiptError, type ReceiptChequeLinePayload, type ReceiptErrorCode, type ReceiptKind, type ReceiptPaymentMethod } from '../types/receipt';
import type { CashAccount } from '../types/cashAccount';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { UnidentifiedDepositFullInfo } from '../types/unidentifiedDeposit';
import { PartyPickerField } from './PartyPickerField';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';
import { useDateFormat } from '../hooks/useDateFormat';
import { todayIsoDate } from '../utils/dateTime';

const PAYMENT_METHODS: ReceiptPaymentMethod[] = [1, 2, 3, 4];
const RECEIPT_KINDS: ReceiptKind[] = [1, 2];

interface ChequeLineRow extends ReceiptChequeLinePayload {
  id: string;
}

function createEmptyChequeLine(): ChequeLineRow {
  return {
    id: crypto.randomUUID(),
    chequeNumber: '',
    sayadId: null,
    bankName: null,
    issueDate: null,
    dueDate: '',
    amount: 0,
    description: null,
  };
}

interface ReceiptFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ReceiptFormDialog({ isOpen, onClose, onSaved }: ReceiptFormDialogProps) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [partyId, setPartyId] = useState('');
  const [receiptKind, setReceiptKind] = useState<ReceiptKind>(1);
  const [cashAccountId, setCashAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ReceiptPaymentMethod>(3);
  const [unidentifiedDepositId, setUnidentifiedDepositId] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [autoAllocate, setAutoAllocate] = useState(true);
  const [allocationAmounts, setAllocationAmounts] = useState<Record<string, string>>({});
  const [chequeLines, setChequeLines] = useState<ChequeLineRow[]>([createEmptyChequeLine()]);

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  const [openReceivables, setOpenReceivables] = useState<ReceivableSummary[]>([]);
  const [unidentifiedDeposits, setUnidentifiedDeposits] = useState<UnidentifiedDepositFullInfo[]>([]);

  const isDepositIdentification = receiptKind === 2;
  const selectedDeposit = unidentifiedDeposits.find((deposit) => deposit.id === unidentifiedDepositId) ?? null;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ReceiptErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setPartyId('');
    setReceiptKind(1);
    setCashAccountId('');
    setPaymentMethod(3);
    setUnidentifiedDepositId('');
    setDocumentDate(todayIsoDate());
    setAmount('');
    setDescription('');
    setAutoAllocate(true);
    setAllocationAmounts({});
    setChequeLines([createEmptyChequeLine()]);
    setCashAccounts([]);
    setOpenReceivables([]);
    setUnidentifiedDeposits([]);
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

  useEffect(() => {
    setOpenReceivables([]);
    setAllocationAmounts({});
    if (accountingEntityId && partyId) {
      searchOpenReceivablesByParty(accountingEntityId, partyId).then(setOpenReceivables);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId, partyId]);

  useEffect(() => {
    setUnidentifiedDepositId('');
    setUnidentifiedDeposits([]);
    if (accountingEntityId && isDepositIdentification) {
      searchUnidentifiedDepositsByEntity(accountingEntityId, true).then(setUnidentifiedDeposits);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId, isDepositIdentification]);

  const handleReceiptKindChange = (newKind: ReceiptKind) => {
    setReceiptKind(newKind);
    setUnidentifiedDepositId('');
    setCashAccountId('');
    setPaymentMethod(3);
    setChequeLines([createEmptyChequeLine()]);
    setAmount('');
  };

  const handleAllocationAmountChange = (receivableId: string, value: string) => {
    setAllocationAmounts((current) => ({ ...current, [receivableId]: value }));
  };

  const allocationTotal = Object.values(allocationAmounts).reduce((sum, value) => sum + (Number(value) || 0), 0);

  const updateChequeLine = (id: string, patch: Partial<ChequeLineRow>) => {
    setChequeLines((lines) => lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const addChequeLine = () => setChequeLines((lines) => [...lines, createEmptyChequeLine()]);
  const removeChequeLine = (id: string) => setChequeLines((lines) => lines.filter((line) => line.id !== id));
  const chequeTotal = chequeLines.reduce((sum, line) => sum + (line.amount || 0), 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      accountingEntityId,
      documentDate,
      partyId,
      receiptKind,
      paymentMethod: isDepositIdentification ? null : paymentMethod,
      cashAccountId: isDepositIdentification || paymentMethod === 4 ? null : cashAccountId,
      unidentifiedDepositId: isDepositIdentification ? unidentifiedDepositId : null,
      amount: isDepositIdentification ? (selectedDeposit?.amount ?? 0) : Number(amount),
      description: description.trim() || null,
      autoAllocate,
      allocations: autoAllocate
        ? []
        : openReceivables
            .filter((receivable) => Number(allocationAmounts[receivable.id]) > 0)
            .map((receivable) => ({ receivableId: receivable.id, amount: Number(allocationAmounts[receivable.id]) })),
      overpaymentBuildingUnitId: null,
      overpaymentBuildingSpaceId: null,
      cheques:
        !isDepositIdentification && paymentMethod === 4
          ? chequeLines.map((line) => ({
              chequeNumber: line.chequeNumber,
              sayadId: line.sayadId,
              bankName: line.bankName,
              issueDate: line.issueDate,
              dueDate: line.dueDate,
              amount: line.amount,
              description: line.description,
            }))
          : [],
    };

    try {
      await addReceipt(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ReceiptError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={720}>
      <h4 className="mb-4">{t('receipts.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`receipts.errors.${error}`)}
            </Alert>
          )}

          <FormItem label={t('receipts.fields.accountingEntity')} htmlFor="receiptAccountingEntity">
            <select
              id="receiptAccountingEntity"
              className="input"
              value={accountingEntityId}
              onChange={(event) => setAccountingEntityId(event.target.value)}
              required
            >
              <option value="">—</option>
              {accountingEntities.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.title}
                </option>
              ))}
            </select>
          </FormItem>

          <FormItem label={t('receipts.fields.receiptKind')} htmlFor="receiptKind">
            <div className="flex items-center gap-4 h-full">
              {RECEIPT_KINDS.map((kind) => (
                <label key={kind} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="receiptKind" checked={receiptKind === kind} onChange={() => handleReceiptKindChange(kind)} />
                  {t(`receipts.receiptKinds.${kind}`)}
                </label>
              ))}
            </div>
          </FormItem>

          <PartyPickerField isOpen={isOpen} onResolved={setPartyId} />

          {isDepositIdentification && (
            <FormItem label={t('receipts.depositPicker.label')} htmlFor="receiptUnidentifiedDeposit">
              {unidentifiedDeposits.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('receipts.depositPicker.noneAvailable')}</p>
              ) : (
                <select
                  id="receiptUnidentifiedDeposit"
                  className="input"
                  value={unidentifiedDepositId}
                  onChange={(event) => setUnidentifiedDepositId(event.target.value)}
                  required
                >
                  <option value="">—</option>
                  {unidentifiedDeposits.map((deposit) => (
                    <option key={deposit.id} value={deposit.id}>
                      {deposit.documentNumber} — {deposit.cashAccountTitle} — {deposit.amount.toLocaleString()}
                    </option>
                  ))}
                </select>
              )}
            </FormItem>
          )}

          {!isDepositIdentification && (
          <>
          <div className="grid grid-cols-2 gap-3">
            {paymentMethod !== 4 && (
              <FormItem label={t('receipts.fields.cashAccount')} htmlFor="receiptCashAccount">
                <select
                  id="receiptCashAccount"
                  className="input"
                  value={cashAccountId}
                  onChange={(event) => setCashAccountId(event.target.value)}
                  disabled={!accountingEntityId}
                  required
                >
                  <option value="">—</option>
                  {cashAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.title}
                    </option>
                  ))}
                </select>
              </FormItem>
            )}
            <FormItem label={t('receipts.fields.paymentMethod')} htmlFor="receiptPaymentMethod">
              <select
                id="receiptPaymentMethod"
                className="input"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(Number(event.target.value) as ReceiptPaymentMethod)}
                required
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {t(`receipts.paymentMethods.${method}`)}
                  </option>
                ))}
              </select>
            </FormItem>
          </div>

          {paymentMethod === 4 && (
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3 mb-4">
              <h5 className="mb-2">{t('receipts.chequeLines.title')}</h5>
              <table className="w-full text-sm mb-2">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                    <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('cheques.fields.chequeNumber')}
                    </th>
                    <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('cheques.fields.sayadId')}
                    </th>
                    <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('cheques.fields.bankName')}
                    </th>
                    <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('cheques.fields.dueDate')}
                    </th>
                    <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('cheques.fields.amount')}
                    </th>
                    <th className="py-1 px-2 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {chequeLines.map((line) => (
                    <tr key={line.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-1 px-2">
                        <Input
                          value={line.chequeNumber}
                          onChange={(event) => updateChequeLine(line.id, { chequeNumber: event.target.value })}
                        />
                      </td>
                      <td className="py-1 px-2">
                        <Input
                          value={line.sayadId ?? ''}
                          onChange={(event) => updateChequeLine(line.id, { sayadId: event.target.value || null })}
                        />
                      </td>
                      <td className="py-1 px-2">
                        <Input
                          value={line.bankName ?? ''}
                          onChange={(event) => updateChequeLine(line.id, { bankName: event.target.value || null })}
                        />
                      </td>
                      <td className="py-1 px-2">
                        <DateInput
                          value={line.dueDate}
                          onChange={(next) => updateChequeLine(line.id, { dueDate: next })}
                        />
                      </td>
                      <td className="py-1 px-2">
                        <Input
                          type="number"
                          min={1}
                          value={line.amount || ''}
                          onChange={(event) => updateChequeLine(line.id, { amount: Number(event.target.value) })}
                        />
                      </td>
                      <td className="py-1 px-2">
                        {chequeLines.length > 1 && (
                          <Button
                            type="button"
                            variant="plain"
                            size="xs"
                            icon={<HiOutlineTrash />}
                            onClick={() => removeChequeLine(line.id)}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex items-center justify-between">
                <Button type="button" size="sm" onClick={addChequeLine}>
                  {t('receipts.chequeLines.addLine')}
                </Button>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t('receipts.chequeLines.total', { total: chequeTotal.toLocaleString() })}
                </p>
              </div>
            </div>
          )}
          </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('receipts.fields.amount')} htmlFor="receiptAmount">
              {isDepositIdentification ? (
                <Input id="receiptAmount" value={selectedDeposit ? selectedDeposit.amount.toLocaleString() : ''} disabled />
              ) : (
                <Input id="receiptAmount" type="number" min={1} value={amount} onChange={(event) => setAmount(event.target.value)} required />
              )}
            </FormItem>
            <FormItem label={t('receipts.fields.documentDate')} htmlFor="receiptDocumentDate">
              <DateInput
                id="receiptDocumentDate"
                value={documentDate}
                onChange={setDocumentDate}
                required
              />
            </FormItem>
          </div>

          <FormItem label={t('receipts.fields.description')} htmlFor="receiptDescription">
            <Input id="receiptDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          {partyId && (
            <div className="mb-4">
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none mb-3">
                <input
                  type="checkbox"
                  checked={autoAllocate}
                  onChange={(event) => setAutoAllocate(event.target.checked)}
                  className="accent-primary"
                />
                {t('receipts.allocation.autoAllocate')}
              </label>

              {!autoAllocate && (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                  {openReceivables.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('receipts.allocation.noOpenReceivables')}</p>
                  ) : (
                    <>
                      <table className="w-full text-sm mb-2">
                        <thead>
                          <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                            <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                              {t('receipts.allocation.receivableTitle')}
                            </th>
                            <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                              {t('receipts.allocation.dueDate')}
                            </th>
                            <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                              {t('receipts.allocation.openAmount')}
                            </th>
                            <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                              {t('receipts.allocation.allocateAmount')}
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
                        {t('receipts.allocation.allocatedTotal', { total: allocationTotal.toLocaleString() })}
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('receipts.saving') : t('receipts.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
