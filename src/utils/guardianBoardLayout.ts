import isEqual from 'lodash/isEqual';
import { listAllDevices, saveDevice } from '../api/deviceService';
import { searchDeviceDoorsByDevice } from '../api/deviceDoorBaseService';
import { deleteGuardianControllerDeviceDoor, getGuardianControllerDeviceDoorById, saveGuardianControllerDeviceDoor } from '../api/guardianControllerDeviceDoorService';
import {
  deleteIoPort, deleteRelay, deleteWiegand,
  getIoPortsByDevice, getRelaysByDevice, getWiegandsByDevice,
  saveIoPort, saveRelay, saveWiegand,
} from '../api/guardianControllerPortService';
import type { GuardianControllerDeviceDoorSavePayload } from '../types/guardianControllerDeviceDoor';
import type { IoPortSavePayload, RelaySavePayload, WiegandSavePayload } from '../types/guardianControllerPort';
import { DeviceError, type DeviceDraft } from '../types/device';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import { MAX_DEVICE_INTEGER } from './deviceValidation';

type DoorNode = { kind: 'door'; data: GuardianControllerDeviceDoorSavePayload };
type PortNode =
  | { kind: 'wiegand'; data: WiegandSavePayload }
  | { kind: 'relay'; data: RelaySavePayload }
  | { kind: 'gpio'; data: IoPortSavePayload };
export type BoardNode = DoorNode | PortNode;
export type BoardNodeKind = BoardNode['kind'];
export type TerminalKind = PortNode['kind'];
export const BOARD_NODE_TITLE_LIMIT = 200;
export const BOARD_NODE_DESCRIPTION_LIMIT = 4000;

export function isBoardDoorDelayValid(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_DEVICE_INTEGER;
}

export const BOARD_NODE_CAPACITY_KEYS = {
  door: 'doorCount',
  wiegand: 'wiegandCount',
  relay: 'relayCount',
  gpio: 'ioPortCount',
} as const satisfies Record<BoardNodeKind, keyof GuardianControllerBoardCapacity>;

export const NODE_LOCALES = { door: 'guardianDoors', wiegand: 'wiegands', relay: 'relays', gpio: 'ioPorts' } as const;

export function channelNumber(node: BoardNode) {
  switch (node.kind) {
    case 'door': return node.data.doorNumber;
    case 'wiegand': return node.data.wiegandNumber;
    case 'relay': return node.data.relayNumber;
    case 'gpio': return node.data.ioNumber;
  }
}

export function connectTerminal(node: PortNode, number: number): PortNode {
  switch (node.kind) {
    case 'wiegand': return { ...node, data: { ...node.data, wiegandNumber: number } };
    case 'relay': return { ...node, data: { ...node.data, relayNumber: number } };
    case 'gpio': return { ...node, data: { ...node.data, ioNumber: number } };
  }
}

export function connectDoor(node: PortNode, id: string): PortNode {
  if (node.kind === 'gpio') return { ...node, data: { ...node.data, doorId: id || null } };
  if (node.kind === 'wiegand') return { ...node, data: { ...node.data, doorId: id } };
  return { ...node, data: { ...node.data, doorId: id } };
}

export function requiresDoor(node: PortNode) {
  return node.kind !== 'gpio' || node.data.gpioType === 1 || node.data.gpioType === 4;
}

export function createBoardNode(kind: BoardNodeKind, deviceId: string, title: string, doorNumber = 0): BoardNode {
  const identity = { id: crypto.randomUUID(), deviceId, title, isActive: true };
  const port = { ...identity, doorId: '', description: null };
  switch (kind) {
    case 'door':
      return {
        kind,
        data: {
          ...identity, doorNumber, readerDeviceId: null, readerCameraId: null, openDoorDelay: 3, doorType: 1,
          masterAccessPrimerToggleMode: false, masterAccessPrimerResetPeriod: 3, masterAccessPrimerResetTime: 0,
          masterAccessPrimerApplyToEnterOnly: true, matchOnServerEnabled: false,
          doorHeldTimeoutInSecond: null, calendarCodes: [], masterAccessPrimerGroups: [],
        },
      };
    case 'wiegand': return { kind, data: { ...port, wiegandNumber: 0, wiegandDataType: 1 } };
    case 'relay': return { kind, data: { ...port, relayNumber: 0, relayType: 1, contactType: 1 } };
    case 'gpio': return { kind, data: { ...port, doorId: null, ioNumber: 0, gpioType: 1, contactType: 1 } };
  }
}

