(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('sql.js/dist/sql-asm.js'),require('../lib/database/connections'),()=>require('./source-types'));else root.DatabaseEngine=factory(root.initSqlJs,root.DatabaseImport.connections,()=>root.SourceTypes);})(typeof window==='undefined'?globalThis:window,function(init,connections,sourceTypes){
 'use strict';let engine;
 const quote=name=>'"'+String(name).replaceAll('"','""')+'"';
 // A number keeps 15 digits. A longer whole number is a code, such as an SSCC: its last digits would change, so it stays text. A long fraction is only a calculated value.
 const tooLong=value=>typeof value==='string'&&/^\s*[+-]?0*[1-9]\d{15,}\s*$/.test(value);
 const blank=value=>value===''||value==null;
 const read=value=>{const n=Number(value);if(Number.isFinite(n))return n;const text=sourceTypes()?.plainNumber(String(value).trim())??null;return text===null?NaN:Number(text);};
 const isNumber=text=>/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/.test(text);
 const infer=values=>values.some(tooLong)?'Text':shape(values);
 function shape(values){const v=values.filter(v=>!blank(v)).map(String);if(v.length&&v.every(v=>/^-?(?:0|[1-9]\d*)$/.test(v)))return 'Integer';if(v.length&&v.every(v=>/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v)))return 'Number';return 'Text';}
 function typed(value,type,number,shown=value){if(value==null)return null;if(value==='')return type==='Text'?'':null;if(type==='Integer'||type==='Number'){const n=number??read(value);if(!Number.isFinite(n)||(type==='Integer'&&!Number.isInteger(n)))throw Error('Invalid '+type+' value: '+shown);return n;}return String(value);}
 // An Excel cell has two forms, see cellForm in source-types.js: rows hold the text that is seen, table.stored the value in the file. was is the one that version 0.2046 worked with, also the other one.
 // Everything that chooses records uses was, so a label made with 0.2046 prints the same records; what is printed is the text.
 function cellOf(text,stored,asShown,value){const forms=stored===null?null:sourceTypes();return {text,stored:forms?stored:null,asShown,was:forms?forms.cellForm('was',text,stored,asShown):text,also:forms?forms.cellForm('also',text,stored,asShown):text,value};}
 // The stored forms of a column. An entry that does not fit the table is ignored.
 function storedList(table,column){const list=Object.hasOwn(table.stored||{},column)?table.stored[column]:null;return Array.isArray(list)&&list.length===table.rows.length&&list.some(v=>v!==null)&&list.every(v=>v===null||typeof v==='string')?list:null;}
 // The cells of a column with the values that are compared and calculated, and the type of these values.
 function readColumn(table,column,chosen,sql){
  const list=storedList(table,column),asShown=table.asShown===true,cells=table.rows.map((row,i)=>cellOf(list&&list[i]!==null?String(row[column]??''):row[column],list?list[i]:null,asShown)),was=cells.map(c=>c.was);
  // A long number with a stored form is a number of Excel, not a code.
  const code=cells.some(c=>c.stored===null&&tooLong(c.was)),before=code?'Text':shape(was),filled=cells.filter(c=>!blank(c.was));
  // 0.2046 compared the formatted numbers of an .xls file (1,500  25 kg) as texts. They are numbers now, but not in a SQL statement, which can cut or join them.
  const formatted=!chosen&&!sql&&!code&&before==='Text'&&list&&asShown&&filled.length>0&&filled.every(c=>isNumber(c.also));
  let type=chosen||(formatted?filled.every(c=>Number.isInteger(Number(c.also)))?'Integer':'Number':before);
  const plain=was.every(v=>blank(v)||Number.isFinite(Number(v))),number=c=>{
   if(type==='Text'||!list)return undefined;const forms=formatted?[c.also]:plain?[c.was]:[c.was,c.also];
   for(const form of forms)if(!blank(form)&&Number.isFinite(Number(form)))return Number(form);return undefined;
  };
  for(const c of cells){const n=number(c);c.value=n!==undefined&&blank(c.was)?n:typed(c.was,type,n,c.stored===null?c.was:c.text+' ('+c.stored+')');}
  if(type!=='Text'&&code){type='Text';for(const c of cells)c.value=typed(c.was,type);}
  return {type,cells,formatted,list};
 }
 // The type that a field has when the user chose none.
 const fieldType=(table,column,sql)=>readColumn(table,column,undefined,!!sql?.trim()).type;
 function validateSQL(sql){let stripped='',quoted=null;for(let i=0;i<sql.length;i++){const c=sql[i];if(quoted){if(c===quoted){if(sql[i+1]===quoted)i++;else quoted=null;}continue;}if(c==='"'||c==="'"||c==='`'){quoted=c;stripped+=' ';}else stripped+=c;}
  if(quoted||!/^\s*SELECT\b/i.test(stripped)||stripped.trim().replace(/;$/,'').includes(';')||/--|\/\*/.test(stripped))throw Error('Use one SELECT statement.');
  return stripped;
 }
 // The source column of each result column, for its texts: the declared type that a view reports, nothing for a calculated value. A UNION takes its records from several places, so each SELECT is asked by itself; inside a subquery that is not possible.
 function origins(db,sql,count){try{
  const parts=[''];let depth=0,tail=false;
  for(const token of sql.replace(/;\s*$/,'').match(/'(?:[^']|'')*'|"(?:[^"]|"")*"|`(?:[^`]|``)*`|\[[^\]]*\]|[@:$][A-Za-z_]\w*|\?\d*|[\w\u0080-\uffff]+|[^]/g)){
   if(token==='(')depth++;if(token===')')depth--;
   if(/^(?:UNION|EXCEPT|INTERSECT)$/i.test(token)){if(depth)return [];parts.push('');continue;}
   if(!depth&&/^(?:ORDER|LIMIT)$/i.test(token))tail=true;
   if(!tail&&!(/^ALL$/i.test(token)&&!parts.at(-1).trim()))parts[parts.length-1]+=/^(?:[@:$]\w|\?)/.test(token)?' NULL ':token;
  }
  const found=parts.map((part,i)=>{db.run('CREATE TEMP VIEW "qlabel origins '+i+'" AS '+part);return db.exec('PRAGMA table_info("qlabel origins '+i+'")')[0].values.map(info=>info[2]);});
  return found.every(types=>types.length===count)?found[0].map((_,i)=>found.map(types=>types[i])):[];
 }catch(_){return [];}}
 // SQLite reads the prompt 100 as a number beside a number column, but not 1,500 or 15%. Beside a text column a prompt stays text.
 const NAME='(?:"(?:[^"]|"")*"|\\[[^\\]]*\\]|`(?:[^`]|``)*`|[\\w\\u0080-\\uffff]+)',COLUMN='((?:'+NAME+'\\s*\\.\\s*)?'+NAME+')',PROMPT='[@:$][A-Za-z_]\\w*',VALUE="(?:"+PROMPT+"|-?[\\d.]+|'(?:[^']|'')*')",COMPARE='(?:<=|>=|<>|!=|==|=|<|>)';
 const PROMPTS=new RegExp(COLUMN+'(\\s*(?:'+COMPARE+'\\s*'+VALUE+'|(?:NOT\\s+)?BETWEEN\\s*'+VALUE+'\\s*AND\\s*'+VALUE+'|(?:NOT\\s+)?IN\\s*\\(\\s*'+VALUE+'(?:\\s*,\\s*'+VALUE+')*\\s*\\)))|('+PROMPT+'\\s*'+COMPARE+'\\s*)'+COLUMN+"|'(?:[^']|'')*'|"+NAME,'gi');
 function readPrompts(sql,prompts,numeric){
  const plain=text=>text.replace(new RegExp("'(?:[^']|'')*'|"+PROMPT,'g'),token=>{if(token[0]==="'")return token;const value=prompts[token.slice(1)],n=typeof value==='string'&&Number.isNaN(Number(value))?read(value):NaN;return Number.isFinite(n)?' '+n+' ':token;});
  return sql.replace(PROMPTS,(all,left,tail,head,right)=>left&&numeric(left)?left+plain(tail):right&&numeric(right)?plain(head)+right:all);
 }
 function fieldColumns(rows,fallback=[]){return [...new Set(rows.flatMap(row=>Object.keys(row)))].length?[...new Set(rows.flatMap(row=>Object.keys(row)))]:fallback;}
 function matches(cell,c,ignoreCase,prompts){
  const b=c.prompt?prompts[c.prompt]:c.value;if(c.prompt&&!Object.hasOwn(prompts,c.prompt))throw Error('Missing query prompt: '+c.prompt);
  const {value,was,also,text,stored}=cell,two=stored!==null,numeric=typeof value==='number',fold=v=>ignoreCase?String(v??'').toLocaleLowerCase():String(v??''),wanted=fold(b),number=numeric?read(b):NaN;
  const same=()=>number===value||(two?sourceTypes().sameCell(b??'',was,also,fold):fold(was)===wanted);
  const find=name=>(value!=null||two)&&(fold(was)[name](wanted)||fold(also)[name](wanted)||numeric&&(fold(value)[name](wanted)||String(value)[name](String(Number(b)))));
  // Two values in the order in which they are compared. A number is compared with a typed text only when it is seen as a code, such as LOT-0001.
  const pair=()=>{
   const clock=two&&sourceTypes().clockPair(b,was,also);if(clock)return clock;if(numeric&&!Number.isNaN(number))return [value,number];
   if(two&&Number.isNaN(read(b))&&(isNumber(was)||isNumber(also))&&Number.isNaN(read(text)))return [fold(text),wanted];
   return numeric&&!cell.formatted?[NaN,NaN]:[fold(was),wanted];
  };
  const order=test=>value!=null&&test(...pair());
  switch(c.operator){case 'isEmpty':return blank(was);case 'isNotEmpty':return !blank(was);case 'eq':return value==null?two&&wanted!==''&&fold(also)===wanted:same();case 'ne':return value!=null&&!same();case 'gt':return order((x,y)=>x>y);case 'gte':return order((x,y)=>x>=y);case 'lt':return order((x,y)=>x<y);case 'lte':return order((x,y)=>x<=y);case 'contains':return find('includes');case 'starts':return find('startsWith');case 'ends':return find('endsWith');default:if(value==null)return false;throw Error('Unknown filter operator.');}
 }
 function groupRows(rows,config={},same=(a,b)=>rows[a][config.breakField]===rows[b][config.breakField],stored=null){const max=Number(config.maximum??1);if(!Number.isInteger(max)||max<1||max>10000)throw Error('Records per item must be between 1 and 10,000.');if(max===1&&!config.combineField)return rows.map(row=>({...row}));const groups=[];let current=[];for(const index of rows.keys()){if(current.length&&(current.length>=max||(config.breakField&&!same(index,current[0])))){groups.push(current);current=[];}current.push(index);}if(current.length)groups.push(current);
  const join=(list,combine)=>groups.map(group=>{const out={...list[group[0]]};for(let i=1;i<group.length;i++)for(const [key,value]of Object.entries(list[group[i]]))out[key+' ['+(i+1)+']']=value;if(config.combineField)out[config.combineField+' [+]']=combine(group);return out;});
  if(stored){const joined=join(stored,()=>null);stored.length=0;for(const row of joined)stored.push(row);}
  return join(rows,group=>group.map(i=>rows[i][config.combineField]??'').join(config.separator??'\n'));
 }
 async function query(connection){const custom=connection.sql?.trim(),SQL=custom?await (engine||(engine=init())):null,db=SQL?new SQL.Database():null;try{
  const tables=connection.tables||[{name:connection.name||'Records',columns:fieldColumns(connection.rawRows||connection.rows||[]),rows:connection.rawRows||connection.rows||[]}];
  // Types are for comparing, sorting and calculating. What is printed keeps the characters of the source: 12.50 must not become 12.5.
  // With a SQL statement the text is found by the source column and the value, so every column gets its own declared type (SQLite sees INTEGER, REAL or TEXT in it). Where one column writes a value in two ways the value itself is printed, not the text of another record.
  const written=new Map(),numeric=new Map(),sources=[];
  for(const [t,table]of tables.entries()){const columns=table.columns||fieldColumns(table.rows);if(!columns.length)throw Error('Table has no fields.');const fields=columns.map((c,i)=>{const {type,cells,formatted,list}=readColumn(table,c,connection.fieldTypes?.[c],custom),key=String(c).toLowerCase();numeric.set(key,type!=='Text'&&numeric.get(key)!==false);const declared=(type==='Text'?'TEXT':type==='Integer'?'INTEGER':'REAL')+'_'+t+'_'+i;
    if(custom){const texts=new Map();if(type!=='Text'||list)for(const cell of cells)if(cell.value!==null){const old=texts.get(cell.value),next={text:String(cell.text),stored:cell.stored,asShown:cell.asShown};texts.set(cell.value,!texts.has(cell.value)?next:!old||old.text!==next.text?null:old.stored===next.stored?old:{...old,stored:null});}written.set(declared,type==='Text'&&!list?null:texts);}
    return {c,cells,declared,formatted,type};});sources.push(fields);
   if(!custom)continue;
   db.run('CREATE TABLE '+quote(table.alias||table.name)+' ('+fields.map(f=>quote(f.c)+' '+f.declared).join(',')+')');const stmt=db.prepare('INSERT INTO '+quote(table.alias||table.name)+' VALUES ('+columns.map(()=>'?').join(',')+')');try{db.run('BEGIN');for(const at of table.rows.keys())stmt.run(fields.map(f=>f.cells[at].value));db.run('COMMIT');}finally{stmt.free();}}
  const first=tables[connection.tableIndex||0];let rows=first.rows,columns=first.columns||fieldColumns(rows);
  // With no SQL the typed cells already contain the complete result in source order.
  const prompts=connection.prompts||{};let sql=custom;
  if(custom){validateSQL(sql);
  const params={};for(const [key,value]of Object.entries(prompts)){params['@'+key]=value;params[':'+key]=value;params['$'+key]=value;}
  for(const match of validateSQL(sql).matchAll(/[@:$]([A-Za-z_]\w*)/g))if(!Object.hasOwn(prompts,match[1]))throw Error('Missing query prompt: '+match[1]);
  if(custom)sql=readPrompts(sql,prompts,name=>numeric.get(name.match(new RegExp(NAME+'$'))[0].replace(/^["`[]|["`\]]$/g,'').replaceAll('""','"').replaceAll('``','`').toLowerCase()));
  const stmt=db.prepare(sql);rows=[];try{stmt.bind(params);columns=stmt.getColumnNames();while(stmt.step()){rows.push(stmt.getAsObject());}}finally{stmt.free();}
  }
  const aliases=connection.fieldAliases||{};const names=columns.map(c=>aliases[c]||c);if(new Set(names).size!==names.length||names.some(n=>['__proto__','prototype','constructor'].includes(n)))throw Error('Field aliases must be unique and valid.');const places=custom?origins(db,sql,columns.length):[];
  const recorded=(value,i)=>{let found=null;if(value===null)return null;for(const place of places[i]||[null]){if(!written.has(place))return null;const texts=written.get(place);if(texts?!texts.has(value):typeof value!=='string')continue;const next=texts?texts.get(value):{text:value,stored:null,asShown:false};if(!next||found&&found.text!==next.text)return null;found=found&&found.stored!==next.stored?{...found,stored:null}:next;}return found;};
  // The cells of the result: with the value that chooses and sorts, and the text that is printed. A number that is written the plain way stays a number, as before.
  const cellAt=(row,index,c,i)=>{let cell,sorted;if(custom){const value=row[c],from=recorded(value,i);cell=from?cellOf(from.text,from.stored,from.asShown,value):cellOf(value,null,false,value);}else{const field=sources[tables.indexOf(first)][i];cell=field.cells[index];cell.formatted=field.formatted;sorted=field.type!=='Text';}
   const {text,stored,value}=cell;cell.key=(custom?typeof value==='number':sorted)?isNumber(stored??'')?Number(stored):value:value===null?null:stored??value;
   cell.out=typeof value==='number'?typeof text==='string'&&String(value)!==text?text:value:stored!==null?text:value;return cell;};
  let records=rows.map((row,index)=>Object.fromEntries(columns.map((c,i)=>[aliases[c]||c,cellAt(row,index,c,i)])));columns=names;
  const filter=connection.filter||{},conditions=filter.conditions||[];for(const c of conditions)if(!columns.includes(c.field))throw Error('Unknown filter field: '+c.field);if(conditions.length)records=records.filter(record=>filter.mode==='or'?conditions.some(c=>matches(record[c.field],c,filter.ignoreCase!==false,prompts)):conditions.every(c=>matches(record[c.field],c,filter.ignoreCase!==false,prompts)));
  const sort=connection.sort||[];for(const s of sort)if(!columns.includes(s.field))throw Error('Unknown sort field: '+s.field);if(sort.length)records=records.map((record,index)=>({record,index})).sort((a,b)=>{for(const s of sort){const x=a.record[s.field].key,y=b.record[s.field].key,d=x==null?(y==null?0:-1):y==null?1:typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:filter.ignoreCase===false?'variant':'base'});if(d)return s.descending?-d:d;}return a.index-b.index;}).map(item=>item.record);
  if(connection.limitEnabled){const n=Number(connection.limit);if(!Number.isSafeInteger(n)||n<1)throw Error('Row limit must be a positive whole number.');records=records.slice(0,n);}
  const recordOptions=connection.recordsPerItem||{};for(const key of ['breakField','combineField'])if(recordOptions[key]&&!columns.includes(recordOptions[key]))throw Error('Unknown grouping field: '+recordOptions[key]);
  const part=name=>records.map(record=>Object.fromEntries(columns.map(c=>[c,record[c][name]]))),stored=part('stored'),{breakField}=recordOptions;
  rows=groupRows(part('out'),recordOptions,(a,b)=>{const x=records[a][breakField],y=records[b][breakField];return x.value===y.value||String(x.was??'')===String(y.was??'');},stored);columns=fieldColumns(rows,columns);
  const lists=columns.map(c=>[c,stored.map(record=>record[c]??null)]).filter(([,list])=>list.some(value=>value!==null));return {rows,columns,...(lists.length&&{stored:Object.fromEntries(lists)})};
 }finally{db?.close();}}
 function bind(template,connection,result){return connections.commit(template,connection,result);}
 return {infer,fieldType,typed,validateSQL,query,groupRows,bind};
});
