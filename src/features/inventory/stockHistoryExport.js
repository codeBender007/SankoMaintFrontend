import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

const getTodayDateStamp = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getExportDateTimeLabel = () =>
  new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const getDateRangeLabel = (fromDate, toDate) => {
  if (fromDate && toDate) return `${fromDate} to ${toDate}`;
  if (fromDate) return `From ${fromDate}`;
  if (toDate) return `Up to ${toDate}`;
  return 'All Dates';
};

const buildExportRows = (transactions, getCleanPartName) =>
  transactions.map((txn) => ({
    'Transaction ID': txn.transactionId || '-',
    Part: getCleanPartName(txn),
    Type: txn.transactionType || '-',
    Quantity: `${txn.transactionType === 'Stock In' ? '+' : '-'}${txn.quantity ?? 0}`,
    'Previous Stock': txn.previousStock ?? 0,
    'Updated Stock': txn.updatedStock ?? 0,
    Machine: txn.machine || '-',
    'Issued To / Reference': txn.party || '-',
    Purpose: txn.purpose || '-',
    Date: txn.transactionDate || '-',
    'Updated By': txn.updatedBy || '-',
  }));

export const exportStockHistoryExcel = ({
  transactions = [],
  getCleanPartName,
}) => {
  if (!Array.isArray(transactions) || transactions.length === 0) return;

  const rows = buildExportRows(transactions, getCleanPartName);
  const worksheet = XLSX.utils.json_to_sheet(rows);

  const headers = Object.keys(rows[0]);
  worksheet['!cols'] = headers.map((header) => {
    const maxCellLen = rows.reduce((max, row) => {
      const len = String(row[header] ?? '').length;
      return len > max ? len : max;
    }, header.length);
    return { wch: Math.min(Math.max(maxCellLen + 3, 12), 40) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Stock History');
  XLSX.writeFile(workbook, `stock-history_${getTodayDateStamp()}.xlsx`);
};

export const exportStockHistoryPdf = ({
  transactions = [],
  getCleanPartName,
  fromDate = '',
  toDate = '',
}) => {
  if (!Array.isArray(transactions) || transactions.length === 0) return;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 32;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('Spare Parts - Stock History', marginX, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaLeft = `Date Range: ${getDateRangeLabel(fromDate, toDate)}   |   Records: ${transactions.length}`;
  const metaRight = `Exported: ${getExportDateTimeLabel()}`;
  doc.text(metaLeft, marginX, 52);
  doc.text(metaRight, pageWidth - marginX, 52, { align: 'right' });

  const headers = [
    'Transaction ID',
    'Part',
    'Type',
    'Qty',
    'Prev Stock',
    'Updated Stock',
    'Machine',
    'Issued To / Ref',
    'Purpose',
    'Date',
    'Updated By',
  ];

  const body = transactions.map((txn) => [
    txn.transactionId || '-',
    getCleanPartName(txn),
    txn.transactionType || '-',
    `${txn.transactionType === 'Stock In' ? '+' : '-'}${txn.quantity ?? 0}`,
    String(txn.previousStock ?? 0),
    String(txn.updatedStock ?? 0),
    txn.machine || '-',
    txn.party || '-',
    txn.purpose || '-',
    txn.transactionDate || '-',
    txn.updatedBy || '-',
  ]);

  autoTable(doc, {
    startY: 64,
    margin: { left: marginX, right: marginX, bottom: 36 },
    head: [headers],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [12, 27, 214],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      3: { halign: 'center', fontStyle: 'bold' },
      4: { halign: 'center' },
      5: { halign: 'center', fontStyle: 'bold' },
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 16,
      { align: 'right' }
    );
  }

  doc.save(`stock-history_${getTodayDateStamp()}.pdf`);
};
