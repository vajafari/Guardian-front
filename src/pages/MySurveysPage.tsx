import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { HiOutlineChartBar, HiOutlineLockClosed, HiOutlinePencil } from 'react-icons/hi';
import { searchMySurveys } from '../api/surveyService';
import { surveyItemPlaceId, type SurveyResidentItem } from '../types/survey';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { SurveyStateBadge } from '../components/SurveyStateBadge';
import { useDateFormat } from '../hooks/useDateFormat';

/** A survey is waiting for this resident while it runs and nobody of the place has answered it. */
function isWaiting(item: SurveyResidentItem) {
  return item.state === 3 && !item.isAnswered;
}

/** The surveys of the units and shops of the current resident or owner: the ones waiting for an answer first. */
export function MySurveysPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { formatDate } = useDateFormat();
  const [items, setItems] = useState<SurveyResidentItem[] | null | undefined>();
  const [version, setVersion] = useState(0);
  const notice = (state as { notice?: string } | null)?.notice;

  useEffect(() => {
    const controller = new AbortController();
    searchMySurveys(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setItems(result); })
      .catch(() => { if (!controller.signal.aborted) setItems(null); });
    return () => controller.abort();
  }, [version]);

  const sorted = [...(items ?? [])].sort((first, second) =>
    Number(isWaiting(second)) - Number(isWaiting(first)) || second.startDate.localeCompare(first.startDate));
  const waitingCount = sorted.filter(isWaiting).length;

  return (
    <Card>
      <div className="mb-4">
        <h1>{t('mySurveys.title')}</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('mySurveys.subtitle')}</p>
      </div>

      {notice && <Alert type="success" showIcon className="mb-3">{notice}</Alert>}

      {items === undefined ? (
        <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
      ) : items === null ? (
        <Alert type="danger">
          <div className="flex items-center justify-between gap-4">
            {t('mySurveys.loadError')}
            <Button type="button" size="sm" onClick={() => { setItems(undefined); setVersion((value) => value + 1); }}>{t('surveys.retry')}</Button>
          </div>
        </Alert>
      ) : sorted.length === 0 ? (
        <p className="py-10 text-center text-gray-500 dark:text-gray-400">{t('mySurveys.empty')}</p>
      ) : (
        <>
          {waitingCount > 0 && <Alert type="info" showIcon className="mb-4">{t('mySurveys.waiting', { count: waitingCount })}</Alert>}
          <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {sorted.map((item) => {
              const waiting = isWaiting(item);
              return (
                <li key={`${item.surveyId}-${surveyItemPlaceId(item)}`}
                  className={`flex min-w-0 flex-col rounded-xl border p-4 ${waiting ? 'border-primary shadow-sm' : 'border-gray-200 dark:border-gray-700'}`}>
                  <div className="mb-2 flex flex-wrap items-start gap-2">
                    <h2 className="min-w-0 flex-1 break-words text-base font-semibold text-gray-900 dark:text-gray-100">{item.title}</h2>
                    <SurveyStateBadge state={item.state} status={2} />
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-300">{[item.buildingTitle, item.placeTitle].filter(Boolean).join(' · ')}</div>
                  <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {t('mySurveys.period', { start: formatDate(item.startDate), end: formatDate(item.endDate) })}
                  </div>
                  {item.description && <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-gray-600 dark:text-gray-300">{item.description}</p>}
                  {item.isAnonymous && (
                    <div className="mt-2 inline-flex items-center gap-1 self-start rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                      <HiOutlineLockClosed aria-hidden />{t('mySurveys.anonymousBadge')}
                    </div>
                  )}
                  {item.isAnswered && (
                    <p className="mt-2 text-sm text-success">
                      {item.isAnsweredByMe
                        ? t('mySurveys.answeredByMe', { date: formatDate(item.answeredAt) })
                        : t('mySurveys.answeredByOther', { name: item.answeredByPersonFullName ?? t('mySurveys.someoneElse'), date: formatDate(item.answeredAt) })}
                    </p>
                  )}
                  {!item.isAnswered && item.state === 4 && <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{t('mySurveys.missed')}</p>}
                  {!item.isAnswered && item.state === 2 && (
                    <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{t('mySurveys.startsOn', { date: formatDate(item.startDate) })}</p>
                  )}
                  <div className="mt-auto flex flex-wrap justify-end gap-2 pt-3">
                    {item.isResultVisible && (
                      <Button type="button" size="sm" icon={<HiOutlineChartBar />} onClick={() => navigate(`/my-surveys/${item.surveyId}/result`)}>
                        {t('mySurveys.result')}
                      </Button>
                    )}
                    {waiting && (
                      <Button type="button" size="sm" variant="solid" icon={<HiOutlinePencil />}
                        onClick={() => navigate(`/my-surveys/${item.surveyId}/${surveyItemPlaceId(item)}`)}>
                        {t('mySurveys.answer')}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}
