(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./number-format'));else root.SourceTypes=factory(root.NumberSourceFormat);})(typeof globalThis!=='undefined'?globalThis:this,function(NumberFormat){
  'use strict';
  const kinds=['text','date','time','number','currency','percentage','fraction','binary','picture'];
  const nativeNumberCultures={
    'en-US':{decimal:'.',group:',',currency:'$'},
    'nl-NL':{decimal:',',group:'.',currency:'€'},
    'fr-FR':{decimal:',',group:'\u202f',currency:'€'}
  };
  function nativeDecimalInput(value,culture){
    let input=String(value??'').replace(/ /g,'').replace(/^[\t\r\n]+|[\t\r\n]+$/g,'');
    if(!input||input.length>4096)return null;
    let negative=false,sign=false,currency=false;
    const parenthesized=input.startsWith('(')&&input.endsWith(')');
    if(parenthesized){negative=true;input=input.slice(1,-1);}
    for(let index=0;index<4;index++){
      if(input.startsWith(culture.currency)||input.endsWith(culture.currency)){
        if(currency)return null;currency=true;input=input.startsWith(culture.currency)?input.slice(culture.currency.length):input.slice(0,-culture.currency.length);continue;
      }
      if(/^[+-]/.test(input)||/[+-]$/.test(input)){
        if(sign||parenthesized)return null;sign=true;const leading=/^[+-]/.test(input);negative=(leading?input[0]:input.at(-1))==='-';input=leading?input.slice(1):input.slice(0,-1);continue;
      }
      break;
    }
    const exponentMatch=/^([^eE]+)(?:[eE]([+-]?\d+))?$/.exec(input);if(!exponentMatch)return null;
    const exponent=Number(exponentMatch[2]||0);if(!Number.isSafeInteger(exponent)||Math.abs(exponent)>1000)return null;
    const parts=exponentMatch[1].split(culture.decimal);if(parts.length>2)return null;
    const integer=parts[0],fraction=parts[1]||'';
    if(integer&&(!/^[0-9]/.test(integer)||Array.from(integer).some(c=>!/[0-9]/.test(c)&&c!==culture.group)))return null;
    if(!/^\d*$/.test(fraction))return null;
    const whole=integer.split(culture.group).join('');if(!whole&&!fraction)return null;
    let scale=fraction.length-exponent,amount=BigInt((whole+fraction).replace(/^0+/,'')||'0');
    if(scale<0){amount*=10n**BigInt(-scale);scale=0;}
    const maximum=79228162514264337593543950335n;
    // Decimal parsing rounds to fit its 96-bit coefficient before presentation.
    let discard=Math.max(0,scale-28);
    for(;;){
      const divisor=10n**BigInt(discard),quotient=amount/divisor,remainder=amount%divisor;
      const rounded=quotient+(remainder*2n>divisor||(remainder*2n===divisor&&quotient%2n===1n)?1n:0n);
      if(rounded<=maximum){amount=rounded;scale-=discard;break;}
      if(discard>=scale)return null;discard++;
    }
    const digits=amount.toString().padStart(scale+1,'0'),canonical=(negative&&amount!==0n?'-':'')+(scale?digits.slice(0,-scale)+'.'+digits.slice(-scale):digits);
    return canonical;
  }
  function nativeNumber(value,config){
    const native=config.nativeNumber;
    if(native.profile!=='BarTender12.1.0-decimal'||!nativeNumberCultures[native.locale]||!nativeNumberCultures[native.inputLocale])throw Error('Unsupported native number profile or culture');
    const decimals=Number(config.decimals??2),mode=config.precisionMode||'fixed',pattern=Number(config.negativePattern??0);
    if(!Number.isInteger(decimals)||decimals<0||decimals>30||!['fixed','limit','maximum'].includes(mode)||!Number.isInteger(pattern)||pattern<0||pattern>4)throw Error('Unsupported native number precision or pattern');
    const culture=nativeNumberCultures[native.locale];
    let canonical=nativeDecimalInput(value,culture);
    if(canonical==null&&native.inputLocale!==native.locale)canonical=nativeDecimalInput(value,nativeNumberCultures[native.inputLocale]);
    if(canonical==null)return {kind:'number',value:null,text:'',nativeInvalidNumber:true};
    const formatted=NumberFormat.format(canonical,{locale:'en-US',decimals,precisionMode:mode,negativePattern:pattern,grouping:config.grouping!==false,leadingZero:config.leadingZero!==false});
    return {kind:'number',value:Number(canonical),decimalText:canonical,text:formatted.replace(/[,.]/g,separator=>separator===','?culture.group:culture.decimal)};
  }
  // Current ISO 4217 codes only, in capitals: 25 PCS is not money. KGS is left out, on a label it means kilograms.
  let currencies;
  const currencyCode=code=>(currencies||=new Set(Intl.supportedValuesOf('currency').filter(code=>code!=='KGS'))).has(code);
  // A number as people and Excel write it (1,500  (฿1,250.50)  THB 90.00  15%  1 1/2) as plain digits, or null. It returns text, because a Number would lose digits; a percent sign moves the exponent, because dividing by 100 would round.
  function plainNumber(value){
    let text=String(value),sign='',currency=false,percent=false,match;
    if(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text))return text;
    if(text.length>400)return null; // The patterns below are slow on a long text, and no number is that long.
    for(;;){
      if(!sign&&(match=/^\((.*)\)$/.exec(text))){sign='-';text=match[1];}
      else if(!sign&&(match=/^([+-])(.*)$/.exec(text)||/^(.*)([+-])$/.exec(text))){const leading=/^[+-]/.test(text);sign=match[leading?1:2];text=match[leading?2:1];}
      else if(!currency&&!percent&&((match=/^(\p{Sc}|บาท|[A-Z]{3})[ \u00a0\u202f]*(.*)$/u.exec(text))||(match=/^(.*?)[ \u00a0\u202f]*(\p{Sc}|บาท|[A-Z]{3})$/u.exec(text)))){
        const leading=/^(?:\p{Sc}|บาท|[A-Z])/u.test(text),unit=match[leading?1:2];if(/^[A-Z]/.test(unit)&&!currencyCode(unit))return null;currency=true;text=match[leading?2:1];
      }
      else if(!currency&&!percent&&(match=/^(.*?)[ \u00a0\u202f]*%$/.exec(text))){percent=true;text=match[1];}
      else break;
    }
    if(!(match=/^((?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?$/.exec(text))){
      const mixed=/^(\d+|\d{1,3}(?:,\d{3})+)[ \u00a0\u202f](\d+)\/(\d+)$/.exec(text);if(!mixed)return null;
      const [whole,numerator,denominator]=mixed.slice(1).map(part=>Number(part.replaceAll(',','')));if(numerator>=denominator||!Number.isSafeInteger(whole*denominator+numerator))return null;
      match=[,String((whole*denominator+numerator)/denominator)];
    }
    const exponent=Number(match[2]||0)-(percent?2:0);return (sign==='-'?'-':'')+match[1].replaceAll(',','')+(exponent?'e'+exponent:'');
  }
  function numberText(value,config){
    let text=String(value).trim();
    if(config.inputLocale){const parts=new Intl.NumberFormat(config.inputLocale).formatToParts(12345.6),group=parts.find(p=>p.type==='group')?.value,decimal=parts.find(p=>p.type==='decimal')?.value;if(group)text=text.split(group).join('');if(decimal&&decimal!=='.')text=text.replace(decimal,'.');}
    text=plainNumber(text);if(text===null)throw Error('Enter a valid number');return text;
  }
  function numeric(value,config){
    if(typeof value==='number'){if(!Number.isFinite(value))throw Error('Enter a finite number');return value;}
    const result=Number(numberText(value,config));if(!Number.isFinite(result))throw Error('Enter a finite number');return result;
  }
  function roman(number){
    if(!Number.isInteger(number)||number<0||number>3999)throw Error('Roman numerals require an integer from 0 to 3999');
    if(number===0)return 'N';let result='';for(const [value,letters]of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(number>=value){number-=value;result+=letters;}return result;
  }
  function gcd(a,b){while(b){[a,b]=[b,a%b];}return a;}
  function fraction(number,config){
    if(config.precision&&config.precision!=='custom'){
      const fixed={halves:[2],quarters:[4],eighths:[8],sixteenths:[16],tenths:[10],hundredths:[100],'reduced-quarters':[1,2,4],'reduced-eighths':[1,2,4,8],'reduced-sixteenths':[1,2,4,8,16]},limits={'up-to-1':9,'up-to-2':99,'up-to-3':999};
      const candidates=fixed[config.precision]||(limits[config.precision]?Array.from({length:limits[config.precision]},(_,i)=>i+1):null);if(!candidates)throw Error('Unknown fraction precision');
      const magnitude=Math.abs(number),whole=config.improper?0:Math.floor(magnitude),part=magnitude-whole;let numerator=0,denominator=1,error=1;
      for(const candidate of candidates){const n=Math.floor(part*candidate+0.5),distance=Math.abs(n/candidate-part);if(distance<error){numerator=n;denominator=candidate;error=distance;if(distance<0.0001)break;}}
      let text=number<0?'-':'';if(whole)text+=whole;if(numerator){if(text)text+=' ';const pair=denominator===1?String(numerator):numerator+'/'+denominator;const symbols={'1/2':'½','1/4':'¼','3/4':'¾','1/3':'⅓','2/3':'⅔','1/5':'⅕','2/5':'⅖','3/5':'⅗','4/5':'⅘','1/6':'⅙','5/6':'⅚','1/8':'⅛','3/8':'⅜','5/8':'⅝','7/8':'⅞'};text+=config.composite&&symbols[pair]||pair;}return text||'0';
    }
    const precision={quarters:4,'up-to-3':999,custom:config.denominator??1000};if(config.precision&&!Object.prototype.hasOwnProperty.call(precision,config.precision))throw Error('Unknown fraction precision');
    const denominator=Number(config.precision?precision[config.precision]:config.denominator??1000);if(!Number.isInteger(denominator)||denominator<1||denominator>1000000)throw Error('Fraction denominator must be between 1 and 1000000');
    let numerator=Math.round(Math.abs(number)*denominator),divisor=gcd(numerator,denominator),n=numerator/divisor,d=denominator/divisor;
    const sign=number<0?'-':'';if(d===1)return sign+String(n);
    const whole=config.improper?0:Math.floor(n/d);if(whole)n%=d;
    const symbol=config.composite?({'1/2':'½','1/4':'¼','3/4':'¾','1/3':'⅓','2/3':'⅔','1/8':'⅛','3/8':'⅜','5/8':'⅝','7/8':'⅞'})[n+'/'+d]:null;
    return sign+(whole?whole+(symbol?'':' '):'')+(symbol||n+'/'+d);
  }
  function clockParts(value){
    const match=/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[ \u00a0\u202f]?([AP])M)?$/i.exec(String(value).trim());if(!match)return null;
    let hour=+match[1];const minute=+match[2],second=+(match[3]||0);
    if(minute>59||second>59||(match[4]?hour<1||hour>12:hour>23))return null;if(match[4])hour=hour%12+(/p/i.test(match[4])?12:0);
    return [hour,minute,second];
  }
  // A clock time that somebody typed (8:30, 1:45 PM) as a time is stored in an Excel cell; null for another text.
  const clockStamp=value=>{const clock=clockParts(value);return clock&&'1899-12-30 '+clock.map(part=>String(part).padStart(2,'0')).join(':');};
  // The stored time of a cell and the clock time it is compared with, as two texts in the order of time; null when one of them is something else.
  // Midnight and a whole day (24:00) are stored without a time, so there the text that is seen has to be a time.
  function clockPair(typed,...forms){
    const seen=forms.some(form=>/^\d+(?::\d\d)+(?:[.,]\d+)?(?:[ \u00a0\u202f]?[AP]M)?$|^\d+[ \u00a0\u202f]?[AP]M$/i.test(form)),stored=forms.map(form=>/^(?:1899-12-3[01]|1900-\d\d-\d\d)( \d\d:\d\d:\d\d)?$/.exec(form)).find(match=>match&&(match[1]||seen)),cell=stored&&stored[0]+(stored[1]?'':' 00:00:00'),stamp=cell&&clockStamp(typed);return stamp?[cell,stamp]:null;
  }
  // An Excel cell has two forms: the text that is seen (1,251) and the value that is stored in it (1250.5). Version 0.2046 gave a label the stored one of an .xlsx file
  // and the seen one of an .xls file (asShown), so labels made with it calculate and choose records by that one.
  const isPlain=text=>text!==''&&String(Number(text))===text;
  // text: what is printed. was: what version 0.2046 gave, for scripts, rules and filters. also: the other one, which helps where the first decides nothing.
  // value: what a number, a date or a time is read from. code: the data of a barcode.
  function cellForm(form,text,stored,asShown){
    if(stored==null||form==='text')return text;
    if(form==='code')return asShown?text:barcodeText(text,stored);
    if(form==='value')return asShown&&text!==''&&Number.isFinite(Number(text))?text:stored;
    return (form==='was')===!!asShown?text:stored;
  }
  // A barcode gets the digits that are seen, without the signs that are only there for reading: 1,500 is 1500 and 00001 stays 00001. LOT-0001, 25 kg and 15% stay as they are seen.
  function barcodeText(text,stored){
    const digits=text.replace(/\D/g,''),bare=digits.replace(/^0+/,'');
    if(/^-?\d+$/.test(stored)&&/^[\d\s.,()/-]+$/.test(text)&&bare===stored.replace(/^-|^0$/g,'')&&(bare||!text.includes('.')))return (stored[0]==='-'?'-':'')+(digits||stored);
    return isPlain(stored)&&/^[\d.,()-]+$/.test(text)?plainNumber(text)??text:text;
  }
  // Whether a value that somebody typed in a filter or a rule is the one of the cell. A plain number means the stored number: 2 is not the 1.5 that is seen as 2.
  // An empty value means an empty cell, not a number that the format hides.
  function sameCell(typed,was,also=was,fold=String){
    typed=fold(typed);return fold(was)===typed||typed!==''&&fold(also)===typed&&!(isPlain(typed)&&isPlain(was));
  }
  // What a rule on the label compares: the text that is seen and the two forms of the cell, or one value for all three.
  function ruleCell(value){
    const text=value==null?'':String(value);return {text,was:text,also:text};
  }
  // The number of a cell and the one that somebody typed, for a cell with two forms also as 1,500 or 15%; null when one of them is no number. read is what the rule takes for a number.
  function cellNumbers(typed,cell,read){
    const number=[cell.was,cell.also].map(read).find(form=>!Number.isNaN(form)),plain=cell.was!==cell.also&&Number.isNaN(read(typed))?plainNumber(typed):null,wanted=plain===null?read(typed):Number(plain);
    return number===undefined||Number.isNaN(wanted)?null:[number,wanted];
  }
  // How a cell stands to a value that somebody typed in a rule, below or above zero: by number, by time, or a number beside a text (LOT-0100) by what is seen; null when it is none of these.
  function cellOrder(typed,cell,read){
    // SSCC and other long identifiers may differ only below Number precision.
    if(/^[+-]?\d+$/.test(typed)&&/^[+-]?\d+$/.test(cell.was)){
      const a=BigInt(cell.was),b=BigInt(typed);return a<b?-1:a>b?1:0;
    }
    const numbers=cellNumbers(typed,cell,read);if(numbers)return numbers[0]<numbers[1]?-1:numbers[0]>numbers[1]?1:0;
    const clock=clockPair(typed,cell.was,cell.also);if(clock)return clock[0]<clock[1]?-1:clock[0]>clock[1]?1:0;
    return typed.trim()&&cell.was!==cell.also&&[cell.was,cell.also].some(form=>!Number.isNaN(read(form)))?cell.text.localeCompare(typed,undefined,{sensitivity:'base'}):null;
  }
  // The stored form of a cell of a connection, which has a list for each column, or of a field, which has the list of its own column; undefined when the list does not fit the records.
  function storedCell(holder,column,index){
    const stored=holder?.stored,list=Array.isArray(stored)?stored:stored&&Object.prototype.hasOwnProperty.call(stored,column)?stored[column]:null,value=Array.isArray(list)&&list.length===holder.rows?.length?list[index]:null;
    return typeof value==='string'?value:undefined;
  }
  // Values on top of others, such as a record on the values of the label. A stored form stays only with the text it came with.
  const storedKey='$qlabel.stored';
  function mergeValues(values,changes){
    const result={...values,...changes},stored={};delete result[storedKey];
    for(const [name,form] of Object.entries(values?.[storedKey]||{}))if(!Object.prototype.hasOwnProperty.call(changes||{},name))stored[name]=form;
    Object.assign(stored,changes?.[storedKey]);if(Object.keys(stored).length)result[storedKey]=stored;
    return result;
  }
  // A text object and a cell of a table print what is seen; a barcode and every other object take the data of a barcode.
  const showsText=element=>!element.barcode_spec&&(element.type==null||element.type==='text');
  // A time alone has no date and no zone: it is that clock time in the zone it is printed in, on the day zero of Excel, as a full 1899-12-30 12:00:00 gave before.
  function clockTime(value,timeZone){
    const clock=clockParts(value);if(!clock)return null;const [hour,minute,second]=clock;
    if(!timeZone)return new Date(1899,11,30,hour,minute,second);
    const wanted=Date.UTC(1899,11,30,hour,minute,second);let time=wanted;
    for(let step=0;step<2;step++){const parts=Object.fromEntries(dateFormatter('en-US-u-nu-latn',{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hourCycle:'h23',calendar:'gregory',timeZone}).formatToParts(new Date(time)).map(part=>[part.type,Number(part.value)]));time+=wanted-Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second);}
    return new Date(time);
  }
  function dateValue(value,kind,timeZone){
    const clock=kind==='time'&&typeof value==='string'?clockTime(value,timeZone):null;if(clock)return clock;
    if(kind==='time'&&typeof value==='string'&&/^\s*\d+:[\d:.\s]*(?:[AP]M)?\s*$/i.test(value))throw Error('Enter a valid date or time'); // Date reads 12:60 as a day in 1960.
    const result=value instanceof Date?new Date(value):new Date(value);
    if(!Number.isFinite(result.getTime()))throw Error('Enter a valid date or time');
    // Date silently normalizes February 30; source validation must not.
    const match=typeof value==='string'&&value.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T| )/);
    if(match){const year=+match[1],month=+match[2],day=+match[3];if(month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())throw Error('Enter a valid date');}
    return result;
  }
  const dateFormatters=new Map();
  function dateFormatter(locale,options){
    const key=String(locale)+'|'+JSON.stringify(options);let formatter=dateFormatters.get(key);
    if(!formatter){formatter=new Intl.DateTimeFormat(locale,options);dateFormatters.set(key,formatter);if(dateFormatters.size>400)dateFormatters.delete(dateFormatters.keys().next().value);}
    return formatter;
  }
  function extendedDateParts(date,timeZone){
    const parts=Object.fromEntries(dateFormatter('en-US-u-nu-latn',{year:'numeric',month:'numeric',day:'numeric',calendar:'gregory',timeZone}).formatToParts(date).map(part=>[part.type,part.value]));
    const civil=(year,month,day)=>{const value=new Date(0);value.setUTCFullYear(year,month-1,day);value.setUTCHours(0,0,0,0);return value;};
    const year=Number(parts.year),month=Number(parts.month),day=civil(year,month,Number(parts.day)),first=civil(year,1,1),weekday=day.getUTCDay(),ordinal=Math.round((day-first)/86400000)+1;
    const thursday=new Date(day);thursday.setUTCDate(day.getUTCDate()+4-(weekday||7));
    const isoYear=thursday.getUTCFullYear(),isoWeek=1+Math.floor((thursday-civil(isoYear,1,1))/604800000);
    return {year,month,ordinal,weekday,isoYear,isoWeek,sundayWeek:Math.floor((ordinal-1+first.getUTCDay())/7),mondayWeek:Math.floor((ordinal-1+(first.getUTCDay()+6)%7)/7)};
  }
  function extendedDateToken(token,parts){
    const pad=value=>String(value).padStart(token.length,'0');
    switch(token[0]){
      case 'j':return pad(parts.ordinal);
      case 'u':return pad(parts.weekday||7);
      case 'w':return pad(parts.weekday);
      case 'U':return pad(parts.sundayWeek);
      case 'W':return token.length>2?String(parts.mondayWeek+1).padStart(token.length-2,'0'):pad(parts.mondayWeek);
      case 'v':return pad(parts.isoYear);
      case 'V':return pad(parts.isoWeek);
      case 'Y':return pad(parts.year).slice(-token.length);
      case 'c':return ['JA','FE','MR','AL','MA','JN','JL','AU','SE','OC','NO','DE'][parts.month-1];
    }
  }
  function dateText(date,config,context){
    const locale=config.locale||context.locale||undefined,timeZone=config.timeZone||context.timeZone||undefined;
    if(!config.pattern)return dateFormatter(locale,{...(config.kind==='time'?{timeStyle:'medium'}:{dateStyle:'short'}),timeZone,calendar:config.calendar}).format(date);
    const numericParts=Object.fromEntries(dateFormatter('en-US-u-nu-latn',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone,calendar:config.calendar||'gregory'}).formatToParts(date).map(p=>[p.type,p.value]));
    const name=(field,width)=>dateFormatter(locale,{[field]:width,timeZone,calendar:config.calendar}).format(date);
    const hour=Number(numericParts.hour),tokens={yyyy:numericParts.year,yy:numericParts.year.slice(-2),MMMM:name('month','long'),MMM:name('month','short'),MM:numericParts.month,M:String(+numericParts.month),dddd:name('weekday','long'),ddd:name('weekday','short'),dd:numericParts.day,d:String(+numericParts.day),HH:numericParts.hour,H:String(hour),hh:String(hour%12||12).padStart(2,'0'),h:String(hour%12||12),mm:numericParts.minute,m:String(+numericParts.minute),ss:numericParts.second,s:String(+numericParts.second),fff:String(date.getUTCMilliseconds()).padStart(3,'0'),tt:hour<12?'AM':'PM'};
    const extended=extendedDateParts(date,timeZone);
    return config.pattern.replace(/'([^']*)'|"([^"]*)"|\\(.)|yyyy|MMMM|dddd|MMM|ddd|fff|yy|MM|dd|HH|hh|mm|ss|tt|j+|u+|w+|U+|W+|v+|V+|Y+|cc|M|d|H|h|m|s/g,(token,literal,quoted,escaped)=>literal??quoted??escaped??tokens[token]??extendedDateToken(token,extended));
  }
  function parseAndFormat(value,config={kind:'text'},context={}){
    const kind=config.kind||'text';if(!kinds.includes(kind))throw Error('Unknown data type: '+kind);
    if(kind==='number'&&config.nativeNumber)return nativeNumber(value,config);
    if(kind==='text')return {kind,value:String(value??''),text:String(value??'')};
    if(kind==='binary'){
      let bytes;
      if(Array.isArray(value)||value instanceof Uint8Array)bytes=Array.from(value);
      else if(config.encoding==='hex'){const hex=String(value).replace(/\s/g,'');if(!/^(?:[0-9a-f]{2})*$/i.test(hex))throw Error('Invalid hexadecimal byte sequence');bytes=Array.from(hex.match(/../g)||[],pair=>parseInt(pair,16));}
      else if(config.encoding==='base64'){const text=String(value);if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(text))throw Error('Invalid base64 data');bytes=Array.from(atob(text),c=>c.charCodeAt(0));}
      else bytes=Array.from(new TextEncoder().encode(String(value??'')));
      if(bytes.some(b=>!Number.isInteger(b)||b<0||b>255))throw Error('Binary data contains an invalid byte');
      return {kind,value:bytes,bytes,text:bytes.map(b=>String.fromCharCode(b)).join('')};
    }
    if(kind==='picture'){
      if(value?.kind==='picture'&&Array.isArray(value.bytes)){if(value.bytes.some(b=>!Number.isInteger(b)||b<0||b>255))throw Error('Picture contains an invalid byte');return {kind,value:structuredClone(value),bytes:[...value.bytes],text:value.bytes.map(b=>String.fromCharCode(b)).join(''),picture:structuredClone(value)};}
      if(!value||typeof value!=='object'||!value.bitmap_hex||!value.bitmap_width||!value.bitmap_height)throw Error('Picture data requires a decoded image');
      return {kind,value:structuredClone(value),text:'',picture:structuredClone(value)};
    }
    if(kind==='date'||kind==='time'){const date=dateValue(value,kind,config.timeZone||context.timeZone);return {kind,value:date.toISOString(),text:dateText(date,config,context)};}
    const number=numeric(value,config),decimals=config.decimals==null?undefined:Number(config.decimals);
    if(decimals!=null&&(!Number.isInteger(decimals)||decimals<0||decimals>(kind==='number'?30:20)))throw Error('Decimal places must be from 0 to '+(kind==='number'?30:20));
    let text;
    if(kind==='fraction')text=fraction(number,config);
    else if(kind==='number'&&config.notation==='hex'){if(!Number.isSafeInteger(number)||number<0)throw Error('Hexadecimal requires a nonnegative safe integer');text=number.toString(16).padStart(Number(config.minimumLength)||0,'0').toUpperCase();}
    else if(kind==='number'&&config.notation==='roman')text=roman(number);
    else if(kind==='number'&&config.notation==='scientific')text=number.toExponential(decimals??3).replace(/e([+-])(\d+)$/,(_,sign,exponent)=>'E'+sign+exponent.padStart(3,'0'));
    else if(kind==='number')text=NumberFormat.format(typeof value==='number'?value:numberText(value,config),{...config,inputLocale:undefined},context);
    else text=new Intl.NumberFormat(config.locale||context.locale||undefined,{style:kind==='currency'?'currency':kind==='percentage'?'percent':'decimal',currency:kind==='currency'?(config.currency||'USD'):undefined,useGrouping:config.grouping!==false,minimumFractionDigits:decimals,maximumFractionDigits:decimals,numberingSystem:config.nativeNumerals?undefined:'latn'}).format(number);
    if(config.lowercase)text=text.toLowerCase();
    return {kind,value:number,text};
  }
  return {kinds,parseAndFormat,numeric,plainNumber,cellForm,sameCell,clockStamp,clockPair,ruleCell,cellNumbers,cellOrder,storedCell,mergeValues,storedKey,showsText,numberLocales:NumberFormat.locales,numberCulture:NumberFormat.culture};
});
