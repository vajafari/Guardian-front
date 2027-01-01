import type { TrafficResult } from '../types/trafficMonitoring';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

/** How long a request waits for its answer, unless the call sets its own limit. */
export const REQUEST_TIMEOUT_MS = 30_000;

export const AUTH_ENDPOINTS = {
  token: '/api/core/Auth/Token',
  refreshToken: '/api/core/Auth/RefreshToken',
  logout: '/api/core/Auth/Logout',
} as const;

/**
 * Lets the browser keep (or drop) the session cookie that the sign-in, refresh and sign-out answers carry. Requests are signed with the
 * token header; only the live WebSocket needs the cookie, because a browser cannot put a header on it.
 */
export const SESSION_COOKIE = { withCredentials: true } as const;

export const PING_ENDPOINTS = {
  keepMeOnline: '/api/Ping/KeepMeOnline',
} as const;

/** SignalR hub of the live events (traffic, devices on and off line). */
export const LIVE_EVENTS_HUB = '/api/hub/device/monitoring';

export const ACCOUNT_ENDPOINTS = {
  changePassword: '/api/core/Account/ChangePasswordByUser',
  changePasswordOnForceChange: '/api/core/Account/ChangePasswordOnForceChangeByUser',
  getCurrentUser: '/api/core/Account/GetCurrentUser',
} as const;

export const USER_PROFILE_ENDPOINTS = {
  getAll: '/api/core/UserProfile/GetAll',
  save: '/api/core/UserProfile/Save',
} as const;

export const NOTIFICATION_ENDPOINTS = {
  getMySettings: '/api/core/Notification/GetMySettings',
  saveMySettings: '/api/core/Notification/SaveMySettings',
  unreadList: '/api/core/Notification/GetUnreadList',
  unreadCount: '/api/core/Notification/GetUnreadCount',
  markAsRead: '/api/core/Notification/MarkAsRead',
} as const;

export const NOTIFICATION_RULE_ENDPOINTS = {
  definitions: '/api/core/EventNotificationRule/GetEventDefinitions',
  getAll: '/api/core/EventNotificationRule/GetAll',
  getById: (id: string) => `/api/core/EventNotificationRule/GetById/${id}`,
  save: (editing: boolean) => `/api/core/EventNotificationRule/Save/${editing ? 1 : 0}`,
  delete: (id: string) => `/api/core/EventNotificationRule/Delete/${id}`,
} as const;

export const NOTIFICATION_OPT_OUT_ENDPOINTS = {
  grid: '/api/core/EventNotificationOptOut/GridViewData',
  add: '/api/core/EventNotificationOptOut/Add',
  delete: '/api/core/EventNotificationOptOut/Delete',
} as const;

export const CAPTCHA_ENDPOINTS = {
  image: '/api/Captcha/CaptchaImage',
} as const;

/** Anonymous: the licence settings of this installation, read once when the app starts. */
export const GENERAL_INFO_ENDPOINTS = {
  getApplicationInfo: '/api/core/GeneralInfo/GetApplicationInfo',
} as const;

export const PERSON_ENDPOINTS = {
  gridView: '/api/core/Person/GridViewPersonSummary',
  gridFullInfo: '/api/core/Person/GridViewPersonFullInfo',
  gridFullInfoWithDevice: '/api/core/Person/GridViewPersonFullInfoWithDevice',
  gridFullInfoWithDeviceExcel: '/api/core/Person/GridViewPersonFullInfoWithDeviceExcel',
  gridFullInfoWithDeviceCsv: '/api/core/Person/GridViewPersonFullInfoWithDeviceCsv',
  getSummaryByIds: '/api/core/Person/GetSummaryByIds',
  searchSummaryByFullName: (itemsPerPage: number, isActive: 0 | 1 | 2) =>
    `/api/core/Person/SearchSummaryByFullName/${itemsPerPage}/${isActive}`,
  add: '/api/core/Person/Add',
  update: '/api/core/Person/Update',
  getFirstUnusedPersonNumberOnDevice: '/api/core/Person/GetFirstUnusedPersonNumberOnDevice',
  getById: '/api/core/Person/GetById',
  getImage: (personId: string) => `/api/core/Person/GetImage/${personId}`,
  activate: '/api/core/Person/PersonActivate',
  inactivate: '/api/core/Person/PersonInactive',
  sync: (personId: string) => `/api/core/Communication/SyncPerson/${personId}`,
} as const;

export const FIELD_OF_STUDY_ENDPOINTS = {
  getAll: '/api/core/FieldOfStudy/GetAll',
} as const;

export const POSITION_ENDPOINTS = {
  getAll: '/api/core/Position/GetAll',
} as const;

export const FIELD_OF_STUDY_ADMIN_ENDPOINTS = {
  gridView: '/api/core/FieldOfStudy/GridViewData',
  add: '/api/core/FieldOfStudy/Add',
  update: '/api/core/FieldOfStudy/Update',
  delete: (id: string) => `/api/core/FieldOfStudy/Delete/${id}`,
} as const;

export const POSITION_ADMIN_ENDPOINTS = {
  gridView: '/api/core/Position/GridViewData',
  getFirstUnusedNumber: '/api/core/Position/GetFirstUnusedNumber',
  add: '/api/core/Position/Add',
  update: '/api/core/Position/Update',
  delete: (id: string) => `/api/core/Position/Delete/${id}`,
} as const;

