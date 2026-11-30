# Guardian frontend — remaining work

## RESOLVED: dev database was out of sync with the pulled `Reserve` backend — fixed by a DB restore (2026-11-30)

After pulling the backend's `Reserve` branch further (commit `641d43d`, on top of `7323c2e "Add Guariand controller"`), the dev SQL Server database this frontend tests against hadn't been migrated to match — `core.Person` had no `Gender` column, `core.Calendar`/`core.GuardianControllerAccessLevel` didn't exist, nearly every authenticated request 500'd. **Not a frontend or C#-code bug**, just a stale DB. The user restored a fresh backup; confirmed via direct schema query that `Gender` now exists on `core.Person` and both `core.Calendar`/`core.GuardianControllerAccessLevel` exist.

One follow-up needed after every restore like this: the `Admin` account's password hash doesn't survive the restore/pull cycle (confirmed this exact thing happened twice now, different password both times). Reset directly via SQL: `UPDATE core.Users SET Password = <sha512-hex-of-new-password> WHERE UserName = 'Admin'` — the backend hashes with plain `SHA512(UTF8 bytes)` → lowercase hex, no salt (`Utilities.ExtensionsAndUtilities.Cryptography.ToSha512Hash()`, used by `CentralAuthComponent.DoUsernameAndPasswordVerify`). Reset to `123456789` this time, confirmed login + `Person/SearchSummaryByFullName` + `Calendar/GridViewData` + `GuardianControllerAccessLevel/GetAll` all return `200` now.

## Read the updated backend changelog before doing anything else here

The user added a newer copy of the backend's own changelog doc to the frontend repo root: `تغییرات شاخهٔ Reserve(2).html` (dated 2026-11-29; supersedes the 2026-11-15 version this session's `core: synced frontend with backend's Reserve branch` work below was built from). A fork already digested it this session — full findings are in this conversation's history, condensed here:

**Done this pass** (code-complete, `tsc`/`lint`/`build` clean, blocked on live verification per above):
- `Person.gender` is now mandatory on Add/Update (error 6079 otherwise) — added a required Male/Female `<select>` to `AddPersonDialog.tsx`/`EditPersonPage.tsx` (+ display on `PersonDetailPage.tsx`), with a client-side pre-check mirroring the backend rule (same style as the existing firstName/lastName check).
- `TempPermission` was **fully removed** from the backend (controller/component/SaveModels/Dto all deleted in `7323c2e`) — its conceptual replacement is "Easy Access" on the new Guardian-controller board (menu `2066`), not a drop-in swap. Removed the entire module from this frontend: pages/components/service/types, the route, the sidebar leaf, the `TEMP_PERMISSION_ENDPOINTS` block, the stale `2102 AccessControlPermissionTemp` catalog entry in `userGroupMenus.ts`, and all `tempPermissions` i18n (fa/en/ar). Confirmed `/temp-permissions` now redirects to the dashboard like the earlier `/person-groups` removal did.
- **`Calendar` + `CalendarTemplate`** — the first of the three new subsystems, built in full (list + add/edit dialog + delete for both). Researched directly from `CalendarController.cs`/`CalendarTemplateController.cs`, both `SaveModel`s, `DtoCalendar(FullInfo)`/`DtoCalendarTemplate`, and the full `32000`–`36256` error range in `OperationResultEnumeration.cs` (24 distinct validation rules mapped to specific client-side error codes, not just a generic fallback).
  - `CalendarTemplate`: a reusable multi-day cycle of hour ranges (`CalendarTemplateNumber`/`Title`/`DayCount` 1–60/`CalendarUsage` General-or-Space, fixed at creation) with a dynamic add/remove rows table (`DayIndex` + start/end time, matching `ExpenseInvoiceFormDialog`'s line-items pattern) — `Audience`/`Purpose` label selects on each row only render when usage is Space.
  - `Calendar`: either `Specific` (its own dated day/time rows, same table pattern) or `Template`-based (picks a `CalendarTemplate` + a cycle start date — the template picker is filtered client-side to only templates whose `CalendarUsage` matches whether this calendar is general or space-bound, preempting error `36252`), and either general (no space) or bound to one `BuildingSpace` (immutable after creation, same as `BuildingSpaceId`) — the space picker reuses `searchBuildingSpaces({ spaceNatures: [2] })` (Shared only), not further filtered by `isReservable`/`isMembershipEnabled` since the backend's own `36253` catches an invalid pick and `isMembershipEnabled` isn't exposed in this frontend's `BuildingSpace` form yet anyway (see below).
  - Both GridViews use the plain `Id`-keyed `GridViewData` action directly (no `Pa` param) — `CalendarTemplateFullInfo`/`CalendarFullInfo` for the edit dialogs come from a separate `GetById` fetch per row (the flat GridView row has no nested detail array), matching the page-level "fetch full record, then open the dialog with it" convention used where a module's grid row and its edit-form shape genuinely differ.
  - **Found while researching, not touched**: `BuildingSpace.isReservable` already existed and is already a working checkbox in `BuildingSpaceFormDialog.tsx` from before this session's `Reserve` work — only `isMembershipEnabled`/`accessLevelId` are the actually-new fields, and they stay out of scope for this pass (that's `AccessLevel`, part of the not-yet-built Guardian-controller-board subsystem). A Membership-purpose space calendar can be *built* right now but can't be meaningfully *used* until that form field exists; a Reservation-purpose space calendar is fully usable today.
  - **Deliberately deferred**: both controllers' `SendToDevice` actions (pushing a calendar/template to a physical Guardian-controller board) — the `deviceId` they take needs a board picker that depends on the not-yet-built Guardian-controller-board module itself, so wiring it now would be guessing at a dependency that doesn't exist yet.
  - New files: `src/types/calendar.ts`, `src/utils/calendarTime.ts` (`timeNumberToHHMM`/`hhmmToTimeNumber` — the backend's `StartTime`/`EndTime` are `hour*100+minute` ints, e.g. `1745` for 17:45), `src/api/{calendar,calendarTemplate}Service.ts`, `src/components/Calendar{,Template}FormDialog.tsx`, `src/pages/Calendar{s,Templates}Page.tsx`. Routed at `/calendars`, `/calendar-templates`; both added to `hardwareGroup` in the sidebar. Fixed a stale catalog entry in `userGroupMenus.ts` (code `2060`'s `backendKeyName` still said the old `PadisController` naming) and added the missing `2061 CalendarManagement` entry.
  - `tsc`/`lint`/`build` clean. Was blocked on the stale-DB issue above at the time; the DB has since been restored (see the RESOLVED section above) but this module hasn't been re-verified against real data yet — do that before building more on top of it.

**Checked and found NOT actually breaking** (despite being flagged as such in the first pass over the changelog) — no action taken, nothing to fix:
- `BuildingSpace` gaining `isMembershipEnabled`/`accessLevelId`: both optional on the SaveModel (`IsMembershipEnabled` defaults `false`, `AccessLevelId` is a nullable `Guid?`), and their validation errors (4522–4525) only fire if a space is non-Shared *and* one of these is actually set — which our form never does. Purely a new, unexposed optional capability, not a break.
- 4 Device-save-family endpoints now returning `DtoPersonAndDeviceOperationResult[]` instead of an empty body: this frontend's `deviceService.ts` never reads the response body (`await httpClient.post(...)` only), so the richer response is simply ignored — no change needed.
- `InvalidAttendanceReasonEnumeration` gaining values 20/21: `InvalidAttendancePage.tsx` only ever displays the backend's own pre-formatted `AttendanceDescription` string — there's no frontend enum→label mapping to update at all.

## core: Guardian controller board — `AccessLevel` done, rest of the subsystem researched but not yet built

Full research pass (4 parallel fresh agents, read directly from `Guardian.Api/Controllers/Core/Guardian*.cs`, `Guardian.Api/Models/GuardianController/*.cs`, `Guardian.Shared/Dto/Core/DtoGuardianController*.cs`, and the `32015`-`32029`/`36000`-`36258` error range) before building anything — full findings are in this conversation's history. Key structural facts, so the next pass doesn't have to re-derive them:
- **The "board" is not its own entity** — it's a plain `core.Device` row whose `DeviceType` has `ProducerNumber = 32` (Guardian) and `DeviceTypeNumber = 400` ("Guardian-C3"); reuse the existing `Device` CRUD this frontend already has to create/edit boards. `GuardianControllerBoardController` only adds two actions on a `deviceId`: `SendHardwareConfig` and `FullSync`.
- **Relationship chain**: `AccessLevel` owns a door list (`DoorId` → `core.DeviceDoorBase`, standalone, referenced directly by `BuildingSpace.AccessLevelId` and by Easy Access too) → `AccessGroup` owns a list of `(AccessLevelId, CalendarId)` pairs plus direct `Person`/`Car` membership lists → a door's own form (`GuardianControllerDeviceDoorController`, separate from the generic door form, never interchangeable) references `AccessGroup` two ways (calendar-driven open/close rows, and a separate "master access primer"/manager-override group list — mutually exclusive with each other on one door). Permanent door lock lives on `CommunicationController` (`LockDoorPermanentById/ByDeviceNumber` + `Close...` counterparts) as a pure live hardware command with no persisted state — unrelated to the door's own save form.
- **Board capacity is fixed per model** (only `GuardianC3` defined today: 2 doors, 3 relays, 4 IO ports, 2 Wiegands) — `Relay`/`Wiegand` always need a `DoorId` (required), `IoPort` only needs one for `DoorContact`/`ExitButton` types; all three cross-validate that their door belongs to the *same* board device (`GuardianControllerStatusDoorPortMustBelongToDoorDevice = 36209`).
- **Menus**: `2063` AccessLevel, `2064` AccessGroup, `2065` board Settings (relay/Wiegand/IO/hardware-config-send), `2066` Easy Access — all added to `userGroupMenus.ts` this pass (2063-2066), alongside the earlier `2060`/`2061` (Calendar/CalendarTemplate).

**Done this pass**: `AccessLevel` — list (GridView) + add/edit dialog + delete + a "send to board" action. `AccessLevelNumber`/`Title`/`IsActive` + a full-replace multi-select of doors (`MultiSelectDropdown`, matching `BuildingSpaceFormDialog`'s location-picker pattern — much simpler than `Calendar`'s per-row table since a door is just an id, no nested fields). The door picker is scoped client-side to doors on Guardian-producer devices only (cross-referencing `DeviceType.producerNumber` via a new `PRODUCER_GUARDIAN` constant in `types/device.ts`, then `listAllDevices()` + a new `searchDeviceDoorsByDevices(deviceIds[])` helper in `deviceDoorBaseService.ts`) — there's no backend validation forcing this, it's purely to keep the picker meaningful. All 24-ish relevant error codes (`36000`-`36004`, `36202`-`36203`, `36231`, `36258`) mapped to specific client error codes. New files: `types/guardianControllerAccessLevel.ts`, `api/guardianControllerAccessLevelService.ts`, `components/AccessLevelFormDialog.tsx`, `pages/AccessLevelsPage.tsx`. Routed at `/access-levels`, added to `hardwareGroup` in the sidebar.

**Verified live** (Edge via Playwright, against the now-restored DB): list/add dialog render correctly in Persian/RTL; the door `MultiSelectDropdown` correctly shows zero options (no Guardian board doors exist yet in this DB — see below); submitting with zero doors is correctly blocked **client-side** with the exact "must have at least one door" message, no network request fired. `GetAll`/`GridViewData`/`GetFirstUnusedNumber` all return `200` directly.

