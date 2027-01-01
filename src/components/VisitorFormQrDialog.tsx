import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineDownload, HiOutlineShare } from 'react-icons/hi';
import { getVisitorFormQrCode } from '../api/visitorFormService';
import type { VisitorForm } from '../types/visitorForm';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useDateFormat } from '../hooks/useDateFormat';
import { downloadBlob } from '../utils/reportExport';
import { visitorPlaceTitle, visitorRecurrenceText } from '../utils/visitorForm';
import { Alert, Button, Dialog, Spinner } from './ui';

interface VisitorFormQrDialogProps {
  /** The resident reads the code of a guest of their own place; otherwise the staff reads it. */
  isResident?: boolean;
  /** The confirmed guest; null keeps the dialog closed. */
  form: VisitorForm | null;
  onClose: () => void;
}

/** The QR code of a guest, which the resident or the lobby man saves or sends to them. On a phone «ارسال» opens its own list of messengers. */
export function VisitorFormQrDialog({ isResident = false, form, onClose }: VisitorFormQrDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const { language, formatDate, formatDateTime } = useDateFormat();
  const formId = form?.id;
  /** The guest whose code could not be sent, so the message is gone with the next one. */
  const [shareFailedFor, setShareFailedFor] = useState<string | null>(null);
  const load = useMemo(() => (formId ? () => getVisitorFormQrCode(formId, isResident) : null), [formId, isResident]);
  const { status, url } = useBlobUrl(load);

  const place = form ? [form.buildingTitle, visitorPlaceTitle(t, form.buildingUnitId !== null, form.placeTitle)].filter(Boolean).join(' · ') : '';
  const time = !form ? '' : form.isRecurring
    ? `${visitorRecurrenceText(t, language, form.recurringWeekDays, form.recurringStartTime, form.recurringEndTime)} (${t('visitorForms.period', { from: formatDate(form.recurringStartDate), to: formatDate(form.recurringEndDate) })})`
    : t('visitorForms.period', { from: formatDateTime(form.startDateTime), to: formatDateTime(form.endDateTime) });

  const readImage = async (imageUrl: string) => (await fetch(imageUrl)).blob();
  const fileName = `${form?.fullName.replace(/[\\/:*?"<>|]/gu, ' ').trim() || 'guest'}.png`;
  // Only a browser that can send a file to another application has the button: a phone, and a page that is opened with https.
  const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([], 'qr.png', { type: 'image/png' })] });

  const save = async () => {
    if (url) downloadBlob(await readImage(url), fileName);
  };
  const share = async () => {
    if (!url || !form) return;
    setShareFailedFor(null);
    try {
      const file = new File([await readImage(url)], fileName, { type: 'image/png' });
      await navigator.share({ files: [file], title: form.fullName, text: [form.fullName, place, time].join('\n') });
    } catch (err) {
      // The user closed the list of applications.
      if (!(err instanceof DOMException && err.name === 'AbortError')) setShareFailedFor(form.id);
    }
  };

  return (
    <Dialog isOpen={form !== null} onClose={onClose} onRequestClose={onClose} width={400} aria={{ labelledby: titleId }}>
      <h4 id={titleId} className="mb-3 pe-9">{t('visitorForms.qrTitle')}</h4>
      <p className="text-sm font-semibold [overflow-wrap:anywhere]">{form?.fullName}</p>
      <p className="text-sm text-gray-600 dark:text-gray-300">{place}</p>
      <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">{time}</p>

      {status === 'ready' && url ? (
        // White around the code in both themes: a reader needs the contrast.
        <div className="flex justify-center rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-700">
          <img src={url} alt={t('visitorForms.qrTitle')} className="aspect-square w-full max-w-64" />
        </div>
      ) : status === 'loading' ? (
        <div className="flex justify-center py-16" aria-busy="true"><Spinner size={28} /></div>
      ) : form && <Alert type="danger">{t('visitorForms.errors.no-qr-code')}</Alert>}

      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{t('visitorForms.qrHint')}</p>
      {form && shareFailedFor === form.id && <Alert type="danger" className="mt-3">{t('visitorForms.qrShareFailed')}</Alert>}

      <div className="mt-4 flex justify-end gap-2">
        <Button icon={<HiOutlineDownload />} disabled={!url} onClick={save}>{t('visitorForms.qrSave')}</Button>
        {canShare && <Button variant="solid" icon={<HiOutlineShare />} disabled={!url} onClick={share}>{t('visitorForms.qrShare')}</Button>}
      </div>
    </Dialog>
  );
}
