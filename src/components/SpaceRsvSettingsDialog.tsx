import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BuildingSpaceFullInfo } from '../types/buildingSpace';
import { Button, Dialog } from './ui';
import { SpaceRsvSettingsForm, type SpaceRsvSettingsKind } from './SpaceRsvSettingsForm';

interface SpaceRsvSettingsDialogProps {
  space: BuildingSpaceFullInfo | null;
  onClose: () => void;
}

function SpaceRsvSettingsBody({ space }: { space: BuildingSpaceFullInfo }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<SpaceRsvSettingsKind>(space.isReservable ? 'reservation' : 'membership');

  return (
    <>
      <div className="flex gap-2 mb-4">
        {space.isReservable && (
          <Button size="sm" variant={tab === 'reservation' ? 'solid' : 'default'} onClick={() => setTab('reservation')}>
            {t('rsvSettings.reservation.tab')}
          </Button>
        )}
        {space.isMembershipEnabled && (
          <Button size="sm" variant={tab === 'membership' ? 'solid' : 'default'} onClick={() => setTab('membership')}>
            {t('rsvSettings.membership.tab')}
          </Button>
        )}
      </div>
      <SpaceRsvSettingsForm space={space} kind={tab} />
    </>
  );
}

export function SpaceRsvSettingsDialog({ space, onClose }: SpaceRsvSettingsDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog isOpen={!!space} onClose={onClose} onRequestClose={onClose} width={900}>
      <h4 className="mb-1">{t('rsvSettings.title')}</h4>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">{space?.title}</p>
      {space && <SpaceRsvSettingsBody key={space.id} space={space} />}
    </Dialog>
  );
}
