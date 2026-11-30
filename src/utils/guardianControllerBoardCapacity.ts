/**
 * GuardianControllerBoardModelEnumeration — only "GuardianC3" is defined server-side today
 * (GuardianControllerComponent's board-capacity dict has a single entry), so this frontend
 * treats every Device whose DeviceType has producerNumber === PRODUCER_GUARDIAN as that one
 * model. Door/Relay/IoPort/Wiegand numbers are all 1..Count on a given board.
 */
export const GUARDIAN_C3_CAPACITY = {
  doorCount: 2,
  relayCount: 3,
  ioPortCount: 4,
  wiegandCount: 2,
};

/** No "first unused number" endpoint exists server-side for these port types — compute it from what's already on the board. */
export function firstUnusedPortNumber(existingNumbers: number[], capacity: number): number | null {
  for (let n = 1; n <= capacity; n++) {
    if (!existingNumbers.includes(n)) return n;
  }
  return null;
}
