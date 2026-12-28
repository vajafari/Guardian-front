import { useTranslation } from 'react-i18next';
import { cloneElement, useId, type ReactElement } from 'react';
import type { DoorChoices } from '../hooks/useDoorChoices';
import { DOOR_IO_TYPE_OPTIONS, ELEVATOR_DOOR, PARKING_DOOR, type BuildingDoorSavePayload, type DoorIoType, type DoorUsage } from '../types/buildingDoor';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import type { ContactType, GpioType, RelayType, WiegandDataType } from '../types/guardianControllerPort';
import {
  BOARD_NODE_CAPACITY_KEYS, BOARD_NODE_DESCRIPTION_LIMIT, BOARD_NODE_TITLE_LIMIT,
  channelNumber, isBoardDoorDelayValid, NODE_LOCALES, requiresDoor, type BoardNode, type DoorNode,
} from '../utils/guardianBoardLayout';
import { MAX_DEVICE_INTEGER } from '../utils/deviceValidation';
import { GPIO_COMPONENT_TYPES, gpioComponent } from '../utils/guardianBoardCanvasModel';
import { Button, Input } from './ui';
import { SearchableSelect } from './SearchableSelect';
import { StandaloneBoardAlert } from './StandaloneBoardAlert';

type Props = {
  node: BoardNode;
  nodes: BoardNode[];
  capacity: GuardianControllerBoardCapacity;
  removedDoorNumbers: readonly number[];
  doorChoices: DoorChoices;
  isBoardStandalone: boolean;
  /** Opens the device form for the reader of the selected door. */
  onEditReader: () => void;
  isSaved: boolean;
  onUpdate: (node: BoardNode) => void;
  onTerminal: (number: number) => void;
  onDoor: (id: string) => void;
  onRemove: () => void;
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

/** The fields of a door: what it is used for and what reads for it. */
function DoorFields({ node, nodes, doorChoices, isBoardStandalone, onEditReader, onUpdate }:
  Pick<Props, 'nodes' | 'doorChoices' | 'isBoardStandalone' | 'onEditReader' | 'onUpdate'> & { node: DoorNode }) {
  const { t } = useTranslation();
  const { data } = node;
  const isParking = data.doorUsage === PARKING_DOOR;
  const change = (patch: Partial<BuildingDoorSavePayload>) => onUpdate({ ...node, data: { ...data, ...patch } });
  const takenCameraIds = new Set(nodes.flatMap((entry) => entry.kind === 'door' && entry.data.id !== data.id ? entry.data.readerCameraId ?? [] : []));
  const { usages, elevators, parkings, cameras } = doorChoices.of(node.saved ?? null, takenCameraIds);
  const isLoading = doorChoices.status === 'loading';

  return (
    <>
      <EnumField label={t('buildingDoors.fields.ioType')} labels={(value) => t(`buildingDoors.ioTypes.${value}`)}
        values={DOOR_IO_TYPE_OPTIONS} value={data.ioType} onChange={(value) => change({ ioType: value as DoorIoType })} />
      {/* What belongs to the other usages goes away with the usage. */}
      <EnumField label={t('buildingDoors.fields.usage')} labels={(value) => t(`buildingDoors.usages.${value}`)}
        values={usages} value={data.doorUsage}
        onChange={(value) => change({ doorUsage: value as DoorUsage, elevatorId: null, parkingId: null, readerCameraId: null })} />
      {data.doorUsage === ELEVATOR_DOOR && (
        <Field label={`${t('buildingDoors.fields.elevator')} *`}>
          <SearchableSelect options={elevators} value={data.elevatorId ?? ''} loading={isLoading} onChange={(value) => change({ elevatorId: value || null })} />
        </Field>
      )}
      {isParking && (
        <>
          <Field label={`${t('buildingDoors.fields.parking')} *`}>
            <SearchableSelect options={parkings} value={data.parkingId ?? ''} loading={isLoading} onChange={(value) => change({ parkingId: value || null })} />
          </Field>
          <Field label={t('buildingDoors.fields.readerCamera')}>
            <SearchableSelect options={cameras} value={data.readerCameraId ?? ''} loading={isLoading} placeholder={t('buildingDoors.noCamera')}
              onChange={(value) => change({ readerCameraId: value || null })} />
          </Field>
        </>
      )}
      {doorChoices.status === 'failed' && (
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-red-600 dark:text-red-400">
          <span>{t('buildingDoors.listsError')}</span>
          <button className="underline" type="button" onClick={doorChoices.retry}>{t('devices.retry')}</button>
        </div>
      )}
      <div className="grid gap-1">
        <span className="text-xs font-medium">{t('buildingDoors.fields.readerDevice')}</span>
        <p className="text-sm text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">
          {data.readerDevice ? <bdi>{data.readerDevice.title}</bdi> : t('boardDesigner.noReader')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="xs" onClick={onEditReader}>{t(data.readerDevice ? 'boardDesigner.editReader' : 'boardDesigner.addReader')}</Button>
          {isParking && data.readerDevice && (
            <Button type="button" size="xs" onClick={() => change({ readerDevice: null })}>{t('boardDesigner.removeReader')}</Button>
          )}
        </div>
      </div>
      {isParking && data.readerDevice && isBoardStandalone && <StandaloneBoardAlert />}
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

export function GuardianBoardInspector({
  node, nodes, capacity, removedDoorNumbers, doorChoices, isBoardStandalone, onEditReader, isSaved, onUpdate, onTerminal, onDoor, onRemove,
}: Props) {
  const { t } = useTranslation();
  const { kind, data } = node;
  const locale = NODE_LOCALES[kind];
  const updateCommon = (patch: Partial<{ title: string; isActive: boolean }>) => {
    onUpdate({ ...node, data: { ...data, ...patch } } as BoardNode);
  };
  const number = channelNumber(node);
  const doors = nodes.filter((entry) => entry.kind === 'door' && channelNumber(entry) > 0);
  const takenNumbers = new Set(nodes.filter((entry) => entry.kind === kind && entry.data.id !== data.id).map(channelNumber));
  if (kind === 'door') removedDoorNumbers.forEach((value) => takenNumbers.add(value));
  return (
    <div className="grid gap-3">
      <h5>{t(kind === 'gpio' ? gpioComponent(data.gpioType).labelKey : `boardDesigner.kinds.${kind}`)}</h5>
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
        <DoorFields node={node} nodes={nodes} doorChoices={doorChoices} isBoardStandalone={isBoardStandalone} onEditReader={onEditReader} onUpdate={onUpdate} />
      ) : (
        <>
          <Field label={t('boardDesigner.kinds.door') + (requiresDoor(node) ? ' *' : '')}>
            <SearchableSelect
              value={data.doorId ?? ''}
              onChange={(value) => onDoor(value)}
            >
              <option value="">{t('boardDesigner.unconnected')}</option>
              {doors.map((door) => <option key={door.data.id} value={door.data.id}>{door.data.title}</option>)}
            </SearchableSelect>
          </Field>
          {kind === 'wiegand' && <EnumField label={t('wiegands.fields.wiegandDataType')}
            labels={(value) => t(`wiegands.dataTypes.${value}`)} values={[1, 2]} value={data.wiegandDataType}
            onChange={(value) => onUpdate({ kind, data: { ...data, wiegandDataType: value as WiegandDataType } })} />}
          {kind === 'relay' && <EnumField label={t('relays.fields.relayType')}
            labels={(value) => t(`relays.relayTypes.${value}`)} values={[1, 2, 3]} value={data.relayType}
            onChange={(value) => onUpdate({ kind, data: { ...data, relayType: value as RelayType } })} />}
          {kind === 'gpio' && <EnumField label={t('ioPorts.fields.gpioType')}
            labels={(value) => t(gpioComponent(value as GpioType).labelKey)} values={GPIO_COMPONENT_TYPES} value={data.gpioType}
            onChange={(value) => {
              const gpioType = value as GpioType;
              const title = data.title === t(gpioComponent(data.gpioType).labelKey) ? t(gpioComponent(gpioType).labelKey) : data.title;
              onUpdate({ kind, data: { ...data, gpioType, title } });
            }} />}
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
      <Button type="button" className="mt-1 text-red-600 dark:text-red-400" size="sm" onClick={onRemove}>{t('common.delete')}</Button>
    </div>
  );
}
