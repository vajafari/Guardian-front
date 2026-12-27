import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { BuildingFullInfo } from '../types/buildingFloor';
import { buildBuildingView, type BuildingTreeLabels } from '../utils/buildingTreeView';
import { CheckTree, type CheckTreeNode } from './CheckTree';

/** What the tree shows of a unit's or a space's access level. */
interface Place {
  id: string;
  accessLevelId: string | null;
  accessLevelTitle?: string | null;
}

// The tree is not searched here (CheckTree searches its nodes), so the texts are not needed.
const NO_LABELS: BuildingTreeLabels = { building: () => '', floor: () => '', unit: () => '', space: () => '' };

/**
 * The units and spaces of an access level, chosen on the building tree: building → floor → units (each with the spaces it owns)
 * and the other spaces of the floor. A unit or space has one level, so the tree says beside each one which level it has now and
 * what the choice does to it. Floors and buildings without a unit or a space are left out.
 */
export function AccessLevelPlacesTree({ buildings, accessLevelId, selectedIds, onChange, failed }: {
  /** `null` while they are read. */
  buildings: readonly BuildingFullInfo[] | null;
  /** The level the form edits; `null` for a new one. */
  accessLevelId: string | null;
  selectedIds: readonly string[];
  onChange: (selected: string[]) => void;
  /** The buildings could not be read. */
  failed: boolean;
}) {
  const { t, i18n } = useTranslation();

  const nodes = useMemo(() => {
    const format = new Intl.NumberFormat(i18n.resolvedLanguage, { useGrouping: false });
    const selected = new Set(selectedIds);
    const levelText = (place: Place) => {
      if (!place.accessLevelId) return undefined;
      const isChosen = selected.has(place.id);
      if (place.accessLevelId === accessLevelId) return isChosen ? undefined : t('accessLevels.places.removed');
      return t(isChosen ? 'accessLevels.places.moved' : 'accessLevels.places.current', { title: place.accessLevelTitle });
    };
    const heading = (id: string, label: string, children: CheckTreeNode[], detail?: string): CheckTreeNode[] =>
      (children.length ? [{ id, label, detail, selectable: false, children }] : []);

    return (buildings ?? []).flatMap((building) => {
      const view = buildBuildingView(building, building, [], NO_LABELS);
      if (!view) return [];
      const spaceNodes = (spaces: typeof view.looseSpaces): CheckTreeNode[] => spaces.map((space) => ({
        id: space.id,
        label: t('buildings.tree.spaceLabel', { title: space.title, type: t(`buildingSpaces.spaceTypes.${space.spaceType}`) }),
        detail: levelText(space),
        children: [],
      }));
      return heading(building.id, building.title, [
        ...view.floors.flatMap(({ floor, units, spaces }) => heading(floor.id, floor.title, [
          ...units.map(({ unit, spaces: ownSpaces }): CheckTreeNode => ({
            id: unit.id,
            label: t('buildings.tree.unitNumber', { number: format.format(unit.title) }),
            detail: [t(`buildingUnits.unitTypes.${unit.unitType}`), levelText(unit)].filter(Boolean).join(' · '),
            children: spaceNodes(ownSpaces),
          })),
          ...spaceNodes(spaces),
        ], t('buildings.tree.floorNumber', { number: format.format(floor.floorActualNumber) }))),
        ...heading(`${building.id}-loose`, t('buildings.tree.spacesWithoutFloor'), spaceNodes(view.looseSpaces)),
      ], t('buildings.tree.buildingNumber', { number: format.format(building.buildingNumber) }));
    });
  }, [buildings, accessLevelId, selectedIds, t, i18n.resolvedLanguage]);

  return (
    <CheckTree id="accessLevelPlaces" label={t('accessLevels.places.label')} nodes={nodes} selectedIds={selectedIds} onChange={onChange}
      isLoading={buildings === null && !failed} emptyText={t(failed ? 'accessLevels.places.unreadable' : 'accessLevels.places.empty')}
      notice={failed ? t('accessLevels.places.loadError') : null} searchLabel={t('buildings.tree.searchLabel')} />
  );
}
