import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';

type Listener = (results: PersonAndDeviceOperationResult[]) => void;

const listeners = new Set<Listener>();

/** Matches DtoPersonAndDeviceOperationResult[] — the per-person, per-device sync outcome many save endpoints return. */
export function isDeviceResultList(data: unknown): data is PersonAndDeviceOperationResult[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    data.every(
      (row) => row && typeof row === 'object' && 'operationResult' in row && 'personNumberOnDevice' in row && 'deviceTitle' in row,
    )
  );
}

export function publishDeviceResults(results: PersonAndDeviceOperationResult[]): void {
  listeners.forEach((listener) => listener(results));
}

export function subscribeDeviceResults(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
