import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { uploadImage } from '../api/uploadService';
import { addMyVisitorForm, getMyVisitorFormPlaces, getVisitorFormFaceImage, getVisitorFormPlaces, saveVisitorForm } from '../api/visitorFormService';
import { getVisitorSetting } from '../api/visitorSettingService';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useParkingModule } from '../hooks/useParkingModule';
import { UploadError } from '../types/upload';
import {
  CARD, FACE, NO_IDENTIFICATION, VisitorFormError, type VisitorForm, type VisitorFormErrorCode, type VisitorFormMessage, type VisitorFormPlace, type VisitorFormSavePayload, type VisitorFormSaveResult,
} from '../types/visitorForm';
import { VisitorSettingError, type VisitorIdentificationType, type VisitorSetting } from '../types/visitorSetting';
import { hhmmToTimeNumber, timeNumberToHHMM } from '../utils/calendarTime';
import { apiValueToIsoDate, apiValueToLocalDateTime, formatLocalDateTime, isolateLtr, localDateTimeToApi, localDateTimeToDate, dateToLocalDateTime, todayIsoDate } from '../utils/dateTime';
import { withObjectName } from '../utils/objectTitle';
import { visitorCarFieldsOf, visitorCarsOfFields, visitorIdentificationText, visitorPlaceTitle, visitorWeekDays, type VisitorCarField } from '../utils/visitorForm';
import { Alert, FormItem, Input } from './ui';
import { DateInput, DateTimeInput } from './DateInput';
import { FormDialogFrame } from './FormDialogFrame';
import { CheckTile, FormSection } from './FormSection';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';
import { VisitorCarFields } from './VisitorCarFields';
import { WebcamPhotoField } from './WebcamPhotoField';

interface VisitorFormFormDialogProps {
  /** The resident invites a guest to their own places; otherwise the staff registers one. */
  isResident?: boolean;
  isOpen: boolean;
  /** The form to change, read by its id; null adds a new one. */
  form: VisitorForm | null;
  onClose: () => void;
  onSaved: (result: VisitorFormSaveResult) => void;
}

interface Fields {
  /** `unit:<id>` or `space:<id>`. */
  place: string;
  firstName: string;
  lastName: string;
  mobileNumber: string;
  description: string;
  /** null until the user chooses one. */
  identificationType: VisitorIdentificationType | null;
  identificationCardValue: string;
  cars: VisitorCarField[];
  /** '' = the group of the building. */
  parkPlaceGroupId: string;
  isRecurring: boolean;
  startDateTime: string;
  endDateTime: string;
  firstDay: string;
  lastDay: string;
  weekDays: number;
  fromTime: string;
  toTime: string;
}

const placeValue = ({ buildingUnitId, buildingSpaceId }: Pick<VisitorFormPlace, 'buildingUnitId' | 'buildingSpaceId'>) =>
  (buildingUnitId ? `unit:${buildingUnitId}` : buildingSpaceId ? `space:${buildingSpaceId}` : '');

const fieldsOf = (form: VisitorForm | null): Fields => ({
  place: form ? placeValue(form) : '',
  firstName: form?.firstName ?? '',
  lastName: form?.lastName ?? '',
  mobileNumber: form?.mobileNumber ?? '',
  description: form?.description ?? '',
  identificationType: form?.identificationType ?? null,
  identificationCardValue: '',
  cars: visitorCarFieldsOf(form),
  parkPlaceGroupId: form?.parkPlaceGroupId ?? '',
  isRecurring: form?.isRecurring ?? false,
  startDateTime: form && !form.isRecurring ? apiValueToLocalDateTime(form.startDateTime) : '',
  endDateTime: form && !form.isRecurring ? apiValueToLocalDateTime(form.endDateTime) : '',
  firstDay: form?.isRecurring ? apiValueToIsoDate(form.recurringStartDate) : todayIsoDate(),
  lastDay: form?.isRecurring ? apiValueToIsoDate(form.recurringEndDate) : '',
  weekDays: form?.recurringWeekDays ?? 0,
  fromTime: form?.recurringStartTime != null ? timeNumberToHHMM(form.recurringStartTime) : '',
  toTime: form?.recurringEndTime != null ? timeNumberToHHMM(form.recurringEndTime) : '',
});

const textOrNull = (text: string) => text.trim() || null;

/** The methods to choose from: the active ones of the settings. A saved form without one may stay so. */
function identificationTypesOf({ identificationTypes }: VisitorSetting, form: VisitorForm | null): VisitorIdentificationType[] {
  return form && !identificationTypes.includes(NO_IDENTIFICATION) ? [NO_IDENTIFICATION, ...identificationTypes] : identificationTypes;
}

