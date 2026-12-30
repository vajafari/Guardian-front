import type { IconType } from 'react-icons';
import {
  HiOutlineBell, HiOutlineChip, HiOutlineCloud, HiOutlineExternalLink, HiOutlineFire, HiOutlineKey, HiOutlineLink, HiOutlineLockClosed,
  HiOutlineLogin, HiOutlineLogout, HiOutlinePuzzle, HiOutlineServer, HiOutlineSwitchHorizontal, HiOutlineViewGrid,
} from 'react-icons/hi';
import { MdOutlineElevator, MdOutlineGarage, MdOutlineSensorDoor } from 'react-icons/md';
import { DOOR_USAGE_OPTIONS, type DoorUsage } from '../types/buildingDoor';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import type { GpioType, RelayType } from '../types/guardianControllerPort';
import { EQUIPMENT_ICONS, type EquipmentKind } from './doorEquipment';
import { BOARD_NODE_CAPACITY_KEYS, type BoardNodeKind, type BoardNodeType, type TerminalKind } from './guardianBoardLayout';

export type BoardPoint = { x: number; y: number };
export type BoardTerminal = { kind: TerminalKind; number: number };
export type ItemSize = { width: number; height: number };
type ItemBox = BoardPoint & ItemSize;
/** The four connection points of an item on the canvas, one in the middle of each side. */
export const SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type Side = typeof SIDES[number];
/**
 * The connection points that the user has chosen for a wire: `item` is the point of the item itself and `door` is the point of the door at the
 * other end. When one of them is missing, the page chooses the point (`facingSides`).
 */
export type WireSides = { item?: Side; door?: Side };
/**
 * The place of an item, and the chosen points of its wires. The key of a wire is the id of the door at its other end, or `board`. A wire whose
 * points the user has not chosen is not in `wires`.
 */
export type BoardPlace = BoardPoint & { wires?: Partial<Record<string, WireSides>> };
export type BoardPositions = Record<string, BoardPlace>;
/**
 * One end of a wire: a terminal of the board, or an item on the canvas. What a wire connects depends only on its two items. `side` says at which
 * point of the item the wire is; it is missing when the user has dropped the wire on the item and not on one of its points.
 */
export type BoardSocket =
  | { type: 'terminal'; kind: TerminalKind; number: number }
  | { type: 'node'; id: string; side?: Side };

const ORIGINAL_CANVAS_SIZE = { width: 850, height: 610 };
export const CANVAS_ORIGIN = { x: ORIGINAL_CANVAS_SIZE.width, y: ORIGINAL_CANVAS_SIZE.height };
export const CANVAS_SIZE = { width: ORIGINAL_CANVAS_SIZE.width * 3, height: ORIGINAL_CANVAS_SIZE.height * 3 };
export const CANVAS_NODE = { width: 152, height: 46 };
export const CANVAS_BOARD_WIDTH = 170;
export const PALETTE_TYPE = 'application/x-guardian-layout-item';
const TERMINAL_KINDS = ['wiegand', 'relay', 'gpio'] as const;
/** The smallest free space, in pixels, between two items that the page places by itself. */
const ITEM_GAP = 10;
/** How many pixels below its door a reader, camera or elevator is placed. */
const EQUIPMENT_DROP = 100;
const ROW_STEP = 57;
/** Two items that stand at least this many pixels apart have enough room between them for a wire from side to side. */
const WIRE_ROOM = 40;

export function boardTerminals(capacity: GuardianControllerBoardCapacity): BoardTerminal[] {
  return TERMINAL_KINDS.flatMap((kind) =>
    Array.from({ length: capacity[BOARD_NODE_CAPACITY_KEYS[kind]] }, (_, index) => ({ kind, number: index + 1 })),
  );
}

export function terminalCenterY(index: number) {
  return 79 + index * 34;
}

export function boardCanvasSize(terminalCount: number): ItemSize {
  return { width: CANVAS_BOARD_WIDTH, height: Math.max(428, terminalCenterY(terminalCount - 1) + 32) };
}

