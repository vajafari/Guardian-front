import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineCheck, HiOutlineLockClosed } from 'react-icons/hi';
import { answerMySurvey, getMySurveyForAnswer, searchMySurveys } from '../api/surveyService';
import { SurveyError, surveyItemPlaceId, type SurveyForAnswer, type SurveyResidentItem } from '../types/survey';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SurveyAnswerForm } from '../components/SurveyAnswerForm';
import { draftsToAnswers, sortSurveyQuestions, validateSurveyAnswers, type SurveyAnswerDrafts } from '../utils/surveyAnswers';
import { useDateFormat } from '../hooks/useDateFormat';

/** The answer form of one survey for one unit or shop of the resident; an answer is final. */
export function MySurveyAnswerPage() {
  const { surveyId = '', placeId = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDate } = useDateFormat();
  const [survey, setSurvey] = useState<SurveyForAnswer | null>(null);
  const [item, setItem] = useState<SurveyResidentItem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<SurveyAnswerDrafts>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const errorText = (err: unknown) => t(`surveys.errors.${err instanceof SurveyError ? err.code : 'unknown'}`);

  useEffect(() => {
    let isCurrent = true;
    getMySurveyForAnswer(surveyId, placeId)
      .then((result) => { if (isCurrent) setSurvey(result); })
      .catch((err) => { if (isCurrent) setLoadError(errorText(err)); });
    searchMySurveys()
      .then((result) => { if (isCurrent) setItem(result.find((row) => row.surveyId === surveyId && surveyItemPlaceId(row) === placeId) ?? null); })
      .catch(() => undefined);
    return () => { isCurrent = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surveyId, placeId]);

  const questions = survey ? sortSurveyQuestions(survey.surveyQuestions ?? []) : [];
  // The summary line lives as long as a question is still red, so it goes away with the last fix.
  const bottomError = Object.keys(errors).length > 0 ? t('mySurveys.form.fixErrors') : sendError;

  const review = () => {
    const found = validateSurveyAnswers(questions, drafts, t);
    setErrors(found);
    setSendError(null);
    if (Object.keys(found).length > 0) {
      document.getElementById(`mySurvey-${Object.keys(found)[0]}-card`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setIsConfirming(true);
  };

  const send = async () => {
    setIsSending(true);
    try {
      await answerMySurvey(surveyId, placeId, draftsToAnswers(questions, drafts));
      navigate('/my-surveys', { replace: true, state: { notice: t('mySurveys.form.sent', { title: survey?.title }) } });
    } catch (err) {
      setIsConfirming(false);
      setSendError(errorText(err));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Card bodyClass="@container">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button type="button" variant="plain" size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} onClick={() => navigate('/my-surveys')}>
          {t('mySurveys.back')}
        </Button>
        <h1 className="min-w-0 break-words">{survey?.title ?? t('mySurveys.form.title')}</h1>
      </div>

      {loadError ? (
        <Alert type="danger">{loadError}</Alert>
      ) : !survey ? (
        <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="text-sm text-gray-600 dark:text-gray-300">
            {item && <div>{t('mySurveys.form.forPlace', { place: [item.buildingTitle, item.placeTitle].filter(Boolean).join(' · ') })}</div>}
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('mySurveys.period', { start: formatDate(survey.startDate), end: formatDate(survey.endDate) })}</div>
            {survey.description && <p className="mt-2 whitespace-pre-line">{survey.description}</p>}
          </div>
          <Alert type="info" showIcon>
            {survey.isAnonymous
              ? <span className="inline-flex items-center gap-1"><HiOutlineLockClosed aria-hidden />{t('mySurveys.form.anonymousNotice')}</span>
              : t('mySurveys.form.namedNotice')}
          </Alert>

          <SurveyAnswerForm questions={questions} drafts={drafts} errors={errors} isAnonymous={survey.isAnonymous} idPrefix="mySurvey"
            onChange={(questionId, draft) => {
              setDrafts((current) => ({ ...current, [questionId]: draft }));
              setErrors((current) => {
                if (!current[questionId]) return current;
                const next = { ...current };
                delete next[questionId];
                return next;
              });
            }} />

          <div className="sticky bottom-0 z-10 bg-white pb-2 pt-2 dark:bg-gray-800">
            {bottomError && <Alert type="danger" showIcon className="mb-2">{bottomError}</Alert>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="me-auto text-xs text-gray-500 dark:text-gray-400">{t('mySurveys.form.finalHint')}</span>
              <Button type="button" onClick={() => navigate('/my-surveys')} disabled={isSending}>{t('common.cancel')}</Button>
              <Button type="button" variant="solid" icon={<HiOutlineCheck />} onClick={review}>{t('mySurveys.form.submit')}</Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={isConfirming}
        title={t('mySurveys.form.confirmTitle')}
        message={t('mySurveys.form.confirmMessage')}
        confirmText={t('mySurveys.form.confirmButton')}
        isConfirming={isSending}
        onConfirm={send}
        onClose={() => setIsConfirming(false)}
      />
    </Card>
  );
}
