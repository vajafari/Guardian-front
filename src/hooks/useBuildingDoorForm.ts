import { useState } from 'react';
import { getBuildingDoorById } from '../api/buildingDoorService';
import type { BuildingDoor } from '../types/buildingDoor';

/** Opens the door form (`<BuildingDoorFormDialog {...doorForm.dialog} />`) for a new door, or for a saved one after reading it. */
export function useBuildingDoorForm() {
  const [form, setForm] = useState<{ isOpen: boolean; door: BuildingDoor | null }>({ isOpen: false, door: null });
  const [error, setError] = useState<'not-found' | 'unknown' | null>(null);

  return {
    dialog: { ...form, onClose: () => setForm((current) => ({ ...current, isOpen: false })) },
    /** The door could not be opened: buildingDoors.errors.<code>. */
    error,
    openAdd: () => {
      setError(null);
      setForm({ isOpen: true, door: null });
    },
    openEdit: async (doorId: string) => {
      setError(null);
      try {
        const door = await getBuildingDoorById(doorId);
        if (door) setForm({ isOpen: true, door });
        else setError('not-found');
      } catch {
        setError('unknown');
      }
    },
  };
}
