const {app,BrowserWindow}=require('electron');
const assert=require('assert');
app.whenReady().then(async()=>{
 const w=new BrowserWindow({show:false});
 try{
  await w.loadFile(require('path').join(__dirname,'../gui/index.html'));
  const results=await w.webContents.executeJavaScript(`(()=>{
   const g=document.getElementById('recentObjectTools');document.body.append(g);g.style.boxSizing='border-box';
   g.innerHTML=Array.from({length:8},(_,i)=>'<button class="insert-tool"><svg viewBox="0 0 24 24"><path d="M1 1h22"/></svg><span>Object '+i+'</span></button>').join('');
   return [70,120,148,180,240,400].map(width=>{
    g.style.width=width+'px';const p=g.getBoundingClientRect(),b=[...g.children].map(x=>x.getBoundingClientRect()),svg=g.querySelector('svg').getBoundingClientRect();
    return {width,columns:b.filter(x=>Math.abs(x.top-b[0].top)<1).length,within:b.every(x=>x.left>=p.left-.5&&x.right<=p.right+.5),svgWidth:svg.width,svgHeight:svg.height};
   });
  })()`);
  for(const r of results){assert.ok(r.within,JSON.stringify(r));assert.equal(r.svgWidth,20);assert.equal(r.svgHeight,20);}
  assert.deepEqual(results.map(x=>x.columns),[1,1,2,2,3,6]);
  console.log('PASS responsive recent columns',JSON.stringify(results));app.exit(0);
 }catch(e){console.error(e);app.exit(1)}
});
setTimeout(()=>app.exit(1),30000);
