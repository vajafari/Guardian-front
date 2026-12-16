import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft } from 'react-icons/hi';
import { addPerson, getFirstUnusedPersonNumberOnDevice, getPersonById, getPersonImage, updatePerson } from '../api/personService';
import { getFieldOfStudies, getPositions } from '../api/referenceDataService';
import { listLocations } from '../api/locationService';
import { getTags, getTagValues, saveTagValues } from '../api/tagService';
import { savePersonElevatorFloors, searchAllElevatorsWithFloors } from '../api/elevatorService';
import { searchElevatorFloorsOfPerson } from '../api/elevatorFloorPersonService';
import { uploadImage } from '../api/uploadService';
import { savePersonDeviceEnroll } from '../api/personDeviceEnrollService';
import { addPersonCar } from '../api/carService';
import { aggregateSaveContract } from '../api/contractService';
import { PERSON_TYPE_OPTIONS, PersonError, type PersonFullInfo, type PersonGender, type PersonPayload, type PersonType } from '../types/person';
import type { FieldOfStudy, Position } from '../types/referenceData';
import type { Location } from '../types/location';
import { TAG_ENTITY_PERSON, TagError, type EntityTagValue, type Tag } from '../types/tag';
import { ElevatorError, type ElevatorFullInfo } from '../types/elevator';
import type { ElevatorFloorPersonFullInfo } from '../types/elevatorFloorPerson';
import { UploadError } from '../types/upload';
import { PersonDeviceEnrollError, type PersonDeviceEnroll } from '../types/personDeviceEnroll';
import { CarError, type Car } from '../types/car';
import { ContractError } from '../types/contract';
import { FormSection } from '../components/FormSection';
import { FormTabList, FormTabPanel } from '../components/FormTabs';
import { PersonFormActions } from '../components/PersonFormLayout';
import { PERSON_PHOTO_MAX_BYTES, PersonPhotoField } from '../components/PersonPhotoField';
import { PersonDeviceTab } from '../components/PersonDeviceTab';
import { PersonLocationsTab } from '../components/PersonLocationsTab';
import { PersonCarsTab } from '../components/PersonCarsTab';
import { PersonTagsTab } from '../components/PersonTagsTab';
import { NEW_PERSON_ID, PersonContractsTab, type PendingContract } from '../components/PersonContractsTab';
import { PersonElevatorFloorsTab } from '../components/PersonElevatorFloorsTab';
import { Alert, Button, Card, FormContainer, FormItem, Input, Spinner } from '../components/ui';
import { DateInput } from '../components/DateInput';
import { useFormTabs } from '../hooks/useFormTabs';
import { useProducerLabel } from '../hooks/useProducerLabel';
import { todayIsoDate } from '../utils/dateTime';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { SearchableSelect } from '../components/SearchableSelect';

const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const PERSON_FORM_ID = 'personForm';
/** Menus of the tabs whose data belongs to another module (UserMenuCodeConstants). */
const CAR_MENU = [4000];
const CONTRACT_MENU = [4];
const ELEVATOR_MENU = [2105];
const LOCATION_REPORT_MENU = [10002];
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/gif'];

type PersonTab = 'personal' | 'contact' | 'device' | 'locations' | 'cars' | 'tags' | 'contracts' | 'elevatorFloors';

const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));
const sameValues = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) => b[key] === value);

/** Router state of the page: the list's search and status (from PersonsPage), and after adding a person whose parts did not all
 * save, those errors (shown on the new person's edit page). */
type PersonPageState = Record<string, unknown> & { saveErrors?: string[] };

/**
 * The person's full form, in tabs, the same for a new person (/persons/new) and a saved one (/persons/:id/edit).
 * «ذخیره» saves the personal info (with the photo and the direct locations), then the tags and the elevator floors. For a saved
 * person the device profile, cars and contracts tabs save each change at once in their own dialogs; for a new person they keep
 * the changes, saved after the person too. A part that fails is reported, and a new person's page then becomes its edit page.
 */
