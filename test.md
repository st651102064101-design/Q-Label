# Q Label — ทดสอบฐานข้อมูล Electron และประสิทธิภาพซ้ำ

ใช้เมื่อแก้การเริ่มโปรแกรม หน้าแรก การอ่านไฟล์ รูปภาพ การวาด การลาก ซูม หรือ Undo/Redo และก่อนส่งรุ่นใหม่ อ่าน [รายการทดสอบทั้งระบบ](UNIT_TEST_BASIC.md) และ [รายงานผลเดิม](docs/performance-2026-12-23.md) ประกอบ

## v0.2054 · การตอบสนองเมื่อกดลูกศรเลื่อนภาพ · 25 ธันวาคม 2026

### สิ่งที่แก้

เดิมเมื่อกดลูกศร โปรแกรมปรับตัวเลขก่อน แล้วรอรอบวาดถัดไปจึงเลื่อนภาพ ในรุ่นนี้ `paintKeyboardMove` ขยับภาพคงที่ พื้นที่รับคลิก กรอบและจุดจับ พร้อมตรวจขอบกระดาษก่อนจบการรับปุ่ม เมื่อกดค้างจะเลื่อนเวลาบันทึกประวัติลงดิสก์ที่ค้างอยู่ ยังเก็บสถานะ Undo ทันทีและบันทึกตามคำสั่งได้ตามเดิม ภาพหมุน งานผูกข้อมูล การแก้ข้อความ การลาก และงานที่รอวาดทั้งหน้าใช้ทางเดิม

ทดสอบก่อนแก้พบอาการทั้ง [ระดับโค้ด](test-results/full-2054/resume/red.log) และ [ใน Electron](test-results/full-2054/resume/red-runtime.log) หลังแก้ [ผ่าน 18/18](test-results/full-2054/resume/perf-focus.log) และ [ตรวจตำแหน่งทันทีเมื่อกดเร็ว 12 ครั้ง](test-results/full-2054/resume/green-runtime.log) ตรวจซ้ำหลังวาดด้วย [บันทึกการวิเคราะห์](test-results/full-2054/resume/verification.md)

### วิธีทดสอบซ้ำ

1. ใช้ PowerShell 7 ใน `D:\Projects\Q-Label-git` กำหนด `$qa = './test-results/full-2054/resume'` รัน `node --test test/workspace-performance.test.js` และ `npm run test:basic`
2. วัดแยกจากชุดอื่นด้วย `& "$qa/key-comparison.ps1"` และ `& "$qa/measure-keys.ps1"` แล้วสรุปด้วย `node "$qa/key-summary.cjs"` ใช้รุ่นสำรอง v0.2053 และแพ็กเกจ v0.2054 สลับลำดับ 3 รอบต่อรุ่น เพิ่มโหลด CPU 8 เธรด ใช้ภาพ 1,600 × 1,200 จุด ส่งลูกศรขวาจำลอง 30 ครั้งต่อวินาที รอบละ 30 ครั้ง เทียบตำแหน่งภาพ พื้นที่คลิก และกรอบกับค่าที่คาดเมื่อรับปุ่มเสร็จและเมื่อถึงรอบวาด ตรวจตำแหน่งสุดท้ายหลังอ่านค่าจากช่องแก้ไขกลับเข้าฉลาก
3. รัน `& "$qa/compare-times.ps1"` ตามด้วย `node "$qa/summarize.cjs" comparison` แล้วรัน `& "$qa/measure.ps1" normal` และ `& "$qa/measure.ps1" load` ตรวจการลาก ซูม การสร้างภาพ และการเริ่มโปรแกรม ตรวจ [8 ตำแหน่ง](test-results/full-2054/resume/geometry.json) ที่ซูม 77% และ 124% ทั้งในและนอกกระดาษ
4. รัน `node scripts/test-electron-regressions.js` สองครั้ง และ `node --test --test-reporter=tap test/database-windows-excel-runtime.js` ใช้ `& "$qa/repeat-connect.ps1"` ตรวจการเชื่อมต่อซ้ำ ใช้โปรไฟล์แยก SQL จำลองในเครื่องและงานพิมพ์จำลองเท่านั้น ขั้นตอนทดสอบงานพิมพ์ขนาดใหญ่ดู v0.2052

### ผลทดสอบระบบ

- [Electron](test-results/full-2054/resume/runtime-complete/results.log) ผ่าน 6/6 สองรอบ และ 5/5 ชุดเพิ่ม ครอบคลุมหน้าตัวช่วย การลองอ่านไฟล์ข้อความใหม่ ปุ่ม Enter ในหน้าพิมพ์ หน่วยหน้ากระดาษ และโหมด ZPL
- [ฉลากขนาดใหญ่](test-results/full-2054/resume/wide/report.json) เปิดไฟล์ 41,604,955 ไบต์ บันทึกสำเนาและตรวจครบทุกช่อง 100,003 แถว × 10 ฟิลด์ รวม Undo และ Redo
- [PDF](test-results/full-2054/resume/pdf-final/report.json) ไฟล์เดียว 10,003 หน้า [ZPL](test-results/full-2054/resume/press-final/report.json) 10,003 ภาพ ประวัติ 10,003 แถว ส่งให้ไดรเวอร์จำลองครั้งเดียว ตรวจยกเลิกก่อนส่งด้วย สร้าง ZPL ใช้ 177.9 วินาทีระหว่างรันหลายชุด ช่วงห่างสูงสุดของตัวจับเวลาตรวจสถานะ 162.4 ms เป็นการวัดระหว่างเตรียมพิมพ์ แยกจากผลกดปุ่ม
- [SQL จำลอง](test-results/full-2054/resume/sql-verified.json) 19 เคส ค่าเงิน 4 เคส วันที่ใน XLS และ [Excel บน Windows](test-results/full-2054/resume/drivers-final.log) 15/15 ผ่าน
- [ชุดรวม](test-results/full-2054/resume/basic-unit-result.json) ผ่าน 2,777/2,777 เคสจาก 385 ไฟล์ ไม่มีเคสข้าม ยกเลิก หรือค้าง ชุดเดิมอีก 3 ไฟล์ผ่าน และตรวจ [62 เคสเดิม](test-results/full-2054/resume/62-cases.json) ครบ
- [Connect label data](test-results/database-2054-complete/out/verified.json) ผ่าน 122/122 เคสจาก 10 แหล่งข้อมูล รวม 22 กรณีขอบเขต ตรวจภาพระเบียน 43 ครั้งและผลลัพธ์ 48 ครั้ง [แพ็กเกจ](test-results/packed-db-2054-complete/out/verified.json) ครบทั้ง 10 แหล่ง ตรวจ 43 ครั้ง รวม ODBC, OLE DB และ SQL จำลอง

### ผลการกดปุ่มภายใต้โหลด

[ผล 3 รอบต่อรุ่น](test-results/full-2054/resume/key-comparison/summary.json) จอ 60 Hz หนึ่งเฟรมประมาณ 16.67 ms แต่ละรอบตรวจตำแหน่งหลังรับปุ่ม ก่อนถึงรอบวาดถัดไป

| สิ่งที่วัด | v0.2053 | v0.2054 |
|---|---:|---:|
| ภาพ กรอบ และพื้นที่คลิกตรงตำแหน่งเมื่อจบการรับปุ่ม | 0/90 | 90/90 |
| ตรงตำแหน่งเมื่อตรวจในรอบวาดถัดไป | 90/90 | 90/90 |
| เวลาทำงานของตัวรับปุ่ม P95 / สูงสุด (ms) | 1.1 / 6.2 | 1.7 / 6.9 |
| เวลาจากกำหนดส่งปุ่มถึงรอบวาด P95 แต่ละรอบ (ms) | 18.6, 16.53, 17.73 | 15.9, 18.1, 19.67 |

รุ่นใหม่รวมเวลารอส่งปุ่มจนพิกัดพร้อม P95 9.1 ms สูงสุด 13.27 ms ต่ำกว่าหนึ่งเฟรมทุกครั้ง รุ่นเดิมตัวรับปุ่มจบก่อนพิกัดภาพเปลี่ยน จึงเทียบเฉพาะเวลาทำงานของตัวรับปุ่มแทนการตอบสนองทั้งหมดไม่ได้ [รอบแยกอีก 30 ครั้ง](test-results/full-2054/resume/keys-settled.json) พิกัดตรงทันที 30/30 ตัวรับปุ่มสูงสุด 5.2 ms รวมเวลารอส่ง 9.5 ms แต่รอบวาดสูงสุด 24.47 ms

**ข้อจำกัด** การทดสอบใช้ปุ่มจำลองและอ่านพิกัด SVG ใน Electron เวลาเรียกกลับของ `requestAnimationFrame` รวมเวลารอส่งปุ่มและรอรอบวาด ยังเกินหนึ่งเฟรมบางครั้ง ไม่ได้วัดเวลาจากแป้นพิมพ์จริงถึงพิกเซลบนจอ จึงยังยืนยันไม่ได้ว่าทุกครั้งจะเห็นผลภายในหนึ่งเฟรม

[วัดการวาดซ้ำแยก](test-results/full-2054/resume/comparison/verified.json) ค่ากลาง 0.9 → 0.7 ms บนฉลากทดสอบนี้ [โหลดรอบแรก](test-results/full-2054/resume/load-first/gestures.log) พบการสร้างฉากใหม่ 1 ครั้งขณะลากข้อความ สคริปต์หยุดที่กรณีนี้ ไม่มีข้อมูลพอระบุสาเหตุแน่ชัด การลากใช้เส้นทางแยกจากการกดลูกศร ทดสอบซ้ำโดยไม่เปลี่ยนโค้ดหรือเกณฑ์ [โหมดปกติ](test-results/full-2054/resume/performance-normal/verified.json) และ [โหมดโหลดสูง](test-results/full-2054/resume/performance-load/verified.json) ผ่าน 18/18 และ 46/46 ทั้งสองโหมด การลากและปรับขนาด 7 แบบไม่สร้างฉากหรือแปลงตารางเป็นภาพใหม่ เวลาทำงานต่อเฟรม P95 อยู่ที่ 0.7–3.3 และ 1.5–8.9 ms ตามลำดับ ช่วงห่างระหว่างเฟรม P95 อยู่ที่ 16.8–17.1 และ 16.8 ms

[ตรวจนำเข้า](test-results/full-2054/resume/mass-staged.json) JSON, XML, Import และ Builder อย่างละ 12,003 แถว ข้อความ 125,003 แถว ตรวจค่าต้นและท้าย [คำสั่งและ HTTP จำลอง](test-results/full-2054/resume/staged-check/host-test.json) ได้ SKU010003 ทั้งคู่ [สรุปก่อนติดตั้ง](test-results/full-2054/resume/checks.json)

### การติดตั้ง

สำรอง v0.2053 ที่ `D:\Projects\QLabel-export\backup-v0.2053` [ตรวจ 38,434 ไฟล์](test-results/full-2054/resume/backup-verified.json) พบไฟล์ที่ต้องเปลี่ยน 6 ไฟล์ เก็บไฟล์เสริมเดิม 30,362 ไฟล์ไว้

ติดตั้ง v0.2054 (1.0.771) ที่ `D:\Projects\QLabel-export\Q-Label\Q-Label.exe` แล้ว [ตรวจไฟล์หลังอัปเดต](test-results/full-2054/resume/installed-verified.json) [ตรวจ EXE และข้อมูล 10,003 แถว](test-results/full-2054/resume/installed-exe.json) [เปิดหน้าแรกจากไฟล์ติดตั้งในโปรไฟล์แยก](test-results/full-2054/resume/installed-check/startup.json) [ตรวจนำเข้าอีกครั้ง](test-results/full-2054/resume/mass-installed.json) และ [คำสั่งกับ HTTP จำลอง](test-results/full-2054/resume/host-test.json) ผ่าน

[วัดจากไฟล์ที่ติดตั้งแล้ว](test-results/full-2054/resume/keys-installed.json) โหลด CPU 8 เธรด ตำแหน่งพร้อมทันทีครบ 30/30 ครั้ง ไม่เสียระยะเลื่อน ตัวรับปุ่ม P95 1.8 ms สูงสุด 4.8 ms รวมรอส่งปุ่มสูงสุด 10.6 ms เวลาถึงรอบวาด P95 19.03 ms สูงสุด 19.93 ms

[ทดสอบลากเพิ่มระหว่างตรวจไฟล์ติดตั้ง](test-results/full-2054/resume/gestures-confirm.log) พร้อมโหลด CPU การลากตารางไม่ผ่านเกณฑ์ช่วงห่างเฟรม P95 33.3 ms เวลาทำงาน P95 2.5 ms ไม่พบการสร้างฉากใหม่ [ทดสอบซ้ำเมื่อการติดตั้งจบโดยยังสร้างโหลด CPU](test-results/full-2054/resume/gestures-isolated.json) ผ่านครบ 7 แบบ ช่วงห่างเฟรม P95 16.7–16.8 ms ผลนี้ยังไม่รับประกันความลื่นเมื่อมีงานหนักหลายชนิดพร้อมกัน

## v0.2053 · ลดงานซ้ำเมื่อเลื่อนรูปขณะเครื่องมีโหลด · 25 ธันวาคม 2026

แก้กรณีเลื่อนภาพคงที่ในตัวแก้ไข ใช้จุดจับชุดเดิมและเลื่อนตามกรอบ แยกกรอบล้นกระดาษของภาพเต็มออกจากกรอบเลือกตามเนื้อภาพ วาดไม้บรรทัดเมื่อสถานะล้นขอบเปลี่ยน ขณะกดลูกศรค้างจะใช้สเกลเดิมจนกว่าจะเปลี่ยนซูม ขนาดหน้าต่าง หรือความหนาแน่นพิกเซล การเปลี่ยนเฉพาะพิกัดไม่สร้างการผูกฟิลด์ใหม่

### วิธีทดสอบซ้ำ

1. เปิด PowerShell 7 ที่ `D:\Projects\Q-Label-git` ใช้ `node --test test/workspace-performance.test.js` และ `npm run test:basic` ตรวจทุกไฟล์ รวมรายการข้ามและเคสยกเลิก
2. ใช้ `$qa = './test-results/full-2053/resume'` แล้วรัน `& "$qa/compare-times.ps1"` และ `node "$qa/summarize.cjs" comparison` เพื่อสลับทดสอบรุ่นสำรองกับแพ็กเกจใหม่ 3 รอบต่อรุ่น ทดสอบ `& "$qa/measure-keys.ps1"` แยกจาก `& "$qa/measure.ps1" normal` และ `& "$qa/measure.ps1" load` สคริปต์สร้างโหลดชั่วคราวสูงสุด 8 เธรด
3. เปิดภาพ 1,600 × 1,200 จุด กดลูกศร 30 ครั้ง ตรวจพิกัดทั้งบนกระดาษและช่องคุณสมบัติ เลื่อนภาพออกนอกกระดาษทางซ้ายและขวาแล้วกลับเข้า ซูมจาก 77% เป็น 124% ตรวจมุมกรอบและจุดจับอีกครั้ง [สคริปต์วัดตำแหน่ง](test-results/full-2053/resume/geometry.cjs)
4. รัน `node scripts/test-electron-regressions.js` สองรอบ และ `node --test --test-reporter=tap test/database-windows-excel-runtime.js` รัน `& "$qa/repeat-connect.ps1"` เพื่อตรวจฐานข้อมูล ใช้เฉพาะโปรไฟล์แยก SQL จำลองในเครื่องและงานพิมพ์จำลอง ตรวจขั้นตอนพิมพ์ซ้ำตาม v0.2052 ด้านล่าง

### ผลการตรวจ

- [ก่อนแก้](test-results/full-2053/resume/keys-before.json) เมื่อกด 30 ครั้ง มีการคำนวณกรอบทั้งหมด 30 ครั้ง สร้างจุดจับใหม่ 30 ครั้ง วาดไม้บรรทัด 29 ครั้ง และอ่านสเกลหน้าจอ 30 ครั้ง [หลังแก้](test-results/full-2053/resume/keys-after.json) เหลือ 0, 0, 0 และ 1 ครั้งตามลำดับ ตัวเลขนี้วัดจำนวนการทำงานซ้ำ
- [ตรวจเรขาคณิต](test-results/full-2053/resume/geometry.json) ผ่าน 8/8 จุด ทั้งในและนอกกระดาษที่ซูมสองระดับ คลาดเคลื่อนต่ำกว่า 0.001 พิกเซล [ทดสอบเฉพาะจุด](test-results/full-2053/resume/perf-focus.log) ผ่าน 17/17
- [ฉลากขนาดใหญ่](test-results/full-2053/resume/wide/report.json) เปิดและบันทึก 100,003 แถว 10 ฟิลด์ ตรวจข้อมูลทุกช่อง [PDF](test-results/full-2053/resume/pdf-final/report.json) ได้ไฟล์เดียว 10,003 หน้า จากสำเนา EXE ที่ใช้โปรไฟล์ทดสอบ
- [npm run test:basic](test-results/full-2053/resume/basic-unit-result.json) ผ่าน 2,776/2,776 เคสจาก 385 ไฟล์ ล้มเหลว ข้าม ยกเลิก และค้าง 0 ผ่านชุดเดิมอีก 3 ไฟล์และ [62 เคสเดิม](test-results/full-2053/resume/62-cases.json)
- [Electron](test-results/full-2053/resume/runtime-complete/results.log) ผ่าน 6/6 สองรอบ รวมกรอบเลือกข้อความที่เคยพลาดในรุ่นก่อน และชุดหน้าต่างเพิ่มเติม 5/5
- [Connect label data](test-results/database-2053-complete/out/verified.json) ผ่าน 122 เคสจาก 10 แหล่งข้อมูล รวม 22 กรณีขอบเขต ตรวจภาพจากระเบียน 43 ครั้งและผลลัพธ์ 48 ครั้ง [แพ็กเกจ](test-results/packed-db-2053-complete/out/verified.json) ตรวจครบ 10 แหล่งข้อมูลและอ่านบาร์โค้ด 43 ครั้ง [Excel ผ่านไดรเวอร์](test-results/full-2053/resume/drivers-final.log) ผ่าน 15/15 [SQL จำลอง](test-results/full-2053/resume/sql-verified.json) ผ่าน 19 เคส
- [ทดสอบพิมพ์ในสำเนา EXE](test-results/full-2053/resume/press-final/report.json) Preview ถึงหน้า 10,003 หยุดก่อนส่งแล้วเริ่มใหม่ได้ ไฟล์ ZPL 42,682,800 ไบต์ มีภาพ 10,003 ภาพ ประวัติเก็บ 10,003 แถว ไดรเวอร์จำลองรับคำสั่งครั้งเดียว ตรวจรหัสทุกหน้า ใช้เวลาสร้าง ZPL ประมาณ 176.5 วินาทีขณะมีงานอื่น ช่วงห่างสูงสุดระหว่างการตรวจสถานะด้วยตัวจับเวลา 15 ms อยู่ที่ 105.7 ms ค่านี้รวมเวลารอจัดสรร CPU และไม่ใช่เวลาวาดเฟรม

