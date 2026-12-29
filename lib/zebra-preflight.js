'use strict';
const Barcode=require('../gui/barcode');
const ObjectData=require('../gui/object-data');
const {shouldPrintObject}=require('../gui/object-property-values');

function inspectRecord(template,data,{record=1,enabledIndices,offsetX=0,offsetY=0,scaleX=100,scaleY=100}={}){
  const dpm=(Number(template.dpi)||203)/25.4;
  const dots=value=>Math.round((Number(value)||0)*dpm);
  const width=dots(template.width_mm),height=dots(template.height_mm);
  const media=template.print_media||{};
  const area={x:dots(media.inset_left_mm),y:dots(media.inset_top_mm),
    right:width-dots(media.inset_right_mm),bottom:height-dots(media.inset_bottom_mm)};
  const boxes=[],symbols=[],warnings=[];
  const selected=enabledIndices&&new Set(enabledIndices);
  for(const [index,el] of template.elements.entries()){
    if(el.enabled===false||(selected&&!selected.has(index))||el.type==='rfid'||!shouldPrintObject(el,{mode:'print',values:data}))continue;
    const label=el.label||el.name||'Object '+(index+1);
    const prefix='Record '+record+' · '+label+': ';
    const x=dots((Number(el.x_mm)||0)+(Number(template.margin_mm?.left)||0));
    const y=dots((Number(el.y_mm)||0)+(Number(template.margin_mm?.top)||0));
    let w=dots(el.width_mm),h=dots(el.height_mm),quiet;
    const linear=['barcode128','code39','code93','ean13'].includes(el.type);
    if(linear||el.type==='qrcode'){
      const value=String(ObjectData.resolve(el,data,true)??'');
      if(!value.trim())continue;
      const problem=Barcode.dataProblem(el.type,value);
      if(problem)throw Error(prefix+problem);
      if(linear){
        const moduleDots=Number(el.module_width??2);
        if(!Number.isFinite(moduleDots)||moduleDots<1)throw Error(prefix+'The module width must be at least one printer dot.');
        w=Math.ceil(Barcode.widthModules(el.type,value)*moduleDots);
        h=dots(el.bar_height_mm||10);
        quiet=el.type==='ean13'?[11*moduleDots,7*moduleDots,0]:[10*moduleDots,10*moduleDots,0];
      }else{
        const matrix=data?.['$qlabel.sources']?.objects?.[el.id]?.matrix;
        let modules;
        try{
          const bytes=data?.['$qlabel.sources']?.objects?.[el.id]?.bytes;
          modules=matrix?.width||require('./source-matrix').encodeMatrix('qrcode',{text:value,bytes}).width;
        }catch(error){throw Error(prefix+error.message);}
        w=h=dots(el.width_mm||(el.magnification||4)*5);
        if(w<modules){
          warnings.push(prefix+'QR is enlarged to keep at least one printer dot per module.');
          w=h=modules;
        }
        const gap=Math.ceil(4*w/modules);
        quiet=[gap,gap,gap];
      }
    }else if(el.type==='text'){
      const text=String(ObjectData.resolve(el,data)??'');
      if(!text)continue;
      // The editor owns measured text ink. Only a fixed text frame has
      // reliable dimensions here without the font and text shaping engine.
      if(!el.text_fixed_width&&!el.text_wrap&&!el.text_auto_fit)continue;
      h=dots(el.text_box_height_mm||el.height_mm);
      w=dots(el.text_box_width_mm);
    }else if(el.type==='line'){
      w=Math.max(w,dots(el.thickness_mm||.3));
      h=Math.max(h,dots(el.thickness_mm||.3));
    }
    if(!(w>0&&h>0))continue;
    const angle=Number(el.rotation_deg||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const pivotX=Number.isFinite(el.rotation_pivot_x_mm)?dots(el.rotation_pivot_x_mm):w/2;
    const pivotY=Number.isFinite(el.rotation_pivot_y_mm)?dots(el.rotation_pivot_y_mm):h/2;
    const cx=x+pivotX+(w/2-pivotX)*c-(h/2-pivotY)*s;
    const cy=y+pivotY+(w/2-pivotX)*s+(h/2-pivotY)*c;
    function bounds(left=0,right=0,vertical=0){
      const dx=(right-left)/2,rx=(w+left+right)/2,ry=h/2+vertical;
      const mx=cx+dx*c,my=cy+dx*s;
      const halfX=rx*Math.abs(c)+ry*Math.abs(s),halfY=rx*Math.abs(s)+ry*Math.abs(c);
      const px=v=>Math.round(v*scaleX/100)+dots(offsetX);
      const py=v=>Math.round(v*scaleY/100)+dots(offsetY);
      let x1=px(mx-halfX),x2=px(mx+halfX),y1=py(my-halfY),y2=py(my+halfY);
      const inverted=template.print_orientation==='inverted';
      if(!!template.mirror!==inverted)[x1,x2]=[width-x2,width-x1];
      if(inverted)[y1,y2]=[height-y2,height-y1];
      return {x:x1,y:y1,right:x2,bottom:y2};
    }
    const box={...bounds(),label,index,prefix};
    boxes.push(box);
    if(quiet)symbols.push({...box,zone:bounds(...quiet)});
  }
  const outside=b=>b.x<area.x||b.y<area.y||b.right>area.right||b.bottom>area.bottom;
  for(const box of boxes){
    if(outside(box))warnings.push(box.prefix+'outside the printable area.');
    if(warnings.length>=8)return warnings;
  }
  for(const symbol of symbols){
    const zone=symbol.zone;
    if(outside(zone)&&!outside(symbol))warnings.push(symbol.prefix+'quiet zone crosses the printable edge.');
    const conflict=boxes.find(b=>b.index!==symbol.index&&b.x<zone.right&&b.right>zone.x&&b.y<zone.bottom&&b.bottom>zone.y);
    if(conflict)warnings.push(symbol.prefix+'quiet zone overlaps '+conflict.label+'.');
    if(warnings.length>=8)break;
  }
  return warnings;
}
module.exports={inspectRecord};
