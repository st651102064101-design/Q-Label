# Template card preview — 2026-11-01

The installed A4A Label card showed the text “Label preview” because its catalog `thumbnail_url` is empty. Cloud cards already have a preview URL.

## Workflow

- Read Superpowers `using-superpowers`, `systematic-debugging`, and `test-driven-development`.
- Read `D:/Projects/rea/README.md`, `docs/rea-bartender-workflow.md`, and the identity/CLI sections of `../rea/docs/mcp-contracts.md`.
- This session’s tool catalog has no REA MCP namespace. Setup was not run. The CLI member inspection was not repeated.

## Artifact identity

`D:/Programs/Seagull.TemplateBrowser.dll` SHA-256 `7bd51bbd0c668f01c87fc904e2199b12607ad0a13a22f09efa5a697022a21f87`.

That hash matches `docs/rea-template-manager-layout-2026-10-22.md` and `docs/rea-part-g-template-open-2026-11-01.md`. Those records already show that `TemplateBrowserForm` hosts `https://templatebrowser.bartendercloud.com/bttemplatebrowser/` and does not draw the cards as WinForms controls. The same layout record notes that the catalog S3 thumbnail address returns 403 and `https://bartender-images-cdn.bartendercloud.com/` returns 200. This task reuses that finding for the same DLL and the same hosted preview images.

## Q LABEL finding

The visible grid is the cloud catalog plus installed templates whose own file is editable. The installed A4A row is the extra card. Its `thumbnail_url` is `""`, so `renderGrid` drew the fallback. The cloud row for `A4A Label.btw` already has `TemplateImages/previewLow/A4A+Label.png`.

Across the frozen catalog, 189 installed rows can borrow one cloud thumbnail for the same file name. Ten installed rows have no cloud thumbnail. No file name maps to two different cloud thumbnail URLs.

## Mapping

`publishedThumbnail` uses a card’s own URL. When that is empty and exactly one cloud thumbnail matches `btw_file_name`, the card uses that URL and the existing S3-to-CDN rewrite. The borrowed image is the published preview. It does not make the installed file a verified native package.

## Verification

`node --test test/template-browser.test.js` covers the A4A card. The full basic suite result belongs in `test/basic-unit-result.json`.