export async function loadBoardNodes(deviceId: string): Promise<BoardNode[]> {
  const [doorRows, wiegands, relays, gpios] = await Promise.all([
    searchDeviceDoorsByDevice(deviceId), getWiegandsByDevice(deviceId), getRelaysByDevice(deviceId), getIoPortsByDevice(deviceId),
  ]);
  const doors = await Promise.all(doorRows.map(async ({ id }): Promise<DoorNode> => {
    const door = await getGuardianControllerDeviceDoorById(id);
    if (!door) throw new Error('not-found');
    // The access levels of the door are only shown (door form); they are not part of a save.
    const { calendarCodesFullInfo, masterAccessPrimerGroupsFullInfo, accessLevelDoorsFullInfo: _accessLevels, ...data } = door;
    return {
      kind: 'door',
      data: {
        ...data,
        calendarCodes: (calendarCodesFullInfo ?? []).map(({ calendarMode, calendarId, accessGroupId }) => ({ calendarMode, calendarId, accessGroupId })),
        masterAccessPrimerGroups: (masterAccessPrimerGroupsFullInfo ?? []).map(({ accessGroupId }) => ({ accessGroupId })),
      },
    };
  }));
  return [
    ...doors,
    ...wiegands.map(({ id, deviceId, doorId, wiegandNumber, title, wiegandDataType, description, isActive }): PortNode =>
      ({ kind: 'wiegand', data: { id, deviceId, doorId, wiegandNumber, title, wiegandDataType, description, isActive } })),
    ...relays.map(({ id, deviceId, doorId, relayNumber, title, relayType, contactType, description, isActive }): PortNode =>
      ({ kind: 'relay', data: { id, deviceId, doorId, relayNumber, title, relayType, contactType, description, isActive } })),
    ...gpios.map(({ id, deviceId, doorId, ioNumber, title, gpioType, contactType, description, isActive }): PortNode =>
      ({ kind: 'gpio', data: { id, deviceId, doorId, ioNumber, title, gpioType, contactType, description, isActive } })),
  ];
}

export function validateBoardNodes(nodes: BoardNode[], capacity: GuardianControllerBoardCapacity) {
  const channels = new Set<string>();
  const doorRoles = new Set<string>();
  const doors = new Set(nodes.filter((node) => node.kind === 'door').map((node) => node.data.id));
  for (const node of nodes) {
    const { kind, data } = node;
    const issue = (key: string) => ({ node, key });
    if (!data.title.trim()) return issue('titleRequired');
    if (data.title.length > BOARD_NODE_TITLE_LIMIT) return issue('titleTooLong');
    const number = channelNumber(node);
    const limit = capacity[BOARD_NODE_CAPACITY_KEYS[kind]];
    if (!Number.isInteger(number) || number < 1 || number > limit) return issue('terminalRequired');
    const channel = `${kind}:${number}`;
    if (channels.has(channel)) return issue('occupied');
    channels.add(channel);
    if (kind === 'door') {
      if (Boolean(data.readerDeviceId) === Boolean(data.readerCameraId)) return issue('readerRequired');
      if (!isBoardDoorDelayValid(data.openDoorDelay)) return issue('invalidTime');
      continue;
    }
    if ((data.description?.length ?? 0) > BOARD_NODE_DESCRIPTION_LIMIT) return issue('descriptionTooLong');
    if (data.doorId ? !doors.has(data.doorId) : requiresDoor(node)) return issue('doorRequired');
    if (!data.doorId) continue;
    const role = kind === 'relay' ? data.relayType : kind === 'gpio' ? data.gpioType : 0;
    const doorRole = `${data.doorId}:${kind}:${role}`;
    if (doorRoles.has(doorRole)) return issue('duplicateRole');
    doorRoles.add(doorRole);
  }
  return null;
}

