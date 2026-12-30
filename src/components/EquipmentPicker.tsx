import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IconType } from 'react-icons';
import { HiOutlineLogin } from 'react-icons/hi';
import { DEVICE_PRODUCERS, deviceKindOf } from '../types/device';
import type { GridViewColumn } from '../types/gridView';
import { cameraPickerColumns, type CameraPickerCells } from '../utils/cameraGrid';
import { deviceGridColumns, type DeviceGridCells } from '../utils/deviceGrid';
import { EQUIPMENT_ICONS, type EquipmentKind } from '../utils/doorEquipment';
import { boardDoorColumns, type BoardDoorCells } from '../utils/doorGrid';
import { elevatorGridColumns, type ElevatorGridCells } from '../utils/elevatorGrid';
import { installPlaceTitle } from '../utils/installPlace';
import { GridView } from './GridView';
import { PickerDialog, PickerSelectedOnly } from './PickerDialog';
import { PickerField, type PickerItem } from './PickerField';

/** The type of the rows of each picker. */
interface PickerCells extends Record<EquipmentKind, { Id: string; Title: string }> {
  reader: DeviceGridCells;
  camera: CameraPickerCells;
  elevator: ElevatorGridCells;
  door: BoardDoorCells;
}
type PickerKind = keyof PickerCells;

/** The rows of a picker, and whether they are read. The page reads them, not the picker, because it uses the same lists elsewhere too. */
export interface EquipmentChoices<K extends PickerKind> {
  rows: readonly PickerCells[K][];
  /** The text that tells the user why this row cannot be chosen, for example because another door has the reader. It is null when the row can be chosen. */
  refusal?(row: PickerCells[K]): string | null;
  status: 'loading' | 'ready' | 'failed';
  onRetry?: () => void;
}

interface Listing<K extends PickerKind> {
  icon: IconType;
  columns: (t: TFunction) => GridViewColumn<PickerCells[K]>[];
  /** The columns that sort the rows at first. A reader or camera without a door comes first, because it is free to be chosen. */
  sortBy: readonly (keyof PickerCells[K] & string)[];
  /** The second line of the field, under the title of the chosen record. */
  detail: (row: PickerCells[K], t: TFunction) => string;
}

const READER_PRODUCERS = DEVICE_PRODUCERS.filter((producer) => deviceKindOf(producer) === 'reader');

const placeOf = (row: { BuildingTitle: string; BuildingFloorTitle: string }) =>
  installPlaceTitle({ buildingTitle: row.BuildingTitle, buildingFloorTitle: row.BuildingFloorTitle || null });

const LISTINGS: { [K in PickerKind]: Listing<K> } = {
  reader: { icon: EQUIPMENT_ICONS.reader, columns: (t) => deviceGridColumns(t, READER_PRODUCERS), sortBy: ['DoorTitle', 'Title'], detail: placeOf },
  camera: { icon: EQUIPMENT_ICONS.camera, columns: cameraPickerColumns, sortBy: ['DoorTitle', 'Title'], detail: placeOf },
  elevator: { icon: EQUIPMENT_ICONS.elevator, columns: elevatorGridColumns, sortBy: ['Title'], detail: (row) => row.BuildingTitle },
  door: { icon: HiOutlineLogin, columns: boardDoorColumns, sortBy: ['DoorNumber'], detail: (row, t) => t(`buildingDoors.usages.${row.DoorUsage}`) },
};

interface EquipmentPickerDialogProps<K extends PickerKind> {
  kind: K;
  mode?: 'single' | 'multiple';
  choices: EquipmentChoices<K>;
  selected: readonly PickerItem[];
  /** Usually the field's label. */
  title: string;
  /** One more sentence about the rows, shown after the hint of the dialog. */
  note?: string;
  onClose: () => void;
  onConfirm: (items: PickerItem[]) => void;
}

/**
 * The readers, plate cameras, elevators or doors on the grid of their own page: a radio per row in single mode (a double click chooses
 * and confirms), a checkbox in multiple mode. It opens with the current choice ticked and lists only the rows that can be chosen. The user can
 * also show the others: they are faded, and a click on one of them says why it cannot be chosen.
 */
