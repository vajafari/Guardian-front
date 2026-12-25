import { useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChip, HiOutlineMinus, HiOutlinePlus } from 'react-icons/hi';
import isEqual from 'lodash/isEqual';
import { channelNumber, type BoardNode } from '../utils/guardianBoardLayout';
import {
  CANVAS_SIZE as SIZE, CANVAS_ORIGIN as ORIGIN, CANVAS_NODE as NODE, CANVAS_BOARD_WIDTH, PALETTE, PALETTE_TYPE,
  NODE_ICONS, boardCanvasSize, clampBoardPoint, gpioComponent, initialCanvasCenter,
  type BoardPoint, type BoardPositions, type BoardSocket, type BoardTerminal, type PaletteItem,
} from '../utils/guardianBoardCanvasModel';
import { Button } from './ui';

type Props = {
  boardTitle: string;
  boardModel: string;
  terminals: BoardTerminal[];
  nodes: BoardNode[];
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

type ItemGeometry = { width: number; height: number; sockets: Record<string, BoardPoint> };
type ResolveDropSocket = (event: DragEvent<HTMLElement>, source: BoardSocket) => BoardSocket | undefined;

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
  boardTitle, boardModel, terminals, nodes, positions, selection, pending, disabled,
  onSelect, onConnect, onLink, onCancelConnect, onMove, onAdd,
}: Props) {
  const { t, i18n } = useTranslation();
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; pointerId: number } | null>(null);
  const pan = useRef<{ pointerId: number; x: number; y: number; left: number; top: number } | null>(null);
  const draggedSocket = useRef<BoardSocket | null>(null);
  const boardSize = boardCanvasSize(terminals.length);
  const viewCenter = useRef(initialCanvasCenter(boardSize, positions.board));
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM);
  const [preview, setPreview] = useState<BoardPoint | null>(null);
  const [dragSocket, setDragSocket] = useState<BoardSocket | null>(null);
  const [geometry, setGeometry] = useState<Record<string, ItemGeometry>>({});
  const surfaceDirection = i18n.dir();
  const formatChannel = (number: number) => new Intl.NumberFormat(i18n.language).format(number);
  const scale = ZOOM_LEVELS[zoomIndex];
  const zoomLabel = new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(scale);
  const boardPlaced = Boolean(positions.board);

  const itemSize = (id: string) => geometry[id] ?? (id === 'board' ? boardSize : NODE);
  const itemPosition = (id: string) => clampBoardPoint(positions[id], itemSize(id));
  const socketPosition = (socket: BoardSocket): BoardPoint | undefined => {
    const id = socket.type === 'terminal' ? 'board' : socket.id;
    const key = socket.type === 'terminal' ? terminalKey(socket.kind, socket.number) : socket.side;
    const offset = geometry[id]?.sockets[key];
    if (!offset || !positions[id]) return;
    const point = itemPosition(id);
    return { x: point.x + offset.x, y: point.y + offset.y };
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
        const sockets: Record<string, BoardPoint> = {};
        for (const socket of item.querySelectorAll<HTMLElement>('[data-socket-key]')) {
          const rect = socket.getBoundingClientRect();
          sockets[socket.dataset.socketKey!] = {
            x: (rect.left + rect.width / 2 - bounds.left) / scale,
            y: (rect.top + rect.height / 2 - bounds.top) / scale,
          };
        }
        next[item.dataset.canvasItem!] = { width: bounds.width / scale, height: bounds.height / scale, sockets };
      }
      setGeometry((current) => isEqual(current, next) ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const item of items) observer.observe(item);
    return () => observer.disconnect();
  }, [boardPlaced, boardTitle, boardModel, nodes, scale, terminals]);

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
    drag.current = { id, dx: point.x - position.x, dy: point.y - position.y, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const finishSocketDrag = () => {
    draggedSocket.current = null;
    setDragSocket(null);
    setPreview(null);
  };

  const dropEvents = (resolve: ResolveDropSocket) => ({
    onDragOver: (event: DragEvent<HTMLElement>) => {
      const source = draggedSocket.current;
      if (disabled || !source || !resolve(event, source)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'link';
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      const source = draggedSocket.current;
      if (disabled || !source || !event.dataTransfer.types.includes(SOCKET_TYPE)) return;
      const target = resolve(event, source);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      onLink(source, target);
      finishSocketDrag();
    },
  });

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
    if (source.type !== 'node' || source.side !== 'terminal') return;
    const nodeKind = nodes.find((node) => node.data.id === source.id)?.kind;
    const dropY = (event.clientY - event.currentTarget.getBoundingClientRect().top) / scale;
    let nearest: BoardSocket | undefined;
    let distance = Infinity;
    for (const { kind, number } of terminals) {
      if (kind !== nodeKind) continue;
      const point = geometry.board?.sockets[terminalKey(kind, number)];
      const gap = point ? Math.abs(point.y - dropY) : Infinity;
      if (gap < distance) {
        nearest = { type: 'terminal', kind, number };
        distance = gap;
      }
    }
    return nearest;
  };

  const renderWire = (key: string, a: BoardSocket, b: BoardSocket, kind: string, node: BoardNode, highlighted: boolean) => {
    const from = socketPosition(a);
    const to = socketPosition(b);
    return from && to && (
      <Wire key={key} from={from} to={to} kind={kind} highlighted={highlighted}
        label={t(kind === 'door' ? 'boardDesigner.editDoorLink' : 'boardDesigner.editTerminalLink', { title: node.data.title })}
        onSelect={disabled ? undefined : () => onSelect(node.data.id)} />
    );
  };

  const source = dragSocket ?? pending;
  const previewStart = source && socketPosition(source);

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
                const point = atPointer(event);
                onMove(moving.id, clampBoardPoint({ x: point.x - moving.dx, y: point.y - moving.dy }, itemSize(moving.id)));
              } else if (pending) setPreview(atPointer(event));
            }}
            onLostPointerCapture={() => { drag.current = null; pan.current = null; }}
            onPointerLeave={() => setPreview(null)}
            onDragOver={(event) => {
              if (disabled) return;
              if (event.dataTransfer.types.includes(SOCKET_TYPE) && draggedSocket.current) setPreview(atPointer(event));
              if (event.dataTransfer.types.includes(PALETTE_TYPE)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
              }
            }}
            onDrop={(event) => {
              const item = PALETTE.find(({ key }) => key === event.dataTransfer.getData(PALETTE_TYPE));
              if (!item || disabled || (item.kind === 'board' && positions.board)) return;
              event.preventDefault();
              const point = atPointer(event);
              onAdd(item, clampBoardPoint({ x: point.x - 24, y: point.y - 20 }, item.kind === 'board' ? boardSize : NODE));
            }}
          >
            {!positions.board && <div dir={surfaceDirection} className="guardian-canvas-empty" style={canvasPosition({ x: 30, y: 130 })}>
              {t('boardDesigner.dropBoard')}
            </div>}
            {nodes.flatMap((node) => {
              if (node.kind === 'door') return [];
              const id = node.data.id;
              const number = channelNumber(node);
              return [
                number > 0 && renderWire(`${id}:terminal`, { type: 'terminal', kind: node.kind, number },
                  { type: 'node', id, side: 'terminal' }, node.kind, node, selection === id),
                node.data.doorId && renderWire(`${id}:door`, { type: 'node', id, side: 'door' },
                  { type: 'node', id: node.data.doorId, side: 'terminal' }, 'door', node, selection === id || selection === node.data.doorId),
              ];
            })}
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
                        {label}<span aria-hidden="true" data-socket-key={key} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {nodes.map(({ kind, data }) => {
              const { id, title, isActive } = data;
              if (!positions[id]) return null;
              const { Icon, labelKey } = kind === 'gpio' ? gpioComponent(data.gpioType)
                : { Icon: NODE_ICONS[kind], labelKey: `boardDesigner.kinds.${kind}` };
              const label = title.trim() || t(labelKey);
              return (
                <div key={id} className="guardian-node" data-canvas-item={id}
                  data-kind={kind} data-selected={selection === id} data-active={isActive}
                  style={{ ...canvasPosition(itemPosition(id)), minWidth: NODE.width, minHeight: NODE.height }}
                  {...dropEvents((event) => {
                    const bounds = event.currentTarget.getBoundingClientRect();
                    const side = kind !== 'door' && event.clientX >= bounds.left + bounds.width / 2 ? 'door' : 'terminal';
                    return { type: 'node', id, side };
                  })}>
                  <button type="button" className="guardian-node-title" dir={surfaceDirection} title={label} disabled={disabled}
                    onPointerDown={(event) => startMove(event, id)} onClick={() => onSelect(id)}>
                    <Icon /><span>{label}</span>
                  </button>
                  <button type="button" className="guardian-node-socket guardian-node-socket-start"
                    data-socket-key="terminal"
                    aria-label={t(kind === 'door' ? 'boardDesigner.doorSocket' : 'boardDesigner.deviceSocket', { title: label })}
                    {...socketEvents({ type: 'node', id, side: 'terminal' })} />
                  {kind !== 'door' && <button type="button" className="guardian-node-socket guardian-node-socket-end"
                    data-socket-key="door"
                    aria-label={t('boardDesigner.assignSocket', { title: label })}
                    {...socketEvents({ type: 'node', id, side: 'door' })} />}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
