import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineCheck, HiOutlinePlus, HiOutlineX } from 'react-icons/hi';
import { approveMembership, cancelMembership, rejectMembership, searchMemberships } from '../api/membershipService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { MembershipError, type MembershipFullInfo, type MembershipStatus } from '../types/membership';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import type { BuildingSpace } from '../types/buildingSpace';
import { Alert, Button, Card, Dialog, Input, Spinner } from '../components/ui';
import { MembershipFormDialog } from '../components/MembershipFormDialog';
import { useDateFormat } from '../hooks/useDateFormat';
import { NativeSelect } from '../components/NativeSelect';
import { SearchableSelect } from '../components/SearchableSelect';
import { formatMoney } from '../utils/money';

const STATUSES: MembershipStatus[] = [1, 2, 3, 4, 5, 6, 7];

type ReasonAction = { kind: 'reject' | 'cancel'; membership: MembershipFullInfo };

export function MembershipsPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [rows, setRows] = useState<MembershipFullInfo[]>([]);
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
      const result = await searchMemberships({
        buildingSpaceIds: spaceFilter ? [spaceFilter] : undefined,
        statuses: statusFilter ? [Number(statusFilter) as MembershipStatus] : undefined,
      });
      setRows(result.sort((a, b) => b.startDate.localeCompare(a.startDate)));
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    searchBuildingSpaces({ spaceNatures: [2] }).then((result) => setSpaces(result.filter((space) => space.isMembershipEnabled)));
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceFilter, statusFilter]);

  // Failed device syncs open the central DeviceResultsDialog; here we only confirm the action itself.
  const showDeviceResults = (_results: PersonAndDeviceOperationResult[], doneKey: string) => {
    setFeedback({ type: 'success', text: t(doneKey) });
  };

  const errorText = (err: unknown) => t(`memberships.errors.${err instanceof MembershipError ? err.code : 'unknown'}`);

  const approve = async (membership: MembershipFullInfo) => {
    setFeedback(null);
    try {
      showDeviceResults(await approveMembership(membership.id), 'memberships.approved');
      load();
    } catch (err) {
      setFeedback({ type: 'danger', text: errorText(err) });
    }
  };

  const openReason = (kind: ReasonAction['kind'], membership: MembershipFullInfo) => {
    setReasonAction({ kind, membership });
    setReason('');
    setReasonError(null);
  };

  const confirmReason = async () => {
    if (!reasonAction) return;
    setIsActing(true);
    setReasonError(null);
    try {
      if (reasonAction.kind === 'reject') {
        await rejectMembership(reasonAction.membership.id, reason);
        setFeedback({ type: 'success', text: t('memberships.rejected') });
      } else {
        showDeviceResults(await cancelMembership(reasonAction.membership.id, reason.trim() || null), 'memberships.cancelled');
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
        <h1>{t('memberships.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
          {t('memberships.addButton')}
        </Button>
      </div>

      <div className="flex gap-3 mb-4">
        <SearchableSelect
          value={spaceFilter}
          onChange={(value) => setSpaceFilter(value)}
        >
          <option value="">{t('memberships.allSpaces')}</option>
          {spaces.map((space) => (
            <option key={space.id} value={space.id}>
              {space.title}
            </option>
          ))}
        </SearchableSelect>
        <NativeSelect value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="">{t('memberships.allStatuses')}</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`memberships.statuses.${status}`)}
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
        <Alert type="danger">{t('memberships.loadError')}</Alert>
      ) : rows.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('memberships.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                {['space', 'plan', 'person', 'unit', 'start', 'end', 'traffic', 'price', 'status', 'source'].map((key) => (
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
                    {row.trafficCount === null ? '—' : `${row.usedTrafficCount ?? 0} / ${row.trafficCount}`}
                  </td>
                  <td className="py-2 px-3">{formatMoney(row.price)}</td>
                  <td className="py-2 px-3">{t(`memberships.statuses.${row.status}`)}</td>
                  <td className="py-2 px-3">{t(`memberships.sources.${row.requestSource}`)}</td>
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

      <MembershipFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSaved={(results) => {
          showDeviceResults(results, 'memberships.created');
          load();
        }}
      />

      <Dialog isOpen={!!reasonAction} onClose={() => setReasonAction(null)} onRequestClose={() => setReasonAction(null)} width={440}>
        <h4 className="mb-3">{reasonAction ? t(`memberships.${reasonAction.kind}Title`) : ''}</h4>
        {reasonAction?.kind === 'cancel' && <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{t('memberships.cancelHint')}</p>}
        {reasonError && (
          <Alert type="danger" className="mb-3">
            {reasonError}
          </Alert>
        )}
        <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t(reasonAction?.kind === 'reject' ? 'memberships.rejectReasonRequired' : 'memberships.cancelReasonOptional')} />
        <div className="flex justify-end gap-2 mt-4">
          <Button onClick={() => setReasonAction(null)} disabled={isActing}>
            {t('common.cancel')}
          </Button>
          <Button variant="solid" loading={isActing} onClick={confirmReason}>
            {t('memberships.confirm')}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
