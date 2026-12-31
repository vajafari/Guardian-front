import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift, size,
  useDismiss, useFloating, useInteractions, useRole } from '@floating-ui/react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChevronDown, HiOutlineMagnifyingGlass, HiOutlineXMark } from 'react-icons/hi2';
import { MdKeyboardReturn } from 'react-icons/md';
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
  /** Filters the grid by these values. It is called once for a whole choice, not for every tick. */
  onApply: (values: string[]) => void;
}

/**
 * The filter of a column that is filtered by a list: an enum, or the records behind a title such as a building or a door. The field in the
 * filter row says only how many values are chosen, so the column keeps its width whatever is chosen. The list under it has a checkbox per
 * value and a search box when it is long. It floats over the page and is at least `MIN_LIST_WIDTH_PX` wide, and long labels wrap.
 * The ticks filter the grid only when the user presses Enter or «Apply», so a choice of several values costs one query. Escape and a click
 * outside close the list and drop the ticks that were not applied.
 */
export function GridViewMultiSelectFilter({ header, options, values, invalid, onApply }: GridViewMultiSelectFilterProps) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState('');
  /** The ticks of the open list. */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());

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
        apply({ rects, elements, availableWidth, availableHeight }) {
          Object.assign(elements.floating.style, {
            // The list does not become narrower while a search hides its long labels.
            minWidth: `${Math.min(availableWidth, Math.max(rects.reference.width, MIN_LIST_WIDTH_PX, elements.floating.offsetWidth))}px`,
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
  const summary = values.length > 0 ? t('gridView.chosenCount', { count: values.length }) : '';
  const searchable = options.length >= DROPDOWN_SEARCH_MIN_OPTIONS;
  // The field does not name the chosen values, so a long list starts with them.
  const applied = new Set(values);
  const listed = searchable ? [...options.filter(({ value }) => applied.has(value)), ...options.filter(({ value }) => !applied.has(value))] : options;
  const tokens = searchable ? toSearchTokens(query) : [];
  const shownOptions = tokens.length ? listed.filter((option) => matchesSearchTokens(option.label, tokens)) : listed;
  // A value that was chosen before can be missing in the options, for example because its record was deleted. It goes with the next choice.
  const tickedValues = options.filter(({ value }) => ticked.has(value)).map(({ value }) => value);

  const toggle = (value: string) => {
    const next = new Set(ticked);
    if (!next.delete(value)) next.add(value);
    setTicked(next);
  };
  const openList = () => {
    setQuery('');
    setTicked(applied);
    setPortalRoot(triggerRef.current?.closest<HTMLElement>('.dialog-content') ?? document.body);
    setOpen(true);
  };
  const closeList = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const applyTicks = () => {
    onApply(tickedValues);
    closeList();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeList();
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing && !(event.target instanceof HTMLButtonElement)) {
      // The grid can be inside a form, which this Enter must not submit.
      event.preventDefault();
      event.stopPropagation();
      if (options.length > 0) applyTicks();
      else closeList();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      // The arrows go from the search box to the checkboxes and between them. Space ticks the one that has the focus.
      const inputs = [...event.currentTarget.querySelectorAll('input')];
      const next = inputs[inputs.findIndex((input) => input === event.target) + (event.key === 'ArrowDown' ? 1 : -1)];
      event.preventDefault();
      next?.focus();
    }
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
          })}
          data-selected-count={values.length}
          onClick={() => (open ? setOpen(false) : openList())}
        >
          <span className="grid-view-filter-summary">
            {summary ? <span className="grid-view-filter-count">{summary}</span> : <span className="grid-view-filter-placeholder">{t('gridView.allValues')}</span>}
          </span>
          <HiOutlineChevronDown aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {values.length > 0 && (
          <button type="button" className="grid-view-filter-clear" aria-label={t('datePicker.clear')} title={t('datePicker.clear')}
            onClick={() => onApply([])}>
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
            })} onKeyDown={handleKeyDown}>
              {searchable && (
                <div className="shrink-0 border-b border-gray-100 p-2 dark:border-gray-700">
                  <label className="grid-view-search w-full! min-h-9!">
                    <HiOutlineMagnifyingGlass aria-hidden="true" />
                    <input ref={searchRef} type="text" value={query} enterKeyHint="go"
                      aria-label={t('searchableSelect.search')} placeholder={t('searchableSelect.search')}
                      onChange={(event) => setQuery(event.target.value)} />
                  </label>
                </div>
              )}
              <div role="listbox" aria-multiselectable="true" aria-label={label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
                {shownOptions.length === 0 ? (
                  <p role="status" className="px-3 py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                    {t(options.length === 0 ? 'gridView.noOptions' : 'searchableSelect.noMatch')}
                  </p>
                ) : shownOptions.map((option) => (
                  <label key={option.value}
                    className={`mb-0.5 flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors last:mb-0 has-focus-visible:ring-2 has-focus-visible:ring-primary ${ticked.has(option.value)
                      ? 'bg-primary-subtle text-primary' : 'text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700'}`}>
                    <input type="checkbox" value={option.value} className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-none"
                      checked={ticked.has(option.value)} onChange={() => toggle(option.value)} />
                    <span className="min-w-0">{option.label}</span>
                  </label>
                ))}
              </div>
              {options.length > 0 && (
                <div className="flex shrink-0 items-center justify-between gap-2 border-t border-gray-100 p-2 text-sm dark:border-gray-700">
                  <button type="button" disabled={tickedValues.length === 0}
                    className="rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-100 disabled:invisible dark:text-gray-300 dark:hover:bg-gray-700"
                    onClick={() => {
                      setTicked(new Set());
                      // The button goes away with the ticks: keep the focus in the list, so that Enter and Escape still work.
                      floatingRef.current?.focus();
                    }}>
                    {t('datePicker.clear')}
                  </button>
                  <button type="button" onClick={applyTicks}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 font-medium text-white shadow-sm transition-opacity hover:opacity-90">
                    {t('gridView.applyFilter')}
                    {tickedValues.length > 0 && (
                      <span className="min-w-5 rounded-md bg-white/20 px-1.5 text-center text-xs leading-5 tabular-nums">{tickedValues.length}</span>
                    )}
                    <MdKeyboardReturn aria-hidden="true" className="text-base opacity-80" />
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