export const BUILDING_ENDPOINTS = {
  search: '/api/core/Building/Search',
  getById: (id: string) => `/api/core/Building/GetById/${id}`,
  add: '/api/core/Building/Add',
  update: '/api/core/Building/Update',
  delete: (id: string) => `/api/core/Building/Delete/${id}`,
} as const;

export const BUILDING_FLOOR_ENDPOINTS = {
  getById: (id: string) => `/api/core/BuildingFloor/GetById/${id}`,
  add: '/api/core/BuildingFloor/Add',
  update: '/api/core/BuildingFloor/Update',
  delete: (id: string) => `/api/core/BuildingFloor/Delete/${id}`,
} as const;

export const BUILDING_UNIT_ENDPOINTS = {
  gridView: '/api/core/BuildingUnit/GridView',
  getById: (id: string) => `/api/core/BuildingUnit/GetById/${id}`,
  search: '/api/core/BuildingUnit/Search',
  add: '/api/core/BuildingUnit/Add',
  update: '/api/core/BuildingUnit/Update',
  delete: (id: string) => `/api/core/BuildingUnit/Delete/${id}`,
} as const;

export const RSV_SETTING_ENDPOINTS = {
  getReservationSetting: (buildingSpaceId: string) => `/api/rsv/ReservationSetting/GetByBuildingSpaceId/${buildingSpaceId}`,
  saveReservationSetting: '/api/rsv/ReservationSetting/Save',
  deleteReservationSetting: (id: string) => `/api/rsv/ReservationSetting/Delete/${id}`,
  getMembershipSetting: (buildingSpaceId: string) => `/api/rsv/MembershipSetting/GetByBuildingSpaceId/${buildingSpaceId}`,
  saveMembershipSetting: '/api/rsv/MembershipSetting/Save',
  deleteMembershipSetting: (id: string) => `/api/rsv/MembershipSetting/Delete/${id}`,
} as const;

export const RSV_RESERVATION_ENDPOINTS = {
  getById: (id: string) => `/api/rsv/Reservation/GetById/${id}`,
  search: '/api/rsv/Reservation/Search',
  slotSearch: '/api/rsv/Reservation/SlotSearch',
  add: '/api/rsv/Reservation/Add',
  cancel: '/api/rsv/Reservation/Cancel',
  approve: (id: string) => `/api/rsv/Reservation/Approve/${id}`,
  reject: '/api/rsv/Reservation/Reject',
  calendarConflictSearch: '/api/rsv/Reservation/CalendarConflictSearch',
  calendarTemplateConflictSearch: '/api/rsv/Reservation/CalendarTemplateConflictSearch',
  mySpaces: '/api/rsv/Reservation/MySpaces',
  mySlotSearch: '/api/rsv/Reservation/MySlotSearch',
  myAdd: '/api/rsv/Reservation/MyAdd',
  mySearch: '/api/rsv/Reservation/MySearch',
  myCancel: '/api/rsv/Reservation/MyCancel',
} as const;

export const RSV_MEMBERSHIP_ENDPOINTS = {
  search: '/api/rsv/Membership/Search',
  add: '/api/rsv/Membership/Add',
  contractEndWarning: '/api/rsv/Membership/ContractEndWarning',
  cancel: '/api/rsv/Membership/Cancel',
  approve: (id: string) => `/api/rsv/Membership/Approve/${id}`,
  reject: '/api/rsv/Membership/Reject',
  mySpaces: '/api/rsv/Membership/MySpaces',
  myAdd: '/api/rsv/Membership/MyAdd',
  myContractEndWarning: '/api/rsv/Membership/MyContractEndWarning',
  mySearch: '/api/rsv/Membership/MySearch',
  myCancel: '/api/rsv/Membership/MyCancel',
} as const;

export const LICENSE_ENDPOINTS = {
  updateFromServer: '/api/core/License/UpdateFromServer',
  updateFromFile: '/api/core/License/UpdateFromFile',
} as const;
/** The server itself waits for the company server (LicenseSettings:TimeoutInSecond, 30 by default), so the browser waits longer. */
export const LICENSE_SERVER_TIMEOUT_MS = 90_000;

export const SYSTEM_CONFIG_ENDPOINTS = {
  get: '/api/core/Config/GetSystemConfig',
  save: '/api/core/Config/SaveSystemConfig',
} as const;

export const VISITOR_SETTING_ENDPOINTS = {
  get: '/api/core/VisitorSetting/Get',
  save: '/api/core/VisitorSetting/Save',
  getValidationQuery: '/api/core/VisitorSetting/GetValidationQuery',
  saveValidationQuery: '/api/core/VisitorSetting/SaveValidationQuery',
};

