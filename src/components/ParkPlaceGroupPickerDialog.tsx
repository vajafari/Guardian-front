import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listParkPlaceGroups, type ParkPlaceGroupGridRow } from '../api/parkPlaceGroupService';
import { listParkings } from '../api/parkingService';
import { GridView } from './GridView';
import { Alert, Button, Dialog, Spinner } from './ui';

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
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={960} overlayClassName="overflow-y-auto"
      className="max-w-[calc(100vw-1rem)]" contentLabel={title}>
      <h4 className="mb-4 pe-10">{title}</h4>
      {loading && <div className="flex justify-center py-4" aria-busy="true"><Spinner size={24} /></div>}
      {failed && (
        <Alert type="danger" className="mb-3">
          <div className="flex items-center justify-between gap-3" role="alert">
            {t('parkPlaceGroups.loadError')}
            <Button type="button" size="xs" onClick={reload}>{t('persons.retry')}</Button>
          </div>
        </Alert>
      )}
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
        toolbar={(
          <label className="grid-view-control">
            <input type="checkbox" className="grid-view-checkbox" checked={selectedOnly}
              onChange={(event) => setSelectedOnly(event.target.checked)} />
            {t('cars.parkPlaceGroupPicker.selectedOnly')}
          </label>
        )}
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="button" variant="solid" disabled={loading || failed} onClick={() => onConfirm([...selection])}>
          {t('common.confirmTitle')}
        </Button>
      </div>
    </Dialog>
  );
}
