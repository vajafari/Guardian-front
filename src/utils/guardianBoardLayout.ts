import isEqual from 'lodash/isEqual';
import { deleteBuildingDoor, getBuildingDoorById, saveBuildingDoor, searchBuildingDoorsByBoards } from '../api/buildingDoorService';
import { listAllDevices, saveDevice } from '../api/deviceService';
import {
  deleteIoPort, deleteRelay, deleteWiegand,
  getIoPortsByDevice, getRelaysByDevice, getWiegandsByDevice,
  saveIoPort, saveRelay, saveWiegand,
} from '../api/guardianControllerPortService';
import { ELEVATOR_DOOR, PARKING_DOOR, type BuildingDoor, type BuildingDoorSavePayload } from '../types/buildingDoor';
import type { IoPortSavePayload, RelaySavePayload, WiegandSavePayload } from '../types/guardianControllerPort';
import { DeviceError, type DevicePayload } from '../types/device';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import { MAX_DEVICE_INTEGER } from './deviceValidation';
import { readDoorAccessFeature, toDoorAccessFeaturePayload } from './doorAccessFeature';
import { needsReaderDevice } from './doorEquipment';

/** `saved` is the door as it was read, for the names of what it points to; only `data` is saved. */
export type DoorNode = { kind: 'door'; data: BuildingDoorSavePayload; saved?: BuildingDoor };
type PortNode =
  | { kind: 'wiegand'; data: WiegandSavePayload }
  | { kind: 'relay'; data: RelaySavePayload }
  | { kind: 'gpio'; data: IoPortSavePayload };
export type BoardNode = DoorNode | PortNode;
export type BoardNodeKind = BoardNode['kind'];
/** What an item of the board is: a door with its usage, a relay or an IO port with its type, or a Wiegand port. */
export type BoardNodeType =
  | { kind: 'door'; data: Pick<BuildingDoorSavePayload, 'doorUsage'> }
  | { kind: 'wiegand' }
  | { kind: 'relay'; data: Pick<RelaySavePayload, 'relayType'> }
  | { kind: 'gpio'; data: Pick<IoPortSavePayload, 'gpioType'> };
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

export const NODE_LOCALES = { door: 'buildingDoors', wiegand: 'wiegands', relay: 'relays', gpio: 'ioPorts' } as const;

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

export function createBoardNode(type: BoardNodeType, deviceId: string, title: string, doorNumber = 0): BoardNode {
  const identity = { id: crypto.randomUUID(), deviceId, title, isActive: true };
  const port = { ...identity, doorId: '', description: null };
  switch (type.kind) {
    case 'door':
      return {
        kind: 'door',
        data: {
          ...identity, ...type.data, doorNumber, ioType: 1, elevatorId: null, parkingId: null,
          readerDeviceId: null, readerCameraId: null, openDoorDelay: 3, doorHeldTimeoutInSecond: null,
          ...toDoorAccessFeaturePayload(readDoorAccessFeature(null)),
        },
      };
    case 'wiegand': return { kind: 'wiegand', data: { ...port, wiegandNumber: 0, wiegandDataType: 1 } };
    case 'relay': return { kind: 'relay', data: { ...port, ...type.data, relayNumber: 0, contactType: 1 } };
    case 'gpio': return { kind: 'gpio', data: { ...port, ...type.data, doorId: null, ioNumber: 0, contactType: 1 } };
  }
}

function toDoorNode(door: BuildingDoor): DoorNode {
  const {
    id, deviceId, doorNumber, title, isActive, ioType, doorUsage, elevatorId, parkingId, readerDeviceId, readerCameraId, openDoorDelay, doorHeldTimeoutInSecond,
  } = door;
  return {
    kind: 'door',
    data: {
      id, deviceId, doorNumber, title, isActive, ioType, doorUsage, elevatorId, parkingId, readerDeviceId, readerCameraId, openDoorDelay, doorHeldTimeoutInSecond,
      ...toDoorAccessFeaturePayload(readDoorAccessFeature(door)),
    },
    saved: door,
  };
}

