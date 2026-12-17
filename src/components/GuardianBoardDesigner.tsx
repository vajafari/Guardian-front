import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineArrowLeft } from 'react-icons/hi';
import isEqual from 'lodash/isEqual';
import { Alert, Button, Card, Spinner } from './ui';
import { ConfirmDialog } from './ConfirmDialog';
import { GuardianBoardInspector } from './GuardianBoardInspector';
import { GuardianBoardCanvas } from './GuardianBoardCanvas';
import { DeviceFormDialog } from './DeviceFormDialog';
import {
  PALETTE, PALETTE_TYPE, boardCanvasSize, boardTerminals, clampBoardPoint, defaultBoardPoint, freePortPoint,
  type BoardPoint, type BoardPositions, type BoardSocket, type PaletteItem,
} from '../utils/guardianBoardCanvasModel';
import { DeviceError, type DeviceDraft, type DeviceFullInfo } from '../types/device';
import type { GuardianControllerBoardModel } from '../types/guardianControllerBoard';
import { GuardianControllerDeviceDoorError } from '../types/guardianControllerDeviceDoor';
import { IoPortError, RelayError, WiegandError } from '../types/guardianControllerPort';
import {
  BOARD_NODE_CAPACITY_KEYS, BoardSaveError, NODE_LOCALES, channelNumber, connectDoor, connectTerminal, createBoardNode,
  loadBoardNodes, registerBoardDevice, saveBoardNodes, validateBoardNodes, type BoardNode,
} from '../utils/guardianBoardLayout';
import { firstUnusedPortNumber } from '../utils/guardianControllerBoardCapacity';
import './guardianBoardDesigner.css';

type BoardDevice = Pick<DeviceFullInfo, 'id' | 'title' | 'deviceNumber'>;
type ReaderChoice = Pick<DeviceFullInfo, 'id' | 'title' | 'deviceNumber'>;
type DeviceEditor = { kind: 'board' } | { kind: 'reader'; doorId?: string; draft?: DeviceDraft };

type Props = {
  board: BoardDevice;
  model: GuardianControllerBoardModel;
  models: ReadonlyMap<string, GuardianControllerBoardModel>;
  initialBoardDraft?: DeviceDraft;
  readers: DeviceFullInfo[];
  onBack: () => void;
  backLabel: string;
};

function storageKey(boardId: string) {
  return `guardian:board-layout:${boardId}`;
}

function readPositions(boardId: string, nodes: BoardNode[], boardSize: ReturnType<typeof boardCanvasSize>): BoardPositions {
  let stored: BoardPositions = {};
  try {
    stored = JSON.parse(localStorage.getItem(storageKey(boardId)) ?? '{}') ?? {};
  } catch {
    // Board settings can also be edited when browser storage is unavailable.
  }
  const result: BoardPositions = {};
  const setPoint = (id: string, fallback: BoardPoint) => {
    const point = stored[id];
    result[id] = clampBoardPoint(Number.isFinite(point?.x) && Number.isFinite(point?.y) ? point : fallback,
      id === 'board' ? boardSize : undefined);
  };
  if (nodes.length || stored.board) setPoint('board', defaultBoardPoint('board'));
  let portIndex = 0;
  for (const node of nodes) {
    const index = node.kind === 'door' ? channelNumber(node) - 1 : portIndex++;
    setPoint(node.data.id, defaultBoardPoint(node.kind, index));
  }
  return result;
}

