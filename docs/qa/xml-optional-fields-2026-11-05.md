# XML optional fields — 2026-11-05

Source display version 0.1790, package version 1.0.518. XML tables can contain records with different fields. Missing fields become empty strings, consistent with existing XML null/empty conversion, so those records survive preview, binding, refresh and print data preparation. Explicit values, leading zeroes, Thai, attributes and nested fields remain intact. Other data source formats keep their existing behavior.

RED: an actual temporary XML file with one missing field failed the production file provider with `INVALID_SCHEMA`. The pre-fix production case was reproduced before implementation. GREEN: `node --test test/database-xml-optional.test.js test/database-setup.test.js test/database-file-provider.test.js test/database-text-encoding.test.js` passed79/79, no skips. The tests cover bounded preview, optional attributes and nested fields, a column first appearing after the preview boundary, changed-file refresh, malformed refresh retaining the prior provider cache, and existing encodings.

Independent review of the first candidate identified a memory exhaustion risk. The final implementation rejects sparse XML tables requiring more than1,000,000 cells before allocating normalized rows, with a clear error; a 1,001-by-1,001 sparse fixture exercises the guard. Already-complete rows do not enter this normalization. This new safety limit is specific to sparse XML tables; it is not a claim of unlimited file handling. Review also identified separate pre-existing cases: repeated nested groups can produce duplicate table names, and empty record elements can change the shape of imported data. These cases remain open and are not claimed fixed.

Isolated Electron runtime `test/database-provider-runtime.js --xml --utf16 --optional` passed native picker, missing-field handling, UTF-16 LE/BE refresh and label save/reopen. The profile and files belong to the test. Customer XML and physical printing remain unverified.

The full basic run for0.1790 is running. The completed0.1789 run had1,861 tests,1,747 passed,112 failed,2 cancelled,0 skipped; three legacy stages passed, and two test files were absent from the basic inventory at that time. No global pass is claimed.

The0.1790 basic run later completed:1,864 tests,1,750 passed,112 failed,2 cancelled,0 skipped; the three legacy stages passed. Two unrelated files remained absent from the test inventory. Evidence: `.loop/xml-optional-basic-result.json` and `.loop/xml-optional-basic.log`.
