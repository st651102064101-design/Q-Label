(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ObjectData=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const types=()=>typeof require==='function'?require('./source-types'):globalThis.SourceTypes;
  // Why a barcode or an RFID tag cannot hold this text, or ''.
  function dataProblem(element,text){
    if(element.type!=='rfid')return (typeof require==='function'?require('./barcode'):globalThis.Barcode).objectDataProblem(element,text);
    try{(typeof require==='function'?require('./rfid-encoder'):globalThis.RfidEncoder).zpl(element,text);return '';}catch(error){return error.message;}
  }
  const isNumber=text=>types().plainNumber(text)!==null;
  function resolve(element,data={},strict=false){
    if(Array.isArray(element.dataSourceRefs)){
      const evaluated=data['$qlabel.sources'],value=evaluated?.objects?.[element.id];
      if(value)return value.text;
      if(strict)throw Error(evaluated?.diagnostics?.find(d=>d.objectId===element.id)?.message||'Object data sources have not been evaluated');
      // The editor draws before source evaluation finishes. A stored sample keeps
      // line breaks and separators visible instead of an empty placeholder.
      return String(element.barcode_spec?.text??element.text??'');
    }
    // With second forms of Excel cells the evaluator has chosen the right one.
    const evaluated=data['$qlabel.stored']&&data['$qlabel.sources']?.objects?.[element.id];if(evaluated)return evaluated.text;
    // A text shows what is seen in Excel. A barcode takes the digits, or the value of version 0.2046 when it cannot hold them.
    const forms=data['$qlabel.forms'],read=form=>{let text=String(element.barcode_spec?.text??element.text??'').replace(/\{\{\s*([\w.\-]+)\s*\}\}/g,(_,name)=>String(forms?.[form]?.[name]??data[name]??''));if(element.data_transform==='upper')text=text.toUpperCase();if(element.data_transform==='lower')text=text.toLowerCase();if(element.data_transform==='trim')text=text.trim();return text;};
    const whole=text=>String(element.data_prefix||'')+text+String(element.data_suffix||''),coded=!!forms&&!types().showsText(element),text=read(coded?'code':'text');
    if(strict&&element.data_type==='number'&&text!==''&&!isNumber(text)&&!(forms&&isNumber(read('value'))))throw Error('Object data must be numeric.');
    if(coded&&dataProblem(element,whole(text))){const was=whole(read('was'));if(was.trim()&&!dataProblem(element,was))return was;}
    return whole(text);
  }
  function humanReadable(element,data={},strict=false){return data['$qlabel.sources']?.objects?.[element.id]?.hriText??resolve(element,data,strict);}
  function encodingText(element,data={},strict=false){return data['$qlabel.sources']?.objects?.[element.id]?.encodingText??resolve(element,data,strict);}
  // design: the drawing is the design view or a page thumbnail, not something that is printed or saved.
  function artwork(element,data={},strict=false,design=false){
    const image=data['$qlabel.sources']?.objects?.[element.id]?.artwork;if(image){
      const result={...element,...image},offset=image.artwork_offset_mm;
      if(offset){result.x_mm=Number(element.x_mm??element.x??0)+offset.x;result.y_mm=Number(element.y_mm??element.y??0)+offset.y;}
      return result;
    }
    if(element.source_picture&&Array.isArray(element.dataSourceRefs)){
      if(strict)throw Error('Picture artwork requires prepared data source input');
      return {...element,bitmap_width:1,bitmap_height:1,bitmap_hex:'00',color_image_data:undefined};
    }
    if(element.barcode_spec&&Array.isArray(element.dataSourceRefs)){
      if(strict)throw Error('Barcode artwork requires prepared data source input');
      // A label that is filled in at print time has no value yet: the design keeps the bars it has. Everything else, and a value that cannot be
      // encoded, leaves an empty place of the same size. A picture of another shape would be stretched over the objects below.
      if(design&&!data['$qlabel.sources']?.diagnostics?.some(d=>d.objectId===element.id))return element;
      return {...element,bitmap_hex:'0'.repeat(String(element.bitmap_hex||'00').length),barcode_bars:null,barcode_display_text:''};
    }
    return element;
  }
  return {resolve,dataProblem,humanReadable,encodingText,artwork};
});
