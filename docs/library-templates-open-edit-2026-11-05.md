# Label templates: เปิดและแก้ไขได้ทุกเทมเพลต (2026-11-05)

> **สถานะหลังเอกสารนี้ (2026-11-05):** Template library ถูกปิดใช้ (v0.1800) และข้อมูลวัตถุ 476 ไฟล์ถูกถอดออกจากแอปใน commit `a3eed5d9` เก็บนอก repo ผลทดสอบด้านล่างคือสถานะตอนที่ข้อมูลยังแพ็กอยู่ การเปิดสวิตช์กลับต้องมีข้อมูลที่ได้รับอนุญาตหรือสร้างเองและให้ทนายตรวจก่อน


ผู้ใช้แจ้งว่า "เลือกเทมเพลตได้ แต่การกดบางใบมักมีบั๊ก" โดยไม่ระบุใบหรืออาการ จึงทดสอบกดครบ 480 การ์ดด้วยเส้นทางเดียวกับผู้ใช้ จัดกลุ่มตามต้นเหตุ แก้ที่ต้นเหตุ และทดสอบซ้ำ เอกสารนี้เป็น evidence record ของงานนี้ ตามข้อกำหนดใน `AGENTS.md`

## 1. กระบวนการที่ใช้

- Superpowers ที่อ่านและใช้: `using-superpowers`, `systematic-debugging` (ทุกข้อแก้เริ่มจากหาต้นเหตุจาก sweep, ไม่เดา), `test-driven-development` (เขียนเทสต์ที่ล้มก่อน ถ้าเขียนหลังโค้ดก็ทำ mutation check ว่าเทสต์ล้มจริงเมื่อโค้ดผิด)
- REA: อ่าน `reverse-engineer-anything/SKILL.md`, `docs/rea-bartender-workflow.md` และ `docs/managed-code-analysis.md` ใน checkout ของ REA
  - checkout ที่พบ: `D:/Projects/_to_delete/rea`, origin `https://github.com/morluto/rea.git`, revision `9341b116efddefc2bcdd8208d27d6e4ea78cc507` (2026-10-26) ไม่มี `../rea` ตามที่ `AGENTS.md` ระบุ
  - CLI ที่รันจริง: REA 6.7.0 ผ่าน `scripts/rea-local.ps1` (แพ็กเกจ `rea-agents@6.7.0` ที่แคชไว้) revision ของ checkout และเวอร์ชัน CLI ไม่ตรงกัน ตามที่บันทึกไว้ใน `docs/rea-bartender-workflow.md`
  - REA MCP: session นี้ไม่มี tool namespace ของ REA (ไม่มีใน tool catalog) จึงใช้ CLI fallback ตามเอกสาร ไม่ได้รัน `setup`/`doctor`

## 2. หลักฐานจาก BarTender (REA)

| ไฟล์ | SHA-256 | คำสั่ง | Evidence | ผล |
| --- | --- | --- | --- | --- |
| `D:/Programs/Seagull.TemplateBrowser.dll` | `7bd51bbd0c668f01c87fc904e2199b12607ad0a13a22f09efa5a697022a21f87` | `inspect-managed-artifact --json` | `ev_4a34c1f92d624f86d51f454da0728243d228d70632b002af6dd6630029255de5` | PE/CLI x86_64, dotnet-framework, IL-only |
| ไฟล์เดียวกัน | เดียวกัน | `inspect-managed-members --json` | `ev_7b87416ea51dc184793a59c018e359147398f79ac317796049fccd3a3ba8f2fa` | coverage `complete`, 9 types, 61 ldstr literals, call edges ครบ (MVID `150e39b1-102c-43ae-a2b9-627b4da776b7`) |
| `D:/Programs/BarTend.exe` | `0414401957c22df9c7bee4771934ccb5921b490afabe32c6b03e44b7e3bbf4d3` | `inspect-managed-members --json` | `ev_c7b3fb4fd92692ed8b288faa448fa997607d9a0af1d0544b9df0cdd353ee2099` | coverage `unavailable`: `resource-limit` ที่ `metadata.representation` offset 7953088, "Managed metadata exceeds the 67108864 byte representation budget" |
| `D:/Programs/BarTend.exe` | เดียวกัน | `trace --query StartTemplateBrowser` | (ไม่มี evidence) | `provider_unavailable`: ghidra ปฏิเสธ `managed_target_unsupported` (Windows Ghidra P0 รับเฉพาะ native), candidate `ghidra, hopper, ida, kuna` ใช้ไม่ได้ |