### ผลความเร็วและการติดตั้ง

[เปรียบเทียบภายใต้โหลด 8 เธรด](test-results/full-2053/resume/comparison/verified.json) สลับรุ่นบนจอ 60 Hz รอบละ 15 ครั้ง รุ่นละ 3 รอบ เวลาวาดซ้ำเมื่อเลื่อนภาพมีค่ากลางลดจาก 2.1 เหลือ 0.7 ms ลดลง 66.7% สำหรับฉลากทดสอบนี้ P95 ของ v0.2052 เท่ากับ 3.1, 5.3, 3.7 ms ส่วน v0.2053 เท่ากับ 1.5, 1.6, 1.4 ms เนื่องจากวัด 15 ครั้ง P95 จึงตรงกับค่าสูงสุดแต่ละรอบ

[รอบปกติ](test-results/full-2053/resume/performance-normal/verified.json) และ [รอบเพิ่มโหลด](test-results/full-2053/resume/performance-load/verified.json) ผ่านชุดประสิทธิภาพ 17/17 การคำนวณท่าทาง 46/46 และ Electron 7/7 ทั้งสองรอบ ระหว่างลากและปรับขนาดไม่สร้างฉากหรือแปลงภาพซ้ำ เวลาที่ใช้ทำงานต่อเฟรม P95 อยู่ที่ 0.8–3.2 และ 0.9–6.5 ms ตามลำดับ

[กดลูกศรขณะมีโหลด](test-results/full-2053/resume/keys-settled.json) พิกัดหลัง 30 ครั้งตรงกัน P95 ของตัวจัดการปุ่ม 0.9 ms จากเวลาเป้าหมายจนถึง callback ก่อนแสดงเฟรม P95 20.1 ms สูงสุด 21.2 ms ยังมีบางจังหวะเกิน 16.7 ms ของจอ 60 Hz ไม่รวมเวลาที่จอแสดงภาพจริง ยังรับรองไม่ได้ว่าปลอดการสะดุดทุกสถานการณ์

[ผลตรวจรวม](test-results/full-2053/resume/checks.json) ผ่านก่อนอัปเดต [ตรวจ EXE](test-results/full-2053/resume/installed-exe.json) ที่ `D:\Projects\QLabel-export\Q-Label\Q-Label.exe` รุ่น v0.2053 ไฟล์ 1.0.770 [ตรวจหลังติดตั้ง](test-results/full-2053/resume/installed-verified.json) เปลี่ยน 6 ไฟล์ เทียบ SHA-256 ตรงครบ 38,434 ไฟล์ สำรองรุ่นเดิมที่ `D:\Projects\QLabel-export\backup-v0.2052` [หน้าแรก](test-results/full-2053/resume/installed-check/startup.json) [CLI และ HTTP จำลอง](test-results/full-2053/resume/host-test.json) และ [นำเข้าข้อมูล](test-results/full-2053/resume/mass-installed.json) ผ่าน ใช้เฉพาะภาพและปลายทางจำลอง ไม่ส่งกระดาษออกเครื่องจริงและไม่ต่อ SQL ภายนอก ไม่พบ D:\Programs\BarTend.exe จึงไม่ได้เทียบกับ BarTender โดยตรง [หลักฐานการวิเคราะห์](test-results/full-2053/resume/verification.md)

## v0.2052 · พิมพ์เกิน 10,000 หน้าในครั้งเดียว · 25 ธันวาคม 2026

เลือก All หรือช่วงที่ต้องการแล้วกดพิมพ์ครั้งเดียว โปรแกรมเตรียมหน้าอัตโนมัติ ใช้เลขหน้าและเลขซีเรียลต่อเนื่อง เก็บระเบียนที่เลือกครบในประวัติ และเปิดดูหน้าสุดท้ายได้โดยไม่สร้างภาพทุกหน้าล่วงหน้า ปุ่ม Stop preparing หยุดได้ก่อนส่ง งาน ZPL ขนาดใหญ่ใช้ไฟล์ชั่วคราว ส่วน PDF สร้างเป็นช่วงแล้วรวมเป็นไฟล์เดียวเบื้องหลัง

### วิธีทดสอบซ้ำ

1. เปิด PowerShell 7 ใน `D:\Projects\Q-Label-git` รัน `npm run build:database` เมื่อแก้ตัวอ่าน ตามด้วย `node --test test/large-print.test.js` และ `npm run test:basic` ตรวจทั้งยอดผ่าน เคสข้าม และไฟล์ที่ตกหล่นใน `test/basic-unit-result.json`
2. ใช้โปรไฟล์แยกกับข้อมูลสังเคราะห์ X000001 ถึง X010003 บนฉลาก 26 × 10 มม. เลือก All เปิด Preview แล้วไปหน้า 10,003 เลือก Print to file หยุดระหว่างเตรียมและตรวจไฟล์เดิมกับเลขซีเรียล จากนั้นสั่งใหม่ครั้งเดียว ตรวจจำนวน ^PQ รวมและภาพ ^GFA ใน ZPL แล้วเปิด PDF ตรวจจำนวนหน้า ใช้ [สคริปต์ทดสอบหน้าพิมพ์](test-results/full-2052/resume/press.cjs) และ [สคริปต์ PDF](test-results/full-2052/resume/pdf.cjs) กับสำเนาแพ็กเกจสำหรับทดสอบเท่านั้น สคริปต์แทนที่ปลายทางพิมพ์และหน้าต่างเลือกไฟล์
3. รัน `node scripts/test-electron-regressions.js` สองรอบ และ `node --test --test-reporter=tap test/database-windows-excel-runtime.js` จากนั้นใช้ [repeat-connect.ps1](test-results/full-2052/resume/repeat-connect.ps1) ตรวจ 10 แหล่งข้อมูลและการอ่านเกิน 32 MiB ใช้ SQL Server และ Azure SQL จำลองในเครื่อง
4. จากโฟลเดอร์โปรเจกต์ใช้ `./test-results/full-2052/resume/measure.ps1 normal` และ `./test-results/full-2052/resume/measure.ps1 load` แยกรอบ วัดการขยับภาพ 1,600 × 1,200 จุด การลากและปรับขนาด ตรวจการกดลูกศร 30 ครั้งด้วย [measure-keys.ps1](test-results/full-2052/resume/measure-keys.ps1) และเทียบสำเนารุ่นเดิมด้วย [compare-times.ps1](test-results/full-2052/resume/compare-times.ps1)

### ผลตรวจ

- [ชุดเฉพาะจุด](test-results/full-2052/resume/focus.log) ผ่าน 154/154 รวมงาน 10,003 ระเบียน 10,003 สำเนา และเลขซีเรียล 5,002 ค่าอย่างละ 2 สำเนา การส่งข้อมูลเกิน 8 MiB ผ่าน TCP จำลองครั้งเดียว และการยกเลิกก่อนส่ง
- [PDF จากสำเนา EXE](test-results/full-2052/resume/pdf-final/report.json) ผ่าน 10,003 หน้าในไฟล์เดียว หลังแก้ขอบกระดาษฉลากเล็กและลดจำนวนหน้าที่ Chromium จัดพร้อมกัน วิธีเดิมเกินเวลาทดสอบ 330 วินาที
- [เปิดและบันทึกฉลากด้วย EXE](test-results/full-2052/resume/wide/report.json) ตรวจครบ 100,003 แถว 10 ฟิลด์ รวม Undo และ Redo [Connect label data](test-results/database-2052-complete/out/verified.json) ผ่าน 122 เคสจาก 10 แหล่งข้อมูล ตรวจบาร์โค้ดจากระเบียน 43 ครั้งและผลลัพธ์ 48 ครั้ง [Excel ผ่านไดรเวอร์ Windows](test-results/full-2052/resume/drivers-final.log) ผ่าน 15/15 และ [SQL จำลอง](test-results/full-2052/resume/sql-verified.json) 19 เคส
- [npm run test:basic](test-results/full-2052/resume/basic-unit-result.json) รอบสุดท้ายผ่าน 2,773/2,773 จาก 385 ไฟล์ ล้มเหลว 0 ข้าม 0 ยกเลิก 0 และผ่านชุดเดิมอีก 3 ไฟล์ รวม [62 เคสที่เคยไม่ผ่าน](test-results/full-2052/resume/62-cases.json) ปรับตัวตรวจการยกเลิกให้ตรวจทั้งกรณีเครื่องไม่รองรับ ZPL และหยุดก่อนส่ง [ชุดข้อความยกเลิกและ Page Setup](test-results/full-2052/resume/print-page-setup.log) ผ่าน 9/9
- [ตรวจซ้ำจากแพ็กเกจ](test-results/packed-db-2052-complete/out/verified.json) ครบ 10 แหล่งข้อมูล อ่านบาร์โค้ด 43 ครั้ง รอบทดสอบไดรเวอร์พร้อมโหลด CPU หมดเวลา 170 วินาที เมื่อแยกรันใหม่ผ่านทั้งสองรอบโดยใช้เวลาจำกัดเดิม [สรุปผลรวม](test-results/full-2052/resume/checks.json)
- [รอบไม่เพิ่มโหลด CPU](test-results/full-2052/resume/performance-normal/verified.json) งานต่อเฟรม P95 1.5–5.6 ms ทั้งรอบปกติและเพิ่มโหลดผ่าน 14/14 ด้านประสิทธิภาพ 46/46 ด้านท่าทาง และ 7/7 ในหน้าต่างจริง ไม่สร้างฉากหรือแปลงภาพใหม่ระหว่างลาก
- อัปเดต `D:\Projects\QLabel-export\Q-Label\Q-Label.exe` รุ่น v0.2052 ไฟล์ 1.0.769 พร้อมไฟล์ประกอบ [สำรอง v0.2051](test-results/full-2052/resume/backup-verified.json) ไว้ใน `D:\Projects\QLabel-export\backup-v0.2051` เทียบ SHA-256 [หลังติดตั้ง](test-results/full-2052/resume/installed-verified.json) ตรงครบ 38,434 ไฟล์ รวมไฟล์ที่เปลี่ยนและเพิ่ม 1,063 ไฟล์ [ตรวจ EXE](test-results/full-2052/resume/installed-exe.json) และ [ตรวจหน้าแรก](test-results/full-2052/resume/installed-check/startup.json) ผ่าน [CLI และ HTTP จำลอง](test-results/full-2052/resume/host-test.json) ได้ SKU010003 ตรงกัน [ทดสอบนำเข้าจากโฟลเดอร์ที่ติดตั้ง](test-results/full-2052/resume/mass-installed.json)
- [หน้าพิมพ์ในสำเนา EXE](test-results/full-2052/resume/press-final/report.json) เปิด Preview หน้า 10,003 แล้วกดหยุดก่อนส่งได้ เมื่อสั่งพิมพ์ใหม่ครั้งเดียว ได้ไฟล์ ZPL 42,682,800 ไบต์ 10,003 ภาพ 10,003 หน้า ประวัติครบ 10,003 ระเบียน ใช้เวลาประมาณ 203 วินาทีขณะมีงานอื่น ไดรเวอร์จำลองได้รับคำสั่งเดียว ตรวจรหัสครบตามลำดับ
- [Electron](test-results/full-2052/resume/runtime-complete/results.log) ครั้งแรก 5/6 โดยกรอบเลือกข้อความกว้างไม่ตรงกับตัวอักษร อีกสองรอบผ่าน 6/6 ทั้งคู่โดยไม่ได้เปลี่ยนเงื่อนไขทดสอบ สาเหตุของความต่างรอบแรกยังไม่ยืนยัน ชุดเปิดหน้าต่างเพิ่มเติมผ่าน 5/5
- [เปรียบเทียบรุ่นเดิมกับรุ่นใหม่](test-results/full-2052/resume/comparison/verified.json) ขณะเพิ่มโหลด CPU 8 เธรด บนจอ 60 Hz สเกล 125% วัดการวาดซ้ำ 15 ครั้งต่อรอบ 3 รอบ ค่า P95 ซึ่งตรงกับค่าสูงสุดในแต่ละรอบของ v0.2051 อยู่ที่ 41.7, 36.5, 34.3 ms ส่วน v0.2052 อยู่ที่ 4.5, 4.5, 4.7 ms ค่ากลางจากสามรอบ 2.5 และ 2.6 ms ตามลำดับ การเปลี่ยนแปลงหลักเกิดกับจังหวะช้าที่สุด
- [กดลูกศร 30 ครั้ง](test-results/full-2052/resume/keys-settled.json) ตำแหน่งตรงทุกครั้ง ตั้งแต่เวลาที่กำหนดให้ส่งปุ่มจนถึง callback ก่อนวาดเฟรม P95 เท่ากับ 22 ms ยังเกินเวลา 16.7 ms ต่อเฟรมในบางครั้ง [ผลทดสอบขณะมีโหลด](test-results/full-2052/resume/performance-load/verified.json) งานต่อเฟรมขณะลากและปรับขนาด P95 อยู่ที่ 1.4–7.8 ms

**ขอบเขต** ใช้ภาพและปลายทางจำลองเท่านั้น ยังไม่ได้วัดเครื่องพิมพ์จริง คิวของ Windows หรือ SQL ภายนอก งานใหญ่ใช้พื้นที่ชั่วคราวและเวลาแปรตามความซับซ้อนของภาพ ไดรเวอร์ Windows ยังจัดหน้าทั้งเอกสาร งานที่ใช้เลขซีเรียลให้ใช้ปุ่ม ZPL เพื่อให้โปรแกรมบันทึกเลขต่อเนื่อง ไม่พบ BarTender ที่ D:\Programs\BarTend.exe จึงยังเทียบโดยตรงไม่ได้ [หลักฐานการตรวจ](test-results/full-2052/resume/verification.md)

## v0.2051 · นำเข้าตารางขนาดใหญ่และลดอาการสะดุด วันที่ 24 ธันวาคม 2026

**วิธีใช้งาน** ใน Connect label data ให้เลือกชื่อชีตหรือตารางครั้งเดียวแล้วกด Finish เช่น เลือก `Products$` ทั้งชีต โปรแกรมอ่านข้อมูลที่เหลืออัตโนมัติ ตัวอย่างในหน้าต่างเป็นเพียงบางแถว ตรวจยอดทั้งหมดจากแถบเลื่อนระเบียนหลังเชื่อมต่อ หากเคยบันทึกฉลากโดยเลือกช่วงย่อยใน v0.2050 โปรแกรมยังเคารพช่วงเดิม ให้เปลี่ยนไปเลือกชื่อชีตเต็มหนึ่งครั้งหากต้องการทุกแถว ตัวกรอง คำสั่ง SQL และจำนวนแถวที่ผู้ใช้ตั้งเองยังมีผล

- ยกเลิกการตัดข้อมูลที่ 10,000 แถวและ 32 MiB ในเส้นทางนำเข้า ตรวจลำดับและยอดรวมของข้อมูลที่ไดรเวอร์ส่งกลับก่อนเปลี่ยนชุดข้อมูล บน Table Data Fields เมื่อตารางเกิน 100 แถว ให้เลือก Record number แล้วกรอกเลขเริ่มจาก 1 หรือเลือก Advance with each printed page
- ฉลากที่มีหลายฟิลด์ใช้รายการแถวเดียวกันแบบอ่านอย่างเดียว เมื่อแก้ข้อมูลจะสร้างรายการใหม่เพื่อให้ Undo ย้อนกลับได้ ขณะบันทึกจะเก็บชุดข้อมูลใหญ่ที่ตรงกันเพียงครั้งเดียว ควรใช้ **v0.2051 ขึ้นไป** เปิดไฟล์ที่บันทึกในรูปแบบนี้
- การเลื่อนภาพคงที่ใช้ภาพและกรอบเดิมเมื่อเปลี่ยนแค่ตำแหน่ง การกดลูกศรค้างบันทึกพิกัดทันที รวมงานวาดตามจังหวะหน้าจอและอัปเดตแถบเครื่องมือหลังหยุดกด 115 ms เมื่อพิมพ์เป็นภาพ แต่ละภาพเก็บเฉพาะผลที่ใช้พิมพ์ และยังพิมพ์ได้เมื่อวัตถุชิ้นแรกในแบบถูกปิด

### วิธีทดสอบซ้ำ

