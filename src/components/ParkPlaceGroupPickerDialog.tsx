import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listParkPlaceGroups, type ParkPlaceGroupGridRow } from '../api/parkPlaceGroupService';
import { listParkings } from '../api/parkingService';
import type { ParkingFullInfo } from '../types/parking';
import { buildingOfFilter, parkingFilter } from '../utils/recordFilters';
import { GridView } from './GridView';
import { PickerDialog, PickerSelectedOnly } from './PickerDialog';

interface ParkPlaceGroupPickerDialogProps {
  /** The groups already chosen: shown ticked when the dialog opens. */
  selectedIds: readonly string[];
  onClose: () => void;
  onConfirm: (ids: string[]) => void;
}

interface ParkPlaceGroupPickerRow extends ParkPlaceGroupGridRow {
  ParkingTitle: string;
  BuildingId: string;
  BuildingTitle: string;
}

interface PickerData {
  revision: number;
  rows: ParkPlaceGroupPickerRow[] | null;
  parkings: ParkingFullInfo[];
}

async function loadRows(): Promise<Omit<PickerData, 'revision'>> {
  const [groups, parkings] = await Promise.all([listParkPlaceGroups(), listParkings()]);
  const parkingsById = new Map(parkings.map((parking) => [parking.id, parking]));
  return {
    rows: groups.map((group) => ({
      Id: group.id,
      ParkingId: group.parkingId,
      Title: group.title,
      SimultaneousCarCount: group.simultaneousCarCount,
      Priority: group.priority,
      ParkingTitle: parkingsById.get(group.parkingId)?.title ?? '—',
      BuildingId: parkingsById.get(group.parkingId)?.buildingId ?? '',
      BuildingTitle: parkingsById.get(group.parkingId)?.buildingTitle ?? '—',
    })),
    parkings,
  };
}

/** Multi-select grid of the park place groups (the car form's parking groups); changes apply only on confirm. */
export function ParkPlaceGroupPickerDialog({ selectedIds, onClose, onConfirm }: ParkPlaceGroupPickerDialogProps) {
  const { t } = useTranslation();
  const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set(selectedIds));
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<PickerData>();
  const current = data?.revision === revision ? data : undefined;
  const loading = !current;
  const failed = current?.rows === null;
  const title = t('cars.fields.parkPlaceGroups');

  useEffect(() => {
    let active = true;
    loadRows()
      .then((result) => active && setData({ revision, ...result }))
      .catch(() => active && setData({ revision, rows: null, parkings: [] }));
    return () => {
      active = false;
    };
  }, [revision]);

  const rows = current?.rows ?? [];
  const parkings = current?.parkings ?? [];
  const reload = () => setRevision((value) => value + 1);

  return (
    <PickerDialog title={title} hint={t('cars.parkPlaceGroupPicker.hint')} summary={t('common.selectedCount', { count: selection.size })}
      loading={loading} loadError={failed ? t('parkPlaceGroups.loadError') : null} onRetry={reload}
      onClose={onClose} onConfirm={() => onConfirm([...selection])}>
      <GridView<ParkPlaceGroupPickerRow>
        dataUrl="car-park-place-group-picker"
        localRows={selectedOnly ? rows.filter(({ Id }) => selection.has(Id)) : rows}
        onLocalRefresh={reload}
        profileKey="car-park-place-group-picker"
        rowKey={(row) => row.Id}
        defaultSort={[{ propertyName: 'Priority', direction: 'asc' }]}
        emptyText={t(loading ? 'persons.loading' : 'parkPlaceGroups.empty')}
        selection={{ selectedKeys: selection, onChange: setSelection }}
        columns={[
          { propertyName: 'Title', header: t('parkPlaceGroups.fields.title'), sortable: true, filterOperator: 'like' },
          {
            propertyName: 'ParkingTitle',
            header: t('parkPlaceGroups.fields.parking'),
            sortable: true,
            filter: parkingFilter(parkings),
          },
          {
            propertyName: 'BuildingTitle',
            header: t('parkings.fields.building'),
            sortable: true,
            filter: buildingOfFilter(parkings),
          },
          {
            propertyName: 'SimultaneousCarCount',
            header: t('parkPlaceGroups.fields.simultaneousCarCount'),
            sortable: true,
            filter: { type: 'numberRange' },
          },
          { propertyName: 'Priority', header: t('parkPlaceGroups.fields.priority'), sortable: true, filter: { type: 'numberRange' } },
        ]}
        toolbar={<PickerSelectedOnly checked={selectedOnly} onChange={setSelectedOnly} />}
      />
    </PickerDialog>
  );
}
