import clamp from 'lodash/clamp';
import groupBy from 'lodash/groupBy';
import minBy from 'lodash/minBy';
import round from 'lodash/round';
import sortBy from 'lodash/sortBy';
import type { TFunction } from 'i18next';
import type { IconType } from 'react-icons';
import {
  HiOutlineBell, HiOutlineChip, HiOutlineCloud, HiOutlineExternalLink, HiOutlineFire, HiOutlineKey, HiOutlineLightningBolt, HiOutlineLink,
  HiOutlineLockClosed, HiOutlineLogin, HiOutlineLogout, HiOutlinePuzzle, HiOutlineSwitchHorizontal, HiOutlineViewGrid,
} from 'react-icons/hi';
import { MdOutlineElevator, MdOutlineGarage } from 'react-icons/md';
import { DOOR_USAGE_OPTIONS, type DoorUsage } from '../types/buildingDoor';
import type { GpioType, RelayType } from '../types/guardianControllerPort';
import { EQUIPMENT_ICONS, READER_KINDS, type ReaderKind } from './doorEquipment';
import type { BoardNodeKind, PortNode, TerminalKind } from './guardianBoardLayout';

export type BoardPoint = { x: number; y: number };
export type ItemSize = { width: number; height: number };
export type ItemBox = BoardPoint & ItemSize;
export const SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type Side = typeof SIDES[number];
/** The places of the items on the canvas, by their id. */
export type BoardPositions = Record<string, BoardPoint>;
/** A place on the edge of an item. `offset` is 0 at the left or upper end of that side and 1 at its other end. */
export type EdgePlace = { side: Side; offset: number };
/**
 * The places that the user has chosen for the two ends of a wire: `item` is its end at the terminal, reader or camera, and `door` is its end at the
 * door. For an end that is missing here the page finds a place by itself (`placeWires`).
 */
export type WireEnds = { item?: EdgePlace; door?: EdgePlace };

/** The part of the canvas that is in view at first. There is as much free canvas on every side of it. */
const VIEW_SIZE = { width: 850, height: 610 };
export const CANVAS_ORIGIN = { x: VIEW_SIZE.width, y: VIEW_SIZE.height };
export const CANVAS_SIZE = { width: VIEW_SIZE.width * 3, height: VIEW_SIZE.height * 3 };
export const CANVAS_NODE = { width: 160, height: 46 };
export const CANVAS_BOARD_WIDTH = 210;
/** The free space, in pixels, between the ends of two wires that the page puts on the same side of a door. */
export const WIRE_STEP = 11;
export const PALETTE_TYPE = 'application/x-guardian-layout-item';
/** The board stands in the middle, so there is room for the doors on both sides of it. */
export const DEFAULT_BOARD_POINT: BoardPoint = { x: 320, y: 50 };
/** The smallest free space, in pixels, between two items that the page places by itself. */
const ITEM_GAP = 10;
/** Two items that stand at least this many pixels apart have enough room between them for a wire from side to side. */
const WIRE_ROOM = 40;
/** The corners of an item are round, so a wire does not end nearer than this many pixels to a corner. */
const CORNER = 9;

const DOOR_ICONS: Record<DoorUsage, IconType> = { 1: HiOutlineLogin, 2: MdOutlineElevator, 3: MdOutlineGarage };
const TERMINAL_ICONS: Record<TerminalKind, IconType> = { wiegand: HiOutlineKey, relay: HiOutlineLightningBolt, gpio: HiOutlineLink };
const RELAY_ICONS: Record<RelayType, IconType> = { 1: HiOutlineLockClosed, 2: HiOutlineBell, 3: HiOutlinePuzzle };
const GPIO_ICONS: Record<GpioType, IconType> = {
  1: HiOutlineSwitchHorizontal, 2: HiOutlineFire, 3: HiOutlineViewGrid, 4: HiOutlineLogout, 5: HiOutlineCloud, 6: HiOutlineExternalLink,
};

export function doorIcon(usage: DoorUsage): IconType {
  return DOOR_ICONS[usage];
}

/** The icon of a terminal of the board. The terminal of a relay or an IO port in use has the icon of its type. */
export function terminalIcon(kind: TerminalKind, port?: PortNode): IconType {
  if (port?.kind === 'relay') return RELAY_ICONS[port.data.relayType];
  if (port?.kind === 'gpio') return GPIO_ICONS[port.data.gpioType];
  return TERMINAL_ICONS[kind];
}