1. ใช้โปรไฟล์ทดสอบแยก เปิด PowerShell 7 ใน `D:\Projects\Q-Label-git` รัน `npm run build:database` เมื่อแก้ตัวอ่าน แล้วรัน `npm run test:basic` ตรวจยอดล้มเหลว ยกเลิก ข้าม และรายการตกหล่นใน `test/basic-unit-result.json`
2. รัน `node --test --test-reporter=tap test/database-windows-excel-runtime.js` และ `node scripts/test-electron-regressions.js` สองรอบ จากนั้นรัน `./test-results/full-2051/resume/repeat-connect.ps1` เพื่อทดสอบต้นฉบับและทรัพยากรในโฟลเดอร์ส่งมอบ ใช้ไฟล์ตัวอย่าง Microsoft Access, Excel และไดรเวอร์ ACE ที่ติดตั้งอยู่แล้ว สคริปต์สร้างโฟลเดอร์ผลใหม่ตามเวลาที่เริ่ม
3. ตรวจ Excel ผ่าน ODBC และ OLE DB ในหน้าต่างจริง เลือกตารางเดียว ตรวจทุกช่องหลัง Finish บันทึก เปิดใหม่ แก้ไฟล์ต้นทาง Refresh แล้วปิดและเปิดโปรแกรมใหม่ ตรวจชื่อที่เปลี่ยนและระเบียนสุดท้าย ลองเปิดฉลากที่เก็บแถวร่วมกันผ่าน File → Open ทำ Undo/Redo แล้วใช้ Save As เปรียบเทียบไฟล์สำเนากับต้นทาง
4. รัน `node --test test/workspace-performance.test.js`, `npm run test:gestures` และ `./node_modules/.bin/electron.cmd test/workspace-performance-runtime.js` หรือใช้ `./test-results/full-2051/resume/measure.ps1 normal` กับ `./test-results/full-2051/resume/measure.ps1 load` แยกรอบ สคริปต์หลังสร้างโหลด CPU ชั่วคราว 8 เธรดบนเครื่องนี้ และหยุดเมื่อทดสอบเสร็จ การวัดปุ่มลูกศรใช้ [สคริปต์ทดสอบการกดซ้ำ](test-results/full-2051/resume/measure-keys.ps1) กับแพ็กเกจทดสอบ
5. ใช้ SQL Server และ Azure SQL จำลองในเครื่อง และทดสอบการพิมพ์ด้วยภาพกับปลายทางจำลองเท่านั้น ตรวจบาร์โค้ดที่อ่านกลับจากภาพ รวมกรณีปิดวัตถุแรกแต่ยังมีวัตถุอื่นให้พิมพ์

### ผลทดสอบและไฟล์ส่งมอบ

| รายการ | ผลตรวจ |
| --- | --- |
| [ชุดพื้นฐานทั้งระบบ](test-results/full-2051/resume/basic-unit-result.json) | `npm run test:basic` ผ่าน 2,764/2,764 จาก 384 ไฟล์ สคริปต์เสริม 3/3 ไม่มีเคสล้ม ข้าม ยกเลิก หรือค้าง ไม่มีไฟล์ตกหล่นจากรายการ [เทียบเคสเดิม 62/62](test-results/full-2051/resume/62-cases.json) รวมกรณีทดสอบย่อย |
| [Connect label data](test-results/database-2051-complete/out/verified.json) | แหล่งข้อมูล 10 ชนิด ผ่าน 122/122 และกรณีเพิ่มเติม 22/22 สแกนภาพจากระเบียน 43/43 และภาพจากเส้นทางพิมพ์ 48/48 [ทดสอบกับแพ็กเกจอีกครั้ง](test-results/packed-db-2051-complete/out/verified.json) ครบ 10 ชนิดและภาพ 43/43 |
| [Excel เกินทั้งสองเพดาน](test-results/full-2051-complete-ui/out/wizard-drivers/verified.json) | ODBC และ OLE DB เลือกตารางครั้งเดียว ได้ 10,003 แถว 3 คอลัมน์ ข้อมูล 36,649,890 ไบต์ ตรวจทุกช่องหลัง Finish เปิดใหม่ Refresh และเปิดโปรแกรมใหม่ แถบระเบียนแสดง `10003 of 10003` รหัสสุดท้าย `010003` ระหว่างทดสอบหลายชุด Finish ใช้ 10.58 และ 10.23 วินาทีตามลำดับ Refresh ใช้ 16.26 และ 16.10 วินาที |
| [ทดสอบตัวอ่านในโฟลเดอร์ส่งมอบ](test-results/full-2051/resume/mass-installed.json) | CSV 38,875,942 ไบต์ ครบ 125,003 แถว รหัสสุดท้าย `X00125003` ตรวจทุกแถวหลังบันทึกและเปิดกลับ JSON, XML, Import และ Data Builder ครบอย่างละ 12,003 แถว |
| [เปิดฉลากขนาดใหญ่ด้วย EXE](test-results/full-2051/resume/wide/report.json) | สำเนา EXE ที่ใช้โปรไฟล์แยก เปิด 100,003 แถว 10 ฟิลด์จากไฟล์ 41,604,955 ไบต์ใน 1.53 วินาที Undo 35.3 ms Redo 37.5 ms Save As 5.57 วินาทีขณะมีงานอื่น ตรวจข้อมูล 1,000,030 ช่องตรงกันและพิกัดหลัง Redo ถูกต้อง |
| Excel และ Access | [ไดรเวอร์ Excel 15/15](test-results/full-2051/resume/drivers-final.log) รวมชีตใหญ่และการรีเฟรชช่วงย่อยเดิม [OFFSET และ INDEX](test-results/excel-2051-complete-ui/out/wizard-drivers/verified.json) และ [Access Date/Time Extended](test-results/extended-2051-complete-ui/out/wizard-drivers/verified.json) ผ่านทั้ง Access, ODBC, OLE DB รวมปี 1 และ 9999 [Currency 4/4](test-results/full-2051/resume/currency.json) และ [ตรวจตัวนับ .xls รุ่นเก่า](test-results/full-2051/resume/xls-upgrade/final.log) |
| SQL และงานพิมพ์จำลอง | [SQL ในเครื่อง 19 กรณี](test-results/full-2051/resume/sql-verified.json) ทั้ง preview, read และ eager [ชุดภาพพิมพ์และข้อมูล 169/169](test-results/full-2051/resume/print-rerun.log) รวมกรณีปิดวัตถุชิ้นแรก |
| Electron | 6/6 ทั้ง [รอบแรก](test-results/electron-six-S1aP34/result.json) และ [รอบสอง](test-results/electron-six-a5OREK/result.json) [หน้าต่างอีก 5 ชุด](test-results/full-2051/resume/runtime-complete/results.log) ผ่านครบ ได้แก่ wizard background, text retry, Print Enter, Page Setup และ ZPL จำลอง |
| [ผลตรวจที่ติดตั้ง](test-results/full-2051/resume/installed-verified.json) | `D:\Projects\QLabel-export\Q-Label\Q-Label.exe` รุ่น v0.2051 ไฟล์ 1.0.768 [ตรวจจาก EXE](test-results/full-2051/resume/installed-exe.json) [ตรวจรุ่นในหน้าต่าง](test-results/full-2051/resume/installed-check/startup.json) เปลี่ยน 53 ไฟล์รวมไฟล์ใหม่ 1 ไฟล์ ตรวจ SHA-256 หลังอัปเดตตรงทั้ง 37,391 ไฟล์ เก็บไฟล์อื่นทั้งหมดไว้ [สำรอง v0.2050](test-results/full-2051/resume/backup-verified.json) ใน `D:\Projects\QLabel-export\backup-v0.2050` |

ตรวจเพิ่ม [CLI แบบ dry-run และ HTTP จำลอง](test-results/full-2051/resume/host-test.json) เปิดไฟล์ .qlabel ที่ใช้ระบบฟิลด์รุ่นปัจจุบันและอ่านค่าแถว 10,003 ได้ `SKU010003` ทั้งสองทาง สำหรับไฟล์ JSON เก่าที่มีเพียงตัวแทนข้อความ `{{code}}` และไม่มี `dataSourceSchemaVersion` ต้องส่งค่าเข้ามาด้วย [ทดสอบส่งค่าแล้ว](test-results/full-2051/resume/legacy-input-0.2051.json) หากไม่ส่งจะได้ค่าว่างเหมือนกันทั้ง [รุ่นเดิม](test-results/full-2051/resume/legacy-host-0.2050.json) และ [รุ่นใหม่](test-results/full-2051/resume/legacy-host-0.2051.json)

### ผลความเร็วบนเครื่องทดสอบ

[เปรียบเทียบ v0.2050 กับ v0.2051](test-results/full-2051/resume/comparison/verified.json) สลับรุ่นอย่างละ 3 รอบ เปิดฉลากผ่านตัวแก้ไข ใช้ภาพขนาด 1,600 × 1,200 จุดบนจอ 60 Hz สเกล 125% ระหว่างสร้างโหลด CPU 8 เธรดและมีงานทดสอบอื่น ค่ากลางของเวลาวาดซ้ำเมื่อเปลี่ยนเฉพาะตำแหน่งภาพลดจาก 39.7 เป็น 2.7 ms หรือลดลง 93.2% ค่า P95 ของรุ่นเดิมอยู่ที่ 57.6, 52.3 และ 57.8 ms ของรุ่นใหม่อยู่ที่ 28.1, 38.6 และ 46.2 ms ทดสอบ 15 ครั้งต่อรอบ จึงใช้ค่าสูงสุดของแต่ละรอบเป็น P95 ในชุดนี้

การกดลูกศรจำลอง 30 ครั้งที่ 30 ครั้งต่อวินาที ภายใต้โหลด 8 เธรด วัดจากเวลาที่กำหนดให้ส่งปุ่มจนถึง callback ของ requestAnimationFrame ในหน้าต่าง Electron ค่า P95 [ก่อนเลื่อนการอัปเดตแถบเครื่องมือ](test-results/full-2051/resume/keys-before.json) 240.3 ms [หลังแก้](test-results/full-2051/resume/keys-settled.json) 20.9 ms ตำแหน่งบนจอและพิกัดที่อ่านกลับตรงกันหลังครบ 30 ครั้ง การวัดนี้ไม่รวมเวลาแสดงผลจริงของจอ

ตารางเป็นค่ากลางจาก 3 รอบ หน่วยมิลลิวินาที ประวัติวัดเวลาบันทึก 20 ขั้น ส่วนการลากและย่อขยายวัดแยกจากการวาดซ้ำ

| สภาพ | เครื่องมือพร้อม | รายการ 48 ฉลาก | อ่านไฟล์ | วาดครั้งแรก | เลื่อนรูป | บันทึกประวัติ | งานต่อเฟรม P95 ขณะลากและปรับขนาด |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [หลังชุดทดสอบหลักจบ](test-results/full-2051/resume/performance-normal/verified.json) | 1024.4 | 4.6 | 2.8 | 11.6 | 1.0 | 6.0 | 0.9–3.5 |
| [โหลด CPU 8 เธรดและมีการทดสอบอื่น](test-results/full-2051/resume/performance-load/verified.json) | 2831.3 | 9.4 | 6.4 | 36.8 | 2.7 | 11.7 | 1.4–10.2 |

ทั้งสองรอบผ่านชุดประสิทธิภาพ 14/14 การคำนวณท่าทาง 46/46 และหน้าต่าง Electron 7/7 ระหว่างลากและย่อขยายไม่สร้างฉากใหม่และไม่แปลงภาพซ้ำ ตรวจหน้าแรกและเปิดเอกสารเล็กกับใหญ่ด้วย ดู [หลักฐานการวิเคราะห์และขอบเขต](test-results/full-2051/resume/verification.md)

**ขอบเขต** ไฟล์ใหญ่ยังใช้เวลาอ่าน ประมวลผล และบันทึกตามขนาดจริง หน่วยความจำ และไดรเวอร์ ยังมีบางจังหวะเกิน 16.7 ms บนจอ 60 Hz การอ่านครบทั้งตารางแยกจากเพดานพิมพ์ 10,000 หน้าต่องานและการป้องกันโครงสร้างข้อมูลผิดปกติ ไม่ได้ส่งงานไปเครื่องพิมพ์จริงหรือเชื่อม SQL ภายนอก และยังไม่ได้เทียบกับ BarTender โดยตรงเพราะไม่พบ `D:\Programs\BarTend.exe`

## v0.2050 · ตรวจข้อจำกัดที่เหลือ วันที่ 24 ธันวาคม 2026

**สิ่งที่แก้และวิธีใช้**

| รายการ | ผลตรวจ v0.2050 |
| --- | --- |
| Access Date/Time Extended | แก้ ODBC ที่เคยแสดง Base64 และ OLE DB ที่อ่านไม่สำเร็จ ตรวจตัวอย่างและข้อมูลจริงเทียบตัวอ่าน Access ทั้งวันที่ เวลา วันที่ก่อนปี 1900 ปี 1 และ 9999 และค่าว่าง แสดงเวลาถึงวินาทีตามรูปแบบเดิม |
| ราคาในฐานข้อมูล Access | [ทดสอบ .mdb และ .accdb](test-results/limits-2050/currency.json) ทั้ง ODBC และ OLE DB แสดง Currency เป็น `12.50` และยังเก็บหลักที่มีค่า เช่น `7.1234` |
| ตัวนับของฉลาก .xls รุ่นเก่า | [ทดสอบพิมพ์จำลองข้ามรุ่น](test-results/limits-2050/xls-upgrade/final.log) เมื่อ Refresh เปลี่ยน `02/01/2026` เป็น `2026-01-02` ตัวนับปีเดิมพิมพ์ต่อจาก `02/01/2021` เป็น `02/01/2020` ไม่ออกเลขเดิมซ้ำ ทดสอบการเปิดใหม่กับตัวนับที่จองไว้แล้วด้วย |
| ช่วง Excel ที่ตั้งชื่อด้วยสูตร | หน้า Choose tables ของ ODBC และ OLE DB แสดงช่วงสี่เหลี่ยมจาก OFFSET และ INDEX ตามตัวอย่างด้านล่าง ตรวจการเปลี่ยนจาก 60 เหลือ 4 แถวหลังอ่านไฟล์ใหม่ |
| สมุดงานเกินขีดจำกัด | เลือกชื่อชีตที่มี `(rows 1-10000)` แล้วอ่านชุดถัดไปแยกกัน หัวคอลัมน์คงเดิม ทดสอบ 10,003 แถวและชุดข้อความไทย 1,001 แถวเกิน 32 MiB ได้ครบ ไม่ขาดหรือซ้ำ |
| SQL Server และ Azure SQL | [จำลอง SQL ในเครื่อง](test-results/limits-2050/sql-verified.json) ตรวจข้อมูล 19 กรณีในตัวอย่าง การอ่านตาราง และการอ่านทั้งฐาน รวม decimal(38,4), GUID, XML, NVARCHAR(MAX), วันที่และเขตเวลา และ hierarchyid ผ่าน SqlClient ซึ่งเก็บค่าไบนารีเป็น Base64 |
| Azure SQL | เปิดการเชื่อมต่อใหม่ด้วยชื่อผู้ใช้และรหัสผ่าน เคารพวิธีเชื่อมต่อเดิมที่บันทึกไว้ ตัวเลือกจำชื่อผู้ใช้ระบุชัดว่าไม่เก็บรหัสผ่านในฉลาก |

**ตัวอย่างที่ใช้ได้** บันทึกสมุดงานแล้วเปิดผ่าน ODBC หรือ OLE DB ตั้งชื่อช่วงระดับสมุดงานโดยใช้ `=OFFSET(Products!$A$1,0,0,COUNTA(Products!$D:$D),4)` หรือ `=Products!$A$1:INDEX(Products!$D:$D,COUNTA(Products!$D:$D))` โดยแถวแรกเป็นชื่อคอลัมน์ไม่ซ้ำและคอลัมน์ D มีข้อมูลทุกแถว ตรวจ Refresh หลังแก้และบันทึกไฟล์ต้นทาง กรณีเลือกช่วงด้วย COUNT สามารถใช้จำนวนตัวเลขบวกหนึ่งเพื่อรวมหัวตาราง

**ผลทดสอบซ้ำ**

- [ชุด Excel บนไดรเวอร์จริง](test-results/limits-2050/drivers-final.log) ผ่าน 15/15 รวม 11 กรณีเดิมและ 4 กรณีใหม่ [หน้าต่าง Excel จากแพ็กเกจ](test-results/excel-2050-ui/out/wizard-drivers/verified.json) ผ่าน OFFSET ด้วย ODBC และ INDEX ด้วย OLE DB ตรวจค่าฉลาก ข้อมูลพิมพ์ 60 แถว บันทึก เปิดใหม่ และ Refresh หลังเปิดโปรแกรมใหม่
- [Connect label data](test-results/database-2050-final/out/verified.json) ครบ 10 แหล่งข้อมูล ผ่าน 122/122 และกรณีเพิ่มเติม 22/22 สแกนภาพบาร์โค้ดตรง 43/43 จากระเบียน และ 48/48 จากผลส่งออก
- Electron ผ่าน 6/6 ทั้ง [รอบแรก](test-results/electron-six-SnnScO/result.json) และ [รอบสอง](test-results/electron-six-mw7tGu/result.json) รวมถึง [ชุดเสริม](test-results/limits-2050/runtime/result.txt) ผ่าน 5/5 ทั้ง wizard-background-pages, database-text-retry, print-dialog-enter, page-setup-unit-switch และ zpl-print-modes
- [Access Date/Time Extended ในแพ็กเกจ](test-results/extended-2050-ui/out/wizard-drivers/verified.json) ผ่าน 11 แถวทั้ง Access, ODBC และ OLE DB ตรวจตัวอย่าง ฉลาก ข้อมูลส่งพิมพ์ บันทึก เปิดใหม่ และ Refresh หลังเปิดโปรแกรมซ้ำ
- [อ่านจากไฟล์แพ็กเกจอีกครั้ง](test-results/packed-db-2050/out/verified.json) ผ่านทั้ง 10 แหล่งข้อมูลและสแกนบาร์โค้ดตรง 43/43 ครั้ง
- [ชุดพื้นฐานทั้งระบบ](test-results/limits-2050/basic-final/basic-unit-result.json) ผ่าน 2,738/2,738 จาก 382 ไฟล์ สคริปต์เสริม 3/3 ไม่มีล้ม ข้าม ยกเลิก TODO หรือไฟล์ทดสอบตกบัญชี เทียบชื่อ [62 เคสเดิม](test-results/limits-2050/basic-final/62-cases.json) จาก TAP รอบนี้ตรงครบ 62/62
- [ตรวจหลังติดตั้ง](test-results/limits-2050/v2050/deploy/installed-verified.json) `D:\Projects\QLabel-export\Q-Label\Q-Label.exe` เป็น v0.2050 รุ่นไฟล์ 1.0.767 เทียบไฟล์กับแพ็กเกจตรงครบ 7,028 ไฟล์ ฉลาก .qlabel เดิม 2 ไฟล์ไม่เปลี่ยน [อ่านซ้ำด้วยโค้ดที่ติดตั้ง](test-results/limits-2050/installed-providers.json) ผ่าน 6/6 สำรองโปรแกรมเดิมไว้ที่ `D:\Projects\QLabel-export\backup-v0.2049`

