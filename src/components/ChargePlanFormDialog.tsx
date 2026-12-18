import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveChargePlan } from '../api/chargePlanService';
import { searchAccountingEntities, searchFunds } from '../api/finReferenceDataService';
import { listUserGroups } from '../api/userGroupService';
import { ChargePlanError, type ChargePlanFullInfo, type ChargePlanErrorCode } from '../types/chargePlan';
import type { LateFeeMode } from '../types/finSetup';
import type { FinAccountingEntity, FinFund } from '../types/finReferenceData';
import type { UserGroup } from '../types/userGroup';
import { FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { CheckTile, FormSection, FormSectionColumn, FormSectionColumns } from './FormSection';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';
import { MoneyInput } from './MoneyInput';

const LATE_FEE_MODE_OPTIONS: LateFeeMode[] = [0, 1, 2];

interface ChargePlanFormDialogProps {
  isOpen: boolean;
  chargePlan: ChargePlanFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ChargePlanFormDialog({ isOpen, chargePlan, onClose, onSaved }: ChargePlanFormDialogProps) {
  const { t } = useTranslation();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [dueDay, setDueDay] = useState('10');
  const [graceDays, setGraceDays] = useState('5');
  const [lateFeeMode, setLateFeeMode] = useState<LateFeeMode>(0);
  const [lateFeeRate, setLateFeeRate] = useState('0');
  const [lateFeeCapPercent, setLateFeeCapPercent] = useState('');
  const [lateFeeFundId, setLateFeeFundId] = useState('');
  const [rentIncomeFundId, setRentIncomeFundId] = useState('');
  const [roundingUnit, setRoundingUnit] = useState('1000');
  const [fundWarningBalance, setFundWarningBalance] = useState('');
  const [autoCreateResidentUser, setAutoCreateResidentUser] = useState(false);
  const [residentUserGroupId, setResidentUserGroupId] = useState('');
  const [description, setDescription] = useState('');

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [funds, setFunds] = useState<FinFund[]>([]);
  const [userGroups, setUserGroups] = useState<UserGroup[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ChargePlanErrorCode | null>(null);

  const isEdit = chargePlan !== null;

  const reset = () => {
    setAccountingEntityId(chargePlan?.accountingEntityId ?? '');
    setDueDay(chargePlan ? String(chargePlan.dueDay) : '10');
    setGraceDays(chargePlan ? String(chargePlan.graceDays) : '5');
    setLateFeeMode(chargePlan?.lateFeeMode ?? 0);
    setLateFeeRate(chargePlan ? String(chargePlan.lateFeeRate) : '0');
    setLateFeeCapPercent(chargePlan?.lateFeeCapPercent != null ? String(chargePlan.lateFeeCapPercent) : '');
    setLateFeeFundId(chargePlan?.lateFeeFundId ?? '');
    setRentIncomeFundId(chargePlan?.rentIncomeFundId ?? '');
    setRoundingUnit(chargePlan ? String(chargePlan.roundingUnit) : '1000');
    setFundWarningBalance(chargePlan?.fundWarningBalance != null ? String(chargePlan.fundWarningBalance) : '');
    setAutoCreateResidentUser(chargePlan?.autoCreateResidentUser ?? false);
    setResidentUserGroupId(chargePlan?.residentUserGroupId ?? '');
    setDescription(chargePlan?.description ?? '');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([searchAccountingEntities(), searchFunds(), listUserGroups()]).then(([entities, fundsResult, groups]) => {
        setAccountingEntities(entities);
        setFunds(fundsResult);
        setUserGroups(groups);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, chargePlan]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: chargePlan?.id ?? crypto.randomUUID(),
      accountingEntityId,
      dueDay: Number(dueDay),
      graceDays: Number(graceDays),
      lateFeeMode,
      lateFeeRate: lateFeeMode === 0 ? 0 : Number(lateFeeRate),
      lateFeeCapPercent: lateFeeCapPercent ? Number(lateFeeCapPercent) : null,
      lateFeeFundId,
      rentIncomeFundId,
      roundingUnit: Number(roundingUnit),
      fundWarningBalance: fundWarningBalance ? Number(fundWarningBalance) : null,
      autoCreateResidentUser,
      residentUserGroupId: autoCreateResidentUser ? residentUserGroupId || null : null,
      description: description || null,
    };

    try {
      await saveChargePlan(payload, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ChargePlanError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={1000}
      title={isEdit ? withObjectName(t('chargePlans.editTitle'), chargePlan?.accountingEntityTitle) : t('chargePlans.addTitle')}
      onSubmit={handleSubmit} error={error ? t(`chargePlans.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('chargePlans.saving') : t('chargePlans.save')} isSubmitting={isSubmitting}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('chargePlans.formSections.identity')}>
            <FormItem label={t('chargePlans.fields.accountingEntity')} htmlFor="chargePlanAccountingEntity" className="@sm:col-span-2">
              <SearchableSelect
                id="chargePlanAccountingEntity"
                value={accountingEntityId}
                onChange={(value) => setAccountingEntityId(value)}
                disabled={isEdit}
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
            <FormItem label={t('chargePlans.fields.description')} htmlFor="chargePlanDescription" className="@sm:col-span-2">
              <Input id="chargePlanDescription" textArea className="min-h-16" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
            </FormItem>
          </FormSection>

          <FormSection title={t('chargePlans.formSections.schedule')}>
            <FormItem label={t('chargePlans.fields.dueDay')} htmlFor="chargePlanDueDay">
              <Input id="chargePlanDueDay" type="number" min={1} max={29} value={dueDay} onChange={(event) => setDueDay(event.target.value)} required />
            </FormItem>
            <FormItem label={t('chargePlans.fields.graceDays')} htmlFor="chargePlanGraceDays">
              <Input id="chargePlanGraceDays" type="number" min={0} value={graceDays} onChange={(event) => setGraceDays(event.target.value)} required />
            </FormItem>
            <FormItem label={t('chargePlans.fields.roundingUnit')} htmlFor="chargePlanRoundingUnit">
              <MoneyInput
                id="chargePlanRoundingUnit"
                min={1}
                value={roundingUnit}
                onValueChange={setRoundingUnit}
                required
              />
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('chargePlans.formSections.lateFee')}>
            <FormItem label={t('chargePlans.fields.lateFeeMode')} htmlFor="chargePlanLateFeeMode">
              <SearchableSelect
                id="chargePlanLateFeeMode"
                value={lateFeeMode}
                onChange={(nextValue) => setLateFeeMode(Number(nextValue) as LateFeeMode)} allowEmpty={false}>
                {LATE_FEE_MODE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`chargePlans.lateFeeModes.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            {lateFeeMode !== 0 && (
              <>
                <FormItem label={t('chargePlans.fields.lateFeeRate')} htmlFor="chargePlanLateFeeRate">
                  {lateFeeMode === 2 ? (
                    <MoneyInput
                      id="chargePlanLateFeeRate"
                      min={0}
                      maxFractionDigits={4}
                      value={lateFeeRate}
                      onValueChange={setLateFeeRate}
                      required
                    />
                  ) : (
                    <Input
                      id="chargePlanLateFeeRate"
                      type="number"
                      min={0}
                      step="any"
                      value={lateFeeRate}
                      onChange={(event) => setLateFeeRate(event.target.value)}
                      required
                    />
                  )}
                </FormItem>
                <FormItem label={t('chargePlans.fields.lateFeeCapPercent')} htmlFor="chargePlanLateFeeCapPercent">
                  <Input
                    id="chargePlanLateFeeCapPercent"
                    type="number"
                    min={0}
                    value={lateFeeCapPercent}
                    onChange={(event) => setLateFeeCapPercent(event.target.value)}
                  />
                </FormItem>
              </>
            )}
            <FormItem label={t('chargePlans.fields.lateFeeFund')} htmlFor="chargePlanLateFeeFund">
              <SearchableSelect
                id="chargePlanLateFeeFund"
                value={lateFeeFundId}
                onChange={(value) => setLateFeeFundId(value)}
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
          </FormSection>

          <FormSection title={t('chargePlans.formSections.funds')}>
            <FormItem label={t('chargePlans.fields.rentIncomeFund')} htmlFor="chargePlanRentIncomeFund">
              <SearchableSelect
                id="chargePlanRentIncomeFund"
                value={rentIncomeFundId}
                onChange={(value) => setRentIncomeFundId(value)}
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
            <FormItem label={t('chargePlans.fields.fundWarningBalance')} htmlFor="chargePlanFundWarningBalance">
              <MoneyInput
                id="chargePlanFundWarningBalance"
                min={0}
                value={fundWarningBalance}
                onValueChange={setFundWarningBalance}
              />
            </FormItem>
          </FormSection>

          <FormSection title={t('chargePlans.formSections.residents')}>
            <CheckTile checked={autoCreateResidentUser} onChange={setAutoCreateResidentUser} className="@sm:col-span-2">
              {t('chargePlans.fields.autoCreateResidentUser')}
            </CheckTile>
            {autoCreateResidentUser && (
              <FormItem label={t('chargePlans.fields.residentUserGroup')} htmlFor="chargePlanResidentUserGroup" className="@sm:col-span-2">
                <SearchableSelect
                  id="chargePlanResidentUserGroup"
                  value={residentUserGroupId}
                  onChange={(value) => setResidentUserGroupId(value)}
                  required
                >
                  <option value="">—</option>
                  {userGroups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
            )}
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>
    </FormDialogFrame>
  );
}
