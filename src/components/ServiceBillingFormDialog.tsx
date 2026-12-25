import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addServiceBilling } from '../api/serviceBillingService';
import { searchServiceBillingTypesByEntity } from '../api/serviceBillingTypeService';
import { searchAccountingEntities, searchAccountingEntityBuildings, searchCostCategories, searchFunds } from '../api/finReferenceDataService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { ServiceBillingError, type ServiceBillingErrorCode, type ServiceBillingRequestPayload } from '../types/serviceBilling';
import type { ServiceBillingType } from '../types/serviceBillingType';
import type { FinAccountingEntity, FinAccountingEntityBuilding, FinCostCategory, FinFund } from '../types/finReferenceData';
import type { BuildingUnit } from '../types/buildingUnit';
import type { BuildingSpace } from '../types/buildingSpace';
import { PartyPickerField } from './PartyPickerField';
import { FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection, FormSectionColumn, FormSectionColumns } from './FormSection';
import { DateInput } from './DateInput';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';
import { MoneyInput } from './MoneyInput';

type TargetType = 'unit' | 'space';

interface ServiceBillingFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ServiceBillingFormDialog({ isOpen, onClose, onSaved }: ServiceBillingFormDialogProps) {
  const { t } = useTranslation();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [serviceBillingTypeId, setServiceBillingTypeId] = useState('');
  const [partyId, setPartyId] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [targetType, setTargetType] = useState<TargetType>('unit');
  const [buildingUnitId, setBuildingUnitId] = useState('');
  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [fundId, setFundId] = useState('');
  const [costCategoryId, setCostCategoryId] = useState('');
  const [description, setDescription] = useState('');

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [serviceBillingTypes, setServiceBillingTypes] = useState<ServiceBillingType[]>([]);
  const [buildings, setBuildings] = useState<FinAccountingEntityBuilding[]>([]);
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
  const [funds, setFunds] = useState<FinFund[]>([]);
  const [costCategories, setCostCategories] = useState<FinCostCategory[]>([]);

