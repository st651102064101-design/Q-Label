(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SymbologyProfiles=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
// What the "Symbology Specific Options" area of Barcode Properties shows for each symbology, and how each control
// reaches the encoder (BWIPP options). The set of controls per symbology follows BarTender's own pages; a control
// is only offered when the encoder can really apply it.
const range=(from,to,step=1)=>{const list=[];for(let n=from;n<=to;n+=step)list.push(n);return list;};
const auto=[['auto','Auto']];
const num=list=>list.map(n=>[String(n),String(n)]);
const ver=(bcids)=>bcids;
const DM_SQUARE=['10x10','12x12','14x14','16x16','18x18','20x20','22x22','24x24','26x26','32x32','36x36','40x40','44x44','48x48','52x52','64x64','72x72','80x80','88x88','96x96','104x104','120x120','132x132','144x144'];
const DM_RECT=['8x18','8x32','12x26','12x36','16x36','16x48'];
const RMQR=['R7x43','R7x59','R7x77','R7x99','R7x139','R9x43','R9x59','R9x77','R9x99','R9x139','R11x27','R11x43','R11x59','R11x77','R11x99','R11x139','R13x27','R13x43','R13x59','R13x77','R13x99','R13x139','R15x43','R15x59','R15x77','R15x99','R15x139','R17x43','R17x59','R17x77','R17x99','R17x139'];
const isAuto=v=>v==null||v===''||v==='auto';

const select=(key,label,choices,bwip,extra={})=>({type:'select',key,label,choices,bwip,...extra});
const check=(key,label,bwip,extra={})=>({type:'check',key,label,bwip,...extra});

const optionalCheck=()=>check('check','Check digit',v=>v?{includecheck:true}:{});
const rows=(min,max)=>select('rows','Rows',[...auto,...num(range(min,max))],v=>isAuto(v)?{}:{rows:Number(v)});
const columns=(min,max)=>select('columns','Columns',[...auto,...num(range(min,max))],v=>isAuto(v)?{}:{columns:Number(v)});
const rowHeight=(values)=>select('row_height','Row height',[...auto,...num(values)],v=>isAuto(v)?{}:{rowmult:Number(v),rowheight:Number(v)});
// fixedeclevel: BWIPP would otherwise raise the level while the symbol size allows; BarTender keeps the chosen one.
const qrLevel=(levels=['L','M','Q','H'])=>select('ec','Error correction',levels.map(l=>[l,'Level '+l+' - '+({L:'7%',M:'15%',Q:'25%',H:'30%'}[l])]),v=>({eclevel:v,fixedeclevel:true}),{default:'L',alwaysApply:true});
const text=(key,label,bwip,extra={})=>({type:'text',key,label,bwip,...extra});
// Extended Channel Interpretation, written into the data as ^ECInnnnnn (parse mode) by the encoder.
const eci=()=>select('eci','ECI',[['none','None'],['3','3 - ISO-8859-1'],['4','4 - ISO-8859-2'],['7','7 - ISO-8859-5 (Cyrillic)'],['13','13 - ISO-8859-11 (Thai)'],['20','20 - Shift JIS'],['26','26 - UTF-8'],['28','28 - Big5'],['29','29 - GB 2312']],()=>({}),{default:'none',eciPrefix:true});
const dlink=to=>check('dlink','GS1 Digital Link',()=>({}),{bcid:{true:to}});
// Supplemental (add-on) of EAN/UPC: 2 or 5 digits printed to the right of the main symbol.
// EAN-8 add-ons are outside the GS1 rules, so BWIPP needs permitaddon for them.
const supplemental=(permit=false)=>text('addon','Supplemental (2 or 5 digits)',v=>permit&&String(v||'').trim()?{permitaddon:true}:{},{default:''});
// Data Matrix "Prefix": Macro 05/06 wrap the data in the ISO/IEC 15434 header the symbol then abbreviates;
// Reader Programming marks the symbol as a scanner set-up code.
const prefix=()=>select('prefix','Prefix',[['none','None'],['macro05','Macro 05'],['macro06','Macro 06'],['prog','Reader Programming']],()=>({}),{default:'none'});
const qrVersion=()=>select('version','Symbol version',[...auto,...num(range(1,40))],v=>isAuto(v)?{}:{version:Number(v)});
const qrMask=(n=8)=>select('mask','Mask',[...auto,...num(range(1,n))],v=>isAuto(v)?{}:{mask:Number(v)});
const dmSize=()=>select('size','Size',[['auto','Auto - Square'],['rect','Auto - Rectangle'],...DM_SQUARE.map(v=>[v,v]),...DM_RECT.map(v=>[v,v+' (rectangle)'])],v=>isAuto(v)?{}:v==='rect'?{format:'rectangle'}:{version:v});
const barHold=()=>check('hold','Hold to specifications',()=>({}),{default:true,hold:true});
const startStop=()=>[select('start','Start character',[['A','A'],['B','B'],['C','C'],['D','D']],()=>({}),{default:'A'}),select('stop','Stop character',[['A','A'],['B','B'],['C','C'],['D','D']],()=>({}),{default:'A'})];
const bearer=()=>select('bearer','Bearer bars',[['none','None'],['rect','Rectangle'],['tb','Top/Bottom']],v=>v==='rect'?{showborder:true}:v==='tb'?{showbearer:true}:{},{default:'none'});

// dims: which of X dimension / Density / Height apply (BarTender greys the others out).
const L=(controls=[],more={})=>({x:true,density:true,height:true,controls,...more});
const M=(controls=[],more={})=>({x:true,density:false,height:false,controls,...more});
const P=(controls=[],more={})=>({x:false,density:false,height:true,controls:[barHold(),...controls],postal:true,...more});

const profiles={
  code128:L([],{checkFixed:true,code128:true,encoding:true}),
  'gs1-128':L([],{checkFixed:true,gs1only:true,encoding:true}),
  code39:L([optionalCheck()],{ratio:true}),code39ext:L([optionalCheck()],{ratio:true}),
  code93:L([],{checkFixed:true}),code93ext:L([],{checkFixed:true}),
  rationalizedCodabar:L([...startStop(),optionalCheck()],{codabar:true,ratio:true}),
  code11:L([optionalCheck()],{ratio:true}),
  interleaved2of5:L([optionalCheck(),bearer()],{ratio:true}),itf14:L([],{checkFixed:true,ratio:true}),
  industrial2of5:L([optionalCheck()],{ratio:true}),matrix2of5:L([optionalCheck()],{ratio:true}),iata2of5:L([optionalCheck()],{ratio:true}),datalogic2of5:L([optionalCheck()],{ratio:true}),
  msi:L([select('checktype','Check digit',[['none','None'],['mod10','MOD 10'],['mod1010','MOD 10/10'],['mod11','MOD 11'],['mod1110','MOD 11/10']],v=>v==='none'?{includecheck:false,includecheckintext:false}:{includecheck:true,checktype:v},{default:'mod10',alwaysApply:true})]),
  plessey:L(),telepen:L([select('type','Type',[['alpha','Alphanumeric'],['numeric','Numeric']],()=>({}),{default:'alpha',bcid:{numeric:'telepennumeric'}})]),
  posicode:L([select('version','Version',[['a','A'],['b','B']],v=>({version:v}),{default:'a'})],{checkFixed:true}),
  channelcode:L([],{checkFixed:true}),bc412:L([],{checkFixed:true}),code32:L([],{checkFixed:true}),pzn:L([],{checkFixed:true}),
  identcode:L([],{checkFixed:true}),leitcode:L([],{checkFixed:true}),
  ean13:L([supplemental()],{checkFixed:true}),ean8:L([supplemental(true)],{checkFixed:true}),ean2:L([],{checkFixed:true}),ean5:L([],{checkFixed:true}),
  upca:L([supplemental()],{checkFixed:true}),upce:L([supplemental()],{checkFixed:true}),
  // The stacked DataBar variants have row heights fixed by the standard: Height does not apply.
  databaromni:L(),databarstacked:L([],{height:false}),databarstackedomni:L([],{height:false}),databartruncated:L(),databarlimited:L(),databarexpanded:L(),databarexpandedstacked:L([],{height:false}),
  pharmacode:L(),pharmacode2:L(),
  // postal 4-state codes
  auspost:P([],{wizard:'auspost'}),japanpost:P([],{checkFixed:true,wizard:'japanpost'}),kix:P([],{wizard:'kix'}),royalmail:P([],{checkFixed:true,wizard:'royalmail'}),onecode:P([],{wizard:'onecode'}),
  postnet:P([],{checkFixed:true,holdHeightMm:3.175,wizard:'postnet'}),planet:P([],{checkFixed:true,holdHeightMm:3.175,wizard:'planet'}),
  // two-dimensional
  qrcode:M([qrVersion(),qrMask(),qrLevel(),eci()],{encoding:true}),
  gs1qrcode:M([dlink('gs1dlqrcode'),qrVersion(),qrMask(),qrLevel()],{encoding:true}),
  microqrcode:M([select('version','Symbol version',[...auto,...['M1','M2','M3','M4'].map(v=>[v,v])],v=>isAuto(v)?{}:{version:v}),qrMask(4),qrLevel(['L','M','Q'])],{encoding:true}),
  rectangularmicroqrcode:M([select('version','Symbol version',RMQR.map(v=>[v,v]),v=>({version:v}),{default:'R15x59'}),select('ec','Error correction',[['M','Level M - 15%'],['H','Level H - 30%']],v=>({eclevel:v}),{default:'M'})],{encoding:true}),
  datamatrix:M([dmSize(),prefix(),eci()],{encoding:true}),gs1datamatrix:M([dlink('gs1dldatamatrix'),dmSize()],{encoding:true}),
  azteccode:M([
    select('type','Type',[['auto','Auto'],['compact','Compact'],['full','Full']],v=>v==='auto'?{}:{format:v}),
    select('layers','Data layers',[...auto,...num(range(1,32))],v=>isAuto(v)?{}:{layers:Number(v)}),
    select('ecchars','Extra error correction',[['0','None'],['10','10 characters'],['50','50 characters'],['100','100 characters']],v=>Number(v)>0?{ecaddchars:Number(v)}:{},{default:'0'}),eci()
  ],{encoding:true}),
  pdf417:M([select('ec','Correction level',[...auto,...num(range(0,8))],v=>isAuto(v)?{}:{eclevel:Number(v)}),columns(1,30),rows(3,90),rowHeight([2,3,4,5,6]),check('truncated','Truncated',v=>v?{compact:true}:{}),eci()],{encoding:true}),
  micropdf417:M([columns(1,4),select('rows','Rows',[...auto,...num([6,8,10,11,12,14,15,17,20,23,26,32,38,44])],v=>isAuto(v)?{}:{rows:Number(v)})],{encoding:true}),
  codablockf:M([columns(4,62),rows(2,44),rowHeight([8,10,12,16])],{encoding:true}),
  code16k:M([rows(2,16),rowHeight([8,10,12,16])],{encoding:true}),
  code49:M([rows(2,8),rowHeight([8,10,12,16])]),
  hanxin:M([select('ec','Error correction',[['L1','Level 1 - 8%'],['L2','Level 2 - 15%'],['L3','Level 3 - 23%'],['L4','Level 4 - 30%']],v=>({eclevel:v}),{default:'L1'}),select('version','Symbol version',[...auto,...num(range(1,84))],v=>isAuto(v)?{}:{version:Number(v)})],{encoding:true}),
  dotcode:M([select('mask','Mask',[...auto,...num(range(0,3))],v=>isAuto(v)?{}:{mask:Number(v)}),rows(5,200),columns(5,200)],{encoding:true}),
  maxicode:M([select('mode','Mode',[['auto','Auto'],['2','Mode 2: Structured Carrier Message (numeric postal code)'],['3','Mode 3: Structured Carrier Message (alphanumeric postal code)'],['4','Mode 4: Standard Symbol'],['5','Mode 5: Enhanced Error Correction'],['6','Mode 6: Reader Programming']],v=>isAuto(v)?{}:{mode:Number(v)},{default:'auto'})],{wizard:'maxicode'})
};

// BarTender's Ratio choices: 2.0:1 to 3.0:1 in tenths (Auto keeps the symbology's own ratio).
const RATIOS=range(20,30).map(n=>(n/10).toFixed(1));
/** BWIPP barratio/spaceratio giving the wanted wide:narrow ratio; an element w modules wide is drawn 1+(w-1)*ratio wide. */
function ratioOptions(bcid,ratio,sbs){
  if(!profileFor(bcid).ratio||!RATIOS.includes(String(ratio)))return {};
  const wide=Math.max(...sbs);if(!(wide>1))return {};
  const r=(Number(ratio)-1)/(wide-1);return {barratio:r,spaceratio:r};
}
const DEFAULT_PROFILE={x:true,density:true,height:true,controls:[]};
// BarTender offers "White on black" for every symbology; the encoder output is inverted, quiet zone included.
const INVERSE=check('inverse','White on black',()=>({}));
const withInverse=new Map();
function profileFor(bcid){const p=profiles[bcid]||DEFAULT_PROFILE;if(!withInverse.has(p))withInverse.set(p,{...p,controls:[...p.controls,INVERSE]});return withInverse.get(p);}
function valueOf(control,sym){const v=sym&&Object.hasOwn(sym,control.key)?sym[control.key]:undefined;return v===undefined?(control.default!==undefined?control.default:control.type==='check'?false:'auto'):v;}
/** BWIPP options for the user's choices (only those that differ from the encoder's own defaults).
 *  legacy: the element was saved before these choices existed, so always-applied defaults are left out (same output as before). */
function bwipOptions(bcid,sym,legacy=false){
  const out={};
  for(const control of profileFor(bcid).controls){
    if(!control.bwip||control.hold)continue;
    if(legacy&&control.alwaysApply)continue;
    const value=valueOf(control,sym);
    if(control.type==='check')Object.assign(out,control.bwip(!!value));
    else if(value!==control.default||control.default===undefined)Object.assign(out,control.bwip(value));
    else if(control.alwaysApply)Object.assign(out,control.bwip(value));
  }
  return out;
}
/** Some choices select a different encoder (Telepen alphanumeric/numeric). */
function effectiveBcid(bcid,sym){
  for(const control of profileFor(bcid).controls){if(!control.bcid)continue;const to=control.bcid[valueOf(control,sym)];if(to)return to;}
  return bcid;
}
/** Codabar carries its start and stop characters in the data. */
function transformText(bcid,text,sym){
  if(bcid==='rationalizedCodabar'){const start=(sym&&sym.start)||'A',stop=(sym&&sym.stop)||'A';return /^[A-D]/i.test(text)&&/[A-D]$/i.test(text)?text:start+text+stop;}
  if(profileFor(bcid).controls.some(c=>c.key==='addon')){
    const addon=String((sym&&sym.addon)||'').trim();
    if(addon){if(!/^(\d{2}|\d{5})$/.test(addon))throw Error('Supplemental data must be 2 or 5 digits.');return text+' '+addon;}
  }
  return text;
}
const RS='\x1e',GS='\x1d',EOT='\x04';
/** Data Matrix prefix: the text and parse flags the encoder needs. */
function applyPrefix(bcid,text,sym){
  const c=profileFor(bcid).controls.find(c=>c.key==='prefix');const v=c?valueOf(c,sym):'none';
  if(v==='macro05'||v==='macro06')return {text:'[)>'+RS+v.slice(-2)+GS+text+RS+EOT};
  if(v==='prog'){if(text.includes('^'))throw Error('Reader Programming data cannot contain ^.');return {text:'^PROG'+text,parsefnc:true};}
  return {text};
}

// Data Source Wizards: structured fields that build the data of postal and MaxiCode symbols.
const D=(n)=>new RegExp('^\\d{'+n+'}$');
const WIZARDS={
  maxicode:{title:'MaxiCode Data Source Wizard',fields:[
    {key:'postal',label:'Postal code',pattern:/^(\d{1,9}|[A-Z0-9 ]{1,6})$/,hint:'US: up to 9 digits (Mode 2). Other countries: up to 6 letters or digits (Mode 3).'},
    {key:'country',label:'Country code (ISO 3166 numeric)',pattern:D(3),hint:'For example 840 (USA), 764 (Thailand).'},
    {key:'service',label:'Class of service',pattern:D(3),hint:'3 digits.'},
    {key:'message',label:'Secondary message',pattern:/^[^\x1d\x1e\x04]*$/,optional:true,multiline:true}],
    compose(v){const numeric=/^\d+$/.test(v.postal);return {text:'[)>'+RS+'01'+GS+'96'+v.postal+GS+v.country+GS+v.service+GS+(v.message||'')+RS+EOT,sym:{mode:numeric?'2':'3'}};},
    parse(t){const m=/^\[\)>\x1e01\x1d96([^\x1d]*)\x1d(\d{3})\x1d(\d{3})\x1d([\s\S]*?)\x1e\x04$/.exec(t||'');return m?{postal:m[1],country:m[2],service:m[3],message:m[4]}:{};}},
  onecode:{title:'USPS Intelligent Mail Data Source Wizard',fields:[
    {key:'barcodeId',label:'Barcode identifier',pattern:/^\d[0-4]$/,hint:'2 digits; the second digit is 0 to 4.'},
    {key:'serviceType',label:'Service type identifier',pattern:D(3)},
    {key:'mailerSerial',label:'Mailer identifier and serial number',pattern:D(15),hint:'15 digits: a 6-digit mailer ID with a 9-digit serial, or a 9-digit mailer ID with a 6-digit serial.'},
    {key:'routing',label:'Delivery point ZIP code',pattern:/^(|\d{5}|\d{9}|\d{11})$/,optional:true,hint:'None, 5, 9 or 11 digits.'}],
    compose:v=>({text:v.barcodeId+v.serviceType+v.mailerSerial+(v.routing||'')}),
    parse(t){const m=/^(\d{2})(\d{3})(\d{15})(\d*)$/.exec(t||'');return m?{barcodeId:m[1],serviceType:m[2],mailerSerial:m[3],routing:m[4]}:{};}},
  postnet:{title:'USPS POSTNET Data Source Wizard',fields:[
    {key:'zip',label:'ZIP code',pattern:D(5)},{key:'plus4',label:'ZIP+4',pattern:/^(|\d{4})$/,optional:true},{key:'dp',label:'Delivery point',pattern:/^(|\d{2})$/,optional:true,hint:'Needs ZIP+4.'}],
    compose(v){if(v.dp&&!v.plus4)throw Error('A delivery point needs ZIP+4.');return {text:v.zip+(v.plus4||'')+(v.dp||'')};},
    parse(t){const m=/^(\d{5})(\d{4})?(\d{2})?$/.exec(t||'');return m?{zip:m[1],plus4:m[2]||'',dp:m[3]||''}:{};}},
  planet:{title:'USPS PLANET Data Source Wizard',fields:[{key:'code',label:'PLANET code',pattern:/^(\d{11}|\d{13})$/,hint:'11 or 13 digits.'}],compose:v=>({text:v.code}),parse:t=>({code:t||''})},
  royalmail:{title:'Royal Mail Data Source Wizard',fields:[{key:'postcode',label:'Postcode',pattern:/^[A-Z0-9 ]{5,8}$/i},{key:'dps',label:'Delivery point suffix',pattern:/^(|\d[A-Z])$/i,optional:true}],
    compose:v=>({text:(v.postcode.replace(/\s+/g,'')+(v.dps||'')).toUpperCase()}),parse:t=>({postcode:t||'',dps:''})},
  kix:{title:'KIX Code Data Source Wizard',fields:[{key:'postcode',label:'Postcode',pattern:/^\d{4}[A-Z]{2}$/i},{key:'house',label:'House number',pattern:/^\d{1,5}$/},{key:'suffix',label:'House number suffix',pattern:/^[A-Z0-9]{0,6}$/i,optional:true}],
    compose:v=>({text:(v.postcode+v.house+(v.suffix?'X'+v.suffix:'')).toUpperCase()}),parse(t){const m=/^(\d{4}[A-Z]{2})(\d+)(?:X(.*))?$/i.exec(t||'');return m?{postcode:m[1],house:m[2],suffix:m[3]||''}:{};}},
  japanpost:{title:'Japan Post Data Source Wizard',fields:[{key:'zip',label:'Postal code',pattern:/^\d{3}-?\d{4}$/},{key:'address',label:'Address number',pattern:/^[0-9A-Z-]{0,13}$/i,optional:true}],
    compose:v=>({text:(v.zip.replace('-','')+(v.address||'')).toUpperCase()}),parse(t){const m=/^(\d{7})(.*)$/.exec(t||'');return m?{zip:m[1],address:m[2]}:{};}},
  auspost:{title:'Australia Post Data Source Wizard',fields:[{key:'fcc',label:'Format control code',pattern:/^(11|45|59|62|87|92)$/,hint:'11 standard, 59 customer 2, 62 customer 3 ...'},{key:'dpid',label:'Delivery point identifier',pattern:D(8)},{key:'info',label:'Customer information',pattern:/^[0-9A-Za-z #]{0,15}$/,optional:true}],
    compose(v){if(v.fcc==='11'&&v.info)throw Error('Format 11 has no customer information.');return {text:v.fcc+v.dpid+(v.info||'')};},parse(t){const m=/^(\d{2})(\d{8})(.*)$/.exec(t||'');return m?{fcc:m[1],dpid:m[2],info:m[3]}:{};}}
};
/** MaxiCode Auto: a structured carrier message ("[)>" RS "01" GS "96" postal code ...) uses mode 2 or 3, anything else mode 4. */
function maxicodeAutoMode(text){
  const m=/^\[\)>(?:\x1e|\^030)01(?:\x1d|\^029)96(.*?)(?:\x1d|\^029)/.exec(String(text));
  return m?(/^\d{1,9}$/.test(m[1])?2:3):4;
}
function wizardFor(bcid){const name=profileFor(bcid).wizard;return name?WIZARDS[name]:null;}
/** Validated wizard values to {text, sym}. Throws with the field label when a field is wrong. */
function composeWizard(bcid,values){
  const w=wizardFor(bcid);if(!w)throw Error('No data source wizard for this symbology.');
  const clean={};
  for(const f of w.fields){const v=String(values[f.key]??'').trim();if(!v&&!f.optional)throw Error(f.label+' is required.');if(v&&!f.pattern.test(v))throw Error(f.label+' is not valid.'+(f.hint?' '+f.hint:''));clean[f.key]=v;}
  return w.compose(clean);
}
/** ECI number chosen for the symbol, or null. */
function eciOf(bcid,sym){const c=profileFor(bcid).controls.find(c=>c.eciPrefix);if(!c)return null;const v=valueOf(c,sym);return v&&v!=='none'?Number(v):null;}
/** Encoder text with an ECI designator; a literal caret in the data is escaped for parse mode. */
function withEci(text,eci){return '^ECI'+String(eci).padStart(6,'0')+String(text).replace(/\^/g,'^094');}
return {maxicodeAutoMode,profiles,RATIOS,ratioOptions,profileFor,valueOf,bwipOptions,effectiveBcid,transformText,applyPrefix,eciOf,withEci,wizardFor,composeWizard,WIZARDS,isAuto};
});
