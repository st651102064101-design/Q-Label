'use strict';
const messages=Object.freeze({
 INVALID_TABLE_SELECTION:'Choose a valid table before reading records.',
 INVALID_SCHEMA:'The database returned invalid table metadata or records.',
 SCHEMA_CHANGED:'The table fields changed. Review the table and select its fields again.',
 PREVIEW_LIMIT:'Preview between 1 and 50 records.',
 SNAPSHOT_ROW_LIMIT:'The selected table exceeds 10,000 records. Choose a smaller table or view.',
 SNAPSHOT_BYTE_LIMIT:'The selected records exceed 32 MiB. Choose a smaller data set.',
 SNAPSHOT_TABLE_LIMIT:'Select between 1 and 64 tables.',
 INCOMPLETE_SNAPSHOT:'The database did not return a complete data set. No records were replaced.',
 DATABASE_CLOSED:'The database connection is closed.',
 DATABASE_CANCELLED:'This database request was cancelled.',
 TEXT_DECODING_FAILED:'Could not decode this text file with the selected Encoding. Choose Auto for Unicode BOM files, or the matching manual encoding for legacy files.',
 TEXT_ENCODING_UNSUPPORTED:'UTF-32 text files are not supported. Save the file as UTF-8 or UTF-16, then retry.',
 PROVIDER_ERROR:'Could not read the database. Check its source and connection settings.',
});
class DatabaseProviderError extends Error{
 constructor(code){super(messages[code]||messages.PROVIDER_ERROR);this.name='DatabaseProviderError';this.code=Object.hasOwn(messages,code)?code:'PROVIDER_ERROR';}
}
module.exports={DatabaseProviderError,isDatabaseProviderErrorCode:code=>Object.hasOwn(messages,code),providerErrorMessage:code=>messages[code]||messages.PROVIDER_ERROR};