function payloadOf(fields: Fields, id: string | undefined, identificationType: VisitorIdentificationType | null): VisitorFormSavePayload {
  const [kind, placeId] = fields.place.split(':');
  const { isRecurring } = fields;
  return {
    id,
    buildingUnitId: kind === 'unit' ? placeId : null,
    buildingSpaceId: kind === 'space' ? placeId : null,
    firstName: textOrNull(fields.firstName),
    lastName: textOrNull(fields.lastName),
    mobileNumber: textOrNull(fields.mobileNumber),
    description: textOrNull(fields.description),
    identificationType,
    // Typed only for a card or a QR code: another choice clears it.
    identificationCardValue: textOrNull(fields.identificationCardValue),
    isRecurring,
    startDateTime: isRecurring ? null : localDateTimeToApi(fields.startDateTime) || null,
    endDateTime: isRecurring ? null : localDateTimeToApi(fields.endDateTime) || null,
    recurringStartDate: isRecurring ? fields.firstDay || null : null,
    recurringEndDate: isRecurring ? fields.lastDay || null : null,
    recurringWeekDays: isRecurring ? fields.weekDays : null,
    recurringStartTime: isRecurring && fields.fromTime ? hhmmToTimeNumber(fields.fromTime) : null,
    recurringEndTime: isRecurring && fields.toTime ? hhmmToTimeNumber(fields.toTime) : null,
  };
}

/**
 * Adds or changes a guest form: where the guest goes, who they are, what opens the doors for them, the cars they bring and when they come, once or on fixed days of the week.
 * The admin's query «خطاها و هشدارها» answers with the save: an error stops it, a warning waits until the user saves the same form again.
 */
