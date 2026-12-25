import { useTranslation } from 'react-i18next';
import { cloneElement, useId, type ReactElement } from 'react';
import type { DeviceFullInfo } from '../types/device';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import type { GuardianDoorType } from '../types/guardianControllerDeviceDoor';
import type { ContactType, GpioType, RelayType, WiegandDataType } from '../types/guardianControllerPort';
import {
  BOARD_NODE_CAPACITY_KEYS, BOARD_NODE_DESCRIPTION_LIMIT, BOARD_NODE_TITLE_LIMIT,
  channelNumber, isBoardDoorDelayValid, NODE_LOCALES, requiresDoor, type BoardNode,
} from '../utils/guardianBoardLayout';
import { MAX_DEVICE_INTEGER } from '../utils/deviceValidation';
import { GPIO_COMPONENT_TYPES, gpioComponent } from '../utils/guardianBoardCanvasModel';
import { Button, Input } from './ui';
import { SearchableSelect } from './SearchableSelect';

type Props = {
  node: BoardNode;
  nodes: BoardNode[];
  capacity: GuardianControllerBoardCapacity;
  removedDoorNumbers: readonly number[];
  readers: Pick<DeviceFullInfo, 'id' | 'title'>[];
  onAddReader: () => void;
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
  values: number[];
  value: number;
  onChange: (value: number) => void;
}) {
  return <Field label={label}>
    <SearchableSelect value={value} onChange={(nextValue) => onChange(Number(nextValue))} allowEmpty={false}>
      {values.map((option) => <option key={option} value={option}>{labels(option)}</option>)}
    </SearchableSelect>
  </Field>;
}

export function GuardianBoardInspector({ node, nodes, capacity, removedDoorNumbers, readers, onAddReader, isSaved, onUpdate, onTerminal, onDoor, onRemove }: Props) {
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
      <Field label={t('deviceDoors.fields.title')}>
        <Input value={data.title} maxLength={BOARD_NODE_TITLE_LIMIT} required onChange={(event) => updateCommon({ title: event.target.value })} />
      </Field>
      <Field label={t(kind === 'door' ? 'guardianDoors.fields.doorNumber' : 'boardDesigner.terminal')}>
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
        <>
          <Field label={t('guardianDoors.fields.readerDevice')}>
            <SearchableSelect
              value={data.readerDeviceId ?? ''}
              onChange={(value) => onUpdate({ kind, data: { ...data, readerDeviceId: value || null, readerCameraId: value ? null : data.readerCameraId } })}
            >
              <option value="">{t('boardDesigner.chooseReader')}</option>
              {data.readerDeviceId && !readers.some((reader) => reader.id === data.readerDeviceId) &&
                <option value={data.readerDeviceId}>{t('boardDesigner.currentReader')}</option>}
              {readers.map((reader) => <option key={reader.id} value={reader.id}>{reader.title}</option>)}
            </SearchableSelect>
          </Field>
          <Button type="button" size="xs" onClick={onAddReader}>{t('boardDesigner.addReader')}</Button>
          <EnumField label={t('guardianDoors.fields.doorType')} labels={(value) => t(`guardianDoors.doorTypes.${value}`)}
            values={[1, 2, 3]} value={data.doorType} onChange={(value) => onUpdate({ kind, data: { ...data, doorType: value as GuardianDoorType } })} />
          <Field label={t('guardianDoors.fields.openDoorDelay')}>
            <Input type="number" min={0} max={MAX_DEVICE_INTEGER} required
              value={Number.isNaN(data.openDoorDelay) ? '' : data.openDoorDelay}
              invalid={!isBoardDoorDelayValid(data.openDoorDelay)}
              aria-invalid={!isBoardDoorDelayValid(data.openDoorDelay)}
              onChange={(event) => {
                const { value } = event.target;
                onUpdate({ kind, data: { ...data, openDoorDelay: value === '' ? NaN : Number(value) } });
              }} />
          </Field>
          {!isBoardDoorDelayValid(data.openDoorDelay) && <p className="text-xs text-red-600 dark:text-red-400">{t('boardDesigner.invalidTime')}</p>}
        </>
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
