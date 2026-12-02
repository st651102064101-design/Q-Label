(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.HriVbScript=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
// A small, sandboxed interpreter for the VBScript BarTender users write in the Human Readable "VB Script" transform.
// It runs `Function Main()` (or bare statements) with the barcode text in `Value`; the result is `Main` (or `Value`).
// Only string/number logic is available: there is no CreateObject, file, shell or network access, so a label file can
// never run code on the machine. Anything outside this subset stops with a clear message instead of being ignored.
const MAX_STEPS=200000;
const KEYWORDS=new Set(['if','then','else','elseif','end','function','sub','dim','for','to','step','next','while','wend','do','loop','until','select','case','exit','and','or','not','xor','mod','true','false','empty','null','nothing','call','const','option','explicit','byval','byref','set','is']);
function fail(message,line){throw Error('VB Script: '+message+(line?' (line '+line+')':''));}

function tokenize(source){
  const tokens=[];const lines=String(source).replace(/\r\n?/g,'\n').split('\n');
  // line continuation " _" at the end of a line
  const joined=[];for(const raw of lines){const last=joined.length-1;if(last>=0&&/ _\s*$/.test(joined[last].text)){joined[last].text=joined[last].text.replace(/ _\s*$/,' ')+raw;}else joined.push({text:raw,line:joined.length+1});}
  for(const {text,line} of joined){
    let i=0;
    while(i<text.length){
      const c=text[i];
      if(c===' '||c==='\t'){i++;continue;}
      if(c==="'")break;
      if(c==='"'){let value='';i++;for(;;){if(i>=text.length)fail('unterminated string',line);if(text[i]==='"'){if(text[i+1]==='"'){value+='"';i+=2;continue;}i++;break;}value+=text[i++];}tokens.push({t:'str',v:value,line});continue;}
      if(/[0-9]/.test(c)||(c==='.'&&/[0-9]/.test(text[i+1]||''))){const m=/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(i));tokens.push({t:'num',v:Number(m[0]),line});i+=m[0].length;continue;}
      if(/[A-Za-z_]/.test(c)){const m=/^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i))[0];i+=m.length;if(m.toLowerCase()==='rem'&&!tokens.length||m.toLowerCase()==='rem'&&tokens.at(-1).t==='eol')break;tokens.push({t:'id',v:m,l:m.toLowerCase(),line});continue;}
      const two=text.slice(i,i+2);if(['<>','<=','>='].includes(two)){tokens.push({t:'op',v:two,line});i+=2;continue;}
      if('+-*/\\&=<>(),:^'.includes(c)){tokens.push({t:'op',v:c,line});i++;continue;}
      fail('unexpected character "'+c+'"',line);
    }
    tokens.push({t:'eol',line});
  }
  return tokens;
}