  const leafCostCategories = costCategories.filter(
    (category) => !costCategories.some((other) => other.parentCostCategoryId === category.id),
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ServiceBillingErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setServiceBillingTypeId('');
    setPartyId('');
    setBuildingId('');
    setTargetType('unit');
    setBuildingUnitId('');
    setBuildingSpaceId('');
    setTitle('');
    setAmount('');
    setDocumentDate(todayIsoDate());
    setDueDate('');
    setFundId('');
    setCostCategoryId('');
    setDescription('');
    setServiceBillingTypes([]);
    setBuildings([]);
    setUnits([]);
    setSpaces([]);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([searchAccountingEntities(), searchFunds(), searchCostCategories()]).then(
        ([accountingEntitiesResult, fundsResult, costCategoriesResult]) => {
          setAccountingEntities(accountingEntitiesResult);
          setFunds(fundsResult);
          setCostCategories(costCategoriesResult);
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    setServiceBillingTypeId('');
    setServiceBillingTypes([]);
    setBuildingId('');
    setBuildings([]);
    setUnits([]);
    setSpaces([]);
    setBuildingUnitId('');
    setBuildingSpaceId('');
    if (accountingEntityId) {
      searchServiceBillingTypesByEntity(accountingEntityId).then(setServiceBillingTypes);
      searchAccountingEntityBuildings(accountingEntityId).then(setBuildings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId]);

  const handleServiceBillingTypeChange = (newTypeId: string) => {
    setServiceBillingTypeId(newTypeId);
    const type = serviceBillingTypes.find((candidate) => candidate.id === newTypeId);
    if (type) {
      setTitle(type.title);
      setAmount(type.defaultAmount != null ? String(type.defaultAmount) : '');
      setFundId(type.fundId);
      setCostCategoryId(type.costCategoryId ?? '');
    }
  };

  const loadBuildingScopedData = async (id: string) => {
    if (!id) {
      setUnits([]);
      setSpaces([]);
      return;
    }
    const [buildingUnits, buildingSpaces] = await Promise.all([
      searchBuildingUnitsByBuilding(id),
      searchBuildingSpaces({ buildingIds: [id], spaceNatures: [1] }),
    ]);
    setUnits(buildingUnits);
    setSpaces(buildingSpaces);
  };

  const handleBuildingChange = (newBuildingId: string) => {
    setBuildingId(newBuildingId);
    setBuildingUnitId('');
    setBuildingSpaceId('');
    loadBuildingScopedData(newBuildingId);
  };

  const handleTargetTypeChange = (newTargetType: TargetType) => {
    setTargetType(newTargetType);
    setBuildingUnitId('');
    setBuildingSpaceId('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!partyId) {
      setError('party-not-found');
      return;
    }
    setError(null);
    setIsSubmitting(true);

    const payload: ServiceBillingRequestPayload = {
      accountingEntityId,
      documentDate,
      serviceBillingTypeId,
      partyId,
      amount: Number(amount),
      buildingUnitId: targetType === 'unit' ? buildingUnitId : null,
      buildingSpaceId: targetType === 'space' ? buildingSpaceId : null,
      title: title.trim() || null,
      dueDate: dueDate || null,
      fundId: fundId || null,
      costCategoryId: costCategoryId || null,
      description: description.trim() || null,
    };

    try {
      await addServiceBilling(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ServiceBillingError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={1000} title={t('serviceBillings.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`serviceBillings.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('serviceBillings.saving') : t('serviceBillings.save')} isSubmitting={isSubmitting}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('serviceBillings.formSections.document')}>
            <FormItem label={t('serviceBillings.fields.accountingEntity')} htmlFor="serviceBillingAccountingEntity">
              <SearchableSelect
                id="serviceBillingAccountingEntity"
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
            <FormItem label={t('serviceBillings.fields.documentDate')} htmlFor="serviceBillingDocumentDate">
              <DateInput
                id="serviceBillingDocumentDate"
                value={documentDate}
                onChange={setDocumentDate}
                required
              />
            </FormItem>
            <FormItem label={t('serviceBillings.fields.description')} htmlFor="serviceBillingDescription" className="@sm:col-span-2">
              <Input id="serviceBillingDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
            </FormItem>
          </FormSection>

          <FormSection title={t('serviceBillings.formSections.party')}>
            <PartyPickerField isOpen={isOpen} onResolved={setPartyId} className="@sm:col-span-2" />
          </FormSection>

          <FormSection title={t('serviceBillings.formSections.accounting')}>
            <FormItem label={t('serviceBillings.fields.fund')} htmlFor="serviceBillingFund">
              <SearchableSelect
                id="serviceBillingFund"
                value={fundId}
                onChange={(value) => setFundId(value)}
              >
                <option value="">—</option>
                {funds.map((fund) => (
                  <option key={fund.id} value={fund.id}>
                    {fund.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('serviceBillings.fields.costCategory')} htmlFor="serviceBillingCostCategory">
              <SearchableSelect
                id="serviceBillingCostCategory"
                value={costCategoryId}
                onChange={(value) => setCostCategoryId(value)}
              >
                <option value="">—</option>
                {leafCostCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('serviceBillings.formSections.target')}>
            <FormItem label={t('serviceBillings.fields.building')} htmlFor="serviceBillingBuilding">
              <SearchableSelect
                id="serviceBillingBuilding"
                value={buildingId}
                onChange={(value) => handleBuildingChange(value)}
                disabled={!accountingEntityId}
                required
              >
                <option value="">—</option>
                {buildings.map((building) => (
                  <option key={building.buildingId} value={building.buildingId}>
                    {building.buildingTitle}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('serviceBillings.fields.targetType')} htmlFor="serviceBillingTargetType">
              <div className="flex items-center gap-4 h-full">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="serviceBillingTargetType"
                    checked={targetType === 'unit'}
                    onChange={() => handleTargetTypeChange('unit')}
                  />
                  {t('serviceBillings.targetTypes.unit')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="serviceBillingTargetType"
                    checked={targetType === 'space'}
                    onChange={() => handleTargetTypeChange('space')}
                  />
                  {t('serviceBillings.targetTypes.space')}
                </label>
              </div>
            </FormItem>
            {targetType === 'unit' ? (
              <FormItem label={t('serviceBillings.fields.buildingUnit')} htmlFor="serviceBillingUnit" className="@sm:col-span-2">
                <SearchableSelect
                  id="serviceBillingUnit"
                  value={buildingUnitId}
                  onChange={(value) => setBuildingUnitId(value)}
                  required
                >
                  <option value="">—</option>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
            ) : (
              <FormItem label={t('serviceBillings.fields.buildingSpace')} htmlFor="serviceBillingSpace" className="@sm:col-span-2">
                <SearchableSelect
                  id="serviceBillingSpace"
                  value={buildingSpaceId}
                  onChange={(value) => setBuildingSpaceId(value)}
                  required
                >
                  <option value="">—</option>
                  {spaces.map((space) => (
                    <option key={space.id} value={space.id}>
                      {space.spaceNumber}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
            )}
          </FormSection>

          <FormSection title={t('serviceBillings.formSections.service')}>
            <FormItem label={t('serviceBillings.fields.serviceBillingType')} htmlFor="serviceBillingType">
              <SearchableSelect
                id="serviceBillingType"
                value={serviceBillingTypeId}
                onChange={(value) => handleServiceBillingTypeChange(value)}
                disabled={!accountingEntityId}
                required
              >
                <option value="">—</option>
                {serviceBillingTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('serviceBillings.fields.title')} htmlFor="serviceBillingTitle">
              <Input id="serviceBillingTitle" value={title} onChange={(event) => setTitle(event.target.value)} />
            </FormItem>
            <FormItem label={t('serviceBillings.fields.amount')} htmlFor="serviceBillingAmount">
              <MoneyInput id="serviceBillingAmount" min={1} value={amount} onValueChange={setAmount} required />
            </FormItem>
            <FormItem label={t('serviceBillings.fields.dueDate')} htmlFor="serviceBillingDueDate">
              <DateInput id="serviceBillingDueDate" value={dueDate} onChange={setDueDate} />
            </FormItem>
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>
    </FormDialogFrame>
  );
}