ผลเต็มของ `Seagull.TemplateBrowser.dll` เก็บที่ `D:/QLabel-agent-work/template-sweep-20261104/templatebrowser-members.json` (ของ `BarTend.exe` ที่ `bartend-members.json` เป็น UTF-16 เพราะ redirect จาก PowerShell)

### สิ่งที่ยืนยันได้ (Seagull.TemplateBrowser.dll)

เป็น native behavior ที่ REA ถอดจาก call edges และ ldstr literals ของ assembly ไม่ได้รันโค้ดเป้าหมาย:

1. `TemplateBrowserManager.LaunchTemplateBrowser` เรียก `IsInternetAvailable` ก่อนเปิด ถ้าไม่มีอินเทอร์เน็ตแสดง `MessageBox` ข้อความ "Internet is required to access Template Library" แล้วไม่เปิดหน้าต่างเลือก (literal มี `8.8.8.8` ใช้ตรวจการเชื่อมต่อ)
2. หน้าเลือกเป็น WebView2 (`Microsoft.Web.WebView2`) ที่โหลด URL จาก registry `SOFTWARE\Seagull Scientific\BarTender\General` ค่า `TemplateBrowserURL` ค่าเริ่มต้น `https://templatebrowser.bartendercloud.com/bttemplatebrowser/` และล้าง browsing data ตอนเริ่ม ใส่ header ห้ามแคช (`Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`) ให้ทุก request
3. เมื่อเลือกเทมเพลต หน้าเว็บส่งข้อความ (URL ของไฟล์) กลับมายัง host `OnWebMessageReceived` ถอดรหัส URL (`WebUtility.UrlDecode`) แล้วปิดฟอร์ม; ข้อความ `Close` ปิดฟอร์มโดยตรง
4. หน้าต่าง `Escape` ส่ง `Close` ไปยัง host เฉพาะเมื่อไม่มีแผงตัวกรองเปิด (`showFilter` ว่างหรือเท็จ) ตรงกับที่ Q LABEL ทำอยู่แล้ว (Escape ปิดแผงตัวกรองก่อน แล้วปิดหน้าต่าง)
5. `TemplateFetcher.SaveTemplateToTempFileAsync`: `HttpClient.GetAsync` -> `EnsureSuccessStatusCode` -> อ่านเข้า `MemoryStream` ทั้งไฟล์ -> `Path.GetTempFileName` -> `File.WriteAllBytes`; ข้อยกเว้นถูกจับแล้วเขียน `Console.WriteLine("Exception: ...")` และ `DeleteTempFile` ลบไฟล์ชั่วคราว เส้นทางนี้ไม่เหลือไฟล์ครึ่งเดียว
6. ภาษา/หน่วยที่ส่งให้หน้าเว็บ: `LanguageMap` (de, fr, es, it, cs, da, en, fi, ja, ko, nl, no, pl, sv, th, pt, pt-PT, zh-*), `VersionMap` รูปแบบ `xx.x`, หน่วยเริ่มต้น `inches`
7. literal ทั้ง 61 รายการไม่มีคำว่า preview, editable หรือ read-only: BarTender ไม่มีสถานะ "Preview only"/"Editable only" ใน browser นี้ สองป้ายนี้เป็นของ Q LABEL เอง

### หลักฐานเพิ่ม (หลังติดตั้ง PowerShell 7.6.9 ตามที่ผู้ใช้อนุญาต) : ผลจากเครื่องมือภายนอก ไม่ใช่ REA

