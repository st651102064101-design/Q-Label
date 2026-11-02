# Library template open and object model — 2026-11-01

Part G record before any further Template Manager or New Document Wizard behavior.

## Workflow

- Read Superpowers `using-superpowers`. The requested work is a gated UX decision, so no new wizard page order was designed.
- Read `D:/Projects/rea/README.md` (upstream `https://github.com/morluto/rea.git`, checkout `9341b116efddefc2bcdd8208d27d6e4ea78cc507`), `docs/mcp-contracts.md` identity and CLI-evidence sections, `docs/managed-code-analysis.md` for `inspect_managed_members`, and `docs/rea-bartender-workflow.md`.
- Read `.agents/skills/reverse-engineer-anything/SKILL.md` and `references/connection-and-recovery.md` because this session has no REA MCP tools.
- `npx -y rea-agents@6.7.0 doctor --client cursor --json` reports `registration:cursor` as `config_drift`: `C:\Users\kkriangkai\.cursor\mcp.json` has no REA command. Live server state is `unknown`. Catalog digest `af39310c9591bb981893ec0d2188b1bcf6e9cc8ba3ac513d5bbefc8ddcb85639`, 207 MCP tools, CLI 6.7.0. Setup was not run.

## Artifact identity

| Path | SHA-256 |
| --- | --- |
| `D:/Programs/BarTend.exe` | `0414401957c22df9c7bee4771934ccb5921b490afabe32c6b03e44b7e3bbf4d3` |
| `D:/Programs/Seagull.TemplateBrowser.dll` | `7bd51bbd0c668f01c87fc904e2199b12607ad0a13a22f09efa5a697022a21f87` |
| `D:/Programs/Seagull.WizardFramework.dll` | `1a2cba97bf664d69b3a2a3e25bdb1ba4265b39a0c81ae6d93778e081d9fe2cc7` |
| `D:/Programs/Interop.BarTender.dll` | `a5010a466502aff374cb0313d1a5d0b6c2510b39298003747bc3fcb312286515` |

These hashes match the earlier Template Browser and A4A records. The older records do not answer this session's question by themselves because the checkout revision changed and MCP was not connected.

## Feature evidence

CLI fallback, because MCP tools are absent:

`npx -y rea-agents@6.7.0 inspect-managed-members D:/Programs/Seagull.TemplateBrowser.dll --type Seagull.TemplateBrowser.TemplateBrowserForm --type Seagull.TemplateBrowser.TemplateBrowserManager --json`

- Evidence `ev_05e2598e57353bc865dda5e0857b2e102b658b3dac6209e9cd2902bbc7d09b99`. The selected-type excerpt is `docs/rea-part-g-summary.json`.
- Provider `rea-dotnet-static` v1. Coverage of the two selected types is complete. Unmatched type names: none.
- Methods include `LaunchTemplateBrowser`, `ShowTemplateBrowserForm`, `TemplateBrowserForm_LoadAsync`, `WebView_WebMessageReceived`, `OnWebMessageReceived`, and `GetReceivedFilePath`.
- User strings include `https://templatebrowser.bartendercloud.com/bttemplatebrowser/`, `Template Browser`, `File Selected`, `Selected file URL: `, `Ready`, and `Close`.
- No selected method opens a label object model. The inspected browser returns a selected file. Static CIL was not executed.

`Seagull.WizardFramework.dll` remains the generic wizard framework from the 2026-10-21 record. It is not feature evidence for library-template pages. `BarTend.exe` still has no admitted wizard members from that earlier budget-limited inspection. `Interop.BarTender.dll` remains the separate object-export surface used by the A4A package. This inspection does not replay that export.

## Mapping

Q LABEL keeps the New Document Wizard after a library selection. A verified package can continue. A preview-only file stays on Starting Point, and the document line names the measured blocker classes when that filename is in the export batch. Those classes are Q LABEL conversion status. The native browser string is `File Selected`, not a blocker list.

Skipping the remaining wizard pages is not implemented. The inspected types do not show that a selected library file opens directly as editable objects.

## Unknowns

- Runtime clicks inside the hosted web page were not observed.
- The object model of an opened `.btw` is outside these two types.
- Cursor MCP registration is missing, so `binary_session` was not called.
