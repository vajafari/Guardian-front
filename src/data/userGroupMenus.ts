/**
 * Menu codes and keys follow Guardian.Api.Assets.Auth.UserMenuCodeConstants.
 *
 * The user group form lists the menus by section, in the order of this array. The first three sections are the side menu's
 * «اطلاعات پایه», «ساختمان و ملک» and «دوربین مدار بسته» groups (keep their names equal to `menu.baseInfoGroup`,
 * `menu.propertyGroup` and `menu.cctvGroup` in fa.json) and hold the menus the side menu shows there, whatever
 * their backend code range; the other sections keep the backend's numbered ones. A side-menu page without a code of its own is
 * listed with the pages that share its code: the units page uses BuildingManagement (4) like the buildings, floors, spaces and
 * contracts pages, so that row names them all.
 * Titles are Persian only, like the rest of this list.
 */
export interface MenuCatalogEntry {
  code: number;
  backendKeyName: string;
  section: string;
  title: string;
}

const BASE_INFO_SECTION = 'اطلاعات پایه';
const PROPERTY_SECTION = 'ساختمان و ملک';
const CCTV_SECTION = 'دوربین مدار بسته';

export const USER_GROUP_MENU_CATALOG: MenuCatalogEntry[] = [
  { code: 6, backendKeyName: 'PersonManagement', section: BASE_INFO_SECTION, title: 'مدیریت افراد' },
  { code: 12, backendKeyName: 'ContractorManagement', section: BASE_INFO_SECTION, title: 'مدیریت پیمانکاران' },
  { code: 14, backendKeyName: 'FieldOfStudyManagement', section: BASE_INFO_SECTION, title: 'رشته‌های تحصیلی' },
  { code: 3, backendKeyName: 'PositionManagement', section: BASE_INFO_SECTION, title: 'سمت‌ها' },
  { code: 4, backendKeyName: 'BuildingManagement', section: PROPERTY_SECTION, title: 'ساختمان‌ها، واحدها، فضاها و قراردادها' },
  { code: 2105, backendKeyName: 'AccessControlElevatorManagement', section: PROPERTY_SECTION, title: 'آسانسور' },
  { code: 1001, backendKeyName: 'CameraManagement', section: CCTV_SECTION, title: 'دوربین‌ها' },
  { code: 1008, backendKeyName: 'NetworkVideoRecorderManagement', section: CCTV_SECTION, title: 'دستگاه‌های ضبط تصویر (NVR)' },
  { code: 1007, backendKeyName: 'MonitoringGeneralCamera', section: CCTV_SECTION, title: 'نظارت تصویری' },
  { code: 8, backendKeyName: 'UserManagement', section: '1 اطلاعات پایه > 1 عمومی', title: 'کاربران' },
  { code: 9, backendKeyName: 'UserGroupManagement', section: '1 اطلاعات پایه > 1 عمومی', title: 'گروه‌های دسترسی' },
  { code: 99, backendKeyName: 'SoftwareConfig', section: '1 اطلاعات پایه > 1 عمومی', title: 'تنظیمات نرم افزار' },
  { code: 1000, backendKeyName: 'DeviceManagement', section: '1000 ارتباطات', title: 'دستگاه‌ها و درب‌ها' },
  { code: 1002, backendKeyName: 'DeviceSendData', section: '1000 ارتباطات', title: 'ارسال اطلاعات به دستگاه' },
  { code: 1003, backendKeyName: 'DeviceReceiveData', section: '1000 ارتباطات', title: 'دریافت اطلاعات از دستگاه' },
  { code: 1005, backendKeyName: 'MonitoringGeneralByDevice', section: '1000 ارتباطات', title: 'مانیتورینگ تردد' },
  { code: 1010, backendKeyName: 'AttendanceExpiredManagement', section: '1000 ارتباطات', title: 'ترددهای ارسال نشده' },
  { code: 2060, backendKeyName: 'CalendarTemplateManagement', section: '2000 کنترل دسترسی > GuardianController 2060-2079', title: 'قالب‌های تقویم' },
  { code: 2061, backendKeyName: 'CalendarManagement', section: '2000 کنترل دسترسی > GuardianController 2060-2079', title: 'تقویم‌ها' },
  { code: 2063, backendKeyName: 'AccessControlGuardianControllerAccessLevelManagement', section: '2000 کنترل دسترسی > GuardianController 2060-2079', title: 'سطوح دسترسی برد کنترلر' },
  { code: 2064, backendKeyName: 'AccessControlGuardianControllerAccessGroupManagement', section: '2000 کنترل دسترسی > GuardianController 2060-2079', title: 'گروه‌های دسترسی برد کنترلر' },
  { code: 2065, backendKeyName: 'AccessControlGuardianControllerSettings', section: '2000 کنترل دسترسی > GuardianController 2060-2079', title: 'تنظیمات برد کنترلر (درب‌ها و پورت‌ها)' },
  { code: 2066, backendKeyName: 'AccessControlGuardianControllerTempAccess', section: '2000 کنترل دسترسی > GuardianController 2060-2079', title: 'دسترسی موقت برد کنترلر' },
  { code: 2100, backendKeyName: 'AccessControlMapSchematic', section: '2000 کنترل دسترسی', title: 'شماتیک نقشه‌ها برای مانیتورینگ' },
  { code: 2101, backendKeyName: 'AccessControlAttendanceManualSubmit', section: '2000 کنترل دسترسی', title: 'ثبت تردد دستی' },
  { code: 2103, backendKeyName: 'AccessControlPersonCardManagement', section: '2000 کنترل دسترسی', title: 'مدیریت کارت‌های تردد' },
  { code: 2104, backendKeyName: 'AccessControlEmergencyPage', section: '2000 کنترل دسترسی', title: 'حالت اضطرار' },
  { code: 3004, backendKeyName: 'VisitorFormManagement', section: '3000 مراجعین', title: 'برگه‌های مراجعین' },
  { code: 3005, backendKeyName: 'VisitorFormApproval', section: '3000 مراجعین', title: 'تأیید درخواست‌های میهمان' },
  { code: 3006, backendKeyName: 'MyVisitorForm', section: '3000 مراجعین', title: 'میهمان‌های من' },
  { code: 3100, backendKeyName: 'VisitorSetting', section: '3000 مراجعین', title: 'تنظیمات مراجعین' },
  { code: 4000, backendKeyName: 'ParkingCarManagement', section: '4000 پارکینگ', title: 'مدیریت خودروها' },
  { code: 4001, backendKeyName: 'ParkingManagement', section: '4000 پارکینگ', title: 'پارکینگ‌ها' },
  { code: 4002, backendKeyName: 'ParkingParkPlaceGroupManagement', section: '4000 پارکینگ', title: 'انواع محل پارک' },
  { code: 4003, backendKeyName: 'ParkingMonitoring', section: '4000 پارکینگ', title: 'مانیتورینگ پارکینگ' },
  { code: 4004, backendKeyName: 'ParkingAttendanceManualSubmit', section: '4000 پارکینگ', title: 'ثبت تردد دستی' },
  { code: 8000, backendKeyName: 'FinAccountingEntityManagement', section: '8000 حسابداری', title: 'مجموعه‌های حسابداری و سال‌های مالی' },
  { code: 8001, backendKeyName: 'FinChartOfAccountManagement', section: '8000 حسابداری', title: 'سرفصل حساب‌ها، صندوق‌ها و دسته‌های هزینه' },
  { code: 8002, backendKeyName: 'FinTreasuryManagement', section: '8000 حسابداری', title: 'حساب‌های نقد و بانک و چک‌ها' },
  { code: 8003, backendKeyName: 'FinPartyManagement', section: '8000 حسابداری', title: 'طرف‌حساب‌ها' },
  { code: 8004, backendKeyName: 'FinJournalManagement', section: '8000 حسابداری', title: 'اسناد حسابداری' },
  { code: 8005, backendKeyName: 'FinPostingRuleManagement', section: '8000 حسابداری', title: 'الگوهای سند' },
  { code: 8006, backendKeyName: 'FinExpenseManagement', section: '8000 حسابداری', title: 'فاکتورهای هزینه و پرداخت به طرف‌حساب‌ها' },
  { code: 8007, backendKeyName: 'FinChargeManagement', section: '8000 حسابداری', title: 'برنامه شارژ، صدور شارژ و دیرکرد' },
  { code: 8008, backendKeyName: 'FinReceiptManagement', section: '8000 حسابداری', title: 'رسید دریافت، واریزی نامشخص، بخشودگی و ودیعه ساختمان' },
  { code: 8009, backendKeyName: 'FinPayrollManagement', section: '8000 حسابداری', title: 'حقوق ماهانه (مود پیشرفته)' },
  { code: 8010, backendKeyName: 'FinYearEndManagement', section: '8000 حسابداری', title: 'مانده اول دوره و بستن و بازکردن سال' },
  { code: 8011, backendKeyName: 'FinReport', section: '8000 حسابداری', title: 'گزارش‌های مالی' },
  { code: 8012, backendKeyName: 'FinMyStatement', section: '8000 حسابداری', title: 'صورت‌حساب ساکن یا مالک از واحدها و فضاهای خودش' },
  { code: 9000, backendKeyName: 'ReservationManagement', section: '9000 رزرو و عضویت فضاها', title: 'رزروهای فضا' },
  { code: 9001, backendKeyName: 'ReservationApproval', section: '9000 رزرو و عضویت فضاها', title: 'تأیید درخواست‌های رزرو' },
  { code: 9002, backendKeyName: 'MyReservation', section: '9000 رزرو و عضویت فضاها', title: 'رزروهای من' },
  { code: 9003, backendKeyName: 'MembershipManagement', section: '9000 رزرو و عضویت فضاها', title: 'عضویت‌های فضا' },
  { code: 9004, backendKeyName: 'MembershipApproval', section: '9000 رزرو و عضویت فضاها', title: 'تأیید درخواست‌های عضویت' },
  { code: 9005, backendKeyName: 'MyMembership', section: '9000 رزرو و عضویت فضاها', title: 'عضویت‌های من' },
  { code: 10001, backendKeyName: 'PersonAttendanceReport', section: '10_000 گزارشات', title: 'گزارش تردد افراد' },
  { code: 10002, backendKeyName: 'PersonDoorAccessReport', section: '10_000 گزارشات', title: 'گزارش دسترسی افراد به درب‌ها' },
  { code: 10004, backendKeyName: 'PersonChangeHistoryReport', section: '10_000 گزارشات', title: 'گزارش تغییرات مشخصات افراد' },
  { code: 10021, backendKeyName: 'DeviceLogReport', section: '10_000 گزارشات', title: 'گزارش رویدادهای دستگاه' },
  { code: 10060, backendKeyName: 'ParkingAttendanceGridViewReport', section: '10_000 گزارشات', title: 'گزارش ترددهای پارکینگ' },
  { code: 10061, backendKeyName: 'ParkingCarsInTheParkingLotReport', section: '10_000 گزارشات', title: 'گزارش خودروهای پارکینگ' },
  { code: 10062, backendKeyName: 'AttendanceInvalidGridViewReport', section: '10_000 گزارشات', title: 'گزارش ترددهای نامجاز' },
  { code: 10063, backendKeyName: 'AttendanceValidInvalidGridViewReport', section: '10_000 گزارشات', title: 'گزارش ترددهای مجاز و نامجاز' },
  { code: 11000, backendKeyName: 'SurveyManagement', section: '11000 نظرسنجی', title: 'نظرسنجی‌ها (طراحی، انتشار، شرکت‌کنندگان و آمار)' },
  { code: 11001, backendKeyName: 'MySurvey', section: '11000 نظرسنجی', title: 'نظرسنجی‌های من (پاسخ ساکن یا مالک)' },
];

const KNOWN_MENU_CODES = new Set(USER_GROUP_MENU_CATALOG.map(({ code }) => code));

export function isActiveMenuGrant({ menuCode, accessType }: { menuCode: number; accessType: number }): boolean {
  return KNOWN_MENU_CODES.has(menuCode) && (accessType === 1 || accessType === 2);
}

export function groupMenuCatalogBySection(): [string, MenuCatalogEntry[]][] {
  const sections = new Map<string, MenuCatalogEntry[]>();
  for (const entry of USER_GROUP_MENU_CATALOG) {
    const group = sections.get(entry.section) ?? [];
    group.push(entry);
    sections.set(entry.section, group);
  }
  return Array.from(sections.entries());
}
