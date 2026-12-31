import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { DoorChoices, EquipmentPickers } from '../hooks/useDoorChoices';
import { doorIoTypeOptions, PARKING_DOOR, type BuildingDoorSavePayload, type DoorIoType } from '../types/buildingDoor';
import {
  CONTACT_TYPE_OPTIONS, DOOR_GPIO_TYPES, GPIO_TYPE_OPTIONS, RELAY_TYPE_OPTIONS, ioDirectionOf,
  type ContactType, type GpioType, type RelayType, type WiegandDataType,
} from '../types/guardianControllerPort';
import { MAX_DEVICE_INTEGER } from '../utils/deviceValidation';
import {
  EQUIPMENT_FIELDS, EQUIPMENT_KINDS, fitsDoorUsage, needsReaderDevice, savedEquipment, type EquipmentKind,
} from '../utils/doorEquipment';
import { channelName } from '../utils/guardianBoardCanvasModel';
import {
  BOARD_NODE_DESCRIPTION_LIMIT, BOARD_NODE_TITLE_LIMIT, NODE_LOCALES, isBoardTimeValid, type BoardTerminal, type DoorNode, type PortNode,
} from '../utils/guardianBoardLayout';
import type { BoardEquipment } from '../utils/guardianBoardPage';
import { EquipmentPickerField, type EquipmentChoices } from './EquipmentPicker';
import type { PickerItem } from './PickerField';
import { SearchableSelect } from './SearchableSelect';
import { StandaloneBoardAlert } from './StandaloneBoardAlert';
import { Button, Input } from './ui';

/** The labels of the reader, the camera and the elevator in the settings of a door. */
const DOOR_FIELD_LABELS: Record<EquipmentKind, string> = {
  reader: 'buildingDoors.fields.readerDevice', camera: 'buildingDoors.fields.readerCamera', elevator: 'buildingDoors.fields.elevator',
};

function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium">{label}</label>
      {cloneElement(children, { id })}
    </div>
  );
}

function EnumField({ label, labels, values, value, onChange }: {
  label: string;
  labels: (value: number) => string;
  values: readonly number[];
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label={label}>
      <SearchableSelect value={value} onChange={(nextValue) => onChange(Number(nextValue))} allowEmpty={false}>
        {values.map((option) => <option key={option} value={option}>{labels(option)}</option>)}
      </SearchableSelect>
    </Field>
  );
}

/** A number of seconds. The value of an empty box is null. */
function SecondsField({ label, value, min, required, placeholder, invalidText, onChange }: {
  label: string;
  value: number | null;
  min: number;
  required?: boolean;
  placeholder?: string;
  invalidText: string;
  onChange: (value: number | null) => void;
}) {
  const isInvalid = value === null ? required : !isBoardTimeValid(value, min);
  return (
    <>
      <Field label={label}>
        <Input type="number" min={min} max={MAX_DEVICE_INTEGER} required={required} placeholder={placeholder} value={value ?? ''}
          invalid={isInvalid} aria-invalid={isInvalid} onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))} />
      </Field>
      {isInvalid && <p className="text-xs text-red-600 dark:text-red-400">{invalidText}</p>}
    </>
  );
}

function ActiveField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-xs text-gray-500 dark:text-gray-400">{children}</p>;
}

/** The button at the end of the settings. It does the same as the Delete key. */
function RemoveButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button type="button" className="mt-1 text-red-600 dark:text-red-400" size="sm" aria-keyshortcuts="Delete" onClick={onClick}>{children}</Button>
  );
}

type DoorProps = {
  node: DoorNode;
  /** The numbers that a new door can have. A saved door keeps its number. */
  freeNumbers: readonly number[];
  isSaved: boolean;
  doorChoices: DoorChoices;
  /** The rows to choose readers, cameras and elevators from. */
  pickers: EquipmentPickers;
  isBoardStandalone: boolean;
  onUpdate: (node: DoorNode) => void;
  onEquipment: (kind: EquipmentKind, recordId: string | null) => void;
  onRemove: () => void;
};