**ผลความเร็ว** ใช้ Electron 31.7.7 จอ 60 Hz สเกล 125% ชุดความเร็วผ่าน 13/13 ชุดลากและย่อขยายผ่าน 46/46 และ Electron 7/7 ทั้งสองรอบ ตัวเลขเวลาวัดเป็นมิลลิวินาที ใช้มัธยฐานจาก 3 รอบต่อสภาพการทดสอบ

| สภาพ | เครื่องมือพร้อม | รายการ 48 ฉลาก | อ่านไฟล์ | วาดครั้งแรก | วาดซ้ำ | Undo 20 ขั้น |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [ระหว่างรันชุดพื้นฐาน](test-results/limits-2050/performance-parallel/summary.json) | 1,222.7 | 22.8 | 4.2 | 114.6 | 17.3 | 8.0 |
| [หลังชุดพื้นฐานจบ](test-results/limits-2050/performance/summary.json) | 960.8 | 15.8 | 3.4 | 90.2 | 13.8 | 6.3 |

รอบหลังชุดพื้นฐานจบ วาดหน้าใหม่ทั้งหน้าได้ P95 ที่ 14.9, 16.0 และ 15.3 ms เทียบกับ 18.7, 18.9 และ 29.4 ms ระหว่างรันเทสต์ จึงยังมีโอกาสเกิน 16.7 ms เมื่อมีงานเบื้องหลัง ขณะลากหรือย่อขยายทั้ง 7 กรณีได้เฉลี่ย 60 Hz ค่า rebuilds และ bakes เป็นศูนย์ งานต่อเฟรม P95 อยู่ที่ 0.8–3.6 ms [หน้าแรกพร้อม](test-results/limits-2050/performance/home.log) เริ่มโปรแกรมจนวาดฉลาก [1 วัตถุ](test-results/limits-2050/performance/small.json) 2.80 วินาที และ [150 วัตถุ](test-results/limits-2050/performance/heavy.json) 2.95 วินาที เปิดไฟล์ถัดไป 75.2 ms และ 1.37 วินาทีตามลำดับ

**ขอบเขตที่ยังมีผล** ตามที่ผู้ใช้เลือก SQL Server และ Azure SQL ใช้ชุดจำลองบนเครื่อง การพิมพ์ทดสอบใช้ภาพและปลายทางจำลองเท่านั้น จึงไม่มีผลยืนยันจากระบบจริง กระดาษหรือเครื่องสแกน ไม่ได้เปลี่ยนไดรเวอร์ที่ติดตั้งหรือแก้ DSN ของผู้ใช้ การจำลองเครื่องไม่มี ACE ทดสอบตัวอ่านภายในด้วยไฟล์จริง แต่ยังไม่ได้ใช้ Windows แยกเครื่องที่ไม่เคยลง ACE ไม่ได้ยืนยัน ODBC Driver 17/18 กับเซิร์ฟเวอร์จริง ไดรเวอร์อื่น หรือ User/System DSN ที่กำหนดปลายทางไว้ การทดสอบนี้ไม่ยืนยันความลื่นของทุกจอ

**ขอบเขตข้อมูล** การแบ่งชุดอัตโนมัติใช้กับชีต Excel ที่มีหัวตารางถูกต้องเมื่อเชื่อมผ่าน ODBC หรือ OLE DB เท่านั้น คงเพดานข้อมูล 10,000 แถวต่อตารางและ 32 MiB ต่อชุดเพื่อป้องกันการโหลดข้อมูลมากเกินไป หากรวมหลายช่วงเกินขนาดให้เลือกทีละช่วง ช่วงสูตรที่รองรับเป็นแบบหนึ่งชีต ใช้จำนวนแถวคงที่หรือ COUNT/COUNTA ของคอลัมน์เดียว ค่าของเซลล์สูตรมาจากผลที่บันทึกไว้ ไม่รันสูตร Excel ทั่วไปหรือเปิดลิงก์ไปสมุดงานอื่น การทดสอบชนิดข้อมูล SQL แบบไบนารีตรวจ hierarchyid ยังไม่ได้เทียบ geometry และ geography กับฐานข้อมูลจริง

**รันซ้ำ** ใช้ PowerShell 7 จากโฟลเดอร์โปรเจกต์กับ Windows และ ACE 64 บิต เก็บผลแต่ละรอบแยกโฟลเดอร์ สคริปต์และหลักฐานใต้ `test-results` เป็นไฟล์บนเครื่องนี้ ดู [บันทึกตรวจรุ่น](test-results/limits-2050/verification.md)

```powershell
npm run build:database
if ($LASTEXITCODE) { throw 'Database bundle failed' }
npm run test:basic
if ($LASTEXITCODE) { throw 'Basic tests failed' }
node --test test/database-windows-excel-runtime.js
if ($LASTEXITCODE) { throw 'Excel tests failed' }
node test-results/limits-2050/verify-sql.cjs
if ($LASTEXITCODE) { throw 'SQL value checks failed' }
foreach ($round in 1..2) {
    node scripts/test-electron-regressions.js
    if ($LASTEXITCODE) { throw "Electron round $round failed" }
}
```

ใช้ขั้นตอน v0.2049 ด้านล่างเพื่อเปิดหน้าต่างซ้ำ โดยเปลี่ยนโฟลเดอร์ต้นทางเป็น `test-results\excel-2050-ui` สำหรับ Excel และ `test-results\extended-2050-ui` สำหรับวันเวลา Access สำหรับชุด 122 เคส เปลี่ยน `$source` ของ v0.2048 เป็น `'test-results\database-2050-final'` แล้วตรวจด้วย `node scripts/verify-connect-label-data.js $run` รันชุดประสิทธิภาพและ Electron เพิ่มตามหัวข้อ 1–4 และหัวข้อ v0.2045

## v0.2049 · Excel ผ่าน ODBC และ OLE DB วันที่ 24 ธันวาคม 2026

แก้สองข้อจำกัดของ v0.2048 แล้ว ไดรเวอร์ Microsoft Excel ODBC และ ACE OLE DB เคยอ่านรหัสที่เป็นข้อความหลังแถวตัวเลขเป็นค่าว่าง และตัดข้อความยาวเหลือ 255 ตัวอักษร Q-Label ตรวจเซลล์ในสมุดงานที่ไดรเวอร์เปิดโดยใช้ชีตหรือช่วงที่เลือก ทั้งในตัวอย่างและตอนอ่านข้อมูลจริง หากจำนวนแถวหรือคอลัมน์ของชีตไม่ตรงกัน โปรแกรมจะหยุดแทนการเติมข้อมูลผิดระเบียน การอ่านทำในเธรดแยก ไม่เปลี่ยนค่า Registry หรือการตั้งค่าไดรเวอร์ของเครื่อง

| สิ่งที่ตรวจ | v0.2048 | v0.2049 |
| --- | --- | --- |
| รหัสหลังตัวเลข 20 แถว | `A-21` และ `000100002000030004` หาย | ได้ข้อความตรงต้นฉบับทั้งสองค่า |
| จำนวนอักขระในช่องข้อความ | 256 และ 406 เหลือ 255 | ตรงครบที่ 255, 256, 400 และ 406 รวมภาษาไทยและขึ้นบรรทัดใหม่ |
| ชุดไดรเวอร์เดิม 9 กรณี | [ผ่าน 0/9](test-results/excel-2049/baseline.log) | ผ่าน 9/9 ทั้งการดูตัวอย่าง 50 แถว โหลด 60 แถว และอ่านทั้งสมุดงาน |
| ครอบคลุมเพิ่มเติม | ไม่ได้ทดสอบในชุดเดิม | ผ่าน 2/2 สำหรับ UDL ที่ใช้ HDR=NO กับช่วงที่ตั้งชื่อ และ File DSN ที่หัวตารางเริ่ม C4 มีแถวว่างและชื่อชีตมีอัญประกาศ |

**ผลยืนยัน**

- [ไดรเวอร์ Windows 64 บิต](test-results/excel-2049/drivers-final.log) ผ่าน 11/11 ใช้ Microsoft Excel Driver กับ File DSN และ Microsoft.ACE.OLEDB.16.0 กับไฟล์ .xls, .xlsx, .xlsm, .xlsb รวม UDL สำหรับ .xlsx ตรวจทั้งตัวเลขที่ปนในคอลัมน์ข้อความ ข้อความในคอลัมน์ตัวเลขและบูลีน ช่องว่างใน .xlsb และระเบียนหลังหน้าแรก ตรวจ [ไฟล์เดิม 30 แถว](test-results/excel-2049/original-review.json) ซ้ำครบ 5 คอลัมน์ทั้งสองทาง
- [หน้าต่าง Connect label data จากแพ็กเกจ](test-results/excel-2049-ui/out/wizard-drivers/verified.json) ผ่านทั้ง ODBC และ OLE DB ตรวจตัวอย่าง 10 แถว ค่าบนฉลากแถว 9, 21, 22 รวมข้อความไทย 419–420 ตัวอักษร ตรวจข้อมูลส่งพิมพ์ครบ 60 แถวก่อนและหลังปิด Database Setup บันทึกแล้วเปิดใหม่ เปลี่ยนข้อมูลต้นทางแล้ว Refresh ทั้งก่อนและหลังเปิดแอปอีกครั้ง
- [ตรวจขีดจำกัด](test-results/excel-2049/large-cells.json) ทั้งสองไดรเวอร์แสดงค่าเต็ม 32,767 ตัวอักษรในตัวอย่าง 50 แถว เมื่อโหลด 1,100 แถวแล้วข้อมูลเกิน 32 MiB ได้ `SNAPSHOT_BYTE_LIMIT` ครบทั้งคู่ ทดสอบซ้ำหลังสร้างแพ็กเกจด้วย `node test-results/excel-2049/large-cells.cjs`
- [ชุดฐานข้อมูลเดิม](test-results/database-2049-final/out/verified.json) ผ่าน 122/122 ครบ 10 แหล่งข้อมูล อีก 22 กรณีผ่านครบ สแกนภาพบาร์โค้ดจากระเบียน 43 ครั้งและผลส่งออก 48 ครั้งตรงครบ 91/91
- [เปิดหน้าต่างจากไฟล์ในแพ็กเกจ](test-results/packed-db-2049/out/verified.json) ซ้ำครบ 10 แหล่งข้อมูลและอ่านภาพบาร์โค้ดตรง 43/43 ครั้ง
- Electron ผ่าน 6/6 ทั้ง [รอบ 1](test-results/electron-six-vC5KAA/result.json) และ [รอบ 2](test-results/electron-six-iDKXe2/result.json) ด้วย `node scripts/test-electron-regressions.js`
- [ชุดพื้นฐานทั้งระบบ](test-results/excel-2049/basic-final/basic-unit-result.json) ผ่าน 2,730/2,730 จาก 380 ไฟล์ สคริปต์เสริม 3/3 ไม่มีล้ม ข้าม ยกเลิก หรือ TODO
- [ตรวจหลังอัปเดต](test-results/excel-2049/v2049/deploy/installed-verified.json) `D:\Projects\QLabel-export\Q-Label\Q-Label.exe` เป็น v0.2049 รุ่นไฟล์ 1.0.766 เทียบกับแพ็กเกจตรงครบ 7,027 ไฟล์ เก็บสำเนาก่อนอัปเดตที่ `D:\Projects\QLabel-export\backup-v0.2048` และ [ทดสอบไฟล์ปัญหาเดิมกับโค้ดที่ติดตั้ง](test-results/excel-2049/installed-review.json) ผ่านทั้งสองไดรเวอร์

**วิธีทดสอบซ้ำ** เปิด PowerShell 7 ในโฟลเดอร์รากของโปรเจกต์ คำสั่งที่อ่านผ่านไดรเวอร์จริงต้องใช้ Windows 64 บิตพร้อม Microsoft Excel ODBC และ ACE OLE DB 16.0 ชุดนี้สร้างสมุดงานชั่วคราวใหม่เอง

```powershell
npm run test:basic
if ($LASTEXITCODE) { throw 'Basic tests failed' }
node --test test/database-windows-excel-runtime.js
if ($LASTEXITCODE) { throw 'Excel driver tests failed' }
foreach ($round in 1..2) {
    node scripts/test-electron-regressions.js
    if ($LASTEXITCODE) { throw "Electron round $round failed" }
}
```

ตรวจหน้าต่าง Excel ซ้ำจากซอร์สในเครื่องนี้ด้วยโปรไฟล์ใหม่ ใช้ตัวจำลองเฉพาะกล่องเลือกไฟล์และเครื่องพิมพ์ การอ่านไฟล์ผ่านไดรเวอร์ Windows จริง สำหรับชุด 122 เคสใช้ขั้นตอนด้านล่างของ v0.2048 โดยเปลี่ยน `$source` เป็น `'test-results\database-2049-final'`

```powershell
$run = Join-Path $pwd ('test-results\excel-ui-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
New-Item -ItemType Directory -Path $run -ErrorAction Stop | Out-Null
Get-ChildItem test-results\excel-2049-ui -File -Filter '*.cjs' | Copy-Item -Destination $run
foreach ($mode in 'drivers','drivers-again') {
    & .\node_modules\.bin\electron.cmd "$run\wizard.cjs" $mode
    if ($LASTEXITCODE) { throw "Excel window failed in $mode" }
}
node "$run\verify.cjs"
if ($LASTEXITCODE) { throw "Check $run\out\wizard-drivers" }
```

**ขอบเขตของ v0.2049** ดูผลทดสอบช่วงแบบไดนามิกและการอ่านทีละชุดใน v0.2050 ด้านบน รอบ v0.2049 ทดสอบกับสมุดงานที่บันทึกลงไฟล์แล้ว ใช้ค่าที่บันทึกไว้ของเซลล์สูตร การตรวจช่วงที่ตั้งชื่อครอบคลุมช่วงเซลล์คงที่ ไม่ได้ตรวจสูตรกำหนดช่วงแบบไดนามิก ไดรเวอร์ยี่ห้ออื่น หรือการพิมพ์ลงกระดาษ ใช้ปลายทางจำลองในเครื่องสำหรับ SQL Server และ Azure SQL ขีดจำกัดการโหลด 10,000 แถวต่อตารางและ 32 MiB ยังมีผล [หลักฐานการตรวจรุ่น](test-results/excel-2049/verification.md)

## v0.2048 · ผลทดสอบ Connect label data วันที่ 24 ธันวาคม 2026

**ผลรอบ v0.2048** แก้ข้อ 1–9 ใน v0.2047 แล้วรวมข้อ 10–21 ใน v0.2048 หน้าต่าง Electron จริงผ่าน 8 ขั้นตอนครบทั้ง 10 ชนิด รวมถึง Refresh หลังปิดและเปิดโปรแกรมใหม่ ชุดกรณีย่อยผ่าน 122/122 จาก 54/122 ใน v0.2046 ตรวจซ้ำจากโปรเจกต์หลักหลังรวมงานแล้ว

| แหล่งข้อมูล | v0.2046 | v0.2048 | จุดที่ตรวจ |
| --- | ---: | ---: | --- |
| Text File | 12/19 | 19/19 | ค่าเดิมหลังปิดหน้าต่าง การเลือกไฟล์ใหม่ การแจ้งหัวคอลัมน์ซ้ำและขีดจำกัดแถว |
| XML File | 7/13 | 13/13 | Windows-874, TIS-620, ISO-8859-1, อักขระตัวเลข และเปลี่ยนจำนวนระเบียน 2 → 1 → 2 |
| Microsoft Excel | 4/16 | 16/16 | .xls, .xlsx, .xlsm และรูปแบบ 12 คอลัมน์ รวมศูนย์นำหน้า เวลา ทศนิยมและสูตร |
| Microsoft Access | 8/13 | 13/13 | .accdb และ .mdb ผ่านไดรเวอร์และจำลองเครื่องที่ไม่มี ACE 64 บิต |
| SQLite | 3/9 | 9/9 | เลขจำนวนเต็มยาว ตารางเกินขีดจำกัด View เสีย และตารางที่ยังใช้งานได้ |
| Microsoft SQL Server | 4/11 | 11/11 | ตาราง View ค่า True วันที่และสาเหตุการเชื่อมต่อล้มเหลว ผ่านเซิร์ฟเวอร์จำลอง |
| JSON | 4/12 | 12/12 | เลข 18 หลัก UTF-16 เรคคอร์ดใน `data` ฟิลด์ไม่ครบ และคีย์ซ้ำเมื่อแปลงเป็นคอลัมน์ |
| Microsoft Azure SQL | 1/6 | 6/6 | ทดสอบ TLS และ Trust certificate กับเซิร์ฟเวอร์จำลองในเครื่อง |
| OLE DB Connection | 6/12 | 12/12 | Access มีรหัสผ่าน ไฟล์ UDL, Excel และข้อความแจ้ง provider ที่ใช้ไม่ได้ |
| ODBC Connection | 5/11 | 11/11 | File DSN ภาษาไทย Excel ชนิดข้อมูลและ View |

