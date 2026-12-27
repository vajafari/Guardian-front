import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import { SearchableSelect } from './SearchableSelect';
import { Alert } from './ui';

interface AccessLevelSelectProps {
  id: string;
  /** Id of the chosen level; '' = none. */
  value: string;
  /** Title of the saved level: shown while the list is read, and when it cannot be read. */
  savedTitle?: string | null;
  onChange: (accessLevelId: string) => void;
}

/**
 * The one access level of a unit or a space: the doors its people pass. It reads the levels itself. An inactive level is
 * marked, because nobody passes a door through it.
 */
export function AccessLevelSelect({ id, value, savedTitle, onChange }: AccessLevelSelectProps) {
  const { t } = useTranslation();
  // null: still being read.
  const [levels, setLevels] = useState<AccessLevelListItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    getAllAccessLevels()
      .then((result) => isCurrent && setLevels(result))
      .catch(() => {
        if (!isCurrent) return;
        setLevels([]);
        setFailed(true);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const isListed = levels?.some((level) => level.id === value) ?? false;

  return (
    <>
      <SearchableSelect id={id} value={value} onChange={onChange} loading={levels === null}>
        <option value="">{t('accessLevels.picker.none')}</option>
        {value && !isListed && <option value={value}>{savedTitle || '…'}</option>}
        {levels?.map((level) => (
          <option key={level.id} value={level.id}>
            {level.isActive ? level.title : t('accessLevels.picker.inactive', { title: level.title })}
          </option>
        ))}
      </SearchableSelect>
      {failed && <Alert type="warning" showIcon className="mt-3">{t('accessLevels.picker.loadError')}</Alert>}
    </>
  );
}
