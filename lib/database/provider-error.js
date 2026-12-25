'use strict';
const messages=Object.freeze({
 INVALID_TABLE_SELECTION:'Choose a valid table before reading records.',
 INVALID_SCHEMA:'The database returned invalid table metadata or records.',
 SCHEMA_CHANGED:'The table fields changed. Review the table and select its fields again.',
 PREVIEW_LIMIT:'Preview between 1 and 50 records.',
 SNAPSHOT_ROW_LIMIT:'The provider could not return all records.',
 SNAPSHOT_BYTE_LIMIT:'The database response exceeds the available buffer.',
 SNAPSHOT_TABLE_LIMIT:'Select between 1 and 64 tables.',
 INCOMPLETE_SNAPSHOT:'The database did not return a complete data set. No records were replaced.',
 DATABASE_CLOSED:'The database connection is closed.',
 DATABASE_CANCELLED:'This database request was cancelled.',
 TEXT_DECODING_FAILED:'Could not decode this text file with the selected Encoding. Choose Auto for Unicode BOM files, or the matching manual encoding for legacy files.',
 TEXT_ENCODING_UNSUPPORTED:'UTF-32 text files are not supported. Save the file as UTF-8 or UTF-16, then retry.',
 LOGIN_FAILED:'The server refused the login. Check the user name, the password and the kind of authentication.',
 DATABASE_NOT_FOUND:'The server has no such database, or this user may not open it. Check the database name.',
 SERVER_UNREACHABLE:'Could not reach the database server. Check the server name, the instance or port, the network and the firewall.',
 CONNECTION_TIMEOUT:'The database did not answer in time. Check the server and the network, then try again.',
 CERTIFICATE_NOT_TRUSTED:'This PC does not trust the certificate of the server. Install a trusted certificate, or choose Trust server certificate if you know this server.',
 PERMISSION_DENIED:'This user may not read the table or view. Ask the administrator of the database for permission to read it.',
 DRIVER_NOT_FOUND:'The driver, provider or data source name (DSN) was not found on this PC. Install it or choose another one.',
 FILE_NOT_FOUND:'The file was not found. It may have been moved, renamed or deleted, or its drive is not connected.',
 FILE_IN_USE:'The file is in use by another program, or you may not open it. Close it there, then try again.',
 FILE_PASSWORD:'The file is protected by a password. Enter the correct password, or save a copy without a password.',
 FILE_FORMAT:'The file is damaged or is not of the chosen type. Open it in its own program, save it again, then retry.',
 DUPLICATE_COLUMNS:'The table has blank or repeated column names. Give each column its own name, then try again.',
 PROVIDER_ERROR:'Could not read the database. Check its source and connection settings.',
});
class DatabaseProviderError extends Error{
 constructor(code){super(messages[code]||messages.PROVIDER_ERROR);this.name='DatabaseProviderError';this.code=Object.hasOwn(messages,code)?code:'PROVIDER_ERROR';}
}
// A sentence that our own file readers wrote about the file. Never wrap the text of a driver in it: that may hold a password.
class DatabaseFileError extends Error{
 constructor(message){const text=String(message??'').replace(/\s+/g,' ').trim();super(text.length>400?text.slice(0,399)+'…':text||messages.PROVIDER_ERROR);this.name='DatabaseFileError';this.code='FILE_UNREADABLE';}
}
module.exports={DatabaseProviderError,DatabaseFileError,isDatabaseProviderErrorCode:code=>Object.hasOwn(messages,code),providerErrorMessage:code=>messages[code]||messages.PROVIDER_ERROR};