export class BoardSaveError extends Error {
  readonly node: BoardNode;

  constructor(node: BoardNode, cause: unknown) {
    super('Could not save board item', { cause });
    this.node = node;
  }
}

export async function registerBoardDevice(draft: DeviceDraft, submitted: Set<string>) {
  const { payload } = draft;
  const findSavedDevice = async () => (await listAllDevices()).find((device) =>
    device.deviceNumber === payload.deviceNumber
    && device.deviceTypeId === payload.deviceTypeId
    && device.locationId === payload.locationId
    && device.title.trim() === payload.title.trim()
    && device.deviceIp === payload.deviceIp);

  if (!submitted.has(payload.id)) {
    try {
      await saveDevice(payload, false);
      submitted.add(payload.id);
    } catch (error) {
      // The server can finish the insert before reporting a communication error.
      if (error instanceof DeviceError && (error.code === 'unknown' || error.code === 'network-error')) {
        const saved = await findSavedDevice().catch(() => undefined);
        if (saved) return saved;
      }
      throw error;
    }
  }
  const saved = await findSavedDevice();
  if (!saved) throw new DeviceError('not-found');
  return saved;
}

async function writeNode(node: BoardNode, isEdit: boolean, resolveId: (id: string) => string) {
  const { id, deviceId } = node.data;
  const identity = { id: resolveId(id), deviceId: resolveId(deviceId) };
  switch (node.kind) {
    case 'door': {
      await saveGuardianControllerDeviceDoor({
        ...node.data, ...identity, readerDeviceId: node.data.readerDeviceId ? resolveId(node.data.readerDeviceId) : null,
      }, isEdit);
      if (isEdit) return identity.id;
      // The server gives a new door its own id and the save answers only device results, so the id is read back by the door's number.
      return (await searchDeviceDoorsByDevice(identity.deviceId)).find((door) => door.doorNumber === node.data.doorNumber)?.id;
    }
    case 'wiegand': return saveWiegand({ ...node.data, ...identity, doorId: resolveId(node.data.doorId) }, isEdit);
    case 'relay': return saveRelay({ ...node.data, ...identity, doorId: resolveId(node.data.doorId) }, isEdit);
    case 'gpio': return saveIoPort({
      ...node.data, ...identity, doorId: node.data.doorId ? resolveId(node.data.doorId) : null,
    }, isEdit);
  }
}

const deleteNode = {
  door: deleteGuardianControllerDeviceDoor, wiegand: deleteWiegand, relay: deleteRelay, gpio: deleteIoPort,
};

export async function saveBoardNodes(
  nodes: BoardNode[],
  baseline: BoardNode[],
  savedIds: Map<string, string>,
  onApplied: (node: BoardNode, removed: boolean) => void,
) {
  const previous = new Map(baseline.map((node) => [node.data.id, node]));
  const remainingIds = new Set(nodes.map((node) => node.data.id));
  const removed = baseline.filter((node) => !remainingIds.has(node.data.id));
  const changes = nodes.filter((node) => !isEqual(previous.get(node.data.id)?.data, node.data));
  const resolveId = (id: string) => savedIds.get(id) ?? id;
  const remove = async (node: BoardNode) => {
    try {
      await deleteNode[node.kind](resolveId(node.data.id));
      onApplied(node, true);
    } catch (error) {
      throw new BoardSaveError(node, error);
    }
  };
  const save = async (node: BoardNode) => {
    try {
      const isEdit = previous.has(node.data.id);
      const id = await writeNode(node, isEdit, resolveId);
      if (!isEdit && !id) throw new Error('Missing id in the save response');
      if (id) savedIds.set(node.data.id, id);
      onApplied(node, false);
    } catch (error) {
      throw new BoardSaveError(node, error);
    }
  };
  for (const node of removed.filter((node) => node.kind !== 'door')) await remove(node);
  for (const node of changes.filter((node) => node.kind === 'door')) await save(node);
  for (const node of changes.filter((node) => node.kind !== 'door')) await save(node);
  for (const node of removed.filter((node) => node.kind === 'door')) await remove(node);
}
