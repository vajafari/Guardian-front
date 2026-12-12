import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineCheck, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteCar, getCarsByPersonId, updatePersonCar } from '../api/carService';
import { CarError, type Car } from '../types/car';
import { CarFormDialog } from './CarFormDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { Alert, Button, Spinner } from './ui';
import { plateDisplayText } from '../utils/carPlate';

const sortCars = (cars: readonly Car[]) => [...cars].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.title.localeCompare(b.title));

/**
 * The person's cars as cards: add (for this person only), edit, turn on / off in place and delete; every change is saved at once.
 * A new person (`personId` null) has no saved cars yet: the changes go to `pendingCars`, saved after the person.
 * `canEdit`: the user may change cars (parking car menu); without it the cards are only shown.
 */
export function PersonCarsTab({ personId, personName, canEdit, pendingCars = [], onPendingCarsChange }: {
  personId: string | null;
  personName: string;
  canEdit: boolean;
  pendingCars?: Car[];
  onPendingCarsChange?: (cars: Car[]) => void;
}) {
  const { t } = useTranslation();
  const isPending = personId === null;
  const [savedCars, setSavedCars] = useState<Car[] | null>(null);
  const cars = isPending ? sortCars(pendingCars) : savedCars;
  const [loadFailed, setLoadFailed] = useState(false);
  const [dialogCar, setDialogCar] = useState<Car | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Car | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    if (personId === null) return;
    try {
      setSavedCars(sortCars(await getCarsByPersonId(personId)));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId]);

  const errorText = (err: unknown) => t(`cars.errors.${err instanceof CarError ? err.code : 'unknown'}`);

  const toggleActive = async (car: Car) => {
    if (togglingId) return;
    if (personId === null) {
      onPendingCarsChange?.(pendingCars.map((item) => (item.id === car.id ? { ...item, isActive: !item.isActive } : item)));
      return;
    }
    setActionError(null);
    setTogglingId(car.id);
    try {
      await updatePersonCar(personId, { ...car, isActive: !car.isActive, carParkPlaceGroups: car.carParkPlaceGroups ?? [] });
      await load();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setTogglingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    if (personId === null) {
      onPendingCarsChange?.(pendingCars.filter((car) => car.id !== deleting.id));
      setDeleting(null);
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCar(deleting.id);
      setDeleting(null);
      await load();
    } catch (err) {
      setDeleteError(errorText(err));
    } finally {
      setIsDeleting(false);
    }
  };

  if (loadFailed) {
    return (
      <Alert type="danger">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{t('persons.cars.loadError')}</span>
          <Button type="button" size="xs" onClick={load}>{t('persons.retry')}</Button>
        </div>
      </Alert>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">{t(!canEdit ? 'persons.cars.hintReadOnly' : isPending ? 'persons.cars.pendingHint' : 'persons.cars.hint')}</p>
        {canEdit && (
          <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setDialogCar(null)}>
            {t('persons.cars.add')}
          </Button>
        )}
      </div>

      {actionError && <Alert type="danger" className="mb-3">{actionError}</Alert>}

      {!cars ? (
        <div className="flex justify-center py-10"><Spinner size={28} /></div>
      ) : cars.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 py-10 text-center text-gray-500 dark:border-gray-600 dark:text-gray-400">
          {t('persons.cars.empty')}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cars.map((car) => (
            <li key={car.id}
              className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 ${car.isActive
                ? 'border-gray-200 dark:border-gray-600'
                : 'border-dashed border-gray-300 bg-gray-50 dark:border-gray-600 dark:bg-gray-900/40'}`}>
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold [overflow-wrap:anywhere]"><bdi>{car.title}</bdi></p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {[car.modelName, car.color].filter(Boolean).join(' · ') || t(`cars.plateTypes.${car.plateType}`)}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${car.isActive
                  ? 'bg-success-subtle text-success'
                  : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
                  {t(car.isActive ? 'persons.cars.active' : 'persons.cars.inactive')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-w-0 items-center rounded-md border-2 border-gray-800 bg-white px-3 py-1 font-semibold tracking-wide text-gray-900 dark:border-gray-300 dark:bg-gray-100"
                  title={t('cars.fields.plateString')}>
                  <bdi dir="ltr" className="[overflow-wrap:anywhere]">{plateDisplayText(car.plateString)}</bdi>
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400">{t(`cars.plateTypes.${car.plateType}`)}</span>
              </div>

              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                <dt className="text-gray-500 dark:text-gray-400">{t('cars.fields.tagNumber')}</dt>
                <dd className="[overflow-wrap:anywhere]">{car.tagNumber || '—'}</dd>
                <dt className="text-gray-500 dark:text-gray-400">{t('cars.fields.parkPlaceGroups')}</dt>
                <dd>{(car.carParkPlaceGroups ?? []).length}</dd>
                <dt className="text-gray-500 dark:text-gray-400">{t('cars.fields.autoOpenDoor')}</dt>
                <dd>{t(car.autoOpenDoor ? 'persons.detail.yes' : 'persons.detail.no')}</dd>
              </dl>

              {canEdit && (
                <div className="mt-auto flex flex-wrap gap-1 border-t border-gray-100 pt-2 dark:border-gray-700">
                  <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => setDialogCar(car)}>
                    {t('persons.cars.edit')}
                  </Button>
                  <Button type="button" variant="plain" size="xs" loading={togglingId === car.id}
                    icon={car.isActive ? <HiOutlineBan /> : <HiOutlineCheck />} onClick={() => toggleActive(car)}>
                    {t(car.isActive ? 'persons.cars.deactivate' : 'persons.cars.activate')}
                  </Button>
                  <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                    onClick={() => { setDeleteError(null); setDeleting(car); }}>
                    {t('common.delete')}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <CarFormDialog
        isOpen={dialogCar !== undefined}
        car={dialogCar ?? null}
        personId={personId}
        personDisplayName={personName}
        lockPerson
        save={isPending ? async (car, isEdit) => {
          onPendingCarsChange?.(isEdit ? pendingCars.map((item) => (item.id === car.id ? car : item)) : [...pendingCars, car]);
        } : undefined}
        onClose={() => setDialogCar(undefined)}
        onSaved={load}
      />
      <ConfirmDialog
        isOpen={deleting !== null}
        message={deleting ? t('cars.deleteConfirm', { title: deleting.title }) : undefined}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
