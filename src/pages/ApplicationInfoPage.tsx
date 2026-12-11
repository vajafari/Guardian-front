import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HiCheckCircle, HiXCircle } from 'react-icons/hi';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { useDateFormat } from '../hooks/useDateFormat';
import { APPLICATION_MODULES, APPLICATION_PRODUCERS, hasFlag } from '../types/applicationInfo';

/** What this installation's licence allows (GeneralInfo/GetApplicationInfo); opened from the footer's copyright text. */
export function ApplicationInfoPage() {
  const { t, i18n } = useTranslation();
  const { status, info, reload } = useApplicationInfo();
  const { formatDate } = useDateFormat();
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);

  return (
    <Card>
      <h1 className="mb-6">{t('applicationInfo.title')}</h1>

      {status === 'loading' && (
        <div className="flex justify-center py-10"><Spinner size={32} /></div>
      )}

      {status === 'failed' && (
        <Alert type="danger">
          <div className="flex flex-wrap items-center gap-3">
            <span>{t('applicationInfo.loadError')}</span>
            <Button size="xs" onClick={reload}>{t('applicationInfo.retry')}</Button>
          </div>
        </Alert>
      )}

      {info && (
        <div className="space-y-8">
          <Section title={t('applicationInfo.sections.licence')}>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('applicationInfo.fields.customerName')}><bdi>{info.customerName || '—'}</bdi></Field>
              <Field label={t('applicationInfo.fields.serialNumber')}>{number.format(info.serialNumber)}</Field>
              <Field label={t('applicationInfo.fields.expireDate')}>
                {info.expireDate ? formatDate(info.expireDate) : t('applicationInfo.noExpireDate')}
              </Field>
              <Field label={t('applicationInfo.fields.accountingMode')}>
                {t(`applicationInfo.accountingModes.${info.accountingMode}`, { defaultValue: String(info.accountingMode) })}
              </Field>
            </dl>
          </Section>

          <Section title={t('applicationInfo.sections.limits')}>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3">
              <Field label={t('applicationInfo.fields.personCount')}>{number.format(info.personCount)}</Field>
              <Field label={t('applicationInfo.fields.deviceCount')}>{number.format(info.deviceCount)}</Field>
              <Field label={t('applicationInfo.fields.totalDeviceCount')}>{number.format(info.totalDeviceCount)}</Field>
            </dl>
          </Section>

          <Section title={t('applicationInfo.sections.modules')}>
            <FlagList
              items={APPLICATION_MODULES.map((flag) => ({
                key: flag,
                label: t(`applicationInfo.modules.${flag}`),
                on: hasFlag(info.modules, flag),
              }))}
            />
          </Section>

          <Section title={t('applicationInfo.sections.producers')}>
            {info.activeProducers === undefined ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('applicationInfo.producersUnknown')}</p>
            ) : (
              <FlagList
                items={APPLICATION_PRODUCERS.map((flag) => ({
                  key: flag,
                  label: t(`applicationInfo.producers.${flag}`),
                  on: hasFlag(info.activeProducers ?? 0, flag),
                }))}
              />
            )}
            <dl className="mt-4">
              <Field label={t('applicationInfo.fields.supremaVersions')}>
                {info.supremaProducerVersions.length === 0
                  ? '—'
                  : info.supremaProducerVersions
                      .map((version) => t('applicationInfo.supremaVersion', { version: number.format(version) }))
                      .join(t('applicationInfo.listSeparator'))}
              </Field>
            </dl>
          </Section>
        </div>
      )}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 border-b border-gray-200 pb-2 text-base font-semibold dark:border-gray-700">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-sm font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** Every option with a licensed / not licensed mark (the state is also in the text for screen readers). */
function FlagList({ items }: { items: Array<{ key: number; label: string; on: boolean }> }) {
  const { t } = useTranslation();
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <li
          key={item.key}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
            item.on
              ? 'border-gray-200 dark:border-gray-600'
              : 'border-dashed border-gray-200 text-gray-400 dark:border-gray-700 dark:text-gray-500'
          }`}
        >
          {item.on
            ? <HiCheckCircle className="shrink-0 text-lg text-success" aria-hidden="true" />
            : <HiXCircle className="shrink-0 text-lg" aria-hidden="true" />}
          <span>{item.label}</span>
          <span className="sr-only">{item.on ? t('applicationInfo.licensed') : t('applicationInfo.notLicensed')}</span>
        </li>
      ))}
    </ul>
  );
}