ติดตั้ง `Microsoft.PowerShell` 7.6.9 ด้วย winget (ระดับผู้ใช้) แล้วใช้ทางสำรองของโปรเจกต์ (`scripts/rea-alternatives/read-metadata.ps1`) กับ `D:/Programs/BarTend.exe` SHA-256 `0414401957c22df9c7bee4771934ccb5921b490afabe32c6b03e44b7e3bbf4d3` (MVID `ca045b3f-f077-4eb2-959f-78487b4d60d1`, 2,434 types, 17,648 methods เท่ากับบันทึก 2026-10-20) และสคริปต์อ่าน IL เฉพาะที่เขียนเพิ่ม `template-sweep-20261104/tools/read-il-calls.ps1` ซึ่งอ่านไฟล์อย่างเดียว ไม่โหลดหรือรันเป้าหมาย ผลเก็บที่ `bartend-template-methods.json` และ `bartend-il-calls.json` ข้อมูลนี้มาจาก System.Reflection.Metadata ไม่ใช่ evidence ของ REA

พบ 2 เมธอด (build-local token ใช้ได้กับ SHA-256 และ MVID ข้างบนเท่านั้น):

1. `ClrFormsSupport.StartTemplateBrowser` token `0x06000815` RVA 6743968 (IL) ลำดับการเรียกใน IL: `CultureSupport.get_CurrentCultureName`, `GetAppVersionNumberString`, `GetDefaultUnits`, สร้าง `TemplateBrowserManager`, ใช้ literal `"mm"` กับ `"inches"` (เลือกหน่วยที่ส่งให้หน้าเว็บ) แล้วเรียก `TemplateBrowserManager.LaunchTemplateBrowser` ตรงกับที่อ่านได้จาก `Seagull.TemplateBrowser.dll` คือ BarTender ส่งภาษา เวอร์ชัน และหน่วยไปให้หน้าเว็บ
2. `SAboutDialog.IsTemplateBrowserAllowed` token `0x06002b8c` RVA 9455268 (IL) อ่าน registry `HKLM\SOFTWARE\Seagull Scientific\BarTender\General` ค่า `TemplateBrowserOverRide` แล้วเรียก `BarTenderLicenseInfo.IsTemplateBrowserCompatible` นั่นคือ การเปิด Template Browser ขึ้นกับ edition/สิทธิ์ของไลเซนส์และค่า override ไม่ได้ขึ้นกับตัวไฟล์เทมเพลต

ยังไม่รู้: ใครเรียกสองเมธอดนี้และ BarTender เปิด `.btw` ที่ได้รับกลับมาอย่างไร การสแกน byte ของ opcode call/callvirt ที่ชี้ token ทั้งสองในทั้งไฟล์ไม่พบผู้เรียก (ผู้เรียกเป็นโค้ด native ของ C++/CLI ที่เรียกผ่านทางอื่น) และสคริปต์นี้ไม่ถอดโค้ด native ต้องใช้ Ghidra กับ `inspect-native.ps1` ต่อ ซึ่งผมไม่ได้ทำ จึงยังไม่อ้างว่าการเปิดเอกสารของ Q LABEL ตรงกับ BarTender

### สิ่งที่ยังไม่รู้ (blocker เดิม ก่อนติดตั้ง pwsh)