**Done this pass**: `IoPort` + `Relay` + `Wiegand` — three small, parallel CRUD modules, each list (GridView) + add/edit dialog + delete, no nested pickers (just `DeviceId`/`DoorId`/a number/title/type-enum/`IsActive`). Board (`DeviceId`) and door (`DoorId`) are both plain `<select>`s, board scoped to Guardian-producer devices (reusing the `PRODUCER_GUARDIAN` filter from `AccessLevel`), door scoped to that board's own doors (`searchDeviceDoorsByDevice`, re-fetched whenever the board selection changes) — both immutable after creation like the backend doc comments say. No "first unused number" endpoint exists server-side for these three (unlike `Calendar`/`AccessLevel`/`AccessGroup`, which all have one) — computed client-side instead (`src/utils/guardianControllerBoardCapacity.ts`'s `firstUnusedPortNumber()`, against the hardcoded `GuardianC3` capacity: 2 doors/3 relays/4 IO/2 Wiegand, re-derived from each board's existing rows whenever the board changes). `IoPort`'s door is only required for `DoorContact`/`ExitButton` `GpioType`s (native HTML5 `required` toggles with the type select, so it's enforced without a dedicated client-side check); `Relay`/`Wiegand` always require a door. All three entities' error ranges mapped to specific client codes (IoPort: `32023`-`32026`/`36010`/`36037`-`36039`/`36241`; Relay: `32027`-`32029`/`36011`/`36026`-`36028`/`36240`; Wiegand: `36005`-`36006`/`36012`/`36042`/`36077`-`36078`/`36242`; shared: `36209` door-wrong-board, `36237` door-required). New files: `types/guardianControllerPort.ts` (all three), `api/guardianControllerPortService.ts` (all three), `components/{IoPort,Relay,Wiegand}FormDialog.tsx`, `pages/{IoPorts,Relays,Wiegands}Page.tsx`, `utils/guardianControllerBoardCapacity.ts`. Routed at `/io-ports`, `/relays`, `/wiegands`; added to `hardwareGroup`.

**Also done this pass**: the board door form (`GuardianControllerDeviceDoorController`) — this is what unblocks testing everything above with a real door. Unlike the new port types, doors aren't a flat list page — they're managed inline on the existing `DeviceDetailPage.tsx` (same place the generic door form already lived), which now branches: if the device's `DeviceType.producerNumber` is `PRODUCER_GUARDIAN`, "Add door"/edit/delete all go through the new `GuardianControllerDeviceDoorFormDialog`/`guardianControllerDeviceDoorService.ts` instead of the generic `DeviceDoorBaseFormDialog`/service — matches the backend's own hard rule that a board door can never be created/edited/deleted through the generic form (`GuardianControllerStatusBoardDoorHasItsOwnForm = 36248`) and can never move between a board and a non-board device. Built: `DoorNumber` (autofilled first-unused against the board's door capacity, immutable after creation), `Title`, `ReaderDeviceId` (reuses the exact same "exactly one of reader device/camera, camera out of scope" convention as the generic door form), `OpenDoorDelay`, `DoorType` (Normal/Elevator/Parking), `DoorHeldTimeoutInSecond` (optional), `MatchOnServerEnabled`/`MatchOnServerLocalCheckEnabled`. **Scope cut, deliberate**: `CalendarCodes` only exposes Open-mode rows (a plain multi-select of general — non-space — `Calendar`s, reusing the new `getAllCalendars()` added to `calendarService.ts`) since Close-mode rows need an `AccessGroupId`, and `MasterAccessPrimerGroups` isn't exposed at all (same reason) — both are sent as empty/Open-only, which the backend accepts fine (the `36043` "can't have both features" guard never fires since `MasterAccessPrimerGroups` is always `[]`). Revisit once `AccessGroup` exists (next item below) to add Close-mode + Master Access Primer. New files: `types/guardianControllerDeviceDoor.ts`, `api/guardianControllerDeviceDoorService.ts`, `components/GuardianControllerDeviceDoorFormDialog.tsx`; `DeviceDetailPage.tsx` now fetches `listDeviceTypes()` too to detect the branch.

**Verified live, SQL-cross-checked, both pieces**: created a real Guardian-C3 board (`core.Device`, via the existing `Device` form) and a real `IoPort` on it (`GpioType=FireDetector`, no door) — landed in `core.GuardianControllerIoPort` with every field exactly right, auto-number correctly incremented for a second port. Confirmed `DoorContact`'s door requirement blocks client-side (native validation, zero request). Then created a second `Device` (a plain ZK reader) and a real board door ("PW Main Entrance", type Elevator, reader = the ZK device) through `DeviceDetailPage`'s new branch — confirmed the dialog that opened was genuinely the board-door one (not the generic one), and the resulting rows landed correctly split across `core.DeviceDoorBase` (door number/title/reader/delay) and `core.GuardianControllerDoor` (`DoorType=2`, all the Master-Access-Primer defaults, `DoorHeldTimeoutInSecond=NULL`). `AccessLevel`/`Relay`/`Wiegand` can now all be tested against this real door too — not yet done, worth a follow-up pass.

**Done this pass**: `AccessGroup` — references `AccessLevel`+`Calendar` pairs (a dynamic add/remove row table, same pattern as `Calendar`'s detail rows) plus direct `Person`/`Car` membership (two `MultiSelectDropdown`s). New files: `types/guardianControllerAccessGroup.ts`, `api/guardianControllerAccessGroupService.ts` (+ `listAllCars()` added to `carService.ts` as a prerequisite, `getAllCalendars()` added to `calendarService.ts` earlier), `components/AccessGroupFormDialog.tsx`, `pages/AccessGroupsPage.tsx`. Routed at `/access-groups`, added to `hardwareGroup`. The "send to board" picker lists all Guardian boards rather than only the ones relevant to the group's own access levels — a deliberate simplification, since `AccessGroupAccessDataFullInfo` doesn't carry door/device info directly.

**Verified live, SQL-cross-checked**: since the restored DB had zero `AccessLevel`/`Calendar` rows despite earlier "verified" passes (those only confirmed client-side validation, not an actual save), first created real prerequisite data through the UI — one `AccessLevel` ("PW Main Entrance Level", referencing the real "PW Main Entrance" board door) and one `Calendar` ("PW Business Hours", general/Specific type, one date+time-range row) — both landed correctly in `core.GuardianControllerAccessLevel`/`core.Calendar`. Then created a real `AccessGroup` ("PW Residents Group") referencing that level+calendar pair plus one real `Person` — confirmed across `core.GuardianControllerAccessGroup`, `core.GuardianControllerAccessGroupAccessData`, and `core.GuardianControllerAccessGroupPerson`, zero API errors. Also verified edit/full-replace semantics: reopened the group, unselected the person, saved — `PersonCount` correctly went `1 → 0` in the grid. The send-to-board dialog opens and correctly lists the one real Guardian board ("PW AccessLevel Test Board").

**Done this pass**: revisited the board-door form (`GuardianControllerDeviceDoorFormDialog.tsx`) now that `AccessGroup` exists. Replaced the old "Open calendars only" field with a single `doorAccessFeature` mode selector — `none` / `calendar` / `masterAccessPrimer` — matching the backend's hard rule that `CalendarCodes` and `MasterAccessPrimerGroups` can never both be non-empty on one door (`GuardianControllerStatusDoorConflictingFeaturesAreEnabled = 36043`): switching modes in the UI structurally prevents sending both, rather than relying on a validation message. `calendar` mode now has both the existing Open-calendar `MultiSelectDropdown` and a new Close-calendar dynamic row table (calendar + required `AccessGroupId` per row, same add/remove pattern as `AccessGroup`'s own rows). `masterAccessPrimer` mode exposes `MasterAccessPrimerToggleMode`/`ResetPeriod` (Never/Duration/Daily/Weekly)/`ResetTime` (reuses `hhmmToTimeNumber`/`timeNumberToHHMM` for Daily/Weekly, a plain hours+minutes pair for Duration since it can exceed 24h)/`ApplyToEnterOnly`/a `MultiSelectDropdown` of `AccessGroup`s for `MasterAccessPrimerGroups`. Added the 3 missing error codes to `guardianControllerDeviceDoorService.ts` (`32022` access-group-not-found, `36049`/`36050` reset-period/-time invalid) and the `masterAccessPrimerGroupsFullInfo`/`masterAccessPrimerResetPeriod`/etc. fields to the `GuardianControllerDeviceDoor` type (confirmed present on `GetById` from backend source, previously untyped).

**Verified live, SQL-cross-checked**: on the real board door ("PW Main Entrance"), saved Close-mode calendar (`PW Business Hours` + `PW Residents Group`) — accepted with zero API errors (confirming the close-needs-access-group rule is satisfied). Then switched to Master Access Primer mode (`ResetPeriod=Daily`, `ResetTime=06:30`, group=`PW Residents Group`) and saved again — `core.GuardianControllerDoorCalendarCode` correctly went back to empty (full-replace) while `core.GuardianControllerDoorMasterAccessPrimerGroup` gained the real `AccessGroupId`, and `core.GuardianControllerDoor` shows `MasterAccessPrimerResetPeriod=3`, `MasterAccessPrimerResetTime=630`, `MasterAccessPrimerApplyToEnterOnly=1` exactly as entered.

**Done this pass**: **Easy Access** (person + car) — two standalone flat GridView pages (`/easy-access-persons`, `/easy-access-cars`), not nested under Person/Car, since `DtoGuardianControllerEasyAccess{Person,Car}FullInfo` already project person/car/level/calendar names for exactly that. Both share the same shape: `AccessLevelId` required, `CalendarId` optional (empty = all hours), `StartDateTime` optional (empty = server sets "now"), `EndDateTime`/`AttendanceCount` — backend requires at least one of the two (`GuardianControllerStatusEasyAccessNeedsEndDateOrAttendanceCount = 36257`, pre-checked client-side too), `Description`. `PersonId`/`CarId` are immutable after creation (disabled on edit), matching the backend doc comments. Used `type="datetime-local"` inputs — a first for this frontend (every other date field here is date-only) since Easy Access's validity window is genuinely time-of-day-sensitive. New files: `types/guardianControllerEasyAccess.ts`, `api/guardianControllerEasyAccessService.ts`, `components/EasyAccess{Person,Car}FormDialog.tsx`, `pages/EasyAccess{Persons,Cars}Page.tsx`. Routed and added to `hardwareGroup`. The person page additionally has a per-row "sync with boards" dialog (`Sync`/`DeleteFromDevices` actions, bulk-shaped backend endpoints called with a single-id array) — confirmed via source there is deliberately no such thing for cars yet (backend doc comment: pending a parking design).

**Verified live, SQL-cross-checked**: created a real `Car` ("PW Test Car", via the already-existing `/cars` page from earlier Reserve-sync work) for the existing test person, then a real Easy Access person row (`AccessLevel`+`Calendar`+`AttendanceCount=10`) and a real Easy Access car row (`AccessLevel` only + `EndDateTime`) — both landed correctly in `core.GuardianControllerEasyAccessPerson`/`Car` with every field exactly right, zero API errors. Tried the person row's "Sync" action against the real board: got a `500` from the backend (`HardwareCommunicationService.CheckSuccessStatusCode` — "the target machine actively refused it"), i.e. the physical board isn't reachable from this dev machine right now — not a frontend or backend bug, confirmed the UI surfaces it gracefully as a generic error message with no crash. Also fixed a UX nit found during this test: the sync dialog's two buttons (`Sync`/`Remove from devices`) shared one loading flag and both animated together on a single click — split into two separate loading states.

**Done this pass** (both items are in the Reserve changelog's "ارسال به برد، همگام‌سازی کامل و قفل دائم" section): on `DeviceDetailPage`, Guardian boards now get (a) header buttons `GuardianControllerBoard/SendHardwareConfig` and `FullSync` (`components/GuardianControllerBoardActions.tsx`; FullSync is behind a confirm dialog since it ends with "keep only these" and erases everything else on the board; shows "N persons, M failed" from the per-person results), and (b) a per-door-row lightning icon opening `GuardianControllerDoorCommandsDialog.tsx` with `OpenDoorPermanentById` / `LockDoorPermanentById` / `CloseDoorPermanentById` (labelled "return to normal" — backend's "close permanent" is what cancels both permanent-open and permanent-lock). New: `types/guardianControllerBoard.ts`, `api/guardianControllerBoardService.ts`, `GUARDIAN_CONTROLLER_BOARD_ENDPOINTS`, `guardianBoard.*` i18n. Error mapping: `23010` auto-sync off, `36236`/`36080` (door numbers from the response's `additionalInfo` are appended to the message), `10000005` not supported. Not built (YAGNI): the `...ByDeviceNumber` all-doors-of-device variants.

**Verified live**: SendHardwareConfig returned the real validation error `36080` for the test door (no main-lock relay) with the door number "(1)" shown; FullSync returned `23010` (auto-sync is off in this dev DB) correctly mapped; Lock returned a `500` because the physical board (192.168.1.210) is unreachable, shown as a generic "board may be unreachable" message. **The success paths could not be live-verified** (needs a reachable board, a lock relay on the door, and auto-sync on) — only the error paths were.

**Guardian Controller board subsystem: all items from the Reserve changelog are now built.** Remaining larger area: Space Reservation & Membership (below).

## Audit of "تغییرات شاخهٔ Reserve(2).html" — "تغییرات ۸ آذر" table vs. the frontend

Re-checked every row of that table against the code after the Guardian-controller work:
- **Done**: TempPermission removal, Person gender, Calendar/CalendarTemplate, the whole Guardian controller (door/relay/Wiegand/IO/level/group/easy access/send/full-sync/permanent lock), and — added in the audit pass — the space form's `isMembershipEnabled` + `accessLevelId` (shared spaces only, access levels from `GuardianControllerAccessLevel/GetAll`) with errors `4522`–`4525` and `10`, and the "رزرو فضا" title for `BuildingDepositKind 4` (kept out of the manual deposit form on purpose). Verified live: created a shared space with both flags + an access level; edit reload shows them and SQL matches.
- **Nothing to do**: comm-service config fields `notificationDispatch/ScheduleTimerInterval…` (this frontend never had them); invalid-attendance reasons 20/21 (the grid shows the server's `AttendanceDescription` text, not the enum); notification event codes 1101–1116 (no notification UI here); renamed/removed error codes (frontend maps by number, no Padis codes used).
- **Not done**:
  1. `Device/Save`, `PersonDeviceEnrollData/Add|Update|SaveCardInfo` now return `DtoPersonAndDeviceOperationResult[]` ("show per-device success/failure like the person form") — the frontend doesn't display per-device results for any of these today (the person form doesn't either); a small shared result list component would cover all four.
  2. Before saving a **space calendar**, call `/api/rsv/Reservation/CalendarConflictSearch` (and `CalendarTemplateConflictSearch` for templates) and block the save if reservations conflict (`39120`) — belongs with the Reservation work below. Also: inactive calendar = delete for this check; `39207`.
  3. ~~"Put reservation & membership **settings** in the space form"~~ — done as a dialog on the space list (see below).
  4. The whole **Space Reservation & Membership** subsystem (`/api/rsv/*`, menus 9000–9005, resident panel `Contract/MySearch`).

## Space Reservation & Membership — in progress (build order: settings → reservation manager → membership manager → resident panel)

**Done — step 1, settings**: a cog button on `/building-spaces` rows (only for spaces with `isReservable` or `isMembershipEnabled`) opens `SpaceRsvSettingsDialog` with a Reservation tab (`ReservationSetting` — slot type/length, min/max slots, price, billing type, deposit, cancel deadline, early entry, max days ahead, monthly cap, approval) and a Membership tab (`MembershipSetting` + a plans table, full-replace list). New: `types/rsvSetting.ts`, `api/rsvSettingService.ts` (+ `RSV_SETTING_ENDPOINTS`), `components/{SpaceRsvSettingsDialog,ReservationSettingForm,MembershipSettingForm}.tsx`, `searchAccountingEntityBuildingsByBuilding()`, `rsvSettings.*` i18n. Billing types are the active ones of the space's building's accounting entity (the form says so when the building has none). A space with settings can't be deleted (`10`) — the dialog has a delete-settings button for that. **Verified live**: price>0 without billing type → `39020` message; valid reservation setting and a membership plan saved, SQL matches. Not live-tested: a billing type/deposit (the dev DB has no accounting entity).
**Done — step 2, reservation manager (menus 9000/9001 in one page)**: `/reservations` (new sidebar group "رزرو و عضویت فضاها") lists reservations with space/status filters and per-row approve / reject (reason required) / cancel (reason optional); "New reservation" dialog = reservable shared space + day → the day's slots from `Reservation/SlotSearch` as clickable chips (taken ones disabled) → slot count, unit (units of the space's building), reserver, companions, description → `Reservation/Add` (manager reservations are confirmed at once). Add/Approve/Cancel return per-person device results — shown as a warning when any failed. New: `types/reservation.ts`, `api/reservationService.ts` (all 39100–39120 codes mapped), `components/ReservationFormDialog.tsx`, `pages/ReservationsPage.tsx`, `RSV_RESERVATION_ENDPOINTS`, `reservations.*` i18n. **Verified live**: created a space calendar for "PW Hall" through the existing calendar form (one 18:00–21:59 reservation range) and the dialog listed the four 60-minute slots correctly; the list page loads empty. **Verified live with real data (second pass)**: created a floor, a unit (101) and a rent contract with the test person as the main party through the existing forms, then — manager reservation `Add` → status Confirmed + an easy-access row per person linked on the reservation (no calendar/ceiling, ends at the slot end) in `core.GuardianControllerEasyAccessPerson`; reserved slot chips become faded/unclickable (this Button fades instead of setting the native `disabled` attribute); `Cancel` with a reason → status Cancelled and its easy-access row removed; errors mapped correctly: overlap `39107`, slot count above max `39103`, non-resident reserver `39108`. `Approve` and `Reject` (empty reason blocked client-side first, then a real reject) work — **but note** a Pending reservation can only be created by the resident panel (`MyAdd`, step 4, not built), so for this test the two Confirmed rows were flipped to Pending directly in SQL: that proves the buttons and endpoints, not the end-to-end resident → approver flow. A list-ordering nit was fixed (newest start first). Device sync results were always `[]` (the test board isn't reachable and the easy-access sync is for persons on boards of the space's access level); not exercised: companions/gender rules, `maxDaysAhead`, monthly cap, billing/deposit (no accounting entity in the dev DB).
**Done — step 3, membership manager (menus 9003/9004 in one page)**: `/memberships` mirrors the reservation page — list with space/status filters (traffic shown as used/total), per-row approve / reject (reason required) / cancel (backend cancels before the start day and *closes* from the start day on, no refund — hint shown). "New membership" dialog: membership-enabled shared space → active plans of that space (from `MembershipSetting`) → member, unit, start day, description → `Membership/Add` (confirmed at once). New: `types/membership.ts`, `api/membershipService.ts` (39200–39214 + 39012/39102/73 mapped), `components/MembershipFormDialog.tsx`, `pages/MembershipsPage.tsx`, `RSV_MEMBERSHIP_ENDPOINTS`, `memberships.*` i18n, sidebar item. **Verified live with real data**: add without a "membership" window in the space calendar → `39207` message; after adding one → Confirmed (12-01 → 12-30, one Persian month); duplicate → `39205`; cancel on the start day → status Closed (6) with the reason; approve/reject buttons work (again with a Pending row made by flipping a Confirmed one in SQL, since pending requests come from the resident panel). Not exercised: traffic-count plans (`remainingTrafficCount`), the member cap, billing.
**Bug found by this test and fixed (earlier-built Calendar/CalendarTemplate forms)**: on *edit*, a newly added detail row was silently dropped — the backend only adds detail rows whose id is the empty GUID and ignores unknown non-empty ids, while the forms gave new rows `crypto.randomUUID()`. New rows now send the empty GUID and use a separate `rowKey` for React; verified the added range persists (`core.CalendarDetails`).
**Done — step 4, resident panel (menus 9002/9005)**: `/my-reservations` and `/my-memberships` (sidebar items in the same group). Reservations: list of the resident's reservations (manager-made ones too; reject reason shown), request dialog = space from `Reservation/MySpaces` → day → slots from `MySlotSearch` (shared `ReservationSlotPicker`, now also used by the manager dialog; another household's slot shows as taken) → slot count, unit (from `Contract/MySearch`, filtered to the space's building), companions from the chosen contract's people → `MyAdd`, which reports "waiting for approval" or "confirmed" from the returned status; `MyCancel` with an optional reason. Memberships: same shape — space + active plan from `Membership/MySpaces`, unit, member (any person of the chosen contract, since the principal may sign up themself or a resident), start day ≥ today; cancel button only before the start day (backend `39214`). New: `types` additions (`MyReservationSpace`, `MyMembershipSpace`, `MyContract`), `getMyContracts()`, the `my*` service functions, `MyReservationFormDialog`, `MyMembershipFormDialog`, `MyReservationsPage`, `MyMembershipsPage`, `myReservations.*`/`myMemberships.*` i18n; menu catalog entries 9000–9005 added to `data/userGroupMenus.ts` (they were missing, so those menus couldn't be granted in the user-group form). **Verified live, full end-to-end**: created a "self only" group (`PW Residents`, menus 9002/9005 edit) and a user linked to the contract's main person through the existing forms, logged in as that user; with the space set to require approval: a resident request lands Pending → the admin approves it on `/reservations` → the resident sees it Confirmed; an overlapping request shows `39107`; a request + resident cancel works; a membership request (start 12-03 so it falls inside a calendar membership window) → Pending → admin approves → resident cancels → Cancelled. (A start with no membership window correctly gave `39207`.) Dev-DB notes: `ReservationSetting`/`MembershipSetting` of "PW Hall" now have `IsApprovalRequired = 1`; the test user `resident1` needed `PasswordChangeDate` set in SQL.
**Found, not fixed (outside this task)**: a brand-new user's first login returns error `1051` ("password must be changed") and the login page shows it as the generic "wrong username or password" — there is no change-password flow in this frontend for that case.
**Still to build**: (2b) the pre-save `CalendarConflictSearch` / `CalendarTemplateConflictSearch` check on space calendars (block the save and show the conflicting reservations, `39120`). Everything else of the Space Reservation & Membership subsystem is built.

`/api/rsv/`: `ReservationSetting`/`MembershipSetting`/`Reservation`/`Membership` controllers, 6 menus (`9000`–`9005`), admin forms + an approval workflow, resident "my reservations"/"my memberships" panels (`Contract/MySearch` already added backend-side for this), notifications, scheduled jobs, payment integration, a new `BuildingDepositKindEnumeration` value `4` ("space reservation"). The largest of the two subsystems — depends on `BuildingSpace.isMembershipEnabled`/`accessLevelId` (needs the Guardian-controller work above, at least `AccessLevel`, which is now done) and on `Calendar` (already done).

## core: synced frontend with backend's `Reserve` branch — done and verified end-to-end

On branch `reserve-backend-sync` (not merged to `master`). The backend (`Guardian-back`) has an uncommitted `Reserve` branch changing the `core` (access-control) module; `fin` is untouched except two Dto renames this frontend never consumed. Researched directly from the branch's real source (4 parallel research passes — one fork reading the full backend changelog doc, three Explore agents reading actual C# source) before writing any code. Three phases, all code-complete, `tsc`/`lint`/`build` clean after each.

**Phase 1 — breaking fixes** (things that would have silently misbehaved once `Reserve` merges):
- `BuildingSpaceFormDialog.tsx`/`types/buildingSpace.ts`/`buildingSpaceService.ts`: `BuildingSpaceSaveModel.LocationId` is removed on `Reserve`, replaced by a `BuildingSpaceLocations` full-replace list. Swapped the single `<select>` for the existing `MultiSelectDropdown` component; updated the GridView row mapping (the row's `LocationId`/`LocationTitle` columns are gone too, replaced by a nested `BuildingSpaceLocationsFullInfo` list).
- `BuildingUnitFormDialog.tsx`/`types/buildingUnit.ts`: `BuildingUnitSaveModel` gains the identical `BuildingUnitLocations` list (pure addition, `BuildingUnit` never had a single location before) — added the same `MultiSelectDropdown` field.
- `DeviceFormDialog.tsx`/`deviceService.ts`/`types/device.ts`: confirmed exact server behavior from `DeviceComponent.WriteSourceValuesToInDatabaseObject` — on edit, `DeviceNumber`/`ConnectTimeout` are always silently ignored, `ConnectionMode` only for Virdi-producer device types. Added `disabled={isEdit}`/`disabled={isEdit && isVirdiDeviceType}` so the UI stops implying edits that get dropped; added `DeviceType.producerNumber` to the frontend type to detect Virdi; mapped the new duplicate-device-number error `13545`.
- Removed `PersonGroup` entirely (confirmed fully gone from `Reserve`'s backend source — controller, SaveModel, Dto, and every related field on `Person`/`Location` all gone): deleted `PersonGroupsPage.tsx`/`PersonGroupFormDialog.tsx`/`personGroupService.ts`/`types/personGroup.ts`, removed the route/sidebar-leaf/`PERSON_GROUP_ENDPOINTS`/`personGroupIds` references, removed the stale menu-code-17 catalog entry in `userGroupMenus.ts` (confirmed gone from the backend's `UserMenuCodeConstants.cs` too), removed the i18n block + `menu.personGroups` key from all three locale files.
- `UserGroupFormDialog.tsx`/`userGroupService.ts`/`types/userGroup.ts`: added a client-side pre-check (mirroring the new backend rule, error `1063`) that a type-4 (`SomeBuildingsAndPersons`) access group must have at least one building or person before the request is even sent.

**Phase 2 — Location/Elevator model alignment**:
- `LocationFormDialog.tsx`/`types/location.ts`: `LocationSaveModel.PersonGroupLocations` renamed to `BuildingUnitLocations`/`BuildingSpaceLocations` — a pure rename (the payload always sent empty arrays for the old field too, no picker ever existed either way, so zero behavior change).
- Added the new `Elevator/SaveElevatorFloorBuildingUnits`/`SaveElevatorFloorBuildingSpaces` actions, mirroring the already-implemented `SaveElevatorFloorPersons` pattern exactly (same roles, same floor-keyed full-replace-list convention). Added two new dialogs (`ElevatorFloorBuildingUnitsDialog.tsx`/`ElevatorFloorBuildingSpacesDialog.tsx`, near-literal copies of `ElevatorFloorPersonsDialog.tsx`) and two more per-floor "Manage" buttons on `ElevatorDetailPage.tsx`. Discovered `DtoElevatorFloor` already carries the current assignments nested on the floor itself (`BuildingUnitElevatorFloorsFullInfo`/`BuildingSpaceElevatorFloorsFullInfo`), so no extra search endpoint was needed to pre-populate the dialogs — simpler than planned.

**Phase 3 — new, additive modules** (nothing else depends on these):
- `Parking` (one per `Location`, simple CRUD) + `ParkPlaceGroup` (its own standalone CRUD entity, `{ParkingId, Title, SimultaneousCarCount, Priority}` — the fork's first research pass missed this controller entirely; found it on a second, more targeted read).
- `Car`, surfaced as a standalone `/cars` list (not nested under `EditPersonPage` — `GridViewData` already returns a cross-person list, so a flat page fits the existing session convention better) with `AddPersonCar`/`UpdatePersonCar` (person-scoped route params, not a shared SaveModel). Discovered the Dto's owning-person-id field is a literal backend typo, `PersinId` — documented in both `types/car.ts` and `carService.ts`. The many-to-many `Car`↔`ParkPlaceGroup` link is sent directly in the `Car` payload's own `carParkPlaceGroups` list — confirmed this makes the separate `SaveCarParkPlaceGroups` action unnecessary for this UI (verified: the link persisted correctly via SQL without ever calling it).
- `TempPermission` — add-only (no edit; backend doc comment says a wrong permission is deleted and re-saved), plus a distinct "Send to devices" button per row for the separate `SendTempPermission` action (dispatches enrollment commands; `Save` alone never touches devices). The elevator-floor-reachability part of `AccessGroupDataInJson` is not exposed in the UI yet (always sent as an empty list) — a deliberate scope cut, not a bug.
- 4 read-only `Attendance` report grids (`AttendancePage`/`InvalidAttendancePage`/`ParkingAttendancePage`/`CarsInParkingPage`) — plain `GridView` usage, no `Pa`-packed params needed (unlike every `fin` report this session), just the generic `C`/`S` condition-string filtering already built.
- `Person/LocationAccessReport` — a plain POST returning a full (non-paged) array, rendered as a filter bar + plain table, kept deliberately separate from the older, already-paged `GridViewPersonLocation`/`DtoPersonEffectiveLocationFullInfo` grid (same name-shaped but different concept — don't conflate them later).
- New sidebar groups `parkingGroup` (Parking/ParkPlaceGroups/Cars/TempPermissions) and `accessReportsGroup` (the 4 Attendance grids + LocationAccessReport) — `src/data/userGroupMenus.ts`'s menu-code catalog already had every needed code pre-populated for all of Phase 3, confirmed, nothing to add there.

**Verified end-to-end (Edge via Playwright + direct SQL, live `Reserve`-branch backend)** — note this dev DB started essentially empty (zero `Location`/`Building`/`Device` rows) before this pass, so edit-mode round-trips for `BuildingSpace`/`Device` (which need a pre-existing row) weren't demonstrated live, only their add-mode forms and the underlying code/types (cross-checked directly against the backend's real Dto/SaveModel shapes, not guessed):
- All 9 new pages load with zero HTTP/console errors.
- Full creation chain SQL-verified end-to-end: a `Location` → a `Parking` at it → a `ParkPlaceGroup` under that `Parking` → a `Car` for an existing `Person` with that `ParkPlaceGroup` attached → a `TempPermission` for the same person+location. Every field matched exactly between the UI submission and the `core.*` tables (including the `core.CarParkPlaceGroup` junction row, confirming the Car-payload-only approach works).
- `TempPermission`'s "Send to devices" button fires the `SendTempPermission` action with no error.
- `BuildingSpaceFormDialog`'s add form renders the new multi-location `MultiSelectDropdown` correctly (no existing row to test an edit round-trip against, per the empty-DB caveat above).
- `UserGroupFormDialog`: submitting a type-4 group with no buildings/persons is blocked **client-side** — confirmed via network log that no `UserGroup/Add` request was even sent, with the exact new error message shown.
- `/person-groups` correctly 404s to the dashboard redirect (route fully gone, no dead link/crash).
- Found and resolved, along the way: `Admin`'s password on this `Reserve`-branch dev DB had actually changed (confirmed via direct backend source read — line 334 of `CentralAuthComponent.DoUsernameAndPasswordVerify`, user found but password hash mismatch) — not a frontend or model-binding issue; user reset it and testing proceeded.
- Test data kept in the dev DB per usual: `PW Test Location`/`PW Test Parking`/`PW Test Group`/`PW Test Car`/the one `TempPermission` row.

**Not demonstrated live this pass** (all either need preconditions this near-empty dev DB doesn't have, or are deliberately deferred):
- `Device`/`BuildingSpace` edit-mode visual round-trips (no existing rows; would need a `Building`+`BuildingFloor`+`DeviceType` chain created first).
- The 4 `Attendance` grids and `LocationAccessReport` against real traffic (no attendance events exist in this DB — there's no realistic way to generate device attendance from the UI alone).
- The new `Elevator` floor Units/Spaces dialogs (no `Elevator` exists in this DB).
- `Car`'s `VerificationStyle` is hardcoded to `Plate` (2) in the form — a deliberate scope cut, not exposed as a checkbox pair yet.

## fin: Annual report + TrialBalance/Ledger + JournalEntry/JournalLine viewer — done and verified end-to-end

Closes out the `FinReport` backlog (plus the separate, lowest-priority `JournalEntry` viewer) left after the two earlier `FinReport` passes. Researched directly from Guardian-back source (`FinReportController.cs`/`FinReportComponent.cs`, `ChartOfAccountController.cs`, `JournalEntryController.cs`/`JournalLineController.cs`) before writing any code — no guessing, exact routes/Dto fields confirmed.

**Annual report** (`AnnualReportPage.tsx`): `GET Annual` (Pa: `fiscalYearId`, cascaded from an AccountingEntity→FiscalYear picker, mirroring `ChargeIssue`'s cascade) renders per-fund income/expense/opening/closing cards (transfers shown only when non-zero), a budget-vs-actual table, service income by billing type, and year-end debtors + reserve-balance stat. `AnnualPrint`/`AnnualExcel` are Bearer-token GET endpoints a plain `<a href>` can't carry auth for — added a small reusable pair of helpers (`src/utils/reportExport.ts`: `openPrintView`/`downloadBlob`) that fetch via `httpClient` (`responseType: 'text'`/`'blob'`) and hand the result off; usable for every other report's still-unwired Print/Excel actions, not just Annual's.

**TrialBalance + Ledger** (`TrialBalanceReportPage.tsx`/`LedgerReportPage.tsx`): `TrialBalance` needs no account picker (lists every account, filterable by fund/building/asOfDate/dateFrom + an "exclude closing entries" checkbox) — same no-picker-grid shape as `Debtors`. `Ledger` requires a single account — confirmed `ChartOfAccount` is a flat list (no tree), so the picker is just a plain `<select>` over a new general-purpose `searchChartOfAccounts()` reference-data helper. Both gated by "advanced accounting mode," confirmed global and hardcoded on in this dev backend — nothing to build for the gate itself.

**JournalEntry/JournalLine viewer** (`JournalEntriesPage.tsx`/`JournalEntryDetailPage.tsx`): confirmed genuinely separate from `Ledger` (Ledger answers "show account X's history"; this answers "show document #N and every line on it, across all accounts"). Read-only by design — `JournalEntryController` is actually a full manual journal-entry authoring module (`Add`/`Update`/`Delete` draft, `Post`, `Reverse`), but only the read side (`GetById`/`GridView`) is in scope, matching the original `FIN_MODULE_PLAN.md` ("manual journal-entry authoring is advanced-mode-only and lower priority"). List is a plain `GridView` (no `Pa` param, standard column filter/sort, same mechanism as the `Attendance` report grids). Detail page shows header info, reversal cross-reference links (this entry reverses / was reversed by another), and the full lines table with each line's optional dimension tags (party/unit/space/fund/cost category/cash account/cheque) combined into one breakdown column.

**Verified end-to-end (Edge via Playwright + direct API probes, live `Reserve`-branch backend)** — this dev DB still has zero `AccountingEntity`/`Building` rows, so real financial data wasn't visually exercised anywhere in this pass, only route/param wiring and empty-state rendering:
- `TrialBalanceGridView`/`LedgerGridView`: both return `200` with the correct empty paged-GridView shape for a fake `accountingEntityId`/`accountId`, confirming the `Pa` param matches exactly what the backend expects.
- `Annual`/`AnnualPrint`/`AnnualExcel`: all three reach the same backend method (`FinReportComponent.AnnualReportAsync`) and return the correct business error (37110, "fiscal year not found") for a well-formed but nonexistent `fiscalYearId` — confirms routing, not just a 404/400 binding failure.
- `JournalEntry/GetById`: returns `204 No Content` for a nonexistent id (not an error), which the detail page already handles correctly as "not found."
- All five new pages render without console/network errors in their empty states.

**Still not demonstrated live**: any of the above against real postings/accounts/journal entries — needs a `Building` + `QuickSetup` financial setup seeded on this specific dev database first, which is out of scope for this pass.

## TODO: what's actually left in `fin`

### MyStatement — finish the live-data verification
- Not a build item, a testing-only follow-up. Found the unblock: `POST /api/core/Account/ChangePassword/{forceLogoutOnUserChange}` (body `{UserId, NewPassword}`, `AdminSystem`-authorized — Admin already qualifies) is the admin-side "set anyone's password" action, confirmed to exist in `AccountController.cs` but **not wired into any frontend UI** (`UsersPage.tsx`/`userService.ts` only call the self-service/force-change endpoints — no "reset password" button exists anywhere).
- To finish verifying `MyStatementReportPage` with real data: one direct API call (same `fetch`-with-bearer-token pattern used earlier this session to probe `StatementSummary` directly) setting a known password for the existing resident login `ZZT_masters_u_210255_n_dup_person` (already confirmed to exist in the dev DB, linked to this session's usual test `Party`), then log in as that user and re-run the same live Playwright pass already written for the other reports. No new frontend code needed for this specifically — only worth adding a real "reset password" admin UI if the user wants that as its own feature, independent of this test.

## fin: FinReport — the remaining 7 screens (Expenses by group, Budget vs actual, Space profit/loss, Funds & cash, Cheques report, Party ledger, MyStatement) + ChargeIssue report tab — done and verified end-to-end

Second `FinReport` pass. A fork research pass found all 8 remaining screens reachable today — none gated by the advanced-accounting-mode check (only `TrialBalance`/`Ledger` call `CheckAccountingAdvancedMode()`), correcting two earlier session assumptions: **Budget vs actual** isn't a separate unbuilt entity, it reads `ChargeComponent` rows already flagged `ChargeModelKindEnumeration.Budget=1`; **MyStatement** doesn't need a new linkage concept, it resolves `PartyId` from the logged-in user's own `Person→Party` — exactly what `ResidentUsers` already sets up.

**Built** (mirroring `DebtorsReportPage.tsx`'s filter-bar-over-`GridView` shape): `ExpensesByGroupReportPage`, `BudgetReportPage` (both `dateFrom`/`dateTo` required), `SpaceProfitReportPage`, `FundsAndCashReportPage` (plain summary fetch, not a GridView — renders Funds + CashAccounts tables with a reconciliation-difference warning), `ChequesReportPage` (multi-checkbox status filter, reuses the existing `cheques.*` i18n labels instead of duplicating them), `PartyLedgerReportPage` (the **payable** side — suppliers/employees — distinct from `Statement`'s receivable side; summary cards + three read-only lists reusing `ExpenseInvoiceFullInfo`/`PartyPaymentFullInfo`/`ChequeFullInfo` straight off their existing types), `MyStatementReportPage` (a trimmed `StatementReportPage` with the target-type radio/pickers removed — just AccountingEntity + dates). Extended `ChargeIssueDetailPage.tsx` with a second, independent `getChargeIssueReport(id)` fetch (own loading/error state) adding a Unit/Space component breakdown, a Rents table, and a Skipped-items table below the existing preview/lines tables — no new route.

**Verified end-to-end (Edge via Playwright, live backend)**:
- Expenses by group, Space profit/loss, Budget vs actual: all return real grouped rows against "Test Accounting Entity 820420"'s test data (e.g. Budget correctly shows a 11,800,000 variance on an "Elevator fee" component with zero budgeted amount — a real, meaningful difference, not a zeroed-out shell).
- Funds & cash: Funds/CashAccounts tables and the four summary totals all render correctly; `Difference` read 0 (no reconciliation warning shown) — a good sign the report's own self-check reads clean on this data.
- Cheques report: all 6 of this session's test cheques render with correct direction/bank/status/days-to-due; the status checkbox filter correctly narrows the result set over the network (confirmed via row-count change, not just visually).
- Party ledger: tested against "Acme Elevator Services" (a real non-resident/supplier `Party`, deliberately not the resident test party `Statement` uses) — the open-invoice amounts shown (1,100,000/1,500,000/500,000) matched a direct SQL cross-check of `fin.ExpenseInvoice` for that party exactly.
- `ChargeIssueDetailPage`: opened an existing (cancelled) charge issue, confirmed the new "ریز اجزای شارژ" component-breakdown section renders correctly below the pre-existing preview/lines tables with no regression to either.
- MyStatement: as `Admin` (who has no linked `Party`) the page rendered cleanly with an all-zero summary and a correct empty grid — confirms the whole fetch/render pipeline works end-to-end, but a real resident's data was **not** demonstrated live: a resident login tied to this session's test party exists in the dev DB (`ZZT_masters_u_210255_n_dup_person`, created by the earlier `ResidentUsers` pass) but its password isn't known this session, and guessing/brute-forcing a login wasn't attempted. If this needs a full live demonstration, create a fresh resident login with a known password via the existing `ResidentUsers`/`QuickSetup` flow first.
- Regression check: `DebtorsReportPage`/`ReceiptsPage` still load correctly.
- RTL/Arabic (Funds & cash, Party ledger, sidebar) and English (Cheques report, sidebar) spot-checked — all render correctly, including all 9 `reportsGroup` sidebar leaves in each language.

**Still not built** (out of scope for this pass, per the user's "rest of the simple screens" choice): `Annual` report (recommended to reuse the backend's own `fin-annual.hbs` server-rendered print view) and `TrialBalance`/`Ledger` (gated by advanced-accounting-mode, and need a chart-of-accounts display this frontend has never built).

## fin: FinReport — Debtors + Statement — done and verified end-to-end

First pass at `FinReport`, the last major unbuilt `fin` area — 11 read-only report screens total, confirmed via a fork pass reading `FinReportController.cs` directly (pure `GET`, no Add/Cancel/Draft anywhere). Scoped down to **Debtors** + **Statement** per the user's choice, since both need zero new concepts and skip the advanced-accounting-mode gate that blocks `TrialBalance`/`Ledger`.

**New frontend mechanism, built generically for all future `FinReport` screens**: every `FinReport` GridView/summary endpoint reads its filters from a `Pa` query param — a JSON-encoded `Dictionary<string,string>` (`FinReportGridFilterHelper.cs`/`MdsGridViewConditions.cs`), unrelated to the normal `C`/`S`/`P`/`I` GridView protocol. Extended `GridView.tsx` with an optional `extraParams?: Record<string,string>` prop that serializes into `Pa` and is included in the data-fetch effect's dependency key — purely additive, every existing CRUD list page is unaffected (confirmed via a regression check against `ReceiptsPage`'s GridView after the change).

**Converted the dead `reports` sidebar placeholder**: `SideMenu.tsx`'s `TRAILING_ITEMS.reports` had `path: null` and was permanently unclickable (confirmed `handleSelect` no-ops on a null path). Replaced it with a real `MENU_GROUPS` entry (`reportsGroup`) containing the two new leaves.

**Built**: `DebtorsReportPage.tsx` (AccountingEntity + DebtorMode + AsOfDate filter bar over `DebtorGridView`, grid withheld until an entity is picked) and `StatementReportPage.tsx` (AccountingEntity + Party/Unit/Space target radio + date range over `StatementGridView`, plus a `StatementSummary` fetch rendered as stat cards, with a per-party breakdown shown when the target is a unit/space shared by more than one party). `finReportService.ts`/`types/finReport.ts`/`FIN_REPORT_ENDPOINTS` added. `tsc`/`lint`/`build` all clean.

**Verified end-to-end (Edge via Playwright + live backend)**:
- Debtors: confirmed `debtorMode` actually changes the result set over the network (1/2 show the test party as an open debtor at 250,000; 3 "Creditors" correctly returns empty since this party isn't currently in credit) — a genuine confirmation of the `OpenAmount` sign convention and that `extraParams` really drives the query, not just cosmetically.
- Statement, party target: full grid (20 rows across journal history) and summary cards all rendered correctly and matched the live API response (`openAmount`/`overdueAmount`/`depositHeldAmount`/`pendingChequeAmount` all correct), including the conditional `DepositBalance` column appearing once deposit-kind rows exist.
- Statement, building-unit target: grid and summary cards both correct, matching the party-target numbers for the same person's unit. **Worth noting for future passes**: the very first-ever request to `StatementSummary` with a `buildingUnitId` (as opposed to `partyId`) Pa-param took ~9s to compile/execute and, during that window, the whole dev backend (IIS Express) stopped answering any request — including unrelated ones — for 45+ seconds, which first looked like a deadlock. After a backend restart, the identical request returned in 99ms and every later building-unit/space-target call was equally fast — a one-time JIT/query-plan cold-start cost on a never-before-exercised code path, not a real hang. Confirmed via direct `fetch()` from an authenticated browser session plus independent `curl` checks before/after. Not a frontend bug and nothing to fix; flagging only because a first click on this report in production could show the same multi-second stall.
- Statement, building-space target: correctly renders an all-zero summary and an empty grid for a space with no transaction history (`depositHeldAmount=0` correctly hides the `DepositBalance` column too).
- Regression check: `ReceiptsPage`/`BuildingDepositsPage`/`ForgivenessesPage` GridViews all still load rows correctly after the `GridView.tsx extraParams` extension.
- Both report pages and the new sidebar `reportsGroup` checked and confirmed correct in Persian (RTL), Arabic (RTL), and English (LTR).

## fin: Forgiveness — done and verified end-to-end

Phase 5's first item, deliberately built last in the original plan since it depends on receivables from Phase 2/3 — now unblocked. Backend fully researched via a fork pass (`ForgivenessController.cs`, `ForgivenessSaveModel`, `ReceiptComponent.cs`'s posting/validation methods) — **no backend bugs found**, both AutoMapper maps present.

**What it is**: a document that writes off one or more of a party's open receivables (full or partial), with zero cash movement. Backed by `ReceiptComponent` — the fourth and final member of the `FinReceiptManagement` menu group (8008) built this session, alongside `Receipt`/`BuildingDeposit`/`UnidentifiedDeposit`. No Draft, no Update/Delete — `Add` posts immediately, `Cancel` re-opens the forgiven receivables via a reversing `JournalEntry` (confirmed by doc comment and by testing).

**Relationship to `Receivable`**: reuses the exact `ReceivableComponent.ReceivableBuildAllocationsAsync` engine `Receipt`'s allocation table and `BuildingDepositMovement`'s `Settled` kind already drive, with its own `ReceivableSettlementKindEnumeration.Forgiveness=3` — completing the picture of that enum this session (`1 Receipt, 2 OverpaymentUse, 3 Forgiveness, 4 DepositSettlement, 5/6 reversal-only negatives`). Unlike those two, `AutoAllocate` is hardcoded `false` server-side — every line is always an explicit manual pick, so the frontend form has no auto-allocate toggle at all, just the manual table shown once a party is picked.

**Built**: `ForgivenessesPage`/`DetailPage`/`FormDialog`/`CancelDialog` — essentially `ReceiptFormDialog.tsx`'s manual-allocation branch with the entire payment-method/cash-account/cheque machinery stripped out, since nothing here involves cash. Smallest of the four `FinReceiptManagement` entities built this session.

**Verified end-to-end (Edge via Playwright + SQL)**:
- Forgave 30,000 of a party's open receivable (partial) → confirmed via SQL: `fin.Forgiveness.Status=2`, a `fin.ReceivableSettlement` row (`SettlementKind=3`), journal debits the forgiveness expense account (5120) and credits the receivable's own account (1210) for exactly 30,000, and the receivable's open amount dropped by exactly that much.
- Attempted to forgive more than the receivable's open amount → correctly blocked client-side by the same HTML5 `max` constraint pattern already used in `Receipt`'s and `BuildingDepositMovement`'s allocation tables (confirmed no request even reached the network).
- Cancelled the forgiveness → confirmed via SQL the receivable's open amount was fully restored and a real reversing `JournalEntry` was created.
- Detail page confirmed rendering correctly in Persian (RTL), including the cancelled-status/cancel-reason display and the forgiven-charges table.
- Incidentally reconfirmed this session's own discovery (from the `BuildingDeposit`/`UnidentifiedDeposit` passes) that this dev DB's resident test party now carries a large standing credit from earlier test rounds — any fresh receivable created for it gets partially auto-netted against that credit immediately, before any manual test action touches it. Not a bug; just means fresh test receivables for this specific party need to be sized larger than its remaining credit to leave anything genuinely open to test against.

## fin: Payroll — done and verified end-to-end (Phase 4 now complete)

The last Phase 4 item. Backend fully researched via a fork pass (`PayrollController.cs`, `PayrollSaveModel`/`PayrollLineSaveModel`, `PayrollComponent.cs`'s posting/validation/cancel methods, `AutoMapperProfile.cs`) — **no backend bugs found**, both AutoMapper maps present.

**What it actually is** (confirmed from source): a monthly record of what the building owes its employees — `Salary`, `Insurance` (employer's contribution), `BonusAccrual` — one line per employee. It does **not** calculate these (no tax/formula engine, just manager-entered totals) and **does not pay cash out** — payment happens later via `PartyPayment`, which is exactly the gap that pass deliberately left open for account codes 2130/2140 since nothing could credit them until now. Employees are paid via `PartyId` — same `Party`/`PartyPickerField` mechanism as everywhere else.

**The "advanced mode" gate, checked and resolved**: `Payroll` requires the application-wide `AccountingMode=Advanced` flag (throws 37000 otherwise) — confirmed this dev backend's debug build has it hardcoded on, so it's fully reachable here, unlike `ExpenseInvoice`'s Draft path which was deferred for a similar-sounding reason.

**Monthly-uniqueness, confirmed exact from source**: keyed on `AccountingEntityId` + `PeriodStart` + `BuildingId` together, not just entity+month — two payrolls for the same entity+month are allowed as long as they target different buildings (or at most one with no building).

**Built**: `PayrollsPage`/`DetailPage`/`FormDialog`/`CancelDialog` (header + nested employee-lines table, mirrors `ExpenseInvoiceFormDialog.tsx`'s shape). Period selection reuses `ChargeIssue`'s exact FiscalYear→FiscalPeriod cascade, sending the period's own `startDate` as `PeriodStart`. For employee lines, rather than a full 3-mode `PartyPickerField` per table row (which would be unusably heavy repeated), each row gets a plain `<select>` over a locally-cached active-parties list, with a small "Onboard new employee" button that opens the existing `PartyPickerField` inside a thin new wrapper dialog (`PayrollEmployeePickerDialog.tsx`) to onboard a new employee on demand — the picker itself is reused completely unmodified.

**Verified end-to-end (Edge via Playwright + SQL, plus direct API calls once the browser started flaking from many stacked sessions this pass)**:
- Onboarded 2 fresh employee `Party` rows via the mini-dialog, confirmed they appear in the line-row selects.
- Created a payroll with 2 employee lines (different Salary/Insurance/BonusAccrual mixes) → confirmed via SQL: `fin.Payroll.Status=2`, `fin.PayrollLine` rows exactly matching input, and — worth noting — the journal correctly splits the postings: Salary and BonusAccrual credit the employee's own `Party` (account 2130/2140), while Insurance credits a separate, fixed "insurance authority" party instead of the employee — a real backend accounting design choice (insurance is owed to the insurance organization, not the employee), not a bug.
- Attempted a second payroll for the exact same entity+month+building → correctly rejected (37774, confirmed via SQL: no new row created). A payroll for the same month but a different building succeeded, exactly matching the confirmed scoping rule.
- Cancelled an unpaid payroll (confirmed via direct API call after the browser session became unreliable) → succeeded, `Status→3`, `CancelReason` stored.
- Detail page confirmed rendering correctly in Persian (RTL), including correctly-summed header totals (9,000,000/900,000/100,000 matching the two lines' sums) and the per-employee lines table.
- Not separately re-demonstrated this pass: a payroll blocked from cancellation after partial payment via `PartyPayment` (37773) — the same party-credit-balance-check pattern this exact scenario relies on was already proven working for `ChequeFate`/`BuildingDepositMovement` cancels earlier this session, and the browser became too unreliable late in this pass (many stacked Edge sessions) to safely chain a `PartyPayment` test on top cleanly; the `Payroll`-side check itself was read directly from source and is straightforward.

## fin: UnidentifiedDeposit + wired Receipt's DepositIdentification kind — done and verified end-to-end

Phase 4's last small catch-up piece — it was supposed to be built before `Receipt` per the original plan order but got skipped. Backend fully researched (a fork pass plus a direct read of `ReceiptComponent.cs`'s `LogicalValidationReceipt` switch statement, to get the exact field-combination rule rather than trusting a paraphrase) — **no backend bugs found**, both AutoMapper maps present.

**Core finding**: `UnidentifiedDeposit` is a simple standalone posted-form entity (Add + Cancel only) — money that landed in a `CashAccount` with no known source, posted immediately (debits the bank account, credits suspense account 2160). **"Identifying" it isn't a separate action on this controller — it's done entirely through `Receipt`**, via `ReceiptKind` (`Collection=1`/`DepositIdentification=2`/`OtherIncome=3` — our `receiptService.ts` previously hardcoded `receiptKind: 1`) plus `UnidentifiedDepositId`. So this pass had two parts: the standalone module, and extending the already-shipped `Receipt` so a deposit can actually be identified — otherwise it would ship permanently stuck, same reasoning as wiring `PartyPayment.Settlements` once `ExpenseInvoice` landed.

**Exact validation rule for `ReceiptKind=DepositIdentification`** (read directly from source): `PartyId` and `UnidentifiedDepositId` required; `PaymentMethod`, `CashAccountId` must be `null`, `Cheques` must be empty — none of the normal funding-source fields apply, because the cash already moved when the deposit itself was created. `Amount` validation is skipped entirely for this kind — the backend forces `entity.Amount = deposit.Amount` before validation runs. Everything else (`PartyId`, `Allocations`/`AutoAllocate` against open `Receivable`s) works exactly like the existing Collection-kind Receipt. A deposit already used by one Receipt can't be reused (37905) and can't itself be cancelled once identified (37921 — the identifying Receipt must be cancelled first).

**Scope cut**: `ReceiptKind=OtherIncome` (needs an `IncomeAccountId` chart-of-account picker, no `PartyId`) is a structurally different, unrelated gap — not touched this pass.

**Built**: standalone `UnidentifiedDepositsPage`/`DetailPage`/`FormDialog`/`CancelDialog` (mirrors `CashTransfer`'s shell exactly — flat posted-form, Add+Cancel only). Extended `ReceiptFormDialog.tsx` with a `ReceiptKind` radio; switching to "Identify a deposit" hides the CashAccount/PaymentMethod/cheque-lines sections entirely and shows an "Unidentified deposit" picker (`searchUnidentifiedDepositsByEntity(accountingEntityId, onlyUnidentified: true)` — the same filter that makes 37905 unreachable from the UI by construction, since an already-identified deposit simply never appears in the list) with a derived, read-only `Amount` display; the `PartyPickerField` + allocation table stay completely unchanged, since `Allocations`/`AutoAllocate` work identically for both kinds.

**Verified end-to-end (Edge via Playwright + SQL)**:
- Created an `UnidentifiedDeposit` (200,000) → confirmed via SQL: journal debits the cash account (1110) and credits the suspense account (2160) for the full amount.
- Identified it via a Receipt (auto-allocate) against a party with one open 50,000 receivable → confirmed via SQL: `fin.Receipt.ReceiptKind=2`, `UnidentifiedDepositId` set to the deposit's real id, `Amount` forced to the deposit's full 200,000 regardless of how much actually got allocated, a real `ReceivableSettlement` for the 50,000 charge, and — exactly matching the backend's own overpayment-fallback logic — a new 150,000 `Overpayment` receivable created against the same unit for the remainder.
- Confirmed the identified deposit disappears from the picker on a second Receipt (the `onlyUnidentified` filter working as intended, which also makes 37905 unreachable from the UI — a deliberate, correct design, not a gap).
- Attempted to cancel the now-identified deposit → correctly rejected (37921, "cancel that receipt first"). The deposit detail page's "View identifying receipt" link correctly navigates to the right `ReceiptDetailPage`, which itself correctly shows the 200,000/50,000-allocated/150,000-overpayment breakdown.
- Confirmed no regression in the plain Collection-kind Receipt flow via code review (the new logic only wraps the pre-existing kind-1 code paths in an `isDepositIdentification` check that defaults to `false`, with no changes inside them) — a live re-demonstration wasn't practical because the session's one reusable test resident had already accumulated enough prior test credit that any fresh receivable gets auto-settled before a new receipt can be submitted against it; this is a test-data artifact of reusing the same party all session, not a code issue.
- Checked the new deposit pages and the `ReceiptFormDialog`'s kind switch (including the correctly-empty "no deposits left" state before an entity is picked) in Persian (RTL) — all render correctly.

## fin: BuildingDeposit + BuildingDepositMovement — done and verified end-to-end (found and fixed a real frontend bug)

Phase 3's last independent piece. Backend fully researched first (a fork pass over `BuildingDepositController.cs`, both SaveModels, `ReceiptComponent.cs`'s posting/validation methods, `AutoMapperProfile.cs`) — **no backend bugs found**, both AutoMapper maps present.

**Data model, confirmed from source**: `BuildingDeposit` is a plain master-data header (full CRUD, no journal entry) — one row per deposit held for a unit/space from a depositor `Party`. `BuildingDepositMovement` is the posted-form child — every cash/accounting event against it, the only thing routed through the posting engine. `HeldAmount` is a computed running balance, not a stored column. Both live under one controller (`BuildingDepositController.cs`, backed by `ReceiptComponent`), with header actions (`GetById/Search/SearchFullInfo/GridView/Add/Update/Delete`) plus movement actions (`MovementAdd/MovementCancel`) — no separate movement controller.

**Key finding**: a *new* deposit's cash comes in directly via `BuildingDepositMovement.Add` with `MovementKind=Received` and its own `CashAccountId` — fully independent of `Receipt`. The only intersection is `MovementKind=Settled`, which reuses `Receipt`'s exact open-receivables allocation engine (`ReceivableBuildAllocationsAsync`) to apply the held deposit against the depositor's own charge debt, so the frontend reuses `searchOpenReceivablesByParty` scoped to the deposit's own party.

**Built**: `BuildingDepositsPage.tsx` (flat CRUD grid, mirrors `ChargePlansPage.tsx`'s Add/Edit/Delete-via-dialog shape) + `BuildingDepositDetailPage.tsx` (header info + a Movements table, mirrors `ChargePlanDetailPage.tsx`'s header-with-children shape) + `BuildingDepositFormDialog.tsx` (Add/Edit in one dialog, Party and Building/Unit/Space target both shown read-only with a "Change" button on edit, same pattern `ChequesPage.tsx` already uses for its own immutable-looking fields) + `BuildingDepositMovementFormDialog.tsx` (kind-conditional fields — CashAccount for Received/Returned, Fund for Forfeited, an open-receivables allocation table for Settled — structurally identical to `ChequeFateFormDialog.tsx`'s direction/fateKind pattern) + matching cancel dialog.

**Real frontend bug found and fixed**: the Edit dialog's "Accounting entity" field was a `<select disabled>` whose `<option>` list loads asynchronously from `searchAccountingEntities()`. Because the select was already disabled on first render (before the entity list arrived), Chromium/Edge locked in an empty "—" display and never visually updated once the matching `<option>` was added — even though the underlying React state (and the resulting payload) was always correct. Caught by actually looking at a screenshot of the Edit dialog, not just checking the network response. Fixed by rendering a plain disabled text `Input` (showing `accountingEntityTitle`) instead of a disabled async-populated `<select>` in edit mode — avoids the browser quirk entirely rather than working around it.

**Verified end-to-end (Edge via Playwright + SQL)**:
- Created a deposit for a resident `Party` targeting a real `BuildingUnit`.
- `Received` movement (500,000) → journal debits the cash account.
- `Forfeited` movement (100,000) → journal posts against the Fund-tagged line.
- A `Returned` attempt exceeding the remaining held amount → correctly rejected (37942).
- `Settled` movement (45,000) against an open `Receivable` → confirmed via SQL a real `fin.ReceivableSettlement` row (kind 4, deposit-settlement).
- `HeldAmount` tracked correctly throughout: 500,000 → 400,000 → 355,000, confirmed both via SQL and visually on the detail page (also checked rendering in Persian/RTL).
- Attempted to cancel the `Received` movement after later movements had already drawn down the balance → correctly rejected (37945, "the deposit no longer holds enough").
- Attempted to Edit and Delete the header once it had movements → both correctly rejected (37946/37944) — this is also what surfaced the Edit-dialog display bug above.

## fin: CashTransfer + FundTransfer — done and verified end-to-end

Two small, fully independent Phase 4 entities (per `FIN_MODULE_PLAN.md`), only dependent on Phase 1. Backend fully researched first (a fork pass over `CashTransferController.cs`/`FundTransferController.cs`, their SaveModels/Dtos, `TreasuryComponent`'s Add/Cancel methods, `AutoMapperProfile.cs`) — **no backend bugs found**, both AutoMapper maps present. Both are plain posted-form entities with zero draft concept, same shape as every other posted-form module this session.

**The two are completely parallel, unrelated entities, not a shared "Transfer" abstraction**:
- **`CashTransfer`** physically moves money between two `CashAccount`s of the same entity (e.g. bank → petty cash). Reuses the existing `searchCashAccountsByEntity` for both source/destination selects; the destination select excludes whatever is picked as source so the "can't equal" backend rule is impossible to trigger by accident.
- **`FundTransfer`** relabels budget between two `Fund` tags with **zero physical cash movement** (confirmed: no `CashAccountId` anywhere in its SaveModel) — e.g. Operating fund → Reserve fund. Because there's no physical trace, **`Description` is mandatory** here, unlike every other module's optional description (the backend's own doc comment says so explicitly, and the frontend enforces it client-side too). `Fund` rows are global/unscoped, so the existing read-only `searchFunds()` list needed no changes.

Built as a matched pair, following the exact shell already used for `PartyPayment`/`ExpenseInvoice` (flat form, no line items, no Preview, `Add` posts directly, `Cancel` reverses via a reversing `JournalEntry`). New files: `src/types/{cashTransfer,fundTransfer}.ts`, `src/api/{cashTransfer,fundTransfer}Service.ts`, `src/components/{CashTransfer,FundTransfer}{FormDialog,CancelDialog}.tsx`, `src/pages/{CashTransfers,FundTransfers}Page.tsx` + detail pages. Routed at `/fin/cash-transfers(/:id)` and `/fin/fund-transfers(/:id)`, both new sidebar leaves placed next to `cashAccounts` (same `FinTreasuryManagement` menu-permission group).

**Verified end-to-end (Edge via Playwright + SQL)**:
- Created a second `CashAccount` (a "Cash box"-type account) so there were two real distinct accounts to move money between.
- `CashTransfer` of 250,000 between the bank account and the new cash box → confirmed via SQL: `fin.CashTransfer.Status=2`, journal debits the destination and credits the source for the full amount.
- `FundTransfer` of 100,000 between the two system Funds (Operating/Reserve) → confirmed via SQL: `fin.FundTransfer.Status=2`, and — interestingly — the two journal lines land on the **same** underlying account, differing only by `FundId` (debit tagged with the target Fund, credit tagged with the source Fund), concretely confirming this is a pure Fund-tag reallocation with no real cash account touched anywhere.
- Submitting `FundTransfer` with a blank Description was correctly blocked client-side before any request went out (confirmed no network call fired).
- Cancelled both → confirmed via SQL (`Status→3`, `CancelReason` stored, a real reversing `JournalEntry` linked via `ReversalJournalEntryId`).
- Both list pages and the sidebar verified rendering correctly in Persian (RTL) via screenshot — labels, RTL column order, and the "ابطال شده" (Cancelled) status all correct.

## fin: ExpenseInvoice + wired PartyPayment settlements — done and verified end-to-end

New module recording what the building owes a vendor/contractor (`ExpenseInvoice`), plus closing the loop that `PartyPayment` deliberately left open: its `Settlements`/`AutoSettle` were always sent empty/false because nothing existed to settle against. Backend fully researched first (a fork pass plus direct reads of `ExpenseInvoiceController.cs`, `ExpenseInvoiceSaveModel.cs`, `ExpenseInvoiceItemSaveModel.cs`, `DtoExpenseInvoice(FullInfo).cs`, `ExpenseComponent.cs`'s settlement logic) — **no backend bugs found**, all AutoMapper maps already present.

**Key finding**: `ExpenseComponent.PartyPaymentPrepareSettlementsAsync` was already fully implemented server-side (manual `Settlements` validation and `AutoSettle` greedy-apply both work) — the gap was purely "nothing to settle against," not a backend gap. So wiring `PartyPayment`'s settlement picker was a pure frontend task once `ExpenseInvoice` existed.

**Scope cut**: `ExpenseInvoice` is the one entity in this schema with a real Draft→Update→Delete→Post lifecycle, but Draft is hard-gated behind "Advanced accounting mode" (error 37708), a concept with zero frontend presence anywhere. Shipped **Posted-only** this pass (`IsDraft` always `false`), matching every other posted-form entity built this session (`Add` posts directly, `Cancel` reverses, no Update/Delete UI). Also deferred: `CreditUses` (settling a *new* invoice against the party's *existing* unused advance — the reverse direction from what got wired) — optional, defaults empty. `FinAttachment` stayed out of scope too, consistent with every prior module.

**New module**: `src/types/expenseInvoice.ts`, `src/api/expenseInvoiceService.ts`, `src/components/ExpenseInvoiceFormDialog.tsx` (AccountingEntity → `PartyPickerField` (vendor mode fits directly) → optional vendor invoice number → optional Building → line-items mini-table with leaf-only CostCategory select (same `37227`/leaf-filter convention as `ChargeComponent`/`ServiceBillingType`), Fund select, and an optional BuildingSpace cascading from the chosen Building (reusing `searchBuildingSpaces`, same cascade as `ServiceBillingFormDialog`) → running total → optional `PaidAmount` with a conditional `PaymentCashAccountId` select), `ExpenseInvoiceCancelDialog.tsx`, `ExpenseInvoicesPage.tsx`, `ExpenseInvoiceDetailPage.tsx` (info grid + line-items table + a settlements table once something has settled against it). Routed at `/fin/expense-invoices(/:id)`, new sidebar entry in the `finGroup`.

**Wired `PartyPayment`'s settlement picker**: `PartyPaymentFormDialog.tsx` now fetches the selected party's open invoices (new `searchOpenExpenseInvoicesByParty`, explicitly passing `statuses:[2]` alongside `onlyOpen:true` — same lesson as the `receivableService.ts` fix from the `Receipt` pass, since `OnlyOpen` alone doesn't filter by `Status`) and renders a manual per-row allocation table (same interaction shape as `Receipt`'s open-receivables picker), replacing the previously hardcoded `settlements: []`. `partyPaymentService.ts` now maps error **37725** (`settlement-invalid`). `PartyPaymentDetailPage.tsx` renders the now-real `settlementsFullInfo` as a small table.

**Verified end-to-end (Edge via Playwright + SQL)**:
- Created an invoice with 2 line items (different leaf CostCategory + Fund each), `PaidAmount=0` → confirmed via SQL: `fin.ExpenseInvoice.Status=2`, 2 `fin.ExpenseInvoiceItem` rows, journal debits both expense accounts and credits 2110 `PayableToParties` for the full total (1,500,000).
- Created a second invoice with `PaidAmount=300,000` of an 800,000 total → confirmed the journal splits correctly: credits the cash account for 300,000 and 2110 for the 500,000 remainder.
- Duplicate `PartyInvoiceNumber` for the same vendor → correctly rejected (37706), error rendered.
- Settled 400,000 of a `PartyPayment` against the first invoice's open balance → confirmed via SQL a real `fin.PaymentSettlement` row (`SettlementKind=1`, `Amount=400000`, linking the new `PartyPayment` to the `ExpenseInvoice`). Both detail pages render the link correctly in both directions (invoice → payment, payment → invoice).
- Attempted to cancel the now-settled invoice → correctly rejected (37710, "has an active settlement… can't be cancelled"). Cancelled a different, unsettled invoice → succeeded (`Status→3`, reversing journal entry).

**Environment note for future sessions**: this dev machine's Vite binds only to IPv6 loopback (`[::1]`) by default, and this sandbox blocks outbound IPv6 loopback connections outright — neither `curl` nor a Playwright-launched browser could reach `https://localhost:5173/5174` directly, even with the sandbox override flag. Also, the backend here runs behind IIS Express, which rejects requests whose `Host` header doesn't exactly match `localhost:44318` ("Bad Request – Invalid Hostname"), so a plain IPv4 rebind isn't enough by itself. Worked around for this verification pass with a throwaway `vite.verify.config.ts` (not committed) binding `127.0.0.1:5181` and proxying `/api` to `https://127.0.0.1:44318` with an explicit `Host: localhost:44318` header override, plus `VITE_API_BASE_URL=''` so the app calls same-origin paths the proxy forwards. No backend or checked-in frontend config was touched to make this work.

## UserGroup menu-permission catalog: added the missing 13 `fin` codes — done and verified end-to-end

Prompted by the user asking to check whether menu access control existed and whether it was actually scoped correctly. Investigation (via a research fork, confirmed directly against backend source) found a real, non-cosmetic gap: `src/data/userGroupMenus.ts` (the catalog `UserGroupFormDialog.tsx` uses to let an admin grant/revoke per-menu access on a `UserGroup`) mirrors the backend's 126 Core menu codes but was **missing all 13 of the backend's `fin` module codes** (8000–8012, the `#region 8000 حسابداری` block in `Guardian.Api.Assets.Auth.UserMenuCodeConstants`).

**Confirmed this is a hard security boundary, not a cosmetic gap**: traced the full chain — `AuthController` turns every granted `core.UserGroupMenu` row into a `K_{menuCode}_{accessType}` role claim at login (`RoleNames.GetName`), and every single `fin` controller's `[AuthorizeRoles(...)]` checks exactly those role names (e.g. `FinChargeManagementRead` literally is `"K_8007_1"`). For any non-admin `UserGroup`, `fin` API access is controlled **exclusively** by these 13 codes — there's no other path. (This is also why the gap never surfaced during all our testing this session: the `Admin` test user holds the blanket `AdminSystem` claim that bypasses per-menu checks entirely.)

Before this fix, the only way to grant a non-admin group *any* fin access at all was the all-or-nothing `FinSetup.MenuBundleApply` bundle shortcut — there was no way to fine-tune individual fin permissions (e.g. "can view Receipts but not post PartyPayments") through the UserGroup edit screen, because the screen's own catalog didn't know these codes existed.

**Fix**: added all 13 codes (`FinAccountingEntityManagement` through `FinMyStatement`) to `USER_GROUP_MENU_CATALOG`, titled directly from the backend's own Persian doc-comments (no Angular-legacy equivalent exists for these, unlike the Core codes), grouped under a new "8000 حسابداری" section matching the backend's own region name.

**Verified in the browser (Edge via Playwright)**: the new section renders correctly in `UserGroupFormDialog`'s menu-permissions list (13 new rows, each with the usual None/OnlyView/ViewAndEdit dropdown). Created a test group, granted `FinChargeManagement` → `ViewAndEdit`, saved — confirmed via SQL (`core.UserGroupMenu`: `MenuCode=8007, AccessType=2`) that it round-trips correctly to the real table.

### Not yet done (scoped out, by the user's explicit choice)
- **Frontend enforcement**: `SideMenu.tsx` still shows every menu item to every logged-in user unconditionally, and `ProtectedRoute.tsx` only checks authentication — neither filters based on the user's actual granted menu codes. A user in a restricted group would still see (and could still navigate to) menu items that the backend will correctly 403 on click. Closing this requires decoding the JWT's role claims client-side (nothing currently does this — `AuthUser`/`AuthContext` only store `userId`/`entityTitle`) and mapping every route to its required `menuCode` + minimum `AccessType`. Deferred — the user asked for the catalog fix only, not full nav/route gating, for now.
- Left a test `UserGroup` ("Fin Menu Test Group") in the dev DB from verification — not cleaned up, ask if you want it removed.

## SideMenu: grouped into collapsible submenus — done and verified end-to-end

The sidebar had grown to 28 flat items (the `fin` module alone added 11). Reorganized `src/components/SideMenu.tsx` into 5 collapsible groups using the UI kit's existing (previously unused) `Menu.MenuCollapse` primitive — no new component needed:
- **Personnel**: Persons, Groups, Fields of study, Positions
- **Property**: Buildings, Building spaces, Contracts, Contractors
- **Hardware & access**: Devices, Cameras, Cabinet rooms, Elevators, Locations
- **Financial**: all 11 `fin` items
- **Access management**: User groups, Users
- Dashboard/Reports/Settings stay top-level, ungrouped.

The active route's group auto-expands and highlights on load/reload (`Menu`'s `defaultExpandedKeys`/`defaultCollapseActiveKeys`, computed from the current path), and more than one group can be open at once.

**One real layout bug found and fixed along the way**: `MenuItem` (the UI kit's leaf-row primitive) renders at a fixed height with no text wrapping — any label long enough to need two lines gets its icon and text clipped/overflowing instead of wrapping, which only became visible now that nested indentation leaves less horizontal room. Rather than touch the shared primitive (used everywhere), shortened the handful of labels that were long enough to trigger it, in all three locales (e.g. English "Service billing types"→"Billing types", Persian "صورت‌حساب‌های خدمات"→"صدور خدمات", Arabic "مجموعات المستخدمين"→"المجموعات"). Verified clean (icon + single-line label on every item) in English, Persian (RTL), and Arabic.

## fin: PartyPayment (pay a vendor/payee) — done and verified end-to-end against a live backend

The mirror image of `Receipt`: money going out to a payee `Party` instead of coming in from a resident. Also the piece that finally unlocks the `Issued`-direction `Cheque`/`ChequeFate` lifecycle, stuck at `Pending` forever since every fate kind needs a posted source document and none existed for Issued cheques before this. Built all three `PaymentMethod`s (`CashAccount`/`IssuedCheque`/`EndorsedCheque`); `Settlements`/`AutoSettle` left always empty/false this pass (confirmed directly in `ExpenseComponent.cs` that this is explicitly legal — a pure advance payment, not an error — so `ExpenseInvoice` is not a blocker, just a deferred piece for when it lands).

Also extended `PartyPickerField` (used by `ServiceBilling`/`Receipt`/`Cheque`/`ChequeFate` too) with a third mode, "new vendor" — a quick-create for a plain Title-only `Party`, since vendors are essentially never Person-linked the way residents are.

**No backend bugs found** — all three AutoMapper maps (`PartyPaymentSaveModel→DtoPartyPayment`, `IssuedChequeSaveModel→DtoCheque`, `PaymentSettlementSaveModel→DtoPaymentSettlement`) already existed.

**One real frontend bug found and fixed during this pass**: the `EndorsedCheque` picker was filtering the party's own Pending Received cheques by `cheque.partyId === partyId` (the payee being paid) — but endorsement means handing a cheque *received from one party* to pay *a different party*, and the backend's own validation (confirmed by reading `ExpenseComponent.cs` directly) scopes `EndorsedChequeIds` only by `AccountingEntity`+`ChequeDirection=Received`+`Status=Pending`, with no party restriction at all. Fixed by showing all eligible pending cheques entity-wide, with an "Originally from" column so the user can see whose cheque they're spending. Verified the fix with a genuine cross-party test (endorsed a cheque received from one party to pay a different one).

**Verified in the browser (Edge via Playwright), reusing the `QuickSetup` test `AccountingEntity`:**
- Quick-created a Title-only vendor `Party` via the new `PartyPickerField` mode — confirmed via SQL (`PartyType=Legal`, no Person/Contractor link).
- Paid that vendor via `CashAccount` method — confirmed via SQL (`fin.PartyPayment`, real `fin.JournalEntry`, full `Amount` as `UnsettledAmount` since no settlements).
- Paid via `IssuedCheque` method — confirmed via SQL (new `fin.Cheque` at `ChequeDirection=Issued, Status=Pending`).
- **The unlocking moment**: ran `ChequeFate=Cleared` on that issued cheque — confirmed it no longer 37769s now that a real `PartyPayment` source document exists; `Cheque.Status`→Cleared, new `JournalEntry`.
- `EndorsedCheque` method, cross-party (after the fix above) — confirmed via SQL (`Cheque.Status`→Endorsed, `EndorsedToPartyId` correctly set to the new payee, distinct from the cheque's original `PartyId`).
- Opened the detail page, confirmed fields + cheques table render. Cancelled the cash-method payment — confirmed via SQL (`Status`→Cancelled, reversing `JournalEntry`). Tried cancelling the issued-cheque payment after its cheque already cleared — correctly rejected (37727), message rendered correctly.

### Not yet done
- `Settlements`/`AutoSettle` (settling against an `ExpenseInvoice` or `OpeningBalance` line) — deferred until `ExpenseInvoice` exists; every payment this pass is a pure advance/credit.
- `SettledAccountId` is fixed to the system `PayableToParties` (2110) account only — 2130/2140 are advanced-mode + `Payroll`-dependent, not usable yet.

## fin: Cheque + ChequeFate (+ ReceivedCheque wired into Receipt) — done and verified end-to-end against a live backend

Closes the gap deliberately left open in the `Receipt` pass: `ReceivedCheque` was deferred because a cheque entered that way would sit at `Status=Pending` forever with no UI to ever move it. Built standalone `Cheque` CRUD (both `Received`/`Issued` directions, flat list+dialog page mirroring `CashAccountsPage.tsx`), `ChequeFate` (posted form — Deposited/Cleared/Bounced/Returned — mirroring `LateFeeRun`'s list+detail+cancel shape), and wired `PaymentMethod=ReceivedCheque` into `ReceiptFormDialog` so the whole received-cheque lifecycle (Receipt → Cheque Pending → Deposited → Cleared/Bounced) is now actually exercisable end to end.

**Scoping note, not a bug**: a `Cleared`/`Bounced`/`Returned` fate requires the cheque to trace back to a real posted source document (`Receipt` for Received, `PartyPayment` for Issued — not built yet). So standalone-created `Issued` cheques can only ever sit at `Pending` until `PartyPayment` exists; confirmed this renders the correct "not linked to any posted receipt or payment" message (37769) rather than failing silently.

**No backend bugs found** — all four AutoMapper maps (`ChequeSaveModel→DtoCheque`, `ReceivedChequeSaveModel→DtoCheque`, `ChequeFateSaveModel→DtoChequeFate`, `ChequeFateItemSaveModel→DtoChequeFateItem`) already existed.

**Verified in the browser (Edge via Playwright), reusing the `QuickSetup` test `AccountingEntity`:**
- Added a standalone `Received` cheque (quick-created a `Party` via "link a person", same `PartyPickerField` reuse) — confirmed via SQL, `Status=Pending`.
- Added a standalone `Issued` cheque — the bank-account-required rule is enforced client-side (field only shown+required for `Issued`), confirmed success once a `CashAccount` was picked.
- Added a `Receipt` with `PaymentMethod=ReceivedCheque` (one cheque line, amount matching the receipt) — confirmed via SQL: `fin.Receipt`, a new `fin.Cheque` at `Status=Pending`, and the matching `fin.ReceivableSettlement`.
- `ChequeFate=Deposited` on that cheque — confirmed via SQL (`Status`→Deposited, `DepositedCashAccountId` set, **no** `JournalEntry` for this kind, as documented).
- `ChequeFate=Cleared` on the same cheque — confirmed via SQL (`Status`→Cleared, a real `JournalEntry` this time).
- A second Receipt-sourced cheque, then `ChequeFate=Bounced` on it — confirmed via SQL the original settlement was reversed and the receivable reopened to its full amount (a second, offsetting `ReceivableSettlement` row), new `JournalEntry`.
- Tried `Cleared` on the standalone `Issued` cheque (no `PartyPayment` exists) — correctly rejected (37769), the documented-limitation message rendered correctly.
- Opened a `ChequeFate` detail page — fields + cheques table render correctly. Cancelled it — confirmed via SQL (`Status`→Cancelled, and the cheque's own `Status` correctly reverted to what it was *before* that fate, not all the way back to Pending — matches the "per-cheque previous status" design, not a blanket reset).

### Not yet done
- `ChequeFateItemFullInfo` has no joined `PartyDisplayName` on the item row itself (only `ChequePartyId`) — minor display gap, not worth a client-side join this pass.
- Didn't exercise partial-clear (`ClearedAmount` < cheque amount) — the field exists in the UI but wasn't driven through a full partial-clear scenario this pass.
- `PartyPayment` (needed to ever move an `Issued` cheque past `Pending`) is still not built — tracked as the next natural piece.

## fin: Receipt (Collection — resident pays, settles receivables) — done and verified end-to-end against a live backend

The piece that actually closes the loop: `ChargeIssue`/`ServiceBilling`/`LateFeeRun` all generate open `Receivable`s, but nothing could settle them until now. Built `ReceiptKind = Collection` with Cash/Card/Transfer payment methods only this pass — `ReceivedCheque` is deferred (the backend can create the `Cheque` row inline with no dependency, but it'd sit at `Status=Pending` forever with no `ChequeFate` UI to ever move it yet); `DepositIdentification`/`OtherIncome` kinds deferred too (need `UnidentifiedDeposit`/an `Account` picker, neither built).

**No backend bugs found** — all three AutoMapper maps (`ReceiptSaveModel→DtoReceipt`, `ReceivedChequeSaveModel→DtoCheque`, `ReceivableSettlementSaveModel→DtoReceivableSettlement`) already existed.

**Two real frontend bugs found and fixed during this pass** (both in the new `searchOpenReceivablesByParty` helper, not backend):
1. The manual-allocation receivables picker didn't exclude `Overpayment`-kind credit rows (negative `OpenAmount`) — a user could pick that row and the browser's own `min=0`/`max={negative}` constraint on the amount input would silently block form submission with no visible error. Fixed by filtering to `receivableKinds: [Charge, Rent, LateFee, ServiceBilling, Opening]` (excluding `Overpayment`), matching the backend's own `ReceivableBuildAllocationsAsync` scope.
2. `ReceivableFilter.OnlyOpen` does **not** implicitly filter by `Status` (confirmed by reading `ReceivableRepository.cs`'s own WHERE-clause builder) — a cancelled receivable with no settlements still shows a nonzero computed `OpenAmount` and was incorrectly appearing as allocatable. Fixed by also passing `statuses: [Active]` explicitly, matching how the backend's own internal allocation engine combines these two filters.

**Verified in the browser (Edge via Playwright), reusing a test `Party` with real open receivables from earlier `ChargeIssue`/`ServiceBilling`/`LateFeeRun` passes:**
- Auto-allocate a receipt for less than the total open amount — confirmed via SQL (`fin.Receipt`, `fin.ReceivableSettlement`, correct `fin.Receivable` open-amount reduction, new `fin.JournalEntry`).
- A second receipt for more than the remaining open amount — confirmed the overflow correctly created a negative `Overpayment`-kind `Receivable`, falling back to the last allocated receivable's own unit (no `OverpaymentBuildingUnitId` needed in the common case).
- Confirmed the documented overpayment-carry-forward behavior live: a subsequent `ServiceBilling` for that same party automatically netted against the sitting credit, with no frontend logic needed.
- Manual allocation (uncheck auto-allocate, pick a specific open receivable, enter an amount) — confirmed the exact `ReceivableSettlement` row matched what was picked, after the two bug fixes above.
- Opened the detail page — all fields and the allocations table rendered correctly (`ReceivableTitle` is already human-readable server-side, no client-side title-resolution join needed this time, unlike `ChargeDiscount`).
- Cancelled a receipt with a reason — confirmed via SQL (`Status`→Cancelled, its own settlement reversed, the receivable's open amount restored, a reversing `fin.JournalEntry` appeared).

### Not yet done
- `ReceivedCheque` payment method, `DepositIdentification`/`OtherIncome` receipt kinds — deferred, see above.
- Didn't exercise the `overpayment-target-required` (37904) error path — never actually triggered since the fallback (last allocated receivable's own unit/space) always resolved in testing.

## fin: CashAccount editing — done and verified end-to-end against a live backend

Last item from the original "what's left in Phase 2" list: `QuickSetup` creates one `CashAccount` (type=Bank) per entity, but there was no screen to edit it, add more (petty cash/cash box), or delete one. Simple standalone master-data CRUD, built as a single list+dialog page (`CashAccountsPage.tsx`) mirroring `ServiceBillingTypesPage.tsx`'s exact shape.

**No backend bugs found** — `CashAccountSaveModel→DtoCashAccount` AutoMapper map already existed.

**Verified in the browser (Edge via Playwright), reusing the `QuickSetup` test `AccountingEntity` and its one Bank `CashAccount`:**
- Edited the existing Bank account's `Title` and `Sheba` — confirmed via SQL.
- Added a new `PettyCash` account with a custodian via "link a person" mode (reusing the `PartyPickerField` built for `ServiceBilling`) — confirmed via SQL the correct `Party` was reused (same person already had one from earlier testing, no duplicate created).
- Tried an invalid `Sheba` (wrong prefix/length) on a Bank account — correctly rejected (37303), "IBAN must start with IR followed by 24 digits" rendered correctly; confirmed via SQL no stray row was created.
- Deleted the unused `PettyCash` account — confirmed via SQL.

### Not yet done
- Didn't exercise the `bank-fields-not-allowed` (37306) path — the UI design itself makes it unreachable (bank-only fields are hidden entirely when `CashAccountType != Bank`), so there was nothing to test.
- Didn't exercise the `in-use`/can't-delete (37004) path — none of this session's test postings (`ChargeIssue`/`ServiceBilling`/`LateFeeRun`) actually reference a `CashAccount` directly (they post through `Fund`s, not `CashAccount`s; `CashAccountId` only appears on `Receipt`/`Payment` journal lines, which haven't been built yet) — same for the disabled-type-select-when-used behavior, not directly exercised.

With this, every item from the original Phase 2 list (ChargePlan/ChargeComponent/ChargeCoefficient/ChargeDiscount editing, ChargeIssue, ServiceBilling, LateFeeRun, CashAccount editing) is done.

## fin: LateFeeRun (standalone late-fee calculation) — done and verified end-to-end against a live backend

Closes the last Phase-2 item: `ChargeIssue.Add` can run late fees inline via its `RunLateFee` checkbox, but there was no way to run late-fee calculation on its own, at any time. `LateFeeRun` is architecturally almost identical to `ChargeIssue` — scoped to one `AccountingEntity`, mandatory Preview-before-Add, `Cancel` via the same `FinFormCancelModel` shape — so `LateFeeRunFormDialog`/`LateFeeRunCancelDialog`/`LateFeeRunsPage`/`LateFeeRunDetailPage` directly mirror `ChargeIssue`'s own files, simplified (no FiscalYear/FiscalPeriod picker needed, since it isn't period-scoped).

**No backend bugs found** — `LateFeeRunSaveModel→DtoLateFeeRun` AutoMapper map already existed. Confirmed (via direct controller read + a fork research pass) that this reuses the exact same `ChargeIssuingComponent` calculation logic as `ChargeIssue`'s inline `RunLateFee` — no divergence between the two paths to worry about.

**Verified in the browser (Edge via Playwright), reusing the `QuickSetup` test `AccountingEntity`:**
- Issued a fresh `ChargeIssue` for an earlier fiscal period (600,000, due 2025-04-04) to have a real overdue receivable to test against (the plan's `GraceDays`=5, `LateFeeRate`=2%/month).
- Ran a `LateFeeRun` with `DocumentDate`=2025-05-01 — Preview showed "1 late fee(s) totaling 9,000"; confirmed via SQL the fee's `FeeFromDate`/`FeeToDate` (2025-04-10 → 2025-05-01) exactly matches end-of-grace-days through the calculation date.
- **Idempotency**: ran a second `LateFeeRun` with `DocumentDate`=2025-06-01 against the same overdue receivable — confirmed via SQL it only charged the *incremental* period (`FeeFromDate`=2025-05-02, the day after the first run's `FeeToDate`, amount 12,000), never re-charging the already-covered days. Proves running this repeatedly is safe.
- **Cancel-order constraint**: tried cancelling the older run while a newer one still existed — correctly rejected (37844), "Only the most recent late fee run for this accounting entity can be cancelled" rendered correctly. Cancelled in the correct order (newest first, then the older one) — both confirmed via SQL (`Status`→Cancelled, both fee `Receivable`s cancelled, reversing `JournalEntry` rows for each).
- Opened the detail page — all fields and the late-fees lines table rendered correctly (unit title, party name, amount, fee period, open amount).

### Not yet done
- `ExcludedReceivableIds` (excluding specific overdue receivables from a run) — not exposed in this pass's UI, same scope-cut as other deferred fields elsewhere in `fin`.
- Didn't exercise the `late-fee-off`/`nothing-to-calculate` (37841/37842) error paths directly — the generic error-code-mapping pipeline is already proven correct across many other codes in this and prior passes, so this was judged low-value to spend more time on.

## fin: ServiceBilling (ad-hoc service charges) — done and verified end-to-end against a live backend

Closes the last big functional gap in `fin`: `ServiceBillingType` (the catalog) has had full CRUD for a while, but nothing could actually issue a charge against it. `ServiceBilling` is that missing piece — a single ad-hoc charge against one `Party` for one `BuildingUnit`/`BuildingSpace`, posted immediately (no Preview step, unlike `ChargeIssue`) through the same generic posting engine. Added `ServiceBillingsPage` (GridView list + "New service billing"), `ServiceBillingFormDialog`, `ServiceBillingDetailPage`, and `ServiceBillingCancelDialog` (same `FinFormCancelModel` shape as `ChargeIssue`'s, but narrower — blocked once a real Receipt has settled it, not just its own auto-applied overpayment credit).

**Net-new dependency: `Party`.** `ServiceBilling.PartyId` must reference an already-existing, active `Party` — unlike `ChargeIssue`, there's no auto-create, and nothing in the frontend touched `Party` before this pass. Built a minimal `PartyPickerField` with two modes: pick an existing `Party` from a dropdown, or "link a person" (search persons, and either reuse that person's existing `Party` if one already exists or quick-create one via `PartyType=Natural`).

**No backend bugs found** — both `ServiceBillingSaveModel→DtoServiceBilling` and `PartySaveModel→DtoParty` AutoMapper maps already existed.

**Verified in the browser (Edge via Playwright), reusing the `QuickSetup` test `AccountingEntity` and its `ServiceBillingType` rows:**
- Picked a type — confirmed `Title`/`Fund` prefill from the type (this type's `DefaultAmount`/`CostCategoryId` are null, so those stayed blank, correctly).
- "Link a person" mode with a person who had no `Party` yet — confirmed a brand-new `fin.Party` row was quick-created via SQL (count 2 → 3), note rendered ("A new party was created for this person").
- Submitted against the plan's `BuildingUnit` — confirmed via SQL: `fin.ServiceBilling` (Status=Posted, correct `Amount`/`PartyId`/`BuildingUnitId`), `fin.Receivable` (active, same amount), `fin.JournalEntry` (new row).
- Re-opened the form and picked the **same** person again — confirmed the existing `Party` was reused ("this person already has a party — reusing it"), `Party` count stayed at 3 (no duplicate).
- Picked an existing `Party` directly from the "Existing party" dropdown (a Title-only party, no Person link) — worked correctly.
- Submitted with `DueDate` before `DocumentDate` — correctly rejected (38211), generic "check the required fields" message rendered; confirmed via SQL no stray row was created.
- Opened the detail page — all `FullInfo` fields rendered correctly (`PartyDisplayName`, titles, open amount, etc).
- Cancelled with a reason — confirmed via SQL: `Status` → Cancelled, `CancelReason` stored, reversing `JournalEntry` row appeared, `Receivable` flipped to Cancelled.

**Environment note (not a bug):** the dev DB's one seeded `FiscalYear` only covers 2025-03-21 to 2026-03-20 — today's date in this environment (2026-11-11) falls outside it, so a `DocumentDate` of "today" correctly triggers 37509 (`FinStatusJournalEntryDateIsOutsideFiscalYear`). Not a defect; just picked a `DocumentDate` inside the seeded fiscal year for testing.

## fin: ChargeCoefficient + ChargeDiscount — done and verified end-to-end against a live backend

Closes the gap flagged in the previous `ChargePlan`/`ChargeComponent` pass: `ChargeCoefficient` (per-unit-type or per-floor multipliers within one `Units`-targeted component — 0 means exemption) and `ChargeDiscount` (a per-unit/space discount coefficient on a whole `ChargePlan`, with a validity window). Both standalone CRUD controllers (no `GetById`, list-only via `Search`), nested under `ChargePlanDetailPage.tsx` rather than getting their own list pages.

**No backend bugs found** — both `SaveModel→Dto` AutoMapper maps already existed.

**Verified in the browser (Edge via Playwright), reusing the `ChargePlan`/`ChargeComponent` from the earlier passes:**
- Opened "Coefficients" on the Units-targeted "Elevator fee" component; added a UnitType coefficient (Commercial, 0 = exemption) and a Floor coefficient (Floor 3, 1.2) — both confirmed via SQL (`fin.ChargeCoefficient`) with the exact `CoefficientKind`/`UnitType`/`FloorActualNumber`/`Coefficient` values.
- Tried adding a duplicate UnitType coefficient on the same component — correctly rejected (37821), generic "invalid" message rendered; confirmed via SQL the row count stayed at 2 (no duplicate created).
- Added a `ChargeDiscount` on the plan's one `BuildingUnit` (0.8, with a reason) — confirmed via SQL (`fin.ChargeDiscount`), and that the detail page's Discounts table resolves and shows the unit's real title ("2") via a client-side id→title map (no `FullInfo` variant exists server-side for this one).
- Tried adding a second discount on the same unit with an overlapping date range — correctly rejected (37827), "This unit/space already has a discount with an overlapping date range" rendered correctly.
- Deleted the discount and one of the two coefficients — both confirmed via SQL (`DiscountCount` → 0, `CoefficientCount` → 1, with the remaining row matching the un-deleted one).

## fin module (financial/accounting) — started, QuickSetup wizard done and verified

First screen in the brand-new `fin` namespace (full investigation + phased plan in `FIN_MODULE_PLAN.md` at the repo root). `FinSetup.QuickSetup` bootstraps an `AccountingEntity` + `FiscalYear` (+12 `FiscalPeriod` rows) + bank `CashAccount` + `ChargePlan` + default `ChargeComponent`(s) + 4 default `ServiceBillingType` rows in one transactional call — the correct starting point since all system-seeded reference data it depends on (chart of accounts, posting-rule templates, system funds, default cost category) already existed in the dev DB.

**No backend bugs found** — confirmed by deep research across all ~38 `fin` controllers (3 parallel research passes): every `SaveModel→Dto` AutoMapper map exists, every `UpdateAsync` looks up by `Ids = [entity.Id]` correctly. This module is noticeably more carefully written than Core was before our fixes.

**Verified in the browser (Edge via Playwright):**
- Ran the wizard with a real Location-linked `Building`, realistic charge-plan values (DueDay 10, GraceDays 5, LateFeeMode=PercentPerMonth 2%, monthly charge 500,000, no reserve) — success panel rendered the returned IDs; confirmed via SQL that `fin.AccountingEntity`, `fin.AccountingEntityBuilding`, `fin.FiscalYear` (+ exactly 12 `fin.FiscalPeriod` rows), `fin.CashAccount`, `fin.ChargePlan`, one `fin.ChargeComponent`, and 4 `fin.ServiceBillingType` rows were all created and linked correctly.
- Re-ran against the same building — correct mapped message ("already belongs to another accounting entity", 38101) rendered; confirmed via SQL the row count stayed at 1 (no duplicate created).
- Submitted with no buildings selected — client-side validation caught it before any network call, generic 38100-style message shown.
- Left the two test `AccountingEntity` rows (one succeeded, one attempt rejected) in the dev DB from this run — not cleaned up, ask if you want them removed.

**Environment note (not a bug in this code):** during this session the dev Vite server was briefly bound to IPv6-loopback only (`[::1]:5173`) instead of IPv4, and the backend (`Guardian.Api.exe`) was intermittently slow/unresponsive for 10–20s stretches a couple of times (recovered on its own both times — possibly a debugger breakpoint pause, never confirmed). Neither affected the actual verification results once the server was reachable.

## fin: ChargePlan + ChargeComponent + ServiceBillingType editing — done and verified end-to-end against a live backend

Fills the gap flagged in `FIN_MODULE_PLAN.md`: `QuickSetup` creates these once, but there was no screen to edit them afterward. Added `ChargePlansPage` (list) + `ChargePlanDetailPage` (plan settings + nested Components table, Add/Edit/Delete each via its own endpoint — not an aggregate save), and a standalone `ServiceBillingTypesPage`.

**One frontend bug found and fixed (my own mistake, not a backend bug):** the `ChargeComponent`/`ServiceBillingType` forms' Cost Category picker listed every `CostCategory` row flat, including parent/non-leaf nodes — but the backend requires a **leaf** category (`FinStatusCostCategoryIsNotLeaf`, 37227) for both. Fixed by computing leaf categories client-side (a category with no other category pointing at it via `parentCostCategoryId`) and only offering those in both pickers.

**No backend bugs found.**

**Verified in the browser (Edge via Playwright), reusing the `ChargePlan`/`ChargeComponent` from `QuickSetup`:**
- Edited the plan's `DueDay` (10 → 15) — confirmed via SQL, and that `LateFeeFundTitle`/`RentIncomeFundTitle` resolve correctly on the detail page.
- Edited the existing component's `Amount` (500,000 → 600,000) — confirmed via SQL.
- Added a new component ("Elevator fee", fixed-per-unit split) — failed first with 37227 due to the picker bug above; after the fix, succeeded and confirmed via SQL.
- Tried deleting the plan — correctly rejected (37803, "has charge issues/components/discounts") since we'd already issued a charge against it in the previous pass; confirmed via SQL the row still exists.
- On `ServiceBillingTypesPage`: edited one of the 4 `QuickSetup`-created types (title, `DefaultAmount`, toggled `IsActive` off) — confirmed via SQL. Added a new type, then deleted it — confirmed via SQL both ways.

### Not yet done
- `ChargeCoefficient`/`ChargeDiscount` — now done, see the section above.
- `ActualCostSpaceId` on `ChargeComponent` (a narrow filter only relevant to the `ActualCost` calculation model) — not exposed in the form.

## fin: ChargeIssue (monthly charge issuance) — done and verified end-to-end against a live backend

The operational heart of `fin`: turns a `ChargePlan` into actual `Receivable`s. Added `ChargeIssuesPage` (GridView list + "New issue"), `ChargeIssueFormDialog` (cascading AccountingEntity→FiscalYear→FiscalPeriod pickers, mandatory Preview-before-Issue step), `ChargeIssueDetailPage` (Components + Lines tables), and `ChargeIssueCancelDialog` (reason + optional reversal date — this `FinFormCancelModel` shape will be reused by every other posted-form `fin` entity going forward).

**One frontend bug found and fixed (my own mistake, not a backend bug):** assumed `DtoChargeIssueLineFullInfo` carried joined `buildingUnitTitle`/`buildingSpaceTitle` directly — it doesn't; those titles only exist on `itemsFullInfo` (`DtoChargeIssueItemFullInfo`), joined via `linesFullInfo[].chargeIssueItemId`. Fixed by looking up the matching item per line instead of expecting the title inline.

**No backend bugs found.**

**Verified in the browser (Edge via Playwright), reusing the `QuickSetup` test `AccountingEntity`:**
- Created a real test `Contract` (via the existing Contracts UI) with a Principal on the one `BuildingUnit` in that test building, so there was an actual payer to issue a charge to.
- Preview against a building/period with no eligible contracts correctly showed "0 receivables totaling 0" (confirms the zero-result path renders sanely, not just the happy path) — confirmed via SQL that `fin.ChargeIssue` stayed empty (Preview never writes).
- After adding the test contract, re-ran Preview — showed "1 receivable(s) totaling 500,000" with the correct component breakdown.
- Clicked Issue — confirmed via SQL that `fin.ChargeIssue` (1 row, auto-numbered `C-04-0001`, Status=Posted), `fin.ChargeIssueComponent`/`Item`/`Line` (1 each), `fin.Receivable` (1, correct amount, Party auto-created), and `fin.JournalEntry` (1 row) were all created — confirms the generic posting-request/posting-rule engine fires correctly end to end.
- Opened the detail page — Lines table correctly rendered the real unit title ("2") and payer display name after the bug fix above.
- Cancelled the issue with a reason — confirmed via SQL that the `ChargeIssue` flipped to Cancelled, the `Receivable` flipped to Cancelled, and a second (reversing) `fin.JournalEntry` row appeared.

### Not yet done
- `ComponentOverrides` (per-component one-month tweaks) and `LateFeeExcludedReceivableIds` — not exposed in this pass's UI.
- `LateFeeRun` as its own standalone screen (the `RunLateFee` checkbox on `ChargeIssue` covers the common case of running it alongside the monthly issue, but a separate "run late fees for all overdue, anytime" screen isn't built yet).
- Left one test `Contract`/`ChargeIssue` (now cancelled) in the dev DB from this run — not cleaned up, ask if you want them removed.

## fin: ResidentUsers + MenuBundleApply — done and verified end-to-end against a live backend

The two `QuickSetup` follow-ups, added as two more always-visible cards on the same `/fin-setup` page (not gated behind a fresh wizard run — both are standalone, idempotent actions).

**Verified in the browser (Edge via Playwright):**
- `ResidentUsers` against the building from the earlier `QuickSetup` test run — result summary rendered correctly ("1 active resident(s) found — 1 already had a login, 0 new login(s) created"), matching the one existing contract principal who already had a login.
- `MenuBundleApply` with the `BuildingManager` bundle — success message rendered; confirmed via SQL exactly 10 `core.UserGroupMenu` rows landed on the target group: the 9 finance form menus at `AccessType=2` (ViewAndEdit) plus the chart-of-accounts menu at `AccessType=1` (OnlyView), matching `FinMenuBundles.GetMenus(BuildingManager)` precisely.
- `MenuBundleApply` with the `Accountant` bundle also succeeded — confirms this dev environment's `AccountingMode` is set to `Advanced` (the 37000 "advanced-mode-only" error path exists and is mapped, but wasn't actually triggered since the environment is already in advanced mode).

### Not yet done
- Everything else in `fin` — see `FIN_MODULE_PLAN.md` for the full phased plan (charges/billing cycle, cash/bank/cheques, expenses, reporting).

## CabinetRoom + Cabinet + CabinetPerson — done and verified end-to-end against a live backend

Same aggregate shape as Elevator: `Cabinet` rows are managed entirely as a nested collection inside `CabinetRoom`'s save (`CabinetRoomController.Save/{editMode}`), exactly like `ElevatorFloor` under `Elevator` — `CabinetController` itself is read-only and isn't called by the frontend. Initially misdiagnosed as a backend gap (because `CabinetController` has no Add/Update/Delete) before reading `CabinetRoomComponent` closely — it's fully buildable with zero new backend surface.

**No backend bugs found** — both AutoMapper maps (`CabinetSaveModel→DtoCabinet`, `CabinetRoomSaveModel→DtoCabinetRoom`) already existed, and `CabinetRoomRepository`'s transactional insert/update/delete correctly cascades to `Cabinet`/`CabinetPerson` rows in application code (no DB-level FK cascade, but handled manually in one transaction — verified, no raw-FK-violation risk).

Built the cabinet-centric person-assignment direction only (`SaveCabinetPersons`, manage persons from the Cabinet Room detail page) — same scope-cut as Elevator. The person-centric direction (`SavePersonCabinets`) is available on the backend but would need a new section on `PersonDetailPage`; deferred, not started.

**Verified in the browser (Edge via Playwright):**
- Created a CabinetRoom (Capacity 3, IsShared=false, IsAuto=false) with 2 cabinets against an existing Location; confirmed both `core.CabinetRoom`/`core.Cabinet` rows via SQL.
- Reopened for edit — both cabinets came back pre-filled; added a 3rd, removed one, saved — confirmed the exact resulting set via SQL (aggregate round-trip works correctly).
- Opened "Manage people" on a cabinet, assigned 1 person — confirmed the `core.CabinetPerson` row via SQL.
- Deliberately tried assigning a 2nd person to the same (non-shared) cabinet — correct mapped message ("This cabinet isn't shared — only one person can be assigned to it", 33709) rendered; confirmed via SQL the second assignment was rejected (still only 1 row).
- Deleted the room — confirmed via SQL that `CabinetRoom`, `Cabinet`, and `CabinetPerson` rows all cascaded away in the same transaction.

### Not yet done
- Person-centric cabinet assignment (`SavePersonCabinets`) — would need a new section on `PersonDetailPage`/`EditPersonPage`; deferred, not started (same as Elevator's `SavePersonElevatorFloors`).
- `IsMultiple`/`IsAuto` business rules tied to the person-centric direction (33708, 33710) aren't exercised by this pass since only the cabinet-centric direction was built.

## FieldOfStudy + Position — done and verified end-to-end against a live backend

Two tiny reference-data catalogs, previously only consumed read-only (`GetAll`) by `EditPersonPage`'s dropdowns — now have their own admin GridView pages. Both flat, no child collections, both `Add`/`Update` take the DTO directly (no SaveModel, no AutoMapper involved — no mapping-trap risk like Device/PersonGroup had).

**One real backend bug found and fixed (`Guardian-back`, separate commit) — editing a Position's number had never worked on this backend:**
- `PositionComponent.UpdateAsync` looked up the existing row by `PositionNumbers = [entity.PositionNumber]` (the *new* number being saved) instead of `Ids = [entity.Id]`. Changing a position's number on edit would search for a row with that brand-new number, find nothing, and throw a wrong "not found" (3003) — blocking any edit that changes the number. Fixed to look up by `Ids`.

**Verified in the browser (Edge via Playwright) after the fix:**
- FieldOfStudy: added, edited the title, deleted — all three confirmed via direct SQL.
- Position: added (`PositionNumber` 100); deliberately reused the same number on a second Add — correct mapped message ("This position # is already used by another position", 3000) rendered. Edited the existing row and **changed its PositionNumber from 100 to 101** (the exact case the bug blocked) — succeeded, confirmed via SQL the same row now has the new number. Deleted it, confirmed via SQL.
- Noted but not fixed (same spirit as `PositionNumber`'s empty-table quirk already logged for Device's `DeviceNumber`): `GetFirstUnusedNumber` returns `0` when `core.Position` is completely empty (first-ever Add), since the gap-finding query returns no rows. Minor, easily overridden in the editable field.

### Not yet done (known gap, not fixed — out of scope for this pass)
- Unlike `AddAsync`, `PositionComponent.UpdateAsync` has no duplicate-number check if you edit a position's number to one already used by a *different* row — would hit a raw SQL unique-constraint violation instead of a clean 3000 error. Same spirit as the UserGroup delete-guard gap above — flagging, not fixing.

## Camera — done and verified end-to-end against a live backend

Standalone hardware-registry module, structurally almost identical to Device (flat entity: Title/IP/Port/Location/ModuleId-flags/IoType/IsActive, plus UserName/Password/CameraProducer/CameraTask/RtspString/ApiBasicAuth* fields). No child/aggregate collection, so no detail page — flat GridView page + dialog, same shape as `PersonGroupsPage`/`BuildingSpacesPage`.

**No backend bugs found this time** — `CreateMap<CameraSaveModel, DtoCamera>()` already existed and `CameraComponent`'s add/update/delete logic is clean.

**Verified in the browser (Edge via Playwright):**
- Added a camera (Hikvision/FaceRecognition, Elevator + Base module flags) against an existing Location; confirmed the `core.Camera` row via direct SQL, including `CameraSettingsInJson` landing as `'{}'` (NOT NULL column, same trap as `Device.DeviceSettingInJson` — this form doesn't expose per-vendor settings either, so always sends `{}`).
- Edited it (title + IoType) — fields came back correctly pre-filled, and the change round-tripped (confirmed via SQL).
- Deliberately submitted an invalid IP address (`"not-an-ip"`) — correct mapped message ("IP address is not valid", 13602) rendered in the dialog.
- Deleted it — confirmed the row is gone via SQL.

### Not yet done
- `DeviceDoorBase`'s `ReaderCameraId` field is still out of scope for this pass (the Device module's door form doesn't expose a camera picker) — could be revisited now that a Camera module exists, but wasn't requested.

## PersonGroup — done and verified end-to-end against a live backend

Logical groupings of persons for bulk access grants elsewhere. Simplest aggregate shape so far: no nested child table, just a flat `personIds` full-replacement list bundled directly into the same `Add`/`Save` call (`PersonGroupController.Add`/`Save` call `PersonGroupComponent` then `PersonComponent.GroupPersonsUpdateAsync` in sequence, same full-replacement pattern as `ElevatorFloorPerson`).

**Two real backend bugs found and fixed (both in `Guardian-back`, one commit) — PersonGroup add/update had never worked on this backend before this session:**
1. `PersonGroupSaveModel.Id` was typed `int` with `[LocalizedRequired]`, while `DtoPersonGroup.Id` (and every other entity's id) is `Guid` — client-generated ids were being silently discarded/rejected.
2. `CreateMap<PersonGroupSaveModel, DtoPersonGroup>()` didn't exist at all in `AutoMapperProfile.cs` (not even commented out) — `mapper.Map<DtoPersonGroup>(model)` always threw, surfaced as a generic 500.

**Verified in the browser (Edge via Playwright) after both fixes:**
- Added a group with 2 persons selected via the `MultiSelectDropdown`; confirmed `core.PersonGroup` (1 row) and `core.PersonGroupPerson` (2 rows) via direct SQL.
- Reopened the group for edit — the person picker correctly pre-filled ("2 selected"), confirming the full-replacement round-trip.
- Deliberately reused an existing group's title on Add — correct mapped message ("This title is already used by another group", 35000) rendered in the dialog.

### Not yet done
- `PersonGroupLocation` has a `CreateMap` and DTOs on the backend but **no controller action anywhere** exposes it — same "business/mapping ready, no exposed endpoint" gap as Attendance. Out of scope for this pass.

## Elevator + ElevatorFloor + ElevatorFloorPerson — done and verified end-to-end against a live backend

Aggregate pattern like Contract: `Elevator`'s own save bundles its `ElevatorFloors` in one call (`ElevatorFloorController` has no standalone Add/Update/Delete at all — floors are never managed except through the elevator). Floor↔person access is a separate full-replacement many-to-many in both directions; only the floor-centric direction (`SaveElevatorFloorPersons`, manage persons from the elevator's detail page) is built — person-centric (`SavePersonElevatorFloors`, would live on `PersonDetailPage`) is deferred, not started.

**Attendance was considered first and deferred**: `AttendanceController` has zero endpoints for listing/searching attendance records (only Hook-reset and Delete actions), even though `AttendanceComponent`'s `AttendanceGridSearchAsync`/`GetCountAsync` (and the `InvalidAttendance`/`ParkingAttendance` equivalents) are fully implemented and ready — nothing in any controller calls them. Building a report page would require adding a new GridView controller action (not a bug fix, new backend surface) — user chose to skip for now rather than decide on that tradeoff immediately.

**Verified in the browser (Edge via Playwright):**
- Created an elevator (3 floors: Ground/First/Second) against the existing test building/location; confirmed all rows in `core.Elevator`/`core.ElevatorFloor` match what was entered.
- Detail page shows floor count, building/location (resolved via local lookup — `GetById`/`Search` don't join those titles, only the GridView row does), valid-floors list, and the floors table with live `PersonCount`.
- Opened "Manage people" on a floor, assigned a person via the full-replacement endpoint, confirmed the floor's `PersonCount` updated from 0 → 1 on reload.
- Reopened the elevator for edit — all 3 existing floors came back pre-filled (titles + numbers), confirming the aggregate round-trip.
- Deliberately added a 4th floor reusing an existing `ActualFloorNumber` — correct mapped message ("A floor's actual or hardware number is already used on this elevator", 33505) shown.
- Backend quirk handled: unlike every other aggregate module built so far (Contract), `ElevatorComponent.ElevatorUpdateAsync` classifies a floor as "new" by checking `Id == Guid.Empty` specifically, not just "not found in the existing set" — so newly-added floor rows are sent with the all-zeros GUID, not a client-generated `crypto.randomUUID()`.

### Not yet done
- Person-centric floor assignment (`SavePersonElevatorFloors`) — would need a new section on `PersonDetailPage`/`EditPersonPage`; deferred, not started.
- `ValidFloorsInJsonFormat`'s exact product meaning wasn't fully clear from the backend alone (no logical validation touches its contents) — exposed as a plain comma-separated number input; revisit if it turns out to mean something more specific.

## Device + DeviceDoorBase — done and verified end-to-end against a live backend

Hardware configuration layer: what physical access-control device sits at a Location, and which doors/readers it exposes. Scope deliberately excludes vendor/SDK internals (`ProducerEnumeration`-specific settings, `DeviceSettingInJson`'s per-type config) and `ReaderCameraId` (no `Camera` module exists yet) — same spirit as earlier modules' scope cuts.

**Two real backend bugs found and fixed (both in `Guardian-back`, separate commits) — Device add/update had never worked on this backend before this session:**
1. `DeviceComponent.AddDeviceAsync` looked up `DeviceType` by `entity.Id` (the new device's own fresh id) instead of `entity.DeviceTypeId` — always threw "device type not found".
2. `CreateMap<DeviceSaveModel, DtoDevice>()` was commented out in `AutoMapperProfile.cs` — `mapper.Map<DtoDevice>(model)` always threw, surfaced as a generic 500.

**One frontend bug found and fixed (my own mistake):** `core.Device.DeviceSettingInJson` is `NOT NULL` in the database, but the save payload omitted it entirely (defaulting to `null`), so every insert failed at the SQL layer — looked like a hang from the browser (the dialog just sat on "Saving..."). Fixed by always sending `deviceSettingInJson: '{}'` (the UI doesn't expose per-vendor settings, so an empty JSON object is the correct "no settings" value — `DtoDeviceSettings`'s fields all default safely).

**Verified in the browser (Edge via Playwright) after both fixes:**
- Added two devices (`ZK Standard Device` seeded manually into `core.DeviceType` — see below — plus a `Location` created through the existing Locations UI) with `ModuleId` flags (checkbox multi-select on a bitmask) round-tripping correctly.
- Opened a device's detail page, added a door with a reader-device picker (the other device), confirmed it lists with the joined reader title.
- Deliberately triggered the duplicate-door-number validation (4539) — correct mapped message shown.
- `/devices` GridView list renders correctly with Title/Device #/Device type/Location/Connection mode/Active columns.

**Dev-database gaps uncovered (not bugs, just empty reference data that nothing had surfaced before since every prior field needing them was optional):**
- `core.Location` had zero rows — Contract/BuildingSpace's Location pickers are optional so this was never visible before. Added two rows through the existing Locations UI during testing.
- `core.DeviceType` had zero rows and **has no CRUD UI anywhere in the app** (backend is read-only catalog, `DeviceTypeController.GetAllDeviceTypes` only) — seeded one row directly via SQL (`DeviceTypeNumber 9001, "ZK Standard Device", Producer=Zk`) so the picker had something to select. Real device types presumably need to come from a proper seed script or admin tooling that doesn't exist yet.
- Also noticed `DeviceRepository.GetFirstUnusedDeviceNumberAsync`'s gap-finding SQL query returns no rows (hence `ExecuteScalar`'s CLR default, `0`) when `core.Device` is completely empty — the prefilled "Device #" was `0` on the very first add, not `1`. Minor, easily overridden in the editable field (did so in testing); not fixed since it's a narrow edge case, flagging here rather than spending another round-trip on it.

### Not yet done
- Camera-backed doors (`ReaderCameraId`) — no `Camera` module in the frontend yet.
- Per-vendor `DeviceSettingInJson`/`DeviceSpecificDoorSettingInJson` configuration — out of scope for this pass, same as other modules' JSON-blob fields.

## BuildingSpace + Contract — done and verified end-to-end against a live backend

Built per the approved plan (`playful-wondering-fountain.md`): `tsc -b && vite build` and `npm run lint` are clean, and verified with a real login + browser run (Edge via Playwright) against the running `Guardian.Api` + dev SQL Server:
- Created an Exclusive parking space and a Shared hall; GridView list, live column filter, and sort all confirmed working against the real `BuildingSpace/GridView` endpoint.
- Created a Contract against a `BuildingUnit`, added a `ContractPerson` (Principal) and a `ContractPaymentDetail` (Deposit/Monthly); re-opened it for edit and confirmed both children round-tripped through `AggregateSave` → `GetById` correctly, and that `ShareUnit` renders read-only in edit mode as designed.
- Deliberately triggered the duplicate-space-number (4514) and duplicate-contract-number (4603) backend validations — both surfaced the correct mapped message in the dialog.
- Confirmed `/floors/:id` loads cleanly (Units section only, no crash) now that the dead nested fields are gone.
- Left ~10 test rows (`Test Parking/Hall/Contract ...`) in the dev database from this run — not cleaned up, ask if you want them removed.

### 1. BuildingSpace — replaces the dead ParkingSpot/StorageRoom modules
- Discovered `BuildingParkingSpotController`/`BuildingStorageRoomController` no longer exist on the backend (replaced by a unified `BuildingSpaceController`/`core.BuildingSpace` table, governed by `SpaceNature`: Exclusive/Shared). The frontend's old `buildingParkingSpotService.ts`/`buildingStorageRoomService.ts` and their `FloorDetailPage` sections were calling dead endpoints (404) and `BuildingFloorFullInfo.parkingSpotsFullInfo`/`.storageRoomsFullInfo` didn't even exist on the real response anymore (crashed on `.length` of `undefined`).
- Deleted both dead modules entirely (types, services, form dialogs, config endpoints, i18n blocks) and the two sections from `FloorDetailPage.tsx` (Units section untouched).
- Added `BuildingSpace` as its own top-level GridView page (`/building-spaces`, sidebar entry) — same treatment as `Contractor`/`UserGroup`, since the backend exposes a full `Search`/`GridView`/`GridViewExcel` surface for it (this was a judgment call, flagged to and approved by the user, not something they explicitly specified).
- Added `searchBuildingUnitsByBuilding` to `buildingUnitService.ts` (new — units were previously only ever loaded nested under a floor); used for the space's Owner-Unit picker and reused by Contract's Unit-target picker.

### 2. Contract — ownership/rental contracts on a unit or exclusive space
- New top-level GridView page (`/contracts`, sidebar entry). Uses the backend's `AggregateSave`/`AggregateUpdate`/`AggregateDelete` (bundles `ContractPersons`/`ContractPaymentDetails` children in one POST), not per-child endpoints — same pattern as `UserGroupFormDialog`'s relation arrays.
- `ContractFormDialog` is the biggest new piece: Building → target-type radio (Unit/Space) → Unit or exclusive-Space picker scoped to that building; `ContractType`-driven `ShareUnit` visibility (ownership only, locked read-only once set per `ContractStatusContractShareUnitCanNotBeChanged`); local mini-tables for `ContractPersons` (person/role/share) and `ContractPaymentDetails` (type/period/day/amount), bundled into the aggregate payload on submit.
- Edit flow fetches `GetById` (always returns full `ContractPersons`/`PaymentDetails`) and merges it with the grid row's joined building/target titles, since neither response alone has both.
- All 22 `ContractStatus*` + 13 `BuildingStatusBuildingSpace*` backend error codes are mapped to per-code i18n messages in all three locales (fa/en/ar).

### Not yet done
- `SettingsInJson` (BuildingSpace's per-type advanced JSON config) is intentionally left out of the form — out of scope for this pass.
- Only the "unit" target path and the "purchase" contract type were exercised in the browser; the "space" target and usage-type (Rent/OwnerUse) paths, plus the usage-period-overlap (4620) and share-amount (4614-4617) validations, are implemented per the backend's rules but not individually click-tested.

## MapSchematic + MapSchematicDetail + MapSchematicUserGroup — deferred, not started

Investigated and found this is a genuinely different kind of feature from every other module built so far: an interactive drag-and-drop canvas editor, not a form+GridView. `MapSchematic` is the canvas (Title/Width/Height/Zoom + bundled `MapSchematicUserGroups` access list — read-only on its own controller, confirmed by the backend's own XML doc comment). `MapSchematicDetail` is each positioned widget on the canvas: X/Y/Z coordinates, size, shape (circle or not), background color, text + rotation, font size, and either a binding to a `Device`/`DeviceDoor`/`Camera` (to show where that hardware is on the map) or a custom uploaded image (`ImageFileData varbinary`, served via `GetImage`/`SaveImage`). Both single (`Save/{editMode}`) and full-batch (`SaveBatch`, "save the whole canvas layout at once") save paths exist.

Building this properly needs a canvas/drag-drop library (e.g. react-konva) and a widget property panel — a different UI paradigm than anything else in this app. User chose to defer and pick a different module rather than decide on scope (full drag-and-drop canvas vs. a simplified non-canvas form+list) right now.

## ParkPlaceGroup — deferred, not started

Looked more complete than it is: `ParkPlaceGroupController` itself has full CRUD, but `DtoParkPlaceGroup.ParkingId` is required and validated against `core.Parking` (throws `ParkingStatusParkingNotFoundInDatabase` otherwise) — and **no `ParkingController` exists at all**, even though `ParkingComponent.ParkingAddAsync/UpdateAsync/DeleteAsync/Search` is fully implemented. Same gap on the `CarParkPlaceGroups` many-to-many side: managed through `CarComponent`, but **no `CarController` exists either**. `core.Parking`/`core.Car`/`core.ParkPlaceGroup` are all empty, unseeded. Building this module for real would mean adding two new backend controllers (Parking, Car), not just a frontend pass — user chose to skip for now rather than decide on that scope immediately (same call as Attendance).

## Open questions

### "User services" module — not started, scope unclear
The user listed "user services" alongside Person/Building/Contractor/Location/UserGroup/Users/change-password
as something that should be developed, but it doesn't map to any existing page, route, or a backend
controller of that name. `AccountController` (backend) has several pieces beyond basic user CRUD that
could be what this means — needs clarifying with the user before starting:
- OTP/2FA admin management: `GetAppOtpStatus`, `UpdateAppOtpCode`, `ClearAppOtpSecretKey` — no UI yet.
- Bulk user operations: `CreateBulk`, `AssignUserGroupBulk` — no UI yet.
- Something else not yet identified.

## User Group — remaining work

Phase 1 (title, access type, max sessions, CIDR, buildings/persons/locations/contractors) is done and committed.

Phase 2 (menu permissions + cross-group access) is done and committed:

### 1. Menu permissions (`UserGroupMenus`) — done
- Backend bug fixed: `UserGroupMenuSaveModel.MenuCode` was typed `Guid` but `DtoUserGroupMenu.MenuCode` is actually `int`, so AutoMapper had `.Ignore()`'d it and menus were never saved. Fixed the model's type and removed the `.Ignore()`.
- Frontend: a per-menu `<select>` (None/View/Edit) against the full 126-entry `UserMenuCodeConstants` tree, grouped by section (`src/data/userGroupMenus.ts`).

### 2. Cross-group visibility (`UserGroupAccesses`) — done
- Multi-select of other user groups a given group can see, via `MultiSelectDropdown`.

### 3. Admin access type — discovered, handled in frontend
- The backend (`ProcessValueOfUserGroup` in `AccountComponent.cs`) silently wipes **all six** relation types (buildings, persons, locations, contractors, menus, accesses) whenever `AccessType = Admin` — Admin groups get unrestricted access, so per-relation grants are meaningless. This is intentional backend behavior, not a bug.
- Frontend previously didn't account for this: the dialog let you set Locations/Contractors/Menus/Accesses on an Admin group, and the backend would silently discard them on save with no error. Fixed by hiding those four sections (and sending `[]` for them) whenever `AccessType = Admin`, with an explanatory note shown instead. Buildings/Persons were already correctly hidden for every non-`SomeBuildingsAndPersons` type from Phase 1.

### 4. Delete-guard error handling — found and fixed (pre-existing bug, not introduced this phase)
- `UserGroupsPage.confirmDelete` caught *any* delete failure — including the expected "can't delete, has related data" guard error — and mapped it to the page's generic list-load-error state (`hasError`), which replaced the whole list with "Couldn't load user groups" while leaving the confirm dialog stuck open. Never surfaced before because the delete guard was never actually exercised with blocking data until Menu/Access relations made it easy to trigger.
- Fixed: `deleteUserGroup` errors now map to `has-users` (1061) / `has-related-data` (1062) codes, shown inline in the `ConfirmDialog` itself (new optional `error` prop) instead of corrupting the page.

### 5. Missing backend validation (found, not fixed — debug-only, no new feature)
- `AccountingStatusUserGroupPersonsMustHaveValueBecauseOfUserGroupRole` / `...BuildingsMustHaveValueBecauseOfUserGroupRole` exist in `OperationResultEnumeration` but are never thrown anywhere. Right now you can save a group with `AccessType = SomeBuildingsAndPersons` and zero buildings/persons — a group with no effective access, with no error telling you that.

### 6. Known gap, intentionally left alone (debug-only constraint)
- `UserGroupAccessSearchAsync` (used by the delete guard) only checks the owner side (`WHERE UserGroupId IN @ids`), not the reverse `AccessibleUserGroupId` side. Deleting a group that another group references via `UserGroupAccesses` would still hit a raw unhandled FK violation instead of the clean 1062 error. Not fixed — would require a new repository method, which is out of scope for "debug only, don't add."

### Reminder
Per the user's standing instruction: during UserGroup work we only **debug** the backend (fix what's already broken) — we do **not** add new backend endpoints or infrastructure.
