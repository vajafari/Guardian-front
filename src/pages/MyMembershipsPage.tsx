import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlinePlus } from 'react-icons/hi';
import { cancelMyMembership, searchMyMemberships } from '../api/membershipService';
import { MembershipError, type MembershipFullInfo, type MembershipStatus } from '../types/membership';
import { Alert, Button, Card, Dialog, Input, Spinner } from '../components/ui';
import { MyMembershipFormDialog } from '../components/MyMembershipFormDialog';
import { useDateFormat } from '../hooks/useDateFormat';
import { todayIsoDate } from '../utils/dateTime';
import { formatMoney } from '../utils/money';

export function MyMembershipsPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [rows, setRows] = useState<MembershipFullInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  const [cancelling, setCancelling] = useState<MembershipFullInfo | null>(null);
  const [reason, setReason] = useState('');
  const [isActing, setIsActing] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = async () => {
    try {
      const result = await searchMyMemberships({});
      setHasError(false);
      setRows(result.sort((a, b) => b.startDate.localeCompare(a.startDate)));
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
    if (!cancelling) return;
    setIsActing(true);
    setCancelError(null);
    try {
      await cancelMyMembership(cancelling.id, reason.trim() || null);
      setCancelling(null);
      setFeedback({ type: 'success', text: t('myMemberships.cancelled') });
      load();
    } catch (err) {
      setCancelError(t(`memberships.errors.${err instanceof MembershipError ? err.code : 'unknown'}`));
    } finally {
      setIsActing(false);
    }
  };

  const handleSaved = (status: MembershipStatus) => {
    setFeedback({ type: status === 1 ? 'info' : 'success', text: t(status === 1 ? 'myMemberships.requestPending' : 'myMemberships.confirmed') });
    load();
  };

  const todayText = todayIsoDate();

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('myMemberships.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
          {t('myMemberships.addButton')}
        </Button>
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
        <Alert type="danger">{t('memberships.loadError')}</Alert>
      ) : rows.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('myMemberships.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                {['space', 'plan', 'person', 'unit', 'start', 'end', 'traffic', 'price', 'status'].map((key) => (
                  <th key={key} className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t(`memberships.columns.${key}`)}
                  </th>
                ))}
                <th className="py-2 px-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                  <td className="py-2 px-3">{row.buildingSpaceTitle}</td>
                  <td className="py-2 px-3">{row.membershipPlanTitle}</td>
                  <td className="py-2 px-3">{row.personFullName}</td>
                  <td className="py-2 px-3">{row.buildingUnitTitle}</td>
                  <td className="py-2 px-3">{formatDate(row.startDate)}</td>
                  <td className="py-2 px-3">{formatDate(row.endDate)}</td>
                  <td className="py-2 px-3">
                    {row.trafficCount === null ? '—' : `${row.usedTrafficCount ?? 0} / ${row.trafficCount} (${t('myMemberships.remaining')}: ${row.remainingTrafficCount ?? 0})`}
                  </td>
                  <td className="py-2 px-3">{formatMoney(row.price)}</td>
                  <td className="py-2 px-3">
                    {t(`memberships.statuses.${row.status}`)}
                    {row.status === 3 && row.rejectReason ? ` — ${row.rejectReason}` : ''}
                  </td>
                  <td className="py-2 px-3 text-end">
                    {(row.status === 1 || row.status === 2) && row.startDate > todayText && (
                      <Button
                        variant="plain"
                        size="xs"
                        icon={<HiOutlineBan />}
                        onClick={() => {
                          setCancelling(row);
                          setReason('');
                          setCancelError(null);
                        }}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <MyMembershipFormDialog isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} onSaved={handleSaved} />

      <Dialog isOpen={!!cancelling} onClose={() => setCancelling(null)} onRequestClose={() => setCancelling(null)} width={440}>
        <h4 className="mb-3">{t('memberships.cancelTitle')}</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{t('myMemberships.cancelHint')}</p>
        {cancelError && (
          <Alert type="danger" className="mb-3">
            {cancelError}
          </Alert>
        )}
        <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('memberships.cancelReasonOptional')} />
        <div className="flex justify-end gap-2 mt-4">
          <Button onClick={() => setCancelling(null)} disabled={isActing}>
            {t('common.cancel')}
          </Button>
          <Button variant="solid" loading={isActing} onClick={confirmCancel}>
            {t('memberships.confirm')}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
