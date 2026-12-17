import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { addPayroll } from '../api/payrollService';
import {
  searchAccountingEntities,
  searchAccountingEntityBuildings,
  searchFiscalPeriods,
  searchFiscalYears,
  searchFunds,
} from '../api/finReferenceDataService';
import { searchActiveParties } from '../api/partyService';
import { PayrollError, type PayrollErrorCode } from '../types/payroll';
import type { FinAccountingEntity, FinAccountingEntityBuilding, FinFiscalPeriod, FinFiscalYear, FinFund } from '../types/finReferenceData';
import type { PartyFullInfo } from '../types/party';
import { PayrollEmployeePickerDialog } from './PayrollEmployeePickerDialog';
import { Button, FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection, FormSectionColumn, FormSectionColumns } from './FormSection';
import { DateInput } from './DateInput';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';

interface LineRow {
  id: string;
  partyId: string;
  salary: number;
  insurance: number;
  bonusAccrual: number;
  description: string | null;
}

function createEmptyLineRow(): LineRow {
  return { id: crypto.randomUUID(), partyId: '', salary: 0, insurance: 0, bonusAccrual: 0, description: null };
}

interface PayrollFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function PayrollFormDialog({ isOpen, onClose, onSaved }: PayrollFormDialogProps) {
  const { t } = useTranslation();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [fiscalYearId, setFiscalYearId] = useState('');
  const [fiscalPeriodId, setFiscalPeriodId] = useState('');
  const [fundId, setFundId] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<LineRow[]>([createEmptyLineRow()]);

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [fiscalYears, setFiscalYears] = useState<FinFiscalYear[]>([]);
  const [fiscalPeriods, setFiscalPeriods] = useState<FinFiscalPeriod[]>([]);
  const [funds, setFunds] = useState<FinFund[]>([]);
  const [buildings, setBuildings] = useState<FinAccountingEntityBuilding[]>([]);
  const [parties, setParties] = useState<PartyFullInfo[]>([]);

