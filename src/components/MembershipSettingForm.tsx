import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { deleteMembershipSetting, getMembershipSetting, saveMembershipSetting } from '../api/rsvSettingService';
import { RsvSettingError, type MembershipPlan, type MembershipPlanDurationUnit, type MembershipSetting } from '../types/rsvSetting';
import type { ServiceBillingType } from '../types/serviceBillingType';
import { Alert, Button, FormItem, Input } from './ui';
import { ConfirmDialog } from './ConfirmDialog';
import { FormSection } from './FormSection';
import { SearchableSelect } from './SearchableSelect';
import { MoneyInput } from './MoneyInput';

interface MembershipSettingFormProps {
  buildingSpaceId: string;
  billingTypes: ServiceBillingType[];
  readOnly: boolean;
}

interface PlanRow {
  rowId: string;
  id: string;
  title: string;
  durationValue: string;
  durationUnit: MembershipPlanDurationUnit;
  trafficCount: string;
  price: string;
  isActive: boolean;
}

const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';

function createEmptyPlan(): PlanRow {
  return { rowId: crypto.randomUUID(), id: EMPTY_GUID, title: '', durationValue: '', durationUnit: 2, trafficCount: '', price: '0', isActive: true };
}

function planToRow(plan: MembershipPlan): PlanRow {
  return {
    rowId: crypto.randomUUID(),
    id: plan.id,
    title: plan.title,
    durationValue: plan.durationValue === null ? '' : String(plan.durationValue),
    durationUnit: plan.durationUnit ?? 2,
    trafficCount: plan.trafficCount === null ? '' : String(plan.trafficCount),
    price: String(plan.price),
    isActive: plan.isActive,
  };
}

export function MembershipSettingForm({ buildingSpaceId, billingTypes, readOnly }: MembershipSettingFormProps) {
  const { t } = useTranslation();
  const [existing, setExisting] = useState<MembershipSetting | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [serviceBillingTypeId, setServiceBillingTypeId] = useState('');
  const [isApprovalRequired, setIsApprovalRequired] = useState(false);
  const [maxActiveMemberCount, setMaxActiveMemberCount] = useState('');
  const [plans, setPlans] = useState<PlanRow[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = async () => {
    setIsLoading(true);
    setLoadFailed(false);
    try {
      const setting = await getMembershipSetting(buildingSpaceId);
      setExisting(setting);
      if (setting) {
        setServiceBillingTypeId(setting.serviceBillingTypeId ?? '');
        setIsApprovalRequired(setting.isApprovalRequired);
        setMaxActiveMemberCount(setting.maxActiveMemberCount === null ? '' : String(setting.maxActiveMemberCount));
        setPlans(setting.membershipPlans.map(planToRow));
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

  const updatePlan = (rowId: string, patch: Partial<PlanRow>) => setPlans((rows) => rows.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readOnly || loadFailed || isSubmitting) return;
    setError(null);
    setSaved(false);
    setIsSubmitting(true);
    try {
      await saveMembershipSetting({
        buildingSpaceId,
        serviceBillingTypeId: serviceBillingTypeId || null,
        isApprovalRequired,
        maxActiveMemberCount: maxActiveMemberCount === '' ? null : Number(maxActiveMemberCount),
        membershipPlans: plans.map((row) => ({
          id: row.id,
          title: row.title,
          durationValue: row.durationValue === '' ? null : Number(row.durationValue),
          durationUnit: row.durationValue === '' ? null : row.durationUnit,
          trafficCount: row.trafficCount === '' ? null : Number(row.trafficCount),
          price: Number(row.price),
          isActive: row.isActive,
        })),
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
      await deleteMembershipSetting(existing.id);
      setIsConfirmingDelete(false);
      setExisting(null);
      setPlans([]);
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
        <FormSection title={t('rsvSettings.membership.sections.rules')} disabled={readOnly}>
          <FormItem label={t('rsvSettings.membership.maxActiveMemberCount')} htmlFor="msMaxMembers">
            <Input id="msMaxMembers" type="number" min={1} value={maxActiveMemberCount} onChange={(event) => setMaxActiveMemberCount(event.target.value)} placeholder={t('rsvSettings.unlimited')} />
          </FormItem>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-gray-600 dark:text-gray-300 select-none">
            <input type="checkbox" checked={isApprovalRequired} onChange={(event) => setIsApprovalRequired(event.target.checked)} className="accent-primary" />
            {t('rsvSettings.isApprovalRequired')}
          </label>
        </FormSection>

        <FormSection title={t('rsvSettings.membership.sections.billing')} disabled={readOnly}>
          <FormItem label={t('rsvSettings.serviceBillingType')} htmlFor="msBillingType">
            <SearchableSelect
              id="msBillingType"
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
        </FormSection>

        <FormSection title={t('rsvSettings.membership.plans')} disabled={readOnly}>
          <div className="min-w-0 @sm:col-span-2">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[42rem] text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700">
                    {['title', 'duration', 'durationUnit', 'trafficCount', 'price', 'isActive'].map((key) => (
                      <th key={key} className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                        {t(`rsvSettings.membership.planFields.${key}`)}
                      </th>
                    ))}
                    <th className="py-2 px-2 w-10" />
                  </tr>
                </thead>
                <tbody>
                  {plans.map((row) => (
                    <tr key={row.rowId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-1 px-2">
                        <Input value={row.title} onChange={(event) => updatePlan(row.rowId, { title: event.target.value })} required />
                      </td>
                      <td className="py-1 px-2">
                        <Input type="number" min={1} value={row.durationValue} onChange={(event) => updatePlan(row.rowId, { durationValue: event.target.value })} />
                      </td>
                      <td className="py-1 px-2">
                        <SearchableSelect value={row.durationUnit} onChange={(nextValue) => updatePlan(row.rowId, { durationUnit: Number(nextValue) as MembershipPlanDurationUnit })} allowEmpty={false}>
                          <option value={1}>{t('rsvSettings.membership.durationUnits.1')}</option>
                          <option value={2}>{t('rsvSettings.membership.durationUnits.2')}</option>
                        </SearchableSelect>
                      </td>
                      <td className="py-1 px-2">
                        <Input type="number" min={1} value={row.trafficCount} onChange={(event) => updatePlan(row.rowId, { trafficCount: event.target.value })} />
                      </td>
                      <td className="py-1 px-2">
                        <MoneyInput min={0} value={row.price} onValueChange={(next) => updatePlan(row.rowId, { price: next })} required />
                      </td>
                      <td className="py-1 px-2">
                        <input type="checkbox" checked={row.isActive} onChange={(event) => updatePlan(row.rowId, { isActive: event.target.checked })} className="accent-primary" />
                      </td>
                      <td className="py-1 px-2">
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => setPlans((rows) => rows.filter((r) => r.rowId !== row.rowId))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button type="button" size="sm" className="mt-2" onClick={() => setPlans((rows) => [...rows, createEmptyPlan()])}>
              {t('rsvSettings.membership.addPlan')}
            </Button>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{t('rsvSettings.membership.hint')}</p>
          </div>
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
