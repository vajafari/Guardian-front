/** How many doors a board of the model C3 has. The door form counts with it; the board designer reads the number from the board model. */
export const GUARDIAN_C3_DOOR_COUNT = 4;

/** The first number that no door of the board has, or null when all of them are in use. The server has no endpoint for it. */
export function firstUnusedPortNumber(existingNumbers: number[], capacity: number): number | null {
  for (let n = 1; n <= capacity; n++) {
    if (!existingNumbers.includes(n)) return n;
  }
  return null;
}
