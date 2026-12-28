import { httpClient } from './httpClient';
import { ELEVATOR_ENDPOINTS } from './config';
import type { ElevatorFloorFullInfo } from '../types/elevator';

/**
 * The floors of one elevator, by floor number, with the units and spaces each is given to. Read through `Elevator/SearchFullInfo`:
 * `ElevatorFloor/SearchFullInfo` takes a filter only and never sends those lists, while the floor's «manage units / spaces»
 * dialogs start from them and save a full replacement — read from there, they opened empty and a save cleared the floor.
 */
export async function searchElevatorFloorsByElevator(elevatorId: string): Promise<ElevatorFloorFullInfo[]> {
  const { data } = await httpClient.post<{ elevatorFloorsFullInfo?: ElevatorFloorFullInfo[] }[]>(ELEVATOR_ENDPOINTS.searchFullInfo, {
    filter: { ids: [elevatorId] },
    includeElevatorFloorsFullInfo: true,
    includeBuildingUnitElevatorFloorsFullInfo: true,
    includeBuildingSpaceElevatorFloorsFullInfo: true,
  });
  return (data[0]?.elevatorFloorsFullInfo ?? []).toSorted((a, b) => a.actualFloorNumber - b.actualFloorNumber);
}