// ---- parser (recursive descent) ----
function parse(tokens){
  let p=0;const END={t:'eol',line:tokens.length?tokens[tokens.length-1].line:1};const peek=()=>tokens[p]||END,next=()=>tokens[p++]||END;
  const isId=(l)=>peek().t==='id'&&peek().l===l,isOp=v=>peek().t==='op'&&peek().v===v;
  const skipEol=()=>{while(p<tokens.length&&(tokens[p].t==='eol'||tokens[p].t==='op'&&tokens[p].v===':'))p++;};
  const expectOp=v=>{if(!isOp(v))fail('expected "'+v+'"',peek()?.line);p++;};
  const expectId=l=>{if(!isId(l))fail('expected '+l,peek()?.line);p++;};
  const atEnd=()=>p>=tokens.length;
  function expression(){return orExpr();}
  function orExpr(){let a=andExpr();while(peek()&&peek().t==='id'&&(peek().l==='or'||peek().l==='xor')){const op=next().l;a={k:'bin',op,a,b:andExpr()};}return a;}
  function andExpr(){let a=notExpr();while(isId('and')){next();a={k:'bin',op:'and',a,b:notExpr()};}return a;}
  function notExpr(){if(isId('not')){next();return {k:'not',a:notExpr()};}return compare();}
  function compare(){let a=concat();while(peek().t==='op'&&['=','<>','<','>','<=','>='].includes(peek().v)){const op=next().v;a={k:'bin',op,a,b:concat()};}return a;}
  function concat(){let a=additive();while(isOp('&')){next();a={k:'bin',op:'&',a,b:additive()};}return a;}
  function additive(){let a=modExpr();while(isOp('+')||isOp('-')){const op=next().v;a={k:'bin',op,a,b:modExpr()};}return a;}
  function modExpr(){let a=intDiv();while(isId('mod')){next();a={k:'bin',op:'mod',a,b:intDiv()};}return a;}
  function intDiv(){let a=mul();while(isOp('\\')){next();a={k:'bin',op:'\\',a,b:mul()};}return a;}
  function mul(){let a=unary();while(isOp('*')||isOp('/')){const op=next().v;a={k:'bin',op,a,b:unary()};}return a;}
  function unary(){if(isOp('-')){next();return {k:'neg',a:unary()};}if(isOp('+')){next();return unary();}return pow();}
  function pow(){let a=primary();while(isOp('^')){next();a={k:'bin',op:'^',a,b:primary()};}return a;}
  function primary(){
    const t=next();if(!t||t.t==='eol')fail('incomplete expression',tokens[p-1]?.line);
    if(t.t==='num')return {k:'lit',v:t.v};if(t.t==='str')return {k:'lit',v:t.v};
    if(t.t==='op'&&t.v==='('){const e=expression();expectOp(')');return e;}
    if(t.t==='id'){
      if(t.l==='true')return {k:'lit',v:true};if(t.l==='false')return {k:'lit',v:false};if(t.l==='empty'||t.l==='null'||t.l==='nothing')return {k:'lit',v:''};
      if(KEYWORDS.has(t.l)&&!['mod'].includes(t.l))fail('unexpected '+t.v,t.line);
      if(isOp('(')){next();const args=[];if(!isOp(')')){for(;;){args.push(expression());if(isOp(',')){next();continue;}break;}}expectOp(')');return {k:'call',name:t.l,args,line:t.line};}
      return {k:'var',name:t.l,line:t.line};
    }
    fail('unexpected '+(t.v??t.t),t.line);
  }
  function block(...stops){
    const out=[];
    for(;;){
      skipEol();if(atEnd())break;
      if(peek().t==='id'&&stops.some(s=>Array.isArray(s)?s.every((w,i)=>tokens[p+i]?.t==='id'&&tokens[p+i].l===w):peek().l===s))break;
      out.push(statement());
    }
    return out;
  }
  function endOf(...words){for(const w of words)expectId(w);}
  function statement(){
    const t=peek();const line=t.line;
    if(t.t!=='id')fail('unexpected '+(t.v??t.t),line);
    switch(t.l){
      case 'option':next();expectId('explicit');return {k:'nop'};
      case 'dim':case 'const':{next();const names=[];for(;;){const n=next();if(n.t!=='id')fail('expected a name',line);if(t.l==='const'){expectOp('=');names.push({name:n.l,init:expression()});}else{if(isOp('(')){next();expectOp(')');}names.push({name:n.l});}if(isOp(',')){next();continue;}break;}return {k:'dim',names};}
      case 'set':case 'call':{next();return statement();}
      case 'exit':{next();const what=next();return {k:'exit',what:what.l,line};}
      case 'function':case 'sub':{next();const name=next().l;const params=[];if(isOp('(')){next();while(!isOp(')')){if(atEnd())fail('missing ) in the parameter list',line);if(isId('byval')||isId('byref'))next();params.push(next().l);if(isOp(','))next();}expectOp(')');}const body=block(['end',t.l]);endOf('end',t.l);return {k:'def',name,params,body,isFunction:t.l==='function'};}
      case 'if':{
        next();const cond=expression();expectId('then');
        if(peek().t!=='eol'){ // single-line If
          const thenPart=[statement()];let elsePart=null;if(isId('else')){next();elsePart=[statement()];}return {k:'if',branches:[{cond,body:thenPart}],else:elsePart};}
        const branches=[{cond,body:block(['elseif'],['else'],['end','if'])}];let elsePart=null;
        for(;;){if(isId('elseif')){next();const c=expression();expectId('then');branches.push({cond:c,body:block(['elseif'],['else'],['end','if'])});continue;}if(isId('else')){next();elsePart=block(['end','if']);}break;}
        endOf('end','if');return {k:'if',branches,else:elsePart};}
      case 'for':{next();const v=next().l;expectOp('=');const from=expression();expectId('to');const to=expression();let step={k:'lit',v:1};if(isId('step')){next();step=expression();}const body=block(['next']);expectId('next');if(peek().t==='id'&&!KEYWORDS.has(peek().l))next();return {k:'for',v,from,to,step,body};}
      case 'while':{next();const cond=expression();const body=block(['wend']);expectId('wend');return {k:'while',cond,body};}
      case 'do':{next();let pre=null,preUntil=false;if(isId('while')||isId('until')){preUntil=next().l==='until';pre=expression();}const body=block(['loop']);expectId('loop');let post=null,postUntil=false;if(isId('while')||isId('until')){postUntil=next().l==='until';post=expression();}return {k:'do',pre,preUntil,post,postUntil,body};}
      case 'select':{next();expectId('case');const subject=expression();const cases=[];skipEol();while(isId('case')){next();if(isId('else')){next();cases.push({else:true,body:block(['case'],['end','select'])});continue;}const tests=[];for(;;){tests.push(expression());if(isOp(',')){next();continue;}break;}cases.push({tests,body:block(['case'],['end','select'])});}endOf('end','select');return {k:'select',subject,cases};}
      default:{
        // assignment or procedure call
        const n=next();
        if(isOp('=')){next();return {k:'assign',name:n.l,value:expression(),line};}
        // call without parentheses: only allowed for no-arg
        if(isOp('(')){p--;const e=expression();return {k:'expr',e};}
        if(peek().t==='eol'||atEnd())return {k:'expr',e:{k:'call',name:n.l,args:[],line}};
        fail('unsupported statement near "'+n.v+'"',line);
      }
    }
  }
  const program=block();if(!atEnd())fail('unexpected '+(peek().v??peek().t),peek().line);return program;
}

