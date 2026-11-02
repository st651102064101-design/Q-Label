(function(root){
  'use strict';
  const marks={};
  function mark(name){marks[name]=performance.now();return marks[name];}
  function snapshot(){return {...marks};}
  const flights=new Map();
  function loadScript(file){
    if(flights.has(file))return flights.get(file);
    const task=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=file;script.onload=resolve;script.onerror=()=>{flights.delete(file);script.remove();reject(Error('Could not load '+file));};document.body.append(script);});
    flights.set(file,task);return task;
  }
  mark('renderer-start');
  root.QLabelStartup={mark,snapshot,loadScript,afterPaint:()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))};
})(window);
