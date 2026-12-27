import { useTranslation } from 'react-i18next';
import { HiOutlineShieldCheck } from 'react-icons/hi';
import type { SpaceType } from '../types/buildingSpace';
import { SPACE_TYPES_WITH_DEFAULT_ACCESS, type SpaceDefaultAccess } from '../utils/spaceDefaultAccess';
import { Alert, Button } from './ui';

/**
 * The elevator floors a kind of space gets by itself (its own floor in the building's elevators), above the elevator floors of the
 * space form: whether they are already in the form, what is missing, and a button to add them to the floors chosen so far.
 * Shows nothing for a type without such a rule.
 */
export function SpaceDefaultAccessNote({ spaceType, buildingTitle, access, applied, isLoading, hasFloor, canApply, elevatorsFailed, placementTabTitle, onApply }: {
  spaceType: SpaceType;
  /** `undefined` while no building is chosen. */
  buildingTitle: string | undefined;
  access: SpaceDefaultAccess | null;
  /** A new space whose floors have not been touched: the default is what the form holds (and follows the building and floor). */
  applied: boolean;
  isLoading: boolean;
  hasFloor: boolean;
  /** There is something of the default that the form does not hold yet. */
  canApply: boolean;
  /** The elevators could not be read: there is no default (and nothing is «missing» either). */
  elevatorsFailed: boolean;
  placementTabTitle: string;
  onApply: () => void;
}) {
  const { t } = useTranslation();
  if (!SPACE_TYPES_WITH_DEFAULT_ACCESS.includes(spaceType)) return null;

  return (
    <Alert type="info" showIcon className="mb-4"
      title={t('buildingSpaces.defaultAccess.title', { type: t(`buildingSpaces.spaceTypes.${spaceType}`) })}>
      <div className="space-y-2 text-sm" data-space-default-access={applied ? 'applied' : 'available'}>
        {!buildingTitle || !access ? (
          <p>{t('buildingSpaces.defaultAccess.noBuilding', { tab: placementTabTitle })}</p>
        ) : (
          <>
            <p>{t('buildingSpaces.defaultAccess.rule', { building: buildingTitle })}</p>
            <p>{applied
              ? t('buildingSpaces.defaultAccess.applied', { floors: access.elevatorFloorIds.length })
              : t('buildingSpaces.defaultAccess.available')}
            </p>
            {isLoading && <p>…</p>}
            {!isLoading && elevatorsFailed && <p className="font-semibold">{t('buildingSpaces.defaultAccess.unreadable')}</p>}
            {!isLoading && !elevatorsFailed && access.elevatorCount === 0 && (
              <p className="font-semibold">{t('buildingSpaces.defaultAccess.missing')}</p>
            )}
            {!isLoading && !hasFloor && access.elevatorCount > 0 && <p>{t('buildingSpaces.defaultAccess.noFloor')}</p>}
            {!applied && (
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" size="sm" icon={<HiOutlineShieldCheck />} disabled={isLoading || !canApply} onClick={onApply}>
                  {t('buildingSpaces.defaultAccess.apply')}
                </Button>
                {!canApply && !isLoading && access.elevatorFloorIds.length > 0 && <span>{t('buildingSpaces.defaultAccess.allGiven')}</span>}
              </div>
            )}
          </>
        )}
      </div>
    </Alert>
  );
}
