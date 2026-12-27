import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChevronDown, HiOutlineSearch, HiOutlineX } from 'react-icons/hi';
import { DROPDOWN_SEARCH_MIN_OPTIONS, matchesSearchTokens, toSearchTokens } from '../utils/searchText';
import { useControlHeightClass } from './ui/hooks/useControlSize';
import classNames from './ui/utils/classNames';

interface MultiSelectOption {
  value: string;
  label: string;
}

interface MultiSelectDropdownProps {
  id?: string;
  /** The list opens in the page flow instead of floating over it. */
  inline?: boolean;
  disabled?: boolean;
  options: MultiSelectOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  /** Text of the field when nothing is chosen (default «انتخاب کنید»), for example «همه» in a filter. */
  emptyText?: string;
}

/**
 * A drop-down that chooses several records of a short list (doors, calendars, cars, buildings, …), in the look of the
 * single-choice `SearchableSelect`: a field button that names the chosen ones and a checkbox per row, with search
 * and a match count for longer lists. Escape closes the list and returns focus to the field.
 */
export function MultiSelectDropdown({ id, inline = false, disabled = false, options, selectedValues, onChange, emptyText }: MultiSelectDropdownProps) {
  const { t, i18n } = useTranslation();
  const controlHeight = useControlHeightClass();
  const [open, setIsOpen] = useState(false);
  const isOpen = open && !disabled;
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    // An inline list changes the form layout when it closes. Let the clicked control
    // receive its click before the list collapses.
    const outsideEvent = inline ? 'click' : 'mousedown';
    document.addEventListener(outsideEvent, handleClickOutside);
    return () => document.removeEventListener(outsideEvent, handleClickOutside);
  }, [inline, isOpen]);

  const selected = new Set(selectedValues);
  const toggleValue = (value: string) => {
    onChange(selected.has(value) ? selectedValues.filter((v) => v !== value) : [...selectedValues, value]);
  };

  const searchable = options.length >= DROPDOWN_SEARCH_MIN_OPTIONS;
  const tokens = searchable ? toSearchTokens(query) : [];
  const filteredOptions = tokens.length ? options.filter((option) => matchesSearchTokens(option.label, tokens)) : options;
  const chosenLabels = options.filter((option) => selected.has(option.value)).map((option) => option.label);
  const separator = i18n.dir() === 'rtl' ? '، ' : ', ';

  return (
    <div className="relative" ref={containerRef}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !isOpen) return;
        // Escape closes the list only, not the dialog the field is in.
        event.stopPropagation();
        setIsOpen(false);
        buttonRef.current?.focus();
      }}>
      <button ref={buttonRef} id={id} type="button" disabled={disabled} aria-expanded={isOpen} aria-haspopup="listbox" data-selected-count={selectedValues.length}
        className={classNames('input flex w-full items-center justify-between gap-2 text-start', controlHeight, disabled ? 'input-disabled' : '', isOpen ? 'ring-1 ring-primary' : '')}
        title={chosenLabels.join(separator) || undefined}
        onClick={() => setIsOpen((open) => !open)}>
        <span className={`min-w-0 truncate ${selectedValues.length ? '' : 'font-normal text-gray-400'}`}>
          {selectedValues.length === 0 ? emptyText ?? t('searchableSelect.placeholder') : chosenLabels.join(separator) || t('common.selectedCount', { count: selectedValues.length })}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-gray-400">
          {selectedValues.length > 0 && (
            <span className="rounded-md bg-primary-subtle px-1.5 text-xs font-semibold text-primary tabular-nums">{selectedValues.length}</span>
          )}
          <HiOutlineChevronDown aria-hidden="true" className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {isOpen && (
        <div className={`mt-1 flex w-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-600 dark:bg-gray-800 ${inline ? '' : 'absolute z-30 shadow-xl ring-1 ring-black/5'}`}>
          {searchable && <div className="shrink-0 border-b border-gray-100 p-2 dark:border-gray-700">
            <label className="grid-view-search w-full! min-h-9!">
              <HiOutlineSearch aria-hidden="true" />
              <input ref={searchRef} autoFocus type="text" value={query} enterKeyHint="go"
                aria-label={t('searchableSelect.search')} placeholder={t('searchableSelect.search')}
                onChange={(event) => setQuery(event.target.value)} />
              {query && (
                <button type="button" className="grid size-5 shrink-0 place-items-center rounded hover:text-primary"
                  aria-label={t('searchableSelect.clearSearch')} title={t('searchableSelect.clearSearch')}
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}>
                  <HiOutlineX aria-hidden="true" />
                </button>
              )}
            </label>
            {query && (
              <p className="mt-1.5 px-1 text-xs text-gray-500 dark:text-gray-400" aria-live="polite">
                {t('searchableSelect.matchCount', { count: filteredOptions.length })}
              </p>
            )}
          </div>}
          <div role="listbox" aria-multiselectable="true" className="max-h-60 overflow-y-auto overscroll-contain p-1">
            {filteredOptions.length === 0 ? (
              <p role="status" className="px-3 py-4 text-center text-sm text-gray-500 dark:text-gray-400">{t('searchableSelect.noMatch')}</p>
            ) : (
              filteredOptions.map((option, index) => (
                <label key={option.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 ${selected.has(option.value) ? 'font-semibold text-primary' : 'text-gray-700 dark:text-gray-200'}`}>
                  <input type="checkbox" className="shrink-0 accent-primary" autoFocus={!searchable && index === 0}
                    checked={selected.has(option.value)} onChange={() => toggleValue(option.value)} />
                  <span className="min-w-0 truncate">{option.label}</span>
                </label>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
