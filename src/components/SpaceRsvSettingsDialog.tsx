import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntityBuildingsByBuilding } from '../api/finReferenceDataService';
import { searchServiceBillingTypesByEntity } from '../api/serviceBillingTypeService';
import type { BuildingSpaceFullInfo } from '../types/buildingSpace';
import type { ServiceBillingType } from '../types/serviceBillingType';
import { Button, Dialog } from './ui';
import { ReservationSettingForm } from './ReservationSettingForm';
import { MembershipSettingForm } from './MembershipSettingForm';

interface SpaceRsvSettingsDialogProps {
  space: BuildingSpaceFullInfo | null;
  onClose: () => void;
}

type Tab = 'reservation' | 'membership';

function SpaceRsvSettingsBody({ space }: { space: BuildingSpaceFullInfo }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>(space.isReservable ? 'reservation' : 'membership');
  const [billingTypes, setBillingTypes] = useState<ServiceBillingType[]>([]);
  const [hasAccountingEntity, setHasAccountingEntity] = useState(true);

  useEffect(() => {
    searchAccountingEntityBuildingsByBuilding(space.buildingId)
      .then((rows) => {
        const accountingEntityId = rows[0]?.accountingEntityId;
        setHasAccountingEntity(Boolean(accountingEntityId));
        return accountingEntityId ? searchServiceBillingTypesByEntity(accountingEntityId) : [];
      })
      .then(setBillingTypes)
      .catch(() => setBillingTypes([]));
  }, [space.buildingId]);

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
      {!hasAccountingEntity && <p className="text-xs text-amber-600 mb-3">{t('rsvSettings.noAccountingEntity')}</p>}
      {tab === 'reservation' && space.isReservable && <ReservationSettingForm buildingSpaceId={space.id} billingTypes={billingTypes} />}
      {tab === 'membership' && space.isMembershipEnabled && <MembershipSettingForm buildingSpaceId={space.id} billingTypes={billingTypes} />}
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
