import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlinePlus } from 'react-icons/hi';
import { HiOutlineMagnifyingGlass } from 'react-icons/hi2';
import { PERSON_ENDPOINTS } from '../api/config';
import type { GridViewFilterGroup } from '../api/gridViewProtocol';
import { searchPersonsByFullName } from '../api/personService';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { AddPersonDialog } from '../components/AddPersonDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

interface PersonGridRow {
  Id: string;
  PersonNumberOnDevice: number;
  FirstName: string;
  LastName: string;
  NationalId: string;
  OtherUniqueIdentificationCode: string;
}

type PersonStatus = 'active' | 'inactive' | 'all';
const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const SEARCH_DEBOUNCE_MS = 300;

export function PersonsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<PersonStatus>('active');
  const [isAddOpen, setIsAddOpen] = useState(false);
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

      <GridView<PersonGridRow>
        ref={gridRef}
        dataUrl={PERSON_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        onRowClick={(row) => navigate(`/persons/${row.Id}`)}
        emptyText={t('persons.empty')}
        externalFilters={filters}
        defaultSort={[{ propertyName: 'PersonNumberOnDevice', direction: 'asc' }]}
        selection={{ selectedKeys, onChange: setSelectedKeys }}
        exports={[{ format: 'excel', url: PERSON_ENDPOINTS.gridExcel, filename: 'people.xlsx', includeVisibleColumns: true, selectedBy: 'Id' }]}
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
        columns={[
          { propertyName: 'PersonNumberOnDevice', header: t('persons.columns.personNumber'), sortable: true, filter: { type: 'numberRange' }, className: 'tabular-nums' },
          { propertyName: 'FirstName', header: t('persons.fields.firstName'), sortable: true, filterOperator: 'like', className: 'font-semibold' },
          { propertyName: 'LastName', header: t('persons.fields.lastName'), sortable: true, filterOperator: 'like', className: 'font-semibold' },
          { propertyName: 'NationalId', header: t('persons.columns.nationalId'), sortable: true, filterOperator: 'like', className: 'tabular-nums' },
          { propertyName: 'OtherUniqueIdentificationCode', header: t('persons.columns.otherId'), sortable: true, filterOperator: 'like' },
        ]}
      />

      <AddPersonDialog isOpen={isAddOpen} onClose={() => setIsAddOpen(false)}
        onCreated={() => {
          if (normalizedQuery) setSearchVersion((n) => n + 1);
          gridRef.current?.reload();
        }} />
    </Card>
  );
}
