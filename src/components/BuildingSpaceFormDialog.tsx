import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addBuildingSpace, getBuildingSpaceById, updateBuildingSpace } from '../api/buildingSpaceService';
import { getBuildingById, searchBuildings } from '../api/buildingService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { listElevators } from '../api/elevatorService';
import {
  BuildingSpaceError,
  type BuildingSpace,
  type BuildingSpaceDetails,
  type BuildingSpaceElevatorFloorFullInfo,
  type BuildingSpaceErrorCode,
  type BuildingSpaceFullInfo,
  type SpaceNature,
  type SpaceType,
  acceptsVisitors,
  SPACE_NATURE_OPTIONS,
  SPACE_TYPE_OPTIONS,
} from '../types/buildingSpace';
import type { Building } from '../types/building';
import type { BuildingFloor } from '../types/buildingFloor';
import type { BuildingUnit } from '../types/buildingUnit';
import type { CountingDoorFullInfo, CountingIoType } from '../types/countingDoor';
import type { ElevatorFullInfo } from '../types/elevator';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { AccessLevelSelect } from './AccessLevelSelect';
import { CountingDoorsField, CountingIoTypeField } from './CountingDoorFields';
import { FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { ElevatorFloorChecklist } from './ElevatorFloorChecklist';
import { SpaceDefaultAccessNote } from './SpaceDefaultAccessNote';
import { useAccessLevelDoors } from '../hooks/useAccessLevelDoors';
import { useFormTabs } from '../hooks/useFormTabs';
import { countingDoorIdsOfLevel } from '../utils/countingDoors';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';
import { spaceDefaultAccess, withIds } from '../utils/spaceDefaultAccess';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';
import { VisitorAccessFields } from './VisitorAccessFields';
import { useVisitorModule } from '../hooks/useVisitorModule';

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
  const hasVisitorModule = useVisitorModule();
  const [buildingId, setBuildingId] = useState('');
  const [buildingFloorId, setBuildingFloorId] = useState('');
  const [ownerBuildingUnitId, setOwnerBuildingUnitId] = useState('');
  const [spaceType, setSpaceType] = useState<SpaceType>(1);
  // A parking or a storage room has no guests, so no tab for them.
  const hasVisitorsTab = hasVisitorModule && acceptsVisitors(spaceType);
  const tabs = useFormTabs<(typeof SPACE_TABS)[number] | 'visitors'>(titleId, [...SPACE_TABS, ...(hasVisitorsTab ? ['visitors' as const] : [])]);
  const [spaceNature, setSpaceNature] = useState<SpaceNature>(EXCLUSIVE);
  const [spaceNumber, setSpaceNumber] = useState('');
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('');
  const [capacity, setCapacity] = useState('');
  const [isChargeable, setIsChargeable] = useState(false);
  const [isReservable, setIsReservable] = useState(false);
  const [isMembershipEnabled, setIsMembershipEnabled] = useState(false);
  const [accessLevelId, setAccessLevelId] = useState('');
  const [countingIoType, setCountingIoType] = useState<CountingIoType>(1);
  const [countingDoorIds, setCountingDoorIds] = useState<string[]>([]);
  const [savedCountingDoors, setSavedCountingDoors] = useState<CountingDoorFullInfo[]>([]);
  const [elevatorFloorIds, setElevatorFloorIds] = useState<string[]>([]);
  // A new space whose elevator floors nobody changed holds the default floors of its type and building (see spaceDefaultAccess).
  const [elevatorFloorsTouched, setElevatorFloorsTouched] = useState(false);
  const [mappedElevatorFloors, setMappedElevatorFloors] = useState<BuildingSpaceElevatorFloorFullInfo[]>([]);
  const [visitorAccessLevelId, setVisitorAccessLevelId] = useState('');
  const [isVisitorCarAllowed, setIsVisitorCarAllowed] = useState(false);
  const [visitorElevatorFloorIds, setVisitorElevatorFloorIds] = useState<string[]>([]);
  const [mappedVisitorElevatorFloors, setMappedVisitorElevatorFloors] = useState<BuildingSpaceElevatorFloorFullInfo[]>([]);
  const [elevators, setElevators] = useState<ElevatorFullInfo[]>([]);
  const [areElevatorsLoading, setAreElevatorsLoading] = useState(false);
  const [elevatorsFailed, setElevatorsFailed] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [floors, setFloors] = useState<BuildingFloor[]>([]);
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [areBuildingsLoading, setAreBuildingsLoading] = useState(false);
  const [areFloorsLoading, setAreFloorsLoading] = useState(false);
  // Only the last building asked for may fill the floors and units (a slow answer of an earlier choice is dropped).
  const floorsRequest = useRef(0);

  // The grid row has no elevator-floor map and no counting doors; saving before GetById loads them would clear them.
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

  const fill = (source: BuildingSpace | null, details?: BuildingSpaceDetails) => {
    const elevatorFloors = details?.buildingSpaceElevatorFloorsFullInfo ?? [];
    const countingDoors = details?.buildingSpaceCountingDoorsFullInfo ?? [];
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
    setCountingIoType(details?.countingIoType ?? 1);
    setCountingDoorIds(countingDoors.map((door) => door.doorId));
    setSavedCountingDoors(countingDoors);
    setElevatorFloorIds(elevatorFloors.map((row) => row.elevatorFloorId));
    setMappedElevatorFloors(elevatorFloors);
    setElevatorFloorsTouched(false);
    setVisitorAccessLevelId(source?.visitorAccessLevelId ?? '');
    setIsVisitorCarAllowed(source?.isVisitorCarAllowed ?? false);
    setVisitorElevatorFloorIds(details?.buildingSpaceVisitorElevatorFloors.map((row) => row.elevatorFloorId) ?? []);
    setMappedVisitorElevatorFloors(details?.buildingSpaceVisitorElevatorFloorsFullInfo ?? []);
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
    loadBuildingScopedData(space?.buildingId ?? presetBuildingId ?? '');

    setElevators([]);
    setElevatorsFailed(false);
    setAreElevatorsLoading(true);
    listElevators()
      .then((result) => isCurrent && setElevators(result))
      .catch(() => isCurrent && setElevatorsFailed(true))
      .finally(() => isCurrent && setAreElevatorsLoading(false));

    if (space) {
      setIsSpaceLoading(true);
      getBuildingSpaceById(space.id)
        .then((result) => isCurrent && fill(result, result))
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
    }
  };

  // The default elevator floors of the type: the floor of the space in the building's elevators. A new space holds them until its floors
  // are changed by hand; an existing one keeps its floors and takes the default only through the button of the note.
  const building = buildings.find((candidate) => candidate.id === buildingId);
  const floor = floors.find((candidate) => candidate.id === buildingFloorId);
  const defaultAccess = useMemo(
    () => spaceDefaultAccess({ spaceType, building, floor, elevators }),
    [spaceType, building, floor, elevators],
  );
  const isDefaultAccessApplied = !isEdit && !elevatorFloorsTouched && defaultAccess !== null;
  const isDefaultAccessLoading = areBuildingsLoading || areElevatorsLoading || areFloorsLoading;
  const selectedElevatorFloorIds = isDefaultAccessApplied ? defaultAccess.elevatorFloorIds : elevatorFloorIds;

  const changeElevatorFloorIds = (ids: string[]) => {
    setElevatorFloorIds(ids);
    setElevatorFloorsTouched(true);
  };
  const elevatorFloorIdsWithDefault = withIds(selectedElevatorFloorIds, defaultAccess?.elevatorFloorIds ?? []);
  // The default is made from the building's elevators: save only once they are read.
  const isWaitingForDefaultAccess = isDefaultAccessApplied && isDefaultAccessLoading;

  // Only memberships have a traffic count. The counting doors of a space whose membership is off stay visible, because the save keeps them.
  const isCountingShown = (spaceNature === SHARED && isMembershipEnabled) || savedCountingDoors.length > 0 || countingDoorIds.length > 0;
  const levelDoors = useAccessLevelDoors(isOpen && isCountingShown ? accessLevelId : '');
  const areDoorsLoading = levelDoors.doors === null && !levelDoors.failed;
  const selectedCountingDoorIds = countingDoorIdsOfLevel(countingDoorIds, levelDoors.doors);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSpaceLoading || loadError || isWaitingForDefaultAccess || areDoorsLoading) return;
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: space?.id ?? crypto.randomUUID(),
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
      accessLevelId: accessLevelId || null,
      buildingSpaceElevatorFloors: selectedElevatorFloorIds.map((elevatorFloorId) => ({ elevatorFloorId })),
      visitorAccessLevelId: acceptsVisitors(spaceType) ? visitorAccessLevelId || null : null,
      isVisitorCarAllowed: acceptsVisitors(spaceType) && isVisitorCarAllowed,
      buildingSpaceVisitorElevatorFloors: acceptsVisitors(spaceType) ? visitorElevatorFloorIds.map((elevatorFloorId) => ({ elevatorFloorId })) : [],
      buildingSpaceCountingDoors: selectedCountingDoorIds.map((doorId) => ({ doorId })),
      countingIoType,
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
                <SearchableSelect
                  id="spaceType"
                  value={spaceType}
                  onChange={(nextValue) => setSpaceType(Number(nextValue) as SpaceType)} allowEmpty={false}>
                  {SPACE_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`buildingSpaces.spaceTypes.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('buildingSpaces.fields.spaceNature')} htmlFor="spaceNature">
                <SearchableSelect
                  id="spaceNature"
                  value={spaceNature}
                  onChange={(nextValue) => handleSpaceNatureChange(Number(nextValue) as SpaceNature)} allowEmpty={false}>
                  {SPACE_NATURE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`buildingSpaces.spaceNatures.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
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
          <FormContainer className="space-y-4">
            <FormSection title={t('buildingSpaces.formSections.access')} disabled={isSpaceLoading}>
              <FormItem label={t('buildingSpaces.fields.accessLevel')} htmlFor="spaceAccessLevel" className="@sm:col-span-2">
                <AccessLevelSelect id="spaceAccessLevel" value={accessLevelId} savedTitle={space?.accessLevelTitle} onChange={setAccessLevelId} />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('buildingSpaces.accessLevelHint')}</p>
              </FormItem>
            </FormSection>

            {isCountingShown && (
              <FormSection title={t('buildingSpaces.formSections.counting')} disabled={isSpaceLoading}>
                <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('buildingSpaces.countingHint')}</p>
                <CountingDoorsField id="spaceCountingDoors" accessLevelId={accessLevelId} levelDoors={levelDoors} savedDoors={savedCountingDoors}
                  selectedIds={selectedCountingDoorIds} onChange={setCountingDoorIds} countingIoType={countingIoType} />
                <CountingIoTypeField id="spaceCountingIoType" value={countingIoType} onChange={setCountingIoType} />
              </FormSection>
            )}
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="elevatorFloors" busy={isSpaceLoading || areElevatorsLoading}>
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('buildingSpaces.elevatorFloorsHint')}</p>
          {!isSpaceLoading && (
            <SpaceDefaultAccessNote spaceType={spaceType} buildingTitle={building?.title} access={defaultAccess} applied={isDefaultAccessApplied}
              isLoading={isDefaultAccessLoading} hasFloor={floor !== undefined}
              canApply={elevatorFloorIdsWithDefault.length > selectedElevatorFloorIds.length} elevatorsFailed={elevatorsFailed}
              placementTabTitle={t('buildingSpaces.formSections.placement')} onApply={() => changeElevatorFloorIds(elevatorFloorIdsWithDefault)} />
          )}
          {/* While the default is still being made, a hand change would freeze a half-read default. */}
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

        {hasVisitorsTab && (
          <FormTabPanel state={tabs} tab="visitors" busy={isSpaceLoading || areElevatorsLoading}>
            <VisitorAccessFields id="spaceVisitor" module="buildingSpaces" disabled={isSpaceLoading}
              accessLevelId={visitorAccessLevelId} savedAccessLevelTitle={space?.visitorAccessLevelTitle} onAccessLevelChange={setVisitorAccessLevelId}
              isCarAllowed={isVisitorCarAllowed} onCarAllowedChange={setIsVisitorCarAllowed}
              floorGroups={toElevatorFloorGroups(elevators, mappedVisitorElevatorFloors)}
              elevatorFloorIds={visitorElevatorFloorIds} onElevatorFloorsChange={setVisitorElevatorFloorIds}
              areFloorsLoading={isSpaceLoading || areElevatorsLoading} elevatorsFailed={elevatorsFailed} />
          </FormTabPanel>
        )}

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
            <Button variant="solid" type="submit" loading={isSubmitting || isSpaceLoading || isWaitingForDefaultAccess || areDoorsLoading} disabled={Boolean(loadError)}>
              {isSubmitting ? t('buildingSpaces.saving') : t('buildingSpaces.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
