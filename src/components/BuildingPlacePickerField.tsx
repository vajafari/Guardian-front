import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCube, HiOutlineHome } from 'react-icons/hi2';
import { searchBuildingsWithFloors, searchBuildingsWithUnits } from '../api/buildingService';
import type { BuildingSpaceGridRow } from '../api/buildingSpaceService';
import type { BuildingUnitGridRow } from '../api/buildingUnitService';
import { BUILDING_SPACE_ENDPOINTS, BUILDING_UNIT_ENDPOINTS } from '../api/config';
import type { GridViewFilterGroup } from '../api/gridViewProtocol';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { buildingSpaceGridColumns } from '../utils/buildingSpaceGrid';
import { buildingUnitGridColumns, buildingUnitGridSort } from '../utils/buildingUnitGrid';
import { GridView } from './GridView';
import { PickerDialog, PickerSelectedOnly } from './PickerDialog';
import { PickerField, type PickerItem } from './PickerField';

export type BuildingPlaceKind = 'unit' | 'space';

/** A chosen unit or space: its id, the title shown in the field and, when known, a second line (floor, type). */
export type BuildingPlace = PickerItem;

const EXCLUSIVE_SPACE_NATURE = '1';

interface PickerDialogProps {
  kind: BuildingPlaceKind;
  mode: 'single' | 'multiple';
  buildingId?: string;
  exclusiveOnly: boolean;
  extraFilters?: readonly GridViewFilterGroup[];
  selected: readonly BuildingPlace[];
  title: string;
  profileKey: string;
  onClose: () => void;
  onConfirm: (places: BuildingPlace[]) => void;
}

/**
 * The units or spaces on the grid of their own page: a radio per row in single mode (a double click
 * chooses and confirms), a checkbox in multiple mode. It opens with the current choice ticked.
 */
function BuildingPlacePickerDialog({
  kind, mode, buildingId, exclusiveOnly, extraFilters = [], selected, title, profileKey, onClose, onConfirm,
}: PickerDialogProps) {
  const { t } = useTranslation();
  // The chosen places in the order they were chosen; a place keeps its title while its grid page is not shown.
  const [choice, setChoice] = useState<readonly BuildingPlace[]>(selected);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const allBuildings = useFilterRecords(kind === 'unit' ? searchBuildingsWithFloors : searchBuildingsWithUnits);
  const buildings = buildingId ? allBuildings.filter(({ id }) => id === buildingId) : allBuildings;
  const selection = new Set(choice.map(({ id }) => id));

  const unitPlace = (row: BuildingUnitGridRow): BuildingPlace => ({
    id: row.Id, label: String(row.Title), detail: [buildingId ? '' : row.BuildingTitle, row.FloorTitle].filter(Boolean).join(' · '),
  });
  const spacePlace = (row: BuildingSpaceGridRow): BuildingPlace => ({
    id: row.Id,
    label: row.Title,
    detail: [t(`buildingSpaces.spaceTypes.${row.SpaceType}`), row.BuildingFloorTitle].filter(Boolean).join(' · '),
  });
  const filters: GridViewFilterGroup[] = [...extraFilters];
  if (buildingId) filters.push({ propertyName: 'BuildingId', operator: 'equal', value: buildingId });
  if (kind === 'space' && exclusiveOnly) filters.push({ propertyName: 'SpaceNature', operator: 'equal', value: EXCLUSIVE_SPACE_NATURE });
  // «Selected only» narrows the grid to the chosen ids (an `in` filter: `contain` with a comma list).
  if (selectedOnly) filters.push({ propertyName: 'Id', operator: 'contain', value: choice.length ? choice.map(({ id }) => id).join(',') : '00000000-0000-0000-0000-000000000000' });

  const change = (keys: ReadonlySet<string>, added: BuildingPlace[]) => {
    setChoice((current) => (mode === 'single' && added.length
      ? added.slice(0, 1)
      : [...current.filter(({ id }) => keys.has(id)), ...added.filter(({ id }) => !current.some((place) => place.id === id))]));
  };
  const summary = mode === 'single'
    ? choice[0] ? t('picker.chosen', { name: choice[0].label }) : null
    : t('common.selectedCount', { count: choice.length });
  const toolbar = mode === 'multiple' ? <PickerSelectedOnly checked={selectedOnly} onChange={setSelectedOnly} /> : undefined;

  return (
    <PickerDialog title={title} hint={t(`buildingPlacePicker.${kind}${mode === 'single' ? 'Hint' : 'MultipleHint'}`)} summary={summary}
      confirmDisabled={mode === 'single' && choice.length === 0} onClose={onClose} onConfirm={() => onConfirm([...choice])}>
      {kind === 'unit' ? (
        <GridView<BuildingUnitGridRow>
          dataUrl={BUILDING_UNIT_ENDPOINTS.gridView}
          profileKey={profileKey}
          rowKey={(row) => row.Id}
          columns={buildingUnitGridColumns(t, buildings).filter(({ propertyName }) => !buildingId || propertyName !== 'BuildingTitle')}
          defaultSort={buildingUnitGridSort}
          externalFilters={filters}
          emptyText={t(buildingId ? 'buildingPlacePicker.unitEmpty' : 'buildingUnits.empty')}
          selection={{ mode, selectedKeys: selection, onChange: (keys, added) => change(keys, added.map(unitPlace)) }}
          onRowDoubleClick={mode === 'single' ? (row) => onConfirm([unitPlace(row)]) : undefined}
          toolbar={toolbar}
        />
      ) : (
        <GridView<BuildingSpaceGridRow>
          dataUrl={BUILDING_SPACE_ENDPOINTS.gridView}
          profileKey={profileKey}
          rowKey={(row) => row.Id}
          columns={buildingSpaceGridColumns(t, buildings).filter(({ propertyName }) => (!buildingId || propertyName !== 'BuildingTitle') && (!exclusiveOnly || propertyName !== 'SpaceNature'))}
          defaultSort={[{ propertyName: 'Title', direction: 'asc' }]}
          externalFilters={filters}
          emptyText={t('buildingPlacePicker.spaceEmpty')}
          selection={{ mode, selectedKeys: selection, onChange: (keys, added) => change(keys, added.map(spacePlace)) }}
          onRowDoubleClick={mode === 'single' ? (row) => onConfirm([spacePlace(row)]) : undefined}
          toolbar={toolbar}
        />
      )}
    </PickerDialog>
  );
}

