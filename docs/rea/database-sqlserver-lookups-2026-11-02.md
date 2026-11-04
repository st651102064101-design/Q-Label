# SQL Server catalog lookup evidence

Part1 of the approved SQL Server/Azure follow-up. Inline executing-plans, TDD and existing isolated worktree. Current installed floorv0.1418 preserved. Plan approved2026-11-02 after the user explicitly chose isolated test data. No installed application change.

REA6.7.0 CLI fallback because no connected REA MCP operation is advertised; inspect-analysis-view schema checked (inputJson), current checkout README/contracts and managed artifact/recovery instructions applied. Checkout morluto/rea revision9341b116efddefc2bcdd8208d27d6e4ea78cc507. Matched Configuration SHA25658a455d3e46cbbfbcd71c0ce0a1ac6d9a87e66297d67fbacfd964bf75ab4cf56 and Core8b0cd26a076aa21e543236f4f401c7f7370fb1166fe8c06116b37cc247180e80.

Requeried sql-table-methods-request.json; output next-sql-view-20261102.json, Evidence ev_7ca1aa381b7918cc572ea216042d65479a68b2796cce5800a7200ed15b81df3e. next-sql-matched-findings-20261102.json retains native OnConnectionPanelPropertyChanged calls to IsConnectionProperty, invalidating IsTransitionValid, ShouldStartLookup, StartDatabaseLookup and UpdateNavigationStateForRunMode. Native TestConnection calls DbSchemaEngine.TestConnection. Exact native debounce interval is unknown.

Mapping: catalog-lookups owns a WeakMap of window/lookup identity and generation, maximum8 slots,15-second owned helper cancellation, typed sanitized errors and result projection. IPC exposes additive cancellation and scoped metadata while preserving legacy one-shot shape. Native SQL form invalidates immediately, waits250ms between property edits, retains manual input and cancels/disposes on detach.250ms is a Q LABEL choice, not observed native timing. No credential store or native TLS UI equivalence asserted.

TDD: missing module observed RED before additive helper; five helper cases GREEN, then delayed stale cancel and three UI cases observed RED. New cancellation IPC route observed RED before implementation. All78 targeted cases pass after integration. Full basic verification follows before task completion.

Read-only real probe: ODBC Driver17 connects to local SQL Server15.00.2000 at localhost\BARTENDER/master and executes SELECT1; no user databases/tables read or modified. Actual catalog/fixture records remain Task3. SQL-auth and Azure endpoints unavailable and not claimed passing. Native recovery prompt and physical printer untouched.
