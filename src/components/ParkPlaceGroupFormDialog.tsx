import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addParkPlaceGroup, updateParkPlaceGroup } from '../api/parkPlaceGroupService';
import { listParkings } from '../api/parkingService';
import { ParkPlaceGroupError, type ParkPlaceGroup, type ParkPlaceGroupErrorCode } from '../types/parkPlaceGroup';
import type { Parking } from '../types/parking';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface ParkPlaceGroupFormDialogProps {
  isOpen: boolean;
  parkPlaceGroup: ParkPlaceGroup | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ParkPlaceGroupFormDialog({ isOpen, parkPlaceGroup, onClose, onSaved }: ParkPlaceGroupFormDialogProps) {
  const { t } = useTranslation();
  const [parkingId, setParkingId] = useState('');
  const [title, setTitle] = useState('');
  const [simultaneousCarCount, setSimultaneousCarCount] = useState('1');
  const [priority, setPriority] = useState('0');
  const [parkings, setParkings] = useState<Parking[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ParkPlaceGroupErrorCode | null>(null);

  const isEdit = parkPlaceGroup !== null;

  const reset = () => {
    setParkingId(parkPlaceGroup?.parkingId ?? '');
    setTitle(parkPlaceGroup?.title ?? '');
    setSimultaneousCarCount(parkPlaceGroup ? String(parkPlaceGroup.simultaneousCarCount) : '1');
    setPriority(parkPlaceGroup ? String(parkPlaceGroup.priority) : '0');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      listParkings().then(setParkings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, parkPlaceGroup]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: parkPlaceGroup?.id ?? crypto.randomUUID(),
      parkingId,
      title,
      simultaneousCarCount: Number(simultaneousCarCount),
      priority: Number(priority),
    };

    try {
      if (isEdit) {
        await updateParkPlaceGroup(payload);
      } else {
        await addParkPlaceGroup(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ParkPlaceGroupError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={480}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('parkPlaceGroups.editTitle'), parkPlaceGroup?.title) : t('parkPlaceGroups.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`parkPlaceGroups.errors.${error}`)}
            </Alert>
          )}

          <FormItem label={t('parkPlaceGroups.fields.parking')} htmlFor="parkPlaceGroupParking">
            <SearchableSelect
              id="parkPlaceGroupParking"
              value={parkingId}
              onChange={(value) => setParkingId(value)}
              required
            >
              <option value="">—</option>
              {parkings.map((parking) => (
                <option key={parking.id} value={parking.id}>
                  {parking.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>

          <FormItem label={t('parkPlaceGroups.fields.title')} htmlFor="parkPlaceGroupTitle">
            <Input id="parkPlaceGroupTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
          </FormItem>

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('parkPlaceGroups.fields.simultaneousCarCount')} htmlFor="parkPlaceGroupCarCount">
              <Input
                id="parkPlaceGroupCarCount"
                type="number"
                value={simultaneousCarCount}
                onChange={(event) => setSimultaneousCarCount(event.target.value)}
                required
              />
            </FormItem>
            <FormItem label={t('parkPlaceGroups.fields.priority')} htmlFor="parkPlaceGroupPriority">
              <Input id="parkPlaceGroupPriority" type="number" value={priority} onChange={(event) => setPriority(event.target.value)} />
            </FormItem>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('parkPlaceGroups.saving') : t('parkPlaceGroups.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
