# Q LABEL brand differentiation from BarTender

**Date:** 2026-11-02 (updated v0.1489)  
**Audience:** Product, engineering, and legal review  
**Disclaimer:** Engineering record only — not legal advice.

---

## สรุปภาษาไทย (สำหรับทนาย)

Q LABEL เป็นแอปพลิเคชัน **Q Label** แยกจากผลิตภัณฑ์ BarTender ของ Seagull Scientific โดยตั้งใจแยก **trade dress** (สี หัวข้อ dialog โครง UI) ไม่ใช้ชื่อ “Template Manager” หรือ header สีเขียวแบบ BarTender

| หัวข้อ | การตัดสินใจ |
|--------|-------------|
| ชื่อแอป | **Q LABEL** / **Q Label document** (`.qlabel`) |
| สีหลัก UI | **Indigo** `#4f46e5` (ไม่ใช่เขียว brand ของ BarTender) |
| Dialog คลังแม่แบบ | ชื่อ **Label templates** + คำบรรยาย “Q LABEL library” |
| ไอคอนเอกสาร Explorer | **หน้ากระดาษมุมพับ + สี่เหลี่ยมเขียวตัว Q ขาว + เส้นเขียว 4 เส้น** (`q-page-v1458`) — แบบเดิมที่ใช้ใน v0.1458 ถึง v0.1489 ผู้ใช้สั่งให้กลับมาใช้เมื่อ 29 ธันวาคม 2026 แทนป้ายเอียง (`label-tag-v1490`) **ข้อที่ควรให้ทนายดู:** v0.1490 เคยเลิกใช้แบบนี้เพราะใกล้กับรูปไฟล์ Word (มุมพับ สี่เหลี่ยมเขียวด้านซ้าย เส้น 4 เส้น) |
| ไอคอนแอป (taskbar) | Gradient **indigo** (`build/icon.svg`) |
| Page Setup stock | ข้อความ **Manufacturer catalog** (ไม่เขียน “BarTender catalog”) |
| เว็บ catalog บริษัทที่สาม | **ไม่ฝัง** ใน UI; IPC เก่าชี้ให้ใช้ dialog ในแอป |
| รูป preview / filter ใน Label templates | ไอคอนตัวกรองใช้ **SVG ในแพ็ก**; thumbnail โหลดจาก CDN ภายใน (user ไม่เห็นชื่อ BarTender ในข้อความ UI) |
| ชื่อบนการ์ด template | ชื่อจากไฟล์/catalog ต้นทาง (เช่น มาตรฐานอุตสาหกรรม) — ไม่ rebranded |

แหล่งข้อความที่ user เห็น: `lib/qlabel-brand-ui.js`, `gui/qlabel-brand-ui.js`.

---

## Product identity

- Application name: **Q LABEL** (`lib/application-brand.js`).
- Document type: **Q Label document** (`.qlabel`), ProgID `QLabel.LabelDocument`.
- Windows document icon: `qlabel-file-v1458.ico` / `qlabel-project.svg` — a page with a folded corner, a green square with a white Q and four lines from dark to light green. This design was in use from v0.1458 to v0.1489, and the user asked for it back on 29 December 2026; it replaces the rotated label tag of v0.1490. For legal review: v0.1490 had left this design on purpose, because the folded corner, the badge on the left and the four lines are close to the Word document icon. Distinct from the **rounded-square app** icon.

## Trade dress (UI chrome)

| Token | Value | Usage |
|-------|--------|--------|
| `--accent` | `#4f46e5` | Ribbon, primary buttons, selection, rulers, Label templates header |
| `--accent-hover` | `#4338ca` | Hover / pressed primary |
| `--accent-soft` | `#eef2ff` | Sidebar hover, editable badges |
| `--accent-strong` | `#3730a3` | Strong accent text on soft backgrounds |
| `--ok` | `#059669` | Success only — not brand chrome |

BarTender-like **green** (`#16a34a`) is not used for application chrome as of v0.1487.

## Screen and dialog naming (user-visible)

| Surface | Q LABEL name | Avoid |
|---------|--------------|--------|
| Template library modal | **Label templates** | Template Manager, Template Browser (as product title) |
| Modal subtitle | Browse designs from your **Q LABEL library** | “Manage your templates” (BarTender phrasing) |
| New Document wizard library notice | Q LABEL preview/import message | Subscription / maintenance copy mimicking BarTender |
| Page Setup → predefined stock | **Manufacturer catalog** | BarTender catalog |
| Legacy cloud IPC | Message box: use in-app **Label templates** | Embedded `templatebrowser.bartendercloud.com` window |

## Media and third-party endpoints (not user-facing copy)

These URLs are **implementation** for compatibility; they must not appear in labels, titles, or marketing strings inside Q LABEL:

- Template preview images: normalized via `gui/template-library-media.js` (S3 → CDN rewrite).
- Filter definitions: **local JSON** under `gui/assets/template-browser/filters/`.
- Filter tab/tile icons: **packaged SVG** under `gui/assets/template-browser/` (v0.1489+).
- Catalog metadata file `template-library-catalog.js` may still contain vendor URLs for download; UI does not display those hostnames.

## Compatibility vs. affiliation

- Importing `.btw`, `mfg.stk`, and industry folder layout supports **file compatibility**, not co-branding.
- REA/native analysis may reference BarTender artifacts in **internal** docs under `docs/rea-*`; those are not shown to end users.

## Verification (automated)

- `test/application-brand.test.js` — product identity and brand UI strings.
- `test/template-browser.test.js` — **Label templates** title, indigo chrome, packaged filter icons, no “Template Manager” in dialog text.
- `test/template-library.test.js` — main process does not load third-party catalog website.

## Change log (design decisions)

| Version | Decision |
|---------|----------|
| v0.1487 | Indigo accent globally; remove green UI chrome |
| v0.1488 | Rename library dialog; manufacturer catalog label; block embedded vendor catalog webview |
| v0.1489 | Packaged filter icons; local-only filter JSON; media URL helper; this legal-facing doc expanded |
| v0.1490 | `.qlabel` document SVG/ICO geometry replaced (label-tag v1490); silhouette test in `test/document-icon-geometry.test.js` |
| v0.2068 | `.qlabel` document icon back to the earlier design that the user asked for (q-page v1458). The ICO is the untouched original; its lost SVG source was rebuilt from the saved 256 px picture and is compared with it in `test/document-icon-runtime.js` |
| v0.1492 | Add-a-filter tiles use per-item Q LABEL SVGs in `gui/assets/template-browser/item-icons/` (54 items); `test/template-browser-filter-icons.test.js` |

## Silhouette self-check (engineering)

1. The document icon is the earlier picture that the user asked for: do not draw it again. `node scripts/build-document-ico.js` copies `qlabel-file-v1458.ico` to the two older file names.
2. Compare it side by side with the application icon: page with a Q square, not a rounded square alone.
