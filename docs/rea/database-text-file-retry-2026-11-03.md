# Text/CSV format retry evidence — 2026-11-03

Planning/evidence only; no product behavior changed by this document. Applied Superpowers using-superpowers, writing-plans and the existing approved parent design. Existing SQL execution is being closed separately. REA checkout README, managed inspection contract and fallback skill read; checkout `morluto/rea` revision9341b116efddefc2bcdd8208d27d6e4ea78cc507. Live tool catalog advertises no REA operation, so the documented existing CLI6.7.0 fallback is used through `D:/Projects/QLabel-push-stage/scripts/rea-local.ps1`. No setup/provider installation.

Selected operation schema checked: `inspect-analysis-view --schema --format json`; inputJson string. Contract accepts inline evidence and managed-members method views. Initial request used incorrect source kind `inline-evidence`, received explicit invalid_request, then corrected to documented `inline`; no engine or target mutation occurred.

Installed `D:/Programs/Seagull.Data.Configuration.dll` SHA256 rechecked:58a455d3e46cbbfbcd71c0ce0a1ac6d9a87e66297d67fbacfd964bf75ab4cf56. Parent retained Evidence ev_876c4d2ce692cb614e6849308f61f3680108371af6e48b8a1821324acbb59692 matches this artifact. BarTend.exe and Core artifact identities/relationship were established in the parent database evidence.

Command: `rea-local.ps1 inspect-analysis-view D:/QLabel-agent-work/db-usability-20261031/text-file-format-request-20261103.json --format json`. Managed method view offset2294, limit95 covers the actual `Seagull.Data.Configuration.Wizard.ViewModels.TextFileFormatPageViewModel`. Output `text-file-format-view-20261103.json`, Evidence **ev_013d87878399d1cdb41effe4732e21e6008c122acb73240b1af2557d2132952d**. Matched call-edge extraction is `text-file-format-findings-20261103.json` in that output directory.

Matched native findings:

- `set_SelectedEncoding` assigns CodePage/Encoder on the text connection, calls ReAnalyzeFormat and accesses the same file PathName/EmbeddedData.
- `ReAnalyzeFormat` reads the connection PathName, calls TextFileAnalyzer.AnalyzeFile and UpdateUIControlsFromConnection.
- `UpdateUIControlsFromConnection` restores format-state properties, updates field count/header and loads the database table preview.
- Format/field-preview helpers write connection properties and validate delimiters before reading the preview.

Mapping: selecting a file and interpreting its format are distinct lifecycle steps; changing encoding or format should reanalyse the selected source and update its preview, keeping options in connection state. These are feature-matched native findings, not an unmatched name query.

Ordinary Q LABEL source inspection, separately labeled: database-pick approves a selected path then immediately inspects/parses it. If inspection fails, it returns the provider error before returning filePath. The wizard assigns filePath/nativeFile/importOptions only after successful inspection. Consequently an initial invalid encoding/header/width configuration has no usable retained file path for option-driven retry. This is a source-derived failure hypothesis; executable RED tests are required before implementation.

Proposed Q LABEL behavior: choose once, keep selected identity locally, show actionable parse errors, retry on option changes, preserve an existing source if the picker is cancelled, suppress stale/closed responses and keep the document unchanged until Finish. No heuristic guess that arbitrary invalid UTF8 is Thai, no automatic driver installation and no new parser dialect are proposed.

Limitations: native default encoding, exact error wording/debounce duration and original pixel geometry remain unknown. Custom multi-character delimiters, advanced filtering, XML/nested records and arbitrary encodings are outside this next slice but remain in the parent scope. The native recovery session is preserved; no native runtime interaction or physical printing was performed.
