# Text/CSV first follow-up: data correctness

User selected Text/CSV as the first follow-up on2026-11-04 and requested detailed, incremental work. This is a small correctness repair inside the approved general database/file-import design, preserving the existing parser and supported formats. It does not expand XML or add a CSV dialect.

## Intent and scope

First ensure that import does not silently lose authored records or guess the delimiter from an empty physical line. Observed current defects: leading blank lines force comma instead of semicolon; a multiline quoted header ends automatic detection too early; explicit empty/whitespace-only quoted records and delimiter-only records disappear.

The first delivery corrects these defects. Empty physical lines with no quoted field or delimiter continue to be ignored. An explicit empty CSV record is retained and participates in record selection/copies like any other record. Field contents, Thai text, leading zeros, quotes and in-field newlines remain unchanged. Invalid quoting, duplicate/reserved headers and excess fields remain errors. Existing four delimiters and manual override remain. Existing row/file limits remain.

Actual Electron acceptance exposed one dependency defect during this delivery: the existing query layer turned empty Text values into NULL. The same preservation contract requires correcting that conversion too. Empty Text stays `''`; true NULL and empty Integer/Number values keep their existing NULL behavior. Existing SQL `IS NULL` and `= ''` must consequently distinguish those Text values correctly. This is a necessary data-correctness repair, without changing the ordinary text editor or connection UI.

## Approach

Developer choice: repair the existing parser using quote-aware logical-record scanning and explicit record-syntax tracking. This retains current options, errors and saved-document compatibility. A new parser package would expand the dependency/dialect change unnecessarily; format guessing across arbitrary encodings is outside this repair. No BarTender pixel/default-equivalence claim is made.

## Delivery breakdown

1. **Data correctness (this delivery):** demonstrate the defects, add regression cases, repair auto delimiter scanning and preserve explicit blank records; verify real file/session/print-data and Electron flow.
2. **Easier format selection (later):** assess BOM/encoding guidance and clearer detected-format feedback, preserving user choices and avoiding arbitrary legacy-encoding fallback. Design details still need to be settled before implementation.
3. **Large files/performance (later):** measure current20MiB/10000-record boundaries and memory first; decide streaming/limits from measurements. No promise of unlimited import.
4. **Acceptance (later):** broaden representative encodings/delimiters/fixed-width files and record/filter/copies/save/reopen/refresh scenarios. Physical printing requires a separately identified test job.

## Acceptance for delivery1

Automatic comma/semicolon/tab/pipe detection reads the first nonblank complete logical record, respecting quoted delimiters, escaped quotes and quoted CR/LF. Manual delimiter is authoritative. Explicit empty records survive parser, provider snapshot, renderer bundle and prepared print data without sending a job. JSON/Excel/XML/Data Builder parsers remain untouched. The necessary shared query-layer correction applies to Text-typed empty values from every source, not just CSV: SQL NULL and empty strings now remain distinct in equality, IS NULL, COUNT, joins/grouping and expressions. Saved queries relying on the former empty-to-NULL conversion may return different results on requery. Current UI and monochrome edits stay intact. Report focused/runtime checks separately from inherited whole-suite failures. No commit/push or user's document mutation.
