import { useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChip, HiOutlineMinus, HiOutlinePlus } from 'react-icons/hi';
import isEqual from 'lodash/isEqual';
import { EQUIPMENT_ICONS, isEquipment } from '../utils/doorEquipment';
import type { BoardEquipment } from '../utils/guardianBoardEquipment';
import { channelNumber, type BoardNode } from '../utils/guardianBoardLayout';
import {
  CANVAS_SIZE as SIZE, CANVAS_ORIGIN as ORIGIN, CANVAS_NODE as NODE, CANVAS_BOARD_WIDTH, PALETTE_ITEMS, PALETTE_TYPE, SIDES,
  boardCanvasSize, boardComponent, clampBoardPoint, facingSides, initialCanvasCenter, sidePoint,
  type BoardPoint, type BoardPositions, type BoardSocket, type BoardTerminal, type ItemSize, type PaletteItem,
} from '../utils/guardianBoardCanvasModel';
import { Button } from './ui';

/** A reader, camera or elevator as it is drawn. */
export type CanvasEquipment = Pick<BoardEquipment, 'id' | 'kind' | 'doorIds'> & { title: string; isActive: boolean };

type Props = {
  boardTitle: string;
  boardModel: string;
  terminals: BoardTerminal[];
  nodes: BoardNode[];
  equipment: readonly CanvasEquipment[];
  positions: BoardPositions;
  selection: string | null;
  pending: BoardSocket | null;
  disabled: boolean;
  onSelect: (id: string) => void;
  onConnect: (socket: BoardSocket) => void;
  onLink: (start: BoardSocket, end: BoardSocket) => void;
  onCancelConnect: () => void;
  onMove: (id: string, point: BoardPoint) => void;
  onAdd: (item: PaletteItem, point: BoardPoint) => void;
};

const SOCKET_TYPE = 'application/x-guardian-layout-socket';
const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
const DEFAULT_ZOOM = ZOOM_LEVELS.indexOf(1);
/** The pointer may shake a little during a click. An item is only dragged when the pointer has moved at least this many pixels. */
const DRAG_THRESHOLD = 4;

/** The measured size of an item. The board also has the places of its terminals, measured from its corner. */
type ItemGeometry = { size: ItemSize; terminals: Record<string, BoardPoint> };
type ResolveDropSocket = (event: DragEvent<HTMLElement>, source: BoardSocket) => BoardSocket | undefined;
/** A wire from an item to its door or to its terminal of the board. */
type CanvasWire = { item: { id: string; title: string }; kind: string; to: BoardSocket };

function canvasPosition(point: BoardPoint) {
  return { left: point.x + ORIGIN.x, top: point.y + ORIGIN.y };
}

function terminalKey(kind: BoardTerminal['kind'], number: number) {
  return `${kind}:${number}`;
}

function Wire({ from, to, kind, highlighted, label, onSelect }: {
  from: BoardPoint;
  to: BoardPoint;
  kind: string;
  highlighted?: boolean;
  label?: string;
  onSelect?: () => void;
}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const className = `guardian-wire${highlighted ? ' guardian-wire-highlighted' : ''}`;
  const style = { ...canvasPosition(from), width: Math.hypot(dx, dy), transform: `rotate(${Math.atan2(dy, dx)}rad)` };
  return onSelect ? <button type="button" className={className} aria-label={label} data-kind={kind} style={style} onClick={onSelect} />
    : <span aria-hidden="true" className={className} data-kind={kind} style={style} />;
}