/** The settings of a door. Its usage is chosen with the element of the box and does not change afterwards. */
export function GuardianBoardDoorInspector({
  node, freeNumbers, isSaved, doorChoices, pickers, isBoardStandalone, onUpdate, onEquipment, onRemove,
}: DoorProps) {
  const { t, i18n } = useTranslation();
  const { data } = node;
  const isParking = data.doorUsage === PARKING_DOOR;
  const isRequired = { reader: needsReaderDevice(data), camera: !data.readerDeviceId, elevator: true };
  const change = (patch: Partial<BuildingDoorSavePayload>) => onUpdate({ ...node, data: { ...data, ...patch } });

  const equipmentField = (kind: EquipmentKind) => {
    const recordId = data[EQUIPMENT_FIELDS[kind]];
    const label = t(DOOR_FIELD_LABELS[kind]);
    return (
      <Field key={kind} label={isRequired[kind] ? `${label} *` : label}>
        <EquipmentPickerField kind={kind} choices={pickers[kind]} title={label} stacked
          value={recordId ? [recordId] : []} saved={savedEquipment(node.saved, kind)} onChange={([id = null]) => onEquipment(kind, id)} />
      </Field>
    );
  };

  return (
    <div className="grid gap-3">
      <h5>{t(`boardDesigner.doorKinds.${data.doorUsage}`)}</h5>
      <Field label={t('buildingDoors.fields.title')}>
        <Input value={data.title} maxLength={BOARD_NODE_TITLE_LIMIT} required onChange={(event) => change({ title: event.target.value })} />
      </Field>
      {!isSaved && (
        <EnumField label={t('buildingDoors.fields.doorNumber')} labels={(number) => channelName(t, i18n.language, 'door', number)}
          values={freeNumbers} value={data.doorNumber} onChange={(doorNumber) => change({ doorNumber })} />
      )}
      {isParking && (
        <Field label={`${t('buildingDoors.fields.parking')} *`}>
          <SearchableSelect options={doorChoices.of(node.saved ?? null).parkings} value={data.parkingId ?? ''} loading={doorChoices.status === 'loading'}
            onChange={(value) => change({ parkingId: value || null })} />
        </Field>
      )}
      {doorChoices.status === 'failed' && (
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-red-600 dark:text-red-400">
          <span>{t('buildingDoors.listsError')}</span>
          <button className="underline" type="button" onClick={doorChoices.retry}>{t('devices.retry')}</button>
        </div>
      )}
      {EQUIPMENT_KINDS.filter((kind) => fitsDoorUsage(kind, data.doorUsage)).map(equipmentField)}
      {isParking && data.readerDeviceId && isBoardStandalone && <StandaloneBoardAlert />}
      <EnumField label={t('buildingDoors.fields.ioType')} labels={(value) => t(`buildingDoors.ioTypes.${value}`)}
        values={doorIoTypeOptions(data.doorUsage)} value={data.ioType} onChange={(value) => change({ ioType: value as DoorIoType })} />
      <SecondsField label={t('buildingDoors.fields.doorUnlockDuration')} value={Number.isNaN(data.doorUnlockDuration) ? null : data.doorUnlockDuration}
        min={0} required invalidText={t('boardDesigner.invalidUnlockDuration')} onChange={(seconds) => change({ doorUnlockDuration: seconds ?? NaN })} />
      <ActiveField label={t('buildingDoors.fields.isActive')} checked={data.isActive} onChange={(isActive) => change({ isActive })} />
      <RemoveButton onClick={onRemove}>{t('common.delete')}</RemoveButton>
    </div>
  );
}

type TerminalProps = {
  terminal: BoardTerminal;
  /** The port that uses the terminal. A free terminal has none. */
  port?: PortNode;
  /** The doors on the canvas that the terminal can be connected to. */
  doors: EquipmentChoices<'door'>;
  /** The time that the lock of the port's door stays open. A relay without a time of its own stays on that long. */
  doorUnlockDuration?: number;
  onUpdate: (port: PortNode) => void;
  /** Connects the terminal to this door. */
  onDoor: (doorId: string) => void;
  /** Uses an IO port for something that belongs to the whole board and not to a door. */
  onGpioType: (gpioType: GpioType) => void;
  /** Makes the terminal free. */
  onFree: () => void;
};

