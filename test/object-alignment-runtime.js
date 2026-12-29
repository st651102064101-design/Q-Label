'use strict';
const {app}=require('electron'),assert=require('node:assert/strict');
app.once('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',async()=>{
 try{
 const rows=await win.webContents.executeJavaScript(`(async()=>{
 while(appInitializing)await new Promise(r=>setTimeout(r,40));
 hideProjectHome();autoSaveEnabled=false;const actions=['alignLeft','alignCenter','alignRight','alignTop','alignMiddle','alignBottom','distributeHorizontal','distributeVertical'],results=[];
 const items=[[10,11,8,9],[28,31,15,12],[59,61,10,16]];
 for(const action of actions){
 editing={name:'Alignment',width_mm:100,height_mm:100,dpi:203,elements:items.map(([x_mm,y_mm,width_mm,height_mm])=>({type:'box',x_mm,y_mm,width_mm,height_mm,thickness_mm:.3}))};
 editorSel=1;editorSelection=new Set([0,1,2]);refreshEditorUI();drawEditorCanvas();refreshObjectTools();
 const btn=document.querySelector('#objectTools [data-object-action='+action+']');
 if(!btn||btn.disabled||!btn.getBoundingClientRect().width)throw Error('Unavailable '+action);
 btn.click();
 const a=editing.elements.map(o=>[o.x_mm,o.y_mm,o.width_mm,o.height_mm]);
 const x=a.map(([x,y,w,h])=>action==='alignCenter'?x+w/2:action==='alignRight'?x+w:x);
 const y=a.map(([x,y,w,h])=>action==='alignMiddle'?y+h/2:action==='alignBottom'?y+h:y);
 if(action.startsWith('distribute')){
   const horizontal=action==='distributeHorizontal',i=horizontal?0:1,j=i+2;
   if(Math.abs((a[1][i]-a[0][i]-a[0][j])-(a[2][i]-a[1][i]-a[1][j]))>.001)throw Error(action+' gaps differ');
 }else{
   const loX=Math.min(...a.map(v=>v[0]))-.15,hiX=Math.max(...a.map(v=>v[0]+v[2]))+.15;
   const loY=Math.min(...a.map(v=>v[1]))-.15,hiY=Math.max(...a.map(v=>v[1]+v[3]))+.15;
   const [actual,expected]={alignLeft:[loX,0],alignCenter:[(loX+hiX)/2,50],alignRight:[hiX,100],alignTop:[loY,0],alignMiddle:[(loY+hiY)/2,50],alignBottom:[hiY,100]}[action];
   if(Math.abs(actual-expected)>.001)throw Error(action+' '+actual);
   for(let i=1;i<a.length;i++)for(const axis of [0,1])if(Math.abs((a[i][axis]-a[0][axis])-(items[i][axis]-items[0][axis]))>.001)throw Error(action+' changed spacing');
 }
 if(action.startsWith('distribute')){
   const vertical=action==='distributeVertical',axis=vertical?1:0,cross=1-axis;
   if(a[0][axis]!==items[0][axis]||a[2][axis]!==items[2][axis])throw Error(action+' moved an endpoint on the distribution axis');
   if(a.some(v=>Math.abs(v[cross]-a[0][cross])>.001))throw Error(action+' left a cross-axis offset');
 }
 results.push(action);
 }
 const click=action=>document.querySelector('#objectTools [data-object-action='+action+']').click();
 editing={name:'Three text boxes',width_mm:100,height_mm:100,dpi:203,elements:[12,30,48].map((x_mm,i)=>({type:'text',label:'Text '+(i+1),text:'Normal',x_mm,y_mm:22,font_family:'Arial',font_size_pt:14}))};
 editorSel=2;editorSelection=new Set([0,1,2]);refreshEditorUI();drawEditorCanvas();refreshObjectTools();
 click('alignCenter');const centered=editing.elements.map(x=>x.x_mm);
 click('alignRight');const right=editing.elements.map(x=>x.x_mm);
 if(right[0]<=centered[0]||Math.abs(right[2]-right[0]-36)>.001||editorSelection.size!==3)throw Error('Center to right lost positions or selection');
 editing.elements.forEach(x=>x.x_mm=12);drawEditorCanvas();click('distributeHorizontal');
 if(new Set(editing.elements.map(x=>x.x_mm)).size!==3)throw Error('Distribution did not recover overlapping text boxes');
 editing.elements.forEach((x,i)=>{x.x_mm=i===2?16:12;x.y_mm=[12,30,55][i];});refreshEditorUI();drawEditorCanvas();await new Promise(r=>requestAnimationFrame(r));
 click('distributeVertical');
 const data=sampleData(editing),boxes=LabelPreview.computeBoxes(editing,data).map(b=>selectionVisualBounds(fitTextSelectionBounds(b,editing.elements[b.index],liveOverlay(),data),editing.elements[b.index]));
 if(boxes.some(x=>Math.abs(x.x-boxes[0].x)>.03))throw Error('Third text box is offset after vertical distribution '+JSON.stringify(boxes));
 if(Math.abs((boxes[1].y-boxes[0].y-boxes[0].h)-(boxes[2].y-boxes[1].y-boxes[1].h))>.03)throw Error('Vertical text gaps differ');
 const locked=editing.elements[0];locked.locked=true;const first=[locked.x_mm,locked.y_mm];refreshObjectTools();
 if(!document.querySelector('#objectTools [data-object-action=distributeHorizontal]').disabled)throw Error('Distribution needs three movable objects');
 document.querySelector('#objectTools [data-object-action=alignLeft]').click();
 if(locked.x_mm!==first[0]||locked.y_mm!==first[1])throw Error('Alignment moved locked object');
 return results;
 })()`);
 assert.equal(rows.length,8);console.log(rows);app.exit(0);
 }catch(e){console.error(e);app.exit(1);}
}));require('../gui/main');
