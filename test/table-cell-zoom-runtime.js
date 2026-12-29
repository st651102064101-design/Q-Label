const {app}=require('electron');
const fs=require('fs'),os=require('os'),path=require('path');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'table-cell-zoom-')));
app.on('browser-window-created',(_,win)=>{
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',async()=>{
    try{
      for(let attempt=0;attempt<150;attempt++){if(await win.webContents.executeJavaScript('!appInitializing'))break;await new Promise(resolve=>setTimeout(resolve,100));}
      const result=await win.webContents.executeJavaScript(`(async()=>{
        window.hideProjectHome();
        const axis=()=>({mode:'Auto',size:5,weight:100,min:1,max:254,align:'Start'});
        editing={name:'Cell zoom check',width_mm:100,height_mm:80,dpi:203,margin_mm:{left:4,top:7},elements:[{type:'image',x_mm:10,y_mm:10,width_mm:50,height_mm:30,table_model:{rows:[axis(),axis()],columns:[axis(),axis()],values:[['Text','B'],['C','D']],fontSize:3,padding:.5,stroke:.175,fill:'#fff',border:'#000',borders:'All',errors:{clip:true}}}],values:{}};
        editorSel=0;editorSelection=new Set([0]);drawEditorCanvas();TableCellSelection.select({r:0,c:0},{});
        [...document.querySelectorAll('#ribbon-table button')].find(button=>button.textContent==='Edit cell').click();
        const input=document.querySelector('.table-cell-editor');if(!input)throw Error('Missing cell editor');
        const painted=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
        const check=()=>{if(!input.isConnected)throw Error('Editor disconnected: '+input.style.cssText);const e=editing.elements[0],svg=liveOverlay(),matrix=svg.getScreenCTM(),point=svg.createSVGPoint();point.x=e.x_mm+(editing.margin_mm?.left||0);point.y=e.y_mm+(editing.margin_mm?.top||0);const screen=point.matrixTransform(matrix),scale=Math.hypot(matrix.a,matrix.b),rect=input.getBoundingClientRect(),drawn=svg.querySelector('[data-hit="0"]').getBoundingClientRect(),width=TableTools.lengths(e.table_model.columns,e.width_mm)[0]*scale,height=TableTools.lengths(e.table_model.rows,e.height_mm)[0]*scale;for(const [label,actual,expected] of [['left',rect.left,screen.x],['top',rect.top,screen.y],['left of the drawn table',rect.left,drawn.left],['top of the drawn table',rect.top,drawn.top],['width',rect.width,width],['height',rect.height,height],['font',parseFloat(input.style.fontSize),e.table_model.fontSize*scale]])if(Math.abs(actual-expected)>1)throw Error(label+' differs: '+actual+' vs '+expected);return rect;};
        // The editor belongs on its cell in every painted frame, not only when the paper stands still (v0.790).
        const follow=async(name,move)=>{let last=check(),step=0;const end=performance.now()+20000;move();do{await painted();const rect=check();step=Math.max(step,Math.hypot(rect.left-last.left,rect.top-last.top));last=rect;if(performance.now()>end)throw Error(name+' did not finish');}while(previewZoomAnimation!==null||previewPanAnimation!==null||document.body.classList.contains('preview-navigating'));if(step<=1)throw Error(name+' did not move the cell');return last.width;};
        const normal=await follow('Zoom 100%',()=>setPreviewZoom(1)),small=await follow('Zoom 40%',()=>setPreviewZoom(.4));if(small>=normal*.6)throw Error('Editor did not shrink with zoom');const large=await follow('Zoom 140%',()=>setPreviewZoom(1.4));if(large<=normal*1.2)throw Error('Editor did not grow with zoom');
        const panned=await follow('Wheel pan',()=>document.getElementById('previewFrame').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:200})));if(Math.abs(panned-large)>1)throw Error('Panning changed the editor size: '+panned+' vs '+large);
        const oldHeight=editing.elements[0].height_mm;input.value='ข้อความภาษาไทย'.repeat(20);input.dispatchEvent(new Event('input',{bubbles:true}));await painted();check();if(editing.elements[0].height_mm<=oldHeight)throw Error('Typing did not expand the row: '+JSON.stringify({oldHeight,height:editing.elements[0].height_mm,model:editing.elements[0].table_model}));
        input.focus();input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));if(input.isConnected)throw Error('Escape did not close the editor');if(editing.elements[0].table_model.values[0][0]!=='ข้อความภาษาไทย'.repeat(20))throw Error('Escape lost the text');
        return {zoomOut:true,zoomIn:true,everyFrame:true,pan:true,cellPosition:true,fontScale:true,liveRowHeight:true,escapeKeepsText:true};
      })()`);
      console.log(JSON.stringify(result));app.exit(0);
    }catch(error){console.error(error.stack||error);app.exit(1);}
  });
});
require('../gui/main');
