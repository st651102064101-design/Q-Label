# Subscript and superscript implementation plan

> Use superpowers:executing-plans for inline implementation. User authorized execution after the 20-item behavior checklist.

Goal: working whole-object and selected-range x₂/x², with a shared baseline layout for SVG, canvas and inline editing, preserving source characters and base font size.

Architecture: extend TextRangeFormat with script=none/sub/super. Reuse formattedRangeLines for mixed baselines; script documents use an isolated SVG-backed inline editor with a transparent input and measured caret/selection. Add two toolbar buttons with exclusive toggle states and snapshot/reopen coverage. Existing plain editor remains the normal path.

- [ ] Task1: failing range and layout tests, then script-aware range model and shared SVG/canvas layout.
- [ ] Task2: toolbar whole-object, range and insertion formatting, inline caret/selection and editing.
- [ ] Task3: isolated Electron import/edit/undo/save/reopen and raster checks, independent review, version/changelog/inventory and basic suite.

Constraints: preserve concurrent work and sources. No native installation, no commit/push. Exact native Normal scaling and printer parity remain unverified.
