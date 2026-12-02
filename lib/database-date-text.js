'use strict';
// A date read from a database file becomes a plain date, not a JavaScript Date string or an ISO timestamp with a Z:
// 2026-01-02 for a date, 2026-01-02 13:45:00 when there is a time (the file stores them without a zone, read as UTC).
function databaseDateText(date){
  if(!(date instanceof Date)||Number.isNaN(date.getTime()))return '';
  const two=n=>String(n).padStart(2,'0'),day=date.getUTCFullYear()+'-'+two(date.getUTCMonth()+1)+'-'+two(date.getUTCDate());
  const time=two(date.getUTCHours())+':'+two(date.getUTCMinutes())+':'+two(date.getUTCSeconds());
  return time==='00:00:00'?day:day+' '+time;
}
module.exports={databaseDateText};
