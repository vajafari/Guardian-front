import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getVisitorFormById, getVisitorFormFaceImage, getVisitorFormLog } from '../api/visitorFormService';
import { CARD, FACE, NO_IDENTIFICATION, VisitorFormError, type VisitorForm, type VisitorFormErrorCode, type VisitorFormLogRow } from '../types/visitorForm';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useDateFormat } from '../hooks/useDateFormat';
import { isolateLtr } from '../utils/dateTime';
import { visitorCarPlatesText, visitorIdentificationText, visitorPlaceTitle, visitorRecurrenceText } from '../utils/visitorForm';
import { Alert, Dialog, Spinner } from './ui';
import { VisitorFormStatusBadge } from './VisitorFormStatusBadge';

/** DetailedLogChangeDataFieldTypeEnumeration, the rows of a guest form. */
const LOG_PLACE = 60;
const LOG_START = 63;
const LOG_END = 64;
const LOG_RECURRENCE = 65;
const LOG_CANCEL = 67;
const LOG_APPROVE = 68;
const LOG_REJECT = 69;
const LOG_IDENTIFICATION = 70;
const LOG_CARD_RETURNED = 71;
const LOG_FACE_IMAGE = 72;
const LOG_CARS = 73;
const LOG_PARK_PLACE_GROUP = 74;

interface VisitorFormViewDialogProps {
  /** Id of the form to show; null keeps the dialog closed. */
  formId: string | null;
  /** The form itself, of the grid of a resident: they have no right to read a form by its id, and do not see its history. */
  residentForm?: VisitorForm | null;
  onClose: () => void;
}