// ---- runtime ----
const str=v=>v===true?'True':v===false?'False':String(v);
const num=v=>{if(typeof v==='number')return v;if(typeof v==='boolean')return v?-1:0;if(v===''||v==null)return 0;const n=Number(v);if(Number.isNaN(n))fail('Type mismatch: "'+String(v).slice(0,20)+'" is not a number');return n;};
const truthy=v=>typeof v==='boolean'?v:typeof v==='number'?v!==0:String(v).toLowerCase()==='true'?true:String(v).toLowerCase()==='false'?false:num(v)!==0;
const clampInt=(v)=>Math.trunc(num(v));
const bankers=n=>{const f=Math.floor(n),d=n-f;if(Math.abs(d-.5)<1e-12)return f%2===0?f:f+1;return Math.round(n);};
const FUNCTIONS={
  len:s=>str(s).length,left:(s,n)=>str(s).slice(0,Math.max(0,clampInt(n))),right:(s,n)=>{n=Math.max(0,clampInt(n));return n?str(s).slice(-n):'';},
  mid:(s,a,n)=>{s=str(s);a=clampInt(a);if(a<1)fail('Invalid procedure call or argument: Mid');return n===undefined?s.slice(a-1):s.substr(a-1,Math.max(0,clampInt(n)));},
  ucase:s=>str(s).toUpperCase(),lcase:s=>str(s).toLowerCase(),trim:s=>str(s).replace(/^ +| +$/g,''),ltrim:s=>str(s).replace(/^ +/,''),rtrim:s=>str(s).replace(/ +$/,''),
  space:n=>' '.repeat(Math.max(0,clampInt(n))),string:(n,c)=>(typeof c==='number'?String.fromCharCode(c):str(c).slice(0,1)).repeat(Math.max(0,clampInt(n))),
  chr:n=>String.fromCharCode(clampInt(n)),asc:s=>str(s).length?str(s).charCodeAt(0):fail('Invalid procedure call or argument: Asc'),
  cstr:str,cint:v=>bankers(num(v)),clng:v=>bankers(num(v)),cdbl:num,int:v=>Math.floor(num(v)),fix:v=>Math.trunc(num(v)),abs:v=>Math.abs(num(v)),sgn:v=>Math.sign(num(v)),round:(v,d)=>{const f=10**(d===undefined?0:clampInt(d));return bankers(num(v)*f)/f;},
  isnumeric:v=>v!==''&&!Number.isNaN(Number(v)),
  replace:(s,find,rep,start,count,compare)=>{s=str(s);find=str(find);rep=str(rep);if(!find)return s;const ci=num(compare===undefined?0:compare)===1;const flags=ci?'gi':'g';let from=start===undefined?0:Math.max(0,clampInt(start)-1);let out=s.slice(from);const rx=new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),flags);let n=0;const limit=count===undefined||clampInt(count)<0?Infinity:clampInt(count);out=out.replace(rx,m=>(n++<limit?rep:m));return out;},
  instr:(a,b,c,d)=>{let start=1,s,find,ci=false;if(typeof a==='number'&&c!==undefined){start=a;s=str(b);find=str(c);ci=num(d||0)===1;}else{s=str(a);find=str(b);ci=num(c||0)===1;}if(ci){s=s.toLowerCase();find=find.toLowerCase();}return s.indexOf(find,Math.max(0,clampInt(start)-1))+1;},
  instrrev:(s,find)=>str(s).lastIndexOf(str(find))+1,
  strreverse:s=>Array.from(str(s)).reverse().join(''),
  formatnumber:(v,d)=>num(v).toFixed(d===undefined?2:clampInt(d)),
  hex:n=>clampInt(n).toString(16).toUpperCase(),oct:n=>clampInt(n).toString(8),
  strcomp:(a,b,c)=>{a=str(a);b=str(b);if(num(c||0)===1){a=a.toLowerCase();b=b.toLowerCase();}return a<b?-1:a>b?1:0;},
  array:(...v)=>v.join(',')
};
function run(program,value){
  let steps=0;const tick=()=>{if(++steps>MAX_STEPS)fail('the script ran too long (possible endless loop)');};
  const procs=new Map(),globals=new Map([['value',String(value)]]);
  const exits={};
  function evalExpr(e,scope){
    tick();
    switch(e.k){
      case 'lit':return e.v;
      case 'var':{const key=e.name;if(scope.has(key))return scope.get(key);if(globals.has(key))return globals.get(key);if(procs.has(key))return callProc(key,[],scope)??'';if(FUNCTIONS[key]&&['space'].includes(key))return FUNCTIONS[key]();fail('Variable is undefined: '+key,e.line);}
      case 'neg':return -num(evalExpr(e.a,scope));
      case 'not':return !truthy(evalExpr(e.a,scope));
      case 'bin':{
        const a=evalExpr(e.a,scope);
        if(e.op==='and'){const b=evalExpr(e.b,scope);return truthy(a)&&truthy(b);}
        if(e.op==='or'){const b=evalExpr(e.b,scope);return truthy(a)||truthy(b);}
        if(e.op==='xor'){const b=evalExpr(e.b,scope);return truthy(a)!==truthy(b);}
        const b=evalExpr(e.b,scope);
        switch(e.op){
          case '&':return str(a)+str(b);
          case '+':return typeof a==='string'&&typeof b==='string'?a+b:num(a)+num(b);
          case '-':return num(a)-num(b);case '*':return num(a)*num(b);
          case '/':{const d=num(b);if(d===0)fail('Division by zero');return num(a)/d;}
          case '\\':{const d=clampInt(b);if(d===0)fail('Division by zero');return Math.trunc(clampInt(a)/d);}
          case 'mod':{const d=clampInt(b);if(d===0)fail('Division by zero');return clampInt(a)%d;}
          case '^':return num(a)**num(b);
          case '=':case '<>':case '<':case '>':case '<=':case '>=':{
            const numeric=typeof a!=='string'&&typeof b!=='string'||(typeof a==='number'&&b!==''&&!Number.isNaN(Number(b)))||(typeof b==='number'&&a!==''&&!Number.isNaN(Number(a)));
            const x=numeric?num(a):str(a),y=numeric?num(b):str(b);
            return e.op==='='?x===y:e.op==='<>'?x!==y:e.op==='<'?x<y:e.op==='>'?x>y:e.op==='<='?x<=y:x>=y;}
        }
        fail('unsupported operator '+e.op);
      }
      case 'call':{
        const name=e.name;
        if(procs.has(name))return callProc(name,e.args.map(a=>evalExpr(a,scope)),scope)??'';
        if(Object.hasOwn(FUNCTIONS,name))return FUNCTIONS[name](...e.args.map(a=>evalExpr(a,scope)));
        if(scope.has(name)||globals.has(name))fail('Arrays and indexing are not supported ('+name+')',e.line);
        fail('"'+name+'" is not available in Q-Label VB Script (only string and number functions can run)',e.line);
      }
    }
    fail('unsupported expression');
  }
  function callProc(name,args,caller){
    const proc=procs.get(name);const scope=new Map();proc.params.forEach((n,i)=>scope.set(n,args[i]??''));
    if(proc.isFunction)scope.set(name,undefined);
    try{execBlock(proc.body,scope);}catch(signal){if(signal!==exits.proc)throw signal;}
    return proc.isFunction?scope.get(name):'';
  }
  function setVar(name,v,scope){if(scope.has(name)||!globals.has(name)&&scope!==globalScope)scope.set(name,v);else globals.set(name,v);}
  const globalScope=new Map();
  function execBlock(list,scope){for(const s of list)exec(s,scope);}
  function exec(s,scope){
    tick();
    switch(s.k){
      case 'nop':return;
      case 'def':procs.set(s.name,s);return;
      case 'dim':for(const n of s.names){const v=n.init?evalExpr(n.init,scope):'';if(scope===globalScope)globals.set(n.name,v);else scope.set(n.name,v);}return;
      case 'assign':{const v=evalExpr(s.value,scope);setVar(s.name,v,scope);return;}
      case 'expr':evalExpr(s.e,scope);return;
      case 'exit':if(s.what==='function'||s.what==='sub')throw exits.proc;if(s.what==='for'||s.what==='do'||s.what==='while')throw exits.loop;fail('unsupported Exit',s.line);
      case 'if':{for(const b of s.branches)if(truthy(evalExpr(b.cond,scope))){execBlock(b.body,scope);return;}if(s.else)execBlock(s.else,scope);return;}
      case 'for':{const from=num(evalExpr(s.from,scope)),to=num(evalExpr(s.to,scope)),step=num(evalExpr(s.step,scope));if(step===0)fail('For step cannot be zero');try{for(let i=from;step>0?i<=to:i>=to;i+=step){setVar(s.v,i,scope);execBlock(s.body,scope);}}catch(signal){if(signal!==exits.loop)throw signal;}return;}
      case 'while':{try{while(truthy(evalExpr(s.cond,scope)))execBlock(s.body,scope);}catch(signal){if(signal!==exits.loop)throw signal;}return;}
      case 'do':{try{for(;;){if(s.pre){const c=truthy(evalExpr(s.pre,scope));if(s.preUntil?c:!c)break;}execBlock(s.body,scope);if(s.post){const c=truthy(evalExpr(s.post,scope));if(s.postUntil?c:!c)break;}tick();}}catch(signal){if(signal!==exits.loop)throw signal;}return;}
      case 'select':{const subject=evalExpr(s.subject,scope);for(const c of s.cases){if(c.else||c.tests.some(t=>{const v=evalExpr(t,scope);return typeof subject==='number'||typeof v==='number'?num(subject)===num(v):str(subject)===str(v);})){execBlock(c.body,scope);return;}}return;}
    }
    fail('unsupported statement');
  }
  exits.proc=Symbol('exit-proc');exits.loop=Symbol('exit-loop');
  // hoist procedures so they can be used before their definition
  for(const s of program)if(s.k==='def')procs.set(s.name,s);
  const top=program.filter(s=>s.k!=='def');
  try{execBlock(top,globalScope);}catch(signal){if(typeof signal==='symbol')fail('Exit used outside a loop or procedure');throw signal;}
  if(procs.has('main')){
    const result=callProc('main',[],globalScope);
    return result===undefined?str(globals.get('value')):str(result);
  }
  return str(globals.get('value'));
}

/** Runs the script on `value`; throws an Error with a readable message when it is invalid or unsupported. */
function execute(source,value){
  if(!String(source||'').trim())return String(value);
  const program=parse(tokenize(source));
  return run(program,value);
}
function validate(source){if(!String(source||'').trim())return;parse(tokenize(source));}
return {execute,validate};
});
