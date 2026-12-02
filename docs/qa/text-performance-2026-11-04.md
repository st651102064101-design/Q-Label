# Text/CSV delivery3 — bounded performance

Release0.1788 / package1.0.516,2026-11-04. The user requested continuing the existing roadmap. Only `parseText` and its generated renderer bundle change in production; no new dependency or increased limits. No commit/push.

## Measurements and repair

The original parser's per-character `cell += character` created many intermediate string allocations. The repair takes contiguous spans while retaining the existing quote/escape/newline state machine. First excess logical record now stops parsing immediately with the existing10,000-record message; headers and ignored physical blank lines do not consume a data-record slot. Oversize files remain capped at20MiB by the existing importer. There is no claim of streaming, unlimited files or a pre-read byte-limit redesign.

Three independent Node processes per revision used the same own15,150,014-byte,10,000-row wide CSV:

| Metric | Before median | After median |
|---|---:|---:|
| Parse duration | 817.98ms | 93.24ms |
| Incremental heap after parse | 471.52MiB | 46.49MiB |

These are machine/fixture-specific measurements, not peak heap, total application memory or guaranteed general speed. Input creation precedes measurement and an explicit GC; before code is loaded from a retained snapshot in a separate process, not by replacing the user's source. Raw trials and harness remain `D:/QLabel-agent-work/text-performance-20261104/repeated.json` and `measure.cjs`.

Actual own-file production registry/resource path: schema260.63ms, preview50 rows1.72ms, complete snapshot250.82ms, total513.59ms. All10,000 rows and the last code/full field length verified. Exactly2 reads occurred: initial metadata parse and fresh materialization, preserving freshness rather than caching away the second required read. This is provider acceptance, not an end-to-end UI/save timing. `pipeline.cjs`/`pipeline.json` retain evidence and ownership-checked cleanup.

Excess-row case200,000 rows/7MB: observed207.17→11.73ms and incremental heap138.79→15.18MiB; same limit error. Test first reproduced late malformed-tail error instead of early row limit, then passed after the guard.

## Acceptance and limits

Focused parser/performance/correctness/encoding/retry/setup/manager suites:149/149 PASS, zero failed/skipped. The existing bundle parity tests evaluate generated renderer code. Tests include long fields, quotes/newlines, all four delimiters, explicit empty records, manual choices and exact10,000-row boundaries.

Actual isolated Electron acceptance passed all previous choose-once, correctness, Auto/manual encoding, disk save/reopen, source refresh, compact layout and prepared-copy checks (`runtime-retry.log`). Initial fixture run lost its JS helper during a development reload (`runtime.log`); rerun after source settled passed without changing or weakening product/test code. No hardware print or user-profile fixture.

Independent review and final whole basic result/activation are recorded below when complete. Existing unrelated full-suite failures remain separate; focused success is not a global clean-suite claim. Delivery4 broader real-file/hardware acceptance remains pending.

## Independent review

One fresh reviewer found no Critical/Important/Minor findings. Independently37 tests passed,120,000 deterministic differential inputs matched the saved baseline,40 header/delimiter/record-limit combinations passed and three unclosed-quote EOF probes rejected correctly. An in-memory esbuild output matched the generated bundle byte-for-byte. No code correction/re-review was required.

Scope rulings: the reviewer did not certify global basic health, other formats/UI changes, final activation, physical printing, universal speed or whole-app/peak RAM. These remain separate release checks or explicit evidence limits. Earlier malformed-tail errors can be superseded by the row-limit error only after a completed excess record, as intentionally tested.

## Whole-suite verification limitation

The first full `npm run test:basic` attempt did not complete its unit stage: the child exited by SIGTERM with `spawnSync ... ETIMEDOUT` and no final unit counts. All three legacy stages passed. Partial TAP cannot establish resolved/new failed-case counts, and must not be compared as if it were a completed run. A fresh retry was queued after isolated modal checks: modal-windows11/11 and modal-stack7/7 passed. The retry outcome remains pending at this report update; no whole-suite success is claimed. This limitation does not replace the scoped149/149, actual Electron, data-integrity or independent differential evidence above.

The currently opened normal source application was observed in a fresh Electron process43976 created after the parser/bundle changes, using `D:/Projects/QLabel/source` and current package0.1788/1.0.516. No existing user window or unsaved document was forcibly closed. Final global acceptance remains open until the retry finishes; delivery4 additional acceptance has since started and45 new cases passed; see `text-real-file-acceptance-2026-11-05.md`.

Final verification2026-11-05: the single fresh retry also reached the runner900000ms timeout (ETIMEDOUT/SIGTERM) without final unit counts. All3 legacy stages passed and undocumentedFiles is empty. The partial unit TAP reached workspace-layout persistence tests, but this is not a completed run; new/resolved failure counts remain null. No third full run, timeout increase, test skip or global-pass claim. Scoped Text evidence remains149 focused + isolated Electron +45 additional acceptance cases; full-suite acceptance remains unresolved. Evidence: D:/QLabel-agent-work/text-performance-20261104/basic-after.json, basic-retry.log, basic-comparison.json.
