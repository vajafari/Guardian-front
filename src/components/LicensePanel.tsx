import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  HiCheckCircle, HiExclamation, HiOutlineBadgeCheck, HiOutlineCalculator, HiOutlineCreditCard, HiOutlineCube, HiOutlineDocumentReport,
  HiOutlineMinusCircle, HiOutlineRefresh, HiOutlineServer, HiOutlineSwitchVertical, HiOutlineTruck, HiOutlineUpload, HiOutlineUserAdd, HiXCircle,
} from 'react-icons/hi';
import { getLicenseInfo, updateLicenseFromFile, updateLicenseFromServer } from '../api/licenseService';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { useDateFormat } from '../hooks/useDateFormat';
import { APPLICATION_MODULES, APPLICATION_PRODUCERS, hasFlag } from '../types/applicationInfo';
import { PRODUCER_SUPREMA } from '../types/device';
import { LICENSE_WARNING_DAYS, LicenseError, type LicenseErrorCode, type LicenseInfo } from '../types/license';
import { apiValueToIsoDate, isoToDayNumber, todayIsoDate } from '../utils/dateTime';
import { Alert, Button, Spinner } from './ui';

/** Set just before the page is read again with the new licence, so that the fresh page can say that it is in place. */
const UPDATED_KEY = 'guardian.licenseUpdated';
const USAGE_WARNING_RATIO = 0.9;

const MODULE_ICONS: Record<(typeof APPLICATION_MODULES)[number], ReactNode> = {
  1: <HiOutlineCube />,
  2: <HiOutlineCalculator />,
  4: <HiOutlineCreditCard />,
  8: <HiOutlineUserAdd />,
  16: <HiOutlineSwitchVertical />,
  64: <HiOutlineDocumentReport />,
  256: <HiOutlineTruck />,
};

/** Days until the licence ends, null without an end. On the end date itself it is already over (0). */
function daysLeftUntil(expireDate: string | null): number | null {
  const end = expireDate ? isoToDayNumber(apiValueToIsoDate(expireDate)) : null;
  const today = isoToDayNumber(todayIsoDate());
  return end === null || today === null ? null : Math.max(0, end - today);
}

