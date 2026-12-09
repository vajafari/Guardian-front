import { useEffect, useImperativeHandle, useRef, useState, type MouseEvent, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { HiChevronDown, HiChevronUp, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineRefresh } from 'react-icons/hi';
import { httpClient } from '../api/httpClient';
import { getStoredUser } from '../api/tokenStorage';
import { buildConditionString, buildGridViewQueryParams, type GridViewFilterGroup, type GridViewSortValue } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewResponse, GridViewRow } from '../types/gridView';
import { downloadBlob } from '../utils/reportExport';
import { getGridViewColumnFilter, getGridViewFilterConditions, getGridViewFilterError, type GridViewFilterDraft } from '../utils/gridViewFilters';
import { GridViewCellMenu, type GridViewCellMenuItem } from './GridViewCellMenu';
import { GridViewColumnSettings, type GridViewColumnPreferences } from './GridViewColumnSettings';
import { GridViewFilter } from './GridViewFilter';
import { Alert, Button, Spinner } from './ui';

export interface GridViewHandle {
  reload: () => void;
}

interface GridViewSelection<TRow extends object> {
  selectedKeys: ReadonlySet<string>;
  onChange: (keys: ReadonlySet<string>) => void;
  mode?: 'single' | 'multiple';
  isSelectable?: (row: TRow) => boolean;
}

interface GridViewExport {
  format: 'excel' | 'pdf';
  url: string;
  filename: string;
  method?: 'get' | 'post';
  includeVisibleColumns?: boolean;
  /** Backend field matching rowKey, if the endpoint can export selected rows. */
  selectedBy?: string;
}

export interface GridViewProps<TRow extends object> {
  dataUrl: string;
  method?: 'get' | 'post';
  columns: GridViewColumn<TRow>[];
  rowKey: (row: TRow) => string;
  itemsPerPage?: number;
  actions?: (row: TRow) => ReactNode;
  onRowClick?: (row: TRow) => void;
  onRowDoubleClick?: (row: TRow) => void;
  emptyText: string;
  /** Report parameters sent as JSON in Pa. */
  extraParams?: Record<string, string>;
  /** Conditions supplied by controls outside the column filter row. */
  externalFilters?: readonly GridViewFilterGroup[];
  defaultSort?: readonly GridViewSortValue[];
  toolbar?: ReactNode;
  selection?: GridViewSelection<TRow>;
  exports?: readonly GridViewExport[];
  cellMenu?: boolean | ((row: TRow, propertyName: string) => GridViewCellMenuItem[]);
  autoRefreshMs?: number;
  /** Override the per-user endpoint key when two views share an endpoint. */
  preferencesKey?: string;
  ref?: Ref<GridViewHandle>;
}

const FILTER_DEBOUNCE_MS = 400;
const DEFAULT_PAGE_SIZES = [10, 15, 20, 50, 100];
const EMPTY_FILTERS: Record<string, GridViewFilterDraft> = {};
const EMPTY_PREFERENCES: GridViewColumnPreferences = { order: [], hidden: [] };

function getStorageKey(key: string) {
  try {
    const userId = getStoredUser()?.userId;
    return userId && `guardian.gridView.${encodeURIComponent(userId)}.${encodeURIComponent(key)}`;
  } catch {
    return undefined;
  }
}

function readPreferences(key: string | undefined): GridViewColumnPreferences {
  if (!key) return EMPTY_PREFERENCES;
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!saved) return EMPTY_PREFERENCES;
    return {
      order: Array.isArray(saved.order) ? saved.order.filter((item: unknown) => typeof item === 'string') : [],
      hidden: Array.isArray(saved.hidden) ? saved.hidden.filter((item: unknown) => typeof item === 'string') : [],
      pageSize: DEFAULT_PAGE_SIZES.includes(saved.pageSize) ? saved.pageSize : undefined,
      sort: Array.isArray(saved.sort) ? saved.sort.filter((item: GridViewSortValue) =>
        item && typeof item.propertyName === 'string' && /^[\w.]+$/u.test(item.propertyName) &&
        (item.direction === 'asc' || item.direction === 'desc')) : undefined,
    };
  } catch {
    return EMPTY_PREFERENCES;
  }
}

