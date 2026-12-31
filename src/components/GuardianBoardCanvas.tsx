import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChip, HiOutlineMinus, HiOutlinePlus } from 'react-icons/hi';
import isEqual from 'lodash/isEqual';
import { ioDirectionOf } from '../types/guardianControllerPort';
import { EQUIPMENT_ICONS } from '../utils/doorEquipment';
import {
  CANVAS_BOARD_WIDTH, CANVAS_NODE as NODE, CANVAS_ORIGIN as ORIGIN, CANVAS_SIZE as SIZE, PALETTE, PALETTE_TYPE, SIDES, WIRE_STEP,
  boardCanvasSize, channelName, clampBoardPoint, doorIcon, edgePoint, initialCanvasCenter, nearestEdge, placeWires, portTypeKey, terminalIcon,
  type BoardPoint, type BoardPositions, type EdgePlace, type ItemBox, type ItemSize, type PaletteItem, type WireEnds,
} from '../utils/guardianBoardCanvasModel';
import { canvasId, type BoardNode, type BoardTerminal } from '../utils/guardianBoardLayout';
import { wireSelection, type BoardEquipment, type BoardPage } from '../utils/guardianBoardPage';
import { Button } from './ui';

/** A reader or a camera as it is drawn. */
export type CanvasEquipment = Pick<BoardEquipment, 'id' | 'kind' | 'doorId'> & { title: string; isActive: boolean };
/** One end of a line that the user draws: the id of an item or a terminal, and the place on its edge if the user has chosen one. */
export type WireEnd = { id: string; place?: EdgePlace };

type Props = {
  boardTitle: string;
  boardModel: string;
  terminals: BoardTerminal[];
  nodes: BoardNode[];
  equipment: readonly CanvasEquipment[];
  /** The second line of each door: its number, and its parking or its elevator. */
  doorDetails: ReadonlyMap<string, string>;
  positions: BoardPositions;
  wires: BoardPage['wires'];
  selection: string | null;
  disabled: boolean;
  onSelect: (id: string) => void;
  /** The user has drawn a line between two items, or has put the end of a line on another door. */
  onLink: (start: WireEnd, end: WireEnd) => void;
  /** The user has put the end of a line, or the arrow of an IO port, at another place on the edge of its own item. */
  onPlaceEnd: (wireId: string, end: keyof WireEnds, place: EdgePlace) => void;
  onMove: (id: string, point: BoardPoint) => void;
  onAdd: (item: PaletteItem, point: BoardPoint) => void;
};

/**
 * What the user can do with the pressed pointer: move the canvas (`pan`), move an item, draw a new line from an item or a terminal, or take an end of a
 * line, or the arrow of an IO port, to another place (`end`).
 */
type PointerAction =
  | { type: 'pan'; left: number; top: number }
  | { type: 'move'; id: string; grip: BoardPoint }
  | { type: 'draw'; from: WireEnd }
  | { type: 'end'; wireId: string; end: keyof WireEnds };
/** An action with the point where the pointer was pressed. It begins when the pointer has moved a little, so that a click is not taken for it. */
type Gesture = PointerAction & { pointerId: number; x: number; y: number; hasBegun?: boolean };

/** The line under the pointer while the user draws it or takes its end somewhere else, and what happens when the user lets go there. */
type Drawing = {
  /** The line whose end is moved. A new line has no id yet. */
  wireId?: string;
  start?: BoardPoint;
  end?: BoardPoint;
  /** The item that takes the line. */
  targetId?: string;
  link?: [WireEnd, WireEnd];
  place?: EdgePlace;
};

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
const DEFAULT_ZOOM = ZOOM_LEVELS.indexOf(1);
const SMALLEST_FIRST_ZOOM = ZOOM_LEVELS.indexOf(0.5);
/** The width that the board needs with the doors on both sides of it. */
const DESIGN_WIDTH = 810;
/** The pointer may shake a little during a click. Something is only dragged when the pointer has moved at least this many pixels. */
const DRAG_THRESHOLD = 4;
/** A line that is dropped at most this many pixels from the edge of an item ends exactly there. Elsewhere on the item the page chooses the place. */
const EDGE_REACH = 10;
const ARROW_LENGTH = 44;

