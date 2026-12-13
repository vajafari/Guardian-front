import { HiOutlineChip, HiOutlineKey, HiOutlineLightningBolt, HiOutlineLink, HiOutlineLockClosed, HiOutlineLogin, HiOutlineSwitchHorizontal } from 'react-icons/hi';
import { TERMINAL_COUNTS, type BoardNodeKind, type TerminalKind } from './guardianBoardLayout';

export type BoardPoint = { x: number; y: number };
export type BoardPositions = Record<string, BoardPoint>;
export type BoardSocket =
  | { type: 'terminal'; kind: TerminalKind; number: number }
  | { type: 'node'; id: string; side: 'terminal' | 'door' };

const ORIGINAL_CANVAS_SIZE = { width: 850, height: 610 };
export const CANVAS_ORIGIN = { x: ORIGINAL_CANVAS_SIZE.width, y: ORIGINAL_CANVAS_SIZE.height };
export const CANVAS_SIZE = { width: ORIGINAL_CANVAS_SIZE.width * 3, height: ORIGINAL_CANVAS_SIZE.height * 3 };
export const CANVAS_NODE = { width: 152, height: 46 };
export const CANVAS_BOARD = { width: 170, height: 428 };
export const PALETTE_TYPE = 'application/x-guardian-layout-item';
export const TERMINALS = (Object.keys(TERMINAL_COUNTS) as TerminalKind[]).flatMap((kind) =>
  Array.from({ length: TERMINAL_COUNTS[kind] }, (_, index) => ({ kind, number: index + 1 })),
);
export const NODE_ICONS = {
  board: HiOutlineChip, door: HiOutlineLogin, wiegand: HiOutlineKey, relay: HiOutlineLightningBolt, gpio: HiOutlineLink,
};
export const PALETTE = [
  { key: 'board', kind: 'board', Icon: NODE_ICONS.board },
  { key: 'door', kind: 'door', Icon: NODE_ICONS.door },
  { key: 'wiegand', kind: 'wiegand', Icon: NODE_ICONS.wiegand },
  { key: 'lock', kind: 'relay', Icon: HiOutlineLockClosed },
  { key: 'contact', kind: 'gpio', Icon: HiOutlineSwitchHorizontal },
  { key: 'exitButton', kind: 'gpio', Icon: HiOutlineLogin },
  { key: 'relay', kind: 'relay', Icon: NODE_ICONS.relay },
  { key: 'gpio', kind: 'gpio', Icon: NODE_ICONS.gpio },
] as const;
export type PaletteItem = typeof PALETTE[number];

export function clampBoardPoint(id: string, point: BoardPoint): BoardPoint {
  const { width, height } = id === 'board' ? CANVAS_BOARD : CANVAS_NODE;
  return {
    x: Math.max(12 - CANVAS_ORIGIN.x, Math.min(point.x, CANVAS_SIZE.width - CANVAS_ORIGIN.x - width - 12)),
    y: Math.max(12 - CANVAS_ORIGIN.y, Math.min(point.y, CANVAS_SIZE.height - CANVAS_ORIGIN.y - height - 12)),
  };
}

export function initialCanvasCenter(board?: BoardPoint): BoardPoint {
  if (board && (board.x < 0 || board.y < 0
    || board.x + CANVAS_BOARD.width > ORIGINAL_CANVAS_SIZE.width
    || board.y + CANVAS_BOARD.height > ORIGINAL_CANVAS_SIZE.height)) {
    return { x: CANVAS_ORIGIN.x + board.x + CANVAS_BOARD.width / 2, y: CANVAS_ORIGIN.y + board.y + CANVAS_BOARD.height / 2 };
  }
  return { x: CANVAS_SIZE.width / 2, y: CANVAS_SIZE.height / 2 };
}

export function defaultBoardPoint(kind: BoardNodeKind | 'board', index = 0): BoardPoint {
  if (kind === 'board') return { x: 34, y: 82 };
  if (kind === 'door') return { x: 663, y: 166 + index * 257 };
  return { x: 360, y: 44 + index * 57 };
}

export function freePortPoint(positions: BoardPositions): BoardPoint {
  for (let index = 0; index < TERMINALS.length; index += 1) {
    const point = defaultBoardPoint('gpio', index);
    const overlaps = Object.entries(positions).some(([id, existing]) => {
      const size = id === 'board' ? CANVAS_BOARD : CANVAS_NODE;
      return point.x < existing.x + size.width && point.x + CANVAS_NODE.width > existing.x
        && point.y < existing.y + size.height && point.y + CANVAS_NODE.height > existing.y;
    });
    if (!overlaps) return point;
  }
  return defaultBoardPoint('gpio', 0);
}
