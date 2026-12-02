# Text/CSV Encoding Guidance Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline with TDD and one fresh final reviewer; preserve the user's earlier execution choice.

**Goal:** Reduce manual format setup with safe BOM-based Auto encoding and relevant-only Text format controls.

**Architecture:** Add a text-only decoder, use existing classified provider errors, and reuse current wizard importOptions/epoch/provider sessions. No new IPC or dependency. Rebuild the existing browser bundle.

**Tech Stack:** Node TextDecoder, existing Electron/esbuild/node:test/JSDOM and own file fixtures.

**Spec:** `docs/superpowers/specs/2026-11-04-text-encoding-guidance-design.md`; delivery2 of the user-selected Text/CSV breakdown.

## Global constraints

- Auto means UTF8/UTF16 BOM or strict UTF8; never an arbitrary legacy encoding guess.
- Existing saved/manual encoding choices remain authoritative; Auto policy persists across refresh.
- Only Text/CSV decode defaults change. Existing other formats, parser grammar, data correctness and limits remain.
- No new dependency/driver, extra file-sniff IPC, color feature, user-profile fixture or printer dispatch.
- Preserve current unrelated dirty work. No commit/push. Allocate displayed/SemVer release from current metadata and run the whole basic suite, accurately reporting inherited failures.

## Review focus

1. UTF32 prefixes must not be mistaken for UTF16; bounded BOM access respects Uint8Array offsets.
2. BOMless legacy bytes fail Auto and can recover via manual selection with one chooser.
3. Explicit selection is never overwritten by a BOM; existing UTF8/manual connections retain their option.
4. Hide irrelevant width/delimiter controls without discarding values, including Back/Next and errors.
5. Errors remain static/sanitized across session IPC; current source and generated bundle agree.

## Task1: decode policy, relevant controls and full-app acceptance

**Files:** create `lib/database/text-encoding.js`, `test/database-text-encoding.test.js`; modify `lib/database-import.js`, `lib/database/provider-error.js`, `gui/database-setup.js`, `test/database-text-retry.test.js`, own Text runtime/helper; regenerate `gui/database-import.bundle.js`; update checklist/Thai release/QA docs.

**Interfaces:** `decodeText(bytes,encoding='auto') -> string` consumes a Buffer/Uint8Array. `importFile('text',bytes,options)` keeps the existing table contract. Existing `importOptions.encoding` persists `auto` or the exact manual choice; width/delimiter state stays in existing controls.

- [x] Add RED BOM/UTF8/manual/invalid/UTF32/bundle/error-boundary tests and wizard defaults/help/visibility/state tests.
- [x] Implement minimal text-only decoder and classified static errors; integrate Auto/default/manual choices and relevant format controls. Rebuild bundle and run focused tests.
- [x] Extend own real-file Electron flow for BOM Auto, manual override/retry, saved options and refreshed BOM source; check normal/compact help/controls/footer. Preserve delivery1 and choose-once checks. Review's preselection draft gap reproduced RED then fixed; focused156/156 and post-fix runtime PASS.
- [x] One fresh independent review; fix material findings with RED→GREEN once. Update version/lock/Thai changelog/checklist/QA and run full basic suite with failed-name comparison. Preselection draft finding fixed; focused156/156 and actual Electron PASS. Final whole suite1838 tests1741 pass97 fail0 skip, three legacy stages PASS, no new failed names against baseline; no global green claim.
- [x] Safely activate current source app after saved/closed confirmation when main-process cached parser needs restart; verify package/owned hashes/window. User saved/closed, fresh Q Label0.1787 verified; leave deliveries3–4 pending.

## Self-review

Scope is the previously requested delivery2. Actual detected-encoding metadata UI and new dialects are not promised. UTF32 is explicitly rejected, not converted. Existing scalar result shape and session ownership remain. Source app policy and known unrelated whole-suite failures are carried forward without restoring old program folders.
