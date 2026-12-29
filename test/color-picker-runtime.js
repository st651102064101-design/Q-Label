'use strict';
// Electron runtime: BarTender-style color popup applies outline, fill and None to the selected object.
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-color-picker-')));
const timer=setTimeout(()=>app.exit(1),60000);
app.on('browser-window-created',(_e,win)=>{win.on('show',()=>win.hide());win.webContents.once('did-finish-load',async()=>{
  try{
    // Colour controls have been removed from the monochrome ribbon. Verify
    // this boundary, then exercise the standalone palette on fixture buttons.
    for(let i=0;i<250&&await win.webContents.executeJavaScript('appInitializing');i++)await new Promise(r=>setTimeout(r,30));
    assert.equal(await win.webContents.executeJavaScript("!!document.querySelector('#ribbon-home input[type=color]')"),false);
    await win.webContents.executeJavaScript(fs.readFileSync(require.resolve('../gui/color-picker.js'),'utf8')+';void 0');
    const result=await win.webContents.executeJavaScript(`(async()=>{
      while(appInitializing)await new Promise(r=>setTimeout(r,25));
      hideProjectHome();autoSaveEnabled=false;
      const wait=ms=>new Promise(r=>setTimeout(r,ms)),out={};
      editing={width_mm:100,height_mm:60,dpi:203,elements:[{type:'box',x_mm:10,y_mm:10,width_mm:30,height_mm:20,thickness_mm:.3,stroke_color:'#111111',fill_color:'#ffffff'}]};
      editorSel=0;editorSelection=new Set([0]);refreshEditorUI();drawEditorCanvas();
      const e=()=>editing.elements[0];
      function trigger(key){
        const button=document.createElement('button');button.textContent=key;document.body.append(button);
        button.onclick=()=>ColorPicker.open(button,{value:e()[key],onPick:color=>e()[key]=color,onNone:()=>{
          if(key==='fill_color')e()[key]='none';else e().line_style='erase';
        }});
        return button;
      }
      const stroke=trigger('stroke_color'),fill=trigger('fill_color');out.found=stroke.isConnected&&fill.isConnected;
      stroke.click();await wait(50);
      let panel=document.querySelector('.color-picker-panel');
      out.hexes=panel?panel.querySelectorAll('.cp-hex').length:0;
      out.tabs=panel?[...panel.querySelectorAll('[role=tab]')].map(t=>t.textContent):[];
      out.gradientDisabled=panel?.querySelector('.cp-link:disabled')?.textContent;
      panel.querySelectorAll('[role=tab]')[1].click();out.paletteCount=panel.querySelectorAll('.cp-list button').length;out.paletteFirst=panel.querySelector('.cp-list button')?.title;panel.querySelector('.cp-pantone input').value='blue dark';panel.querySelector('.cp-pantone input').dispatchEvent(new Event('input'));out.searchCount=panel.querySelectorAll('.cp-list button').length;out.searchFirst=panel.querySelector('.cp-list button')?.title;panel.querySelector('.cp-pantone input').value='';panel.querySelector('.cp-pantone input').dispatchEvent(new Event('input'));
      panel.querySelector('.cp-lib').click();out.menuOpen=!panel.querySelector('.cp-libmenu').hidden;out.libOptions=[...panel.querySelectorAll('.cp-libmenu button')].map(o=>o.textContent+(o.querySelector('svg.cp-strip')?'|svg':'|nosvg'));panel.querySelector('.cp-libmenu button[data-library="Metallics"]').click();out.metallicsCount=panel.querySelectorAll('.cp-list button').length;out.rowSvgs=[...panel.querySelectorAll('.cp-list button')].every(b=>b.querySelector('svg.cp-swatch-svg rect[fill^="#"]'));out.menuClosed=panel.querySelector('.cp-libmenu').hidden;out.libLabel=panel.querySelector('.cp-lib-name').textContent;panel.querySelector('.cp-lib').click();panel.querySelector('.cp-libmenu button[data-library="Solid Colors"]').click();out.libVisible=!panel.querySelector('.cp-lib').hidden&&!panel.querySelector('.cp-search').hidden;out.tabsSvg=[...panel.querySelectorAll('[role=tab]')].every(t=>t.querySelector('svg'));out.linksSvg=[...panel.querySelectorAll('.cp-link')].every(l=>l.querySelector('svg'));out.noneSvg=!!document.querySelector('.cp-none svg');out.searchSvg=!!panel.querySelector('.cp-search svg');out.noneNoIcon=!document.querySelector('.cp-none svg.q-action-button');panel.querySelectorAll('[role=tab]')[0].click();
      const hex=[...panel.querySelectorAll('.cp-hex')].find(n=>n.dataset.color==='#ff0000')||panel.querySelectorAll('.cp-hex')[20];
      out.picked=hex.dataset.color;hex.dispatchEvent(new MouseEvent('click',{bubbles:true}));await wait(100);
      out.stroke=e().stroke_color;out.closed=!document.querySelector('.color-picker-panel');
      stroke.click();await wait(50);
      panel=document.querySelector('.color-picker-panel');
      {const svg=panel.querySelector('.cp-standard svg'),vb=svg.viewBox.baseVal;out.wheelInside=[...svg.querySelectorAll('.cp-hex')].every(p=>{const b=p.getBBox();return b.x>=vb.x-.01&&b.y>=vb.y-.01&&b.x+b.width<=vb.x+vb.width+.01&&b.y+b.height<=vb.y+vb.height+.01;});}
      const pr=panel.getBoundingClientRect();out.panelInViewport=pr.top>=0&&pr.bottom<=innerHeight&&pr.right<=innerWidth;
      [...panel.querySelectorAll('.cp-link')].find(b=>b.textContent.startsWith('More')).click();await wait(50);
      out.customShown=!panel.querySelector('.cp-custom').hidden&&panel.querySelector('.cp-standard').hidden;
      out.noNativeInput=!document.querySelector('body > input[type=color]');
      const hexIn=panel.querySelector('.cp-hex-input');hexIn.value='#00ff00';hexIn.dispatchEvent(new Event('input',{bubbles:true}));
      out.rgbFromHex=[...panel.querySelectorAll('.cp-rgb input')].map(i=>i.value).join(',');
      panel.querySelector('.cp-ok').click();await wait(100);
      out.customStroke=e().stroke_color;
      fill.click();await wait(50);
      document.querySelector('.cp-none').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));await wait(100);
      out.fillNone=e().fill_color;
      stroke.click();await wait(50);
      document.querySelector('.cp-none').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));await wait(100);
      out.lineStyleAfterNone=e().line_style;
      out.recent=ColorPicker.recentColors();
      return JSON.stringify(out);
    })()`);
    const r=JSON.parse(result);
    assert.ok(r.found,'standalone palette buttons mounted');
    assert.equal(r.hexes,127+15);
    assert.deepEqual(r.tabs,['STANDARD','PALETTES']);assert.equal(r.paletteCount,36,'first palette lists colors');assert.match(r.searchFirst,/^Blue Dark #[0-9a-f]{6}$/);assert.ok(r.searchCount<=3);
    assert.match(r.gradientDisabled,/Gradient/);
    assert.equal(r.stroke,r.picked);assert.ok(r.closed);
    assert.ok(r.wheelInside,'every hexagon fits inside the wheel viewBox');assert.ok(r.panelInViewport,'popup stays inside the window');assert.ok(r.customShown&&r.noNativeInput,'More colors stays inside the popup');assert.equal(r.rgbFromHex,'0,255,0');assert.equal(r.customStroke,'#00ff00');assert.ok(r.menuOpen);assert.deepEqual(r.libOptions,['Solid Colors|svg','Pastels & Neons|svg','Metallics|svg','Paper|svg','Cotton|svg','Bright Colors|svg','CSS Named Colors|svg']);assert.equal(r.metallicsCount,10);assert.ok(r.rowSvgs,'list rows use SVG swatches');assert.ok(r.menuClosed);assert.equal(r.libLabel,'Metallics');assert.ok(r.tabsSvg&&r.linksSvg&&r.noneSvg&&r.searchSvg,'icons precede every label');assert.ok(r.libVisible,'library chooser and search are visible');assert.ok(r.noneNoIcon,'None button is not decorated with an action icon');assert.equal(r.fillNone,'none');
    assert.equal(r.lineStyleAfterNone,'erase');
    assert.ok(r.recent.includes(r.picked));
    console.log('PASS color picker',result);
    clearTimeout(timer);app.exit(0);
  }catch(error){console.error(error);clearTimeout(timer);app.exit(1);}
});});
require('../gui/main.js');
