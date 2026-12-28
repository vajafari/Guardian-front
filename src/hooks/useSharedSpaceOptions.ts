import { useEffect, useState } from 'react';
import { searchBuildings } from '../api/buildingService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import type { SearchableSelectOption } from '../components/SearchableSelect';
import type { BuildingSpace } from '../types/buildingSpace';

/**
 * The active shared spaces that a manager may reserve or register members in, each with its building: the spaces of the
 * common building are offered next to those of the towers.
 */
export function useSharedSpaceOptions(usage: keyof Pick<BuildingSpace, 'isReservable' | 'isMembershipEnabled'>): SearchableSelectOption[] {
  const [options, setOptions] = useState<SearchableSelectOption[]>([]);

  useEffect(() => {
    Promise.all([searchBuildingSpaces({ spaceNatures: [2], isActive: true }), searchBuildings()]).then(([spaces, buildings]) => {
      setOptions(spaces.filter((space) => space[usage]).map((space) => ({
        value: space.id, label: space.title, description: buildings.find((building) => building.id === space.buildingId)?.title,
      })));
    });
  }, [usage]);

  return options;
}
