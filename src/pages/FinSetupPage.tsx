import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { applyMenuBundle, quickSetup, residentUsers } from '../api/finSetupService';
import { searchBuildings } from '../api/buildingService';
import { listUserGroups } from '../api/userGroupService';
import {
  FinSetupError,
  type FinBulkUserCreateResult,
  type FinMenuBundle,
  type FinQuickSetupResult,
  type FinSetupErrorCode,
  type LateFeeMode,
} from '../types/finSetup';
import type { Building } from '../types/building';
import type { UserGroup } from '../types/userGroup';
import { Alert, Button, Card, FormContainer, FormItem, Input } from '../components/ui';
import { MultiSelectDropdown } from '../components/MultiSelectDropdown';
import { FormSection } from '../components/FormSection';
import { DateInput } from '../components/DateInput';
import { SearchableSelect } from '../components/SearchableSelect';
import { MoneyInput } from '../components/MoneyInput';

const LATE_FEE_MODE_OPTIONS: LateFeeMode[] = [0, 1, 2];
const MENU_BUNDLE_OPTIONS: FinMenuBundle[] = [1, 2, 3, 4];

export function FinSetupPage() {
  const { t } = useTranslation();

  const [title, setTitle] = useState('');
  const [buildingIds, setBuildingIds] = useState<string[]>([]);
  const [fiscalYearTitle, setFiscalYearTitle] = useState('');
  const [fiscalYearStartDate, setFiscalYearStartDate] = useState('');
  const [fiscalYearEndDate, setFiscalYearEndDate] = useState('');
  const [bankAccountTitle, setBankAccountTitle] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [sheba, setSheba] = useState('');
  const [dueDay, setDueDay] = useState('10');
  const [graceDays, setGraceDays] = useState('5');
  const [lateFeeMode, setLateFeeMode] = useState<LateFeeMode>(0);
  const [lateFeeRate, setLateFeeRate] = useState('');
  const [monthlyChargeAmount, setMonthlyChargeAmount] = useState('');
  const [monthlyReserveAmount, setMonthlyReserveAmount] = useState('0');

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<FinSetupErrorCode | null>(null);
  const [result, setResult] = useState<FinQuickSetupResult | null>(null);

  useEffect(() => {
    searchBuildings().then(setBuildings);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      title,
      buildingIds,
      fiscalYearTitle,
      fiscalYearStartDate,
      fiscalYearEndDate,
      bankAccountTitle,
      bankName: bankName || null,
      accountNumber: accountNumber || null,
      sheba: sheba || null,
      dueDay: Number(dueDay),
      graceDays: Number(graceDays),
      lateFeeMode,
      lateFeeRate: lateFeeMode === 0 ? 0 : Number(lateFeeRate),
      monthlyChargeAmount: Number(monthlyChargeAmount),
      monthlyReserveAmount: Number(monthlyReserveAmount) || 0,
    };

    try {
      const created = await quickSetup(payload);
      setResult(created);
    } catch (err) {
      setError(err instanceof FinSetupError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  const quickSetupCard = result ? (
      <Card>
        <h1 className="mb-4">{t('finSetup.title')}</h1>
        <Alert type="success" className="mb-4">
          {t('finSetup.success.title')}
        </Alert>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finSetup.success.accountingEntityId')}</div>
            <div className="font-mono">{result.accountingEntityId}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finSetup.success.fiscalYearId')}</div>
            <div className="font-mono">{result.fiscalYearId}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finSetup.success.cashAccountId')}</div>
            <div className="font-mono">{result.cashAccountId}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finSetup.success.chargePlanId')}</div>
            <div className="font-mono">{result.chargePlanId}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finSetup.success.chargeComponentCount')}</div>
            <div>{result.chargeComponentIds.length}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finSetup.success.serviceBillingTypeCount')}</div>
            <div>{result.serviceBillingTypeIds.length}</div>
          </div>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-4">{t('finSetup.success.whatsNext')}</p>
      </Card>
    ) : (
    <Card>
      <h1 className="mb-4">{t('finSetup.title')}</h1>

      <form onSubmit={handleSubmit}>
        <FormContainer className="space-y-4">
          {error && (
            <Alert type="danger">
              {t(`finSetup.errors.${error}`)}
            </Alert>
          )}

          <FormSection title={t('finSetup.sections.accountingEntity')}>
            <FormItem label={t('finSetup.fields.title')} htmlFor="finSetupTitle">
              <Input id="finSetupTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('finSetup.fields.buildings')} htmlFor="finSetupBuildings">
              <MultiSelectDropdown
                id="finSetupBuildings"
                options={buildings.map((building) => ({ value: building.id, label: building.title }))}
                selectedValues={buildingIds}
                onChange={setBuildingIds}
              />
            </FormItem>
          </FormSection>

          <FormSection title={t('finSetup.sections.fiscalYear')}>
            <FormItem label={t('finSetup.fields.fiscalYearTitle')} htmlFor="finSetupFiscalYearTitle" className="@sm:col-span-2">
              <Input
                id="finSetupFiscalYearTitle"
                value={fiscalYearTitle}
                onChange={(event) => setFiscalYearTitle(event.target.value)}
                required
              />
            </FormItem>
            <FormItem label={t('finSetup.fields.fiscalYearStartDate')} htmlFor="finSetupFiscalYearStartDate">
              <DateInput
                id="finSetupFiscalYearStartDate"
                value={fiscalYearStartDate}
                onChange={setFiscalYearStartDate}
                required
              />
            </FormItem>
            <FormItem label={t('finSetup.fields.fiscalYearEndDate')} htmlFor="finSetupFiscalYearEndDate">
              <DateInput
                id="finSetupFiscalYearEndDate"
                value={fiscalYearEndDate}
                onChange={setFiscalYearEndDate}
                required
              />
            </FormItem>
          </FormSection>

          <FormSection title={t('finSetup.sections.bankAccount')}>
            <FormItem label={t('finSetup.fields.bankAccountTitle')} htmlFor="finSetupBankAccountTitle">
              <Input
                id="finSetupBankAccountTitle"
                value={bankAccountTitle}
                onChange={(event) => setBankAccountTitle(event.target.value)}
                required
              />
            </FormItem>
            <FormItem label={t('finSetup.fields.bankName')} htmlFor="finSetupBankName">
              <Input id="finSetupBankName" value={bankName} onChange={(event) => setBankName(event.target.value)} />
            </FormItem>
            <FormItem label={t('finSetup.fields.accountNumber')} htmlFor="finSetupAccountNumber">
              <Input id="finSetupAccountNumber" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} />
            </FormItem>
            <FormItem label={t('finSetup.fields.sheba')} htmlFor="finSetupSheba">
              <Input id="finSetupSheba" value={sheba} onChange={(event) => setSheba(event.target.value)} />
            </FormItem>
          </FormSection>

          <FormSection title={t('finSetup.sections.chargePlan')}>
            <FormItem label={t('finSetup.fields.dueDay')} htmlFor="finSetupDueDay">
              <Input id="finSetupDueDay" type="number" min={1} max={29} value={dueDay} onChange={(event) => setDueDay(event.target.value)} required />
            </FormItem>
            <FormItem label={t('finSetup.fields.graceDays')} htmlFor="finSetupGraceDays">
              <Input id="finSetupGraceDays" type="number" min={0} value={graceDays} onChange={(event) => setGraceDays(event.target.value)} />
            </FormItem>
            <FormItem label={t('finSetup.fields.lateFeeMode')} htmlFor="finSetupLateFeeMode">
              <SearchableSelect
                id="finSetupLateFeeMode"
                value={lateFeeMode}
                onChange={(nextValue) => setLateFeeMode(Number(nextValue) as LateFeeMode)} allowEmpty={false}>
                {LATE_FEE_MODE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`finSetup.lateFeeModes.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            {lateFeeMode !== 0 && (
              <FormItem label={t('finSetup.fields.lateFeeRate')} htmlFor="finSetupLateFeeRate">
                {lateFeeMode === 2 ? (
                  <MoneyInput
                    id="finSetupLateFeeRate"
                    min={0}
                    maxFractionDigits={4}
                    value={lateFeeRate}
                    onValueChange={setLateFeeRate}
                    required
                  />
                ) : (
                  <Input
                    id="finSetupLateFeeRate"
                    type="number"
                    min={0}
                    step="any"
                    value={lateFeeRate}
                    onChange={(event) => setLateFeeRate(event.target.value)}
                    required
                  />
                )}
              </FormItem>
            )}
            <FormItem label={t('finSetup.fields.monthlyChargeAmount')} htmlFor="finSetupMonthlyChargeAmount">
              <MoneyInput
                id="finSetupMonthlyChargeAmount"
                min={1}
                value={monthlyChargeAmount}
                onValueChange={setMonthlyChargeAmount}
                required
              />
            </FormItem>
            <FormItem label={t('finSetup.fields.monthlyReserveAmount')} htmlFor="finSetupMonthlyReserveAmount">
              <MoneyInput
                id="finSetupMonthlyReserveAmount"
                min={0}
                value={monthlyReserveAmount}
                onValueChange={setMonthlyReserveAmount}
              />
            </FormItem>
          </FormSection>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('finSetup.saving') : t('finSetup.save')}
          </Button>
        </FormContainer>
      </form>
    </Card>
  );

  return (
    <>
      {quickSetupCard}
      <ResidentUsersCard />
      <MenuBundleCard />
    </>
  );
}

function ResidentUsersCard() {
  const { t } = useTranslation();
  const [buildingIds, setBuildingIds] = useState<string[]>([]);
  const [userGroupId, setUserGroupId] = useState('');
  const [password, setPassword] = useState('');

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [userGroups, setUserGroups] = useState<UserGroup[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<FinSetupErrorCode | null>(null);
  const [result, setResult] = useState<FinBulkUserCreateResult | null>(null);

  useEffect(() => {
    searchBuildings().then(setBuildings);
    listUserGroups().then(setUserGroups);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setResult(null);
    setIsSubmitting(true);

    try {
      const created = await residentUsers({ buildingIds, userGroupId, password });
      setResult(created);
    } catch (err) {
      setError(err instanceof FinSetupError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="mt-6">
      <h4 className="mb-4">{t('finSetup.residentUsers.title')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`finSetup.errors.${error}`)}
            </Alert>
          )}
          {result && (
            <Alert type="success" className="mb-4">
              {t('finSetup.residentUsers.result', {
                active: result.countActivePerson,
                existing: result.countExistingUser,
                created: result.countCreatedUser,
              })}
            </Alert>
          )}

          <div className="grid grid-cols-3 gap-3">
            <FormItem label={t('finSetup.fields.buildings')} htmlFor="finSetupResidentBuildings">
              <MultiSelectDropdown
                id="finSetupResidentBuildings"
                options={buildings.map((building) => ({ value: building.id, label: building.title }))}
                selectedValues={buildingIds}
                onChange={setBuildingIds}
              />
            </FormItem>
            <FormItem label={t('finSetup.residentUsers.userGroup')} htmlFor="finSetupResidentUserGroup">
              <SearchableSelect
                id="finSetupResidentUserGroup"
                value={userGroupId}
                onChange={(value) => setUserGroupId(value)}
                required
              >
                <option value="">—</option>
                {userGroups.map((userGroup) => (
                  <option key={userGroup.id} value={userGroup.id}>
                    {userGroup.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('finSetup.residentUsers.password')} htmlFor="finSetupResidentPassword">
              <Input
                id="finSetupResidentPassword"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </FormItem>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('finSetup.saving') : t('finSetup.residentUsers.save')}
          </Button>
        </FormContainer>
      </form>
    </Card>
  );
}

function MenuBundleCard() {
  const { t } = useTranslation();
  const [userGroupId, setUserGroupId] = useState('');
  const [bundle, setBundle] = useState<FinMenuBundle>(1);

  const [userGroups, setUserGroups] = useState<UserGroup[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<FinSetupErrorCode | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    listUserGroups().then(setUserGroups);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(false);
    setIsSubmitting(true);

    try {
      await applyMenuBundle({ userGroupId, bundle });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof FinSetupError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="mt-6">
      <h4 className="mb-4">{t('finSetup.menuBundle.title')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`finSetup.errors.${error}`)}
            </Alert>
          )}
          {success && (
            <Alert type="success" className="mb-4">
              {t('finSetup.menuBundle.success')}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('finSetup.menuBundle.userGroup')} htmlFor="finSetupBundleUserGroup">
              <SearchableSelect
                id="finSetupBundleUserGroup"
                value={userGroupId}
                onChange={(value) => setUserGroupId(value)}
                required
              >
                <option value="">—</option>
                {userGroups.map((userGroup) => (
                  <option key={userGroup.id} value={userGroup.id}>
                    {userGroup.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('finSetup.menuBundle.bundle')} htmlFor="finSetupBundle">
              <SearchableSelect
                id="finSetupBundle"
                value={bundle}
                onChange={(nextValue) => setBundle(Number(nextValue) as FinMenuBundle)} allowEmpty={false}>
                {MENU_BUNDLE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`finSetup.menuBundle.bundles.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
            {t(`finSetup.menuBundle.bundleDescriptions.${bundle}`)}
          </p>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('finSetup.saving') : t('finSetup.menuBundle.save')}
          </Button>
        </FormContainer>
      </form>
    </Card>
  );
}