- หลังได้ไฟล์ `.btw` แล้ว BarTender เปิดอย่างไร (`StartTemplateBrowser`, `IsTemplateBrowserAllowed`, `IsTemplateBrowserCompatible` ใน `BarTend.exe`) REA วิเคราะห์ไม่ได้: `inspect-managed-members` เกินงบ metadata 64 MiB และ Ghidra ไม่รับ managed PE
- ทางสำรองของโปรเจกต์ (`scripts/rea-alternatives/read-metadata.ps1`, `inspect-native.ps1`) ต้องใช้ PowerShell 7 (`pwsh`) ซึ่งตอนนั้นไม่ได้ติดตั้ง (ติดตั้งแล้วภายหลังตามที่ผู้ใช้อนุญาต ดูหัวข้อด้านบน) และ Windows PowerShell 5.1 ไม่มี `System.Reflection.Metadata` `AGENTS.md` ห้ามติดตั้งซอฟต์แวร์โดยไม่ได้รับอนุญาต จึงไม่ได้ติดตั้ง
- สิ่งที่สแกนด้วยเชลล์ธรรมดา (ไม่ใช่ REA): `grep -a -o` พบชื่อ `StartTemplateBrowser` (2), `IsTemplateBrowserAllowed` (2), `IsTemplateBrowserCompatible` (1), `TemplateBrowserManager`, `LaunchTemplateBrowser`, `SaveTemplateToTempFileAsync`, `TemplateFetcher` ใน `BarTend.exe` อย่างละครั้ง เป็นเพียงการยืนยันว่ามีชื่อเหล่านี้ ไม่ใช่พฤติกรรม
- จึงไม่ยืนยันว่า Q LABEL ตรง BarTender ในส่วนการเปิดเอกสาร BarTender เปิด `.btw` เต็มรูปแบบ Q LABEL ใช้ข้อมูลวัตถุที่ export จาก BarTender (draft)

## 3. แมปหลักฐานกับ Q LABEL

| พฤติกรรม | BarTender (REA) | Q LABEL หลังแก้ | ฐานของการแก้ |
| --- | --- | --- | --- |
| ดาวน์โหลดไฟล์ | อ่านเข้าหน่วยความจำ ตรวจสถานะ HTTP แล้วเขียนไฟล์ ไม่เหลือไฟล์ครึ่งเดียว | เขียนไฟล์ชั่วคราว ตรวจขนาด/ส่วนหัว BTW แล้วค่อยย้ายเป็นแคช ลบเมื่อพลาด | ตรงกับ REA (ผลลัพธ์), วิธีเขียนต่างกัน |
| ไม่มีอินเทอร์เน็ต | MessageBox "Internet is required..." ไม่เปิด browser | ข้อความผิดพลาดชัดเจนใน wizard (timeout/ขาดการเชื่อมต่อ) ไม่ค้าง | ตรงกับ REA ในเจตนา ข้อความและจังหวะต่างกัน |
| Escape | ปิดแผงตัวกรองก่อน แล้วปิดหน้าต่าง | เหมือนเดิม | ตรงกับ REA (ไม่ได้แก้โค้ด) |
| ป้าย Preview only / Editable only | ไม่มี | ป้าย Editable objects / Editable draft / Preview only | Q LABEL เอง ไม่ใช่ parity |
| เปิดเอกสารหลังเลือก | เปิด `.btw` จริง | เปิดจาก export วัตถุของไฟล์ (draft) | ยังไม่มีหลักฐาน REA (blocker ข้างบน) |

## 4. วิธีทดสอบ

- สคริปต์ Electron `sweep-runtime.js` (นอก repo) ใช้ `appData`, `documents` และ `TEMP` ชั่วคราวแยกต่อ shard ไม่แตะโปรไฟล์ผู้ใช้ ไม่ปิดแอปที่ผู้ใช้เปิดอยู่ (แอปนั้นเป็นอีก process) คำสั่ง: `run-ids.sh <label> <shards> <ids>`
- ต่อเทมเพลต: เปิด New Document, เลือก Select template from library, ค้นหาและกดการ์ดจริง, รอ wizard เตรียมไฟล์, Finish, รอ editor; บันทึกข้อผิดพลาด renderer/console, จำนวนวัตถุ, ขนาด, SVG ของ editor, raster สำหรับเทียบกับรูปตัวอย่างใน BTW (f1 ของ ink), การเลือกวัตถุ, แก้ข้อความ, undo, บันทึก, เปิดกลับ และเวลา redraw หลังแก้
- เกณฑ์ผ่าน (ใช้ชุดเดียวกันก่อนและหลัง): เปิดสำเร็จ, ไม่มีข้อผิดพลาด renderer, วาดได้และบาร์โค้ดครบ, เลือก/แก้/undo/บันทึก/เปิดกลับได้เหมือนเดิม, ป้ายบนการ์ดตรงกับสิ่งที่เปิดจริง, ขนาดตรงกับขนาดบนการ์ด
- ข้อจำกัดของ sweep: f1 เทียบ ink กับรูปตัวอย่าง ไม่ใช่การเทียบพิกเซลกับ BarTender; barcode/QR วาดแบบ async อาจไม่ครบเมื่อเครื่องโหลดหนัก จึงรอให้ raster นิ่งก่อนวัด; sweep ไม่ได้ทดสอบการพิมพ์จริง

