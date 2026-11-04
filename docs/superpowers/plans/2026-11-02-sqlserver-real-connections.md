# SQL Server and Azure SQL Real Connections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make direct SQL Server/Azure connection discovery, authentication, selected reads and repeat refresh reliable, and prove the complete workflow against an isolated real SQL Server database.

**Architecture:** Extend the shipped direct SQL form and Windows bridge. Own each catalog lookup by window, lookup identity and generation; preserve the existing complete-snapshot boundary. Reuse existing ODBC Driver 17 and the local SQL engine for isolated tests without installing software or accessing BarTender's user databases.

**Tech Stack:** Electron 31, existing System.Data.Odbc bridge, installed SQL Server 15 at localhost\BARTENDER, Node/JSDOM and isolated Electron tests. No new runtime dependency.

**Spec:** docs/superpowers/specs/2026-10-31-database-real-connections-design.md, approved by the user. Preserved execution method: implement inline in this chat, one independent final reviewer.

## Global Constraints

- Installed floor is v0.1418 / 1.0.418 at D:/Projects/QLabel/Q Label.exe. Recheck before release and preserve concurrent updates; source is D:/Projects/QLabel-db-source.
- Existing 21 choices stay present; retired Google Sheets/Excel Online stay excluded. Other vendors, advanced native file options, SAP IDoc and QuickBooks remain approved future deliveries.
- User explicitly chose an isolated test database on 2026-11-02. Use a uniquely named database created only by the fixture. Never read/write/drop existing BarTender databases, change logins/authentication mode/server configuration, restart services or install drivers.
- Credentials remain private session data; labels/named connections/logs/command lines contain no passwords, tokens or connection strings. No encrypted-secret storage feature is introduced in this delivery.
- Preview stays bounded to 50 rows. Finish reads complete explicitly selected tables, maximum10,000 rows/table and aggregate32MiB. Refresh errors/cancel preserve document, bindings, Undo and Redo.
- No claim of Azure live authentication without an actual endpoint. Native pixel parity remains unverified because the user's recovery session is preserved.
- Full npm run test:basic and UNIT_TEST_BASIC inventory updates at every task. Main/preload/bridge changes prepare separately and switch only after save/close.

## Evidence and prerequisites

REA checkout morluto/rea, revision9341b116efddefc2bcdd8208d27d6e4ea78cc507; connected MCP catalog has no REA operation. Existing CLI6.7.0 fallback, inspect-analysis-view input schema checked (inputJson). Read current README, installed REA skill/recovery guide and managed-members contracts. No setup or installation.

Requeried sql-table-methods-request.json using the existing launcher; next-sql-view-20261102.json and next-sql-matched-findings-20261102.json are under D:/QLabel-agent-work/db-usability-20261031. Evidence ev_7ca1aa381b7918cc572ea216042d65479a68b2796cce5800a7200ed15b81df3e. Configuration DLL SHA25658a455d3e46cbbfbcd71c0ce0a1ac6d9a87e66297d67fbacfd964bf75ab4cf56 and Core DLL8b0cd26a076aa21e543236f4f401c7f7370fb1166fe8c06116b37cc247180e80 rechecked.

Matched native OnConnectionPanelPropertyChanged calls IsConnectionProperty, invalidates IsTransitionValid, calls ShouldStartLookup/StartDatabaseLookup and updates navigation. TestConnection calls DbSchemaEngine.TestConnection. Mapping: changing native form values invalidates old lookup results; connectivity validation precedes selected schema/read. Exact debounce duration and native credential encryption are unknown; choose250ms debounce as a Q LABEL choice and do not reconstruct an unknown credential store.

Current read-only probe: existing ODBC17 connects to localhost\BARTENDER/master and executes SELECT1, server15.00.2000. No user database read, no database creation/modification. Local PostgreSQL18 service is running but no matching ODBC driver is installed; it remains a separate vendor task, not an SQL Server test substitute.

Transport review also found Driver18 forces TrustServerCertificate=yes today. Microsoft documents that this bypasses server certificate validation. Preserve driver defaults unless the user explicitly chooses a connection-specific override; do not silently bypass validation. Source: https://learn.microsoft.com/en-us/sql/connect/odbc/major-version-differences . This transport policy is a Q LABEL driver-compatibility correction, not recovered native BarTender TLS UI.

## Review Focus

- Typing/clearing server or changing authentication during lookup must never publish the previous catalog or make Next valid from stale state. Task1 tests.
- Cancel/close/reopen and foreign window requests must abort only their own helper and ignore late results. Task1 tests.
- A saved connection that prompts for credentials must request both necessary identity and password while retaining the prior snapshot on Cancel. Task2 tests.
- Driver17/18 defaults and explicit TLS options must be projected safely, without inventing flags or globally changing certificate policy. Task2 tests.
- A missing column/table, persistence failure or mixed-schema joined label must retain every old selected table and binding. Task3 real fixture plus existing regressions.

## Task 1: Own catalog lookups and invalidate changed inputs

**Files:** create lib/database/catalog-lookups.js and test/database-catalog-lookups.test.js; modify gui/database-ipc.js, gui/preload.js, gui/database-native-flow.js; extend test/database-native-flow.test.js and test/database-ipc.test.js.

