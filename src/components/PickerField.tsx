import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IconType } from 'react-icons';
import { HiOutlineTableCells, HiOutlineXMark } from 'react-icons/hi2';
import RawButton from './ui/Button';

/** A chosen record as a picker field shows it: its title and, when known, a second line (number, floor, type, …). */
export interface PickerItem {
  id: string;
  label: string;
  detail?: string;
}

export interface PickerFieldProps {
  /** Id of the open button, for the form label's htmlFor. */
  id: string;
  mode: 'single' | 'multiple';
  /** The chosen records ([] or one in single mode). */
  items: readonly PickerItem[];
  /** The icon of what is chosen (a person, a unit, a space, a group, …). */
  icon: IconType;
  /** Text when nothing is chosen. */
  emptyText: string;
  /** Text while the field cannot be opened yet (e.g. «choose a building first»); the button is disabled. */
  blockedText?: string;
  /** Accessible name of the list of chosen records (multiple mode); usually the field's label. */
  listLabel: string;
  required?: boolean;
  /** Message of the native validity when required and empty. */
  requiredMessage?: string;
  disabled?: boolean;
  showSelectedItems?: boolean;
  /** For a narrow column: the open button stands under the choice, whose text may take more lines. */
  stacked?: boolean;
  onOpen: () => void;
  /** Takes a record out of the choice: × on each chip (multiple), × beside the choice (single, when not required). */
  onRemove?: (id: string) => void;
}

/**
 * The one look of every field that chooses records on a grid (people, units, spaces, park place groups, …): a card with the
 * icon of what is chosen, the choice (single: its title and second line; multiple: a count and removable chips) and a
 * «choose from grid» / «change» button at its end. The whole card opens the grid. When required, a hidden input carries the
 * native validity, so the form's submit stops on it, `useFormTabs` opens its tab and the card turns red until something is chosen.
 */
export function PickerField({
  id, mode, items, icon: Icon, emptyText, blockedText, listLabel, required = false, requiredMessage, disabled = false,
  showSelectedItems = true, stacked = false, onOpen, onRemove,
}: PickerFieldProps) {
  const { t } = useTranslation();
  const [invalidReported, setInvalidReported] = useState(false);
  const requiredRef = useRef<HTMLInputElement>(null);
  const hasValue = items.length > 0;
  const blocked = disabled || Boolean(blockedText);
  // Red after the form reported the field missing, until something is chosen.
  const showInvalid = invalidReported && !hasValue;
  const summaryId = `${id}Summary`;
  const canRemove = Boolean(onRemove) && !disabled;

  useEffect(() => {
    requiredRef.current?.setCustomValidity(required && !hasValue ? requiredMessage ?? t('searchableSelect.required') : '');
  }, [hasValue, required, requiredMessage, t]);

  const open = () => {
    if (!blocked) onOpen();
  };
  const single = mode === 'single' ? items[0] : undefined;
  const textClass = stacked ? 'block [overflow-wrap:anywhere]' : 'block truncate';

  return (
    <div className="relative min-w-0">
      <div onClick={open}
        className={`rounded-xl border px-3 py-1.5 transition ${showInvalid ? 'border-error bg-error-subtle' : 'border-gray-100 bg-gray-100 dark:border-gray-700 dark:bg-gray-700'} ${blocked ? (disabled ? 'opacity-60' : '') : 'cursor-pointer hover:border-primary/40'}`}>
        <div className={`flex min-h-8 items-center ${stacked ? 'flex-wrap gap-2' : 'gap-3'}`}>
          <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${hasValue ? 'bg-primary-subtle text-primary' : 'bg-white text-gray-400 dark:bg-gray-800'}`}>
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <span id={summaryId} className="min-w-0 flex-1">
            {single ? (
              <>
                <span className={`${textClass} font-semibold text-gray-900 dark:text-gray-100`}>{single.label}</span>
                {single.detail && <span className={`${textClass} text-xs text-gray-500 dark:text-gray-400`}>{single.detail}</span>}
              </>
            ) : hasValue ? (
              <span className={`${textClass} text-sm font-semibold text-gray-900 dark:text-gray-100`}>{t('common.selectedCount', { count: items.length })}</span>
            ) : (
              <span className={`${textClass} text-sm text-gray-500 dark:text-gray-400`}>{blockedText ?? emptyText}</span>
            )}
          </span>
          {single && canRemove && !required && (
            <button type="button" className="grid size-7 shrink-0 place-items-center rounded text-gray-500 hover:bg-white hover:text-error dark:hover:bg-gray-800"
              aria-label={t('picker.clear', { name: single.label })} title={t('picker.clear', { name: single.label })}
              onClick={(event) => {
                event.stopPropagation();
                onRemove?.(single.id);
              }}>
              <HiOutlineXMark aria-hidden="true" />
            </button>
          )}
          <RawButton id={id} type="button" size="xs" icon={<HiOutlineTableCells />} disabled={blocked} aria-describedby={summaryId}
            className={`${stacked ? 'w-full' : 'shrink-0'} ${blocked ? 'pointer-events-none' : ''}`}
            onClick={(event) => {
              event.stopPropagation();
              open();
            }}>
            {t(hasValue ? 'picker.change' : 'picker.open')}
          </RawButton>
        </div>
        {mode === 'multiple' && hasValue && showSelectedItems && (
          <ul className="mb-1 mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto" aria-label={listLabel}>
            {items.map((item) => (
              <li key={item.id} title={item.detail ? `${item.label} — ${item.detail}` : item.label}
                className="flex max-w-full items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 text-sm text-gray-700 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200">
                <span className={textClass}>{item.label}</span>
                {canRemove && (
                  <button type="button" className="rounded text-gray-500 hover:text-error" aria-label={t('picker.remove', { name: item.label })}
                    onClick={(event) => {
                      event.stopPropagation();
                      onRemove?.(item.id);
                    }}>
                    <HiOutlineXMark aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {required && (
        <input ref={requiredRef} tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute bottom-0 start-0 h-px w-px opacity-0"
          value={items.map((item) => item.id).join(',')} required onChange={() => {}} onInvalid={() => setInvalidReported(true)}
          onFocus={() => document.getElementById(id)?.focus()} />
      )}
    </div>
  );
}
