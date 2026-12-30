import { useTranslation } from 'react-i18next';
import { cloneElement, useId, type ReactElement } from 'react';
import type { DoorChoices, EquipmentPickers } from '../hooks/useDoorChoices';
import { DOOR_IO_TYPE_OPTIONS, PARKING_DOOR, type BuildingDoorSavePayload, type DoorIoType, type DoorUsage } from '../types/buildingDoor';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import type { ContactType, GpioType, RelayType, WiegandDataType } from '../types/guardianControllerPort';
import {
  EQUIPMENT_FIELDS, EQUIPMENT_KINDS, doorUsageRefusal, fitsDoorUsage, needsReaderDevice, savedEquipment, type EquipmentKind,
} from '../utils/doorEquipment';
import type { BoardDoorCells } from '../utils/doorGrid';
import type { BoardEquipment } from '../utils/guardianBoardEquipment';
import {
  BOARD_NODE_CAPACITY_KEYS, BOARD_NODE_DESCRIPTION_LIMIT, BOARD_NODE_TITLE_LIMIT,
  channelNumber, isBoardDoorDelayValid, NODE_LOCALES, requiresDoor, type BoardNode, type DoorNode,
} from '../utils/guardianBoardLayout';
import { MAX_DEVICE_INTEGER } from '../utils/deviceValidation';
import { GPIO_COMPONENT_TYPES, RELAY_COMPONENT_TYPES, boardComponent, gpioComponent } from '../utils/guardianBoardCanvasModel';
import { Button, Input } from './ui';
import { EquipmentPickerField } from './EquipmentPicker';
import type { PickerItem } from './PickerField';
import { SearchableSelect } from './SearchableSelect';
import { StandaloneBoardAlert } from './StandaloneBoardAlert';

type Props = {
  node: BoardNode;
  nodes: BoardNode[];
  capacity: GuardianControllerBoardCapacity;
  removedDoorNumbers: readonly number[];
  doorChoices: DoorChoices;
  /** The rows to choose readers, cameras and elevators from. */
  pickers: EquipmentPickers;
  pickerNote?: string;
  /** The doors on the canvas, as rows of the door picker. */
  doors: readonly BoardDoorCells[];
  isBoardStandalone: boolean;
  isSaved: boolean;
  onUpdate: (node: BoardNode) => void;
  onTerminal: (number: number) => void;
  onDoor: (id: string) => void;
  onEquipment: (kind: EquipmentKind, recordId: string | null) => void;
  onRemove: () => void;
};

/** The labels of the reader, camera and elevator in the settings of a door. */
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
  return <Field label={label}>
    <SearchableSelect value={value} onChange={(nextValue) => onChange(Number(nextValue))} allowEmpty={false}>
      {values.map((option) => <option key={option} value={option}>{labels(option)}</option>)}
    </SearchableSelect>
  </Field>;
}