**ขั้นตอนในโปรแกรม** ตรวจการเชื่อมต่อกับตัวอย่างข้อมูล เพิ่มฟิลด์แล้วเทียบค่า 2 แถว เลื่อนระเบียน ตรวจข้อมูลส่งพิมพ์ บันทึกแล้วเปิดใหม่ Refresh ในรอบเดิม เปิดและปิด Database Setup โดยค่าคงเดิม และ Refresh หลังเปิดโปรแกรมใหม่ ใช้โปรไฟล์ชั่วคราวแยกจากงานผู้ใช้ ไฟล์ที่เคยเลือกผ่านหน้าต่างของโปรแกรมจึงอ่านซ้ำได้ รายการนี้จำกัด 500 ไฟล์ต่อโปรไฟล์ การเปิดฉลากที่อ้างถึงไฟล์อื่นไม่ได้ให้สิทธิ์อ่านไฟล์นั้นเอง

**ข้อ 1–9** ตรวจภาพบาร์โค้ดจากระเบียน 43 ครั้ง และอีก 48 ครั้งจากภาพงาน Print ZPL, PDF และ Print via Driver บน 4 รูปแบบหน้ากระดาษและความละเอียด รวม 91 ครั้ง อ่านด้วย ZXing ตรงครบทั้งชุด ภาพเส้นทดสอบอยู่ครบ 160/160 ทุกแบบ หลังปิด Object Properties ได้ `106141412345678908` ตรงต้นฉบับ ตรวจกรณีค่าเก่าค้างในบาร์โค้ด ระเบียนคงที่ ฟิลด์หาย การเปลี่ยนชีตผิดแล้วเลือกกลับ และเลขซีเรียลหลัง Refresh ด้วย [ผลตรวจบาร์โค้ด](test-results/review-bars/retest083948.log) และ [ผลเทียบเลขซีเรียล](test-results/database-2048/serial-comparison.log)

**ข้อ 10–21** ตรวจกรณีเพิ่มในหน้าต่างจริงอีก 22 สถานการณ์ รวมไฟล์หาย เปลี่ยนคอลัมน์และเลือกไฟล์เดิมซ้ำ ตรวจ Print when ให้ช่องกรอกที่ใช้เฉพาะในเงื่อนไขปรากฏครั้งเดียว เปรียบเทียบเลข SSCC ที่ต่างกันหลักสุดท้าย และส่งออก PNG กับ PDF เฉพาะวัตถุลำดับ 0 และ 3 ในชุดทดสอบเมื่อปิด Include non-printing objects ตรวจภาพแล้วแถวที่ซ่อนมีหมึก 0 พิกเซลทั้งสองแถว ดู [ช่องป้อนค่า](test-results/database-2048/integration/test-results/when/out/entry/result.txt) และ [ภาพส่งออก](test-results/database-2048/integration/test-results/when/out/export/result.txt)

**การทดสอบซ้ำ** จากโฟลเดอร์รากใน PowerShell 7 ใช้ไฟล์ตัวอย่าง Excel และ Access จริงที่เก็บไว้ในเครื่องรอบ v0.2046 เนื่องจากการสร้างสมุดงานใหม่ด้วย Excel อัตโนมัติล้มในรอบแรก เก็บผลรอบใหม่แยกโฟลเดอร์ และใช้ไดรเวอร์ Windows 64 บิตกับ Node และ Electron ในโปรเจกต์ ตัวจำลอง SQL รองรับการอ่าน INFORMATION_SCHEMA ของ SqlClient เลือกชีต `Data` โดยตรงในเคส 10,001 แถว และเลือก `Products` ในไฟล์ที่มีชีต Notes เสีย

```powershell
$source = 'test-results\database-2048-final'
$run = 'test-results\connect-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff')
New-Item -ItemType Directory -Path $run -ErrorAction Stop | Out-Null
Get-ChildItem $source -File -Filter '*.cjs' | Copy-Item -Destination $run
foreach ($folder in 'fx-excel','fx-access','tls') {
    Copy-Item -LiteralPath (Join-Path $source $folder) -Recurse -Destination $run
}
node "$run\run-all.cjs"
if ($LASTEXITCODE) { throw "Check $run\out" }
node scripts/verify-connect-label-data.js $run
if ($LASTEXITCODE) { throw "Check individual cases in $run\out" }
```

**หลักฐานในเครื่อง** ดู [ผลเทียบแต่ละขั้น](test-results/database-2048-final/out/summary.md) และ [ผลตรวจข้อมูลดิบ](test-results/database-2048-final/out/verified.json) ตัวตรวจผลอ่านไฟล์ JSON และ JSONL โดยตรง ต้องผ่านทุกเคสและไม่มีขั้นตอนล้ม ไฟล์ชุดทดสอบฐานข้อมูลใน `test-results` อยู่เฉพาะเครื่องนี้ แยกจากไฟล์ที่ Git ติดตาม

**ข้อจำกัด** SQL Server และ Azure SQL ใช้ปลายทางจำลองในเครื่อง ไม่ได้ใช้เซิร์ฟเวอร์จริง ตรวจไฟล์ Access ทั้งมีไดรเวอร์และจำลองกรณีไม่มีไดรเวอร์ ยังไม่ได้ทดสอบเครื่องที่ไม่เคยติดตั้ง ACE การพิมพ์ลงกระดาษ หรือเครื่องอ่านบาร์โค้ดจริง ผล 122 เคสครอบคลุมเฉพาะข้อมูลทดสอบ ปัญหา Excel ผ่าน ODBC/OLE DB ที่รหัสชนิดผสมหายและข้อความถูกตัดเหลือ 255 ตัวอักษรได้รับการแก้และทดสอบซ้ำใน v0.2049 ด้านบนแล้ว การตรวจเพิ่มเติมเรื่อง Date/Time Extended ชนิดข้อมูลพิเศษของ SQL Server และเลขซีเรียลที่นับจากวันที่ใน .xls แบบเก่าอยู่ในผล v0.2050 ด้านบน

### การทดสอบระหว่างรุ่น

- v0.2047 ผ่านชุดพื้นฐาน 2,626/2,626 จาก 367 ไฟล์ สคริปต์เสริม 3/3 ไม่มีล้ม ข้าม ยกเลิก หรือ TODO ดู [ผลชุดพื้นฐาน](test-results/database-2048/basic-2047-final/basic-unit-result.json) และ [ผลฐานข้อมูลก่อนรวมข้อ 10–21](test-results/database-2047/out/summary.md)
- v0.2048 ผ่านชุดพื้นฐาน 2,724/2,724 จาก 379 ไฟล์ สคริปต์เสริม 3/3 ไม่มีล้ม ข้าม ยกเลิก หรือ TODO เปิดแพ็กเกจแล้วตรวจรุ่นในหน้าแรก ริบบอน แถบด้านข้างและ IPC ตรงกัน ตรวจซ้ำข้อมูล 10 ชนิดจาก [ไฟล์ในแพ็กเกจ](test-results/packed-db-2048/out/verified.json) ดู [หลักฐานตรวจรุ่น](test-results/database-2048/verification.md) และ [ผลชุดพื้นฐาน](test-results/database-2048/basic-2048/basic-unit-result.json)

## v0.2048 · ทดสอบซ้ำ Electron 6 ชุดที่เริ่มแก้ใน v0.2046

รันจากโฟลเดอร์รากด้วย PowerShell 7 หลังติดตั้ง dependencies แล้ว คำสั่งด้านล่างใช้กับ 6 รายการที่ยังล้มใน v0.2045 และเป็นการตรวจแยกจากชุดพื้นฐาน

```powershell
foreach ($round in 1..2) {
    node scripts/test-electron-regressions.js
    if ($LASTEXITCODE -ne 0) { throw "Electron round $round failed. See the logs above." }
}
npm run test:basic
if ($LASTEXITCODE -ne 0) { throw 'See test/basic-unit-output.log' }
```

ตัวรัน [test-electron-regressions.js](scripts/test-electron-regressions.js) แยกโปรเซสและโปรไฟล์ชั่วคราวแต่ละชุด ใช้โฟลเดอร์เอกสารชั่วคราว ปิดการลงทะเบียนไฟล์กับ Windows และจำลองคลิปบอร์ดเพื่อไม่ทับข้อมูลของผู้ใช้ เก็บผลทุกสคริปต์แม้มีข้อผิดพลาด ดู `result.json` และไฟล์ `.log` ใน `test-results/electron-six-*` ที่แสดงตอนเริ่มแต่ละรอบ ชุดหลักเก็บผลที่ [test/basic-unit-result.json](test/basic-unit-result.json)

| สคริปต์ | สาเหตุที่พบก่อนแก้ | จุดตรวจซ้ำ |
| --- | --- | --- |
| startup-bitmap-runtime.js | เริ่มที่ Project Home และประวัติเปิดแบบรายการ | เปิดฉลากที่รูปเสียจาก Home ตรวจภาพแทนที่หน้าแรก บนฉลาก และประวัติแบบกริด รูปอื่นต้องอยู่ครบและไฟล์ไม่ถูกซ่อมทับ |
| template-navbar-size-runtime.js | คาดสีกรอบที่เลือกตามธีมเก่า | ตรวจกรอบสีเขียว ไม่มีเงาซ้อน ขนาด 4 แท็บ เมนูและคำสั่งเพิ่ม ทำสำเนา ลบ |
| ruler-appearance-runtime.js | จุดเก็บตัวอย่างทับบริเวณตัวเลขและอยู่นอกแถบเมื่อมีแถบด้านข้าง | ตรวจทั้งสองแกนที่ DPR จำลอง 2 ในหน่วยนิ้ว มม. และจุด ตรวจพื้นกระดาษและนอกกระดาษแยกจากพื้นที่ล้างขีดใต้ตัวเลข |
| svg-selection-bounds-runtime.js | มองข้ามแท่งบาร์โค้ดที่วาดเป็น PNG และวัดกรอบตัดภาพรวมกับแท่ง | ตรวจกรอบ SVG มุมจับ การขยาย ความสูงและช่องว่างข้อความใต้บาร์โค้ด หมุนอิสระและดูดเข้ามุม 15 องศาจากจุดหมุนจริง ตรวจเตือนล้น |
| image-export-runtime.js | หน้าออกแบบแปลงสีงานเป็นขาวดำก่อนถึงขั้นส่งออก | ตรวจพิกเซล PNG จริง 24 แบบ ที่ 150, 300 และ 600 dpi พื้นใสและทึบ โหมด Auto, Color, Grayscale และ Mono รวมความกว้างบาร์โค้ดและการครอบภาพ เพิ่ม unit test ใน image-export.test.js เพื่อป้องกันผลกระทบกับ Zebra |
| runtime-ui.js | ยังสมมติว่าภาพย่อหมุนหน้าเอง ใช้เอกสารร่วมกันข้ามขั้น และอ้างเมนูเก่า | ตรวจภาพย่อหน้าแรกแบบนิ่ง สถานะงานค้าง การเลือกและย้าย การใช้เครื่องมือ วาง QR แปลงข้อมูล ตั้งค่ากระดาษ ตาราง ประวัติ ส่งออก และกลับหน้าแรก |

**เกณฑ์ผ่าน** ต้องได้รหัสออก 0 ครบทั้งสองรอบ ตรวจว่า log ของ `runtime-ui.js` จบด้วย `UI CHECKS PASSED` และไม่มี renderer error ตรวจ `npm run test:basic` ครบทุกไฟล์ที่ค้นพบ รวมเคสสีใหม่ สคริปต์เสริม 3 รายการ และไม่มีเคสล้ม ข้าม ยกเลิกหรือ TODO ผลด้านล่างแยกจากการทดสอบเครื่องพิมพ์จริง คลิปบอร์ดของ Windows และจออัตรารีเฟรชสูง


**ผลวันที่ 24 ธันวาคม 2026** ก่อนแก้ล้มทั้ง 6 ชุดใน [รอบเดิม](test-results/electron-2046/before/result.txt) หลังแก้ผ่าน 6/6 ทั้ง [รอบแรก](test-results/electron-six-tML9UJ/result.json) และ [รอบสอง](test-results/electron-six-J5OTr2/result.json) ในแต่ละรอบ runtime-ui ผ่าน 109 จุดและส่งออก PNG จริง 24 แบบ ในกรณี Ctrl+E เลือกวัตถุรูปทรงก่อนทดสอบส่งออก เพราะเมื่อเลือกข้อความหรือเซลล์ตาราง ปุ่มเดียวกันจะจัดข้อความกึ่งกลาง

**วิธีใช้ชุดทดสอบประสิทธิภาพเดิม** เปิด PowerShell 7 ที่โฟลเดอร์รากของ Q Label ซึ่งมี `package.json` และติดตั้ง dependencies แล้ว เริ่มที่หัวข้อ 1 แล้วรันบล็อก 1–4 ในหน้าต่างเดียวกันตามลำดับ จากนั้นรันชุด Electron เพิ่มของ v0.2045 ปิดงานหนักอื่นระหว่างวัด ใช้เครื่อง จอ สเกล และเวอร์ชัน Electron เดิมเมื่อเปรียบเทียบ เก็บผลแต่ละรอบใน `test-results/retest-<วันและเวลา>` หากรอบใดล้ม ให้เก็บ log และทำชุดที่เหลือต่อ

## ประวัติ v0.2046 ก่อนแก้ · ทดสอบแหล่งข้อมูลใน Connect label data ครบ 10 ชนิด วันที่ 23 ธันวาคม 2026

**ผลก่อนแก้ ณ v0.2046 เชื่อมต่อ ดึงข้อมูล และเตรียมข้อมูลพิมพ์ได้ทั้ง 10 ชนิด แต่ยังไม่ผ่าน** พบบั๊ก 21 ข้อ ข้อ 1–9 ทำให้ฉลากได้ค่าผิด ค่าหาย บาร์โค้ดสแกนไม่ออก หรือดึงข้อมูลที่ต้องการไม่ได้ และส่วนใหญ่ไม่มีคำเตือน ให้แก้ข้อ 1–9 ก่อนใช้ฐานข้อมูลพิมพ์งานจริง รอบนี้ทดสอบอย่างเดียว ยังไม่ได้แก้โค้ดโปรแกรม

- ทดสอบโค้ด v0.2046 ในหน้าต่างโปรแกรมจริงด้วยโปรไฟล์แยก โปรแกรมที่ใช้งานอยู่ (v0.2045 ใน `QLabel-export`) มีโค้ดส่วนที่เป็นบั๊กเหมือนกัน จึงมีบั๊กชุดเดียวกัน
- SQL Server และ Azure SQL ทดสอบกับ**เซิร์ฟเวอร์จำลองในเครื่อง** ผ่านไดรเวอร์ ODBC "SQL Server" ของ Windows เพราะเครื่องนี้ไม่มี SQL Server ต้องลองกับเซิร์ฟเวอร์จริงก่อนสรุปว่าสองชนิดนี้ใช้ได้
- ไม่ได้พิมพ์ลงกระดาษ ผลการพิมพ์มาจากการกด Print ในโปรแกรม ดักภาพที่กำลังจะส่งเข้าเครื่องพิมพ์ แล้วอ่านบาร์โค้ดในภาพด้วยไลบรารี zxing

### ผลแยกตามแหล่งข้อมูล

ใช้งานพื้นฐานหมายถึง เชื่อมต่อ เห็นตัวอย่าง เพิ่มฟิลด์ เลื่อนระเบียน ข้อมูลส่งพิมพ์ตรง บันทึกแล้วเปิดใหม่ และ Refresh ในรอบเดิม บั๊กข้อ 1, 2, 3, 5, 15 และ 21 เกิดได้กับทุกชนิด จึงไม่ใส่ซ้ำในตาราง

| แหล่งข้อมูล | ใช้งานพื้นฐาน | ค่าที่นำเข้าตรงกับต้นทาง | Refresh หลังเปิดโปรแกรมใหม่ | เชื่อมต่อ / ดึงข้อมูล (วินาที) | เคสย่อยที่ผ่าน | บั๊กเฉพาะชนิด (ข้อ) |
| --- | :---: | --- | --- | ---: | ---: | --- |
| Text File | ผ่าน | ตรง | ต้องเลือกไฟล์ใหม่ | 0.3 / 0.4 | 12 / 19 | 11, 19 |
| XML File | ผ่าน | ตรงเมื่อไฟล์เป็น UTF-8 หรือ UTF-16 | ต้องเลือกไฟล์ใหม่ | 0.1 / 0.3 | 7 / 13 | 11, 13, 14, 19 |
| Microsoft Excel | ผ่าน | **ไม่ตรง** 9 จาก 12 คอลัมน์ทดสอบ | ต้องเลือกไฟล์ใหม่ | 0.1 / 0.3 | 4 / 16 | 7, 10, 11, 19 |
| Microsoft Access | ผ่าน | ตรง แต่วันที่มีเวลาต่อท้าย | ต้องเลือกไฟล์ใหม่ | 2.3 / 2.5 | 8 / 13 | 8, 11, 12 |
| SQLite | ผ่าน | **ไม่ตรง** เลขเกิน 15 หลักชนิด INTEGER | ต้องเลือกไฟล์ใหม่ | 0.1 / 0.3 | 3 / 9 | 6, 10, 11 |
| Microsoft SQL Server (จำลอง) | ผ่าน | **ไม่ตรง** ค่า True หาย | ผ่าน ถามรหัสผ่านทุกครั้ง | 3.1 / 2.5 | 4 / 11 | 4, 9, 12, 17, 18 |
| JSON | ผ่าน | **ไม่ตรง** เลขเกิน 15 หลักที่ไม่มีเครื่องหมายคำพูด | ต้องเลือกไฟล์ใหม่ | 0.1 / 0.3 | 4 / 12 | 6, 11, 16, 19 |
| Microsoft Azure SQL (จำลอง) | ผ่าน | **ไม่ตรง** ค่า True หาย | ผ่าน ถามรหัสผ่านทุกครั้ง | 2.9 / 2.0 | 1 / 6 | 4, 9, 12, 18 |
| OLE DB Connection | ผ่าน | **ไม่ตรง** ค่า True หาย | ผ่าน | 4.1 / 3.2 | 6 / 12 | 4, 12, 20 |
| ODBC Connection | ผ่าน | **ไม่ตรง** ค่า True หาย | ผ่าน | 4.4 / 3.3 | 5 / 11 | 4, 9, 12, 20 |

