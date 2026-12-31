import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { getActiveProducers, listAllDevices } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import {
  deletePersonDeviceEnroll,
  deletePersonVisibleLightImage,
  getPersonDeviceEnrolls,
  getPersonVisibleLightImages,
} from '../api/personDeviceEnrollService';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { matchesDeviceLicence } from '../types/applicationInfo';
import type { DeviceFullInfo, DeviceType } from '../types/device';
import type { GridViewColumn } from '../types/gridView';
import {
  PRODUCER_ALL,
  PersonDeviceEnrollError,
  enrollScheme,
  type EnrollProducer,
  type PersonDeviceEnroll,
  type PersonVisibleLightImage,
  type SdkVersion,
} from '../types/personDeviceEnroll';
import { ConfirmDialog } from './ConfirmDialog';
import { GridView } from './GridView';
import { PersonDeviceEnrollDialog, type PersonDeviceEnrollTarget } from './PersonDeviceEnrollDialog';
import { useProducerLabel } from '../hooks/useProducerLabel';
import { recordFilter } from '../utils/gridViewFilters';
import { Alert, Button, Spinner } from './ui';

interface GeneralProfile {
  key: string;
  producer: EnrollProducer;
  sdkVersion: SdkVersion;
  row: PersonDeviceEnroll | null;
}

interface DeviceRow {
  id: string;
  deviceNumber: number | null;
  deviceId: string;
  deviceTitle: string;
  producer: string;
  verificationStyle: string;
  privilege: string;
  rfCardNumber: string;
  hasPassword: boolean;
  source: PersonDeviceEnroll;
}

/**
 * The person's hardware settings, in two clearly separate parts:
 * - general: one row per device maker (and SDK) the system works with, used on every device of that maker;
 * - per device: a row for one device, used there instead of the general one.
 * Each producer's card also shows the visible-light (face) images the devices captured, which can only be deleted.
 * Every settings change is saved at once (and resyncs the person). A new person (`personId` null) has no saved rows or images yet:
 * the rows go to `pendingRows`, saved after the person.
 */
