import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listParkPlaceGroups, type ParkPlaceGroupGridRow } from '../api/parkPlaceGroupService';
import { listParkings } from '../api/parkingService';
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
}

interface PickerData {
  revision: number;
  rows: ParkPlaceGroupPickerRow[] | null;
  parkings: { label: string; value: string }[];
}

async function loadRows(): Promise<Omit<PickerData, 'revision'>> {
  const [groups, parkings] = await Promise.all([listParkPlaceGroups(), listParkings()]);
  const parkingTitles = new Map(parkings.map((parking) => [parking.id, parking.title]));
  return {
    rows: groups.map((group) => ({
      Id: group.id,
      ParkingId: group.parkingId,
      Title: group.title,
      SimultaneousCarCount: group.simultaneousCarCount,
      Priority: group.priority,
      ParkingTitle: parkingTitles.get(group.parkingId) ?? '—',
    })),
    parkings: [...new Set(parkings.map((parking) => parking.title))].map((title) => ({ label: title, value: title })),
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
            filter: { type: 'select', options: current?.parkings ?? [] },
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
