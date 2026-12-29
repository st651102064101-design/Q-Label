# เตือนเมื่ออ่านค่าของแหล่งข้อมูลไม่ได้ · หลักฐานและผลตรวจ v0.2067

คำขอของผู้ใช้: "แก้ให้ Properties เตือนเมื่ออ่านค่าไม่ได้ แทนการทิ้งการผูกเงียบ ๆ"

## กติกาที่ใช้

- Superpowers: `systematic-debugging` (หาสาเหตุก่อนแก้), `test-driven-development` (เขียนเทสต์ให้ไม่ผ่านก่อน), `verification-before-completion`
- REA: skill `reverse-engineer-anything` รุ่น 42 และ CLI `rea-agents` 6.7.0 จาก npm cache ที่มีอยู่แล้วในเครื่อง ไม่ได้ติดตั้งอะไรเพิ่ม ไม่มี REA MCP ในเซสชันนี้ จึงใช้ CLI
- โฟลเดอร์ `../rea` ที่ AGENTS.md อ้างถึงไม่มีแล้ว สำเนาเดิมอยู่ที่ `D:/Projects/delete/_to_delete/rea`

## สิ่งที่อ่านได้จาก BarTender 12.2.2

| ไฟล์ | SHA-256 | หลักฐานจาก REA |
| --- | --- | --- |
| `D:/Bartender/BtEnu.dll` | `2c4b872d7ddf863dd09c67cfbc0f25d7b611133187422e1288053c8ca343beac` | `inspect-pe-resources` · `ev_1ecdb2cac3fd2ce7c4b6b59d3e7171bb4dc8d3ddc2b77ce8b1c72de202a3ae8b` |
| `D:/Bartender/BarTend.exe` | `eacd6041eb29c9b19e1a2c33be761e1f8486b9810707d013f57fab2f0f2c9956` | `inspect-managed-artifact` · `ev_88ff97681bf931bfbdb2ead181446790f35b0d0e727830fd91b257a9abebef4b` (mixed C++/CLI, x86_64) |

ข้อความในตาราง STRINGTABLE ของ `BtEnu.dll` ตำแหน่งมาจาก REA การถอดข้อความ UTF-16 ใช้สคริปต์ของเราเอง

| ID | ข้อความ |
| --- | --- |
| 64320 | `'%1' encountered an error opening a file. %2 %3` |
| 64283 | `File is not found: %s` |
| 64291 | `A script error occurred in object %1:` |
| 1973, 1356 | `<Script Error>`, `<Empty>` |
| 16504 | `This data source cannot reference itself. Please select a different data source.` |

ดูจากหน้าต่าง BarTender จริง (ไม่ใช่ผลของ REA) บนสำเนาฉลากที่เปิดเอง ไม่ได้สั่งพิมพ์:

- ปิด Properties ขณะไฟล์หายได้โดยไม่มีคำเตือน การผูกและชื่อไฟล์ยังอยู่ ค่าเป็น `<Empty>` หรือ `<Script Error>`
- หน้าออกแบบทำกรอบแดงและกากบาทบนวัตถุ
- การพิมพ์และตัวอย่างพิมพ์หยุดพร้อมชื่อวัตถุ

**ยังไม่รู้:** ฟังก์ชันใดใน `BarTend.exe` ที่ใช้ข้อความเหล่านี้ REA ต้องใช้ Ghidra 12.1.x และ `doctor` แจ้งว่า `GHIDRA_INSTALL_DIR is not set` เครื่องนี้ไม่มี Ghidra จึงไม่ได้ไล่โค้ดภายใน

## สิ่งที่ Q-Label ทำ และที่มา

| พฤติกรรม | ที่มา | ไฟล์ |
| --- | --- | --- |
| เก็บการผูกแม้อ่านค่าไม่ได้ | ตรงกับที่เห็นใน BarTender | `gui/object-properties.js` |
| กรอบแดงและกากบาทบนวัตถุ | ทำตามภาพหน้าออกแบบของ BarTender | `gui/source-problems.js`, `gui/renderer.js`, `gui/index.html` |
| การพิมพ์หยุดพร้อมชื่อวัตถุและสาเหตุ | ตรงกับที่เห็นใน BarTender | `gui/print-dialog.js` |
| ถามก่อนปิด Properties และแถบบอกสาเหตุ | พฤติกรรมของ Q-Label ตามคำขอผู้ใช้ BarTender ไม่ถาม | `gui/object-properties.js`, `gui/modal-windows.js` |
| ถามก่อนส่งออก SVG, PNG, PDF | พฤติกรรมของ Q-Label ยังไม่ได้เทียบกับ BarTender | `gui/renderer.js`, `gui/image-export-dialog.js` |
| รอค่าไม่เกิน 10 วินาทีแล้วถาม และยกเลิก Export Image ระหว่างรอได้ | พฤติกรรมของ Q-Label | `gui/object-properties.js`, `gui/image-export-dialog.js` |
| ฉลากแสดงค่าล่าสุดเมื่อค่าใหม่มาช้าหรือหาย | พฤติกรรมของ Q-Label BarTender แสดง `<Empty>` | `gui/object-properties.js` |
| แหล่งข้อมูลที่เสียหนึ่งตัวไม่ทำให้ค่าอื่นหาย | แก้บั๊กของ Q-Label | `gui/data-source-engine.js`, `lib/source-ipc.js`, `gui/source-model.js`, `gui/source-preview.js` |

## ผลเทสต์

| ชุด | ผล |
|---|---|
| เทสต์พื้นฐานทั้งหมดใน repository | 391 ไฟล์ 2,881 ข้อ ผ่านทั้งหมด |
| `test/unreadable-source-runtime.js` กับไฟล์ใน repository และกับสำเนาของโปรแกรมที่ติดตั้ง | ผ่านทั้ง 30 ฉากทั้งสองชุด |
| เทสต์หน้าต่างที่เกี่ยวข้อง 40 ไฟล์ | ผ่านทั้งหมด `database-sqlserver-runtime.js` พิมพ์ PASS แล้วแต่ปิดฐานข้อมูลจำลองไม่ทัน 120 วินาทีในการรันสองครั้งหลัง และออกตามปกติใน 59 วินาทีในครั้งก่อนหน้า `serial-transform-chrome-runtime.js` ต้องรันด้วย node |
| เทสต์พื้นฐานที่เกี่ยวข้อง 75 ไฟล์ กับสำเนาของโปรแกรมที่ติดตั้ง | ผ่าน 594 จาก 595 ข้อ ข้อที่ไม่ผ่านตรวจเวลาของ VBScript ที่แก้ใน v0.2066 ซึ่งยังไม่ได้ติดตั้ง |

ค่าคาดหวังที่เปลี่ยนในเทสต์เดิม เพราะพฤติกรรมเปลี่ยนตามงานนี้:

- `test/source-adapters.test.js` และ `test/native-source-picture.test.js`: บาร์โค้ดหรือรูปที่วาดไม่ได้เป็นปัญหาของวัตถุนั้น (`objectErrors`) ไม่ใช่ของแหล่งข้อมูล
- `test/object-data-sources-runtime.js`: Code 128 เก็บอักษรไทยไม่ได้ การปิด Properties จึงถามก่อน และเทสต์ตอบ Close anyway

ข้อที่พบระหว่างทดสอบและแก้แล้ว: พิมพ์ path ช้า ๆ เคยได้ Undo หนึ่งขั้นต่อหนึ่งตัวอักษร ตอนนี้ได้ขั้นเดียว (ฉาก 30)
