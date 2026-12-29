# หลักฐาน REA สำหรับ Q-Label v0.2065

ใช้ Superpowers สำหรับแยกการทำซ้ำ แก้โค้ด และตรวจผล ใช้ REA จาก checkout `9341b116efddefc2bcdd8208d27d6e4ea78cc507` ของ `morluto/rea` กับ CLI `6.7.0` เนื่องจากเครื่องมือนี้ไม่มีในรายการ MCP ของเซสชัน โฟลเดอร์เครื่องที่พบ BarTender 12.2.2 คือ `D:/Bartender`

| งาน | หลักฐานจากโปรแกรมที่ติดตั้ง | สิ่งที่ใช้แก้ |
| --- | --- | --- |
| การเลือก ล็อก และจัดแนว | `BtEnu.dll` SHA-256 `2c4b872d7ddf863dd09c67cfbc0f25d7b611133187422e1288053c8ca343beac` และ PE resources `ev_628cbdaca152f8c4675f66b8ff02af0ee95ac34c4fb8fa5cd38daf33aa059c81` พบ Lock Objects, Unlock Objects, Select All และ Snap to Grid | ตรวจสถานะปุ่มกับคำสั่งที่กระทบวัตถุจริงใน Electron โดยใช้พฤติกรรม Q-Label ที่ผู้ใช้ระบุ |
| SelectionManager และ ObjectEditorView | `BarTend.exe` SHA-256 `eacd6041eb29c9b19e1a2c33be761e1f8486b9810707d013f57fab2f0f2c9956` การเรียก `inspect-managed-members` พบชื่อ type โดยไม่มี method ที่อ่านได้ `ev_c79bf76878749d97ae52e184245a3b874ace02af08dadffe873d154ce220c4b8` | ใช้ผลทดสอบ Q-Label สำหรับคีย์ลัดและการแก้ข้อความ ลำดับคำสั่งภายใน BarTender ยังไม่ยืนยัน |
| การบันทึกและเปิดใหม่ | `Seagull.BarTender.Print.dll` SHA-256 `e0dc629f8b545fe8e3232314cf6cf945a51644b597298e9d618ce9497b951c4a` `inspect-managed-members` พบ Save, SaveAs และ FileName `ev_8e620ac1b9d2feebc40ddfc75e774465309432fd3fc039c99764adb5b45f08be` | ตรวจชื่อ Unicode และการบันทึกกลับตามชื่อไฟล์จริงของ Q-Label |
| การนำเข้า BTW | `Interop.BarTender.dll` SHA-256 `5e18535bb717c652153a50acb746157e06d75a6d05229474eef9166b8d369269` `inspect-managed-members` พบ IBtFormat.GetPrompt, SetPrompt, ExportPromptToXML และ IBtDesignObject.GetXML `ev_7c90883622f72027d04ee0a7ac54144512d13499c9a49ff9d9a0880ca2c1ec1b` | เปิดเอกสารที่มีแพ็กเกจ Q-Label ที่ตรวจแล้ว แจ้งขอบเขตฟอร์มก่อนสร้างไฟล์ การผูก Prompt แบบ BarTender ทั่วไปยังไม่ยืนยัน |

รายงานดิบอยู่ใต้ `test-results/release-2065`, `test-results/gestures2065` และ `test-results/btw-audit` ตามรายการในตาราง