export function GuardianBoardDesigner({ board, model, models, initialBoardDraft, readers, onBack, backLabel }: Props) {
  const { t } = useTranslation();
  const [boardDraft, setBoardDraft] = useState(initialBoardDraft);
  const [boardInfo, setBoardInfo] = useState<BoardDevice>(board);
  const [boardModel, setBoardModel] = useState(model);
  const [readerDrafts, setReaderDrafts] = useState<DeviceDraft[]>([]);
  const [registeredReaders, setRegisteredReaders] = useState<ReaderChoice[]>([]);
  const [deviceEditor, setDeviceEditor] = useState<DeviceEditor | null>(null);
  const savedIds = useRef(new Map<string, string>());
  const [submittedDevices, setSubmittedDevices] = useState<ReadonlySet<string>>(() => new Set());
  const [nodes, setNodes] = useState<BoardNode[]>([]);
  const [baseline, setBaseline] = useState<BoardNode[]>([]);
  const [positions, setPositions] = useState<BoardPositions>(() => {
    const initial: BoardPositions = {};
    if (initialBoardDraft) initial.board = defaultBoardPoint('board');
    return initial;
  });
  const [savedPositions, setSavedPositions] = useState<BoardPositions>({});
  const [selection, setSelection] = useState<string | null>(initialBoardDraft ? 'board' : null);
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
      const layout = readPositions(board.id, result, boardCanvasSize(boardTerminals(model).length));
      setNodes(result);
      setBaseline(result);
      setPositions(layout);
      setSavedPositions(layout);
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [board.id, attempt, initialBoardDraft, model]);

  const terminals = useMemo(() => boardTerminals(boardModel), [boardModel]);
  const boardSize = boardCanvasSize(terminals.length);
  const selectedNode = nodes.find((node) => node.data.id === selection);
  const savedNodes = new Map(baseline.map((node) => [node.data.id, node]));
  const unassignedIds = new Set(nodes.filter((node) => !channelNumber(node) && !savedNodes.has(node.data.id)).map((node) => node.data.id));
  const assignedNodes = nodes.filter((node) => !unassignedIds.has(node.data.id));
  const assignedPositions = Object.fromEntries(Object.entries(positions).filter(([id]) => !unassignedIds.has(id)));
  const canSave = Boolean(boardDraft) || readerDrafts.length > 0 || !isEqual(assignedPositions, savedPositions)
    || baseline.length !== assignedNodes.length
    || assignedNodes.some((node) => !isEqual(savedNodes.get(node.data.id)?.data, node.data));
  const dirty = canSave || unassignedIds.size > 0;
  const removals = baseline.filter((node) => !nodes.some((entry) => entry.data.id === node.data.id));
  const removedDoorNumbers = removals.filter((node) => node.kind === 'door').map(channelNumber);
  const report = (key: string) => setFeedback({ type: 'danger', text: t(`boardDesigner.${key}`) });
  const readerOptions = [...readers, ...registeredReaders, ...readerDrafts.map(({ payload }) => payload)];
  const editingDraft = deviceEditor?.kind === 'board' ? boardDraft : deviceEditor?.draft;
  const reservedNumbers = [boardDraft?.payload ?? boardInfo, ...readerOptions]
    .filter((device) => device.id !== editingDraft?.payload.id)
    .map((device) => device.deviceNumber);

  useEffect(() => {
    if (!dirty && !saving) return;
    const preventLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', preventLeaving);
    return () => window.removeEventListener('beforeunload', preventLeaving);
  }, [dirty, saving]);

  const update = (node: BoardNode) => {
    setNodes((items) => items.map((item) => item.data.id === node.data.id ? node : item));
    setFeedback(null);
    setPending(null);
  };

  const prepareDevice = (draft: DeviceDraft) => {
    if (deviceEditor?.kind === 'board') {
      const nextModel = models.get(draft.payload.deviceTypeId);
      if (!nextModel) return;
      setBoardDraft(draft);
      setBoardInfo(draft.payload);
      setBoardModel(nextModel);
      const nextSize = boardCanvasSize(boardTerminals(nextModel).length);
      setPositions((locations) => locations.board ? { ...locations, board: clampBoardPoint(locations.board, nextSize) } : locations);
    } else {
      setReaderDrafts((items) => deviceEditor?.draft
        ? items.map((item) => item.payload.id === draft.payload.id ? draft : item)
        : [...items, draft]);
      const doorId = deviceEditor?.doorId;
      if (doorId) {
        setNodes((items) => items.map((node) => node.kind === 'door' && node.data.id === doorId
          ? { ...node, data: { ...node.data, readerDeviceId: draft.payload.id } } : node));
      }
    }
    setFeedback(null);
  };

  const add = (item: PaletteItem, point?: BoardPoint) => {
    const { kind, labelKey } = item;
    setFeedback(null);
    setPending(null);
    if (kind === 'board') {
      setPositions((locations) => ({ ...locations, board: point ?? defaultBoardPoint('board') }));
      setSelection('board');
      return;
    }
    if (!positions.board) {
      report('dropBoard');
      return;
    }
    const doorNumber = kind === 'door'
      ? firstUnusedPortNumber(
        [...removedDoorNumbers, ...nodes.filter((node) => node.kind === 'door').map(channelNumber)],
        boardModel.doorCount,
      ) ?? 0
      : 0;
    const node = createBoardNode(kind, board.id, t(labelKey), doorNumber);
    if (node.kind === 'gpio' && item.kind === 'gpio') node.data.gpioType = item.gpioType;
    const defaultPoint = doorNumber ? defaultBoardPoint('door', doorNumber - 1) : freePortPoint(positions, boardSize);
    setNodes((items) => [...items, node]);
    setPositions((locations) => ({ ...locations, [node.data.id]: point ?? defaultPoint }));
    setSelection(node.data.id);
  };

  const setTerminal = (node: BoardNode, number: number) => {
    setSelection(node.data.id);
    if (channelNumber(node) === number) return;
    if (savedNodes.has(node.data.id)) return report('fixedTerminal');
    if (number < 0 || !Number.isInteger(number) || number > boardModel[BOARD_NODE_CAPACITY_KEYS[node.kind]]) return report('terminalRequired');
    if (number && nodes.some((entry) => entry.kind === node.kind && channelNumber(entry) === number)) return report('occupied');
    if (node.kind === 'door') {
      if (removedDoorNumbers.includes(number)) return report('saveRemovedDoors');
      if (!number && nodes.some((entry) => entry.kind !== 'door' && entry.data.doorId === node.data.id)) return report('detachFirst');
      return update({ kind: 'door', data: { ...node.data, doorNumber: number } });
    }
    update(connectTerminal(node, number));
  };

  const setDoor = (node: Exclude<BoardNode, { kind: 'door' }>, id: string) => {
    setSelection(node.data.id);
    if (id && unassignedIds.has(id)) return report('assignDoorNumber');
    if (id && !channelNumber(node) && !firstUnusedPortNumber(
      nodes.filter((entry) => entry.kind === node.kind).map(channelNumber),
      boardModel[BOARD_NODE_CAPACITY_KEYS[node.kind]],
    )) return report('terminalRequired');
    update(connectDoor(node, id));
  };

  const link = (start: BoardSocket, end: BoardSocket) => {
    setPending(null);
    setFeedback(null);
    if (JSON.stringify(start) === JSON.stringify(end)) return;
    const from = start.type === 'node' ? nodes.find((node) => node.data.id === start.id) : null;
    const to = end.type === 'node' ? nodes.find((node) => node.data.id === end.id) : null;
    if (start.type === 'terminal' && end.type === 'node' && end.side === 'terminal' && to?.kind === start.kind) {
      return setTerminal(to, start.number);
    }
    if (end.type === 'terminal' && start.type === 'node' && start.side === 'terminal' && from?.kind === end.kind) {
      return setTerminal(from, end.number);
    }
    if (start.type === 'node' && end.type === 'node' && from && to) {
      if (start.side === 'door' && end.side === 'terminal' && from.kind !== 'door' && to.kind === 'door') {
        return setDoor(from, to.data.id);
      }
      if (end.side === 'door' && start.side === 'terminal' && to.kind !== 'door' && from.kind === 'door') {
        return setDoor(to, from.data.id);
      }
    }
    report('incompatible');
  };

  const removeSelected = () => {
    if (!selectedNode) return;
    const { id } = selectedNode.data;
    if (nodes.some((node) => node.kind !== 'door' && node.data.doorId === id)) return report('detachFirst');
    setNodes((items) => items.filter((node) => node.data.id !== id));
    setPositions(({ [id]: _removed, ...layout }) => layout);
    setSelection(null);
    setPending(null);
    setFeedback(null);
  };

  const save = async () => {
    setConfirmation(null);
    const invalid = validateBoardNodes(assignedNodes, boardModel);
    if (invalid) {
      setSelection(invalid.node.data.id);
      report(invalid.key);
      return;
    }
    setSaving(true);
    setPending(null);
    setFeedback(null);
    let applied = 0;
    let activeDeviceTitle: string | undefined;
    const submitted = new Set(submittedDevices);
    try {
      if (boardDraft) {
        activeDeviceTitle = boardDraft.payload.title;
        const registered = await registerBoardDevice(boardDraft, submitted);
        savedIds.current.set(board.id, registered.id);
        setBoardInfo(registered);
        setBoardDraft(undefined);
        applied += 1;
      }
      for (const draft of readerDrafts) {
        activeDeviceTitle = draft.payload.title;
        const registered = await registerBoardDevice(draft, submitted);
        const draftId = draft.payload.id;
        savedIds.current.set(draftId, registered.id);
        setRegisteredReaders((items) => [...items, { id: draftId, title: registered.title, deviceNumber: registered.deviceNumber }]);
        setReaderDrafts((items) => items.filter((item) => item.payload.id !== draftId));
        applied += 1;
      }
      activeDeviceTitle = undefined;
      await saveBoardNodes(assignedNodes, baseline, savedIds.current, (node, removed) => {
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
        const storedPositions = Object.fromEntries(Object.entries(assignedPositions).map(([id, point]) => [savedIds.current.get(id) ?? id, point]));
        localStorage.setItem(storageKey(savedIds.current.get(board.id) ?? board.id), JSON.stringify(storedPositions));
        setFeedback({ type: 'success', text: t('boardDesigner.saved') });
      } catch {
        setFeedback({ type: 'warning', text: t('boardDesigner.layoutStorageError') });
      }
    } catch (failure) {
      const reason = failure instanceof BoardSaveError ? failure.cause : failure;
      const node = failure instanceof BoardSaveError ? failure.node : null;
      const known = reason instanceof GuardianControllerDeviceDoorError || reason instanceof IoPortError
        || reason instanceof RelayError || reason instanceof WiegandError;
      if (node) setSelection(node.data.id);
      const detail = reason instanceof DeviceError ? t(`devices.errors.${reason.code}`)
        : node && known ? t(`${NODE_LOCALES[node.kind]}.errors.${reason.code}`) : t('boardDesigner.saveError');
      setFeedback({ type: 'danger', text: t(applied ? 'boardDesigner.partialSave' : 'boardDesigner.failedItem',
        { title: activeDeviceTitle ?? node?.data.title ?? boardInfo.title, detail }) });
    } finally {
      setSubmittedDevices(submitted);
      setSaving(false);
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
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} disabled={saving} onClick={requestBack}>
            {backLabel}
          </Button>
          {!loading && !loadError && (
            <Button size="sm" variant="solid" disabled={!canSave} loading={saving}
              onClick={() => removals.length ? setConfirmation('delete') : void save()}>{t('guardianDoors.save')}</Button>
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
            <section className="guardian-designer-palette" aria-label={t('boardDesigner.equipment')}>
              <h5>{t('boardDesigner.equipment')}</h5>
              {PALETTE.map((item) => {
                const { kind, key, labelKey, Icon } = item;
                const disabled = saving || (kind === 'board' ? Boolean(positions.board) : !positions.board);
                return <button key={key} type="button" className="guardian-palette-item" data-kind={kind}
                  disabled={disabled} draggable={!disabled}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(PALETTE_TYPE, key);
                    event.dataTransfer.effectAllowed = 'copy';
                  }} onClick={() => add(item)}>
                  <Icon />{t(labelKey)}
                </button>;
              })}
              <Button size="xs" disabled={saving} onClick={() => setDeviceEditor({ kind: 'reader' })}>
                {t('boardDesigner.addReader')}
              </Button>
              {readerDrafts.map((draft) => (
                <Button key={draft.payload.id} size="xs" className="max-w-full truncate" disabled={saving || submittedDevices.has(draft.payload.id)}
                  onClick={() => setDeviceEditor({ kind: 'reader', draft })}>
                  {t('boardDesigner.editReader', { title: draft.payload.title })}
                </Button>
              ))}
            </section>
            <section className="guardian-designer-workspace">
              <GuardianBoardCanvas boardTitle={boardInfo.title} boardModel={boardModel.title} terminals={terminals} nodes={nodes}
                positions={positions} selection={selection} pending={pending} disabled={saving}
                onSelect={(id) => { setSelection(id); setPending(null); }} onCancelConnect={() => setPending(null)}
                onConnect={(socket) => pending ? link(pending, socket) : setPending(socket)}
                onLink={link} onAdd={add}
                onMove={(id, point) => setPositions((locations) => ({ ...locations, [id]: point }))} />
            </section>
            <section className="guardian-designer-inspector" aria-label={t('boardDesigner.settings')}>
              <fieldset disabled={saving}>
                {selectedNode ? (
                  <GuardianBoardInspector node={selectedNode} nodes={nodes} capacity={boardModel} readers={readerOptions} removedDoorNumbers={removedDoorNumbers}
                    onAddReader={() => setDeviceEditor({ kind: 'reader', doorId: selectedNode.data.id })}
                    isSaved={savedNodes.has(selectedNode.data.id)} onUpdate={update} onRemove={removeSelected}
                    onTerminal={(number) => setTerminal(selectedNode, number)}
                    onDoor={(id) => selectedNode.kind !== 'door' && setDoor(selectedNode, id)} />
                ) : (
                  <>
                    <h5>{t('boardDesigner.settings')}</h5>
                    <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
                      {selection === 'board' ? boardModel.title : t('boardDesigner.selectItem')}
                    </p>
                    {selection === 'board' && boardDraft && (
                      <Button type="button" className="mt-3" size="sm" disabled={saving || submittedDevices.has(boardDraft.payload.id)}
                        onClick={() => setDeviceEditor({ kind: 'board' })}>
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
            {unassignedIds.size > 0 && <p className="text-sm text-gray-500 dark:text-gray-400">
              {t('boardDesigner.unassignedEquipment', { count: unassignedIds.size })}
            </p>}
            {removals.length > 0 && <p className="text-sm text-red-600 dark:text-red-400">
              {t('boardDesigner.removalCount', { count: removals.length })}
            </p>}
          </div>
        </>
      )}
      <ConfirmDialog isOpen={Boolean(confirmation)}
        message={t(confirmation === 'delete' ? 'boardDesigner.confirmRemoval' : 'boardDesigner.discard')}
        confirmText={t(confirmation === 'delete' ? 'guardianDoors.save' : 'boardDesigner.discardButton')}
        isConfirming={saving}
        onClose={() => setConfirmation(null)}
        onConfirm={() => {
          if (confirmation === 'delete') void save();
          else onBack();
        }} />
      {deviceEditor && (
        <DeviceFormDialog isOpen device={null} initialDraft={editingDraft}
          allowedDeviceTypeIds={deviceEditor.kind === 'board' ? [...models.keys()] : undefined} reservedNumbers={reservedNumbers}
          onPrepare={prepareDevice} onClose={() => setDeviceEditor(null)} />
      )}
    </Card>
  );
}
