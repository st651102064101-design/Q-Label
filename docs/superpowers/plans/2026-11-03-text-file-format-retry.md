# Text/CSV Choose-Once Format Retry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this approved plan task-by-task. Steps use checkbox syntax.

**Goal:** Select a Text/CSV file once and recover from encoding/header/fixed-width configuration errors by changing options, without reopening the file picker or changing the label prematurely.

**Architecture:** Separate owner-approved file selection from parsing through one additive IPC operation. Reuse the existing wizard epoch, provider sessions and staged table-selection boundary. Keep public file/options identity in the existing wizard draft; no new parallel session controller.

**Tech Stack:** Existing Electron/preload/Node parser, JSDOM and actual local-file Electron fixtures. No new dependency, driver or server installation.

**Spec:** Approved `docs/superpowers/specs/2026-10-31-database-real-connections-design.md`, especially5.2 and8. Execution method already chosen: implement inline in this chat, one fresh independent final reviewer. This new plan requires user review under writing-plans before product implementation.

**Native evidence:** `docs/rea/database-text-file-retry-2026-11-03.md`, matched installed Configuration DLL, Evidence ev_013d87878399d1cdb41effe4732e21e6008c122acb73240b1af2557d2132952d. Encoding setters reanalyse the same connection PathName and restore format/preview controls. Exact native defaults and timing remain unknown.

## Constraints and interfaces

- Current installed floor is display0.1576 / SemVer1.0.428; recheck at release. Preserve concurrent work and the stable executable path.
- Add `database-select-file`, exposed as `zebra.database.selectFile({typeId})`. Accept only registered file-capable catalog types, use their existing extension filters and prerequisite validation. Return `{ok:true,filePath,fileName}` only to the selecting window; cancelled selection returns `{ok:false,canceled:true}`. No parse/schema/read/session allocation during selection. Register the existing owner/type/path approval before returning; other windows gain no access. Invalid types, errors and destroyed senders remain sanitized.
- Existing `database.pick` remains compatible. This delivery uses the new operation only in Text file setup; other file/vendor workflows retain their existing behavior.
- Add `async function selectTextFile()` inside `gui/database-setup.js`. Capture the current epoch/type before selection. Cancel preserves the existing staged source/preview/options. A genuinely selected replacement invalidates/releases the old stage, records filePath/fileName/nativeFile and current importOptions before inspection, then uses the existing metadata pipeline. Closed/stale callbacks cannot replace current state.
- `importOptions()` retains its current encoding/delimiter/header/width schema. Persist current options before every attempted text inspection, including failed attempts. Failed parsing retains the chosen source/options and no valid old-source fields; Next/Finish remain disabled until a successful current preview.
- Existing encodings and delimiter choices remain. No silent fallback from invalid UTF8 to an arbitrary legacy encoding; no custom delimiter/parser redesign. Finish/refresh/save/reopen continue through complete selected snapshots and existing atomic persistence contracts.
- No label/document/binding/history mutation before Finish; cancellation/failure retains the label. Never read arbitrary unapproved paths, log file contents or transmit fixture data.

## Review focus

1. Initial invalid UTF8/duplicate header/missing widths must be recoverable with exactly one file-picker invocation.
2. Cancelling a replacement picker must preserve the prior valid preview; selecting an invalid replacement must not leave old fields available for Finish.
3. Rapid option changes and closing/reopening must ignore prior parse results and dispose only their own sessions.
4. Saved source options must survive Back/Next, Finish, disk reopen and refresh; Thai text/leading zeros/blank values stay unchanged.
5. The new selection route must not grant foreign windows path access or remove legacy pick/preload routes.

## Task1: Owner-approved selection and recoverable text draft

Files: `gui/database-ipc.js`, `gui/preload.js`, `gui/database-setup.js`; extend `test/database-ipc.test.js`, `test/database-preload-contract.test.js`, `test/database-setup.test.js` and `test/database-table-selection.test.js`; create focused `test/database-text-retry.test.js` for the full production-wizard cases.

- [ ] Write RED IPC tests: selecting a file never calls registry.open/inspect/read; selecting sender alone is approved; cancel/invalid type/destroyed sender do not grant access; existing pick routes unchanged.
- [ ] Write RED production-wizard tests for Windows874 bytes initially failing UTF8 then succeeding after encoding change with picker count1; duplicate headers then headers=false; fixed-width file then valid widths. Assert chosen path/options, correct rows and unchanged editing/bindings/history before Finish.
- [ ] Add RED cancellation/replacement/late-result cases from Review Focus2–3. Verify invalid replacement clears valid stage and controls while retaining the newly selected identity for retry.
- [ ] Implement the additive selection route/preload and `selectTextFile()` lifecycle using existing epoch/session disposal. Keep option controls editable and errors visible on failure. Existing Back/Next state and manual file fallback remain compatible.
- [ ] Run focused IPC/preload/wizard regressions, update `UNIT_TEST_BASIC.md`, run full `npm run test:basic`, and commit the independently testable behavior.

## Task2: Real files, full-app acceptance and stable delivery

Files: create `test/database-text-retry-runtime.js` and `test/helpers/database-text-fixture.js`; add task evidence/checklist and release metadata only at delivery.

- [ ] Use an isolated appData/Documents/Desktop profile and suppress only global file-association registration. Create own UTF8, Windows874 (explicit fixture bytes, no added encoding dependency) and fixed-width fixtures with Thai, leading zeros, blank fields and quoted delimiters/newlines. Existing parser semantics remain authoritative.
- [ ] Through actual production Electron picker/IPC/parser, choose once, observe initial parse error, change options, preview, Finish, create print-data records/copies without sending a printer job, save/reopen, modify the owned source and refresh.
- [ ] Verify replacement-picker Cancel, malformed/deleted source, rapid settings changes and dialog close preserve prior document/snapshot/history. Picker count is asserted, not inferred from a screenshot.
- [ ] Capture normal1000×800 and compact900×600 layouts; error/options/preview/footer must be accessible. Report native geometry and physical printing as unverified where applicable.
- [ ] Run full basic suite, request one fresh independent final review; fix Important/Critical once with RED→GREEN and full suite. Keep unrelated vendor/SAP/QuickBooks scope explicit.
- [ ] Recheck current installed version and hashes, merge concurrent changes, increment display/SemVer consistently, add Thai CHANGELOG, prepare separately. Ask save/close only when verified ready if main/preload changes require it; switch stable path and verify version/hash/shortcut/association. Preserve source and user documents.

## Self-review

This slice implements a concrete failure-recovery/repeated-selection gap under the approved file workflow, using existing provider ownership and complete-snapshot contracts. It does not add a new parser dialect, change native defaults without evidence, declare missing vendor drivers resolved or change the chosen execution method. Advanced file/vendor behavior remains in the parent project. No product implementation has started for this plan.
