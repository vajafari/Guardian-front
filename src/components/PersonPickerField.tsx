import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTableCells, HiOutlineXMark } from 'react-icons/hi2';
import { getPersonSummaries } from '../api/personService';
import type { PersonSummary } from '../types/person';
import { personDisplayName } from '../utils/personGrid';
import { PersonPickerDialog } from './PersonPickerDialog';
import RawButton from './ui/Button';

export interface PersonPickerFieldProps {
  /** Id of the open button, for the form label's htmlFor. */
  id: string;
  mode: 'single' | 'multiple';
  /** Chosen person ids ([] or [id] in single mode). */
  value: readonly string[];
  onChange: (personIds: string[]) => void;
  /** Dialog title; usually the field's label. */
  title: string;
  required?: boolean;
  disabled?: boolean;
  activeOnly?: boolean;
  /** People that cannot be chosen (shown in the grid but not selectable). */
  disabledIds?: readonly string[];
  profileKey?: string;
  /** Text when nothing is chosen (default «انتخاب نشده»). */
  emptyText?: string;
}

/**
 * A form field that chooses people on a grid (PersonPickerDialog) instead of a drop-down: a «choose from grid» button, the
 * chosen people as chips (removable unless disabled) and, when required, a hidden input that carries the native validity.
 * The dialog opens with the current value ticked, so reopening it — in add or edit mode — shows what was chosen.
 */
export function PersonPickerField({
  id, mode, value, onChange, title, required = false, disabled = false, activeOnly, disabledIds, profileKey, emptyText,
}: PersonPickerFieldProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [people, setPeople] = useState<ReadonlyMap<string, PersonSummary>>(new Map());
  const requiredRef = useRef<HTMLInputElement>(null);
  const missing = value.filter((personId) => !people.has(personId));
  const missingKey = missing.join(',');

  // Names of chosen people not seen yet (the saved value of an edit form, or people chosen on another grid page).
  useEffect(() => {
    if (!missingKey) return;
    const controller = new AbortController();
    getPersonSummaries(missingKey.split(','), controller.signal).then((found) => {
      if (controller.signal.aborted) return;
      setPeople((current) => new Map([...current, ...found.map((person) => [person.id, person] as const)]));
    }).catch(() => {});
    return () => controller.abort();
  }, [missingKey]);

  useEffect(() => {
    requiredRef.current?.setCustomValidity(required && value.length === 0 ? t('personPicker.required') : '');
  }, [required, t, value.length]);

  const label = (personId: string) => {
    const person = people.get(personId);
    return person ? personDisplayName(person) : '…';
  };
  const summaryId = `${id}Summary`;
  const summary = value.length === 0
    ? emptyText ?? t('personPicker.none')
    : mode === 'single' ? label(value[0]) : t('common.selectedCount', { count: value.length });

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center gap-2">
        <RawButton id={id} type="button" size="sm" icon={<HiOutlineTableCells />} disabled={disabled} aria-describedby={summaryId}
          className={disabled ? 'pointer-events-none' : undefined} onClick={() => !disabled && setIsOpen(true)}>
          {t('personPicker.open')}
        </RawButton>
        <span id={summaryId} className={`min-w-0 truncate text-sm ${mode === 'single' && value.length ? 'font-semibold text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-300'}`}>
          {summary}
        </span>
        {mode === 'single' && value.length > 0 && !disabled && !required && (
          <button type="button" className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            aria-label={t('personPicker.clear', { name: label(value[0]) })} onClick={() => onChange([])}>
            <HiOutlineXMark aria-hidden="true" />
          </button>
        )}
      </div>
      {required && (
        <input ref={requiredRef} tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute bottom-0 start-0 h-px w-px opacity-0"
          value={value.join(',')} required onChange={() => {}} onFocus={() => document.getElementById(id)?.focus()} />
      )}
      {mode === 'multiple' && value.length > 0 && (
        <ul className="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto" aria-label={title}>
          {[...value].sort((first, second) => label(first).localeCompare(label(second))).map((personId) => (
            <li key={personId} className="flex max-w-full items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 text-sm text-gray-700 dark:bg-gray-700 dark:text-gray-200">
              <span className="truncate">{label(personId)}</span>
              {!disabled && (
                <button type="button" className="rounded text-gray-500 hover:text-error" aria-label={t('personPicker.remove', { name: label(personId) })}
                  onClick={() => onChange(value.filter((other) => other !== personId))}>
                  <HiOutlineXMark aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {isOpen && (
        // The dialog is a portal, but React events still bubble to the parent form and dialog: keep Escape and submit here.
        <div className="contents" onKeyDown={(event) => event.stopPropagation()} onSubmit={(event) => event.stopPropagation()}>
        <PersonPickerDialog title={title} mode={mode} selectedIds={value} activeOnly={activeOnly} disabledIds={disabledIds}
          profileKey={profileKey} onClose={() => setIsOpen(false)}
          onConfirm={(ids) => {
            onChange(mode === 'single' ? ids.slice(0, 1) : ids);
            setIsOpen(false);
          }} />
        </div>
      )}
    </div>
  );
}
