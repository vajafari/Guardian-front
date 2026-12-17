import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChip } from 'react-icons/hi';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { listAllDevices } from '../api/deviceService';
import { getGuardianControllerBoardModels } from '../api/guardianControllerBoardService';
import { GuardianBoardDesigner } from '../components/GuardianBoardDesigner';
import { DeviceFormDialog } from '../components/DeviceFormDialog';
import { Alert, Button, Card, Spinner } from '../components/ui';
import type { DeviceDraft, DeviceFullInfo } from '../types/device';
import type { GuardianControllerBoardModel } from '../types/guardianControllerBoard';

type BoardSelectorState =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; models: Map<string, GuardianControllerBoardModel>; devices: DeviceFullInfo[] };

const BOARD_DESIGNER_PATH = '/devices/board-designer';

export function BoardDesignerPage() {
  const { t } = useTranslation();
  const { boardId } = useParams<{ boardId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [result, setResult] = useState<BoardSelectorState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [addingBoard, setAddingBoard] = useState(false);
  const [newBoard, setNewBoard] = useState<DeviceDraft | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([listAllDevices(), getGuardianControllerBoardModels()]).then(([devices, models]) => {
      if (!active) return;
      setResult({ status: 'ready', models: new Map(models.map((model) => [model.deviceTypeId, model])), devices });
    }).catch(() => {
      if (active) setResult({ status: 'error' });
    });
    return () => { active = false; };
  }, [attempt]);

  const draftModel = newBoard && result.status === 'ready' ? result.models.get(newBoard.payload.deviceTypeId) : undefined;
  if (!boardId && newBoard && draftModel && result.status === 'ready') {
    return (
      <GuardianBoardDesigner
        key={newBoard.payload.id}
        board={newBoard.payload}
        model={draftModel}
        models={result.models}
        initialBoardDraft={newBoard}
        readers={result.devices}
        onBack={() => {
          setNewBoard(null);
          setResult({ status: 'loading' });
          setAttempt((value) => value + 1);
        }}
        backLabel={t('boardDesigner.backToBoards')}
      />
    );
  }

  if (boardId && result.status === 'ready') {
    const board = result.devices.find((entry) => entry.id === boardId);
    const model = board && result.models.get(board.deviceTypeId);
    if (!board || !model) {
      return (
        <Card>
          <h1 className="mb-4">{t('boardDesigner.title')}</h1>
          <Alert type="warning">{t('boardDesigner.boardNotFound')}</Alert>
          <Link to={BOARD_DESIGNER_PATH} className="mt-4 inline-block font-semibold underline">
            {t('boardDesigner.backToBoards')}
          </Link>
        </Card>
      );
    }

    const fromDevice = location.state?.fromDevice === true;
    const goBack = () => {
      if (fromDevice || location.state?.fromBoardList === true) navigate(-1);
      else navigate(BOARD_DESIGNER_PATH, { replace: true });
    };

    return (
      <GuardianBoardDesigner
        key={board.id}
        board={board}
        model={model}
        models={result.models}
        readers={result.devices.filter((device) => device.id !== board.id)}
        onBack={goBack}
        backLabel={t(fromDevice ? 'boardDesigner.backToDevice' : 'boardDesigner.backToBoards')}
      />
    );
  }

  const boards = result.status === 'ready' ? result.devices.filter((device) => result.models.has(device.deviceTypeId)) : [];
  return (
    <Card>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1>{t('boardDesigner.title')}</h1>
        {!boardId && result.status === 'ready' && result.models.size > 0 && (
          <Button size="sm" variant="solid" icon={<HiOutlineChip />} onClick={() => setAddingBoard(true)}>
            {t('boardDesigner.addBoard')}
          </Button>
        )}
      </header>
      {result.status === 'loading' && <div className="flex justify-center py-10"><Spinner size={28} /></div>}
      {result.status === 'error' && (
        <Alert type="danger">
          <div className="flex items-center justify-between gap-3">
            <span>{t('devices.loadError')}</span>
            <Button size="sm" onClick={() => { setResult({ status: 'loading' }); setAttempt((value) => value + 1); }}>
              {t('devices.retry')}
            </Button>
          </div>
        </Alert>
      )}
      {result.status === 'ready' && (
        !result.models.size ? <Alert type="info">{t('boardDesigner.noModels')}</Alert> : boards.length ? (
          <>
            <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('boardDesigner.chooseBoard')}</p>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {boards.map((board) => (
                <li key={board.id}>
                  <Link to={`${BOARD_DESIGNER_PATH}/${board.id}`} state={{ fromBoardList: true }}
                    className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-gray-200 p-3 text-start hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-700/40">
                    <HiOutlineChip aria-hidden="true" className="shrink-0 text-xl text-primary" />
                    <span className="grid min-w-0 gap-1">
                      <strong className="break-words">{board.title}</strong>
                      <span className="break-words text-xs text-gray-500 dark:text-gray-400">
                        {[board.deviceTypeTitle, board.locationTitle].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Alert type="info">
            <div className="flex items-center justify-between gap-3">
              <span>{t('boardDesigner.noBoards')}</span>
              <Link to="/devices" className="shrink-0 font-semibold underline">{t('devices.title')}</Link>
            </div>
          </Alert>
        )
      )}
      {result.status === 'ready' && addingBoard && (
        <DeviceFormDialog isOpen device={null} allowedDeviceTypeIds={[...result.models.keys()]}
          reservedNumbers={result.devices.map((device) => device.deviceNumber)}
          onClose={() => setAddingBoard(false)} onPrepare={setNewBoard} />
      )}
    </Card>
  );
}