export const VISITOR_FORM_ENDPOINTS = {
  gridView: '/api/core/VisitorForm/GridViewData',
  getById: (id: string) => `/api/core/VisitorForm/GetById/${id}`,
  getPlaces: '/api/core/VisitorForm/GetPlaces',
  getLogChangeData: (id: string) => `/api/core/VisitorForm/GetLogChangeData/${id}`,
  save: (editMode: 0 | 1) => `/api/core/VisitorForm/Save/${editMode}`,
  cancel: '/api/core/VisitorForm/Cancel',
  approve: (id: string) => `/api/core/VisitorForm/Approve/${id}`,
  reject: '/api/core/VisitorForm/Reject',
  returnCard: (id: string) => `/api/core/VisitorForm/ReturnCard/${id}`,
  qrCode: (id: string) => `/api/core/VisitorForm/QrCode/${id}`,
  faceImage: (id: string) => `/api/core/VisitorForm/FaceImage/${id}`,
  myGridView: '/api/core/VisitorForm/MyGridViewData',
  myPlaces: '/api/core/VisitorForm/MyPlaces',
  myAdd: '/api/core/VisitorForm/MyAdd',
  myCancel: '/api/core/VisitorForm/MyCancel',
  myQrCode: (id: string) => `/api/core/VisitorForm/MyQrCode/${id}`,
  myParkPlaceGroups: '/api/core/VisitorForm/MyParkPlaceGroups',
};

export const SURVEY_ENDPOINTS = {
  gridView: '/api/core/Survey/GridViewData',
  getById: (id: string) => `/api/core/Survey/GetById/${id}`,
  save: (editMode: 0 | 1) => `/api/core/Survey/Save/${editMode}`,
  publish: (id: string) => `/api/core/Survey/Publish/${id}`,
  close: (id: string) => `/api/core/Survey/Close/${id}`,
  copy: (id: string) => `/api/core/Survey/Copy/${id}`,
  delete: (id: string) => `/api/core/Survey/Delete/${id}`,
  participationGridView: (surveyId: string) => `/api/core/Survey/ParticipationGridViewData/${surveyId}`,
  participationGetById: (id: string) => `/api/core/Survey/ParticipationGetById/${id}`,
  nonRespondentGridView: (surveyId: string) => `/api/core/Survey/NonRespondentGridViewData/${surveyId}`,
  answersExcel: (surveyId: string) => `/api/core/Survey/AnswersExcel/${surveyId}`,
  statistics: '/api/core/Survey/Statistics',
  textAnswerGridView: (surveyId: string, questionId: string) => `/api/core/Survey/TextAnswerGridViewData/${surveyId}/${questionId}`,
  mySearch: '/api/core/Survey/MySearch',
  myGetForAnswer: (surveyId: string, placeId: string) => `/api/core/Survey/MyGetForAnswer/${surveyId}/${placeId}`,
  myAnswer: '/api/core/Survey/MyAnswer',
  myResult: (surveyId: string) => `/api/core/Survey/MyResult/${surveyId}`,
} as const;

export const BUILDING_SPACE_ENDPOINTS = {
  gridView: '/api/core/BuildingSpace/GridView',
  search: '/api/core/BuildingSpace/Search',
  add: '/api/core/BuildingSpace/Add',
  update: '/api/core/BuildingSpace/Update',
  getById: (id: string) => `/api/core/BuildingSpace/GetById/${id}`,
  delete: (id: string) => `/api/core/BuildingSpace/Delete/${id}`,
} as const;

export const DEVICE_ENDPOINTS = {
  getFirstUnusedNumber: '/api/core/Device/GetFirstUnusedNumber',
  getActiveProducer: '/api/core/Device/GetActiveProducer',
  gridView: '/api/core/Device/GridViewData',
  /** Every device with its titles, without its password, IP address and settings: for the reports, whose users may not manage devices. */
  getAllWithoutPassword: '/api/core/Device/GetAllWithoutPassword',
  /** Devices with their titles, by id. */
  getFullInfoByIds: '/api/core/Device/GetFullInfoByIds',
  /** Boards only; a reader is saved with its door (BuildingDoor/Save). */
  save: (editMode: 0 | 1) => `/api/core/Device/Save/${editMode}`,
  delete: (id: string) => `/api/core/Device/Delete/${id}`,
} as const;

export const CALENDAR_TEMPLATE_ENDPOINTS = {
  getById: (id: string) => `/api/core/CalendarTemplate/GetById/${id}`,
  getFirstUnusedNumber: '/api/core/CalendarTemplate/GetFirstUnusedNumber',
  getAll: '/api/core/CalendarTemplate/GetAll',
  gridView: '/api/core/CalendarTemplate/GridViewData',
  save: '/api/core/CalendarTemplate/Save',
  delete: (id: string) => `/api/core/CalendarTemplate/Delete/${id}`,
} as const;

export const CALENDAR_ENDPOINTS = {
  getById: (id: string) => `/api/core/Calendar/GetById/${id}`,
  getFirstUnusedNumber: '/api/core/Calendar/GetFirstUnusedNumber',
  getAll: '/api/core/Calendar/GetAll',
  gridView: '/api/core/Calendar/GridViewData',
  save: (editMode: 0 | 1) => `/api/core/Calendar/Save/${editMode}`,
  delete: (id: string) => `/api/core/Calendar/Delete/${id}`,
} as const;

export const GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS = {
  getById: (id: string) => `/api/core/GuardianControllerAccessLevel/GetById/${id}`,
  getFirstUnusedNumber: '/api/core/GuardianControllerAccessLevel/GetFirstUnusedNumber',
  getAll: '/api/core/GuardianControllerAccessLevel/GetAll',
  getDoors: (id: string) => `/api/core/GuardianControllerAccessLevel/GetDoors/${id}`,
  gridView: '/api/core/GuardianControllerAccessLevel/GridViewData',
  save: (editMode: 0 | 1) => `/api/core/GuardianControllerAccessLevel/Save/${editMode}`,
  delete: (id: string) => `/api/core/GuardianControllerAccessLevel/Delete/${id}`,
  sendToDevice: (deviceId: string, id: string) => `/api/core/GuardianControllerAccessLevel/SendToDevice/${deviceId}/${id}`,
} as const;

