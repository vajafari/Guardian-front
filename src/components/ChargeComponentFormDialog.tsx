import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveChargeComponent } from '../api/chargeComponentService';
import { searchCostCategories, searchFunds } from '../api/finReferenceDataService';
import { searchBuildings } from '../api/buildingService';
import {
  ChargeComponentError,
  type ChargeComponentErrorCode,
  type ChargeComponentFullInfo,
  type ChargeModelKind,
  type ChargePayerKind,
  type ChargeSplitMethod,
  type ChargeTargetKind,
} from '../types/chargeComponent';
import type { SpaceType } from '../types/buildingSpace';
import type { Building } from '../types/building';
import type { FinCostCategory, FinFund } from '../types/finReferenceData';
import { FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { CheckTile, FormSection, FormSectionColumn, FormSectionColumns } from './FormSection';
import { DateInput } from './DateInput';
import { apiValueToIsoDate, todayIsoDate } from '../utils/dateTime';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';
import { MoneyInput } from './MoneyInput';

const TARGET_KIND_OPTIONS: ChargeTargetKind[] = [1, 2];
const MODEL_KIND_OPTIONS: ChargeModelKind[] = [1, 2];
const SPLIT_METHOD_OPTIONS: ChargeSplitMethod[] = [1, 2, 3, 4, 5, 6];
const PAYER_KIND_OPTIONS: ChargePayerKind[] = [1, 2];
const SPACE_TYPE_OPTIONS: SpaceType[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 99];

interface ChargeComponentFormDialogProps {
  isOpen: boolean;
  chargePlanId: string;
  chargeComponent: ChargeComponentFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ChargeComponentFormDialog({ isOpen, chargePlanId, chargeComponent, onClose, onSaved }: ChargeComponentFormDialogProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [targetKind, setTargetKind] = useState<ChargeTargetKind>(1);
  const [spaceType, setSpaceType] = useState<SpaceType | ''>('');
  const [buildingId, setBuildingId] = useState('');
  const [modelKind, setModelKind] = useState<ChargeModelKind>(1);
  const [amount, setAmount] = useState('');
  const [splitMethod, setSplitMethod] = useState<ChargeSplitMethod>(2);
  const [payerKind, setPayerKind] = useState<ChargePayerKind>(1);
  const [costCategoryId, setCostCategoryId] = useState('');
  const [fundId, setFundId] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [costCategories, setCostCategories] = useState<FinCostCategory[]>([]);
  const [funds, setFunds] = useState<FinFund[]>([]);

  // ChargeComponent.CostCategoryId must be a leaf — a category used as another's parent is rejected by the backend (37227).
  const leafCostCategories = costCategories.filter(
    (category) => !costCategories.some((other) => other.parentCostCategoryId === category.id),
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ChargeComponentErrorCode | null>(null);

  const isEdit = chargeComponent !== null;

  const reset = () => {
    setTitle(chargeComponent?.title ?? '');
    setTargetKind(chargeComponent?.targetKind ?? 1);
    setSpaceType(chargeComponent?.spaceType ?? '');
    setBuildingId(chargeComponent?.buildingId ?? '');
    setModelKind(chargeComponent?.modelKind ?? 1);
    setAmount(chargeComponent?.amount != null ? String(chargeComponent.amount) : '');
    setSplitMethod(chargeComponent?.splitMethod ?? 2);
    setPayerKind(chargeComponent?.payerKind ?? 1);
    setCostCategoryId(chargeComponent?.costCategoryId ?? '');
    setFundId(chargeComponent?.fundId ?? '');
    setValidFrom(apiValueToIsoDate(chargeComponent?.validFrom) || todayIsoDate());
    setValidTo(apiValueToIsoDate(chargeComponent?.validTo));
    setSortOrder(chargeComponent ? String(chargeComponent.sortOrder) : '1');
    setIsActive(chargeComponent?.isActive ?? true);
    setDescription(chargeComponent?.description ?? '');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([searchBuildings(), searchCostCategories(), searchFunds()]).then(([buildingsResult, categories, fundsResult]) => {
        setBuildings(buildingsResult);
        setCostCategories(categories);
        setFunds(fundsResult);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, chargeComponent]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: chargeComponent?.id ?? crypto.randomUUID(),
      chargePlanId,
      title,
      targetKind,
      spaceType: targetKind === 2 && spaceType !== '' ? spaceType : null,
      buildingId: buildingId || null,
      modelKind,
      amount: amount ? Number(amount) : null,
      splitMethod,
      payerKind,
      costCategoryId,
      fundId,
      validFrom,
      validTo: validTo || null,
      sortOrder: Number(sortOrder),
      isActive,
      description: description || null,
    };

    try {
      await saveChargeComponent(payload, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ChargeComponentError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={1000}
      title={isEdit ? withObjectName(t('chargePlans.components.editTitle'), chargeComponent?.title) : t('chargePlans.components.addTitle')}
      onSubmit={handleSubmit} error={error ? t(`chargePlans.components.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('chargePlans.saving') : t('chargePlans.save')} isSubmitting={isSubmitting}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('chargePlans.components.formSections.identity')}>
            <FormItem label={t('chargePlans.components.fields.title')} htmlFor="chargeComponentTitle" className="@sm:col-span-2">
              <Input id="chargeComponentTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('chargePlans.components.fields.sortOrder')} htmlFor="chargeComponentSortOrder">
              <Input id="chargeComponentSortOrder" type="number" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
            </FormItem>
            <CheckTile checked={isActive} onChange={setIsActive}>
              {t('chargePlans.components.fields.isActive')}
            </CheckTile>
          </FormSection>

          <FormSection title={t('chargePlans.components.formSections.target')}>
            <FormItem label={t('chargePlans.components.fields.targetKind')} htmlFor="chargeComponentTargetKind">
              <SearchableSelect
                id="chargeComponentTargetKind"
                value={targetKind}
                onChange={(nextValue) => setTargetKind(Number(nextValue) as ChargeTargetKind)} allowEmpty={false}>
                {TARGET_KIND_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`chargePlans.components.targetKinds.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            {targetKind === 2 && (
              <FormItem label={t('chargePlans.components.fields.spaceType')} htmlFor="chargeComponentSpaceType">
                <SearchableSelect
                  id="chargeComponentSpaceType"
                  value={spaceType}
                  onChange={(nextValue) => setSpaceType(nextValue ? (Number(nextValue) as SpaceType) : '')}
                >
                  <option value="">—</option>
                  {SPACE_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`buildingSpaces.spaceTypes.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
            )}
            <FormItem label={t('chargePlans.components.fields.building')} htmlFor="chargeComponentBuilding">
              <SearchableSelect
                id="chargeComponentBuilding"
                value={buildingId}
                onChange={(value) => setBuildingId(value)}
              >
                <option value="">{t('chargePlans.components.allBuildings')}</option>
                {buildings.map((building) => (
                  <option key={building.id} value={building.id}>
                    {building.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </FormSection>

          <FormSection title={t('chargePlans.components.formSections.validity')}>
            <FormItem label={t('chargePlans.components.fields.validFrom')} htmlFor="chargeComponentValidFrom">
              <DateInput id="chargeComponentValidFrom" value={validFrom} onChange={setValidFrom} required />
            </FormItem>
            <FormItem label={t('chargePlans.components.fields.validTo')} htmlFor="chargeComponentValidTo">
              <DateInput id="chargeComponentValidTo" value={validTo} onChange={setValidTo} />
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('chargePlans.components.formSections.calculation')}>
            <FormItem label={t('chargePlans.components.fields.modelKind')} htmlFor="chargeComponentModelKind">
              <SearchableSelect
                id="chargeComponentModelKind"
                value={modelKind}
                onChange={(nextValue) => setModelKind(Number(nextValue) as ChargeModelKind)} allowEmpty={false}>
                {MODEL_KIND_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`chargePlans.components.modelKinds.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            {modelKind === 1 && (
              <FormItem label={t('chargePlans.components.fields.amount')} htmlFor="chargeComponentAmount">
                <MoneyInput id="chargeComponentAmount" min={1} value={amount} onValueChange={setAmount} required />
              </FormItem>
            )}
            <FormItem label={t('chargePlans.components.fields.splitMethod')} htmlFor="chargeComponentSplitMethod">
              <SearchableSelect
                id="chargeComponentSplitMethod"
                value={splitMethod}
                onChange={(nextValue) => setSplitMethod(Number(nextValue) as ChargeSplitMethod)} allowEmpty={false}>
                {SPLIT_METHOD_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`chargePlans.components.splitMethods.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('chargePlans.components.fields.payerKind')} htmlFor="chargeComponentPayerKind">
              <SearchableSelect
                id="chargeComponentPayerKind"
                value={payerKind}
                onChange={(nextValue) => setPayerKind(Number(nextValue) as ChargePayerKind)} allowEmpty={false}>
                {PAYER_KIND_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`chargePlans.components.payerKinds.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </FormSection>

          <FormSection title={t('chargePlans.components.formSections.accounting')}>
            <FormItem label={t('chargePlans.components.fields.costCategory')} htmlFor="chargeComponentCostCategory">
              <SearchableSelect
                id="chargeComponentCostCategory"
                value={costCategoryId}
                onChange={(value) => setCostCategoryId(value)}
                required
              >
                <option value="">—</option>
                {leafCostCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('chargePlans.components.fields.fund')} htmlFor="chargeComponentFund">
              <SearchableSelect
                id="chargeComponentFund"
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
          </FormSection>

          <FormSection title={t('chargePlans.components.formSections.notes')}>
            <FormItem label={t('chargePlans.components.fields.description')} htmlFor="chargeComponentDescription" className="@sm:col-span-2">
              <Input id="chargeComponentDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
            </FormItem>
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>
    </FormDialogFrame>
  );
}