/** How an element looks in the box and on the canvas, and the name it has there until it gets a title. */
type BoardComponent = { Icon: IconType; labelKey: string };
const DOOR_ICONS: Record<DoorUsage, IconType> = { 1: HiOutlineLogin, 2: MdOutlineElevator, 3: MdOutlineGarage };
const RELAY_ICONS: Record<RelayType, IconType> = { 1: HiOutlineLockClosed, 2: HiOutlineBell, 3: HiOutlinePuzzle };
export const RELAY_COMPONENT_TYPES = Object.keys(RELAY_ICONS).map(Number) as RelayType[];
const GPIO_ICONS: Record<GpioType, IconType> = {
  1: HiOutlineSwitchHorizontal,
  2: HiOutlineFire,
  3: HiOutlineViewGrid,
  4: HiOutlineLogout,
  5: HiOutlineCloud,
  6: HiOutlineExternalLink,
};
export const GPIO_COMPONENT_TYPES = Object.keys(GPIO_ICONS).map(Number) as GpioType[];

export function gpioComponent(gpioType: GpioType): BoardComponent {
  return Object.hasOwn(GPIO_ICONS, gpioType) ? { Icon: GPIO_ICONS[gpioType], labelKey: `ioPorts.gpioTypes.${gpioType}` }
    : { Icon: HiOutlineLink, labelKey: 'boardDesigner.kinds.gpio' };
}

/** The icon and the name of an item of the board: they depend on the usage of a door and on the type of a relay or an IO port. */
export function boardComponent(node: BoardNodeType): BoardComponent {
  switch (node.kind) {
    case 'door': return { Icon: DOOR_ICONS[node.data.doorUsage], labelKey: `boardDesigner.doorKinds.${node.data.doorUsage}` };
    case 'wiegand': return { Icon: HiOutlineKey, labelKey: 'boardDesigner.kinds.wiegand' };
    case 'relay': return { Icon: RELAY_ICONS[node.data.relayType], labelKey: `boardDesigner.relayKinds.${node.data.relayType}` };
    case 'gpio': return gpioComponent(node.data.gpioType);
  }
}

/** An element of the box, which is dragged onto the canvas or added with a click. */
export type PaletteItem = BoardComponent & (BoardNodeType | { kind: EquipmentKind } | { kind: 'board' });
/** A group of elements in the box. The user opens and closes it like a group of the side menu. */
type PaletteGroup = BoardComponent & { items: PaletteItem[]; isOpenAtStart?: boolean };

const nodeItem = (node: BoardNodeType): PaletteItem => ({ ...node, ...boardComponent(node) });
const equipmentItem = (kind: EquipmentKind): PaletteItem => ({ kind, labelKey: `boardDesigner.kinds.${kind}`, Icon: EQUIPMENT_ICONS[kind] });

export const PALETTE: (PaletteItem | PaletteGroup)[] = [
  { kind: 'board', labelKey: 'boardDesigner.kinds.board', Icon: HiOutlineChip },
  {
    labelKey: 'boardDesigner.kinds.door', Icon: MdOutlineSensorDoor, isOpenAtStart: true,
    items: DOOR_USAGE_OPTIONS.map((doorUsage) => nodeItem({ kind: 'door', data: { doorUsage } })),
  },
  {
    labelKey: 'boardDesigner.kinds.lock', Icon: HiOutlineLockClosed,
    items: RELAY_COMPONENT_TYPES.map((relayType) => nodeItem({ kind: 'relay', data: { relayType } })),
  },
  {
    labelKey: 'boardDesigner.groups.io', Icon: HiOutlineLink,
    items: [...GPIO_COMPONENT_TYPES.map((gpioType) => nodeItem({ kind: 'gpio', data: { gpioType } })), nodeItem({ kind: 'wiegand' })],
  },
  equipmentItem('elevator'),
  { labelKey: 'boardDesigner.groups.device', Icon: HiOutlineServer, items: [equipmentItem('reader'), equipmentItem('camera')] },
];
export const PALETTE_ITEMS = PALETTE.flatMap((entry) => ('items' in entry ? entry.items : [entry]));

