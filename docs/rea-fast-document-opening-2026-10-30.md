# Fast project opening v1.371 — 2026-10-30

User authorized all eight steps in the preceding chat plan. Superpowers using-superpowers, systematic-debugging, writing-plans/executing-plans, TDD, dispatching-parallel-agents, verification and fresh code review were applied. Plan: docs/superpowers/plans/2026-10-30-document-startup.md. Existing feature branch/source was retained to preserve the user's uncommitted work; no reset or source relocation.

## Native evidence and limits

Read D:/Projects/rea README and trace_feature contract. The requested ../rea path at the former Bratender workspace is absent; actual checkout D:/Projects/rea has origin https://github.com/morluto/rea.git and revision 9341b116efddefc2bcdd8208d27d6e4ea78cc507. Live catalog had no REA tools. Documented CLI fallback scripts/rea-local.ps1, rea-agents6.7.0/Ghidra12.1.4, was used without configuration changes. Verified BarTend.exe SHA2560414401957c22df9c7bee4771934ccb5921b490afabe32c6b03e44b7e3bbf4d3 and BtEnu.dll SHA256c2e506295a94ce0378f86f522732f3055225ad8babdd3c99a8065302f1f88e0b under D:/Programs.

`rea trace D:/Programs/BtEnu.dll 'Open an existing' --provider ghidra --format json` output D:/QLabel-agent-work/rea-open-existing-1371.json, evidence ev_508bcf72131343ba39a9b11789317f11908c033a261a9458b281ec5712d1c9ef, matches Open an Existing Document at0x1035240c with no code references. This supports feature identity only, not native startup architecture, timing, Canva equivalence or zero-load behavior. Q LABEL improvements use its own source/runtime measurements. Baseline UI artifact evidence and detailed repairs: D:/QLabel-agent-work/baseline-ui-evidence.md.

## Implementation and eight-step verification

1. Added monotonic renderer marks and main-process startup diagnostics under the profile's startup-diagnostics.json. Isolated fixtures record process, DOM, paint, tools-ready and warm-open timings and original hashes.
2. Kept Windows .qlabel association and single-instance handoff. Fixed completed fast-open state being cleared back to Home by delayed init. Warm-file reads use the selected path without first scanning all templates; missing/corrupt inputs show an error and preserve the current document.
3. Dependency-ordered geometry, Page Setup/workspace containers and ribbon load first. Optional tools load after document paint. WordSymbols (~8MB) and template library catalog are requested on demand; shared script requests cache pending loads and permit retry after failure.
4. Settings/catalog reads overlap; full catalog, printer enumeration and history do not gate the document paint. Fixed out-of-scope printer select reference and startup connection synchronization incorrectly marking the document dirty.
5. The real document, 77% zoom, shapes/table geometry, QR/DM artwork and dimensions are prepared before the successful ready IPC. The window stays hidden until then, including saved maximized state. No Home or skeleton is visible on document launch. Readiness error and8s reveal fallback keep failures accessible.
6. Removed repeated full artwork rebuilding from visibility checks and duplicate commit draws. In-flight QR/DM encodings are shared. Async script boundaries yield between optional modules; no claim that all arbitrary heavy documents have zero long tasks.
7. Maximized-profile runtime asserted that every show event occurred after content readiness. Focus while a cold document is pending cannot bypass this gate. First successful paint timestamp is retained; tools-ready awaits asynchronous application init.
8. Dedicated tests exercise cold opening, a distinct warm document,150 mixed text/barcode/QR/image/shape objects, invalid inputs, retained fixture hashes and zoom. Fresh reviewer found and verified fixes for premature maximize/focus reveal, stale custom symbol indexes during lazy font load and readiness metrics. Symbol selection identity regression and real Electron probe pass.

## Measurements

Single observations, not statistical guarantees; unit tests were also running on this host. Controlled printer/font responses exclude physical printer discovery. Each test uses isolated Documents/profile and does not alter actual user files or shell associations.

| Case | Project painted | Optional tools ready | Distinct warm open |
| --- | ---: | ---: | ---: |
| Small before loading optimization, after race fix | 5659ms | not captured |127ms (same-file baseline, not comparable) |
| Release small, saved maximized window |2989ms|5549ms|257ms|
| Release150 mixed objects, saved maximized window |3076ms|6731ms|1823ms|

Reports: D:/QLabel-agent-work/startup-after-race-small.json, startup-release-small.json, startup-release-heavy.json. The original unmodified startup baseline failed to retain its opened document, so no successful original latency is asserted. Source fixture hashes remained identical. Security warning is Electron development-mode warning; no uncaught application errors in passing release runtime reports.

## Integration

Independent Save As/renderer VM fixture repairs preserve all current behavior assertions (137/137 focused). Nine baseline picker/catalog/Page Setup failures repaired with source policy evidence (115/115 focused plus targeted Chromium runtime); exact unchanged margin values are preserved. The broad historical Page Setup runtime has an unrelated RFID Antenna assertion gap, so it is not reported as fully passing. Full basic report and installed file checks are recorded after the final run.

Final verification on 2026-10-31: npm run test:basic PASS,1459/1459 unit tests,0 failed/skipped, all3 legacy stages passed, no undocumented tests. Report test/basic-unit-result.json and D:/QLabel-agent-work/basic-v1371-release.log. Installed10 GUI/main/preload files match tested source hashes. Shell association points to D:/Projects/QLabel/Q Label.exe. Real Windows shell cold/warm opening of Documents/new-label.qlabel verified in native UI: editor, v1.371,77%. File SHA256 remained5f5197642aca9183f835b7abee4ab8927f7722df15b5432091017b46a98f7da0. Immediate post-copy launch was observed at Home after an initial document-paint diagnostic; a subsequent clean cold launch and warm handoff were verified at the editor. No unproven root cause is asserted for that transient. Final installed diagnostics and file manifest: D:/QLabel-agent-work/v1371-installed-verification.json.