เคสย่อยผ่านรวม 54 / 122 เคสย่อยคือกรณียาก เช่น ไฟล์เสีย รหัสผ่านผิด หรือข้อมูลเกินขีดจำกัด ใน 68 เคสที่ไม่ผ่าน มี 26 เคสที่โปรแกรมไม่ยอมอ่านแต่ไม่บอกสาเหตุ (ข้อ 15) จึงไม่ได้แปลว่าใช้งานพื้นฐานไม่ได้ ชุด unit test เดิมของฐานข้อมูลผ่าน 411 / 411 จาก 44 ไฟล์ แต่ยังไม่มีเคสที่จับบั๊กเหล่านี้ได้

### ผลของบาร์โค้ดจากฐานข้อมูล

ต่อไฟล์ CSV สองระเบียน ผูกฟิลด์ `sscc` แล้วกด Print โดยเลือก Use connected database records ระเบียน 1-2 ที่ 203 dpi

| วิธีใส่บาร์โค้ดและผูกฟิลด์ | ค่าในบาร์โค้ด | ภาพที่จะพิมพ์ |
| --- | --- | --- |
| Insert → Barcode (Code 128 และ QR) แล้วลากฟิลด์มาวาง | ถูกทุกระเบียน | สแกนได้ |
| Choose a barcode แล้วเลือก Database Field ใน Object Properties | ถูกทุกระเบียน | **สแกนไม่ออก** (ข้อ 1) |
| Choose a barcode แล้วกรอก `{{sscc}}` บนฉลากที่ยังไม่เคยแก้ใน Object Properties | **ผิด** ได้คำว่า `{{sscc}}` (ข้อ 2) | สแกนได้คำว่า `{{sscc}}` |
| Choose a barcode แล้วลากฟิลด์มาวาง | **ไม่ผูก** ได้ข้อความใหม่ทับบนบาร์โค้ด (ข้อ 2) | ไม่ได้ลองพิมพ์ เพราะบาร์โค้ดยังเป็นค่าเดิม |

### บั๊กที่ต้องแก้ก่อนใช้งานจริง (ข้อ 1–9)

1. **บาร์โค้ดจากหน้าต่าง Choose a barcode พิมพ์แล้วสแกนไม่ออก และรูปภาพพิมพ์หยาบ** โปรแกรมย่อภาพเหลือ 96 dpi ก่อนส่งพิมพ์ Code 128 ขนาดเริ่มต้นสแกนไม่ออกที่ 203, 300 และ 600 dpi ส่วน QR จากหน้าต่างเดียวกันสแกนไม่ออกที่ 600 dpi ผลเหมือนกันทั้ง Print ZPL, PDF และ Print via Driver บั๊กนี้เกิดกับบาร์โค้ดที่กรอกค่าเองด้วย ไม่ใช่เฉพาะค่าจากฐานข้อมูล แต่เกิดเฉพาะการจัดหน้าแบบหนึ่งดวงต่อแผ่น แบบ 2 คอลัมน์พิมพ์ถูก
   - จุดในโค้ด: `gui/print-dialog.js:383` ส่ง `designSheet: true` ตอนพิมพ์ `gui/preview.js:727` จึงใช้เพดาน 96 dpi ที่ตั้งไว้สำหรับหน้าออกแบบ เมื่อวาดฉลากเดียวกันด้วย `designSheet: false` สแกนได้ทุกอัน เทียบ [ภาพที่จะพิมพ์](test-results/database-2046/out/print-window/print-203dpi.png) กับ [ภาพความละเอียดเต็ม](test-results/database-2046/out/print-window/control-203dpi.png)
2. **กรอก `{{sscc}}` เป็นข้อมูลของบาร์โค้ดจาก Choose a barcode แล้วบาร์โค้ดเก็บคำว่า `{{sscc}}` แทนค่าจากฐานข้อมูล** เกิดกับฉลากที่ยังไม่เคยแก้ใน Object Properties และไม่มีคำเตือน เมื่อแก้วัตถุใดก็ได้ใน Object Properties หนึ่งครั้ง ค่าจะถูก ส่วนการลากฟิลด์มาวางบนบาร์โค้ดชนิดนี้ไม่ผูกฟิลด์ให้
   - จุดในโค้ด: `lib/source-adapters.js:107` สร้างบาร์โค้ดใหม่ต่อระเบียนเฉพาะวัตถุที่มี `dataSourceRefs` และ `lib/print-job.js` ไม่มีขั้นตอนนี้ให้ฉลากแบบเดิม การลากฟิลด์อยู่ที่ `gui/renderer.js:7819`
3. **เปิด Database Setup แล้วปิด หรือกด Refresh ทำให้ตัวเลขเปลี่ยน** แม้ไม่ได้แก้อะไร เช่น `106141412345678908` เป็น `106141412345678910`, `12.50` เป็น `12.5` และ `1.10` เป็น `1.1` พบใน Text, XML, JSON, SQLite, ODBC, SQL Server, Azure SQL และ Excel ที่เก็บตัวเลขเป็นข้อความ Access กับ OLE DB ใช้โค้ดเดียวกัน แต่ไฟล์ทดสอบไม่มีค่าแบบนี้
   - จุดในโค้ด: `gui/database-engine.js:5-6` แปลงข้อความที่ดูเหมือนตัวเลขเป็นตัวเลข แล้ว `gui/database-manager.js:63,112-113` บันทึกค่านั้นกลับลงฉลาก
4. **ค่า True กลายเป็นค่าว่าง** ใน ODBC, OLE DB, SQL Server และ Azure SQL ค่า False ปกติ และชนิด Microsoft Access ไม่โดน
   - จุดในโค้ด: `scripts/windows-database-metadata.ps1:80` และ `scripts/windows-database.ps1:66` เทียบด้วย `$taskValue -eq [DBNull]::Value` ซึ่ง PowerShell ให้ผลเป็นจริงเมื่อค่าเป็น True
5. **เลือกไฟล์ใหม่แล้วบาร์โค้ดว่าง** บนฉลากที่เคยแก้ใน Object Properties บาร์โค้ดที่กรอก `{{sscc}}` จะว่างหลังเลือกไฟล์อีกครั้งด้วย Database Setup Wizard และไม่มีคำเตือน บาร์โค้ดที่ผูกด้วย Database Field และข้อความในตารางยังถูกต้อง
   - จุดในโค้ด: `gui/database-setup.js:190` เปลี่ยนชื่อฟิลด์เป็น `sscc_2` แต่แก้ให้เฉพาะข้อความ จากนั้น `gui/source-model.js:193-203` ล้างชื่อเดิมที่หาไม่พบ
6. **เลขจำนวนเต็มเกิน 15 หลักเพี้ยนตั้งแต่นำเข้า** ใน JSON ที่ไม่มีเครื่องหมายคำพูดและ SQLite ชนิด INTEGER เช่น `106141412345678908` เป็น `106141412345678910`
   - จุดในโค้ด: `lib/database-import.js:163` และ `lib/database/sqlite-reader.js:41`
7. **Excel ได้ค่าไม่ตรงกับที่เห็นใน Excel** ไฟล์ .xlsx และ .xlsm ไม่ตรง 9 จาก 12 คอลัมน์ทดสอบ เช่น `00001` เป็น `1`, `12.50` เป็น `12.5`, `15%` เป็น `0.15` และ `12:00` เป็น `1899-12-30 12:00:00` ช่องที่สูตรผิดพลาดได้คำว่า `[object Object]` ส่วน .xls ไม่ตรง 2 คอลัมน์ เช่น `02/01/2026` เป็น `1/2/26`
   - จุดในโค้ด: `lib/database-import.js:138` อ่านค่าดิบ ไม่ได้ใช้รูปแบบการแสดงผลของช่อง ส่วน .xls อยู่ที่บรรทัด 136
8. **Microsoft Access ใช้ไม่ได้บนเครื่องที่ไม่มี Access Database Engine 64-bit** ทั้ง .accdb และ .mdb แต่หน้าจอบอกว่าไม่ต้องใช้ไดรเวอร์เพิ่ม ผลนี้มาจากการจำลองเครื่องที่ไม่มีไดรเวอร์
   - จุดในโค้ด: `lib/database/provider-registry.js:35` ส่งไฟล์ให้ไดรเวอร์ของ Windows ทั้งที่มีตัวอ่านในโปรแกรมอยู่แล้วที่ `lib/access-database.js`
9. **ไม่มี View ให้เลือก** ใน ODBC, SQL Server และ Azure SQL เห็นเฉพาะตาราง
   - จุดในโค้ด: `scripts/windows-database-metadata.ps1:11` และ `scripts/windows-database.ps1:49`

### บั๊กรองลงมา (ข้อ 10–21)

10. ไฟล์ Excel หรือ SQLite เปิดไม่ได้ทั้งไฟล์ ถ้ามีแผ่นงาน ตาราง หรือ View ที่อ่านไม่ได้เพียงหนึ่งอัน มีตารางใดเกิน 10,000 แถว หรือ SQLite มีเกิน 64 ตาราง แม้ตารางที่ต้องการจะปกติ (`lib/database-import.js:140`, `lib/database/sqlite-reader.js:34-41`)
11. หลังเปิดโปรแกรมใหม่ Refresh ไม่ได้ใน Text, XML, Excel, Access, SQLite และ JSON ต้องเลือกไฟล์อีกครั้ง โปรแกรมตั้งใจให้เป็นแบบนี้ และข้อมูลเดิมไม่หาย (`gui/database-ipc.js:73,82`)
12. รูปแบบวันที่ต่างกันตามชนิด Access ได้ `2026-01-02T00:00:00.0000000` ส่วน ODBC, OLE DB, SQL Server และ Azure SQL ได้ `01/02/2026 00:00:00` ซึ่งเรียงเดือนก่อนวัน (`scripts/query-access.ps1:50`, `scripts/windows-database-metadata.ps1:82`)
13. XML ที่ประกาศ windows-874, TIS-620 หรือ ISO-8859-1 เปิดไม่ได้ และอักขระแบบ `&#3594;` ไม่ถูกแปลงเป็นตัวอักษร (`lib/database-import.js:61,70`)
14. XML ที่จำนวนระเบียนเปลี่ยนจากหนึ่งเป็นหลายระเบียน หรือกลับกัน จะ Refresh ไม่ได้ ข้อมูลเดิมยังอยู่ (`gui/database-table-selection.js:6`)
15. ข้อความ "Could not open the database connection. Check the source and connection settings." ใช้กับแทบทุกปัญหา ทั้งรหัสผ่านผิด ไม่มีฐานข้อมูลชื่อนั้น เซิร์ฟเวอร์ไม่ตอบ ไฟล์มีรหัสผ่าน เกิน 10,000 แถว และชื่อคอลัมน์ซ้ำ ผู้ใช้จึงไม่รู้ว่าต้องแก้อะไร (`lib/database/provider-sessions.js:53`)
16. JSON ที่บางระเบียนไม่มีบางฟิลด์เปิดไม่ได้ (`lib/database/lazy-table-resource.js:24`)
17. ถ้าพบ SQL Server ในเครือข่ายเพียงเครื่องเดียว รายชื่อเซิร์ฟเวอร์จะว่าง พบสองเครื่องขึ้นปกติ (`scripts/windows-database.ps1:32`, `lib/database/prerequisite-discovery.js:11`)
18. ตัวเลือก Trust certificate ไม่มีผลกับไดรเวอร์ "SQL Server" รุ่นเก่า จึงต่อเซิร์ฟเวอร์ที่ใช้ใบรับรองออกเองไม่ได้ (`scripts/database-windows-connection.ps1:12`)
19. ปุ่มเลือกไฟล์ในหน้าต่าง Database Setup เปลี่ยนข้อมูลให้ แต่ตัดลิงก์กับไฟล์ เมื่อกด Refresh หลังจากนั้นข้อมูลไม่เปลี่ยนและไม่มีข้อความ (`gui/database-manager.js:24,90`)
20. OLE DB: ช่อง Password เปิดไฟล์ Access ที่มีรหัสผ่านไม่ได้ แต่ใช้ไฟล์ UDL ได้ ตัวเลือก MSDASQL ใช้ไม่ได้ และเปิดไฟล์ Excel ผ่าน ACE ไม่ได้ ส่วน ODBC File DSN ของ Excel ขึ้น "The source returned invalid table metadata." (`scripts/database-windows-connection.ps1:34`)
21. ตั้ง Print when ตามค่าของแหล่งข้อมูล เช่น พิมพ์ข้อความเฉพาะ `code` = `0001` แล้วกด Print จะพิมพ์ไม่ได้เลย และขึ้น "Missing named source for Print when: …" ลองผ่านหน้าต่าง Print จริงแล้ว ข้อนี้อยู่ในส่วนเตรียมงานพิมพ์ ไม่ใช่ตัวเชื่อมต่อฐานข้อมูล (`gui/source-resolver.js:122` ส่งค่าของแหล่งข้อมูลให้เฉพาะรายการที่ถูกขอ จึงว่างตอนพิมพ์)

<details>
<summary>ข้อจำกัดเล็กน้อยที่พบ</summary>

- หน้าต่างเลือกไฟล์ Excel ไม่แสดง .xlsm ทั้งที่โปรแกรมอ่านได้ (`lib/database/catalog.js:7`)
- ไฟล์ .xls ที่มีคอลัมน์ว่างซึ่งลงสีไว้เปิดไม่ได้ ตาราง Excel แบบ Insert > Table สองตารางในแผ่นเดียวเปิดไม่ได้ และชื่อรายงานเหนือหัวตารางถูกอ่านเป็นหัวตาราง
- ไฟล์ข้อความที่หัวตารางมีจุลภาคเกินท้ายแถว หรือมีเครื่องหมาย `"` กลางข้อความ เช่น `5"` เปิดไม่ได้
- JSON แบบ UTF-16 เปิดไม่ได้ JSON ที่ห่อด้วย `{"data":[…]}` ได้หนึ่งระเบียนแทนรายการข้างใน และคีย์ `"a.b"` กับ `a:{b}` ทับกัน
- ODBC ให้ราคาเป็น `12.5000`
- ฟอร์ม Azure SQL ตั้งต้นที่ Windows Authentication (อ่านจากโค้ด) และตัวเลือก "Store the credentials with the document" ขัดกับคำอธิบายใต้ช่องที่ว่าจำเฉพาะชื่อผู้ใช้ ตรวจแล้วไม่มีรหัสผ่านในไฟล์ฉลาก

</details>

### ใช้งานได้ระหว่างรอแก้

ทดสอบแล้วทั้งสามวิธี

- **บาร์โค้ด** ใช้ Insert → Barcode แล้วลากฟิลด์จาก Database Fields มาวาง ทดสอบแล้วกับ Code 128 และ QR อย่าเพิ่งใช้หน้าต่าง Choose a barcode
- **รหัสและราคาที่เป็นตัวเลข** เปิด Database Setup → Fields แล้วตั้ง Type เป็น Text ให้คอลัมน์นั้น ค่าเดิมกลับมาและไม่เปลี่ยนหลัง Refresh
- **อัปเดตข้อมูลหลังเปิดโปรแกรมใหม่** เปิด Database Setup → Database Setup Wizard… เลือกไฟล์เดิม แล้วกด Add fields ชื่อฟิลด์จะเปลี่ยนจาก `code` เป็น `code_2` ข้อความบนฉลากปรับตามให้ แต่บาร์โค้ดที่กรอก `{{…}}` เองอาจว่าง (ข้อ 5)

### ยังไม่ได้ทดสอบ

SQL Server และ Azure SQL จริง ไดรเวอร์ ODBC Driver 17/18 ฐานข้อมูลที่ตั้ง DSN แบบ User หรือ System เครื่องที่ไม่มี Access Database Engine จริง การพิมพ์ลงกระดาษ และการสแกนด้วยเครื่องสแกนจริง

### รันซ้ำ

```powershell
node test-results/database-2046/run-all.cjs
```

ใช้เวลาประมาณ 3 นาที ต้องมี Microsoft Excel และ Access Database Engine 64-bit ชุดนี้ใช้โปรไฟล์แยก ไม่เปิดหน้าต่างเลือกไฟล์ของ Windows และดักคำสั่งพิมพ์ไว้ทั้งหมด จึงไม่ส่งงานไปเครื่องพิมพ์ ผลรอบล่าสุดอยู่ใน [ตารางสรุป](test-results/database-2046/out/summary.md) ภาพที่จะพิมพ์อยู่ใน [บาร์โค้ดจากฐานข้อมูล](test-results/database-2046/out/wizard-print/) และ [ความละเอียดตอนพิมพ์](test-results/database-2046/out/print-window/) โฟลเดอร์ `test-results` ไม่ได้อยู่ใน git จึงมีเฉพาะเครื่องนี้

### ตรวจหลังแก้ใน v0.2048

