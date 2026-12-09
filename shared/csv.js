'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.M3_CSV = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function stringifyCell(value) {
    if (value === null || value === undefined) return '';
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  function escapeCsvCell(value, delimiter = ',') {
    const str = stringifyCell(value);
    if (
      str.includes(delimiter) ||
      str.includes('"') ||
      str.includes('\r') ||
      str.includes('\n')
    ) {
      return '"' + str.replaceAll('"', '""') + '"';
    }
    return str;
  }

  function recordsToCsv(rows, options = {}) {
    if (!Array.isArray(rows) || rows.length === 0) return '';
    const delimiter = typeof options.delimiter === 'string' && options.delimiter ? options.delimiter : ',';
    const bom = options.bom !== false;

    const columns = [];
    const seen = new Set();
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          columns.push(key);
        }
      }
    }
    if (!columns.length) return '';

    const lines = [columns.map((c) => escapeCsvCell(c, delimiter)).join(delimiter)];
    for (const row of rows) {
      const rec = row && typeof row === 'object' ? row : {};
      lines.push(columns.map((c) => escapeCsvCell(rec[c], delimiter)).join(delimiter));
    }

    return (bom ? '\uFEFF' : '') + lines.join('\r\n') + '\r\n';
  }

  return {
    escapeCsvCell,
    recordsToCsv,
  };
});
