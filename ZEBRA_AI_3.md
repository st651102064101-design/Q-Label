# AI 3 — สถานะเครื่องและคุณภาพ

ทดสอบด้วย Q-Label.exe v0.2066 ในสำเนาแยกโปรไฟล์ก่อนและหลังเปลี่ยนไฟล์แอป โดยใช้เครื่องจำลองภายในโปรเซสและภาพบาร์โค้ดเท่านั้น เอกสารนี้ครอบคลุมการตรวจเฟส 3 ก่อนรวมงาน

| ข้อ | พฤติกรรมเดิม | สิ่งที่แก้หรือคงเดิม | วิธีทดสอบและผลจริง | หลักฐานและข้อจำกัด |
|---|---|---|---|---|
| 14 | Print ทาง IP แสดง Direct connection เสมอ ส่วนตัวอ่าน ~HS อ่านได้เฉพาะกระดาษหมดกับพักงาน | เพิ่ม Live Zebra status (LAN) ใน Print → More settings → Printer details and media เปิดเฉพาะเมื่อต้องการ อ่านทุก 3 วินาทีหลังคำตอบก่อนหน้า จบเมื่อกลับหรือปิดหน้าต่าง | จำลอง Paper out, Paused, Printhead open, Ribbon out และ Disconnected ใน EXE ครบตามลำดับ กด Back แล้วหยุด ตอบไม่ครบแสดงว่ายังระบุไม่ได้ | [ก่อน](docs/zebra-v02068/status-before.json) · [หลัง](docs/zebra-v02068/status-after.json) รองรับ IP กับคิวเครือข่าย Zebra พอร์ต 9100 หากเครื่องเงียบให้ตรวจจอเครื่องตาม [ข้อจำกัด ~HS](https://docs.zebra.com/us/en/printers/software/zpl-pg/c-zpl-zpl-commands/r-zpl-hs.html) |
| 15 | มี Edge Test ตรวจขอบในงาน Calibration | คงเดิม การตรวจหัวพิมพ์เสียจริงต้องใช้การตรวจของเครื่อง | จำลอง 76 × 125 มม. ที่ 8 จุด/มม. ตรวจ ZPL พบกรอบเข้าด้านใน 4 ระยะและระบุจำนวน 1 ใบ | [หลักฐาน](docs/zebra-v02068/status-tests.txt) การตรวจหัวพิมพ์จริงยังไม่ได้ทำ ดูวิธีและจำนวนด้านล่าง |
| 16 | Document Properties มี Speed และ Darkness | คงค่าเดิมของเครื่องเมื่อช่องว่าง ยังไม่มีหลักฐานว่าต้องเพิ่ม Wizard เพราะ Preview วัดความร้อนของหัวพิมพ์ไม่ได้ | ตรวจ ZPL สองชุดที่ 2 ips/8 กับ 4 ips/12 คำสั่งตรงค่าผู้ใช้ เอกสารต้นทางเหมือนเดิม ไม่มีคำสั่งบันทึกค่าเครื่อง ล้างค่าแล้วไม่บังคับ Speed/Darkness | [ผลทดสอบ](docs/zebra-v02068/status-tests.txt) |
| 17 | คำสั่ง ~JSB ซ้ำทุกฉลากในงาน Tear-off | AI 1 รวมการแก้ในตัวสร้างงานพิมพ์ | รันซ้ำชุด AI 1 ผ่าน คำสั่งออกครั้งเดียวในโหมด T และไม่มีใน P/C/R หรือเมื่อปิดความสามารถ | [ผลทดสอบ](docs/zebra-v02068/backfeed.txt) |
| 18 | มีตัวถอดรหัส ZXing สำหรับตรวจภาพในชุดทดสอบ | ใช้ตัวเดิม เพิ่มการเทียบข้อความแบบตรงทุกตัวอักษรระหว่างหลายระเบียน | ผ่าน 6 ภาพ Code 128 และ QR ด้วย BOX-001, BOX-002 และ EAN-13 ด้วย 4006381333931, 5901234123457 | [ผลทดสอบ](docs/zebra-v02068/status-tests.txt) เป็นภาพ PNG ของตัวเข้ารหัสพร้อมระยะว่างรอบภาพ ใช้โหมด PURE_BARCODE สำหรับ QR ที่แยกจากฉาก ไม่ครอบคลุมภาพฉลากเต็มหรือการสแกนจริง ส่วนชนิดอื่นเช่น DotCode และ Han Xin ยังไม่มีผลจำลองจากตัวอ่านนี้ |

## วิธีตรวจหัวพิมพ์ ZT411 จากคู่มือ

การตรวจ PAUSE Self-Test ใช้ฉลากเริ่มต้น **15 ใบ** หากได้รับอนุญาตแยกและเตรียมฉลากแล้ว ให้ปิดเครื่อง กด PAUSE ค้างระหว่างเปิดจนไฟแรกดับ เครื่องจะพิมพ์ 15 ใบแล้วพัก ให้ตรวจเส้นขาดและกด CANCEL ค้างเพื่อออก การกด PAUSE อีกครั้งอาจพิมพ์เพิ่ม [คู่มือ Zebra](https://docs.zebra.com/us/en/printers/industrial/zt411-zt421-ug/c-zt4x1-troubleshoot/t-zt4x1-pausing-self-test.html)

## การตรวจซ้ำ

รันจากโฟลเดอร์แอปหลังรวมไฟล์ทั้งสามเฟส

~~~powershell
node --test test/zebra-status-quality.test.js test/printer-media-profile.test.js test/print-dialog-clean.test.js test/barcode-symbology-list.test.js test/print-job-sweep.test.js
node --test --test-name-pattern=backfeed test/zebra-preflight.test.js
~~~

ก่อนรวมงาน ชุดแรกผ่าน 26/26 และ Backfeed ผ่าน 1/1 ตัวจำลองสถานะอยู่ที่ test-results/zebra-ai3/app/resources/app/zebra-status-smoke.cjs งานเฟสนี้อิงคำสั่ง Zebra และพฤติกรรม Q-Label ตามคำขอ ไม่มีการอ้างพฤติกรรม BarTender จาก REA เอกสารและข้อจำกัดของ workflow อยู่ใน docs/rea-bartender-workflow.md การแก้ไขไม่มีผลต่อประวัติการแก้ฉลาก กรณี Undo/Redo และเปิดไฟล์ซ้ำต้องตรวจร่วมกับทีมรวมงาน
