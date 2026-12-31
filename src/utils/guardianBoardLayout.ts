import isEqual from 'lodash/isEqual';
import sortBy from 'lodash/sortBy';
import { deleteBuildingDoor, getBuildingDoorById, saveBuildingDoor, searchBuildingDoorsByBoards } from '../api/buildingDoorService';
import { listAllDevices, saveDevice } from '../api/deviceService';
import {
  deleteIoPort, deleteRelay, deleteWiegand,
  getIoPortsByDevice, getRelaysByDevice, getWiegandsByDevice,
  saveIoPort, saveRelay, saveWiegand,
} from '../api/guardianControllerPortService';
import {
  defaultDoorIoType, ELEVATOR_DOOR, PARKING_DOOR, type BuildingDoor, type BuildingDoorSavePayload, type DoorUsage,
} from '../types/buildingDoor';
import {
  DOOR_GPIO_TYPES, RELAY_TYPE_OPTIONS,
  type GpioType, type IoPortSavePayload, type RelaySavePayload, type RelayType, type WiegandSavePayload,
} from '../types/guardianControllerPort';
import { DeviceError, type DevicePayload } from '../types/device';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import { MAX_DEVICE_INTEGER } from './deviceValidation';
import { readDoorAccessFeature, toDoorAccessFeaturePayload } from './doorAccessFeature';
import { needsReaderDevice } from './doorEquipment';

/** `saved` is the door as it was read, for the names of what it points to; only `data` is saved. */
export type DoorNode = { kind: 'door'; data: BuildingDoorSavePayload; saved?: BuildingDoor };
/** A Wiegand port, a relay or an IO port of the board that is in use. */
export type PortNode =
  | { kind: 'wiegand'; data: WiegandSavePayload }
  | { kind: 'relay'; data: RelaySavePayload }
  | { kind: 'gpio'; data: IoPortSavePayload };
export type BoardNode = DoorNode | PortNode;
export type BoardNodeKind = BoardNode['kind'];
export type TerminalKind = PortNode['kind'];
/** A terminal of the board, where a port is connected. Its id, for example `relay:2`, is also the id of that port and of its wire on the page. */
export type BoardTerminal = { id: string; kind: TerminalKind; number: number };
export const BOARD_NODE_TITLE_LIMIT = 200;
export const BOARD_NODE_DESCRIPTION_LIMIT = 4000;

const TERMINAL_KINDS = ['wiegand', 'relay', 'gpio'] as const;
/** The types of the ports that a door can have. A door has at most one port of each of them, and at most one Wiegand port. */
const DOOR_PORT_TYPES: Record<TerminalKind, readonly number[]> = { wiegand: [1], relay: RELAY_TYPE_OPTIONS, gpio: DOOR_GPIO_TYPES };

