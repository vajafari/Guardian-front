import isEmpty from 'lodash/isEmpty';
import pick from 'lodash/pick';
import { EQUIPMENT_FIELDS, EQUIPMENT_KINDS, type EquipmentKind } from './doorEquipment';
import { freeEquipmentPoint, type BoardPositions, type ItemSize, type WireSides } from './guardianBoardCanvasModel';
import { channelNumber, type BoardNode } from './guardianBoardLayout';

/** A reader, camera or elevator on the page of the board designer. */
export interface BoardEquipment {
  /**
   * The kind and the id of the chosen record (`equipmentId`). It is the same each time the page opens, so the page finds the place of the
   * element again. While no record is chosen it is a random id.
   */
  id: string;
  kind: EquipmentKind;
  recordId: string | null;
  doorIds: readonly string[];
}

export interface BoardPage {
  nodes: BoardNode[];
  /**
   * The elements that are not connected to a door. They are only on the page and are not saved. A connected element is not in this list,
   * because the door itself keeps the ids of its reader, camera and elevator.
   */
  loose: BoardEquipment[];
  positions: BoardPositions;
}

export function equipmentId(kind: EquipmentKind, recordId: string): string {
  return `${kind}:${recordId}`;
}

/** All readers, cameras and elevators on the page, connected or not. An elevator that several doors have is in the list only once. */
export function equipmentOf({ nodes, loose }: Pick<BoardPage, 'nodes' | 'loose'>): BoardEquipment[] {
  const connected = new Map<string, BoardEquipment>();
  for (const node of nodes) {
    if (node.kind !== 'door') continue;
    for (const kind of EQUIPMENT_KINDS) {
      const recordId = node.data[EQUIPMENT_FIELDS[kind]];
      if (!recordId) continue;
      const id = equipmentId(kind, recordId);
      connected.set(id, { id, kind, recordId, doorIds: [...connected.get(id)?.doorIds ?? [], node.data.id] });
    }
  }
  return [...connected.values(), ...loose];
}

/**
 * Connects the element to exactly these doors and takes it off all other doors. A door has at most one element of each kind, so the new
 * one takes the place of the old one. An element that has no door any more stays on the page: the user can connect it again or remove it.
 */
export function setEquipmentDoors(page: BoardPage, equipment: BoardEquipment, doorIds: readonly string[]): BoardPage {
  const { kind, recordId } = equipment;
  const field = EQUIPMENT_FIELDS[kind];
  const nodes = page.nodes.map((node) => {
    if (node.kind !== 'door') return node;
    const current = node.data[field];
    const next = doorIds.includes(node.data.id) ? recordId : current === recordId ? null : current;
    return next === current ? node : { ...node, data: { ...node.data, [field]: next } };
  });
  const connected = new Set(equipmentOf({ nodes, loose: [] }).map(({ id }) => id));
  const onPage = new Map([...equipmentOf(page), equipment].map((entry) => [entry.id, { ...entry, doorIds: [] }]));
  return { ...page, nodes, loose: [...onPage.values()].filter(({ id }) => !connected.has(id)) };
}

/**
 * Connects the element to this door. An elevator keeps its other doors, because several doors may belong to one elevator. A reader or a
 * camera leaves its old door, because it reads for only one door.
 */
export function connectEquipment(page: BoardPage, equipment: BoardEquipment, doorId: string): BoardPage {
  return setEquipmentDoors(page, equipment, equipment.kind === 'elevator' ? [...equipment.doorIds, doorId] : [doorId]);
}

/**
 * Gives the element the record that the user has chosen. The element keeps its place and its doors. A record stands on the page only once, so if it
 * is already there, its old element goes away and this one takes over its doors. A reader or a camera reads for only one door. It therefore keeps
 * its old door only while this element has no door of its own.
 */
export function setEquipmentRecord(page: BoardPage, equipment: BoardEquipment, recordId: string): BoardPage {
  const { kind, doorIds } = equipment;
  const id = equipmentId(kind, recordId);
  if (id === equipment.id) return page;
  const oldDoorIds = equipmentOf(page).find((entry) => entry.id === id)?.doorIds ?? [];
  const { [equipment.id]: place, ...positions } = page.positions;
  const changed = setEquipmentDoors(
    { ...page, positions: place ? { ...positions, [id]: place } : positions },
    { ...equipment, id, recordId },
    kind === 'elevator' || !doorIds.length ? [...oldDoorIds, ...doorIds] : doorIds,
  );
  return { ...changed, loose: changed.loose.filter((entry) => entry.id !== equipment.id) };
}

/**
 * Sets the reader, camera or elevator that the user has chosen in the settings of a door. Null takes the element off the door and leaves it
 * on the page.
 */
export function setDoorEquipment(page: BoardPage, doorId: string, kind: EquipmentKind, recordId: string | null): BoardPage {
  const present = equipmentOf(page).filter((entry) => entry.kind === kind);
  const current = present.find((entry) => entry.doorIds.includes(doorId));
  if (!recordId) return current ? setEquipmentDoors(page, current, current.doorIds.filter((id) => id !== doorId)) : page;
  // The old element belongs to this door alone, so it is not left behind without a door: it gets the new record.
  if (current?.doorIds.length === 1) return setEquipmentRecord(page, current, recordId);
  const id = equipmentId(kind, recordId);
  return connectEquipment(page, present.find((entry) => entry.id === id) ?? { id, kind, recordId, doorIds: [] }, doorId);
}

/** Takes the element off the page and off its doors. The reader, camera or elevator itself is not deleted. */
export function removeEquipment(page: BoardPage, equipment: BoardEquipment): BoardPage {
  const disconnected = setEquipmentDoors(page, equipment, []);
  return { ...disconnected, loose: disconnected.loose.filter(({ id }) => id !== equipment.id) };
}

/** Attaches a wire of the item to the points that the user has chosen. `targetId` is the id of the door at its other end, or `board`. */
export function attachWire(page: BoardPage, itemId: string, targetId: string, sides: WireSides): BoardPage {
  const place = page.positions[itemId];
  return { ...page, positions: { ...page.positions, [itemId]: { ...place, wires: { ...place.wires, [targetId]: sides } } } };
}

/**
 * Gives every element that has no place yet a place near its door. It also forgets the places of the items that are not on the page any more and
 * the chosen points of the wires that are gone.
 */
export function settlePage(page: BoardPage, boardSize: ItemSize): BoardPage {
  const equipment = equipmentOf(page);
  /**
   * What the wires of each item on the page go to. A wire is kept with the port, reader, camera or elevator that it connects and not with the
   * door or the board at its other end, so the doors and the board have no wires here.
   */
  const wireTargets = new Map<string, readonly string[]>([
    ['board', []],
    ...page.nodes.map((node) => [
      node.data.id, node.kind === 'door' ? [] : [node.data.doorId ?? '', channelNumber(node) > 0 ? 'board' : ''],
    ] as const),
    ...equipment.map(({ id, doorIds }) => [id, doorIds] as const),
  ]);
  const positions: BoardPositions = {};
  for (const [id, { wires, ...point }] of Object.entries(page.positions)) {
    const targets = wireTargets.get(id);
    if (!targets) continue;
    const present = pick(wires, targets);
    positions[id] = isEmpty(present) ? point : { ...point, wires: present };
  }
  for (const { id, doorIds: [doorId] } of equipment) {
    if (positions[id] || !positions[doorId]) continue;
    const countOfDoor = equipment.filter(({ doorIds }) => doorIds.includes(doorId)).length;
    positions[id] = freeEquipmentPoint(positions[doorId], positions, boardSize, countOfDoor);
  }
  return { ...page, positions };
}