/** The text key of what a port does: the type of a relay or an IO port, or what a Wiegand port sends. */
export function portTypeKey({ kind, data }: PortNode): string {
  switch (kind) {
    case 'wiegand': return `wiegands.dataTypes.${data.wiegandDataType}`;
    case 'relay': return `relays.relayTypes.${data.relayType}`;
    case 'gpio': return `ioPorts.gpioTypes.${data.gpioType}`;
  }
}

/** The name of a door or a terminal on the board, for example «relay 2». */
export function channelName(t: TFunction, language: string, kind: BoardNodeKind, number: number): string {
  return `${t(`boardDesigner.kinds.${kind}`)} ${new Intl.NumberFormat(language).format(number)}`;
}

/** An element of the box. It is dragged onto the canvas or added with a click. */
export type PaletteItem = { labelKey: string; Icon: IconType } & ({ kind: 'board' } | { kind: 'door'; doorUsage: DoorUsage } | { kind: ReaderKind });

export const PALETTE: readonly PaletteItem[] = [
  { kind: 'board', labelKey: 'boardDesigner.kinds.board', Icon: HiOutlineChip },
  ...DOOR_USAGE_OPTIONS.map((doorUsage) => (
    { kind: 'door', doorUsage, labelKey: `boardDesigner.doorKinds.${doorUsage}`, Icon: DOOR_ICONS[doorUsage] } as const)),
  ...READER_KINDS.map((kind) => ({ kind, labelKey: `boardDesigner.kinds.${kind}`, Icon: EQUIPMENT_ICONS[kind] })),
];

export function boardCanvasSize(terminalCount: number): ItemSize {
  return { width: CANVAS_BOARD_WIDTH, height: 104 + terminalCount * 34 };
}

export function clampBoardPoint(point: BoardPoint, { width, height }: ItemSize = CANVAS_NODE): BoardPoint {
  return {
    x: clamp(point.x, 12 - CANVAS_ORIGIN.x, CANVAS_SIZE.width - CANVAS_ORIGIN.x - width - 12),
    y: clamp(point.y, 12 - CANVAS_ORIGIN.y, CANVAS_SIZE.height - CANVAS_ORIGIN.y - height - 12),
  };
}

const middleOf = ({ x, y, width, height }: ItemBox): BoardPoint => ({ x: x + width / 2, y: y + height / 2 });
const isUpright = (side: Side) => side === 'left' || side === 'right';

/** Where this place on the edge of an item is on the canvas. */
export function edgePoint({ x, y, width, height }: ItemBox, { side, offset }: EdgePlace): BoardPoint {
  return isUpright(side) ? { x: side === 'left' ? x : x + width, y: y + height * offset } : { x: x + width * offset, y: side === 'top' ? y : y + height };
}

/** The place on the edge of an item that is nearest to this point, and how far away the point is. A terminal has only a left and a right end. */
export function nearestEdge(box: ItemBox, point: BoardPoint, isTerminal: boolean): { place: EdgePlace; distance: number } {
  const along = (value: number, length: number) => round(clamp(value, CORNER, length - CORNER) / length, 3);
  const across = along(point.x - box.x, box.width);
  const down = along(point.y - box.y, box.height);
  const places = SIDES.filter((side) => !isTerminal || isUpright(side)).map((side) => {
    const place: EdgePlace = { side, offset: isUpright(side) ? down : across };
    const { x, y } = edgePoint(box, place);
    return { place: isTerminal ? { side, offset: 0.5 } : place, distance: Math.hypot(point.x - x, point.y - y) };
  });
  return minBy(places, 'distance')!;
}

/**
 * The sides of two items that face each other. A wire goes from side to side when the items stand beside each other. When one stands above the other,
 * it goes from the bottom of the upper item to the top of the lower one; a terminal has no such side, so its wire then starts on the side that is
 * nearer to the door.
 */
