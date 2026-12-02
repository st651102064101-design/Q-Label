# XML empty records — 2026-11-05

Source display version0.1791, package1.0.519. An XML array containing object records and empty elements now yields a table with every authored record in order. Empty elements become records with blank field values; they remain in previews, snapshots and prepared print copies. This applies when at least one record has fields and every other array member is an object or empty string.

Compatibility: when the previous implementation would have produced only a root fallback table, it remains available with its original name, ID and values. The corrected record table is listed first. The wizard may therefore show two tables and require the user to select the record table. Mixed arrays under an already repeated parent keep their previous representation until nested-group handling is implemented; this avoids creating incomplete or duplicate child tables.

RED: three temporary XML fixtures with an empty first, middle or last record each returned one JSON-valued record rather than three. An independent reviewer identified potential loss of parent fields and saved table IDs in the first candidate. The final implementation preserves the parent fallback and saved ID. Tests compare all original tables and values across192 generated XML inputs. Separate checks cover missing fields, UTF-16, limits and previous data handling.

GREEN: `node --test test/database-xml-empty.test.js test/database-xml-optional.test.js test/database-setup.test.js test/database-file-provider.test.js test/database-text-encoding.test.js` passed84/84 with zero skips. Browser bundle returned three records and the legacy table. Isolated Electron `test/database-provider-runtime.js --xml --utf16 --empty` passed table selection, LE import, BE refresh, save and reopen, including the empty row. Fixtures and profile are separate from user data; no physical printer job was sent.

The prior0.1790 basic run completed with1,864 tests,1,750 passed,112 failed,2 cancelled,0 skipped; all three legacy stages passed. Two unrelated tests were missing from the documented inventory. The0.1791 basic run is in progress, so no full-suite pass is claimed.

The0.1791 basic run later completed:1,869 tests,1,768 passed,101 failed,0 cancelled/skipped; all three legacy stages passed. Two unrelated test files were absent from the documented inventory. Evidence: `.loop/xml-empty-basic-result.json` and `.loop/xml-empty-basic.log`.

Remaining XML cases include repeated nested groups with duplicate table names, arrays made entirely of empty elements, and arrays mixing object records with nonempty text. Customer XML files and physical label output are unverified. These limitations are not evidence of BarTender equivalence.
