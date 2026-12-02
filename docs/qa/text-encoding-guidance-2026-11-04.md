# Text/CSV delivery2 — Encoding and format guidance

Release0.1787 / package1.0.515,2026-11-04. Continues the user-selected Text/CSV roadmap after delivery1 data correctness. Current source: `D:/Projects/QLabel/source`; no commits/push or new dependencies.

## Behavior

- New Text connections default to **Automatic (BOM / UTF-8)**. UTF8/UTF16LE/UTF16BE BOM sources read without manual encoding selection; no BOM means strict UTF8. Invalid UTF8 does not silently become Windows874/1252.
- Explicit encodings remain authoritative and persist. Added manual UTF16BE; existing saved/manual options keep their meaning. Auto is saved as a policy and reevaluates the actual source BOM on refresh.
- Known UTF32 BOMs are rejected in Auto before the overlapping UTF16 prefix. Invalid decoding/labels and unsupported UTF32 use allowlisted static messages that survive the real session boundary without private paths/data/labels.
- Guidance describes the Auto policy and legacy Thai selection. It does not claim to display the actual detected codepage; no separate sniff IPC or duplicate diagnostic file read was added.
- Fixed widths are hidden/disabled in Delimited mode; Delimiter is hidden/disabled in Fixed width mode. Hidden settings and raw invalid widths remain in the existing draft, including settings entered before a file is chosen and Back/Next. Inactive widths are not saved as active Delimited widths.
- Other file formats keep their existing decoding defaults. CSV grammar, fixed-width trimming, data-correctness repairs and20MiB/10000-row limits remain unchanged. Current monochrome/UI work is preserved.

## Verification

Focused command: `node --test test/database-text-encoding.test.js test/database-text-retry.test.js test/database-text-correctness.test.js test/database-setup.test.js test/database-ipc.test.js test/database-preload-contract.test.js test/database-manager.test.js`: **156/156 PASS**, zero failed/skipped after the review fix.

New coverage includes BOMs, offset views, malformed UTF8/UTF16, explicit encodings without BOMs, manual override, UTF32 ordering, unchanged XML default, main/bundle parity, real session error sanitization, one-choice correction, computed hidden-control display, raw invalid widths and preselection draft navigation. Initial RED is retained; one XML test control was corrected to use repeated records matching the unchanged XML reader. `widths-red.log` demonstrated `4,x` becoming `4,NaN`; `preselection-red.log` demonstrated manual Windows874 resetting to Auto.

Actual isolated Electron `test/database-text-retry-runtime.js`: **PASS** after the fix. This retains all prior choose-once and correctness cases, then verifies preselection draft without a picker, UTF16LE BOM Auto import, manual UTF8 failure/manualLE choice/Auto recovery without choosing again, actual disk save/reopen, and real source replacement with a UTF16BE BOM on refresh. Normal1000×800 and compact900×600 checks passed for visible guidance/footer and hidden irrelevant widths; compact capture was inspected. The OS chooser response is controlled; filesystem/parser/preload/IPC/provider/persistence operations are real. Owned temporary files are removed with ownership checks; no physical printer job.

Evidence: `D:/QLabel-agent-work/text-encoding-guidance-20261104/` — `focused-final.log`, `runtime-final.log`, RED logs, before snapshots, `compact-reviewed.png`, and review/full-result artifacts.

## Independent review

One fresh reviewer independently ran25/25 decoder/retry checks and found one Important gap: settings changed before file selection were lost because `load()` returned before capturing them. A new production-wizard test reproduced the failure, then one-line draft capture before that return fixed it. Focused156/156 and actual Electron preselection navigation passed afterward. No re-review was dispatched. The earlier in-flight whole suite was explicitly stopped as superseded by this product-code fix; final verification uses a fresh post-fix run.

Review scope rulings: probabilistic legacy detection, UTF32 conversion, an actual detected-codepage label, opposite-BOM manual overrides, other parsers, unrelated dirty-tree changes, native pixels and physical printing are not delivery2 promises. Manual choice can intentionally be wrong and remain wrong; Auto does not override it. Whole-suite baseline/release activation are checked separately and are not certified by the reviewer.

## Remaining roadmap

Delivery1 data correctness remains complete. Delivery2 implementation/runtime/review fix are complete; final whole-suite result and source-app activation follow below. Delivery3 large-file/performance measurement and delivery4 broader file/hardware acceptance remain pending.

## Final verification and activation

Post-fix `npm run test:basic`: **1838 tests,1741 passed,97 failed,0 skipped/cancelled**, all three legacy stages PASS and no missing inventory. This remains a failing whole-suite result. Failed-name comparison against the saved baseline found **no newly failing cases**; one unrelated inline-editor style assertion was resolved by other current work, so that reduction is not attributed to this delivery. Reports: `test/basic-unit-result.json` and preserved `basic-result.json`/`basic-comparison.json` in the evidence directory.

The user confirmed saving and closing Q LABEL. The current source app was reopened normally and verified as **Q Label (0.1787)**, process10732. Package1.0.515 and lock metadata agree; the five owned production files match the tested manifest. The fresh main process activates Auto decoding and classified errors. Delivery2 is complete; deliveries3–4 remain pending. No commit, push or hardware print was performed.
