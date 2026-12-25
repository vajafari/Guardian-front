import { Children, isValidElement, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type OptionHTMLAttributes, type ReactElement, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { autoUpdate, flip, FloatingPortal, offset, shift, size,
  useDismiss, useFloating, useInteractions, useMergeRefs } from '@floating-ui/react';
import { HiCheck, HiOutlineChevronDown, HiOutlineSearch, HiOutlineX } from 'react-icons/hi';
import { DROPDOWN_SEARCH_MIN_OPTIONS, matchesSearchTokens, toSearchTokens } from '../utils/searchText';
import { Spinner } from './ui';
import { useControlHeightClass } from './ui/hooks/useControlSize';
import classNames from './ui/utils/classNames';

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** A second, quieter line under the label (a number, a building, ...); searched too. */
  description?: string;
  disabled?: boolean;
}

export interface SearchableSelectProps {
  /** Id of the button, for the form label's htmlFor. */
  id?: string;
  ref?: Ref<HTMLButtonElement>;
  value: string | number;
  /** The choices; or give them as `<option>` children, as in a native `<select>` (an `<option value="">` there is the empty choice). */
  options?: readonly SearchableSelectOption[];
  children?: ReactNode;
  onChange: (value: string) => void;
  /** Text on the button while nothing is chosen, and the label of the empty choice. Default «انتخاب کنید». */
  placeholder?: string;
  /** Lists the empty choice (the placeholder) first, so the field can be cleared. Default: when not required. */
  allowEmpty?: boolean;
  required?: boolean;
  /** A field-specific validation message displayed by the form's native validation. */
  validationMessage?: string;
  disabled?: boolean;
  /** Shows the field as invalid (red), e.g. after the form reported it missing. */
  invalid?: boolean;
  /** The options are still being read: a spinner in the button and in the list. */
  loading?: boolean;
  /** Name and placeholder of the search box. */
  searchLabel?: string;
  /** Text when the search finds nothing. */
  emptyText?: string;
  className?: string;
  buttonClassName?: string;
  title?: string;
  'aria-describedby'?: string;
  /** Name of a field without a form label (a cell of a row editor). */
  'aria-label'?: string;
}

/** Plain text of an option's children (`{a} — {b}` gives several strings). */
function nodeText(node: ReactNode): string {
  return Children.toArray(node).map((child) => (typeof child === 'string' || typeof child === 'number' ? String(child)
    : isValidElement<{ children?: ReactNode }>(child) ? nodeText(child.props.children) : '')).join('');
}

/** The `<option>` children of a field written like a native select: its choices and its empty option's text, if any. */
function readOptionChildren(children: ReactNode) {
  const options: SearchableSelectOption[] = [];
  let emptyLabel: string | undefined;
  for (const child of Children.toArray(children)) {
    if (!isValidElement(child) || child.type !== 'option') continue;
    const { value, disabled, children: text } = (child as ReactElement<OptionHTMLAttributes<HTMLOptionElement>>).props;
    const label = nodeText(text).trim();
    if (value === '' || value == null) emptyLabel = label;
    else options.push({ value: String(value), label, disabled });
  }
  return { options, emptyLabel };
}

/** At most this many matches are drawn; the rest are reached by searching. */
const RENDER_LIMIT = 200;

/**
 * A form drop-down with search for longer lists (Persian/Arabic-tolerant, `utils/searchText`), keyboard navigation
 * (arrows, Home/End, Page Up/Down, Enter, Escape, typing starts a search) and a tick on the chosen item. When required, a
 * hidden input carries the native validity, so the form's submit stops on it and `useFormTabs` opens its tab.
 */
