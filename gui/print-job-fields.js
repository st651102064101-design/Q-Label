(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PrintJobFields = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PRINT_JOB_FIELDS = [
    ['applicationEdition', 'Application Edition'],
    ['applicationVersion', 'Application Version'],
    ['computerName', 'Computer Name'],
    ['databaseFileName', 'Database File Name'],
    ['documentComment', 'Document Comment'],
    ['documentLastModifiedTime', 'Document Last Modified Time'],
    ['documentLatestSaveNumber', 'Document Latest Save Number'],
    ['documentName', 'Document Name'],
    ['documentRevision', 'Document Revision'],
    ['page', 'Page Number'],
    ['printJobName', 'Print Job Name'],
    ['printJobStartTime', 'Print Job Start Time'],
    ['printedTemplateNumber', 'Printed Template Number'],
    ['printedTemplateNumbersOnPage', 'Printed Template Numbers on Page'],
    ['printerDriver', 'Printer Driver'],
    ['printer', 'Printer Name'],
    ['printerPort', 'Printer Port'],
    ['recordNumber', 'Record Number'],
    ['recordNumbersOnPage', 'Record Numbers on Page'],
    ['templateName', 'Template Name'],
    ['total', 'Total Number of Pages'],
    ['totalPrintedItems', 'Total Number of Printed Items'],
    ['totalRecords', 'Total Number of Records'],
    ['userName', 'User Name']
  ];

  const LABEL_BY_KEY = Object.fromEntries(PRINT_JOB_FIELDS);
  const LEGACY_JOB_ALIASES = {
    jobId: 'printJobName',
    document: 'documentName',
    file: 'templateName',
    application: 'applicationEdition',
    version: 'applicationVersion',
    date: 'printJobStartTime'
  };

  function resolveJobKey(key) {
    return LEGACY_JOB_ALIASES[key] || key;
  }

  function lookupJobValue(values, key) {
    if (key == null || key === '') return undefined;
    if (Object.prototype.hasOwnProperty.call(values, key)) return values[key];
    const mapped = LEGACY_JOB_ALIASES[key];
    if (mapped && Object.prototype.hasOwnProperty.call(values, mapped)) return values[mapped];
    const resolved = resolveJobKey(key);
    if (resolved !== key && Object.prototype.hasOwnProperty.call(values, resolved)) return values[resolved];
    return undefined;
  }

  // The start time as BarTender shows it, in the time of the computer: 12/28/26 04:41:51 PM.
  function startTimeText(value) {
    const time = new Date(value), two = number => String(number).padStart(2, '0');
    if (!Number.isFinite(time.getTime())) return String(value ?? '');
    return `${two(time.getMonth() + 1)}/${two(time.getDate())}/${two(time.getFullYear() % 100)} ${two(time.getHours() % 12 || 12)}:${two(time.getMinutes())}:${two(time.getSeconds())} ${time.getHours() < 12 ? 'AM' : 'PM'}`;
  }

  function buildPrintJobValues(context = {}, document = {}) {
    context = { ...context.jobFields, ...context };
    const now = context.now != null ? new Date(context.now) : new Date();
    const index = Number(context.index || 0);
    const total = Number(context.total || 1);
    const recordIndex = Number(context.recordIndex ?? context.index ?? 0);
    // Without a database there is no record: BarTender shows 0.
    const totalRecords = context.totalRecords ?? 0;
    const recordNumber = context.recordNumber ?? (Number(totalRecords) > 0 ? recordIndex + 1 : 0);
    const values = {
      applicationEdition: context.applicationEdition ?? 'Q-Label',
      applicationVersion: context.applicationVersion ?? context.version ?? '',
      computerName: context.computerName ?? '',
      databaseFileName: context.databaseFileName ?? context.databaseFile ?? '',
      documentComment: context.documentComment ?? document.comment ?? '',
      documentLastModifiedTime: context.documentLastModifiedTime ?? document.modified ?? '',
      documentLatestSaveNumber: String(context.documentLatestSaveNumber ?? document.saveNumber ?? ''),
      documentName: context.documentName ?? context.document ?? document.name ?? '',
      documentRevision: context.documentRevision ?? document.revision ?? '',
      page: index + 1,
      printJobName: context.printJobName ?? context.jobId ?? '',
      printJobStartTime: context.printJobStartTime ?? context.date ?? (Number.isFinite(now.getTime()) ? now.toISOString() : ''),
      printedTemplateNumber: String(context.printedTemplateNumber ?? index + 1),
      printedTemplateNumbersOnPage: String(context.printedTemplateNumbersOnPage ?? `${index + 1}-${index + 1}`),
      printerDriver: context.printerDriver ?? '',
      printer: context.printer ?? '',
      printerPort: context.printerPort ?? '',
      recordNumber: String(recordNumber),
      recordNumbersOnPage: String(context.recordNumbersOnPage ?? `${recordNumber}-${recordNumber}`),
      templateName: context.templateName ?? context.file ?? '',
      total,
      totalPrintedItems: String(context.totalPrintedItems ?? total),
      totalRecords: String(totalRecords),
      userName: context.userName ?? '',
      copies: context.copies ?? 1,
      jobId: context.jobId ?? '',
      document: document.name ?? context.document ?? '',
      file: context.file ?? '',
      application: context.application ?? 'Q-Label',
      version: context.applicationVersion ?? context.version ?? '',
      date: context.printJobStartTime ?? context.date ?? (Number.isFinite(now.getTime()) ? now.toISOString() : '')
    };
    return values;
  }

  function isKnownJobKey(key) {
    if (LABEL_BY_KEY[key] || LEGACY_JOB_ALIASES[key] || key === 'copies') return true;
    return resolveJobKey(key) in LABEL_BY_KEY;
  }

  function defaultFieldName(key) {
    const resolved = resolveJobKey(key);
    if (/^[A-Za-z][A-Za-z0-9_.-]*$/.test(resolved)) return resolved;
    return 'jobField';
  }

  return {
    PRINT_JOB_FIELDS,
    LABEL_BY_KEY,
    LEGACY_JOB_ALIASES,
    resolveJobKey,
    lookupJobValue,
    startTimeText,
    buildPrintJobValues,
    isKnownJobKey,
    defaultFieldName
  };
});
