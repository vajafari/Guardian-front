import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft } from 'react-icons/hi';
import { getMySurveyResult, searchMySurveys } from '../api/surveyService';
import { SurveyError, type SurveyResidentItem, type SurveyStatistics } from '../types/survey';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { SurveyStatisticsView } from '../components/SurveyStatisticsView';
import { useDateFormat } from '../hooks/useDateFormat';

/** The result of a survey for a resident who may see it: the same statistics as the manager's, without the text answers. */
export function MySurveyResultPage() {
  const { surveyId = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDate } = useDateFormat();
  const [statistics, setStatistics] = useState<SurveyStatistics | null>(null);
  const [item, setItem] = useState<SurveyResidentItem | null | undefined>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([getMySurveyResult(surveyId), searchMySurveys()])
      .then(([result, items]) => {
        if (!isCurrent) return;
        setStatistics(result);
        setItem(items.find((row) => row.surveyId === surveyId) ?? null);
      })
      .catch((err) => { if (isCurrent) setError(t(`surveys.errors.${err instanceof SurveyError ? err.code : 'unknown'}`)); });
    return () => { isCurrent = false; };
  }, [surveyId, t]);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button type="button" variant="plain" size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} onClick={() => navigate('/my-surveys')}>
          {t('mySurveys.back')}
        </Button>
        <h1 className="min-w-0 break-words">{item?.title ?? t('mySurveys.resultTitle')}</h1>
      </div>

      {error ? (
        <Alert type="danger">{error}</Alert>
      ) : !statistics || item === undefined ? (
        <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
      ) : !item ? (
        <Alert type="danger">{t('surveys.errors.not-found')}</Alert>
      ) : (
        <>
          <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
            {t('mySurveys.period', { start: formatDate(item.startDate), end: formatDate(item.endDate) })}
          </p>
          <SurveyStatisticsView statistics={statistics} survey={{ ...item, status: 2 }} mode="resident" />
        </>
      )}
    </Card>
  );
}