function getColumnOrder<TRow extends object>(columns: GridViewColumn<TRow>[], order: string[]) {
  const byName = new Map(columns.map((column) => [column.propertyName, column]));
  return [...new Set([...order, ...byName.keys()])].flatMap((key) => byName.get(key) ?? []);
}

function getHeaderGroups<TRow extends object>(columns: GridViewColumn<TRow>[]) {
  const groups: { label?: string; start: string; count: number }[] = [];
  for (const column of columns) {
    const last = groups.at(-1);
    if (last && last.label === column.headerGroup) {
      last.count++;
    } else {
      groups.push({ label: column.headerGroup, start: column.propertyName, count: 1 });
    }
  }
  return groups;
}

export function GridView<TRow extends object = GridViewRow>(props: GridViewProps<TRow>) {
  const storageKey = getStorageKey(props.preferencesKey ?? props.dataUrl);
  return <GridViewContent key={`${props.dataUrl}:${storageKey ?? ''}`} {...props} storageKey={storageKey} />;
}

function GridViewContent<TRow extends object>({
  dataUrl, method = 'get', columns, rowKey, itemsPerPage = 15, actions, onRowClick, onRowDoubleClick, emptyText, extraParams,
  externalFilters = [], defaultSort = [], toolbar, selection, exports = [], cellMenu, autoRefreshMs, ref, storageKey,
}: GridViewProps<TRow> & { storageKey?: string }) {
  const { t, i18n } = useTranslation();
  const [filterDrafts, setFilterDrafts] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [preferences, setPreferences] = useState(() => readPreferences(storageKey));
  const [navigation, setNavigation] = useState({ criteria: '', page: 1 });
  const [reloadCounter, setReloadCounter] = useState(0);
  const [result, setResult] = useState<{ key: string; version: number; data: GridViewResponse<TRow> | null }>();
  const [exporting, setExporting] = useState<string>();
  const [actionError, setActionError] = useState<'exportError' | 'copyError'>();
  const [menu, setMenu] = useState<{ x: number; y: number; text: string; items: GridViewCellMenuItem[]; key: number }>();
  const downloadRequest = useRef<AbortController | null>(null);

  const orderedColumns = getColumnOrder(columns, preferences.order);
  const shownColumns = orderedColumns.filter((column) => !preferences.hidden.includes(column.propertyName));
  const visibleColumns = shownColumns.length ? shownColumns : orderedColumns;
  const sort = preferences.sort?.filter((item) => columns.some((column) => column.sortable && column.propertyName === item.propertyName))
    ?? defaultSort;
  const pageSize = preferences.pageSize ?? itemsPerPage;
  const draftError = columns.some((column) => getGridViewFilterError(column, filterDrafts[column.propertyName]));
  const activeFilters = columns.flatMap((column) => getGridViewFilterConditions(column, appliedFilters[column.propertyName]));
  const hasDrafts = Object.values(filterDrafts).some((draft) => draft.values.some(Boolean) || draft.operator);
  const hasInvalidExternalFilter = externalFilters.some((group) => {
    try {
      buildConditionString([group]);
      return false;
    } catch {
      return true;
    }
  });
  const query = buildGridViewQueryParams(hasInvalidExternalFilter ? [] : [...externalFilters, ...activeFilters], sort, 1, pageSize);
  const packedParams = extraParams ? JSON.stringify(extraParams) : undefined;
  const criteria = JSON.stringify([method, query, packedParams]);
  const requestedPage = navigation.criteria === criteria ? navigation.page : 1;
  const paramsKey = JSON.stringify({ ...query, P: requestedPage, Pa: packedParams });
  const data = result?.key === paramsKey && !hasInvalidExternalFilter ? result.data : undefined;
  const isLoading = !hasInvalidExternalFilter && (result?.key !== paramsKey || result.version !== reloadCounter);
  const hasError = !isLoading && data === null;
  const rows = data?.rows ?? [];
  const totalRows = data?.totalRows ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = data?.currentPage ?? requestedPage;
  const isRtl = i18n.dir() === 'rtl';

  useEffect(() => {
    if (draftError || filterDrafts === appliedFilters) return;
    const timer = setTimeout(() => setAppliedFilters(filterDrafts), FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [filterDrafts, appliedFilters, draftError]);

  useEffect(() => {
    if (hasInvalidExternalFilter) return;
    const controller = new AbortController();
    const params = JSON.parse(paramsKey);
    const request = method === 'post'
      ? httpClient.post<GridViewResponse<TRow>>(dataUrl, params, { signal: controller.signal })
      : httpClient.get<GridViewResponse<TRow>>(dataUrl, { params, signal: controller.signal });
    request.then(({ data: loaded }) => {
      if (!controller.signal.aborted) {
        const valid = Array.isArray(loaded?.rows) && Number.isFinite(loaded.totalRows) && Number.isFinite(loaded.currentPage);
        setResult({ key: paramsKey, version: reloadCounter, data: valid ? loaded : null });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key: paramsKey, version: reloadCounter, data: null });
    });
    return () => controller.abort();
  }, [dataUrl, hasInvalidExternalFilter, method, paramsKey, reloadCounter]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      // Preferences still work for the current page when browser storage is unavailable or full.
    }
  }, [preferences, storageKey]);

  useEffect(() => {
    if (!autoRefreshMs || autoRefreshMs < 1 || isLoading || hasInvalidExternalFilter) return;
    const timer = setTimeout(() => setReloadCounter((count) => count + 1), autoRefreshMs);
    return () => clearTimeout(timer);
  }, [autoRefreshMs, isLoading, hasInvalidExternalFilter, reloadCounter]);

  useEffect(() => () => downloadRequest.current?.abort(), []);

  const reload = () => setReloadCounter((count) => count + 1);
  useImperativeHandle(ref, () => ({ reload: () => setReloadCounter((count) => count + 1) }), []);

  const setPage = (nextPage: number) => {
    if (!Number.isFinite(nextPage)) return;
    setNavigation({ criteria, page: Math.min(totalPages, Math.max(1, Math.trunc(nextPage))) });
  };

  const toggleSort = (propertyName: string, additive: boolean) => {
    const active = sort.find((item) => item.propertyName === propertyName);
    const nextDirection = !active ? 'asc' : active.direction === 'asc' ? 'desc' : null;
    const setSort = (nextSort: GridViewSortValue[]) => setPreferences((current) => ({ ...current, sort: nextSort }));
    if (!additive) {
      setSort(nextDirection ? [{ propertyName, direction: nextDirection }] : []);
    } else if (active) {
      setSort(nextDirection
        ? sort.map((item) => item.propertyName === propertyName ? { ...item, direction: nextDirection } : item)
        : sort.filter((item) => item.propertyName !== propertyName));
    } else {
      setSort([...sort, { propertyName, direction: 'asc' }]);
    }
  };

  const clearFilters = () => {
    setFilterDrafts(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  };

  const toggleColumn = (propertyName: string) => {
    const hidden = orderedColumns.filter((column) => !visibleColumns.includes(column)).map((column) => column.propertyName);
    if (!hidden.includes(propertyName) && visibleColumns.length <= 1) return;
    setPreferences((current) => ({
      ...current,
      hidden: hidden.includes(propertyName) ? hidden.filter((key) => key !== propertyName) : [...hidden, propertyName],
    }));
  };

  const moveColumn = (propertyName: string, targetIndex: number) => {
    const keys = orderedColumns.map((column) => column.propertyName);
    const from = keys.indexOf(propertyName);
    if (from < 0 || targetIndex < 0 || targetIndex >= keys.length || from === targetIndex) return;
    keys.splice(from, 1);
    keys.splice(targetIndex, 0, propertyName);
    setPreferences((current) => ({ ...current, order: keys }));
  };

  const exportRows = async (option: GridViewExport, selectedOnly = false) => {
    if (downloadRequest.current) return;
    const controller = new AbortController();
    downloadRequest.current = controller;
    setExporting(selectedOnly ? `${option.format}-selected` : option.format);
    setActionError(undefined);
    try {
      const filters = option.includeVisibleColumns
        ? { Cols: visibleColumns.map((column) => column.propertyName).join(',') }
        : {};
      const params = { ...JSON.parse(paramsKey), ...filters, P: 1, I: 65535 };
      if (selectedOnly && option.selectedBy && selection) {
        params.C = buildConditionString([
          { propertyName: option.selectedBy, operator: 'contain', value: [...selection.selectedKeys].join(',') },
        ]);
      }
      const config = { responseType: 'blob' as const, signal: controller.signal, timeout: 600_000 };
      const { data: file } = await (option.method === 'post'
        ? httpClient.post<Blob>(option.url, params, config)
        : httpClient.get<Blob>(option.url, { ...config, params }));
      if (!controller.signal.aborted) downloadBlob(file, option.filename);
    } catch {
      if (!controller.signal.aborted) setActionError('exportError');
    } finally {
      downloadRequest.current = null;
      if (!controller.signal.aborted) setExporting(undefined);
    }
  };

  const canSelect = (row: TRow) => selection?.isSelectable?.(row) ?? true;
  const pageKeys = selection ? rows.filter(canSelect).map(rowKey) : [];
  const selectedOnPage = pageKeys.filter((key) => selection?.selectedKeys.has(key)).length;
  const isMultiSelect = selection && selection.mode !== 'single';
  const changeSelection = (keys: string[], checked: boolean) => {
    if (!selection) return;
    const next = new Set(selection.mode === 'single' ? [] : selection.selectedKeys);
    for (const key of keys) {
      if (checked) next.add(key);
      else next.delete(key);
    }
    selection.onChange(next);
  };

  const openCellMenu = (event: MouseEvent<HTMLTableCellElement>, row: TRow, propertyName: string) => {
    if (!cellMenu) return;
    event.preventDefault();
    setActionError(undefined);
    setMenu((previous) => ({
      x: event.clientX,
      y: event.clientY,
      text: event.currentTarget.innerText,
      items: typeof cellMenu === 'function' ? cellMenu(row, propertyName) : [],
      key: (previous?.key ?? 0) + 1,
    }));
  };

  const hasFilters = visibleColumns.some(getGridViewColumnFilter);
  const hasGroups = visibleColumns.some((column) => column.headerGroup);
  const colspan = visibleColumns.length + Number(Boolean(selection)) + Number(Boolean(actions));
  const showActions = Boolean(toolbar || exports.length || hasDrafts || selection?.selectedKeys.size);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {showActions && (
          <div className="flex flex-wrap items-center gap-2">
            {toolbar}
            {hasDrafts && <Button type="button" size="xs" variant="plain" onClick={clearFilters}>{t('gridView.clearFilters')}</Button>}
            {selection && selection.selectedKeys.size > 0 && (
              <>
                <span className="text-sm">{t('gridView.selectionCount', { count: selection.selectedKeys.size })}</span>
                <Button type="button" size="xs" variant="plain" onClick={() => selection.onChange(new Set())}>
                  {t('gridView.clearSelection')}
                </Button>
              </>
            )}
            {exports.flatMap((option) => {
              const label = t(`gridView.export.${option.format}`);
              return [
                <Button key={option.format} type="button" size="xs"
                  disabled={Boolean(exporting) || totalRows === 0 || isLoading || draftError || filterDrafts !== appliedFilters}
                  loading={exporting === option.format} onClick={() => void exportRows(option)}>{label}</Button>,
                ...(option.selectedBy && selection?.selectedKeys.size ? [
                  <Button key={`${option.format}-selected`} type="button" size="xs"
                    disabled={Boolean(exporting)} loading={exporting === `${option.format}-selected`}
                    onClick={() => void exportRows(option, true)}>
                    {t('gridView.exportSelected', { format: label })}
                  </Button>,
                ] : []),
              ];
            })}
          </div>
        )}
        <div className="ms-auto flex items-center gap-2">
          <Button type="button" size="xs" variant="plain" icon={<HiOutlineRefresh />}
            aria-label={t('gridView.refresh')} title={t('gridView.refresh')} disabled={isLoading || hasInvalidExternalFilter} onClick={reload} />
          {columns.length > 1 && (
            <GridViewColumnSettings columns={orderedColumns}
              hidden={orderedColumns.filter((column) => !visibleColumns.includes(column)).map((column) => column.propertyName)}
              onVisibilityChange={toggleColumn} onMove={moveColumn}
              onReset={() => setPreferences((current) => ({ ...current, hidden: [], order: [] }))} />
          )}
        </div>
      </div>
      {(hasError || hasInvalidExternalFilter || actionError) && (
        <Alert type="danger" className="mb-2">
          <div role="alert" className="flex items-center justify-between gap-4">
            <span>{t(hasError ? 'gridView.loadError' : hasInvalidExternalFilter ? 'gridView.invalidFilter' : `gridView.${actionError}`)}</span>
            {hasError && <Button type="button" size="xs" onClick={reload}>{t('gridView.retry')}</Button>}
          </div>
        </Alert>
      )}
      <div className="relative max-h-[65vh] overflow-auto" aria-busy={isLoading}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-white dark:bg-gray-800">
            {hasGroups && (
              <tr className="border-b border-gray-200 text-start dark:border-gray-700">
                {selection && <th />}
                {getHeaderGroups(visibleColumns).map((group) => (
                  <th key={group.start} scope={group.label ? 'colgroup' : undefined} colSpan={group.count} className="px-3 py-1 text-start">
                    {group.label}
                  </th>
                ))}
                {actions && <th />}
              </tr>
            )}
            <tr className="border-b border-gray-200 text-start dark:border-gray-700">
              {selection && (
                <th scope="col" className="px-3">
                  {isMultiSelect && (
                    <input type="checkbox" aria-label={t('gridView.selectPage')} disabled={pageKeys.length === 0 || isLoading}
                      ref={(input) => { if (input) input.indeterminate = selectedOnPage > 0 && selectedOnPage < pageKeys.length; }}
                      checked={pageKeys.length > 0 && selectedOnPage === pageKeys.length}
                      onChange={(event) => changeSelection(pageKeys, event.target.checked)} />
                  )}
                </th>
              )}
              {visibleColumns.map((column) => {
                const index = sort.findIndex((item) => item.propertyName === column.propertyName);
                const direction = index >= 0 ? sort[index].direction : undefined;
                return (
                  <th key={column.propertyName} scope="col"
                    aria-sort={index === 0 ? direction === 'asc' ? 'ascending' : 'descending' : undefined}
                    className={`px-3 py-2 text-start font-semibold text-gray-500 dark:text-gray-400 ${column.className ?? ''}`}>
                    {column.sortable ? (
                      <button type="button" className="inline-flex cursor-pointer items-center gap-1 text-start"
                        title={t('gridView.sortHelp')} onClick={(event) => toggleSort(column.propertyName, event.shiftKey)}>
                        {column.header}
                        {direction === 'asc' && <HiChevronUp aria-hidden="true" />}
                        {direction === 'desc' && <HiChevronDown aria-hidden="true" />}
                        {index >= 0 && sort.length > 1 && <span className="text-xs">{index + 1}</span>}
                      </button>
                    ) : column.header}
                  </th>
                );
              })}
              {actions && <th scope="col" />}
            </tr>
            {hasFilters && (
              <tr className="border-b border-gray-100 dark:border-gray-800">
                {selection && <td />}
                {visibleColumns.map((column) => (
                  <td key={column.propertyName} className="px-3 py-1.5 align-top">
                    <GridViewFilter column={column} value={filterDrafts[column.propertyName]}
                      onChange={(value) => setFilterDrafts((drafts) => ({ ...drafts, [column.propertyName]: value }))} />
                  </td>
                ))}
                {actions && <td />}
              </tr>
            )}
          </thead>
          <tbody>
            {isLoading && rows.length === 0 && <tr><td colSpan={colspan} className="py-6 text-center"><Spinner size={24} /></td></tr>}
            {!isLoading && data && rows.length === 0 && (
              <tr><td colSpan={colspan} className="py-6 text-center text-gray-500 dark:text-gray-400">{emptyText}</td></tr>
            )}
            {rows.map((row) => {
              const key = rowKey(row);
              const selected = selection?.selectedKeys.has(key);
              return (
                <tr key={key} tabIndex={onRowClick ? 0 : undefined}
                  onKeyDown={(event) => {
                    if (onRowClick && event.target === event.currentTarget && event.key === 'Enter') onRowClick(row);
                  }}
                  onClick={() => onRowClick?.(row)} onDoubleClick={() => onRowDoubleClick?.(row)}
                  className={`border-b border-gray-100 last:border-0 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-700/40 ${onRowClick || onRowDoubleClick ? 'cursor-pointer' : ''} ${selected ? 'bg-primary-subtle' : ''}`}>
                  {selection && (
                    <td className="px-3" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
                      <input type="checkbox" checked={selected} disabled={!canSelect(row) || isLoading}
                        aria-label={t('gridView.selectRow', { row: key })}
                        onChange={(event) => changeSelection([key], event.target.checked)} />
                    </td>
                  )}
                  {visibleColumns.map((column) => (
                    <td key={column.propertyName} className={`px-3 py-2 ${column.className ?? ''}`}
                      onContextMenu={cellMenu ? (event) => openCellMenu(event, row, column.propertyName) : undefined}>
                      {column.render ? column.render(row) : String((row as GridViewRow)[column.propertyName] ?? '—')}
                    </td>
                  ))}
                  {actions && (
                    <td className="px-3 py-2 text-end" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">{actions(row)}</div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {menu && (
        <GridViewCellMenu key={menu.key} x={menu.x} y={menu.y} text={menu.text} items={menu.items}
          onCopyError={() => setActionError('copyError')} />
      )}
      {totalRows > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500 dark:text-gray-400">
          <label className="flex items-center gap-2">
            <span>{t('gridView.totalRows', { count: totalRows })}</span>
            <select className="input w-auto px-2 py-1" aria-label={t('gridView.pageSize')} value={pageSize}
              onChange={(event) => setPreferences((current) => ({ ...current, pageSize: Number(event.target.value) }))}>
              {[...new Set([...DEFAULT_PAGE_SIZES, itemsPerPage])].sort((a, b) => a - b).map((size) => (
                <option key={size} value={size}>{t('gridView.rowsPerPage', { count: size })}</option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="xs" variant="plain" icon={isRtl ? <HiOutlineChevronRight /> : <HiOutlineChevronLeft />}
              aria-label={t('gridView.previousPage')} disabled={page <= 1 || isLoading} onClick={() => setPage(page - 1)} />
            <span>{t('gridView.pageOf', { page, totalPages })}</span>
            <Button type="button" size="xs" variant="plain" icon={isRtl ? <HiOutlineChevronLeft /> : <HiOutlineChevronRight />}
              aria-label={t('gridView.nextPage')} disabled={page >= totalPages || isLoading} onClick={() => setPage(page + 1)} />
            {totalPages > 1 && <GridViewPageJump key={page} page={page} totalPages={totalPages} onGo={setPage} />}
          </div>
        </div>
      )}
    </div>
  );
}

function GridViewPageJump({ page, totalPages, onGo }: { page: number; totalPages: number; onGo: (page: number) => void }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const go = () => {
    const value = inputRef.current?.valueAsNumber;
    if (value !== undefined) onGo(value);
  };
  return (
    <div className="flex items-center gap-1">
      <input ref={inputRef} className="input w-16 px-2 py-1" type="number" min={1} max={totalPages} defaultValue={page}
        aria-label={t('gridView.pageNumber')} onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            go();
          }
        }} />
      <Button type="button" size="xs" onClick={go}>{t('gridView.goToPage')}</Button>
    </div>
  );
}
