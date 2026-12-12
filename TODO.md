# Guardian frontend — status and remaining work

Branch `reserve-backend-sync` (not merged to `master`). Backend: `C:\Users\Karafs\source\repos\Guardian-back`, branch `Reserve`.
Per-module history (what was built, how it was verified, bugs found along the way) lives in `git log` — this file only keeps the
current state, the known gaps and the working notes that are not obvious from the code.

## 1. What is built

| Area | Built |
|---|---|
| **Personnel** | Person (incl. mandatory gender; one page in tabs for adding (`/persons/new`, every tab filled before the first save) and editing: personal info + photo, device profile — general settings per producer with the producer's visible-light images (delete only), device-specific rows —, direct locations + other access, cars, tags, contracts, elevator floors; persons grid with device columns and a sync-to-devices button), FieldOfStudy, Position |
| **Property** | Building / Floor / Unit (with locations and elevator floors; tree with add/edit/delete of floors and units, delete errors shown in the dialog), BuildingSpace (form in tabs like the unit: details / locations / elevator floors; view dialog; membership/reservation flags, board access level), Contract (aggregate), Contractor |
| **Hardware & access** | Device + door, Camera, CabinetRoom/Cabinet, Elevator (floors → persons/units/spaces), Location, Calendar + CalendarTemplate, **Guardian controller board**: AccessLevel, AccessGroup, IoPort, Relay, Wiegand, board door form (Open/Close calendars, Master Access Primer), Easy Access (person, car), SendHardwareConfig, FullSync, permanent open/lock/normal door commands |
| **Parking & reports** | Parking, ParkPlaceGroup, Car (form in tabs and titled sections; the plate typed in parts per plate type with validation; park place groups chosen in a multi-select grid; the owner chosen on the person grid; type «شخصی» only — the person form's car dialog has no type field), Attendance / invalid / parking / cars-in-parking grids, LocationAccessReport |
| **Space reservation & membership** | Reservation/membership settings (+plans) dialog on spaces, reservation manager, membership manager, resident panel (my reservations / my memberships), calendar-conflict check before saving/deleting a space calendar |
| **fin** | Setup wizard, ChargePlan/Component/Coefficient/Discount, ChargeIssue, ServiceBilling(+types), LateFeeRun, CashAccount, CashTransfer, FundTransfer, Receipt, BuildingDeposit(+movements), UnidentifiedDeposit, Forgiveness, Cheque + ChequeFate, PartyPayment, ExpenseInvoice, Payroll, JournalEntry viewer, resident users + menu bundles, all FinReport screens (Debtors, Statement, MyStatement, Expenses by group, Budget, Space profit, Funds & cash, Cheques, Party ledger, TrialBalance, Ledger, Annual) |
| **Users** | UserGroup (access type, relations, per-menu permissions), User, forced password change on first login, change password |
| **Cross-cutting** | Central device-sync result dialog (response interceptor), grouped collapsible sidebar with search, **menu filtering by the user's group grants** (sidebar + route guard, `data/menuAccess.ts`), fa/en/ar i18n everywhere, dates in the language's calendar (Solar Hijri / Umm al-Qura / Gregorian) with calendar pickers, error-code mapping per service |

Removed on purpose (gone from the backend's `Reserve` branch): `PersonGroup`, `TempPermission` (replaced by Easy Access).

## 2. Known gaps

### Not live-verified (code written, but the dev environment can't exercise it)
- **Real hardware**: the success paths of SendHardwareConfig, FullSync, permanent door commands, Easy Access sync and the persons grid's sync button (`Communication/SyncPerson`) (the dev board at 192.168.1.210 is unreachable); a real failing board in the device-results dialog (auto-sync is off in the dev DB — `IsAutoSyncActive` is a cached system setting — so SyncPerson answers `[]`; its results table was checked with a stubbed answer).
- **Reservations/memberships**: billing type + deposit (the dev DB has no accounting entity), traffic-count plans and the member cap, `maxDaysAhead` / monthly cap, companion/gender rules, the CalendarTemplate variant of the conflict check.
- **Forced password change, final step**: the form, the `1051`/`1009` mapping and the captcha are verified; completing the change needs a human to solve the captcha image (see §4, backend change).
- **UTC backend**: `VITE_API_ACCEPTS_UTC=true` (send instants with `Z`) is written but untested — the current backend still returns
  and expects server wall time (`VITE_SERVER_TIME_ZONE`). When the backend switches, set the flag and rerun `dates.mjs` / `date-forms.mjs`.
- Unit/space "elevator floors not found / no access" (`33500`) was triggered by altering the request; no real inaccessible floor exists in the dev DB.
- **Person device profile**: the device-sync results of enroll saves on a real device (the dev devices are unreachable; `DeletePersonDeviceEnroll` returns no results), visible-light images taken by a real device (the check inserts test templates in SQL: per producer, producer "All", delete), the Suprema / Timy enroll value lists against real device types (ZK and Virdi were saved and checked in the DB).
- **Plate camera matching** with the new plate string (`12 ب 345 67`): needs the plate camera software to send the same format (see §5).
- `MyStatement` with real data (needs a resident login with a known password; `Account/ChangePassword/{n}` is the admin "set anyone's password" action and is not wired into the user form).

### Deliberate scope cuts (fields/flows not exposed)
- `DeviceDoorBase` / board door: `ReaderCameraId` (a Camera module exists now), per-vendor `DeviceSettingInJson` / `DeviceSpecificDoorSettingInJson`; `BuildingSpace.SettingsInJson`.
- Visitor cars (type 2): not offered — `AddPersonCar`/`UpdatePersonCar` accept personal cars only (`CarStatusCarTypeNotValid`), and there is no visitor (`VisitorForm`) API to choose a visitor from; visitor cars are saved only by `VisitorFormComponent.SaveVisitorCarAsync`, which no controller calls. Needs backend endpoints first (decided: hide until then).
- The resident's own reservation form (`MyReservationFormDialog`) still lists companions in a drop-down: only the people of the resident's contract, who cannot see the person grid.
- Car `VerificationStyle` is hardcoded to Plate; Easy Access has no list nested under Person/Car (standalone pages only).
- Person-centric assignment of cabinets (`SavePersonCabinets`) — only the cabinet-centric direction exists (person-centric elevator floors are on the person edit page).
- fin: `ExcludedReceivableIds` / `ComponentOverrides` / `LateFeeExcludedReceivableIds`, `ActualCostSpaceId`, partial-clear of a cheque is untested, a few error paths (`37306`, `37004`, `37841/2`, `37904`) were never triggered.
- Admin "user services" — undefined scope (OTP admin: `GetAppOtpStatus`/`UpdateAppOtpCode`/`ClearAppOtpSecretKey`; bulk: `CreateBulk`/`AssignUserGroupBulk`). Ask before building.
- **MapSchematic** (+ detail, user-group access) — deferred: an interactive drag-and-drop canvas editor (needs a canvas library such as react-konva), a different UI paradigm from the rest of the app.
- Notifications UI (event codes 1101–1116 exist server-side, no "my notifications" screen here).

### Menu permissions — what the filter does and doesn't do
- Done: `MenuAccessProvider` loads `Account/GetCurrentUser` once per session (the JWT is encrypted, claims can't be read client-side); a user is unrestricted if `isSystemAdmin` or the group's access type is Admin (same rule as the backend's `AuthController`), otherwise a page is visible/openable when the group holds ANY of its menu codes (view or edit). The sidebar hides pages and empty groups; opening a hidden path shows a "no access" card. `data/menuAccess.ts` maps every page to its menu codes (derived from the controllers' `[AuthorizeRoles]`) — **add a rule there whenever a new page/route is added**, otherwise the page is open to everyone (the backend still enforces).
- **View-only users**: `components/ui/index.ts` re-exports `GuardedButton` as `Button`; it does not render a button whose icon marks it as a write action (Plus, Pencil, Trash, Ban, X, Check, Upload, and `MdOutlinePunchClock` for "send to the attendance devices") when the user has no edit (level 2) grant on the current page's menu codes (`canEdit` in `MenuAccessProvider`). **Convention: every add/edit/delete/cancel/approve button must carry one of those icons** (otherwise it stays visible to view-only users) — text-only or other-icon write buttons are not hidden. The backend still rejects such calls. Verified live: with 9002/9000/4 view-only and 9005 edit, add and row buttons disappear on the view-only pages and stay on the edit page and for the admin.
- Not done: grants are read once per session (a group changed mid-session needs a re-login); if `GetCurrentUser` fails the UI fails open; the `Settings` sidebar item has no page and is always shown; a page's edit right is "edit on any of its menu codes" (e.g. `/reservations` = 9000 or 9001), which can be looser than the backend for mixed-permission actions.

### Not re-audited
- The older chapters of `تغییرات شاخهٔ Reserve(2).html` (15 Aban and earlier) were not re-compared with the code after the file was superseded; the "۸ آذر" table and the Guardian-controller / reservation / membership chapters were audited and are complete.

## 3. Backend problems found (not fixed on the frontend side)
- `PositionComponent.UpdateAsync` has no duplicate-number check (raw SQL unique violation instead of a clean `3000`).
- `UserGroupAccessSearchAsync` (delete guard) only checks the owner side — deleting a group another group references via `UserGroupAccesses` hits a raw FK violation instead of `1062`. (Standing rule while working on UserGroup: debug-only, no new backend endpoints.)
- `AccountingStatusUserGroup…MustHaveValueBecauseOfUserGroupRole` codes exist but only the type-4 buildings/persons rule (`1063`) is thrown; the frontend pre-checks it.
- `PersonGroupLocation` DTOs/mapping exist with no exposed endpoint (moot now that PersonGroup is gone).
- `GeneralInfo/GetApplicationInfo` now sends `activeProducers` (the current dev licence: 31, without Guardian 32), which the person device tab prefers over `Device/GetActiveProducer` (device-management grant only). `person-tabs.mjs` still expects a Guardian card and stubs only `GetActiveProducer`, so its 4 device-card checks fail against this licence until the check is updated.
- Visible-light images: a template has no SDK version, so a Suprema image shows on every Suprema card; deleting one (`DeleteVisibleImage`) does not resync the person, like `DeletePersonDeviceEnroll` — the device keeps the image until the next resync. Images are never added or edited from the UI (by request).
- `Person/Update` stores the photo after the person is saved and deletes the old attachment first, so an image error (`12`/`17`/`18`) leaves the person saved without any photo.
- `Tag/SaveTagValue` does not check a value against the tag's type (text / number / combo / checkbox); the UI validates.
- `Upload/Image` returns `api/general/Upload/GetTempImage/…` (wrong prefix); harmless, the UI only sends the path back.

## 4. Uncommitted backend changes (in `Guardian-back`)
- `Guardian.Api/Controllers/core/CaptchaController.cs`: `[AllowAnonymous]` on `CaptchaImage`. Needed because `Account/ChangePasswordOnForceChangeByUser` is anonymous but requires the captcha this action stores per client cookie; without it a not-yet-signed-in user gets `401` and can never change the password. Rebuilt and verified (anonymous request → `200 image/png`).
- `Guardian.Api/Controllers/Core/PersonDeviceEnrollDataController.cs`: new `DeleteVisibleImage/{id}` (roles AdminSystem / AdminGeneral / PersonManagementWrite, operation code `PersonDeleteTemplate`), and `PersonComponent.PersonTemplateDeleteByIdAsync` got an optional `templateTypes` filter so it deletes only VisibleLight templates. Added at the user's request; verified live (200 for menu-6 edit, 403 for view-only and no-menu users, a fingerprint id is left alone).
- `Guardian.Api/appsettings.Development.json`: `https://127.0.0.1:5182` in `CorsSettings.AllowedOrigins` (dev testing only — don't commit).

## 5. Working notes (non-obvious things that cost time)

**Git**: commit only when the user explicitly asks, one commit per piece of work; never add the untracked `تغییرات شاخهٔ Reserve(2).html` reference file.

**Dev environment**
- Frontend: `npm run dev -- --host 127.0.0.1 --port 5182` (IPv4 explicitly; the sandboxed shell's `::1` loopback is broken). Backend, from `Guardian.Api`: `ASPNETCORE_ENVIRONMENT=Development dotnet run --no-build --no-launch-profile --urls https://localhost:44318` (after `dotnet build`; stop the old process with `taskkill /PID <pid> /F`, with `MSYS_NO_PATHCONV=1` in git-bash).
- DB: SQL Server `.`, database `Guardian`, `sa`/`master` (`sqlcmd -S . -U sa -P master -d Guardian -C -Q "..."`). The backend log DB is `GuardianLog`.
- After every DB restore the `Admin` password changes. Reset: `UPDATE core.Users SET Password = '<sha512 hex>' WHERE UserName = 'Admin'`; the backend hashes plain `SHA512(UTF8)` → lowercase hex, no salt (`node -e "console.log(require('crypto').createHash('sha512').update('123456789','utf8').digest('hex'))"`). Dev password: `Admin` / `123456789`.
- A user created through the UI has `PasswordChangeDate = NULL` → login returns `1051` (forced change). For tests set `PasswordChangeDate = GETDATE()` in SQL.
- Browser tests: Playwright with `channel: 'msedge'`, `ignoreHTTPSErrors`, login with `waitUntil: 'commit'` (the `load` event can hang on the Vite dev server). Never write bash heredocs containing apostrophes in the same command as other heredocs — put scripts in files.
- Test data in the dev DB (not cleaned up): building "PW Tower" / "Floor 1" / unit 101 / "PW Hall" (shared space, reservable + membership, requires approval, calendar "PW Hall Calendar"), rent contract "PW Rent", board "PW AccessLevel Test Board" + door "PW Main Entrance" + IoPort, AccessLevel/AccessGroup/Calendar "PW …", cars/easy-access rows, user group "PW Residents" + user `resident1` (`Resident@12345`), reservations/memberships from the tests, "Fin Menu Test Group".

**Backend conventions worth remembering**
- Serialization: `GetById` / `GetAll` / plain `Ok(dto)` are camelCase; `GridViewData` rows are PascalCase (and use `""` for empty strings). Every TS type follows that split.
- Errors arrive as `{ errorCodes: number[] }` regardless of HTTP status (login failures are 500) — map by number, never by text; `additionalInfo` carries extra data (e.g. offending door numbers).
- Child lists on update: a new row must carry the **empty GUID** id; the backend silently ignores unknown non-empty ids (the calendar/template forms used random UUIDs and lost rows — fixed; use a separate `rowKey` for React).
- Guardian board is a normal `Device` (producer 32, type 400); its doors may only be saved through `GuardianControllerDeviceDoor` (`36248`). Calendar codes and Master Access Primer groups are mutually exclusive on a door (`36043`).
- `Reservation/Add`, `Membership/Add`, `Approve`, `Cancel`, Person/Device/Contract saves … return `DtoPersonAndDeviceOperationResult[]` → handled centrally by `DeviceResultsDialog`.
- Pending reservations/memberships can only be created through the resident `My*` endpoints (the user must be linked to the contract's principal person).
- This UI's `Button` fades when `disabled` (it does not set the native attribute) — tests must check the class, not `isDisabled()`.
- **Plate string** (agreed with the backend team, 1405/09/20): `PlateString` = the plate's parts in printed order (left to right), Latin digits, one space between parts — national `12 ب 345 67` (الف saved as «الف», ژ = disabled/veteran), temporary passage `12 گ 345 67`, diplomatic `12 D 345 67`, motorcycle `123 45678`, free zone `کیش 12345` (Persian zone name), historic `12345`, protocol `1234`, free text as typed. The backend compares it as-is with the plate camera's string, so the camera software (ours) builds the same. `utils/carPlate.ts` holds the layouts; `plateDisplayText` adds an LRM after Persian words so an LTR box shows the printed order.
- `PasswordChangeDate`, `ExpireDate` live on `core.Users`; `1009` = account expired, `1051` = password must be changed.