/** The ports of a board are read and saved only by the board designer. */
export const GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS = {
  getAllByDevice: (deviceId: string) => `/api/core/GuardianControllerIoPort/GetAll/${deviceId}`,
  save: (editMode: 0 | 1) => `/api/core/GuardianControllerIoPort/Save/${editMode}`,
  delete: (id: string) => `/api/core/GuardianControllerIoPort/Delete/${id}`,
} as const;

export const GUARDIAN_CONTROLLER_RELAY_ENDPOINTS = {
  getAllByDevice: (deviceId: string) => `/api/core/GuardianControllerRelay/GetAll/${deviceId}`,
  save: (editMode: 0 | 1) => `/api/core/GuardianControllerRelay/Save/${editMode}`,
  delete: (id: string) => `/api/core/GuardianControllerRelay/Delete/${id}`,
} as const;

export const GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS = {
  getById: (id: string) => `/api/core/GuardianControllerAccessGroup/GetById/${id}`,
  getFirstUnusedNumber: '/api/core/GuardianControllerAccessGroup/GetFirstUnusedNumber',
  getAll: '/api/core/GuardianControllerAccessGroup/GetAll',
  gridView: '/api/core/GuardianControllerAccessGroup/GridViewData',
  save: (editMode: 0 | 1) => `/api/core/GuardianControllerAccessGroup/Save/${editMode}`,
  delete: (id: string) => `/api/core/GuardianControllerAccessGroup/Delete/${id}`,
  sendToDevice: (deviceId: string, id: string) => `/api/core/GuardianControllerAccessGroup/SendToDevice/${deviceId}/${id}`,
} as const;

/** The doors, each with its board settings, its reader and (for a parking door) its plate camera. */
export const BUILDING_DOOR_ENDPOINTS = {
  getById: (id: string) => `/api/core/BuildingDoor/GetById/${id}`,
  searchFullInfo: '/api/core/BuildingDoor/SearchFullInfo',
  gridView: '/api/core/BuildingDoor/GridViewData',
  gridViewExcel: '/api/core/BuildingDoor/GridViewDataExcel',
  gridViewCsv: '/api/core/BuildingDoor/GridViewDataCsv',
  save: (editMode: 0 | 1) => `/api/core/BuildingDoor/Save/${editMode}`,
  delete: (id: string) => `/api/core/BuildingDoor/Delete/${id}`,
} as const;

export const GUARDIAN_CONTROLLER_BOARD_ENDPOINTS = {
  getModels: '/api/core/GuardianControllerBoard/GetModels',
  sendHardwareConfig: (deviceId: string) => `/api/core/GuardianControllerBoard/SendHardwareConfig/${deviceId}`,
  fullSync: (deviceId: string) => `/api/core/GuardianControllerBoard/FullSync/${deviceId}`,
  openDoor: (doorId: string) => `/api/core/Communication/OpenDoorById/${doorId}`,
  openDoorPermanent: (doorId: string) => `/api/core/Communication/OpenDoorPermanentById/${doorId}`,
  closeDoorPermanent: (doorId: string) => `/api/core/Communication/CloseDoorPermanentById/${doorId}`,
  lockDoorPermanent: (doorId: string) => `/api/core/Communication/LockDoorPermanentById/${doorId}`,
} as const;

export const GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS = {
  getById: (id: string) => `/api/core/GuardianControllerTempAccessPerson/GetById/${id}`,
  gridView: '/api/core/GuardianControllerTempAccessPerson/GridViewData',
  save: (editMode: 0 | 1) => `/api/core/GuardianControllerTempAccessPerson/Save/${editMode}`,
  delete: (id: string) => `/api/core/GuardianControllerTempAccessPerson/Delete/${id}`,
  sync: '/api/core/GuardianControllerTempAccessPerson/Sync',
  deleteFromDevices: '/api/core/GuardianControllerTempAccessPerson/DeleteFromDevices',
} as const;

export const GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS = {
  getAllByDevice: (deviceId: string) => `/api/core/GuardianControllerWiegand/GetAll/${deviceId}`,
  save: (editMode: 0 | 1) => `/api/core/GuardianControllerWiegand/Save/${editMode}`,
  delete: (id: string) => `/api/core/GuardianControllerWiegand/Delete/${id}`,
} as const;

export const CAMERA_ENDPOINTS = {
  gridView: '/api/core/Camera/GridViewData',
  getById: (id: string) => `/api/core/Camera/GetById/${id}`,
  save: (editMode: 0 | 1) => `/api/core/Camera/Save/${editMode}`,
  delete: (id: string) => `/api/core/Camera/Delete/${id}`,
  /** Cameras of the current user for the live monitoring page and the door form (no credentials, no RTSP string). */
  getAll: '/api/core/Camera/GetAllCameras',
  liveView: (id: string) => `/api/core/Camera/GetLiveViewModel/${id}`,
  pingLiveServer: '/api/core/Camera/PingMediaMtx',
  /** Sends the list of all cameras to the camera service (it also goes by itself after every save). */
  register: '/api/core/Camera/RegisterCameras',
} as const;