export function clampBoardPoint(point: BoardPoint, { width, height }: ItemSize = CANVAS_NODE): BoardPoint {
  return {
    x: Math.max(12 - CANVAS_ORIGIN.x, Math.min(point.x, CANVAS_SIZE.width - CANVAS_ORIGIN.x - width - 12)),
    y: Math.max(12 - CANVAS_ORIGIN.y, Math.min(point.y, CANVAS_SIZE.height - CANVAS_ORIGIN.y - height - 12)),
  };
}

/** Where the connection point on this side of an item is. */
export function sidePoint({ x, y, width, height }: ItemBox, side: Side): BoardPoint {
  return {
    x: x + (side === 'left' ? 0 : side === 'right' ? width : width / 2),
    y: y + (side === 'top' ? 0 : side === 'bottom' ? height : height / 2),
  };
}

/**
 * The sides of two items that face each other, for a wire without chosen points. The wire goes from side to side when the items stand beside each
 * other. When one stands above the other, it goes from the bottom of the upper item to the top of the lower one.
 */
export function facingSides(from: ItemBox, to: ItemBox): [Side, Side] {
  const besideGap = Math.max(to.x - from.x - from.width, from.x - to.x - to.width);
  const aboveGap = Math.max(to.y - from.y - from.height, from.y - to.y - to.height);
  if (besideGap >= WIRE_ROOM || besideGap >= aboveGap) return from.x < to.x ? ['right', 'left'] : ['left', 'right'];
  return from.y < to.y ? ['bottom', 'top'] : ['top', 'bottom'];
}

export function initialCanvasCenter(size: ItemSize, board?: BoardPoint): BoardPoint {
  if (board && (board.x < 0 || board.y < 0
    || board.x + size.width > ORIGINAL_CANVAS_SIZE.width
    || board.y + size.height > ORIGINAL_CANVAS_SIZE.height)) {
    return { x: CANVAS_ORIGIN.x + board.x + size.width / 2, y: CANVAS_ORIGIN.y + board.y + size.height / 2 };
  }
  return { x: CANVAS_SIZE.width / 2, y: CANVAS_SIZE.height / 2 };
}

export function defaultBoardPoint(kind: BoardNodeKind | 'board', index = 0): BoardPoint {
  if (kind === 'board') return { x: 34, y: 82 };
  if (kind === 'door') return { x: 610, y: 166 + index * 257 };
  return { x: 290, y: 44 + index * ROW_STEP };
}

/**
 * Finds a free place for an item. It goes down row by row from `start` and answers the first place that no other item covers. `columns` are
 * the places that it tries in each row, in this order: 0 is right at `start`, 1 is one item further along the row and -1 is one item before it.
 */
function freePoint(start: BoardPoint, columns: readonly number[], positions: BoardPositions, boardSize: ItemSize): BoardPoint {
  const isFree = (point: BoardPoint) => !Object.entries(positions).some(([id, existing]) => {
    const size = id === 'board' ? boardSize : CANVAS_NODE;
    return point.x < existing.x + size.width + ITEM_GAP && point.x + CANVAS_NODE.width + ITEM_GAP > existing.x
      && point.y < existing.y + size.height + ITEM_GAP && point.y + CANVAS_NODE.height + ITEM_GAP > existing.y;
  });
  for (let { y } = start; y + CANVAS_NODE.height <= CANVAS_SIZE.height - CANVAS_ORIGIN.y - 12; y += ROW_STEP) {
    const point = columns.map((column) => clampBoardPoint({ x: start.x + column * (CANVAS_NODE.width + ITEM_GAP), y })).find(isFree);
    if (point) return point;
  }
  return clampBoardPoint(start);
}

export function freePortPoint(positions: BoardPositions, boardSize: ItemSize): BoardPoint {
  return freePoint(defaultBoardPoint('gpio'), [0], positions, boardSize);
}

/** A free place for a reader, camera or elevator: right under its door, or side by side when the door has two of them (`countOfDoor`). */
export function freeEquipmentPoint(door: BoardPoint, positions: BoardPositions, boardSize: ItemSize, countOfDoor = 1): BoardPoint {
  return freePoint({ x: door.x, y: door.y + EQUIPMENT_DROP }, countOfDoor > 1 ? [-0.5, 0.5, -1, 1] : [0, -1, 1], positions, boardSize);
}
