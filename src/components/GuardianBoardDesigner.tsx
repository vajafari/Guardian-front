import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineArrowLeft } from 'react-icons/hi';
import get from 'lodash/get';
import isEqual from 'lodash/isEqual';
import mapKeys from 'lodash/mapKeys';
import pickBy from 'lodash/pickBy';
import { Alert, Button, Card, Spinner } from './ui';
import { ConfirmDialog } from './ConfirmDialog';
import { EquipmentPickerDialog, type EquipmentChoices } from './EquipmentPicker';
import { GuardianBoardDoorInspector, GuardianBoardEquipmentInspector, GuardianBoardTerminalInspector } from './GuardianBoardInspector';
import { GuardianBoardCanvas, type CanvasEquipment, type WireEnd } from './GuardianBoardCanvas';
import { GuardianBoardPalette } from './GuardianBoardPalette';
import { DeviceFormDialog } from './DeviceFormDialog';
import {
  DEFAULT_BOARD_POINT, boardCanvasSize, channelName, clampBoardPoint, defaultDoorPoint, freePoint, freeReaderPoint, portTypeKey,
  type BoardPoint, type BoardPositions, type EdgePlace, type ItemSize, type PaletteItem, type WireEnds,
} from '../utils/guardianBoardCanvasModel';
import { useDoorChoices } from '../hooks/useDoorChoices';
import { useUndoableState } from '../hooks/useUndoableState';
import { boardKindOf, BuildingDoorError } from '../types/buildingDoor';
import { DeviceError, STANDALONE_CONNECTION, type DeviceFullInfo, type DevicePayload } from '../types/device';
import type { GuardianControllerBoardModel } from '../types/guardianControllerBoard';
import { IoPortError, RelayError, WiegandError, type GpioType } from '../types/guardianControllerPort';
import { EQUIPMENT_FIELDS, EQUIPMENT_KINDS, fitsDoorUsage, savedEquipment, type EquipmentKind } from '../utils/doorEquipment';
import type { BoardDoorCells } from '../utils/doorGrid';
import {
  BoardSaveError, NODE_LOCALES, boardTerminals, canvasId, channelNumber, connectPort, createDoorNode, createPortNode, doorSaveOrder, isBoardChanged,
  loadBoardNodes, registerBoardDevice, saveBoardNodes, validateBoardNodes, type BoardNode, type BoardTerminal, type DoorNode, type PortNode,
} from '../utils/guardianBoardLayout';
import {
  connectEquipment, equipmentId, equipmentOf, removeDoor, removeEquipment, setDoorEquipment, setEquipmentRecord, settlePage, wireSelection,
  type BoardEquipment, type BoardPage,
} from '../utils/guardianBoardPage';
import { firstUnusedPortNumber } from '../utils/guardianControllerBoardCapacity';
import './guardianBoardDesigner.css';

type DesignerDevice = Pick<DeviceFullInfo, 'id' | 'title' | 'connectionMode'>;

type Props = {
  board: DesignerDevice;
  model: GuardianControllerBoardModel;
  models: ReadonlyMap<string, GuardianControllerBoardModel>;
  initialBoardDraft?: DevicePayload;
  /** The registered devices: their numbers and serial numbers are taken. */
  devices: DeviceFullInfo[];
  onBack: () => void;
  backLabel: string;
};

/**
 * What undo and redo bring back: the page, and what was selected on it. The selection is `board`, or the id of a door, a terminal, a reader or a
 * camera, or the line of a reader or a camera (`wireSelection`).
 */
type Design = { page: BoardPage; selection: string | null };

/** The part of the page that only this browser keeps. The server knows nothing about places on the canvas. */
type BoardLayout = Pick<BoardPage, 'positions' | 'wires'>;

/** The settings of an item that the user types. Undo takes back the whole text that was typed in one of them, not one letter at a time. */
const TYPED_FIELDS = ['title', 'description', 'doorUnlockDuration', 'activationDuration'];

/**
 * The pressed keys, written as in a menu, for example «Ctrl+Z». While the keyboard is on Persian or Arabic, `key` is a letter of that
 * language. The Latin letter is then read from `code`, which names the place of the key.
 */
