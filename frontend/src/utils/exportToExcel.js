import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Generates a descriptive, human-readable filename for exports.
 * Format: ReportName_FilterLabel_YYYY-MM-DD
 *
 * @param {string} reportName - The report type (e.g. "Orders", "Sales", "Products")
 * @param {string} [filterLabel] - The active filter/date-range label (e.g. "All-Records", "Pending", "Low-Stock")
 * @returns {string} The formatted filename WITHOUT extension
 */
export const generateExportFilename = (reportName, filterLabel) => {
  const sanitize = (str) =>
    str
      .trim()
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-|-$/g, '');

  const safeName = sanitize(reportName || 'Export');
  const safeFilter = sanitize(filterLabel || 'All-Records') || 'All-Records';

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const dateStamp = `${yyyy}-${mm}-${dd}`;

  return `${safeName}_${safeFilter}_${dateStamp}`;
};

/**
 * Safari-safe download trigger — appends an anchor to the DOM,
 * clicks it, then cleans up after a short delay.
 */
const triggerDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.visibility = 'hidden';
  link.style.position = 'absolute';
  link.style.left = '-9999px';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 150);
};

/**
 * Exports data as a real .xlsx Excel file.
 * Expects pre-formatted data where object keys are human-readable column headers.
 *
 * @param {Object[]} data         - Array of row objects with clean keys (e.g. { 'Order #': '...', 'Customer': '...' })
 * @param {string}   reportName   - Human-readable report type
 * @param {string}   [filterLabel]- Active filter description
 */
export const exportToExcel = (data, reportName, filterLabel) => {
  if (!data || data.length === 0) {
    alert('No data available to export.');
    return;
  }

  const filename = generateExportFilename(reportName, filterLabel) + '.xlsx';
  const headers = Object.keys(data[0]);

  // Build worksheet data: headers are already human-readable
  const wsData = [
    headers,
    ...data.map((row) =>
      headers.map((h) => {
        const val = row[h];
        if (val === null || val === undefined) return '';
        return val;
      })
    ),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Auto-size columns based on content width
  ws['!cols'] = headers.map((h, i) => {
    const maxLen = Math.max(
      h.length,
      ...data.map((row) => String(row[h] ?? '').length)
    );
    return { wch: Math.min(maxLen + 2, 45) };
  });

  // Style header row — bold
  const range = XLSX.utils.decode_range(ws['!ref']);
  for (let col = range.s.c; col <= range.e.c; col++) {
    const addr = XLSX.utils.encode_cell({ r: 0, c: col });
    if (ws[addr]) {
      ws[addr].s = { font: { bold: true } };
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, reportName || 'Sheet1');

  const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbOut], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  triggerDownload(blob, filename);
};

/**
 * Exports data as a styled PDF file with auto-table.
 * Expects pre-formatted data where object keys are human-readable column headers.
 *
 * @param {Object[]} data         - Array of row objects with clean keys
 * @param {string}   reportName   - Human-readable report type
 * @param {string}   [filterLabel]- Active filter description
 */
export const exportToPDF = (data, reportName, filterLabel) => {
  if (!data || data.length === 0) {
    alert('No data available to export.');
    return;
  }

  const filename = generateExportFilename(reportName, filterLabel) + '.pdf';
  const headers = Object.keys(data[0]);

  // Use landscape for tables with many columns
  const orientation = headers.length > 5 ? 'landscape' : 'portrait';
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });

  // Title header
  const title = reportName || 'Export';
  const filter = filterLabel || 'All Records';
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  doc.setFontSize(18);
  doc.setTextColor(33, 37, 41);
  doc.text(title, 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(108, 117, 125);
  doc.text(`Filter: ${filter}  •  Exported: ${dateStr}  •  ${data.length} records`, 14, 26);

  // Divider line
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.3);
  doc.line(14, 29, orientation === 'landscape' ? 283 : 196, 29);

  // Table body — headers are already human-readable
  const body = data.map((row) =>
    headers.map((h) => {
      const val = row[h];
      if (val === null || val === undefined) return '';
      return String(val);
    })
  );

  autoTable(doc, {
    startY: 33,
    head: [headers],
    body,
    theme: 'grid',
    headStyles: {
      fillColor: [41, 128, 185],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [33, 37, 41],
      cellPadding: 2.5,
    },
    alternateRowStyles: {
      fillColor: [245, 247, 250],
    },
    styles: {
      overflow: 'linebreak',
      lineColor: [220, 220, 220],
      lineWidth: 0.2,
    },
    margin: { left: 14, right: 14 },
    // Footer with page numbers
    didDrawPage: (hookData) => {
      const pageCount = doc.internal.getNumberOfPages();
      const currentPage = hookData.pageNumber;
      doc.setFontSize(8);
      doc.setTextColor(150);
      const pageWidth = doc.internal.pageSize.getWidth();
      doc.text(
        `Page ${currentPage} of ${pageCount}`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 8,
        { align: 'right' }
      );
      doc.text(title, 14, doc.internal.pageSize.getHeight() - 8);
    },
  });

  // Save
  doc.save(filename);
};