## 5. ผล

ก่อนแก้ (baseline, sweep ครั้งแรก): เปิดได้ 479/480 (1 ใบค้างเกิน 60 วินาที), ป้ายการ์ด Preview only 479 ใบแต่ wizard เปิดเป็น draft แก้ได้ทั้งหมด (ป้ายไม่ตรงความจริง 480/480), ขนาดไม่ตรงการ์ด 203 ใบ, บันทึกแล้วเปิดกลับตำแหน่งต่างจากเดิม 12 ใบ, แก้ข้อความไม่ได้ 15 ใบ, ข้อผิดพลาด renderer 3 ใบ, ความตรงของ ink กับรูปตัวอย่าง (f1) ดี 215 / พอใช้ 103 / ต่ำ 153 / ไม่มีรูป 9

หลังแก้ (sweep สุดท้าย 480 ใบ, ตาราง: final/final-graded.csv): เปิดได้ 480, ไม่มีข้อผิดพลาด renderer 480, วาดครบ 480, เลือก/แก้/undo/บันทึก/เปิดกลับได้ 480, ป้ายการ์ดตรงกับที่เปิดจริง 480, ขนาดตรงการ์ด 479 ผ่านทุกเกณฑ์ 479 ไม่ผ่าน 1, f1 ดี 403 / พอใช้ 38 / ต่ำ 32 / ไม่มีรูป 7 (มัธยฐาน 0.87), เวลาเปิดทั้งแถว มัธยฐาน 4.0 วินาที สูงสุด 21 วินาที, redraw หลังแก้ข้อความสูงสุด 1.3 วินาที (เดิมเทมเพลต 117 วัตถุรอ 11.4 วินาที)

Preview only: 0 ใบ ป้ายเป็น Editable draft 479 ใบ และ Editable objects 1 ใบ (A4A) 

## 6. ต้นเหตุและการแก้

1. ขนาด mm/cm อ่านเป็นนิ้ว (68 ไฟล์) แก้ `parseSizesString`
2. ขนาด label ถูกแทนด้วยขอบวัตถุ/สต็อกที่เดา และ fit ซ้ำทุกครั้งที่เปิด แก้ `draft-sheet.js` ใช้ขนาดที่ไฟล์กำหนด fit ครั้งเดียว
3. ข้อความ/บาร์โค้ดว่างจาก source ที่ประเมินไม่ได้ (97 เทมเพลต) แสดงค่าตัวอย่างที่เก็บ และแจ้งชื่อ source ที่ไม่ได้ใช้ transform
4. วัตถุไม่มีตำแหน่ง (ค่าเริ่มต้น 0 mm) ถูกตัวแปลงปฏิเสธ กลายเป็นกล่องข้อความชื่อวัตถุ 279 อัน
5. รูปใหญ่เกิน 4096 px ถูกทิ้ง 15 รูป ตอนนี้ย่อ
6. บาร์โค้ดที่เข้ารหัสค่าตัวอย่างไม่ได้ (98 อัน) ทำให้บาร์โค้ดอื่นที่ใช้ source เดียวกันว่างตาม ตอนนี้เป็น Code 128 ตัวแทนที่แจ้งไว้
7. ข้อมูลวัตถุอ่านจาก D:/ ของเครื่องนี้ ไม่ได้แพ็กกับแอป: เครื่องอื่นเปิดเป็น preview อย่างเดียวทั้ง 480 ใบ ตอนนี้แพ็ก 13.3 MB
8. ป้ายการ์ด Preview only ไม่ตรงความจริง ตอนนี้ขึ้นตามที่เปิดจริง
9. ดาวน์โหลดหลุด/ค้าง/แคชเสีย/ชื่อแคชชน
10. ข้อความว่างทำให้แก้ไขไม่ได้ (`getStartPositionOfChar`)
11. ช้าเมื่อวัตถุมาก: formatter วันที่สร้างซ้ำ, cache key มีข้อมูลต้นฉบับ, resolve เอกสารซ้ำต่อวัตถุ
12. wizard ปัดขนาดเป็น 0.1 นิ้ว, เลือกซ้อนกันได้ผลของอันเก่า, รูปทรงมุมโค้งเสมอ