export function EditPersonPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const producerLabel = useProducerLabel();
  const { saveErrors: initialErrors, ...listState } = (useLocation().state ?? {}) as PersonPageState;
  const { id } = useParams<{ id: string }>();
  const isNew = id === undefined;
  // View-only users get the same page read-only (the persons grid opens it for viewing too).
  const { canAccess, canEdit } = useMenuAccess();
  const readOnly = !canEdit(menuCodesForPath('/persons'));
  const canEditFloors = !readOnly && canEdit(ELEVATOR_MENU);
  // Back to the list with its search and status filter (router state from PersonsPage).
  const back = () => navigate('/persons', { replace: true, state: listState });

  const visibleTabs: PersonTab[] = [
    'personal', 'contact', 'device', 'locations',
    ...(canAccess(CAR_MENU) ? ['cars' as const] : []),
    'tags',
    ...(canAccess(CONTRACT_MENU) ? ['contracts' as const] : []),
    ...(canAccess(ELEVATOR_MENU) ? ['elevatorFloors' as const] : []),
  ];
  const tabs = useFormTabs<PersonTab>(PERSON_FORM_ID, visibleTabs);

  const [person, setPerson] = useState<PersonFullInfo | null>(null);
  const [fieldOfStudies, setFieldOfStudies] = useState<FieldOfStudy[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [personType, setPersonType] = useState<PersonType>(1);
  const [gender, setGender] = useState<PersonGender | ''>('');
  const [personNumberOnDevice, setPersonNumberOnDevice] = useState('');
  const [startDate, setStartDate] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [otherUniqueIdentificationCode, setOtherUniqueIdentificationCode] = useState('');
  const [cellPhoneNumber, setCellPhoneNumber] = useState('');
  const [fixedTel, setFixedTel] = useState('');
  const [email, setEmail] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [birthday, setBirthday] = useState('');
  const [fieldOfStudyId, setFieldOfStudyId] = useState('');
  const [positionId, setPositionId] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContacts, setEmergencyContacts] = useState('');
  const [description, setDescription] = useState('');
  const [additionalDescription, setAdditionalDescription] = useState('');

  // Photo: the saved one (object URL), or the newly chosen file / its removal, uploaded and saved with the person.
  const [savedPhotoUrl, setSavedPhotoUrl] = useState<string | null>(null);
  const [isPhotoLoading, setIsPhotoLoading] = useState(false);
  const [newPhoto, setNewPhoto] = useState<{ file: File; url: string } | null>(null);
  const [isPhotoRemoved, setIsPhotoRemoved] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Direct locations (saved with the person).
  const [locations, setLocations] = useState<Location[] | null>(null);
  const [locationsFailed, setLocationsFailed] = useState(false);
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [savedLocationIds, setSavedLocationIds] = useState<string[]>([]);

  // Tags (Tag/SaveTagValue after the person).
  const [tags, setTags] = useState<Tag[] | null>(null);
  const [tagsError, setTagsError] = useState<string | null>(null);
  const [savedTagValues, setSavedTagValues] = useState<EntityTagValue[] | null>(null);
  const [tagValues, setTagValues] = useState<Record<string, string>>({});

  // Elevator floors given by hand (Elevator/SavePersonElevatorFloors after the person).
  const [elevators, setElevators] = useState<ElevatorFullInfo[]>([]);
  const [elevatorsFailed, setElevatorsFailed] = useState(false);
  const [mappedFloors, setMappedFloors] = useState<ElevatorFloorPersonFullInfo[] | null>(null);
  const [floorsFailed, setFloorsFailed] = useState(false);
  const [floorIds, setFloorIds] = useState<string[]>([]);

  // A new person's device profile rows, cars and contracts, saved after the person.
  const [pendingEnrolls, setPendingEnrolls] = useState<PersonDeviceEnroll[]>([]);
  const [pendingCars, setPendingCars] = useState<Car[]>([]);
  const [pendingContracts, setPendingContracts] = useState<PendingContract[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>(() => initialErrors ?? []);

  const fill = (source: PersonFullInfo) => {
    setFirstName(source.firstName ?? '');
    setLastName(source.lastName ?? '');
    setPersonType(source.personType);
    setGender(source.gender || '');
    setPersonNumberOnDevice(String(source.personNumberOnDevice));
    setStartDate(source.startDate);
    setNationalId(source.nationalId ?? '');
    setOtherUniqueIdentificationCode(source.otherUniqueIdentificationCode ?? '');
    setCellPhoneNumber(source.cellPhoneNumber ?? '');
    setFixedTel(source.fixedTel ?? '');
    setEmail(source.email ?? '');
    setFatherName(source.fatherName ?? '');
    setBirthday(source.birthday ?? '');
    setFieldOfStudyId(source.fieldOfStudyId ?? '');
    setPositionId(source.positionId ?? '');
    setAddress(source.address ?? '');
    setEmergencyContacts(source.emergencyContacts ?? '');
    setDescription(source.description ?? '');
    setAdditionalDescription(source.additionalDescription ?? '');
    const directIds = (source.personLocations ?? []).map((row) => row.locationId);
    setLocationIds(directIds);
    setSavedLocationIds(directIds);
  };

  const load = async () => {
    setIsLoading(true);
    setHasError(false);
    if (!id) {
      // A new person: today's start, and the first free number on device (left empty and editable if that fails).
      setStartDate(todayIsoDate());
      getFirstUnusedPersonNumberOnDevice().then((number) => setPersonNumberOnDevice(String(number))).catch(() => undefined);
      try {
        const [fieldOfStudyResult, positionResult] = await Promise.all([getFieldOfStudies(), getPositions()]);
        setFieldOfStudies(fieldOfStudyResult);
        setPositions(positionResult);
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
      return;
    }
    try {
      const [personResult, fieldOfStudyResult, positionResult] = await Promise.all([
        getPersonById(id, { includeLocations: true }),
        getFieldOfStudies(),
        getPositions(),
      ]);
      setPerson(personResult);
      setFieldOfStudies(fieldOfStudyResult);
      setPositions(positionResult);
      if (personResult) fill(personResult);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const loadPhoto = useCallback(async () => {
    if (!id) return;
    setIsPhotoLoading(true);
    setPhotoError(null);
    try {
      const blob = await getPersonImage(id);
      setSavedPhotoUrl(blob ? URL.createObjectURL(blob) : null);
    } catch {
      setPhotoError(t('persons.photo.errors.load-failed'));
    } finally {
      setIsPhotoLoading(false);
    }
  }, [id, t]);

  const loadLocations = useCallback(async () => {
    setLocationsFailed(false);
    try {
      setLocations(await listLocations());
    } catch {
      setLocationsFailed(true);
    }
  }, []);

  const loadTags = useCallback(async () => {
    setTagsError(null);
    try {
      const [tagList, values] = await Promise.all([getTags(TAG_ENTITY_PERSON), id ? getTagValues(TAG_ENTITY_PERSON, id) : []]);
      setTags(tagList);
      setSavedTagValues(values);
      setTagValues(Object.fromEntries(values.map((row) => [row.tagId, row.tagValue])));
    } catch (err) {
      setTagsError(t(`persons.tags.errors.${err instanceof TagError ? err.code : 'load'}`));
    }
  }, [id, t]);

  const loadFloors = useCallback(async () => {
    if (!canAccess(ELEVATOR_MENU)) return;
    setFloorsFailed(false);
    setElevatorsFailed(false);
    setMappedFloors(null);
    const [elevatorResult, floorResult] = await Promise.allSettled([
      searchAllElevatorsWithFloors(), id ? searchElevatorFloorsOfPerson(id) : Promise.resolve([]),
    ]);
    if (elevatorResult.status === 'fulfilled') setElevators(elevatorResult.value);
    else setElevatorsFailed(true);
    if (floorResult.status === 'fulfilled') {
      setMappedFloors(floorResult.value);
      setFloorIds(floorResult.value.map((row) => row.elevatorFloorId));
    } else {
      setFloorsFailed(true);
    }
  }, [id, canAccess]);

  useEffect(() => {
    load();
    loadPhoto();
    loadLocations();
    loadTags();
    loadFloors();
    // Reload everything only when another person is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Free the photo object URLs when they are replaced or the page closes.
  useEffect(() => () => { if (savedPhotoUrl) URL.revokeObjectURL(savedPhotoUrl); }, [savedPhotoUrl]);
  useEffect(() => () => { if (newPhoto) URL.revokeObjectURL(newPhoto.url); }, [newPhoto]);

  const selectPhoto = (file: File) => {
    if (!PHOTO_TYPES.includes(file.type)) {
      setPhotoError(t('persons.photo.errors.invalid-type'));
      return;
    }
    if (file.size === 0 || file.size > PERSON_PHOTO_MAX_BYTES) {
      setPhotoError(t('persons.photo.errors.too-large'));
      return;
    }
    setPhotoError(null);
    setNewPhoto({ file, url: URL.createObjectURL(file) });
    setIsPhotoRemoved(false);
  };

  const removePhoto = () => {
    setPhotoError(null);
    setNewPhoto(null);
    setIsPhotoRemoved(true);
  };

  const savedTagMap = Object.fromEntries((savedTagValues ?? []).map((row) => [row.tagId, row.tagValue]));
  const isLocationsDirty = !sameIds(locationIds, savedLocationIds);
  const isTagsDirty = savedTagValues !== null && !sameValues(tagValues, savedTagMap);
  const isFloorsDirty = mappedFloors !== null && !sameIds(floorIds, mappedFloors.map((row) => row.elevatorFloorId));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if ((!person && !isNew) || readOnly || isSubmitting) return;
    setErrors([]);
    setIsSubmitting(true);

    try {
      // 1. The photo goes to the temp folder first; Person/Update takes it over.
      let imagePath: string | null = null;
      if (newPhoto) {
        try {
          imagePath = await uploadImage(newPhoto.file);
        } catch (err) {
          setErrors([t(`persons.photo.errors.${err instanceof UploadError && err.code !== 'network-error' && err.code !== 'unknown'
            ? err.code : 'upload-failed'}`)]);
          tabs.setActiveTab('personal');
          return;
        }
      }
      const isImageChanged = newPhoto !== null || isPhotoRemoved;

      // 2. The person, with the photo and (when changed) the direct locations.
      const payload: PersonPayload = {
        id: person?.id ?? crypto.randomUUID(),
        personType,
        gender: gender as PersonGender,
        contractorContractId: person?.contractorContractId ?? null,
        personNumberOnDevice: Number(personNumberOnDevice),
        firstName,
        lastName,
        nationalId: nationalId || null,
        otherUniqueIdentificationCode: otherUniqueIdentificationCode || null,
        cellPhoneNumber: cellPhoneNumber || null,
        fixedTel: fixedTel || null,
        email: email || null,
        address: address || null,
        fatherName: fatherName || null,
        startDate,
        endDate: person?.endDate ?? null,
        birthday: birthday || null,
        emergencyContacts: emergencyContacts || null,
        additionalDescription: additionalDescription || null,
        // A new person starts active; activating and inactivating (with its end date) is done from the persons list.
        isActive: person?.isActive ?? true,
        fieldOfStudyId: fieldOfStudyId || null,
        positionId: positionId || null,
        inactiveDescription: person?.inactiveDescription ?? null,
        description: description || null,
        // Without updateLocations the backend keeps the direct locations; with it, locationIds replaces them all.
        locationIds: isLocationsDirty ? locationIds : null,
        updateLocations: isLocationsDirty,
        hasImage: newPhoto !== null || (!isPhotoRemoved && savedPhotoUrl !== null),
        imagePath,
        isImageChanged,
      };
      let personId: string;
      try {
        if (person) {
          await updatePerson(payload);
          personId = person.id;
        } else {
          const newId = await addPerson(payload);
          if (!newId) {
            setErrors([t('persons.partialSave.idNotFound')]);
            return;
          }
          personId = newId;
        }
      } catch (err) {
        setErrors([t(`persons.errors.${err instanceof PersonError ? err.code : 'unknown'}`)]);
        tabs.setActiveTab('personal');
        return;
      }
      if (person) {
        setSavedLocationIds(locationIds);
        if (isImageChanged) {
          setNewPhoto(null);
          setIsPhotoRemoved(false);
          loadPhoto();
        }
      }

      // 3. The other parts; the person is saved already, so a failure here is reported per part.
      const partErrors: string[] = [];
      if (isTagsDirty) {
        const savedIds = Object.fromEntries((savedTagValues ?? []).map((row) => [row.tagId, row.id]));
        try {
          await saveTagValues(TAG_ENTITY_PERSON, personId, Object.entries(tagValues).map(([tagId, tagValue]) => ({
            id: savedIds[tagId] ?? EMPTY_ID, entityId: personId, tagId, tagValue,
          })));
          if (person) await loadTags();
        } catch (err) {
          partErrors.push(t('persons.partialSave.tags', {
            reason: t(`persons.tags.errors.${err instanceof TagError ? err.code : 'unknown'}`),
          }));
        }
      }
      if (isFloorsDirty && canEditFloors) {
        try {
          await savePersonElevatorFloors(personId, floorIds, null);
          if (person) await loadFloors();
        } catch (err) {
          partErrors.push(t('persons.partialSave.elevatorFloors', {
            reason: t(`elevators.errors.${err instanceof ElevatorError ? err.code : 'unknown'}`),
          }));
        }
      }
      // A new person's device profile rows, cars and contracts.
      for (const row of pendingEnrolls) {
        try {
          await savePersonDeviceEnroll({ ...row, id: EMPTY_ID, personId }, true);
        } catch (err) {
          partErrors.push(t('persons.partialSave.device', {
            name: producerLabel(row.producerNumber, row.sdkVersion),
            reason: t(`persons.device.errors.${err instanceof PersonDeviceEnrollError ? err.code : 'unknown'}`),
          }));
        }
      }
      for (const car of pendingCars) {
        try {
          await addPersonCar(personId, car);
        } catch (err) {
          partErrors.push(t('persons.partialSave.car', {
            name: car.title, reason: t(`cars.errors.${err instanceof CarError ? err.code : 'unknown'}`),
          }));
        }
      }
      for (const { payload: contract } of pendingContracts) {
        try {
          await aggregateSaveContract({
            ...contract,
            contractPersons: contract.contractPersons.map((row) => (row.personId === NEW_PERSON_ID ? { ...row, personId } : row)),
          });
        } catch (err) {
          partErrors.push(t('persons.partialSave.contract', {
            name: contract.title, reason: t(`contracts.errors.${err instanceof ContractError ? err.code : 'unknown'}`),
          }));
        }
      }

      if (partErrors.length > 0) {
        if (person) {
          setErrors(partErrors);
        } else {
          // The person exists now: go on on its edit page, so «ذخیره» does not add it again.
          navigate(`/persons/${personId}/edit`, { replace: true, state: { ...listState, saveErrors: partErrors } });
        }
        return;
      }
      back();
    } finally {
      setIsSubmitting(false);
    }
  };

  const photoSrc = newPhoto?.url ?? (isPhotoRemoved ? null : savedPhotoUrl);
  const personName = person ? [person.firstName, person.lastName].filter(Boolean).join(' ') : '';
  // How a new person's contracts and cars name the person until it is saved.
  const newPersonName = [firstName, lastName].filter(Boolean).join(' ') || t('persons.newPerson');
  const tabLabel = (tab: PersonTab) => {
    const dirty = (tab === 'locations' && isLocationsDirty) || (tab === 'tags' && isTagsDirty) || (tab === 'elevatorFloors' && isFloorsDirty)
      || (tab === 'personal' && (newPhoto !== null || isPhotoRemoved)) || (tab === 'device' && pendingEnrolls.length > 0)
      || (tab === 'cars' && pendingCars.length > 0) || (tab === 'contracts' && pendingContracts.length > 0);
    return dirty ? `${t(`persons.tabs.${tab}`)} •` : t(`persons.tabs.${tab}`);
  };

  return (
    <Card bodyClass="@container">
      <div className="flex items-center gap-3 mb-4">
        <Button
          variant="plain"
          size="sm"
          icon={<HiOutlineArrowLeft />}
          onClick={back}
        >
          {t('persons.detail.back')}
        </Button>
        <h1 id="personFormTitle" className="min-w-0">
          {t(isNew ? 'persons.addTitle' : readOnly ? 'persons.viewTitle' : 'persons.editTitle')}
          {personName && <span className="ms-2 text-base font-normal text-gray-500 dark:text-gray-400"><bdi>{personName}</bdi></span>}
        </h1>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : hasError ? (
        <Alert type="danger" className="mb-2">
          <div className="flex items-center justify-between gap-4">
            <span>{t('persons.detail.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('persons.retry')}
            </Button>
          </div>
        </Alert>
      ) : isNew && readOnly ? (
        <Alert type="warning">{t('noAccess.message')}</Alert>
      ) : !person && !isNew ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('persons.detail.notFound')}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <FormTabList state={tabs} labelledBy="personFormTitle" label={tabLabel} />
          </div>

          {/* Only the tabs with fields to validate are in the form. The tabs with grids and dialogs stay outside: Enter in a
              grid filter or a dialog's submit (which bubbles through the React tree) must not save the person. */}
          <form id={PERSON_FORM_ID} onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField}>
          <FormTabPanel state={tabs} tab="personal">
            <FormContainer className="grid items-start gap-4 @5xl:grid-cols-2">
              <FormSection title={t('persons.formSections.identity')} disabled={readOnly}>
                <PersonPhotoField
                  src={photoSrc}
                  alt={t('persons.photo.alt', { name: personName })}
                  isBusy={isPhotoLoading}
                  readOnly={readOnly}
                  error={photoError}
                  onSelect={selectPhoto}
                  onRemove={removePhoto}
                />
                <FormItem label={t('persons.fields.firstName')} htmlFor="editPersonFirstName" asterisk>
                  <Input id="editPersonFirstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
                </FormItem>
                <FormItem label={t('persons.fields.lastName')} htmlFor="editPersonLastName" asterisk>
                  <Input id="editPersonLastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
                </FormItem>
                <FormItem label={t('persons.fields.gender')} htmlFor="editPersonGender" asterisk>
                  <select
                    id="editPersonGender"
                    className="input"
                    value={gender}
                    onChange={(e) => setGender(e.target.value ? (Number(e.target.value) as PersonGender) : '')}
                    required
                  >
                    <option value="">—</option>
                    <option value={1}>{t('persons.genders.1')}</option>
                    <option value={2}>{t('persons.genders.2')}</option>
                  </select>
                </FormItem>
                <FormItem label={t('persons.fields.nationalId')} htmlFor="editPersonNationalId">
                  <Input id="editPersonNationalId" value={nationalId} onChange={(e) => setNationalId(e.target.value)} />
                </FormItem>
                <FormItem label={t('persons.detail.fatherName')} htmlFor="editPersonFatherName">
                  <Input id="editPersonFatherName" value={fatherName} onChange={(e) => setFatherName(e.target.value)} />
                </FormItem>
                <FormItem label={t('persons.detail.birthday')} htmlFor="editPersonBirthday">
                  <DateInput id="editPersonBirthday" value={birthday} onChange={setBirthday} />
                </FormItem>
                <FormItem label={t('persons.detail.otherId')} htmlFor="editPersonOtherId">
                  <Input
                    id="editPersonOtherId"
                    value={otherUniqueIdentificationCode}
                    onChange={(e) => setOtherUniqueIdentificationCode(e.target.value)}
                  />
                </FormItem>
              </FormSection>

              {/* Registration and notes share the second column, the notes under the registration. */}
              <div className="grid gap-4">
                <FormSection title={t('persons.formSections.registration')} disabled={readOnly}>
                  <FormItem label={t('persons.fields.personNumberOnDevice')} htmlFor="editPersonNumberOnDevice" asterisk>
                    <Input
                      id="editPersonNumberOnDevice"
                      type="number"
                      value={personNumberOnDevice}
                      onChange={(e) => setPersonNumberOnDevice(e.target.value)}
                      required
                    />
                  </FormItem>
                  <FormItem label={t('persons.fields.startDate')} htmlFor="editPersonStartDate" asterisk>
                    <DateInput id="editPersonStartDate" value={startDate} onChange={setStartDate} required />
                  </FormItem>
                  <FormItem label={t('persons.fields.personType')} htmlFor="editPersonType">
                    <select
                      id="editPersonType"
                      className="input"
                      value={personType}
                      onChange={(e) => setPersonType(Number(e.target.value) as PersonType)}
                    >
                      {PERSON_TYPE_OPTIONS.map((value) => (
                        <option key={value} value={value}>
                          {t(`persons.personTypes.${value}`)}
                        </option>
                      ))}
                    </select>
                  </FormItem>
                  <FormItem label={t('persons.detail.position')} htmlFor="editPersonPosition">
                    <SearchableSelect
                      id="editPersonPosition"
                      value={positionId}
                      onChange={(value) => setPositionId(value)}
                    >
                      <option value="">—</option>
                      {positions.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </SearchableSelect>
                  </FormItem>
                  <FormItem label={t('persons.detail.fieldOfStudy')} htmlFor="editPersonFieldOfStudy">
                    <SearchableSelect
                      id="editPersonFieldOfStudy"
                      value={fieldOfStudyId}
                      onChange={(value) => setFieldOfStudyId(value)}
                    >
                      <option value="">—</option>
                      {fieldOfStudies.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </SearchableSelect>
                  </FormItem>
                </FormSection>

                <FormSection title={t('persons.formSections.notes')} disabled={readOnly}>
                  <FormItem label={t('persons.detail.description')} htmlFor="editPersonDescription">
                    <Input id="editPersonDescription" textArea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
                  </FormItem>
                  <FormItem label={t('persons.detail.additionalDescription')} htmlFor="editPersonAdditionalDescription">
                    <Input
                      id="editPersonAdditionalDescription"
                      textArea
                      rows={2}
                      value={additionalDescription}
                      onChange={(e) => setAdditionalDescription(e.target.value)}
                    />
                  </FormItem>
                </FormSection>
              </div>
            </FormContainer>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="contact">
            <FormContainer>
              <FormSection title={t('persons.formSections.contact')} disabled={readOnly}>
                <FormItem label={t('persons.fields.cellPhoneNumber')} htmlFor="editPersonCellPhone">
                  <Input id="editPersonCellPhone" value={cellPhoneNumber} onChange={(e) => setCellPhoneNumber(e.target.value)} />
                </FormItem>
                <FormItem label={t('persons.detail.fixedTel')} htmlFor="editPersonFixedTel">
                  <Input id="editPersonFixedTel" value={fixedTel} onChange={(e) => setFixedTel(e.target.value)} />
                </FormItem>
                <FormItem label={t('persons.fields.email')} htmlFor="editPersonEmail">
                  <Input id="editPersonEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </FormItem>
                <FormItem label={t('persons.detail.emergencyContacts')} htmlFor="editPersonEmergencyContacts">
                  <Input
                    id="editPersonEmergencyContacts"
                    textArea
                    rows={2}
                    value={emergencyContacts}
                    onChange={(e) => setEmergencyContacts(e.target.value)}
                  />
                </FormItem>
                <FormItem label={t('persons.detail.address')} htmlFor="editPersonAddress" className="@sm:col-span-2">
                  <Input id="editPersonAddress" textArea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
                </FormItem>
              </FormSection>
            </FormContainer>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="tags">
            {isTagsDirty && <Alert type="info" className="mb-3">{t('persons.tags.unsaved')}</Alert>}
            <PersonTagsTab tags={tags} values={tagValues} onChange={setTagValues} readOnly={readOnly}
              loadError={tagsError} onRetry={loadTags} />
          </FormTabPanel>
          </form>

          <FormTabPanel state={tabs} tab="device">
            <PersonDeviceTab personId={person?.id ?? null} readOnly={readOnly}
              pendingRows={pendingEnrolls} onPendingRowsChange={setPendingEnrolls} />
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="locations">
            <PersonLocationsTab
              personId={person?.id ?? null}
              locations={locations}
              locationsFailed={locationsFailed}
              onRetryLocations={loadLocations}
              selectedIds={locationIds}
              onChange={setLocationIds}
              readOnly={readOnly}
              canSeeOtherAccess={canAccess(LOCATION_REPORT_MENU)}
              isDirty={isLocationsDirty}
            />
          </FormTabPanel>

          {visibleTabs.includes('cars') && (
            <FormTabPanel state={tabs} tab="cars">
              <PersonCarsTab personId={person?.id ?? null} personName={person ? personName : newPersonName}
                canEdit={!readOnly && canEdit(CAR_MENU)} pendingCars={pendingCars} onPendingCarsChange={setPendingCars} />
            </FormTabPanel>
          )}

          {visibleTabs.includes('contracts') && (
            <FormTabPanel state={tabs} tab="contracts">
              <PersonContractsTab personId={person?.id ?? null} personName={person ? personName : newPersonName}
                canEdit={!readOnly && canEdit(CONTRACT_MENU)} pendingContracts={pendingContracts}
                onPendingContractsChange={setPendingContracts} />
            </FormTabPanel>
          )}

          {visibleTabs.includes('elevatorFloors') && (
            <FormTabPanel state={tabs} tab="elevatorFloors">
              <PersonElevatorFloorsTab
                elevators={elevators}
                elevatorsFailed={elevatorsFailed}
                mapped={mappedFloors ?? []}
                mappedFailed={floorsFailed}
                onRetry={loadFloors}
                selectedIds={floorIds}
                onChange={setFloorIds}
                isLoading={mappedFloors === null && !floorsFailed}
                readOnly={!canEditFloors}
                isDirty={isFloorsDirty}
              />
            </FormTabPanel>
          )}

          {!readOnly && (
            <div className="sticky bottom-0 z-10 bg-white pb-2 dark:bg-gray-800">
              <PersonFormActions
                formId={PERSON_FORM_ID}
                isSubmitting={isSubmitting}
                onCancel={back}
                error={errors.length > 0 ? errors.join(' ') : undefined}
              />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
