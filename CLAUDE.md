# Guardian — frontend (Guardian-front)

Admin UI for **Guardian**, a residential-complex management / physical access-control platform (Iranian market): personnel and
residents, buildings → floors → units → spaces, contracts, access-control hardware (devices, doors, elevators, cameras,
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
- `.env` (git-ignored, copy from `.env.example`): `VITE_API_BASE_URL=https://localhost:44318`. The dev server starts itself
  again when it changes, and when `vite.config.ts` does.
  Date handling reads two more (see "Dates and times" below): `VITE_SERVER_TIME_ZONE` (default `Asia/Tehran`) and
  `VITE_API_ACCEPTS_UTC` (default `false`).
- **The dev server shows every change by itself**, so it is not started again for one: components and styles in place, and the texts of the
  locale files too (`i18n/index.ts` takes them over without loading the page again). `server.watch.awaitWriteFinish` in `vite.config.ts` must
  stay: without it Vite's file watcher ignores a change that comes less than 50 ms after the previous one of the same file, and the server goes
  on with the old code until it is started again (measured: 12 of 75 quick changes were lost without it, none of 240 with it).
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
@floating-ui/react, classnames + tailwind-merge, lodash, hls.js (live camera pictures only), @microsoft/signalr (live traffics only). No state library — React state + Context only. No form library.

## Layout of `src/`

```
api/          one *Service.ts per backend controller/area + shared plumbing
  config.ts           ALL endpoint paths: XXX_ENDPOINTS objects (strings or (id) => string builders)
  httpClient.ts       authenticated axios instance (Bearer token; a 401 → `renewSession()` and the request once more; a response
                      interceptor publishes device-sync results). `renewSession` is the only way to renew the sign-in: callers at the
                      same moment share one request, and only a refusal of the server (400 / 401 / 403) signs the user out; a server
                      that is off, busy or out of reach leaves them signed in
  authService.ts / accountService.ts / tokenStorage.ts   login, refresh, logout (all three `withCredentials`, for the session cookie of the
                      live connection), change password, captcha, current user; `getLoginConnectionId()` = the id of this browser
  errorCodes.ts       extractErrorCodes(data) → number[]
  gridViewProtocol.ts encoder for the backend MDS GridView query (C/S/P/I params, α β ¤ delimiters, operator codes)
  deviceResultsBus.ts pub/sub for DtoPersonAndDeviceOperationResult[] responses
  uploadService.ts    uploadImage(file) → temp path (Upload/Image) that a later save sends as `imagePath`
components/   page-level dialogs and shared widgets (flat folder; <Entity>FormDialog.tsx, <Entity>CancelDialog.tsx, ...)
  ui/                 UI kit ported from the purchased "Ecme" template (Button, Card, Dialog, Form, Input, Menu, Dropdown, ...).
                      **Every control of a form has one height** (user rule): a drop-down's button (`SearchableSelect`, `MultiSelectDropdown`,
                      `NativeSelect`) takes the height class of a text box from `ui/hooks/useControlSize` (`useControlHeightClass`: its own size,
                      else the input group's, the `FormContainer size`, the app's), so they match in a normal and in a small form; only a
                      compact caller overrides it through `buttonClassName` (the date picker's month / year, a plate part). Never give a drop-down a
                      height by hand.
  GridView*.tsx       the shared server-side data grid (see below); GridViewSearchBox = the toolbar search box (searches on Enter)
  DashboardLayout.tsx Header (with side-menu toggle) + SideMenu + <RequireMenuAccess><Outlet/></RequireMenuAccess>
                      + DeviceResultsDialog; full-height layout, only <main> scrolls
  SideMenu.tsx        grouped, collapsible, resizable, hideable sidebar (MENU_GROUPS), filtered by menu access
  Shared widgets: ConfirmDialog, SearchableSelect (**every drop-down whose list comes from the database**: buildings, floors,
                  units, accounts, funds, devices, user groups, ...; a button like the other fields that opens a list
                  always with a search box, however short the list (`utils/searchText` matching), keyboard, a tick on the chosen item, «— هیچ‌کدام —»
                  first when optional, a hidden input for `required`; written like a native select — `<option>` children,
                  `onChange(value)` — or with `options`; fixed short lists (enums) stay a native `<select>`, written as `NativeSelect`: a `<select>` with the look and height of the form's text boxes), MultiSelectDropdown (several records of a
                  short list — doors, calendars, cars, …; the look of SearchableSelect: the button names the chosen ones, the list always
                  has a search box, `utils/searchText`),
                  **One model for every chooser (user rule)**: records chosen on a grid use `PickerField` (the card field: icon, the choice —
                  title + second line, or a count and removable chips —, «انتخاب از جدول» / «تغییر», red when required and empty) and
                  `PickerDialog` (the frame: 1280 wide, title + hint, the grid with `PickerSelectedOnly` in its toolbar, footer with what
                  is chosen and «انصراف» / «تایید»; only the rows scroll, so «تایید» is in view on a laptop too), and every such picker has a
                  single and a multiple mode; trees and flat record lists to tick use `CheckTree` (titled frame, one toolbar row —
                  `TreeSearchBox` always at the start (named by `searchLabel`), `TreeExpandButtons` at the end when it has branches —, checkboxes, «N مورد انتخاب شده»,
                  a non-selectable heading node's checkbox chooses / clears its children; a branch opens by
                  itself while something in it is chosen and stays open when its last choice is unticked). Never build a
                  chooser of DB records another way.
                  CheckTree, BuildingTree (building → floor → unit tree with
                  edit/delete on every row — buildings, floors, units and spaces (a space opens the space form; after its save every
                  building the tree has read is read again, as the space may have moved) — and expand/collapse all; no row has a
                  details button or opens details on a click (user decision: the tree already shows them); a floor row adds a unit or a space — the space form opens on that building
                  and floor through `presetBuildingId` / `presetBuildingFloorId`; the spaces are in the tree too: one a unit owns is
                  under that unit (its row — like a building's or a floor's — opens and closes with a click and says «N فضا»), any other under its floor, as «title (type)» with the icon of
                  its type (`utils/spaceTypeIcon`); the search box above it, `TreeSearchBox`, filters buildings / floors / units / spaces
                  in the browser — a building is read with `Building/GetById` when it is opened or searched, once — through
                  `utils/buildingTreeView`), BuildingUnitSpaces (read-only cards of the spaces
                  a unit owns, grouped; the unit form's «فضاهای واحد» tab and a section of the unit view dialog),
                  DateInput / DateTimeInput (calendar field in the language's calendar), GridViewDateRangeFilter,
                  MoneyInput (the box of an amount of money, grouped by thousands as it is typed — **every money field uses it**, see «Money»),
                  ElevatorFloorChecklist (CheckTree: each elevator heads its floors; an always free floor says so and can still be chosen),
                  ElevatorFloorCommandsDialog (frees or locks the chosen floors of an elevator or sets them back to normal; it only sends),
                  FormSection (titled two-column fieldset of a form; `FormSectionColumns` / `FormSectionColumn` set two sections side by
                  side in a wide dialog, `CheckTile` is the boxed checkbox of a form), FormDialogFrame (the frame of a form dialog made of
                  sections: pinned title, pinned error alert — and `notice`, e.g. warnings the user may accept —, the sections scrolling between them, pinned save button — every finance
                  form uses it), FormTabList / FormTabPanel (form dialog tabs, with
                  hooks/useFormTabs: opens the tab of the first invalid field; a tab that goes gives way to the first one), MappedElevatorFloorsField (read-only elevator
                  floors of a unit or space in a details <dl>),
                  AccessLevelSelect (the one access level of a unit or space; it reads the levels itself, keeps the saved title while
                  they load or cannot be read, and marks an inactive level), VisitorAccessFields (the «میهمان» tab of the unit and space
                  forms: the guest access level — without one nobody can be invited — and the guest elevator floors, apart from the
                  residents' own; `hooks/useVisitorModule` says whether the licence has guests, a parking or storage space has no such
                  tab — `acceptsVisitors`), AccessLevelPlacesTree (CheckTree of the units and spaces
                  of an access level: building → floor → unit with the spaces it owns, other spaces under their floor; beside each one
                  the level it has now and what the choice does: «از سطح … به این سطح می‌آید», «بدون سطح دسترسی می‌شود»),
                  BuildingDoorFormDialog (the one form of a door; tabs «مشخصات درب», «ویژگی ویژه درب» — `DoorAccessFeatureFields` — and the
                  read-only «سطوح دسترسی»; its reader, plate camera and elevator are only chosen in it),
                  EquipmentPicker (`EquipmentPickerField` / `EquipmentPickerDialog`: readers, plate cameras, elevators or doors on the grid
                  columns of their own page, single or multiple; the page hands the rows over — `useDoorChoices().pickers` —. The list opens with
                  only what can be chosen, «فقط قابل انتخاب‌ها (۴ از ۱۵)»; without that tick the others are there too, faded, and a click
                  on one says why it cannot be chosen (`refusal`), in the footer of the dialog so that the rows stay where they are),
                  DeviceFormDialog (the form of a board or of a reader, by its `kind`; the fields are `DeviceFields` with their state in
                  `hooks/useDeviceFields`; a simple reader has only the first of its three tabs; the type of a saved device is shown but
                  fixed),
                  InstallPlaceFields (where a board, a reader or a camera is installed: the building, required, and its floor; it reads
                  the buildings with their floors itself; the building of a saved one is shown but fixed — `isBuildingFixed` —, and
                  `buildingNote` under it says so; `utils/installPlace` writes the place on one line),
                  PartyPickerField, PersonPickerField / PersonPickerDialog (choosing people on the full person grid, single or multiple:
                  **every place that chooses people uses it, never a drop-down**; it opens with the current choice ticked, in add and edit
                  mode alike),
                  ParkPlaceGroupPickerDialog (multi-select grid of park place groups, the car form's «گروه‌های جای پارک»),
                  BuildingPlacePickerField (units or spaces of a building chosen on their page's grid: single — the contract form's
                  subject, `exclusiveOnly`; the unit of a reservation or a membership — or multiple — an elevator floor's units / spaces;
                  columns from `utils/buildingUnitGrid` / `utils/buildingSpaceGrid`, shared with the units and spaces pages),
                  CarPlateInput (a plate typed in parts by plate type, with utils/carPlate: layouts, compose/parse,
                  validation, plateDisplayText for showing a plate in printed order),
                  EventDetailsDialog (**the one window for the details of a traffic or a device event**, opened by five reports and the traffic
                  monitoring page: the fields the row has, the person's photo, the photos and movies of the event — EventMediaFile: a photo opens in a new tab, a movie is
                  read only when it is played —, and the description of a refused traffic or an event for a user who may write),
                  CameraActionsTab + CameraActionFormDialog (the rules «this event of this door → a photo or a movie» of a saved camera),
                  CameraRecorderFields (the video recorder of a camera and its channel), CameraServiceSync (sends the list of its page to the
                  camera service by hand and shows the answer),
                  WallClock (the time and day on a monitoring page), OpenDoorDialog (opens a door for one passage),
                  GuardedButton, RequireMenuAccess, DeviceResultsDialog, DeviceResultsTable (per-device sync outcomes table,
                  shared by DeviceResultsDialog and PersonSyncDialog),
                  NotificationBell (header: unread system message count, a panel with the newest six, mark one / all read,
                  «دیدن همه» → `/my-notifications`; it uses the raw kit button, since marking one's own messages read must not hang on
                  the current page's menu grants)
  Person*Tab.tsx      the tabs of EditPersonPage: PersonPhotoField, PersonDeviceTab (+ PersonDeviceEnrollDialog: general
                      settings per producer/SDK, each card with that producer's visible-light images (delete only), and per-device rows; only
                      the device types that store users are offered), PersonCarsTab,
                      PersonTagsTab, PersonContractsTab
  Contractor*.tsx     the contractor form's parts: ContractorContractsTab, ContractorPersonsTab (+ ContractorPersonAssignDialog: people chosen
                      on the person grid + a contract, saved one by one with `setPersonContractorContract`), ContractorContractFormDialog
context/      AuthContext, ThemeContext, MenuAccessProvider (+ menuAccessContext, useMenuAccess),
              GridProfileProvider (+ gridProfileContext) — the user's saved grid layouts, mounted in ProtectedRoute,
              ApplicationInfoProvider (+ applicationInfoContext, useApplicationInfo) — licence info from the anonymous
              GeneralInfo/GetApplicationInfo (everything about the licence: customer, dates, modules, producers, limits and how much of
              them is in use), shown on `/about` (footer link) and in the licence tab of the settings; `reload` keeps what is shown,
              UnreadNotificationsProvider (+ unreadNotificationsContext, useUnreadNotifications) — the unread system message
              count, mounted in DashboardLayout; the backend has no push channel for notifications, so it asks every minute while
              the tab is in front and again on coming back to it (`hooks/useUnreadNotificationList` loads the list for the bell and the page)
data/         menuAccess.ts (route → menu codes), userGroupMenus.ts (catalog of the menu codes this app uses, following backend
              UserMenuCodeConstants; isActiveMenuGrant; the permission list of the user-group form is built from it, and its first
              three sections «اطلاعات پایه», «ساختمان و ملک» and «دوربین مدار بسته» mirror the side menu's groups of the same names — when a menu
              moves in `SideMenu.tsx`, move its catalog row too; a page that shares an existing code, such as the units page on
              code 4, is named in that row's title), operationResultMessages.ts (device/communication result code → Persian
              text), deviceEvents.ts (the kinds of events of a door and of its reader; names `deviceEvents.<number>`), refusalReasons.ts
              (why a passage was refused; texts `refusalReasons.<code>`), timeZones.ts
hooks/        useSyncDocumentDirection (keeps <html dir/lang> in sync), useDateFormat (formatDate/DateTime/Time for display),
              useFormTabs (the tab of a dialog, or of a page that keeps it in the address), useNotificationAdmin (what the two notification tabs of
              the settings share), useProducerLabel (device producer + Suprema SDK → label), useBuildingDoorForm (opens the door form for a new
              or a saved door), useDoorChoices (what a door may point to: boards, readers, plate cameras, elevators, parkings with their
              building, and the rows of their pickers), useAccessLevelDoors,
              useLevelElevators (the elevators whose door is in the chosen access levels: the floors of an access group),
              useSharedSpaceOptions (the active shared spaces that may be reserved, or that have memberships, each with its building),
              useUndoableState (a state whose changes can be undone and redone: `change` makes a step, `adjust` does not; the board designer),
              useTreeExpansion (open/closed nodes; for a tree with a search box: the browsed tree and, apart, the found tree — a
              search starts afresh with each change of its text, so "collapse all" before a search never hides its matches),
              useBlobUrl (the object URL of a file that is read with the user's token, freed by itself),
              useFilterRecords (the records that a list filter of a grid offers, such as the buildings or the doors; read again when the page raises
              `revision` after a save or a delete),
              useProfileSettings (the settings of a page that are kept in the user's profile: read once, saved shortly after a change and when
              the page closes; both monitoring pages), useKeepScreenOn (the screen does not turn off while the page is in front; both
              monitoring pages), useTrafficFields (the fields of a traffic: columns of the table and lines of a card)
i18n/         index.ts + locales/{en,fa,ar}.json (one top-level key per module; ~3500 lines each)
pages/        <Entity>sPage.tsx (list), <Entity>DetailPage.tsx (/:id), reports, My* resident pages
routes/       ProtectedRoute
styles/       theme.css (CSS-variable color tokens), components.css (@apply classes for kit + grid), fonts.css (IRANSans for fa)
types/        one file per entity: payload/DTO interfaces, status unions, and a typed <Entity>Error class
utils/        gridViewFilters, recordFilters (the list filters of the columns that show a building, a floor, a unit, a door, a device or a parking),
              gridProfile (read/write column layout in the profile JSON), localGridView (client-side
              filter/sort/Excel for local rows), personGrid / personDeviceGrid (shared person grid rows + columns),
              deviceGrid / cameraGrid / elevatorGrid / doorGrid (the columns of those pages, shared with their pickers), doorEquipment (which
              usage of a door takes a reader, a plate camera or an elevator), guardianBoardCanvasModel / guardianBoardPage /
              guardianBoardLayout (the board designer: the elements of its box, the icons and where a line ends; what stands on the page and how it
              changes; the terminals of a board, reading and saving),
              installPlace (the place of an installed device), reportExport (openPrintView, downloadBlob),
              calendarTime, reservationConflicts, board capacity, dateTime (calendars, time zones, API date values),
              deviceSettings (which yes/no settings a producer has, and reading and writing them in a device's settings JSON), doorAccessFeature (calendars or master groups of a door),
              money (`formatMoney` for every shown amount; the parsing `MoneyInput` is built on),
              searchText (Persian/Arabic-tolerant matching for client-side search boxes — letter variants and Persian/Arabic digits),
              elevatorFloorGroups, eventDetails (a row of a report → the fields of the details window),
              buildingOrder (buildings alphabetical, floors by floor number, units by number — applied in the building / floor /
              unit services, so every screen shows the same order), objectTitle (`withObjectName(heading, name)`: the heading
              of every edit dialog / page is "ویرایش X - <name of the edited object>"; use it in each new edit form)
```

Routes are all declared in `App.tsx` under `<ProtectedRoute><DashboardLayout>`. Core pages are at `/<entities>`, fin pages at
`/fin/...`, fin reports at `/fin/reports/...`, resident self-service at `/my-reservations`, `/my-memberships`, `/my-visitor-forms`, `/fin/reports/my-statement`.

## Module map (what exists)

- **Personnel**: Person (list with device columns and a sync-to-devices button, activate/inactivate dialogs, gender mandatory;
  `/persons/:id` redirects to the edit page, read-only for view-only users; adding a person uses the same page at `/persons/new`
  (no add dialog), with every tab usable before the first save. Its tabs: personal info + photo (identity beside registration, the notes
  under registration), contact details, device profile, cars, tags, contracts — cars and contracts only with their own menu;
  a person has no access tab and no elevator floors of his own: his access groups are edited only in the access group form (user
  decision), and the door access report shows every door he passes), FieldOfStudy, Position,
  Contractor (add/edit form, a 1120 px dialog, in three tabs: «مشخصات» — sections «مشخصات پیمانکار» (title on its own row, the
  contractor-type drop-down, economic code, subject, «فعال») and «دورهٔ همکاری» beside «اطلاعات تماس» and «توضیحات», no scroll bar on a
  1366×650 screen — with the contractor-type drop-down — `ContactorType`, the backend's spelling,
  15 types —, «قراردادها» (the contractor's contracts on the contract grid: add / edit / delete) and «افراد» (everyone under one of
  its contracts, with the contract of each: add on the person grid + a contract, change the contract, take out; only for users who
  also have the persons menu). A new contractor stays open after its first save, as its edit form, so the tabs can be used;
  `/contractors/:id` shows the same two grids) — the side-menu group «اطلاعات پایه» holds persons, contractors, fields of
  study and positions.
- **Property**: Building → Floor → Unit (buildings page shows a `BuildingTree`; the tree's floor row adds a unit or a space),
  BuildingUnit page `/building-units` (server GridView `BuildingUnit/GridView` with building, floor, unit number, type, area,
  residents, vacancy; add / view / edit / delete; the unit dialog has a «جایگاه» tab (building + floor, required) only when it
  opens without a floor, i.e. here — the placement is read-only on edit because `BuildingUnit/Update` never changes the floor;
  units have no menu code of their own, they share code 4 with buildings, floors, spaces and contracts), BuildingSpace
  (+ reservation/membership settings dialog; the dialog has four tabs: details, placement, access, elevator floors). **Access of a unit or
  a space** = at most one access level (`accessLevelId`, `AccessLevelSelect` on the «دسترسی» tab, any kind of space): the residents of an
  active contract, and the reservations and memberships of a space, pass the doors of that level. The same link is edited from the level's
  side («واحدها و فضاها» tab of the access level form). A membership space also has its **counting doors** and the counted direction on the
  same tab (see «Counting doors» below). The title comes as `accessLevelTitle` in the grids, the view dialogs, the building
  tree's data and `BuildingUnit/GetById`'s spaces, but the unit's or space's own `GetById` has only the id. Elevator floors of a space: a
  parking and a storage room get their own floor in the elevators of their building — `utils/spaceDefaultAccess`
  (`SPACE_TYPES_WITH_DEFAULT_ACCESS` lists the types) fills a new space's elevator tab as soon as its building and floor are chosen and
  follows building/floor/type until the user changes the floors by hand; for an existing space the note `SpaceDefaultAccessNote` above the
  floors has a button that adds the default to what it has; while the elevators are still loading the floors are `inert` and the save
  waits, and elevators that could not be read are said so in the note instead of «this building has no elevator»), Contract. The
  side-menu group «ساختمان و ملک» holds buildings, units, spaces, elevators and contracts. **There are no areas / locations** («منطقه»):
  the place of everything that is installed is a building and, when known, a floor of it, and the building decides who sees it.
  The common area of several blocks («ساختمان مشاع») is an ordinary building.
- **Hardware & access**: Door «درب‌ها» `/doors` (menus 1000 and 2065), Device «دستگاه‌ها» `/devices` (the Guardian boards and the readers), Camera
  (a board, a reader and a camera each have a building and an optional floor, `InstallPlaceFields`; the floor may change later, the building not),
  Elevator, Calendar, CalendarTemplate, Guardian controller board: AccessLevel (doors + the units and spaces
  it belongs to), AccessGroup (level + calendar rows, elevator floors, members are people only), board designer, Temp Access
  «دسترسی موقت» (people only: the backend also has one for cars, which has no page by the user's decision), hardware-config/full-sync,
  permanent door commands. **Who passes a door**: only someone with an access level that has the door, through an access group, an active
  contract of a unit or space, or a temp access. Nothing gives a person a door directly.
  **Elevator floors**: the reader in a cabin is the reader of a door with the usage «آسانسور», and the board turns the floor buttons on. An
  elevator belongs to one building and has its floors in the elevator form: a row is edited in place and keeps its id, and
  «همیشه آزاد» makes a floor free for everyone. A person gets floors from two places only: the floors of the unit or space (their forms, or
  «مدیریت واحدها / فضاها» of a floor on the elevator page) through a contract, reservation or membership, and the floors of an access group.
  The group form shows its «طبقات آسانسور» tab while one of the chosen levels has an elevator door (`hooks/useLevelElevators`); the tab
  only hints, never refuses: every floor can be chosen, and an elevator without a chosen floor is named. The floors of a level that is
  taken out go with the save; those of an elevator that could not be read or that the user does not see stay. A manual temp access has
  no floors (user decision). «قفل و آزاد کردن طبقات» (`ElevatorFloorCommandsDialog`, on the elevators list and the elevator page) sends
  «آزاد», «قفل» or «عادی» for the chosen floors: no duration, and the present state is neither read nor shown (user decision).
  **One door, one reader**: every door is a door of a Guardian board and has one form, `BuildingDoorFormDialog`, opened from the doors page and the
  page of a board; the board designer has the same fields beside its canvas. The direction («نوع ورود و خروج») and the usage («کاربری درب»: people /
  elevator / parking, the last two only when the licence has the module) are on the door; a device and a camera have neither. The direction may be
  «هیچ‌کدام» (0), and a new elevator door starts with it; only a parking door must have a direction (`36263`), so its list does not have «هیچ‌کدام»
  (`doorIoTypeOptions`). A traffic has the direction of its door; one without a direction has no direction badge on its card. **Readers, plate cameras
  and elevators are defined on their own pages and only chosen for a door** (user decision), on a grid (`EquipmentPicker`): a door for people has a
  reader, an elevator door a reader and an elevator, a parking door a reader, a plate camera or both (`utils/doorEquipment`). A reader and a camera
  read for one door, so one that another door has cannot be chosen, and the picker names that door (`36273` for a reader). A deleted door leaves its
  reader and camera defined and free; a device that a door has is not deleted.
  **A door has no place of its own**: it stands where its reader is (or its plate camera, when it has no reader), and whoever sees that building sees
  the door; the reader and the camera of one door must be in one building and floor (`36272`), so to move both to another floor change the camera first
  and then the reader. The reader may be in another building than the board of its door. Asking the server is not a setting: a parking door does
  it by itself, and the form only says so. A board with the connection «مستقل (Standalone)» never asks, so the traffic of its parking door comes
  without the car and is in no parking report: `StandaloneBoardAlert` warns of it in the door form and in the board designer when such a door has a
  reader (a plate camera asks the server itself), and nothing is refused (user decision). The «سطوح دسترسی» tab lists the levels the door is in, read-only (doors are chosen in the level's form).
  **A saved device keeps its type and its building** (user rule; `13548`, `13549`, and `13605` for the building of a camera). When another one is needed,
  the user deactivates the device, defines a new one and chooses it for the door. The new one may have the same serial number, since only active
  devices must not share one (`13541`). The old one stays with its own type and building, so the reports of its traffics stay right.
  **One kind of doors per board** (user rule): an elevator door needs a separate board, because the board works differently for it. The active doors of a
  board are either all elevator doors, or doors for people and parking doors (`36276`). `boardKindOf` and `fitsBoard` in `types/buildingDoor` say what a
  board is and what it takes. The door form lists only the usages that its board takes, and a new door gets the first of them; the box of the board
  designer disables the elements that the board does not take; both say why (`BoardKindHint`). An inactive door does not count, because the board does
  not get it, so turning the other doors off makes room. A board that had both kinds before this rule stays editable, but it takes no new door until
  the two kinds are separated.
  **Simple readers** (producer «سایر», 32): a long-range antenna, a card reader, a QR reader, a keypad, or several of them in one device. Such a reader is
  wired to a board, so the board sees what it reads; a door chooses it like any other reader. Two things make it different, and the code keeps
  them apart: it has *no network address* (`hasNetworkAddress(producer)` in `types/device`: no IP, port, password, connection or settings), and it
  *stores no users* (`hasUserStorage`, a column of `core.DeviceType`: the sync leaves it out without an error or a result, and a person has no
  settings for it). Its producer is active under every licence, and it counts as a device of the licence.
  **Board designer** «طراحی تصویری برد» `/devices/board-designer`: a board, its doors and everything connected to them on a canvas. The design is the
  user's own (1405/10/10). The box of equipment (`GuardianBoardPalette`; its elements are `PALETTE` in `utils/guardianBoardCanvasModel`) is one flat
  list of six: the board, «درب رفت و آمد», «درب آسانسور», «درب پارکینگ», the reader and the camera; what the licence does not have is not in it. The usage
  of a door comes with its element and does not change on this page (it still does in the door form); an elevator door gets its elevator and a parking door
  its parking in its settings.
  *Readers and cameras* are dropped on the canvas, linked to a defined record in the picker and then connected to a door whose usage fits; one that
  no door has is not saved. The picker also offers those of the doors on the canvas: such a one moves to the new element.
  *Removed doors.* The save deletes them first, so their readers, cameras, numbers and ports are free for the other doors in the same save. When the server keeps
  such a door (an access level or a traffic has it), its ports are added again and nothing has changed (`saveBoardNodes`).
  *Terminals.* A Wiegand port, a relay and a GPIO are not elements of the box but terminals of the board (`boardTerminals`). Each terminal is as wide as the
  board, so doors can stand on both sides of it. A line from a terminal to a door makes the port, a click on the terminal opens its settings, and
  «آزاد کردن ترمینال» or Delete removes the port with the next save. This is the only place for the ports of a board: they have no page and no list of
  their own (user decision). A terminal in use has the icon of its type. A door has one Wiegand port, one relay of
  each type and one GPIO of each type, so a new port gets the first type that its door does not have yet (`connectPort`). A relay may have a time of its own
  (`activationDuration`); empty means the `doorUnlockDuration` of its door, and the form names those seconds. A GPIO with a door is its contact or
  its exit button. One without a door belongs to the whole board: its type is chosen in the settings (fire, glass break, smoke, auxiliary output), and a
  short arrow beside the board points in for an input and out for an output. The direction follows from the type (`ioDirectionOf`) and is not stored.
  *Lines.* The points where a line can start are hidden until the pointer is on their item, and only the two ends of a line are always shown (user rule). An end can
  be dragged along the edge of its item, for a terminal to the other side of the board, or to another door. An end that the user has not placed goes to the
  side that faces the other item (`placeWires`). All connections can also be made in the settings beside the canvas, without the mouse. Only the browser keeps the
  places of the items and of the moved ends (localStorage).
  *Keys.* Delete removes the selected item, like the button of its settings; Ctrl+Z undoes and Ctrl+Y redoes every change of the page, also a drag and
  a typed text (one step each), until a save that wrote something on the server (`hooks/useUndoableState`: every change goes through `change`, a
  selection through `setSelection`). The keys work with a Persian keyboard and wherever the focus is on the page, but not while a dialog is open. **Device settings**
  («جمع‌آوری خودکار ترددها», «عدم ذخیره‌سازی ترددهای مجاز», …) are check tiles from `utils/deviceSettings`, only those the producer uses (a simple reader has none);
  the JSON is read, changed and sent back whole, so a key the form does not know stays as it is.
  While the building tree could not be read the access level form sends `null` for its units and
  spaces (the backend then leaves them), never an empty list.
  **Counting doors** «درب‌های شمارش»: a traffic count always says on which doors and in which direction («نوع تردد»: in / out / both) the
  passes are counted. Both fields are `components/CountingDoorFields`, used in the temp access form (only while it has a count) and in the
  space form for its memberships (a membership space, or one that still has counting doors). The doors to choose from are those of the
  chosen access level (`hooks/useAccessLevelDoors` → `GuardianControllerAccessLevel/GetDoors/{id}`); another level drops the doors it does
  not have (`utils/countingDoors`), and the save waits while the doors are being read. The temp access form takes the door by itself when a
  new count is on a level with one door; the space form never chooses by itself. Each door in the list shows its own direction, and a warning names the chosen doors whose passes the
  chosen direction never counts (`isDoorCounted`: a two-way door and one without a direction are counted only under «ورود و خروج»). A missing door is not checked in the client: the backend
  says it (`36260`; `36261` a door outside the level; `36262` the level form would take a counting door away from a space; `39016` a plan
  with a traffic count in a space without a counting door).
  **Cameras** have a side-menu group of their own, «دوربین مدار بسته» (user decision): the cameras, the video recorders and the camera
  monitoring, whose page is called «نظارت تصویری»; the traffic monitoring stays with the hardware.
  **Photos and movies of an event**: a rule says «this event of this door → this camera takes a photo or records a movie» (the seconds before and
  after, 0 to 60). The rules have no page: they are the last tab, «عملیات روی رویدادها», of the edit form of a saved camera (`cameraActionService`),
  each saved by itself. The events are three kinds — a valid passage, a refused passage, an event of the door or of its reader —, and the
  last one is a single list whatever the model of the reader is (user decision; the form only hints). A camera has at most one video
  recorder with a channel («اتصال و شبکه» tab), chosen from the page «دستگاه‌های ضبط تصویر (NVR)» `/network-video-recorders` (menu 1008); a
  recorder stands in no building. A rule whose camera has no recorder is saved with a warning. The backend sends the cameras and the
  recorders to the camera service after every save; «همگام‌سازی با سرویس دوربین» on both pages sends the list again by hand. The files are
  seen in the details window of the reports. A camera or a door with a rule and a recorder with a camera are not deleted.
  Camera monitoring «نظارت تصویری» `/camera-monitoring` (menu 1007 `MonitoringGeneralCamera`, also open with the cameras menu 1001;
  `pages/CameraMonitoringPage`, `components/CameraWallTile` + `CameraWallCameraList`, `api/cameraMonitoringService`,
  `utils/hlsLivePlayer`): a wall of the live pictures of the active cameras the user may see. The backend only gives each camera's HLS
  address and a watch-only Basic credential (`Camera/GetLiveViewModel/{id}`, asked only for the cameras on the wall); the picture itself
  comes from the live server (MediaMTX, installed from `C:\Projects\Nesa\Guardian-Assets\MediaMTX`) and is played by hls.js.
  `HlsLivePlayer` is a port of Padis's `HlsService`, keep its rules: at most three connects at a time; a picture that never played is not
  asked for again by itself (a wrong camera password would lock the camera's account), one that played reconnects with growing waits; an
  HTTP 404 of a camera that was playing means the live server was restarted, so the page asks the backend for a new address once. The
  videos are started with `play()`, not the `autoplay` attribute (the browser pauses an autoplaying muted video that is scrolled out of
  view), and a tile is "live" from the `playing` event, never changed by `waiting` (it fires for tiny stalls and the tile would flicker). A
  picture the browser cannot decode (an H.265 camera on a computer without that decoder: hls.js's incompatible codecs error) is
  reported at once as the playback error, other media errors are recovered inside the browser. The user's view (chosen cameras — none chosen = all —, columns, list open or hidden) is saved in the user profile setting
  `MonitoringSettings` (code 2) under key `7`, other keys of that JSON are kept (`api/monitoringProfileService`).
  Traffic monitoring «مانیتورینگ تردد» `/traffic-monitoring` (menu 1005; `pages/TrafficMonitoringPage`, `components/TrafficCard`, `TrafficPhoto`,
  `TrafficFilterBar`, `hooks/useTrafficFields`, `utils/trafficMonitoring`, `api/trafficMonitoringService`, `liveTrafficClient`, `trafficPhotos`):
  the last traffics, allowed and refused together, as cards or a table, and every new one at the moment it happens. It is the only monitoring
  page of the traffics (Padis has one per kind; here the filters do it, user decision). Rules to keep:
  - *Two sources, one list.* `Attendance/GetLatestRecordsForMonitoring` gives the stored ones, the SignalR hub the new ones, both in the same
    shape (`toTraffic`). `matchesTrafficFilters` must mean the same as the backend's filters, and `addTraffic` builds the list from both, so a
    reading never changes what is already on the page. The last traffics are read again every time the connection becomes live, because the hub
    never sends later what was missed; what arrives during a reading is added to its answer.
  - *Order.* A traffic takes the place of its own time, not of its arrival. A plate camera reads a waiting car again and again: a new reading
    takes away the refused ones before it with the same `attendanceUniqueId`, as the backend does in the database.
  - *Connection* (`startLiveTraffic`): the page may stay open for weeks and never stays cut (user decision). Every connection starts with
    `renewSession`, then a WebSocket signed in by the session cookie, otherwise long polling with the token header. SignalR has a heartbeat
    only on a WebSocket (a dead line is noticed within 30 seconds); with long polling it would wait for ever, so there `checkServer` asks
    `KeepMeOnline` every 20 seconds (noticed within a minute). `lookAfter` (30 seconds after the start, then every 10 minutes, sooner with a
    short token) renews the session, gives it to the open connection without a break (`refreshAuthentication`) and calls `KeepMeOnline`; what
    fails is tried again after 30 seconds, and a refusal makes a new connection. A lost connection is made again at once and then forever;
    the page says «ارتباط زنده قطع است» only after a failed try. SignalR's `withAutomaticReconnect` gives up after four tries and its
    `withAuthenticationRefresh` does not try again after a failure, so neither is used.
  - *Awake*: a Web Lock keeps the browser from putting the tab to sleep in the background, and `useKeepScreenOn` keeps the screen on while the
    page is in front. Browsers allow both only on https.
  - Traffics that could not be read are asked for again every 15 seconds while the line is live; nobody has to press the button.
  - *What the user sees* is decided by the building of the traffic alone, also the photos, the movies and the face of the person (the monitoring
    endpoints of `eventDetailsService`), so a guard sees the people of the other blocks at a common gate too.
  - *The user's view* (filters, fields and their order, cards or table and their size, number of traffics) is in the profile setting
    `MonitoringSettings` under key `2`, with Padis's names `attendanceCountToShow` and `rowsData`. A saved building, door or device that is
    gone is left out (`knownTrafficFilters`), otherwise it would hide everything and could not be taken back.
  - «باز کردن درب» (page button, card, table row) needs write access to the menu; the dialog is the confirmation too.
  - The picture of a plate camera is written after its traffic is announced, so a missing one is asked for again after 1.5 and 4 seconds.
- **Parking & reports**: Parking (a title and the building it belongs to; a building may have several, and two of them may have the same title,
  so every list that offers parkings or place groups names the building too), ParkPlaceGroup (cars of one parking: how many may be inside and
  the priority), Car («روش شناسایی خودرو» = `verificationStyle`: tag or plate by default; a car's tag goes
  to the boards only when the style has the tag), Attendance / invalid / parking / cars-in-parking (the last two with the parking and its
  building). A parking with a place group, a door or traffic and a place group with traffic are not deleted, and the delete dialog says why;
  deleting a place group takes it off its cars. Door access report
  `/door-access-report` (`Person/DoorAccessReport`: who passes which door at a moment and where that access comes from — access group,
  contract, temporary access —, by people, doors and moment; menu 10002). Device event report «گزارش رویدادهای دستگاه» `/device-log-report`
  (`DeviceLog/GridView`: what the boards report of their doors and the readers of themselves; menu 10021, also open with the devices menu).
  **Details**: every row of the traffic, refused traffic, cars-in-parking and event reports has the button «جزئیات», a row of the parking report
  one for its entrance and one for its exit; a traffic that no device or camera read (typed by hand) has none. All open
  `EventDetailsDialog`, and each report asks its own file endpoints (`eventDetailsService`: `GetFilesInfo` / `GetFile`,
  `GetInvalidAttendance…`, `GetParkingAttendance…`, `DeviceLog/…`), because each has the roles and the access rules of its report. A photo or a movie
  that was asked for and did not come is shown nowhere.
- **Reservation & membership (`rsv`)**: manager pages + resident "My" pages, calendar-conflict check. The unit of a reservation or a
  membership may be in another building than the space (the hall of the common building is used by the people of every block): the manager
  chooses it on the grid of all units, the resident from the units of his own contracts, every space is offered with its building
  under it, and another space keeps the unit and the people. A resident sees the spaces of the buildings of his user group, so a group of residents needs its
  buildings, the common one included. `39023`: something has to be paid and the two buildings are not in one accounting entity.
  A membership that outlives the contract of the member: both forms ask the server before the save (`useMembershipContractEndWarning`); the first
  click only shows `MembershipContractEndAlert` and the button becomes «ثبت با وجود هشدار», the second one saves.
- **fin**: setup wizard, charge plans/components/coefficients/discounts, charge issue, service billing (+types), late-fee run,
  cash accounts, cash/fund transfer, receipt, building deposit (+movements), unidentified deposit, forgiveness, cheque + cheque fate,
  party payment, expense invoice, payroll, journal entry viewer, all FinReport screens.
- **Users**: UserGroup (access type, relations, per-menu permissions), User, change password, forced password change on login. A group sees
  exactly the buildings chosen in its form (nothing is derived from contracts): «برخی ساختمان‌ها و افراد» has buildings and persons, «فقط خودش»
  buildings only, admin and «تمامی ساختمان‌ها» see all.
- **Notifications & surveys**: header bell + «اعلان‌های من» `/my-notifications` (the user's unread system messages; open to every
  signed-in user, no menu code, like «تنظیمات اعلان من» `/my-notification-settings`), notification rules and opt-outs are two
  tabs of `/settings`; visitors (side-menu group «مراجعین», shown only when the licence has the module): «برگه‌های
  مراجعین» `/visitor-forms` (menu 3004), «تأیید درخواست‌های میهمان» `/visitor-form-approvals` (menu 3005), «میهمان‌های من» `/my-visitor-forms` (menu
  3006, of a resident) and `/visitor-settings` (menu 3100), with the guests tab of the unit and space forms and the guest
  settings of the building form (approval, cars); surveys: manager pages under `/surveys` (designer, participants, statistics), resident pages under `/my-surveys`.
- **Settings** `/settings` (`SettingsPage`, menu 99): four tabs, the open one in the address (`?tab=system|license|rules|optOut`), each read when it is opened
  first. `/settings/notifications` leads to the rules.
  - «تنظیمات سیستم» (`SystemSettingsPanel`, texts `systemSettings`): the rows of `core.SystemConfig` an admin may change, one `SettingCard` per subject and one
    save, which sends only the changed one of its two endpoints (`Config/SaveSystemConfig` takes the whole object, `FinSetup/NumberFormatSave` the changed
    formats). The captcha is offered only when it is already the saved choice, because the sign-in page has none. A new field needs its limits in
    `SYSTEM_SETTING_LIMITS`, a label, a hint and its error code.
  - «مجوز استفاده» (`LicensePanel`, texts `license` and `applicationInfo`): what the customer bought and how much is in use (`useApplicationInfo`, read
    again when the tab opens), and the update from the company server or with a file. After an update the whole page is loaded again, so the menus follow the licence.
  - A page or group of the side menu with a `module` is shown only when the licence has it. Accounting hides its two groups («مالی» with the quick setup, and
    the reports) and the number formats of «تنظیمات سیستم»; its pages still open by their address. Payment and report maker hide nothing yet.
- **Guests** (texts that the pages share under `visitorForms`, the rest under `visitorFormApprovals` and `myVisitorForms`): the three pages use one grid,
  `VisitorFormsGrid`, and each names its columns. `VisitorFormFormDialog` registers and edits, `VisitorFormViewDialog` shows one form with its history (the
  rows of one save are one entry), `VisitorFormReasonDialog` cancels with an optional reason or rejects with a required one; a guest form is never deleted.
  - `VisitorFormsPage` (staff): the forms of the buildings of the user, a resident's too. The place of a resident's request cannot be changed.
  - `VisitorFormApprovalsPage`: «منتظر تأیید» with the approve and reject buttons, and «بررسی‌شده» with who answered, when and why not.
  - `MyVisitorFormsPage` (a resident): invites (`isResident` of the form dialog: only the places of `MyPlaces`) and cancels, never edits. The details come
    from the row of the grid and have no history, because `GetById` is not open to a resident. `VisitorFormQrDialog` shows the QR code of a confirmed
    guest (`hasVisitorFormQrCode`), saves its picture and sends it with the share sheet of the phone (`navigator.share`; without it there is only the
    save button); after an invitation that needs no approval it opens by itself. The number of the code is in no answer, only in the picture. A resident
    sees that a guest has a card and whether it is back, without its number.
  - **Card, QR code and face** (staff only): `VisitorFormFormDialog` asks the method among the active ones of the settings and, for a card, its number, for the
    face a photo; with one active method it is not asked. A saved method is only shown (the photo of a face can be taken again), and a request that waits gets its method after the
    approval. `VisitorFormCardReturnDialog` is «عودت کارت», on a row whose `IsCardReturned` is false, also when the form was cancelled or is over.
    `VisitorFormQrDialog` opens by itself after a save that gave the guest a QR code, but not when a device did not take the guest: `DeviceResultsDialog` is open then. Enter in the card field saves nothing: a card reader on the desk types it.
  - **Photo of the face:** `WebcamPhotoField` turns the webcam on, lets the user choose one when there are several, and gives an upright JPEG (3:4). It is not
    mirrored, because the operator aims it at somebody else. The camera is off again after the photo, with another method and when the form closes. A browser
    gives the camera only to a page opened with https or on localhost; each refusal has its own text (`webcam.errors`). The server takes the uploaded file with
    the save, so each save uploads the photo again (`uploadImage`, then `faceImagePath`). `getVisitorFormFaceImage` reads the saved photo, for the staff only.
  - **Cars of a guest:** the section «خودرو» of the form (`VisitorCarFields`) is there when the chosen place takes cars (`acceptsVisitorCars`) or the form has one.
    A saved car is only shown or taken off, a new one is typed with `CarPlateInput`. The list is always sent whole. All cars have one place group: the form
    sends null for the guest group of the building, and another place starts with the group of its own building. A resident chooses among the groups of their own
    cars (`getMyParkPlaceGroups`). `ParkPlaceGroupField` is that field everywhere: here, in `VisitorFormApproveDialog` and in the building form, where the cars of the
    guests are allowed (`visitorCarMode`); for «only chosen places» the tick is in the guests tab of the unit and the space (`VisitorAccessFields`).
    A request with a car is approved in `VisitorFormApproveDialog` (the manager sees the plates and may change the group), one without a car at once.
    Without the parking module (`useParkingModule`) none of this is shown and the cars are not sent, so the server keeps them.
  - The device results of a save are inside its answer (`deviceResults`), so `saveVisitorForm` publishes them itself; the other calls answer the plain list.
  - A save answers 200 also when nothing was saved: `isSaved` with `messages` (1 error, 2 warning) from the query of the system admin. With only
    warnings the save button becomes «ذخیره با وجود هشدارها», and the next save sends `isWarningAccepted`; any change in the form takes that back.
  - The days of a recurring guest are one number (`utils/visitorForm` `visitorWeekDays`: Saturday 1 … Friday 64), the hours are numbers (830 = 8:30).
  - The query itself («خطاها و هشدارها», `VisitorValidationQueryForm`) is a card of `/visitor-settings` that only the system admin sees
    (`useMenuAccess().isSystemAdmin`).
- Not built (deliberate): MapSchematic, admin OTP/bulk user services, PersonGroup/TempPermission (removed in backend).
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

**Full edit page instead of a dialog** when the form is large or has its own sub-editors (`EditPersonPage`):
route `/<entities>/:id/edit`, back navigation keeps the list's router `state`.
A page reachable by view-only users renders read-only: `readOnly = !canEdit(menuCodesForPath('/<entities>'))` from `useMenuAccess`.

**A tabbed page form whose tabs hold grids or dialogs** (`EditPersonPage`): only the panels with plain fields sit inside
`<form id="…">`; panels with a GridView or a dialog stay outside it (a portal's submit bubbles to the ancestor form in React),
and the sticky save button points at the form with `form="…"`. Fields saved with the parent (photo, tags, floors) mark
their tab with " •" while unsaved; tabs of other modules (cars, contracts) save on their own and check their own `canEdit`.

**Staged child assignments**: on the new-person page the tabs that otherwise save at once only collect their rows and send them with
the parent's save: `PersonDeviceTab` / `PersonCarsTab` /
`PersonContractsTab` with `personId={null}` keep their rows in `pending…` props (their dialogs take a `save` callback instead of
calling the API; a contract names the new person as `NEW_PERSON_ID`), and «ذخیره» sends them after `Person/Add`. A part that fails
is reported per part and the page goes on as the new person's edit page (router state `saveErrors`), so a second save does not
add the person twice.

**Form dialog** (`FieldOfStudyFormDialog.tsx`): `Dialog` + `<form onSubmit>` + `FormContainer`/`FormItem`/`Input`, reset state in a
`useEffect` on `isOpen`, `isSubmitting` → `Button loading`, error shown as `<Alert type="danger">{t('<module>.errors.<code>')}</Alert>`,
`onSaved()` then `onClose()`.

**Form dialog made of sections** (every fin form: `ReceiptFormDialog`, `ChargeIssueFormDialog`, `PayrollFormDialog`, ...): `FormDialogFrame`
instead of the bare `Dialog` — the title, the error alert and the save button are pinned and only the sections scroll, so a tall form
never pushes «ذخیره» out of reach on a 1366×650 laptop screen — with the fields grouped in titled `FormSection`s: first «مشخصات سند»
(accounting entity, date, description — the description spans the row with `@sm:col-span-2`), then the party (`PartyPickerField`,
titled by its role: «دریافت از», «پرداخت به»), then the domain parts (period, method and amount, options); a table is a section titled
by its own key (`lines.title`, `settlements.title`). Dialogs of 900–1000 px put two columns of sections side by side
(`FormSectionColumns` / `FormSectionColumn`, from 768 px of dialog width; one column on a phone), so most forms fit at 1366×650 without
a scroll bar. A form whose one part is a table of rows (`CalendarTemplateFormDialog`, `CalendarFormDialog`) passes `bodyScrolls={false}`: the body does not
scroll, the table's own box (`min-h-0 flex-1 overflow-auto`, sticky header row) does, and the fields above, the «add row» button and
«ذخیره» stay in place; adding a row scrolls to it. A form saved after a preview (charge issue, late-fee run) passes `submitDisabled={!preview}` and drops the preview when
any field changes. An edit dialog whose record comes from a partial GridView row (`CashAccountsPage`, `ServiceBillingTypesPage`,
`ChequesPage`) reads the whole record by id first (`getCashAccountById`, `getServiceBillingTypeById`, `getChequeById`), keeps its
sections disabled while it loads and names a failed read in the pinned alert (`<module>.errors.load-failed`) — see the gotcha below.
New section titles go to `<module>.formSections.*` in all three locales.

**fin "posted documents"** (Receipt, ChargeIssue, CashTransfer, ...): double-entry, not CRUD — `Add` posts and creates a journal
entry, there is **no Update**, and `Cancel` (with a required reason) reverses it. Shape: list page + read-only `/:id` detail page +
"new document" form dialog + `<Entity>CancelDialog`.

**GridView** (`components/GridView.tsx`) — use it for every list; don't build ad-hoc tables.
- Server mode: paging/sort/filter against backend `GridViewData`-style endpoints (`dataUrl`).
- Local mode: pass `localRows` (+ `onLocalRefresh`) and the same filters/sort/Excel run in the browser (`utils/localGridView.ts`);
  used for in-memory lists such as the rows of a picker dialog.
- Props: `columns` (`propertyName` = backend PascalCase name, `sortable`, `filterOperator` or
  `filter: {type: text|number|date|numberRange|dateRange|dateTimeRange|select|multiSelect}`, `render`, `headerGroup`),
  `rowKey`, `actions`, `onRowClick`, `externalFilters`, `defaultSort`, `toolbar`, `selection` (`mode: 'single'` draws radios and a row click chooses; `onChange(keys, added)` also gets the rows just ticked), `exports` (Excel/PDF; without `url`
  in local mode the Excel is built client-side), `cellMenu`, `extraParams` (report params as JSON in `Pa`), `autoRefreshMs`,
  `preferencesKey`, `profileKey`, `columnLayout` (the page keeps the order and visibility of the columns among its own settings), `rowClassName`
  (a tone of a row). A column without text (a photo) is `screenOnly`: it is left out of the files.
- The «ستون‌ها» control can stand outside a grid too, for the fields of cards (traffic monitoring): `GridViewColumnSettings` with its own `label` /
  `resetLabel` inside a box with the class `grid-view-palette` (the colours of a grid) and `relative`; `isWideOnPhone` there.
- Layout persistence: with `profileKey="<grid-state-key>"` the column order/visibility is saved in the signed-in user's profile on the
  backend (`UserProfile/GetAll` / `UserProfile/Save`, setting code 1 = grid view settings, JSON shape:
  `gridViewSettings.<key>.columns[{columnPropNames, isVisible, sortNumber}]`) through `GridProfileProvider`, debounced, with
  load/save error alerts and retry. Without `profileKey` it falls back to `localStorage` (`guardian.gridView.<userId>.<key>`).
  Prefer `profileKey` for new grids; keys in use: `persons-full-info`, `building-units`, `visitor-forms`, `visitor-form-approvals-waiting`,
  `visitor-form-approvals-reviewed`, `my-visitor-forms`, `car-park-place-group-picker`,
  and per person picker `<key>-full-info` / `<key>-summary` (`user-group-people`, `car-person-picker`, `access-group-people`, ...).
- Person lists: reuse `utils/personGrid.ts` (`PersonGridRow`, `personGridColumns`, `toPersonGridRow`) or
  `utils/personDeviceGrid.ts` (`personDeviceGridColumns` for `Person/GridViewPersonFullInfoWithDevice`, the persons page grid).
- Filter values may not contain `α β ¤ =`.
- **A list column is filtered by several values** (user rule, every grid): a column that shows an enum or another short list is
  `filter: { type: 'multiSelect', options }` — `GridViewMultiSelectFilter`. Its field says only how many values are chosen («۲ مورد») and never
  names them, so a choice makes no column wider (user rule). It opens a floating list of checkboxes (never narrower than 240 px, labels wrap;
  from 6 options with a search box and the chosen values first). **The ticks wait** (user rule): Enter or «اعمال» sends one query for the whole
  choice, Escape and a click outside drop the ticks that were not applied, «پاک کردن» in the list only unticks, and the X of the field clears the
  filter at once. It sends one `contain` condition with a comma list (server `IN`, local grid `split(',')`), so an option's value must not hold a
  comma. A yes/no column stays `type: 'select'` (a native drop-down, as wide as a list filter). Playwright's `selectOption` does not work on a
  multi-select filter: checks use `multiselect-filter-helpers.mjs`.
- **A column that shows the title of another record is chosen from a list and never typed** (user rule, every grid): a building, a floor, a unit, a
  door, a device, a board, a camera, a video recorder, an elevator, a parking. `recordFilter` (`utils/gridViewFilters`) makes the list from rows
  that have the id and the title, and the condition goes to the id column (`propertyName` of the filter), because two records can have the same
  title. Where the records come from:
  - The devices, cameras, doors, elevators and parkings pages and their pickers take the choices from all rows of the grid itself (`listAllDevices`,
    `listCameras`, `searchAllBuildingDoors`, …), read again after every save and delete, so a list has only what a row really has.
  - Every other grid takes them from the service of the record through `utils/recordFilters` (`buildingFilter`, `floorFilter`, `ownerUnitFilter`,
    `doorFilter`, `deviceFilter`, `parkingFilter`, `visitorPlaceFilter`, …) and `useFilterRecords(<service function>)`.
  - A cell with several records (the buildings of a survey, the counting doors of a temp access) uses `anyOfFilter`: the operator
    `filterValueReplacement` (19), whose condition is written in the repository of the grid («the row has one of the chosen records»).

  A new one needs three things in the backend: the id in the alias list of the grid's repository, the menus of the page in the roles of the endpoint
  that gives the records, and no password in what that endpoint returns (the traffic and event reports read the devices with
  `Device/GetAllWithoutPassword`, never with `Device/GridViewData`). The conditions travel in the address of a GET: IIS takes about 50 chosen records in
  one filter (2048 characters) and answers 404 to more. Check a new list with `grid-record-filters.mjs`, whose table `GRIDS` has every page.
- **A text filter searches on Enter** (user rule, every grid): a column with `filterOperator` or `filter: {type: 'text'}` (name,
  person number, title, ...) keeps what is typed and sends a request only when Enter is pressed in its field (`submitFilters`;
  choosing another operator of that filter searches at once with the typed text) — fewer queries to the database. While typed
  text is not searched the Excel/CSV buttons stay disabled. Enter in a text and applying a list both search with everything in the filter
  row, so a typed name and the ticks of a list cost one query together. The other filters (date, date range, number, yes/no) apply
  after a 400 ms pause. A toolbar search box of a grid (persons page, person picker) is the shared
  `GridViewSearchBox` and follows the same rule: keep the typed text and the searched text (`appliedQuery`) apart and set the
  second one in `onSearch`; never search on `onChange`/a timer.
- Exports (user rule, every grid): each grid offers **Excel and CSV**, and a file holds every row of the current filter and sort
  (all pages). GridView adds both on its own: without a grid-specific `exports` entry for a format it reads all rows from
  `dataUrl` page by page (local mode: the filtered rows) and builds the file from the visible columns as shown
  (`gridExportValue`: the column's `render` text, dates in the UI calendar; CSV is UTF-8 with BOM). An `exports` entry with a
  backend `url` (persons, users: `…Excel` / `…Csv` with `includeVisibleColumns`) replaces the built-in one of its format. When
  adding or changing a grid, check both files.

**Device-sync results**: saves that touch person access (person, device, door, contract, access level, access group, reservation,
membership, ...) return `DtoPersonAndDeviceOperationResult[]` (an elevator save has none: only the setup of its boards is sent). `httpClient` detects that shape and `DeviceResultsDialog` shows it
centrally — pages do nothing extra. Result-code texts are in `data/operationResultMessages.ts`. A call whose own dialog shows the
results (the persons grid's sync button) passes `{ ownDeviceResults: true }` in the axios config, so the central dialog stays closed.

**Permissions** (details in `TODO.md` §2 "Menu permissions"):
- `MenuAccessProvider` loads `Account/GetCurrentUser` once per session (JWT is encrypted; claims can't be read client-side).
  Unrestricted if `isSystemAdmin` or group access type Admin; otherwise a page is visible if the group has any of its menu codes.
  Only grants that pass `isActiveMenuGrant` count (a code in `USER_GROUP_MENU_CATALOG` with access type 1 = view or 2 = edit), so a
  new menu code must be added to `data/userGroupMenus.ts` as well, or it is ignored (and not offered in the user-group form).
- **Every new route needs a rule in `data/menuAccess.ts`** (codes from the backend controller's `[AuthorizeRoles]`), plus a sidebar
  entry in `SideMenu.tsx` `MENU_GROUPS`, plus the `menu.*` i18n key. Without a rule the page is open to everyone.
  **The user-group form's permission list follows the sidebar**: whenever a menu moves to another sidebar group or a new menu
  appears, edit `data/userGroupMenus.ts` in the same change (a moved menu → its row goes to the section named like the new sidebar
  group; a new menu code → a new row there; a new page on an existing code → name it in that code's row title) and check the list
  with `user-group-menus.mjs`.
- `Button` exported from `components/ui` is actually `GuardedButton`: a button whose `icon` is `HiOutlinePlus / Pencil / Trash / Ban /
  X / Check / Upload / DocumentDuplicate` (copy, e.g. a survey), `HiOutlineCreditCard` (take the card of a guest back) or
  `MdOutlinePunchClock` (attendance device: send a person to the devices) is hidden for view-only users.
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
  into a date such as `PersonActivateModel`) → `DateInput`; a real instant (`DateTime` such as Temp Access `StartDateTime`) →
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

**Money** (`utils/money.ts`, `components/MoneyInput.tsx`) — user rule: every amount of money, in a grid, a table, a detail page, a
report or a text box, shows its digits grouped by thousands («1,234,567»). Only money: never counts, areas, percentages,
coefficients, days or a share.
- Display: `formatMoney(value)` ('—' for an empty value) — never `toLocaleString()` or a bare `{row.amount}`. The group mark is a
  plain "," and the digits stay ASCII in every language: IRANSans FaNum draws them as Persian digits in fa, and a copied amount
  still pastes into a spreadsheet as a number.
- Typing: `MoneyInput` (`onValueChange(plain)`; `min` / `max` become native validity with the `money.min` / `money.max` texts, `required`
  works as usual). State and payload stay plain numbers (`Number(value)`). It understands Persian/Arabic digits and pasted group
  marks, drops a pasted fraction of a whole-amount box (`1500000.00` → 1500000, never ×100), keeps the caret among the digits, and
  Backspace/Delete next to a comma removes the digit beside it. `maxFractionDigits` only for a rate that has a fraction.
- Grid: a money column is `dataType: 'money'` (not a `render` with `toLocaleString`): the cell is grouped and Excel/CSV get the
  number itself, so a spreadsheet can add the column up.
- Every DB money column is `decimal(18,0)` (whole amounts), except `ContractPaymentDetail.Amount` (18,3, whole in practice) and
  `ChargePlan.LateFeeRate` (18,4: a percent per month in mode 1 — a plain number box — and an amount per day in mode 2 — a
  `MoneyInput` with 4 fraction digits). Not money, so plain `type="number"`: `dueDay`, `graceDays`, `lateFeeCapPercent`, charge
  coefficients, `ContractPerson.ShareAmount`, areas, counts, durations.

## Backend contract gotchas

- `ElevatorFloor/SearchFullInfo` takes a filter only (no include flags), so its floors never carry their units / spaces; the
  elevator page reads its floors through `Elevator/SearchFullInfo` with `includeElevatorFloorsFullInfo` and the unit / space
  FullInfo flags (`searchElevatorFloorsByElevator`). The floor's «manage units / spaces» dialogs save a full replacement of
  those lists, so they must start from them.

- Errors come as `{ errorCodes: number[], additionalInfo, stackTrace }`, usually HTTP **500** (also login failures and model-state
  validation). Never rely on status codes alone. `1039` invalid credentials, `1009` expired, `1051` must change password.
- JSON casing: `GetById` / `GetAll` / plain DTO results are **camelCase**; GridView rows are **PascalCase**, and every empty value comes
  as `""`, also a number, an id or a date: test it with `||`, not `??`.
  Types follow that split.
- Child lists on update: new child rows must carry the **empty GUID** (`00000000-0000-0000-0000-000000000000`) as id — the backend
  ignores unknown non-empty ids. Keep a separate `rowKey` for React. Top-level new entities are sent with `crypto.randomUUID()` ids
  where the existing dialog does so — follow the neighbouring code.
- GET with an id list: build the query with `URLSearchParams` (`Ids=a&Ids=b`); axios `params` arrays (`Ids[]=`) bind as empty.
- `Person/SearchSummaryByFullName` `q` must be base64-encoded (`encodeSearchQuery()` in `personService.ts`); empty `q` = no filter.
- Report Print/Excel endpoints need the bearer token: fetch via `httpClient` (`responseType: 'text' | 'blob'`) and use
  `openPrintView` / `downloadBlob` from `utils/reportExport.ts`.
- Guardian board = a `Device` (producer 16, type 400); every other device is a reader, and both are saved with `Device/Save`. A reader of the producer 32
  is saved without an IP address and with port 0; whatever is sent for them is dropped by the server. A door is saved with
  `BuildingDoor/Save`, which gets only the id of its reader (`readerDeviceId`; null only for a parking door that has a plate camera), and
  deleting a door touches neither. A door or a device with traffic, and a device that a door has, is refused (code 10 → `in-use`): deactivate
  it. The server gives every new door its own id, so the board designer reads the doors back after a save before it connects a relay, wiegand or IO
  port to a door added on the same page (`utils/guardianBoardLayout`).
- Ports of a board: only the contact and the exit button of a door have a door, and they need one (`36237`); the other types of an IO port never have
  one (`36275`). A relay's own time is empty or at least 1 (`36274`). The server refuses a second port with the same role on one door at every moment, so a
  save that swaps the roles of two ports deletes one of them first and adds it again (`saveBoardNodes`).
- Pending reservations/memberships can only be created through the resident `My*` endpoints.
- Units nested in `BuildingFloor/GetById` / `Building/GetById` and the `BuildingSpace` GridView rows come **without** their
  elevator-floor maps, while `BuildingUnit/Update` / `BuildingSpace/Update` replace the map with the list they are
  sent. The unit and space dialogs therefore load the record with `GetById` and block Save until it has loaded. Check for the same
  trap before editing any parent with child maps.
  Same for cars: the `Car` GridView row has no park place groups and `UpdatePersonCar` replaces them, so the cars page opens the
  edit form with `getCarById` (`Car/GetById` sends the groups in `carParkPlaceGroupsFullInfo`, not `carParkPlaceGroups`).
- `Person/Add` ignores the id it is sent and answers with the device results only: `addPerson` reads the new id back from the
  person summary grid by the (unique) person number on device. `BuildingUnit/Add` and `BuildingSpace/Add` (their repositories'
  `InsertAsync`) also give the row their own new id, so a check script finds a record it added by its number, not by the id it sent.
- A person's only link to a contractor is `Person.ContractorContractId` (nullable, FK without cascade): there is no person→contractor
  column and no contractor person list (`DtoContractor` carries none; its `IncludePersons…` flags are dead), so people are always put
  under one of the contractor's contracts. `setPersonContractorContract` reads the person, sends it all back with the new contract
  (type «پرسنل پیمانکار» = 2), `syncWithDevices: false` (nothing goes to the devices, the answer has no device results)
  and no photo change. Deleting a contract with people fails in the database (error 10 → `in-use`).
  `Contractor/Add` ignores the id it is sent and the `Contracts` list and answers nothing: `addContractor` reads the new contractor
  back from the grid by its title. `Contractor/GridViewData` sorts/filters the raw `ContactorType` (the backend's spelling) and
  `Person/GridViewPersonFullInfo` filters the raw `ContractorContractId` (`contain` + a comma list of ids) — both work only because
  the MDS helper falls back to the property name when the alias dictionary lacks it.
- `CashAccount/Update`, `ServiceBillingType/Update` and `Cheque/Update` replace every field the request leaves out with null, while the
  GridView rows of those pages lack some of them (bank name, sheba, card number, description, sayad id, issue date, ...): an edit dialog
  that started from the row wiped them on save (found live, fixed). The three edit dialogs read the record with `GetById` first, like
  the unit / space / car dialogs; check the same trap before editing any fin record from a grid row.
- `FiscalPeriod/Search` answers the months in no order: `searchFiscalPeriods` sorts them by `periodNumber`, so the month drop-downs
  (charge issue, payroll) run from the first month to the last.
- A dialog's Escape key goes through the dialog's own key handler, so it does nothing once the focus has left the dialog — for example
  after a «تغییر» button that removes itself (the building deposit form's party and target); the close button still works.
- **To know whether a dialog is open, look for `[role=dialog]`**, never for the class `dialog-open` of the body: on the dev server react-modal
  counts a dialog twice (StrictMode), so that class stays after the first closed dialog (found live: the keys of the board designer
  stopped working on `npm run dev` only).
- A user's saved grid layout (`readGridColumnLayout`) hides every column it does not list, so a column added to a grid later (the persons
  grid's «پیمانکار» = `ContractorTitle`, from `Person/GridViewPersonFullInfo[WithDevice]`) is hidden until the column chooser turns it on.
- `Building/GetById` carries the spaces: on the building (`spacesFullInfo`, all of them), on each floor (every space on that floor, owned or not)
  and on each unit (the ones it owns, which may be on another floor such as a parking floor), without their elevator-floor maps
  (`BuildingSpace/GetById` has them). `BuildingUnit/GetById` has the unit's `spacesFullInfo` too.
- `BuildingUnit/GridView` rows carry the building and floor columns (`BuildingTitle`, `FloorTitle`, `FloorActualNumber`, …) only
  through `SelectFullInfoWithPaging`; the first version of `BuildingUnitRepository.SearchGridAsync` used `SelectWithPaging` and
  left them empty (fixed in the backend — a Guardian.Api that is older than that fix shows empty building/floor cells).
- A user group that still has menu grants (or users, persons, buildings, contractors, accesses, charge plans) cannot be
  deleted: `UserGroup/Delete` answers 1062 (`has-related-data`). A check script that makes a group clears its grants first.
- **Live events** (SignalR hub `/api/hub/device/monitoring`, only `transferIoEvent` is used): a browser cannot put a header on a WebSocket, so it is
  signed in by the session cookie (`atcon…`, HttpOnly, SameSite Strict) that the sign-in, refresh and sign-out answers carry; it is sent only
  when the page and the API are on the same site (`localhost` and `127.0.0.1` are two sites), otherwise the page polls. The backend sends
  nothing live that is older than `HardwareEventSendIntervalInMinute` (10 minutes by default): a board that was offline longer shows its
  traffics only after the next reading.
- `Auth/Token` needs the header `X-Pds-Connection-Id` (`getLoginConnectionId`, made once per browser, kept over a sign-out): the backend
  counts the wrong passwords per id. Without it a Release build answers 1045 and nobody signs in; a Debug build makes one up.
- `Auth/RefreshToken` takes the refresh token as **`id`** and renews the same session: the refresh token stays, only the token is new. 403 =
  sign in again; any other error says nothing about the session. A session ends `RefreshTokenLifeTimeInMinute` (backend setting, 480
  minutes) after its last renewal, so a computer that slept longer asks for the sign-in again. The UI and the backend are installed
  together: a backend from before 1405/10/08 always answers 403, and opening the traffic monitoring page would sign the user out.
- An open live connection takes the renewed sign-in over with `POST <hub>/refresh`: a proxy in front of the API must let it, and WebSocket, through.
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
     re-write browser setup/login in each script. `cameras: 2` gives the page two fake webcams.
   - `smoke.mjs` — example check (login → persons grid). Run: `node tools/ui-check/smoke.mjs`.
   - `sign-in.mjs` — the sign-in page: the id of the browser in every try, wrong passwords, the message of each refusal, the form of a
     password that must be changed (with the cookie of its captcha).
   - Existing checks (run in full for a big test, when the user asks; for a single change run at most the one that covers exactly
     the changed feature): `dates.mjs` (grid date cells/filters in fa/en/ar and another time zone via
     `openSession({ timezoneId })`), `date-forms.mjs` (date fields in forms, detail pages), `menu-search.mjs` (side-menu search),
     `settings-page.mjs` (`/settings`: tabs and address, the system settings saved and put back, number formats, the licence with made answers — both
     updates, every refusal, the menu after it —, the sign-in messages of a missing licence, en dark / ar / 390 px, a view-only user in `GUARDIAN_UI_VIEWER`),
     `visitor-settings.mjs` (the guests: the tab of the unit and space forms, grids and view dialogs, the approval tick of a building, the page
     `/visitor-settings`, an installation without the module, en dark / ar / 390 px, `pw_view_3100` / `pw_edit_3100` / `pw_none`; it makes its own data
     through the API and puts the settings back),
     `visitor-forms.mjs` (`/visitor-forms`: a guest of a unit and of a space, with and without a name, the end the system sets, every refusal of the form, a recurring
     guest also over midnight, edit, view with history, cancel, a card (taken, given back, free again), a QR code and the face (with the fake cameras of Edge), the filters, Excel and CSV, the settings that change the form, the query «خطاها و هشدارها» with errors, warnings and
     a broken query, an installation without the module, en dark / ar / 390 px, `pw_view_3004` / `pw_edit_3004` / `pw_none`; the name of one part as an argument runs only that part;
     it deletes its guest forms with `sqlcmd`, on the server of `GUARDIAN_UI_SQL_SERVER` when that is set),
     `my-visitor-forms.mjs` (`/my-visitor-forms` and `/visitor-form-approvals`: a resident invites with and without an approval, the QR code on the screen, saved
     and sent, cancels; the manager approves and rejects; what the staff page shows of it, the five notification rules, en dark / ar / 390 px,
     `pw_edit_3005` / `pw_view_3005` / `pw_none`; it makes its own building and its residents `pw_guest_home` and `pw_guest_home_view`. It changes the guest
     settings, like `visitor-forms.mjs` and `visitor-settings.mjs`: run these three one after the other),
     `visitor-cars.mjs` (the cars of the guests: the settings in the building, unit and space forms, the form of the staff and of a resident, view with history,
     filters, Excel and CSV, the approval with another place group, an installation without the parking module, en dark / ar / 390 px; `pw_edit_3005` and its own resident
     `pw_guest_car`. It changes the guest settings too, so it runs after the three above),
     `unit-elevator-floors.mjs` (unit add/view/edit with elevator floors), `building-tree.mjs` (buildings tree:
     expand/collapse all, floor/unit edit and delete, delete errors in the confirm dialogs), `space-form.mjs` (space form's four tabs
     — details, placement, access, elevator floors —, access level and elevator floors, view dialog, permissions; also the unit/person
     forms that share FormSection/FormTabs), `building-units-page.mjs` (the `/building-units` grid: columns, default and clicked
     sorts, filters, paging, Excel/CSV, view / add with the placement tab / edit / delete incl. the in-use refusal, load
     failures, en/dark + ar layout, permissions), `user-group-menus.mjs` (the user-group form's permission list: sections that
     mirror the side menu, every code of the catalog once, add / edit round trip of grants, en/ar layout; it reads and deletes rows with `sqlcmd` in
     the database `GUARDIAN_UI_DB`, default Guardian, of server `.`),
     `car-form.mjs` (car form tabs/sections, plate parts per type, plate display order), `car-traffic-tab.mjs` (the car form's «تردد و پارکینگ»
     tab: parking / entry / notes sections, «فعال» on the details tab, save and edit round trip, en/ar/390 px), `car-park-place-groups.mjs` (the car form's
     park place group picker: add, edit with saved groups ticked, untick, cancel/Escape, the building of each group), `grid-exports.mjs` (Excel/CSV: every filtered row over all
     pages, rendered values, local grid, backend exports), `person-add.mjs` (adding a person on `/persons/new`: every tab
     filled before the save, duplicate number, a part failing after the save, view-only), `person-tabs.mjs` (the person edit page's tabs, photo, device profile, persons grid date filters,
     view-only and mixed-permission users; `GUARDIAN_UI_DB` names the database), `person-picker.mjs` (choosing people on the grid: single/multiple, reopen ticked,
     car type rules, user/access group, reservation, door access report, summary grid without the persons menu; helpers in
     `person-picker-helpers.mjs`), `grid-text-filter-enter.mjs` (text filters and the person search boxes search on Enter, one
     request each; an applied list and a typed text go in one request; operator change, invalid text, clear, local grid, picker,
     cars), `persons-grid.mjs` (persons list: columns, sync, add/edit navigation, filters), `person-contact-tab.mjs` (the person page's
     «اطلاعات تماس» tab and the notes under registration), `check-tree-toolbar.mjs` (a tree's search box and expand
     buttons on one row: the places tree of the access level form; a flat list, the buildings of a user group, has only the box; en/ar/390 px),
     `building-tree-spaces-search.mjs` (the spaces in the buildings tree under their unit / floor, icons, the search box, add-space refresh, a building
     that fails while searching, a change made while searching, en/ar/360 px, view-only user),
     `space-default-access.mjs` (default elevator floors of parking / storage spaces: new, changed by hand, existing, other type, a building
     without an elevator, elevators that cannot be read or come late, en/ar/360 px), `unit-spaces-tab.mjs` (the persons grid's contractor column, the unit form's «فضاهای واحد» tab and the view dialog, the spaces grid's filters on every column),
     `building-tree-add-space.mjs` (add unit / add space on the tree's floor rows, preset building and floor, the bigger unit and
     space dialogs, narrow screens, permissions with the `pw_check_view_4` / `pw_check_edit_4` / `pw_check_none` users),
     `building-tree-space-actions.mjs` (edit / delete on the tree's space rows: edit keeps the access level, a space moved to another
     floor / out of «without a floor» / to the other building, delete with cancel and the space errors, no details anywhere in the
     tree, en/ar/360 px, `pw_check_view_4` / `pw_check_edit_4`),
     `building-order.mjs` / `building-order-space-form.mjs` (alphabetical buildings, floors by number, units by number),
     `edit-title-names.mjs` / `edit-title-names-buildings.mjs` (edit headings carry the object's name),
     `device-type-order.mjs` (the models of the board form and of the reader form on the devices page, both in order, the simple readers last), `menu-cctv-group.mjs`
     (side-menu group «دوربین مدار بسته»: its three pages in order, links, and only the allowed ones for each user; the pages of the hardware group, without
     lists of the ports of the boards), `menu-property-group.mjs` (side-menu groups «ساختمان و ملک» and «اطلاعات پایه»: order of the items, renamed group, links),
     `menu-reservation-group.mjs` (side-menu group «رزرو و عضویت فضاها»: reservation settings, reservations, membership settings, memberships, then the resident pages; links, reload, search order),
     `grid-multiselect-filter.mjs` (how a list filter works: the field says only the number and no column grows, ticks that wait for Enter or «اعمال» and then send one request, ticks that
     Escape or a click outside drops, the X, several columns together, the search box and the arrow keys of a long list, the CSV, a local grid, the yes/no select, en dark / ar / 390 px),
     `grid-record-filters.mjs` (which columns have a list of records: every grid with a building, floor, unit, door, device, camera, recorder, elevator or parking, the local grids and
     the pickers inside a form; the choices against the rows, two choices in one query of ids and their total, lists that cannot be read, and with `GUARDIAN_UI_TEST_PASSWORD` that the menu
     of a page is enough for its lists; it only reads and names the columns that no row fills),
     `calendar-template-form.mjs` (the calendar template form and the calendar form: only the rows scroll at 1366×650 — title, fields, «افزودن بازه» and «ذخیره» stay in view —, a row added is in view, deleting rows down to none, a space template, the pool's 12 rows, en dark / ar / 390 px; and the drop-down height = text box height in those forms, the reservations toolbar and the car form; nothing is saved),
     `contractor-form.mjs` (the contractor form: type drop-down, contracts tab, people tab, detail page, delete refusals, en/dark/ar/narrow,
     permissions — it creates the `pw_ctrf_*` users itself and needs `GUARDIAN_UI_TEST_PASSWORD`),
     `contractor-details-tab.mjs` (the contractor form's «مشخصات» tab: its four sections, two columns, no scroll bar at 1366×650,
     en/ar/390 px), `contract-target-picker.mjs` (the contract form's building drop-down and unit / space grid picker: add with a unit, edit to a
     space, reopen ticked, cancel/Escape, building or kind change clears, required, en/ar/390 px),
     `contract-single-principal.mjs` (one «طرف اصلی» in a rent or owner-use contract, backend 4624: the role leaves the list once
     there is a principal, the hint, the share box only for ownership principals, two principals turned into a rent are stopped
     before the request, the 4624 text, a real rent save and edit, a real purchase with 3 + 3 dang, en dark/ar/390 px; contracts
     numbered «PW-SP-…», removed before and after; `GUARDIAN_UI_DB` names the database, default Guardian),
     `searchable-select-forms.mjs` (the database drop-down: search with letter variants, count, nothing found, keyboard, «none»,
     required in a dialog, RTL alignment, en dark/ar/390 px), `pickers-unified.mjs` (one model for every chooser: an elevator floor's
     units / spaces on the grid picker, the user-group form's trees and people field, the unit form's elevator-floor tree,
     the multi drop-down, one dialog frame, en/ar), `fin-forms.mjs` (the finance forms in titled sections, fa at
     1366×650: headings, sections and field labels in order, the pinned save button, an empty form is not sent, a real save confirmed in
     the DB, the edit-by-id load of cash accounts / billing types / cheques with a slow and a failed read, the preview-then-save forms,
     the months in order; stages by name, helpers in `fin-forms-helpers.mjs`), `fin-forms-languages.mjs` (the same forms in en/dark
     and ar, fa light/dark at 390 px, and the users `pw_fin_view` / `pw_fin_edit` / `pw_fin_none`, which it creates itself and which
     need `GUARDIAN_UI_TEST_PASSWORD`), `money-format.mjs` (money grouped by thousands: the amount box typed / pasted / caret / min /
     required and the numbers it sends — reservation settings, membership plans, the contract instalments —, the finance grids, detail
     pages and the charge plan boxes, the plain reservation / membership tables fed with mocked rows, Excel / CSV holding numbers,
     en dark / ar / 390 px, and view-only / edit / no-menu users — the `permissions` stage needs `GUARDIAN_UI_TEST_PASSWORD` and the
     users of `setup-permission-users.mjs 4 8008`; stages by name; the finance part reads the «PW» data `fin-forms.mjs` leaves),
     `camera-monitoring.mjs` (the camera wall `/camera-monitoring`: pictures that really play, the error tiles — unreachable camera,
     wrong stream path, wrong password, no address —, no automatic retry of a camera that never played, the camera list and its search,
     chosen cameras / columns / hidden list saved in the profile, focus, tile reload, a second viewer, full screen, 390 px and four
     columns, the live server down and restarted, empty and failed lists, en dark / ar / fa dark, permissions; it needs real RTSP sources
     and a live server — the cameras, users and environment variables it expects are listed at the top of the script; with
     `MEDIAMTX_DIR` it runs MediaMTX itself for the down / restart parts),
     `traffic-monitoring.mjs` (the page `/traffic-monitoring` with stored traffics: cards and table against the API, every filter and what it asks
     for, fields and their order, card sizes, number of traffics, all of it kept in the profile, exports, the details window with a photo and a
     movie, API errors, en dark / ar / 390 px) and `traffic-monitoring-live.mjs` (traffics that happen while the page is open: place by time,
     filters, the plate camera and its late picture, opening a door, a cut line and what was missed, a short break, the way without a WebSocket,
     an expired token, the renewal of the sign-in on the open connection — also when the server fails —, the locks of the screen and the tab,
     full screen, leaving and signing out, users with one building / view only / no menu). Both make their traffics through the hardware
     endpoints of the API (`traffic-helpers.mjs`), so run them one after the other and never against a database whose traffics matter; what they
     need (the external application, users, `GUARDIAN_UI_MONITOR_*`) stands at the top of each script, and they name what the data could not cover.
     **Access checks** (who passes which door): `access-level-form.mjs` (the level form: doors, the tree of units and spaces with the
     level each one has now, moving a unit between levels, lists that could not be read, delete refused while in use; the level in the
     unit and space forms, grids and view dialogs; a view-only user), `access-level-places.mjs` (the same level on the floor page, in the
     building tree and in the unit / space grids of the contract form), `access-group-form.mjs` (rules and people of a group, and its elevator
     floors: the tab comes and goes with the levels, hints, floors of a level taken out, an elevator the user does not see, a failed read),
     `elevator.mjs` (the elevator form — floors added, edited in place, always free, removed, a floor typed only in part, every refusal —, the
     list, the elevator page with its floors in order, an elevator in use, a view-only user and one with only that menu),
     `elevator-floor-commands.mjs` (free, lock and normal for one and several floors, an elevator without a door, a failed send),
     `building-door-form.mjs` (the door form: the reader, the elevator and the plate camera chosen on the grid by the usage of the door, the picker on
     a laptop screen, the warning of a standalone board, calendars or master groups, read-only levels tab, every refusal of the backend, lists that fail), `parking.mjs` (parkings
     of several buildings, place groups that choose one of them, every refusal and its text in the delete dialog, a view-only user and one with only the
     parking menus), `doors-page.mjs` (the `/doors` grid: columns,
     filters, exports, add / edit / delete — the reader stays —, a door with traffic, restricted users), `devices-page.mjs` (boards and readers
     in one list, each added, edited and deleted in its own form, the fixed type and building of a saved one, the door a reader reads for, refusals),
     `device-grid-filters.mjs` (the list filters of the devices grid and of the reader picker: type, door, building and floor; two records with one title,
     the lists after a save and a delete, lists that cannot be read, a chosen record that is gone, en dark / ar 390 px, a view-only user),
     `simple-readers.mjs` (the readers of the producer «سایر»: the form with one tab, the grid and its file, the page of a reader, chosen in the door form and in the
     board designer, not offered for a person and not in the results of a sync; a reader that is replaced by a new one with the same serial number, of another type
     and in another building; en dark / ar / 390 px; a view-only user), `board-designer.mjs` (the six elements of the box,
     a licence without elevators and parkings, the fixed kind of a door, its elevator or parking, ports connected to a door added on the same page, a parking door
     on a standalone and on a push board, a new board), `board-designer-terminals.mjs` (Wiegand ports, relays and GPIOs on the board: the line to a door, the
     settings, icons and titles by type, a relay's own time, the arrows of a GPIO without a door, what a door cannot take, a terminal that is freed,
     the ports that the server refuses),
     `board-designer-equipment.mjs` (readers and cameras on the canvas: dropped, linked to a record, connected, moved between doors, one that no door has;
     what the picker offers and why the others cannot be chosen; the elevator of a door; a removed door whose reader, port and number go to other doors), `board-designer-points.mjs` (the hidden points and the ends of the
     lines: drawn from each side to each side, moved along the edge and to the other side of the board, kept after a move, a save, a reload and an undo, the side
     that the page chooses, a touch screen), `board-designer-undo.mjs` (Delete, Ctrl+Z and Ctrl+Y on the items, the settings and the dragged items, with a
     Persian keyboard, in dialogs and the side menu, and after a refused and a finished save, also of a door with ports; the five use `board-designer-helpers.mjs`), `board-door-kinds.mjs` (one kind of
     doors per board: what the server refuses and takes, the usages that the door form offers with the reason of the others, the box of the designer, doors
     that are turned off and on, an older board with both kinds, a licence without elevators), `cameras-page.mjs`
     (the camera form without direction and module, the fixed building of a saved one, the door it reads for, a camera in use), `network-video-recorders.mjs` (the recorders page, its form, a recorder in
     use, the button that sends the lists to the camera service — its answers are simulated —, a view-only user and one without the menu),
     `camera-actions.mjs` (the recorder and channel of a camera, the rules of a camera: the three kinds of events, the seconds of a movie,
     filters, edit, refusals, a camera or door with a rule), `event-details.mjs` (the details window of the five reports with photos, movies,
     the picture of the reader and nothing at all, files that fail, the description, a view-only user; it reads the rows that the database has
     and names what it could not cover), `attendance-pages.mjs` (it only reads: the text filters of the traffic
     and parking reports, the elevators and the parkings against the API, the door, card and reason columns of a refused
     traffic, the device event report), `door-access-report.mjs` (the
     report: contract / group / temporary rows, another moment, filters, a user with only that menu), `person-car-forms.mjs` (no
     access on the person page, the car's «روش شناسایی خودرو»), `user-group-buildings.mjs` (the buildings and persons of each access type of a
     user group, what is sent and stored), `membership-contract-end.mjs` (the warning of a membership that outlives the contract, in both forms), `rsv-buildings.mjs` (reservations and memberships between buildings, the manager's and the resident's
     forms; the saves are answered by the check itself unless `GUARDIAN_UI_REAL_RSV=1`), `temp-access-form.mjs` (the temp access form and grid:
     the counting fields, one door taken by itself, another level, doors that come late, fail or leave the level, filters, a user with only
     that menu), `space-counting-doors.mjs` (the same fields of a space, the view dialog, a plan with a traffic count, the level form that
     would take a counting door away; both use `counting-door-helpers.mjs`). They and `space-default-access.mjs` make and delete
     their own data through the API with **`access-world.mjs`** (`createWorld(tag)`: a board with two doors and their readers, a calendar, two
     levels, a building with units and spaces, elevators, parkings and simple readers on request; an elevator door gets a board of its own), so they run on any backend, at the same time as each
     other, and need no SQL. The restricted users of `doors-page.mjs`, `devices-page.mjs`, `simple-readers.mjs`, `cameras-page.mjs`,
     `network-video-recorders.mjs` and `parking.mjs` come from environment variables (named at the top of each script). Write new checks this way; the
     older ones read and clean the dev database with `sqlcmd` (many of them the one that `GUARDIAN_UI_DB` names, default Guardian). The parts of a check that do not depend on each other run at the same time, each in a
     browser of its own (`browserPart` of `session.mjs`).
     The pickers of readers, cameras, elevators and doors: `equipment-picker-helpers.mjs` (`openPicker`, `findRecord`, `chooseRecords`, …).
     A check that works a database drop-down uses the helpers of
     `searchable-select.mjs` (`chooseOption`, `optionTexts`, `selectedValue`, `waitForOptions`, `isValid`, ...) — Playwright's
     `selectOption` only works on a native select.
     Permission users come from `setup-permission-users.mjs <menuCode>` (`pw_view_<code>`, `pw_edit_<code>`, `pw_none`).
   - sqlcmd prints some Persian `nvarchar` columns as `?`; read titles for assertions from the API instead.
   - Credentials come from env vars `GUARDIAN_UI_USER` / `GUARDIAN_UI_PASSWORD` (optional `GUARDIAN_UI_URL`, default
     `https://localhost:5173`) — never write them into a committed file. Ask the user if they are not known in the session.
   - Write a check script per change in `tools/ui-check/` (as a file, not a bash heredoc). Screenshots go to
     `tools/ui-check/out/` (git-ignored) — open them and look at them. Wait for the relevant API response
     (`page.waitForResponse`) before reading a grid; it renders a placeholder row first. Navigate with `waitUntil: 'commit'`.
   - The dev server must be running (`npm run dev`, in the background) and the page opened on `https://localhost:5173`
     (that origin is in the backend's CORS list; `127.0.0.1` is not). It follows every change of a file (see Commands). Run the checks on it and
     not only on a build: StrictMode is on there, and it shows faults that a build hides.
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
7. Report what was tested and the results, including failures found and fixed.
8. **Clean up after every request (user rule).** Once the request is done, delete the test data you put in the dev DB (the `PW …`
   rows your check scripts and fixtures created, the users/groups they made — finance documents are posted and cannot be deleted
   from the app, so remove them with SQL in FK order, children first) and the temp files you no longer need (scratchpad scripts and
   logs, `tools/ui-check/out/` screenshots, `dist/`, exported files). Keep only what the user asked you to add (e.g. the permission
   users/groups and the `sample_*` seed); if you are unsure whether a row was asked for, leave it and ask. Say in the report what
   was removed. `tools/ui-check/cleanup-pw-data.sql` does the DB part for every row marked «PW» (it follows the foreign keys, deals with
   the `core.Person` delete that SQL Server cannot plan, and has a dry-run mode — see its header); uploaded test images are then
   removed from the backend's attachments and Temp folders. Add a line to that script when a check starts to create a new kind of «PW …» record.

## Working rules

- Before writing a new service function, helper, dialog or picker, search `api/`, `components/`, `utils/` for an existing one
  (e.g. `PartyPickerField`, `MultiSelectDropdown`, `ConfirmDialog`, `GridView`, `reportExport`, `extractErrorCodes`) and follow the
  closest existing module as the template.
- Keep `TODO.md` current when a module's state or a known gap changes (it holds state, not history; history is `git log`).
- Git: commit only when asked, one commit per piece of work; main branch is `master`. Never add the untracked
  `تغییرات شاخهٔ Reserve(2).html` reference file, never commit `.env`.
  **The text of every commit is in Persian and lists everything done in that piece of work** (user rule): a short title line, then a
  bullet list of each change (code, check scripts, i18n, docs) and what was verified; pass it with `git commit -F <utf-8 file>`.
- After every request: delete the test data you inserted and the temp files you no longer need (Verify step 8).
- After a change: `npm run build` and `npm run lint` must pass.
