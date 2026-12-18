import { useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiStar } from 'react-icons/hi';
import { HiOutlineChatBubbleLeftEllipsis, HiOutlineTableCells } from 'react-icons/hi2';
import { Alert } from './ui';
import KitButton from './ui/Button';
import { useDateFormat } from '../hooks/useDateFormat';
import { dayNumberToIso, isoToDayNumber, todayIsoDate } from '../utils/dateTime';
import {
  SURVEY_LIMITS,
  type SurveyOptionStatistics,
  type SurveyQuestionStatistics,
  type SurveyState,
  type SurveyStatistics,
  type SurveyStatus,
} from '../types/survey';

/** The parts of a survey the statistics need around the numbers. */
export interface SurveyStatisticsSurvey {
  startDate: string;
  endDate: string;
  state: SurveyState;
  status: SurveyStatus;
  isAnonymous: boolean;
}

interface SurveyStatisticsViewProps {
  statistics: SurveyStatistics;
  survey: SurveyStatisticsSurvey;
  /** The manager sees the units without a user and opens the text answers; a resident sees neither. */
  mode: 'manager' | 'resident';
  onShowTextAnswers?: (question: SurveyQuestionStatistics) => void;
}

function percentOf(part: number, whole: number) {
  return whole > 0 ? Math.round((part * 1000) / whole) / 10 : 0;
}

/** One labelled bar: the label, the bar on a light track, then the count and the percent in text (so colour is never the only cue). */
function Meter({ label, count, percent, isTop }: { label: string; count: number; percent: number; isTop?: boolean }) {
  const { t } = useTranslation();
  return (
    <li className="grid grid-cols-[minmax(6rem,14rem)_1fr_auto] items-center gap-3 text-sm max-sm:grid-cols-[1fr_auto]">
      <span className={`min-w-0 break-words ${isTop ? 'font-semibold text-gray-900 dark:text-gray-100' : 'text-gray-700 dark:text-gray-300'}`}>{label}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-primary-subtle max-sm:order-3 max-sm:col-span-2" aria-hidden>
        <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      </span>
      <span className="whitespace-nowrap text-end tabular-nums text-gray-700 dark:text-gray-300">
        {t('surveys.statistics.countAndPercent', { count, percent })}
      </span>
    </li>
  );
}

function MeterList({ options, labelOf }: { options: SurveyOptionStatistics[]; labelOf: (option: SurveyOptionStatistics) => string }) {
  const top = Math.max(0, ...options.map((option) => option.count));
  return (
    <ul className="space-y-2.5">
      {options.map((option, index) => (
        <Meter key={option.surveyQuestionOptionId ?? `${option.numberValue}-${index}`} label={labelOf(option)} count={option.count}
          percent={option.percent} isTop={top > 0 && option.count === top} />
      ))}
    </ul>
  );
}

/** The average of a rating as a hero number with five stars filled to it. */
function RatingAverage({ average }: { average: number }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-4">
      <div className="text-4xl font-bold tabular-nums text-gray-900 dark:text-gray-100">{average.toFixed(1)}</div>
      <div>
        <div className="flex" aria-hidden>
          {Array.from({ length: SURVEY_LIMITS.ratingMax }, (_, index) => {
            const fill = Math.max(0, Math.min(1, average - index));
            return (
              <span key={index} className="relative text-xl text-gray-300 dark:text-gray-600">
                <HiStar />
                <span className="absolute inset-y-0 start-0 overflow-hidden text-primary" style={{ width: `${fill * 100}%` }}><HiStar /></span>
              </span>
            );
          })}
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400">{t('surveys.statistics.averageOutOf', { max: SURVEY_LIMITS.ratingMax })}</div>
      </div>
    </div>
  );
}

/**
 * The cumulative number of answers per day from the start day to today (or the end day), as a filled line; a crosshair and a
 * tooltip give the day, the answers of that day and the total so far. A table of the same rows sits behind a toggle.
 */
