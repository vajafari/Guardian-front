# Guardian — frontend (Guardian-front)

Admin UI for **Guardian**, a residential-complex management / physical access-control platform (Iranian market): personnel and
residents, buildings → floors → units → spaces, contracts, access-control hardware (devices, doors, elevators, cabinets, cameras,
Guardian controller boards), parking, attendance, space reservation & membership, and a full double-entry accounting module (`fin`).

## Related projects (how the user refers to them)

| User says | Path | What it is |
|---|---|---|
| this project / UI / فرانت | `C:\Projects\Nesa\Guardian-front` | React 19 + TS + Vite SPA (this repo) |
| **Backend**, **گاردین** | `C:\Projects\Nesa\Guardian` | .NET 11 / C# / Dapper / SQL Server Web API (`Guardian.Api`, `Guardian.Business`, `Guardian.DataAccess`, `Guardian.Shared`, `Utilities`). Has its own detailed `CLAUDE.md` (architecture, device-sync rules, scheduler, notifications, C# conventions, TDD) and `BACKEND_HANDOFF.md` (open questions for the backend team, in Persian). Read those before touching backend code. |
| **سیستم ارتباطات**, **GuardianCommunication** | `C:\Projects\Nesa\GuardianCommunication` | Windows service (.NET Framework 4.7.2, WCF) that talks to the hardware (Suprema, Virdi, ZK, Timy, Guardian controller), runs the Cron hook jobs (`com.HookDefinition`) and calls Guardian for server matching. Backend reaches it via `CommunicationServiceSettings.ServiceAddress` (`http://localhost:25512/`). |

The frontend never talks to GuardianCommunication directly; device work goes through Backend endpoints, which return per-device results.

Backend routes: `/api/core/...`, `/api/fin/...`, `/api/rsv/...` (`[controller]/[action]`), plus `/api/Captcha/...`.
Backend code for each DB schema lives in folders named after the schema (`core`, `fin`, `rsv`, `com`, `log`).

Note: `TODO.md` names the backend as `C:\Users\Karafs\source\repos\Guardian-back` — that is the path on the UI developer's own
machine and is correct there; do not edit it. On this machine the backend is `C:\Projects\Nesa\Guardian`.
`README.md` describes the early state (Person module only) — the app is much larger now; trust the code.

## Commands

```bash
npm install
npm run dev        # https://localhost:5173 (self-signed cert via @vitejs/plugin-basic-ssl)
npm run build      # tsc -b && vite build  — the type check; run it to verify changes
npm run lint       # oxlint (.oxlintrc.json: react, typescript, oxc plugins)
```

- No test runner in this repo, and none is wanted for now — do not add tests or a test setup unless the user asks.
  But every change must be verified live by Claude itself — see "Verify every change yourself" below (the change and its
  dependencies after every change; big, general test runs only when the user asks).
- `.env` (git-ignored, copy from `.env.example`): `VITE_API_BASE_URL=https://localhost:44318`. Restart Vite after changing it.
  Date handling reads two more (see "Dates and times" below): `VITE_SERVER_TIME_ZONE` (default `Asia/Tehran`) and
  `VITE_API_ACCEPTS_UTC` (default `false`).
- Dev server must be **https**: the captcha cookie `cidcn` (`SameSite=None; Secure`) needs same scheme as the backend. Backend CORS
  (`Guardian.Api/appsettings.Development.json` → `CorsSettings.AllowedOrigins`) allows `https://localhost:5173` and `:5174`;
  a different host/port must be added there. Requests are credentialed where the captcha is involved.
