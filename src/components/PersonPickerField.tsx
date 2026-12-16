import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineUser, HiOutlineUsers } from 'react-icons/hi2';
import { getPersonSummaries } from '../api/personService';
import type { PersonSummary } from '../types/person';
import { personDisplayName } from '../utils/personGrid';
import { PersonPickerDialog } from './PersonPickerDialog';
import { PickerField, type PickerItem } from './PickerField';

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
 * A form field that chooses people on a grid (PersonPickerDialog) instead of a drop-down, in the look of every grid picker
 * (`PickerField`): the chosen person with their number, or a count and removable chips; when required, the native validity.
 * The dialog opens with the current value ticked, so reopening it — in add or edit mode — shows what was chosen.
 */
export function PersonPickerField({
  id, mode, value, onChange, title, required = false, disabled = false, activeOnly, disabledIds, profileKey, emptyText,
}: PersonPickerFieldProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [people, setPeople] = useState<ReadonlyMap<string, PersonSummary>>(new Map());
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

  const label = (personId: string) => {
    const person = people.get(personId);
    return person ? personDisplayName(person) : '…';
  };
  const items: PickerItem[] = value.map((personId) => {
    const person = people.get(personId);
    return { id: personId, label: label(personId), detail: person ? t('personPicker.number', { number: person.personNumberOnDevice }) : undefined };
  });
  if (mode === 'multiple') items.sort((first, second) => first.label.localeCompare(second.label));

  return (
    <>
      <PickerField id={id} mode={mode} items={items} icon={mode === 'single' ? HiOutlineUser : HiOutlineUsers}
        emptyText={emptyText ?? t('personPicker.none')} listLabel={title} required={required} requiredMessage={t('personPicker.required')}
        disabled={disabled} onOpen={() => setIsOpen(true)} onRemove={(personId) => onChange(value.filter((other) => other !== personId))} />
      {isOpen && (
        <PersonPickerDialog title={title} mode={mode} selectedIds={value} activeOnly={activeOnly} disabledIds={disabledIds}
          profileKey={profileKey} selectedNames={new Map(items.filter(({ label: name }) => name !== '…').map(({ id: personId, label: name }) => [personId, name]))}
          onClose={() => setIsOpen(false)}
          onConfirm={(ids) => {
            onChange(mode === 'single' ? ids.slice(0, 1) : ids);
            setIsOpen(false);
          }} />
      )}
    </>
  );
}
