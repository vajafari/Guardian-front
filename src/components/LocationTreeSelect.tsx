import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { buildLocationTree, type LocationBranch, type LocationTreeNode } from '../utils/locationHierarchy';
import { CheckTree, type CheckTreeNode } from './CheckTree';

const toNode = ({ location, children }: LocationBranch<LocationTreeNode>): CheckTreeNode => ({
  id: location.id,
  label: location.title,
  children: children.map(toNode),
});

interface LocationTreeSelectProps {
  id?: string;
  label?: string;
  locations: readonly LocationTreeNode[];
  selectedIds: readonly string[];
  onChange: (selected: string[]) => void;
  /** Shows the chosen locations without changing them; the tree can still be searched and opened. */
  readOnly?: boolean;
}

/** Locations chosen on their hierarchy: the app's one checkbox tree (`CheckTree`). */
export function LocationTreeSelect({ id = 'userGroupLocations', label, locations, selectedIds, onChange, readOnly }: LocationTreeSelectProps) {
  const { t } = useTranslation();
  const nodes = useMemo(() => buildLocationTree(locations).map(toNode), [locations]);
  return (
    <CheckTree id={id} label={label ?? t('userGroups.fields.locations')} nodes={nodes} selectedIds={selectedIds} onChange={onChange}
      readOnly={readOnly} emptyText={t('userGroups.noAccessOptions')} searchLabel={t('locations.searchLabel')} />
  );
}
