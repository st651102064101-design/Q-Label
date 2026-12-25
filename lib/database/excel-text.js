'use strict';
// The text of an Excel cell as the person sees it in Excel: the stored value and the number format of the cell in, text out.
// SheetJS can format numbers too, but it rounds the binary value (1.005 with 0.00 becomes 1.00), writes $ for [$-409] and throws at unquoted
// Thai letters. What cannot be shown exactly here gives the plain value in full, never another text and never an error.
const XLSX=require('xlsx');
const {databaseDateText}=require('../database-date-text');
const PARTS=/"([^"]*)"|\\([^])|_([^])|\*([^])|\[([^\]]*)\]|((?:#(?:\\? |" "))?\?{1,3}\/(?:\?{1,3}|[1-9]\d{0,2}))|(General|E[+-]|AM\/PM|A\/P|([ymdhsbge])\8*)|[^]/giu;
const isDigit=part=>part?.kind==='digit',two=n=>String(n).padStart(2,'0');
// The digits that a locale asks for, as in [$-D07041E] or [$-th-TH,D07]: D is Thai digits, 0 and 1 are 0-9.
function numerals(locale){const style=locale.split(',')[1];return style!=null?parseInt(style,16)>>8:/^[0-9a-f]+$/i.test(locale)?parseInt(locale,16)>>>24:0;}
function readBracket(text,section,add){
  const condition=/^(<=|>=|<>|<|>|=)(-?\d*\.?\d+)$/.exec(text),symbol=/^\$([^-]*)-?(.*)$/.exec(text);
  if(condition)section.when={sign:condition[1],than:Number(condition[2])};
  else if(symbol){if(symbol[1])add('text',symbol[1]);if(numerals(symbol[2])>1||/^(F400|x-systime)$/i.test(symbol[2]))add('unknown');} // F400 is the time as this PC writes it
  else if(/^(h+|m+|s+)$/i.test(text))add('date','['+text.toLowerCase()+']');
  else if(!/^(black|blue|cyan|green|magenta|red|white|yellow|color ?\d+)$/i.test(text))add('unknown');
}
// The sections of a format code (positive;negative;zero;text) as lists of parts {kind,text}. "unknown" is a part that Excel shows in a way that is not known here.
function parse(code){
  const sections=[{parts:[]}];
  for(const [all,quoted,escaped,gap,fill,bracket,fraction,word]of code.matchAll(PARTS)){
    const section=sections.at(-1),last=section.parts.at(-1),add=(kind,text=all)=>section.parts.push({kind,text});
    if(quoted!=null||escaped!=null)add('text',quoted??escaped);
    else if(gap!=null)section.parts.push({kind:'text',text:' ',gap:true});
    else if(fill!=null){if(fill!==' ')add('unknown');} // * repeats a character up to the width of the column
    else if(bracket!=null)readBracket(bracket,section,add);
    else if(fraction)add('fraction',fraction.replace(/[\\"]/g,''));
    else if(/^general$/i.test(all))add('general');
    else if(/^E[+-]$/.test(all))add('exponent');
    else if(/^e[+-]$/.test(all)){add('date','e');add('text',all[1]);} // a small e is a year
    else if(word)add('date',word.toLowerCase());
    else if(all===';')sections.push({parts:[]});
    else if(all==='0'&&last?.kind==='split')last.text+='0'; // ss.000
    else if('0#?'.includes(all))add('digit');
    else if(all==='.'&&last?.kind==='date'&&/^\[?s/.test(last.text))add('split');
    else if('.,%/@'.includes(all))add(all);
    else if(/[\s$+():!^&'~{}<>=-]/.test(all))add('text');
    else add(all>'\x7f'?'loose':'unknown'); // 0 บาท: text beside digits, but a Thai letter alone can stand for a day or an hour
  }
  for(const section of sections){
    // m is the minute after an hour or before a second, else the month.
    const marks=section.parts.filter(part=>part.kind==='date');
    marks.forEach((part,i)=>{if(/^[hsa[]/.test(part.text)||/^mm?$/.test(part.text)&&(/^\[?h/.test(marks[i-1]?.text)||/^\[?s/.test(marks[i+1]?.text)))part.kind='time';});
    section.number=section.parts.some(isDigit)?numberPlan(section.parts):null;
  }
  return sections;
}
// The places before and after the decimal point, and the powers of ten by which % and the commas after the last digit move the value.
function numberPlan(parts){
  const plan={whole:[],decimals:[],tail:[],shift:0};let region='whole';
  for(let i=0;i<parts.length;i++){
    const part=parts[i];
    if(part.kind==='text'||part.kind==='loose'||isDigit(part)&&region!=='tail')plan[region].push(part);
    else if(part.kind==='%'&&!plan.percent){plan.percent=true;plan.shift+=2;plan[region].push(part);}
    else if(part.kind===','&&(isDigit(parts[i-1])||parts[i-1]?.kind===',')){
      if(!isDigit(parts.slice(i+1).find(({kind})=>kind==='digit'||kind==='.'||kind==='exponent')))plan.shift-=3;else if(region==='whole')plan.group=true;else return null;
    }else if(part.kind==='.'&&region==='whole'){region='decimals';plan.point=true;}
    else if(part.kind==='exponent'&&region!=='tail'){let zeros=0;while(isDigit(parts[i+1])&&parts[i+1].text==='0'){zeros++;i++;}if(!zeros)return null;plan.power={sign:part.text[1],zeros};region='tail';}
    else return null;
  }
  return plan.power&&(plan.shift||plan.percent||plan.group||!/^(0|##0)$/.test(plan.whole.filter(isDigit).map(part=>part.text).join('')))?null:plan;
}
// Excel shows at most 15 digits of a number: 0.1+0.2 is 300000000000000 with the power -15. A whole number that is exact here keeps all of them,
// because a program can write serial numbers of 16 digits as numbers, and ten different ones must not become two.
function decimal(value,exact){if(exact&&Number.isSafeInteger(value))return [BigInt(value),0];const [digits,power]=value.toExponential(14).split('e');return [BigInt(digits.replace('.','')),Number(power)-14];}
function shifted(digits,power){if(power>=0)return digits*10n**BigInt(power);const unit=10n**BigInt(-power);return (digits+unit/2n)/unit;}
function plainText(value){
  if(!Number.isFinite(value)||Number.isSafeInteger(value))return String(value);
  const [digits,power]=decimal(Math.abs(value)),sign=value<0?'-':'';if(power>=0)return sign+shifted(digits,power);
  const text=String(digits).padStart(1-power,'0'),decimals=text.slice(power).replace(/0+$/,'');return sign+text.slice(0,power)+(decimals&&'.'+decimals);
}
function numberText(plan,value){
  const [digits,power]=decimal(value,!plan.power),places=plan.decimals.filter(isDigit).length,step=plan.whole.filter(isDigit).length;
  if(plan.power&&!digits&&step>1)return; // zero with ##0.0E+0
  let exponent=0,number=shifted(digits,power+plan.shift+places);
  if(plan.power&&digits){exponent=Math.floor((power+14)/step)*step;number=shifted(digits,power+places-exponent);if(String(number).length>step+places){exponent+=step;number=shifted(digits,power+places-exponent);}}
  const all=String(number).padStart(places,'0'),decimals=all.slice(all.length-places),used=decimals.replace(/0+$/,'').length;
  let rest=all.slice(0,all.length-places).replace(/^0$/,''),before='',after='',count=0,place=0;
  // The last digit goes to the last place and what is left to the first one; text between the places stays where it is.
  const first=plan.whole.findIndex(isDigit),zero=plan.whole.findIndex(part=>isDigit(part)&&part.text==='0'),forced=plan.decimals.filter(isDigit).map(part=>part.text).lastIndexOf('0');
  for(let i=plan.whole.length-1;i>=0;i--){
    const part=plan.whole[i];if(!isDigit(part)){before=part.text+before;continue;}
    if(!rest&&part.text!=='0'&&zero>=0&&zero<i)return; // too few digits for 0##-###-####
    const shown=(i===first?rest:rest.slice(-1))||{'0':'0','?':' ','#':''}[part.text];rest=i===first?'':rest.slice(0,-1);
    for(const digit of [...shown].reverse()){if(plan.group&&count&&count%3===0)before=(digit===' '?' ':',')+before;before=digit+before;count++;}
  }
  for(const part of plan.decimals){
    if(!isDigit(part)){after+=part.text;continue;}
    if(place<used||part.text==='0')after+=decimals[place];else if(place<forced)return;else if(part.text==='?')after+=' ';
    place++;
  }
  if(plan.power)after+='E'+(exponent<0?'-':plan.power.sign.replace('-',''))+String(Math.abs(exponent)).padStart(plan.power.zeros,'0')+plan.tail.map(part=>part.text).join('');
  return before+(first<0?rest:'')+(plan.point?'.':'')+after;
}
function clockText(parts,value){
  const places=(parts.find(part=>part.kind==='split')?.text.length??1)-1,unit=10**places,ticks=Math.round(value*86400*unit),seconds=Math.floor(ticks/unit),hours=Math.floor(seconds/3600);
  const half=parts.some(part=>part.kind==='time'&&part.text[0]==='a');let shown='';
  for(const {kind,text}of parts){
    if(kind==='text'||kind==='loose'||kind==='.'||kind===','||kind==='/')shown+=text;
    else if(kind==='split')shown+='.'+(places?String(ticks%unit).padStart(places,'0'):'');
    else if(kind!=='time')return;
    else if(text[0]==='a')shown+=(hours%24<12?'AM':'PM').slice(0,text==='a/p'?1:2);
    else if(text[0]==='[')shown+=String({h:hours,m:Math.floor(seconds/60),s:seconds}[text[1]]).padStart(text.length-2,'0');
    else shown+=String({h:half?hours%12||12:hours%24,m:Math.floor(seconds/60)%60,s:seconds%60}[text[0]]).padStart(Math.min(text.length,2),'0');
  }
  return shown;
}
const longTime=parse('[hh]:mm:ss')[0].parts;
// A date is written 2026-01-02 whatever the order in its format, because a Date object on a label reads 02/01/2026 as 1 February. The rest is as in Excel: a format without
// a time gives the date alone, one without a date the clock alone, also for a full date and for a time past midnight (22:00 + 4 hours is 1.08 and shows 02:00).
function dateText(parts,value,date1904){
  const shift=date1904?1462:0,has=kind=>parts.some(part=>part.kind===kind),span=parts.some(part=>part.kind==='time'&&part.text[0]==='[');if(value<0||value+shift>2958465)return;
  const whole=Math.round(value*86400)/86400; // 13:44:59.6 is 13:45:00
  if(!has('date'))return clockText(parts,value)??clockText(longTime,span?whole:whole%1);
  if(whole<1&&!date1904&&has('time'))return clockText(longTime,whole);
  const {y,m,d,H,M,S}=XLSX.SSF.parse_date_code((has('time')?whole:value)+shift),time=has('time')?two(H)+':'+two(M)+':'+two(S):'00:00:00';return y+'-'+two(m)+'-'+two(d)+(time==='00:00:00'?'':' '+time);
}
const met=({sign,than},value)=>({'<':value<than,'>':value>than,'=':value===than,'<=':value<=than,'>=':value>=than,'<>':value!==than})[sign];
// A negative number in a section chosen by a condition is shown without its sign when the section writes a minus itself or is for negative numbers only:
// -0.05 is -5.0% with [>=0]0.0%;[Red]-0.0%.
function ownSign(section,before){
  const digit=section.parts.findIndex(part=>part.kind==='digit'||part.kind==='general');
  return section.parts.slice(0,digit).some(part=>part.text==='-')||/^[<=]/.test(section.when?.sign)&&section.when.sign!=='<>'&&(section.when.than<0||section.when.than===0&&section.when.sign!=='=')||before.some(({when})=>/^>/.test(when?.sign)&&when.than<=0);
}
const formats=new Map();
function sectionsOf(code){
  let sections=formats.get(code);if(!sections){if(formats.size>999)formats.clear();formats.set(code,sections=parse(code==='mmss.0'?'mm:ss.0':code));} // the built-in number 47 is mm:ss.0 in Excel
  return sections;
}
const isDate=({parts})=>parts.some(part=>part.kind==='date'||part.kind==='time')&&!parts.some(isDigit);
// Whether the number in a cell with this format is a date, a time or a duration
const isDateFormat=code=>!!code&&sectionsOf(code).some(isDate);
// 1.5 is 1 1/2 with # ?/? and 3/2 with ?/?. SheetJS does not know ?/8, eighths without a place for the whole part.
function fractionText(code,value){
  const parts=/^\?+\/(\d+)$/.exec(code);return parts?Math.round(value*parts[1])+'/'+parts[1]:XLSX.SSF.format(code,value).trim().replace(/ +/g,' ');
}
// undefined when the format cannot be shown exactly
function formattedText(value,code,date1904){
  let sections=sectionsOf(code),section,sign='';
  if(sections.length>4)return;
  if(sections.length===4||sections.at(-1).parts.some(part=>part.kind==='@'))sections=sections.slice(0,-1); // the last one is for text
  if(sections.some(({when})=>when)){
    const others=sections.filter(({when})=>!when);if(others.length>1||others[0]&&others[0]!==sections.at(-1))return;
    section=sections.find(({when})=>when&&met(when,value))??others[0];if(value<0&&!(section&&sections.length>1&&ownSign(section,sections.slice(0,sections.indexOf(section)))))return;
  }else{section=sections[value<0?1:value===0?2:0]??sections[0];if(value<0&&sections.length===1)sign='-';}
  const parts=section?.parts;if(!parts||!parts.length&&(sections.length===1||sections.length===2&&value<0))return;
  const has=kind=>parts.some(part=>part.kind===kind),only=(...kinds)=>parts.every(part=>kinds.includes(part.kind)),size=Math.abs(value),join=(kind,show)=>parts.map(part=>part.kind===kind?show(part.text):part.text).join('');let text;
  if(isDate(section))text=dateText(parts,value,date1904);
  else if(section.number)text=numberText(section.number,size);
  else if(only('text')&&!sign)text=join();
  else if(only('text','loose','general')&&has('general'))text=join('general',()=>plainText(size));
  else if(only('text','loose','fraction')&&has('fraction')&&size<1e15)text=join('fraction',code=>fractionText(code,size));
  return text==null?undefined:sign+text.trim();
}
// The text part of a format is the fourth section, or the last one when it holds @: "LOT "@ makes LOT A1 of A1, and ;;; hides it.
// The padding of _ around it is left out, because a barcode would hold it. undefined when the format has no text part that is known here.
function formattedWords(value,code){
  const sections=sectionsOf(code),parts=(sections[3]??sections.at(-1)).parts,from=parts.findIndex(part=>!part.gap),to=parts.findLastIndex(part=>!part.gap)+1;
  if(sections.length>4||sections.length<4&&!parts.some(part=>part.kind==='@')||!parts.every(part=>['@','general','text','loose'].includes(part.kind)))return;
  return parts.slice(Math.max(from,0),to).map(part=>part.kind==='@'||part.kind==='general'?value:part.text).join('');
}
function excelText(value,format,date1904=false){
  if(typeof value==='boolean')return value?'TRUE':'FALSE';
  if(value instanceof Date)return databaseDateText(value); // from ExcelJS, when the format is not known
  if(typeof value!=='number'){value=String(value);return value&&format&&format!=='General'&&format!=='@'?formattedWords(value,format)??value:value;}
  let text;if(format&&format!=='General'&&Number.isFinite(value))try{text=formattedText(value,format,date1904);}catch{} // one odd format must not refuse the whole file
  return text??plainText(value);
}
// The value that version 0.2046 gave a label for a number or TRUE of an .xlsx file. dated: it took the cell for a date, a time or a duration.
function storedText(value,dated,date1904=false){return dated?databaseDateText(new Date(Math.round((value-25569+(date1904?1462:0))*86400)*1000)):String(value);}
module.exports={excelText,storedText,isDateFormat};