/** The fields of a door: what it is used for and what is connected to it. */
function DoorFields({ node, doorChoices, pickers, pickerNote, isBoardStandalone, onUpdate, onEquipment }:
  Pick<Props, 'doorChoices' | 'pickers' | 'pickerNote' | 'isBoardStandalone' | 'onUpdate' | 'onEquipment'> & { node: DoorNode }) {
  const { t } = useTranslation();
  const { data } = node;
  const isParking = data.doorUsage === PARKING_DOOR;
  const change = (patch: Partial<BuildingDoorSavePayload>) => onUpdate({ ...node, data: { ...data, ...patch } });
  const { usages, parkings } = doorChoices.of(node.saved ?? null);
  const isRequired = { reader: needsReaderDevice(data), camera: !data.readerDeviceId, elevator: true };

  return (
    <>
      <EnumField label={t('buildingDoors.fields.ioType')} labels={(value) => t(`buildingDoors.ioTypes.${value}`)}
        values={DOOR_IO_TYPE_OPTIONS} value={data.ioType} onChange={(value) => change({ ioType: value as DoorIoType })} />
      {/* What belongs to the other usages goes away with the usage. */}
      <EnumField label={t('buildingDoors.fields.usage')} labels={(value) => t(`buildingDoors.usages.${value}`)}
        values={usages} value={data.doorUsage}
        onChange={(value) => change({ doorUsage: value as DoorUsage, elevatorId: null, parkingId: null, readerCameraId: null })} />
      {isParking && (
        <Field label={`${t('buildingDoors.fields.parking')} *`}>
          <SearchableSelect options={parkings} value={data.parkingId ?? ''} loading={doorChoices.status === 'loading'}
            onChange={(value) => change({ parkingId: value || null })} />
        </Field>
      )}
      {doorChoices.status === 'failed' && (
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-red-600 dark:text-red-400">
          <span>{t('buildingDoors.listsError')}</span>
          <button className="underline" type="button" onClick={doorChoices.retry}>{t('devices.retry')}</button>
        </div>
      )}
      {EQUIPMENT_KINDS.filter((kind) => fitsDoorUsage(kind, data.doorUsage)).map((kind) => {
        const recordId = data[EQUIPMENT_FIELDS[kind]];
        const label = t(DOOR_FIELD_LABELS[kind]);
        return (
          <Field key={kind} label={isRequired[kind] ? `${label} *` : label}>
            <EquipmentPickerField kind={kind} choices={pickers[kind]} title={label} note={pickerNote} stacked
              value={recordId ? [recordId] : []} saved={savedEquipment(node.saved, kind)} onChange={([id = null]) => onEquipment(kind, id)} />
          </Field>
        );
      })}
      {isParking && data.readerDeviceId && isBoardStandalone && <StandaloneBoardAlert />}
      <Field label={t('buildingDoors.fields.openDoorDelay')}>
        <Input type="number" min={0} max={MAX_DEVICE_INTEGER} required
          value={Number.isNaN(data.openDoorDelay) ? '' : data.openDoorDelay}
          invalid={!isBoardDoorDelayValid(data.openDoorDelay)}
          aria-invalid={!isBoardDoorDelayValid(data.openDoorDelay)}
          onChange={(event) => change({ openDoorDelay: event.target.value === '' ? NaN : Number(event.target.value) })} />
      </Field>
      {!isBoardDoorDelayValid(data.openDoorDelay) && <p className="text-xs text-red-600 dark:text-red-400">{t('boardDesigner.invalidTime')}</p>}
    </>
  );
}

type EquipmentProps = Pick<Props, 'pickers' | 'pickerNote' | 'doors' | 'onRemove'> & {
  equipment: BoardEquipment;
  /** The chosen record with its title, for the case that it is not among the rows of the picker because the user may not see it. */
  saved: readonly PickerItem[];
  onRecord: (recordId: string) => void;
  onDoors: (doorIds: string[]) => void;
};

/** The settings of a reader, camera or elevator on the canvas: which one it is and which door it is connected to. */
export function GuardianBoardEquipmentInspector({ equipment, saved, pickers, pickerNote, doors, onRecord, onDoors, onRemove }: EquipmentProps) {
  const { t } = useTranslation();
  const { kind, recordId, doorIds } = equipment;
  const title = t(`boardDesigner.kinds.${kind}`);
  const refusal = ({ DoorUsage, Title }: BoardDoorCells) => {
    const reason = doorUsageRefusal(kind, DoorUsage);
    return reason && t(`boardDesigner.${reason}`, { door: Title });
  };
  return (
    <div className="grid gap-3">
      <h5>{title}</h5>
      <Field label={`${title} *`}>
        <EquipmentPickerField kind={kind} choices={pickers[kind]} title={title} note={pickerNote} stacked required
          value={recordId ? [recordId] : []} saved={saved} onChange={([id]) => onRecord(id)} />
      </Field>
      <Field label={t('boardDesigner.kinds.door')}>
        <EquipmentPickerField kind="door" mode={kind === 'elevator' ? 'multiple' : 'single'} title={t('boardDesigner.kinds.door')} stacked
          choices={{ rows: doors, refusal, status: 'ready' }}
          value={doorIds} blockedText={recordId ? undefined : t(`equipmentPicker.${kind}.chooseFirst`)} onChange={onDoors} />
      </Field>
      <p className="text-xs text-gray-500 dark:text-gray-400">{t(`boardDesigner.equipmentHints.${kind}`)}</p>
      <Button type="button" className="mt-1 text-red-600 dark:text-red-400" size="sm" aria-keyshortcuts="Delete" onClick={onRemove}>{t('boardDesigner.removeFromPage')}</Button>
    </div>
  );
}

