import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft } from 'react-icons/hi';
import { listLocations } from '../api/locationService';
import { LocationForm } from '../components/LocationForm';
import { LocationPeopleDialog } from '../components/LocationPeopleDialog';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import type { Location, LocationPeopleChanges } from '../types/location';
import { withObjectName } from '../utils/objectTitle';

export function EditLocationPage() {
  const { id } = useParams();
  return <EditLocationFormPage key={id} id={id} />;
}

function EditLocationFormPage({ id }: { id?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { canEdit } = useMenuAccess();
  const readOnly = !canEdit(menuCodesForPath('/locations'));
  const [locations, setLocations] = useState<Location[] | null>();
  const [version, setVersion] = useState(0);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [peopleChanges, setPeopleChanges] = useState<LocationPeopleChanges>();
  const location = locations?.find((item) => item.id === id);
  const back = () => navigate('/locations', { replace: true, state });

  useEffect(() => {
    const controller = new AbortController();
    listLocations(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setLocations(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLocations(null);
      });
    return () => controller.abort();
  }, [version]);

  return (
    <Card bodyClass="@container">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button type="button" variant="plain" size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} onClick={back}>
          {t('locations.back')}
        </Button>
        <h1>{withObjectName(t(readOnly ? 'locations.viewTitle' : 'locations.editTitle'), location?.title)}</h1>
      </div>
      {locations === undefined ? (
        <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
      ) : locations === null ? (
        <Alert type="danger">
          <div className="flex items-center justify-between gap-4">
            {t('locations.loadError')}
            <Button type="button" size="sm" onClick={() => {
              setLocations(undefined);
              setVersion((value) => value + 1);
            }}>{t('locations.retry')}</Button>
          </div>
        </Alert>
      ) : location ? (
        <>
          <LocationForm location={location} locations={locations} readOnly={readOnly}
            onCancel={back} onSaved={back} onPeople={() => setPeopleOpen(true)} peopleChanges={peopleChanges} />
          {peopleOpen && (
            <LocationPeopleDialog location={location} draft={peopleChanges} onClose={() => setPeopleOpen(false)}
              onConfirm={readOnly ? undefined : (changes) => {
                setPeopleChanges(changes.added.size || changes.removed.size ? changes : undefined);
                setPeopleOpen(false);
              }} />
          )}
        </>
      ) : (
        <p className="py-6 text-center text-gray-500 dark:text-gray-400">{t('locations.notFound')}</p>
      )}
    </Card>
  );
}
