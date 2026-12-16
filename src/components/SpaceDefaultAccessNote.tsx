import { useTranslation } from 'react-i18next';
import { HiOutlineShieldCheck } from 'react-icons/hi';
import type { SpaceType } from '../types/buildingSpace';
import { SPACE_DEFAULT_ACCESS, type SpaceAccessPart, type SpaceDefaultAccess } from '../utils/spaceDefaultAccess';
import { Alert, Button } from './ui';

/**
 * What a kind of space may enter by itself — the entrances, the parking and the elevators of its building — above the access tabs of the
 * space form: what was found for the building, whether it is already in the form, and a button to add it to the access chosen so far.
 * Shows nothing for a type without such a rule.
 */
export function SpaceDefaultAccessNote({ spaceType, buildingTitle, access, applied, isLoading, hasFloor, canApply, locationsFailed, elevatorsFailed, placementTabTitle, onApply }: {
  spaceType: SpaceType;
  /** `undefined` while no building is chosen. */
  buildingTitle: string | undefined;
  access: SpaceDefaultAccess | null;
  /** A new space whose access has not been touched: the default is what the form holds (and follows the building and floor). */
  applied: boolean;
  isLoading: boolean;
  hasFloor: boolean;
  /** There is something of the default that the form does not hold yet. */
  canApply: boolean;
  /** The zones / the elevators could not be read: what comes from them is not in the default (and is not «missing» either). */
  locationsFailed: boolean;
  elevatorsFailed: boolean;
  placementTabTitle: string;
  onApply: () => void;
}) {
  const { t, i18n } = useTranslation();
  const parts = SPACE_DEFAULT_ACCESS[spaceType];
  if (!parts) return null;

  const type = t(`buildingSpaces.spaceTypes.${spaceType}`);
  const list = new Intl.ListFormat(i18n.resolvedLanguage, { style: 'long', type: 'conjunction' });
  const partsText = (names: readonly SpaceAccessPart[]) => list.format(names.map((name) => t(`buildingSpaces.defaultAccess.parts.${name}`)));
  const isUnreadable = (part: SpaceAccessPart) => (part === 'elevators' ? elevatorsFailed : locationsFailed);
  const unreadable = parts.filter(isUnreadable);
  const missing = access ? parts.filter((part) => !isUnreadable(part) && access.found[part] === 0) : [];

  return (
    <Alert type="info" showIcon className="mb-4" title={t('buildingSpaces.defaultAccess.title', { type })}>
      <div className="space-y-2 text-sm" data-space-default-access={applied ? 'applied' : 'available'}>
        {!buildingTitle || !access ? (
          <p>{t('buildingSpaces.defaultAccess.noBuilding', { tab: placementTabTitle })}</p>
        ) : (
          <>
            <p>{t('buildingSpaces.defaultAccess.rule', { parts: partsText(parts), building: buildingTitle })}</p>
            <p>{applied
              ? t('buildingSpaces.defaultAccess.applied', { locations: access.locationIds.length, floors: access.elevatorFloorIds.length })
              : t('buildingSpaces.defaultAccess.available')}
            </p>
            {isLoading && <p>…</p>}
            {!isLoading && unreadable.length > 0 && (
              <p className="font-semibold">{t('buildingSpaces.defaultAccess.unreadable', { parts: partsText(unreadable) })}</p>
            )}
            {!isLoading && missing.length > 0 && (
              <p className="font-semibold">{t('buildingSpaces.defaultAccess.missing', { parts: partsText(missing) })}</p>
            )}
            {!isLoading && !hasFloor && parts.includes('elevators') && access.found.elevators > 0 && !elevatorsFailed && (
              <p>{t('buildingSpaces.defaultAccess.noFloor')}</p>
            )}
            {!applied && (
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" size="sm" icon={<HiOutlineShieldCheck />} disabled={isLoading || !canApply} onClick={onApply}>
                  {t('buildingSpaces.defaultAccess.apply')}
                </Button>
                {!canApply && !isLoading && <span>{t('buildingSpaces.defaultAccess.allGiven')}</span>}
              </div>
            )}
          </>
        )}
      </div>
    </Alert>
  );
}