/** Everything of a guest form, and for the staff its history: who registered it, what was changed later, and who approved, rejected or cancelled it. */
export function VisitorFormViewDialog({ formId, residentForm = null, onClose }: VisitorFormViewDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const { language, formatDate, formatDateTime } = useDateFormat();
  // Kept with the id it was read for, so another form never shows it.
  const [loaded, setLoaded] = useState<{ id: string; form?: VisitorForm; log?: VisitorFormLogRow[]; error?: VisitorFormErrorCode } | null>(null);

  useEffect(() => {
    if (!formId || residentForm) return;
    let isCurrent = true;
    Promise.all([getVisitorFormById(formId), getVisitorFormLog(formId)])
      .then(([form, log]) => isCurrent && setLoaded({ id: formId, form, log }))
      .catch((err) => isCurrent && setLoaded({ id: formId, error: err instanceof VisitorFormError ? err.code : 'load-failed' }));
    return () => {
      isCurrent = false;
      setLoaded(null);
    };
  }, [formId, residentForm]);

  const current = loaded?.id === formId ? loaded : null;
  const form = residentForm ?? current?.form;
  // A resident sees that the guest is known by the face, not the photo.
  const faceFormId = !residentForm && form?.identificationType === FACE ? form.id : null;
  const faceImage = useBlobUrl(useMemo(() => (faceFormId ? () => getVisitorFormFaceImage(faceFormId) : null), [faceFormId]));
  const person = (fullName: string | null, username: string | null) => fullName || username || '—';
  // A change without a user was made by a job of the system, such as the end of the resident's contract.
  const changedBy = (fullName: string | null, username: string | null) => fullName || username || t('visitorForms.history.system');

  // A resident sees that the card is back, not when and by whom.
  const cardState = ({ isCardReturned, cardReturnedAt, cardReturnedByPersonFullName, cardReturnedByUsername }: VisitorForm) => (
    isCardReturned && cardReturnedAt && !residentForm
      ? t('visitorForms.cardReturnedAt', { at: formatDateTime(cardReturnedAt), by: person(cardReturnedByPersonFullName, cardReturnedByUsername) })
      : t(`visitorForms.cardStates.${isCardReturned ? 'returned' : 'notReturned'}`));

  const fields: Array<{ label: string; value: string; isWide?: boolean }> = form ? [
    { label: t('visitorForms.fields.fullName'), value: form.fullName },
    { label: t('visitorForms.fields.place'), value: [form.buildingTitle, form.buildingFloorTitle, visitorPlaceTitle(t, form.buildingUnitId !== null, form.placeTitle)].filter(Boolean).join(' · ') },
    ...(form.isRecurring ? [
      { label: t('visitorForms.fields.recurringStartDate'), value: formatDate(form.recurringStartDate) },
      { label: t('visitorForms.fields.recurringEndDate'), value: formatDate(form.recurringEndDate) },
      {
        label: t('visitorForms.fields.recurrence'), isWide: true,
        value: visitorRecurrenceText(t, language, form.recurringWeekDays, form.recurringStartTime, form.recurringEndTime),
      },
    ] : [
      { label: t('visitorForms.fields.startDateTime'), value: formatDateTime(form.startDateTime) },
      { label: t('visitorForms.fields.endDateTime'), value: formatDateTime(form.endDateTime) },
    ]),
    { label: t('visitorForms.fields.mobileNumber'), value: form.mobileNumber || '—' },
    { label: t('visitorForms.fields.insertedBy'), value: person(form.insertedByPersonFullName, form.insertedByUsername) },
    ...(form.residentPersonId && !residentForm ? [{ label: t('visitorForms.fields.resident'), value: form.residentPersonFullName || '—' }] : []),
    ...(form.identificationType !== NO_IDENTIFICATION ? [{ label: t('visitorForms.fields.identificationType'), value: visitorIdentificationText(t, form) }] : []),
    ...(form.identificationType === CARD ? [{ label: t('visitorForms.fields.cardState'), value: cardState(form) }] : []),
    ...(form.carPlates ? [
      { label: t('visitorForms.fields.cars'), value: visitorCarPlatesText(t, form.carPlates) },
      { label: t('visitorForms.fields.parkPlaceGroup'), value: [form.parkPlaceGroupTitle, form.parkingTitle].filter(Boolean).join(' · ') || t('parkPlaceGroups.none') },
    ] : []),
    ...(form.reviewedAt ? [
      { label: t('visitorForms.fields.reviewedBy'), value: person(form.reviewedByPersonFullName, form.reviewedByUsername) },
      { label: t('visitorForms.fields.reviewedAt'), value: formatDateTime(form.reviewedAt) },
    ] : []),
    ...(form.status === 3 ? [{ label: t('visitorForms.fields.rejectReason'), value: form.rejectReason || '—', isWide: true }] : []),
    ...(form.status === 4 ? [{ label: t('visitorForms.fields.cancelReason'), value: form.cancelReason || '—', isWide: true }] : []),
    { label: t('visitorForms.fields.description'), value: form.description || '—', isWide: true },
  ] : [];

  const logValue = (fieldType: number, value: string | null, valueTitle: string | null): string => {
    if (fieldType === LOG_PLACE || fieldType === LOG_PARK_PLACE_GROUP) return valueTitle || '—';
    if (fieldType === LOG_CARS) return visitorCarPlatesText(t, value);
    if (!value) return fieldType === LOG_RECURRENCE ? t('visitorForms.history.notRecurring') : '—';
    if (fieldType === LOG_START || fieldType === LOG_END) return formatDateTime(value);
    if (fieldType === LOG_RECURRENCE) {
      const [weekDays, from, to] = value.split(';').map(Number);
      return visitorRecurrenceText(t, language, weekDays, from, to);
    }
    return value;
  };
  const logText = (row: VisitorFormLogRow): string => {
    if (row.fieldType === LOG_CANCEL) return t(row.description ? 'visitorForms.history.cancelledWithReason' : 'visitorForms.history.cancelled', { reason: row.description });
    if (row.fieldType === LOG_APPROVE) return t('visitorForms.history.approved');
    if (row.fieldType === LOG_REJECT) return t('visitorForms.history.rejected', { reason: row.description });
    if (row.fieldType === LOG_IDENTIFICATION) {
      return t('visitorForms.history.identification', {
        method: visitorIdentificationText(t, { identificationType: Number(row.newValue) as VisitorForm['identificationType'], identificationCardValue: row.description }),
      });
    }
    if (row.fieldType === LOG_FACE_IMAGE) return t('visitorForms.history.faceImageChanged');
    if (row.fieldType === LOG_CARD_RETURNED) return t('visitorForms.history.cardReturned', { number: isolateLtr(row.description ?? '') });
    return t('visitorForms.history.changed', {
      field: t(`visitorForms.history.fields.${row.fieldType}`),
      from: logValue(row.fieldType, row.prevValue, row.prevValueTitle), to: logValue(row.fieldType, row.newValue, row.newValueTitle),
    });
  };
  // One entry for each save with all that it changed. The rows of a save are written one after the other, so their times differ a little.
  const edits: VisitorFormLogRow[][] = [];
  for (const row of current?.log ?? []) {
    const last = edits.at(-1);
    const isSameSave = last && last[0].modifiedByUsername === row.modifiedByUsername && Math.abs(Date.parse(last[0].insertedAt) - Date.parse(row.insertedAt)) < 1000;
    if (isSameSave) last.push(row);
    else edits.push([row]);
  }
  const history = form ? [
    ...edits.map((rows) => ({
      key: rows[0].id, texts: [...rows].sort((a, b) => a.fieldType - b.fieldType).map(logText), at: rows[0].insertedAt,
      by: changedBy(rows[0].modifiedByPersonFullName, rows[0].modifiedByUsername),
    })),
    { key: 'registered', texts: [t('visitorForms.history.registered')], at: form.insertedAt, by: person(form.insertedByPersonFullName, form.insertedByUsername) },
  ] : [];

  return (
    <Dialog isOpen={formId !== null} onClose={onClose} onRequestClose={onClose} width={680} aria={{ labelledby: titleId }}
      contentClassName="my-4 flex max-h-[calc(100dvh-2rem)] flex-col sm:my-6 sm:max-h-[calc(100dvh-3rem)]">
      <div className="mb-4 flex shrink-0 flex-wrap items-center gap-3 pe-9">
        <h4 id={titleId}>{t('visitorForms.viewTitle')}</h4>
        {form && <VisitorFormStatusBadge status={form.status} />}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pe-1">
        {current?.error ? <Alert type="danger">{t(`visitorForms.errors.${current.error}`)}</Alert>
          : !form ? <div className="flex justify-center py-8"><Spinner size={24} /></div> : (
            <>
              {faceImage.url && (
                <img src={faceImage.url} alt={t('visitorForms.faceImage', { name: form.fullName })} className="mb-4 aspect-[3/4] w-32 rounded-xl border border-gray-200 object-cover dark:border-gray-700" />
              )}
              {faceImage.status === 'failed' && <Alert type="warning" className="mb-4">{t('webcam.errors.load-failed')}</Alert>}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                {fields.map((field) => (
                  <div key={field.label} className={field.isWide ? 'col-span-2 min-w-0' : 'min-w-0'}>
                    <dt className="text-xs text-gray-500 dark:text-gray-400">{field.label}</dt>
                    <dd className="whitespace-pre-line text-sm [overflow-wrap:anywhere]">{field.value}</dd>
                  </div>
                ))}
              </dl>

              {!residentForm && <section className="mt-6">
                <h5 className="mb-3">{t('visitorForms.history.title')}</h5>
                <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                  {history.map((row) => (
                    <li key={row.key} className="py-2">
                      {row.texts.map((text, index) => <p key={index} className="text-sm [overflow-wrap:anywhere]">{text}</p>)}
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{formatDateTime(row.at)} · {row.by}</p>
                    </li>
                  ))}
                </ul>
              </section>}
            </>
          )}
      </div>
    </Dialog>
  );
}