  const [isEmployeePickerOpen, setIsEmployeePickerOpen] = useState(false);
  const [employeePickerLineId, setEmployeePickerLineId] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<PayrollErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId('');
    setFiscalYearId('');
    setFiscalPeriodId('');
    setFundId('');
    setBuildingId('');
    setDocumentDate(todayIsoDate());
    setDescription('');
    setLines([createEmptyLineRow()]);
    setFiscalYears([]);
    setFiscalPeriods([]);
    setBuildings([]);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([searchAccountingEntities(), searchFunds(), searchActiveParties()]).then(
        ([accountingEntitiesResult, fundsResult, partiesResult]) => {
          setAccountingEntities(accountingEntitiesResult);
          setFunds(fundsResult);
          setParties(partiesResult);
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    setFiscalYearId('');
    setFiscalYears([]);
    setFiscalPeriods([]);
    setFiscalPeriodId('');
    setBuildingId('');
    setBuildings([]);
    if (accountingEntityId) {
      searchFiscalYears(accountingEntityId).then(setFiscalYears);
      searchAccountingEntityBuildings(accountingEntityId).then(setBuildings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId]);

  useEffect(() => {
    setFiscalPeriods([]);
    setFiscalPeriodId('');
    if (fiscalYearId) {
      searchFiscalPeriods(fiscalYearId).then(setFiscalPeriods);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiscalYearId]);

  const selectedPeriod = fiscalPeriods.find((period) => period.id === fiscalPeriodId) ?? null;

  const updateLine = (id: string, patch: Partial<LineRow>) => {
    setLines((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addLine = () => setLines((rows) => [...rows, createEmptyLineRow()]);
  const removeLine = (id: string) => setLines((rows) => rows.filter((row) => row.id !== id));

  const openEmployeePicker = (lineId: string | null) => {
    setEmployeePickerLineId(lineId);
    setIsEmployeePickerOpen(true);
  };

  const handleEmployeeAdded = (party: PartyFullInfo) => {
    setParties((current) => (current.some((candidate) => candidate.id === party.id) ? current : [...current, party]));
    if (employeePickerLineId) {
      updateLine(employeePickerLineId, { partyId: party.id });
    } else {
      setLines((rows) => [...rows, { ...createEmptyLineRow(), partyId: party.id }]);
    }
  };

  const totalSalary = lines.reduce((sum, row) => sum + (row.salary || 0), 0);
  const totalInsurance = lines.reduce((sum, row) => sum + (row.insurance || 0), 0);
  const totalBonusAccrual = lines.reduce((sum, row) => sum + (row.bonusAccrual || 0), 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      accountingEntityId,
      documentDate,
      periodStart: selectedPeriod?.startDate ?? '',
      fundId,
      buildingId: buildingId || null,
      description: description.trim() || null,
      lines: lines.map((row) => ({
        partyId: row.partyId,
        salary: row.salary || 0,
        insurance: row.insurance || 0,
        bonusAccrual: row.bonusAccrual || 0,
        description: row.description,
      })),
    };

    try {
      await addPayroll(payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof PayrollError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={900} title={t('payrolls.addTitle')} onSubmit={handleSubmit}
      error={error ? t(`payrolls.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('payrolls.saving') : t('payrolls.save')} isSubmitting={isSubmitting}
      nested={(
        <PayrollEmployeePickerDialog
          isOpen={isEmployeePickerOpen}
          onClose={() => setIsEmployeePickerOpen(false)}
          onAdded={handleEmployeeAdded}
        />
      )}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('payrolls.formSections.document')}>
            <FormItem label={t('payrolls.fields.accountingEntity')} htmlFor="payrollAccountingEntity">
              <SearchableSelect
                id="payrollAccountingEntity"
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
            <FormItem label={t('payrolls.fields.documentDate')} htmlFor="payrollDocumentDate">
              <DateInput
                id="payrollDocumentDate"
                value={documentDate}
                onChange={setDocumentDate}
                required
              />
            </FormItem>
            <FormItem label={t('payrolls.fields.description')} htmlFor="payrollDescription" className="@sm:col-span-2">
              <Input id="payrollDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('payrolls.formSections.period')}>
            <FormItem label={t('payrolls.fields.fiscalYear')} htmlFor="payrollFiscalYear">
              <SearchableSelect
                id="payrollFiscalYear"
                value={fiscalYearId}
                onChange={(value) => setFiscalYearId(value)}
                disabled={!accountingEntityId}
                required
              >
                <option value="">—</option>
                {fiscalYears.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('payrolls.fields.fiscalPeriod')} htmlFor="payrollFiscalPeriod">
              <SearchableSelect
                id="payrollFiscalPeriod"
                value={fiscalPeriodId}
                onChange={(value) => setFiscalPeriodId(value)}
                disabled={!fiscalYearId}
                required
              >
                <option value="">—</option>
                {fiscalPeriods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('payrolls.fields.fund')} htmlFor="payrollFund">
              <SearchableSelect
                id="payrollFund"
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
            <FormItem label={t('payrolls.fields.building')} htmlFor="payrollBuilding">
              <SearchableSelect
                id="payrollBuilding"
                value={buildingId}
                onChange={(value) => setBuildingId(value)}
                disabled={!accountingEntityId}
              >
                <option value="">—</option>
                {buildings.map((building) => (
                  <option key={building.buildingId} value={building.buildingId}>
                    {building.buildingTitle}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>

      <FormSection title={t('payrolls.lines.title')}>
        <div className="min-w-0 @sm:col-span-2">
          <div className="mb-2 flex justify-end">
            <Button type="button" size="xs" onClick={() => openEmployeePicker(null)}>
              {t('payrolls.lines.onboardButton')}
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm mb-2">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.lines.employee')}
                  </th>
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.fields.salary')}
                  </th>
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.fields.insurance')}
                  </th>
                  <th className="py-1 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.fields.bonusAccrual')}
                  </th>
                  <th className="py-1 px-2 w-8"></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((row) => (
                  <tr key={row.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                    <td className="py-1 px-2">
                      <SearchableSelect
                        value={row.partyId}
                        onChange={(value) => updateLine(row.id, { partyId: value })}
                      >
                        <option value="">—</option>
                        {parties.map((party) => (
                          <option key={party.id} value={party.id}>
                            {party.displayName}
                          </option>
                        ))}
                      </SearchableSelect>
                    </td>
                    <td className="py-1 px-2">
                      <Input
                        type="number"
                        min={0}
                        value={row.salary || ''}
                        onChange={(event) => updateLine(row.id, { salary: Number(event.target.value) })}
                      />
                    </td>
                    <td className="py-1 px-2">
                      <Input
                        type="number"
                        min={0}
                        value={row.insurance || ''}
                        onChange={(event) => updateLine(row.id, { insurance: Number(event.target.value) })}
                      />
                    </td>
                    <td className="py-1 px-2">
                      <Input
                        type="number"
                        min={0}
                        value={row.bonusAccrual || ''}
                        onChange={(event) => updateLine(row.id, { bonusAccrual: Number(event.target.value) })}
                      />
                    </td>
                    <td className="py-1 px-2">
                      {lines.length > 1 && (
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => removeLine(row.id)} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between">
            <Button type="button" size="sm" onClick={addLine}>
              {t('payrolls.lines.addLine')}
            </Button>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t('payrolls.lines.totals', {
                salary: totalSalary.toLocaleString(),
                insurance: totalInsurance.toLocaleString(),
                bonusAccrual: totalBonusAccrual.toLocaleString(),
              })}
            </p>
          </div>
        </div>
      </FormSection>
    </FormDialogFrame>
  );
}
