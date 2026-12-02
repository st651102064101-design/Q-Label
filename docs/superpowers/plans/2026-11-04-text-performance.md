# Text/CSV delivery3 — measured parser performance

User requested continuing delivery3 of the existing four-stage Text roadmap. Implement inline with TDD and one fresh final reviewer; no commit/push. Current source app, preserve all existing parser choices, encoding policy, UI and data preservation. No new dependencies or increased limits.

## Measurement and selected scope

Own10,000-row/15,150,014-byte CSV exposed high allocation from `cell += character`: about471MiB incremental heap in an isolated Node parse. Own200,000-row/7MB input was fully accumulated/mapped before reporting the existing10,000-record limit. These observations justify span-based field accumulation and early count rejection, rather than raising the20MiB/10000-row limits or promising streaming/unlimited import.

## Task1 — bounded performance repair

- [x] Measure current valid small/wide and excess-row fixtures in isolated processes; retain before source and reports.
- [x] Add tests preserving long quoted/unquoted values, generated CSV data for all four delimiters, and early rejection before malformed trailing content. Observe the early-limit test failing first.
- [x] Replace per-character accumulation with contiguous slices; retain escaping/whitespace/EOF grammar. Reject at first excess logical record; header and ignored blank physical lines do not consume a data-row slot. Rebuild bundle and run existing correctness/encoding tests.
- [x] Measure repeated before/after processes and actual file/provider preview/materialize; verify exact records and required fresh reads. Repeat isolated Electron acceptance.
- [ ] One fresh independent review, one TDD fix pass if needed; update checklist/Thai changelog/version, run whole basic suite with baseline comparison. Report parse heap deltas separately from whole-app/peak memory.
- [ ] Activate safely after saved/closed confirmation if cached main parser requires restart. Leave delivery4 pending.

## Review focus

Quoted newlines/escaped quotes must be identical; malformed input must still reject; missing closing quotes at EOF must not bypass validation; exact10,000-row boundaries with/without headers and blank records; source/bundle parity; no promise of streaming or changes to other formats/fixed-width rules.

Tests: `test/database-text-performance.test.js`, existing correctness/encoding/retry/setup/manager suites and real-file benchmarks. Owned production files: `lib/database-import.js`, regenerated `gui/database-import.bundle.js` only. Baseline unrelated whole-suite failures remain explicitly reported under current CLAUDE.md.

Progress2026-11-05: independent review clean; package/checklist/changelog updated; fresh normal source app observed after production changes. Initial whole run timed out; one retry still pending, so combined review/basic checkbox remains open. Delivery4 QA continued separately (45 additional cases passed); see docs/qa/text-real-file-acceptance-2026-11-05.md and .superpowers/sdd/2026-11-04-text-performance/progress.md. No new production change in delivery4.
