import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlineChatAlt2 } from 'react-icons/hi';
import { searchMySurveys } from '../api/surveyService';
import { Button, Card } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';

/**
 * The surveys waiting for the current resident or owner: running, and nobody of the unit or shop has answered yet.
 * The card stays until every one of them is answered; a user without the «نظرسنجی‌های من» menu never sees it.
 */
function WaitingSurveysCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    searchMySurveys(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setCount(items.filter((item) => item.state === 3 && !item.isAnswered).length);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (count === 0) return null;
  return (
    <Card className="border-primary">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-2xl text-primary" aria-hidden>
          <HiOutlineChatAlt2 />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{t('dashboard.surveyCardTitle', { count })}</h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{t('dashboard.surveyCardText')}</p>
        </div>
        <Button type="button" variant="solid" size="sm" onClick={() => navigate('/my-surveys')}>{t('dashboard.surveyCardButton')}</Button>
      </div>
    </Card>
  );
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { canAccess } = useMenuAccess();

  return (
    <div className="space-y-4">
      {canAccess([11001]) && <WaitingSurveysCard />}
      <Card>
        <h1>{t('dashboard.welcome')}</h1>
        <p className="mt-2 text-gray-500 dark:text-gray-400">{t('dashboard.description')}</p>
      </Card>
    </div>
  );
}