export const NETWORK_VIDEO_RECORDER_ENDPOINTS = {
  gridView: '/api/core/NetworkVideoRecorder/GridViewData',
  /** Id, title and active flag of every video recorder: the choices of the camera form. */
  getAll: '/api/core/NetworkVideoRecorder/GetAll',
  save: (editMode: 0 | 1) => `/api/core/NetworkVideoRecorder/Save/${editMode}`,
  delete: (id: string) => `/api/core/NetworkVideoRecorder/Delete/${id}`,
  /** Sends the list of all video recorders to the camera service (it also goes by itself after every save). */
  register: '/api/core/NetworkVideoRecorder/RegisterNvrs',
} as const;

/** The rules «this event of this door makes this camera take a photo or record a movie»; roles of the cameras menu. */
export const CAMERA_ACTION_ENDPOINTS = {
  gridView: '/api/core/CameraAction/GridViewData',
  save: (editMode: 0 | 1) => `/api/core/CameraAction/Save/${editMode}`,
  delete: (id: string) => `/api/core/CameraAction/Delete/${id}`,
} as const;

export const DEVICE_TYPE_ENDPOINTS = {
  getAll: '/api/core/DeviceType/GetAllDeviceTypes',
} as const;

export const ELEVATOR_ENDPOINTS = {
  /** Every elevator the user may see, with its floors; also open to the menus of the door, unit, space and access group forms. */
  getAll: '/api/core/Elevator/GetAll',
  gridView: '/api/core/Elevator/GridViewData',
  search: '/api/core/Elevator/Search',
  searchFullInfo: '/api/core/Elevator/SearchFullInfo',
  save: (editMode: 0 | 1) => `/api/core/Elevator/Save/${editMode}`,
  delete: (id: string) => `/api/core/Elevator/Delete/${id}`,
  saveElevatorFloorBuildingUnits: '/api/core/Elevator/SaveElevatorFloorBuildingUnits',
  saveElevatorFloorBuildingSpaces: '/api/core/Elevator/SaveElevatorFloorBuildingSpaces',
  setFloorState: '/api/core/Communication/ElevatorFloorSetState',
} as const;

export const PARKING_ENDPOINTS = {
  getById: (id: string) => `/api/core/Parking/GetById/${id}`,
  getAll: '/api/core/Parking/GetAll',
  gridView: '/api/core/Parking/GridViewData',
  add: '/api/core/Parking/Add',
  update: '/api/core/Parking/Update',
  delete: (id: string) => `/api/core/Parking/Delete/${id}`,
} as const;

export const PARK_PLACE_GROUP_ENDPOINTS = {
  getById: (id: string) => `/api/core/ParkPlaceGroup/GetById/${id}`,
  getAll: '/api/core/ParkPlaceGroup/GetAll',
  gridView: '/api/core/ParkPlaceGroup/GridViewData',
  add: '/api/core/ParkPlaceGroup/Add',
  update: '/api/core/ParkPlaceGroup/Update',
  delete: (id: string) => `/api/core/ParkPlaceGroup/Delete/${id}`,
} as const;

export const ATTENDANCE_ENDPOINTS = {
  gridView: '/api/core/Attendance/GridViewData',
  gridViewInvalid: '/api/core/Attendance/GridViewInvalidAttendance',
  gridViewParking: '/api/core/Attendance/GridViewParkingAttendance',
  gridViewCarsInParking: '/api/core/Attendance/GridViewCarsInParking',
  // The photos and movies of one row. Each report has its own pair, open to whoever sees the row in that report.
  filesInfo: (id: string) => `/api/core/Attendance/GetFilesInfo/${id}`,
  file: (id: string, fileNameInBase64: string) => `/api/core/Attendance/GetFile/${id}/${fileNameInBase64}`,
  invalidFilesInfo: (id: string) => `/api/core/Attendance/GetInvalidAttendanceFilesInfo/${id}`,
  invalidFile: (id: string, fileNameInBase64: string) => `/api/core/Attendance/GetInvalidAttendanceFile/${id}/${fileNameInBase64}`,
  parkingFilesInfo: (id: string) => `/api/core/Attendance/GetParkingAttendanceFilesInfo/${id}`,
  parkingFile: (id: string, fileNameInBase64: string) => `/api/core/Attendance/GetParkingAttendanceFile/${id}/${fileNameInBase64}`,
  // The traffic monitoring page: only access to the building counts, as for the live events. `eventType`: 1 a pass, 2 a refused one.
  latestForMonitoring: '/api/core/Attendance/GetLatestRecordsForMonitoring',
  monitoringFilesInfo: (eventType: TrafficResult, id: string) => `/api/core/Attendance/GetMonitoringFilesInfo/${eventType}/${id}`,
  monitoringFile: (eventType: TrafficResult, id: string, fileNameInBase64: string) =>
    `/api/core/Attendance/GetMonitoringFile/${eventType}/${id}/${fileNameInBase64}`,
  monitoringPersonImage: (eventType: TrafficResult, id: string) => `/api/core/Attendance/GetMonitoringPersonImage/${eventType}/${id}`,
  saveInvalidDescription: '/api/core/Attendance/UpdateInvalidAttendanceDescription',
} as const;

