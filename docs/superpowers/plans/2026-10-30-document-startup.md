# Fast project opening

User approved the eight-step implementation in chat on 2026-10-30. Source remains D:/Projects/QLabel/source; deployment remains one stable installed application.

1. Instrument process startup, renderer bootstrap, file read, first document paint and editor readiness. Establish isolated small/heavy file and warm-open baselines. Preserve fixture hashes.
2. Audit shell association and single-instance delivery, including cold/warm/missing/corrupt files. Repair handoff races; test before changing implementation.
3. Separate critical editor chrome from optional scripts. Load only required code before document display; load optional capabilities on demand, preserving their entry points.
4. Overlap independent I/O and keep printer enumeration/template catalog/history out of the document's critical path.
5. Render actual document content before revealing the window; retain complete geometry/data and zoom 77%. Load required geometry providers before first paint.
6. Yield between optional work units; avoid blocking rendering with optional catalog/database construction. Cache shared immutable data and in-flight requests only where invalidation is defined.
7. Verify absence of Home/skeleton and document-ready presentation, including window reveal failure fallback.
8. Run focused unit, isolated Electron correctness/performance, whole basic suite, code review and before/after measurements. Fix failures, update release/docs/checklist and deploy matching source. Main/preload update requires a safe app close before switch.

Decisions: execute inline with independent baseline test repairs delegated under dispatching-parallel-agents. No main-branch reset or destructive source move; preserve pre-existing uncommitted work. REA evidence cannot establish Canva/BarTender timing; measurements are Q LABEL evidence only. Do not promise zero I/O.

## Progress

- Initial inspection: current script loader starts 80+ optional scripts serially; full init waits for them even when file data is ready. Previous runtime had no diagnostic on timeout. Baseline full suite: 1393/1451 passed, 58 failures, legacy stages passed.
- Tasks1–7 implemented and runtime-verified on isolated profiles. Original launch state race reproduced RED→GREEN; printer initialization no longer dirties clean documents; repeated artwork rebuilding and duplicate QR/DM IPC requests removed; lazy catalog loads share a flight and retry errors.
- Ruling: retain the existing source checkout/feature branch and user's uncommitted edits rather than create a clean worktree that omits their current application. Changes were scoped against the installed v1.370 files; no reset or mixed historical commit was made.
- Fresh reviewer identified maximized/focus reveal bypasses, lazy Symbol selection-index shift and inaccurate readiness milestones. Each was corrected; maximized visibility and selected custom symbol identity have executable regressions plus real Electron evidence.
- Task8: release runtime small/150 mixed object documents, distinct warm opens, missing/corrupt paths and unchanged hashes pass. Tool menus/Normal Wrapped click+drag/Symbol modal runtime also passes. Full integrated basic suite and installed shell-opening verification in progress.

- Task8 complete2026-10-31:1459/1459 full basic tests green, legacy3/3, native installed shell cold/warm open verified, ten source/install hashes match and user file hash unchanged. Current stable app v1.371 remains open at editor.