function DailyParticipationChart({ statistics, survey }: { statistics: SurveyStatistics; survey: SurveyStatisticsSurvey }) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const first = isoToDayNumber(survey.startDate);
  const lastDay = isoToDayNumber(survey.endDate < todayIsoDate() ? survey.endDate : todayIsoDate());
  if (first === null || lastDay === null || lastDay < first) {
    return <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t('surveys.statistics.notStartedYet')}</p>;
  }
  const byDay = new Map(statistics.dailyParticipations.map((row) => [row.date, row]));
  const days: { iso: string; count: number; cumulative: number }[] = [];
  let cumulative = 0;
  for (let day = first; day <= lastDay; day++) {
    const iso = dayNumberToIso(day);
    const row = byDay.get(iso);
    if (row) cumulative = row.cumulativeCount;
    days.push({ iso, count: row?.count ?? 0, cumulative });
  }
  const max = Math.max(1, ...days.map((day) => day.cumulative));
  // An even top (2, 4, … 10, then tens) keeps the middle grid line on a whole number.
  const step = max <= 10 ? 2 : 10;
  const niceMax = Math.ceil(max / step) * step;
  const xOf = (index: number) => (days.length === 1 ? 500 : (index / (days.length - 1)) * 1000);
  const yOf = (value: number) => 196 - (value / niceMax) * 188;
  const line = days.map((day, index) => `${index ? 'L' : 'M'}${xOf(index).toFixed(1)},${yOf(day.cumulative).toFixed(1)}`).join(' ');
  const area = `${line} L${xOf(days.length - 1).toFixed(1)},196 L${xOf(0).toFixed(1)},196 Z`;
  const hovered = hover === null ? null : days[hover];

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    setHover(days.length === 1 ? 0 : Math.round(ratio * (days.length - 1)));
  };

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <KitButton type="button" size="xs" variant="plain" icon={<HiOutlineTableCells />} onClick={() => setShowTable((value) => !value)}
          aria-pressed={showTable}>
          {t(showTable ? 'surveys.statistics.showChart' : 'surveys.statistics.showTable')}
        </KitButton>
      </div>
      {showTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white dark:bg-gray-800">
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th className="px-3 py-2 text-start font-semibold text-gray-500">{t('surveys.statistics.day')}</th>
                <th className="px-3 py-2 text-end font-semibold text-gray-500">{t('surveys.statistics.dayAnswers')}</th>
                <th className="px-3 py-2 text-end font-semibold text-gray-500">{t('surveys.statistics.totalAnswers')}</th>
              </tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <tr key={day.iso} className="border-b border-gray-100 last:border-0 dark:border-gray-800">
                  <td className="px-3 py-1.5">{formatDate(day.iso)}</td>
                  <td className="px-3 py-1.5 text-end tabular-nums">{day.count}</td>
                  <td className="px-3 py-1.5 text-end tabular-nums">{day.cumulative}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div dir="ltr" className="flex gap-2">
          <div className="flex h-48 flex-col justify-between py-0.5 text-end text-xs tabular-nums text-gray-400" aria-hidden>
            <span>{niceMax}</span>
            <span>{Math.round(niceMax / 2)}</span>
            <span>0</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-48 touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)}
              role="img" aria-label={t('surveys.statistics.chartLabel', { total: days[days.length - 1].cumulative, days: days.length })}>
              <svg viewBox="0 0 1000 200" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                {[0, 0.5, 1].map((part) => (
                  <line key={part} x1="0" x2="1000" y1={yOf(niceMax * part)} y2={yOf(niceMax * part)}
                    className="stroke-gray-200 dark:stroke-gray-700" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                ))}
                {days.length > 1 && <path d={area} className="fill-primary" fillOpacity="0.12" />}
                {days.length > 1 && (
                  <path d={line} fill="none" className="stroke-primary" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                )}
              </svg>
              {(days.length === 1 || hovered) && (() => {
                const index = hovered ? (hover as number) : 0;
                const day = days[index];
                const left = `${xOf(index) / 10}%`;
                const top = `${(yOf(day.cumulative) / 200) * 100}%`;
                return (
                  <>
                    {hovered && <span className="pointer-events-none absolute inset-y-0 w-px bg-gray-300 dark:bg-gray-600" style={{ left }} />}
                    <span className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary dark:border-gray-800"
                      style={{ left, top }} />
                  </>
                );
              })()}
              {hovered && (
                <div className="pointer-events-none absolute top-1 z-10 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-md dark:border-gray-700 dark:bg-gray-800"
                  style={xOf(hover as number) > 600 ? { right: `${100 - xOf(hover as number) / 10 + 1}%` } : { left: `${xOf(hover as number) / 10 + 1}%` }}>
                  <div className="mb-1 font-semibold text-gray-900 dark:text-gray-100">{formatDate(hovered.iso)}</div>
                  <div className="whitespace-nowrap text-gray-600 dark:text-gray-300">{t('surveys.statistics.tooltipDay', { count: hovered.count })}</div>
                  <div className="whitespace-nowrap text-gray-600 dark:text-gray-300">{t('surveys.statistics.tooltipTotal', { count: hovered.cumulative })}</div>
                </div>
              )}
            </div>
            <div className="mt-1 flex justify-between text-xs text-gray-400">
              <span>{formatDate(days[0].iso)}</span>
              {days.length > 1 && <span>{formatDate(days[days.length - 1].iso)}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiTile({ label, value, detail, children }: { label: string; value: string; detail?: string; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
      <div className="text-sm text-gray-500 dark:text-gray-400">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-gray-100">{value}</div>
      {detail && <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{detail}</div>}
      {children}
    </div>
  );
}

/**
 * The statistics of a survey: participation tiles, the daily participation chart and one card per question — yes / no, the
 * options and the 1-5 distribution as labelled bars, the average of a rating as a hero number, and the count of text answers.
 */
export function SurveyStatisticsView({ statistics, survey, mode, onShowTextAnswers }: SurveyStatisticsViewProps) {
  const { t } = useTranslation();
  const participation = percentOf(statistics.participantCount, statistics.eligibleCount);
  const today = todayIsoDate();
  const todayNumber = isoToDayNumber(today) ?? 0;
  const endNumber = isoToDayNumber(survey.endDate) ?? 0;
  const startNumber = isoToDayNumber(survey.startDate) ?? 0;
  const isRunning = survey.state === 3;
  const daysLeft = endNumber - todayNumber + 1;
  const timeValue = isRunning
    ? daysLeft <= 1 ? t('surveys.statistics.lastDay') : t('surveys.statistics.daysValue', { count: daysLeft })
    : survey.state === 2 ? t('surveys.statistics.startsIn', { count: startNumber - todayNumber }) : t('surveys.statistics.ended');
  const hasAnswers = statistics.participantCount > 0 && !statistics.isHiddenForSmallGroup;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label={t('surveys.statistics.participation')} value={t('surveys.percent', { value: participation })}
          detail={t('surveys.statistics.participantsOfEligible', { count: statistics.participantCount, total: statistics.eligibleCount })}>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary-subtle" aria-hidden>
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, participation)}%` }} />
          </div>
        </KpiTile>
        <KpiTile label={t('surveys.statistics.participants')} value={String(statistics.participantCount)}
          detail={t('surveys.statistics.placesAnswered')} />
        <KpiTile label={t('surveys.statistics.eligible')} value={String(statistics.eligibleCount)}
          detail={t('surveys.statistics.eligibleHint')} />
        {mode === 'manager' && isRunning ? (
          <KpiTile label={t('surveys.statistics.noUser')} value={String(statistics.noUserCount)} detail={t('surveys.statistics.noUserHint')} />
        ) : (
          <KpiTile label={t('surveys.statistics.time')} value={timeValue} />
        )}
      </div>
      {mode === 'manager' && isRunning && (
        <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">{t('surveys.statistics.timeLine', { value: timeValue })}</p>
      )}

      <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
        <h2 className="mb-3 text-base font-semibold">{t('surveys.statistics.daily')}</h2>
        {statistics.isHiddenForSmallGroup
          ? <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t('surveys.statistics.hiddenShort')}</p>
          : <DailyParticipationChart statistics={statistics} survey={survey} />}
      </section>

      {statistics.isHiddenForSmallGroup && (
        <Alert type="info">{t('surveys.statistics.hiddenSmallGroup', { count: SURVEY_LIMITS.anonymousMinGroupSize })}</Alert>
      )}
      {!statistics.isHiddenForSmallGroup && statistics.participantCount === 0 && (
        <Alert type="info">{t('surveys.statistics.noAnswersYet')}</Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {[...statistics.questions].sort((first, second) => first.sortOrder - second.sortOrder).map((question, index) => (
          <section key={question.surveyQuestionId} className="min-w-0 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <div className="mb-3 flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-sm font-semibold text-primary tabular-nums">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-base font-semibold text-gray-900 dark:text-gray-100">{question.title}</h3>
                <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {t(`surveys.form.questionTypes.${question.questionType}`)}
                  {hasAnswers && ` · ${t('surveys.statistics.answeredCount', { count: question.answeredCount })}`}
                </div>
              </div>
            </div>

            {!hasAnswers ? (
              <p className="text-sm text-gray-400">{t('surveys.statistics.noAnswers')}</p>
            ) : question.questionType === 5 ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  <HiOutlineChatBubbleLeftEllipsis className="me-1 inline text-lg text-primary" aria-hidden />
                  {t('surveys.statistics.textAnswerCount', { count: question.textAnswerCount })}
                </p>
                {mode === 'manager' && onShowTextAnswers && question.textAnswerCount > 0 && (
                  <KitButton type="button" size="sm" onClick={() => onShowTextAnswers(question)}>{t('surveys.statistics.showTextAnswers')}</KitButton>
                )}
                {mode === 'resident' && <p className="w-full text-xs text-gray-400">{t('mySurveys.textAnswersHidden')}</p>}
              </div>
            ) : (
              <>
                {question.questionType === 4 && question.average !== null && (
                  <div className="mb-4"><RatingAverage average={question.average} /></div>
                )}
                <MeterList
                  options={question.questionType === 4 ? [...question.options].sort((first, second) => (second.numberValue ?? 0) - (first.numberValue ?? 0)) : question.options}
                  labelOf={(option) => question.questionType === 1
                    ? t(option.numberValue === SURVEY_LIMITS.yesValue ? 'common.yes' : 'common.no')
                    : question.questionType === 4
                      ? t('surveys.statistics.ratingLabel', { value: option.numberValue })
                      : option.title ?? ''} />
                {question.questionType === 3 && <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{t('surveys.statistics.multiNote')}</p>}
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