/** Whether this is a number of seconds that the server accepts. */
export function isBoardTimeValid(value: number, min = 0) {
  return Number.isInteger(value) && value >= min && value <= MAX_DEVICE_INTEGER;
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

export function boardTerminals(capacity: GuardianControllerBoardCapacity): BoardTerminal[] {
  return TERMINAL_KINDS.flatMap((kind) => Array.from({ length: capacity[BOARD_NODE_CAPACITY_KEYS[kind]] }, (_, index) => (
    { id: `${kind}:${index + 1}`, kind, number: index + 1 })));
}

/** The id of an item on the page: a door has its own id and a port has the id of its terminal. */
export function canvasId(node: BoardNode) {
  return node.kind === 'door' ? node.data.id : `${node.kind}:${channelNumber(node)}`;
}

function isPort(node: BoardNode): node is PortNode {
  return node.kind !== 'door';
}

/** The type of a relay or an IO port. All Wiegand ports are of one type. */
function portType(port: PortNode): number {
  switch (port.kind) {
    case 'wiegand': return 1;
    case 'relay': return port.data.relayType;
    case 'gpio': return port.data.gpioType;
  }
}

/** What a port is for its door. Two ports of one door never have the same role. A port without a door has no role. */
function portRole(port: PortNode) {
  return port.data.doorId ? `${port.data.doorId}:${port.kind}:${portType(port)}` : null;
}

export function createDoorNode(doorUsage: DoorUsage, deviceId: string, title: string, doorNumber: number): DoorNode {
  return {
    kind: 'door',
    data: {
      id: crypto.randomUUID(), deviceId, title, isActive: true, doorUsage, doorNumber, ioType: defaultDoorIoType(doorUsage), elevatorId: null,
      parkingId: null, readerDeviceId: null, readerCameraId: null, doorUnlockDuration: 3, doorHeldTimeoutInSecond: null,
      ...toDoorAccessFeaturePayload(readDoorAccessFeature(null)),
    },
  };
}

/** A port with its first settings, for a terminal that comes into use. */
export function createPortNode({ kind, number }: BoardTerminal, id: string, deviceId: string): PortNode {
  const common = { id, deviceId, doorId: '', title: '', description: null, isActive: true };
  switch (kind) {
    case 'wiegand': return { kind, data: { ...common, wiegandNumber: number, wiegandDataType: 1 } };
    case 'relay': return { kind, data: { ...common, relayNumber: number, relayType: 1, contactType: 1, activationDuration: null } };
    case 'gpio': return { kind, data: { ...common, doorId: null, ioNumber: number, gpioType: 1, contactType: 1 } };
  }
}

/**
 * Connects a port to a door. The port keeps its type when the door has no other port of that type, otherwise it gets the first type that the door
 * does not have yet. The answer is null when the door already has a port of every type.
 */
export function connectPort(port: PortNode, doorId: string, nodes: readonly BoardNode[]): PortNode | null {
  const taken = nodes.filter(isPort)
    .filter((other) => other.kind === port.kind && other.data.doorId === doorId && canvasId(other) !== canvasId(port)).map(portType);
  const free = DOOR_PORT_TYPES[port.kind].filter((type) => !taken.includes(type));
  if (!free.length) return null;
  const type = free.includes(portType(port)) ? portType(port) : free[0];
  switch (port.kind) {
    case 'wiegand': return { ...port, data: { ...port.data, doorId } };
    case 'relay': return { ...port, data: { ...port.data, doorId, relayType: type as RelayType } };
    case 'gpio': return { ...port, data: { ...port.data, doorId, gpioType: type as GpioType } };
  }
}

function toDoorNode(door: BuildingDoor): DoorNode {
  const {
    id, deviceId, doorNumber, title, isActive, ioType, doorUsage, elevatorId, parkingId, readerDeviceId, readerCameraId, doorUnlockDuration, doorHeldTimeoutInSecond,
  } = door;
  return {
    kind: 'door',
    data: {
      id, deviceId, doorNumber, title, isActive, ioType, doorUsage, elevatorId, parkingId, readerDeviceId, readerCameraId, doorUnlockDuration, doorHeldTimeoutInSecond,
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
    ...relays.map(({ id, deviceId, doorId, relayNumber, title, relayType, contactType, activationDuration, description, isActive }): PortNode =>
      ({ kind: 'relay', data: { id, deviceId, doorId, relayNumber, title, relayType, contactType, activationDuration, description, isActive } })),
    ...gpios.map(({ id, deviceId, doorId, ioNumber, title, gpioType, contactType, description, isActive }): PortNode =>
      ({ kind: 'gpio', data: { id, deviceId, doorId, ioNumber, title, gpioType, contactType, description, isActive } })),
  ];
}

/** The first setting that cannot be saved, with the item it belongs to. `key` is its message, a text key of `boardDesigner`. */
export function validateBoardNodes(nodes: readonly BoardNode[]) {
  const roles = new Set<string>();
  for (const node of nodes) {
    const { kind, data } = node;
    const issue = (key: string) => ({ node, key });
    if (!data.title.trim()) return issue('titleRequired');
    if (data.title.length > BOARD_NODE_TITLE_LIMIT) return issue('titleTooLong');
    if (kind === 'door') {
      if (!data.readerDeviceId && needsReaderDevice(data)) return issue(data.doorUsage === PARKING_DOOR ? 'readerOrCameraRequired' : 'readerRequired');
      if (data.doorUsage === ELEVATOR_DOOR && !data.elevatorId) return issue('elevatorRequired');
      if (data.doorUsage === PARKING_DOOR && !data.parkingId) return issue('parkingRequired');
      if (!isBoardTimeValid(data.doorUnlockDuration)) return issue('invalidUnlockDuration');
      continue;
    }
    if ((data.description?.length ?? 0) > BOARD_NODE_DESCRIPTION_LIMIT) return issue('descriptionTooLong');
    if (kind === 'relay' && data.activationDuration !== null && !isBoardTimeValid(data.activationDuration, 1)) return issue('invalidActivationDuration');
    const role = portRole(node);
    if (role && roles.has(role)) return issue('duplicateRole');
    if (role) roles.add(role);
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

/** Whether the doors and ports differ from the saved ones. */
export function isBoardChanged(nodes: readonly BoardNode[], saved: readonly BoardNode[]): boolean {
  return nodes.length !== saved.length || changedNodes(nodes, saved).length > 0;
}

/**
 * The changed doors, in the order in which they can be saved. A reader or a camera reads for only one door, so the door that gives it up
 * must be saved before the door that takes it. The answer is null when doors have swapped theirs, because then none of them can be the first.
 * Otherwise the doors that are turned off go first: the board takes an active door of the other kind only after them (`fitsBoard`).
 */
export function doorSaveOrder(nodes: readonly BoardNode[], baseline: readonly BoardNode[]): DoorNode[] | null {
  const savedDoors = new Map(baseline.filter((node) => node.kind === 'door').map((node) => [node.data.id, node.data]));
  const waiting = sortBy(changedNodes(nodes, baseline).filter((node) => node.kind === 'door'), ({ data }) => data.isActive);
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

/**
 * Saves the changes one after another. The removed doors go first, because their readers, cameras, numbers and ports may already belong to other
 * doors on the page. `onApplied` is called for each change that the server has made.
 */
export async function saveBoardNodes(
  nodes: BoardNode[],
  baseline: BoardNode[],
  savedIds: Map<string, string>,
  onApplied: (node: BoardNode, removed: boolean) => void,
) {
  const previousIds = new Set(baseline.map((node) => node.data.id));
  const remainingIds = new Set(nodes.map((node) => node.data.id));
  const isRemoved = (node: BoardNode) => !remainingIds.has(node.data.id);
  const changes = changedNodes(nodes, baseline);
  const changedPorts = changes.filter(isPort);
  /**
   * The server refuses two ports with the same role at every moment, also while the changes are saved one after another. A saved port whose role
   * goes to another port is therefore deleted first and then added again as it is now.
   */
  const givesRoleAway = (saved: PortNode) => {
    const role = portRole(saved);
    return role !== null && changedPorts.some((port) => port.data.id !== saved.data.id && portRole(port) === role);
  };
  const resolveId = (id: string) => savedIds.get(id) ?? id;
  const remove = async (node: BoardNode) => {
    try {
      await deleteNode[node.kind](resolveId(node.data.id));
      previousIds.delete(node.data.id);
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
  /**
   * The server does not delete a door that has ports, so its ports are deleted before it. The server can still keep the door, for example because an
   * access level has it. The door then needs its ports, so they are added again and nothing has changed.
   */
  const removeDoor = async (door: DoorNode) => {
    const ports = baseline.filter(isPort).filter((port) => port.data.doorId === door.data.id);
    try {
      for (const node of [...ports, door]) await remove(node);
    } catch (error) {
      for (const port of ports) if (!previousIds.has(port.data.id)) await save(port);
      throw error;
    }
  };
  for (const node of baseline) if (node.kind === 'door' && isRemoved(node)) await removeDoor(node);
  for (const port of baseline.filter(isPort)) if (previousIds.has(port.data.id) && (isRemoved(port) || givesRoleAway(port))) await remove(port);
  for (const node of doorSaveOrder(nodes, baseline) ?? changes.filter((node) => node.kind === 'door')) await save(node);
  for (const port of changedPorts) await save(port);
}
