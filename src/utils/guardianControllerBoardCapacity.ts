import type { GuardianControllerBoardCapacity } from '../types/guardianControllerBoard';

/** Default numbering in the standalone C3 forms. The designer uses the board model catalogue. */
export const GUARDIAN_C3_CAPACITY: GuardianControllerBoardCapacity = {
  doorCount: 2,
  relayCount: 4,
  ioPortCount: 4,
  wiegandCount: 4,
};

/** No "first unused number" endpoint exists server-side for these port types — compute it from what's already on the board. */
export function firstUnusedPortNumber(existingNumbers: number[], capacity: number): number | null {
  for (let n = 1; n <= capacity; n++) {
    if (!existingNumbers.includes(n)) return n;
  }
  return null;
}
