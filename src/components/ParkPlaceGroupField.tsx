import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listParkPlaceGroups } from '../api/parkPlaceGroupService';
import type { ParkPlaceGroupFullInfo } from '../types/parkPlaceGroup';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';
import { Alert, FormItem } from './ui';

interface ParkPlaceGroupFieldProps {
  id: string;
  label: string;
  /** Id of the chosen group; '' = none. */
  value: string;
  onChange: (parkPlaceGroupId: string) => void;
  /** What the group is for, under the field. */
  hint?: string;
  /** Reads the groups to choose from; it must stay the same function from one render to the next. Default: every group the user may see. */
  read?: () => Promise<ParkPlaceGroupFullInfo[]>;
  /** A group that is always a choice, such as the saved one: the user may have no access to its parking. */
  knownGroup?: { id: string; title: string | null; parkingTitle: string | null } | null;
  /** Whether the field may stay without a group. */
  allowEmpty?: boolean;
  /** Shows nothing when there is no group at all to choose. */
  hideWithoutChoices?: boolean;
  className?: string;
}

/** One park place group, each named with its parking and building. It reads the groups itself. */
export function ParkPlaceGroupField({
  id, label, value, onChange, hint, read = listParkPlaceGroups, knownGroup, allowEmpty = true, hideWithoutChoices = false, className,
}: ParkPlaceGroupFieldProps) {
  const { t, i18n } = useTranslation();
  // null: still being read.
  const [groups, setGroups] = useState<ParkPlaceGroupFullInfo[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    read()
      .then((result) => isCurrent && setGroups(result))
      .catch(() => {
        if (!isCurrent) return;
        setGroups([]);
        setFailed(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [read]);

  const options: SearchableSelectOption[] = (groups ?? []).map(({ id: groupId, title, parkingTitle, buildingTitle }) => ({
    value: groupId, label: title, description: [parkingTitle, buildingTitle].filter(Boolean).join(' · '),
  }));
  const addMissing = (groupId: string, title: string | null | undefined, parkingTitle: string | null | undefined) => {
    if (groupId && !options.some((option) => option.value === groupId)) {
      options.push({ value: groupId, label: title || (groups ? t('parkPlaceGroups.noAccess') : '…'), description: parkingTitle ?? undefined });
    }
  };
  if (knownGroup) addMissing(knownGroup.id, knownGroup.title, knownGroup.parkingTitle);
  addMissing(value, null, null);
  options.sort((a, b) => a.label.localeCompare(b.label, i18n.resolvedLanguage, { numeric: true }));

  if (hideWithoutChoices && options.length === 0 && !failed) return null;
  return (
    <FormItem label={label} htmlFor={id} className={className}>
      <SearchableSelect id={id} value={value} options={options} onChange={onChange} loading={groups === null} allowEmpty={allowEmpty}
        placeholder={t('parkPlaceGroups.none')} />
      {hint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
      {failed && <Alert type="warning" showIcon className="mt-3">{t('parkPlaceGroups.loadError')}</Alert>}
    </FormItem>
  );
}
