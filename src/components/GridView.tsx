import { useContext, useEffect, useId, useImperativeHandle, useRef, useState, type MouseEvent, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { HiChevronDown, HiChevronUp, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineRefresh } from 'react-icons/hi';
import { HiArrowsUpDown, HiOutlineArrowDownTray, HiOutlineFunnel, HiOutlineTableCells, HiOutlineXMark } from 'react-icons/hi2';
import { httpClient } from '../api/httpClient';
import { getStoredUser } from '../api/tokenStorage';
import { buildConditionString, buildGridViewQueryParams, type GridViewFilterGroup, type GridViewSortValue } from '../api/gridViewProtocol';
import { GridProfileContext } from '../context/gridProfileContext';
import type { GridViewColumn, GridViewResponse, GridViewRow } from '../types/gridView';
import { isolateLtr, todayIsoDate } from '../utils/dateTime';
import { downloadBlob } from '../utils/reportExport';
import { readGridColumnLayout, type GridColumnLayout } from '../utils/gridProfile';
import { gridCellValue, localGridCsv, localGridExcel, queryLocalGrid } from '../utils/localGridView';
import {
  getGridViewColumnFilter, getGridViewFilterConditions, getGridViewFilterError, isSameFilterDraft, isTextFilterColumn,
  type GridViewFilterDraft,
} from '../utils/gridViewFilters';
import { GridViewCellMenu, type GridViewCellMenuItem } from './GridViewCellMenu';
import { GridViewColumnSettings, type GridViewColumnPreferences } from './GridViewColumnSettings';
import { GridViewFilter } from './GridViewFilter';
import { Alert, Button, Spinner } from './ui';

export interface GridViewHandle {
  reload: () => void;
}

interface GridViewSelection<TRow extends object> {
  selectedKeys: ReadonlySet<string>;
  /** `added`: the rows (of the current page) that were just ticked, for a picker that needs more than the key. */
  onChange: (keys: ReadonlySet<string>, added: TRow[]) => void;
  /** single: a radio per row, and a click on a row chooses it too. */
  mode?: 'single' | 'multiple';
  isSelectable?: (row: TRow) => boolean;
}

interface GridViewExport {
  format: 'excel' | 'csv' | 'pdf';
  url?: string;
  filename: string;
  method?: 'get' | 'post';
  includeVisibleColumns?: boolean;
  /** Backend field matching rowKey, if the endpoint can export selected rows. */
  selectedBy?: string;
}

export interface GridViewProps<TRow extends object> {
  dataUrl: string;
  localRows?: readonly TRow[];
  onLocalRefresh?: () => void;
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
  /** Persist column layout in the signed-in user's profile under this state key. */
  profileKey?: string;
  /** The page keeps the column layout itself, among its own settings. */
  columnLayout?: { value?: GridColumnLayout; onChange: (layout: GridColumnLayout) => void };
  /** Extra classes of a row, for example a tone by its status. */
  rowClassName?: (row: TRow) => string;
  ref?: Ref<GridViewHandle>;
}

const FILTER_DEBOUNCE_MS = 400;
/** Rows per request when an export reads every row of the current filter from the grid's own endpoint. */
const EXPORT_PAGE_SIZE = 2000;
const BUILT_IN_EXPORT_FORMATS = ['excel', 'csv'] as const;

/** A file name for a built-in export: the grid's endpoint (or local key) and today's date. */
function exportFileName(dataUrl: string, format: 'excel' | 'csv') {
  const name = dataUrl.replace(/^\/api\/[a-z]+\//u, '').replace(/\/GridViewData$/u, '').replaceAll('/', '-') || 'grid';
  return `${name}-${todayIsoDate()}.${format === 'excel' ? 'xml' : 'csv'}`;
}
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
  const { t } = useTranslation();
  const sessionProfile = useContext(GridProfileContext);
  const { profileKey } = props;
  const gridProfile = profileKey ? sessionProfile : null;
  const storageKey = getStorageKey(props.preferencesKey ?? profileKey ?? props.dataUrl);
  if (gridProfile && gridProfile.profile === undefined) {
    return <div className="flex justify-center py-4" aria-busy="true"><Spinner size={24} /></div>;
  }
  const names = props.columns.map(({ propertyName }) => propertyName);
  const columnLayout = props.columnLayout ?? (profileKey && gridProfile?.profile ? {
    value: readGridColumnLayout(gridProfile.profile, profileKey, names),
    onChange: (layout: GridColumnLayout) => gridProfile.updateLayout(profileKey, names, layout),
  } : undefined);

  return (
    <>
      {gridProfile && (gridProfile.profile === null || gridProfile.saveFailed) && (
        <Alert type="danger" className="mb-3">
          <div className="flex items-center justify-between gap-3" role="alert">
            {t(gridProfile.saveFailed ? 'gridView.layoutSaveError' : 'gridView.layoutLoadError')}
            <Button type="button" size="xs" onClick={gridProfile.saveFailed ? gridProfile.retrySave : gridProfile.retryLoad}>
              {t('gridView.retry')}
            </Button>
          </div>
        </Alert>
      )}
      <GridViewContent key={`${props.dataUrl}:${storageKey ?? ''}`} {...props} storageKey={storageKey} columnLayout={columnLayout} />
    </>
  );
}

interface GridViewContentProps<TRow extends object> extends GridViewProps<TRow> {
  storageKey?: string;
}

function GridViewContent<TRow extends object>({
  dataUrl, localRows, onLocalRefresh, method = 'get', columns, rowKey, itemsPerPage = 15, actions, onRowClick, onRowDoubleClick, emptyText, extraParams,
  externalFilters = [], defaultSort = [], toolbar, selection, exports: ownExports = [], cellMenu, autoRefreshMs, ref, storageKey, columnLayout, rowClassName,
}: GridViewContentProps<TRow>) {
  const radioName = useId();
  // Every grid exports Excel and CSV: a grid's own export of a format (a backend file) is used, else the grid builds the file
  // from every row of the current filter and sort, with the visible columns as shown.
  const exports: GridViewExport[] = [
    ...ownExports,
    ...BUILT_IN_EXPORT_FORMATS.filter((format) => !ownExports.some((option) => option.format === format))
      .map((format) => ({ format, filename: exportFileName(dataUrl, format) })),
  ];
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
  const scrollRef = useRef<HTMLDivElement>(null);

  const layout = columnLayout?.value ?? preferences;
  const orderedColumns = getColumnOrder(columns, layout.order);
  const shownColumns = orderedColumns.filter((column) => !layout.hidden.includes(column.propertyName));
  const visibleColumns = shownColumns.length ? shownColumns : orderedColumns;
  const exportedColumns = visibleColumns.filter((column) => !column.screenOnly);
  const sort = preferences.sort?.filter((item) => columns.some((column) => column.sortable && column.propertyName === item.propertyName))
    ?? defaultSort;
  const pageSize = preferences.pageSize ?? itemsPerPage;
  const draftError = columns.some((column) => getGridViewFilterError(column, filterDrafts[column.propertyName]));
  // Typed in a text field and not searched yet (Enter), or waiting for the short pause of a number, a date or a yes/no filter.
  const hasPendingFilters = Object.keys(filterDrafts).some((name) => !isSameFilterDraft(filterDrafts[name], appliedFilters[name]));
  const textFilterNames = columns.filter(isTextFilterColumn).map(({ propertyName }) => propertyName).join(',');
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
  const isLocal = localRows !== undefined;
  const filteredLocalRows = localRows && !hasInvalidExternalFilter
    ? queryLocalGrid(localRows, [...externalFilters, ...activeFilters], sort, i18n.resolvedLanguage)
    : undefined;
  const data = result?.key === paramsKey && !hasInvalidExternalFilter ? result.data : undefined;
  const isLoading = !isLocal && !hasInvalidExternalFilter && (result?.key !== paramsKey || result.version !== reloadCounter);
  const hasError = !isLocal && !isLoading && data === null;
  const totalRows = filteredLocalRows?.length ?? data?.totalRows ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = isLocal ? Math.min(requestedPage, totalPages) : data?.currentPage ?? requestedPage;
  const rows = filteredLocalRows?.slice((page - 1) * pageSize, page * pageSize) ?? data?.rows ?? [];
  const isRtl = i18n.dir() === 'rtl';
  const numberFormat = new Intl.NumberFormat(i18n.resolvedLanguage);
  // A date-time cell reads date first, then time, in right-to-left languages too (Excel gets the plain text).
  const cellText = (column: GridViewColumn<TRow>, row: TRow) => {
    const text = String(gridCellValue(column, row, i18n.resolvedLanguage) ?? '—');
    return column.dataType === 'dateTime' ? isolateLtr(text) : text;
  };

  // The empty / loading message stays in the visible part of a wide table: it is as wide as the scroll box shows.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => box.style.setProperty('--grid-view-visible-width', `${box.clientWidth}px`));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // A text is searched when Enter is pressed and the ticks of a list when the user applies them (submitFilters), so a search costs one
  // query and not one per character or tick. The other filters (dates, numbers, yes/no) apply after a short pause.
  useEffect(() => {
    if (draftError) return;
    const textNames = new Set(textFilterNames.split(','));
    const names = Object.keys(filterDrafts)
      .filter((name) => !textNames.has(name) && !isSameFilterDraft(filterDrafts[name], appliedFilters[name]));
    if (!names.length) return;
    const timer = setTimeout(() => {
      setAppliedFilters((applied) => ({ ...applied, ...Object.fromEntries(names.map((name) => [name, filterDrafts[name]])) }));
    }, FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [filterDrafts, appliedFilters, draftError, textFilterNames]);

  useEffect(() => {
    if (isLocal || hasInvalidExternalFilter) return;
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
  }, [dataUrl, hasInvalidExternalFilter, isLocal, method, paramsKey, reloadCounter]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      // Preferences still work for the current page when browser storage is unavailable or full.
    }
  }, [preferences, storageKey]);

  useEffect(() => {
    if (isLocal || !autoRefreshMs || autoRefreshMs < 1 || isLoading || hasInvalidExternalFilter) return;
    const timer = setTimeout(() => setReloadCounter((count) => count + 1), autoRefreshMs);
    return () => clearTimeout(timer);
  }, [autoRefreshMs, isLoading, hasInvalidExternalFilter, isLocal, reloadCounter]);

  useEffect(() => () => downloadRequest.current?.abort(), []);

  const reload = () => {
    if (isLocal) onLocalRefresh?.();
    else setReloadCounter((count) => count + 1);
  };
  useImperativeHandle(ref, () => ({ reload }));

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

  /** Searches with everything in the filter row: Enter in a text filter, or a new operator of one or the applied choice of a list (`changed`). */
  const submitFilters = (changed?: { propertyName: string; value: GridViewFilterDraft }) => {
    const next = changed ? { ...filterDrafts, [changed.propertyName]: changed.value } : filterDrafts;
    setFilterDrafts(next);
    if (!columns.some((column) => getGridViewFilterError(column, next[column.propertyName]))) setAppliedFilters(next);
  };

  const updateColumnLayout = (next: GridColumnLayout) => {
    if (columnLayout) columnLayout.onChange(next);
    else setPreferences((current) => ({ ...current, ...next }));
  };

  const toggleColumn = (propertyName: string) => {
    const hidden = orderedColumns.filter((column) => !visibleColumns.includes(column)).map((column) => column.propertyName);
    if (!hidden.includes(propertyName) && visibleColumns.length <= 1) return;
    updateColumnLayout({
      order: layout.order,
      hidden: hidden.includes(propertyName) ? hidden.filter((key) => key !== propertyName) : [...hidden, propertyName],
    });
  };

  const moveColumn = (propertyName: string, targetIndex: number) => {
    const keys = orderedColumns.map((column) => column.propertyName);
    const from = keys.indexOf(propertyName);
    if (from < 0 || targetIndex < 0 || targetIndex >= keys.length || from === targetIndex) return;
    keys.splice(from, 1);
    keys.splice(targetIndex, 0, propertyName);
    updateColumnLayout({ order: keys, hidden: layout.hidden });
  };

  /** Every row of the current filter and sort, read from the grid's endpoint page by page. */
  const readAllRows = async (signal: AbortSignal) => {
    const all: TRow[] = [];
    for (let pageNumber = 1; ; pageNumber += 1) {
      const params = { ...JSON.parse(paramsKey), P: pageNumber, I: EXPORT_PAGE_SIZE };
      const { data: loaded } = await (method === 'post'
        ? httpClient.post<GridViewResponse<TRow>>(dataUrl, params, { signal })
        : httpClient.get<GridViewResponse<TRow>>(dataUrl, { params, signal }));
      if (!Array.isArray(loaded?.rows)) throw new Error('Invalid grid response');
      all.push(...loaded.rows);
      if (loaded.rows.length < EXPORT_PAGE_SIZE || all.length >= loaded.totalRows) return all;
    }
  };

  const exportRows = async (option: GridViewExport, selectedOnly = false) => {
    if (downloadRequest.current) return;
    const controller = new AbortController();
    downloadRequest.current = controller;
    setExporting(selectedOnly ? `${option.format}-selected` : option.format);
    setActionError(undefined);
    try {
      if (!option.url && (option.format === 'excel' || option.format === 'csv')) {
        const exportData = localRows
          ? (selectedOnly ? localRows.filter((row) => selection?.selectedKeys.has(rowKey(row))) : filteredLocalRows ?? [])
          : await readAllRows(controller.signal);
        if (controller.signal.aborted) return;
        const build = option.format === 'csv' ? localGridCsv : localGridExcel;
        downloadBlob(build(exportData, exportedColumns, i18n.resolvedLanguage), option.filename);
        return;
      }
      if (!option.url) throw new Error('Missing grid export URL');
      const filters = option.includeVisibleColumns
        ? { Cols: exportedColumns.map((column) => column.propertyName).join(',') }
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
    selection.onChange(next, checked ? rows.filter((row) => keys.includes(rowKey(row))) : []);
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
  // The fixed end column holds the row actions and, in the filter row, the button that clears every column filter.
  const hasEndColumn = Boolean(actions) || hasFilters;
  const colspan = visibleColumns.length + Number(Boolean(selection)) + Number(hasEndColumn);
  const showActions = Boolean(toolbar || exports.length || selection?.selectedKeys.size);

  return (
    <div className="grid-view">
      <div className="grid-view-toolbar">
        {showActions && (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {toolbar}
            {selection && selection.selectedKeys.size > 0 && (
              <div className="grid-view-selection">
                <span>{t('gridView.selectionCount', { count: selection.selectedKeys.size })}</span>
                <button type="button" aria-label={t('gridView.clearSelection')} title={t('gridView.clearSelection')}
                  onClick={() => selection.onChange(new Set(), [])}>
                  <HiOutlineXMark aria-hidden="true" />
                </button>
              </div>
            )}
            {exports.flatMap((option) => {
              const label = t(`gridView.export.${option.format}`);
              return [
                <button key={option.format} type="button" className="grid-view-control"
                  disabled={Boolean(exporting) || totalRows === 0 || isLoading || draftError || hasPendingFilters}
                  onClick={() => void exportRows(option)}>
                  {exporting === option.format ? <Spinner size={15} /> : <HiOutlineArrowDownTray aria-hidden="true" />}
                  {label}
                </button>,
                ...(option.selectedBy && selection?.selectedKeys.size ? [
                  <button key={`${option.format}-selected`} type="button" className="grid-view-control grid-view-control-accent"
                    disabled={Boolean(exporting)}
                    onClick={() => void exportRows(option, true)}>
                    {exporting === `${option.format}-selected` ? <Spinner size={15} /> : <HiOutlineArrowDownTray aria-hidden="true" />}
                    {t('gridView.exportSelected', { format: label })}
                  </button>,
                ] : []),
              ];
            })}
          </div>
        )}
        <div className="ms-auto flex max-w-full flex-wrap items-center gap-2">
          <button type="button" className="grid-view-control grid-view-control-icon"
            aria-label={t('gridView.refresh')} title={t('gridView.refresh')} disabled={isLoading || hasInvalidExternalFilter} onClick={reload}>
            <HiOutlineRefresh aria-hidden="true" className={isLoading ? 'motion-safe:animate-spin' : undefined} />
          </button>
          {columns.length > 1 && (
            <GridViewColumnSettings columns={orderedColumns}
              hidden={orderedColumns.filter((column) => !visibleColumns.includes(column)).map((column) => column.propertyName)}
              onVisibilityChange={toggleColumn} onMove={moveColumn}
              onReset={() => updateColumnLayout({ hidden: [], order: [] })} />
          )}
        </div>
      </div>
      {(hasError || hasInvalidExternalFilter || actionError) && (
        <Alert type="danger" className="m-3">
          <div role="alert" className="flex items-center justify-between gap-4">
            <span>{t(hasError ? 'gridView.loadError' : hasInvalidExternalFilter ? 'gridView.invalidFilter' : `gridView.${actionError}`)}</span>
            {hasError && <Button type="button" size="xs" onClick={reload}>{t('gridView.retry')}</Button>}
          </div>
        </Alert>
      )}
      <div ref={scrollRef} className="grid-view-scroll" aria-busy={isLoading}>
        <table className="grid-view-table">
          <thead>
            {hasGroups && (
              <tr className="grid-view-groups">
                {selection && <th />}
                {getHeaderGroups(visibleColumns).map((group) => (
                  <th key={group.start} scope={group.label ? 'colgroup' : undefined} colSpan={group.count}>
                    {group.label}
                  </th>
                ))}
                {hasEndColumn && <th className="grid-view-row-actions" />}
              </tr>
            )}
            <tr className="grid-view-headings">
              {selection && (
                <th scope="col" className="grid-view-checkbox-cell">
                  {isMultiSelect && (
                    <input className="grid-view-checkbox" type="checkbox" aria-label={t('gridView.selectPage')} disabled={pageKeys.length === 0 || isLoading}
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
                    className={column.className}>
                    {column.sortable ? (
                      <button type="button" className="grid-view-sort" data-sorted={Boolean(direction)}
                        title={t('gridView.sortHelp')} onClick={(event) => toggleSort(column.propertyName, event.shiftKey)}>
                        {column.header}
                        {direction === 'asc' && <HiChevronUp aria-hidden="true" />}
                        {direction === 'desc' && <HiChevronDown aria-hidden="true" />}
                        {!direction && <HiArrowsUpDown aria-hidden="true" />}
                        {index >= 0 && sort.length > 1 && <span className="grid-view-sort-order">{numberFormat.format(index + 1)}</span>}
                      </button>
                    ) : column.header}
                  </th>
                );
              })}
              {hasEndColumn && <th scope="col" className="grid-view-row-actions" />}
            </tr>
            {hasFilters && (
              <tr className="grid-view-filters">
                {selection && <td />}
                {visibleColumns.map((column) => (
                  <td key={column.propertyName}>
                    <GridViewFilter column={column} value={filterDrafts[column.propertyName]}
                      onChange={(value) => setFilterDrafts((drafts) => ({ ...drafts, [column.propertyName]: value }))}
                      onSubmit={(value) => submitFilters(value && { propertyName: column.propertyName, value })} />
                  </td>
                ))}
                <td className="grid-view-row-actions">
                  <button type="button" className={`grid-view-control grid-view-control-icon ${hasDrafts ? 'grid-view-control-accent' : ''}`}
                    aria-label={t('gridView.clearFilters')} title={t('gridView.clearFilters')} disabled={!hasDrafts} onClick={clearFilters}>
                    <HiOutlineFunnel aria-hidden="true" />
                  </button>
                </td>
              </tr>
            )}
          </thead>
          <tbody>
            {isLoading && rows.length === 0 && (
              <tr><td colSpan={colspan}><div className="grid-view-state"><Spinner size={24} /></div></td></tr>
            )}
            {!isLoading && (data || filteredLocalRows) && rows.length === 0 && (
              <tr><td colSpan={colspan}>
                <div className="grid-view-state">
                  <span className="grid-view-empty-icon"><HiOutlineTableCells aria-hidden="true" /></span>
                  {emptyText}
                </div>
              </td></tr>
            )}
            {rows.map((row) => {
              const key = rowKey(row);
              const selected = selection?.selectedKeys.has(key);
              return (
                <tr key={key} tabIndex={onRowClick ? 0 : undefined}
                  onKeyDown={(event) => {
                    if (onRowClick && event.target === event.currentTarget && event.key === 'Enter') onRowClick(row);
                  }}
                  onClick={() => {
                    if (selection?.mode === 'single' && canSelect(row) && !isLoading) changeSelection([key], true);
                    onRowClick?.(row);
                  }}
                  onDoubleClick={() => onRowDoubleClick?.(row)}
                  className={`grid-view-row ${onRowClick || onRowDoubleClick || selection?.mode === 'single' ? 'cursor-pointer' : ''} ${rowClassName?.(row) ?? ''}`}
                  data-selected={selected}>
                  {selection && (
                    // The checkbox answers the clicks on its cell itself. When it is off, they are clicks on the row.
                    <td className="grid-view-checkbox-cell" onClick={(event) => { if (canSelect(row)) event.stopPropagation(); }}
                      onDoubleClick={(event) => event.stopPropagation()}>
                      <input className="grid-view-checkbox" type={isMultiSelect ? 'checkbox' : 'radio'} name={isMultiSelect ? undefined : radioName}
                        checked={selected} disabled={!canSelect(row) || isLoading}
                        aria-label={t('gridView.selectRow', { row: key })}
                        onChange={(event) => changeSelection([key], event.target.checked)} />
                    </td>
                  )}
                  {visibleColumns.map((column) => (
                    <td key={column.propertyName}
                      className={column.dataType ? `whitespace-nowrap tabular-nums ${column.className ?? ''}`.trim() : column.className}
                      onContextMenu={cellMenu ? (event) => openCellMenu(event, row, column.propertyName) : undefined}>
                      {column.render ? column.render(row) : cellText(column, row)}
                    </td>
                  ))}
                  {hasEndColumn && (
                    <td className="grid-view-row-actions" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
                      {actions && <div className="flex items-center justify-end gap-1">{actions(row)}</div>}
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
        <div className="grid-view-footer">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="grid-view-row-range">{rows.length > 0 ? t('gridView.rowRange', {
              start: numberFormat.format((page - 1) * pageSize + 1),
              end: numberFormat.format(Math.min((page - 1) * pageSize + rows.length, totalRows)),
              total: numberFormat.format(totalRows),
            }) : t('gridView.totalRows', { count: numberFormat.format(totalRows) })}</span>
            <select className="grid-view-field grid-view-select" aria-label={t('gridView.pageSize')} value={pageSize}
              onChange={(event) => setPreferences((current) => ({ ...current, pageSize: Number(event.target.value) }))}>
              {[...new Set([...DEFAULT_PAGE_SIZES, itemsPerPage])].sort((a, b) => a - b).map((size) => (
                <option key={size} value={size}>{t('gridView.rowsPerPage', { count: numberFormat.format(size) })}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="grid-view-pagination">
              <button className="grid-view-control grid-view-control-icon" type="button"
                aria-label={t('gridView.previousPage')} disabled={page <= 1 || isLoading} onClick={() => setPage(page - 1)}>
                {isRtl ? <HiOutlineChevronRight aria-hidden="true" /> : <HiOutlineChevronLeft aria-hidden="true" />}
              </button>
              <span>{t('gridView.pageOf', { page: numberFormat.format(page), totalPages: numberFormat.format(totalPages) })}</span>
              <button className="grid-view-control grid-view-control-icon" type="button"
                aria-label={t('gridView.nextPage')} disabled={page >= totalPages || isLoading} onClick={() => setPage(page + 1)}>
                {isRtl ? <HiOutlineChevronLeft aria-hidden="true" /> : <HiOutlineChevronRight aria-hidden="true" />}
              </button>
            </div>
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
    <div className="grid-view-page-jump">
      <input ref={inputRef} className="grid-view-field" type="number" min={1} max={totalPages} defaultValue={page}
        aria-label={t('gridView.pageNumber')} onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            go();
          }
        }} />
      <button type="button" className="grid-view-control" onClick={go}>{t('gridView.goToPage')}</button>
    </div>
  );
}
