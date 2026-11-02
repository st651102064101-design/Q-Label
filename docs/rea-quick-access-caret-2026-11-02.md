# Quick access caret — 2026-11-02

The Undo history chevron in the title bar was drawing as a large icon. The requested look is the small Word caret in the user's screenshot, not a BarTender control.

## Workflow

- REA MCP is not connected in this session. Setup was not run.
- No BarTender artifact was inspected. This change does not claim native BarTender behavior.

## Cause

`.edbar button svg` sets every toolbar icon to 22×22. That rule outranks `.ribbon-undo-dropdown svg`, so the 10×6 chevron was stretched into a square. The Undo and Redo icons already had their own 17 px override.

## Mapping

The caret is an 8×5 px stroke, and both the page rule and the dropdown style use `!important` so the shared 22 px rule cannot stretch it. The click target stays a narrow button beside Undo.

The shared `.edbar button` rule still made that button 38 px with a border that turned green on hover, and the quick-access bar is a window drag region, so the click never reached the button. The caret now sits in the same control as Undo, outside the drag region. Hover paints one background behind both icons and does not draw a box around the caret.
