# Text/CSV choose-once retry — 2026-11-04

Text retry was added at display v0.1784 / package1.0.512. Other current UI work may increment the source version afterward. The application now runs from `D:/Projects/QLabel/source` through Electron; the former standalone installation and isolated worktree were moved/removed by workspace cleanup. The previous AGENTS.md rules were explicitly revoked by the user. This delivery therefore uses the current source and its CLAUDE.md rules, without reviving or overwriting the old complete program.

## Delivered scope

- Additive owner-scoped `database-select-file` IPC and preload method.
- Text wizard records the chosen file before parsing. Encoding/header/fixed-width changes retry that file without reopening the chooser.
- Keep selected file identity/options after errors and show actionable settings guidance. Cancel replacement retains the valid preview; invalid replacement cannot finish using stale fields.
- Existing epoch/session lifecycle rejects late or closed-dialog responses. Finish/save/reopen/refresh retain complete records and prior data on source failures.

Only `gui/database-ipc.js`, `gui/database-setup.js`, `gui/preload.js` and their tests are merged into current application code. Current text editing, color removal, preview and layout edits are preserved. The broader integration repairs in the archived worktree are not copied over these newer UI files.

## Verification

`node --test test/database-text-retry.test.js test/database-ipc.test.js test/database-preload-contract.test.js test/database-setup.test.js test/database-registry.test.js`: **75/75**, no failed/skipped checks. Log `D:/QLabel-agent-work/db-usability-20261031/text-current-source-focused.log`.

`electron test/database-text-retry-runtime.js`, current application root, isolated profile and own temporary input files: **PASS**, repeated after the release update. Log `text-v1784-runtime.log` in that same evidence directory. Actual renderer/preload/IPC/provider/parser/filesystem/save/reopen/refresh paths are exercised. The OS picker response is controlled and counted; the native picker UI is not physically automated. Thai Windows874, leading zeros, blanks, quoted delimiters/newlines, header/fixed-width retry, replacement Cancel, invalid files, stale responses, complete snapshots and print-data copies are checked. Normal1000×800 and compact900×600 options/preview/footer geometry passed; the compact capture was inspected at `text-current-v1784-compact.png`. No real printer job is sent.

Before Text changes, the current source's existing basic report recorded1789 tests:1684 passed,104 failed,1 skipped; three legacy stages passed, and one unrelated test was missing from the inventory. Its report/output were preserved as `text-current-source-baseline.json` and `.log`. A fresh `npm run test:basic` follows this change; its actual result and comparison are recorded below when complete. Focused/runtime success is not a claim that this current source's whole suite passes.

The earlier isolated branch passed1783/1783 plus three legacy stages before workspace cleanup. That result belongs to the earlier isolated snapshot, not this independently changing current source.

## Review and limits

The Text-only production change previously received a fresh independent review without findings. Current three-way merge input/output/hashes are retained at `D:/QLabel-agent-work/db-usability-20261031/text-source-current-release/manifest.json`; current production output retains the reviewed behavior.

Matched native TextFileFormatPageViewModel evidence informed the retry workflow in the approved plan; exact native defaults, pixels, timing and error wording are not established. Other database vendors and advanced formats remain parent-project work. The new main/preload route becomes active on the next application launch. Save user work before restarting the active source application.

## Final result and activation

The fresh full basic run completed: **1796 tests,1698 passed,98 failed,0 skipped**, with all three legacy stages passing and no missing inventory. Report: `test/basic-unit-result.json`; preserved comparison: `D:/QLabel-agent-work/db-usability-20261031/text-current-source-comparison.json`. The runner captured release0.1784; independent current UI work advanced package metadata to0.1785 during verification. This remains a failing whole-suite result, not a clean global release claim.

The failed-name comparison against the preserved baseline has one additional case: real ACE Access fixture creation exceeded its20-second setup deadline, with empty stderr. A focused rerun of `node --test test/access-database.test.js` passed3/3, including the real generated Access database, in about2.5 seconds (`text-current-access-recheck.log`). No implementation or timeout was changed to obtain that result. Other remaining failed names were already present in the baseline; the Text-focused75/75 and repeated actual Electron acceptance passed. Concurrent UI work also resolved several existing color-control cases, so the reduced failure count is not attributed solely to Text retry.

The user confirmed saving and closing all Q LABEL windows. The current source application was then reopened with its own `node_modules/electron/dist/electron.exe`, working directory `D:/Projects/QLabel/source`. A normal visible process and window title **Q Label (0.1785)** were verified. Package1.0.513 and lock metadata matched. All three merged production module hashes still matched the verified Text candidate. This activates the new main/preload route; no old standalone program, obsolete installer, full archived source tree or unrelated renderer files were restored. No commit or push was performed.