ทุกข้อมี test ที่ล้มก่อนแก้ ข้อที่เขียนหลังโค้ดทำ mutation check แล้วยืนยันว่า test ล้มเมื่อโค้ดผิด (รายการใน UNIT_TEST_BASIC.md)

## 7. ที่ยังเหลือและคำถามถึงผู้ใช้

- Preview only ที่เหลือ 0 ใบ แต่ 479 ใบเป็น draft ไม่ใช่แพ็กเกจที่ยืนยันแล้ว (เฉพาะ A4A) 169 เทมเพลตมี placeholder รวม 272 วัตถุ: Shape 73, Table 15, GridLayout 14, RichText 14 ที่ตัวแปลงเดิมยังสร้างไม่ได้ และบาร์โค้ดที่ Q LABEL ยังเข้ารหัสจากค่าตัวอย่างไม่ได้ (GS1 DataMatrix/QR/DataBar, MaxiCode ฯลฯ) ทำให้รูปคนละแบบกับต้นฉบับ f1 ต่ำ 32 ใบ ซ่อมต่อได้เมื่อมีหลักฐานของวัตถุแต่ละชนิด
- เลขซีเรียล สคริปต์ VB และ transform บางชนิด (58 เทมเพลต) แสดงค่าตัวอย่างที่เก็บ ไม่นับขึ้นหรือคำนวณใหม่ การพิมพ์จริงยังไม่ได้ทดสอบ
- การ์ด VDA 4994 KLT2 - RFID Version: แค็ตตาล็อกระบุ 8.268 x 1.654 นิ้ว แต่ไฟล์เป็น 8.27 x 2.91 และชื่อการ์ดสลับกับ KLT1 เป็นข้อมูลแค็ตตาล็อกต้นทาง ไม่ได้แก้ ไม่ใช่ข้อผิดพลาดการเปิด
- การ์ดซ้ำ 3 ใบในแค็ตตาล็อกคลาวด์ (VDA 4994 KLT1/KLT2 German, KLT1 RFID) ใช้ไฟล์เดียวกัน
- แถวที่ค้าง: เมื่อรัน 4-5 shard พร้อมกัน 13-23 แถวค้างเกิน 2 นาที (stack ที่จับได้อยู่ใน ribbon `syncSelectionCommands`) แต่เปิดได้ทุกใบเมื่อรันแยก จึงสันนิษฐานว่าเป็นโหลดเครื่องของสคริปต์ทดสอบ ยังไม่ยืนยันและไม่ได้เทียบกับผู้ใช้จริง
- การเปิดเอกสารเทียบ BarTender: ไม่มีหลักฐาน REA ของ `StartTemplateBrowser` (BarTend.exe เกินงบ metadata 64 MiB, ไม่มี pwsh 7) จึงไม่อ้างว่าตรง BarTender
- คำถามถึงผู้ใช้: (1) ต้องการให้ต่อด้วย Ghidra/inspect-native.ps1 เพื่อหาโค้ด native ที่เปิด .btw หลังเลือกเทมเพลตหรือไม่ (2) วัตถุกลุ่ม Shape/Table/GridLayout/RichText ต้องการให้ทำต่อหรือไม่ ต้องมีหลักฐานของแต่ละชนิดก่อน ไม่เดา
