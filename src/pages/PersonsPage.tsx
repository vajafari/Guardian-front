import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { HiOutlineBan, HiOutlineCheck, HiOutlineEye, HiOutlinePencil, HiOutlinePlus } from 'react-icons/hi';
import { MdOutlinePunchClock } from 'react-icons/md';
import { HiOutlineMagnifyingGlass } from 'react-icons/hi2';
import { PERSON_ENDPOINTS } from '../api/config';
import type { GridViewFilterGroup } from '../api/gridViewProtocol';
import { searchPersonsByFullName, syncPerson } from '../api/personService';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { AddPersonDialog } from '../components/AddPersonDialog';
import { PersonActivateDialog } from '../components/PersonActivateDialog';
import { PersonInactivateDialog } from '../components/PersonInactivateDialog';
import { PersonSyncDialog, type PersonSyncRequest } from '../components/PersonSyncDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import type { PersonFullInfoWithDeviceGridRow } from '../types/person';
import { personGridSort } from '../utils/personGrid';
import { personDeviceGridColumns } from '../utils/personDeviceGrid';

type PersonStatus = 'active' | 'inactive' | 'all';
/** What the list keeps while the person's edit page is open (router state), so coming back restores the search. */
export interface PersonsListState {
  query: string;
  status: PersonStatus;
}
const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const SEARCH_DEBOUNCE_MS = 300;

export function PersonsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const listState = useLocation().state as PersonsListState | null;
  const { canEdit } = useMenuAccess();
  const canEditPersons = canEdit(menuCodesForPath('/persons'));
  const gridRef = useRef<GridViewHandle>(null);
  const [query, setQuery] = useState(listState?.query ?? '');
  const [status, setStatus] = useState<PersonStatus>(listState?.status ?? 'active');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [statusChange, setStatusChange] = useState<{ type: 'activate' | 'inactivate'; personId: string } | null>(null);
  const [personSync, setPersonSync] = useState<PersonSyncRequest | null>(null);
  const [searchVersion, setSearchVersion] = useState(0);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [lookup, setLookup] = useState<{ key: string; status: PersonStatus; ids: string[] | null }>();
  const normalizedQuery = query.trim();
  const lookupKey = JSON.stringify([normalizedQuery, status, searchVersion]);
  const isSearching = Boolean(normalizedQuery && lookup?.key !== lookupKey);
  const searchFailed = Boolean(normalizedQuery && lookup?.key === lookupKey && lookup.ids === null);

  useEffect(() => {
    if (!normalizedQuery) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      // Reuse full-name matching, then let the grid apply column filters and sorting to those matches.
      searchPersonsByFullName(normalizedQuery, { isActive: status === 'all' ? null : status === 'active', signal: controller.signal })
        .then((people) => {
          if (!controller.signal.aborted) setLookup({ key: lookupKey, status, ids: people.map((person) => person.id) });
        })
        .catch(() => {
          if (!controller.signal.aborted) setLookup({ key: lookupKey, status, ids: null });
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lookupKey, normalizedQuery, status]);

  const filters: GridViewFilterGroup[] = [];
  if (status !== 'all') filters.push({ propertyName: 'IsActive', operator: 'equal', value: status === 'active' ? '1' : '0' });
  if (normalizedQuery && lookup?.status === status && lookup.ids !== null) {
    filters.push(lookup.ids.length
      ? { propertyName: 'Id', operator: 'contain', value: lookup.ids.join(',') }
      : { propertyName: 'Id', operator: 'equal', value: EMPTY_ID });
  }

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1>{t('persons.title')}</h1>
        <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsAddOpen(true)}>
          {t('persons.addButton')}
        </Button>
      </div>

      {searchFailed && (
        <Alert type="danger" className="mb-3">
          <div className="flex items-center justify-between gap-3" role="alert">
            {t('persons.loadError')}
            <Button type="button" size="xs" onClick={() => setSearchVersion((n) => n + 1)}>{t('persons.retry')}</Button>
          </div>
        </Alert>
      )}

      <GridView
        ref={gridRef}
        dataUrl={PERSON_ENDPOINTS.gridFullInfoWithDevice}
        preferencesKey={PERSON_ENDPOINTS.gridView}
        profileKey="persons-full-info"
        rowKey={(row) => row.Id}
        emptyText={t('persons.empty')}
        externalFilters={filters}
        defaultSort={personGridSort}
        selection={{ selectedKeys, onChange: setSelectedKeys }}
        exports={[{ format: 'excel', url: PERSON_ENDPOINTS.gridFullInfoWithDeviceExcel, filename: 'people.xlsx', includeVisibleColumns: true, selectedBy: 'Id' }]}
        toolbar={(
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <label className="grid-view-search">
              <HiOutlineMagnifyingGlass aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)}
                aria-label={t('persons.searchPlaceholder')} placeholder={t('persons.searchPlaceholder')} />
              {isSearching && <Spinner size={15} />}
            </label>
            <select className="grid-view-field grid-view-select" aria-label={t('persons.fields.isActive')} value={status}
              onChange={(event) => setStatus(event.target.value as PersonStatus)}>
              <option value="active">{t('persons.activeOnly')}</option>
              <option value="inactive">{t('persons.inactiveOnly')}</option>
              <option value="all">{t('gridView.allValues')}</option>
            </select>
          </div>
        )}
        cellMenu
        columns={personDeviceGridColumns(t)}
        actions={(row: PersonFullInfoWithDeviceGridRow) => {
          const name = [row.FirstName, row.LastName].filter(Boolean).join(' ');
          // View-only users open the same page read-only.
          const openLabel = t(canEditPersons ? 'persons.actions.edit' : 'persons.actions.view', { name });
          const statusLabel = t(row.IsActive ? 'persons.actions.inactivate' : 'persons.actions.activate', { name });
          const syncLabel = t('persons.actions.sync', { name });
          return (
            <>
              <Button variant="plain" size="xs" icon={canEditPersons ? <HiOutlinePencil /> : <HiOutlineEye />}
                aria-label={openLabel} title={openLabel}
                onClick={() => navigate(`/persons/${row.Id}/edit`, { state: { query, status } satisfies PersonsListState })} />
              <Button variant="plain" size="xs" icon={<MdOutlinePunchClock />} aria-label={syncLabel} title={syncLabel}
                onClick={() => setPersonSync({ personName: name, request: syncPerson(row.Id) })} />
              <Button variant="plain" size="xs" icon={row.IsActive ? <HiOutlineBan /> : <HiOutlineCheck />}
                aria-label={statusLabel} title={statusLabel}
                onClick={() => setStatusChange({ type: row.IsActive ? 'inactivate' : 'activate', personId: row.Id })} />
            </>
          );
        }}
      />

      <PersonInactivateDialog isOpen={statusChange?.type === 'inactivate'} personId={statusChange?.personId ?? ''}
        onClose={() => setStatusChange(null)} onInactivated={() => gridRef.current?.reload()} />
      <PersonActivateDialog isOpen={statusChange?.type === 'activate'} personId={statusChange?.personId ?? ''}
        onClose={() => setStatusChange(null)} onActivated={() => gridRef.current?.reload()} />
      <PersonSyncDialog sync={personSync} onClose={() => setPersonSync(null)} />

      <AddPersonDialog isOpen={isAddOpen} onClose={() => setIsAddOpen(false)}
        onCreated={() => {
          if (normalizedQuery) setSearchVersion((n) => n + 1);
          gridRef.current?.reload();
        }} />
    </Card>
  );
}
