import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { getPersonDoorAccessReport } from '../api/personDoorAccessService';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import type { GridViewColumn } from '../types/gridView';
import type { PersonDoorAccess, PersonDoorAccessSource } from '../types/personDoorAccess';
import { Alert, Button, Card, FormItem, Spinner } from '../components/ui';
import { DateTimeInput } from '../components/DateInput';
import { GridView } from '../components/GridView';
import { MultiSelectDropdown } from '../components/MultiSelectDropdown';
import { PersonPickerField } from '../components/PersonPickerField';
import { useDateFormat } from '../hooks/useDateFormat';
import { localDateTimeToApi } from '../utils/dateTime';
import { recordFilter } from '../utils/gridViewFilters';
import { personDisplayName } from '../utils/personGrid';

const SOURCES: readonly PersonDoorAccessSource[] = [1, 2, 3];

/** A row of the report with the values the grid sorts and filters by. */
interface ReportRow extends PersonDoorAccess {
  key: string;
  personName: string;
  /** The access group or the contract the access comes from; a temporary access has neither. */
  origin: string;
  /** The contract's days or the temporary access's date-times; a group has no period. */
  validFrom: string | null;
  validTo: string | null;
}

/**
 * Which doors a person passes at a moment, and where each access comes from: an access group, a contract (the access level of
 * its unit or space) or a temporary access. The rows are derived, stored nowhere, and come whole; the grid pages them itself.
 */
