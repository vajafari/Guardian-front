import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineArrowLeft } from 'react-icons/hi';
import get from 'lodash/get';
import isEqual from 'lodash/isEqual';
import mapKeys from 'lodash/mapKeys';
import pickBy from 'lodash/pickBy';
import { Alert, Button, Card, Spinner } from './ui';
import { ConfirmDialog } from './ConfirmDialog';
import { EquipmentPickerDialog } from './EquipmentPicker';
import { GuardianBoardEquipmentInspector, GuardianBoardInspector } from './GuardianBoardInspector';
import { GuardianBoardCanvas, type CanvasEquipment } from './GuardianBoardCanvas';
import { GuardianBoardPalette } from './GuardianBoardPalette';
import { DeviceFormDialog } from './DeviceFormDialog';
import {
  boardCanvasSize, boardComponent, boardTerminals, clampBoardPoint, defaultBoardPoint, freeEquipmentPoint, freePortPoint,
  type BoardPoint, type BoardPositions, type BoardSocket, type ItemSize, type PaletteItem, type WireSides,
} from '../utils/guardianBoardCanvasModel';
import { useDoorChoices } from '../hooks/useDoorChoices';
import { useUndoableState } from '../hooks/useUndoableState';
import { BuildingDoorError } from '../types/buildingDoor';
import { DeviceError, STANDALONE_CONNECTION, type DeviceFullInfo, type DevicePayload } from '../types/device';
import type { GuardianControllerBoardModel } from '../types/guardianControllerBoard';
import { IoPortError, RelayError, WiegandError } from '../types/guardianControllerPort';
import {
  EQUIPMENT_FIELDS, EQUIPMENT_KINDS, doorUsageRefusal, fitsDoorUsage, isEquipment, savedEquipment, type EquipmentKind,
} from '../utils/doorEquipment';
import type { BoardDoorCells } from '../utils/doorGrid';
import {
  attachWire, connectEquipment, equipmentId, equipmentOf, removeEquipment, setDoorEquipment, setEquipmentDoors, setEquipmentRecord, settlePage,
  type BoardEquipment, type BoardPage,
} from '../utils/guardianBoardEquipment';
import {
  BOARD_NODE_CAPACITY_KEYS, BoardSaveError, NODE_LOCALES, channelNumber, connectDoor, connectTerminal, createBoardNode, doorSaveOrder,
  loadBoardNodes, registerBoardDevice, saveBoardNodes, validateBoardNodes, type BoardNode, type DoorNode,
} from '../utils/guardianBoardLayout';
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

/** What undo and redo bring back: the page, and the item that was selected on it. */
type Design = { page: BoardPage; selection: string | null };

/** The settings of an item that the user types. Undo takes back the whole text that was typed in one of them, not one letter at a time. */
const TYPED_FIELDS = ['title', 'description', 'openDoorDelay'];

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
  let stored: BoardPositions = {};
  try {
    stored = JSON.parse(localStorage.getItem(storageKey(boardId)) ?? '{}') ?? {};
  } catch {
    // Board settings can also be edited when browser storage is unavailable.
  }
  const positions: BoardPositions = {};
  const setPoint = (id: string, fallback?: BoardPoint) => {
    const place = Number.isFinite(stored[id]?.x) && Number.isFinite(stored[id]?.y) ? stored[id] : fallback;
    if (place) positions[id] = { ...place, ...clampBoardPoint(place, id === 'board' ? boardSize : undefined) };
  };
  if (nodes.length || stored.board) setPoint('board', defaultBoardPoint('board'));
  let portIndex = 0;
  for (const node of nodes) {
    const index = node.kind === 'door' ? channelNumber(node) - 1 : portIndex++;
    setPoint(node.data.id, defaultBoardPoint(node.kind, index));
  }
  for (const { id } of equipmentOf({ nodes, loose: [] })) setPoint(id);
  return settlePage({ nodes, loose: [], positions }, boardSize);
}

