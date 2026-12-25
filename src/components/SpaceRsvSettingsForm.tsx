import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntityBuildingsByBuilding } from '../api/finReferenceDataService';
import { searchServiceBillingTypesByEntity } from '../api/serviceBillingTypeService';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import type { BuildingSpace } from '../types/buildingSpace';
import type { ServiceBillingType } from '../types/serviceBillingType';
import { MembershipSettingForm } from './MembershipSettingForm';
import { ReservationSettingForm } from './ReservationSettingForm';

export type SpaceRsvSettingsKind = 'reservation' | 'membership';

export function SpaceRsvSettingsForm({ space, kind }: { space: BuildingSpace; kind: SpaceRsvSettingsKind }) {
  const { t } = useTranslation();
  const { canAccess, canEdit } = useMenuAccess();
  const canLoadBillingTypes = canAccess([8000]) && canAccess([8007]);
  const readOnly = !canEdit(menuCodesForPath('/building-spaces'));
  const [billingTypes, setBillingTypes] = useState<ServiceBillingType[]>([]);
  const [hasAccountingEntity, setHasAccountingEntity] = useState(true);

  useEffect(() => {
    if (!canLoadBillingTypes) return;
    let active = true;
    searchAccountingEntityBuildingsByBuilding(space.buildingId)
      .then((rows) => {
        const accountingEntityId = rows[0]?.accountingEntityId;
        if (active) setHasAccountingEntity(Boolean(accountingEntityId));
        return active && accountingEntityId ? searchServiceBillingTypesByEntity(accountingEntityId) : [];
      })
      .then((types) => {
        if (active) setBillingTypes(types);
      })
      .catch(() => {
        if (active) setBillingTypes([]);
      });
    return () => {
      active = false;
    };
  }, [space.buildingId, canLoadBillingTypes]);

  const Form = kind === 'reservation' ? ReservationSettingForm : MembershipSettingForm;
  return (
    <>
      {!hasAccountingEntity && <p className="text-xs text-amber-600 mb-3">{t('rsvSettings.noAccountingEntity')}</p>}
      <Form key={space.id} buildingSpaceId={space.id} billingTypes={billingTypes} readOnly={readOnly} />
    </>
  );
}