export function DoorAccessReportPage() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useDateFormat();
  const [doors, setDoors] = useState<BuildingDoorFullInfo[]>([]);
  const [doorsFailed, setDoorsFailed] = useState(false);
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [doorIds, setDoorIds] = useState<string[]>([]);
  const [moment, setMoment] = useState('');
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    searchAllBuildingDoors().then(setDoors).catch(() => setDoorsFailed(true));
  }, []);

  const runReport = async () => {
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getPersonDoorAccessReport({
        personIds,
        doorIds,
        atDateTime: moment ? localDateTimeToApi(moment) : undefined,
      });
      setRows(result.map((row, index) => ({
        ...row,
        key: String(index),
        personName: personDisplayName(row),
        origin: row.sourceType === 1
          ? row.accessGroupTitle ?? ''
          : [row.contractNumber, row.contractTitle].filter(Boolean).join(' — '),
        validFrom: row.contractStartDate ?? row.tempAccessStartDateTime,
        validTo: row.contractEndDate ?? row.tempAccessEndDateTime,
      })));
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const columns = useMemo<GridViewColumn<ReportRow>[]>(() => {
    // A contract has days, a temporary access has exact times.
    const period = (row: ReportRow, value: string | null) => (!value ? '—' : row.sourceType === 3 ? formatDateTime(value) : formatDate(value));
    return [
      { propertyName: 'personNumberOnDevice', header: t('doorAccessReport.columns.personNumber'), sortable: true, filter: { type: 'number' }, className: 'tabular-nums' },
      { propertyName: 'personName', header: t('doorAccessReport.columns.person'), sortable: true, filter: { type: 'text' }, className: 'font-semibold' },
      { propertyName: 'nationalId', header: t('doorAccessReport.columns.nationalId'), sortable: true, filter: { type: 'text' }, className: 'tabular-nums' },
      {
        propertyName: 'personIsActive', header: t('doorAccessReport.columns.personState'), sortable: true,
        filter: { type: 'select', options: [
          { value: '1', label: t('doorAccessReport.personStates.active') },
          { value: '0', label: t('doorAccessReport.personStates.inactive') },
        ] },
        render: (row) => t(`doorAccessReport.personStates.${row.personIsActive ? 'active' : 'inactive'}`),
      },
      {
        propertyName: 'doorTitle', header: t('doorAccessReport.columns.door'), sortable: true,
        filter: recordFilter(rows ?? [], 'doorId', ['deviceTitle', 'doorTitle'], ({ deviceTitle, doorTitle }) => `${deviceTitle} — ${doorTitle}`),
      },
      {
        propertyName: 'deviceTitle', header: t('doorAccessReport.columns.board'), sortable: true,
        filter: recordFilter(rows ?? [], 'deviceId', ['deviceTitle'], ({ deviceTitle }) => deviceTitle),
      },
      {
        propertyName: 'sourceType', header: t('doorAccessReport.columns.source'), sortable: true,
        filter: { type: 'multiSelect', options: SOURCES.map((source) => ({ value: String(source), label: t(`doorAccessReport.sources.${source}`) })) },
        render: (row) => t(`doorAccessReport.sources.${row.sourceType}`),
      },
      { propertyName: 'accessLevelTitle', header: t('doorAccessReport.columns.accessLevel'), sortable: true, filter: { type: 'text' } },
      { propertyName: 'origin', header: t('doorAccessReport.columns.origin'), sortable: true, filter: { type: 'text' }, render: (row) => row.origin || '—' },
      { propertyName: 'validFrom', header: t('doorAccessReport.columns.validFrom'), sortable: true, dataType: 'date', filter: { type: 'dateRange' }, render: (row) => period(row, row.validFrom) },
      { propertyName: 'validTo', header: t('doorAccessReport.columns.validTo'), sortable: true, dataType: 'date', filter: { type: 'dateRange' }, render: (row) => period(row, row.validTo) },
    ];
  }, [t, formatDate, formatDateTime, rows]);

  return (
    <Card>
      <h1>{t('doorAccessReport.title')}</h1>
      <p className="mb-4 mt-1 text-sm text-gray-500 dark:text-gray-400">{t('doorAccessReport.hint')}</p>

      <div className="mb-4 grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FormItem label={t('doorAccessReport.fields.people')} htmlFor="doorAccessReportPeople" className="mb-0">
          {/* Any number of people (none = everyone), active or not. */}
          <PersonPickerField id="doorAccessReportPeople" mode="multiple" activeOnly={false} title={t('doorAccessReport.fields.people')}
            emptyText={t('gridView.allValues')} profileKey="door-access-report-people" value={personIds} onChange={setPersonIds} />
        </FormItem>
        <FormItem label={t('doorAccessReport.fields.doors')} htmlFor="doorAccessReportDoors" className="mb-0">
          <MultiSelectDropdown id="doorAccessReportDoors" emptyText={t('gridView.allValues')} disabled={doorsFailed}
            options={doors.map((door) => ({ value: door.id, label: `${door.deviceTitle} — ${door.title}` }))}
            selectedValues={doorIds} onChange={setDoorIds} />
        </FormItem>
        <FormItem label={t('doorAccessReport.fields.moment')} htmlFor="doorAccessReportMoment" className="mb-0"
          extra={<span className="ms-1 text-xs font-normal text-gray-500 dark:text-gray-400">{t('doorAccessReport.fields.momentHint')}</span>}>
          <DateTimeInput id="doorAccessReportMoment" value={moment} onChange={setMoment} />
        </FormItem>
        <div className="flex sm:pt-7">
          <Button variant="solid" onClick={runReport} loading={isLoading}>{t('doorAccessReport.runButton')}</Button>
        </div>
      </div>

      {doorsFailed && <Alert type="warning" className="mb-4">{t('doorAccessReport.doorsLoadError')}</Alert>}
      {hasError && <Alert type="danger" className="mb-4">{t('doorAccessReport.loadError')}</Alert>}

      {isLoading ? (
        <div className="flex justify-center py-10"><Spinner size={28} /></div>
      ) : rows === null ? (
        <p className="text-gray-500 dark:text-gray-400">{t('doorAccessReport.runHint')}</p>
      ) : (
        <GridView<ReportRow>
          dataUrl="door-access-report"
          localRows={rows}
          onLocalRefresh={runReport}
          columns={columns}
          rowKey={(row) => row.key}
          defaultSort={[{ propertyName: 'personNumberOnDevice', direction: 'asc' }]}
          emptyText={t('doorAccessReport.empty')}
        />
      )}
    </Card>
  );
}
