import { useEffect, useState } from 'react';
import { listElevators } from '../api/elevatorService';
import { getAccessLevelDoors } from '../api/guardianControllerAccessLevelService';
import type { ElevatorFullInfo } from '../types/elevator';

const NO_ELEVATORS: ElevatorFullInfo[] = [];

export interface LevelElevators {
  /** The elevators of the levels' elevator doors, with their floors. While other levels are being read, those of the levels before. */
  elevators: ElevatorFullInfo[];
  isReading: boolean;
  failed: boolean;
  retry: () => void;
  /** Floors of the elevators that were shown since the form was opened and that the levels do not reach any more. */
  leftFloorIds: string[];
}

interface Answer {
  /** The levels it was read for; null: to be read again. */
  levelsKey: string | null;
  elevators: ElevatorFullInfo[];
  /** Every elevator shown since the form was opened, by id. */
  shown: ReadonlyMap<string, ElevatorFullInfo>;
  failed: boolean;
}

const NO_ANSWER: Answer = { levelsKey: null, elevators: NO_ELEVATORS, shown: new Map(), failed: false };

async function readElevators(accessLevelIds: readonly string[]): Promise<ElevatorFullInfo[]> {
  const doors = (await Promise.all(accessLevelIds.map(getAccessLevelDoors))).flat();
  const elevatorIds = new Set(doors.map((door) => door.elevatorId));
  return doors.some((door) => door.elevatorId) ? (await listElevators()).filter((elevator) => elevatorIds.has(elevator.id)) : NO_ELEVATORS;
}

/** The elevators whose door is in one of these access levels, of what the user may see: their floors are the choices of an access group. */
export function useLevelElevators(isOpen: boolean, accessLevelIds: readonly string[]): LevelElevators {
  const [answer, setAnswer] = useState<Answer>(NO_ANSWER);
  const [attempt, setAttempt] = useState(0);
  const levelsKey = [...new Set(accessLevelIds)].sort().join(',');

  // The next opening starts with nothing.
  useEffect(() => {
    if (!isOpen) return;
    return () => setAnswer(NO_ANSWER);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !levelsKey) return;
    let isCurrent = true;
    readElevators(levelsKey.split(','))
      .then((elevators) => isCurrent && setAnswer((previous) => ({
        levelsKey, elevators, failed: false, shown: new Map([...previous.shown, ...elevators.map((elevator) => [elevator.id, elevator] as const)]),
      })))
      .catch(() => isCurrent && setAnswer((previous) => ({ ...previous, levelsKey, failed: true })));
    return () => {
      isCurrent = false;
    };
  }, [isOpen, levelsKey, attempt]);

  const elevators = levelsKey ? answer.elevators : NO_ELEVATORS;
  const failed = levelsKey !== '' && answer.failed;
  return {
    elevators,
    isReading: isOpen && levelsKey !== '' && answer.levelsKey !== levelsKey,
    failed,
    retry: () => {
      setAnswer((previous) => ({ ...previous, levelsKey: null, failed: false }));
      setAttempt((value) => value + 1);
    },
    leftFloorIds: failed ? [] : [...answer.shown.values()].filter((elevator) => !elevators.some(({ id }) => id === elevator.id))
      .flatMap((elevator) => elevator.elevatorFloors.map((floor) => floor.id)),
  };
}
