import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { saveElevator } from '../api/elevatorService';
import { searchBuildings } from '../api/buildingService';
import { listLocations } from '../api/locationService';
import { ElevatorError, type Elevator, type ElevatorErrorCode } from '../types/elevator';
import type { Building } from '../types/building';
import type { Location } from '../types/location';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { SearchableSelect } from './SearchableSelect';
import { withObjectName } from '../utils/objectTitle';

const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const TABS = ['details', 'floors'] as const;
type ElevatorTab = (typeof TABS)[number];
const SECTION_CLASS = 'min-w-0 rounded-xl border border-gray-200 px-4 pb-4 dark:border-gray-700';
const LEGEND_CLASS = 'px-2 text-sm font-semibold text-gray-900 dark:text-gray-100';
const FIELD_GRID_CLASS = 'grid min-w-0 gap-3 pt-2 @sm:grid-cols-2 [&>.form-item]:mb-0';

interface ElevatorFormDialogProps {
  isOpen: boolean;
  elevator: Elevator | null;
  onClose: () => void;
  onSaved: () => void;
}

interface FloorRow {
  id: string;
  title: string;
  actualFloorNumber: string;
  hardwareFloorNumber: string;
}

/** The floors table lists floors by floor number (basements first), then by hardware number. */
const sortFloorRows = (rows: FloorRow[]) => [...rows].sort((a, b) => Number(a.actualFloorNumber) - Number(b.actualFloorNumber)
  || Number(a.hardwareFloorNumber) - Number(b.hardwareFloorNumber));

