(function(root){
  'use strict';
  // BarTender-style scanner/camera setup and capture via system video devices (webcam / document camera).
  const CAMERA_ICON='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4a90d9" d="M8 14h6l3-4h14l3 4h6a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z"/><circle fill="#fff" cx="24" cy="26" r="8"/><circle fill="#4a90d9" cx="24" cy="26" r="4"/></svg>';

  function shouldShowDeviceSetup(prefs){
    if(!prefs||prefs.alwaysUse===false)return true;
    return !prefs.deviceId;
  }
  function pickDefaultDevice(devices, prefs){
    if(!devices.length)return null;
    if(prefs?.deviceId){
      const match=devices.find(d=>d.deviceId===prefs.deviceId)||devices.find(d=>d.label&&prefs.deviceLabel&&d.label===prefs.deviceLabel);
      if(match)return match;
    }
    return devices[0];
  }
  async function readScannerPrefs(){
    const saved=await root.zebra?.getSettings?.()||{};
    return {
      deviceId:saved.scannerCameraDeviceId||'',
      deviceLabel:saved.scannerCameraDeviceLabel||'',
      alwaysUse:saved.scannerCameraAlwaysUse!==false
    };
  }
  async function saveScannerPrefs(partial){
    await root.zebra?.saveSettings?.(partial);
  }
  async function listVideoDevices(){
    if(!root.navigator?.mediaDevices?.enumerateDevices)return [];
    let devices=await root.navigator.mediaDevices.enumerateDevices();
    let videos=devices.filter(d=>d.kind==='videoinput');
    if(videos.length&&!videos.some(d=>d.label)){
      try{
        const stream=await root.navigator.mediaDevices.getUserMedia({video:true,audio:false});
        stream.getTracks().forEach(track=>track.stop());
        devices=await root.navigator.mediaDevices.enumerateDevices();
        videos=devices.filter(d=>d.kind==='videoinput');
      }catch{}
    }
    return videos.map(d=>({deviceId:d.deviceId,label:d.label||'Video device'}));
  }

  const style=typeof document!=='undefined'?document.createElement('style'):null;
  if(style)style.textContent=`.scanner-camera-setup,.scanner-camera-acquire{box-sizing:border-box;width:min(520px,calc(100vw - 24px));max-height:min(90vh,640px);padding:0;border:1px solid #7d8792;border-radius:6px;background:var(--card,#fff);color:var(--text,#1f2937);font:13px "Segoe UI",Tahoma,sans-serif;box-shadow:0 12px 32px #0f172a33}.scanner-camera-setup::backdrop,.scanner-camera-acquire::backdrop{background:#0f172a55}.scanner-camera-setup[open],.scanner-camera-acquire[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden}.scanner-camera-setup header,.scanner-camera-acquire header{padding:8px 12px;border-bottom:1px solid var(--border,#cbd5e1);background:linear-gradient(#f8fafc,#eef2f6)}.scanner-camera-setup h2,.scanner-camera-acquire h2{margin:0;font-size:14px;font-weight:600}.scanner-camera-setup main{padding:10px 12px 12px;overflow:auto}.scanner-camera-setup .sc-select-label{display:block;margin:0 0 6px;font-weight:600}.scanner-camera-setup .sc-device-pane{border:1px solid var(--border,#cbd5e1);background:#fff;min-height:180px;max-height:260px;overflow:auto}.scanner-camera-setup .sc-group-label{padding:6px 8px 4px;font-weight:600;border-bottom:1px solid var(--border,#dbe3ea);background:#f3f6f8}.scanner-camera-setup .sc-device-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:0;padding:6px}.scanner-camera-setup .sc-device-tile{display:grid;justify-items:center;gap:4px;padding:8px 6px;border:1px solid transparent;border-radius:4px;background:transparent;color:inherit;font:inherit;cursor:pointer;text-align:center}.scanner-camera-setup .sc-device-tile:hover{background:#eef2f6}.scanner-camera-setup .sc-device-tile[aria-selected=true]{background:#316ac5;color:#fff;border-color:#244f97}.scanner-camera-setup .sc-device-tile svg{width:44px;height:44px}.scanner-camera-setup .sc-device-name{font-size:11px;line-height:1.25;max-width:100%;overflow:hidden;text-overflow:ellipsis}.scanner-camera-setup .sc-empty{padding:24px 12px;color:var(--muted,#64748b);text-align:center}.scanner-camera-setup fieldset.sc-device-selection{margin:12px 0 0;padding:8px 10px 10px;border:1px solid var(--border,#cbd5e1)}.scanner-camera-setup fieldset.sc-device-selection legend{padding:0 4px;font-weight:600}.scanner-camera-setup fieldset.sc-device-selection label{display:block;margin-top:6px;font-weight:400}.scanner-camera-setup footer,.scanner-camera-acquire footer{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-top:1px solid var(--border,#cbd5e1);background:#f8fafc}.scanner-camera-setup footer .sc-actions,.scanner-camera-acquire footer .sc-actions{display:flex;gap:6px}.scanner-camera-setup footer button,.scanner-camera-acquire footer button{min-width:74px;padding:6px 14px;border:1px solid var(--border,#cbd5e1);border-radius:3px;background:var(--card,#fff);color:inherit;font:inherit;cursor:pointer}.scanner-camera-acquire main{padding:10px 12px;display:grid;gap:8px;justify-items:center}.scanner-camera-acquire video{width:100%;max-height:min(52vh,360px);background:#111;border:1px solid var(--border,#cbd5e1);object-fit:contain}.scanner-camera-acquire .sc-acquire-hint{margin:0;color:var(--muted,#64748b);font-size:12px;text-align:center}.scanner-camera-acquire footer{justify-content:flex-end}`;
  if(style)document.head.append(style);

  function bindDialog(dialog,onClose){
    const dismiss=()=>{dialog.close();dialog.remove();onClose?.();};
    dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
    root.ModalWindowStack?.openCustom(dialog,dismiss);
    dialog.addEventListener('close',()=>{root.ModalWindowStack?.closeCustom(dialog);dialog.remove();},{once:true});
    return dismiss;
  }

  function openSetupModal(prefs){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');
      dialog.className='scanner-camera-setup';
      dialog.setAttribute('role','dialog');
      dialog.setAttribute('aria-labelledby','scSetupTitle');
      dialog.innerHTML=`<header><h2 id="scSetupTitle">Scanner and Camera Setup</h2></header><main><span class="sc-select-label">Select scanner or camera:</span><div class="sc-device-pane"><div class="sc-group-label">Video Devices</div><div class="sc-device-list" role="listbox" aria-label="Video devices"></div></div><fieldset class="sc-device-selection"><legend>Device Selection</legend><label><input type="radio" name="scDevicePref" value="always"${prefs.alwaysUse!==false?' checked':''}> Always use selected device</label><label><input type="radio" name="scDevicePref" value="confirm"${prefs.alwaysUse===false?' checked':''}> Confirm device selection when acquiring image</label></fieldset></main><footer><button type="button" class="sc-help">Help</button><div class="sc-actions"><button type="button" class="sc-ok">OK</button><button type="button" class="sc-cancel">Cancel</button></div></footer>`;
      document.body.append(dialog);
      const list=dialog.querySelector('.sc-device-list');
      let selectedId=prefs.deviceId||'';
      const renderDevices=devices=>{
        list.replaceChildren();
        if(!devices.length){
          const empty=document.createElement('p');empty.className='sc-empty';empty.textContent='No video devices were found. Connect a camera or document scanner, then try again.';
          list.append(empty);selectedId='';return;
        }
        const initial=pickDefaultDevice(devices,prefs);
        selectedId=initial?.deviceId||devices[0].deviceId;
        for(const device of devices){
          const tile=document.createElement('button');
          tile.type='button';tile.className='sc-device-tile';tile.setAttribute('role','option');
          tile.dataset.deviceId=device.deviceId;tile.dataset.deviceLabel=device.label;
          tile.setAttribute('aria-selected',device.deviceId===selectedId?'true':'false');
          tile.innerHTML=`${CAMERA_ICON}<span class="sc-device-name"></span>`;
          tile.querySelector('.sc-device-name').textContent=device.label;
          tile.onclick=()=>{selectedId=device.deviceId;list.querySelectorAll('.sc-device-tile').forEach(node=>node.setAttribute('aria-selected',node===tile?'true':'false'));};
          list.append(tile);
        }
      };
      void listVideoDevices().then(renderDevices);
      const finish=value=>{if(!dialog.open)return;dialog.close();resolve(value);};
      dialog.querySelector('.sc-cancel').onclick=()=>finish(null);
      dialog.querySelector('.sc-help').onclick=()=>root.showHelp?.(true);
      dialog.querySelector('.sc-ok').onclick=()=>{
        if(!selectedId){root.alert?.('Select a scanner or camera.');return;}
        const tile=list.querySelector(`[data-device-id="${CSS.escape(selectedId)}"]`);
        const alwaysUse=dialog.querySelector('input[name="scDevicePref"]:checked')?.value!=='confirm';
        finish({deviceId:selectedId,deviceLabel:tile?.dataset.deviceLabel||'',alwaysUse});
      };
      bindDialog(dialog);
      dialog.showModal();
      dialog.querySelector('.sc-ok').focus();
    });
  }

  async function captureFromDevice(deviceId,deviceLabel){
    const stream=await root.navigator.mediaDevices.getUserMedia({video:deviceId?{deviceId:{exact:deviceId}}:true,audio:false});
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');
      dialog.className='scanner-camera-acquire';
      dialog.innerHTML=`<header><h2>Acquire Image</h2></header><main><video autoplay playsinline muted></video><p class="sc-acquire-hint">Position the item, then click Take Picture.</p></main><footer><div class="sc-actions"><button type="button" class="sc-shoot accent">Take Picture</button><button type="button" class="sc-cancel">Cancel</button></div></footer>`;
      document.body.append(dialog);
      const video=dialog.querySelector('video');
      video.srcObject=stream;
      const stop=()=>stream.getTracks().forEach(track=>track.stop());
      const finish=async value=>{
        stop();
        if(!dialog.open)return;
        dialog.close();
        resolve(value);
      };
      dialog.querySelector('.sc-cancel').onclick=()=>finish(null);
      dialog.querySelector('.sc-shoot').onclick=async()=>{
        try{
          if(!video.videoWidth){root.alert?.('The camera is not ready yet.');return;}
          const frame=document.createElement('canvas');
          frame.width=video.videoWidth;frame.height=video.videoHeight;
          frame.getContext('2d').drawImage(video,0,0);
          const image=new Image();
          image.src=frame.toDataURL('image/png');
          await image.decode();
          await finish({image,label:deviceLabel||'Camera capture'});
        }catch(error){
          root.alert?.('Could not capture the image: '+(error.message||error));
        }
      };
      bindDialog(dialog,stop);
      dialog.showModal();
      void video.play?.();
    });
  }

  async function openScannerCameraFlow(){
    if(typeof editing==='undefined'||!editing){
      root.alert?.('Open a label before inserting a picture.');
      return;
    }
    if(!root.navigator?.mediaDevices?.getUserMedia){
      root.alert?.('Camera capture is not available in this environment.');
      return;
    }
    let prefs=await readScannerPrefs();
    if(shouldShowDeviceSetup(prefs)){
      const setup=await openSetupModal(prefs);
      if(!setup)return;
      prefs={deviceId:setup.deviceId,deviceLabel:setup.deviceLabel,alwaysUse:setup.alwaysUse};
      await saveScannerPrefs({
        scannerCameraDeviceId:setup.deviceId,
        scannerCameraDeviceLabel:setup.deviceLabel,
        scannerCameraAlwaysUse:setup.alwaysUse
      });
    }
    let capture;
    try{
      capture=await captureFromDevice(prefs.deviceId,prefs.deviceLabel);
    }catch(error){
      root.alert?.('Could not open the camera: '+(error.message||error));
      return;
    }
    if(!capture?.image)return;
    try{
      pendingImageDropMm=null;
      await root.insertPictureFromDecodedImage?.(capture.image,{label:capture.label});
    }catch(error){
      root.setEditorStatus?.('err','Cannot import captured image: '+(error.message||error));
    }
  }

  const api={open:openScannerCameraFlow,shouldShowDeviceSetup,pickDefaultDevice,listVideoDevices,readScannerPrefs};
  root.PictureScannerCamera=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
