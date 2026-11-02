# Draft object placement — 2026-11-01

The editor showed fewer objects than the template card, and several of the objects that did appear painted outside the label. Clicks on those documents also stuttered.

## Workflow

- Read Superpowers `using-superpowers`, `systematic-debugging`, and `test-driven-development`.
- Read `docs/rea-bartender-workflow.md`. This session has no REA MCP namespace. Setup was not run.
- No new native layout measurement was taken. The existing A4A package remains the only verified native object import. These templates stay `verification.complete: false` and `scope: draft-xml-geometry`.

## What the drafts were doing

Accessory Box exports two pictures (`picture-0.png`, `picture-3.png`) beside `objects.xml`. The draft converter dropped every picture that had no supplied asset, so the logo and warning were absent.

Text kept its point size and drew at the string's natural width. AIAG B-3 Text 3 is 48 pt `14015248` inside a 46.99 mm XML box, so the glyphs crossed the label. The same pattern made MASTER LOAD and the B-5 lines overflow. Encoded barcode bitmaps then replaced the XML height with the bitmap aspect.

A text click rasterized the whole label at the printer DPI. At 600 dpi a multi-object label is large enough to stall the click, and pointer movement started that raster again for every text object.

## Mapping

The draft loader now passes those exported PNG files into the existing picture converter. Text is wrapped and auto-fit to the XML box, then clipped to the label size. Draft barcodes keep `height_mm` through `barcode_spec.draft_box`. Lines that remain left of the label after a half-width shift are moved on by their own leftmost point. Text hit testing uses 96 dpi once a document has at least eight objects, and hover skips the full-sheet raster above twelve objects.

This does not make barcode module width or text autofit match BarTender. A field marked `ConditionalPrintType="Never"` without a horizontal position, such as BMW Text 19, is still omitted.

## Overlap follow-up, 2026-11-02

The same draft templates still painted barcode digits on the bars. This session has no REA MCP namespace. Setup was not run. The placement rule below is a comparison of each template's embedded preview PNG with its existing `objects.xml` export. It is not REA feature evidence and it does not make the draft a verified native package.

BMW is 158.75 × 127 mm and AIAG B-3 is 177.8 × 101.6 mm. Where an object has `VerticalAlignment="Bottom"` and a bottom reference point, `Position.Y` matches a distance up from the label bottom. Supplier Master text with `ReferencePoint="BottomLeft"` and no vertical alignment stays top-down, so its number remains just above the barcode. Human-readable visibility `DataSource` matches the embedded preview when the character template is applied to substrings whose `HrVisible` is not false: `P123456789` displays as `1234567-89`, and `Q900` displays as `900`. That caption is drawn outside the bar box. A date source with output pattern `MMyy` displays `4/1/2022` as `0422`. Editor barcode rasters are capped at 96 dpi; print output is not. Module width and glyph width remain unverified.

## Corner, UPC, and sample text, 2026-11-02

REA MCP is still not connected. Setup was not run. The Accessory Box embedded preview places the UPC under the centered product name and keeps the warning inside the rectangular label. The draft was anchoring that UPC a second time, and the wizard's default rounded corner clipped the warning. A right-aligned BMW rule whose stored endpoints are on the left matches the thin rule under the right-hand cells in the embedded preview. Text 19 has no horizontal position, is marked never-print, and is the gray "Sample B-10" caption; it stays visible while designing and is omitted from print. None of this is a verified native package.