**Interfaces:** listDatabases({lookupId,generation,typeId,config}) returns existing ok/data shape plus lookupId/generation for new callers. cancelLookup({lookupId}) affects only the sender. Legacy listDatabases({typeId,config}) remains a one-shot compatible call. Backend owns AbortController per window and lookupId; generation advance cancels prior owned helper. Maximum8 lookups/window and15-second deadline. Config/passwords are never returned.

- [ ] Write RED tests for slow A followed by B, clearing server while A is pending, auth changes, detached form, owner destruction, foreign sender, unsupported type and sanitized errors. Pending lookup must not disable manually entering a database name.
- [ ] Run node --test test/database-catalog-lookups.test.js test/database-native-flow.test.js test/database-ipc.test.js; verify intended RED cases.
- [ ] Implement shared owner-safe lookup controller and additive cancellation route; propagate signal to listSqlServerCatalog and use the existing owned PowerShell process cancellation.
- [ ] Debounce lookup250ms after connection-property changes; invalidate immediately, preserve manually typed database name, ignore stale/detached callbacks and dispose lookup ownership on form closure. Keep source/table snapshot session separate.
- [ ] Verify targeted tests, document inventory/checklist, run npm run test:basic and commit.

## Task 2: Reliable credential refresh and explicit driver transport policy

**Files:** modify gui/database-native-flow.js, gui/database-manager.js, lib/database/windows-provider.js, scripts/database-windows-connection.ps1; extend test/database-native-flow.test.js, test/database-manager.test.js, test/database-server-dsn.test.js and test/print-regressions.test.js only if shared connection code affects printing (otherwise record unaffected boundary).

**Interfaces:** public config retains server/database/driver/integratedSecurity and public username when appropriate, plus promptCredentials/requiresPassword indicators. Private config adds entered username/password only for that attempt. Optional advanced transport settings encrypt:'driver-default'|'yes'|'no', trustServerCertificate:boolean defaultfalse; missing values preserve driver defaults. No credential vault or automatic password serialization.

- [ ] Write RED tests for saved prompt-mode refresh lacking username, Windows auth skipping prompts, password cleared on success/error/cancel, public projection, failed save retaining history and wrong-auth errors containing no credentials.
- [ ] Write RED bridge tests for Driver17/18 default projection and explicitly selected TLS overrides; arbitrary option strings rejected. No automatic TrustServerCertificate=yes and no automatic downgrade after an ambiguous failure.
- [ ] Run named unit tests and verify missing behavior fails.
- [ ] Implement necessary credential prompt fields and private attempt lifecycle, retaining existing public connection settings. Clearly state that passwords are requested again; do not imply a password is stored in the label.
- [ ] Implement allowlisted connection-specific transport options. Advanced TLS controls are Q LABEL settings; do not claim native geometry or recovered BarTender values. Existing connection-string builder continues quoting values and stdin transport.
- [ ] Verify units, update checklist/inventory, run full basic suite and commit.

## Task 3: Real isolated SQL workflow, review and stable release

**Files:** create test/database-sqlserver-runtime.js; extend test/database-lazy-flow-runtime.js if shared harness helps; add docs/rea/database-sqlserver-2026-11-02.md; update checklist and release metadata at delivery.

**Interfaces:** fixture creates QLABEL_TEST_<32hex> on localhost\BARTENDER using Windows auth; two schemas contain same-named Products tables plus an auxiliary join table. Bind Thai NVARCHAR, leading-zero NVARCHAR code, blank values, decimal/date values. Never enumerate/read user tables or databases. Test cleanup may drop only the database whose exact generated name, creation flag and owner fixture record match; on permission failure report unavailable, do not install or elevate.

- [ ] Write fixture assertions for metadata-only schema, distinct schema IDs, bounded preview, one-table Finish, explicitly selected multi-table snapshot/join, real source update refresh and save/reopen.
- [ ] Verify missing table/column, timeout/cancel and failed persistence retain prior document/snapshot/history. Verify print-data range/copies/order without sending a printer job.
- [ ] Execute fixture through production Electron UI/IPC/ODBC. Create only the uniquely owned test database; validate all identifiers before CREATE/DROP. Run only self-created tables and drop only that database in finally. If create permission unavailable retain unit coverage and report exact prerequisite.
- [ ] Label actual Windows-auth SQL Server pass separately from SQL-auth/Azure unavailable endpoints; one intentionally invalid fixture identity may verify classified failure, never retry a real user login.
- [ ] Capture normal/compact wizard with visible status, editable database, selection and footer. Native recovery session remains untouched.
- [ ] Run full npm run test:basic. Request one independent final review; fix Important/Critical in one TDD pass and rerun full basic. Preserve unresolved vendor matrix explicitly.
- [ ] Recheck current installed version/source hashes, integrate concurrent changes, increment current display version once and synchronize package lock/Thai CHANGELOG. Prepare/verify separate build before requesting save/close; switch stable path and verify shortcuts/association/version.

## Self-review and execution gate

The approved spec's per-type native semantics, fewer repeated inputs, complete snapshot boundary, secret exclusion, stable install and real integration checks are covered above. Later vendors/cloud/file-option groups remain in the parent project. Interfaces preserve legacy callers and use a separate catalog lookup identity rather than overloading record sessions. User already chose inline execution; review this new plan before product implementation under writing-plans. No source behavior changed by this planning/evidence task.
