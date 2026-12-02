# Text/CSV delivery4 — real-file acceptance

Tested source display0.1788 / package1.0.516. This delivery adds QA evidence only; no production edits, new dependency, version bump, commit or push. All inputs are generated, owned temporary fixtures, not representative customer files. No user profile or physical printer job is used.

## Actual-file matrix

`D:/QLabel-agent-work/text-performance-20261104/acceptance-matrix.cjs` exercises the production text provider registry/resource, schema and complete materialization with 32 actual-file combinations: comma/semicolon/tab/pipe × headers/no headers × UTF8/UTF8 BOM/UTF16LE BOM/UTF16BE BOM. All32 passed. Each fixture includes leading-zero identifiers, Thai, embedded CRLF and escaped quotes, explicit empty records and a final normal record. Exact rows are checked, not only row counts. Production print-job preparation with two copies verifies all six data records in order; a bound text object also compiles both nonempty identifiers into ZPL with no unresolved template token. This checks identifier substitution, not Thai glyph rasterization, rendered label appearance or printer output.

`acceptance-extra.cjs` and `acceptance-extra.json` add13 passing cases: fixed widths with/without headers and LF/CRLF (4), manual Windows874 Thai and Windows1252 accented text (2), Auto delimiter with three EOF endings (3), and rejection of invalid UTF8, unclosed quotes, duplicate headers and invalid widths (4). Successful cases use actual files through the production provider. Negative cases call the production importer directly; they assert rejection, not a particular translated error message.

Both scripts clean only their own prefix-checked temporary directories. Total additional acceptance:45 passed /0 failed. No speed threshold, physical printing, customer-file compatibility, native chooser pixels or all-provider certification is inferred from this matrix.

Each of the32 provider cases additionally writes and reopens an owned JSON snapshot and runs the production SQL query engine with an exact identifier filter (`code` or `Field_1` equals `'0001'`), verifying the complete selected row. This checks data snapshot persistence/filtering; actual label-document save/reopen uses the separate Electron evidence below. The SQL dependency emitted its existing asm.js deprecation message; all assertions completed successfully.

## Existing Electron evidence reused

The post-performance `runtime-retry.log` remains valid for unchanged production code: one chooser invocation with manual correction; pre-file options; preview and full snapshot; disk save/reopen; refresh after actual source-file edits including changed BOM; failed/deleted source retention; cancellation/replacement/late replies; fixed width; compact and normal computed layout; prepared print-data copies. This report does not claim these are45 new UI scenarios. The existing focused149/149, independent differential review and performance evidence are in `text-performance-2026-11-04.md`.

## Remaining acceptance

The whole basic suite retry remains separate and pending at this update; the earlier run timed out and cannot be used as a completed baseline comparison. Text/CSV acceptance above is scoped evidence, not a globally green release. A human test with actual customer input files and a physical Zebra label remains outstanding. The user's earlier ZT411 print success predates these deliveries and is not counted as current hardware verification. Other database connectors are outside this Text/CSV delivery.

Final verification2026-11-05: the single fresh retry also reached the runner900000ms timeout (ETIMEDOUT/SIGTERM) without final unit counts. All3 legacy stages passed and undocumentedFiles is empty. The partial unit TAP reached workspace-layout persistence tests, but this is not a completed run; new/resolved failure counts remain null. No third full run, timeout increase, test skip or global-pass claim. Scoped Text evidence remains149 focused + isolated Electron +45 additional acceptance cases; full-suite acceptance remains unresolved. Evidence: D:/QLabel-agent-work/text-performance-20261104/basic-after.json, basic-retry.log, basic-comparison.json.