export interface BuildingPlacePickerFieldProps {
  /** Id of the open button, for the form label's htmlFor. */
  id: string;
  kind: BuildingPlaceKind;
  /** single: one unit / space (the contract's subject); multiple: any number (an elevator floor's units / spaces). */
  mode?: 'single' | 'multiple';
  /** Omit to show all accessible buildings; an empty string waits for a building selection. */
  buildingId?: string;
  /** Spaces only: offer the exclusive spaces alone (a contract's subject). */
  exclusiveOnly?: boolean;
  /** More grid conditions on the offered rows, e.g. only some unit types (a survey's voters). */
  extraFilters?: readonly GridViewFilterGroup[];
  value: readonly BuildingPlace[];
  onChange: (places: BuildingPlace[]) => void;
  /** Dialog title; usually the field's label. */
  title: string;
  /** Saved column layout of the picker grid in the user's profile. */
  profileKey: string;
  required?: boolean;
  disabled?: boolean;
  showSelectedItems?: boolean;
}

/**
 * A form field that chooses units or spaces of a building on a grid (not a drop-down), in the look of every grid picker
 * (`PickerField`): the chosen one with its floor or type, or a count and removable chips.
 */
export function BuildingPlacePickerField({
  id, kind, mode = 'single', buildingId, exclusiveOnly = false, extraFilters, value, onChange, title, profileKey, required = false, disabled = false,
  showSelectedItems = true,
}: BuildingPlacePickerFieldProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const items = mode === 'multiple' ? [...value].sort((first, second) => first.label.localeCompare(second.label, undefined, { numeric: true })) : value;

  return (
    <>
      <PickerField id={id} mode={mode} items={items} icon={kind === 'unit' ? HiOutlineHome : HiOutlineCube}
        emptyText={t(`buildingPlacePicker.${kind}None`)} blockedText={buildingId === '' ? t('buildingPlacePicker.chooseBuildingFirst') : undefined}
        listLabel={title} required={required} requiredMessage={t(`buildingPlacePicker.${kind}Required`)} disabled={disabled}
        showSelectedItems={showSelectedItems}
        onOpen={() => setIsOpen(true)} onRemove={(placeId) => onChange(value.filter((place) => place.id !== placeId))} />
      {isOpen && (
        <BuildingPlacePickerDialog kind={kind} mode={mode} buildingId={buildingId} exclusiveOnly={exclusiveOnly} extraFilters={extraFilters} selected={value}
          title={title} profileKey={profileKey} onClose={() => setIsOpen(false)}
          onConfirm={(places) => {
            onChange(places);
            setIsOpen(false);
          }} />
      )}
    </>
  );
}