/** The settings of a terminal of the board: the door it is connected to, and what the Wiegand port, relay or IO port there does. */
export function GuardianBoardTerminalInspector({ terminal, port, doors, doorUnlockDuration, onUpdate, onDoor, onGpioType, onFree }: TerminalProps) {
  const { t, i18n } = useTranslation();
  const { kind, number } = terminal;
  const locale = NODE_LOCALES[kind];
  const doorId = port?.data.doorId;
  const changeCommon = (patch: Partial<Pick<PortNode['data'], 'title' | 'description' | 'isActive'> & { contactType: ContactType }>) =>
    port && onUpdate({ ...port, data: { ...port.data, ...patch } } as PortNode);

  return (
    <div className="grid gap-3">
      <h5>{channelName(t, i18n.language, kind, number)}</h5>
      {!port && <Hint>{t(`boardDesigner.terminalHints.${kind}`)}</Hint>}
      <Field label={t('boardDesigner.kinds.door')}>
        <EquipmentPickerField kind="door" title={t('boardDesigner.kinds.door')} stacked choices={doors} value={doorId ? [doorId] : []}
          onChange={([id]) => (id ? onDoor(id) : onFree())} />
      </Field>
      {kind === 'gpio' && !doorId && (
        <Field label={t('ioPorts.fields.gpioType')}>
          <SearchableSelect value={port?.kind === 'gpio' ? port.data.gpioType : ''} placeholder={t('boardDesigner.unused')}
            onChange={(value) => (value ? onGpioType(Number(value) as GpioType) : onFree())}>
            {GPIO_TYPE_OPTIONS.filter((type) => !DOOR_GPIO_TYPES.includes(type)).map((type) => (
              <option key={type} value={type}>{t(`ioPorts.gpioTypes.${type}`)}</option>
            ))}
          </SearchableSelect>
        </Field>
      )}
      {port && (
        <>
          {port.kind === 'wiegand' && (
            <EnumField label={t('wiegands.fields.wiegandDataType')} labels={(value) => t(`wiegands.dataTypes.${value}`)}
              values={[1, 2]} value={port.data.wiegandDataType}
              onChange={(value) => onUpdate({ ...port, data: { ...port.data, wiegandDataType: value as WiegandDataType } })} />
          )}
          {port.kind === 'relay' && (
            <EnumField label={t('relays.fields.relayType')} labels={(value) => t(`relays.relayTypes.${value}`)}
              values={RELAY_TYPE_OPTIONS} value={port.data.relayType}
              onChange={(value) => onUpdate({ ...port, data: { ...port.data, relayType: value as RelayType } })} />
          )}
          {port.kind === 'gpio' && (
            <>
              {doorId && (
                <EnumField label={t('ioPorts.fields.gpioType')} labels={(value) => t(`ioPorts.gpioTypes.${value}`)}
                  values={DOOR_GPIO_TYPES} value={port.data.gpioType}
                  onChange={(value) => onUpdate({ ...port, data: { ...port.data, gpioType: value as GpioType } })} />
              )}
              <Field label={t('ioPorts.fields.ioDirection')}>
                <Input value={t(`ioPorts.ioDirections.${ioDirectionOf(port.data.gpioType)}`)} disabled />
              </Field>
            </>
          )}
          {port.kind !== 'wiegand' && (
            <EnumField label={t(`${locale}.fields.contactType`)} labels={(value) => t(`${locale}.contactTypes.${value}`)}
              values={CONTACT_TYPE_OPTIONS} value={port.data.contactType} onChange={(value) => changeCommon({ contactType: value as ContactType })} />
          )}
          {port.kind === 'relay' && (
            <SecondsField label={t('relays.fields.activationDuration')} value={port.data.activationDuration} min={1}
              placeholder={isBoardTimeValid(doorUnlockDuration ?? NaN) ? t('relays.sameAsDoorTime', { seconds: doorUnlockDuration }) : t('relays.sameAsDoor')}
              invalidText={t('boardDesigner.invalidActivationDuration')}
              onChange={(activationDuration) => onUpdate({ ...port, data: { ...port.data, activationDuration } })} />
          )}
          <Field label={t(`${locale}.fields.title`)}>
            <Input value={port.data.title} maxLength={BOARD_NODE_TITLE_LIMIT} required onChange={(event) => changeCommon({ title: event.target.value })} />
          </Field>
          <Field label={t(`${locale}.fields.description`)}>
            <Input value={port.data.description ?? ''} maxLength={BOARD_NODE_DESCRIPTION_LIMIT}
              onChange={(event) => changeCommon({ description: event.target.value || null })} />
          </Field>
          <ActiveField label={t(`${locale}.fields.isActive`)} checked={port.data.isActive} onChange={(isActive) => changeCommon({ isActive })} />
          <RemoveButton onClick={onFree}>{t('boardDesigner.freeTerminal')}</RemoveButton>
        </>
      )}
    </div>
  );
}

type EquipmentProps = Pick<DoorProps, 'pickers'> & {
  equipment: BoardEquipment;
  /** The user has selected the line to the door, and not the reader or the camera itself. */
  isLineSelected: boolean;
  /** The chosen record with its title, for the case that it is not among the rows of the picker because the user may not see it. */
  saved: readonly PickerItem[];
  /** The doors on the canvas that the reader or the camera can be connected to. */
  doors: EquipmentChoices<'door'>;
  onRecord: (recordId: string) => void;
  onDoor: (doorId: string | null) => void;
  /** Takes the element off the canvas, or only disconnects it while its line is selected. */
  onRemove: () => void;
};

/** The settings of a reader or a camera on the canvas: which one it is and which door it is connected to. */
export function GuardianBoardEquipmentInspector({
  equipment, isLineSelected, saved, pickers, doors, onRecord, onDoor, onRemove,
}: EquipmentProps) {
  const { t } = useTranslation();
  const { kind, recordId, doorId } = equipment;
  const title = t(`boardDesigner.kinds.${kind}`);
  return (
    <div className="grid gap-3">
      <h5>{title}</h5>
      <Field label={`${title} *`}>
        <EquipmentPickerField kind={kind} choices={pickers[kind]} title={title} stacked required
          value={recordId ? [recordId] : []} saved={saved} onChange={([id]) => onRecord(id)} />
      </Field>
      <Field label={t('boardDesigner.kinds.door')}>
        <EquipmentPickerField kind="door" title={t('boardDesigner.kinds.door')} stacked choices={doors} value={doorId ? [doorId] : []}
          blockedText={recordId ? undefined : t(`equipmentPicker.${kind}.chooseFirst`)} onChange={([id = null]) => onDoor(id)} />
      </Field>
      <Hint>{t(`boardDesigner.equipmentHints.${kind}`)}</Hint>
      <RemoveButton onClick={onRemove}>{t(isLineSelected ? 'boardDesigner.disconnect' : 'boardDesigner.removeFromPage')}</RemoveButton>
    </div>
  );
}
