import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { searchBuildings } from '../api/buildingService';
import { saveElevator } from '../api/elevatorService';
import { useFormTabs } from '../hooks/useFormTabs';
import type { Building } from '../types/building';
import { ElevatorError, type Elevator, type ElevatorErrorCode } from '../types/elevator';
import { withObjectName } from '../utils/objectTitle';
import { FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { SearchableSelect } from './SearchableSelect';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';

const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const ELEVATOR_TABS = ['details', 'floors'] as const;
const ERROR_TABS: Partial<Record<ElevatorErrorCode, typeof ELEVATOR_TABS[number]>> = {
  'missing-fields': 'details',
  'title-invalid': 'details',
  'building-not-found': 'details',
  'floors-invalid': 'floors',
  'floor-title-invalid': 'floors',
  'floor-number-must-be-unique': 'floors',
};
const FLOOR_COLUMNS = ['floorTitle', 'actualFloorNumber', 'hardwareFloorNumber', 'isAlwaysFree'] as const;

interface ElevatorFormDialogProps {
  isOpen: boolean;
  elevator: Elevator | null;
  onClose: () => void;
  onSaved: () => void;
}

/** A floor as it is typed: its numbers are the texts of their boxes. */
interface FloorRow {
  rowKey: string;
  /** Empty id: a new floor. A saved floor keeps its id, so the units, spaces and access groups that have it keep it. */
  id: string;
  title: string;
  actualFloorNumber: string;
  hardwareFloorNumber: string;
  isAlwaysFree: boolean;
}

const createNewFloor = (): FloorRow => ({
  rowKey: crypto.randomUUID(), id: EMPTY_ID, title: '', actualFloorNumber: '', hardwareFloorNumber: '', isAlwaysFree: false,
});

const isFilled = (floor: FloorRow) => !!floor.title.trim() && !!floor.actualFloorNumber && !!floor.hardwareFloorNumber;

/** The floors table lists floors by floor number (basements first), then by hardware number. */
const sortFloorRows = (rows: FloorRow[]) => rows.toSorted((a, b) => Number(a.actualFloorNumber) - Number(b.actualFloorNumber)
  || Number(a.hardwareFloorNumber) - Number(b.hardwareFloorNumber));

/** An elevator: its building, and its floors with the number of each one's button on the board. */
export function ElevatorFormDialog({ isOpen, elevator, onClose, onSaved }: ElevatorFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, ELEVATOR_TABS);
  const [title, setTitle] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [floorCount, setFloorCount] = useState('1');
  const [floorRows, setFloorRows] = useState<FloorRow[]>([]);
  // The row above the table, where the next floor is typed.
  const [newFloor, setNewFloor] = useState<FloorRow>(createNewFloor);
  const [buildings, setBuildings] = useState<Building[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ElevatorErrorCode | null>(null);

  const isEdit = elevator !== null;
  // A floor that is typed only in part stops the save, so it is not lost.
  const isNewFloorStarted = !!(newFloor.title || newFloor.actualFloorNumber || newFloor.hardwareFloorNumber);

  const reset = () => {
    tabs.setActiveTab('details');
    setTitle(elevator?.title ?? '');
    setBuildingId(elevator?.buildingId ?? '');
    setFloorCount(elevator ? String(elevator.floorCount) : '1');
    setFloorRows(sortFloorRows((elevator?.elevatorFloors ?? []).map((floor) => ({
      rowKey: floor.id,
      id: floor.id,
      title: floor.title,
      actualFloorNumber: String(floor.actualFloorNumber),
      hardwareFloorNumber: String(floor.hardwareFloorNumber),
      isAlwaysFree: floor.isAlwaysFree,
    }))));
    setNewFloor(createNewFloor());
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      searchBuildings().then(setBuildings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, elevator]);

  /** The floors with the one that is typed above the table, when it is complete. */
  const takeNewFloor = () => {
    if (!isFilled(newFloor)) return floorRows;
    const rows = sortFloorRows([...floorRows, newFloor]);
    setFloorRows(rows);
    setNewFloor(createNewFloor());
    return rows;
  };

  // Enter in the row above the table adds the floor; anywhere else in the form it saves.
  const addFloorOnEnter = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    if (!isFilled(newFloor)) return;
    takeNewFloor();
    document.getElementById('elevatorFloorTitle')?.focus();
  };

  const updateFloorRow = (rowKey: string, patch: Partial<FloorRow>) => {
    setFloorRows((rows) => rows.map((row) => (row.rowKey === rowKey ? { ...row, ...patch } : row)));
  };

  const removeFloorRow = (rowKey: string) => {
    setFloorRows((rows) => rows.filter((row) => row.rowKey !== rowKey));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveElevator({
        id: elevator?.id ?? crypto.randomUUID(),
        title,
        buildingId,
        floorCount: Number(floorCount),
        elevatorFloors: takeNewFloor().map((row) => ({
          id: row.id,
          title: row.title,
          actualFloorNumber: Number(row.actualFloorNumber),
          hardwareFloorNumber: Number(row.hardwareFloorNumber),
          isAlwaysFree: row.isAlwaysFree,
        })),
      }, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof ElevatorError ? err.code : 'unknown';
      setError(code);
      const tab = ERROR_TABS[code];
      if (tab) tabs.setActiveTab(tab);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(44rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? withObjectName(t('elevators.editTitle'), elevator?.title) : t('elevators.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(tab === 'details' ? 'elevators.formSections.details' : 'elevators.floors.title')} />
        <FormContainer size="sm" className="flex min-h-0 flex-1 flex-col">
          <FormTabPanel state={tabs} tab="details">
            <FormSection title={t('elevators.formSections.identity')}>
              <FormItem label={t('elevators.fields.title')} htmlFor="elevatorTitle" className="@sm:col-span-2" asterisk>
                <Input id="elevatorTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('elevators.fields.building')} htmlFor="elevatorBuilding" asterisk>
                <SearchableSelect id="elevatorBuilding" value={buildingId} onChange={setBuildingId} required>
                  <option value="">{t('elevators.chooseOption')}</option>
                  {buildings.map(({ id, title: buildingTitle }) => <option key={id} value={id}>{buildingTitle}</option>)}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('elevators.fields.floorCount')} htmlFor="elevatorFloorCount" asterisk>
                <Input id="elevatorFloorCount" type="number" min={1} value={floorCount}
                  onChange={(event) => setFloorCount(event.target.value)} required />
              </FormItem>
            </FormSection>
          </FormTabPanel>

          {/* Only the table scrolls: the row of a new floor stays in place above it. */}
          <FormTabPanel state={tabs} tab="floors" scroll={false}>
            <div className="@container flex h-full min-h-0 flex-col gap-3">
              <div className="grid shrink-0 grid-cols-2 items-end gap-2 @md:grid-cols-[1fr_1fr_1fr_auto] [&>.form-item]:mb-0 [&>.form-item]:min-w-0" onKeyDown={addFloorOnEnter}>
                <FormItem label={t('elevators.floors.floorTitle')} htmlFor="elevatorFloorTitle" className="@max-md:col-span-2">
                  <Input id="elevatorFloorTitle" value={newFloor.title} required={isNewFloorStarted}
                    onChange={(event) => setNewFloor({ ...newFloor, title: event.target.value })} />
                </FormItem>
                <FormItem label={t('elevators.floors.actualFloorNumber')} htmlFor="elevatorActualFloorNumber">
                  <Input id="elevatorActualFloorNumber" type="number" value={newFloor.actualFloorNumber} required={isNewFloorStarted}
                    onChange={(event) => setNewFloor({ ...newFloor, actualFloorNumber: event.target.value })} />
                </FormItem>
                <FormItem label={t('elevators.floors.hardwareFloorNumber')} htmlFor="elevatorHardwareFloorNumber">
                  <Input id="elevatorHardwareFloorNumber" type="number" value={newFloor.hardwareFloorNumber} required={isNewFloorStarted}
                    onChange={(event) => setNewFloor({ ...newFloor, hardwareFloorNumber: event.target.value })} />
                </FormItem>
                <Button type="button" size="sm" className="@max-md:col-span-2" icon={<HiOutlinePlus />} disabled={!isFilled(newFloor)} onClick={takeNewFloor}>
                  {t('common.add')}
                </Button>
              </div>

              <p className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                {t('elevators.floors.definedCount', { count: floorRows.length, total: Number(floorCount) })}
                {' '}
                {t('elevators.floors.alwaysFreeHint')}
              </p>

              {floorRows.length > 0 ? (
                <div role="region" aria-label={t('elevators.floors.title')} tabIndex={0}
                  className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-gray-200 focus-visible:outline-2 focus-visible:outline-primary dark:border-gray-700">
                  <table className="w-full min-w-[34rem] text-sm">
                    <thead className="sticky top-0 z-10 bg-gray-50 text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                      <tr>
                        {FLOOR_COLUMNS.map((column) => (
                          <th key={column} scope="col" className="px-2 py-2 text-start whitespace-nowrap">{t(`elevators.floors.${column}`)}</th>
                        ))}
                        <th scope="col" className="w-10 px-2 py-2"><span className="sr-only">{t('common.delete')}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {floorRows.map((row) => (
                        <tr key={row.rowKey} className="border-b border-gray-100 last:border-0 dark:border-gray-700">
                          <td className="px-2 py-1">
                            <Input value={row.title} aria-label={t('elevators.floors.floorTitle')} required
                              onChange={(event) => updateFloorRow(row.rowKey, { title: event.target.value })} />
                          </td>
                          <td className="px-2 py-1">
                            <Input type="number" value={row.actualFloorNumber} aria-label={t('elevators.floors.actualFloorNumber')} required
                              onChange={(event) => updateFloorRow(row.rowKey, { actualFloorNumber: event.target.value })} />
                          </td>
                          <td className="px-2 py-1">
                            <Input type="number" value={row.hardwareFloorNumber} aria-label={t('elevators.floors.hardwareFloorNumber')} required
                              onChange={(event) => updateFloorRow(row.rowKey, { hardwareFloorNumber: event.target.value })} />
                          </td>
                          <td className="px-2 py-1 text-center">
                            <input type="checkbox" className="accent-primary" checked={row.isAlwaysFree}
                              aria-label={`${t('elevators.floors.isAlwaysFree')} ${row.title}`}
                              onChange={(event) => updateFloorRow(row.rowKey, { isAlwaysFree: event.target.checked })} />
                          </td>
                          <td className="px-2 py-1 text-end">
                            <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                              aria-label={`${t('common.delete')} ${row.title}`} onClick={() => removeFloorRow(row.rowKey)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('elevators.floors.empty')}</p>
              )}
            </div>
          </FormTabPanel>

        </FormContainer>

        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`elevators.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>{t(isSubmitting ? 'elevators.saving' : 'elevators.save')}</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
