(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./print-condition'));else root.ObjectPropertyValues=factory(root.PrintCondition);})(typeof globalThis!=='undefined'?globalThis:this,function(C){
 'use strict';
 function validateObjectProperties(object){const out=[],c=object.print_when;if(c){if(!['always','never','source','expression'].includes(c.mode))out.push({code:'invalid-print-condition',message:'Invalid Print when mode.'});if(c.mode==='expression'){try{C.validate(c.expression);}catch(e){out.push({code:'invalid-print-condition',message:e.message});}}if(c.mode==='source'&&(!c.sourceId||!['empty','not-empty','equals','not-equals','less','less-equal','greater','greater-equal','begins','ends','contains'].includes(c.operator)))out.push({code:'invalid-print-condition',message:'Choose a named source and a valid condition operator.'});}return out;}
 function shouldPrintObject(object,context={}){
  if(context.mode==='design')return true;
  if(object.preprinted===true)return false;
  const c=object.print_when||{mode:'always'},errors=validateObjectProperties(object);if(errors.length)throw Error(errors[0].message);
  if(c.mode==='always')return true;if(c.mode==='never')return false;
  const definitions=context.sourceResults?.definitions||context.values?.['$qlabel.sources']?.definitions||{};
  if(c.mode==='expression')return C.evaluate(c.expression,definitions);
  return C.compare(C.sourceValue(definitions,c.sourceId),c.operator,c.value);
 }
 // The sources that the conditions of a label need. An object that is switched off (indices: the objects that a job prints) or preprinted asks for nothing.
 function conditionSources(template,indices){return [...new Set((template.elements||[]).flatMap((object,index)=>(Array.isArray(indices)?indices.includes(index):object.enabled!==false)&&object.preprinted!==true?C.sourceIds(object.print_when):[]))];}
 // The same label for the question what its data comes from (records, serial numbers): the sources of the conditions count like those of one more object.
 function withConditionSources(template,indices){const ids=conditionSources(template,indices);return ids.length?{...template,elements:[...template.elements,{dataSourceRefs:ids}]}:template;}
 // The objects of a list (without one: those that are switched on) that a record prints.
 const printedIndices=(template,data,indices)=>(template.elements||[]).map((_,i)=>i).filter(i=>(Array.isArray(indices)?indices.includes(i):template.elements[i].enabled!==false)&&shouldPrintObject(template.elements[i],{mode:'print',values:data}));
 return {validateObjectProperties,shouldPrintObject,printedIndices,conditionSources,withConditionSources,conditionSummary:C.summary};
});
