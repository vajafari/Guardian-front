import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineMagnifyingGlass } from 'react-icons/hi2';
import { PERSON_ENDPOINTS } from '../api/config';
import { isGridViewFilterValueValid, type GridViewFilterGroup } from '../api/gridViewProtocol';
import { getPeopleFullInfoWithDevice, getPersonSummaries, searchPersonsByFullName } from '../api/personService';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import type { PersonFullInfoWithDeviceGridRow } from '../types/person';
import { personDeviceGridColumns } from '../utils/personDeviceGrid';
import { personGridColumns, personGridSort, toPersonGridRow } from '../utils/personGrid';
import { GridView } from './GridView';
import { Alert, Button, Dialog, Spinner } from './ui';

export interface PersonPickerDialogProps {
  title: string;
  /** single: one person (a radio per row; a double click chooses and confirms); multiple: any number. */
  mode: 'single' | 'multiple';
  /** The people already chosen in the parent form: they open ticked. */
  selectedIds: readonly string[];
  /** Only active people are offered (people already chosen stay chosen). Default true. */
  activeOnly?: boolean;
  /** People that cannot be chosen here (e.g. already in the parent's list): shown, but not selectable. */
  disabledIds?: readonly string[];
  /** Saved column layout of this picker (`<key>-full-info` / `<key>-summary` in the user's profile). */
  profileKey?: string;
  onClose: () => void;
  onConfirm: (personIds: string[]) => void;
}

interface PeopleResult {
  ids: ReadonlySet<string> | null;
  revision: number;
  fullInfo: boolean;
  rows: PersonFullInfoWithDeviceGridRow[] | null;
}

/** Everyone the user may see (summary only), plus the chosen people even when they are inactive. */
async function loadPeopleDirectory(personIds: readonly string[], activeOnly: boolean, signal: AbortSignal): Promise<PersonFullInfoWithDeviceGridRow[]> {
  const [directory, assigned] = await Promise.all([
    searchPersonsByFullName('', { itemsPerPage: 0, isActive: activeOnly ? true : null, signal }),
    getPersonSummaries(personIds, signal),
  ]);
  const people = new Map(directory.map((person) => [person.id, person]));
  for (const person of assigned) people.set(person.id, person);
  return [...people.values()].map((person) => ({ ...toPersonGridRow(person) }));
}

/**
 * Chooses people on a grid, in single or multiple mode. With the persons menu the full person grid is used (server paging,
 * the persons page's columns); without it, a summary list of everyone the user may see. «Selected only» shows the chosen
 * people. The parent keeps the chosen ids: they open ticked each time, in add and edit mode alike.
 */
export function PersonPickerDialog({
  title, mode, selectedIds, activeOnly = true, disabledIds = [], profileKey = 'person-picker', onClose, onConfirm,
}: PersonPickerDialogProps) {
  const { t } = useTranslation();
  const { canAccess } = useMenuAccess();
  const fullInfo = canAccess(menuCodesForPath('/persons'));
  // The chosen ids as the dialog opened (the parent builds a new array on each render).
  const [openedWithIds] = useState(selectedIds);
  const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set(selectedIds));
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [scopedIds, setScopedIds] = useState<ReadonlySet<string> | null>(null);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<PeopleResult>();
  const remote = fullInfo && !selectedOnly;
  const scope = fullInfo ? scopedIds : null;
  const currentResult = result?.ids === scope && result.revision === revision && result.fullInfo === fullInfo ? result : undefined;
  const loading = !remote && !currentResult;
  const failed = !remote && currentResult?.rows === null;
  const disabled = new Set(disabledIds);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (remote) return;
    const controller = new AbortController();
    const { signal } = controller;
    const request = fullInfo ? getPeopleFullInfoWithDevice([...(scope ?? [])], signal) : loadPeopleDirectory(openedWithIds, activeOnly, signal);
    request.then((rows) => {
      if (!signal.aborted) setResult({ ids: scope, revision, fullInfo, rows });
    }).catch(() => {
      if (!signal.aborted) setResult({ ids: scope, revision, fullInfo, rows: null });
    });
    return () => controller.abort();
  }, [activeOnly, fullInfo, openedWithIds, remote, revision, scope]);

  const filters: GridViewFilterGroup[] = appliedQuery.split(/\s+/u).filter(Boolean).map((value) => [
    { propertyName: 'FirstName', operator: 'like', value },
    { propertyName: 'LastName', operator: 'like', value },
  ]);
  if (remote && activeOnly) filters.push({ propertyName: 'IsActive', operator: 'equal', value: '1' });
  const rows = currentResult?.rows ?? [];
  const reload = () => setRevision((value) => value + 1);
  const confirm = (ids: Iterable<string>) => onConfirm([...ids]);

  return (
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={1440} overlayClassName="overflow-y-auto"
      className="max-w-[calc(100vw-1rem)]" contentLabel={title}>
      <h4 className="mb-1 pe-10">{title}</h4>
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
        {t(mode === 'single' ? 'personPicker.singleHint' : 'personPicker.multipleHint')}
      </p>
      {loading && <div className="flex justify-center py-4" aria-busy="true"><Spinner size={24} /></div>}
      {failed && (
        <Alert type="danger" className="mb-3">
          <div className="flex items-center justify-between gap-3" role="alert">
            {t('persons.loadError')}
            <Button type="button" size="xs" onClick={reload}>{t('persons.retry')}</Button>
          </div>
        </Alert>
      )}
      <GridView<PersonFullInfoWithDeviceGridRow>
        dataUrl={fullInfo ? PERSON_ENDPOINTS.gridFullInfoWithDevice : profileKey}
        localRows={remote ? undefined : selectedOnly ? rows.filter(({ Id }) => selection.has(Id)) : rows}
        onLocalRefresh={reload}
        profileKey={`${profileKey}-${fullInfo ? 'full-info' : 'summary'}`}
        rowKey={(row) => row.Id}
        columns={fullInfo ? personDeviceGridColumns(t) : personGridColumns(t)}
        defaultSort={personGridSort}
        externalFilters={filters}
        emptyText={t(loading ? 'persons.loading' : 'persons.empty')}
        selection={{ selectedKeys: selection, onChange: setSelection, mode, isSelectable: (row) => !disabled.has(row.Id) }}
        onRowDoubleClick={mode === 'single' ? (row) => { if (!disabled.has(row.Id)) confirm([row.Id]); } : undefined}
        cellMenu
        toolbar={(
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <label className="grid-view-search">
              <HiOutlineMagnifyingGlass aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} aria-invalid={!isGridViewFilterValueValid(query)}
                aria-label={t('persons.searchPlaceholder')} placeholder={t('persons.searchPlaceholder')} />
            </label>
            <label className="grid-view-control">
              <input type="checkbox" className="grid-view-checkbox" checked={selectedOnly} onChange={(event) => {
                const checked = event.target.checked;
                setSelectedOnly(checked);
                setScopedIds(checked && fullInfo ? selection : null);
              }} />
              {t('locations.people.selectedOnly')}
            </label>
          </div>
        )}
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="button" variant="solid" disabled={loading || failed} onClick={() => confirm(selection)}>
          {t('common.confirmTitle')}
        </Button>
      </div>
    </Dialog>
  );
}