export function PersonDeviceTab({ personId, readOnly, pendingRows = [], onPendingRowsChange }: {
  personId: string | null;
  readOnly: boolean;
  pendingRows?: PersonDeviceEnroll[];
  onPendingRowsChange?: (rows: PersonDeviceEnroll[]) => void;
}) {
  const { t } = useTranslation();
  const producerLabel = useProducerLabel();
  const { info } = useApplicationInfo();
  // Device/GetActiveProducer is only open to device managers (edit on the devices menu); others see every producer.
  const { canEdit } = useMenuAccess();
  const canReadLicence = canEdit(menuCodesForPath('/devices'));
  const isPending = personId === null;
  const [savedRows, setSavedRows] = useState<PersonDeviceEnroll[] | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const rows = isPending ? (isLoaded ? pendingRows : null) : savedRows;
  const [deviceTypes, setDeviceTypes] = useState<DeviceType[]>([]);
  const [devices, setDevices] = useState<DeviceFullInfo[]>([]);
  const [licensedProducers, setLicensedProducers] = useState<number | null>(null);
  const [images, setImages] = useState<PersonVisibleLightImage[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [imagesFailed, setImagesFailed] = useState(false);
  const [dialogTarget, setDialogTarget] = useState<PersonDeviceEnrollTarget | null>(null);
  const [deleting, setDeleting] = useState<PersonDeviceEnroll | null>(null);
  const [deletingImage, setDeletingImage] = useState<PersonVisibleLightImage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadRows = async () => {
    try {
      const [enrolls, types, allDevices, producers] = await Promise.all([
        personId === null ? [] : getPersonDeviceEnrolls(personId), listDeviceTypes(), listAllDevices(),
        canReadLicence ? getActiveProducers().catch(() => null) : null,
      ]);
      setSavedRows(enrolls);
      setIsLoaded(true);
      setDeviceTypes(types);
      setDevices(allDevices);
      setLicensedProducers(producers);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  };

  const loadImages = async () => {
    if (personId === null) {
      setImages([]);
      return;
    }
    try {
      setImages(await getPersonVisibleLightImages(personId));
      setImagesFailed(false);
    } catch {
      setImagesFailed(true);
    }
  };

  useEffect(() => {
    loadRows();
    loadImages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId]);

  const styleText = useCallback((row: PersonDeviceEnroll) => {
    const scheme = enrollScheme(row.producerNumber, row.sdkVersion);
    if (row.verificationStyle == null || !scheme) return '—';
    if (scheme === 'virdi') {
      const methods = [2, 4, 8, 16, 32].filter((flag) => (row.verificationStyle! & flag) !== 0)
        .map((flag) => t(`persons.device.virdiFlags.${flag}`));
      const joiner = (row.verificationStyle & 1) !== 0 ? t('persons.device.and') : t('persons.device.or');
      return methods.join(joiner) || '—';
    }
    return t(`persons.device.verificationStyles.${scheme}.${row.verificationStyle}`, { defaultValue: String(row.verificationStyle) });
  }, [t]);

  const privilegeText = useCallback((row: PersonDeviceEnroll) => {
    const scheme = enrollScheme(row.producerNumber, row.sdkVersion);
    if (row.privilege == null || !scheme) return '—';
    return t(`persons.device.privileges.${scheme}.${row.privilege}`, { defaultValue: String(row.privilege) });
  }, [t]);

  // The makers (and Suprema SDKs) the system works with: those of the known device types that store people, limited by the licence
  // when its active producers are known (the backend refuses others with 78); plus any general row the person already has.
  const generalProfiles = useMemo<GeneralProfile[]>(() => {
    const generalRows = (rows ?? []).filter((row) => row.deviceId === null);
    const profiles = new Map<string, GeneralProfile>();
    const add = (producer: EnrollProducer, sdkVersion: SdkVersion) => {
      const key = `${producer}-${sdkVersion}`;
      if (!profiles.has(key)) {
        const row = generalRows.find((candidate) => candidate.producerNumber === producer && candidate.sdkVersion === sdkVersion) ?? null;
        profiles.set(key, { key, producer, sdkVersion, row });
      }
    };
    const activeProducers = info?.activeProducers ?? licensedProducers;
    for (const type of deviceTypes) {
      if (!type.hasUserStorage || !matchesDeviceLicence(type, activeProducers, info?.supremaProducerVersions)) continue;
      add(type.producerNumber, type.sdkVersion);
    }
    generalRows.forEach((row) => add(row.producerNumber, row.sdkVersion));
    // An image keeps its producer's card even when the licence or the device types no longer offer it (it can still be
    // deleted). The template has no SDK version: a Suprema image goes on the Suprema cards there are, else on SDK 1.
    (images ?? []).forEach((image) => {
      if (image.producerNumber === PRODUCER_ALL
        || [...profiles.values()].some((profile) => profile.producer === image.producerNumber)) return;
      add(image.producerNumber, 1);
    });
    return [...profiles.values()].sort((a, b) => a.producer - b.producer || a.sdkVersion - b.sdkVersion);
  }, [rows, deviceTypes, info, licensedProducers, images]);

  const inherited = t('persons.device.inheritChoice');
  const deviceRows = useMemo<DeviceRow[]>(() => (rows ?? []).filter((row) => row.deviceId !== null).map((row) => {
    const device = devices.find((candidate) => candidate.id === row.deviceId);
    return {
      id: row.id,
      deviceNumber: device?.deviceNumber ?? null,
      deviceId: row.deviceId ?? '',
      deviceTitle: device?.title ?? t('persons.device.unknownDevice'),
      producer: producerLabel(row.producerNumber, row.sdkVersion),
      // An empty field of a device row takes the general row's value on that device.
      verificationStyle: row.verificationStyle == null ? inherited : styleText(row),
      privilege: row.privilege == null ? inherited : privilegeText(row),
      rfCardNumber: row.rfCardNumber ?? '',
      hasPassword: !!row.devicePassword,
      source: row,
    };
  }), [rows, devices, t, producerLabel, styleText, privilegeText, inherited]);

  const freeDevices = useMemo(
    () => devices.filter((device) => device.hasUserStorage && !(rows ?? []).some((row) => row.deviceId === device.id)),
    [devices, rows],
  );

  const deviceColumns = useMemo<GridViewColumn<DeviceRow>[]>(() => [
    { propertyName: 'deviceNumber', header: t('persons.device.columns.deviceNumber'), sortable: true, filter: { type: 'number' },
      render: (row) => (row.deviceNumber == null ? '—' : String(row.deviceNumber)) },
    { propertyName: 'deviceTitle', header: t('persons.device.columns.device'), sortable: true,
      filter: recordFilter(deviceRows, 'deviceId', ['deviceTitle'], (row) => row.deviceTitle) },
    { propertyName: 'producer', header: t('persons.device.fields.producer'), sortable: true, filter: { type: 'text' } },
    { propertyName: 'verificationStyle', header: t('persons.device.fields.verificationStyle'), sortable: true, filter: { type: 'text' } },
    { propertyName: 'privilege', header: t('persons.device.fields.privilege'), sortable: true, filter: { type: 'text' } },
    { propertyName: 'rfCardNumber', header: t('persons.device.fields.rfCardNumber'), sortable: true, filter: { type: 'text' },
      render: (row) => (row.rfCardNumber ? <bdi dir="ltr">{row.rfCardNumber}</bdi> : inherited) },
    { propertyName: 'hasPassword', header: t('persons.device.fields.devicePassword'),
      render: (row) => (row.hasPassword ? t('persons.device.passwordSet') : inherited) },
  ], [t, inherited, deviceRows]);

  // The images of a card: its producer's first, then those of producer "All" that every producer falls back to.
  const imagesOf = (producer: EnrollProducer) => (images ?? [])
    .filter((image) => image.templateData && (image.producerNumber === producer || image.producerNumber === PRODUCER_ALL))
    .sort((a, b) => Number(a.producerNumber === PRODUCER_ALL) - Number(b.producerNumber === PRODUCER_ALL));

  const confirmDeleteImage = async () => {
    if (!deletingImage || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deletePersonVisibleLightImage(deletingImage.id);
      setDeletingImage(null);
      await loadImages();
    } catch (err) {
      setDeleteError(t(`persons.device.errors.${err instanceof PersonDeviceEnrollError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const imageProducerName = (image: PersonVisibleLightImage) => (image.producerNumber === PRODUCER_ALL
    ? t('persons.device.imageForAll')
    : t(`applicationInfo.producers.${image.producerNumber}`));

  const confirmDelete = async () => {
    if (!deleting || isDeleting) return;
    if (isPending) {
      onPendingRowsChange?.(pendingRows.filter((row) => row.id !== deleting.id));
      setDeleting(null);
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deletePersonDeviceEnroll(deleting.id);
      setDeleting(null);
      await loadRows();
    } catch (err) {
      setDeleteError(t(`persons.device.errors.${err instanceof PersonDeviceEnrollError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  if (loadFailed) {
    return (
      <Alert type="danger">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{t('persons.device.loadError')}</span>
          <Button type="button" size="xs" onClick={loadRows}>{t('persons.retry')}</Button>
        </div>
      </Alert>
    );
  }
  if (!rows) {
    return <div className="flex justify-center py-10"><Spinner size={28} /></div>;
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="personDeviceGeneralTitle">
        <h2 id="personDeviceGeneralTitle" className="mb-1 text-base font-semibold">{t('persons.device.generalTitle')}</h2>
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t(isPending ? 'persons.device.pendingHint' : 'persons.device.generalHint')}</p>
        {imagesFailed && (
          <Alert type="danger" className="mb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{t('persons.device.imagesLoadError')}</span>
              <Button type="button" size="xs" onClick={() => { setImagesFailed(false); setImages(null); loadImages(); }}>
                {t('persons.retry')}
              </Button>
            </div>
          </Alert>
        )}
        {generalProfiles.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 py-8 text-center text-gray-500 dark:border-gray-600 dark:text-gray-400">
            {t('persons.device.noProducers')}
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {generalProfiles.map((profile) => {
              const { row } = profile;
              const cardImages = imagesOf(profile.producer);
              return (
                <li key={profile.key}
                  className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 ${row
                    ? 'border-gray-200 dark:border-gray-600'
                    : 'border-dashed border-gray-300 bg-gray-50 dark:border-gray-600 dark:bg-gray-900/40'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{producerLabel(profile.producer, profile.sdkVersion)}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${row
                      ? 'bg-primary-subtle text-primary'
                      : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
                      {t(row ? 'persons.device.defined' : 'persons.device.notDefined')}
                    </span>
                  </div>
                  {row && (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                      <dt className="text-gray-500 dark:text-gray-400">{t('persons.device.fields.verificationStyle')}</dt>
                      <dd className="[overflow-wrap:anywhere]">{styleText(row)}</dd>
                      <dt className="text-gray-500 dark:text-gray-400">{t('persons.device.fields.privilege')}</dt>
                      <dd>{privilegeText(row)}</dd>
                      <dt className="text-gray-500 dark:text-gray-400">{t('persons.device.fields.rfCardNumber')}</dt>
                      <dd className="[overflow-wrap:anywhere]">{row.rfCardNumber ? <bdi dir="ltr">{row.rfCardNumber}</bdi> : '—'}</dd>
                      <dt className="text-gray-500 dark:text-gray-400">{t('persons.device.fields.devicePassword')}</dt>
                      <dd>{row.devicePassword ? t('persons.device.passwordSet') : '—'}</dd>
                    </dl>
                  )}
                  {cardImages.length > 0 && (
                    <div>
                      <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">{t('persons.device.imagesTitle')}</p>
                      <ul className="flex flex-wrap gap-2">
                        {cardImages.map((image) => (
                          <li key={image.id} className="flex flex-col items-center gap-1">
                            <img src={`data:image/jpeg;base64,${image.templateData}`}
                              alt={t('persons.device.imageAlt', { producer: imageProducerName(image) })}
                              className="h-20 w-20 rounded-lg border border-gray-200 object-cover dark:border-gray-600" />
                            <div className="flex min-h-7 items-center gap-1">
                              {image.producerNumber === PRODUCER_ALL && (
                                <span className="text-[11px] text-gray-500 dark:text-gray-400">{t('persons.device.imageForAll')}</span>
                              )}
                              {!readOnly && (
                                <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                                  aria-label={t('persons.device.deleteImage', { producer: imageProducerName(image) })}
                                  title={t('persons.device.deleteImage', { producer: imageProducerName(image) })}
                                  onClick={() => { setDeleteError(null); setDeletingImage(image); }} />
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {!readOnly && (
                    <div className="mt-auto flex flex-wrap gap-1 border-t border-gray-100 pt-2 dark:border-gray-700">
                      <Button type="button" variant="plain" size="xs" icon={row ? <HiOutlinePencil /> : <HiOutlinePlus />}
                        onClick={() => setDialogTarget({ kind: 'general', producer: profile.producer, sdkVersion: profile.sdkVersion, row })}>
                        {t(row ? 'persons.device.edit' : 'persons.device.define')}
                      </Button>
                      {row && (
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                          onClick={() => { setDeleteError(null); setDeleting(row); }}>
                          {t('common.delete')}
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="personDeviceSpecificTitle" className="border-t border-gray-200 pt-6 dark:border-gray-700">
        <h2 id="personDeviceSpecificTitle" className="mb-1 text-base font-semibold">{t('persons.device.specificTitle')}</h2>
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('persons.device.specificHint')}</p>
        <GridView<DeviceRow>
          dataUrl="person-device-enroll"
          localRows={deviceRows}
          onLocalRefresh={loadRows}
          columns={deviceColumns}
          rowKey={(row) => row.id}
          defaultSort={[{ propertyName: 'deviceNumber', direction: 'asc' }]}
          emptyText={t('persons.device.specificEmpty')}
          toolbar={!readOnly && (
            <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />}
              onClick={() => setDialogTarget({ kind: 'device', row: null })}>
              {t('persons.device.addSpecific')}
            </Button>
          )}
          actions={readOnly ? undefined : (row) => (
            <>
              <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
                aria-label={t('persons.device.edit')} title={t('persons.device.edit')}
                onClick={() => setDialogTarget({ kind: 'device', row: row.source })} />
              <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                aria-label={t('common.delete')} title={t('common.delete')}
                onClick={() => { setDeleteError(null); setDeleting(row.source); }} />
            </>
          )}
        />
      </section>

      <PersonDeviceEnrollDialog
        target={dialogTarget}
        personId={personId ?? ''}
        devices={dialogTarget?.kind === 'device' && !dialogTarget.row ? freeDevices : devices}
        deviceTypes={deviceTypes}
        save={isPending ? async (payload, isNew) => {
          onPendingRowsChange?.(isNew
            ? [...pendingRows, { ...payload, id: crypto.randomUUID() }]
            : pendingRows.map((row) => (row.id === payload.id ? payload : row)));
        } : undefined}
        onClose={() => setDialogTarget(null)}
        onSaved={loadRows}
      />
      <ConfirmDialog
        isOpen={deleting !== null}
        message={deleting ? t(deleting.deviceId ? 'persons.device.deleteSpecificConfirm' : 'persons.device.deleteGeneralConfirm', {
          name: deleting.deviceId
            ? deviceRows.find((row) => row.id === deleting.id)?.deviceTitle ?? ''
            : producerLabel(deleting.producerNumber, deleting.sdkVersion),
        }) : undefined}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
      <ConfirmDialog
        isOpen={deletingImage !== null}
        message={deletingImage ? t('persons.device.deleteImageConfirm', { producer: imageProducerName(deletingImage) }) : undefined}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDeleteImage}
        onClose={() => setDeletingImage(null)}
      />
    </div>
  );
}