- [x] Code 128 และ QR จาก Choose a barcode สแกนได้จากภาพที่ 203, 300 และ 600 dpi ทั้ง Print ZPL, PDF และ Print via Driver
- [x] บาร์โค้ดที่กรอก `{{ฟิลด์}}` ได้ค่าตามระเบียน ทั้งฉลากใหม่และฉลากที่เคยแก้ใน Object Properties และไม่ว่างหลังเลือกไฟล์ใหม่
- [x] เปิดแล้วปิด Database Setup และกด Refresh แล้ว `106141412345678908`, `12.50` และ `00001` ไม่เปลี่ยน
- [x] JSON และ SQLite ให้เลข 18 หลักครบทุกหลัก และ Excel ให้ค่าเหมือนที่เห็นในช่อง
- [x] ค่า True ขึ้นครบใน ODBC, OLE DB, SQL Server และ Azure SQL
- [x] Access เปิดได้ในการจำลองเครื่องที่ไม่มี Access Database Engine
- [x] เห็น View ใน ODBC, SQL Server และ Azure SQL
- [x] ตั้ง Print when ตามแหล่งข้อมูลแล้วพิมพ์ได้ และข้อความขึ้นเฉพาะระเบียนที่ตรงเงื่อนไข
- [x] เพิ่ม unit test ของข้อที่แก้และรัน `npm run test:basic` ครบทั้งชุด
- [ ] ทดสอบกับ SQL Server และ Azure SQL จริง แล้วพิมพ์และสแกนจากกระดาษจริงอย่างน้อยหนึ่งดวงต่อเครื่องพิมพ์ (อยู่นอกขอบเขต v0.2050 ตามที่เลือกใช้ชุดจำลองและภาพส่งออก)

## v0.2045 · ทดสอบซ้ำ 62 เคสเดิม วันที่ 23 ธันวาคม 2026

**เกณฑ์ผ่าน** รัน `npm run test:basic` ต้องได้รหัสออก 0 ทุกไฟล์ในบัญชีต้องถูกรัน ไม่มีไฟล์ที่ยังไม่ลงรายการ และไม่มีเคสล้ม ข้าม ยกเลิก หรือ TODO ตรวจผลสคริปต์เสริมทั้งสามตัวด้วย อ่าน [UNIT_TEST_BASIC.md](UNIT_TEST_BASIC.md) ก่อนทำงานรอบใหม่

| รุ่นและรอบ | ไฟล์ทดสอบ | ผ่าน / ทั้งหมด | ล้ม | ข้าม / ยกเลิก | สคริปต์เสริม |
| --- | ---: | ---: | ---: | ---: | ---: |
| v0.2044 ก่อนแก้ | 347 | 2,241 / 2,303 | 62 | 0 / 0 | 3 / 3 |
| v0.2045 ระหว่างแก้ | 347 | 2,302 / 2,303 | 1 | 0 / 0 | 3 / 3 |
| v0.2045 หลังแยกตัวช่วยนักพัฒนา | 347 | 2,303 / 2,303 | 0 | 0 / 0 | 3 / 3 |

รอบระหว่างแก้เคสเดิมพ้นรายการที่ล้มครบ แต่พบว่าแอปหลักต้องไม่เฝ้าดูไฟล์และโหลดหน้าต่างใหม่เอง จึงแยกการเฝ้าดูไว้ใน `tools/preview-editor.js` สำหรับนักพัฒนาที่เปิดเองด้วย `.\node_modules\.bin\electron.cmd tools/preview-editor.js` เท่านั้น ใช้โปรไฟล์ชั่วคราวและรอให้บันทึกงานก่อนโหลดใหม่

ผลวันที่ 23 ธันวาคม 2026 เวลา 14.55 น. บน Git `a396a731` รวมงานในเครื่อง v0.2045 คำสั่ง `npm run test:basic` คืนรหัส 0 ไม่มี TODO และไม่มีไฟล์ตกบัญชี ผลละเอียดอยู่ใน [รายงานชุดพื้นฐาน](test-results/repair-2045/basic-retest/basic-unit-result.json) และ [บันทึกการรัน](test-results/repair-2045/basic-retest/basic-unit-output.log) บนเครื่องนี้

เทียบลำดับและรหัส TAP รวมเคสย่อยครบ 2,303 รายการ ตรวจเคสเดิมที่ล้ม 62 จุด พบชื่อคงเดิม 46 รายการและเปลี่ยนชื่อ 16 รายการ มีการแก้โค้ด ตัวจำลอง และค่าคาดหมายที่ล้าสมัย รวมถึงในรายการที่ชื่อคงเดิมด้วย แถวที่ตรวจพฤติกรรมใหม่อิงรุ่นปัจจุบัน ฟีเจอร์ที่ถอดออก เช่น แถบลอยและคลังออนไลน์ ยังคงถูกปิด

<details>
<summary>ตารางเทียบ 62 รายการของ v0.2044 กับการทดสอบใน v0.2045</summary>

| ลำดับ | เคสเดิม | เคสที่ตรวจใน v0.2045 | ผล |
| ---: | --- | --- | --- |
| 1 | Access browses and reads a small selected table even when another table exceeds the import limit | ชื่อเดิม | ผ่าน |
| 2 | escape commits inline text edits instead of reverting | ชื่อเดิม | ผ่าน |
| 3 | Data Edit opens existing text with visible content and click caret placement | ชื่อเดิม | ผ่าน |
| 4 | retired Excel Online source is not offered in the data source picker | ชื่อเดิม | ผ่าน |
| 5 | native file selection loads main-process records and releases its handle | ชื่อเดิม | ผ่าน |
| 6 | metadata wizard keeps previews temporary and Finish waits for all records | ชื่อเดิม | ผ่าน |
| 7 | Back retains a loaded source and Cancel disposes a late picker without reopening | ชื่อเดิม | ผ่าน |
| 8 | SQL ODBC defaults do not bypass certificates and explicit options are preserved | ชื่อเดิม | ผ่าน |
| 9 | catalog bridge preserves the explicitly selected TLS policy | ชื่อเดิม | ผ่าน |
| 10 | Windows874 decode error is recoverable by changing encoding with one real file selection | ชื่อเดิม | ผ่าน |
| 11 | Text format guidance: new BOM source uses Auto with one chooser and persists that policy | ชื่อเดิม | ผ่าน |
| 12 | Text format guidance: manual encoding is retained on replacement and recovered without another chooser | ชื่อเดิม | ผ่าน |
| 13 | Text format guidance: invalid raw widths remain editable after Back and Next | ชื่อเดิม | ผ่าน |
| 14 | Text format guidance: settings chosen before a file survive navigation and mode changes | ชื่อเดิม | ผ่าน |
| 15 | headers | ชื่อเดิม | ผ่าน |
| 16 | widths | ชื่อเดิม | ผ่าน |
| 17 | invalid headers and fixed widths retry the same chosen file | ชื่อเดิม | ผ่าน |
| 18 | cancelled replacement selection keeps the valid preview; an invalid replacement cannot finish old fields | ชื่อเดิม | ผ่าน |
| 19 | Data Builder parser reads a file saved by native DataBuilder without importing system metadata | ชื่อเดิม | ผ่าน |
| 20 | application no longer ships copied Windows font binaries | ชื่อเดิม | ผ่าน |
| 21 | converted Windows glyph outlines and extractor are retired | ชื่อเดิม | ผ่าน |
| 22 | a deferred renderer update retries after unsaved work is saved | ชื่อเดิม | ผ่าน |
| 23 | reopening a decomposed library label encodes its Data Matrix from the shared source value | ชื่อเดิม | ผ่าน |
| 24 | toolbar actions show a full green frame on hover | legacy toolbar actions show a full green frame on hover | ผ่าน |
| 25 | selection renders only two endpoint handles and no rectangular selection or Line badge | ชื่อเดิม | ผ่าน |
| 26 | control size stays fixed in screen pixels across zoom levels | ชื่อเดิม | ผ่าน |
| 27 | pictures and text reuse floating actions without line endpoint handles | pictures and text reuse rotation and move controls without a toolbar or line endpoint handles | ผ่าน |
| 28 | locked lines keep toolbar but disable endpoint dragging, movement and rotation | locked lines mark both endpoints and disable dragging, movement and rotation | ผ่าน |
| 29 | floating toolbar actions run once, support keyboard lock, and omit the unused More action | legacy floating toolbar actions run once, support keyboard lock, and omit the unused More action | ผ่าน |
| 30 | Layout: every margin, row, column, gap, preset and fit changes calculated template geometry | ชื่อเดิม | ผ่าน |
| 31 | OK recovers an unusable gap draft and saves the selected column count | ชื่อเดิม | ผ่าน |
| 32 | stock liner inputs accept converted values so Page Setup OK can close in inches | ชื่อเดิม | ผ่าน |
| 33 | with one column or one row the idle gap follows the other gap, like Right and Bottom follow Left and Top | ชื่อเดิม | ผ่าน |
| 34 | wire bitmap compensates all four edges while expected physical preview retains the complete design | ชื่อเดิม | ผ่าน |
| 35 | manual adjustments cannot move an aligned edge pixel off the sticker or into another label | ชื่อเดิม | ผ่าน |
| 36 | the print dialog opens on the printer and the copies only; everything else is behind the More settings menu | ชื่อเดิม | ผ่าน |
| 37 | print preview and PDF show the designed sheet and do not apply printer offsets or calibration scale | ชื่อเดิม | ผ่าน |
| 38 | System Settings show and save a zero vertical offset when none is stored, so saving settings never shifts printing down 1.2 mm | ชื่อเดิม | ผ่าน |
| 39 | wizard retains the ABSS identity and Zebra header artwork on every setup step | ชื่อเดิม | ผ่าน |
| 40 | Finished wizard step hides scrollbars and matches Template Background preview size | Finished wizard step keeps the single-sheet preview at 270px without scrollbars | ผ่าน |
| 41 | Template Background preview focuses on one label sheet without roll gaps | Finished preview focuses on one label sheet without roll gaps | ผ่าน |
| 42 | New Label wizard skips Label Layout and reaches Template Size after Printed Item Shape | ชื่อเดิม | ผ่าน |
| 43 | Side Edges matches the native yes/no states, previews the stock edges, and saves them separately from page margins | Side Edges converts the 2 mm liner in the preview and clears both margins when disabled | ผ่าน |
| 44 | enabled Side Edges persist measured left/right widths without changing the label margins | enabled Side Edges place the sticker inside its measured liner without double counting margins | ผ่าน |
| 45 | Printer startup omits the placeholder and chooses the saved or first available printer | ชื่อเดิม | ผ่าน |
| 46 | Side Edges updates template width from the original media width and rejects oversize edges | ชื่อเดิม | ผ่าน |
| 47 | side edges distribute width change across multiple columns and preserve media width | ชื่อเดิม | ผ่าน |
| 48 | invalid side edges immediately block navigation and finish until corrected | ชื่อเดิม | ผ่าน |
| 49 | antenna catalogue ships only independently authored Q-Label schematic | ชื่อเดิม | ผ่าน |
| 50 | Add Filter uses Q LABEL category tabs and filters industry tiles immediately | industry search filters immediately and the packaged category metadata stays local | ผ่าน |
| 51 | the cloud catalog does not repeat an installed copy of the same file | a same-name cloud catalog cannot duplicate or replace an installed card | ผ่าน |
| 52 | an installed card without one matching cloud preview keeps the text fallback | local previews use label geometry and accessible names without image files | ผ่าน |
| 53 | browser uses the public CDN for protected S3 preview images | legacy S3 URLs normalize to the CDN without loading remote images in the browser | ผ่าน |
| 54 | filter dialog closes with Escape and no matches remains safe | no matches disables pagination and cancel closes without choosing an item | ผ่าน |
| 55 | standard, industry, and orientation filters combine across categories | search covers the label name, description, industry and size without changing the catalog | ผ่าน |
| 56 | pagination shows last page, resets scroll and search, and returns selected template once | ชื่อเดิม | ผ่าน |
| 57 | Label templates marks verified editable templates and can show only those cards | only verified Q-Label objects receive the editable badge | ผ่าน |
| 58 | an industry filter shows that filter batch without marking a same-name cloud card editable | industry batches preserve preview-only status for a cloud namesake | ผ่าน |
| 59 | loading the font catalog preserves a selected custom symbol identity | ชื่อเดิม | ผ่าน |
| 60 | turning on ruler numbers while rulers are hidden shows both rulers and numbers | ชื่อเดิม | ผ่าน |
| 61 | rulers toggle accessible label matches its current action | ชื่อเดิม | ผ่าน |
| 62 | grid toggle accessible label matches its current action | ชื่อเดิม | ผ่าน |

</details>

### ผลวัด v0.2045 บนเครื่องนี้

- Electron 31.7.7 จอ 60 Hz สเกล 125% ผ่าน 13/13 เคสด้านความเร็ว ผ่านชุดลากและย่อขยาย 46/46 เคสและ Electron 7/7 กรณี ช่วงเฟรม P95 เท่ากับ 16.8 ms อัตราเฉลี่ย 59.60–60.00 Hz
- ทดสอบหน้าแรกและเปิดฉลากทั้ง 1 และ 150 วัตถุผ่าน รอบ 150 วัตถุใช้เวลา 2.92 วินาทีจนวาดฉลากและ 1.49 วินาทีเมื่อเปิดไฟล์ถัดไป เป็นการวัดหนึ่งครั้ง
- ขณะตรวจไฟล์บิลด์ในพื้นหลัง มัธยฐาน 3 รอบ เครื่องมือพร้อม 1,451.1 ms รายการ 48 ฉลาก 12.9 ms อ่านข้อมูล 4.2 ms วาดครั้งแรก 142.3 ms วาดซ้ำ 20.6 ms และ Undo 20 ขั้น 7.1 ms การวาดซ้ำเต็มหน้ายังอาจเกิน 16.7 ms ต่อเฟรม เก็บผลแยกใน [โฟลเดอร์วัดความเร็ว](test-results/repair-2045/performance/)
- หลังตรวจไฟล์เสร็จ วัดใหม่อีก 3 รอบ เครื่องมือพร้อม 1,127.5 ms รายการ 13.3 ms อ่านข้อมูล 4.0 ms วาดครั้งแรก 122.1 ms วาดซ้ำ 15.4 ms และ Undo 20 ขั้น 5.6 ms ค่า P95 ของการวาดซ้ำเต็มหน้าแต่ละรอบอยู่ที่ 27.8, 23.2 และ 23.4 ms ดู [ผลรอบวัดซ้ำ](test-results/repair-2045/performance-quiet/median.csv)
- เปิดบิลด์แบบพกพาด้วยโปรไฟล์แยก พบหน้าแรก แถบเครื่องมือ แถบด้านข้าง และ IPC แสดงรุ่น 0.2045 ตรงกัน ตรวจ SHA-256 ในโฟลเดอร์เตรียมอัปเดต 37,381 ไฟล์ พบการเปลี่ยนแปลง 16 ไฟล์และไม่มีฉลากต่างไปจากเดิม ดู [รายการไฟล์](test-results/repair-2045/deploy/update-list.json)
- เก็บฟอนต์และรูปที่เลิกใช้จากซอร์ส 50,217 ไฟล์ใน `D:/Projects/QLabel-export/backup-retired-assets-v0.2044` หากนำไฟล์เหล่านี้กลับมาในซอร์ส การทดสอบนโยบายฟอนต์และ RFID จะรายงานปัญหาอีกครั้ง

สำหรับการตรวจซ้ำหลังเขียนเอกสาร ดู [ผลการรันทั้งชุดรอบสุดท้าย](test-results/repair-2045/basic-final/basic-unit-result.json) และ [ผลเทียบ 62 รายการ](test-results/repair-2045/basic-final/62-cases.md) บนเครื่องนี้ รายงานใน `test-results` เก็บเฉพาะเครื่องที่รันทดสอบ

### สิ่งที่ต้องตรวจเมื่อทดสอบซ้ำ

- [ ] ในหน้าฐานข้อมูล การกด Next เปิดตัวเลือกไฟล์ครั้งเดียว ระหว่างรอผลต้องกดซ้ำไม่ได้ ลองไฟล์ Windows-874, UTF-16, BOM, ความกว้างคอลัมน์ผิด, Back, Cancel, เปลี่ยนไฟล์ และบันทึกแล้วเปิดใหม่ ตรวจ Data Builder เดิมด้วย
- [ ] ใช้ Windows ที่มี ACE สำหรับชุด Access และใช้ฐานชั่วคราวเท่านั้น ชุด SQL ตรวจค่าการเชื่อมต่อในเครื่องโดยไม่ต่อเซิร์ฟเวอร์จริง การตั้ง RemoteSigned มีผลแค่โปรเซสทดสอบ
- [ ] ตรวจปุ่มกริดและไม้บรรทัดทั้งภาพและชื่อสำหรับโปรแกรมอ่านหน้าจอ เปิดตัวเลขเมื่อซ่อนไม้บรรทัด กด Escape ขณะแก้ข้อความ และลองเปิดฉลากเดิมที่มี Data Matrix ผูกกับแหล่งข้อมูล
- [ ] ทดสอบเครื่องมือเส้นที่หลายระดับซูม ทั้งเส้นล็อกและปลดล็อก วัดขนาดปุ่มหมุนและย้าย ตรวจ Reset และการจัดการคำสั่งจาก SVG รุ่นเก่า แถบลอย Lock/Duplicate/Delete ถูกถอดออกใน Git `d81022c0`
- [ ] คลังรุ่นปัจจุบันใช้รายการของ Q Label ตามข้อกำหนด v0.1803 ตรวจการค้นหา การแบ่งหน้า รูปย่อ สิทธิ์แก้ไข และการไม่แสดงข้อมูลคลาวด์ซ้ำ ตรวจตัวแปลง URL และข้อมูลหมวดหมู่รุ่นเดิมแยกกัน ไม่เปิดคลังออนไลน์กลับมา
- [ ] ตรวจฟอนต์ สัญลักษณ์กำหนดเอง และ RFID ต้องไม่มีไฟล์ฟอนต์ Windows เส้นรูปอักษรที่เลิกใช้ หรือ PNG เสาอากาศเดิมในไดเรกทอรีแอป
- [ ] ตรวจตัวช่วยสร้าง 8 ขั้น ไปจาก Template Size ถึง Finished โดยตรง ใช้ค่าเริ่มต้นขอบข้าง 2 มม. ตาม Git `90ef52ba` ตรวจการสลับนิ้วกับมิลลิเมตร การปิดขอบ ขอบเกินกระดาษ ช่องว่างหลายแถวและคอลัมน์ และการคงค่าที่พิมพ์ผิดไว้ให้แก้
- [ ] การพิมพ์ต้องเริ่มที่ค่าเลื่อนแนวตั้ง 0 มม. เมื่อไม่ได้กำหนด ตรวจภาพสี่มุมที่ 600 dpi ด้วย 600 ÷ 25.4 จุดต่อมิลลิเมตร ตรวจพิกเซลสุดท้ายและปฏิเสธการเลื่อนที่ทำให้หมึกหลุดขอบก่อนตัดภาพ
- [ ] ใช้เครื่องพิมพ์จำลองใน `zpl-print-modes-runtime.js` ที่ 127.0.0.1 พอร์ต 9100 ตรวจทั้ง Finish ทันทีและไปจนถึงหน้าสุดท้าย ความกว้าง 75.99 มม. ความสูงจากเครื่อง 2,968 จุด ขอบข้าง 2 มม. บนและล่าง 1 มม. ต้องได้ฉลาก 71.99 × 123.645 มม. การยกเลิกไม่ส่งงานเพิ่ม
- [ ] เมื่อแก้ตัวอ่านฐานข้อมูล ให้รัน `npm run build:database` ก่อนทดสอบ Electron และบิลด์ ทดสอบเปิดโปรแกรมที่ส่งมอบ ดูเลขรุ่นบนแถบเครื่องมือและแถบด้านข้าง งานพิมพ์จริงและจออัตรารีเฟรชสูงต้องทดสอบแยก