export function GuardianBoardCanvas({
  boardTitle, boardModel, terminals, nodes, equipment, positions, selection, pending, disabled,
  onSelect, onConnect, onLink, onCancelConnect, onMove, onAdd,
}: Props) {
  const { t, i18n } = useTranslation();
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; pointerId: number; start: BoardPoint; point?: BoardPoint } | null>(null);
  const pan = useRef<{ pointerId: number; x: number; y: number; left: number; top: number } | null>(null);
  const draggedSocket = useRef<BoardSocket | null>(null);
  const boardSize = boardCanvasSize(terminals.length);
  const viewCenter = useRef(initialCanvasCenter(boardSize, positions.board));
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM);
  const [preview, setPreview] = useState<BoardPoint | null>(null);
  const [dragSocket, setDragSocket] = useState<BoardSocket | null>(null);
  const [geometry, setGeometry] = useState<Record<string, ItemGeometry>>({});
  /**
   * The item that the user is dragging, and where it is at the moment. The page gets the new place only when the item is put down, so one
   * undo takes back the whole drag.
   */
  const [dragged, setDragged] = useState<{ id: string; point: BoardPoint } | null>(null);
  const surfaceDirection = i18n.dir();
  const formatChannel = (number: number) => new Intl.NumberFormat(i18n.language).format(number);
  const scale = ZOOM_LEVELS[zoomIndex];
  const zoomLabel = new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(scale);
  const boardPlaced = Boolean(positions.board);

  const itemSize = (id: string) => geometry[id]?.size ?? (id === 'board' ? boardSize : NODE);
  const itemPosition = (id: string) => clampBoardPoint(dragged?.id === id ? dragged.point : positions[id], itemSize(id));
  /** The item at this end of a wire. A terminal of the board is only a point, so it is an item without a size. */
  const socketBox = (socket: BoardSocket) => {
    const id = socket.type === 'terminal' ? 'board' : socket.id;
    if (!positions[id]) return;
    const { x, y } = itemPosition(id);
    if (socket.type === 'node') return { x, y, ...itemSize(id) };
    const terminal = geometry.board?.terminals[terminalKey(socket.kind, socket.number)];
    return terminal && { x: x + terminal.x, y: y + terminal.y, width: 0, height: 0 };
  };
  /** Where a wire starts and ends. An end without a chosen point is put on the side of its item that faces the other item. */
  const wireEnds = (from: BoardSocket, to: BoardSocket) => {
    const boxes = [socketBox(from), socketBox(to)] as const;
    if (!boxes[0] || !boxes[1]) return;
    const facing = facingSides(boxes[0], boxes[1]);
    const sides = [from, to].map((socket, end) => (socket.type === 'node' && socket.side) || facing[end]);
    return { sides, start: sidePoint(boxes[0], sides[0]), end: sidePoint(boxes[1], sides[1]) };
  };

  useLayoutEffect(() => {
    const scroll = viewport.current!;
    const { x, y } = viewCenter.current;
    scroll.scrollTo(x * scale - scroll.clientWidth / 2, y * scale - scroll.clientHeight / 2);
  }, [scale]);

  useLayoutEffect(() => {
    const items = stage.current!.querySelectorAll<HTMLElement>('[data-canvas-item]');
    const measure = () => {
      const next: Record<string, ItemGeometry> = {};
      for (const item of items) {
        const bounds = item.getBoundingClientRect();
        const terminalPoints: Record<string, BoardPoint> = {};
        for (const terminal of item.querySelectorAll<HTMLElement>('[data-terminal-key]')) {
          const rect = terminal.getBoundingClientRect();
          terminalPoints[terminal.dataset.terminalKey!] = {
            x: (rect.left + rect.width / 2 - bounds.left) / scale,
            y: (rect.top + rect.height / 2 - bounds.top) / scale,
          };
        }
        next[item.dataset.canvasItem!] = { size: { width: bounds.width / scale, height: bounds.height / scale }, terminals: terminalPoints };
      }
      setGeometry((current) => isEqual(current, next) ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const item of items) observer.observe(item);
    return () => observer.disconnect();
  }, [boardPlaced, boardTitle, boardModel, nodes, equipment, scale, terminals]);

  const changeZoom = (index: number) => {
    const scroll = viewport.current!;
    viewCenter.current = {
      x: (scroll.scrollLeft + Math.min(scroll.clientWidth, SIZE.width * scale) / 2) / scale,
      y: (scroll.scrollTop + Math.min(scroll.clientHeight, SIZE.height * scale) / 2) / scale,
    };
    setPreview(null);
    setZoomIndex(index);
  };

  const atPointer = (event: { clientX: number; clientY: number }): BoardPoint => {
    const rect = stage.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / scale - ORIGIN.x, y: (event.clientY - rect.top) / scale - ORIGIN.y };
  };

  const startMove = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (disabled || event.button !== 0) return;
    const point = atPointer(event);
    const position = itemPosition(id);
    drag.current = { id, dx: point.x - position.x, dy: point.y - position.y, pointerId: event.pointerId, start: position };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const finishMove = () => {
    const moved = drag.current;
    if (moved?.point && positions[moved.id]) onMove(moved.id, moved.point);
    drag.current = null;
    setDragged(null);
  };

  const finishSocketDrag = () => {
    draggedSocket.current = null;
    setDragSocket(null);
    setPreview(null);
  };

  /** An item that a wire can be dropped on. A wire that comes back to the item it started from is not dropped there. */
  const dropEvents = (resolve: ResolveDropSocket) => {
    const dropTarget = (event: DragEvent<HTMLElement>, source: BoardSocket) => {
      const target = disabled ? undefined : resolve(event, source);
      return target?.type === 'node' && source.type === 'node' && target.id === source.id ? undefined : target;
    };
    return {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        const source = draggedSocket.current;
        const target = source && dropTarget(event, source);
        if (!target) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'link';
        // The line jumps to the point where the wire will be attached.
        setPreview(wireEnds(source, target)?.end ?? atPointer(event));
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        const source = draggedSocket.current;
        if (!source || !event.dataTransfer.types.includes(SOCKET_TYPE)) return;
        const target = dropTarget(event, source);
        if (!target) return;
        event.preventDefault();
        event.stopPropagation();
        onLink(source, target);
        finishSocketDrag();
      },
    };
  };

  const socketEvents = (socket: BoardSocket) => ({
    ...dropEvents(() => socket),
    draggable: !disabled,
    disabled,
    'aria-pressed': JSON.stringify(socket) === JSON.stringify(pending),
    onClick: () => onConnect(socket),
    onDragStart: (event: DragEvent) => {
      draggedSocket.current = socket;
      setDragSocket(socket);
      onCancelConnect();
      event.dataTransfer.setData(SOCKET_TYPE, 'connector');
      event.dataTransfer.effectAllowed = 'link';
    },
    onDragEnd: finishSocketDrag,
  });

  const resolveBoardDrop: ResolveDropSocket = (event, source) => {
    if (source.type !== 'node') return;
    const nodeKind = nodes.find((node) => node.data.id === source.id)?.kind;
    const dropY = (event.clientY - event.currentTarget.getBoundingClientRect().top) / scale;
    let nearest: BoardSocket | undefined;
    let distance = Infinity;
    for (const { kind, number } of terminals) {
      if (kind !== nodeKind) continue;
      const point = geometry.board?.terminals[terminalKey(kind, number)];
      const gap = point ? Math.abs(point.y - dropY) : Infinity;
      if (gap < distance) {
        nearest = { type: 'terminal', kind, number };
        distance = gap;
      }
    }
    return nearest;
  };

  const items = [
    ...nodes.map((node) => {
      const { Icon, labelKey } = boardComponent(node);
      const { id, title, isActive } = node.data;
      return { id, kind: node.kind, Icon, title: title.trim() || t(labelKey), isActive };
    }),
    ...equipment.map(({ id, kind, title, isActive }) => ({ id, kind, Icon: EQUIPMENT_ICONS[kind], title, isActive })),
  ];
  const wires = [
    ...nodes.flatMap((node): CanvasWire[] => {
      if (node.kind === 'door') return [];
      const { kind, data: item } = node;
      const number = channelNumber(node);
      return [
        ...(number > 0 ? [{ item, kind, to: { type: 'terminal', kind, number } } as const] : []),
        ...(item.doorId ? [{ item, kind: 'door', to: { type: 'node', id: item.doorId } } as const] : []),
      ];
    }),
    ...equipment.flatMap((item) => item.doorIds.map((id): CanvasWire => ({ item, kind: item.kind, to: { type: 'node', id } }))),
  ].flatMap(({ item, kind, to }) => {
    const doorId = to.type === 'node' ? to.id : null;
    const chosen = positions[item.id]?.wires?.[doorId ?? 'board'];
    const ends = wireEnds({ type: 'node', id: item.id, side: chosen?.item }, doorId ? { type: 'node', id: doorId, side: chosen?.door } : to);
    return ends ? [{ item, kind, doorId, ...ends }] : [];
  });
  const usedPoints = new Set(wires.flatMap(({ item, doorId, sides: [itemSide, doorSide] }) => [`${item.id}:${itemSide}`, `${doorId}:${doorSide}`]));

  const source = dragSocket ?? pending;
  const sourceBox = source && socketBox(source);
  // The user starts a wire at a point of an item or at a terminal. A terminal is only a point, so every side of it is the same place.
  const previewStart = sourceBox && sidePoint(sourceBox, (source.type === 'node' && source.side) || 'top');

  return (
    <>
      <div className="guardian-canvas-toolbar">
        <div className="flex flex-wrap items-center gap-2">
          <span>{t(pending ? 'boardDesigner.chooseSocket' : 'boardDesigner.connectHint')}</span>
          {pending && <Button size="xs" onClick={onCancelConnect}>{t('common.cancel')}</Button>}
        </div>
        <div className="guardian-canvas-zoom" role="group" aria-label={t('boardDesigner.zoom')} dir="ltr">
          <Button size="xs" icon={<HiOutlineMinus />} aria-label={t('boardDesigner.zoomOut')} title={t('boardDesigner.zoomOut')}
            aria-disabled={zoomIndex === 0} disabled={zoomIndex === 0} onClick={() => changeZoom(zoomIndex - 1)} />
          <Button size="xs" className="guardian-zoom-level" aria-label={t('boardDesigner.resetZoom', { zoom: zoomLabel })}
            title={t('boardDesigner.resetZoom', { zoom: zoomLabel })} onClick={() => changeZoom(DEFAULT_ZOOM)}>{zoomLabel}</Button>
          <Button size="xs" icon={<HiOutlinePlus />} aria-label={t('boardDesigner.zoomIn')} title={t('boardDesigner.zoomIn')}
            aria-disabled={zoomIndex === ZOOM_LEVELS.length - 1} disabled={zoomIndex === ZOOM_LEVELS.length - 1}
            onClick={() => changeZoom(zoomIndex + 1)} />
        </div>
      </div>
      <div ref={viewport} className="guardian-canvas-scroll" dir="ltr" role="region" aria-label={t('boardDesigner.canvas')} tabIndex={0}>
        <div className="guardian-canvas-surface" style={{ width: SIZE.width * scale, height: SIZE.height * scale }}>
          <div
            ref={stage}
            className="guardian-canvas"
            style={{ ...SIZE, transform: `scale(${scale})` }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && pending) {
                event.stopPropagation();
                onCancelConnect();
              }
            }}
            onPointerDown={(event) => {
              if (event.target !== event.currentTarget || event.pointerType !== 'mouse' || event.button !== 0) return;
              const scroll = viewport.current!;
              pan.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: scroll.scrollLeft, top: scroll.scrollTop };
              setPreview(null);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const panning = pan.current;
              if (panning?.pointerId === event.pointerId) {
                viewport.current!.scrollTo(panning.left + panning.x - event.clientX, panning.top + panning.y - event.clientY);
                return;
              }
              const moving = drag.current;
              if (moving?.pointerId === event.pointerId) {
                // When the user presses Delete during a drag, the item is gone and the canvas is not told that the drag is over. It then ends
                // here, with the first movement of the pointer without a pressed button.
                if (!event.buttons) return finishMove();
                const { x, y } = atPointer(event);
                const point = clampBoardPoint({ x: x - moving.dx, y: y - moving.dy }, itemSize(moving.id));
                if (!moving.point && Math.hypot(point.x - moving.start.x, point.y - moving.start.y) * scale < DRAG_THRESHOLD) return;
                moving.point = point;
                setDragged({ id: moving.id, point });
              } else if (pending) setPreview(atPointer(event));
            }}
            onLostPointerCapture={() => { finishMove(); pan.current = null; }}
            onPointerLeave={() => setPreview(null)}
            onDragOver={(event) => {
              if (disabled) return;
              // Over an item that takes the wire, that item has already put the line on one of its points.
              if (draggedSocket.current && !event.isDefaultPrevented()) setPreview(atPointer(event));
              if (event.dataTransfer.types.includes(PALETTE_TYPE)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
              }
            }}
            onDrop={(event) => {
              const item = PALETTE_ITEMS.find(({ labelKey }) => labelKey === event.dataTransfer.getData(PALETTE_TYPE));
              if (!item || disabled || (item.kind === 'board' && positions.board)) return;
              event.preventDefault();
              const point = atPointer(event);
              onAdd(item, clampBoardPoint({ x: point.x - 24, y: point.y - 20 }, item.kind === 'board' ? boardSize : NODE));
            }}
          >
            {!positions.board && <div dir={surfaceDirection} className="guardian-canvas-empty" style={canvasPosition({ x: 30, y: 130 })}>
              {t('boardDesigner.dropBoard')}
            </div>}
            {wires.map(({ item, kind, doorId, start, end }) => (
              <Wire key={`${item.id}:${doorId}`} from={start} to={end} kind={kind}
                highlighted={selection !== null && [item.id, doorId].includes(selection)}
                label={t(doorId ? 'boardDesigner.editDoorLink' : 'boardDesigner.editTerminalLink', { title: item.title })}
                onSelect={disabled ? undefined : () => onSelect(item.id)} />
            ))}
            {previewStart && preview && <Wire from={previewStart} to={preview} kind="preview" highlighted />}
            {positions.board && (
              <div className="guardian-board" data-canvas-item="board"
                style={{ ...canvasPosition(itemPosition('board')), minWidth: CANVAS_BOARD_WIDTH, minHeight: boardSize.height }}
                {...dropEvents(resolveBoardDrop)}>
                <button type="button" className="guardian-board-heading" dir={surfaceDirection}
                  onPointerDown={(event) => startMove(event, 'board')} onClick={() => onSelect('board')} disabled={disabled}>
                  <HiOutlineChip />
                  <span><strong title={boardTitle}>{boardTitle}</strong><small>{boardModel}</small></span>
                </button>
                <div className="guardian-board-terminals">
                  {terminals.map(({ kind, number }) => {
                    const key = terminalKey(kind, number);
                    const label = `${t(`boardDesigner.kinds.${kind}`)} ${formatChannel(number)}`;
                    const occupied = nodes.some((node) => node.kind === kind && channelNumber(node) === number);
                    return (
                      <button key={key} type="button" dir={surfaceDirection} className="guardian-terminal"
                        data-kind={kind} data-used={occupied}
                        aria-label={label} {...socketEvents({ type: 'terminal', kind, number })}>
                        {label}<span aria-hidden="true" data-terminal-key={key} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {items.filter(({ id }) => positions[id]).map((item) => {
              const { id, kind, Icon, title, isActive } = item;
              return (
                <div key={id} className="guardian-node" data-canvas-item={id} data-kind={kind} data-selected={selection === id} data-active={isActive}
                  style={{ ...canvasPosition(itemPosition(id)), [isEquipment(item) ? 'width' : 'minWidth']: NODE.width, minHeight: NODE.height }}
                  {...dropEvents(() => ({ type: 'node', id }))}>
                  <button type="button" className="guardian-node-title" dir={surfaceDirection} title={title} disabled={disabled}
                    onPointerDown={(event) => startMove(event, id)} onClick={() => onSelect(id)}>
                    <Icon /><span>{title}</span>
                  </button>
                  {SIDES.map((side) => (
                    <button key={side} type="button" className="guardian-node-socket" data-side={side} data-used={usedPoints.has(`${id}:${side}`)}
                      aria-label={t('boardDesigner.socket', { kind: t(`boardDesigner.kinds.${kind}`), title, side: t(`boardDesigner.sides.${side}`) })}
                      {...socketEvents({ type: 'node', id, side })} />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
