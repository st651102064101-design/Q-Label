# Text/CSV Correctness Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline, with TDD and one fresh final reviewer. User chose inline execution earlier and explicitly selected Text/CSV for this first incremental follow-up.

**Goal:** Correct automatic delimiter detection and retain explicit empty CSV records through the existing import-to-print pipeline.

**Architecture:** Keep `parseText(text, options)` and its existing option/result contracts. Read automatic delimiter candidates from the first nonblank logical record, then keep a record when it contains CSV syntax even if all decoded values are empty. Rebuild the existing browser bundle from source.

**Tech Stack:** Existing Node/Electron, esbuild, node:test and own temporary fixtures. No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-04-text-csv-correctness-design.md`; the original approved general database design. This is a corrective slice inside the existing file-format scope, not a new connection architecture or dialect.

## Global constraints

- Existing comma/semicolon/tab/pipe choices and manual delimiter override remain.
- Empty physical lines with no quoted field or delimiter continue to be ignored; explicit empty records survive.
- No guessing a legacy encoding, changing fixed-width trimming, changing parser limits, adding color controls or restoring unrelated archived files.
- No commit/push. Source app is `D:/Projects/QLabel/source`. Preserve other ongoing edits and allocate version from current metadata at release.
- Run the full basic suite and compare inherited failures; current source already has failures, so focused success cannot be called a clean whole-suite result.

## Review focus

1. Quoted CR/LF and escaped quotes must not terminate delimiter inspection early.
2. A quoted delimiter inside a single-column file must not create extra fields.
3. Explicit empty records, trailing empty cells and meaningful spaces must survive without adding a phantom final row.
4. Manual delimiter choice and existing malformed/reserved-header rejections must remain authoritative.
5. Main-process parser and renderer bundle must produce identical records; saved connections and print-data copies must retain all records.

## Task1: parser, generated renderer and real-file acceptance

**Files:** Modify `lib/database-import.js` and the necessary `typed()` conversion in `gui/database-engine.js`; regenerate `gui/database-import.bundle.js`; create `test/database-text-correctness.test.js`; extend existing owned text runtime fixture; update checklist/Thai changelog/release metadata and QA report.

**Interfaces:** consume `parseText(text,{delimiter,headers})`, `importFile('text',bytes,options)`, production provider sessions, `createSources`, `printTemplate` and `preparePrintJob`. Return unchanged `{columns,rows}` contracts; do not introduce a second provider/session lifecycle.

- [x] Write regression tests for leading blank lines, multiline quoted headers, quoted delimiter-only header, escaped quotes, explicit empty and whitespace-only records, separator-only records, all four delimiters, manual override and final-newline behavior. Run them and observe the intended failures.
- [x] Make the minimal parser repair. Rebuild the existing browser bundle and assert source/bundle parity with the same fixture expectations; keep malformed/reserved-header/extra-field rejections.
- [x] Exercise own real temporary file through actual provider sessions and full snapshot, then prepared print-data copies with blank records; no hardware dispatch. Extend isolated Electron flow to preview/Finish/save/reopen/refresh the corrected records. Actual save/reopen revealed a necessary query-layer empty-Text-to-NULL conversion repair; direct RED→GREEN query tests distinguish Text, real NULL and numeric blanks.
- [x] Run focused existing database/Text tests and isolated Electron acceptance. Request one fresh review of only this slice; resolve material findings once with RED→GREEN. Result139/139, actual Electron PASS; no Critical/Important findings, shared query scope clarification documented.
- [x] Update version/lock/Thai changelog/checklist; run `npm run test:basic`, preserve its real result and compare baseline failing names. Document remaining whole-suite failures accurately. Result1820 tests1722 pass98 fail0 skip, three legacy stages PASS; unrelated current source/style assertion and inherited failures remain explicit.
- [x] Confirm the source app is safely ready to use the updated main-process parser; do not restart over unsaved user work. Preserve branch without commit/push under current CLAUDE.md. User saved/closed; fresh visible Q Label0.1786 process verified; owned tested bytes unchanged.

## Self-review and rulings

The old choose-once plan's no-parser-redesign constraint remains: this fixes existing Auto mode/data-loss defects without a new dialect or fallback. The prior AGENTS.md instructions were revoked by the user; current CLAUDE.md acknowledges known baseline failures. Do not import unrelated archived fixes merely to turn this source's whole suite green. Later delivery2–4 are explicitly deferred; only delivery1 is being implemented now.