export function GuardianBoardDesigner({ board, model, models, initialBoardDraft, devices, onBack, backLabel }: Props) {
  const { t } = useTranslation();
  const [boardDraft, setBoardDraft] = useState(initialBoardDraft);
  const [boardInfo, setBoardInfo] = useState<DesignerDevice>(board);
  const [boardModel, setBoardModel] = useState(model);
  const doorChoices = useDoorChoices(true);
  const [isBoardFormOpen, setIsBoardFormOpen] = useState(false);
  /**
   * The element whose picker is open. It gets the record that the user chooses and is then connected to the door in its `doorIds`, with a wire
   * at the points in `sides`.
   */
  const [picking, setPicking] = useState<{ item: BoardEquipment; sides?: WireSides } | null>(null);
  /** The server gives every new item an id of its own. The key is the id of the item on this page, the value is its id in the server. */
  const [savedIds, setSavedIds] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [submittedDevices, setSubmittedDevices] = useState<ReadonlySet<string>>(() => new Set());
  const { state: { page, selection }, change: changeDesign, adjust: adjustDesign, undo, redo, forget } = useUndoableState<Design>(() => {
    const initial: BoardPositions = {};
    if (initialBoardDraft) initial.board = defaultBoardPoint('board');
    return { page: { nodes: [], loose: [], positions: initial }, selection: initialBoardDraft ? 'board' : null };
  });
  const { nodes, loose, positions } = page;
  const setSelection = (id: string | null) => adjustDesign((design) => ({ ...design, selection: id }));
  const [baseline, setBaseline] = useState<BoardNode[]>([]);
  const [savedPositions, setSavedPositions] = useState<BoardPositions>({});
  const [pending, setPending] = useState<BoardSocket | null>(null);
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
      const loaded = savedPage(board.id, result, boardCanvasSize(boardTerminals(model).length));
      adjustDesign((design) => ({ ...design, page: loaded }));
      setBaseline(result);
      setSavedPositions(loaded.positions);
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
  const selectedNode = nodes.find((node) => node.data.id === selection);
  const selectedEquipment = equipment.find(({ id }) => id === selection);
  const savedNodes = new Map(baseline.map((node) => [node.data.id, node]));
  const unassignedIds = new Set(nodes.filter((node) => !channelNumber(node) && !savedNodes.has(node.data.id)).map((node) => node.data.id));
  const assignedNodes = nodes.filter((node) => !unassignedIds.has(node.data.id));
  const draftIds = new Set([
    ...unassignedIds, ...equipment.filter(({ doorIds }) => doorIds.every((id) => unassignedIds.has(id))).map(({ id }) => id),
  ]);
  const assignedPositions = Object.fromEntries(Object.entries(positions).filter(([id]) => !draftIds.has(id)));
  const canSave = Boolean(boardDraft) || !isEqual(assignedPositions, savedPositions)
    || baseline.length !== assignedNodes.length
    || assignedNodes.some((node) => !isEqual(savedNodes.get(node.data.id)?.data, node.data));
  const dirty = canSave || unassignedIds.size > 0 || loose.length > 0;
  const removals = baseline.filter((node) => !nodes.some((entry) => entry.data.id === node.data.id));
  const removedDoors = removals.filter((node) => node.kind === 'door');
  const removedDoorNumbers = removedDoors.map(channelNumber);
  const report = (key: string, options?: Record<string, string>) => setFeedback({ type: 'danger', text: t(`boardDesigner.${key}`, options) });
  const doorNodes = nodes.filter((node) => node.kind === 'door');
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
  const shownEquipment = useMemo(() => equipment.map(({ id, kind, recordId, doorIds }): CanvasEquipment => {
    const record = records.get(id);
    return {
      id, kind, doorIds, title: recordId ? record?.title ?? '—' : t(`equipmentPicker.${kind}.none`), isActive: recordId !== null && record?.isActive !== false,
    };
  }), [equipment, records, t]);
  const doorRows = doorNodes.map(({ data, saved }): BoardDoorCells => ({
    Id: data.id,
    DoorNumber: data.doorNumber,
    Title: data.title,
    IoType: data.ioType,
    DoorUsage: data.doorUsage,
    ElevatorTitle: recordTitle('elevator', data.elevatorId),
    ParkingTitle: parkings.find(({ value }) => value === data.parkingId)?.label ?? (data.parkingId ? saved?.parkingTitle : null) ?? '',
    ReaderDeviceTitle: recordTitle('reader', data.readerDeviceId),
    ReaderCameraTitle: recordTitle('camera', data.readerCameraId),
    IsActive: data.isActive,
  }));
  /**
   * Finds the door that was taken off the canvas and still has this reader or camera. Such a door is deleted only with the next save, and
   * until then no other door can take what it has.
   */
  const removedDoorWith = (kind: EquipmentKind, recordId: string) => removedDoors.find(({ data }) => data[EQUIPMENT_FIELDS[kind]] === recordId);
  const ownDoorIds = new Set(baseline.map(({ data }) => savedIds.get(data.id) ?? data.id));
  /**
   * What the pickers offer, and which door already has a reader or a camera. For the doors of this board the canvas says it, because its changes
   * may not be saved yet. The reader of a door on the canvas can be chosen: it then moves, as when the user draws a wire from it to another
   * door. For the doors of other boards the lists of the server say it. Such a door keeps its reader, because this page does not save that door.
   */
  const pickers = doorChoices.pickers(({ id, title, doorId, doorTitle }, kind) => {
    const door = doorNodes.find(({ data }) => data[EQUIPMENT_FIELDS[kind]] === id);
    if (door) return { title: door.data.title };
    const removedDoor = removedDoorWith(kind, id);
    if (removedDoor) return { title: removedDoor.data.title, refusal: t('boardDesigner.removedDoorReaders') };
    if (!doorId || ownDoorIds.has(doorId)) return null;
    return { title: doorTitle ?? '—', refusal: t(`equipmentPicker.${kind}.taken`, { title, door: doorTitle ?? '—' }) };
  });
  const pickerNote = removedDoors.length ? t('boardDesigner.removedDoorReaders') : undefined;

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
    setPending(null);
  };

  /**
   * Changes an item. A new item is named after its kind, for example «parking door». While it still has that name, a change of its usage or
   * type also gives it the name of the new kind. When the user has drawn a wire of this item, `wire` says what it goes to and at which points.
   */
  const update = (node: BoardNode, wire?: { targetId: string; sides: WireSides }) => {
    const shownNode = nodes.find(({ data }) => data.id === node.data.id);
    const typedField = TYPED_FIELDS.find((field) => !isEqual(get(shownNode?.data, field), get(node.data, field)));
    change((current) => {
      const changed = {
        ...current,
        nodes: current.nodes.map((item) => {
          if (item.data.id !== node.data.id) return item;
          const [before, after] = [item, node].map((entry) => t(boardComponent(entry).labelKey));
          return before !== after && node.data.title === before ? { ...node, data: { ...node.data, title: after } } as BoardNode : node;
        }),
      };
      return wire ? attachWire(changed, node.data.id, wire.targetId, wire.sides) : changed;
    }, typedField && `${node.data.id}:${typedField}`);
  };

  /** Gives an element its record. The first record of a new element is one step with adding it, so one undo takes back both. */
  const chooseRecord = (item: BoardEquipment, recordId: string, sides?: WireSides) => {
    const id = equipmentId(item.kind, recordId);
    change((current) => {
      const changed = setEquipmentRecord(current, item, recordId);
      return sides ? attachWire(changed, id, item.doorIds[0], sides) : changed;
    }, item.id);
    setSelection(id);
  };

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
    setPending(null);
    if (item.kind === 'board') {
      change((current) => ({ ...current, positions: { ...current.positions, board: point ?? defaultBoardPoint('board') } }));
      setSelection('board');
      return;
    }
    if (!positions.board) {
      report('dropBoard');
      return;
    }
    if (isEquipment(item)) {
      const { kind } = item;
      const added: BoardEquipment = { id: crypto.randomUUID(), kind, recordId: null, doorIds: [] };
      // An element that is added with a click has no chosen place. It is put under the first door that still needs a reader, camera or
      // elevator of this kind.
      const door = doorNodes.find(({ data }) => fitsDoorUsage(kind, data.doorUsage) && !data[EQUIPMENT_FIELDS[kind]]);
      const place = point ?? freeEquipmentPoint((door && positions[door.data.id]) ?? defaultBoardPoint('door'), positions, boardSize);
      change((current) => ({ ...current, loose: [...current.loose, added], positions: { ...current.positions, [added.id]: place } }), added.id);
      setSelection(added.id);
      setPicking({ item: added });
      return;
    }
    const doorNumber = item.kind === 'door'
      ? firstUnusedPortNumber(
        [...removedDoorNumbers, ...nodes.filter((node) => node.kind === 'door').map(channelNumber)],
        boardModel.doorCount,
      ) ?? 0
      : 0;
    const node = createBoardNode(item, board.id, t(item.labelKey), doorNumber);
    const defaultPoint = doorNumber ? defaultBoardPoint('door', doorNumber - 1) : freePortPoint(positions, boardSize);
    change((current) => ({ ...current, nodes: [...current.nodes, node], positions: { ...current.positions, [node.data.id]: point ?? defaultPoint } }));
    setSelection(node.data.id);
  };

  const setTerminal = (node: BoardNode, number: number, sides?: WireSides) => {
    setSelection(node.data.id);
    const wire = sides && { targetId: 'board', sides };
    if (channelNumber(node) === number) return update(node, wire);
    if (savedNodes.has(node.data.id)) return report('fixedTerminal');
    if (number < 0 || !Number.isInteger(number) || number > boardModel[BOARD_NODE_CAPACITY_KEYS[node.kind]]) return report('terminalRequired');
    if (number && nodes.some((entry) => entry.kind === node.kind && channelNumber(entry) === number)) return report('occupied');
    if (node.kind === 'door') {
      if (removedDoorNumbers.includes(number)) return report('saveRemovedDoors');
      if (!number && nodes.some((entry) => entry.kind !== 'door' && entry.data.doorId === node.data.id)) return report('detachFirst');
      return update({ ...node, data: { ...node.data, doorNumber: number } });
    }
    update(connectTerminal(node, number), wire);
  };

  const setDoor = (node: Exclude<BoardNode, { kind: 'door' }>, id: string, sides?: WireSides) => {
    setSelection(node.data.id);
    if (id && unassignedIds.has(id)) return report('assignDoorNumber');
    if (id && !channelNumber(node) && !firstUnusedPortNumber(
      nodes.filter((entry) => entry.kind === node.kind).map(channelNumber),
      boardModel[BOARD_NODE_CAPACITY_KEYS[node.kind]],
    )) return report('terminalRequired');
    update(connectDoor(node, id), sides && { targetId: id, sides });
  };

  const connectToDoor = (item: BoardEquipment, { data }: DoorNode, sides: WireSides) => {
    setSelection(item.id);
    const refusal = doorUsageRefusal(item.kind, data.doorUsage);
    if (refusal) return report(refusal, { door: data.title });
    if (!item.recordId) return setPicking({ item: { ...item, doorIds: [data.id] }, sides });
    if (item.kind !== 'elevator' && removedDoorWith(item.kind, item.recordId)) return report('removedDoorReaders');
    change((current) => attachWire(connectEquipment(current, item, data.id), item.id, data.id, sides));
  };

  /** Connects the two ends of a wire that the user has drawn. Drawing a wire again between the same two items only moves it to other points. */
  const link = (start: BoardSocket, end: BoardSocket) => {
    setPending(null);
    setFeedback(null);
    if (isEqual(start, end)) return;
    // After one point the user has chosen another point of the same item: the wire starts there instead.
    if (start.type === 'node' && end.type === 'node' && start.id === end.id) return setPending(end);
    for (const [from, to] of [[start, end], [end, start]]) {
      if (from.type !== 'node') continue;
      const sides: WireSides = pickBy({ item: from.side, door: to.type === 'node' ? to.side : undefined });
      const node = nodes.find(({ data }) => data.id === from.id);
      const item = equipment.find(({ id }) => id === from.id);
      const door = to.type === 'node' ? doorNodes.find(({ data }) => data.id === to.id) : undefined;
      if (item && door) return connectToDoor(item, door, sides);
      if (!node || node.kind === 'door') continue;
      if (door) return setDoor(node, door.data.id, sides);
      if (to.type === 'terminal' && to.kind === node.kind) return setTerminal(node, to.number, sides);
    }
    report('incompatible');
  };

  const move = (id: string, point: BoardPoint) => {
    setSelection(id);
    change((current) => ({ ...current, positions: { ...current.positions, [id]: { ...current.positions[id], ...point } } }));
  };

  const removeSelected = () => {
    if (selectedEquipment) change((current) => removeEquipment(current, selectedEquipment));
    if (selectedNode) {
      const { id } = selectedNode.data;
      if (nodes.some((node) => node.kind !== 'door' && node.data.doorId === id)) return report('detachFirst');
      change((current) => ({ ...current, nodes: current.nodes.filter((node) => node.data.id !== id) }));
    }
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
      if (!isTextBox && (selectedNode || selectedEquipment)) removeSelected();
    } else if (shortcut === 'Ctrl+Z' || shortcut === 'Ctrl+Y') {
      // Without this the browser would also undo the last text that was typed on the page.
      event.preventDefault();
      if (shortcut === 'Ctrl+Z') undo();
      else redo();
      setFeedback(null);
      setPending(null);
    }
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const save = async () => {
    setConfirmation(null);
    const invalid = validateBoardNodes(assignedNodes, boardModel);
    if (invalid) {
      setSelection(invalid.node.data.id);
      report(invalid.key);
      return;
    }
    if (!doorSaveOrder(assignedNodes, baseline)) return report('readersSwapped');
    setSaving(true);
    setPending(null);
    setFeedback(null);
    let applied = 0;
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
        applied += 1;
      }
      activeDeviceTitle = undefined;
      await saveBoardNodes(assignedNodes, baseline, ids, (node, removed) => {
        applied += 1;
        setBaseline((items) => {
          if (removed) return items.filter((item) => item.data.id !== node.data.id);
          if (items.some((item) => item.data.id === node.data.id)) {
            return items.map((item) => item.data.id === node.data.id ? node : item);
          }
          return [...items, node];
        });
      });
      setSavedPositions(assignedPositions);
      try {
        const savedId = (id: string) => ids.get(id) ?? id;
        const storedPositions = Object.fromEntries(Object.entries(assignedPositions).map(([id, place]) =>
          [savedId(id), { ...place, wires: mapKeys(place.wires, (_, targetId) => savedId(targetId)) }]));
        localStorage.setItem(storageKey(ids.get(board.id) ?? board.id), JSON.stringify(storedPositions));
        setFeedback({ type: 'success', text: t('boardDesigner.saved') });
      } catch {
        setFeedback({ type: 'warning', text: t('boardDesigner.layoutStorageError') });
      }
    } catch (failure) {
      const reason = failure instanceof BoardSaveError ? failure.cause : failure;
      const node = failure instanceof BoardSaveError ? failure.node : null;
      const known = reason instanceof BuildingDoorError || reason instanceof IoPortError
        || reason instanceof RelayError || reason instanceof WiegandError;
      if (node) setSelection(node.data.id);
      const detail = reason instanceof DeviceError ? t(`devices.errors.${reason.code}`)
        : node && known ? t(`${NODE_LOCALES[node.kind]}.errors.${reason.code}`) : t('boardDesigner.saveError');
      setFeedback({ type: 'danger', text: t(applied ? 'boardDesigner.partialSave' : 'boardDesigner.failedItem',
        { title: activeDeviceTitle ?? node?.data.title ?? boardInfo.title, detail }) });
    } finally {
      setSubmittedDevices(submitted);
      setSavedIds(ids);
      setSaving(false);
      if (applied) {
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

  return (
    <Card className="guardian-designer-page">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{t('boardDesigner.title')}</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{boardInfo.title}</p>
        </div>
        {/* These notes say what the save leaves out or deletes. They stand beside its button, because over the canvas they would cover the items. */}
        <div className="guardian-designer-notes" aria-live="polite">
          {unassignedIds.size > 0 && <p>{t('boardDesigner.unassignedEquipment', { count: unassignedIds.size })}</p>}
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
            <GuardianBoardPalette usages={usages} isBoardPlaced={Boolean(positions.board)} disabled={saving} onAdd={add} />
            <section className="guardian-designer-workspace">
              <GuardianBoardCanvas boardTitle={boardInfo.title} boardModel={boardModel.title} terminals={terminals} nodes={nodes}
                equipment={shownEquipment} positions={positions} selection={selection} pending={pending} disabled={saving}
                onSelect={(id) => { setSelection(id); setPending(null); }} onCancelConnect={() => setPending(null)}
                onConnect={(socket) => pending ? link(pending, socket) : setPending(socket)}
                onLink={link} onAdd={add} onMove={move} />
            </section>
            <section className="guardian-designer-inspector" aria-label={t('boardDesigner.settings')}>
              <fieldset disabled={saving}>
                {selectedNode ? (
                  <GuardianBoardInspector node={selectedNode} nodes={nodes} capacity={boardModel} doorChoices={doorChoices} removedDoorNumbers={removedDoorNumbers}
                    pickers={pickers} pickerNote={pickerNote} doors={doorRows}
                    isBoardStandalone={boardInfo.connectionMode === STANDALONE_CONNECTION}
                    isSaved={savedNodes.has(selectedNode.data.id)} onUpdate={update} onRemove={removeSelected}
                    onTerminal={(number) => setTerminal(selectedNode, number)}
                    onDoor={(id) => selectedNode.kind !== 'door' && setDoor(selectedNode, id)}
                    onEquipment={(kind, recordId) => change((current) => setDoorEquipment(current, selectedNode.data.id, kind, recordId))} />
                ) : selectedEquipment ? (
                  <GuardianBoardEquipmentInspector equipment={selectedEquipment} pickers={pickers} pickerNote={pickerNote}
                    doors={doorRows} saved={selectedEquipment.recordId ? [{ id: selectedEquipment.recordId, label: recordTitle(selectedEquipment.kind, selectedEquipment.recordId) }] : []}
                    onRecord={(recordId) => chooseRecord(selectedEquipment, recordId)} onRemove={removeSelected}
                    onDoors={(doorIds) => change((current) => setEquipmentDoors(current, selectedEquipment, doorIds))} />
                ) : (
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
                )}
              </fieldset>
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
          selected={[]} note={pickerNote} onClose={() => setPicking(null)}
          onConfirm={([{ id }]) => {
            chooseRecord(picking.item, id, picking.sides);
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
