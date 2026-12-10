import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addBuildingSpace, getBuildingSpaceById, updateBuildingSpace } from '../api/buildingSpaceService';
import { getBuildingById, searchBuildings } from '../api/buildingService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { searchAllElevatorsWithFloors } from '../api/elevatorService';
import { listLocations } from '../api/locationService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import {
  BuildingSpaceError,
  type BuildingSpace,
  type BuildingSpaceElevatorFloorFullInfo,
  type BuildingSpaceErrorCode,
  type BuildingSpaceFullInfo,
  type SpaceNature,
  type SpaceType,
} from '../types/buildingSpace';
import type { Building } from '../types/building';
import type { BuildingFloor } from '../types/buildingFloor';
import type { BuildingUnit } from '../types/buildingUnit';
import type { ElevatorFullInfo } from '../types/elevator';
import type { Location } from '../types/location';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import { Alert, Button, Dialog, FormContainer, FormItem, Input, Spinner } from './ui';
import { FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { LocationTreeSelect } from './LocationTreeSelect';
import { ElevatorFloorChecklist } from './ElevatorFloorChecklist';
import { useFormTabs } from '../hooks/useFormTabs';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';

interface BuildingSpaceFormDialogProps {
  isOpen: boolean;
  space: BuildingSpaceFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

const EXCLUSIVE: SpaceNature = 1;
const SHARED: SpaceNature = 2;
const SPACE_TYPE_OPTIONS: SpaceType[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 99];
const SPACE_NATURE_OPTIONS: SpaceNature[] = [EXCLUSIVE, SHARED];
const SPACE_TABS = ['details', 'access', 'elevatorFloors'] as const;

export function BuildingSpaceFormDialog({ isOpen, space, onClose, onSaved }: BuildingSpaceFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, SPACE_TABS);
  const [buildingId, setBuildingId] = useState('');
  const [buildingFloorId, setBuildingFloorId] = useState('');
  const [ownerBuildingUnitId, setOwnerBuildingUnitId] = useState('');
  const [spaceType, setSpaceType] = useState<SpaceType>(1);
  const [spaceNature, setSpaceNature] = useState<SpaceNature>(EXCLUSIVE);
  const [spaceNumber, setSpaceNumber] = useState('');
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('');
  const [capacity, setCapacity] = useState('');
  const [isChargeable, setIsChargeable] = useState(false);
  const [isReservable, setIsReservable] = useState(false);
  const [isMembershipEnabled, setIsMembershipEnabled] = useState(false);
  const [accessLevelId, setAccessLevelId] = useState('');
  const [accessLevels, setAccessLevels] = useState<AccessLevelListItem[]>([]);
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [elevatorFloorIds, setElevatorFloorIds] = useState<string[]>([]);
  const [mappedElevatorFloors, setMappedElevatorFloors] = useState<BuildingSpaceElevatorFloorFullInfo[]>([]);
  const [elevators, setElevators] = useState<ElevatorFullInfo[]>([]);
  const [areElevatorsLoading, setAreElevatorsLoading] = useState(false);
  const [elevatorsFailed, setElevatorsFailed] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [floors, setFloors] = useState<BuildingFloor[]>([]);
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);

  // The grid row has no location or elevator-floor maps; saving before GetById loads them would clear both.
  const [isSpaceLoading, setIsSpaceLoading] = useState(false);
  const [loadError, setLoadError] = useState<BuildingSpaceErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<BuildingSpaceErrorCode | null>(null);

  const isEdit = space !== null;

  const loadBuildingScopedData = async (id: string) => {
    if (!id) {
      setFloors([]);
      setUnits([]);
      return;
    }
    const [building, buildingUnits] = await Promise.all([getBuildingById(id), searchBuildingUnitsByBuilding(id)]);
    setFloors(building?.floorsFullInfo ?? []);
    setUnits(buildingUnits);
  };

  const fill = (source: BuildingSpace | null, elevatorFloors: BuildingSpaceElevatorFloorFullInfo[] = []) => {
    setBuildingId(source?.buildingId ?? '');
    setBuildingFloorId(source?.buildingFloorId ?? '');
    setOwnerBuildingUnitId(source?.ownerBuildingUnitId ?? '');
    setSpaceType(source?.spaceType ?? 1);
    setSpaceNature(source?.spaceNature ?? EXCLUSIVE);
    setSpaceNumber(source?.spaceNumber ?? '');
    setTitle(source?.title ?? '');
    setArea(source?.area != null ? String(source.area) : '');
    setCapacity(source?.capacity != null ? String(source.capacity) : '');
    setIsChargeable(source?.isChargeable ?? false);
    setIsReservable(source?.isReservable ?? false);
    setIsMembershipEnabled(source?.isMembershipEnabled ?? false);
    setAccessLevelId(source?.accessLevelId ?? '');
    setLocationIds(source?.buildingSpaceLocations.map((location) => location.locationId) ?? []);
    setElevatorFloorIds(elevatorFloors.map((row) => row.elevatorFloorId));
    setMappedElevatorFloors(elevatorFloors);
    setIsActive(source?.isActive ?? true);
    setDescription(source?.description ?? '');
  };

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    tabs.setActiveTab('details');
    fill(space);
    setError(null);
    setLoadError(null);
    // Loaded one by one: a list the user may not read must not leave the others empty.
    searchBuildings().then((result) => isCurrent && setBuildings(result));
    listLocations().then((result) => isCurrent && setLocations(result));
    // The board's access levels need the board menu; without it the list stays empty and the space keeps its level.
    getAllAccessLevels()
      .then((result) => isCurrent && setAccessLevels(result))
      .catch(() => isCurrent && setAccessLevels([]));
    loadBuildingScopedData(space?.buildingId ?? '');

    setElevators([]);
    setElevatorsFailed(false);
    setAreElevatorsLoading(true);
    searchAllElevatorsWithFloors()
      .then((result) => isCurrent && setElevators(result))
      .catch(() => isCurrent && setElevatorsFailed(true))
      .finally(() => isCurrent && setAreElevatorsLoading(false));

    if (space) {
      setIsSpaceLoading(true);
      getBuildingSpaceById(space.id)
        .then((result) => isCurrent && fill(result, result.buildingSpaceElevatorFloorsFullInfo))
        .catch((err) => isCurrent && setLoadError(err instanceof BuildingSpaceError ? err.code : 'load-failed'))
        .finally(() => isCurrent && setIsSpaceLoading(false));
    } else {
      setIsSpaceLoading(false);
    }
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, space]);

  const handleBuildingChange = (newBuildingId: string) => {
    setBuildingId(newBuildingId);
    setBuildingFloorId('');
    setOwnerBuildingUnitId('');
    loadBuildingScopedData(newBuildingId);
  };

  const handleSpaceNatureChange = (newSpaceNature: SpaceNature) => {
    setSpaceNature(newSpaceNature);
    if (newSpaceNature === SHARED) {
      setOwnerBuildingUnitId('');
      setIsChargeable(false);
    } else {
      setIsReservable(false);
      setIsMembershipEnabled(false);
      setAccessLevelId('');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSpaceLoading || loadError) return;
    setError(null);
    setIsSubmitting(true);

    const id = space?.id ?? crypto.randomUUID();
    const payload = {
      id,
      buildingId,
      buildingFloorId: buildingFloorId || null,
      ownerBuildingUnitId: spaceNature === EXCLUSIVE ? ownerBuildingUnitId || null : null,
      spaceType,
      spaceNature,
      spaceNumber,
      title,
      area: area === '' ? null : Number(area),
      capacity: capacity === '' ? null : Number(capacity),
      isChargeable: spaceNature === EXCLUSIVE ? isChargeable : false,
      isReservable: spaceNature === SHARED ? isReservable : false,
      isMembershipEnabled: spaceNature === SHARED ? isMembershipEnabled : false,
      accessLevelId: spaceNature === SHARED ? accessLevelId || null : null,
      buildingSpaceLocations: locationIds.map((locationId) => ({ buildingSpaceId: id, locationId })),
      buildingSpaceElevatorFloors: elevatorFloorIds.map((elevatorFloorId) => ({ elevatorFloorId })),
      isActive,
      description: description || null,
      settingsInJson: null,
    };

    try {
      if (isEdit) {
        await updateBuildingSpace(payload);
      } else {
        await addBuildingSpace(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof BuildingSpaceError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  const checkboxClass = 'flex select-none items-center gap-2 text-sm text-gray-600 dark:text-gray-300';

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      onRequestClose={onClose}
      width={720}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(44rem,calc(100dvh-2rem))] flex-col sm:my-6 sm:h-[min(44rem,calc(100dvh-3rem))]"
    >
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? t('buildingSpaces.editTitle') : t('buildingSpaces.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`buildingSpaces.formSections.${tab}`)} />

        <FormTabPanel state={tabs} tab="details" busy={isSpaceLoading}>
          <FormContainer className="space-y-4">
            <FormSection title={t('buildingSpaces.formSections.details')} disabled={isSpaceLoading}>
              <FormItem label={t('buildingSpaces.fields.title')} htmlFor="spaceTitle" asterisk>
                <Input id="spaceTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.spaceNumber')} htmlFor="spaceNumber" asterisk>
                <Input id="spaceNumber" value={spaceNumber} onChange={(event) => setSpaceNumber(event.target.value)} required />
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.spaceType')} htmlFor="spaceType">
                <select
                  id="spaceType"
                  className="input"
                  value={spaceType}
                  onChange={(event) => setSpaceType(Number(event.target.value) as SpaceType)}
                >
                  {SPACE_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`buildingSpaces.spaceTypes.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.spaceNature')} htmlFor="spaceNature">
                <select
                  id="spaceNature"
                  className="input"
                  value={spaceNature}
                  onChange={(event) => handleSpaceNatureChange(Number(event.target.value) as SpaceNature)}
                >
                  {SPACE_NATURE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`buildingSpaces.spaceNatures.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.area')} htmlFor="spaceArea">
                <Input id="spaceArea" type="number" step="0.01" value={area} onChange={(event) => setArea(event.target.value)} />
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.capacity')} htmlFor="spaceCapacity">
                <Input id="spaceCapacity" type="number" value={capacity} onChange={(event) => setCapacity(event.target.value)} />
              </FormItem>
              <label className={`${checkboxClass} @sm:col-span-2`}>
                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                {t('buildingSpaces.fields.isActive')}
              </label>
              <FormItem label={t('buildingSpaces.fields.description')} htmlFor="spaceDescription" className="@sm:col-span-2">
                <Input id="spaceDescription" textArea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
              </FormItem>
            </FormSection>

            <FormSection title={t('buildingSpaces.formSections.placement')} disabled={isSpaceLoading}>
              <FormItem label={t('buildingSpaces.fields.building')} htmlFor="spaceBuilding" asterisk>
                <select
                  id="spaceBuilding"
                  className="input"
                  value={buildingId}
                  onChange={(event) => handleBuildingChange(event.target.value)}
                  required
                >
                  <option value="">—</option>
                  {buildings.map((building) => (
                    <option key={building.id} value={building.id}>
                      {building.title}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.buildingFloor')} htmlFor="spaceFloor">
                <select
                  id="spaceFloor"
                  className="input"
                  value={buildingFloorId}
                  onChange={(event) => setBuildingFloorId(event.target.value)}
                >
                  <option value="">—</option>
                  {floors.map((floor) => (
                    <option key={floor.id} value={floor.id}>
                      {floor.title}
                    </option>
                  ))}
                </select>
              </FormItem>
              {/* Only an exclusive space has an owner and can be charged. */}
              {spaceNature === EXCLUSIVE && (
                <>
                  <FormItem label={t('buildingSpaces.fields.ownerBuildingUnit')} htmlFor="spaceOwnerUnit">
                    <select
                      id="spaceOwnerUnit"
                      className="input"
                      value={ownerBuildingUnitId}
                      onChange={(event) => setOwnerBuildingUnitId(event.target.value)}
                    >
                      <option value="">{t('buildingSpaces.ownedByBuilding')}</option>
                      {units.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.title}
                        </option>
                      ))}
                    </select>
                  </FormItem>
                  <label className={`${checkboxClass} @sm:col-span-2`}>
                    <input type="checkbox" checked={isChargeable} onChange={(event) => setIsChargeable(event.target.checked)} className="accent-primary" />
                    {t('buildingSpaces.fields.isChargeable')}
                  </label>
                </>
              )}
            </FormSection>

            {/* Only a shared space is reserved or joined. */}
            {spaceNature === SHARED && (
              <FormSection title={t('buildingSpaces.formSections.reservation')} disabled={isSpaceLoading}>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 @sm:col-span-2">
                  <label className={checkboxClass}>
                    <input type="checkbox" checked={isReservable} onChange={(event) => setIsReservable(event.target.checked)} className="accent-primary" />
                    {t('buildingSpaces.fields.isReservable')}
                  </label>
                  <label className={checkboxClass}>
                    <input type="checkbox" checked={isMembershipEnabled} onChange={(event) => setIsMembershipEnabled(event.target.checked)} className="accent-primary" />
                    {t('buildingSpaces.fields.isMembershipEnabled')}
                  </label>
                </div>
                <FormItem label={t('buildingSpaces.fields.accessLevel')} htmlFor="spaceAccessLevel" className="@sm:col-span-2">
                  <select id="spaceAccessLevel" className="input" value={accessLevelId} onChange={(event) => setAccessLevelId(event.target.value)}>
                    <option value="">{t('buildingSpaces.noAccessLevel')}</option>
                    {/* The saved level, while the list loads or when it is not in the list the user may read. */}
                    {accessLevelId && !accessLevels.some((level) => level.id === accessLevelId) && (
                      <option value={accessLevelId}>{space?.accessLevelTitle ?? accessLevelId}</option>
                    )}
                    {accessLevels.map((level) => (
                      <option key={level.id} value={level.id}>
                        {level.title}
                      </option>
                    ))}
                  </select>
                </FormItem>
              </FormSection>
            )}
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="access" busy={isSpaceLoading}>
          {isSpaceLoading ? (
            <div className="flex justify-center py-10"><Spinner size={28} /></div>
          ) : (
            <LocationTreeSelect
              id="spaceLocations"
              label={t('buildingSpaces.fields.locations')}
              locations={locations}
              selectedIds={locationIds}
              onChange={setLocationIds}
            />
          )}
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="elevatorFloors" busy={isSpaceLoading || areElevatorsLoading}>
          <ElevatorFloorChecklist
            id="spaceElevatorFloors"
            label={t('buildingSpaces.fields.elevatorFloors')}
            groups={toElevatorFloorGroups(elevators, mappedElevatorFloors)}
            selectedIds={elevatorFloorIds}
            onChange={setElevatorFloorIds}
            isLoading={isSpaceLoading || areElevatorsLoading}
            emptyText={t('buildingSpaces.elevatorFloorsEmpty')}
            notice={elevatorsFailed ? t('buildingSpaces.elevatorsLoadError') : null}
          />
        </FormTabPanel>

        <div className="mt-4 shrink-0 border-t border-gray-200 pt-4 dark:border-gray-700">
          {(loadError || error) && (
            <Alert type="danger" className="mb-3">
              {t(`buildingSpaces.errors.${loadError ?? error}`)}
            </Alert>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="solid" type="submit" loading={isSubmitting || isSpaceLoading} disabled={Boolean(loadError)}>
              {isSubmitting ? t('buildingSpaces.saving') : t('buildingSpaces.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
