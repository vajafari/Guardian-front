import { useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChip, HiOutlineMinus, HiOutlinePlus } from 'react-icons/hi';
import { channelNumber, type BoardNode } from '../utils/guardianBoardLayout';
import {
  CANVAS_SIZE as SIZE, CANVAS_ORIGIN as ORIGIN, CANVAS_NODE as NODE, CANVAS_BOARD_WIDTH, PALETTE, PALETTE_TYPE,
  NODE_ICONS, boardCanvasSize, clampBoardPoint, initialCanvasCenter, terminalCenterY,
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

function canvasPosition(point: BoardPoint) {
  return { left: point.x + ORIGIN.x, top: point.y + ORIGIN.y };
}

function socketPosition(socket: BoardSocket, positions: BoardPositions, terminals: BoardTerminal[]): BoardPoint | undefined {
  if (socket.type === 'terminal') {
    const board = positions.board;
    if (!board) return;
    const index = terminals.findIndex(({ kind, number }) => kind === socket.kind && number === socket.number);
    if (index >= 0) return { x: board.x + CANVAS_BOARD_WIDTH, y: board.y + terminalCenterY(index) };
    return;
  }
  const node = positions[socket.id];
  if (node) return { x: node.x + (socket.side === 'door' ? NODE.width : 0), y: node.y + NODE.height / 2 };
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
  const surfaceDirection = i18n.dir();
  const formatChannel = (number: number) => new Intl.NumberFormat(i18n.language).format(number);
  const scale = ZOOM_LEVELS[zoomIndex];
  const zoomLabel = new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(scale);

  useLayoutEffect(() => {
    const scroll = viewport.current!;
    const { x, y } = viewCenter.current;
    scroll.scrollTo(x * scale - scroll.clientWidth / 2, y * scale - scroll.clientHeight / 2);
  }, [scale]);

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
    drag.current = { id, dx: point.x - positions[id].x, dy: point.y - positions[id].y, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const finishSocketDrag = () => {
    draggedSocket.current = null;
    setDragSocket(null);
    setPreview(null);
  };

  const socketEvents = (socket: BoardSocket) => ({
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
    onDragOver: (event: DragEvent) => {
      if (!draggedSocket.current) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'link';
    },
    onDrop: (event: DragEvent) => {
      if (!draggedSocket.current || !event.dataTransfer.types.includes(SOCKET_TYPE)) return;
      event.preventDefault();
      event.stopPropagation();
      onLink(draggedSocket.current, socket);
      finishSocketDrag();
    },
  });

  const renderWire = (key: string, a: BoardSocket, b: BoardSocket, kind: string, node: BoardNode, highlighted: boolean) => {
    const from = socketPosition(a, positions, terminals);
    const to = socketPosition(b, positions, terminals);
    return from && to && (
      <Wire key={key} from={from} to={to} kind={kind} highlighted={highlighted}
        label={t(kind === 'door' ? 'boardDesigner.editDoorLink' : 'boardDesigner.editTerminalLink', { title: node.data.title })}
        onSelect={disabled ? undefined : () => onSelect(node.data.id)} />
    );
  };

  const source = dragSocket ?? pending;
  const previewStart = source && socketPosition(source, positions, terminals);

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
                onMove(moving.id, clampBoardPoint({ x: point.x - moving.dx, y: point.y - moving.dy }, moving.id === 'board' ? boardSize : NODE));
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
              <div className="guardian-board" style={{ ...canvasPosition(positions.board), ...boardSize }}>
                <button type="button" className="guardian-board-heading" dir={surfaceDirection}
                  onPointerDown={(event) => startMove(event, 'board')} onClick={() => onSelect('board')} disabled={disabled}>
                  <HiOutlineChip />
                  <span><strong title={boardTitle}>{boardTitle}</strong><small>{boardModel}</small></span>
                </button>
                {terminals.map(({ kind, number }, index) => {
                  const label = `${t(`boardDesigner.kinds.${kind}`)} ${formatChannel(number)}`;
                  const occupied = nodes.some((node) => node.kind === kind && channelNumber(node) === number);
                  return (
                    <button key={`${kind}:${number}`} type="button" dir={surfaceDirection} className="guardian-terminal"
                      data-kind={kind} data-used={occupied} style={{ top: terminalCenterY(index) - 14 }}
                      aria-label={label} {...socketEvents({ type: 'terminal', kind, number })}>
                      {label}<span aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}
            {nodes.map(({ kind, data }) => {
              const { id, title, isActive } = data;
              const point = positions[id];
              if (!point) return null;
              const Icon = NODE_ICONS[kind];
              const label = title.trim() || t(`boardDesigner.kinds.${kind}`);
              return (
                <div key={id} className="guardian-node" data-kind={kind} data-selected={selection === id} data-active={isActive}
                  style={{ ...canvasPosition(point), ...NODE }}>
                  <button type="button" className="guardian-node-title" dir={surfaceDirection} title={label} disabled={disabled}
                    onPointerDown={(event) => startMove(event, id)} onClick={() => onSelect(id)}>
                    <Icon /><span>{label}</span>
                  </button>
                  <button type="button" className="guardian-node-socket guardian-node-socket-start"
                    aria-label={t(kind === 'door' ? 'boardDesigner.doorSocket' : 'boardDesigner.deviceSocket', { title: label })}
                    {...socketEvents({ type: 'node', id, side: 'terminal' })} />
                  {kind !== 'door' && <button type="button" className="guardian-node-socket guardian-node-socket-end"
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
