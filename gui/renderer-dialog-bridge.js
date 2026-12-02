'use strict';

// Main-process operations must wait for the same in-app dialog as the renderer.
// If the requesting window is gone or its dialog is unavailable, fail closed.
module.exports=async function requestRendererDialog(sender,options){
  if(!sender||sender.isDestroyed?.()||typeof sender.executeJavaScript!=='function')return false;
  try{
    return (await sender.executeJavaScript(`typeof window.confirmAction === 'function' ? window.confirmAction(${JSON.stringify(options)}) : false`))===true;
  }catch(error){console.warn('Could not show the in-app dialog:',error.message||error);return false;}
};
