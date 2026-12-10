import { useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { HiOutlineExternalLink } from 'react-icons/hi';
import { HiOutlineMagnifyingGlass } from 'react-icons/hi2';
import { PERSON_ENDPOINTS } from '../api/config';
import { isGridViewFilterValueValid, type GridViewFilterGroup } from '../api/gridViewProtocol';
import { getLocationPeopleAccess, type LocationPeopleAccess } from '../api/locationService';
import { getPeopleFullInfoWithDevice, getPersonSummaries, searchPersonsByFullName } from '../api/personService';
import { GridProfileContext } from '../context/gridProfileContext';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import type { GridViewColumn } from '../types/gridView';
import type { Location, LocationPeopleChanges } from '../types/location';
import type { PersonFullInfoWithDeviceGridRow } from '../types/person';
import { readGridColumnLayout, type GridColumnLayout } from '../utils/gridProfile';
import { personDeviceGridColumns } from '../utils/personDeviceGrid';
import { personGridColumns, personGridSort, toPersonGridRow } from '../utils/personGrid';
import { GridView } from './GridView';
import { Alert, Button, Dialog, Spinner } from './ui';

type PersonStatus = 'active' | 'inactive' | 'all';
const EMPTY_ROWS: readonly PersonFullInfoWithDeviceGridRow[] = [];

interface LocationPeopleDialogProps {
  location: Location;
  draft?: LocationPeopleChanges;
  onClose: () => void;
  onConfirm?: (changes: LocationPeopleChanges) => void;
}

export function LocationPeopleDialog({ location, draft, onClose, onConfirm }: LocationPeopleDialogProps) {
  const { t } = useTranslation();
  const { canAccess } = useMenuAccess();
  const gridProfile = useContext(GridProfileContext);
  const canOpenPerson = canAccess(menuCodesForPath('/persons'));
  const editable = Boolean(onConfirm);
  const { id, title } = location;
  const [changes, setChanges] = useState<LocationPeopleChanges>(() => draft ?? { added: new Set(), removed: new Set() });
  const [status, setStatus] = useState<PersonStatus>('all');
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ revision: number; membership: LocationPeopleAccess; fallbackRows: PersonFullInfoWithDeviceGridRow[] }>();
  const [scopedResult, setScopedResult] = useState<{ key: string; rows: PersonFullInfoWithDeviceGridRow[] | null }>();
  const [failedRevision, setFailedRevision] = useState<number>();
  const [statusResult, setStatusResult] = useState<{ key: string; ids: ReadonlySet<string> | null }>();
  const statusKey = `${revision}:${status}`;
  const loadFailed = failedRevision === revision;
  const isLoading = result?.revision !== revision && !loadFailed;
  const filterSummaryStatus = !canOpenPerson && status !== 'all';
  const statusIsLoading = filterSummaryStatus && statusResult?.key !== statusKey;
  const statusFailed = filterSummaryStatus && statusResult?.key === statusKey && statusResult.ids === null;
  const useRemoteGrid = canOpenPerson && editable && !selectedOnly;

  useEffect(() => {
    const timer = setTimeout(() => setAppliedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      const membership = await getLocationPeopleAccess(id, signal);
      const fallbackRows: PersonFullInfoWithDeviceGridRow[] = [];
      if (!canOpenPerson) {
        const ids = [...new Set([...membership.directIds, ...membership.contractIds])];
        const [members, directory] = await Promise.all([
          getPersonSummaries(ids, signal),
          editable ? searchPersonsByFullName('', { itemsPerPage: 0, isActive: null, signal }) : [],
        ]);
        const people = new Map(directory.map((person) => [person.id, person]));
        for (const person of members) people.set(person.id, person);
        for (const person of people.values()) fallbackRows.push({ ...toPersonGridRow(person) });
      }
      if (!signal.aborted) setResult({ revision, membership, fallbackRows });
    };
    void load().catch(() => {
      if (!signal.aborted) setFailedRevision(revision);
    });
    return () => controller.abort();
  }, [canOpenPerson, editable, id, revision]);

  useEffect(() => {
    if (!filterSummaryStatus) return;
    const controller = new AbortController();
    const { signal } = controller;
    searchPersonsByFullName('', { itemsPerPage: 0, isActive: status === 'active', signal })
      .then((people) => {
        if (!signal.aborted) setStatusResult({ key: statusKey, ids: new Set(people.map(({ id: personId }) => personId)) });
      })
      .catch(() => {
        if (!signal.aborted) setStatusResult({ key: statusKey, ids: null });
      });
    return () => controller.abort();
  }, [filterSummaryStatus, status, statusKey]);

  const directIds = result?.membership.directIds;
  const selectedKeys = useMemo(() => {
    const selected = new Set(directIds);
    for (const personId of changes.removed) selected.delete(personId);
    for (const personId of changes.added) selected.add(personId);
    return selected;
  }, [changes, directIds]);

  const contractIds = result?.membership.contractIds;
  const scopeQuery = useMemo(() => {
    if (!canOpenPerson || useRemoteGrid || !result) return undefined;
    return JSON.stringify([...new Set([...selectedKeys, ...result.membership.directIds, ...result.membership.contractIds])].sort());
  }, [canOpenPerson, result, selectedKeys, useRemoteGrid]);
  const scopeKey = scopeQuery === undefined ? undefined : `${revision}:${scopeQuery}`;
  const scopedLoading = scopeKey !== undefined && scopedResult?.key !== scopeKey;
  const scopedFailed = scopeKey !== undefined && scopedResult?.key === scopeKey && scopedResult.rows === null;

  useEffect(() => {
    if (scopeQuery === undefined || scopeKey === undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    const ids: string[] = JSON.parse(scopeQuery);
    getPeopleFullInfoWithDevice(ids, signal)
      .then((rows) => {
        if (!signal.aborted) setScopedResult({ key: scopeKey, rows });
      })
      .catch(() => {
        if (!signal.aborted) setScopedResult({ key: scopeKey, rows: null });
      });
    return () => controller.abort();
  }, [scopeKey, scopeQuery]);

  const updateSelection = (keys: ReadonlySet<string>) => {
    if (!directIds) return;
    setChanges({
      added: new Set([...keys].filter((personId) => !directIds.has(personId))),
      removed: new Set([...directIds].filter((personId) => !keys.has(personId))),
    });
  };

  const accessSource = (personId: string) => {
    const isDirect = selectedKeys.has(personId);
    const isContract = contractIds?.has(personId);
    if (isDirect && isContract) return t('locations.people.directAndContract');
    if (isDirect) return t('locations.people.direct');
    if (isContract) return t('locations.people.contract');
    return '';
  };
  const matchingIds = filterSummaryStatus && statusResult?.key === statusKey ? statusResult.ids : undefined;
  const scopedRows = scopedResult?.key === scopeKey ? scopedResult?.rows : undefined;
  const localRows = canOpenPerson ? scopedRows ?? EMPTY_ROWS : result?.fallbackRows ?? EMPTY_ROWS;
  const rows = useRemoteGrid ? undefined : localRows
    .filter(({ Id }) => (!selectedOnly || selectedKeys.has(Id)) && (!matchingIds || matchingIds.has(Id)))
    .map((row) => ({ ...row, AccessSource: accessSource(row.Id) }));

  const personColumns: GridViewColumn<PersonFullInfoWithDeviceGridRow>[] = canOpenPerson ? personDeviceGridColumns(t) : personGridColumns(t);
  const columns = personColumns.filter(({ propertyName }) => propertyName !== 'NationalId' && propertyName !== 'OtherUniqueIdentificationCode');
  columns.splice(3, 0, { propertyName: 'AccessSource', header: t('locations.people.source'), render: (row) => accessSource(row.Id) });
  const stateKey = canOpenPerson ? 'location-people-full-info' : 'location-people-members';
  const columnNames = columns.map(({ propertyName }) => propertyName);
  const columnLayout = gridProfile?.profile ? {
    value: readGridColumnLayout(gridProfile.profile, stateKey, columnNames),
    onChange: (layout: GridColumnLayout) => gridProfile.updateLayout(stateKey, columnNames, layout),
  } : undefined;
  const profileLoading = gridProfile !== null && gridProfile.profile === undefined;

  const filters: GridViewFilterGroup[] = appliedQuery.split(/\s+/u).filter(Boolean).map((value) => [
    { propertyName: 'FirstName', operator: 'like', value },
    { propertyName: 'LastName', operator: 'like', value },
  ]);
  if (canOpenPerson && status !== 'all') filters.push({ propertyName: 'IsActive', operator: 'equal', value: status === 'active' ? '1' : '0' });
  const reload = () => setRevision((value) => value + 1);
  const busy = isLoading || statusIsLoading || scopedLoading || profileLoading;

  return (
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={1440} overlayClassName="overflow-y-auto"
      className="max-w-[calc(100vw-1rem)]" contentLabel={t('locations.people.title', { title })}>
      <h4 className="mb-3 pe-10">{t('locations.people.title', { title })}</h4>
      {editable && <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">{t('locations.people.selectionHint')}</p>}
      {busy && <div className="flex justify-center py-4" aria-busy="true"><Spinner size={24} /></div>}
      {(loadFailed || statusFailed || scopedFailed) && (
        <Alert type="danger" className="mb-3">
          <div className="flex items-center justify-between gap-3">
            {t('locations.people.loadError')}
            <Button type="button" size="xs" onClick={reload}>{t('locations.retry')}</Button>
          </div>
        </Alert>
      )}
      {gridProfile && (gridProfile.profile === null || gridProfile.saveFailed) && (
        <Alert type="danger" className="mb-3">
          <div className="flex items-center justify-between gap-3" role="alert">
            {t(gridProfile.saveFailed ? 'locations.people.layoutSaveError' : 'locations.people.layoutLoadError')}
            <Button type="button" size="xs" onClick={gridProfile.saveFailed ? gridProfile.retrySave : gridProfile.retryLoad}>
              {t('locations.retry')}
            </Button>
          </div>
        </Alert>
      )}
      {result && !profileLoading && (
        <div inert={busy || loadFailed} className={busy || loadFailed ? 'opacity-60' : undefined}>
          <GridView<PersonFullInfoWithDeviceGridRow>
            dataUrl={canOpenPerson ? PERSON_ENDPOINTS.gridFullInfoWithDevice : 'location-people'}
            localRows={rows}
            onLocalRefresh={reload}
            preferencesKey={stateKey}
            columnLayout={columnLayout}
            columns={columns}
            rowKey={(row) => row.Id}
            defaultSort={personGridSort}
            externalFilters={filters}
            emptyText={t(editable ? 'persons.empty' : 'locations.people.empty')}
            cellMenu
            selection={editable ? { selectedKeys, onChange: updateSelection } : undefined}
            exports={editable ? undefined : [{ format: 'excel', filename: 'location-people.xml' }]}
            actions={canOpenPerson ? (row) => (
              <Link to={`/persons/${row.Id}`} target="_blank" rel="noopener noreferrer"
                className="grid-view-control grid-view-control-icon"
                aria-label={t('locations.people.openPerson')} title={t('locations.people.openPerson')}>
                <HiOutlineExternalLink aria-hidden="true" />
              </Link>
            ) : undefined}
            toolbar={(
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <label className="grid-view-search">
                  <HiOutlineMagnifyingGlass aria-hidden="true" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} aria-invalid={!isGridViewFilterValueValid(query)}
                    aria-label={t('persons.searchPlaceholder')} placeholder={t('persons.searchPlaceholder')} />
                </label>
                <select className="grid-view-field grid-view-select" aria-label={t('persons.fields.isActive')} value={status}
                  onChange={(event) => setStatus(event.target.value as PersonStatus)}>
                  <option value="all">{t('gridView.allValues')}</option>
                  <option value="active">{t('persons.activeOnly')}</option>
                  <option value="inactive">{t('persons.inactiveOnly')}</option>
                </select>
                {editable && (
                  <label className="grid-view-control">
                    <input type="checkbox" className="grid-view-checkbox" checked={selectedOnly}
                      onChange={(event) => setSelectedOnly(event.target.checked)} />
                    {t('locations.people.selectedOnly')}
                  </label>
                )}
              </div>
            )}
          />
        </div>
      )}
      {onConfirm && (
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="button" variant="solid" disabled={!result || isLoading || loadFailed} onClick={() => onConfirm(changes)}>
            {t('common.confirmTitle')}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