### รัน Electron เพิ่มสำหรับรุ่นนี้

หลังรันบล็อก 1–4 ด้านล่างแล้ว ให้รันบล็อกนี้ใน PowerShell หน้าต่างเดิมเมื่อพอร์ต 9100 บนเครื่องว่าง ผลแต่ละรายการต้องเป็น 0

```powershell
$oldOptions = $env:NODE_OPTIONS
try {
    $env:NODE_OPTIONS = '--require="' + $run.Replace('\','/') + '/isolate.cjs"'
    foreach ($case in 'wizard-background-pages','database-text-retry','print-dialog-enter','page-setup-unit-switch','zpl-print-modes') {
        & $electron "test/$case-runtime.js" *> "$run\$case.log"
        "$case exit code = $LASTEXITCODE" | Tee-Object -FilePath "$run\runtime.txt" -Append
    }
} finally {
    $env:NODE_OPTIONS = $oldOptions
}
```

รอบ v0.2045 ทั้ง 5 สคริปต์ผ่าน ดูผลในเครื่องที่ `test-results/repair-2045/runtime-final/result.txt` สคริปต์ทั้ง 5 ชุดนี้แยกจาก 6 สคริปต์เดิมที่รายงานไว้ในหัวข้อประวัติ v0.2044

## 1. เก็บผลก่อนหน้าและตรวจเคสสำคัญ

```powershell
$run = Join-Path (Get-Location) ('test-results\retest-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
New-Item -ItemType Directory -Path $run -ErrorAction Stop | Out-Null
$electron = '.\node_modules\.bin\electron.cmd'
if (!(Test-Path $electron)) { throw 'Electron is missing' }
$run
git rev-parse HEAD | Set-Content "$run\commit.txt"
git status --short | Set-Content "$run\working-tree.txt"
node -p "JSON.stringify({app:require('./package.json').displayVersion,node:process.version,electron:require('electron/package.json').version})" | Set-Content "$run\versions.json"
foreach ($file in 'basic-unit-result.json','basic-unit-output.log','object-gesture-result.json') {
    if (Test-Path "test\$file") { Copy-Item "test\$file" "$run\previous-$file" }
}
node --test test/workspace-performance.test.js *> "$run\focused.log"
"Focused exit code = $LASTEXITCODE"
Get-Content "$run\focused.log" -Tail 9
```

ตรวจ `focused.log` ว่าเคสใน [workspace-performance.test.js](test/workspace-performance.test.js) ผ่านครบ รุ่นอ้างอิงมี 13 เคส ครอบคลุมการอ่านเฉพาะไฟล์ที่เลือก ภาพย่อ ขอบหมึก พิกเซล การเลื่อน แถบข้อมูล ประวัติ และรายการฉลากของเซิร์ฟเวอร์ในเครื่อง

## 2. วัดความเร็ว 3 รอบ

[สคริปต์วัด](test/workspace-performance-runtime.js) สร้าง 48 ฉลากใน Documents ชั่วคราว ขนาด 100 × 80 มม. ที่ 203 dpi รูปขาวดำ 1,600 × 1,200 พิกเซล และ Undo 20 ขั้น ตรวจชื่อไฟล์ ขอบรูป และข้อมูลที่คืนจากประวัติด้วย

```powershell
$oldOutput = $env:QLABEL_PERF_OUTPUT
try {
    $samples = foreach ($i in 1..3) {
        $env:QLABEL_PERF_OUTPUT = "$run\workspace-$i.json"
        & $electron test/workspace-performance-runtime.js *> "$run\workspace-$i.log"
        if ($LASTEXITCODE -ne 0) { throw "See workspace-$i.log" }
        Get-Content $env:QLABEL_PERF_OUTPUT -Raw | ConvertFrom-Json
    }
    $summary = foreach ($key in 'readyMs','listMs','loadMs','firstDrawMs','redrawMs','historyMs') {
        $values = foreach ($s in $samples) {
            if ($key -in 'readyMs','firstDrawMs') { $s.$key } else { $s.$key.median }
        }
        [pscustomobject]@{ metric=$key; ms=[math]::Round(($values | Sort-Object)[1], 1) }
    }
    $summary | Export-Csv "$run\median.csv"
    $summary
} finally {
    $env:QLABEL_PERF_OUTPUT = $oldOutput
}
```

ใช้ `median.csv` เทียบกับตารางด้านล่าง ดู `p95` และ `max` ใน `workspace-1.json` ถึง `workspace-3.json` ด้วย เพราะเวลาสะดุดเป็นบางครั้งอาจไม่ปรากฏในค่ากลาง หากเปรียบเทียบโค้ดสองรุ่นโดยตรง ให้ใช้โฟลเดอร์แยกที่มีสคริปต์วัดเดียวกัน สลับก่อนและหลัง 3 คู่

## 3. ทดสอบการลาก ย่อขยาย และเปิดเอกสารใน Electron

บล็อกนี้สร้างตัวช่วยแยกโปรไฟล์และ Documents ชั่วคราว ปิดการลงทะเบียนไฟล์ของ Windows เฉพาะในโพรเซสทดสอบ และใช้หน้าต่างโปร่งใส ใช้ค่าปกติของ `QLABEL_PERF_ROOT` และ `QLABEL_PERF_BASELINE` โดยไม่ตั้งสองตัวแปรนี้ก่อนรัน

```powershell
@'
if (process.versions.electron && process.type === 'browser') process.nextTick(() => {
  const {app} = require('electron');
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-retest-'));
  app.setPath('documents', temp);
  app.setPath('appData', temp);
  require(path.resolve('gui/startup-association')).startRegistration = () => null;
  app.on('browser-window-created', (_, win) => {
    win.setOpacity(0);
    win.show = () => win.showInactive();
    win.webContents.setBackgroundThrottling(false);
  });
});
'@ | Set-Content "$run\isolate.cjs" -Encoding ascii
if ($env:QLABEL_PERF_ROOT -or $env:QLABEL_PERF_BASELINE) { throw 'Use a clean shell without QLABEL_PERF_ROOT or QLABEL_PERF_BASELINE' }
$oldOptions = $env:NODE_OPTIONS
$oldOutput = $env:QLABEL_PERF_OUTPUT
try {
    $env:NODE_OPTIONS = '--require="' + $run.Replace('\','/') + '/isolate.cjs"'
    npm run test:gestures *> "$run\gestures.log"
    $code = $LASTEXITCODE
    "Gestures exit code = $code"
    if ($code -eq 0) { Copy-Item test\object-gesture-result.json "$run\gestures.json" }
    foreach ($case in 'home','small','heavy') {
        $env:QLABEL_PERF_OUTPUT = "$run\$case.json"
        $script = if ($case -eq 'home') { 'test/startup-home-performance-runtime.js' } else { 'test/document-startup-runtime.js' }
        $extra = @()
        if ($case -eq 'heavy') { $extra = @('--heavy') }
        & $electron $script @extra *> "$run\$case.log"
        "$case exit code = $LASTEXITCODE"
    }
} finally {
    $env:NODE_OPTIONS = $oldOptions
    $env:QLABEL_PERF_OUTPUT = $oldOutput
}
```

- [ ] รหัสออกเป็น 0 ทั้งสี่รายการ ตรวจ `home.log`, `small.json`, `heavy.json` และ `gestures.json` ในโฟลเดอร์รอบนี้ หากมีข้อผิดพลาดให้อ่านไฟล์ .log ของกรณีนั้น
- [ ] ลากกรอบ ข้อความ ตาราง และย่อขยายกรอบ ข้อความ ตาราง รูปภาพ รวม 7 กรณี ระหว่างลากต้องมี `rebuilds = 0` และ `bakes = 0` เมื่อปล่อยเมาส์ตำแหน่งสุดท้ายและ Snap ต้องถูกต้อง
- [ ] เทียบตามเกณฑ์ของ [สคริปต์ลาก](test/object-gesture-runtime.js) เมื่อจอรายงาน Hz เป็นบวก ให้คำนวณงบต่อเฟรมเป็น 1,000 ÷ Hz ค่า `medianMs` ต้องไม่เกิน 1.15 เท่าของงบ `averageHz` ต้องอย่างน้อย 95% ของ Hz และ `frameWorkP95Ms` ต้องไม่เกินงบ
- [ ] หน้าแรกไม่มีฉากโหลดค้าง เปิดฉลาก 1 และ 150 วัตถุ ใช้ `ms` ของ `document-painted` ใน `events` เพื่อวัดตั้งแต่เริ่มโปรแกรม และ `warmMs` สำหรับไฟล์ถัดไป ไฟล์หายหรือเสียต้องไม่ทำให้งานเดิมหาย

## 4. รันชุดพื้นฐานทั้งระบบทุกครั้ง

```powershell
$started = Get-Date
npm run test:basic *> "$run\basic.log"
$code = $LASTEXITCODE
"Basic exit code = $code"
foreach ($file in 'basic-unit-result.json','basic-unit-output.log') {
    if ((Get-Item "test\$file" -ErrorAction Stop).LastWriteTime -lt $started) { throw "No new $file" }
    Copy-Item "test\$file" "$run\$file"
}
$report = Get-Content "$run\basic-unit-result.json" -Raw | ConvertFrom-Json
$report.stages[0].counts
$report.stages | Format-Table name,passed,durationMs
$report.undocumentedFiles
function Get-QLabelFailures($file) {
    Get-Content $file | Where-Object { $_ -match '^\s*not ok \d+ - ' } |
        ForEach-Object { $_ -replace '^\s*not ok \d+ - ', '' }
}
$now = @(Get-QLabelFailures "$run\basic-unit-output.log")
[IO.File]::WriteAllLines("$run\failed.txt", [string[]]$now)
if (Test-Path "$run\previous-basic-unit-output.log") {
    $old = @(Get-QLabelFailures "$run\previous-basic-unit-output.log")
    $changes = @(Compare-Object -ReferenceObject $old -DifferenceObject $now)
    ConvertTo-Json -InputObject $changes | Set-Content "$run\changes.json"
    $changes
}
$run
```

ดูรายชื่อที่ล้มใน `failed.txt` ถ้ามี log เดิม จะได้ `changes.json` เพิ่มด้วย

- `=>` คือเคสที่เพิ่งล้ม ควรตรวจเคสนี้ก่อนส่งรุ่นใหม่
- `<=` คือเคสที่เคยล้มแล้วหายจากรายการ ตรวจด้วยว่าไม่ได้ข้ามหรือลบเคส
- `[]` คือรายชื่อที่ล้มเหมือนเดิม ตรวจยอด tests, pass, fail, skipped, cancelled รายการไฟล์ที่ขาด และสคริปต์เสริมทั้ง 3 รายการใน `basic-unit-result.json` ด้วย

## ประวัติ v0.2044 และค่าอ้างอิง 23 ธันวาคม 2026

ฐานก่อนแก้เป็น Git `a396a731` รวมงานในเครื่อง v0.2043 หลังแก้เป็น **v0.2044** บน Windows, Electron 31.7.7, จอ 60 Hz สเกล 125% ตัวเลขเป็นมัธยฐานของ 3 รอบ ใช้ดูแนวโน้มบนเครื่องเดียวกัน

| งาน | คีย์ในผลวัด | ก่อนแก้ (ms) | v0.2044 (ms) |
| --- | --- | ---: | ---: |
| เครื่องมือพร้อมใน renderer | readyMs | 1,922.6 | 1,219.9 |
| โหลดรายการเดิม 48 ฉลาก | listMs | 50.2 | 11.7 |
| อ่านข้อมูลไฟล์ที่เลือกผ่าน IPC | loadMs | 40.7 | 3.7 |
| วาดฉลากครั้งแรก | firstDrawMs | 142.2 | 100.8 |
| วาดเต็มหน้าซ้ำ | redrawMs | 110.0 | 21.8 |
| บันทึก Undo 20 ขั้น | historyMs | 106.7 | 6.4 |

- ชุดที่เกี่ยวข้อง 149/149 เคส รวมเคสประสิทธิภาพ 13 เคส ชุดลาก 46/46 เคสและ Electron 7/7 กรณี เฉลี่ย 59.60–60.00 Hz ช่วงเฟรมมัธยฐาน 16.7 ms และ P95 16.8 ms
- ฉลาก 150 วัตถุวัดเพิ่ม 1 คู่ ใช้เวลาจนวาดเอกสาร 4.02 → 2.97 วินาที เปิดเอกสารถัดไป 1.82 → 1.74 วินาที ค่าการอ่านข้อมูลไฟล์ในตารางยังไม่รวมการแสดงผล
- ชุดพื้นฐานหลังแก้ 2,303 เคส ผ่าน 2,241 ไม่ผ่าน 62 ข้าม 0 ยกเลิก 0 สคริปต์เสริมผ่าน 3/3 รหัสออก 1 เคสที่ล้มพบอยู่ก่อนแก้ทั้งหมด ต้องเทียบรายชื่อทุกครั้งแม้จำนวนเท่าเดิม
- ณ v0.2044 มี Electron 6 สคริปต์ที่ล้มทั้งก่อนและหลังแก้ใน [รายงานเดิม](docs/performance-2026-12-23.md) ได้แก่ `startup-bitmap-runtime.js`, `template-navbar-size-runtime.js`, `ruler-appearance-runtime.js`, `runtime-ui.js`, `svg-selection-bounds-runtime.js` และ `image-export-runtime.js` บล็อกข้างต้นไม่ได้รันหกสคริปต์นี้

## ผลทดสอบซ้ำของ v0.2044 วันที่ 23 ธันวาคม 2026 เวลา 13.51 น.

v0.2044 จอ 60 Hz สเกล 125% เก็บข้อมูลใน `test-results/retest-20261223-135157-683/` บนเครื่องนี้

- ผ่าน 13/13 เคส มัธยฐาน 3 รอบ เครื่องมือพร้อม 982.7 ms รายการ 11.5 ms อ่านไฟล์ 3.3 ms วาดครั้งแรก 104.0 ms วาดซ้ำ 15.0 ms และ Undo 20 ขั้น 6.6 ms
- P95 ของการวาดซ้ำอยู่ที่ 23.3, 19.7 และ 24.7 ms ยังเกินเวลา 16.7 ms ต่อเฟรมบนจอ 60 Hz ในบางครั้ง
- หลังแก้พาธ Windows ในคำสั่งทดสอบ ผ่านชุดลาก 46/46 เคสและ Electron 7/7 กรณี หน้าแรกผ่าน เปิดฉลาก 1 และ 150 วัตถุผ่าน โดยฉลาก 150 วัตถุใช้เวลา 2.98 วินาที เปิดไฟล์ถัดไป 1.57 วินาที ช่วงทดสอบ Electron มีชุดพื้นฐานทำงานอยู่ด้วย

## ตรวจด้วยมือและบันทึกผลรอบใหม่

- [ ] ใช้สำเนาไฟล์ทดสอบ ลองเปิดหน้าแรก เลื่อนรายการ เปลี่ยนหน้า แก้รูปแล้วกลับมาดูภาพย่อ ตรวจว่าไม่มีภาพเก่าหรือหน้าขาวค้าง
- [ ] ลากเร็ว ปล่อยเมาส์ ซูมด้วย Ctrl + ล้อเมาส์ และเลื่อนด้วยปุ่มกลาง ตรวจตำแหน่งกรอบเลือก ไม้บรรทัด และภาพบนกระดาษ
- [ ] ลอง Undo/Redo กับรูปหลายหน้า บันทึก ปิด แล้วเปิดสำเนาอีกครั้ง ตรวจว่ารูปและตำแหน่งตรงเดิม
- [ ] บันทึกอาการสะดุดบนจอจริงแยกจากผลจำลอง เวลาวาดเต็มหน้าอาจเกินงบ 16.7 ms ที่ 60 Hz ชุดอัตโนมัติไม่ได้ยืนยันผลพิมพ์จริงหรือความลื่นทุกเครื่อง

| วันที่ / รุ่น / commit | จอ / สเกล | ผลชุดพื้นฐาน ผ่าน / ล้ม / ข้าม | เวลาที่เปลี่ยนและเคสล้มใหม่ | โฟลเดอร์ผลและงานค้าง |
| --- | --- | --- | --- | --- |
| … | … | … | … | … |
