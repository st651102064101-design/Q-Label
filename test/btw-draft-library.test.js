'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {draftFromNativeObjectsXml,loadDraftLibraryPackage,applySavedDraftCover}=require('../lib/btw-draft-library');

const xml=`<NativeObjects Units="mm" Count="3">
<Object Index="0" Name="Line 1" Type="btObjectLine"><Line Name="Line 1" ConditionalPrintType="Always" Position.Y="10.0000 mm" ReferencePoint="Center" StartPoint.X="-20.0000 mm" StartPoint.Y="10.0000 mm" EndPoint.X="20.0000 mm" EndPoint.Y="10.0000 mm" Thickness="0.5000 mm"></Line></Object>
<Object Index="1" Name="Text 1" Type="btObjectText"><Text Name="Text 1" Width="30.0000 mm" ConditionalPrintType="Always" Position.X="2.0000 mm" Position.Y="1.0000 mm"><Font PointSize="8" FontName="Arial" Weight="400"></Font><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>PART</Value></EmbeddedDataSource></DataSources></Text></Object>
<Object Index="2" Name="Barcode 1" Type="btObjectBarcode"><BarCode-Code39-FullAscii Name="Barcode 1" Width="40.0000 mm" Height="10.0000 mm" ConditionalPrintType="Always" Position.X="4.0000 mm" Position.Y="30.0000 mm" ReferencePoint="BottomLeft"><DataSources><EmbeddedDataSource ID="{22222222-2222-2222-2222-222222222222}"><Value>ABC123</Value></EmbeddedDataSource></DataSources></BarCode-Code39-FullAscii></Object>
</NativeObjects>`;

test('draft library objects keep editable text, barcode, and on-label lines without a verified package',()=>{
 const draft=draftFromNativeObjectsXml(xml);
 assert.equal(draft.verification.complete,false);
 assert.equal(draft.elements.length,3);
 const text=draft.elements.find(element=>element.name==='Text 1');
 const barcode=draft.elements.find(element=>element.name==='Barcode 1');
 const line=draft.elements.find(element=>element.name==='Line 1');
 assert.equal(text.text,'PART');
 assert.equal(text.x_mm,2);
 assert.equal(text.text_wrap,true);
 assert.equal(text.text_auto_fit,true);
 assert.equal(text.text_box_width_mm,30);
 assert.equal(barcode.barcode_spec.bcid,'code39ext');
 assert.equal(barcode.barcode_spec.text,'ABC123');
 assert.equal(barcode.barcode_spec.draft_box,true);
 assert.equal(barcode.y_mm,20);
 assert.ok(line.x_mm>=-0.01);
});
test('draft lines that start beyond half the label are moved onto it',()=>{
 const wide=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Line 1" Type="btObjectLine"><Line Name="Line 1" ConditionalPrintType="Always" StartPoint.X="-40.0000 mm" StartPoint.Y="2.0000 mm" EndPoint.X="-10.0000 mm" EndPoint.Y="2.0000 mm" Thickness="0.3000 mm"></Line></Object></NativeObjects>`;
 const line=draftFromNativeObjectsXml(wide,{labelWidthMm:10}).elements[0];
 assert.ok(line.x_mm>=-0.01);
});

