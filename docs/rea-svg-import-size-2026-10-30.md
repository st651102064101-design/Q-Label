# SVG import size — REA evidence — 2026-10-30

## Workflow and route

- Skills applied: `using-superpowers`, `systematic-debugging`, `test-driven-development`, `verification-before-completion`, and the REA SVG/native-artifact workflow.
- REA upstream checkout: `https://github.com/morluto/rea.git`, commit `9341b116efddefc2bcdd8208d27d6e4ea78cc507`.
- Active Codex MCP catalog: no REA tools were registered in this session. Used the documented CLI fallback from the cached `rea-agents@6.7.0` package. CLI `--schema` was read for `inspect-managed-artifact` (`path`) and `trace` (`path`, `query`).
- Native provider: Ghidra 12.1.4 with the existing JDK 21 installation. Provider paths were supplied as process-local environment variables; no REA/client configuration was changed.
- Contracts/references read: `rea/docs/mcp-contracts.md`, `rea/docs/managed-code-analysis.md`, and the installed REA skill's `native-and-artifacts.md` and `evidence-workflows.md` references.

## Installed artifacts and observations

| Artifact | SHA-256 | REA evidence | Observation and scope |
| --- | --- | --- | --- |
| `D:/Programs/BarTend.exe` | `0414401957c22df9c7bee4771934ccb5921b490afabe32c6b03e44b7e3bbf4d3` | `ev_09162d3c5968fc4fd8cc4ee7e52c1ae2bc21a79266ab6a2451cd942a1500ed2b` | Managed artifact classification: mixed CLR/native C++/CLI x64. This identifies the executable; it does not show the SVG insertion-size behavior. |
| `D:/Programs/Seagull.Svg.dll` | `92f68e8c5409e6a7d5b76ba65038a000dff3af2471a1c8f3a7ceeb4ca41cf15e` | `ev_2f22cc3ae27876208b44ce3a9affefbc1ffdac9ee24e00c707a96edbd4b794f8`, `ev_e826359724207ef865c0e7b6fdc6530555ccbbe1e50225e9ba5036bf024241f4` | REA observed no PE CLI directory; managed metadata and members are unavailable. No type-level behavior was inferred from the empty member result. |
| `D:/Programs/LeadTools/Lfsvgx.dll` | `7487713e472c602fb2c6c880291a4bb20c3fb2082d964e01afb61460ea7e4059` | `ev_bce405a079daedfd8491d1c795e8f5fdcbf50baf196a9c725d27b7c814bced20`, `ev_1209ba6087a0a61f5e39742ea1cafcd283ecd5c6226de985d8abb5f26e2f52d7` | Ghidra identified an x64 SVG filter. The `trace` query `SVG` found SVG parser/utility and writer strings with references to native functions. This supports SVG decoding in the installed LeadTools filter, not BarTender's editor sizing policy. |

Command routes used:

- `npx --offline -y rea-agents@6.7.0 inspect-managed-artifact D:/Programs/BarTend.exe --format json`
- `npx --offline -y rea-agents@6.7.0 inspect-managed-artifact D:/Programs/Seagull.Svg.dll --format json`
- `npx --offline -y rea-agents@6.7.0 inspect-managed-members D:/Programs/Seagull.Svg.dll --format json`
- `npx --offline -y rea-agents@6.7.0 inspect D:/Programs/LeadTools/Lfsvgx.dll --provider ghidra --format json`
- `npx --offline -y rea-agents@6.7.0 trace D:/Programs/LeadTools/Lfsvgx.dll SVG --provider ghidra --format json`

The attempted `inspect-pe-imports` command is not present in CLI 6.7.0. Static UI behavior for the mixed C++/CLI executable was not recovered. The user's request is implemented as a Q LABEL sizing correction; BarTender's default SVG object size remains unknown and no native-parity claim is made.

## Source finding and implementation map

The Q LABEL file-change handler previously assigned every new SVG an initial width of up to 30 mm, ignoring its intrinsic CSS-pixel width and height. It used those dimensions only to preserve aspect ratio. The 1024 px raster cache is retained for visual quality.

`gui/svg-import-size.js` now converts the decoded SVG dimensions at 96 CSS px per inch to millimeters, preserves the aspect ratio, and scales down only when the longest side exceeds 30 mm or the object would exceed the label. Invalid measurements retain the prior safe fallback. `gui/renderer.js` calls the helper only for SVG imports, leaving raster-image sizing unchanged. `gui/index.html` loads the helper before the renderer.

`test/svg-import-size.test.js` covers small authored sizes, the 30 mm maximum, label fit and invalid dimensions. `test/svg-import-size-runtime.js` exercises the production file-input handler with a real 16 × 16 CSS-pixel SVG in an isolated Electron profile.

## Verification and remaining limits

- RED/GREEN: the new unit test first failed because the size helper did not exist; it passed after the helper was added.
- Focused unit test: `node --test test/svg-import-size.test.js` — 3 passed, 0 failed.
- Electron runtime: `npx electron test/svg-import-size-runtime.js` — passed; the imported SVG measured 4.2333 × 4.2333 mm and retained a 1024 px raster cache.
- Whole-system `npm run test:basic`, installed-renderer reload and final version/display checks: pending.
- The regression verifies the authored CSS-pixel size used by Chromium's SVG decoder. It does not verify physical printing, every SVG unit/viewport edge case, or BarTender's native default-size policy.
