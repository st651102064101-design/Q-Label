const {app}=require('electron');
const fs=require('fs'),os=require('os'),path=require('path');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'table-corner-controls-')));
app.on('browser-window-created',(_,window)=>{window.webContents.on('console-message',(_event,level,message)=>{if(level>=2)console.error('RENDERER:',message);});window.webContents.once('did-finish-load',async()=>{
  try{
    await new Promise(resolve=>setTimeout(resolve,2200));
    const result=await window.webContents.executeJavaScript(`(()=>{
      window.hideProjectHome();
      const table={type:'image',label:'Corner controls',x_mm:10,y_mm:10,width_mm:50,height_mm:30,table_model:{rows:Array.from({length:2},()=>({mode:'Auto',size:5,weight:100,min:.1,max:254})),columns:Array.from({length:2},()=>({mode:'Auto',size:5,weight:100,min:.1,max:254})),values:[['A','B'],['C','D']],padding:.5,fontSize:3,stroke:.175,border:'#000000',fill:'#ffffff',borders:'All',errors:{clip:true}}};
      TableTools.bake(table);editing={name:'Isolated table controls',width_mm:100,height_mm:80,dpi:203,margin_mm:{left:0,top:0},elements:[table],values:{}};editorSel=0;editorSelection=new Set([0]);drawEditorCanvas();
      const controls=()=>liveOverlay().querySelectorAll('.table-corner-add'),dots=()=>liveOverlay().querySelectorAll('.handle-dot');
      const testedZooms=[.5,1,2,4];
      for(const zoom of testedZooms){
        previewZoom=zoom;drawEditorCanvas();
        if(controls().length)throw Error('Removed table corner actions still intercept pointer input at zoom '+zoom);
      }
      previewZoom=1;drawEditorCanvas();
      const overlay=liveOverlay().querySelector('[data-editor-overlay="0"]'),strokeTool=overlay?.querySelector('.stroke-width-control'),edgeGuide=overlay?.querySelector('.stroke-width-edge-guide');
      if(!strokeTool||!edgeGuide)throw Error('Table border thickness control or edge guide was not rendered');
      if(overlay.classList.contains('is-stroke-width-hover'))throw Error('The green border guide should be hidden before hover');
      strokeTool.dispatchEvent(new PointerEvent('pointerover',{bubbles:true}));
      if(!overlay.classList.contains('is-stroke-width-hover'))throw Error('Hovering the border thickness control did not show the edge guide');
      strokeTool.dispatchEvent(new PointerEvent('pointerout',{bubbles:true,relatedTarget:liveOverlay()}));
      if(overlay.classList.contains('is-stroke-width-hover'))throw Error('Leaving the border thickness control did not hide the edge guide');
      if(overlay.querySelector('.stroke-width-guide'))throw Error('A diagonal connector still joins the border and SVG control');
      if(dots().length!==4)throw Error('All four corner resize markers should stay available');
      const command=name=>document.querySelector('#ribbon-table [aria-label="'+name+'"]');
      const structure=command('Rows and columns');
      if(!structure||!command('Add column')||!command('Add row'))throw Error('Table structure actions are missing');
      const beforeColumn=table.table_model.columns.length;
      structure.click();command('Add column').click();
      let current=editing.elements[0];
      if(current.table_model.columns.length!==beforeColumn+1||current.table_model.values.some(row=>row.length!==beforeColumn+1))throw Error('Add column did not extend every row');
      const beforeRow=current.table_model.rows.length, blankRows=current.table_model.values.filter(row=>row.every(value=>value==='')).length;
      structure.click();command('Add row').click();
      current=editing.elements[0];
      if(current.table_model.rows.length!==beforeRow+1||current.table_model.values.some(row=>row.length!==current.table_model.columns.length)||current.table_model.values.filter(row=>row.every(value=>value==='')).length!==blankRows+1)throw Error('Add row did not create an empty row');
      return {testedZooms,strokeWidthHoverShowsEdgeGuide:true,strokeWidthGuideHidesAfterHover:true,noDiagonalStrokeConnector:true,remainingCornerHandles:dots().length,addedColumn:true,addedRow:true};
    })()`);
    console.log(JSON.stringify(result,null,2));fs.writeFileSync(path.join(__dirname,'table-corner-controls-runtime-result.json'),JSON.stringify(result,null,2));app.exit(0);
  }catch(error){console.error(error);app.exit(1);}
});});
require('../gui/main');