export function SearchableSelect({
  id, ref, value: selectedValue, options: givenOptions, children, onChange, placeholder, allowEmpty, required = false, validationMessage,
  disabled = false, invalid = false, loading = false, searchLabel, emptyText, className = '', buttonClassName = '', title,
  'aria-describedby': describedBy, 'aria-label': ariaLabel,
}: SearchableSelectProps) {
  const { t } = useTranslation();
  const controlHeight = useControlHeightClass();
  const value = String(selectedValue);
  const listId = useId();
  const ownId = useId();
  const buttonId = id ?? ownId;
  const searchRef = useRef<HTMLInputElement>(null);
  const requiredRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [invalidReported, setReportedInvalid] = useState(false);
  // Red after the form reported the field missing, until something is chosen.
  const reportedInvalid = invalidReported && !value;
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  // A list without a search box takes the focus when it appears (autoFocus does not apply to a <ul>).
  const focusList = useCallback((element: HTMLUListElement | null) => element?.focus({ preventScroll: true }), []);
  const fromChildren = useMemo(() => readOptionChildren(children), [children]);
  const options = givenOptions ?? fromChildren.options;
  // An empty option written as «—» only says "nothing": the button then asks to choose, the list offers «none».
  const childEmptyLabel = fromChildren.emptyLabel === '—' ? undefined : fromChildren.emptyLabel;
  const emptyLabel = placeholder ?? childEmptyLabel ?? t('searchableSelect.placeholder');
  const emptyItemLabel = placeholder ?? childEmptyLabel ?? t('searchableSelect.none');
  const withEmpty = allowEmpty ?? !required;
  const searchable = options.length >= DROPDOWN_SEARCH_MIN_OPTIONS;
  const selected = options.find((option) => option.value === value);

  const items = useMemo((): SearchableSelectOption[] => {
    const tokens = searchable ? toSearchTokens(query) : [];
    const found = tokens.length
      ? options.filter((option) => matchesSearchTokens(`${option.label} ${option.description ?? ''}`, tokens))
      : options;
    return withEmpty && !tokens.length ? [{ value: '', label: emptyItemLabel }, ...found] : [...found];
  }, [emptyItemLabel, options, query, searchable, withEmpty]);
  const shown = items.slice(0, RENDER_LIMIT);
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    requiredRef.current?.setCustomValidity(validationMessage || (required && !value ? t('searchableSelect.required') : ''));
  }, [required, t, validationMessage, value]);

  const changeOpen = (next: boolean, initialQuery = '') => {
    setOpen(next);
    setQuery(initialQuery);
    if (next) {
      // Inside a dialog the list must be in the dialog: react-modal takes back a focus that leaves it.
      setPortalRoot(domReference.current?.closest<HTMLElement>('[data-select-portal], [role="dialog"][aria-modal="true"]') ?? null);
      const current = (withEmpty && !initialQuery ? [{ value: '' }, ...options] : options).findIndex((option) => option.value === value);
      setActiveIndex(initialQuery ? 0 : Math.max(0, current));
    }
  };

  const { refs: { setReference, setFloating, domReference }, floatingStyles, context } = useFloating<HTMLButtonElement>({
    open,
    onOpenChange: (next) => changeOpen(next),
    placement: 'bottom-start',
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, availableHeight, elements }) {
          elements.floating.style.width = `${Math.max(rects.reference.width, 240)}px`;
          elements.floating.style.maxHeight = `${Math.min(Math.max(0, availableHeight), 384)}px`;
        },
      }),
    ],
  });
  const dismiss = useDismiss(context, { escapeKey: false });
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);
  const referenceRef = useMergeRefs([setReference, ref]);

  // The chosen (or first) item is in view when the list opens, and the active one while moving with the keys.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeIndex]);

  const close = () => {
    changeOpen(false);
    domReference.current?.focus();
  };

  const choose = (index: number) => {
    const option = shown[index];
    if (!option || option.disabled) return;
    if (option.value) setReportedInvalid(false);
    close();
    onChange(option.value);
  };

  const move = (event: KeyboardEvent) => {
    const last = shown.length - 1;
    const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 };
    if (event.key in steps) {
      event.preventDefault();
      if (last < 0) return;
      const next = activeIndex + steps[event.key];
      setActiveIndex(event.key.startsWith('Arrow') ? (next > last ? 0 : next < 0 ? last : next) : Math.min(last, Math.max(0, next)));
    } else if (event.key === 'Home' || event.key === 'End') {
      if (event.currentTarget === searchRef.current) return;
      event.preventDefault();
      setActiveIndex(event.key === 'Home' ? 0 : last);
    } else if (event.key === 'Enter') {
      if (event.nativeEvent.isComposing) return;
      event.preventDefault();
      choose(Math.max(0, activeIndex));
    } else if (event.key === 'Tab') {
      event.preventDefault();
      close();
    }
  };

  const buttonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (open) {
      // The focus can still be on the button right after opening: the list's keys work here too, Escape closes the list only.
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (event.key !== 'Tab') {
        move(event);
      } else {
        changeOpen(false);
      }
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      changeOpen(true);
    } else if (searchable && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Typing on the closed field starts a search with that letter.
      event.preventDefault();
      changeOpen(true, event.key);
    }
  };

  let content: ReactNode;
  if (loading && !options.length) {
    content = <div className="flex justify-center py-4" aria-busy="true"><Spinner size={20} /></div>;
  } else if (!shown.length) {
    content = <p role="status" className="px-3 py-4 text-center text-sm text-gray-500 dark:text-gray-400">{emptyText ?? t('searchableSelect.noMatch')}</p>;
  }

  return (
    <div className={`relative ${className}`}>
      <button ref={referenceRef} title={title} data-value={value} data-option-count={options.length} {...getReferenceProps({
        id: buttonId,
        'aria-label': ariaLabel,
        type: 'button',
        disabled,
        'aria-haspopup': 'listbox',
        'aria-expanded': open,
        'aria-controls': open ? listId : undefined,
        'aria-invalid': invalid || reportedInvalid || undefined,
        'aria-describedby': describedBy,
        'aria-busy': loading || undefined,
        // The height of the form's text boxes first; `buttonClassName` (a compact picker, a plate part) may override it.
        className: classNames('input flex w-full items-center justify-between gap-2 text-start', controlHeight, invalid || reportedInvalid ? 'input-invalid' : '',
          disabled ? 'input-disabled' : '', open ? 'ring-1 ring-primary' : '', buttonClassName),
        onClick: () => !disabled && (open ? close() : changeOpen(true)),
        onKeyDown: buttonKeyDown,
      })}>
        <span className={`min-w-0 truncate ${selected ? '' : 'font-normal text-gray-400'}`}>{selected?.label ?? emptyLabel}</span>
        <span className="flex shrink-0 items-center gap-1 text-gray-400">
          {loading && <Spinner size={14} />}
          <HiOutlineChevronDown aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {(required || validationMessage) && (
        <input ref={requiredRef} tabIndex={-1} aria-hidden="true"
          className="pointer-events-none absolute bottom-0 start-0 h-px w-px opacity-0"
          value={value} required={required} disabled={disabled} onChange={() => {}}
          onInvalid={() => setReportedInvalid(true)}
          onFocus={() => domReference.current?.focus()} />
      )}
      {open && (
        <FloatingPortal root={portalRoot ?? undefined}>
          <div ref={setFloating} style={floatingStyles} {...getFloatingProps({
            className: 'z-50 flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl ring-1 ring-black/5 dark:border-gray-600 dark:bg-gray-800',
            onKeyDown: (event) => {
              if (event.key !== 'Escape') return;
              // Escape closes the list only, not the dialog the field is in.
              event.stopPropagation();
              close();
            },
          })}>
            {searchable && (
              <div className="shrink-0 border-b border-gray-100 p-2 dark:border-gray-700">
                <label className="grid-view-search w-full! min-h-9!">
                  <HiOutlineSearch aria-hidden="true" />
                  <input ref={searchRef} autoFocus type="text" role="combobox" aria-label={searchLabel ?? t('searchableSelect.search')}
                    placeholder={searchLabel ?? t('searchableSelect.search')} value={query} enterKeyHint="go"
                    aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
                    aria-activedescendant={shown[activeIndex] ? optionId(activeIndex) : undefined}
                    onKeyDown={move}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setActiveIndex(0);
                    }} />
                  {query && (
                    <button type="button" className="grid size-5 shrink-0 place-items-center rounded hover:text-primary"
                      aria-label={t('searchableSelect.clearSearch')} title={t('searchableSelect.clearSearch')}
                      onClick={() => {
                        setQuery('');
                        setActiveIndex(0);
                        searchRef.current?.focus();
                      }}>
                      <HiOutlineX aria-hidden="true" />
                    </button>
                  )}
                </label>
                {query && (
                  <p className="mt-1.5 px-1 text-xs text-gray-500 dark:text-gray-400" aria-live="polite">
                    {t('searchableSelect.matchCount', { count: items.length })}
                  </p>
                )}
              </div>
            )}
            {content ?? (
              <ul ref={searchable ? undefined : focusList} id={listId} role="listbox" tabIndex={searchable ? -1 : 0}
                aria-label={ariaLabel || undefined}
                aria-labelledby={ariaLabel ? undefined : buttonId}
                aria-activedescendant={!searchable && shown[activeIndex] ? optionId(activeIndex) : undefined}
                onKeyDown={searchable ? undefined : move}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 outline-none">
                {shown.map((option, index) => {
                  const isSelected = option.value === value;
                  const { disabled: isDisabled, description } = option;
                  return (
                    <li key={option.value || '∅'} id={optionId(index)} role="option" aria-selected={isSelected}
                      aria-disabled={isDisabled || undefined} data-value={option.value}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${index === activeIndex ? 'bg-gray-100 dark:bg-gray-700' : ''} ${isSelected ? 'font-semibold text-primary' : option.value ? 'text-gray-700 dark:text-gray-200' : 'text-gray-400'} ${isDisabled ? 'cursor-not-allowed opacity-50' : ''}`}
                      onMouseMove={() => index !== activeIndex && setActiveIndex(index)}
                      onClick={() => choose(index)}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{option.label}</span>
                        {description && <span className="block truncate text-xs font-normal text-gray-500 dark:text-gray-400">{description}</span>}
                      </span>
                      {isSelected && <HiCheck aria-hidden="true" className="size-4 shrink-0" />}
                    </li>
                  );
                })}
                {items.length > shown.length && (
                  <li role="presentation" className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">
                    {t('searchableSelect.more', { count: items.length - shown.length })}
                  </li>
                )}
              </ul>
            )}
          </div>
        </FloatingPortal>
      )}
    </div>
  );
}
