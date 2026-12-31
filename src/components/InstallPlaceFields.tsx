import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchBuildingsWithFloors } from '../api/buildingService';
import type { InstallPlace } from '../types/building';
import type { BuildingFullInfo } from '../types/buildingFloor';
import { SearchableSelect } from './SearchableSelect';
import { FormItem } from './ui';

interface InstallPlaceFieldsProps {
  /** Start of the ids of the two fields: `device` gives `deviceBuilding` and `deviceFloor`. */
  idPrefix: string;
  value: InstallPlace;
  onChange: (place: InstallPlace) => void;
  /** The device is saved, so only its floor can still change. */
  isBuildingFixed: boolean;
  /** Shown under the building. */
  buildingNote: string;
}

/**
 * Where a board, a reader device or a camera is installed, as two items of a form grid: the building, whose users see the device, and
 * its floor when that is known. The component reads the buildings with their floors itself.
 */
export function InstallPlaceFields({ idPrefix, value, onChange, isBuildingFixed, buildingNote }: InstallPlaceFieldsProps) {
  const { t } = useTranslation();
  const [buildings, setBuildings] = useState<BuildingFullInfo[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    searchBuildingsWithFloors().then((result) => {
      if (!active) return;
      setBuildings(result);
      setStatus('ready');
    }).catch(() => {
      if (active) setStatus('failed');
    });
    return () => { active = false; };
  }, [attempt]);

  const retry = () => {
    setStatus('loading');
    setAttempt((current) => current + 1);
  };
  const floors = buildings.find((building) => building.id === value.buildingId)?.floorsFullInfo ?? [];
  // A floor belongs to one building, so it goes away with its building.
  const changeBuilding = (buildingId: string) => {
    if (buildingId !== value.buildingId) onChange({ buildingId, buildingFloorId: null });
  };

  return (
    <>
      <FormItem label={t('installPlace.building')} htmlFor={`${idPrefix}Building`} asterisk>
        <SearchableSelect id={`${idPrefix}Building`} value={value.buildingId} onChange={changeBuilding} loading={status === 'loading'} required
          disabled={isBuildingFixed} options={buildings.map(({ id, title }) => ({ value: id, label: title }))} />
        {status === 'failed' && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
            <span>{t('installPlace.loadError')}</span>
            <button className="text-primary underline" type="button" onClick={retry}>{t('devices.retry')}</button>
          </div>
        )}
      </FormItem>
      <p className="text-xs @sm:col-span-2">{buildingNote}</p>
      <FormItem label={t('installPlace.floor')} htmlFor={`${idPrefix}Floor`}>
        <SearchableSelect id={`${idPrefix}Floor`} value={value.buildingFloorId ?? ''} loading={status === 'loading'} disabled={!floors.length}
          onChange={(floorId) => onChange({ ...value, buildingFloorId: floorId || null })}
          options={floors.map(({ id, title }) => ({ value: id, label: title }))} />
      </FormItem>
    </>
  );
}