export function EquipmentPickerDialog<K extends PickerKind>({
  kind, mode = 'single', choices, selected, title, note, onClose, onConfirm,
}: EquipmentPickerDialogProps<K>) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<readonly PickerItem[]>(selected);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [selectableOnly, setSelectableOnly] = useState(true);
  /** Why the row that the user has just clicked cannot be chosen. */
  const [refused, setRefused] = useState<string | null>(null);
  const { columns, sortBy, detail } = LISTINGS[kind];
  const { rows, refusal = () => null, status, onRetry } = choices;
  const isSelectable = (row: PickerCells[K]) => refusal(row) === null;
  const selectable = rows.filter(isSelectable);
  const noneSelectable = selectableOnly && rows.length > 0 && selectable.length === 0;
  const emptyKey = status === 'loading' ? 'persons.loading' : `equipmentPicker.${kind}.${noneSelectable ? 'noneSelectable' : 'empty'}`;
  const chosenIds = new Set(choice.map(({ id }) => id));
  const toItem = (row: PickerCells[K]): PickerItem => ({ id: row.Id, label: row.Title, detail: detail(row, t) });

  const change = (keys: ReadonlySet<string>, added: readonly PickerCells[K][]) => {
    setRefused(null);
    setChoice((current) => (mode === 'single' && added.length
      ? added.slice(0, 1).map(toItem)
      : [...current.filter(({ id }) => keys.has(id)), ...added.filter(({ Id }) => !chosenIds.has(Id)).map(toItem)]));
  };

  return (
    <PickerDialog title={title}
      hint={[t(`equipmentPicker.${kind}.hint`), t(`equipmentPicker.${mode}Hint`), note].filter(Boolean).join(' ')}
      summary={mode === 'multiple' ? t('common.selectedCount', { count: choice.length }) : choice[0] ? t('picker.chosen', { name: choice[0].label }) : null}
      loading={status === 'loading'} loadError={status === 'failed' ? t(`equipmentPicker.${kind}.loadError`) : null} onRetry={onRetry} warning={refused}
      confirmDisabled={mode === 'single' && choice.length === 0} onClose={onClose} onConfirm={() => onConfirm([...choice])}>
      <GridView<PickerCells[K]>
        dataUrl={`${kind}-picker`}
        profileKey={`${kind}-picker`}
        localRows={(selectableOnly ? selectable : rows).filter((row) => !selectedOnly || chosenIds.has(row.Id))}
        onLocalRefresh={onRetry}
        rowKey={(row) => row.Id}
        columns={columns(t)}
        defaultSort={sortBy.map((propertyName) => ({ propertyName, direction: 'asc' }))}
        emptyText={t(emptyKey)}
        rowClassName={(row) => (isSelectable(row) ? '' : 'opacity-60')}
        selection={{ mode, selectedKeys: chosenIds, onChange: change, isSelectable }}
        onRowClick={selectableOnly ? undefined : (row) => setRefused(refusal(row))}
        onRowDoubleClick={mode === 'single' ? (row) => {
          if (isSelectable(row)) onConfirm([toItem(row)]);
        } : undefined}
        toolbar={(
          <>
            {mode === 'multiple' && <PickerSelectedOnly checked={selectedOnly} onChange={setSelectedOnly} />}
            {selectable.length < rows.length && (
              <label className="grid-view-control">
                <input type="checkbox" className="grid-view-checkbox" checked={selectableOnly}
                  onChange={(event) => {
                    setSelectableOnly(event.target.checked);
                    setRefused(null);
                  }} />
                {t('equipmentPicker.selectableOnly', { selectable: selectable.length, total: rows.length })}
              </label>
            )}
          </>
        )}
      />
    </PickerDialog>
  );
}

interface EquipmentPickerFieldProps<K extends PickerKind> {
  /** Id of the open button, for the form label's htmlFor. */
  id?: string;
  kind: K;
  mode?: 'single' | 'multiple';
  choices: EquipmentChoices<K>;
  /** The ids of the chosen records ([] or one in single mode). */
  value: readonly string[];
  /** The names of chosen records that are not among the rows: the user may not see them, or the rows are still being read. */
  saved?: readonly PickerItem[];
  onChange: (ids: string[]) => void;
  /** Dialog title; usually the field's label. */
  title: string;
  note?: string;
  /** Text while the field cannot be opened yet. */
  blockedText?: string;
  required?: boolean;
  /** Message of the native validity when required and empty. */
  requiredMessage?: string;
  stacked?: boolean;
}

/** A field that chooses readers, plate cameras, elevators or doors on a grid, in the look of every grid picker (`PickerField`). */
export function EquipmentPickerField<K extends PickerKind>({
  id = '', kind, mode = 'single', choices, value, saved = [], onChange, title, note, blockedText, required, requiredMessage, stacked,
}: EquipmentPickerFieldProps<K>) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const { icon, detail } = LISTINGS[kind];
  const items = value.map((itemId): PickerItem => {
    const row = choices.rows.find(({ Id }) => Id === itemId);
    return row ? { id: itemId, label: row.Title, detail: detail(row, t) } : saved.find((item) => item.id === itemId) ?? { id: itemId, label: '—' };
  });

  return (
    <>
      <PickerField id={id} mode={mode} items={items} icon={icon} emptyText={t(`equipmentPicker.${kind}.none`)} blockedText={blockedText} listLabel={title}
        required={required} requiredMessage={requiredMessage ?? t(`equipmentPicker.${kind}.required`)} stacked={stacked}
        onOpen={() => setIsOpen(true)} onRemove={(removed) => onChange(value.filter((itemId) => itemId !== removed))} />
      {isOpen && (
        <EquipmentPickerDialog kind={kind} mode={mode} choices={choices} selected={items} title={title} note={note} onClose={() => setIsOpen(false)}
          onConfirm={(chosen) => {
            onChange(chosen.map((item) => item.id));
            setIsOpen(false);
          }} />
      )}
    </>
  );
}
