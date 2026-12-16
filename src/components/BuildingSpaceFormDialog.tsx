import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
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
  SPACE_NATURE_OPTIONS,
  SPACE_TYPE_OPTIONS,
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
import { SpaceDefaultAccessNote } from './SpaceDefaultAccessNote';
import { useFormTabs } from '../hooks/useFormTabs';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';
import { spaceDefaultAccess, withIds } from '../utils/spaceDefaultAccess';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface BuildingSpaceFormDialogProps {
  isOpen: boolean;
  space: BuildingSpaceFullInfo | null;
  /** A new space starts on this building and floor (the buildings tree adds a space to a floor); both stay changeable. */
  presetBuildingId?: string;
  presetBuildingFloorId?: string;
  onClose: () => void;
  onSaved: () => void;
}

const EXCLUSIVE: SpaceNature = 1;
const SHARED: SpaceNature = 2;
const SPACE_TABS = ['details', 'placement', 'access', 'elevatorFloors'] as const;

export function BuildingSpaceFormDialog({ isOpen, space, presetBuildingId, presetBuildingFloorId, onClose, onSaved }: BuildingSpaceFormDialogProps) {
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
  // A new space whose access nobody changed holds the default access of its type and building (see spaceDefaultAccess).
  const [accessTouched, setAccessTouched] = useState(false);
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
  const [areBuildingsLoading, setAreBuildingsLoading] = useState(false);
  const [areLocationsLoading, setAreLocationsLoading] = useState(false);
  const [locationsFailed, setLocationsFailed] = useState(false);
  const [areFloorsLoading, setAreFloorsLoading] = useState(false);
  // Only the last building asked for may fill the floors and units (a slow answer of an earlier choice is dropped).
  const floorsRequest = useRef(0);

  // The grid row has no location or elevator-floor maps; saving before GetById loads them would clear both.
  const [isSpaceLoading, setIsSpaceLoading] = useState(false);
  const [loadError, setLoadError] = useState<BuildingSpaceErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<BuildingSpaceErrorCode | null>(null);

  const isEdit = space !== null;

  const loadBuildingScopedData = async (id: string) => {
    const request = ++floorsRequest.current;
    const isLatest = () => request === floorsRequest.current;
    if (!id) {
      setFloors([]);
      setUnits([]);
      setAreFloorsLoading(false);
      return;
    }
    setAreFloorsLoading(true);
    try {
      const [building, buildingUnits] = await Promise.all([getBuildingById(id), searchBuildingUnitsByBuilding(id)]);
      if (!isLatest()) return;
      setFloors(building?.floorsFullInfo ?? []);
      setUnits(buildingUnits);
    } catch {
      if (!isLatest()) return;
      setFloors([]);
      setUnits([]);
    } finally {
      if (isLatest()) setAreFloorsLoading(false);
    }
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
    setAccessTouched(false);
    setIsActive(source?.isActive ?? true);
    setDescription(source?.description ?? '');
  };

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    tabs.setActiveTab('details');
    fill(space);
    if (!space && presetBuildingId) {
      setBuildingId(presetBuildingId);
      setBuildingFloorId(presetBuildingFloorId ?? '');
    }
    setError(null);
    setLoadError(null);
    // Loaded one by one: a list the user may not read must not leave the others empty.
    setAreBuildingsLoading(true);
    searchBuildings()
      .then((result) => isCurrent && setBuildings(result))
      .catch(() => isCurrent && setBuildings([]))
      .finally(() => isCurrent && setAreBuildingsLoading(false));
    setLocationsFailed(false);
    setAreLocationsLoading(true);
    listLocations()
      .then((result) => isCurrent && setLocations(result))
      .catch(() => {
        if (!isCurrent) return;
        setLocations([]);
        setLocationsFailed(true);
      })
      .finally(() => isCurrent && setAreLocationsLoading(false));
    // The board's access levels need the board menu; without it the list stays empty and the space keeps its level.
    getAllAccessLevels()
      .then((result) => isCurrent && setAccessLevels(result))
      .catch(() => isCurrent && setAccessLevels([]));
    loadBuildingScopedData(space?.buildingId ?? presetBuildingId ?? '');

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
    const request = floorsRequest;
    return () => {
      isCurrent = false;
      request.current++;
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

  // The default access of the type: the entrances, parking and elevators of the building. A new space holds it until its access is
  // changed by hand; an existing one keeps its access and takes the default only through the button of the note.
  const building = buildings.find((candidate) => candidate.id === buildingId);
  const floor = floors.find((candidate) => candidate.id === buildingFloorId);
  const defaultAccess = useMemo(
    () => spaceDefaultAccess({ spaceType, building, floor, locations, elevators }),
    [spaceType, building, floor, locations, elevators],
  );
  const isDefaultAccessApplied = !isEdit && !accessTouched && defaultAccess !== null;
  const isDefaultAccessLoading = areBuildingsLoading || areLocationsLoading || areElevatorsLoading || areFloorsLoading;
  const selectedLocationIds = isDefaultAccessApplied ? defaultAccess.locationIds : locationIds;
  const selectedElevatorFloorIds = isDefaultAccessApplied ? defaultAccess.elevatorFloorIds : elevatorFloorIds;

  // The first change of either list keeps what the form holds in the other one.
  const changeLocationIds = (ids: string[]) => {
    setElevatorFloorIds(selectedElevatorFloorIds);
    setLocationIds(ids);
    setAccessTouched(true);
  };
  const changeElevatorFloorIds = (ids: string[]) => {
    setLocationIds(selectedLocationIds);
    setElevatorFloorIds(ids);
    setAccessTouched(true);
  };
  const applyDefaultAccess = () => {
    if (!defaultAccess) return;
    setLocationIds(withIds(selectedLocationIds, defaultAccess.locationIds));
    setElevatorFloorIds(withIds(selectedElevatorFloorIds, defaultAccess.elevatorFloorIds));
    setAccessTouched(true);
  };
  const canApplyDefaultAccess = defaultAccess !== null
    && (withIds(selectedLocationIds, defaultAccess.locationIds).length > selectedLocationIds.length
      || withIds(selectedElevatorFloorIds, defaultAccess.elevatorFloorIds).length > selectedElevatorFloorIds.length);
  const defaultAccessNote = (
    <SpaceDefaultAccessNote spaceType={spaceType} buildingTitle={building?.title} access={defaultAccess} applied={isDefaultAccessApplied}
      isLoading={isDefaultAccessLoading} hasFloor={floor !== undefined} canApply={canApplyDefaultAccess}
      locationsFailed={locationsFailed} elevatorsFailed={elevatorsFailed} placementTabTitle={t('buildingSpaces.formSections.placement')} onApply={applyDefaultAccess} />
  );
  // The default is made from the building's zones and elevators: save only once they are read.
  const isWaitingForDefaultAccess = isDefaultAccessApplied && isDefaultAccessLoading;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSpaceLoading || loadError || isWaitingForDefaultAccess) return;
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
      buildingSpaceLocations: selectedLocationIds.map((locationId) => ({ buildingSpaceId: id, locationId })),
      buildingSpaceElevatorFloors: selectedElevatorFloorIds.map((elevatorFloorId) => ({ elevatorFloorId })),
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
      width={800}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(58rem,calc(100dvh-2rem))] flex-col sm:my-6 sm:h-[min(58rem,calc(100dvh-3rem))]"
    >
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? withObjectName(t('buildingSpaces.editTitle'), space?.title) : t('buildingSpaces.addTitle')}</h4>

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
                  <SearchableSelect
                    id="spaceAccessLevel"
                    value={accessLevelId}
                    onChange={(value) => setAccessLevelId(value)}
                  >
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
                  </SearchableSelect>
                </FormItem>
              </FormSection>
            )}
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="placement" busy={isSpaceLoading}>
          <FormContainer className="space-y-4">
            <FormSection title={t('buildingSpaces.formSections.placement')} disabled={isSpaceLoading}>
              <FormItem label={t('buildingSpaces.fields.building')} htmlFor="spaceBuilding" asterisk>
                <SearchableSelect
                  id="spaceBuilding"
                  value={buildingId}
                  onChange={(value) => handleBuildingChange(value)}
                  required
                >
                  <option value="">—</option>
                  {buildings.map((building) => (
                    <option key={building.id} value={building.id}>
                      {building.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.buildingFloor')} htmlFor="spaceFloor">
                <SearchableSelect
                  id="spaceFloor"
                  value={buildingFloorId}
                  onChange={(value) => setBuildingFloorId(value)}
                >
                  <option value="">—</option>
                  {floors.map((floor) => (
                    <option key={floor.id} value={floor.id}>
                      {floor.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              {/* Only an exclusive space has an owner and can be charged. */}
              {spaceNature === EXCLUSIVE && (
                <>
                  <FormItem label={t('buildingSpaces.fields.ownerBuildingUnit')} htmlFor="spaceOwnerUnit">
                    <SearchableSelect
                      id="spaceOwnerUnit"
                      value={ownerBuildingUnitId}
                      onChange={(value) => setOwnerBuildingUnitId(value)}
                    >
                      <option value="">{t('buildingSpaces.ownedByBuilding')}</option>
                      {units.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.title}
                        </option>
                      ))}
                    </SearchableSelect>
                  </FormItem>
                  <label className={`${checkboxClass} @sm:col-span-2`}>
                    <input type="checkbox" checked={isChargeable} onChange={(event) => setIsChargeable(event.target.checked)} className="accent-primary" />
                    {t('buildingSpaces.fields.isChargeable')}
                  </label>
                </>
              )}
            </FormSection>
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="access" busy={isSpaceLoading}>
          {isSpaceLoading ? (
            <div className="flex justify-center py-10"><Spinner size={28} /></div>
          ) : (
            <>
              {defaultAccessNote}
              {/* While the default is still being made, a hand change would freeze a half-read default. */}
              <div inert={isWaitingForDefaultAccess || undefined}>
                <LocationTreeSelect
                  id="spaceLocations"
                  label={t('buildingSpaces.fields.locations')}
                  locations={locations}
                  selectedIds={selectedLocationIds}
                  onChange={changeLocationIds}
                />
              </div>
            </>
          )}
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="elevatorFloors" busy={isSpaceLoading || areElevatorsLoading}>
          {!isSpaceLoading && defaultAccessNote}
          <div inert={isWaitingForDefaultAccess || undefined}>
            <ElevatorFloorChecklist
              id="spaceElevatorFloors"
              label={t('buildingSpaces.fields.elevatorFloors')}
              groups={toElevatorFloorGroups(elevators, mappedElevatorFloors)}
              selectedIds={selectedElevatorFloorIds}
              onChange={changeElevatorFloorIds}
              isLoading={isSpaceLoading || areElevatorsLoading}
              emptyText={t('buildingSpaces.elevatorFloorsEmpty')}
              notice={elevatorsFailed ? t('buildingSpaces.elevatorsLoadError') : null}
            />
          </div>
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
            <Button variant="solid" type="submit" loading={isSubmitting || isSpaceLoading || isWaitingForDefaultAccess} disabled={Boolean(loadError)}>
              {isSubmitting ? t('buildingSpaces.saving') : t('buildingSpaces.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