export function VisitorFormFormDialog({ isResident = false, isOpen, form, onClose, onSaved }: VisitorFormFormDialogProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const hasParking = useParkingModule();
  const weekDaysRef = useRef<HTMLInputElement>(null);
  const [fields, setFields] = useState<Fields>(() => fieldsOf(null));
  const [places, setPlaces] = useState<VisitorFormPlace[] | null>(null);
  const [setting, setSetting] = useState<VisitorSetting | null>(null);
  /** The photo that was just taken; it is uploaded with the save. */
  const [faceImage, setFaceImage] = useState<Blob | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<VisitorFormErrorCode | null>(null);
  /** What the query said of the last save, and the form it was said of. */
  const [answer, setAnswer] = useState<{ messages: VisitorFormMessage[]; payload: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    setFields(fieldsOf(form));
    setPlaces(null);
    setSetting(null);
    setFaceImage(null);
    setError(null);
    setAnswer(null);
    Promise.all([isResident ? getMyVisitorFormPlaces() : getVisitorFormPlaces(), getVisitorSetting()])
      .then(([allPlaces, currentSetting]) => {
        if (!isCurrent) return;
        setPlaces(allPlaces);
        setSetting(currentSetting);
        // With one place there is nothing to choose.
        if (!form && allPlaces.length === 1) setFields((current) => ({ ...current, place: placeValue(allPlaces[0]) }));
      })
      .catch((err) => isCurrent && setError(err instanceof VisitorFormError || (err instanceof VisitorSettingError && err.code === 'not-licensed')
        ? err.code as VisitorFormErrorCode : 'load-failed'));
    return () => {
      isCurrent = false;
    };
  }, [isOpen, form, isResident]);

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setFields((current) => ({ ...current, [key]: value }));
  const { isRecurring } = fields;
  const isReady = places !== null && setting !== null;
  const hasNoPlace = places?.length === 0 && !form;
  // The resident asked for a guest of their own place, so the staff changes the rest of the request only.
  const isPlaceFixed = Boolean(form?.residentPersonId);

  useEffect(() => {
    weekDaysRef.current?.setCustomValidity(isRecurring && fields.weekDays === 0 ? t('visitorForms.weekDaysRequired') : '');
  }, [isRecurring, fields.weekDays, t, isReady]);

  // A saved form keeps its place also when that place accepts no guests any more.
  const savedPlace: VisitorFormPlace | null = form && places && !places.some((place) => placeValue(place) === placeValue(form))
    ? { buildingUnitId: form.buildingUnitId, buildingSpaceId: form.buildingSpaceId, title: form.placeTitle, buildingId: form.buildingId, buildingTitle: form.buildingTitle, buildingFloorTitle: form.buildingFloorTitle,
      acceptsVisitorCars: false, visitorParkPlaceGroupId: null, visitorParkPlaceGroupTitle: null, visitorParkingTitle: null }
    : null;
  const allPlaces = [...(savedPlace ? [savedPlace] : []), ...(places ?? [])];
  const chosenPlace = allPlaces.find((place) => placeValue(place) === fields.place);
  const placeOptions: SearchableSelectOption[] = [...allPlaces]
    .sort((a, b) => a.buildingTitle.localeCompare(b.buildingTitle, language, { numeric: true })
      || Number(a.buildingUnitId === null) - Number(b.buildingUnitId === null) || a.title.localeCompare(b.title, language, { numeric: true }))
    .map((place) => ({
      value: placeValue(place),
      label: visitorPlaceTitle(t, place.buildingUnitId !== null, place.title),
      description: [place.buildingTitle, place.buildingFloorTitle].filter(Boolean).join(' · '),
    }));

  // The resident is not asked. A card or a QR code stays for good, and a request gets its method after it is approved.
  const isIdentificationFixed = Boolean(form && form.identificationType !== NO_IDENTIFICATION);
  const isWaitingRequest = form?.status === 1;
  const identificationTypes = setting && !isResident && !isIdentificationFixed && !isWaitingRequest ? identificationTypesOf(setting, form) : [];
  const identificationType = identificationTypes.length === 1 ? identificationTypes[0] : identificationTypes.length === 0 ? null : fields.identificationType;
  const hasIdentificationSection = !isResident
    && (isIdentificationFixed || (isWaitingRequest && setting !== null && identificationTypesOf(setting, form).length > 1)
      || identificationTypes.length > 1 || (identificationType !== null && identificationType !== NO_IDENTIFICATION));

  const savedFaceFormId = isOpen && form?.identificationType === FACE ? form.id : null;
  const isFace = savedFaceFormId !== null || identificationType === FACE;
  const facePhoto = useBlobUrl(useMemo(
    () => (faceImage ? async () => faceImage : savedFaceFormId ? () => getVisitorFormFaceImage(savedFaceFormId) : null), [faceImage, savedFaceFormId]));
  const handleCapture = (photo: Blob) => {
    setFaceImage(photo);
    setError((current) => (current === 'face-required' ? null : current));
  };
  const faceField = <WebcamPhotoField photo={facePhoto} alt={t('visitorForms.faceImage', { name: form?.fullName ?? '' })} onCapture={handleCapture} />;

  const placeDescription = placeOptions.find((option) => option.value === fields.place)?.description;

  // Cars that were given before stay in the form, and can be taken off, when the place does not accept cars any more.
  const hasCarSection = hasParking && isReady && (fields.cars.length > 0 || Boolean(chosenPlace?.acceptsVisitorCars));
  const payload: VisitorFormSavePayload = {
    ...payloadOf(fields, form?.id, identificationType),
    // The server keeps the cars when they are not sent.
    ...(hasParking ? { cars: visitorCarsOfFields(fields.cars), parkPlaceGroupId: fields.parkPlaceGroupId || null } : {}),
  };
  const payloadText = JSON.stringify(payload);
  const canAcceptWarnings = answer !== null && answer.payload === payloadText && answer.messages.every(({ alarmType }) => alarmType === 2);

  // The end the system sets when the user leaves it empty.
  const startDate = localDateTimeToDate(fields.startDateTime);
  const automaticEnd = setting && startDate
    ? dateToLocalDateTime(new Date(startDate.getTime() + setting.defaultDurationInHours * 3_600_000)) : null;
  const endHint = !setting || fields.endDateTime || setting.isEndDateTimeRequired ? null : automaticEnd
    ? t('visitorForms.automaticEndAt', { hours: setting.defaultDurationInHours, end: isolateLtr(formatLocalDateTime(automaticEnd, language)) })
    : t('visitorForms.automaticEnd', { hours: setting.defaultDurationInHours });
  const isOvernight = Boolean(fields.fromTime && fields.toTime && fields.toTime < fields.fromTime);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isFace && !faceImage && !savedFaceFormId) {
      setError('face-required');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const faceImagePath = isFace && faceImage ? await uploadImage(new File([faceImage], 'face.jpg', { type: faceImage.type })) : undefined;
      const result = await (isResident ? addMyVisitorForm : saveVisitorForm)({ ...payload, faceImagePath }, canAcceptWarnings);
      if (!result.isSaved) {
        setAnswer({ messages: result.messages, payload: payloadText });
        return;
      }
      onClose();
      onSaved(result);
    } catch (err) {
      setAnswer(null);
      setError(err instanceof VisitorFormError ? err.code : err instanceof UploadError ? (err.code === 'network-error' ? err.code : 'face-not-uploaded') : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  const messagesOf = (alarmType: 1 | 2) => answer?.messages.filter((message) => message.alarmType === alarmType) ?? [];
  const messageAlert = (alarmType: 1 | 2) => messagesOf(alarmType).length > 0 && (
    <Alert type={alarmType === 1 ? 'danger' : 'warning'}>
      <ul className="space-y-1">
        {messagesOf(alarmType).map(({ message }, index) => <li key={index} className="whitespace-pre-line">{message}</li>)}
      </ul>
    </Alert>
  );

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={720} onSubmit={handleSubmit}
      title={form ? withObjectName(t('visitorForms.editTitle'), form.fullName) : t(isResident ? 'myVisitorForms.addTitle' : 'visitorForms.addTitle')}
      error={error ? t(`visitorForms.errors.${error}`) : null}
      notice={answer && <div className="space-y-2">{messageAlert(1)}{messageAlert(2)}</div>}
      submitLabel={t(isSubmitting ? 'visitorForms.saving' : canAcceptWarnings ? 'visitorForms.saveWithWarnings' : 'visitorForms.save')}
      isSubmitting={isSubmitting} submitDisabled={!isReady || hasNoPlace}>
      {hasNoPlace && <Alert type="warning">{t(isResident ? 'myVisitorForms.noPlace' : 'visitorForms.noPlace')}</Alert>}

      <FormSection title={t('visitorForms.formSections.guest')} disabled={!isReady || hasNoPlace}>
        <FormItem label={t('visitorForms.fields.place')} htmlFor="visitorFormPlace" asterisk className="@sm:col-span-2">
          <SearchableSelect id="visitorFormPlace" required value={fields.place} options={placeOptions} loading={places === null && error === null} disabled={isPlaceFixed}
            // A group is chosen for a place: another place starts with the group of its own building.
            onChange={(value) => setFields((current) => ({ ...current, place: value, parkPlaceGroupId: '' }))} />
          {placeDescription && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{placeDescription}</p>}
          {isPlaceFixed && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('visitorForms.placeOfResident')}</p>}
        </FormItem>
        <FormItem label={t('visitorForms.fields.firstName')} htmlFor="visitorFormFirstName">
          <Input id="visitorFormFirstName" maxLength={100} value={fields.firstName} onChange={(event) => set('firstName', event.target.value)} />
        </FormItem>
        <FormItem label={t('visitorForms.fields.lastName')} htmlFor="visitorFormLastName">
          <Input id="visitorFormLastName" maxLength={100} value={fields.lastName} onChange={(event) => set('lastName', event.target.value)} />
        </FormItem>
        <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('visitorForms.nameHint')}</p>
        <FormItem label={t('visitorForms.fields.mobileNumber')} htmlFor="visitorFormMobileNumber">
          <Input id="visitorFormMobileNumber" type="tel" dir="ltr" className="rtl:text-right" maxLength={50} value={fields.mobileNumber}
            onChange={(event) => set('mobileNumber', event.target.value)} />
        </FormItem>
        <FormItem label={t('visitorForms.fields.description')} htmlFor="visitorFormDescription" className="@sm:col-span-2">
          <Input id="visitorFormDescription" textArea rows={2} className="min-h-16" maxLength={1000} value={fields.description}
            onChange={(event) => set('description', event.target.value)} />
        </FormItem>
      </FormSection>

      {hasIdentificationSection && (
        <FormSection title={t('visitorForms.fields.identificationType')} disabled={!isReady || hasNoPlace}>
          {form && isIdentificationFixed ? (
            <>
              <div className="@sm:col-span-2">
                <p className="text-sm">{visitorIdentificationText(t, form)}</p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(isFace ? 'visitorForms.faceFixed' : 'visitorForms.identificationFixed')}</p>
              </div>
              {isFace && faceField}
            </>
          ) : isWaitingRequest ? <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('visitorForms.identificationAfterApproval')}</p>
            : (
              <>
                {identificationTypes.length > 1 && (
                  <div role="radiogroup" aria-label={t('visitorForms.fields.identificationType')} className="flex flex-wrap gap-2 @sm:col-span-2">
                    {identificationTypes.map((type) => (
                      <label key={type} className="flex h-9 cursor-pointer select-none items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200">
                        <input type="radio" name="visitorFormIdentificationType" required className="accent-primary" checked={fields.identificationType === type}
                          // A number or a photo belongs to the method it was given for.
                          onChange={() => {
                            setFields((current) => ({ ...current, identificationType: type, identificationCardValue: '' }));
                            setFaceImage(null);
                          }} />
                        {t(`visitorSettings.identificationTypes.${type}`)}
                      </label>
                    ))}
                  </div>
                )}
                {isFace ? faceField : identificationType !== null && identificationType !== NO_IDENTIFICATION && (
                  <FormItem label={t(`visitorForms.fields.${identificationType === CARD ? 'cardNumber' : 'qrCodeText'}`)} htmlFor="visitorFormCardValue"
                    asterisk={identificationType === CARD}>
                    <Input id="visitorFormCardValue" dir="ltr" className="rtl:text-right" autoComplete="off" maxLength={100} required={identificationType === CARD}
                      value={fields.identificationCardValue} onChange={(event) => set('identificationCardValue', event.target.value)}
                      // A card reader on the desk types the number and then presses Enter, which must not save a form that is not finished.
                      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()} />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(`visitorForms.${identificationType === CARD ? 'cardNumberHint' : 'qrCodeTextHint'}`)}</p>
                  </FormItem>
                )}
              </>
            )}
        </FormSection>
      )}

      {hasCarSection && (
        <FormSection title={t('visitorForms.formSections.cars')}>
          <VisitorCarFields isResident={isResident} place={chosenPlace} cars={fields.cars} onCarsChange={(cars) => set('cars', cars)}
            parkPlaceGroupId={fields.parkPlaceGroupId} onParkPlaceGroupChange={(value) => set('parkPlaceGroupId', value)}
            savedGroup={form?.parkPlaceGroupId ? { id: form.parkPlaceGroupId, title: form.parkPlaceGroupTitle, parkingTitle: form.parkingTitle } : null} />
        </FormSection>
      )}

      <FormSection title={t('visitorForms.formSections.time')} disabled={!isReady || hasNoPlace}>
        <CheckTile className="@sm:col-span-2" checked={isRecurring} onChange={(checked) => set('isRecurring', checked)}>
          {t('visitorForms.fields.isRecurring')}
        </CheckTile>
        {isRecurring ? (
          <>
            <fieldset className="min-w-0 @sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
                {t('visitorForms.fields.recurringWeekDays')} <span className="text-error">*</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {visitorWeekDays(language).map(({ flag, name }, index) => (
                  <label key={flag} className="flex h-9 cursor-pointer select-none items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200">
                    <input ref={index === 0 ? weekDaysRef : undefined} type="checkbox" className="accent-primary" checked={(fields.weekDays & flag) !== 0}
                      onChange={() => set('weekDays', fields.weekDays ^ flag)} />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>
            <FormItem label={t('visitorForms.fields.recurringStartTime')} htmlFor="visitorFormFromTime" asterisk>
              <Input id="visitorFormFromTime" type="time" dir="ltr" required value={fields.fromTime} onChange={(event) => set('fromTime', event.target.value)} />
            </FormItem>
            <FormItem label={t('visitorForms.fields.recurringEndTime')} htmlFor="visitorFormToTime" asterisk>
              <Input id="visitorFormToTime" type="time" dir="ltr" required value={fields.toTime} onChange={(event) => set('toTime', event.target.value)} />
              {isOvernight && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('visitorForms.overnightHint')}</p>}
            </FormItem>
            <FormItem label={t('visitorForms.fields.recurringStartDate')} htmlFor="visitorFormFirstDay" asterisk>
              <DateInput id="visitorFormFirstDay" required value={fields.firstDay} onChange={(value) => set('firstDay', value)} />
            </FormItem>
            <FormItem label={t('visitorForms.fields.recurringEndDate')} htmlFor="visitorFormLastDay" asterisk>
              <DateInput id="visitorFormLastDay" required min={fields.firstDay || undefined} value={fields.lastDay} onChange={(value) => set('lastDay', value)} />
              {setting && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('visitorForms.maximumLength', { days: setting.recurringMaxDurationInDays })}</p>}
            </FormItem>
          </>
        ) : (
          <>
            <FormItem label={t('visitorForms.fields.startDateTime')} htmlFor="visitorFormStart">
              <DateTimeInput id="visitorFormStart" value={fields.startDateTime} placeholder={t('visitorForms.startNow')} onChange={(value) => set('startDateTime', value)} />
            </FormItem>
            <FormItem label={t('visitorForms.fields.endDateTime')} htmlFor="visitorFormEnd" asterisk={setting?.isEndDateTimeRequired}>
              <DateTimeInput id="visitorFormEnd" required={setting?.isEndDateTimeRequired} value={fields.endDateTime} onChange={(value) => set('endDateTime', value)} />
              {endHint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{endHint}</p>}
              {setting && !endHint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('visitorForms.maximumLength', { days: setting.maxDurationInDays })}</p>}
            </FormItem>
          </>
        )}
      </FormSection>
    </FormDialogFrame>
  );
}
