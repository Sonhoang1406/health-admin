function csvEscape(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

function normalizeColumnWidth(value) {
  const length = String(value ?? '').trim().length;
  return Math.min(Math.max(length + 2, 12), 40);
}

export function downloadCsv(filename, rows) {
  const content = `\uFEFF${rows.map((row) => row.map(csvEscape).join(',')).join('\n')}`;
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(blobUrl);
}

export function downloadXlsx(filename, rows, { sheetName = 'Export' } = {}) {
  if (!window.XLSX) {
    throw new Error('Excel export is unavailable because the XLSX library is not loaded.');
  }

  const worksheet = window.XLSX.utils.aoa_to_sheet(rows);
  const workbook = window.XLSX.utils.book_new();
  const columnCount = Math.max(...rows.map((row) => row.length), 0);

  worksheet['!cols'] = Array.from({ length: columnCount }, (_, columnIndex) => ({
    wch: Math.max(...rows.map((row) => normalizeColumnWidth(row[columnIndex])))
  }));

  if (rows.length > 1) {
    worksheet['!autofilter'] = {
      ref: window.XLSX.utils.encode_range({
        s: { c: 0, r: 0 },
        e: { c: columnCount - 1, r: rows.length - 1 }
      })
    };
  }

  window.XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  window.XLSX.writeFile(workbook, filename);
}