export function ElevatorFormDialog({ isOpen, elevator, onClose, onSaved }: ElevatorFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const locationFieldId = `${titleId}-location`;
  const [formElement, setFormElement] = useState<HTMLFormElement | null>(null);
  const [activeTab, setActiveTab] = useState<ElevatorTab>('details');
  const [buildingId, setBuildingId] = useState('');
  const [title, setTitle] = useState('');
  const [floorCount, setFloorCount] = useState('1');
  const [locationId, setLocationId] = useState('');
  const [floorRows, setFloorRows] = useState<FloorRow[]>([]);

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);

  const [newFloorTitle, setNewFloorTitle] = useState('');
  const [newActualFloorNumber, setNewActualFloorNumber] = useState('');
  const [newHardwareFloorNumber, setNewHardwareFloorNumber] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ElevatorErrorCode | null>(null);

  const isEdit = elevator !== null;

  const reset = () => {
    setActiveTab('details');
    setBuildingId(elevator?.buildingId ?? '');
    setTitle(elevator?.title ?? '');
    setFloorCount(elevator ? String(elevator.floorCount) : '1');
    setLocationId(elevator?.locationId ?? '');
    setFloorRows(
      sortFloorRows(elevator?.elevatorFloors.map((floor) => ({
        id: floor.id,
        title: floor.title,
        actualFloorNumber: String(floor.actualFloorNumber),
        hardwareFloorNumber: String(floor.hardwareFloorNumber),
      })) ?? []),
    );
    setNewFloorTitle('');
    setNewActualFloorNumber('');
    setNewHardwareFloorNumber('');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([searchBuildings(), listLocations()]).then(([buildingsResult, locationsResult]) => {
        setBuildings(buildingsResult);
        setLocations(locationsResult);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, elevator]);

  const addFloorRow = () => {
    if (!newFloorTitle.trim() || !newActualFloorNumber || !newHardwareFloorNumber) return;
    setFloorRows((rows) => sortFloorRows([
      ...rows,
      {
        id: EMPTY_ID,
        title: newFloorTitle,
        actualFloorNumber: newActualFloorNumber,
        hardwareFloorNumber: newHardwareFloorNumber,
      },
    ]));
    setNewFloorTitle('');
    setNewActualFloorNumber('');
    setNewHardwareFloorNumber('');
  };

  const removeFloorRow = (index: number) => {
    setFloorRows((rows) => rows.filter((_, i) => i !== index));
  };

  const tabId = (tab: ElevatorTab) => `${titleId}-tab-${tab}`;
  const panelId = (tab: ElevatorTab) => `${titleId}-panel-${tab}`;

  const navigateTabs = (event: KeyboardEvent<HTMLButtonElement>, tab: ElevatorTab) => {
    let target: ElevatorTab;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        target = tab === 'details' ? 'floors' : 'details';
        break;
      case 'Home':
        target = 'details';
        break;
      case 'End':
        target = 'floors';
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveTab(target);
    document.getElementById(tabId(target))?.focus();
  };

  const revealInvalidField = (event: FormEvent<HTMLFormElement>) => {
    if (!(event.target instanceof HTMLElement)) return;
    const hiddenTab = activeTab === 'details' ? 'floors' : 'details';
    const panel = document.getElementById(panelId(hiddenTab));
    if (!panel?.contains(event.target)) return;
    event.preventDefault();
    setActiveTab(hiddenTab);
    requestAnimationFrame(() => {
      panel.querySelector<HTMLInputElement | HTMLSelectElement>('input:invalid, select:invalid')?.reportValidity();
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!locationId) {
      setError('missing-fields');
      setActiveTab('details');
      requestAnimationFrame(() => document.getElementById(locationFieldId)?.focus());
      return;
    }

    if (floorRows.length === 0) {
      setError('floors-invalid');
      setActiveTab('floors');
      return;
    }

    setIsSubmitting(true);

    const payload = {
      id: elevator?.id ?? crypto.randomUUID(),
      title,
      buildingId,
      floorCount: Number(floorCount),
      locationId,
      elevatorFloors: floorRows.map((row) => ({
        id: row.id,
        title: row.title,
        actualFloorNumber: Number(row.actualFloorNumber),
        hardwareFloorNumber: Number(row.hardwareFloorNumber),
      })),
    };

    try {
      await saveElevator(payload, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof ElevatorError ? err.code : 'unknown';
      setError(code);
      if (code === 'floors-invalid' || code === 'floor-title-invalid' || code === 'floor-number-must-be-unique') {
        setActiveTab('floors');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(44rem,calc(100dvh-2rem))] flex-col p-4 sm:my-6 sm:h-[min(44rem,calc(100dvh-3rem))] sm:p-6 [@media(max-height:560px)]:my-2 [@media(max-height:560px)]:h-[calc(100dvh-1rem)] [@media(max-height:560px)]:p-3">
      <h4 id={titleId} className="mb-2 shrink-0 pe-9 sm:mb-4">{(isEdit ? withObjectName(t('elevators.editTitle'), elevator?.title) : t('elevators.addTitle'))}</h4>
      <form ref={setFormElement} onSubmit={handleSubmit} onInvalid={revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <div role="tablist" aria-labelledby={titleId}
          className="mb-2 flex shrink-0 gap-1 border-b border-gray-200 sm:mb-4 dark:border-gray-700">
          {TABS.map((tab) => (
            <button key={tab} type="button" role="tab" id={tabId(tab)} aria-controls={panelId(tab)}
              aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1}
              className="rounded-t-md border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary aria-selected:border-primary aria-selected:text-primary dark:text-gray-300 dark:hover:bg-gray-700"
              onClick={() => setActiveTab(tab)} onKeyDown={(event) => navigateTabs(event, tab)}>
              {t(tab === 'details' ? 'elevators.formSections.details' : 'elevators.floors.title')}
            </button>
          ))}
        </div>

        <div id={panelId('details')} role="tabpanel" aria-labelledby={tabId('details')}
          hidden={activeTab !== 'details'} className="min-h-0 flex-1 overflow-y-auto pe-1">
          <FormContainer className="@container space-y-4">
            <fieldset className={SECTION_CLASS}>
              <legend className={LEGEND_CLASS}>{t('elevators.formSections.identity')}</legend>
              <div className={FIELD_GRID_CLASS}>
                <FormItem label={t('elevators.fields.title')} htmlFor="elevatorTitle" asterisk>
                  <Input id="elevatorTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
                </FormItem>
                <FormItem label={t('elevators.fields.building')} htmlFor="elevatorBuilding" asterisk>
                  <select id="elevatorBuilding" className="input" value={buildingId}
                    onChange={(event) => setBuildingId(event.target.value)} required>
                    <option value="">{t('elevators.chooseOption')}</option>
                    {buildings.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </FormItem>
              </div>
            </fieldset>

            <fieldset className={SECTION_CLASS}>
              <legend className={LEGEND_CLASS}>{t('elevators.formSections.access')}</legend>
              <div className={FIELD_GRID_CLASS}>
                {activeTab === 'details' && (
                  <FormItem label={t('elevators.fields.location')} htmlFor={locationFieldId} className="@sm:col-span-2" asterisk>
                    <SearchableSelect
                      id={locationFieldId}
                      value={locationId}
                      options={locations.map(({ id, title }) => ({ value: id, label: title }))}
                      onChange={(next) => {
                        setLocationId(next);
                        if (error === 'missing-fields') setError(null);
                      }}
                      placeholder={t('elevators.chooseOption')}
                      searchLabel={t('elevators.searchLocation')}
                      emptyText={t('locations.notFound')}
                      portalRoot={formElement}
                      invalid={error === 'missing-fields' && !locationId}
                    />
                  </FormItem>
                )}
              </div>
            </fieldset>
          </FormContainer>
        </div>

        <div id={panelId('floors')} role="tabpanel" aria-labelledby={tabId('floors')}
          hidden={activeTab !== 'floors'} className="min-h-0 flex-1 overflow-clip">
          <FormContainer size="sm"
            className="@container flex h-full min-h-0 flex-col gap-2 sm:gap-4 [&_.form-label]:mb-1 [@media(max-height:560px)]:[&_.form-label]:text-xs [@media(max-height:560px)]:[&_.input]:h-8 [@media(max-height:560px)]:[&_.input]:py-1">
            <fieldset className={`${SECTION_CLASS} shrink-0 max-sm:px-2 max-sm:pb-2`}>
              <legend className={LEGEND_CLASS}>{t('elevators.formSections.floorSettings')}</legend>
              <div className="grid min-w-0 grid-cols-2 gap-2 pt-1 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
                <FormItem label={t('elevators.fields.floorCount')} htmlFor="elevatorFloorCount" asterisk>
                  <Input id="elevatorFloorCount" type="number" min={1} value={floorCount}
                    onChange={(event) => setFloorCount(event.target.value)} required />
                </FormItem>
              </div>
            </fieldset>

            <section aria-labelledby={`${titleId}-floor-list`}
              className={`${SECTION_CLASS} flex min-h-0 flex-1 flex-col pt-2 max-sm:px-2 max-sm:pb-2`}>
              <div className="flex shrink-0 items-center justify-between gap-2">
                <h5 id={`${titleId}-floor-list`} className={LEGEND_CLASS}>{t('elevators.floors.title')}</h5>
                <Button type="button" size="xs" icon={<HiOutlinePlus />} onClick={addFloorRow}
                  disabled={!newFloorTitle.trim() || !newActualFloorNumber || !newHardwareFloorNumber}>
                  {t('common.add')}
                </Button>
              </div>
              <div className="grid shrink-0 grid-cols-3 items-end gap-2 pt-1 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
                <FormItem label={t('elevators.floors.floorTitle')} htmlFor="elevatorFloorTitle">
                  <Input id="elevatorFloorTitle" value={newFloorTitle}
                    onChange={(event) => setNewFloorTitle(event.target.value)} />
                </FormItem>
                <FormItem label={t('elevators.floors.actualFloorNumber')} htmlFor="elevatorActualFloorNumber">
                  <Input id="elevatorActualFloorNumber" type="number" value={newActualFloorNumber}
                    onChange={(event) => setNewActualFloorNumber(event.target.value)} />
                </FormItem>
                <FormItem label={t('elevators.floors.hardwareFloorNumber')} htmlFor="elevatorHardwareFloorNumber">
                  <Input id="elevatorHardwareFloorNumber" type="number" value={newHardwareFloorNumber}
                    onChange={(event) => setNewHardwareFloorNumber(event.target.value)} />
                </FormItem>
              </div>

              {floorRows.length > 0 ? (
                <div role="region" aria-label={t('elevators.floors.title')} tabIndex={0}
                  className="mt-2 min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-gray-200 focus-visible:outline-2 focus-visible:outline-primary dark:border-gray-700 sm:mt-4">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50 text-gray-600 dark:bg-gray-700 dark:text-gray-200 [@media(max-height:560px)]:text-xs [@media(max-height:560px)]:[&_th]:py-1">
                      <tr>
                        <th scope="col" className="px-2 py-2 text-start">{t('elevators.floors.floorTitle')}</th>
                        <th scope="col" className="px-2 py-2 text-start">{t('elevators.floors.actualFloorNumber')}</th>
                        <th scope="col" className="px-2 py-2 text-start">{t('elevators.floors.hardwareFloorNumber')}</th>
                        <th scope="col" className="px-2 py-2"><span className="sr-only">{t('common.delete')}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {floorRows.map((row, index) => (
                        <tr key={`${row.id}-${index}`} className="border-b border-gray-100 last:border-0 dark:border-gray-700">
                          <td className="px-2 py-1.5">{row.title}</td>
                          <td className="px-2 py-1.5">{row.actualFloorNumber}</td>
                          <td className="px-2 py-1.5">{row.hardwareFloorNumber}</td>
                          <td className="px-2 py-1.5 text-end">
                            <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                              aria-label={`${t('common.delete')} ${row.title}`} onClick={() => removeFloorRow(index)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">{t('elevators.floors.empty')}</p>
              )}
            </section>
          </FormContainer>
        </div>

        <div className="mt-2 shrink-0 border-t border-gray-200 pt-2 sm:mt-4 sm:pt-4 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`elevators.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
              {t(isSubmitting ? 'elevators.saving' : 'elevators.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