/** The events that a board or a reader reported (door forced open, exit button, ...). */
export const DEVICE_LOG_ENDPOINTS = {
  gridView: '/api/core/DeviceLog/GridViewData',
  filesInfo: (id: string) => `/api/core/DeviceLog/GetFilesInfo/${id}`,
  file: (id: string, fileNameInBase64: string) => `/api/core/DeviceLog/GetFile/${id}/${fileNameInBase64}`,
  saveDescription: '/api/core/DeviceLog/SaveDescription',
} as const;

export const PERSON_DOOR_ACCESS_REPORT_ENDPOINTS = {
  report: '/api/core/Person/DoorAccessReport',
} as const;

/** Temporary uploads: the answer is the temp path that a later save (e.g. Person/Update ImagePath) takes over. */
export const UPLOAD_ENDPOINTS = {
  image: '/api/core/Upload/Image',
} as const;

/** Tags and their values on entities (TagController); the entity type is EntityTypeEnumeration (1 = person). */
export const TAG_ENDPOINTS = {
  getByEntityType: (entityType: number) => `/api/core/Tag/GetByEntityType/${entityType}`,
  getValues: (entityType: number, entityId: string) => `/api/core/Tag/GetTagValuesByEntityIdAndType/${entityType}/${entityId}`,
  saveValues: (entityType: number) => `/api/core/Tag/SaveTagValue/${entityType}`,
} as const;

export const CAR_ENDPOINTS = {
  getById: (id: string) => `/api/core/Car/GetById/${id}`,
  getByPersonId: (personId: string) => `/api/core/Car/GetByPersonId/${personId}`,
  gridView: '/api/core/Car/GridViewData',
  addPersonCar: (personId: string) => `/api/core/Car/AddPersonCar/${personId}`,
  updatePersonCar: (personId: string) => `/api/core/Car/UpdatePersonCar/${personId}`,
  delete: (id: string) => `/api/core/Car/Delete/${id}`,
  saveCarParkPlaceGroups: '/api/core/Car/SaveCarParkPlaceGroups',
} as const;

export const CONTRACT_ENDPOINTS = {
  gridView: '/api/core/Contract/GridView',
  getById: (id: string) => `/api/core/Contract/GetById/${id}`,
  aggregateSave: '/api/core/Contract/AggregateSave',
  aggregateUpdate: '/api/core/Contract/AggregateUpdate',
  aggregateDelete: (id: string) => `/api/core/Contract/AggregateDelete/${id}`,
  mySearch: '/api/core/Contract/MySearch',
} as const;

export const CONTRACT_PERSON_ENDPOINTS = {
  search: '/api/core/ContractPerson/Search',
} as const;

export const PERSON_DEVICE_ENROLL_ENDPOINTS = {
  getByPersonId: (personId: string) => `/api/core/PersonDeviceEnrollData/GetDeviceEnrollDataById/${personId}`,
  getVisibleImages: (personId: string) => `/api/core/PersonDeviceEnrollData/GetVisibleImagesById/${personId}`,
  /** The general row of one producer + SDK version (no device). */
  saveGeneral: '/api/core/PersonDeviceEnrollData/SaveGeneral',
  /** A row of one device. */
  add: '/api/core/PersonDeviceEnrollData/Add',
  update: '/api/core/PersonDeviceEnrollData/Update',
  delete: (id: string) => `/api/core/PersonDeviceEnrollData/DeletePersonDeviceEnroll/${id}`,
  /** One visible-light image (PersonTemplate); the images come from the devices, there is no add or edit. */
  deleteVisibleImage: (id: string) => `/api/core/PersonDeviceEnrollData/DeleteVisibleImage/${id}`,
} as const;

export const CONTRACTOR_ENDPOINTS = {
  gridView: '/api/core/Contractor/GridViewData',
  getById: (id: string) => `/api/core/Contractor/GetById/${id}`,
  add: '/api/core/Contractor/Add',
  update: '/api/core/Contractor/Update',
  delete: (id: string) => `/api/core/Contractor/Delete/${id}`,
} as const;

export const CONTRACTOR_CONTRACT_ENDPOINTS = {
  gridView: '/api/core/ContractorContract/GridViewData',
  getAllByContractorId: (contractorId: string) => `/api/core/ContractorContract/GetAllByContractorId/${contractorId}`,
  add: '/api/core/ContractorContract/Add',
  update: '/api/core/ContractorContract/Update',
  delete: (id: string) => `/api/core/ContractorContract/Delete/${id}`,
} as const;

export const USER_GROUP_ENDPOINTS = {
  getAll: '/api/core/UserGroup/GetAll',
  getById: (id: string) => `/api/core/UserGroup/GetById?Id=${id}&E=1&S=1&C=1&M=1&Ga=1&Gaf=1`,
  add: '/api/core/UserGroup/Add',
  update: '/api/core/UserGroup/Save',
  delete: (id: string) => `/api/core/UserGroup/Delete/${id}`,
} as const;

export const USER_ENDPOINTS = {
  gridView: '/api/core/Account/GridViewDataSummary',
  gridExcel: '/api/core/Account/GridViewDataSummaryExcel',
  gridCsv: '/api/core/Account/GridViewDataSummaryCsv',
  save: (forceLogoutOnUserChange: 0 | 1) => `/api/core/Account/Save/${forceLogoutOnUserChange}`,
  delete: (id: string) => `/api/core/Account/Delete/${id}`,
} as const;