function canvasPosition(point: BoardPoint) {
  return { left: point.x + ORIGIN.x, top: point.y + ORIGIN.y };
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
  boardTitle, boardModel, terminals, nodes, equipment, doorDetails, positions, wires, selection, disabled,
  onSelect, onLink, onPlaceEnd, onMove, onAdd,
}: Props) {
  const { t, i18n } = useTranslation();
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const boardSize = boardCanvasSize(terminals.length);
  const viewCenter = useRef(initialCanvasCenter(boardSize, positions.board));
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM);
  /** The measured items: the size of each one, and for a terminal also its place on the board. */
  const [measured, setMeasured] = useState<Record<string, ItemBox>>({});
  /**
   * The item that the user is dragging, and where it is at the moment. The page gets the new place only when the item is put down, so one
   * undo takes back the whole drag.
   */
  const [dragged, setDragged] = useState<{ id: string; point: BoardPoint } | null>(null);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const surfaceDirection = i18n.dir();
  const scale = ZOOM_LEVELS[zoomIndex];
  const zoomLabel = new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(scale);
  const boardPlaced = Boolean(positions.board);
  const terminalIds = new Set(terminals.map(({ id }) => id));
  const ports = new Map(nodes.filter((node) => node.kind !== 'door').map((port) => [canvasId(port), port]));
  const doors = nodes.filter((node) => node.kind === 'door');
  const isDoor = (id: string) => doors.some(({ data }) => data.id === id);

  const itemSize = (id: string): ItemSize => measured[id] ?? (id === 'board' ? boardSize : NODE);
  const itemPoint = (id: string) => clampBoardPoint(dragged?.id === id ? dragged.point : positions[id], itemSize(id));
  /** Where an item is and how big it is. A terminal goes from the left to the right edge of the board. */
  const boxOf = (id: string): ItemBox | undefined => {
    const itemId = terminalIds.has(id) ? 'board' : id;
    const box = measured[id];
    if (!box || !positions[itemId]) return undefined;
    const { x, y } = itemPoint(itemId);
    return { ...box, x: x + box.x, y: y + box.y };
  };

  // On a narrow screen the canvas starts smaller, so the doors on both sides of the board are in view.
  useLayoutEffect(() => {
    const { clientWidth } = viewport.current!;
    const fitting = ZOOM_LEVELS.findLastIndex((level) => level <= 1 && level * DESIGN_WIDTH <= clientWidth);
    setZoomIndex(Math.max(fitting, SMALLEST_FIRST_ZOOM));
  }, []);

  useLayoutEffect(() => {
    const scroll = viewport.current!;
    const { x, y } = viewCenter.current;
    scroll.scrollTo(x * scale - scroll.clientWidth / 2, y * scale - scroll.clientHeight / 2);
  }, [scale]);

  useLayoutEffect(() => {
    const items = stage.current!.querySelectorAll<HTMLElement>('[data-canvas-item]');
    const measure = () => {
      const next: Record<string, ItemBox> = {};
      for (const item of items) {
        const { offsetWidth: width, offsetHeight: height, clientTop } = item;
        next[item.dataset.canvasItem!] = { x: 0, y: 0, width, height };
        for (const terminal of item.querySelectorAll<HTMLElement>('.guardian-terminal')) {
          next[terminal.dataset.end!] = { x: 0, y: terminal.offsetTop + clientTop, width, height: terminal.offsetHeight };
        }
      }
      setMeasured((current) => isEqual(current, next) ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const item of items) observer.observe(item);
    return () => observer.disconnect();
  }, [boardPlaced, boardTitle, boardModel, nodes, equipment, terminals]);

  const changeZoom = (index: number) => {
    const scroll = viewport.current!;
    viewCenter.current = {
      x: (scroll.scrollLeft + Math.min(scroll.clientWidth, SIZE.width * scale) / 2) / scale,
      y: (scroll.scrollTop + Math.min(scroll.clientHeight, SIZE.height * scale) / 2) / scale,
    };
    setZoomIndex(index);
  };

  const atPointer = (event: { clientX: number; clientY: number }): BoardPoint => {
    const rect = stage.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / scale - ORIGIN.x, y: (event.clientY - rect.top) / scale - ORIGIN.y };
  };

  const shownWires = placeWires([
    ...[...ports].flatMap(([id, { kind, data }]) => (data.doorId ? [{ id, kind, doorId: data.doorId, title: data.title, selection: id }] : [])),
    ...equipment.flatMap(({ id, kind, doorId, title }) => (doorId ? [{ id, kind, doorId, title, selection: wireSelection(id) }] : [])),
  ].flatMap((wire) => {
    const [item, door] = [boxOf(wire.id), boxOf(wire.doorId)];
    return item && door ? [{ ...wire, item, door, isTerminal: terminalIds.has(wire.id), chosen: wires[wire.id] }] : [];
  }));

  /** The item or the terminal under the pointer. It has a place when the pointer is at the edge of the item. */
  const itemAt = (event: PointerEvent): WireEnd | null => {
    for (const element of document.elementsFromPoint(event.clientX, event.clientY)) {
      const id = element.closest<HTMLElement>('.guardian-canvas [data-end]')?.dataset.end;
      const box = id && boxOf(id);
      if (!box) continue;
      const { place, distance } = nearestEdge(box, atPointer(event), terminalIds.has(id));
      return { id, place: distance * scale <= EDGE_REACH ? place : undefined };
    }
    return null;
  };

  /** The line between two items, or between an item and the pointer. An end without a place goes where the page would put it. */
  const lineBetween = (from: WireEnd, to: WireEnd | null, pointer: BoardPoint) => {
    const boxes = [boxOf(from.id), to ? boxOf(to.id) : { ...pointer, width: 0, height: 0 }] as const;
    if (!boxes[0] || !boxes[1]) return {};
    const [item, door] = isDoor(from.id) ? [1, 0] : [0, 1];
    const [{ ends }] = placeWires([{
      id: 'item', doorId: 'door', item: boxes[item]!, door: boxes[door]!, isTerminal: terminalIds.has([from, to][item]?.id ?? ''),
      chosen: { item: [from, to][item]?.place, door: [from, to][door]?.place },
    }]);
    const points = [edgePoint(boxes[item]!, ends.item), edgePoint(boxes[door]!, ends.door)];
    return { start: points[item], end: points[door] };
  };

  /** Follows the pointer with a new line, or with an end of a line that is already there. */
  const drawTo = (event: PointerEvent, action: Extract<PointerAction, { type: 'draw' | 'end' }>): Drawing | null => {
    const pointer = atPointer(event);
    const target = itemAt(event);
    if (action.type === 'draw') {
      const { from } = action;
      if (!target || target.id === from.id) return lineBetween(from, null, pointer);
      // A line always has a door at one of its ends. On another item it does not hold, but the page says why when the user lets go.
      const takesLine = isDoor(from.id) !== isDoor(target.id);
      return { ...lineBetween(from, takesLine ? target : null, pointer), targetId: takesLine ? target.id : undefined, link: [from, target] };
    }
    const { wireId, end } = action;
    const wire = shownWires.find(({ id }) => id === wireId);
    if (wire && end === 'door' && target && target.id !== wire.doorId && isDoor(target.id)) {
      const item = { id: wireId, place: wire.ends.item };
      return { wireId, ...lineBetween(item, target, pointer), targetId: target.id, link: [{ id: wireId, place: wire.chosen?.item }, target] };
    }
    const box = boxOf(wire && end === 'door' ? wire.doorId : wireId);
    if (!box) return null;
    const { place } = nearestEdge(box, pointer, end === 'item' && terminalIds.has(wireId));
    const ends = wire && { ...wire.ends, [end]: place };
    return { wireId, place, ...(ends && { start: edgePoint(wire.item, ends.item), end: edgePoint(wire.door, ends.door) }) };
  };

  const dragTo = (event: PointerEvent, { id, grip }: Extract<PointerAction, { type: 'move' }>) => {
    const { x, y } = atPointer(event);
    return clampBoardPoint({ x: x - grip.x, y: y - grip.y }, itemSize(id));
  };

  const press = (event: PointerEvent<HTMLElement>, action: PointerAction) => {
    event.stopPropagation();
    if (disabled || event.button !== 0) return;
    gesture.current = { ...action, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pressItem = (event: PointerEvent<HTMLElement>, id: string) => {
    const [pointer, point] = [atPointer(event), itemPoint(id)];
    press(event, { type: 'move', id, grip: { x: pointer.x - point.x, y: pointer.y - point.y } });
  };

  const stopGesture = () => {
    gesture.current = null;
    setDragged(null);
    setDrawing(null);
  };

  const onPointerMove = (event: PointerEvent) => {
    const action = gesture.current;
    if (action?.pointerId !== event.pointerId) return;
    // When the user presses Delete during a drag, the item is gone and the canvas is not told that the drag is over. It then ends here, with
    // the first movement of the pointer without a pressed button.
    if (!event.buttons) return stopGesture();
    if (!action.hasBegun && Math.hypot(event.clientX - action.x, event.clientY - action.y) < DRAG_THRESHOLD) return;
    action.hasBegun = true;
    if (action.type === 'pan') viewport.current!.scrollTo(action.left + action.x - event.clientX, action.top + action.y - event.clientY);
    else if (action.type === 'move') setDragged({ id: action.id, point: dragTo(event, action) });
    else setDrawing(drawTo(event, action));
  };

  const onPointerUp = (event: PointerEvent) => {
    const action = gesture.current;
    if (action?.pointerId !== event.pointerId) return;
    stopGesture();
    if (!action.hasBegun || action.type === 'pan') return;
    if (action.type === 'move') {
      if (positions[action.id]) onMove(action.id, dragTo(event, action));
      return;
    }
    const result = drawTo(event, action);
    if (result?.link) onLink(...result.link);
    else if (action.type === 'end' && result?.place) onPlaceEnd(action.wireId, action.end, result.place);
  };

  /** The places where a line can start. They are only visible while the pointer is on their item. */
  const points = (id: string, sides: readonly EdgePlace['side'][]) => !disabled && sides.map((side) => (
    <span key={side} aria-hidden="true" className="guardian-point" data-side={side}
      onPointerDown={(event) => press(event, { type: 'draw', from: { id, place: { side, offset: 0.5 } } })} />
  ));
  const isTarget = (id: string) => drawing?.targetId === id || undefined;
  const items = [
    ...doors.map(({ data }) => ({
      id: data.id, kind: 'door', Icon: doorIcon(data.doorUsage), title: data.title.trim() || t(`boardDesigner.doorKinds.${data.doorUsage}`),
      detail: doorDetails.get(data.id), isActive: data.isActive,
      // A door grows with the number of its ports, so there is room for all their lines on one side of it.
      height: WIRE_STEP * (shownWires.filter(({ doorId, isTerminal }) => isTerminal && doorId === data.id).length + 1),
    })),
    ...equipment.map((item) => ({ ...item, Icon: EQUIPMENT_ICONS[item.kind], detail: undefined, height: 0 })),
  ];

  return (
    <>
      <div className="guardian-canvas-toolbar">
        <span>{t('boardDesigner.connectHint')}</span>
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
            onPointerDown={(event) => {
              if (event.target !== event.currentTarget || event.pointerType !== 'mouse') return;
              const { scrollLeft: left, scrollTop: top } = viewport.current!;
              press(event, { type: 'pan', left, top });
            }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onLostPointerCapture={stopGesture}
            onDragOver={(event) => {
              if (disabled || !event.dataTransfer.types.includes(PALETTE_TYPE)) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={(event) => {
              const item = PALETTE.find(({ labelKey }) => labelKey === event.dataTransfer.getData(PALETTE_TYPE));
              if (!item || disabled || (item.kind === 'board' && boardPlaced)) return;
              event.preventDefault();
              const point = atPointer(event);
              onAdd(item, clampBoardPoint({ x: point.x - 24, y: point.y - 20 }, item.kind === 'board' ? boardSize : NODE));
            }}
          >
            {!boardPlaced && <div dir={surfaceDirection} className="guardian-canvas-empty" style={canvasPosition({ x: 285, y: 130 })}>
              {t('boardDesigner.dropBoard')}
            </div>}
            {shownWires.map(({ id, kind, doorId, title, item, door, ends, selection: ownSelection }) => (
              <Wire key={id} kind={kind} label={t('boardDesigner.editDoorLink', { title })}
                from={(drawing?.wireId === id && drawing.start) || edgePoint(item, ends.item)}
                to={(drawing?.wireId === id && drawing.end) || edgePoint(door, ends.door)}
                highlighted={drawing?.wireId === id || (selection !== null && [id, doorId, ownSelection].includes(selection))}
                onSelect={disabled ? undefined : () => onSelect(ownSelection)} />
            ))}
            {boardPlaced && (
              <div className="guardian-board" data-canvas-item="board" data-selected={selection === 'board'}
                style={{ ...canvasPosition(itemPoint('board')), width: CANVAS_BOARD_WIDTH, minHeight: boardSize.height }}>
                <button type="button" className="guardian-board-heading" dir={surfaceDirection}
                  onPointerDown={(event) => pressItem(event, 'board')} onClick={() => onSelect('board')} disabled={disabled}>
                  <HiOutlineChip />
                  <span><strong title={boardTitle}>{boardTitle}</strong><small>{boardModel}</small></span>
                </button>
                {terminals.map(({ id, kind, number }) => {
                  const port = ports.get(id);
                  const Icon = terminalIcon(kind, port);
                  return (
                    <button key={id} type="button" dir={surfaceDirection} className="guardian-terminal" title={port?.data.title} disabled={disabled}
                      data-end={id} data-kind={kind} data-used={Boolean(port)} data-active={port?.data.isActive} data-selected={selection === id} data-target={isTarget(id)}
                      onPointerDown={(event) => press(event, { type: 'draw', from: { id } })} onClick={() => onSelect(id)}>
                      <Icon /><span>{channelName(t, i18n.language, kind, number)}</span>{port && <small>{t(portTypeKey(port))}</small>}
                      {points(id, ['left', 'right'])}
                    </button>
                  );
                })}
              </div>
            )}
            {items.filter(({ id }) => positions[id]).map(({ id, kind, Icon, title, detail, isActive, height }) => (
              <div key={id} className="guardian-node" data-canvas-item={id} data-end={id} data-kind={kind} data-selected={selection === id} data-active={isActive}
                data-target={isTarget(id)} style={{ ...canvasPosition(itemPoint(id)), width: NODE.width, minHeight: Math.max(NODE.height, height) }}>
                <button type="button" className="guardian-node-title" dir={surfaceDirection} title={title} disabled={disabled}
                  onPointerDown={(event) => pressItem(event, id)} onClick={() => onSelect(id)}>
                  <Icon /><span><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
                </button>
                {points(id, SIDES)}
              </div>
            ))}
            {[...ports].map(([id, port]) => {
              const box = boxOf(id);
              if (port.kind !== 'gpio' || port.data.doorId || !box) return null;
              const { side } = (drawing?.wireId === id && drawing.place) || wires[id]?.item || { side: 'right' };
              const { left, top } = canvasPosition(edgePoint(box, { side, offset: 0.5 }));
              const isInput = ioDirectionOf(port.data.gpioType) === 1;
              return (
                <button key={id} type="button" className="guardian-arrow" data-kind="gpio" disabled={disabled} data-selected={selection === id}
                  aria-label={`${port.data.title} (${t(`ioPorts.ioDirections.${isInput ? 1 : 2}`)})`}
                  data-points={(side === 'right') === isInput ? 'left' : 'right'}
                  style={{ left: side === 'right' ? left : left - ARROW_LENGTH, top, width: ARROW_LENGTH }}
                  onPointerDown={(event) => press(event, { type: 'end', wireId: id, end: 'item' })} onClick={() => onSelect(id)}>
                  <svg viewBox="0 0 44 16" aria-hidden="true"><path d="M5 8h34M31 2.5 39 8l-8 5.5" /></svg>
                </button>
              );
            })}
            {shownWires.flatMap(({ id, kind, item, door, ends, selection: ownSelection }) => (['item', 'door'] as const).map((end) => {
              const moved = drawing?.wireId === id && (end === 'item' ? drawing.start : drawing.end);
              return (
                <span key={`${id}:${end}`} aria-hidden="true" className="guardian-wire-end" data-kind={kind} data-wire={id} data-wire-end={end}
                  style={canvasPosition(moved || edgePoint(end === 'item' ? item : door, ends[end]))}
                  onPointerDown={(event) => press(event, { type: 'end', wireId: id, end })} onClick={() => !disabled && onSelect(ownSelection)} />
              );
            }))}
            {drawing && !drawing.wireId && drawing.start && drawing.end && <Wire from={drawing.start} to={drawing.end} kind="preview" highlighted />}
          </div>
        </div>
      </div>
    </>
  );
}
