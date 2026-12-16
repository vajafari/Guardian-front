import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteReservationSetting, getReservationSetting, saveReservationSetting } from '../api/rsvSettingService';
import { RsvSettingError, type ReservationSetting, type ReservationSlotType } from '../types/rsvSetting';
import type { ServiceBillingType } from '../types/serviceBillingType';
import { Alert, Button, FormItem, Input } from './ui';
import { ConfirmDialog } from './ConfirmDialog';
import { FormSection } from './FormSection';
import { SearchableSelect } from './SearchableSelect';

interface ReservationSettingFormProps {
  buildingSpaceId: string;
  billingTypes: ServiceBillingType[];
  readOnly: boolean;
}

function toText(value: number | null): string {
  return value === null ? '' : String(value);
}

function toNumberOrNull(value: string): number | null {
  return value === '' ? null : Number(value);
}

export function ReservationSettingForm({ buildingSpaceId, billingTypes, readOnly }: ReservationSettingFormProps) {
  const { t } = useTranslation();
  const [existing, setExisting] = useState<ReservationSetting | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [slotType, setSlotType] = useState<ReservationSlotType>(1);
  const [slotLengthInMinutes, setSlotLengthInMinutes] = useState('60');
  const [minSlotCount, setMinSlotCount] = useState('1');
  const [maxSlotCount, setMaxSlotCount] = useState('1');
  const [slotPrice, setSlotPrice] = useState('0');
  const [serviceBillingTypeId, setServiceBillingTypeId] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [cancelDeadlineInHours, setCancelDeadlineInHours] = useState('0');
  const [earlyEntryInMinutes, setEarlyEntryInMinutes] = useState('0');
  const [maxDaysAhead, setMaxDaysAhead] = useState('');
  const [maxReservationsPerUnitPerMonth, setMaxReservationsPerUnitPerMonth] = useState('');
  const [isApprovalRequired, setIsApprovalRequired] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = async () => {
    setIsLoading(true);
    setLoadFailed(false);
    try {
      const setting = await getReservationSetting(buildingSpaceId);
      setExisting(setting);
      if (setting) {
        setSlotType(setting.slotType);
        setSlotLengthInMinutes(toText(setting.slotLengthInMinutes));
        setMinSlotCount(String(setting.minSlotCount));
        setMaxSlotCount(String(setting.maxSlotCount));
        setSlotPrice(String(setting.slotPrice));
        setServiceBillingTypeId(setting.serviceBillingTypeId ?? '');
        setDepositAmount(toText(setting.depositAmount));
        setCancelDeadlineInHours(String(setting.cancelDeadlineInHours));
        setEarlyEntryInMinutes(String(setting.earlyEntryInMinutes));
        setMaxDaysAhead(toText(setting.maxDaysAhead));
        setMaxReservationsPerUnitPerMonth(toText(setting.maxReservationsPerUnitPerMonth));
        setIsApprovalRequired(setting.isApprovalRequired);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingSpaceId]);

  const errorText = (err: unknown) => t(`rsvSettings.errors.${err instanceof RsvSettingError ? err.code : 'unknown'}`);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readOnly || loadFailed || isSubmitting) return;
    setError(null);
    setSaved(false);
    setIsSubmitting(true);
    try {
      await saveReservationSetting({
        buildingSpaceId,
        slotType,
        slotLengthInMinutes: slotType === 1 ? toNumberOrNull(slotLengthInMinutes) : null,
        minSlotCount: Number(minSlotCount),
        maxSlotCount: Number(maxSlotCount),
        slotPrice: Number(slotPrice),
        serviceBillingTypeId: serviceBillingTypeId || null,
        depositAmount: toNumberOrNull(depositAmount),
        cancelDeadlineInHours: Number(cancelDeadlineInHours),
        earlyEntryInMinutes: Number(earlyEntryInMinutes),
        maxDaysAhead: toNumberOrNull(maxDaysAhead),
        maxReservationsPerUnitPerMonth: toNumberOrNull(maxReservationsPerUnitPerMonth),
        isApprovalRequired,
      });
      setSaved(true);
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (readOnly || !existing) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteReservationSetting(existing.id);
      setIsConfirmingDelete(false);
      setExisting(null);
    } catch (err) {
      setError(errorText(err));
      setIsConfirmingDelete(false);
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) return <p className="text-gray-500 dark:text-gray-400 py-4">{t('rsvSettings.loading')}</p>;
  if (loadFailed) return <Alert type="danger">{t('rsvSettings.loadError')}</Alert>;

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={readOnly} className="min-w-0 space-y-4">
        {error && (
          <Alert type="danger">
            {error}
          </Alert>
        )}
        {saved && (
          <Alert type="success">
            {t('rsvSettings.saved')}
          </Alert>
        )}
        <FormSection title={t('rsvSettings.reservation.sections.slots')} disabled={readOnly}>
          <FormItem label={t('rsvSettings.reservation.slotType')} htmlFor="rsvSlotType">
            <SearchableSelect id="rsvSlotType" value={slotType} onChange={(nextValue) => setSlotType(Number(nextValue) as ReservationSlotType)} allowEmpty={false}>
              <option value={1}>{t('rsvSettings.reservation.slotTypes.1')}</option>
              <option value={2}>{t('rsvSettings.reservation.slotTypes.2')}</option>
            </SearchableSelect>
          </FormItem>
          {slotType === 1 && (
            <FormItem label={t('rsvSettings.reservation.slotLengthInMinutes')} htmlFor="rsvSlotLength">
              <Input id="rsvSlotLength" type="number" min={1} max={1440} value={slotLengthInMinutes} onChange={(event) => setSlotLengthInMinutes(event.target.value)} required />
            </FormItem>
          )}
          <FormItem label={t('rsvSettings.reservation.minSlotCount')} htmlFor="rsvMinSlots">
            <Input id="rsvMinSlots" type="number" min={1} value={minSlotCount} onChange={(event) => setMinSlotCount(event.target.value)} required />
          </FormItem>
          <FormItem label={t('rsvSettings.reservation.maxSlotCount')} htmlFor="rsvMaxSlots">
            <Input id="rsvMaxSlots" type="number" min={1} value={maxSlotCount} onChange={(event) => setMaxSlotCount(event.target.value)} required />
          </FormItem>
        </FormSection>

        <FormSection title={t('rsvSettings.reservation.sections.rules')} disabled={readOnly}>
          <FormItem label={t('rsvSettings.reservation.cancelDeadlineInHours')} htmlFor="rsvCancelDeadline">
            <Input id="rsvCancelDeadline" type="number" min={0} value={cancelDeadlineInHours} onChange={(event) => setCancelDeadlineInHours(event.target.value)} required />
          </FormItem>
          <FormItem label={t('rsvSettings.reservation.earlyEntryInMinutes')} htmlFor="rsvEarlyEntry">
            <Input id="rsvEarlyEntry" type="number" min={0} max={1440} value={earlyEntryInMinutes} onChange={(event) => setEarlyEntryInMinutes(event.target.value)} required />
          </FormItem>
          <FormItem label={t('rsvSettings.reservation.maxDaysAhead')} htmlFor="rsvMaxDaysAhead">
            <Input id="rsvMaxDaysAhead" type="number" min={1} value={maxDaysAhead} onChange={(event) => setMaxDaysAhead(event.target.value)} placeholder={t('rsvSettings.unlimited')} />
          </FormItem>
          <FormItem label={t('rsvSettings.reservation.maxReservationsPerUnitPerMonth')} htmlFor="rsvMonthlyCap">
            <Input id="rsvMonthlyCap" type="number" min={1} value={maxReservationsPerUnitPerMonth} onChange={(event) => setMaxReservationsPerUnitPerMonth(event.target.value)} placeholder={t('rsvSettings.unlimited')} />
          </FormItem>
          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none @sm:col-span-2">
            <input type="checkbox" checked={isApprovalRequired} onChange={(event) => setIsApprovalRequired(event.target.checked)} className="accent-primary" />
            {t('rsvSettings.isApprovalRequired')}
          </label>
        </FormSection>

        <FormSection title={t('rsvSettings.reservation.sections.billing')} disabled={readOnly}>
          <FormItem label={t('rsvSettings.reservation.slotPrice')} htmlFor="rsvSlotPrice">
            <Input id="rsvSlotPrice" type="number" min={0} value={slotPrice} onChange={(event) => setSlotPrice(event.target.value)} required />
          </FormItem>
          <FormItem label={t('rsvSettings.reservation.depositAmount')} htmlFor="rsvDeposit">
            <Input id="rsvDeposit" type="number" min={1} value={depositAmount} onChange={(event) => setDepositAmount(event.target.value)} placeholder={t('rsvSettings.none')} />
          </FormItem>
          <FormItem label={t('rsvSettings.serviceBillingType')} htmlFor="rsvBillingType">
            <SearchableSelect
              id="rsvBillingType"
              value={serviceBillingTypeId}
              onChange={(value) => setServiceBillingTypeId(value)}
            >
              <option value="">—</option>
              {billingTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('rsvSettings.reservation.hint')}</p>
        </FormSection>

        <div className="flex gap-2">
          <Button variant="solid" type="submit" loading={isSubmitting}>
            {t('rsvSettings.save')}
          </Button>
          {existing && (
            <Button type="button" onClick={() => setIsConfirmingDelete(true)}>
              {t('rsvSettings.delete')}
            </Button>
          )}
        </div>

        <ConfirmDialog
          isOpen={isConfirmingDelete}
          message={t('rsvSettings.deleteConfirm')}
          isConfirming={isDeleting}
          onConfirm={handleDelete}
          onClose={() => setIsConfirmingDelete(false)}
        />
      </fieldset>
    </form>
  );
}
