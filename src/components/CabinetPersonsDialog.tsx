import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveCabinetPersons } from '../api/cabinetRoomService';
import { CabinetRoomError, type CabinetRoomErrorCode } from '../types/cabinetRoom';
import { Alert, Button, Dialog, FormContainer, FormItem } from './ui';
import { PersonPickerField } from './PersonPickerField';

interface CabinetPersonsDialogProps {
  isOpen: boolean;
  cabinetId: string | null;
  cabinetNumber: number | null;
  initialPersonIds: string[];
  onClose: () => void;
  onSaved: () => void;
}


export function CabinetPersonsDialog({
  isOpen,
  cabinetId,
  cabinetNumber,
  initialPersonIds,
  onClose,
  onSaved,
}: CabinetPersonsDialogProps) {
  const { t } = useTranslation();
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<CabinetRoomErrorCode | null>(null);

  useEffect(() => {
    if (isOpen && cabinetId) {
      setError(null);
      setPersonIds(initialPersonIds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, cabinetId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cabinetId) return;
    setError(null);
    setIsSubmitting(true);

    try {
      await saveCabinetPersons(cabinetId, personIds, null);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof CabinetRoomError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={520}>
      <h4 className="mb-4">{t('cabinetRooms.cabinetPersons.title', { cabinetNumber })}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`cabinetRooms.errors.${error}`)}
            </Alert>
          )}

          <FormItem label={t('cabinetRooms.cabinetPersons.persons')} htmlFor="cabinetPersons">
            <PersonPickerField id="cabinetPersons" mode="multiple" title={t('cabinetRooms.cabinetPersons.persons')}
              profileKey="cabinet-people" value={personIds} onChange={setPersonIds} />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('cabinetRooms.saving') : t('cabinetRooms.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