export function GuardianBoardInspector({
  node, nodes, capacity, removedDoorNumbers, doorChoices, pickers, pickerNote, doors, isBoardStandalone, isSaved, onUpdate, onTerminal, onDoor,
  onEquipment, onRemove,
}: Props) {
  const { t } = useTranslation();
  const { kind, data } = node;
  const locale = NODE_LOCALES[kind];
  const updateCommon = (patch: Partial<{ title: string; isActive: boolean }>) => {
    onUpdate({ ...node, data: { ...data, ...patch } } as BoardNode);
  };
  const number = channelNumber(node);
  const takenNumbers = new Set(nodes.filter((entry) => entry.kind === kind && entry.data.id !== data.id).map(channelNumber));
  if (kind === 'door') removedDoorNumbers.forEach((value) => takenNumbers.add(value));
  return (
    <div className="grid gap-3">
      <h5>{t(boardComponent(node).labelKey)}</h5>
      <Field label={t('buildingDoors.fields.title')}>
        <Input value={data.title} maxLength={BOARD_NODE_TITLE_LIMIT} required onChange={(event) => updateCommon({ title: event.target.value })} />
      </Field>
      <Field label={t(kind === 'door' ? 'buildingDoors.fields.doorNumber' : 'boardDesigner.terminal')}>
        <SearchableSelect value={number} disabled={isSaved} onChange={(value) => onTerminal(Number(value))} allowEmpty={false}>
          <option value={0}>{t('boardDesigner.unconnected')}</option>
          {Array.from({ length: capacity[BOARD_NODE_CAPACITY_KEYS[kind]] }, (_, index) => {
            const channel = index + 1;
            return <option key={channel} value={channel} disabled={takenNumbers.has(channel)}>
              {t(`boardDesigner.kinds.${kind}`)} {channel}
            </option>;
          })}
        </SearchableSelect>
      </Field>
      {kind === 'door' ? (
        <DoorFields node={node} doorChoices={doorChoices} pickers={pickers} pickerNote={pickerNote} isBoardStandalone={isBoardStandalone}
          onUpdate={onUpdate} onEquipment={onEquipment} />
      ) : (
        <>
          <Field label={t('boardDesigner.kinds.door') + (requiresDoor(node) ? ' *' : '')}>
            <EquipmentPickerField kind="door" title={t('boardDesigner.kinds.door')} stacked
              choices={{ rows: doors, refusal: ({ DoorNumber }) => (DoorNumber > 0 ? null : t('boardDesigner.assignDoorNumber')), status: 'ready' }}
              value={data.doorId ? [data.doorId] : []} onChange={([id = '']) => onDoor(id)} />
          </Field>
          {kind === 'wiegand' && <EnumField label={t('wiegands.fields.wiegandDataType')}
            labels={(value) => t(`wiegands.dataTypes.${value}`)} values={[1, 2]} value={data.wiegandDataType}
            onChange={(value) => onUpdate({ kind, data: { ...data, wiegandDataType: value as WiegandDataType } })} />}
          {kind === 'relay' && <EnumField label={t('relays.fields.relayType')}
            labels={(value) => t(`relays.relayTypes.${value}`)} values={RELAY_COMPONENT_TYPES} value={data.relayType}
            onChange={(value) => onUpdate({ kind, data: { ...data, relayType: value as RelayType } })} />}
          {kind === 'gpio' && <EnumField label={t('ioPorts.fields.gpioType')}
            labels={(value) => t(gpioComponent(value as GpioType).labelKey)} values={GPIO_COMPONENT_TYPES} value={data.gpioType}
            onChange={(value) => onUpdate({ kind, data: { ...data, gpioType: value as GpioType } })} />}
          {kind !== 'wiegand' && <EnumField label={t(`${locale}.fields.contactType`)}
            labels={(value) => t(`${locale}.contactTypes.${value}`)} values={[1, 2]} value={data.contactType}
            onChange={(value) => {
              const contactType = value as ContactType;
              if (kind === 'relay') onUpdate({ kind, data: { ...data, contactType } });
              else onUpdate({ kind, data: { ...data, contactType } });
            }} />}
          <Field label={t(`${locale}.fields.description`)}>
            <Input value={data.description ?? ''} maxLength={BOARD_NODE_DESCRIPTION_LIMIT} onChange={(event) => {
              const description = event.target.value || null;
              if (kind === 'wiegand') onUpdate({ kind, data: { ...data, description } });
              else if (kind === 'relay') onUpdate({ kind, data: { ...data, description } });
              else onUpdate({ kind, data: { ...data, description } });
            }} />
          </Field>
        </>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={data.isActive} onChange={(event) => updateCommon({ isActive: event.target.checked })} />
        {t(`${locale}.fields.isActive`)}
      </label>
      <Button type="button" className="mt-1 text-red-600 dark:text-red-400" size="sm" aria-keyshortcuts="Delete" onClick={onRemove}>{t('common.delete')}</Button>
    </div>
  );
}