export const FIN_SETUP_ENDPOINTS = {
  quickSetup: '/api/fin/FinSetup/QuickSetup',
  residentUsers: '/api/fin/FinSetup/ResidentUsers',
  menuBundleApply: '/api/fin/FinSetup/MenuBundleApply',
  numberFormats: '/api/fin/FinSetup/NumberFormats',
  numberFormatSave: '/api/fin/FinSetup/NumberFormatSave',
} as const;

export const FIN_REFERENCE_DATA_ENDPOINTS = {
  searchAccountingEntities: '/api/fin/AccountingEntity/Search',
  searchFiscalYears: '/api/fin/FiscalYear/Search',
  searchFiscalPeriods: '/api/fin/FiscalPeriod/Search',
  searchFunds: '/api/fin/Fund/Search',
  searchCostCategories: '/api/fin/CostCategory/Search',
  searchAccountingEntityBuildings: '/api/fin/AccountingEntityBuilding/SearchFullInfo',
  searchChartOfAccounts: '/api/fin/ChartOfAccount/Search',
} as const;

export const CHARGE_PLAN_ENDPOINTS = {
  gridView: '/api/fin/ChargePlan/GridView',
  getById: (id: string) => `/api/fin/ChargePlan/GetById/${id}`,
  add: '/api/fin/ChargePlan/Add',
  update: '/api/fin/ChargePlan/Update',
  delete: (id: string) => `/api/fin/ChargePlan/Delete/${id}`,
} as const;

export const CHARGE_COMPONENT_ENDPOINTS = {
  search: '/api/fin/ChargeComponent/Search',
  add: '/api/fin/ChargeComponent/Add',
  update: '/api/fin/ChargeComponent/Update',
  delete: (id: string) => `/api/fin/ChargeComponent/Delete/${id}`,
} as const;

export const CHARGE_COEFFICIENT_ENDPOINTS = {
  search: '/api/fin/ChargeCoefficient/Search',
  add: '/api/fin/ChargeCoefficient/Add',
  update: '/api/fin/ChargeCoefficient/Update',
  delete: (id: string) => `/api/fin/ChargeCoefficient/Delete/${id}`,
} as const;

export const CHARGE_DISCOUNT_ENDPOINTS = {
  search: '/api/fin/ChargeDiscount/Search',
  add: '/api/fin/ChargeDiscount/Add',
  update: '/api/fin/ChargeDiscount/Update',
  delete: (id: string) => `/api/fin/ChargeDiscount/Delete/${id}`,
} as const;

export const SERVICE_BILLING_TYPE_ENDPOINTS = {
  gridView: '/api/fin/ServiceBillingType/GridView',
  getById: (id: string) => `/api/fin/ServiceBillingType/GetById/${id}`,
  search: '/api/fin/ServiceBillingType/Search',
  add: '/api/fin/ServiceBillingType/Add',
  update: '/api/fin/ServiceBillingType/Update',
  delete: (id: string) => `/api/fin/ServiceBillingType/Delete/${id}`,
} as const;

export const CHARGE_ISSUE_ENDPOINTS = {
  gridView: '/api/fin/ChargeIssue/GridView',
  getById: (id: string) => `/api/fin/ChargeIssue/GetById/${id}`,
  preview: '/api/fin/ChargeIssue/Preview',
  add: '/api/fin/ChargeIssue/Add',
  cancel: '/api/fin/ChargeIssue/Cancel',
} as const;

export const SERVICE_BILLING_ENDPOINTS = {
  gridView: '/api/fin/ServiceBilling/GridView',
  getById: (id: string) => `/api/fin/ServiceBilling/GetById/${id}`,
  add: '/api/fin/ServiceBilling/Add',
  cancel: '/api/fin/ServiceBilling/Cancel',
} as const;

export const PARTY_ENDPOINTS = {
  searchFullInfo: '/api/fin/Party/SearchFullInfo',
  add: '/api/fin/Party/Add',
} as const;

export const LATE_FEE_RUN_ENDPOINTS = {
  gridView: '/api/fin/LateFeeRun/GridView',
  getById: (id: string) => `/api/fin/LateFeeRun/GetById/${id}`,
  preview: '/api/fin/LateFeeRun/Preview',
  add: '/api/fin/LateFeeRun/Add',
  cancel: '/api/fin/LateFeeRun/Cancel',
} as const;

export const CASH_ACCOUNT_ENDPOINTS = {
  gridView: '/api/fin/CashAccount/GridView',
  getById: (id: string) => `/api/fin/CashAccount/GetById/${id}`,
  search: '/api/fin/CashAccount/Search',
  add: '/api/fin/CashAccount/Add',
  update: '/api/fin/CashAccount/Update',
  delete: (id: string) => `/api/fin/CashAccount/Delete/${id}`,
} as const;

export const RECEIPT_ENDPOINTS = {
  gridView: '/api/fin/Receipt/GridView',
  getById: (id: string) => `/api/fin/Receipt/GetById/${id}`,
  add: '/api/fin/Receipt/Add',
  cancel: '/api/fin/Receipt/Cancel',
} as const;

export const RECEIVABLE_ENDPOINTS = {
  searchFullInfo: '/api/fin/Receivable/SearchFullInfo',
} as const;

export const CHEQUE_ENDPOINTS = {
  gridView: '/api/fin/Cheque/GridView',
  getById: (id: string) => `/api/fin/Cheque/GetById/${id}`,
  search: '/api/fin/Cheque/Search',
  searchFullInfo: '/api/fin/Cheque/SearchFullInfo',
  add: '/api/fin/Cheque/Add',
  update: '/api/fin/Cheque/Update',
  delete: (id: string) => `/api/fin/Cheque/Delete/${id}`,
} as const;