function shortcutOf({ key, code, ctrlKey, metaKey, altKey, shiftKey }: KeyboardEvent) {
  const name = code.startsWith('Key') && !/^[a-z]$/i.test(key) ? code.slice(3) : key;
  return [(ctrlKey || metaKey) && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', name.length === 1 ? name.toUpperCase() : name]
    .filter(Boolean).join('+');
}

function storageKey(boardId: string) {
  return `guardian:board-layout:${boardId}`;
}

/** The page as it is when it opens: the saved items of the board, each at the place that this browser remembers for it. */
function savedPage(boardId: string, nodes: BoardNode[], boardSize: ItemSize): BoardPage {
  let stored: Partial<BoardLayout> = {};
  try {
    stored = JSON.parse(localStorage.getItem(storageKey(boardId)) ?? '{}') ?? {};
  } catch {
    // Board settings can also be edited when browser storage is unavailable.
  }
  const positions: BoardPositions = {};
  const setPoint = (id: string, fallback?: BoardPoint) => {
    const point = stored.positions?.[id] ?? fallback;
    if (point) positions[id] = clampBoardPoint(point, id === 'board' ? boardSize : undefined);
  };
  if (nodes.length || stored.positions?.board) setPoint('board', DEFAULT_BOARD_POINT);
  for (const { kind, data } of nodes) if (kind === 'door') setPoint(data.id, defaultDoorPoint(data.doorNumber));
  for (const { id } of equipmentOf({ nodes, loose: [] })) setPoint(id);
  return settlePage({ nodes, loose: [], positions, wires: stored.wires ?? {} }, boardSize);
}

/** The places to keep in this browser. A reader or a camera without a door is not saved, so its place is not kept either. */
function layoutOf(page: BoardPage, boardSize: ItemSize): BoardLayout {
  const { positions, wires } = settlePage({ ...page, loose: [] }, boardSize);
  return { positions, wires };
}

export function GuardianBoardDesigner({ board, model, models, initialBoardDraft, devices, onBack, backLabel }: Props) {
  const { t, i18n } = useTranslation();
  const [boardDraft, setBoardDraft] = useState(initialBoardDraft);
  const [boardInfo, setBoardInfo] = useState<DesignerDevice>(board);
  const [boardModel, setBoardModel] = useState(model);
  const doorChoices = useDoorChoices(true);
  const [isBoardFormOpen, setIsBoardFormOpen] = useState(false);
  /**
   * The reader or camera whose picker is open. It gets the record that the user chooses and is then connected to the door in its `doorId`, with a
   * line that ends at the places in `ends`.
   */
  const [picking, setPicking] = useState<{ item: BoardEquipment; ends?: WireEnds } | null>(null);
  /** The server gives every new item an id of its own. The key is the id of the item on this page, the value is its id in the server. */
  const [savedIds, setSavedIds] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [submittedDevices, setSubmittedDevices] = useState<ReadonlySet<string>>(() => new Set());
  const { state: { page, selection }, change: changeDesign, adjust: adjustDesign, undo, redo, forget } = useUndoableState<Design>(() => {
    const initial: BoardPositions = {};
    if (initialBoardDraft) initial.board = DEFAULT_BOARD_POINT;
    return { page: { nodes: [], loose: [], positions: initial, wires: {} }, selection: initialBoardDraft ? 'board' : null };
  });
  const { nodes, loose, positions, wires } = page;
  const setSelection = (id: string | null) => adjustDesign((design) => ({ ...design, selection: id }));
  const [baseline, setBaseline] = useState<BoardNode[]>([]);
  const [savedLayout, setSavedLayout] = useState<BoardLayout>({ positions: {}, wires: {} });
  const [loading, setLoading] = useState(!initialBoardDraft);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'danger' | 'success' | 'warning'; text: string } | null>(null);
  const [confirmation, setConfirmation] = useState<'close' | 'delete' | null>(null);

  useEffect(() => {
    if (initialBoardDraft) return;
    let active = true;
    loadBoardNodes(board.id).then((result) => {
      if (!active) return;
      const boardSize = boardCanvasSize(boardTerminals(model).length);
      const loaded = savedPage(board.id, result, boardSize);
      adjustDesign((design) => ({ ...design, page: loaded }));
      setBaseline(result);
      setSavedLayout(layoutOf(loaded, boardSize));
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [board.id, attempt, initialBoardDraft, model, adjustDesign]);

  const terminals = useMemo(() => boardTerminals(boardModel), [boardModel]);
  const boardSize = boardCanvasSize(terminals.length);
  const equipment = useMemo(() => equipmentOf({ nodes, loose }), [nodes, loose]);
  const doorNodes = nodes.filter((node) => node.kind === 'door');
  const ports = new Map(nodes.flatMap((node) => (node.kind === 'door' ? [] : [[canvasId(node), node] as const])));
  const selectedDoor = doorNodes.find(({ data }) => data.id === selection);
  const selectedTerminal = terminals.find(({ id }) => id === selection);
  const selectedPort = selectedTerminal && ports.get(selectedTerminal.id);
  const selectedEquipment = equipment.find(({ id }) => selection === id || selection === wireSelection(id));
  const isLineSelected = selectedEquipment !== undefined && selection !== selectedEquipment.id;
  const savedNodes = new Map(baseline.map((node) => [node.data.id, node]));
  const layout = layoutOf(page, boardSize);
  const canSave = Boolean(boardDraft) || !isEqual(layout, savedLayout) || isBoardChanged(nodes, baseline);
  const dirty = canSave || loose.length > 0;
  const removals = baseline.filter((node) => !nodes.some((entry) => entry.data.id === node.data.id));
  const report = (key: string, options?: Record<string, string | number>) => setFeedback({ type: 'danger', text: t(`boardDesigner.${key}`, options) });
  const { usages, parkings } = doorChoices.of(null);

  /**
   * The titles of the readers, cameras and elevators, by `equipmentId`. A saved door may have a record that the user may not see and that
   * is therefore not in the lists; its title then comes from the door.
   */
  const records = useMemo(() => new Map<string, { title: string; isActive?: boolean }>([
    ...nodes.flatMap((node) => (node.kind === 'door'
      ? EQUIPMENT_KINDS.flatMap((kind) => savedEquipment(node.saved, kind).map(({ id, label }) => [equipmentId(kind, id), { title: label }] as const)) : [])),
    ...doorChoices.readers.map((reader) => [equipmentId('reader', reader.id), reader] as const),
    ...doorChoices.plateCameras.map((camera) => [equipmentId('camera', camera.id), camera] as const),
    ...doorChoices.elevators.map((elevator) => [equipmentId('elevator', elevator.id), elevator] as const),
  ]), [nodes, doorChoices.readers, doorChoices.plateCameras, doorChoices.elevators]);
  const recordTitle = (kind: EquipmentKind, id: string | null) => (id && records.get(equipmentId(kind, id))?.title) || '';
  const shownEquipment = useMemo(() => equipment.map(({ id, kind, recordId, doorId }): CanvasEquipment => {
    const record = records.get(id);
    return {
      id, kind, doorId, title: recordId ? record?.title ?? '—' : t(`equipmentPicker.${kind}.none`), isActive: recordId !== null && record?.isActive !== false,
    };
  }), [equipment, records, t]);
  const doorRows = doorNodes.map(({ data, saved }): BoardDoorCells => ({
    Id: data.id,
    DoorNumber: data.doorNumber,
    Title: data.title,
    IoType: data.ioType,
    DoorUsage: data.doorUsage,
    ElevatorId: data.elevatorId ?? '',
    ElevatorTitle: recordTitle('elevator', data.elevatorId),
    ParkingId: data.parkingId ?? '',
    ParkingTitle: parkings.find(({ value }) => value === data.parkingId)?.label ?? (data.parkingId ? saved?.parkingTitle : null) ?? '',
    ReaderDeviceId: data.readerDeviceId ?? '',
    ReaderDeviceTitle: recordTitle('reader', data.readerDeviceId),
    ReaderCameraId: data.readerCameraId ?? '',
    ReaderCameraTitle: recordTitle('camera', data.readerCameraId),
    IsActive: data.isActive,
  }));
  const doorDetails = new Map(doorRows.map(({ Id, DoorNumber, ElevatorTitle, ParkingTitle }) =>
    [Id, [channelName(t, i18n.language, 'door', DoorNumber), ElevatorTitle || ParkingTitle].filter(Boolean).join(' · ')]));
  const ownDoorIds = new Set(baseline.map(({ data }) => savedIds.get(data.id) ?? data.id));
  /**
   * What the pickers offer, and which door already has a reader or a camera. For the doors of this board the canvas says it, because its changes
   * may not be saved yet. The reader of a door on the canvas can be chosen: it then moves, as when the user draws a line from it to another
   * door. For the doors of other boards the lists of the server say it. Such a door keeps its reader, because this page does not save that door.
   */
  const pickers = doorChoices.pickers(({ id, title, doorId, doorTitle }, kind) => {
    const door = doorNodes.find(({ data }) => data[EQUIPMENT_FIELDS[kind]] === id);
    if (door) return { id: door.data.id, title: door.data.title };
    if (!doorId || ownDoorIds.has(doorId)) return null;
    return { id: doorId, title: doorTitle ?? '—', refusal: t(`equipmentPicker.${kind}.taken`, { title, door: doorTitle ?? '—' }) };
  });

  useEffect(() => {
    if (!dirty && !saving) return;
    const preventLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', preventLeaving);
    return () => window.removeEventListener('beforeunload', preventLeaving);
  }, [dirty, saving]);

  /** Changes the page so that the user can undo it. Changes that follow each other with the same `step` are undone together. */
  const change = (transform: (current: BoardPage) => BoardPage, step?: string) => {
    changeDesign((design) => ({ ...design, page: settlePage(transform(design.page), boardSize) }), step);
    setFeedback(null);
  };

  /** The title of a port that the user has not named: what the port does. */
  const defaultTitle = (port: PortNode) => t(port.kind === 'wiegand' ? 'boardDesigner.kinds.wiegand' : portTypeKey(port));

  /**
   * Puts a door or a port with its new settings on the page. A new port gets its default title. While it still has that title, a change of its type
   * also gives it the default title of the new type. `ends` are the places that the user has chosen for the ends of its line.
   */
  const update = (node: BoardNode, ends?: WireEnds) => {
    const id = canvasId(node);
    const before = nodes.find((entry) => canvasId(entry) === id);
    const typedField = TYPED_FIELDS.find((field) => !isEqual(get(before?.data, field), get(node.data, field)));
    const isUnnamed = node.kind !== 'door' && node.data.title === (before && before.kind !== 'door' ? defaultTitle(before) : '');
    const changed = isUnnamed ? { ...node, data: { ...node.data, title: defaultTitle(node) } } as BoardNode : node;
    change((current) => ({
      ...current,
      nodes: before ? current.nodes.map((entry) => (canvasId(entry) === id ? changed : entry)) : [...current.nodes, changed],
      wires: ends ? { ...current.wires, [id]: ends } : current.wires,
    }), before && typedField && `${id}:${typedField}`);
  };

  /**
   * The port at a terminal. A free terminal gets a new port with its first settings. When a saved port was there and the user has freed the terminal,
   * the new port has the id of the saved one, so the save changes that one and does not have to delete it.
   */
  const portAt = (terminal: BoardTerminal): PortNode => ports.get(terminal.id)
    ?? createPortNode(terminal, baseline.find((node) => canvasId(node) === terminal.id)?.data.id ?? crypto.randomUUID(), board.id);

  const freeTerminal = ({ id }: BoardTerminal) => change((current) => ({ ...current, nodes: current.nodes.filter((node) => canvasId(node) !== id) }));

  const connectTerminal = (terminal: BoardTerminal, { data: door }: DoorNode, ends: WireEnds = {}) => {
    setSelection(terminal.id);
    const port = connectPort(portAt(terminal), door.id, nodes);
    if (!port) return report(`doorFull.${terminal.kind}`, { door: door.title });
    update(port, ends);
  };

  const setGpioType = (terminal: BoardTerminal, gpioType: GpioType) => {
    const port = portAt(terminal);
    if (port.kind === 'gpio') update({ ...port, data: { ...port.data, gpioType } });
  };

  /** Gives an element its record. The first record of a new element is one step with adding it, so one undo takes back both. */
  const chooseRecord = (item: BoardEquipment, recordId: string, ends?: WireEnds) => {
    change((current) => setEquipmentRecord(current, item, recordId, ends), item.id);
    setSelection(equipmentId(item.kind, recordId));
  };

  const connectReader = (item: BoardEquipment, { data: door }: DoorNode, ends: WireEnds = {}) => {
    setSelection(item.id);
    if (!fitsDoorUsage(item.kind, door.doorUsage)) return report('cameraOnlyForParking', { door: door.title });
    if (!item.recordId) return setPicking({ item: { ...item, doorId: door.id }, ends });
    change((current) => connectEquipment(current, item, door.id, ends));
  };

  /**
   * Connects the two ends of a line that the user has drawn: a door at one end, and a terminal, a reader or a camera at the other. Drawing a line again
   * between the same two items only moves it to other places.
   */
  const link = (...line: [WireEnd, WireEnd]) => {
    setFeedback(null);
    for (const [from, to] of [line, [...line].reverse()]) {
      const door = doorNodes.find(({ data }) => data.id === to.id);
      const terminal = terminals.find(({ id }) => id === from.id);
      const item = equipment.find(({ id }) => id === from.id);
      const ends: WireEnds = pickBy({ item: from.place, door: to.place });
      if (door && terminal) return connectTerminal(terminal, door, ends);
      if (door && item) return connectReader(item, door, ends);
    }
    report('incompatible');
  };

  /** The doors on the canvas as rows of the door picker. `refusal` says why a door cannot be chosen. */
  const doorsFor = (refusal: (door: BoardDoorCells) => string | null): EquipmentChoices<'door'> => ({ rows: doorRows, refusal, status: 'ready' });
  const doorWith = (id: string | null | undefined) => doorNodes.find(({ data }) => data.id === id);

  const prepareBoard = (device: DevicePayload) => {
    const nextModel = models.get(device.deviceTypeId);
    if (!nextModel) return;
    setBoardDraft(device);
    setBoardInfo(device);
    setBoardModel(nextModel);
    const nextSize = boardCanvasSize(boardTerminals(nextModel).length);
    adjustDesign(({ page: current, ...design }) => ({
      ...design,
      page: current.positions.board
        ? { ...current, positions: { ...current.positions, board: clampBoardPoint(current.positions.board, nextSize) } } : current,
    }));
    setFeedback(null);
  };

  const add = (item: PaletteItem, point?: BoardPoint) => {
    setFeedback(null);
    if (item.kind === 'board') {
      change((current) => ({ ...current, positions: { ...current.positions, board: point ?? DEFAULT_BOARD_POINT } }));
      return setSelection('board');
    }
    if (!positions.board) return report('dropBoard');
    if (item.kind === 'door') {
      const doorNumber = firstUnusedPortNumber(doorNodes.map(channelNumber), boardModel.doorCount);
      if (!doorNumber) return report('noFreeDoorNumber', { total: boardModel.doorCount });
      const node = createDoorNode(item.doorUsage, board.id, t(item.labelKey), doorNumber);
      const place = point ?? freePoint(defaultDoorPoint(doorNumber), positions, boardSize);
      change((current) => ({ ...current, nodes: [...current.nodes, node], positions: { ...current.positions, [node.data.id]: place } }));
      return setSelection(node.data.id);
    }
    const { kind } = item;
    const added: BoardEquipment = { id: crypto.randomUUID(), kind, recordId: null, doorId: null };
    // An element that is added with a click has no chosen place. It is put beside the first door that still needs a reader or a camera of this kind.
    const door = doorNodes.find(({ data }) => fitsDoorUsage(kind, data.doorUsage) && !data[EQUIPMENT_FIELDS[kind]]);
    const place = point ?? freeReaderPoint(kind, (door && positions[door.data.id]) ?? defaultDoorPoint(1), positions, boardSize);
    change((current) => ({ ...current, loose: [...current.loose, added], positions: { ...current.positions, [added.id]: place } }), added.id);
    setSelection(added.id);
    setPicking({ item: added });
  };

  const move = (id: string, point: BoardPoint) => {
    setSelection(id);
    change((current) => ({ ...current, positions: { ...current.positions, [id]: point } }));
  };

  const placeEnd = (wireId: string, end: keyof WireEnds, place: EdgePlace) =>
    change((current) => ({ ...current, wires: { ...current.wires, [wireId]: { ...current.wires[wireId], [end]: place } } }));

  /** Removes what is selected. A terminal itself stays on the board and becomes free. For the line of a reader or a camera only the line goes away. */
  const removeSelected = () => {
    if (selectedPort) return freeTerminal(selectedTerminal);
    if (selectedEquipment && isLineSelected) {
      change((current) => connectEquipment(current, selectedEquipment, null));
      return setSelection(selectedEquipment.id);
    }
    if (selectedEquipment) change((current) => removeEquipment(current, selectedEquipment));
    if (selectedDoor) change((current) => removeDoor(current, selectedDoor.data.id));
    setSelection(null);
  };

  /**
   * The keys of the page: Delete removes the selected item, Ctrl+Z undoes the last change and Ctrl+Y does it again. They work wherever the
   * focus is on this page. They also work when the focus is nowhere, which happens when the item that had it has just been removed.
   */
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as Element;
    const isOnPage = target === document.body || target.closest('.guardian-designer-page');
    if (!isOnPage || saving || document.querySelector('[role=dialog]')) return;
    const shortcut = shortcutOf(event);
    if (shortcut === 'Delete') {
      const isTextBox = target.matches('input:not([type=checkbox])');
      if (!isTextBox && (selectedDoor || selectedPort || selectedEquipment)) removeSelected();
    } else if (shortcut === 'Ctrl+Z' || shortcut === 'Ctrl+Y') {
      // Without this the browser would also undo the last text that was typed on the page.
      event.preventDefault();
      if (shortcut === 'Ctrl+Z') undo();
      else redo();
      setFeedback(null);
    }
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const save = async () => {
    setConfirmation(null);
    const invalid = validateBoardNodes(nodes);
    if (invalid) {
      setSelection(canvasId(invalid.node));
      report(invalid.key);
      return;
    }
    if (!doorSaveOrder(nodes, baseline)) return report('readersSwapped');
    setSaving(true);
    setFeedback(null);
    let saved = baseline;
    let isBoardAdded = false;
    /** False when nothing is different on the server, also when it kept a removed door and got the ports of that door back. */
    const isAnythingSaved = () => isBoardAdded || isBoardChanged(saved, baseline);
    let activeDeviceTitle: string | undefined;
    const submitted = new Set(submittedDevices);
    const ids = new Map(savedIds);
    try {
      if (boardDraft) {
        activeDeviceTitle = boardDraft.title;
        const registered = await registerBoardDevice(boardDraft, submitted);
        ids.set(board.id, registered.id);
        setBoardInfo(registered);
        setBoardDraft(undefined);
        isBoardAdded = true;
      }
      activeDeviceTitle = undefined;
      await saveBoardNodes(nodes, baseline, ids, (node, removed) => {
        const others = saved.filter(({ data }) => data.id !== node.data.id);
        saved = removed ? others : [...others, node];
        setBaseline(saved);
      });
      setSavedLayout(layout);
      try {
        const savedId = (_: unknown, id: string) => ids.get(id) ?? id;
        const stored: BoardLayout = { positions: mapKeys(layout.positions, savedId), wires: mapKeys(layout.wires, savedId) };
        localStorage.setItem(storageKey(ids.get(board.id) ?? board.id), JSON.stringify(stored));
        setFeedback({ type: 'success', text: t('boardDesigner.saved') });
      } catch {
        setFeedback({ type: 'warning', text: t('boardDesigner.layoutStorageError') });
      }
    } catch (failure) {
      const reason = failure instanceof BoardSaveError ? failure.cause : failure;
      const node = failure instanceof BoardSaveError ? failure.node : null;
      const known = reason instanceof BuildingDoorError || reason instanceof IoPortError
        || reason instanceof RelayError || reason instanceof WiegandError;
      if (node) setSelection(canvasId(node));
      const detail = reason instanceof DeviceError ? t(`devices.errors.${reason.code}`)
        : node && known ? t(`${NODE_LOCALES[node.kind]}.errors.${reason.code}`) : t('boardDesigner.saveError');
      setFeedback({ type: 'danger', text: t(isAnythingSaved() ? 'boardDesigner.partialSave' : 'boardDesigner.failedItem',
        { title: activeDeviceTitle ?? node?.data.title ?? boardInfo.title, detail }) });
    } finally {
      setSubmittedDevices(submitted);
      setSavedIds(ids);
      setSaving(false);
      if (isAnythingSaved()) {
        // The save may have given a reader or a camera to another door, so the lists are read again.
        doorChoices.retry();
        // Undo does not go back to before the save. A door that was deleted on the server, for example, could only come back as a new door,
        // which would not be in its old access levels.
        forget();
      }
    }
  };

  const requestBack = () => {
    if (saving) return;
    if (dirty) setConfirmation('close');
    else onBack();
  };

  const renderSettings = () => {
    if (selectedDoor) {
      const takenNumbers = new Set(doorNodes.filter((node) => node !== selectedDoor).map(channelNumber));
      return (
        <GuardianBoardDoorInspector node={selectedDoor} isSaved={savedNodes.has(selectedDoor.data.id)} doorChoices={doorChoices}
          freeNumbers={Array.from({ length: boardModel.doorCount }, (_, index) => index + 1).filter((number) => !takenNumbers.has(number))}
          pickers={pickers} isBoardStandalone={boardInfo.connectionMode === STANDALONE_CONNECTION}
          onUpdate={update} onRemove={removeSelected}
          onEquipment={(kind, recordId) => (kind === 'elevator'
            ? update({ ...selectedDoor, data: { ...selectedDoor.data, elevatorId: recordId } })
            : change((current) => setDoorEquipment(current, selectedDoor.data.id, kind, recordId)))} />
      );
    }
    if (selectedTerminal) {
      return (
        <GuardianBoardTerminalInspector terminal={selectedTerminal} port={selectedPort}
          doors={doorsFor(({ Id, Title }) => (
            connectPort(portAt(selectedTerminal), Id, nodes) ? null : t(`boardDesigner.doorFull.${selectedTerminal.kind}`, { door: Title })))}
          doorUnlockDuration={doorWith(selectedPort?.data.doorId)?.data.doorUnlockDuration} onUpdate={update}
          onDoor={(id) => connectTerminal(selectedTerminal, doorWith(id)!)} onGpioType={(type) => setGpioType(selectedTerminal, type)}
          onFree={() => freeTerminal(selectedTerminal)} />
      );
    }
    if (selectedEquipment) {
      const { kind, recordId } = selectedEquipment;
      return (
        <GuardianBoardEquipmentInspector equipment={selectedEquipment} isLineSelected={isLineSelected} pickers={pickers}
          saved={recordId ? [{ id: recordId, label: recordTitle(kind, recordId) }] : []}
          doors={doorsFor(({ DoorUsage, Title }) => (fitsDoorUsage(kind, DoorUsage) ? null : t('boardDesigner.cameraOnlyForParking', { door: Title })))}
          onRecord={(id) => chooseRecord(selectedEquipment, id)} onRemove={removeSelected}
          onDoor={(id) => (id ? connectReader(selectedEquipment, doorWith(id)!) : change((current) => connectEquipment(current, selectedEquipment, null)))} />
      );
    }
    return (
      <>
        <h5>{t('boardDesigner.settings')}</h5>
        <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
          {selection === 'board' ? boardModel.title : t('boardDesigner.selectItem')}
        </p>
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{t('boardDesigner.shortcuts')}</p>
        {selection === 'board' && boardDraft && (
          <Button type="button" className="mt-3" size="sm" disabled={saving || submittedDevices.has(boardDraft.id)}
            onClick={() => setIsBoardFormOpen(true)}>
            {t('boardDesigner.editBoard')}
          </Button>
        )}
      </>
    );
  };

  return (
    <Card className="guardian-designer-page">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{t('boardDesigner.title')}</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{boardInfo.title}</p>
        </div>
        {/* These notes say what the save leaves out or deletes. They stand beside its button, because over the canvas they would cover the items. */}
        <div className="guardian-designer-notes" aria-live="polite">
          {loose.length > 0 && <p>{t('boardDesigner.looseEquipment', { count: loose.length })}</p>}
          {removals.length > 0 && <p className="text-red-600 dark:text-red-400">{t('boardDesigner.removalCount', { count: removals.length })}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} disabled={saving} onClick={requestBack}>
            {backLabel}
          </Button>
          {!loading && !loadError && (
            <Button size="sm" variant="solid" disabled={!canSave} loading={saving}
              onClick={() => removals.length ? setConfirmation('delete') : void save()}>{t('buildingDoors.save')}</Button>
          )}
        </div>
      </header>
      {loading ? <div className="flex justify-center p-16"><Spinner size={28} /></div> : loadError ? (
        <Alert type="danger">
          <div className="flex items-center justify-between gap-3">
            <span>{t('boardDesigner.loadError')}</span>
            <Button size="sm" onClick={() => { setLoadError(false); setLoading(true); setAttempt((value) => value + 1); }}>
              {t('devices.retry')}
            </Button>
          </div>
        </Alert>
      ) : (
        <>
          <div className="guardian-designer">
            <GuardianBoardPalette usages={usages} boardKind={boardKindOf(doorNodes.map(({ data }) => data))} isBoardPlaced={Boolean(positions.board)}
              disabled={saving} onAdd={add} />
            <section className="guardian-designer-workspace">
              <GuardianBoardCanvas boardTitle={boardInfo.title} boardModel={boardModel.title} terminals={terminals} nodes={nodes}
                equipment={shownEquipment} doorDetails={doorDetails} positions={positions} wires={wires} selection={selection} disabled={saving}
                onSelect={setSelection} onLink={link} onPlaceEnd={placeEnd} onMove={move} onAdd={add} />
            </section>
            <section className="guardian-designer-inspector" aria-label={t('boardDesigner.settings')}>
              <fieldset disabled={saving}>{renderSettings()}</fieldset>
            </section>
          </div>
          <div className="guardian-designer-status" aria-live="polite">
            {feedback && <Alert type={feedback.type}>{feedback.text}</Alert>}
          </div>
        </>
      )}
      <ConfirmDialog isOpen={Boolean(confirmation)}
        message={t(confirmation === 'delete' ? 'boardDesigner.confirmRemoval' : 'boardDesigner.discard')}
        confirmText={t(confirmation === 'delete' ? 'buildingDoors.save' : 'boardDesigner.discardButton')}
        isConfirming={saving}
        onClose={() => setConfirmation(null)}
        onConfirm={() => {
          if (confirmation === 'delete') void save();
          else onBack();
        }} />
      {picking && (
        <EquipmentPickerDialog kind={picking.item.kind} title={t(`boardDesigner.kinds.${picking.item.kind}`)} choices={pickers[picking.item.kind]}
          selected={[]} onClose={() => setPicking(null)}
          onConfirm={([{ id }]) => {
            chooseRecord(picking.item, id, picking.ends);
            setPicking(null);
          }} />
      )}
      {isBoardFormOpen && (
        <DeviceFormDialog isOpen kind="board" device={null} draft={boardDraft} allowedDeviceTypeIds={[...models.keys()]} reservedDevices={devices}
          onPrepare={prepareBoard} onClose={() => setIsBoardFormOpen(false)} />
      )}
    </Card>
  );
}
