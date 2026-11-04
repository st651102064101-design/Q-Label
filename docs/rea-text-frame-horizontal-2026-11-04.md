# Text selection frame horizontal fit — 2026-11-04

The requested Q LABEL change is to reduce the horizontal gap between single-line text and its selection frame. The local REA MCP catalog had no REA operations; the documented CLI fallback and earlier retained analysis were reviewed. D:/Programs/BarTend.exe SHA-256: 0414401957c22df9c7bee4771934ccb5921b490afabe32c6b03e44b7e3bbf4d3. The retained RichTextSimpleEditor evidence documented in rea-inline-text-commit-2026-10-29.md concerns TextChanged and LostFocus, not glyph or frame geometry. It does not establish BarTender behavior for this feature; native geometry remains unverified.

Q LABEL implementation: renderer.js uses measured text ink for plain single-line selection frame horizontal bounds and avoids the old additional horizontal outset. preview.js uses measured ink width for nonitalic filled text backgrounds. Wrapped, rich and special text retain existing frame behavior. Italic filled background geometry remains unchanged, and italic selection can retain a small gap due to skew geometry.

Verification: text-frame-horizontal.test.js exercises normal and wrapped bounds; text-frame-horizontal-runtime.js compares rendered glyph pixels with selection frame in an isolated Electron instance for Thai, Latin and italic text. Physical printer output and native BarTender parity were not tested.