export const CHEQUE_FATE_ENDPOINTS = {
  gridView: '/api/fin/ChequeFate/GridView',
  getById: (id: string) => `/api/fin/ChequeFate/GetById/${id}`,
  add: '/api/fin/ChequeFate/Add',
  cancel: '/api/fin/ChequeFate/Cancel',
} as const;

export const PARTY_PAYMENT_ENDPOINTS = {
  gridView: '/api/fin/PartyPayment/GridView',
  getById: (id: string) => `/api/fin/PartyPayment/GetById/${id}`,
  add: '/api/fin/PartyPayment/Add',
  cancel: '/api/fin/PartyPayment/Cancel',
} as const;

export const EXPENSE_INVOICE_ENDPOINTS = {
  gridView: '/api/fin/ExpenseInvoice/GridView',
  getById: (id: string) => `/api/fin/ExpenseInvoice/GetById/${id}`,
  searchFullInfo: '/api/fin/ExpenseInvoice/SearchFullInfo',
  add: '/api/fin/ExpenseInvoice/Add',
  cancel: '/api/fin/ExpenseInvoice/Cancel',
} as const;

export const CASH_TRANSFER_ENDPOINTS = {
  gridView: '/api/fin/CashTransfer/GridView',
  getById: (id: string) => `/api/fin/CashTransfer/GetById/${id}`,
  add: '/api/fin/CashTransfer/Add',
  cancel: '/api/fin/CashTransfer/Cancel',
} as const;

export const FUND_TRANSFER_ENDPOINTS = {
  gridView: '/api/fin/FundTransfer/GridView',
  getById: (id: string) => `/api/fin/FundTransfer/GetById/${id}`,
  add: '/api/fin/FundTransfer/Add',
  cancel: '/api/fin/FundTransfer/Cancel',
} as const;

export const FORGIVENESS_ENDPOINTS = {
  gridView: '/api/fin/Forgiveness/GridView',
  getById: (id: string) => `/api/fin/Forgiveness/GetById/${id}`,
  add: '/api/fin/Forgiveness/Add',
  cancel: '/api/fin/Forgiveness/Cancel',
} as const;

export const PAYROLL_ENDPOINTS = {
  gridView: '/api/fin/Payroll/GridView',
  getById: (id: string) => `/api/fin/Payroll/GetById/${id}`,
  add: '/api/fin/Payroll/Add',
  cancel: '/api/fin/Payroll/Cancel',
} as const;

export const UNIDENTIFIED_DEPOSIT_ENDPOINTS = {
  gridView: '/api/fin/UnidentifiedDeposit/GridView',
  getById: (id: string) => `/api/fin/UnidentifiedDeposit/GetById/${id}`,
  searchFullInfo: '/api/fin/UnidentifiedDeposit/SearchFullInfo',
  add: '/api/fin/UnidentifiedDeposit/Add',
  cancel: '/api/fin/UnidentifiedDeposit/Cancel',
} as const;

export const BUILDING_DEPOSIT_ENDPOINTS = {
  gridView: '/api/fin/BuildingDeposit/GridView',
  getById: (id: string) => `/api/fin/BuildingDeposit/GetById/${id}`,
  add: '/api/fin/BuildingDeposit/Add',
  update: '/api/fin/BuildingDeposit/Update',
  delete: (id: string) => `/api/fin/BuildingDeposit/${id}`,
  movementAdd: '/api/fin/BuildingDeposit/MovementAdd',
  movementCancel: '/api/fin/BuildingDeposit/MovementCancel',
} as const;

export const FIN_REPORT_ENDPOINTS = {
  debtorGridView: '/api/fin/FinReport/DebtorGridView',
  statementGridView: '/api/fin/FinReport/StatementGridView',
  statementSummary: '/api/fin/FinReport/StatementSummary',
  expenseGroupGridView: '/api/fin/FinReport/ExpenseGroupGridView',
  budgetGridView: '/api/fin/FinReport/BudgetGridView',
  spaceProfitGridView: '/api/fin/FinReport/SpaceProfitGridView',
  funds: '/api/fin/FinReport/Funds',
  chequeGridView: '/api/fin/FinReport/ChequeGridView',
  partyLedgerGridView: '/api/fin/FinReport/PartyLedgerGridView',
  partyLedgerSummary: '/api/fin/FinReport/PartySummary',
  myStatementGridView: '/api/fin/FinReport/MyStatementGridView',
  myStatementSummary: '/api/fin/FinReport/MyStatementSummary',
  chargeIssueReport: (id: string) => `/api/fin/FinReport/ChargeIssue/${id}`,
  trialBalanceGridView: '/api/fin/FinReport/TrialBalanceGridView',
  ledgerGridView: '/api/fin/FinReport/LedgerGridView',
  annual: '/api/fin/FinReport/Annual',
  annualExcel: '/api/fin/FinReport/AnnualExcel',
  annualPrint: '/api/fin/FinReport/AnnualPrint',
} as const;

export const JOURNAL_ENTRY_ENDPOINTS = {
  gridView: '/api/fin/JournalEntry/GridView',
  getById: (id: string) => `/api/fin/JournalEntry/GetById/${id}`,
} as const;