/** The tab «مجوز استفاده»: what the customer bought and how much of it is in use, and the two ways to put a new licence in place. */
export function LicensePanel({ canWrite }: { canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const { status, info, reload } = useApplicationInfo();
  const { formatDate, formatDateTime } = useDateFormat();
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const fileInput = useRef<HTMLInputElement>(null);
  const [license, setLicense] = useState<LicenseInfo>();
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadError, setLoadError] = useState<LicenseErrorCode | null>(null);
  const [running, setRunning] = useState<'server' | 'file' | null>(null);
  const [error, setError] = useState<LicenseErrorCode | null>(null);
  const [isUpdated] = useState(() => sessionStorage.getItem(UPDATED_KEY) !== null);

  useEffect(() => sessionStorage.removeItem(UPDATED_KEY), []);

  useEffect(() => {
    let isCurrent = true;
    getLicenseInfo()
      .then((value) => isCurrent && setLicense(value))
      .catch((err) => isCurrent && setLoadError(err instanceof LicenseError ? err.code : 'load-failed'));
    return () => {
      isCurrent = false;
    };
  }, [loadVersion]);

  const retry = () => {
    setLoadError(null);
    setLoadVersion((version) => version + 1);
    if (status === 'failed') reload();
  };

  const update = async (source: 'server' | 'file', send: () => Promise<void>) => {
    setError(null);
    setRunning(source);
    try {
      await send();
    } catch (err) {
      setError(err instanceof LicenseError ? err.code : 'unknown');
      setRunning(null);
      return;
    }
    // The whole app is read again: the menus and forms follow what the new licence has. The buttons stay busy until then.
    sessionStorage.setItem(UPDATED_KEY, '1');
    window.location.reload();
  };

  if (loadError || status === 'failed') {
    return (
      <Alert type="danger">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t(`license.errors.${loadError ?? 'load-failed'}`)}</span>
          <Button type="button" size="sm" onClick={retry}>{t('license.retry')}</Button>
        </div>
      </Alert>
    );
  }
  if (!license || !info) return <div className="flex justify-center py-8"><Spinner size={24} /></div>;

  const daysLeft = daysLeftUntil(info.expireDate);
  const validity = daysLeft === null ? { icon: <HiCheckCircle className="text-emerald-300" />, text: t('license.status.noEnd') }
    : daysLeft === 0 ? { icon: <HiXCircle className="text-red-300" />, text: t('license.status.expired') }
    : daysLeft <= LICENSE_WARNING_DAYS ? { icon: <HiExclamation className="text-amber-300" />, text: t('license.status.ending', { days: number.format(daysLeft) }) }
    : { icon: <HiCheckCircle className="text-emerald-300" />, text: t('license.status.valid', { days: number.format(daysLeft) }) };

  return (
    <div className="@container space-y-6">
      {isUpdated && !running && !error && <Alert type="success" showIcon>{t('license.updated')}</Alert>}

      {/* The same dark band in both themes, like a printed card. */}
      <section aria-label={t('license.summary')} className="rounded-2xl bg-linear-to-br from-[#5324e0] to-[#2b1280] p-5 text-white shadow-sm @lg:p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-3xl" aria-hidden="true"><HiOutlineBadgeCheck /></span>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-xs text-white/80">{t('license.issuedTo')}</p>
            <h2 className="text-xl text-white [overflow-wrap:anywhere] dark:text-white"><bdi>{info.customerName || '—'}</bdi></h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold [&>svg]:text-lg">
            {validity.icon}{validity.text}
          </span>
        </div>
        <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-white/20 pt-4 @2xs:grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-5">
          <BandField label={t('license.fields.customerNumber')}><bdi>{license.customerNumber || '—'}</bdi></BandField>
          <BandField label={t('applicationInfo.fields.serialNumber')}><bdi>{info.serialNumber}</bdi></BandField>
          <BandField label={t('license.fields.issueDate')}>{formatDateTime(license.issueDate)}</BandField>
          <BandField label={t('applicationInfo.fields.expireDate')}>{info.expireDate ? formatDate(info.expireDate) : t('applicationInfo.noExpireDate')}</BandField>
          <BandField label={t('applicationInfo.fields.accountingMode')}>
            {t(`applicationInfo.accountingModes.${info.accountingMode}`, { defaultValue: String(info.accountingMode) })}
          </BandField>
        </dl>
      </section>

      <LicenseSection title={t('license.sections.usage')}>
        <div className="grid gap-3 @2xl:grid-cols-3">
          <UsageMeter label={t('license.usage.persons')} used={license.usedPersonCount} limit={info.personCount} />
          <UsageMeter label={t('license.usage.devices')} used={license.usedDeviceCount} limit={info.deviceCount} />
          <UsageMeter label={t('license.usage.totalDevices')} used={license.usedTotalDeviceCount} limit={info.totalDeviceCount} />
        </div>
      </LicenseSection>

      <LicenseSection title={t('applicationInfo.sections.modules')}>
        <ul className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @3xl:grid-cols-4">
          {APPLICATION_MODULES.map((flag) => (
            <FeatureCard key={flag} icon={MODULE_ICONS[flag]} label={t(`applicationInfo.modules.${flag}`)} isLicensed={hasFlag(info.modules, flag)} />
          ))}
        </ul>
      </LicenseSection>

      <LicenseSection title={t('applicationInfo.sections.producers')}>
        <ul className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @3xl:grid-cols-4">
          {APPLICATION_PRODUCERS.map((flag) => {
            const isLicensed = hasFlag(info.activeProducers ?? 0, flag);
            const versions = flag === PRODUCER_SUPREMA && isLicensed
              ? info.supremaProducerVersions.map((version) => t('applicationInfo.supremaVersion', { version: number.format(version) })).join(t('applicationInfo.listSeparator'))
              : '';
            return (
              <FeatureCard key={flag} icon={<HiOutlineServer />} label={t(`applicationInfo.producers.${flag}`)} note={versions} isLicensed={isLicensed} />
            );
          })}
        </ul>
      </LicenseSection>

      {canWrite && (
        <LicenseSection title={t('license.sections.update')}>
          <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">{t('license.updateIntro')}</p>
          {error && <Alert type="danger" showIcon className="mb-3">{t(`license.errors.${error}`)}</Alert>}
          <div className="grid gap-3 @2xl:grid-cols-2">
            <ActionCard icon={<HiOutlineRefresh />} title={t('license.server.title')}
              text={t(license.isServerAddressSet ? 'license.server.text' : 'license.server.noAddress')}>
              <Button type="button" variant="solid" icon={<HiOutlineRefresh />} loading={running === 'server'}
                disabled={!license.isServerAddressSet || running !== null} onClick={() => update('server', updateLicenseFromServer)}>
                {t(running === 'server' ? 'license.server.running' : 'license.server.button')}
              </Button>
            </ActionCard>
            <ActionCard icon={<HiOutlineUpload />} title={t('license.file.title')} text={t('license.file.text')}>
              <input ref={fileInput} type="file" accept=".bin" hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  // Cleared so that choosing the same file again still reports it.
                  event.target.value = '';
                  if (file) void update('file', () => updateLicenseFromFile(file));
                }} />
              <Button type="button" icon={<HiOutlineUpload />} loading={running === 'file'} disabled={running !== null}
                onClick={() => fileInput.current?.click()}>
                {t(running === 'file' ? 'license.file.running' : 'license.file.button')}
              </Button>
            </ActionCard>
          </div>
        </LicenseSection>
      )}
    </div>
  );
}

function LicenseSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function BandField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-white/80">{label}</dt>
      <dd className="text-sm font-semibold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** How much of a limit of the licence is in use. The colour of the bar only repeats the words under it. */
function UsageMeter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const ratio = limit > 0 ? used / limit : 1;
  const isFull = ratio >= 1;
  const isNearlyFull = !isFull && ratio >= USAGE_WARNING_RATIO;

  return (
    <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
      <p className="text-sm text-gray-600 dark:text-gray-300">{label}</p>
      <p className="mt-1 text-gray-900 dark:text-gray-100">
        <span className="text-2xl font-bold">{number.format(used)}</span>
        <span className="text-sm text-gray-500 dark:text-gray-400"> {t('license.usage.of', { limit: number.format(limit) })}</span>
      </p>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.max(limit, used)} aria-valuenow={used}
        className="mt-3 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
        <div className={`h-full rounded-full ${isFull ? 'bg-error' : isNearlyFull ? 'bg-warning' : 'bg-primary'}`}
          style={{ width: `${Math.min(ratio, 1) * 100}%`, minWidth: used > 0 ? '0.5rem' : 0 }} />
      </div>
      <p className="mt-2 flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
        {isFull && <HiXCircle className="shrink-0 text-base text-error" aria-hidden="true" />}
        {isNearlyFull && <HiExclamation className="shrink-0 text-base text-warning" aria-hidden="true" />}
        {isFull ? t('license.usage.full') : t(isNearlyFull ? 'license.usage.nearlyFull' : 'license.usage.left', { left: number.format(limit - used) })}
      </p>
    </div>
  );
}

/** A module or a producer with its state in words. */
function FeatureCard({ icon, label, note, isLicensed }: { icon: ReactNode; label: string; note?: string; isLicensed: boolean }) {
  const { t } = useTranslation();
  return (
    <li className={`flex items-center gap-3 rounded-xl border p-3 ${isLicensed ? 'border-gray-200 dark:border-gray-700' : 'border-dashed border-gray-300 dark:border-gray-600'}`}>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg text-xl ${
        isLicensed ? 'bg-primary-subtle text-primary' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`} aria-hidden="true">{icon}</span>
      <div className="min-w-0">
        <p className={`text-sm font-semibold ${isLicensed ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'}`}>{label}</p>
        <p className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
          {isLicensed
            ? <HiCheckCircle className="shrink-0 text-base text-success" aria-hidden="true" />
            : <HiOutlineMinusCircle className="shrink-0 text-base text-gray-400" aria-hidden="true" />}
          <span>{t(isLicensed ? 'applicationInfo.licensed' : 'applicationInfo.notLicensed')}{note && ` · ${note}`}</span>
        </p>
      </div>
    </li>
  );
}

function ActionCard({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-xl text-primary" aria-hidden="true">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs leading-5 text-gray-600 dark:text-gray-300">{text}</p>
        </div>
      </div>
      <div className="mt-auto">{children}</div>
    </div>
  );
}
