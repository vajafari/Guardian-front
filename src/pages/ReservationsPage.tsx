import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineCheck, HiOutlinePlus, HiOutlineX } from 'react-icons/hi';
import { approveReservation, cancelReservation, rejectReservation, searchReservations } from '../api/reservationService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { ReservationError, type ReservationFullInfo, type ReservationStatus } from '../types/reservation';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import type { BuildingSpace } from '../types/buildingSpace';
import { Alert, Button, Card, Dialog, Input, Spinner } from '../components/ui';
import { ReservationFormDialog } from '../components/ReservationFormDialog';
import { useDateFormat } from '../hooks/useDateFormat';
import { NativeSelect } from '../components/NativeSelect';
import { SearchableSelect } from '../components/SearchableSelect';
import { formatMoney } from '../utils/money';

const STATUSES: ReservationStatus[] = [1, 2, 3, 4, 5, 6];

type ReasonAction = { kind: 'reject' | 'cancel'; reservation: ReservationFullInfo };

export function ReservationsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [rows, setRows] = useState<ReservationFullInfo[]>([]);
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
  const [spaceFilter, setSpaceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'danger'; text: string } | null>(null);

  const [reasonAction, setReasonAction] = useState<ReasonAction | null>(null);
  const [reason, setReason] = useState('');
  const [isActing, setIsActing] = useState(false);
  const [reasonError, setReasonError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await searchReservations({
        buildingSpaceIds: spaceFilter ? [spaceFilter] : undefined,
        statuses: statusFilter ? [Number(statusFilter) as ReservationStatus] : undefined,
      });
      setRows(result.sort((a, b) => b.startDateTime.localeCompare(a.startDateTime)));
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    searchBuildingSpaces({ spaceNatures: [2] }).then((result) => setSpaces(result.filter((space) => space.isReservable)));
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceFilter, statusFilter]);

  // Failed device syncs open the central DeviceResultsDialog; here we only confirm the action itself.
  const showDeviceResults = (_results: PersonAndDeviceOperationResult[], doneKey: string) => {
    setFeedback({ type: 'success', text: t(doneKey) });
  };

  const errorText = (err: unknown) => t(`reservations.errors.${err instanceof ReservationError ? err.code : 'unknown'}`);

  const approve = async (reservation: ReservationFullInfo) => {
    setFeedback(null);
    try {
      showDeviceResults(await approveReservation(reservation.id), 'reservations.approved');
      load();
    } catch (err) {
      setFeedback({ type: 'danger', text: errorText(err) });
    }
  };

  const openReason = (kind: ReasonAction['kind'], reservation: ReservationFullInfo) => {
    setReasonAction({ kind, reservation });
    setReason('');
    setReasonError(null);
  };

  const confirmReason = async () => {
    if (!reasonAction) return;
    setIsActing(true);
    setReasonError(null);
    try {
      if (reasonAction.kind === 'reject') {
        await rejectReservation(reasonAction.reservation.id, reason);
        setFeedback({ type: 'success', text: t('reservations.rejected') });
      } else {
        showDeviceResults(await cancelReservation(reasonAction.reservation.id, reason.trim() || null), 'reservations.cancelled');
      }
      setReasonAction(null);
      load();
    } catch (err) {
      setReasonError(errorText(err));
    } finally {
      setIsActing(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('reservations.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
          {t('reservations.addButton')}
        </Button>
      </div>

      <div className="flex gap-3 mb-4">
        <SearchableSelect
          value={spaceFilter}
          onChange={(value) => setSpaceFilter(value)}
        >
          <option value="">{t('reservations.allSpaces')}</option>
          {spaces.map((space) => (
            <option key={space.id} value={space.id}>
              {space.title}
            </option>
          ))}
        </SearchableSelect>
        <NativeSelect value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="">{t('reservations.allStatuses')}</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`reservations.statuses.${status}`)}
            </option>
          ))}
        </NativeSelect>
      </div>

      {feedback && (
        <Alert type={feedback.type} className="mb-3">
          {feedback.text}
        </Alert>
      )}

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : hasError ? (
        <Alert type="danger">{t('reservations.loadError')}</Alert>
      ) : rows.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('reservations.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                {['space', 'reserver', 'unit', 'start', 'end', 'slotCount', 'amount', 'status', 'source'].map((key) => (
                  <th key={key} className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t(`reservations.columns.${key}`)}
                  </th>
                ))}
                <th className="py-2 px-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                  <td className="py-2 px-3">{row.buildingSpaceTitle}</td>
                  <td className="py-2 px-3">{row.reserverFullName}</td>
                  <td className="py-2 px-3">{row.buildingUnitTitle}</td>
                  <td className="py-2 px-3">{formatDateTime(row.startDateTime)}</td>
                  <td className="py-2 px-3">{formatDateTime(row.endDateTime)}</td>
                  <td className="py-2 px-3">{row.slotCount}</td>
                  <td className="py-2 px-3">{formatMoney(row.amount)}</td>
                  <td className="py-2 px-3">{t(`reservations.statuses.${row.status}`)}</td>
                  <td className="py-2 px-3">{t(`reservations.sources.${row.requestSource}`)}</td>
                  <td className="py-2 px-3 text-end">
                    <div className="flex items-center justify-end gap-1">
                      {row.status === 1 && <Button variant="plain" size="xs" icon={<HiOutlineCheck />} onClick={() => approve(row)} />}
                      {row.status === 1 && <Button variant="plain" size="xs" icon={<HiOutlineX />} onClick={() => openReason('reject', row)} />}
                      {(row.status === 1 || row.status === 2) && <Button variant="plain" size="xs" icon={<HiOutlineBan />} onClick={() => openReason('cancel', row)} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ReservationFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSaved={(results) => {
          showDeviceResults(results, 'reservations.created');
          load();
        }}
      />

      <Dialog isOpen={!!reasonAction} onClose={() => setReasonAction(null)} onRequestClose={() => setReasonAction(null)} width={440}>
        <h4 className="mb-3">{reasonAction ? t(`reservations.${reasonAction.kind}Title`) : ''}</h4>
        {reasonError && (
          <Alert type="danger" className="mb-3">
            {reasonError}
          </Alert>
        )}
        <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t(reasonAction?.kind === 'reject' ? 'reservations.rejectReasonRequired' : 'reservations.cancelReasonOptional')} />
        <div className="flex justify-end gap-2 mt-4">
          <Button onClick={() => setReasonAction(null)} disabled={isActing}>
            {t('common.cancel')}
          </Button>
          <Button variant="solid" loading={isActing} onClick={confirmReason}>
            {t('reservations.confirm')}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
