# Home skeleton geometry, 2026-10-30

User asks skeleton to match Q LABEL Home, with saved list/grid and last known row count. Applied using-superpowers, systematic debugging, brainstorming, TDD and verification-before-completion. REA MCP catalog absent, checkout README and MCP contracts absent; same-feature prior investigation in docs/rea-home-skeleton-2026-10-22.md has no matching native feature evidence. Installed BarTend.exe SHA256 0414401957c22df9c7bee4771934ccb5921b490afabe32c6b03e44b7e3bbf4d3 and BtEnu.dll SHA256 c2e506295a94ce0378f86f522732f3055225ad8babdd3c99a8065302f1f88e0b. This is matching Q LABEL's own Home, not claiming native BarTender appearance.

Isolated Electron test placed skeleton beside real Home with 5 projects: before correction list y=401 vs 411 and grid y=377 vs 383, heights 106 vs 143. After correction list x=190 y=411 w=1004 h=62 for both, grid x=190 y=383 w=242 h=143 for both. Cached recent count/view are used initially; after list load hidden recent templates are filtered. Tests do not establish every viewport or pixel parity. No physical printer test.

Pending Documents prototype changes are separate and were not deployed; installed renderer was patched only in the skeleton filter, not copied from the working tree. Release deployed with same-window reload, user authorized loss of unsaved edits.
