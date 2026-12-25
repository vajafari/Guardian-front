import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlinePlus } from 'react-icons/hi';
import { cancelMyReservation, searchMyReservations } from '../api/reservationService';
import { ReservationError, type ReservationFullInfo, type ReservationStatus } from '../types/reservation';
import { Alert, Button, Card, Dialog, Input, Spinner } from '../components/ui';
import { MyReservationFormDialog } from '../components/MyReservationFormDialog';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useDateFormat } from '../hooks/useDateFormat';
import { formatMoney } from '../utils/money';

export function MyReservationsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { canEdit } = useMenuAccess();
  const canEditReservations = canEdit(menuCodesForPath('/my-reservations'));
  const [rows, setRows] = useState<ReservationFullInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  const [cancelling, setCancelling] = useState<ReservationFullInfo | null>(null);
  const [reason, setReason] = useState('');
  const [isActing, setIsActing] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = async () => {
    try {
      const result = await searchMyReservations({});
      setHasError(false);
      setRows(result.sort((a, b) => b.startDateTime.localeCompare(a.startDateTime)));
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmCancel = async () => {
    if (!canEditReservations || !cancelling) return;
    setIsActing(true);
    setCancelError(null);
    try {
      await cancelMyReservation(cancelling.id, reason.trim() || null);
      setCancelling(null);
      setFeedback({ type: 'success', text: t('myReservations.cancelled') });
      load();
    } catch (err) {
      setCancelError(t(`reservations.errors.${err instanceof ReservationError ? err.code : 'unknown'}`));
    } finally {
      setIsActing(false);
    }
  };

  const handleSaved = (status: ReservationStatus) => {
    setFeedback({ type: status === 1 ? 'info' : 'success', text: t(status === 1 ? 'myReservations.requestPending' : 'myReservations.confirmed') });
    load();
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('myReservations.title')}</h1>
        {canEditReservations && (
          <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
            {t('myReservations.addButton')}
          </Button>
        )}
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
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('myReservations.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                {['space', 'unit', 'start', 'end', 'slotCount', 'amount', 'status'].map((key) => (
                  <th key={key} className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t(`reservations.columns.${key}`)}
                  </th>
                ))}
                {canEditReservations && <th className="py-2 px-3" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                  <td className="py-2 px-3">{row.buildingSpaceTitle}</td>
                  <td className="py-2 px-3">{row.buildingUnitTitle}</td>
                  <td className="py-2 px-3">{formatDateTime(row.startDateTime)}</td>
                  <td className="py-2 px-3">{formatDateTime(row.endDateTime)}</td>
                  <td className="py-2 px-3">{row.slotCount}</td>
                  <td className="py-2 px-3">{formatMoney(row.amount)}</td>
                  <td className="py-2 px-3">
                    {t(`reservations.statuses.${row.status}`)}
                    {row.status === 3 && row.rejectReason ? ` — ${row.rejectReason}` : ''}
                  </td>
                  {canEditReservations && (
                    <td className="py-2 px-3 text-end">
                      {(row.status === 1 || row.status === 2) && (
                        <Button
                          variant="plain"
                          size="xs"
                          icon={<HiOutlineBan />}
                          aria-label={t('reservations.cancelTitle')}
                          title={t('reservations.cancelTitle')}
                          onClick={() => {
                            setCancelling(row);
                            setReason('');
                            setCancelError(null);
                          }}
                        />
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <MyReservationFormDialog isOpen={canEditReservations && isFormOpen} onClose={() => setIsFormOpen(false)} onSaved={handleSaved} />

      <Dialog isOpen={canEditReservations && !!cancelling} onClose={() => setCancelling(null)} onRequestClose={() => setCancelling(null)} width={440}>
        <h4 className="mb-3">{t('reservations.cancelTitle')}</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{t('myReservations.cancelHint')}</p>
        {cancelError && (
          <Alert type="danger" className="mb-3">
            {cancelError}
          </Alert>
        )}
        <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('reservations.cancelReasonOptional')} />
        <div className="flex justify-end gap-2 mt-4">
          <Button onClick={() => setCancelling(null)} disabled={isActing}>
            {t('common.cancel')}
          </Button>
          <Button variant="solid" loading={isActing} onClick={confirmCancel}>
            {t('reservations.confirm')}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
