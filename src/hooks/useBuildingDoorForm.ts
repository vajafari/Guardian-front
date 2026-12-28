import { useState } from 'react';
import { getBuildingDoorById } from '../api/buildingDoorService';
import type { BuildingDoor } from '../types/buildingDoor';

type DoorFormTab = 'details' | 'reader';

/** Opens the door form (`<BuildingDoorFormDialog {...doorForm.dialog} />`) for a new door, or for a saved one after reading it. */
export function useBuildingDoorForm() {
  const [form, setForm] = useState<{ isOpen: boolean; door: BuildingDoor | null; initialTab: DoorFormTab }>(
    { isOpen: false, door: null, initialTab: 'details' });
  const [error, setError] = useState<'not-found' | 'unknown' | null>(null);

  return {
    dialog: { ...form, onClose: () => setForm((current) => ({ ...current, isOpen: false })) },
    /** The door could not be opened: buildingDoors.errors.<code>. */
    error,
    openAdd: () => {
      setError(null);
      setForm({ isOpen: true, door: null, initialTab: 'details' });
    },
    openEdit: async (doorId: string, initialTab: DoorFormTab = 'details') => {
      setError(null);
      try {
        const door = await getBuildingDoorById(doorId);
        if (door) setForm({ isOpen: true, door, initialTab });
        else setError('not-found');
      } catch {
        setError('unknown');
      }
    },
  };
}
