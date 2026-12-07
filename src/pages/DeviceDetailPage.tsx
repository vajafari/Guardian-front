import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineLightningBolt, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { getDeviceById, listAllDevices } from '../api/deviceService';
import { deleteDeviceDoorBase, searchDeviceDoorsByDevice } from '../api/deviceDoorBaseService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { deleteGuardianControllerDeviceDoor, getGuardianControllerDeviceDoorById } from '../api/guardianControllerDeviceDoorService';
import { PRODUCER_GUARDIAN, type DeviceFullInfo, type DeviceType } from '../types/device';
import type { DeviceDoorBaseFullInfo } from '../types/deviceDoorBase';
import type { GuardianControllerDeviceDoor } from '../types/guardianControllerDeviceDoor';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { DeviceFormDialog } from '../components/DeviceFormDialog';
import { DeviceDoorBaseFormDialog } from '../components/DeviceDoorBaseFormDialog';
import { GuardianControllerDeviceDoorFormDialog } from '../components/GuardianControllerDeviceDoorFormDialog';
import { GuardianControllerBoardActions } from '../components/GuardianControllerBoardActions';
import { GuardianControllerDoorCommandsDialog } from '../components/GuardianControllerDoorCommandsDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function DeviceDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [device, setDevice] = useState<DeviceFullInfo | null>(null);
  const [doors, setDoors] = useState<DeviceDoorBaseFullInfo[]>([]);
  const [readerDeviceOptions, setReaderDeviceOptions] = useState<DeviceFullInfo[]>([]);
  const [deviceTypes, setDeviceTypes] = useState<DeviceType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDoorFormOpen, setIsDoorFormOpen] = useState(false);
  const [editingDoor, setEditingDoor] = useState<DeviceDoorBaseFullInfo | null>(null);
  const [isGuardianDoorFormOpen, setIsGuardianDoorFormOpen] = useState(false);
  const [editingGuardianDoor, setEditingGuardianDoor] = useState<GuardianControllerDeviceDoor | null>(null);
  const [deletingDoor, setDeletingDoor] = useState<DeviceDoorBaseFullInfo | null>(null);
  const [commandDoor, setCommandDoor] = useState<DeviceDoorBaseFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const [deviceResult, doorsResult, allDevices, deviceTypesResult] = await Promise.all([
        getDeviceById(id),
        searchDeviceDoorsByDevice(id),
        listAllDevices(),
        listDeviceTypes(),
      ]);
      setDevice(deviceResult);
      setDoors(doorsResult);
      setReaderDeviceOptions(allDevices.filter((candidate) => candidate.id !== id));
      setDeviceTypes(deviceTypesResult);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const isGuardianBoard = device ? deviceTypes.find((type) => type.id === device.deviceTypeId)?.producerNumber === PRODUCER_GUARDIAN : false;

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const openAddDoor = () => {
    if (isGuardianBoard) {
      setEditingGuardianDoor(null);
      setIsGuardianDoorFormOpen(true);
      return;
    }
    setEditingDoor(null);
    setIsDoorFormOpen(true);
  };

  const openEditDoor = async (door: DeviceDoorBaseFullInfo) => {
    if (isGuardianBoard) {
      setHasError(false);
      try {
        const full = await getGuardianControllerDeviceDoorById(door.id);
        if (full) {
          setEditingGuardianDoor(full);
          setIsGuardianDoorFormOpen(true);
        }
      } catch {
        setHasError(true);
      }
      return;
    }
    setEditingDoor(door);
    setIsDoorFormOpen(true);
  };

  const confirmDeleteDoor = async () => {
    if (!deletingDoor) return;
    setIsDeleting(true);
    try {
      if (isGuardianBoard) {
        await deleteGuardianControllerDeviceDoor(deletingDoor.id);
      } else {
        await deleteDeviceDoorBase(deletingDoor.id);
      }
      setDeletingDoor(null);
      load();
    } catch {
      setHasError(true);
    } finally {
      setIsDeleting(false);
    }
  };

  const infoFields: Array<{ label: string; value: string }> = device
    ? [
        { label: t('devices.fields.deviceNumber'), value: String(device.deviceNumber) },
        { label: t('devices.fields.deviceType'), value: device.deviceTypeTitle },
        { label: t('devices.fields.location'), value: device.locationTitle },
        { label: t('devices.fields.connectionMode'), value: t(`devices.connectionModes.${device.connectionMode}`) },
        { label: t('devices.fields.deviceIp'), value: device.deviceIp ?? '—' },
        { label: t('devices.fields.tcpPort'), value: String(device.tcpPort) },
        { label: t('devices.fields.serialNumber'), value: device.serialNumber ?? '—' },
        { label: t('devices.fields.isActive'), value: device.isActive ? t('persons.detail.yes') : t('persons.detail.no') },
      ]
    : [];

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/devices')}>
            {t('devices.detail.back')}
          </Button>
          <h1>{device ? device.title : t('devices.title')}</h1>
        </div>
        {device && (
          <Button size="sm" icon={<HiOutlinePencil />} onClick={() => setIsEditOpen(true)}>
            {t('devices.editTitle')}
          </Button>
        )}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 mb-6">
            {infoFields.map((field) => (
              <div key={field.label}>
                <div className="text-xs text-gray-500 dark:text-gray-400">{field.label}</div>
                <div className="text-sm">{field.value}</div>
              </div>
            ))}
          </div>

          {isGuardianBoard && <GuardianControllerBoardActions deviceId={device.id} />}

          <div className="flex items-center justify-between mb-3 mt-4">
            <h4>{t('deviceDoors.title')}</h4>
            <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAddDoor}>
              {t('deviceDoors.addButton')}
            </Button>
          </div>

          {doors.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('deviceDoors.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('deviceDoors.fields.doorNumber')}
                    </th>
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('deviceDoors.fields.title')}
                    </th>
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('deviceDoors.fields.readerDevice')}
                    </th>
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('deviceDoors.fields.isActive')}
                    </th>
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
                      <td className="py-2 px-3">{door.readerDeviceTitle ?? '—'}</td>
                      <td className="py-2 px-3">{door.isActive ? t('persons.detail.yes') : t('persons.detail.no')}</td>
                      <td className="py-2 px-3 text-end">
                        <div className="flex items-center justify-end gap-1">
                          {isGuardianBoard && (
                            <Button variant="plain" size="xs" icon={<HiOutlineLightningBolt />} onClick={() => setCommandDoor(door)} />
                          )}
                          <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEditDoor(door)} />
                          <Button variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => setDeletingDoor(door)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <DeviceFormDialog isOpen={isEditOpen} device={device} onClose={() => setIsEditOpen(false)} onSaved={load} />
          <DeviceDoorBaseFormDialog
            isOpen={isDoorFormOpen}
            deviceId={device.id}
            readerDeviceOptions={readerDeviceOptions}
            door={editingDoor}
            onClose={() => setIsDoorFormOpen(false)}
            onSaved={load}
          />
          <GuardianControllerDeviceDoorFormDialog
            isOpen={isGuardianDoorFormOpen}
            deviceId={device.id}
            readerDeviceOptions={readerDeviceOptions}
            door={editingGuardianDoor}
            onClose={() => setIsGuardianDoorFormOpen(false)}
            onSaved={load}
          />

          <GuardianControllerDoorCommandsDialog door={commandDoor} onClose={() => setCommandDoor(null)} />

          <ConfirmDialog
            isOpen={!!deletingDoor}
            message={t('deviceDoors.deleteConfirm', { title: deletingDoor?.title })}
            isConfirming={isDeleting}
            onConfirm={confirmDeleteDoor}
            onClose={() => setDeletingDoor(null)}
          />
        </>
      )}
    </Card>
  );
}