export async function loadBoardNodes(deviceId: string): Promise<BoardNode[]> {
  const [doorRows, wiegands, relays, gpios] = await Promise.all([
    searchBuildingDoorsByBoards([deviceId]), getWiegandsByDevice(deviceId), getRelaysByDevice(deviceId), getIoPortsByDevice(deviceId),
  ]);
  const doors = await Promise.all(doorRows.map(async ({ id }): Promise<DoorNode> => {
    const door = await getBuildingDoorById(id);
    if (!door) throw new Error('not-found');
    return toDoorNode(door);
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
      if (!data.readerDeviceId && needsReaderDevice(data)) return issue(data.doorUsage === PARKING_DOOR ? 'readerOrCameraRequired' : 'readerRequired');
      if (data.doorUsage === ELEVATOR_DOOR && !data.elevatorId) return issue('elevatorRequired');
      if (data.doorUsage === PARKING_DOOR && !data.parkingId) return issue('parkingRequired');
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

/** Registers a new board and gives it back with the id the server gave it. */
export async function registerBoardDevice(payload: DevicePayload, submitted: Set<string>) {
  const findSavedDevice = async () => (await listAllDevices()).find((device) =>
    device.deviceNumber === payload.deviceNumber
    && device.deviceTypeId === payload.deviceTypeId
    && device.buildingId === payload.buildingId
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
      await saveBuildingDoor({ ...node.data, ...identity }, isEdit);
      if (isEdit) return identity.id;
      // The server gives a new door its own id and the save answers only device results, so the id is read back by the door's number.
      return (await searchBuildingDoorsByBoards([identity.deviceId])).find((door) => door.doorNumber === node.data.doorNumber)?.id;
    }
    case 'wiegand': return saveWiegand({ ...node.data, ...identity, doorId: resolveId(node.data.doorId) }, isEdit);
    case 'relay': return saveRelay({ ...node.data, ...identity, doorId: resolveId(node.data.doorId) }, isEdit);
    case 'gpio': return saveIoPort({
      ...node.data, ...identity, doorId: node.data.doorId ? resolveId(node.data.doorId) : null,
    }, isEdit);
  }
}

const deleteNode = {
  door: deleteBuildingDoor, wiegand: deleteWiegand, relay: deleteRelay, gpio: deleteIoPort,
};

function changedNodes(nodes: readonly BoardNode[], baseline: readonly BoardNode[]): BoardNode[] {
  const previous = new Map(baseline.map((node) => [node.data.id, node]));
  return nodes.filter((node) => !isEqual(previous.get(node.data.id)?.data, node.data));
}

/**
 * The changed doors, in the order in which they can be saved. A reader or a camera reads for only one door, so the door that gives it up
 * must be saved before the door that takes it. The answer is null when doors have swapped theirs, because then none of them can be the first.
 */
export function doorSaveOrder(nodes: readonly BoardNode[], baseline: readonly BoardNode[]): DoorNode[] | null {
  const savedDoors = new Map(baseline.filter((node) => node.kind === 'door').map((node) => [node.data.id, node.data]));
  const waiting = changedNodes(nodes, baseline).filter((node) => node.kind === 'door');
  const givesUpFor = ({ data: { id } }: DoorNode, { data }: DoorNode) => {
    const saved = savedDoors.get(id);
    return id !== data.id && saved !== undefined
      && (['readerDeviceId', 'readerCameraId'] as const).some((field) => data[field] !== null && saved[field] === data[field]);
  };
  const order: DoorNode[] = [];
  while (waiting.length) {
    const next = waiting.findIndex((door) => !waiting.some((other) => givesUpFor(other, door)));
    if (next < 0) return null;
    order.push(...waiting.splice(next, 1));
  }
  return order;
}

export async function saveBoardNodes(
  nodes: BoardNode[],
  baseline: BoardNode[],
  savedIds: Map<string, string>,
  onApplied: (node: BoardNode, removed: boolean) => void,
) {
  const previousIds = new Set(baseline.map((node) => node.data.id));
  const remainingIds = new Set(nodes.map((node) => node.data.id));
  const removed = baseline.filter((node) => !remainingIds.has(node.data.id));
  const changes = changedNodes(nodes, baseline);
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
      const isEdit = previousIds.has(node.data.id);
      const id = await writeNode(node, isEdit, resolveId);
      if (!isEdit && !id) throw new Error('Missing id in the save response');
      if (id) savedIds.set(node.data.id, id);
      onApplied(node, false);
    } catch (error) {
      throw new BoardSaveError(node, error);
    }
  };
  for (const node of removed.filter((node) => node.kind !== 'door')) await remove(node);
  for (const node of doorSaveOrder(nodes, baseline) ?? changes.filter((node) => node.kind === 'door')) await save(node);
  for (const node of changes.filter((node) => node.kind !== 'door')) await save(node);
  for (const node of removed.filter((node) => node.kind === 'door')) await remove(node);
}
