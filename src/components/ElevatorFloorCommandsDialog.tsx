import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineLockClosed, HiOutlineLockOpen, HiOutlineRefresh } from 'react-icons/hi';
import { getElevatorById, setElevatorFloorState } from '../api/elevatorService';
import { ElevatorError, type Elevator, type ElevatorFloorState } from '../types/elevator';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';
import { withObjectName } from '../utils/objectTitle';
import { ElevatorFloorChecklist } from './ElevatorFloorChecklist';
import { Alert, Button, Dialog } from './ui';

const COMMANDS: readonly { state: ElevatorFloorState; icon: ReactNode }[] = [
  { state: 2, icon: <HiOutlineLockOpen /> },
  { state: 3, icon: <HiOutlineLockClosed /> },
  { state: 4, icon: <HiOutlineRefresh /> },
];

interface ElevatorFloorCommandsDialogProps {
  elevator: { id: string; title: string } | null;
  onClose: () => void;
}

/** Locks or frees the chosen floors of an elevator, or sets them back to normal. It only sends: the state of a floor is not read from the board. */
export function ElevatorFloorCommandsDialog({ elevator, onClose }: ElevatorFloorCommandsDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog isOpen={!!elevator} onClose={onClose} onRequestClose={onClose} width={560} contentClassName="my-3 flex max-h-[calc(100dvh-1.5rem)] flex-col p-4 sm:px-6">
      <h4 className="mb-4 shrink-0 pe-9">{withObjectName(t('elevators.floorCommands.title'), elevator?.title)}</h4>
      {elevator && <FloorCommands key={elevator.id} elevatorId={elevator.id} />}
    </Dialog>
  );
}

function FloorCommands({ elevatorId }: { elevatorId: string }) {
  const { t, i18n } = useTranslation();
  const [elevator, setElevator] = useState<Elevator | null>(null);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [floorIds, setFloorIds] = useState<string[]>([]);
  const [running, setRunning] = useState<ElevatorFloorState | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    getElevatorById(elevatorId)
      .then((found) => {
        if (!isCurrent) return;
        setElevator(found);
        setHasLoadError(!found);
      })
      .catch(() => isCurrent && setHasLoadError(true));
    return () => {
      isCurrent = false;
    };
  }, [elevatorId]);

  const groups = useMemo(() => (elevator ? toElevatorFloorGroups([elevator], []) : []), [elevator]);

  const chooseFloors = (ids: string[]) => {
    setFloorIds(ids);
    setResult(null);
    setError(null);
  };

  const run = async (state: ElevatorFloorState) => {
    setRunning(state);
    setResult(null);
    setError(null);
    try {
      await setElevatorFloorState(elevatorId, floorIds, state);
      const names = groups.flatMap((group) => group.floors).filter((floor) => floorIds.includes(floor.id)).map((floor) => floor.title);
      setResult(t(`elevators.floorCommands.done.${state}`, { floors: names.join(i18n.dir() === 'rtl' ? '، ' : ', ') }));
    } catch (err) {
      const code = err instanceof ElevatorError ? err.code : 'unknown';
      setError(t(code === 'unknown' ? 'elevators.floorCommands.sendError' : `elevators.errors.${code}`));
    } finally {
      setRunning(null);
    }
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto pe-1">
        <ElevatorFloorChecklist id="elevatorFloorCommandFloors" label={t('elevators.floors.title')} groups={groups} selectedIds={floorIds}
          onChange={chooseFloors} isLoading={!elevator && !hasLoadError} emptyText={t('elevators.floors.empty')}
          notice={hasLoadError ? t('elevators.detail.loadError') : null} />
      </div>
      <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
        {error && <Alert type="danger" className="mb-3">{error}</Alert>}
        {result && <Alert type="success" className="mb-3">{result}</Alert>}
        <div className="flex flex-wrap gap-2">
          {COMMANDS.map(({ state, icon }) => (
            <Button key={state} icon={icon} loading={running === state} disabled={running !== null || floorIds.length === 0} onClick={() => run(state)}>
              {t(`elevators.floorCommands.states.${state}`)}
            </Button>
          ))}
        </div>
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{t('elevators.floorCommands.hint')}</p>
      </div>
    </>
  );
}
