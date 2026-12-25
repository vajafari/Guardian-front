import { useCallback, useRef, useState } from 'react';
import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift, size,
  useDismiss, useFloating, useInteractions, useRole } from '@floating-ui/react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChevronDown, HiOutlineMagnifyingGlass, HiOutlineXMark } from 'react-icons/hi2';
import type { GridViewFilterOption } from '../types/gridView';
import { DROPDOWN_SEARCH_MIN_OPTIONS, matchesSearchTokens, toSearchTokens } from '../utils/searchText';

/** The list is never narrower than this, however narrow the column it opens from: every choice reads in full. */
const MIN_LIST_WIDTH_PX = 240;

interface GridViewMultiSelectFilterProps {
  header: string;
  options: readonly GridViewFilterOption[];
  /** The chosen option values (the filter sends them as one `contain` list). */
  values: string[];
  invalid: boolean;
  onChange: (values: string[]) => void;
}

/**
 * The filter of a column that shows an enum (or another short list of values) in a grid: a field in the filter row that
 * names the chosen values, and a list under it with a checkbox per value, so one or several can be chosen. The list
 * floats over the page and is at least `MIN_LIST_WIDTH_PX` wide whatever the width of the column (labels wrap instead of
 * being cut), with a search box when the list is long. Each tick filters the grid at once.
 */
export function GridViewMultiSelectFilter({ header, options, values, invalid, onChange }: GridViewMultiSelectFilterProps) {
  const { t, i18n } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState('');

  const { refs: { setReference, setFloating, floating: floatingRef }, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    strategy: 'fixed',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, elements, availableHeight }) {
          Object.assign(elements.floating.style, {
            minWidth: `${Math.max(rects.reference.width, MIN_LIST_WIDTH_PX)}px`,
            maxHeight: `${Math.max(160, Math.min(availableHeight, 384))}px`,
          });
        },
      }),
    ],
  });
  const setTrigger = useCallback((element: HTMLButtonElement | null) => {
    triggerRef.current = element;
    setReference(element);
  }, [setReference]);
  const dismiss = useDismiss(context, { escapeKey: false });
  const role = useRole(context, { role: 'dialog' });
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss, role]);

  const label = t('gridView.filterColumn', { column: header });
  const chosen = new Set(values);
  const chosenLabels = options.filter((option) => chosen.has(option.value)).map((option) => option.label);
  const separator = i18n.dir() === 'rtl' ? '، ' : ', ';
  const summary = chosenLabels.join(separator);
  const searchable = options.length >= DROPDOWN_SEARCH_MIN_OPTIONS;
  const tokens = searchable ? toSearchTokens(query) : [];
  const shownOptions = tokens.length ? options.filter((option) => matchesSearchTokens(option.label, tokens)) : options;

  const toggle = (value: string) => {
    // Keep the list's own order, whatever order the ticks came in.
    const next = new Set(chosen);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange(options.filter((option) => next.has(option.value)).map((option) => option.value));
  };
  const openList = () => {
    setQuery('');
    setPortalRoot(triggerRef.current?.closest<HTMLElement>('.dialog-content') ?? document.body);
    setOpen(true);
  };
  const closeList = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      <div className="grid-view-filter-field" data-input="multiSelect" data-invalid={invalid}>
        <button
          ref={setTrigger}
          {...getReferenceProps({
            type: 'button',
            className: 'grid-view-filter-trigger',
            'aria-label': summary ? `${label}: ${summary}` : label,
            'aria-haspopup': 'listbox',
            'aria-expanded': open,
            title: summary || undefined,
          })}
          data-selected-count={values.length}
          onClick={() => (open ? setOpen(false) : openList())}
        >
          <span className={summary ? 'truncate' : 'truncate grid-view-filter-placeholder'}>{summary || t('gridView.allValues')}</span>
          {values.length > 1 && (
            <span className="shrink-0 rounded-md bg-primary-subtle px-1.5 text-xs font-semibold text-primary tabular-nums">{values.length}</span>
          )}
          <HiOutlineChevronDown aria-hidden="true" className={`ms-auto shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {values.length > 0 && (
          <button type="button" className="grid-view-filter-clear" aria-label={t('datePicker.clear')} title={t('datePicker.clear')}
            onClick={() => onChange([])}>
            <HiOutlineXMark aria-hidden="true" />
          </button>
        )}
      </div>
      {open && portalRoot && (
        <FloatingPortal root={portalRoot}>
          <FloatingFocusManager context={context} modal={false} initialFocus={searchable ? searchRef : undefined}>
            <div ref={setFloating} style={floatingStyles} data-picker-root="" {...getFloatingProps({
              'aria-label': label,
              className: 'z-50 flex w-max max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-900 shadow-lg dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100',
            })} onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.stopPropagation();
              closeList();
            }}>
              {searchable && (
                <div className="shrink-0 border-b border-gray-100 p-2 dark:border-gray-700">
                  <label className="grid-view-search w-full! min-h-9!">
                    <HiOutlineMagnifyingGlass aria-hidden="true" />
                    <input ref={searchRef} type="text" value={query} enterKeyHint="go"
                      aria-label={t('searchableSelect.search')} placeholder={t('searchableSelect.search')}
                      onChange={(event) => setQuery(event.target.value)}
                      onKeyDown={(event) => {
                        // Enter in the search box must not submit a form the grid sits in.
                        if (event.key === 'Enter') event.preventDefault();
                      }} />
                  </label>
                </div>
              )}
              <div role="listbox" aria-multiselectable="true" aria-label={label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
                {shownOptions.length === 0 ? (
                  <p role="status" className="px-3 py-4 text-center text-sm text-gray-500 dark:text-gray-400">{t('searchableSelect.noMatch')}</p>
                ) : shownOptions.map((option) => (
                  <label key={option.value}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 ${chosen.has(option.value) ? 'font-semibold text-primary' : 'text-gray-700 dark:text-gray-200'}`}>
                    <input type="checkbox" value={option.value} className="mt-0.5 shrink-0 accent-primary" checked={chosen.has(option.value)}
                      onChange={() => toggle(option.value)} />
                    <span className="min-w-0">{option.label}</span>
                  </label>
                ))}
              </div>
              {values.length > 0 && (
                <div className="shrink-0 border-t border-gray-100 p-1 text-sm dark:border-gray-700">
                  <button type="button" className="rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                    onClick={() => {
                      onChange([]);
                      // The button goes away with the choice: keep the focus in the list so Escape still closes it.
                      floatingRef.current?.focus();
                    }}>
                    {t('datePicker.clear')}
                  </button>
                </div>
              )}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
