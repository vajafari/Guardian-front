import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPersonLocationAccessReport } from '../api/personLocationAccessService';
import type { Location } from '../types/location';
import type { GridViewColumn } from '../types/gridView';
import type { PersonLocationSource } from '../types/personLocationAccess';
import { GridView } from './GridView';
import { LocationTreeSelect } from './LocationTreeSelect';
import { Alert, Button, Spinner } from './ui';

/** Access origins other than the manual (direct) one, which the tree above edits. */
const OTHER_SOURCES: PersonLocationSource[] = [2, 3, 5, 6];

interface OtherAccessRow {
  key: string;
  locationNumber: number;
  locationTitle: string;
  sourceType: PersonLocationSource;
  contract: string;
  contractStartDate: string | null;
  contractEndDate: string | null;
}

/**
 * The person's locations: the direct ones as a tree to check (saved with the person), and below it every location the person
 * reaches another way (contracts, elevator floors, cabinets, ...) as a grid to search and filter, without actions.
 * The grid is the saved state (Person/LocationAccessReport); it needs the location access report menu, and a saved person
 * (`personId` null: a new person).
 */
export function PersonLocationsTab({ personId, locations, locationsFailed, onRetryLocations, selectedIds, onChange, readOnly,
  canSeeOtherAccess, isDirty }: {
  personId: string | null;
  /** Every location (Location/GetAll); null while loading. */
  locations: Location[] | null;
  locationsFailed: boolean;
  onRetryLocations: () => void;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  readOnly: boolean;
  canSeeOtherAccess: boolean;
  /** The checked locations differ from the saved ones. */
  isDirty: boolean;
}) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<OtherAccessRow[] | null>(null);
  const [reportFailed, setReportFailed] = useState(false);

  const loadReport = async () => {
    if (personId === null) return;
    try {
      const result = await getPersonLocationAccessReport({ personIds: [personId] });
      setRows(result
        .filter((row) => row.sourceType !== 1)
        .map((row, index) => ({
          key: `${row.locationId}-${row.sourceType}-${row.contractId ?? ''}-${index}`,
          locationNumber: row.locationNumber,
          locationTitle: row.locationTitle,
          sourceType: row.sourceType,
          contract: [row.contractNumber, row.contractTitle].filter(Boolean).join(' — '),
          contractStartDate: row.contractStartDate,
          contractEndDate: row.contractEndDate,
        })));
      setReportFailed(false);
    } catch {
      setReportFailed(true);
    }
  };

  useEffect(() => {
    if (canSeeOtherAccess) loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSeeOtherAccess, personId]);

  const columns = useMemo<GridViewColumn<OtherAccessRow>[]>(() => [
    { propertyName: 'locationNumber', header: t('persons.locations.columns.locationNumber'), sortable: true, filter: { type: 'number' } },
    { propertyName: 'locationTitle', header: t('persons.locations.columns.locationTitle'), sortable: true, filter: { type: 'text' } },
    {
      propertyName: 'sourceType', header: t('persons.locations.columns.source'), sortable: true,
      filter: { type: 'select', options: OTHER_SOURCES.map((source) => ({ value: String(source), label: t(`locationAccessReport.sources.${source}`) })) },
      render: (row) => t(`locationAccessReport.sources.${row.sourceType}`),
    },
    { propertyName: 'contract', header: t('persons.locations.columns.contract'), sortable: true, filter: { type: 'text' }, render: (row) => row.contract || '—' },
    // Contract.StartDate / EndDate are SQL `date`: a date-only range filter.
    { propertyName: 'contractStartDate', header: t('persons.locations.columns.start'), sortable: true, dataType: 'date', filter: { type: 'dateRange' } },
    { propertyName: 'contractEndDate', header: t('persons.locations.columns.end'), sortable: true, dataType: 'date', filter: { type: 'dateRange' } },
  ], [t]);

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-1 text-base font-semibold">{t('persons.locations.directTitle')}</h2>
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
          {t(readOnly ? 'persons.locations.directHintReadOnly' : 'persons.locations.directHint')}
        </p>
        {isDirty && <Alert type="info" className="mb-3">{t('persons.locations.unsaved')}</Alert>}
        {locationsFailed ? (
          <Alert type="danger">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{t('persons.locations.loadError')}</span>
              <Button type="button" size="xs" onClick={onRetryLocations}>{t('persons.retry')}</Button>
            </div>
          </Alert>
        ) : !locations ? (
          <div className="flex justify-center py-8"><Spinner size={28} /></div>
        ) : locations.length === 0 ? (
          <p className="py-6 text-center text-gray-500 dark:text-gray-400">{t('persons.locations.noLocations')}</p>
        ) : (
          <fieldset disabled={readOnly} className="min-w-0 disabled:opacity-70">
            <LocationTreeSelect
              id="personDirectLocations"
              label={t('persons.locations.treeLabel')}
              locations={locations}
              selectedIds={selectedIds}
              onChange={onChange}
            />
          </fieldset>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-base font-semibold">{t('persons.locations.otherTitle')}</h2>
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('persons.locations.otherHint')}</p>
        {!canSeeOtherAccess ? (
          <Alert type="info">{t('persons.locations.otherNoAccess')}</Alert>
        ) : personId === null ? (
          <Alert type="info">{t('persons.locations.otherAfterSave')}</Alert>
        ) : reportFailed ? (
          <Alert type="danger">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{t('persons.locations.otherLoadError')}</span>
              <Button type="button" size="xs" onClick={() => { setReportFailed(false); setRows(null); loadReport(); }}>
                {t('persons.retry')}
              </Button>
            </div>
          </Alert>
        ) : !rows ? (
          <div className="flex justify-center py-8"><Spinner size={28} /></div>
        ) : (
          <GridView<OtherAccessRow>
            dataUrl="person-other-location-access"
            localRows={rows}
            onLocalRefresh={loadReport}
            columns={columns}
            rowKey={(row) => row.key}
            defaultSort={[{ propertyName: 'locationNumber', direction: 'asc' }]}
            emptyText={t('persons.locations.otherEmpty')}
          />
        )}
      </section>
    </div>
  );
}
