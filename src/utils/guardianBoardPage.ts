import isEmpty from 'lodash/isEmpty';
import omitBy from 'lodash/omitBy';
import pick from 'lodash/pick';
import { EQUIPMENT_FIELDS, READER_KINDS, type EquipmentKind, type ReaderKind } from './doorEquipment';
import { freeReaderPoint, type BoardPositions, type ItemSize, type WireEnds } from './guardianBoardCanvasModel';
import { canvasId, type BoardNode } from './guardianBoardLayout';

/** A reader or a camera on the page of the board designer. */
export interface BoardEquipment {
  /**
   * The kind and the id of the chosen record (`equipmentId`). It is the same each time the page opens, so the page finds the place of the
   * element again. While no record is chosen it is a random id.
   */
  id: string;
  kind: ReaderKind;
  recordId: string | null;
  doorId: string | null;
}

/** What stands on the page of the board designer. */
export interface BoardPage {
  /** The doors, and the ports that are in use. */
  nodes: BoardNode[];
  /**
   * The readers and cameras that are not connected to a door. They are only on the page and are not saved. A connected one is not in this list,
   * because the door itself keeps the ids of its reader and its camera.
   */
  loose: BoardEquipment[];
  positions: BoardPositions;
  /**
   * The places that the user has chosen for the ends of the wires. A wire has the id of its terminal, reader or camera. An IO port without a door has
   * an arrow instead of a wire, and `item` then says on which side of the board the arrow is.
   */
  wires: Record<string, WireEnds>;
}

export function equipmentId(kind: EquipmentKind, recordId: string): string {
  return `${kind}:${recordId}`;
}

/** The id under which the line of a reader or a camera is selected. The line of a port has no such id: its terminal is selected together with it. */
export function wireSelection(id: string): string {
  return `wire:${id}`;
}

/** All readers and cameras on the page, connected or not. */
export function equipmentOf({ nodes, loose }: Pick<BoardPage, 'nodes' | 'loose'>): BoardEquipment[] {
  const connected = nodes.flatMap((node) => (node.kind !== 'door' ? [] : READER_KINDS.flatMap((kind) => {
    const recordId = node.data[EQUIPMENT_FIELDS[kind]];
    return recordId ? [{ id: equipmentId(kind, recordId), kind, recordId, doorId: node.data.id }] : [];
  })));
  return [...connected, ...loose];
}

/**
 * Connects a reader or a camera to a door, at the places in `ends`. It leaves its old door, because it reads for only one, and it takes the place of
 * the one that the new door has now. One without a door stays on the page: the user can connect it again or remove it. `doorId` is null to only
 * disconnect it.
 */
export function connectEquipment(page: BoardPage, equipment: BoardEquipment, doorId: string | null, ends: WireEnds = {}): BoardPage {
  const { id, kind, recordId } = equipment;
  const field = EQUIPMENT_FIELDS[kind];
  const nodes = page.nodes.map((node) => {
    if (node.kind !== 'door') return node;
    const current = node.data[field];
    const next = node.data.id === doorId ? recordId : current === recordId ? null : current;
    return next === current ? node : { ...node, data: { ...node.data, [field]: next } };
  });
  const connected = new Set(equipmentOf({ nodes, loose: [] }).map((entry) => entry.id));
  const onPage = new Map([...equipmentOf(page), equipment].map((entry) => [entry.id, { ...entry, doorId: null }]));
  return { ...page, nodes, loose: [...onPage.values()].filter((entry) => !connected.has(entry.id)), wires: { ...page.wires, [id]: ends } };
}

/**
 * Gives the element the record that the user has chosen. The element keeps its place and its door. A record stands on the page only once, so if it
 * is already there, its old element goes away. This element takes over the door of the old one when it has no door of its own.
 */
export function setEquipmentRecord(page: BoardPage, equipment: BoardEquipment, recordId: string, ends?: WireEnds): BoardPage {
  const id = equipmentId(equipment.kind, recordId);
  if (id === equipment.id) return page;
  const doorId = equipment.doorId ?? equipmentOf(page).find((entry) => entry.id === id)?.doorId ?? null;
  const { [equipment.id]: place, ...positions } = page.positions;
  const changed = connectEquipment(
    { ...page, positions: place ? { ...positions, [id]: place } : positions }, { ...equipment, id, recordId }, doorId, ends ?? page.wires[equipment.id],
  );
  return { ...changed, loose: changed.loose.filter((entry) => entry.id !== equipment.id) };
}

/**
 * Sets the reader or the camera that the user has chosen in the settings of a door. Null takes the present one off the door and leaves it on the
 * page.
 */
export function setDoorEquipment(page: BoardPage, doorId: string, kind: ReaderKind, recordId: string | null): BoardPage {
  const present = equipmentOf(page).filter((entry) => entry.kind === kind);
  const current = present.find((entry) => entry.doorId === doorId);
  // The present element is not left behind without a door: it gets the new record.
  if (current) return recordId ? setEquipmentRecord(page, current, recordId) : connectEquipment(page, current, null);
  if (!recordId) return page;
  const id = equipmentId(kind, recordId);
  return connectEquipment(page, present.find((entry) => entry.id === id) ?? { id, kind, recordId, doorId: null }, doorId);
}

/** Takes the element off the page and off its door. The reader or the camera itself is not deleted. */
export function removeEquipment(page: BoardPage, equipment: BoardEquipment): BoardPage {
  const disconnected = connectEquipment(page, equipment, null);
  return { ...disconnected, loose: disconnected.loose.filter(({ id }) => id !== equipment.id) };
}

/** Takes a door off the page, together with its ports, its reader and its camera. */
export function removeDoor(page: BoardPage, doorId: string): BoardPage {
  return { ...page, nodes: page.nodes.filter(({ kind, data }) => data.id !== doorId && (kind === 'door' || data.doorId !== doorId)) };
}

/**
 * Gives every reader and camera that has no place yet a place near its door. It also forgets the places of the items that are not on the page any
 * more and the chosen places of the wires that are gone.
 */
export function settlePage(page: BoardPage, boardSize: ItemSize): BoardPage {
  const equipment = equipmentOf(page);
  const positions = pick(page.positions, ['board', ...page.nodes.map(canvasId), ...equipment.map(({ id }) => id)]);
  for (const { id, kind, doorId } of equipment) {
    if (!positions[id] && doorId && positions[doorId]) positions[id] = freeReaderPoint(kind, positions[doorId], positions, boardSize);
  }
  const wireIds = [...page.nodes.map(canvasId), ...equipment.filter(({ doorId }) => doorId).map(({ id }) => id)];
  return { ...page, positions, wires: omitBy(pick(page.wires, wireIds), isEmpty) };
}
