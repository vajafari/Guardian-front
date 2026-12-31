import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineChip, HiOutlineLightningBolt, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteBuildingDoor, searchBuildingDoorsByBoards } from '../api/buildingDoorService';
import { getDeviceFullInfo } from '../api/deviceService';
import { getGuardianControllerBoardModels } from '../api/guardianControllerBoardService';
import { BuildingDoorError, type BuildingDoorFullInfo } from '../types/buildingDoor';
import { deviceKindOf, hasNetworkAddress, type DeviceFullInfo } from '../types/device';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { BuildingDoorFormDialog } from '../components/BuildingDoorFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DeviceFormDialog } from '../components/DeviceFormDialog';
import { GuardianControllerBoardActions } from '../components/GuardianControllerBoardActions';
import { GuardianControllerDoorCommandsDialog } from '../components/GuardianControllerDoorCommandsDialog';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useBuildingDoorForm } from '../hooks/useBuildingDoorForm';
import { deviceSettingKeysOf, readDeviceSettings } from '../utils/deviceSettings';

const DOOR_COLUMNS = ['doorNumber', 'title', 'ioType', 'usage', 'readerDevice', 'readerCamera', 'isActive'] as const;

/** A board with its doors and commands, or a reader. */
export function DeviceDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { canEdit } = useMenuAccess();
  const { id } = useParams<{ id: string }>();
  const doorForm = useBuildingDoorForm();
  const [device, setDevice] = useState<DeviceFullInfo | null>(null);
  const [doors, setDoors] = useState<BuildingDoorFullInfo[]>([]);
  const [canDesignBoard, setCanDesignBoard] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [commandDoor, setCommandDoor] = useState<BuildingDoorFullInfo | null>(null);
  const [deletingDoor, setDeletingDoor] = useState<BuildingDoorFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const found = await getDeviceFullInfo(id);
      if (found && deviceKindOf(found.producerNumber) === 'board') {
        const [boardDoors, models] = await Promise.all([
          searchBuildingDoorsByBoards([found.id]),
          // Without the list of models the designer itself says whether it knows this board.
          getGuardianControllerBoardModels().catch(() => null),
        ]);
        setDoors(boardDoors);
        setCanDesignBoard(models === null || models.some((model) => model.deviceTypeId === found.deviceTypeId));
      }
      setDevice(found);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const kind = device && deviceKindOf(device.producerNumber);
  const isBoard = kind === 'board';
  const canCommand = canEdit(menuCodesForPath('/devices'));

  const confirmDeleteDoor = async () => {
    if (!deletingDoor) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteBuildingDoor(deletingDoor.id);
      setDeletingDoor(null);
      load();
    } catch (err) {
      setDeleteError(t(`buildingDoors.errors.${err instanceof BuildingDoorError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const yesNo = (value: boolean) => t(value ? 'common.yes' : 'common.no');

  const infoSections = (shown: DeviceFullInfo): Array<{ key: string; hint?: string; fields: { label: string; value: string; wide?: boolean }[] }> => {
    const isSimpleReader = !hasNetworkAddress(shown.producerNumber);
    const settings = readDeviceSettings(shown.deviceSettingInJson);
    return [
      {
        key: 'identity',
        hint: isSimpleReader ? t('devices.simpleReaderHint') : undefined,
        fields: [
          { label: t('devices.fields.deviceNumber'), value: String(shown.deviceNumber) },
          { label: t('devices.fields.deviceType'), value: shown.deviceTypeTitle },
          ...(isBoard ? [] : [{ label: t('devices.fields.door'), value: shown.doorTitle ?? '' }]),
          { label: t('installPlace.building'), value: shown.buildingTitle },
          { label: t('installPlace.floor'), value: shown.buildingFloorTitle ?? '' },
          { label: t('devices.fields.serialNumber'), value: shown.serialNumber ?? '' },
          { label: t('devices.fields.isActive'), value: yesNo(shown.isActive) },
          { label: t('devices.fields.deviceDescription'), value: shown.deviceDescription ?? '', wide: true },
        ],
      },
      ...(isSimpleReader ? [] : [{
        key: 'connection',
        fields: [
          { label: t('devices.fields.connectionMode'), value: t(`devices.connectionModes.${shown.connectionMode}`) },
          { label: t('devices.fields.deviceIp'), value: shown.deviceIp ?? '' },
          { label: t('devices.fields.tcpPort'), value: String(shown.tcpPort) },
          { label: t('devices.fields.connectTimeout'), value: String(shown.connectTimeout) },
        ],
      },
      {
        key: 'configuration',
        fields: [
          { label: t('devices.fields.timeZone'), value: t(`devices.timeZones.${shown.timeZone}`, { defaultValue: String(shown.timeZone) }), wide: true },
          ...deviceSettingKeysOf(shown.producerNumber).map((key) => ({ label: t(`devices.settings.${key}`), value: yesNo(settings[key]) })),
        ],
      }]),
    ];
  };

  const usageText = (door: BuildingDoorFullInfo) =>
    [t(`buildingDoors.usages.${door.doorUsage}`), door.elevatorTitle ?? door.parkingTitle].filter(Boolean).join(' — ');

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/devices')}>
            {t('devices.detail.back')}
          </Button>
          <h1>{device ? device.title : t('devices.title')}</h1>
        </div>
        {kind && <Button size="sm" icon={<HiOutlinePencil />} onClick={() => setIsEditOpen(true)}>{t(`devices.${kind}.editTitle`)}</Button>}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : hasError ? (
        <Alert type="danger" className="mb-2">
          <div className="flex items-center justify-between gap-4">
            <span>{t('devices.detail.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('devices.retry')}
            </Button>
          </div>
        </Alert>
      ) : !device ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('devices.detail.notFound')}</p>
      ) : (
        <>
          {!isBoard && !device.doorId && <Alert type="info" className="mb-3">{t('devices.detail.withoutDoor')}</Alert>}

          <div className="mb-6 grid gap-4 xl:grid-cols-3">
            {infoSections(device).map(({ key, hint, fields }) => (
              <section key={key} aria-labelledby={`device-section-${key}`}
                className="min-w-0 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                <h2 id={`device-section-${key}`} className="mb-3 text-base font-semibold">{t(`devices.sections.${key}`)}</h2>
                {hint && <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{hint}</p>}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  {fields.map(({ label, value, wide }) => (
                    <div key={label} className={wide ? 'col-span-2 min-w-0' : 'min-w-0'}>
                      <dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt>
                      <dd className="whitespace-pre-line text-sm [overflow-wrap:anywhere]"><bdi>{value || '—'}</bdi></dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>

          {isBoard && (
            <>
              <div className="mb-4">
                {canDesignBoard && (
                  <Button variant="solid" size="sm" className="mb-3" icon={<HiOutlineChip />}
                    onClick={() => navigate(`/devices/board-designer/${device.id}`, { state: { fromDevice: true } })}>
                    {t('boardDesigner.title')}
                  </Button>
                )}
                <GuardianControllerBoardActions deviceId={device.id} />
              </div>

              <div className="flex items-center justify-between mb-3 mt-4">
                <h4>{t('buildingDoors.title')}</h4>
                <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={doorForm.openAdd}>
                  {t('buildingDoors.addButton')}
                </Button>
              </div>

              {doorForm.error && <Alert type="danger" className="mb-3">{t(`buildingDoors.errors.${doorForm.error}`)}</Alert>}

              {doors.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('buildingDoors.empty')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                        {DOOR_COLUMNS.map((column) => (
                          <th key={column} className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                            {t(`buildingDoors.fields.${column}`)}
                          </th>
                        ))}
                        <th className="py-2 px-3 text-end font-semibold text-gray-500 dark:text-gray-400" />
                      </tr>
                    </thead>
                    <tbody>
                      {doors.map((door) => (
                        <tr
                          key={door.id}
                          className="border-b border-gray-100 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-700/40"
                        >
                          <td className="py-2 px-3">{door.doorNumber}</td>
                          <td className="py-2 px-3">{door.title}</td>
                          <td className="py-2 px-3">{t(`buildingDoors.ioTypes.${door.ioType}`)}</td>
                          <td className="py-2 px-3">{usageText(door)}</td>
                          <td className="py-2 px-3">{door.readerDeviceTitle ?? '—'}</td>
                          <td className="py-2 px-3">{door.readerCameraTitle ?? '—'}</td>
                          <td className="py-2 px-3">{yesNo(door.isActive)}</td>
                          <td className="py-2 px-3 text-end">
                            <div className="flex items-center justify-end gap-1">
                              {canCommand && (
                                <Button variant="plain" size="xs" icon={<HiOutlineLightningBolt />} title={t('guardianBoard.doorCommands.title')}
                                  aria-label={t('guardianBoard.doorCommands.title')} onClick={() => setCommandDoor(door)} />
                              )}
                              <Button variant="plain" size="xs" icon={<HiOutlinePencil />} title={t('buildingDoors.editTitle')}
                                aria-label={t('buildingDoors.editTitle')} onClick={() => doorForm.openEdit(door.id)} />
                              <Button variant="plain" size="xs" icon={<HiOutlineTrash />} title={t('common.delete')} aria-label={t('common.delete')}
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeletingDoor(door);
                                }} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <BuildingDoorFormDialog {...doorForm.dialog} board={{ id: device.id, title: device.title }} onSaved={load} />
              <GuardianControllerDoorCommandsDialog door={commandDoor} onClose={() => setCommandDoor(null)} />
              <ConfirmDialog
                isOpen={!!deletingDoor}
                message={t('buildingDoors.deleteConfirm', { title: deletingDoor?.title })}
                error={deleteError}
                isConfirming={isDeleting}
                onConfirm={confirmDeleteDoor}
                onClose={() => setDeletingDoor(null)}
              />
            </>
          )}

          <DeviceFormDialog isOpen={isEditOpen} kind={deviceKindOf(device.producerNumber)} device={device} onClose={() => setIsEditOpen(false)} onSaved={load} />
        </>
      )}
    </Card>
  );
}