test('a text object keeps every embedded data source, including line breaks and separators',()=>{
 const address=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Text 13" Type="btObjectText"><Text Name="Text 13" Width="40.0000 mm" ConditionalPrintType="Always" Position.X="2.0000 mm" Position.Y="2.0000 mm"><Font PointSize="8" FontName="Arial" Weight="400"></Font><DataSources>
<EmbeddedDataSource ID="{AAAAAAAA-0000-0000-0000-000000000001}" ShareName="SendTo_Company" SubStringListDescription="Ship To Company Name"><Value>Company Name</Value></EmbeddedDataSource>
<EmbeddedDataSource ID="{AAAAAAAA-0000-0000-0000-000000000002}"><Value>\n</Value></EmbeddedDataSource>
<EmbeddedDataSource ID="{AAAAAAAA-0000-0000-0000-000000000003}" ShareName="SendTo_Dept" SubStringListDescription="Ship To Department"><Value>Department</Value></EmbeddedDataSource>
<EmbeddedDataSource ID="{AAAAAAAA-0000-0000-0000-000000000004}"><Value>, </Value></EmbeddedDataSource>
</DataSources></Text></Object></NativeObjects>`;
 const draft=draftFromNativeObjectsXml(address);const text=draft.elements[0];
 assert.equal(text.text,'Company Name\nDepartment, ');
 assert.deepEqual(text.dataSourceRefs,['{AAAAAAAA-0000-0000-0000-000000000001}','{AAAAAAAA-0000-0000-0000-000000000002}','{AAAAAAAA-0000-0000-0000-000000000003}','{AAAAAAAA-0000-0000-0000-000000000004}']);
 const sources=text.dataSourceRefs.map(id=>draft.sourceDefinitions[id]);
 assert.deepEqual(sources.map(source=>source.config.value),['Company Name','\n','Department',', ']);
 assert.equal(sources[0].name,'SendTo_Company');
 assert.equal(sources[0].description,'Ship To Company Name');
 assert.equal(sources[1].name,'');
});
test('draft text boxes stop at the label edge',()=>{
 const edge=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Text 1" Type="btObjectText"><Text Name="Text 1" Width="20.0000 mm" ConditionalPrintType="Always" Position.X="18.0000 mm" Position.Y="1.0000 mm"><Font PointSize="8" FontName="Arial" Weight="400"></Font><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>EDGE</Value></EmbeddedDataSource></DataSources></Text></Object></NativeObjects>`;
 const text=draftFromNativeObjectsXml(edge,{labelWidthMm:30,labelHeightMm:20}).elements[0];
 assert.ok(text.x_mm+text.text_box_width_mm<=30.01);
 assert.equal(text.text_wrap,true);
});
test('draft loader reads the measured export for a matching file hash',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-draft-'));
 const bytes=Buffer.from('bmw-bytes');
 const sha=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 fs.mkdirSync(path.join(root,sha));
 fs.writeFileSync(path.join(root,sha,'objects.xml'),xml);
 const draft=loadDraftLibraryPackage(bytes,{exportRoot:root,labelWidthMm:40});
 assert.equal(draft.sha256,sha);
 assert.equal(draft.elements.find(element=>element.name==='Text 1').text,'PART');
 assert.equal(loadDraftLibraryPackage(Buffer.from('other'),{exportRoot:root}),null);
});
test('a bottom reference is measured from the label bottom and human readable text stays above the bars',()=>{
 const placed=`<NativeObjects Units="mm" Count="2">
<Object Index="0" Name="Text 3" Type="btObjectText"><Text Name="Text 3" Width="46.9900 mm" VerticalAlignment="Bottom" ConditionalPrintType="Always" Position.X="100.0000 mm" Position.Y="82.0000 mm" ReferencePoint="BottomRight"><Font PointSize="48" FontName="Arial" Weight="400"></Font><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>14015248</Value></EmbeddedDataSource></DataSources></Text></Object>
<Object Index="1" Name="Barcode 1" Type="btObjectBarcode"><BarCode-Code39-FullAscii Name="Barcode 1" Width="80.0000 mm" Height="12.7000 mm" VerticalAlignment="Bottom" ConditionalPrintType="Always" Position.X="8.0000 mm" Position.Y="72.0000 mm" ReferencePoint="BottomLeft"><HumanReadable Placement="Top" Visibility="Full"><Font PointSize="22" FontName="Arial"></Font></HumanReadable><DataSources><EmbeddedDataSource ID="{22222222-2222-2222-2222-222222222222}"><Value>P14015248</Value></EmbeddedDataSource></DataSources></BarCode-Code39-FullAscii></Object>
</NativeObjects>`;
 const draft=draftFromNativeObjectsXml(placed,{labelWidthMm:177.8,labelHeightMm:101.6});
 const text=draft.elements.find(element=>element.name==='Text 3');
 const barcode=draft.elements.find(element=>element.name==='Barcode 1');
 assert.ok(Math.abs(barcode.y_mm-(101.6-72-12.7))<0.05);
 assert.equal(barcode.hri_placement,'top');
 assert.equal(barcode.font_size_pt,22);
 assert.equal(barcode.barcode_spec.show_text,true);
 assert.equal(text.text_auto_fit,false);
 assert.ok(text.y_mm<barcode.y_mm);
 assert.ok(text.y_mm+text.height_mm<barcode.y_mm+4);
});
test('a bottom reference without vertical alignment stays top-down and above its barcode',()=>{
 const placed=`<NativeObjects Units="mm" Count="2">
<Object Index="0" Name="Text 16" Type="btObjectText"><Text Name="Text 16" Width="46.9900 mm" ConditionalPrintType="Always" Position.X="26.0000 mm" Position.Y="61.0000 mm" ReferencePoint="BottomLeft"><Font PointSize="20" FontName="Arial" Weight="400"></Font><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>987654</Value></EmbeddedDataSource></DataSources></Text></Object>
<Object Index="1" Name="Barcode 1" Type="btObjectBarcode"><BarCode-Code39-Regular Name="Barcode 1" Width="42.0000 mm" Height="12.7000 mm" ConditionalPrintType="Always" Position.X="8.0000 mm" Position.Y="62.0000 mm"><DataSources><EmbeddedDataSource ID="{22222222-2222-2222-2222-222222222222}"><Value>987654</Value></EmbeddedDataSource></DataSources></BarCode-Code39-Regular></Object>
</NativeObjects>`;
 const draft=draftFromNativeObjectsXml(placed,{labelWidthMm:152.4,labelHeightMm:101.6});
 const text=draft.elements.find(element=>element.name==='Text 16');
 const barcode=draft.elements.find(element=>element.name==='Barcode 1');
 assert.ok(text.y_mm+text.height_mm<=barcode.y_mm+0.2);
 assert.ok(text.y_mm>40);
});
test('data-source human readable uses the character template on the visible substrings',()=>{
 const caption=`<NativeObjects Units="mm" Count="1">
<Object Index="0" Name="Barcode 1" Type="btObjectBarcode"><BarCode-Code39-FullAscii Name="Barcode 1" Width="80.0000 mm" Height="12.7000 mm" ConditionalPrintType="Always" Position.X="8.0000 mm" Position.Y="20.0000 mm"><HumanReadable Placement="Top" Visibility="DataSource"><Font PointSize="22" FontName="Arial"></Font><Transforms><EmbeddedDataSource ID="{33333333-3333-3333-3333-333333333333}"><Transforms><CharacterTemplateTransform CharacterTemplate="???????-??"/></Transforms><Value>Sample Text</Value></EmbeddedDataSource></Transforms></HumanReadable><DataSources><EmbeddedDataSource ID="{22222222-2222-2222-2222-222222222222}" HrVisible="false"><Value>P</Value></EmbeddedDataSource><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>123456789</Value></EmbeddedDataSource></DataSources></BarCode-Code39-FullAscii></Object>
</NativeObjects>`;
 const barcode=draftFromNativeObjectsXml(caption).elements[0];
 assert.equal(barcode.barcode_spec.text,'P123456789');
 assert.equal(barcode.barcode_display_text,'1234567-89');
 assert.equal(barcode.hri_placement,'top');
});
test('data-source human readable hides a prefix that is marked invisible',()=>{
 const caption=`<NativeObjects Units="mm" Count="1">
<Object Index="0" Name="Barcode 2" Type="btObjectBarcode"><BarCode-Code39-Regular Name="Barcode 2" Width="40.0000 mm" Height="12.7000 mm" ConditionalPrintType="Always" Position.X="8.0000 mm" Position.Y="20.0000 mm"><HumanReadable Placement="Top" Visibility="DataSource"><Font PointSize="36" FontName="Arial" Weight="700"></Font></HumanReadable><DataSources><EmbeddedDataSource ID="{22222222-2222-2222-2222-222222222222}" HrVisible="false"><Value>Q</Value></EmbeddedDataSource><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>900</Value></EmbeddedDataSource></DataSources></BarCode-Code39-Regular></Object>
</NativeObjects>`;
 const barcode=draftFromNativeObjectsXml(caption).elements[0];
 assert.equal(barcode.barcode_spec.text,'Q900');
 assert.equal(barcode.barcode_display_text,'900');
 assert.equal(barcode.bold,true);
});
test('a draft date source uses its output pattern',()=>{
 const dated=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Text 14" Type="btObjectText"><Text Name="Text 14" Width="20.0000 mm" ConditionalPrintType="Always" Position.X="2.0000 mm" Position.Y="2.0000 mm"><Font PointSize="12" FontName="Arial" Weight="400"></Font><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><DateDataType Pattern="MMyy" InputPattern="M/d/yyyy"/><Value>4/1/2022</Value></EmbeddedDataSource></DataSources></Text></Object></NativeObjects>`;
 const text=draftFromNativeObjectsXml(dated).elements[0];
 assert.equal(text.text,'0422');
});
test('a native UPC symbol keeps its centered bar box and grouped digits',()=>{
 const upc=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Barcode 1" Type="btObjectBarcode"><BarCode-UPC-A Name="Barcode 1" Width="45.7200 mm" Height="11.3538 mm" Position.X="49.9110 mm" Position.Y="37.4142 mm" ReferencePoint="Center" ConditionalPrintType="Always" UseAutoSizeBarCodeWidth="true" AutoSizeMinimumXDimension="5.000" AutoSizeMaximumXDimension="500.000" AutoSizeTargetBarCodeWidth="48.2600 mm" ThermalOutput="UniGDI" GS1TemplateType="None"><HumanReadable Alignment="Bar"><Font PointSize="8" FontName="Arial" Weight="400"></Font></HumanReadable><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>500346072995</Value></EmbeddedDataSource></DataSources></BarCode-UPC-A></Object></NativeObjects>`;
 const barcode=draftFromNativeObjectsXml(upc,{labelWidthMm:99.822,labelHeightMm:65.532}).elements[0];
 assert.ok(Math.abs(barcode.x_mm-(49.911-barcode.width_mm/2))<0.05);
 assert.equal(barcode.barcode_display_text,'5 00346 07299 5');
});
test('a right-aligned rule is placed on the right side of the label',()=>{
 const lineXml=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Line 9" Type="btObjectLine"><Line Name="Line 9" HorizontalAlignment="Right" ConditionalPrintType="Always" Position.X="31.7500 mm" Position.Y="50.8000 mm" ReferencePoint="Center" Length="63.5000 mm" StartPoint.X="63.4746 mm" StartPoint.Y="50.8000 mm" EndPoint.X="0.0000 mm" EndPoint.Y="50.8000 mm" Thickness="0.5080 mm"></Line></Object></NativeObjects>`;
 const line=draftFromNativeObjectsXml(lineXml,{labelWidthMm:158.75,labelHeightMm:127}).elements[0];
 const points=require('../gui/line-geometry').endpoints(line).map(point=>point.x).sort((a,b)=>a-b);
 assert.ok(points[0]>94);
 assert.ok(points[1]>158);
});
test('centered sample text that does not print stays on the design',()=>{
 const sample=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Text 19" Type="btObjectText"><Text Name="Text 19" Width="46.9900 mm" HorizontalAlignment="Center" ConditionalPrintType="Never" Position.Y="103.9622 mm" ReferencePoint="TopCenter"><Paragraph Alignment="Centered" ParagraphWidth="101.6000 mm" ParagraphHeight="21.7424 mm"/><Font PointSize="18" FontName="Arial" Weight="400"><Foreground><Color RGB="00C0C0C0"/></Foreground></Font><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>Sample B-10 Format 6.25 X 5 This section is for internal use only, this text will not print</Value></EmbeddedDataSource></DataSources></Text></Object></NativeObjects>`;
 const text=draftFromNativeObjectsXml(sample,{labelWidthMm:158.75,labelHeightMm:127}).elements[0];
 assert.match(text.text,/Sample B-10/);
 assert.equal(text.print_when.mode,'never');
 assert.equal(text.text_wrap,true);
 assert.ok(Math.abs(text.y_mm-103.96)<0.1);
 assert.ok(text.x_mm>20&&text.x_mm<40);
});
test('a square barcode without a cached width keeps its height as the symbol size',()=>{
 const qr=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Barcode 1" Type="btObjectBarcode"><BarCode-QR-Code Name="Barcode 1" Height="10.6680 mm" ConditionalPrintType="Always" Position.X="0.8890 mm" Position.Y="5.5118 mm"><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>CO-12-340</Value></EmbeddedDataSource></DataSources></BarCode-QR-Code></Object></NativeObjects>`;
 const barcode=draftFromNativeObjectsXml(qr,{labelWidthMm:35.56,labelHeightMm:16.891}).elements[0];
 assert.equal(barcode.barcode_spec.bcid,'qrcode');
 assert.equal(barcode.width_mm,10.668);
 assert.equal(barcode.barcode_spec.text,'CO-12-340');
});
test('a solid box uses its object color when the fill style is none',()=>{
 const box=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Box 1" Type="btObjectBox"><Box Name="Box 1" Width="190.5000 mm" Height="41.6560 mm" ConditionalPrintType="Always" Position.X="101.6000 mm" Position.Y="33.4010 mm" ReferencePoint="Center" Mode="Solid" Color="0023249B"><FillStyle Mode="None"/><Color RGB="009B2423"/></Box></Object></NativeObjects>`;
 const shape=draftFromNativeObjectsXml(box,{labelWidthMm:203.2,labelHeightMm:101.6}).elements[0];
 assert.equal(shape.type,'box');
 assert.equal(shape.fill_color,'#9b2423');
});
test('dropped shape, rich text and unsupported barcode stay in the draft',()=>{
 const xml=`<NativeObjects Units="mm" Count="3"><Object Index="0" Name="Pie 1" Type="btObjectShape"><Shape Name="Pie 1" Width="9.5250 mm" Height="5.6134 mm" Position.X="16.3322 mm" Position.Y="6.3500 mm" ReferencePoint="TopCenter" ShapeType="Pie" Mode="Solid" Color="00669933"><FillStyle Color="00669933"><Color RGB="00339966"/></FillStyle></Shape></Object><Object Index="1" Name="HTML TEST Ingredients" Type="btObjectRichText"><RichText Name="HTML TEST Ingredients" Width="93.3450 mm" Height="62.0776 mm" Position.X="50.0634 mm" Position.Y="91.3638 mm" ReferencePoint="BottomCenter"/></Object><Object Index="2" Name="Barcode 9" Type="btObjectBarcode"><BarCode-GS1-DataBar Name="Barcode 9" Width="30.0000 mm" Height="12.0000 mm" Position.X="4.0000 mm" Position.Y="4.0000 mm"/></Object></NativeObjects>`;
 const draft=draftFromNativeObjectsXml(xml,{labelWidthMm:100,labelHeightMm:100});
 const names=draft.elements.map(element=>element.name);
 assert.deepEqual(names,['Pie 1','HTML TEST Ingredients','Barcode 9']);
 assert.equal(draft.elements[0].type,'box');
 assert.equal(draft.elements[0].fill_color,'#339966');
 assert.equal(draft.elements[1].type,'text');
 assert.equal(draft.elements[2].barcode_spec.bcid,'code128');
 assert.equal(draft.verification.complete,false);
});
test('draft loader keeps an exported picture on the label',()=>{
 const {PNG}=require('pngjs');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-draft-picture-'));
 const png=new PNG({width:2,height:2});
 png.data.fill(0);png.data[3]=255;
 const picture=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Picture 1" Type="btObjectPicture"><Picture Name="Picture 1" Width="10.0000 mm" Height="8.0000 mm" ConditionalPrintType="Always" Position.X="5.0000 mm" Position.Y="4.0000 mm" ReferencePoint="Center"/><ExportedPicture File="picture-1.png"/></Object></NativeObjects>`;
 const bytes=Buffer.from('picture-bytes');
 const sha=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 fs.mkdirSync(path.join(root,sha));
 fs.writeFileSync(path.join(root,sha,'objects.xml'),picture);
 fs.writeFileSync(path.join(root,sha,'picture-1.png'),PNG.sync.write(png));
 const draft=loadDraftLibraryPackage(bytes,{exportRoot:root,labelWidthMm:20,labelHeightMm:16});
 const image=draft.elements.find(element=>element.name==='Picture 1');
 assert.equal(image.type,'image');
 assert.equal(image.bitmap_width,2);
 assert.match(image.color_image_data,/^data:image\/png;base64,/);
 assert.equal(draft.verification.complete,false);
});
test('a solid cover color missing from the object export is painted behind the draft',()=>{
 const {PNG}=require('pngjs');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-draft-cover-'));
 const png=new PNG({width:20,height:16});
 for(let i=0;i<png.data.length;i+=4){png.data[i]=255;png.data[i+1]=225;png.data[i+2]=0;png.data[i+3]=255;}
 png.data[10*20*4]=0;png.data[10*20*4+1]=0;png.data[10*20*4+2]=0;
 const xml=`<NativeObjects Units="mm" Count="1"><Object Index="0" Name="Text 1" Type="btObjectText"><Text Name="Text 1" Width="10.0000 mm" ConditionalPrintType="Always" Position.X="1.0000 mm" Position.Y="1.0000 mm"><Font PointSize="8" FontName="Arial" Weight="400"></Font><DataSources><EmbeddedDataSource ID="{11111111-1111-1111-1111-111111111111}"><Value>FLAMMABLE</Value></EmbeddedDataSource></DataSources></Text></Object></NativeObjects>`;
 const bytes=PNG.sync.write(png);
 const sha=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 fs.mkdirSync(path.join(root,sha));
 fs.writeFileSync(path.join(root,sha,'objects.xml'),xml);
 const draft=loadDraftLibraryPackage(bytes,{exportRoot:root,labelWidthMm:20,labelHeightMm:16});
 assert.equal(draft.elements[0].name,'Background');
 assert.equal(draft.elements[0].fill_color,'#ffe100');
 assert.equal(draft.elements[0].width_mm,20);
 assert.equal(draft.elements[1].name,'Text 1');
 assert.equal(draft.verification.complete,false);
 png.data.fill(255);
 png.data[10*20*4]=0;png.data[10*20*4+1]=0;png.data[10*20*4+2]=0;
 const white=PNG.sync.write(png);
 const whiteSha=require('node:crypto').createHash('sha256').update(white).digest('hex');
 fs.mkdirSync(path.join(root,whiteSha));
 fs.writeFileSync(path.join(root,whiteSha,'objects.xml'),xml);
 const plain=loadDraftLibraryPackage(white,{exportRoot:root,labelWidthMm:20,labelHeightMm:16});
 assert.equal(plain.elements.some(element=>element.draft_cover_background),false);
 const savedPath=path.join(root,'cover.btw');
 fs.writeFileSync(savedPath,bytes);
 const saved={width_mm:20,height_mm:16,elements:[{type:'text',name:'Text 1',x_mm:1,y_mm:1,width_mm:10,height_mm:4}],bartender_library_template:{draft_geometry:true,path:savedPath}};
 applySavedDraftCover(saved);
 assert.equal(saved.elements[0].fill_color,'#ffe100');
 applySavedDraftCover(saved);
 assert.equal(saved.elements.filter(element=>element.draft_cover_background).length,1);
});