- `vite.config.ts` sets `setDefaultResultOrder('ipv4first')` (IPv6 loopback unreliable here). If needed run
  `npm run dev -- --host 127.0.0.1 --port <port>` and add that origin to backend CORS (dev only, don't commit).
- Backend: from `Guardian.Api`, `dotnet build` then
  `ASPNETCORE_ENVIRONMENT=Development dotnet run --no-build --no-launch-profile --urls https://localhost:44318`.
- DB: SQL Server `.`, db `Guardian` (log db `GuardianLog`). See `TODO.md` §5 for credentials, admin-password reset after a
  restore (plain SHA512 hex, no salt), forced-password-change (`PasswordChangeDate = NULL` → `1051`) and existing test data.

## Stack

React 19, TypeScript ~6 (strict-ish: `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax` → use `import type`,
`erasableSyntaxOnly` → no enums/namespaces/parameter properties), Vite 8, react-router-dom 7, axios, i18next/react-i18next,
Tailwind CSS v4 (`tailwind.config.cjs`, `darkMode: 'class'`), react-icons (`hi`/`hi2`), react-modal, framer-motion,
@floating-ui/react, classnames + tailwind-merge, lodash. No state library — React state + Context only. No form library.

## Layout of `src/`

```
api/          one *Service.ts per backend controller/area + shared plumbing
  config.ts           ALL endpoint paths: XXX_ENDPOINTS objects (strings or (id) => string builders)
  httpClient.ts       authenticated axios instance (Bearer token, 401 → single refresh + retry queue,
                      response interceptor publishes device-sync results)
  authService.ts / accountService.ts / tokenStorage.ts   login, refresh, logout, change password, captcha, current user
  errorCodes.ts       extractErrorCodes(data) → number[]
  gridViewProtocol.ts encoder for the backend MDS GridView query (C/S/P/I params, α β ¤ delimiters, operator codes)
  deviceResultsBus.ts pub/sub for DtoPersonAndDeviceOperationResult[] responses
  uploadService.ts    uploadImage(file) → temp path (Upload/Image) that a later save sends as `imagePath`
components/   page-level dialogs and shared widgets (flat folder; <Entity>FormDialog.tsx, <Entity>CancelDialog.tsx, ...)
  ui/                 UI kit ported from the purchased "Ecme" template (Button, Card, Dialog, Form, Input, Menu, Dropdown, ...)
  GridView*.tsx       the shared server-side data grid (see below)
  DashboardLayout.tsx Header (with side-menu toggle) + SideMenu + <RequireMenuAccess><Outlet/></RequireMenuAccess>
                      + DeviceResultsDialog; full-height layout, only <main> scrolls
  SideMenu.tsx        grouped, collapsible, resizable, hideable sidebar (MENU_GROUPS), filtered by menu access
  Shared widgets: ConfirmDialog, SearchableSelect (single select with search, floating-ui), MultiSelectDropdown,
                  LocationTreeSelect (multi-select over the location hierarchy), BuildingTree (building → floor → unit tree with add/edit/delete and expand/collapse all),
                  DateInput / DateTimeInput (calendar field in the language's calendar), GridViewDateRangeFilter,
                  ElevatorFloorChecklist (elevator floors grouped by elevator, checkboxes),
                  FormSection (titled two-column fieldset of a form), FormTabList / FormTabPanel (form dialog tabs, with
                  hooks/useFormTabs: opens the tab of the first invalid field), MappedAccessFields (read-only locations +
                  elevator floors of a unit or space in a details <dl>),
                  PartyPickerField, PersonPickerField / PersonPickerDialog (choosing people on the full person grid, single or multiple:
                  **every place that chooses people uses it, never a drop-down**; it opens with the current choice ticked, in add and edit
                  mode alike), LocationPeopleDialog (staged people of a location),
                  ParkPlaceGroupPickerDialog (multi-select grid of park place groups, the car form's «گروه‌های جای پارک»),
                  CarPlateInput (a plate typed in parts by plate type, with utils/carPlate: layouts, compose/parse,
                  validation, plateDisplayText for showing a plate in printed order),
                  GuardedButton, RequireMenuAccess, DeviceResultsDialog, DeviceResultsTable (per-device sync outcomes table,
                  shared by DeviceResultsDialog and PersonSyncDialog)
  Person*Tab.tsx      the tabs of EditPersonPage: PersonPhotoField, PersonDeviceTab (+ PersonDeviceEnrollDialog: general
                      settings per producer/SDK, each card with that producer's visible-light images (delete only), and per-device rows), PersonLocationsTab, PersonCarsTab,
                      PersonTagsTab, PersonContractsTab, PersonElevatorFloorsTab
context/      AuthContext, ThemeContext, MenuAccessProvider (+ menuAccessContext, useMenuAccess),
              GridProfileProvider (+ gridProfileContext) — the user's saved grid layouts, mounted in ProtectedRoute,
              ApplicationInfoProvider (+ applicationInfoContext, useApplicationInfo) — licence info from the anonymous
              GeneralInfo/GetApplicationInfo (modules, Suprema SDKs, counts), shown on `/about` (footer link)
data/         menuAccess.ts (route → menu codes), userGroupMenus.ts (catalog of the menu codes this app uses, following backend
              UserMenuCodeConstants; isActiveMenuGrant), operationResultMessages.ts (device/communication result code → Persian
              text), timeZones.ts
hooks/        useSyncDocumentDirection (keeps <html dir/lang> in sync), useDateFormat (formatDate/DateTime/Time for display),
              useFormTabs, useProducerLabel (device producer + Suprema SDK → label)
i18n/         index.ts + locales/{en,fa,ar}.json (one top-level key per module; ~3500 lines each)
pages/        <Entity>sPage.tsx (list), <Entity>DetailPage.tsx (/:id), reports, My* resident pages
routes/       ProtectedRoute
styles/       theme.css (CSS-variable color tokens), components.css (@apply classes for kit + grid), fonts.css (IRANSans for fa)
types/        one file per entity: payload/DTO interfaces, status unions, and a typed <Entity>Error class
utils/        gridViewFilters, gridProfile (read/write column layout in the profile JSON), localGridView (client-side
              filter/sort/Excel for local rows), personGrid / personDeviceGrid (shared person grid rows + columns),
              locationHierarchy (buildLocationTree, getLocationSubtreeIds), reportExport (openPrintView, downloadBlob),
              calendarTime, reservationConflicts, board capacity, dateTime (calendars, time zones, API date values),
              searchText (Persian/Arabic-tolerant matching for client-side search boxes), elevatorFloorGroups
```

Routes are all declared in `App.tsx` under `<ProtectedRoute><DashboardLayout>`. Core pages are at `/<entities>`, fin pages at
`/fin/...`, fin reports at `/fin/reports/...`, resident self-service at `/my-reservations`, `/my-memberships`, `/fin/reports/my-statement`.

## Module map (what exists)

- **Personnel**: Person (list with device columns and a sync-to-devices button, activate/inactivate dialogs, gender mandatory;
  `/persons/:id` redirects to the edit page, read-only for view-only users; adding a person uses the same page at `/persons/new`
  (no add dialog), with every tab usable before the first save. Its tabs: personal info + photo, device profile,
  locations (direct + other access), cars, tags, contracts, elevator floors — the last three only with their own menu), FieldOfStudy, Position.
- **Property**: Building → Floor → Unit (buildings page shows a `BuildingTree`), BuildingSpace (+ reservation/membership settings
  dialog), Contract, Contractor (+ contracts), Location (hierarchical list, full edit page `/locations/:id/edit` with staged
  people assignment).
- **Hardware & access**: Device (+ doors), Camera, CabinetRoom/Cabinet, Elevator (floors → persons/units/spaces), Calendar,
  CalendarTemplate, Guardian controller board: AccessLevel, AccessGroup, IoPort, Relay, Wiegand, board door form,
  Easy Access (person, car), hardware-config/full-sync, permanent door commands.
- **Parking & reports**: Parking, ParkPlaceGroup, Car, Attendance / invalid / parking / cars-in-parking, LocationAccessReport.
- **Reservation & membership (`rsv`)**: manager pages + resident "My" pages, calendar-conflict check.
- **fin**: setup wizard, charge plans/components/coefficients/discounts, charge issue, service billing (+types), late-fee run,
  cash accounts, cash/fund transfer, receipt, building deposit (+movements), unidentified deposit, forgiveness, cheque + cheque fate,
  party payment, expense invoice, payroll, journal entry viewer, all FinReport screens.
- **Users**: UserGroup (access type, relations, per-menu permissions), User, change password, forced password change on login.
- Not built (deliberate): MapSchematic, notifications UI, admin OTP/bulk user services, PersonGroup/TempPermission (removed in backend).
  Full list of gaps and scope cuts: `TODO.md` §2. fin design notes: `FIN_MODULE_PLAN.md`. UAT scenarios: `UAT_TEST_SCENARIOS.md`.

## Patterns to follow (reuse these — don't invent new ones)

**Service file** (`api/<entity>Service.ts`, see `fieldOfStudyAdminService.ts`, `receiptService.ts`):
- Endpoints come from `config.ts` (add a new `XXX_ENDPOINTS` block there, never inline URLs).
- Use `httpClient` (never raw axios) for authenticated calls.
- Backend error codes are named constants at the top (`const FIN_STATUS_RECEIPT_NOT_FOUND = 37900;`), mapped in a
  `map<Entity>Error(err)` function via `extractErrorCodes()` to a typed `<Entity>Error(code)` defined in `types/<entity>.ts`
  (`'network-error'` when no response, `'unknown'` fallback). Map by **number**, never by message text.
- GridView rows get a `<Entity>GridRow` interface (PascalCase) and, if needed, a `map<Entity>GridRow()` to the camelCase model.

**List page** (`FieldOfStudiesPage.tsx`, `PersonsPage.tsx`): `<Card>` + title + add `Button` with `HiOutlinePlus`, a
`<GridView>` with `ref` for `reload()`, row actions as `variant="plain" size="xs"` icon buttons, `<XxxFormDialog>` for add/edit,
`<ConfirmDialog>` for delete.

**Full edit page instead of a dialog** when the form is large or has its own sub-editors (`EditPersonPage`, `EditLocationPage`):
route `/<entities>/:id/edit`, the form itself in a component (`LocationForm`), back navigation keeps the list's router `state`.
A page reachable by view-only users renders read-only: `readOnly = !canEdit(menuCodesForPath('/<entities>'))` from `useMenuAccess`.

**A tabbed page form whose tabs hold grids or dialogs** (`EditPersonPage`): only the panels with plain fields sit inside
`<form id="…">`; panels with a GridView or a dialog stay outside it (a portal's submit bubbles to the ancestor form in React),
and the sticky save button points at the form with `form="…"`. Fields saved with the parent (photo, locations, tags, floors) mark
their tab with " •" while unsaved; tabs of other modules (cars, contracts) save on their own and check their own `canEdit`.

**Staged child assignments** (`LocationPeopleDialog` → `LocationPeopleChanges { added, removed }`): the picker dialog only collects
changes; they are sent together with the parent's save (`updateLocation(payload, peopleChanges)`), not on their own.
The new-person page does the same for the tabs that otherwise save at once: `PersonDeviceTab` / `PersonCarsTab` /
`PersonContractsTab` with `personId={null}` keep their rows in `pending…` props (their dialogs take a `save` callback instead of
calling the API; a contract names the new person as `NEW_PERSON_ID`), and «ذخیره» sends them after `Person/Add`. A part that fails
is reported per part and the page goes on as the new person's edit page (router state `saveErrors`), so a second save does not
add the person twice.

**Form dialog** (`FieldOfStudyFormDialog.tsx`): `Dialog` + `<form onSubmit>` + `FormContainer`/`FormItem`/`Input`, reset state in a
`useEffect` on `isOpen`, `isSubmitting` → `Button loading`, error shown as `<Alert type="danger">{t('<module>.errors.<code>')}</Alert>`,
`onSaved()` then `onClose()`.

**fin "posted documents"** (Receipt, ChargeIssue, CashTransfer, ...): double-entry, not CRUD — `Add` posts and creates a journal
entry, there is **no Update**, and `Cancel` (with a required reason) reverses it. Shape: list page + read-only `/:id` detail page +
"new document" form dialog + `<Entity>CancelDialog`.

**GridView** (`components/GridView.tsx`) — use it for every list; don't build ad-hoc tables.
- Server mode: paging/sort/filter against backend `GridViewData`-style endpoints (`dataUrl`).
- Local mode: pass `localRows` (+ `onLocalRefresh`) and the same filters/sort/Excel run in the browser (`utils/localGridView.ts`);
  used for in-memory lists such as the rows of a picker dialog.
- Props: `columns` (`propertyName` = backend PascalCase name, `sortable`, `filterOperator` or
  `filter: {type: text|number|date|numberRange|dateRange|dateTimeRange|select|multiSelect}`, `render`, `headerGroup`),
  `rowKey`, `actions`, `onRowClick`, `externalFilters`, `defaultSort`, `toolbar`, `selection` (`mode: 'single'` draws radios and a row click chooses), `exports` (Excel/PDF; without `url`
  in local mode the Excel is built client-side), `cellMenu`, `extraParams` (report params as JSON in `Pa`), `autoRefreshMs`,
  `preferencesKey`, `profileKey`.
- Layout persistence: with `profileKey="<grid-state-key>"` the column order/visibility is saved in the signed-in user's profile on the
  backend (`UserProfile/GetAll` / `UserProfile/Save`, setting code 1 = grid view settings, JSON shape:
  `gridViewSettings.<key>.columns[{columnPropNames, isVisible, sortNumber}]`) through `GridProfileProvider`, debounced, with
  load/save error alerts and retry. Without `profileKey` it falls back to `localStorage` (`guardian.gridView.<userId>.<key>`).
  Prefer `profileKey` for new grids; keys in use: `persons-full-info`, `location-people-full-info`, `location-people-members`, `car-park-place-group-picker`,
  and per person picker `<key>-full-info` / `<key>-summary` (`user-group-people`, `car-person-picker`, `access-group-people`, ...).
- Person lists: reuse `utils/personGrid.ts` (`PersonGridRow`, `personGridColumns`, `toPersonGridRow`) or
  `utils/personDeviceGrid.ts` (`personDeviceGridColumns` for `Person/GridViewPersonFullInfoWithDevice`, the persons page grid).
- Filter values may not contain `α β ¤ =`.
- Exports (user rule, every grid): each grid offers **Excel and CSV**, and a file holds every row of the current filter and sort
  (all pages). GridView adds both on its own: without a grid-specific `exports` entry for a format it reads all rows from
  `dataUrl` page by page (local mode: the filtered rows) and builds the file from the visible columns as shown
  (`gridExportValue`: the column's `render` text, dates in the UI calendar; CSV is UTF-8 with BOM). An `exports` entry with a
  backend `url` (persons, users: `…Excel` / `…Csv` with `includeVisibleColumns`) replaces the built-in one of its format. When
  adding or changing a grid, check both files.

**Device-sync results**: saves that touch person access (person, device, contract, location, elevator, cabinet, board, reservation,
membership, ...) return `DtoPersonAndDeviceOperationResult[]`. `httpClient` detects that shape and `DeviceResultsDialog` shows it
centrally — pages do nothing extra. Result-code texts are in `data/operationResultMessages.ts`. A call whose own dialog shows the
results (the persons grid's sync button) passes `{ ownDeviceResults: true }` in the axios config, so the central dialog stays closed.

**Permissions** (details in `TODO.md` §2 "Menu permissions"):
- `MenuAccessProvider` loads `Account/GetCurrentUser` once per session (JWT is encrypted; claims can't be read client-side).
  Unrestricted if `isSystemAdmin` or group access type Admin; otherwise a page is visible if the group has any of its menu codes.
  Only grants that pass `isActiveMenuGrant` count (a code in `USER_GROUP_MENU_CATALOG` with access type 1 = view or 2 = edit), so a
  new menu code must be added to `data/userGroupMenus.ts` as well, or it is ignored (and not offered in the user-group form).
- **Every new route needs a rule in `data/menuAccess.ts`** (codes from the backend controller's `[AuthorizeRoles]`), plus a sidebar
  entry in `SideMenu.tsx` `MENU_GROUPS`, plus the `menu.*` i18n key. Without a rule the page is open to everyone.
- `Button` exported from `components/ui` is actually `GuardedButton`: a button whose `icon` is `HiOutlinePlus / Pencil / Trash / Ban /
  X / Check / Upload` or `MdOutlinePunchClock` (attendance device: send a person to the devices) is hidden for view-only users.
  **Every write button must carry one of those icons**; don't use those icons on read-only buttons. The raw kit button is
  `components/ui/Button`.
- The kit `Button` with `disabled` only fades (class), it does not set the native `disabled` attribute.

**i18n / RTL**:
- Every UI string goes through `t()`; add each new key to **all three** `fa.json`, `en.json`, `ar.json` under the module's
  top-level key (`<module>.title`, `.fields.*`, `.columns.*`, `.errors.<code>`, ...). Persian (fa) is the primary language;
  use the project's established Persian terminology (see recent commit "Standardize Persian terminology for people").
- Layout uses logical properties / `rtl:` variants, never hard `left`/`right`. Dark mode via `dark:` utilities and CSS variables in
  `theme.css`; use the theme color tokens (`primary`, `error`, `gray-*`, ...) rather than raw colors.

**Dates and times** (`utils/dateTime.ts`, all via `Intl` — no date library):
- Shown in the language's calendar: fa → Solar Hijri (`persian`), ar → Umm al-Qura (`islamic-umalqura`), en → Gregorian.
  The backend only knows Gregorian.
- API values: a value with `Z`/offset is an instant; one with a time but no zone is server wall time (`VITE_SERVER_TIME_ZONE`, the
  current backend returns these); one without a time is a calendar date and is never shifted. Instants are sent as UTC (`Z`) when
  `VITE_API_ACCEPTS_UTC=true`, otherwise as server wall time.
- Know the backend type before choosing the field: `DateOnly` (and `DateTime` with `[DateOnlyColumn]`, or one the controller turns
  into a date such as `PersonActivateModel`) → `DateInput`; a real instant (`DateTime` such as Easy Access `StartDateTime`) →
  `DateTimeInput` (`apiValueToLocalDateTime` on load, `localDateTimeToApi` on save). Both hold `yyyy-MM-dd` / `yyyy-MM-ddTHH:mm`
  in state, type or pick, and report invalid / out-of-range input through native validity. `<input type="time">` stays native.
- A "date time" text is shown in an LTR isolate (`isolateLtr`), so fa/ar read date first, then time: `useDateFormat().formatDateTime`
  and GridView `dateTime` cells do it; a date-time `DateInput` is `dir="ltr"` (right-aligned in RTL). Keep isolates out of inputs/Excel.
- Display with `useDateFormat()` (`formatDate`, `formatDateTime`, `formatTime`); defaults with `todayIsoDate()`, loads with
  `apiValueToIsoDate()` — never `new Date().toISOString().slice(0, 10)` (that is the UTC day).
- GridView: give date columns `dataType: 'date' | 'dateTime'` — cells, local filters and Excel then format them. A `dateRange`
  filter on a `dateTime` column covers whole local days; use `dateTimeRange` when the time matters. Range filters are one field
  that opens a small from/to popover (`GridViewDateRangeFilter`), applied only on submit. In a `dateTimeRange` each end has its own
  date field and time field; a chosen start date starts at 00:00 and an end date at 23:59 until another time is typed.
- **A grid date filter follows the column's SQL type** (user rule, everywhere): check the table/view column in the DB
  (`INFORMATION_SCHEMA.COLUMNS`) — `date` → `dateRange` (from/to date only); `datetime` / `datetime2` → `dateTimeRange`
  (from/to date and time). Don't guess from the column name or the DTO.

## Backend contract gotchas

- Errors come as `{ errorCodes: number[], additionalInfo, stackTrace }`, usually HTTP **500** (also login failures and model-state
  validation). Never rely on status codes alone. `1039` invalid credentials, `1009` expired, `1051` must change password.
- JSON casing: `GetById` / `GetAll` / plain DTO results are **camelCase**; GridView rows are **PascalCase** (empty strings as `""`).
  Types follow that split.
- Child lists on update: new child rows must carry the **empty GUID** (`00000000-0000-0000-0000-000000000000`) as id — the backend
  ignores unknown non-empty ids. Keep a separate `rowKey` for React. Top-level new entities are sent with `crypto.randomUUID()` ids
  where the existing dialog does so — follow the neighbouring code.
- GET with an id list: build the query with `URLSearchParams` (`Ids=a&Ids=b`); axios `params` arrays (`Ids[]=`) bind as empty.
- `Person/SearchSummaryByFullName` `q` must be base64-encoded (`encodeSearchQuery()` in `personService.ts`); empty `q` = no filter.
- Report Print/Excel endpoints need the bearer token: fetch via `httpClient` (`responseType: 'text' | 'blob'`) and use
  `openPrintView` / `downloadBlob` from `utils/reportExport.ts`.
- Guardian board = a `Device` (producer 32, type 400); its doors are saved only via `GuardianControllerDeviceDoor` (`36248`).
- Pending reservations/memberships can only be created through the resident `My*` endpoints.
- Units nested in `BuildingFloor/GetById` / `Building/GetById` and the `BuildingSpace` GridView rows come **without** their
  location and elevator-floor maps, while `BuildingUnit/Update` / `BuildingSpace/Update` replace both maps with the lists they are
  sent. The unit and space dialogs therefore load the record with `GetById` and block Save until it has loaded. Check for the same
  trap before editing any parent with child maps.
  Same for cars: the `Car` GridView row has no park place groups and `UpdatePersonCar` replaces them, so the cars page opens the
  edit form with `getCarById` (`Car/GetById` sends the groups in `carParkPlaceGroupsFullInfo`, not `carParkPlaceGroups`).
- `Person/Add` ignores the id it is sent and answers with the device results only: `addPerson` reads the new id back from the
  person summary grid by the (unique) person number on device.
- Backend has historically had bugs found only by driving the real UI (swapped arguments, inverted conditions, missing AutoMapper
  maps). When an endpoint misbehaves, read the backend code before working around it in the UI; list open backend problems in
  `TODO.md` §3 / `BACKEND_HANDOFF.md`.

## Verify every change yourself (required)

The user expects Claude to test new or changed code itself, against the real Backend, before reporting it done.
"It builds" is not verification. Do not hand untested code back and do not ask the user to try it.

**What to test — the change and its dependencies; big tests only on request.**
- **After every change**: test exactly what was changed, on all its aspects (steps 1–7 below, applied to that change), and its
  dependencies — the code and pages that use or share what was changed (a shared component, service function, type, i18n key
  or backend endpoint), checked where they use it.
- **Big, general tests** — rerunning whole check suites of other areas, broad regression runs over the app, long test scripts
  beyond the change — **only when the user asks for them**. Asking to commit is not such a request.
- In the report, list what was tested (aspects and dependencies) and name any wider area that was not run, so the user can ask
  for a big test.

1. `npm run build` and `npm run lint` pass.
2. Backend running (see Commands; start/rebuild it yourself if it is down or the change needs backend code). Check the endpoints the
   change uses directly with `curl -k` (get a token from `/api/core/Auth/Token`, dev login `Admin` / `123456789`), and read the
   backend controller/component to know every validation and error code the endpoint can return.
3. Drive the real UI in a browser with **Playwright** — always use it for UI checks. It is a devDependency of this repo
   (`playwright-core`, no bundled browsers: it drives the installed Microsoft Edge via `channel: 'msedge'`), so nothing needs
   installing. Everything lives in `tools/ui-check/`:
   - `session.mjs` — `openSession({ login, user, password, locale, colorScheme })` launches Edge, signs in and returns
     `{ page, apiLog, shot(name), close() }`; it logs page errors, console errors and every backend call. Reuse it, don't
     re-write browser setup/login in each script.
   - `smoke.mjs` — example check (login → persons grid). Run: `node tools/ui-check/smoke.mjs`.
   - Existing checks (run in full for a big test, when the user asks; for a single change run at most the one that covers exactly
     the changed feature): `dates.mjs` (grid date cells/filters in fa/en/ar and another time zone via
     `openSession({ timezoneId })`), `date-forms.mjs` (date fields in forms, detail pages), `menu-search.mjs` (side-menu search),
     `unit-elevator-floors.mjs` (unit add/view/edit with elevator floors and locations), `building-tree.mjs` (buildings tree:
     expand/collapse all, floor/unit edit and delete, delete errors in the confirm dialogs), `space-form.mjs` (space form tabs,
     locations and elevator floors, view dialog, permissions; also the unit/person forms that share FormSection/FormTabs),
     `elevator.mjs`, `car-form.mjs` (car form tabs/sections, plate parts per type, plate display order), `car-park-place-groups.mjs` (the car form's
     park place group picker: add, edit with saved groups ticked, untick, cancel/Escape), `grid-exports.mjs` (Excel/CSV: every filtered row over all
     pages, rendered values, local grid, backend exports), `person-add.mjs` (adding a person on `/persons/new`: every tab
     filled before the save, duplicate number, a part failing after the save, view-only), `person-tabs.mjs` (the person edit page's tabs, photo, device profile, persons grid date filters,
     view-only and mixed-permission users), `person-picker.mjs` (choosing people on the grid: single/multiple, reopen ticked,
     car type rules, user/access group, reservation, report, summary grid without the persons menu; helpers in
     `person-picker-helpers.mjs`), `persons-grid.mjs` (persons list: columns, sync, add/edit navigation, filters).
     Permission users come from `setup-permission-users.mjs <menuCode>` (`pw_view_<code>`, `pw_edit_<code>`, `pw_none`).
   - sqlcmd prints some Persian `nvarchar` columns as `?`; read titles for assertions from the API instead.
   - Credentials come from env vars `GUARDIAN_UI_USER` / `GUARDIAN_UI_PASSWORD` (optional `GUARDIAN_UI_URL`, default
     `https://localhost:5173`) — never write them into a committed file. Ask the user if they are not known in the session.
   - Write a check script per change in `tools/ui-check/` (as a file, not a bash heredoc). Screenshots go to
     `tools/ui-check/out/` (git-ignored) — open them and look at them. Wait for the relevant API response
     (`page.waitForResponse`) before reading a grid; it renders a placeholder row first. Navigate with `waitUntil: 'commit'`.
   - The dev server must be running (`npm run dev`, in the background) and the page opened on `https://localhost:5173`
     (that origin is in the backend's CORS list; `127.0.0.1` is not).
4. Cover all sides of the change, not just the happy path:
   - add / edit / delete / cancel flows, and that the grid and detail pages show the new state after reload;
   - validation and every backend error code mapped in the service → the right translated message;
   - permissions: a full admin, a view-only user (write buttons hidden) and a user without the menu (page hidden, "no access" card);
     create such user groups/users in the UI or SQL when missing;
   - fa (RTL) and en (LTR) layout, light and dark mode, empty state, long texts;
   - the dependencies: pages/features that share the changed code (e.g. every page using `GridView` when the grid changes);
   - device-sync results dialog when the save touches person access.
5. Check the database with `sqlcmd -S . -U sa -P master -d Guardian -C -Q "..."` to confirm what was actually saved (and
   `GuardianLog` for backend errors / stack traces).
6. Whatever cannot be exercised here (real hardware at 192.168.1.210, captcha solved by a human, ...) — say so explicitly in the
   report and record it in `TODO.md` §2 "Not live-verified".
7. Report what was tested and the results, including failures found and fixed. Leave test data in the dev DB clearly named
   (e.g. a `PW …`-style prefix) and mention it.

## Working rules

- Before writing a new service function, helper, dialog or picker, search `api/`, `components/`, `utils/` for an existing one
  (e.g. `PartyPickerField`, `MultiSelectDropdown`, `ConfirmDialog`, `GridView`, `reportExport`, `extractErrorCodes`) and follow the
  closest existing module as the template.
- Keep `TODO.md` current when a module's state or a known gap changes (it holds state, not history; history is `git log`).
- Git: commit only when asked, one commit per piece of work; main branch is `master`. Never add the untracked
  `تغییرات شاخهٔ Reserve(2).html` reference file, never commit `.env`.
- After a change: `npm run build` and `npm run lint` must pass.
