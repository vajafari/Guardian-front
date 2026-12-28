import { useTranslation } from 'react-i18next';
import { PUSH_CONNECTION, STANDALONE_CONNECTION } from '../types/device';
import { Alert } from './ui';

/** Shown for a parking door with a reader on a standalone board: that board does not ask the server about the car. */
export function StandaloneBoardAlert({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <Alert type="warning" showIcon className={className}>
      {t('buildingDoors.standaloneBoardHint', {
        standalone: t(`devices.connectionModes.${STANDALONE_CONNECTION}`),
        push: t(`devices.connectionModes.${PUSH_CONNECTION}`),
      })}
    </Alert>
  );
}