function facingSides(from: ItemBox, to: ItemBox, isTerminal: boolean): [Side, Side] {
  const besideGap = Math.max(to.x - from.x - from.width, from.x - to.x - to.width);
  const aboveGap = Math.max(to.y - from.y - from.height, from.y - to.y - to.height);
  if (besideGap >= WIRE_ROOM || besideGap >= aboveGap) return from.x < to.x ? ['right', 'left'] : ['left', 'right'];
  const [fromSide, toSide]: [Side, Side] = from.y < to.y ? ['bottom', 'top'] : ['top', 'bottom'];
  return [isTerminal ? (middleOf(to).x < middleOf(from).x ? 'left' : 'right') : fromSide, toSide];
}

/** A wire with the boxes of its two items. A terminal goes from the left to the right edge of the board. */
type WireBoxes = { id: string; doorId: string; item: ItemBox; door: ItemBox; isTerminal: boolean; chosen?: WireEnds };

/**
 * Finds the places of both ends of every wire. An end that the user has not placed goes to the side of its item that faces the other item. All ends on
 * one side of an item are spread evenly over that side, in the order in which their other ends stand, so the wires do not cross.
 */
export function placeWires<Wire extends WireBoxes>(wires: readonly Wire[]): (Wire & { ends: Required<WireEnds> })[] {
  const ends = wires.flatMap(({ id, doorId, item, door, isTerminal, chosen }) => {
    const [itemSide, doorSide] = facingSides(item, door, isTerminal);
    return [
      { wireId: id, end: 'item', owner: id, other: middleOf(door), chosen: chosen?.item, side: chosen?.item?.side ?? itemSide },
      { wireId: id, end: 'door', owner: doorId, other: middleOf(item), chosen: chosen?.door, side: chosen?.door?.side ?? doorSide },
    ] as const;
  });
  const places = new Map<string, EdgePlace>();
  for (const group of Object.values(groupBy(ends, ({ owner, side }) => `${owner}:${side}`))) {
    const ordered = sortBy(group, ({ other, side }) => (isUpright(side) ? other.y : other.x));
    ordered.forEach(({ wireId, end, chosen, side }, index) =>
      places.set(`${wireId}:${end}`, chosen ?? { side, offset: (index + 1) / (ordered.length + 1) }));
  }
  return wires.map((wire) => ({ ...wire, ends: { item: places.get(`${wire.id}:item`)!, door: places.get(`${wire.id}:door`)! } }));
}

export function initialCanvasCenter(size: ItemSize, board?: BoardPoint): BoardPoint {
  if (board && (board.x < 0 || board.y < 0
    || board.x + size.width > VIEW_SIZE.width
    || board.y + size.height > VIEW_SIZE.height)) {
    return { x: CANVAS_ORIGIN.x + board.x + size.width / 2, y: CANVAS_ORIGIN.y + board.y + size.height / 2 };
  }
  return { x: CANVAS_SIZE.width / 2, y: CANVAS_SIZE.height / 2 };
}

/** The doors with an odd number stand on the right of the board and the others on its left. */
export function defaultDoorPoint(doorNumber: number): BoardPoint {
  return { x: doorNumber % 2 ? 660 : 30, y: 125 + Math.floor((doorNumber - 1) / 2) * 280 };
}

/** Finds a free place for an item: `start`, or the first place under it that no other item covers. */
export function freePoint(start: BoardPoint, positions: BoardPositions, boardSize: ItemSize): BoardPoint {
  const isFree = (point: BoardPoint) => !Object.entries(positions).some(([id, existing]) => {
    const size = id === 'board' ? boardSize : CANVAS_NODE;
    return point.x < existing.x + size.width + ITEM_GAP && point.x + CANVAS_NODE.width + ITEM_GAP > existing.x
      && point.y < existing.y + size.height + ITEM_GAP && point.y + CANVAS_NODE.height + ITEM_GAP > existing.y;
  });
  for (let point = start; clampBoardPoint(point).y === point.y; point = { ...point, y: point.y + CANVAS_NODE.height + ITEM_GAP }) {
    if (isFree(point)) return clampBoardPoint(point);
  }
  return clampBoardPoint(start);
}

/** A free place for a reader or a camera near its door: a reader stands under the door and a camera above it. */
export function freeReaderPoint(kind: ReaderKind, door: BoardPoint, positions: BoardPositions, boardSize: ItemSize): BoardPoint {
  return freePoint({ x: door.x, y: door.y + (kind === 'camera' ? -90 : 120) }, positions, boardSize);
}
