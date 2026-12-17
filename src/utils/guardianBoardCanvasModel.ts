import type { IconType } from 'react-icons';
import {
  HiOutlineChip, HiOutlineCloud, HiOutlineExternalLink, HiOutlineFire, HiOutlineKey, HiOutlineLightningBolt,
  HiOutlineLink, HiOutlineLockClosed, HiOutlineLogin, HiOutlineLogout, HiOutlineSwitchHorizontal, HiOutlineViewGrid,
} from 'react-icons/hi';
import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';
import type { GpioType } from '../types/guardianControllerPort';
import { BOARD_NODE_CAPACITY_KEYS, type BoardNodeKind, type TerminalKind } from './guardianBoardLayout';

export type BoardPoint = { x: number; y: number };
export type BoardPositions = Record<string, BoardPoint>;
export type BoardTerminal = { kind: TerminalKind; number: number };
type ItemSize = { width: number; height: number };
export type BoardSocket =
  | { type: 'terminal'; kind: TerminalKind; number: number }
  | { type: 'node'; id: string; side: 'terminal' | 'door' };

const ORIGINAL_CANVAS_SIZE = { width: 850, height: 610 };
export const CANVAS_ORIGIN = { x: ORIGINAL_CANVAS_SIZE.width, y: ORIGINAL_CANVAS_SIZE.height };
export const CANVAS_SIZE = { width: ORIGINAL_CANVAS_SIZE.width * 3, height: ORIGINAL_CANVAS_SIZE.height * 3 };
export const CANVAS_NODE = { width: 152, height: 46 };
export const CANVAS_BOARD_WIDTH = 170;
export const PALETTE_TYPE = 'application/x-guardian-layout-item';
const TERMINAL_KINDS = ['wiegand', 'relay', 'gpio'] as const;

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
export const NODE_ICONS = {
  board: HiOutlineChip, door: HiOutlineLogin, wiegand: HiOutlineKey, relay: HiOutlineLightningBolt,
};
const GPIO_ICONS: Record<GpioType, IconType> = {
  1: HiOutlineSwitchHorizontal,
  2: HiOutlineFire,
  3: HiOutlineViewGrid,
  4: HiOutlineLogout,
  5: HiOutlineCloud,
  6: HiOutlineExternalLink,
};
export const GPIO_COMPONENT_TYPES = Object.keys(GPIO_ICONS).map(Number) as GpioType[];

export function gpioComponent(gpioType: GpioType) {
  return Object.hasOwn(GPIO_ICONS, gpioType) ? { Icon: GPIO_ICONS[gpioType], labelKey: `ioPorts.gpioTypes.${gpioType}` }
    : { Icon: HiOutlineLink, labelKey: 'boardDesigner.kinds.gpio' };
}

export type PaletteItem = { key: string; labelKey: string; Icon: IconType } & (
  | { kind: 'gpio'; gpioType: GpioType }
  | { kind: Exclude<BoardNodeKind, 'gpio'> | 'board' }
);

export const PALETTE: PaletteItem[] = [
  { key: 'board', kind: 'board', labelKey: 'boardDesigner.kinds.board', Icon: NODE_ICONS.board },
  { key: 'door', kind: 'door', labelKey: 'boardDesigner.kinds.door', Icon: NODE_ICONS.door },
  { key: 'wiegand', kind: 'wiegand', labelKey: 'boardDesigner.kinds.wiegand', Icon: NODE_ICONS.wiegand },
  { key: 'lock', kind: 'relay', labelKey: 'boardDesigner.kinds.lock', Icon: HiOutlineLockClosed },
  { key: 'relay', kind: 'relay', labelKey: 'boardDesigner.kinds.relay', Icon: NODE_ICONS.relay },
  ...GPIO_COMPONENT_TYPES.map((gpioType) => ({
    key: `gpio:${gpioType}`, kind: 'gpio' as const, gpioType, ...gpioComponent(gpioType),
  })),
];

export function clampBoardPoint(point: BoardPoint, { width, height }: ItemSize = CANVAS_NODE): BoardPoint {
  return {
    x: Math.max(12 - CANVAS_ORIGIN.x, Math.min(point.x, CANVAS_SIZE.width - CANVAS_ORIGIN.x - width - 12)),
    y: Math.max(12 - CANVAS_ORIGIN.y, Math.min(point.y, CANVAS_SIZE.height - CANVAS_ORIGIN.y - height - 12)),
  };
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
  if (kind === 'door') return { x: 663, y: 166 + index * 257 };
  return { x: 360, y: 44 + index * 57 };
}

export function freePortPoint(positions: BoardPositions, boardSize: ItemSize): BoardPoint {
  for (let index = 0; ; index += 1) {
    const point = defaultBoardPoint('gpio', index);
    if (point.y + CANVAS_NODE.height > CANVAS_SIZE.height - CANVAS_ORIGIN.y - 12) break;
    const overlaps = Object.entries(positions).some(([id, existing]) => {
      const size = id === 'board' ? boardSize : CANVAS_NODE;
      return point.x < existing.x + size.width && point.x + CANVAS_NODE.width > existing.x
        && point.y < existing.y + size.height && point.y + CANVAS_NODE.height > existing.y;
    });
    if (!overlaps) return point;
  }
  return defaultBoardPoint('gpio', 0);
}
