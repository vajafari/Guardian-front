import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchBuildings } from '../api/buildingService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { SearchableSelect } from '../components/SearchableSelect';
import { SpaceRsvSettingsForm, type SpaceRsvSettingsKind } from '../components/SpaceRsvSettingsForm';
import { Alert, Card, FormItem } from '../components/ui';
import type { BuildingSpace } from '../types/buildingSpace';

type SettingsSpace = { space: BuildingSpace; label: string };
type SpaceList = { status: 'loading' | 'error' } | { status: 'ready'; spaces: SettingsSpace[] };

export function SpaceRsvSettingsPage({ kind }: { kind: SpaceRsvSettingsKind }) {
  const { t } = useTranslation();
  const [spaceList, setSpaceList] = useState<SpaceList>({ status: 'loading' });
  const [spaceId, setSpaceId] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([searchBuildingSpaces({ spaceNatures: [2] }), searchBuildings()])
      .then(([spaces, buildings]) => {
        if (!active) return;
        const buildingTitles = new Map(buildings.map(({ id, title }) => [id, title]));
        const eligibleSpaces = spaces
          .filter((space) => kind === 'reservation' ? space.isReservable : space.isMembershipEnabled)
          .map((space) => ({
            space,
            label: [space.title, buildingTitles.get(space.buildingId)].filter(Boolean).join(' — '),
          }))
          .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
        setSpaceList({ status: 'ready', spaces: eligibleSpaces });
      })
      .catch(() => {
        if (active) setSpaceList({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [kind]);

  const spaces = spaceList.status === 'ready' ? spaceList.spaces : [];
  const selectedSpace = spaces.find(({ space }) => space.id === spaceId)?.space;

  return (
    <Card>
      <h1 className="mb-4">{t(`menu.${kind}Settings`)}</h1>
      {spaceList.status === 'loading' && <p role="status">{t('rsvSettings.loading')}</p>}
      {spaceList.status === 'error' && <Alert type="danger">{t('buildingSpaces.loadError')}</Alert>}
      {spaceList.status === 'ready' && (spaces.length ? (
        <FormItem className="max-w-lg" label={t('rsvSettings.space')} htmlFor="rsvSettingsSpace">
          <SearchableSelect id="rsvSettingsSpace" value={spaceId} onChange={setSpaceId}>
            <option value="">{t('rsvSettings.chooseSpace')}</option>
            {spaces.map(({ space, label }) => <option key={space.id} value={space.id}>{label}</option>)}
          </SearchableSelect>
        </FormItem>
      ) : <p className="text-sm text-gray-500 dark:text-gray-400">{t(`rsvSettings.${kind}.noSpaces`)}</p>)}
      {selectedSpace && (
        <div className="border-t border-gray-200 pt-4 dark:border-gray-700">
          <SpaceRsvSettingsForm key={selectedSpace.id} space={selectedSpace} kind={kind} />
        </div>
      )}
    </Card>
  );
}
