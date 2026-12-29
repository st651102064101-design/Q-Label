# Q-Label v0.2054 · รายการทดสอบที่ต้องยืนยันเพิ่ม

ตรวจเอกสาร Markdown 284 ไฟล์ที่ Git ติดตามหรือมองเห็นในโครงการ ณ 31f7b884 รวม BUG_REPORT.md ในเครื่อง ไม่รวมไฟล์ที่ถูกละเว้นโดย Git เช่นผลทดสอบที่สร้างอัตโนมัติ ซึ่งเปิดตรวจแยกตามรายงานรุ่นนี้ รอบนี้ตรวจเอกสารและผลที่มีอยู่ ไม่ได้รันชุดทดสอบใหม่

## งานที่ควรตรวจต่อ

1. **เวลาตอบสนองบนจอจริง** ทดสอบกดค้างและปล่อยลูกศรขณะ CPU และดิสก์ทำงานพร้อมกันบนจอ 60 Hz และจอรีเฟรชสูง วัดตั้งแต่ป้อนปุ่มถึงภาพปรากฏจริง แยกภาพคงที่ออกจากภาพหมุน ข้อความ ตาราง บาร์โค้ด และฉลากที่ผูกฐานข้อมูล รุ่นติดตั้งอัปเดตพิกัดครบ 30/30 ครั้ง แต่เวลาถึงรอบวาดสูงสุด 19.93 ms เกิน 16.67 ms
2. **ทำซ้ำสองเหตุการณ์ที่เกิดเป็นบางครั้ง** ลากข้อความแล้วสร้างฉากใหม่ 1 ครั้ง และลากตารางระหว่างตรวจไฟล์ที่ P95 33.3 ms เก็บสาเหตุและผลหลายรอบภายใต้ภาระเดิม รอบที่แยกงานตรวจไฟล์ผ่าน 7/7 จึงยังสรุปไม่ได้ว่าหายแล้ว
3. **ทดสอบด้วยมือ** หน้าแรก ภาพย่อ การลากแล้วปล่อยนอกหน้าต่าง ซูมและเลื่อน เมาส์จริงและรีโมต Undo/Redo รูปหลายหน้าแล้วบันทึกเปิดใหม่ รวมงานข้ามหน้าต่าง การคัดลอก ธีมมืด สัญลักษณ์ การแสดงหน่วย และหน้าพิมพ์ ดูรายการด้านล่าง
4. **ฐานข้อมูล** ทวนสภาพเครื่อง Windows ที่ไม่เคยติดตั้ง ACE การยกเลิกและเลือกไฟล์ใหม่ ความถูกต้องของสูตรและช่วง Excel ที่ไม่ได้อยู่ในชุดทดสอบ ฟังก์ชันที่อ่านผลสูตรที่บันทึกไว้ไม่ยืนยันการคำนวณสูตรทั่วไปหรือลิงก์ภายนอก
5. **เงื่อนไขที่แยกออกตามผู้ใช้** ใช้ SQL Server และ Azure SQL จำลองในเครื่องเท่านั้น จึงไม่ยืนยันการเชื่อมต่อภายนอกด้วย ODBC Driver 17/18, User/System DSN และ geometry/geography จริง ใช้ภาพและงานพิมพ์จำลองเท่านั้น จึงไม่ยืนยันคิวเครื่องจริง USB, ZT411, HP, การปรับเทียบ ระยะขอบ ภาษาไทยบนกระดาษ หรือการสแกนจริง ไม่ต้องส่งงานเข้าอุปกรณ์เพื่อปิดรายการนี้
6. **การเทียบผลิตภัณฑ์อื่น** ยังไม่ยืนยันพฤติกรรมเทียบ BarTender จริง งานนี้ตรวจเอกสารเท่านั้น ไม่มีการสร้างพฤติกรรมโปรแกรมต้นแบบซ้ำ ไม่มี REA MCP ในเซสชันและไม่ได้ใช้ CLI วิเคราะห์ใหม่ อ้างอิง [บันทึกการตรวจรุ่นเดิม](../test-results/full-2054/resume/verification.md) และ [REA](https://github.com/morluto/rea.git) 9341b116efddefc2bcdd8208d27d6e4ea78cc507

## วิธีอ่านผล

- [สรุปรุ่น](../test-results/full-2054/resume/checks.json) ผ่าน 2,777/2,777 จาก 385 ไฟล์ ชุดเดิมอีก 3 ไฟล์ ผ่าน 62 เคสเดิมและ Electron 6/6 สองรอบ ฐานข้อมูล 122/122 จาก 10 แหล่ง ตรวจไฟล์ 100,003 แถวและพิมพ์จำลอง 10,003 หน้าแล้ว เพดานเก่าและยอดล้มในบันทึกเก่าไม่ใช่ยอดค้างปัจจุบัน
- ตัวเลขรายการเอกสารซ้ำกันได้ ชุดทดสอบหนึ่งไฟล์มีหลายเคส และชุดอื่นอาจตรวจฟังก์ชันเดียวกันอยู่แล้ว จึงห้ามนำยอดมาบวกเป็นจำนวนบั๊ก
- [บันทึก UI](UI_AUDIT_2026-11-16.md) มี 309 ช่องเปิด รวมทั้งงานสำรวจ ไม่ได้ยืนยันว่าทุกปุ่มเสีย [แผนเดิม](superpowers/plans/) 12 ไฟล์มี 242 ช่อง รวมขั้นพัฒนาด้วย แม่แบบ PR มี 7 ช่องสำหรับผู้ส่ง PR ในเครื่องยังมี BUG_REPORT.md เก่า 21 หัวข้อที่ควรจับคู่กับผลปัจจุบันก่อนเปิดปัญหาใหม่
- [ตารางผู้ให้บริการเดิม](database-provider-coverage.md) ระบุ Google Sheets, QuickBooks Online และ SAP IDoc File ยังไม่รองรับในเอกสารนั้น แยกจาก 10 แหล่งที่ตรวจในรุ่นนี้
- ผลใน test-results เป็นหลักฐานในเครื่อง ดู [test.md](../test.md) สำหรับคำสั่งและผลโดยละเอียด

## test.md · ช่องเปิด 19 รายการ

เลขบรรทัดอ้างอิงตอนตรวจ ช่องที่มีผลแล้วคงไว้ตามต้นฉบับ

- [470](../test.md#L470) **นอกขอบเขตตามผู้ใช้** ทดสอบกับ SQL Server และ Azure SQL จริง แล้วพิมพ์และสแกนจากกระดาษจริงอย่างน้อยหนึ่งดวงต่อเครื่องพิมพ์ (อยู่นอกขอบเขต v0.2050 ตามที่เลือกใช้ชุดจำลองและภาพส่งออก)
- [571](../test.md#L571) **มีผลบางส่วน ทวนรายละเอียด** ในหน้าฐานข้อมูล การกด Next เปิดตัวเลือกไฟล์ครั้งเดียว ระหว่างรอผลต้องกดซ้ำไม่ได้ ลองไฟล์ Windows-874, UTF-16, BOM, ความกว้างคอลัมน์ผิด, Back, Cancel, เปลี่ยนไฟล์ และบันทึกแล้วเปิดใหม่ ตรวจ Data Builder เดิมด้วย
- [572](../test.md#L572) **มีผลอัตโนมัติแล้ว ดูข้อจำกัดข้างต้น** ใช้ Windows ที่มี ACE สำหรับชุด Access และใช้ฐานชั่วคราวเท่านั้น ชุด SQL ตรวจค่าการเชื่อมต่อในเครื่องโดยไม่ต่อเซิร์ฟเวอร์จริง การตั้ง RemoteSigned มีผลแค่โปรเซสทดสอบ
- [573](../test.md#L573) **มีผลบางส่วน ทวนรายละเอียด** ตรวจปุ่มกริดและไม้บรรทัดทั้งภาพและชื่อสำหรับโปรแกรมอ่านหน้าจอ เปิดตัวเลขเมื่อซ่อนไม้บรรทัด กด Escape ขณะแก้ข้อความ และลองเปิดฉลากเดิมที่มี Data Matrix ผูกกับแหล่งข้อมูล
- [574](../test.md#L574) **มีผลบางส่วน ทวนรายละเอียด** ทดสอบเครื่องมือเส้นที่หลายระดับซูม ทั้งเส้นล็อกและปลดล็อก วัดขนาดปุ่มหมุนและย้าย ตรวจ Reset และการจัดการคำสั่งจาก SVG รุ่นเก่า แถบลอย Lock/Duplicate/Delete ถูกถอดออกใน Git `d81022c0`
- [575](../test.md#L575) **มีผลบางส่วน ทวนรายละเอียด** คลังรุ่นปัจจุบันใช้รายการของ Q Label ตามข้อกำหนด v0.1803 ตรวจการค้นหา การแบ่งหน้า รูปย่อ สิทธิ์แก้ไข และการไม่แสดงข้อมูลคลาวด์ซ้ำ ตรวจตัวแปลง URL และข้อมูลหมวดหมู่รุ่นเดิมแยกกัน ไม่เปิดคลังออนไลน์กลับมา
- [576](../test.md#L576) **มีผลบางส่วน ทวนรายละเอียด** ตรวจฟอนต์ สัญลักษณ์กำหนดเอง และ RFID ต้องไม่มีไฟล์ฟอนต์ Windows เส้นรูปอักษรที่เลิกใช้ หรือ PNG เสาอากาศเดิมในไดเรกทอรีแอป
- [577](../test.md#L577) **มีผลบางส่วน ทวนรายละเอียด** ตรวจตัวช่วยสร้าง 8 ขั้น ไปจาก Template Size ถึง Finished โดยตรง ใช้ค่าเริ่มต้นขอบข้าง 2 มม. ตาม Git `90ef52ba` ตรวจการสลับนิ้วกับมิลลิเมตร การปิดขอบ ขอบเกินกระดาษ ช่องว่างหลายแถวและคอลัมน์ และการคงค่าที่พิมพ์ผิดไว้ให้แก้
- [578](../test.md#L578) **มีผลบางส่วน ทวนรายละเอียด** การพิมพ์ต้องเริ่มที่ค่าเลื่อนแนวตั้ง 0 มม. เมื่อไม่ได้กำหนด ตรวจภาพสี่มุมที่ 600 dpi ด้วย 600 ÷ 25.4 จุดต่อมิลลิเมตร ตรวจพิกเซลสุดท้ายและปฏิเสธการเลื่อนที่ทำให้หมึกหลุดขอบก่อนตัดภาพ
- [579](../test.md#L579) **มีผลอัตโนมัติแล้ว ดูข้อจำกัดข้างต้น** ใช้เครื่องพิมพ์จำลองใน `zpl-print-modes-runtime.js` ที่ 127.0.0.1 พอร์ต 9100 ตรวจทั้ง Finish ทันทีและไปจนถึงหน้าสุดท้าย ความกว้าง 75.99 มม. ความสูงจากเครื่อง 2,968 จุด ขอบข้าง 2 มม. บนและล่าง 1 มม. ต้องได้ฉลาก 71.99 × 123.645 มม. การยกเลิกไม่ส่งงานเพิ่ม
- [580](../test.md#L580) **มีผลบางส่วน ทวนรายละเอียด** เมื่อแก้ตัวอ่านฐานข้อมูล ให้รัน `npm run build:database` ก่อนทดสอบ Electron และบิลด์ ทดสอบเปิดโปรแกรมที่ส่งมอบ ดูเลขรุ่นบนแถบเครื่องมือและแถบด้านข้าง งานพิมพ์จริงและจออัตรารีเฟรชสูงต้องทดสอบแยก
- [693](../test.md#L693) **มีผลอัตโนมัติแล้ว ดูข้อจำกัดข้างต้น** รหัสออกเป็น 0 ทั้งสี่รายการ ตรวจ `home.log`, `small.json`, `heavy.json` และ `gestures.json` ในโฟลเดอร์รอบนี้ หากมีข้อผิดพลาดให้อ่านไฟล์ .log ของกรณีนั้น
- [694](../test.md#L694) **มีผลอัตโนมัติแล้ว ดูข้อจำกัดข้างต้น** ลากกรอบ ข้อความ ตาราง และย่อขยายกรอบ ข้อความ ตาราง รูปภาพ รวม 7 กรณี ระหว่างลากต้องมี `rebuilds = 0` และ `bakes = 0` เมื่อปล่อยเมาส์ตำแหน่งสุดท้ายและ Snap ต้องถูกต้อง
- [695](../test.md#L695) **มีผลอัตโนมัติแล้ว ดูข้อจำกัดข้างต้น** เทียบตามเกณฑ์ของ [สคริปต์ลาก](../test/object-gesture-runtime.js) เมื่อจอรายงาน Hz เป็นบวก ให้คำนวณงบต่อเฟรมเป็น 1,000 ÷ Hz ค่า `medianMs` ต้องไม่เกิน 1.15 เท่าของงบ `averageHz` ต้องอย่างน้อย 95% ของ Hz และ `frameWorkP95Ms` ต้องไม่เกินงบ
- [696](../test.md#L696) **มีผลอัตโนมัติแล้ว ดูข้อจำกัดข้างต้น** หน้าแรกไม่มีฉากโหลดค้าง เปิดฉลาก 1 และ 150 วัตถุ ใช้ `ms` ของ `document-painted` ใน `events` เพื่อวัดตั้งแต่เริ่มโปรแกรม และ `warmMs` สำหรับไฟล์ถัดไป ไฟล์หายหรือเสียต้องไม่ทำให้งานเดิมหาย
- [762](../test.md#L762) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ใช้สำเนาไฟล์ทดสอบ ลองเปิดหน้าแรก เลื่อนรายการ เปลี่ยนหน้า แก้รูปแล้วกลับมาดูภาพย่อ ตรวจว่าไม่มีภาพเก่าหรือหน้าขาวค้าง
- [763](../test.md#L763) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ลากเร็ว ปล่อยเมาส์ ซูมด้วย Ctrl + ล้อเมาส์ และเลื่อนด้วยปุ่มกลาง ตรวจตำแหน่งกรอบเลือก ไม้บรรทัด และภาพบนกระดาษ
- [764](../test.md#L764) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ลอง Undo/Redo กับรูปหลายหน้า บันทึก ปิด แล้วเปิดสำเนาอีกครั้ง ตรวจว่ารูปและตำแหน่งตรงเดิม
- [765](../test.md#L765) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** บันทึกอาการสะดุดบนจอจริงแยกจากผลจำลอง เวลาวาดเต็มหน้าอาจเกินงบ 16.7 ms ที่ 60 Hz ชุดอัตโนมัติไม่ได้ยืนยันผลพิมพ์จริงหรือความลื่นทุกเครื่อง

## UNIT_TEST_BASIC.md · ช่องเปิด 50 รายการ

เลขบรรทัดอ้างอิงตอนตรวจ ช่องที่มีผลแล้วคงไว้ตามต้นฉบับ

- [143](../UNIT_TEST_BASIC.md#L143) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจผลพิมพ์จากเครื่องจริงและการลากบนจออัตรารีเฟรชสูงแยกจากชุดพื้นฐาน รายละเอียดใน test.md
- [154](../UNIT_TEST_BASIC.md#L154) **ส่วนเครื่องจริงนอกขอบเขต** วัดเวลาบนชุดงานจริงและตรวจผลพิมพ์จริง การวัด Electron ด้วยไฟล์จำลองแยกบันทึกในรายงานประสิทธิภาพ
- [166](../UNIT_TEST_BASIC.md#L166) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ใช้ CLI serve กับโปรแกรมภายนอกและเครื่องพิมพ์ USB จริง
- [172](../UNIT_TEST_BASIC.md#L172) **ส่วนเครื่องจริงนอกขอบเขต** พิมพ์จริงและวัดตำแหน่งกรอบบนกระดาษ 8 × 12.9 cm
- [177](../UNIT_TEST_BASIC.md#L177) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ดูปุ่มพิมพ์บนจอจริง
- [182](../UNIT_TEST_BASIC.md#L182) **ส่วนเครื่องจริงนอกขอบเขต** ดูหน้าต่างพิมพ์จริงและกด Enter ด้วยมือ
- [188](../UNIT_TEST_BASIC.md#L188) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ลากค้างยังไม่ได้ทดสอบด้วยเมาส์จริง; ลองรีโมตหน้าจอแล้วลากวัตถุ
- [195](../UNIT_TEST_BASIC.md#L195) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** วัดบนเครื่องผู้ใช้จริงหลังเปิดโปรแกรมมากกว่า 4 วินาที
- [200](../UNIT_TEST_BASIC.md#L200) **ผลชุดรวมเก่า ล่าสุดผ่านแล้ว** `npm run test:basic` ผ่าน 2072/2098; ชื่อรายการที่ไม่ผ่าน 26 รายการไม่มีรายการใหม่เทียบกับโค้ดก่อน v0.2017 ในชุดไฟล์ที่เทียบ
- [201](../UNIT_TEST_BASIC.md#L201) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** เปิดหน้าเลือก Shapes ด้วยมือ
- [207](../UNIT_TEST_BASIC.md#L207) **ผลชุดรวมเก่า ล่าสุดผ่านแล้ว** `npm run test:basic` ยังมีรายการไม่ผ่านจากเดิม
- [208](../UNIT_TEST_BASIC.md#L208) **ส่วนเครื่องจริงนอกขอบเขต** ดูตัวอย่างและพิมพ์จริง
- [214](../UNIT_TEST_BASIC.md#L214) **ผลชุดรวมเก่า ล่าสุดผ่านแล้ว** `npm run test:basic` ยัง FAIL: รอบก่อนปรับเทสต์ได้ 2071/2098 ผ่าน, หนึ่งรายการมาจากการแก้นี้ (แก้แล้ว รันเฉพาะไฟล์ซ้ำ)
- [215](../UNIT_TEST_BASIC.md#L215) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ลองพิมพ์และคลิกด้วยมือในแอปที่ใช้งานจริง
- [222](../UNIT_TEST_BASIC.md#L222) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** คัดลอกวัตถุจากโปรเจกต์หนึ่งแล้ววางอีกโปรเจกต์ด้วยมือ
- [228](../UNIT_TEST_BASIC.md#L228) **ส่วนเครื่องจริงนอกขอบเขต** พิมพ์จริงและวัดตำแหน่งบนกระดาษ
- [233](../UNIT_TEST_BASIC.md#L233) **ส่วนเครื่องจริงนอกขอบเขต** พิมพ์จริงบนเครื่อง ZT411 แล้ววัดตำแหน่งขอบ
- [239](../UNIT_TEST_BASIC.md#L239) **ส่วนเครื่องจริงนอกขอบเขต** พิมพ์บนเครื่อง ZT411 จริงแล้ววัดว่าเส้นซ้ายและขวาตรงกับขอบกระดาษ
- [245](../UNIT_TEST_BASIC.md#L245) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยคีย์บอร์ดจริงและสองหน้าต่างที่แก้ไฟล์เดียวกัน
- [252](../UNIT_TEST_BASIC.md#L252) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในธีม Dark หน้า Settings, Connect database และ Print History ด้วยสายตา
- [259](../UNIT_TEST_BASIC.md#L259) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยเมาส์จริง
- [266](../UNIT_TEST_BASIC.md#L266) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยคีย์บอร์ดและเมาส์จริง
- [272](../UNIT_TEST_BASIC.md#L272) **ส่วนเครื่องจริงนอกขอบเขต** ตรวจกับเครื่องพิมพ์จริงและเมาส์จริง
- [277](../UNIT_TEST_BASIC.md#L277) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยเมาส์จริงในแอป
- [282](../UNIT_TEST_BASIC.md#L282) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยเมาส์จริงในแอป รวมถึงเส้นและบาร์โค้ด
- [287](../UNIT_TEST_BASIC.md#L287) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยเมาส์จริงในแอป
- [298](../UNIT_TEST_BASIC.md#L298) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอปกับเครื่องจริง
- [303](../UNIT_TEST_BASIC.md#L303) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอป: หลังอ่านค่า ข้อความบอกให้กรอกขนาดใหม่เมื่อเปลี่ยนกระดาษ
- [314](../UNIT_TEST_BASIC.md#L314) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจกับเครื่องจริง: เลข 0 ชิดขอบกระดาษ ค่าที่อ่านตรงกับไม้บรรทัดจริง และหลัง Finish อ่านค่าได้ความกว้างใหม่
- [319](../UNIT_TEST_BASIC.md#L319) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอปกับเครื่องจริง: dpi ขึ้นหลังอ่านค่า และเลือกหน่วยครบ 6 แบบ
- [324](../UNIT_TEST_BASIC.md#L324) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอป: หน้า ZPL ของ wizard และ Print dialog ไม่มีข้อความภาษาไทย (`test/zpl-print-modes-runtime.js` ยังไม่ได้รัน)
- [329](../UNIT_TEST_BASIC.md#L329) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอปกับเครื่องจริง: กด Calibrate แล้วช่องกว้างว่าง กด Finish โดยไม่ใส่ไม่ได้
- [334](../UNIT_TEST_BASIC.md#L334) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจกับเครื่องจริง: บันทึกความกว้าง ปิดเปิดเครื่อง แล้ว "อ่านค่าจากเครื่อง" ได้ค่าใหม่
- [339](../UNIT_TEST_BASIC.md#L339) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอป: เปลี่ยนหน่วยในหน้า ZPL แล้วตัวเลขกว้าง/สูงและข้อความสถานะเปลี่ยนตาม กด Finish ได้ขนาดกระดาษเท่าเดิม
- [343](../UNIT_TEST_BASIC.md#L343) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอป: ระหว่างพิมพ์ข้อความ ใส่ 24 ในช่อง pt ได้ครบสองหลัก กด Enter แล้วพิมพ์ต่อได้
- [349](../UNIT_TEST_BASIC.md#L349) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอปจริง: เปิดไฟล์เดิม > New > Finish แล้วกระดาษว่างตามขนาดใหม่
- [354](../UNIT_TEST_BASIC.md#L354) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยเมาส์จริงในแอป: กดแก้ข้อมูลบาร์โค้ดแล้วบาร์โค้ดยังอยู่บนกระดาษ
- [359](../UNIT_TEST_BASIC.md#L359) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจด้วยเมาส์จริงในแอป: ลาก/ปรับขนาด Inverse ทับข้อความ แล้วข้อความยังเห็นเป็นตัวขาวบนพื้นดำ
- [364](../UNIT_TEST_BASIC.md#L364) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอป: เปิด Symbol, เลือกชุด Segoe Fluent Icons หรือ s_haz แล้วแทรกสัญลักษณ์ลงป้าย
- [369](../UNIT_TEST_BASIC.md#L369) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** ตรวจในแอป: เปิด Symbol, เลือกชุด Wingdings แล้วแทรกสัญลักษณ์ลงป้าย
- [374](../UNIT_TEST_BASIC.md#L374) **ส่วนเครื่องจริงนอกขอบเขต** พิมพ์จริงบน ZT411 พร้อมไม้บรรทัด เพื่อยืนยันว่าป้ายเลื่อนขวาเมื่อ Offset X เป็นบวก
- [380](../UNIT_TEST_BASIC.md#L380) **ส่วนเครื่องจริงนอกขอบเขต** พิมพ์จริงบน ZT411 ผ่านปุ่มใหม่ และพิมพ์จริงผ่าน Driver ของ Windows
- [1873](../UNIT_TEST_BASIC.md#L1873) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** Manual: Explorer icon refresh after opening Q LABEL (association registers v1490).
- [1884](../UNIT_TEST_BASIC.md#L1884) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** Manual: New Document → Select template from library → header says Label templates.
- [1890](../UNIT_TEST_BASIC.md#L1890) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** Manual: Template Manager + ribbon + Page Setup — no green chrome; indigo selection on canvas.
- [1895](../UNIT_TEST_BASIC.md#L1895) **ตรวจด้วยมือหรือเทียบหลักฐานเพิ่ม** Manual: open shelf-tag style label — no green badges on ProductName/Price/barcode fields.
- [6727](../UNIT_TEST_BASIC.md#L6727) **ซ้ำกับรายการก่อนหน้า** Manual: Explorer icon refresh after opening Q LABEL (association registers v1490).
- [6738](../UNIT_TEST_BASIC.md#L6738) **ซ้ำกับรายการก่อนหน้า** Manual: New Document → Select template from library → header says Label templates.
- [6744](../UNIT_TEST_BASIC.md#L6744) **ซ้ำกับรายการก่อนหน้า** Manual: Template Manager + ribbon + Page Setup — no green chrome; indigo selection on canvas.
- [6749](../UNIT_TEST_BASIC.md#L6749) **ซ้ำกับรายการก่อนหน้า** Manual: open shelf-tag style label — no green badges on ProductName/Price/barcode fields.

## สคริปต์ทดสอบใน test/

ตรวจชื่อไฟล์ระดับบนสุดที่ลงท้ายด้วย -runtime.js ทั้ง 211 ไฟล์ เทียบ [ผลหน้าต่าง](../test-results/full-2054/resume/runtime-complete/results.log) ชุด Excel และการวัดประสิทธิภาพ รายการไม่พบผลหมายถึงยังยืนยันการรันไฟล์นั้นโดยตรงไม่ได้ ควรตรวจเงื่อนไขแต่ละสคริปต์และแยกโปรไฟล์ก่อนรัน โดยเฉพาะสคริปต์ที่ใช้เครื่องพิมพ์หรือฐานข้อมูล

### มีผลรายชื่อ 15 ไฟล์

- [database-text-retry-runtime.js](../test/database-text-retry-runtime.js)
- [database-windows-excel-runtime.js](../test/database-windows-excel-runtime.js)
- [document-startup-runtime.js](../test/document-startup-runtime.js)
- [image-export-runtime.js](../test/image-export-runtime.js)
- [object-gesture-runtime.js](../test/object-gesture-runtime.js)
- [page-setup-unit-switch-runtime.js](../test/page-setup-unit-switch-runtime.js)
- [print-dialog-enter-runtime.js](../test/print-dialog-enter-runtime.js)
- [ruler-appearance-runtime.js](../test/ruler-appearance-runtime.js)
- [startup-bitmap-runtime.js](../test/startup-bitmap-runtime.js)
- [startup-home-performance-runtime.js](../test/startup-home-performance-runtime.js)
- [svg-selection-bounds-runtime.js](../test/svg-selection-bounds-runtime.js)
- [template-navbar-size-runtime.js](../test/template-navbar-size-runtime.js)
- [wizard-background-pages-runtime.js](../test/wizard-background-pages-runtime.js)
- [workspace-performance-runtime.js](../test/workspace-performance-runtime.js)
- [zpl-print-modes-runtime.js](../test/zpl-print-modes-runtime.js)

อีกไฟล์ใน Electron 6 เคสที่ใช้ชื่อรูปแบบอื่นคือ [runtime-ui.js](../test/runtime-ui.js)

### สคริปต์เสริมอีก 3 ไฟล์ที่ยังไม่พบผลตรงชื่อ

- [drag-performance.js](../test/drag-performance.js)
- [measurement-units-app-chrome.js](../test/measurement-units-app-chrome.js)
- [measurement-units-chrome.js](../test/measurement-units-chrome.js)

### ยังไม่พบผลตรงชื่อ 196 ไฟล์

1. [a4a-native-import-runtime.js](../test/a4a-native-import-runtime.js)
2. [action-button-ui-runtime.js](../test/action-button-ui-runtime.js)
3. [anchor-dropdown-runtime.js](../test/anchor-dropdown-runtime.js)
4. [anchor-moves-barcode-runtime.js](../test/anchor-moves-barcode-runtime.js)
5. [auto-save-policy-runtime.js](../test/auto-save-policy-runtime.js)
6. [auto-source-name-runtime.js](../test/auto-source-name-runtime.js)
7. [barcode-catalog-drop-chrome-runtime.js](../test/barcode-catalog-drop-chrome-runtime.js)
8. [barcode-catalog-responsive-chrome-runtime.js](../test/barcode-catalog-responsive-chrome-runtime.js)
9. [barcode-corner-radius-runtime.js](../test/barcode-corner-radius-runtime.js)
10. [barcode-font-runtime.js](../test/barcode-font-runtime.js)
11. [barcode-hover-bounds-runtime.js](../test/barcode-hover-bounds-runtime.js)
12. [barcode-hri-drag-runtime.js](../test/barcode-hri-drag-runtime.js)
13. [barcode-inline-async-runtime.js](../test/barcode-inline-async-runtime.js)
14. [barcode-inline-runtime.js](../test/barcode-inline-runtime.js)
15. [barcode-live-resize-runtime.js](../test/barcode-live-resize-runtime.js)
16. [barcode-properties-open-runtime.js](../test/barcode-properties-open-runtime.js)
17. [barcode-tools-runtime.js](../test/barcode-tools-runtime.js)
18. [canvas-click-type-runtime.js](../test/canvas-click-type-runtime.js)
19. [canvas-group-copy-runtime.js](../test/canvas-group-copy-runtime.js)
20. [canvas-highlight-format-runtime.js](../test/canvas-highlight-format-runtime.js)
21. [canvas-text-caret-runtime.js](../test/canvas-text-caret-runtime.js)
22. [canvas-text-commit-runtime.js](../test/canvas-text-commit-runtime.js)
23. [canvas-text-doubleclick-runtime.js](../test/canvas-text-doubleclick-runtime.js)
24. [caret-blink-runtime.js](../test/caret-blink-runtime.js)
25. [caret-red-overflow-runtime.js](../test/caret-red-overflow-runtime.js)
26. [catalog-barcode-drag-size-chrome-runtime.js](../test/catalog-barcode-drag-size-chrome-runtime.js)
27. [category-scrollbar-runtime.js](../test/category-scrollbar-runtime.js)
28. [color-picker-runtime.js](../test/color-picker-runtime.js)
29. [context-format-rows-runtime.js](../test/context-format-rows-runtime.js)
30. [context-icons-runtime.js](../test/context-icons-runtime.js)
31. [dark-theme-chrome-runtime.js](../test/dark-theme-chrome-runtime.js)
32. [data-edit-click-existing-runtime.js](../test/data-edit-click-existing-runtime.js)
33. [data-edit-ink-origin-runtime.js](../test/data-edit-ink-origin-runtime.js)
34. [data-edit-workspace-cursor-runtime.js](../test/data-edit-workspace-cursor-runtime.js)
35. [data-type-picker-runtime.js](../test/data-type-picker-runtime.js)
36. [database-connections-runtime.js](../test/database-connections-runtime.js)
37. [database-manager-layout-runtime.js](../test/database-manager-layout-runtime.js)
38. [database-navigation-runtime.js](../test/database-navigation-runtime.js)
39. [database-provider-runtime.js](../test/database-provider-runtime.js)
40. [database-server-dsn-runtime.js](../test/database-server-dsn-runtime.js)
41. [database-sqlserver-provider-runtime.js](../test/database-sqlserver-provider-runtime.js)
42. [database-sqlserver-runtime.js](../test/database-sqlserver-runtime.js)
43. [database-windows-runtime.js](../test/database-windows-runtime.js)
44. [design-grid-rounded-runtime.js](../test/design-grid-rounded-runtime.js)
45. [documents-first-save-runtime.js](../test/documents-first-save-runtime.js)
46. [file-menu-export-group-runtime.js](../test/file-menu-export-group-runtime.js)
47. [fit-barcode-width-runtime.js](../test/fit-barcode-width-runtime.js)
48. [fit-page-centered-runtime.js](../test/fit-page-centered-runtime.js)
49. [font-family-catalog-runtime.js](../test/font-family-catalog-runtime.js)
50. [formatting-line-spacing-runtime.js](../test/formatting-line-spacing-runtime.js)
51. [home-action-icons-runtime.js](../test/home-action-icons-runtime.js)
52. [home-save-prompt-runtime.js](../test/home-save-prompt-runtime.js)
53. [home-skeleton-layout-runtime.js](../test/home-skeleton-layout-runtime.js)
54. [hot-reload-runtime.js](../test/hot-reload-runtime.js)
55. [hri-object-values-runtime.js](../test/hri-object-values-runtime.js)
56. [insert-drag-text-editor-runtime.js](../test/insert-drag-text-editor-runtime.js)
57. [insert-sidebar-hover-runtime.js](../test/insert-sidebar-hover-runtime.js)
58. [inverse-rendering-runtime.js](../test/inverse-rendering-runtime.js)
59. [label-actions-menu-fit-runtime.js](../test/label-actions-menu-fit-runtime.js)
60. [layer-hide-runtime.js](../test/layer-hide-runtime.js)
61. [layer-hover-preview-runtime.js](../test/layer-hover-preview-runtime.js)
62. [layer-panel-runtime.js](../test/layer-panel-runtime.js)
63. [layout-focus-runtime.js](../test/layout-focus-runtime.js)
64. [library-import-app-runtime.js](../test/library-import-app-runtime.js)
65. [line-menus-runtime.js](../test/line-menus-runtime.js)
66. [line-properties-runtime.js](../test/line-properties-runtime.js)
67. [manual-source-name-runtime.js](../test/manual-source-name-runtime.js)
68. [minimized-close-runtime.js](../test/minimized-close-runtime.js)
69. [modal-closed-visibility-runtime.js](../test/modal-closed-visibility-runtime.js)
70. [modal-controls-spacing-runtime.js](../test/modal-controls-spacing-runtime.js)
71. [modal-free-resize-runtime.js](../test/modal-free-resize-runtime.js)
72. [modal-stack-runtime.js](../test/modal-stack-runtime.js)
73. [modern-dialogs-runtime.js](../test/modern-dialogs-runtime.js)
74. [multiline-text-editor-position-runtime.js](../test/multiline-text-editor-position-runtime.js)
75. [named-source-delete-runtime.js](../test/named-source-delete-runtime.js)
76. [native-barcode-drag-chrome-runtime.js](../test/native-barcode-drag-chrome-runtime.js)
77. [native-barcode-html5-drag-chrome-runtime.js](../test/native-barcode-html5-drag-chrome-runtime.js)
78. [native-hri-runtime.js](../test/native-hri-runtime.js)
79. [native-package-app-runtime.js](../test/native-package-app-runtime.js)
80. [new-document-shortcut-runtime.js](../test/new-document-shortcut-runtime.js)
81. [new-project-chrome-runtime.js](../test/new-project-chrome-runtime.js)
82. [new-project-runtime.js](../test/new-project-runtime.js)
83. [new-window-shortcut-runtime.js](../test/new-window-shortcut-runtime.js)
84. [no-double-click-properties-runtime.js](../test/no-double-click-properties-runtime.js)
85. [normal-text-drag-runtime.js](../test/normal-text-drag-runtime.js)
86. [normal-text-legacy-runtime.js](../test/normal-text-legacy-runtime.js)
87. [number-type-runtime.js](../test/number-type-runtime.js)
88. [object-data-sources-runtime.js](../test/object-data-sources-runtime.js)
89. [object-properties-border-runtime.js](../test/object-properties-border-runtime.js)
90. [object-properties-document-runtime.js](../test/object-properties-document-runtime.js)
91. [object-properties-object-runtime.js](../test/object-properties-object-runtime.js)
92. [object-properties-position-runtime.js](../test/object-properties-position-runtime.js)
93. [object-properties-tree-runtime.js](../test/object-properties-tree-runtime.js)
94. [object-selection-name-runtime.js](../test/object-selection-name-runtime.js)
95. [object-value-menu-runtime.js](../test/object-value-menu-runtime.js)
96. [object-value-source-name-runtime.js](../test/object-value-source-name-runtime.js)
97. [page-add-hover-runtime.js](../test/page-add-hover-runtime.js)
98. [page-gap-margins-runtime.js](../test/page-gap-margins-runtime.js)
99. [page-gap-runtime.js](../test/page-gap-runtime.js)
100. [page-setup-runtime.js](../test/page-setup-runtime.js)
101. [page-setup-single-preview-runtime.js](../test/page-setup-single-preview-runtime.js)
102. [page-setup-size-runtime.js](../test/page-setup-size-runtime.js)
103. [page-setup-unit-select-runtime.js](../test/page-setup-unit-select-runtime.js)
104. [page-unit-sync-chrome-runtime.js](../test/page-unit-sync-chrome-runtime.js)
105. [pdf-export-dialog-runtime.js](../test/pdf-export-dialog-runtime.js)
106. [pdf-export-runtime.js](../test/pdf-export-runtime.js)
107. [picture-home-runtime.js](../test/picture-home-runtime.js)
108. [picture-placeholder-stroke-runtime.js](../test/picture-placeholder-stroke-runtime.js)
109. [picture-ribbon-icons-runtime.js](../test/picture-ribbon-icons-runtime.js)
110. [preview-settings-scale-runtime.js](../test/preview-settings-scale-runtime.js)
111. [print-footer-runtime.js](../test/print-footer-runtime.js)
112. [print-history-chrome-runtime.js](../test/print-history-chrome-runtime.js)
113. [print-pdf-runtime.js](../test/print-pdf-runtime.js)
114. [printer-resolution-runtime.js](../test/printer-resolution-runtime.js)
115. [printer-selection-runtime.js](../test/printer-selection-runtime.js)
116. [project-home-preview-chromium-runtime.js](../test/project-home-preview-chromium-runtime.js)
117. [project-home-preview-runtime.js](../test/project-home-preview-runtime.js)
118. [properties-icons-runtime.js](../test/properties-icons-runtime.js)
119. [properties-layout-runtime.js](../test/properties-layout-runtime.js)
120. [properties-tree-view-runtime.js](../test/properties-tree-view-runtime.js)
121. [qr-resize-move-runtime.js](../test/qr-resize-move-runtime.js)
122. [recent-alignment-runtime.js](../test/recent-alignment-runtime.js)
123. [recent-clear-runtime.js](../test/recent-clear-runtime.js)
124. [remove-image-background-runtime.js](../test/remove-image-background-runtime.js)
125. [ribbon-availability-runtime.js](../test/ribbon-availability-runtime.js)
126. [ribbon-color-icons-runtime.js](../test/ribbon-color-icons-runtime.js)
127. [ribbon-history-order-runtime.js](../test/ribbon-history-order-runtime.js)
128. [ribbon-hover-menus-runtime.js](../test/ribbon-hover-menus-runtime.js)
129. [ribbon-title-layout-runtime.js](../test/ribbon-title-layout-runtime.js)
130. [roll-clearance-runtime.js](../test/roll-clearance-runtime.js)
131. [rounded-highlight-runtime.js](../test/rounded-highlight-runtime.js)
132. [ruler-stability-runtime.js](../test/ruler-stability-runtime.js)
133. [save-shortcut-toast-runtime.js](../test/save-shortcut-toast-runtime.js)
134. [selection-clear-runtime.js](../test/selection-clear-runtime.js)
135. [serial-sidebar-flow-runtime.js](../test/serial-sidebar-flow-runtime.js)
136. [serial-transform-chrome-runtime.js](../test/serial-transform-chrome-runtime.js)
137. [settings-header-runtime.js](../test/settings-header-runtime.js)
138. [sheet-parity-runtime.js](../test/sheet-parity-runtime.js)
139. [snap-grid-border-runtime.js](../test/snap-grid-border-runtime.js)
140. [source-character-filter-runtime.js](../test/source-character-filter-runtime.js)
141. [source-date-pattern-runtime.js](../test/source-date-pattern-runtime.js)
142. [source-description-runtime.js](../test/source-description-runtime.js)
143. [source-empty-sidebar-runtime.js](../test/source-empty-sidebar-runtime.js)
144. [source-named-list-runtime.js](../test/source-named-list-runtime.js)
145. [source-save-icon-runtime.js](../test/source-save-icon-runtime.js)
146. [source-serial-preview-runtime.js](../test/source-serial-preview-runtime.js)
147. [source-tab-icons-runtime.js](../test/source-tab-icons-runtime.js)
148. [source-text-transform-menu-runtime.js](../test/source-text-transform-menu-runtime.js)
149. [sticker-ruler-runtime.js](../test/sticker-ruler-runtime.js)
150. [stock-geometry-runtime.js](../test/stock-geometry-runtime.js)
151. [stock-guides-runtime.js](../test/stock-guides-runtime.js)
152. [stock-preview-runtime.js](../test/stock-preview-runtime.js)
153. [stuck-input-runtime.js](../test/stuck-input-runtime.js)
154. [svg-import-size-runtime.js](../test/svg-import-size-runtime.js)
155. [svg-select-runtime.js](../test/svg-select-runtime.js)
156. [symbology-page-runtime.js](../test/symbology-page-runtime.js)
157. [symbology-visual-runtime.js](../test/symbology-visual-runtime.js)
158. [table-cell-formatting-runtime.js](../test/table-cell-formatting-runtime.js)
159. [table-cell-selection-runtime.js](../test/table-cell-selection-runtime.js)
160. [table-cell-text-range-runtime.js](../test/table-cell-text-range-runtime.js)
161. [table-cell-zoom-runtime.js](../test/table-cell-zoom-runtime.js)
162. [table-corner-controls-runtime.js](../test/table-corner-controls-runtime.js)
163. [table-image-ribbon-runtime.js](../test/table-image-ribbon-runtime.js)
164. [table-properties-runtime.js](../test/table-properties-runtime.js)
165. [table-ribbon-runtime.js](../test/table-ribbon-runtime.js)
166. [table-ribbon-switch-runtime.js](../test/table-ribbon-switch-runtime.js)
167. [table-row-selection-controls-runtime.js](../test/table-row-selection-controls-runtime.js)
168. [template-browser-runtime.js](../test/template-browser-runtime.js)
169. [template-page-rename-runtime.js](../test/template-page-rename-runtime.js)
170. [text-aligned-frame-runtime.js](../test/text-aligned-frame-runtime.js)
171. [text-aligned-gesture-runtime.js](../test/text-aligned-gesture-runtime.js)
172. [text-edit-chrome-runtime.js](../test/text-edit-chrome-runtime.js)
173. [text-frame-contains-runs-runtime.js](../test/text-frame-contains-runs-runtime.js)
174. [text-frame-horizontal-runtime.js](../test/text-frame-horizontal-runtime.js)
175. [text-script-runtime.js](../test/text-script-runtime.js)
176. [tool-menus-runtime.js](../test/tool-menus-runtime.js)
177. [transform-modal-input-runtime.js](../test/transform-modal-input-runtime.js)
178. [typed-object-names-runtime.js](../test/typed-object-names-runtime.js)
179. [ui-insert-menu-chrome-runtime.js](../test/ui-insert-menu-chrome-runtime.js)
180. [ui-printer-connection-chrome-runtime.js](../test/ui-printer-connection-chrome-runtime.js)
181. [ui-view-toggle-chrome-runtime.js](../test/ui-view-toggle-chrome-runtime.js)
182. [undo-blue-runtime.js](../test/undo-blue-runtime.js)
183. [undo-dropdown-runtime.js](../test/undo-dropdown-runtime.js)
184. [unsaved-document-runtime.js](../test/unsaved-document-runtime.js)
185. [wizard-banner-height-runtime.js](../test/wizard-banner-height-runtime.js)
186. [wizard-branding-runtime.js](../test/wizard-branding-runtime.js)
187. [wizard-label-layout-runtime.js](../test/wizard-label-layout-runtime.js)
188. [wizard-library-artwork-runtime.js](../test/wizard-library-artwork-runtime.js)
189. [wizard-preview-runtime.js](../test/wizard-preview-runtime.js)
190. [wizard-printed-item-shape-runtime.js](../test/wizard-printed-item-shape-runtime.js)
191. [wizard-roll-reference-runtime.js](../test/wizard-roll-reference-runtime.js)
192. [wizard-side-edges-runtime.js](../test/wizard-side-edges-runtime.js)
193. [wizard-unit-chrome-runtime.js](../test/wizard-unit-chrome-runtime.js)
194. [workspace-marquee-runtime.js](../test/workspace-marquee-runtime.js)
195. [zpl-printer-page-runtime.js](../test/zpl-printer-page-runtime.js)
196. [zpl-wizard-flow-runtime.js](../test/zpl-wizard-flow-runtime.js)

## ดัชนีรายการตรวจเก่า

- [.github/pull_request_template.md](../.github/pull_request_template.md) 7 ช่อง
- [docs/UI_AUDIT_2026-11-16.md](../docs/UI_AUDIT_2026-11-16.md) 309 ช่อง
- [docs/superpowers/plans/2026-10-15-page-setup-parity.md](../docs/superpowers/plans/2026-10-15-page-setup-parity.md) 30 ช่อง
- [docs/superpowers/plans/2026-10-16-object-data-sources.md](../docs/superpowers/plans/2026-10-16-object-data-sources.md) 55 ช่อง
- [docs/superpowers/plans/2026-10-18-print-preview-stage-one.md](../docs/superpowers/plans/2026-10-18-print-preview-stage-one.md) 17 ช่อง
- [docs/superpowers/plans/2026-10-19-properties-all-pages.md](../docs/superpowers/plans/2026-10-19-properties-all-pages.md) 53 ช่อง
- [docs/superpowers/plans/2026-10-21-database-wizard.md](../docs/superpowers/plans/2026-10-21-database-wizard.md) 44 ช่อง
- [docs/superpowers/plans/2026-10-21-excel-online.md](../docs/superpowers/plans/2026-10-21-excel-online.md) 4 ช่อง
- [docs/superpowers/plans/2026-10-23-native-library-objects.md](../docs/superpowers/plans/2026-10-23-native-library-objects.md) 4 ช่อง
- [docs/superpowers/plans/2026-10-26-editable-library-finish.md](../docs/superpowers/plans/2026-10-26-editable-library-finish.md) 1 ช่อง
- [docs/superpowers/plans/2026-11-02-sqlserver-real-connections.md](../docs/superpowers/plans/2026-11-02-sqlserver-real-connections.md) 18 ช่อง
- [docs/superpowers/plans/2026-11-03-text-file-format-retry.md](../docs/superpowers/plans/2026-11-03-text-file-format-retry.md) 11 ช่อง
- [docs/superpowers/plans/2026-11-04-text-performance.md](../docs/superpowers/plans/2026-11-04-text-performance.md) 2 ช่อง
- [docs/superpowers/plans/2026-11-06-text-subsuper.md](../docs/superpowers/plans/2026-11-06-text-subsuper.md) 3 ช่อง
