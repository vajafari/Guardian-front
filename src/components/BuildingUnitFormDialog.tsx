import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingById, searchBuildings } from '../api/buildingService';
import { addBuildingUnit, getBuildingUnitById, updateBuildingUnit } from '../api/buildingUnitService';
import { searchAllElevatorsWithFloors } from '../api/elevatorService';
import { listLocations } from '../api/locationService';
import type { Building } from '../types/building';
import type { BuildingFloor } from '../types/buildingFloor';
import {
  BuildingUnitError, type BuildingUnit, type BuildingUnitElevatorFloorFullInfo, type BuildingUnitErrorCode,
  type BuildingUnitFullInfo, type BuildingUnitSpace, type UnitType,
} from '../types/buildingUnit';
import type { ElevatorFullInfo } from '../types/elevator';
import type { Location } from '../types/location';
import { Alert, Button, Dialog, FormContainer, FormItem, Input, Spinner } from './ui';
import { LocationTreeSelect } from './LocationTreeSelect';
import { BuildingUnitSpaces } from './BuildingUnitSpaces';
import { ElevatorFloorChecklist } from './ElevatorFloorChecklist';
import { FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { useFormTabs } from '../hooks/useFormTabs';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';
import { withObjectName } from '../utils/objectTitle';

interface BuildingUnitFormDialogProps {
  isOpen: boolean;
  /**
   * The floor the tree or the floor page adds the unit to. Without it (the units page) the form has a placement tab to
   * choose the building and floor of a new unit, and shows them read-only for an existing one: the backend never moves a
   * unit to another floor.
   */
  buildingFloorId?: string;
  /** A row of the units grid (`BuildingUnitFullInfo`) also names the unit's building and floor for the placement tab. */
  unit: BuildingUnit | BuildingUnitFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

const UNIT_TYPE_OPTIONS: UnitType[] = [1, 2, 3, 4, 5];
const UNIT_TABS = ['details', 'access', 'elevatorFloors'] as const;
const UNIT_TABS_WITH_PLACEMENT = ['details', 'placement', 'access', 'elevatorFloors'] as const;
type UnitTab = (typeof UNIT_TABS_WITH_PLACEMENT)[number] | 'spaces';

export function BuildingUnitFormDialog({ isOpen, buildingFloorId, unit, onClose, onSaved }: BuildingUnitFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const hasPlacementTab = buildingFloorId === undefined;
  // The spaces the unit owns come with GetById; a unit without any has no such tab.
  const [spaces, setSpaces] = useState<BuildingUnitSpace[]>([]);
  const hasSpacesTab = spaces.length > 0;
  const tabs = useFormTabs<UnitTab>(titleId, [...(hasPlacementTab ? UNIT_TABS_WITH_PLACEMENT : UNIT_TABS), ...(hasSpacesTab ? ['spaces' as const] : [])]);
  const [buildingId, setBuildingId] = useState('');
  const [placementFloorId, setPlacementFloorId] = useState('');
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [floors, setFloors] = useState<BuildingFloor[]>([]);
  const [title, setTitle] = useState('');
  const [unitType, setUnitType] = useState<UnitType>(1);
  const [description, setDescription] = useState('');
  const [telephoneNumbers, setTelephoneNumbers] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [isEmpty, setIsEmpty] = useState(false);
  const [buildingArea, setBuildingArea] = useState('');
  const [residancePersons, setResidancePersons] = useState('0');
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [elevatorFloorIds, setElevatorFloorIds] = useState<string[]>([]);
  const [mappedElevatorFloors, setMappedElevatorFloors] = useState<BuildingUnitElevatorFloorFullInfo[]>([]);
  const [elevators, setElevators] = useState<ElevatorFullInfo[]>([]);
  const [areElevatorsLoading, setAreElevatorsLoading] = useState(false);
  const [elevatorsFailed, setElevatorsFailed] = useState(false);
  // The unit's location and elevator-floor maps come only from GetById; saving before they load would clear them.
  const [isUnitLoading, setIsUnitLoading] = useState(false);
  const [loadError, setLoadError] = useState<BuildingUnitErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<BuildingUnitErrorCode | null>(null);

  const isEdit = unit !== null;
  // Only a grid row knows where the unit is; the tree's and the floor page's units are placed by `buildingFloorId`.
  const unitPlacement = unit && 'floorTitle' in unit ? unit : null;

  const loadFloors = async (id: string) => {
    if (!id) {
      setFloors([]);
      return;
    }
    const building = await getBuildingById(id);
    setFloors(building?.floorsFullInfo ?? []);
  };

  const handleBuildingChange = (newBuildingId: string) => {
    setBuildingId(newBuildingId);
    setPlacementFloorId('');
    loadFloors(newBuildingId).catch(() => setFloors([]));
  };

  const fill = (source: BuildingUnit | null) => {
    setTitle(source ? String(source.title) : '');
    setUnitType(source?.unitType ?? 1);
    setDescription(source?.description ?? '');
    setTelephoneNumbers(source?.telephoneNumbers ?? '');
    setPostalCode(source?.postalCode ?? '');
    setIsEmpty(source?.isEmpty ?? false);
    setBuildingArea(source ? String(source.buildingArea) : '');
    setResidancePersons(source ? String(source.residancePersons) : '0');
    setLocationIds(source?.buildingUnitLocations.map((location) => location.locationId) ?? []);
    setElevatorFloorIds(source?.buildingUnitElevatorFloors.map((row) => row.elevatorFloorId) ?? []);
    setMappedElevatorFloors(source?.buildingUnitElevatorFloorsFullInfo ?? []);
    setSpaces(source?.spacesFullInfo ?? []);
  };

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    tabs.setActiveTab('details');
    fill(unit);
    setError(null);
    setLoadError(null);
    listLocations().then((result) => isCurrent && setLocations(result));

    setBuildingId('');
    setPlacementFloorId('');
    setFloors([]);
    // Only a new unit on the units page chooses its building and floor.
    if (hasPlacementTab && !unit) {
      searchBuildings()
        .then((result) => isCurrent && setBuildings(result))
        .catch(() => isCurrent && setBuildings([]));
    }

    setElevators([]);
    setElevatorsFailed(false);
    setAreElevatorsLoading(true);
    searchAllElevatorsWithFloors()
      .then((result) => isCurrent && setElevators(result))
      .catch(() => isCurrent && setElevatorsFailed(true))
      .finally(() => isCurrent && setAreElevatorsLoading(false));

    if (unit) {
      setIsUnitLoading(true);
      getBuildingUnitById(unit.id)
        .then((result) => isCurrent && fill(result))
        .catch((err) => isCurrent && setLoadError(err instanceof BuildingUnitError ? err.code : 'load-failed'))
        .finally(() => isCurrent && setIsUnitLoading(false));
    } else {
      setIsUnitLoading(false);
    }
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, unit]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isUnitLoading || loadError) return;
    setError(null);
    setIsSubmitting(true);

    const id = unit?.id ?? crypto.randomUUID();
    const payload = {
      id,
      buildingFloorId: buildingFloorId ?? unit?.buildingFloorId ?? placementFloorId,
      title: Number(title),
      description: description || null,
      telephoneNumbers: telephoneNumbers || null,
      postalCode: postalCode || null,
      isEmpty,
      unitType,
      buildingArea: Number(buildingArea),
      residancePersons: Number(residancePersons),
      buildingUnitLocations: locationIds.map((locationId) => ({ buildingUnitId: id, locationId })),
      buildingUnitElevatorFloors: elevatorFloorIds.map((elevatorFloorId) => ({ elevatorFloorId })),
    };

    try {
      if (isEdit) {
        await updateBuildingUnit(payload);
      } else {
        await addBuildingUnit(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof BuildingUnitError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      onRequestClose={onClose}
      width={800}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(50rem,calc(100dvh-2rem))] flex-col sm:my-6 sm:h-[min(50rem,calc(100dvh-3rem))]"
    >
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">
        {isEdit ? withObjectName(t('buildingUnits.editTitle'), unit?.title) : t('buildingUnits.addTitle')}
      </h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`buildingUnits.formSections.${tab}`)} />

        <FormTabPanel state={tabs} tab="details" busy={isUnitLoading}>
          <FormContainer className="space-y-4">
            {/* Read-only until GetById fills the form, so its result cannot overwrite what was typed. */}
            <FormSection title={t('buildingUnits.formSections.details')} disabled={isUnitLoading}>
              <FormItem label={t('buildingUnits.fields.title')} htmlFor="unitTitle" asterisk>
                <Input id="unitTitle" type="number" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('buildingUnits.fields.unitType')} htmlFor="unitType">
                <select
                  id="unitType"
                  className="input"
                  value={unitType}
                  onChange={(event) => setUnitType(Number(event.target.value) as UnitType)}
                >
                  {UNIT_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`buildingUnits.unitTypes.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('buildingUnits.fields.buildingArea')} htmlFor="unitBuildingArea" asterisk>
                <Input
                  id="unitBuildingArea"
                  type="number"
                  step="0.01"
                  value={buildingArea}
                  onChange={(event) => setBuildingArea(event.target.value)}
                  required
                />
              </FormItem>
              <FormItem label={t('buildingUnits.fields.residancePersons')} htmlFor="unitResidancePersons">
                <Input
                  id="unitResidancePersons"
                  type="number"
                  value={residancePersons}
                  onChange={(event) => setResidancePersons(event.target.value)}
                />
              </FormItem>
              <label className="flex select-none items-center gap-2 text-sm text-gray-600 dark:text-gray-300 @sm:col-span-2">
                <input
                  type="checkbox"
                  checked={isEmpty}
                  onChange={(event) => setIsEmpty(event.target.checked)}
                  className="accent-primary"
                />
                {t('buildingUnits.fields.isEmpty')}
              </label>
              <FormItem label={t('buildingUnits.fields.description')} htmlFor="unitDescription" className="@sm:col-span-2">
                <Input
                  id="unitDescription"
                  textArea
                  rows={2}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </FormItem>
            </FormSection>

            <FormSection title={t('buildingUnits.formSections.contact')} disabled={isUnitLoading}>
              <FormItem label={t('buildingUnits.fields.telephoneNumbers')} htmlFor="unitTelephoneNumbers">
                <Input
                  id="unitTelephoneNumbers"
                  value={telephoneNumbers}
                  onChange={(event) => setTelephoneNumbers(event.target.value)}
                />
              </FormItem>
              <FormItem label={t('buildingUnits.fields.postalCode')} htmlFor="unitPostalCode">
                <Input id="unitPostalCode" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} />
              </FormItem>
            </FormSection>
          </FormContainer>
        </FormTabPanel>

        {hasPlacementTab && (
          <FormTabPanel state={tabs} tab="placement" busy={isUnitLoading}>
            <FormContainer className="space-y-4">
              <FormSection title={t('buildingUnits.formSections.placement')} disabled={isUnitLoading}>
                {isEdit ? (
                  <>
                    <FormItem label={t('buildingUnits.fields.building')} htmlFor="unitBuilding">
                      <Input id="unitBuilding" value={unitPlacement?.buildingTitle ?? ''} disabled readOnly />
                    </FormItem>
                    <FormItem label={t('buildingUnits.fields.buildingFloor')} htmlFor="unitFloor">
                      <Input id="unitFloor" value={unitPlacement?.floorTitle ?? ''} disabled readOnly />
                    </FormItem>
                    <p className="text-sm text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('buildingUnits.placementLocked')}</p>
                  </>
                ) : (
                  <>
                    <FormItem label={t('buildingUnits.fields.building')} htmlFor="unitBuilding" asterisk>
                      <select
                        id="unitBuilding"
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
                    <FormItem label={t('buildingUnits.fields.buildingFloor')} htmlFor="unitFloor" asterisk>
                      <select
                        id="unitFloor"
                        className="input"
                        value={placementFloorId}
                        onChange={(event) => setPlacementFloorId(event.target.value)}
                        required
                      >
                        <option value="">—</option>
                        {floors.map((floor) => (
                          <option key={floor.id} value={floor.id}>
                            {floor.title}
                          </option>
                        ))}
                      </select>
                    </FormItem>
                  </>
                )}
              </FormSection>
            </FormContainer>
          </FormTabPanel>
        )}

        <FormTabPanel state={tabs} tab="access" busy={isUnitLoading}>
          {isUnitLoading ? (
            <div className="flex justify-center py-10"><Spinner size={28} /></div>
          ) : (
            <LocationTreeSelect
              id="unitLocations"
              label={t('buildingUnits.fields.locations')}
              locations={locations}
              selectedIds={locationIds}
              onChange={setLocationIds}
            />
          )}
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="elevatorFloors" busy={isUnitLoading || areElevatorsLoading}>
          <ElevatorFloorChecklist
            id="unitElevatorFloors"
            label={t('buildingUnits.fields.elevatorFloors')}
            groups={toElevatorFloorGroups(elevators, mappedElevatorFloors)}
            selectedIds={elevatorFloorIds}
            onChange={setElevatorFloorIds}
            isLoading={isUnitLoading || areElevatorsLoading}
            emptyText={t('buildingUnits.elevatorFloorsEmpty')}
            notice={elevatorsFailed ? t('buildingUnits.elevatorsLoadError') : null}
          />
        </FormTabPanel>

        {hasSpacesTab && (
          <FormTabPanel state={tabs} tab="spaces">
            <BuildingUnitSpaces spaces={spaces} />
          </FormTabPanel>
        )}

        <div className="mt-4 shrink-0 border-t border-gray-200 pt-4 dark:border-gray-700">
          {(loadError || error) && (
            <Alert type="danger" className="mb-3">
              {t(`buildingUnits.errors.${loadError ?? error}`)}
            </Alert>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="solid" type="submit" loading={isSubmitting || isUnitLoading} disabled={Boolean(loadError)}>
              {t(isSubmitting ? 'buildingUnits.saving' : 'buildingUnits.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
