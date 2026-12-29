'use strict';
const {app}=require('electron');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-zebra-design-'));
for(const key of ['documents','desktop','userData','sessionData','appData'])app.setPath(key,temp);
require('../gui/startup-association').startRegistration=()=>null;
function report(data){
  console.log(JSON.stringify(data));
  if(process.env.QLABEL_DESIGN_REPORT)fs.writeFileSync(process.env.QLABEL_DESIGN_REPORT,JSON.stringify(data,null,2));
}
setTimeout(()=>app.exit(2),60000);
app.on('browser-window-created',(_,win)=>{
  win.setOpacity(0);
  win.show=()=>win.showInactive();
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',async()=>{
    if(!win.webContents.getURL().includes('/gui/index.html'))return;
    try {
      const out=await win.webContents.executeJavaScript('('+audit.toString()+')()');
      report(out);
      app.exit(out.failures.length?1:0);
    } catch(err){report(String(err.stack));app.exit(1)}
  });
});
async function audit(){
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  while(typeof appInitializing==="undefined"||appInitializing)await delay(50);
  hideProjectHome();
  autoSaveEnabled=false;
  current=null;
  const text={type:'text',font_family:'Arial',font_size_pt:11,x_mm:10,y_mm:10,text:'กิ้ ABC 123',text_box_width_mm:50,text_box_height_mm:24};
  editing={name:'Design',dpi:203,unit:'mm',width_mm:100,height_mm:70,elements:[structuredClone(text)],margin_mm:{left:0,top:0}};
  editorSel=0;
  editorSelection=new Set([0]);
  refreshEditorUI();
  drawEditorCanvas();
  const report={version:await zebra.appVersion(),failures:[]};
  const check=(valid,name)=>{if(!valid)report.failures.push(name);};
  report.controls=[...document.querySelectorAll('#ribbon-home [aria-label]')].map(n=>n.getAttribute('aria-label'));
  check(report.controls.includes('Strikethrough'),'Home strike');
  document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX',key:'X',ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true}));
  await delay(100);
  report.strike=editing.elements[0]?.strike===true;
  check(report.strike,'whole object strike');
  undo();
  check(!editing.elements[0].strike,'undo strike');
  redo();
  check(editing.elements[0].strike,'redo strike');
  document.querySelector('.data-edit-tool-toggle').click();
  DataEditTool.openAt(0,0,0);
  const editor=document.getElementById('canvasTextEditor');
  editor.setSelectionRange(4,7);
  editor.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX',key:'X',ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true}));
  await delay(100);
  report.runs=editing.elements[0].text_runs;
  check(report.runs?.some(run=>run.start===4&&run.end===7&&run.strike===false),'range strike');
  editor.blur();
  CanvasHomeTools.activateSelect();
  const glyphs=options=>{
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.innerHTML=LabelPreview.renderElement({...text,...options},203,{},qrCache,{interactive:true});
    return [...svg.querySelectorAll('text')].map(n=>({x:Number(n.getAttribute('x')),y:Number(n.getAttribute('y')),text:n.textContent}));
  };
  report.vertical=[false,true].map(text_wrap=>['top','middle','bottom'].map(vertical_align=>glyphs({text_wrap,vertical_align,text:text_wrap?'AB\ncd':'AB'})[0].y));
  check(report.vertical.every(([a,b,c])=>a<b&&b<c&&Math.abs(a+c-2*b)<.01),'vertical position');
  report.spacing=glyphs({letter_spacing_mm:.5});
  check(report.spacing[0].text==='กิ้'&&report.spacing.at(-1).text==='3','Thai graphemes');
  report.line=[1,1.5].map(line_spacing=>glyphs({text:'A\ng',line_spacing,text_wrap:true}).map(n=>n.y));
  check(report.line[1][1]>report.line[0][1],'line spacing');
  report.x=[203,300,600].map(dpi=>{
    const o={type:'barcode128',module_width:3},v=ObjectPropertiesSymbology.read(o,dpi);
    ObjectPropertiesSymbology.write(o,v,dpi);
    return [dpi,v.x_mm,o.module_width];
  });
  check(report.x.every(([dpi,mm,dots])=>Math.abs(mm*dpi/25.4-3)<.001&&Math.abs(dots-3)<.001),'barcode dots');
  report.aspect=['image','text','box','qrcode'].map(type=>[type,TableDesign.lockAspectForResize({type},'se')]);
  check(report.aspect[3][1]&&!report.aspect[1][1],'QR and text aspect');
  const original=structuredClone(editing.elements[0]);
  const picture={type:'image',x_mm:11,y_mm:17,width_mm:12,height_mm:6,bitmap_width:8,bitmap_height:1,bitmap_hex:'FF'};
  editing.elements=[picture];
  editorSelection=new Set([0]);
  editorSel=0;
  renderEditorElements();
  drawEditorCanvas();
  const rotate=[...document.querySelectorAll('button')].find(n=>n.title==='Rotate right'||n.getAttribute('aria-label')==='Rotate right'||n.textContent.trim()==='Rotate right');
  report.rotation=[];
  for(let i=0;i<4;i++){
    rotate?.click();
    report.rotation.push(editing.elements[0].rotation_deg);
  }
  check(report.rotation.join(',')==='90,180,270,0'&&editing.elements[0].x_mm===11&&editing.elements[0].y_mm===17,'picture rotation');
  editing.elements=[original];
  renderEditorElements();
  drawEditorCanvas();
  void openObjectProperties(0,'Text Format');
  await delay(300);
  report.properties=[...document.querySelectorAll('dialog[open] [name]')].map(n=>n.name);
  for(const key of ['vertical_align','line_spacing','letter_spacing_mm','text_width_percent'])check(report.properties.includes(key),key);
  if(report.failures.length)return report;
  const properties=document.getElementById('objectProperties');
  const change=(name,value)=>{
    const input=properties.querySelector('[name="'+name+'"]');
    input.value=String(value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  change('vertical_align','middle');
  change('line_spacing',1.4);
  change('letter_spacing_mm',mmToUnit(.5,measureUnit(),editing.dpi));
  change('text_width_percent',130);
  change('text_width_percent',100);
  await delay(300);
  properties.querySelector('header button[aria-label="Close"]').click();
  await delay(400);
  const saved=await zebra.createTemplate(structuredClone(editing));
  check(saved.ok,'save label');
  if(saved.ok){
    const stored=await zebra.loadTemplateRaw(saved.file);
    const reopened=(typeof stored==='string'?JSON.parse(stored):stored).elements[0];
    report.reopened={vertical:reopened.vertical_align,line:reopened.line_spacing,spacing:reopened.letter_spacing_mm,width:reopened.text_width_percent};
    check(reopened.vertical_align==='middle'&&reopened.line_spacing===1.4&&Math.abs(reopened.letter_spacing_mm-.5)<.001&&reopened.text_width_percent===100,'persist layout');
  }
  return report;
}
require('../gui/main');

