# Text/CSV delivery1 — data correctness

Release allocated0.1786 / package1.0.514 on2026-11-04. User chose incremental Text/CSV follow-up; only the first delivery is implemented. Source application: `D:/Projects/QLabel/source`.

| Delivery | Work | Status |
|---|---|---|
| 1 | Correct record reading, Auto delimiter and empty-value preservation | Completed and activated v0.1786; verification and limits below |
| 2 | Easier encoding/format guidance while preserving manual choice | Completed v0.1787; see `text-encoding-guidance-2026-11-04.md` |
| 3 | Large-file limits and performance | Not implemented; measure existing20MiB/10000-record limits before selecting a streaming design |
| 4 | Broader representative-file and end-to-end acceptance | Current fixture coverage exists; broader customer formats/physical print checks remain |

Detailed scope and steps: `docs/superpowers/specs/2026-11-04-text-csv-correctness-design.md` and `docs/superpowers/plans/2026-11-04-text-csv-correctness.md`.

## Observed defects and repair

The original Auto mode inspected only the first physical line, so leading blank lines and quoted multiline headers could choose the wrong delimiter. The existing parser also dropped a row whenever all decoded cells were blank after trimming, even when the file explicitly contained quoted empty fields, meaningful quoted spaces or separator-only records. New regression tests demonstrated these defects before the repair:19 tests,13 failures (`red.log`).

Auto now inspects the first nonblank complete logical record, with existing comma/semicolon/tab/pipe choices and stable tie order. Explicit record syntax is retained independently of decoded content. Truly blank physical lines without field delimiters/quotes remain ignored. No extra row is created from a terminal newline; quoted-empty EOF records remain. Headers, malformed quoting, excess fields, manual delimiter override and existing row/file limits remain enforced. The generated renderer bundle is rebuilt from the same source and compared against known expected records.

Actual Electron disk save/reopen exposed a further conversion: the common query engine changed Text empty strings into SQL NULL. A direct query test reproduced that failure first (`query-red.log`). The correction preserves empty Text as `''`, actual null/undefined as NULL, and empty numeric fields as NULL.

This shared query correction affects Text-typed fields from **all providers** using that engine. SQL `IS NULL` and `= ''`, COUNT, joins/grouping and expressions now distinguish empty Text from NULL. Existing saved queries that depended on the former coercion can return different results on requery. This is the deliberate preservation-contract correction needed by the real Text save/reopen workflow; it is not a claim that query output for all other formats is unchanged. Other source parsers and unrelated UI/monochrome work are preserved.

## Verification

- Focused command: `node --test test/database-text-correctness.test.js test/database-setup.test.js test/database-text-retry.test.js test/database-ipc.test.js test/database-preload-contract.test.js test/database-manager.test.js`: **139/139 pass**, zero failed/skipped.
- New correctness suite: **22/22 pass**. Includes all four separators, blank-line prefix, escaped quotes/quoted newlines, explicit empty/space records, EOF and row limit, manual override, malformed/header protections, UTF8 BOM and explicit UTF16LE/Windows874, main/bundle parity, actual provider file snapshots, prepared copies and SQL empty-versus-NULL semantics.
- Isolated actual Electron `test/database-text-retry-runtime.js`: **PASS**, including the old full retry lifecycle and the new3-record fixture with empty first/last rows, Thai/leading zeros/multiline field, actual preview/Finish/disk save/reopen, source-file refresh and six prepared print-data copies. Chooser response is controlled, all data/parser/provider/IPC/persistence operations are real. Own temporary source files are removed with ownership checks. No physical print job, native chooser pixels or BarTender default equivalence is claimed.
- One fresh independent reviewer: no Critical/Important findings. Independently22/22 correctness and42/42 manager checks passed, plus CR-only and cross-provider SQL probes. Documentation clarification about shared query scope is recorded above; no product-code correction required. The earlier contradictory scope sentence was corrected.

Evidence directory: `D:/QLabel-agent-work/text-csv-correctness-20261104/` contains `reproduce.cjs`, before snapshots, RED logs, `focused.log`, `runtime-green.log` and `review.md`. Whole-suite baseline and result are recorded separately; focused success is not a global pass claim.

## Review scope rulings

Tab-only physical lines can be delimiter syntax; they are not silently stripped as whitespace. Tied delimiter counts retain existing candidate order. Fixed-width trimming, new dialects/encodings, large-file expansion and native/hardware parity are outside delivery1. The full-suite inherited failures and current source app activation are release checks, not proven by the reviewer. Unrelated user UI edits are preserved. No commit or push is requested or performed.

## Full basic result and activation

`npm run test:basic` completed for release0.1786: **1820 tests,1722 passed,98 failed,0 skipped/cancelled**, all three legacy stages passed, no missing inventory. This is a failing whole-suite result. Baseline had98 failed names too; comparison resolved the previously timing-out Access case and added one unrelated inline-editor CSS-style assertion. That test reads only `gui/renderer.js` and expects literal `italic`; neither it nor renderer.js was edited in this slice. Two additional tests appeared in that existing unrelated test file during this work; the comparison is not a claim of an identical global snapshot. No failing Text-correctness/manager checks were introduced. Do not report the whole application as green.

Reports are `test/basic-unit-result.json`, with preserved `basic-result.json`, `basic-comparison.json` and logs in the evidence directory. The full-suite command and baseline comparison were inspected after execution; known unrelated failures were not hidden, skipped or repaired by changing their assertions.

The user saved and closed Q LABEL when asked. The current source application was then reopened normally through its own Electron executable and verified as process17264 with window title **Q Label (0.1786)**. Package1.0.514 and package-lock metadata agree; owned parser/query/bundle bytes match `tested-manifest.json`. This fresh process loads the corrected main-process parser as well as the updated renderer/query engine. Existing documents and unrelated current source work were preserved. No physical printer job or commit/push was performed.
