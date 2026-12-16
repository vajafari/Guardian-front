import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { aggregateSaveContract, aggregateUpdateContract } from '../api/contractService';
import { searchBuildings } from '../api/buildingService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { getPersonSummaries } from '../api/personService';
import {
  ContractError,
  type ContractEditModel,
  type ContractErrorCode,
  type ContractPayload,
  type ContractPaymentPeriod,
  type ContractPaymentType,
  type ContractPersonRole,
  type ContractShareUnit,
  type ContractType,
} from '../types/contract';
import type { Building } from '../types/building';
import type { BuildingUnit } from '../types/buildingUnit';
import type { BuildingSpace } from '../types/buildingSpace';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';
import { apiValueToIsoDate } from '../utils/dateTime';
import { useFormTabs } from '../hooks/useFormTabs';
import { FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { PersonPickerField } from './PersonPickerField';
import { personDisplayName } from '../utils/personGrid';
import { withObjectName } from '../utils/objectTitle';

interface ContractFormDialogProps {
  isOpen: boolean;
  contract: ContractEditModel | null;
  /** A new contract starts with this person as its principal (the person's form); the user may still change the list. */
  presetPerson?: { id: string; label: string } | null;
  /**
   * Saves instead of the backend (a new person's form keeps the contract until the person is saved). `draft` is the same
   * contract as an edit model, to show it and to open it again.
   */
  save?: (payload: ContractPayload, draft: ContractEditModel) => Promise<void>;
  onClose: () => void;
  onSaved: () => void;
}

type TargetType = 'unit' | 'space';

interface PersonRow {
  id: string;
  personId: string;
  personLabel: string;
  personRole: ContractPersonRole;
  shareAmount: string;
}

interface PaymentRow {
  id: string;
  paymentType: ContractPaymentType;
  paymentPeriod: ContractPaymentPeriod;
  paymentDayIndex: string;
  amount: string;
}

const OWNERSHIP_TYPES: ContractType[] = [1, 3];
const CONTRACT_TYPE_OPTIONS: ContractType[] = [1, 2, 3, 4];
const SHARE_UNIT_OPTIONS: ContractShareUnit[] = [1, 2];
const OWNERSHIP_PERSON_ROLES: ContractPersonRole[] = [1, 11];
const ALL_PERSON_ROLES: ContractPersonRole[] = [1, 11, 21, 22, 23];
const PRINCIPAL_ROLE: ContractPersonRole = 1;
const PAYMENT_TYPE_OPTIONS: ContractPaymentType[] = [1, 2];
const PAYMENT_PERIOD_OPTIONS: ContractPaymentPeriod[] = [1, 2, 3, 4, 5, 6];
const TABS = ['details', 'people', 'installments'] as const;
const ROW_EDITOR_CLASS = 'grid shrink-0 grid-cols-2 items-end gap-2 [&>*]:min-w-0';
const ROW_CLASS = 'border-b border-gray-100 last:border-0 dark:border-gray-700';
const CELL_CLASS = 'px-2 py-1.5';

function ContractRowList({ label, headers, actionLabel, emptyText, children }: {
  label: string;
  headers: string[];
  actionLabel: string;
  emptyText: string;
  children: ReactNode[];
}) {
  if (!children.length) return <p className="py-2 text-sm text-gray-500 dark:text-gray-400">{emptyText}</p>;

  return (
    <div role="region" aria-label={label} tabIndex={0}
      className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-gray-200 focus-visible:outline-2 focus-visible:outline-primary dark:border-gray-700">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-gray-50 text-gray-600 dark:bg-gray-700 dark:text-gray-200">
          <tr>
            {headers.map((header) => <th key={header} scope="col" className="px-2 py-2 text-start">{header}</th>)}
            <th scope="col" className="px-2 py-2"><span className="sr-only">{actionLabel}</span></th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function ContractFormDialog({ isOpen, contract, presetPerson = null, save, onClose, onSaved }: ContractFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, TABS);
  const [buildingId, setBuildingId] = useState('');
  const [targetType, setTargetType] = useState<TargetType>('unit');
  const [buildingUnitId, setBuildingUnitId] = useState('');
  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [contractType, setContractType] = useState<ContractType>(1);
  const [shareUnit, setShareUnit] = useState<ContractShareUnit | ''>('');
  const [title, setTitle] = useState('');
  const [contractNumber, setContractNumber] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [description, setDescription] = useState('');
  const [personRows, setPersonRows] = useState<PersonRow[]>([]);
  const [paymentRows, setPaymentRows] = useState<PaymentRow[]>([]);

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);

  const [newPersonId, setNewPersonId] = useState('');
  const [newPersonRole, setNewPersonRole] = useState<ContractPersonRole>(PRINCIPAL_ROLE);
  const [newPersonShareAmount, setNewPersonShareAmount] = useState('');

  const [newPaymentType, setNewPaymentType] = useState<ContractPaymentType>(1);
  const [newPaymentPeriod, setNewPaymentPeriod] = useState<ContractPaymentPeriod>(3);
  const [newPaymentDayIndex, setNewPaymentDayIndex] = useState('1');
  const [newPaymentAmount, setNewPaymentAmount] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ContractErrorCode | null>(null);

  const isEdit = contract !== null;
  const isOwnershipType = OWNERSHIP_TYPES.includes(contractType);
  const personRoleOptions = isOwnershipType ? OWNERSHIP_PERSON_ROLES : ALL_PERSON_ROLES;

  const loadBuildingScopedData = async (id: string) => {
    if (!id) {
      setUnits([]);
      setSpaces([]);
      return;
    }
    const [buildingUnits, exclusiveSpaces] = await Promise.all([
      searchBuildingUnitsByBuilding(id),
      searchBuildingSpaces({ buildingIds: [id], spaceNatures: [1] }),
    ]);
    setUnits(buildingUnits);
    setSpaces(exclusiveSpaces);
  };

  const reset = () => {
    tabs.setActiveTab('details');
    setBuildingId(contract?.buildingId ?? '');
    setTargetType(contract?.buildingSpaceId ? 'space' : 'unit');
    setBuildingUnitId(contract?.buildingUnitId ?? '');
    setBuildingSpaceId(contract?.buildingSpaceId ?? '');
    setContractType(contract?.contractType ?? 1);
    setShareUnit(contract?.shareUnit ?? '');
    setTitle(contract?.title ?? '');
    setContractNumber(contract?.contractNumber ?? '');
    setStartDate(apiValueToIsoDate(contract?.startDate));
    setEndDate(apiValueToIsoDate(contract?.endDate));
    setDescription(contract?.description ?? '');
    setPersonRows(
      contract?.contractPersonsFullInfo.map((person) => ({
        id: person.id,
        personId: person.personId,
        personLabel: personDisplayName(person),
        personRole: person.personRole,
        shareAmount: person.shareAmount != null ? String(person.shareAmount) : '',
      })) ?? (presetPerson
        ? [{ id: crypto.randomUUID(), personId: presetPerson.id, personLabel: presetPerson.label, personRole: PRINCIPAL_ROLE, shareAmount: '' }]
        : []),
    );
    setPaymentRows(
      contract?.contractPaymentDetailsFullInfo.map((payment) => ({
        id: payment.id,
        paymentType: payment.paymentType,
        paymentPeriod: payment.paymentPeriod,
        paymentDayIndex: String(payment.paymentDayIndex),
        amount: payment.amount != null ? String(payment.amount) : '',
      })) ?? [],
    );
    setNewPersonId('');
    setNewPersonRole(PRINCIPAL_ROLE);
    setNewPersonShareAmount('');
    setNewPaymentType(1);
    setNewPaymentPeriod(3);
    setNewPaymentDayIndex('1');
    setNewPaymentAmount('');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      searchBuildings().then(setBuildings);
      loadBuildingScopedData(contract?.buildingId ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, contract]);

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

  const handleContractTypeChange = (newContractType: ContractType) => {
    setContractType(newContractType);
    if (!OWNERSHIP_TYPES.includes(newContractType)) {
      setShareUnit('');
    }
  };

  const addPersonRow = async () => {
    if (!newPersonId || personRows.some((row) => row.personId === newPersonId)) return;
    const [person] = await getPersonSummaries([newPersonId]).catch(() => []);
    setPersonRows((rows) => [
      ...rows,
      {
        id: crypto.randomUUID(),
        personId: newPersonId,
        personLabel: person ? personDisplayName(person) : newPersonId,
        personRole: newPersonRole,
        shareAmount: newPersonRole === PRINCIPAL_ROLE ? newPersonShareAmount : '',
      },
    ]);
    setNewPersonId('');
    setNewPersonRole(PRINCIPAL_ROLE);
    setNewPersonShareAmount('');
  };

  const removePersonRow = (id: string) => {
    setPersonRows((rows) => rows.filter((row) => row.id !== id));
  };

  const addPaymentRow = () => {
    if (!newPaymentDayIndex) return;
    setPaymentRows((rows) => [
      ...rows,
      {
        id: crypto.randomUUID(),
        paymentType: newPaymentType,
        paymentPeriod: newPaymentPeriod,
        paymentDayIndex: newPaymentDayIndex,
        amount: newPaymentAmount,
      },
    ]);
    setNewPaymentType(1);
    setNewPaymentPeriod(3);
    setNewPaymentDayIndex('1');
    setNewPaymentAmount('');
  };

  const removePaymentRow = (id: string) => {
    setPaymentRows((rows) => rows.filter((row) => row.id !== id));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const targetId = targetType === 'unit' ? buildingUnitId : buildingSpaceId;
    if (!targetId) {
      setError('target-invalid');
      tabs.setActiveTab('details');
      return;
    }
    if (endDate && endDate < startDate) {
      setError('end-date-before-start-date');
      tabs.setActiveTab('details');
      return;
    }

    setIsSubmitting(true);
    const id = contract?.id ?? crypto.randomUUID();

    const payload: ContractPayload = {
      id,
      title,
      contractNumber,
      contractType,
      buildingUnitId: targetType === 'unit' ? buildingUnitId : null,
      buildingSpaceId: targetType === 'space' ? buildingSpaceId : null,
      startDate,
      endDate: endDate || null,
      description: description || null,
      shareUnit: isOwnershipType && shareUnit !== '' ? shareUnit : null,
      contractPersons: personRows.map((row) => ({
        id: row.id,
        contractId: id,
        personId: row.personId,
        personRole: row.personRole,
        shareAmount: row.shareAmount === '' ? null : Number(row.shareAmount),
      })),
      contractPaymentDetails: paymentRows.map((row) => ({
        id: row.id,
        contractId: id,
        paymentType: row.paymentType,
        paymentPeriod: row.paymentPeriod,
        paymentDayIndex: Number(row.paymentDayIndex),
        amount: row.amount === '' ? null : Number(row.amount),
      })),
    };

    try {
      if (save) {
        const building = buildings.find((item) => item.id === buildingId);
        await save(payload, {
          ...payload,
          buildingId,
          buildingTitle: building?.title ?? '',
          buildingNumber: building?.buildingNumber ?? 0,
          buildingUnitTitle: payload.buildingUnitId ? String(units.find((unit) => unit.id === payload.buildingUnitId)?.title ?? '') : null,
          buildingSpaceTitle: payload.buildingSpaceId ? spaces.find((space) => space.id === payload.buildingSpaceId)?.title ?? null : null,
          contractPersonCount: personRows.length,
          // The label goes in firstName: the form shows first + last name of each person.
          contractPersonsFullInfo: personRows.map((row) => ({
            id: row.id, contractId: id, personId: row.personId, personRole: row.personRole,
            shareAmount: row.shareAmount === '' ? null : Number(row.shareAmount),
            personNumberOnDevice: 0, firstName: row.personLabel, lastName: null, nationalId: null,
          })),
          contractPaymentDetailsFullInfo: payload.contractPaymentDetails,
        });
      } else if (isEdit) {
        await aggregateUpdateContract(payload);
      } else {
        await aggregateSaveContract(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ContractError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={880}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(46rem,calc(100dvh-2rem))] flex-col p-4 sm:my-6 sm:h-[min(46rem,calc(100dvh-3rem))] sm:p-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{(isEdit ? withObjectName(t('contracts.editTitle'), contract?.title) : t('contracts.addTitle'))}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`contracts.formTabs.${tab}`)} />

        <FormTabPanel state={tabs} tab="details">
          <FormContainer className="space-y-4">
            <FormSection title={t('contracts.formSections.identity')}>
              <FormItem label={t('contracts.fields.title')} htmlFor="contractTitle" asterisk>
                <Input id="contractTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('contracts.fields.contractNumber')} htmlFor="contractNumber" asterisk>
                <Input
                  id="contractNumber"
                  value={contractNumber}
                  onChange={(event) => setContractNumber(event.target.value)}
                  required
                />
              </FormItem>
              <FormItem label={t('contracts.fields.contractType')} htmlFor="contractType">
                <select
                  id="contractType"
                  className="input"
                  value={contractType}
                  onChange={(event) => handleContractTypeChange(Number(event.target.value) as ContractType)}
                >
                  {CONTRACT_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`contracts.contractTypes.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
              {isOwnershipType && (
                <FormItem label={t('contracts.fields.shareUnit')} htmlFor="contractShareUnit">
                  {isEdit ? (
                    <Input
                      id="contractShareUnit"
                      disabled
                      value={shareUnit === '' ? '—' : t(`contracts.shareUnits.${shareUnit}`)}
                    />
                  ) : (
                    <select
                      id="contractShareUnit"
                      className="input"
                      value={shareUnit}
                      onChange={(event) => setShareUnit(event.target.value === '' ? '' : (Number(event.target.value) as ContractShareUnit))}
                    >
                      <option value="">—</option>
                      {SHARE_UNIT_OPTIONS.map((value) => (
                        <option key={value} value={value}>
                          {t(`contracts.shareUnits.${value}`)}
                        </option>
                      ))}
                    </select>
                  )}
                </FormItem>
              )}
              <FormItem label={t('contracts.fields.description')} htmlFor="contractDescription" className="@sm:col-span-2">
                <Input id="contractDescription" textArea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
              </FormItem>
            </FormSection>

            <FormSection title={t('contracts.fields.targetType')}>
              <FormItem label={t('contracts.fields.building')} htmlFor="contractBuilding" asterisk>
                <select
                  id="contractBuilding"
                  className="input"
                  value={buildingId}
                  onChange={(event) => handleBuildingChange(event.target.value)}
                  required
                >
                  <option value="">—</option>
                  {buildings.map((building) => (
                    <option key={building.id} value={building.id}>
                      {building.title}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('contracts.formSections.targetKind')}>
                <div role="group" aria-label={t('contracts.formSections.targetKind')} className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="contractTargetType"
                      checked={targetType === 'unit'}
                      onChange={() => handleTargetTypeChange('unit')}
                    />
                    {t('contracts.targetTypes.unit')}
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="contractTargetType"
                      checked={targetType === 'space'}
                      onChange={() => handleTargetTypeChange('space')}
                    />
                    {t('contracts.targetTypes.space')}
                  </label>
                </div>
              </FormItem>
              {targetType === 'unit' ? (
                <FormItem label={t('contracts.fields.buildingUnit')} htmlFor="contractUnit" asterisk>
                  <select
                    id="contractUnit"
                    className="input"
                    value={buildingUnitId}
                    onChange={(event) => setBuildingUnitId(event.target.value)}
                    required
                  >
                    <option value="">—</option>
                    {units.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.title}
                      </option>
                    ))}
                  </select>
                </FormItem>
              ) : (
                <FormItem label={t('contracts.fields.buildingSpace')} htmlFor="contractSpace" asterisk>
                  <select
                    id="contractSpace"
                    className="input"
                    value={buildingSpaceId}
                    onChange={(event) => setBuildingSpaceId(event.target.value)}
                    required
                  >
                    <option value="">—</option>
                    {spaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.title}
                      </option>
                    ))}
                  </select>
                </FormItem>
              )}
            </FormSection>

            <FormSection title={t('contracts.formSections.term')}>
              <FormItem label={t('contracts.fields.startDate')} htmlFor="contractStartDate" asterisk>
                <DateInput id="contractStartDate" value={startDate} onChange={setStartDate} required />
              </FormItem>
              <FormItem label={t('contracts.fields.endDate')} htmlFor="contractEndDate">
                <DateInput id="contractEndDate" value={endDate} onChange={setEndDate} />
              </FormItem>
            </FormSection>
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="people" scroll={false}>
          <FormContainer size="sm" className="flex h-full min-h-0 flex-col gap-3">
            <div className={`${ROW_EDITOR_CLASS} sm:grid-cols-4`}>
              {/* One person per row; people already in the contract are shown but cannot be chosen again. */}
              <PersonPickerField id="contractNewPerson" mode="single" title={t('contracts.contractPersons.person')}
                emptyText={t('contracts.contractPersons.selectPerson')} profileKey="contract-person"
                disabledIds={personRows.map((row) => row.personId)}
                value={newPersonId ? [newPersonId] : []} onChange={(ids) => setNewPersonId(ids[0] ?? '')} />
              <select
                className="input"
                aria-label={t('contracts.contractPersons.role')}
                value={newPersonRole}
                onChange={(event) => setNewPersonRole(Number(event.target.value) as ContractPersonRole)}
              >
                {personRoleOptions.map((value) => (
                  <option key={value} value={value}>
                    {t(`contracts.contractPersonRoles.${value}`)}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                step="0.001"
                aria-label={t('contracts.contractPersons.shareAmount')}
                placeholder={t('contracts.contractPersons.shareAmount')}
                value={newPersonShareAmount}
                onChange={(event) => setNewPersonShareAmount(event.target.value)}
                disabled={newPersonRole !== PRINCIPAL_ROLE}
              />
              <Button type="button" icon={<HiOutlinePlus />} onClick={addPersonRow}>
                {t('common.add')}
              </Button>
            </div>
            <ContractRowList label={t('contracts.contractPersons.title')}
              headers={['person', 'role', 'shareAmount'].map((field) => t(`contracts.contractPersons.${field}`))}
              actionLabel={t('common.delete')} emptyText={t('contracts.contractPersons.empty')}>
              {personRows.map((row) => (
                <tr key={row.id} className={ROW_CLASS}>
                  <td className={CELL_CLASS}>{row.personLabel}</td>
                  <td className={CELL_CLASS}>{t(`contracts.contractPersonRoles.${row.personRole}`)}</td>
                  <td className={CELL_CLASS}>{row.shareAmount || '—'}</td>
                  <td className="py-1.5 px-2 text-end">
                    <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} aria-label={`${t('common.delete')} ${row.personLabel}`} onClick={() => removePersonRow(row.id)} />
                  </td>
                </tr>
              ))}
            </ContractRowList>
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="installments" scroll={false}>
          <FormContainer size="sm" className="flex h-full min-h-0 flex-col gap-3">
            <div className={`${ROW_EDITOR_CLASS} sm:grid-cols-5`}>
              <select
                className="input"
                aria-label={t('contracts.contractPaymentDetails.paymentType')}
                value={newPaymentType}
                onChange={(event) => setNewPaymentType(Number(event.target.value) as ContractPaymentType)}
              >
                {PAYMENT_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`contracts.contractPaymentTypes.${value}`)}
                  </option>
                ))}
              </select>
              <select
                className="input"
                aria-label={t('contracts.contractPaymentDetails.paymentPeriod')}
                value={newPaymentPeriod}
                onChange={(event) => setNewPaymentPeriod(Number(event.target.value) as ContractPaymentPeriod)}
              >
                {PAYMENT_PERIOD_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`contracts.contractPaymentPeriods.${value}`)}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min={1}
                aria-label={t('contracts.contractPaymentDetails.paymentDayIndex')}
                placeholder={t('contracts.contractPaymentDetails.paymentDayIndex')}
                value={newPaymentDayIndex}
                onChange={(event) => setNewPaymentDayIndex(event.target.value)}
              />
              <Input
                type="number"
                aria-label={t('contracts.contractPaymentDetails.amount')}
                placeholder={t('contracts.contractPaymentDetails.amount')}
                value={newPaymentAmount}
                onChange={(event) => setNewPaymentAmount(event.target.value)}
              />
              <Button type="button" icon={<HiOutlinePlus />} onClick={addPaymentRow}>
                {t('common.add')}
              </Button>
            </div>
            <ContractRowList label={t('contracts.contractPaymentDetails.title')}
              headers={['paymentType', 'paymentPeriod', 'paymentDayIndex', 'amount'].map((field) => t(`contracts.contractPaymentDetails.${field}`))}
              actionLabel={t('common.delete')} emptyText={t('contracts.contractPaymentDetails.empty')}>
              {paymentRows.map((row, index) => (
                <tr key={row.id} className={ROW_CLASS}>
                  <td className={CELL_CLASS}>{t(`contracts.contractPaymentTypes.${row.paymentType}`)}</td>
                  <td className={CELL_CLASS}>{t(`contracts.contractPaymentPeriods.${row.paymentPeriod}`)}</td>
                  <td className={CELL_CLASS}>{row.paymentDayIndex}</td>
                  <td className={CELL_CLASS}>{row.amount || '—'}</td>
                  <td className="py-1.5 px-2 text-end">
                    <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} aria-label={`${t('common.delete')} ${t('contracts.formTabs.installments')} ${index + 1}`} onClick={() => removePaymentRow(row.id)} />
                  </td>
                </tr>
              ))}
            </ContractRowList>
          </FormContainer>
        </FormTabPanel>

        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`contracts.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
              {t(isSubmitting ? 'contracts.saving' : 'contracts.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
