import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { searchBuildingTrees } from '../api/buildingService';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { getFirstUnusedAccessLevelNumber, saveAccessLevel } from '../api/guardianControllerAccessLevelService';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import type { BuildingFullInfo } from '../types/buildingFloor';
import { AccessLevelError, type AccessLevelErrorCode, type AccessLevelFullInfo } from '../types/guardianControllerAccessLevel';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { AccessLevelPlacesTree } from './AccessLevelPlacesTree';
import { CheckTile, FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { useFormTabs } from '../hooks/useFormTabs';
import { withObjectName } from '../utils/objectTitle';

const ACCESS_LEVEL_TABS = ['details', 'places'] as const;
const ERROR_TABS: Partial<Record<AccessLevelErrorCode, typeof ACCESS_LEVEL_TABS[number]>> = {
  'title-invalid': 'details',
  'number-invalid': 'details',
  'number-duplicate': 'details',
  'details-required': 'details',
  'door-invalid': 'details',
  'place-invalid': 'places',
};

interface AccessLevelFormDialogProps {
  isOpen: boolean;
  accessLevel: AccessLevelFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

/** An access level: its board doors, and the units and spaces whose residents and users pass them. */
export function AccessLevelFormDialog({ isOpen, accessLevel, onClose, onSaved }: AccessLevelFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, ACCESS_LEVEL_TABS);
  const [accessLevelNumber, setAccessLevelNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [doorIds, setDoorIds] = useState<string[]>([]);
  const [boardDoors, setBoardDoors] = useState<BuildingDoorFullInfo[]>([]);
  const [doorsFailed, setDoorsFailed] = useState(false);
  // Ids of units and spaces together: the tree chooses both.
  const [placeIds, setPlaceIds] = useState<string[]>([]);
  // null: still being read, or not readable (placesFailed).
  const [buildings, setBuildings] = useState<BuildingFullInfo[] | null>(null);
  const [placesFailed, setPlacesFailed] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<AccessLevelErrorCode | null>(null);

  const isEdit = accessLevel !== null;

  const reset = () => {
    tabs.setActiveTab('details');
    setAccessLevelNumber(accessLevel ? String(accessLevel.accessLevelNumber) : '');
    setTitle(accessLevel?.title ?? '');
    setIsActive(accessLevel?.isActive ?? true);
    setDoorIds(accessLevel ? accessLevel.accessLevelDoorsFullInfo.map((door) => door.doorId) : []);
    setPlaceIds(accessLevel ? [...accessLevel.buildingUnitsFullInfo, ...accessLevel.buildingSpacesFullInfo].map((place) => place.id) : []);
    setDoorsFailed(false);
    setBuildings(null);
    setPlacesFailed(false);
    setError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    reset();
    searchAllBuildingDoors()
      .then((doors) => isCurrent && setBoardDoors(doors))
      .catch(() => isCurrent && setDoorsFailed(true));
    searchBuildingTrees()
      .then((result) => isCurrent && setBuildings(result))
      .catch(() => isCurrent && setPlacesFailed(true));
    if (!accessLevel) {
      getFirstUnusedAccessLevelNumber()
        .then((n) => isCurrent && setAccessLevelNumber(String(n)))
        .catch(() => {
          // Non-critical — the field stays empty and editable if this fails.
        });
    }
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, accessLevel]);

  // The level's own doors stay named while the list is read, and when it cannot be read.
  const doorOptions = new Map([
    ...(accessLevel?.accessLevelDoorsFullInfo ?? []).map((door) => [door.doorId, `${door.deviceTitle} — ${door.doorTitle}`] as const),
    ...boardDoors.map((door) => [door.id, `${door.deviceTitle} — ${door.title}`] as const),
  ]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const chosen = new Set(placeIds);
    const chosenIds = (places: readonly { id: string }[]) => places.filter((place) => chosen.has(place.id)).map((place) => place.id);
    try {
      await saveAccessLevel(
        {
          id: accessLevel?.id ?? crypto.randomUUID(),
          accessLevelNumber: Number(accessLevelNumber),
          title,
          isActive,
          accessLevelDoors: doorIds.map((doorId) => ({ doorId })),
          // Until the tree is read nobody has chosen on it: the level keeps its units and spaces.
          buildingUnitIds: buildings && chosenIds(buildings.flatMap((building) => building.floorsFullInfo.flatMap((floor) => floor.unitsFullInfo))),
          buildingSpaceIds: buildings && chosenIds(buildings.flatMap((building) => building.spacesFullInfo ?? [])),
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof AccessLevelError ? err.code : 'unknown';
      setError(code);
      const tab = ERROR_TABS[code];
      if (tab) tabs.setActiveTab(tab);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={860} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(42rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? withObjectName(t('accessLevels.editTitle'), accessLevel?.title) : t('accessLevels.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`accessLevels.tabs.${tab}`)} />
        <FormContainer size="sm" className="flex min-h-0 flex-1 flex-col">
          {error && (
            <Alert type="danger" className="mb-3 shrink-0">
              {t(`accessLevels.errors.${error}`)}
            </Alert>
          )}

          <FormTabPanel state={tabs} tab="details">
            <div className="space-y-4">
              <FormSection title={t('accessLevels.sections.details')}>
                <FormItem label={t('accessLevels.fields.title')} htmlFor="accessLevelTitle" className="@sm:col-span-2" asterisk>
                  <Input id="accessLevelTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
                </FormItem>
                <FormItem label={t('accessLevels.fields.accessLevelNumber')} htmlFor="accessLevelNumber" asterisk>
                  <Input
                    id="accessLevelNumber"
                    type="number"
                    value={accessLevelNumber}
                    onChange={(event) => setAccessLevelNumber(event.target.value)}
                    disabled={isEdit}
                    required
                  />
                </FormItem>
                <CheckTile checked={isActive} onChange={setIsActive}>{t('accessLevels.fields.isActive')}</CheckTile>
              </FormSection>

              <FormSection title={t('accessLevels.sections.doors')}>
                <FormItem label={t('accessLevels.fields.doors')} htmlFor="accessLevelDoors" className="@sm:col-span-2" asterisk>
                  <MultiSelectDropdown
                    id="accessLevelDoors"
                    inline
                    options={[...doorOptions].map(([value, label]) => ({ value, label }))}
                    selectedValues={doorIds}
                    onChange={setDoorIds}
                  />
                  {doorsFailed && <Alert type="warning" showIcon className="mt-3">{t('accessLevels.doorsLoadError')}</Alert>}
                </FormItem>
              </FormSection>
            </div>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="places" busy={buildings === null && !placesFailed}>
            <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('accessLevels.places.hint')}</p>
            <AccessLevelPlacesTree buildings={buildings} accessLevelId={accessLevel?.id ?? null} selectedIds={placeIds} onChange={setPlaceIds} failed={placesFailed} />
          </FormTabPanel>

          <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
            <Button variant="solid" block type="submit" loading={isSubmitting}>
              {isSubmitting ? t('accessLevels.saving') : t('accessLevels.save')}
            </Button>
          </div>
        </FormContainer>
      </form>
    </Dialog>
  );
}
