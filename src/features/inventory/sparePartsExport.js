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

const buildFiltersSummary = ({
  searchQuery = '',
  categoryFilter = 'All Categories',
  statusFilter = 'All Status',
  showReorderOnly = false,
} = {}) => {
  const parts = [];
  if (String(searchQuery || '').trim()) {
    parts.push(`Search: "${String(searchQuery).trim()}"`);
  }
  if (categoryFilter && categoryFilter !== 'All Categories') {
    parts.push(`Category: ${categoryFilter}`);
  }
  if (statusFilter && statusFilter !== 'All Status') {
    parts.push(`Status: ${statusFilter}`);
  }
  if (showReorderOnly) {
    parts.push('Reorder Only');
  }
  return parts.length > 0 ? parts.join(' • ') : 'All Spare Parts';
};

const buildSparePartsExportRows = (parts = []) =>
  parts.map((part, idx) => ({
    'S.No': idx + 1,
    'Part ID': part.partId ?? '-',
    'Part Name': part.partName || '-',
    Category: part.derivedCategory || part.category || '-',
    UOM: part.uom || '-',
    'Min Stock (A)': part.minStockLevel ?? 0,
    'Max Stock (B)': part.maxStockLevel ?? 0,
    'Available Stock (C)': part.availableStock ?? 0,
    'Reorder Level':
      part.reorderLevel !== null && part.reorderLevel !== undefined
        ? part.reorderLevel
        : '-',
    'Lead Time': part.leadTime || '-',
    'Storage Location': part.storageLocation || '-',
    Status: part.stockStatus || '-',
  }));

export const exportSparePartsExcel = ({ parts = [] } = {}) => {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('No spare parts available to export.');
  }

  const rows = buildSparePartsExportRows(parts);
  const worksheet = XLSX.utils.json_to_sheet(rows);

  const headers = Object.keys(rows[0]);
  worksheet['!cols'] = headers.map((header) => {
    const maxCellLen = rows.reduce((max, row) => {
      const len = String(row[header] ?? '').length;
      return len > max ? len : max;
    }, header.length);
    return { wch: Math.min(Math.max(maxCellLen + 3, 10), 38) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Spare Parts List');
  XLSX.writeFile(workbook, `spare-parts-list-${getTodayDateStamp()}.xlsx`);
};

export const exportSparePartsPdf = ({
  parts = [],
  filters = {},
} = {}) => {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('No spare parts available to export.');
  }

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
  doc.text('Spare Parts List', marginX, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaLeft = `Filters: ${buildFiltersSummary(filters)}   |   Records: ${parts.length}`;
  const metaRight = `Exported: ${getExportDateTimeLabel()}`;
  doc.text(metaLeft, marginX, 52);
  doc.text(metaRight, pageWidth - marginX, 52, { align: 'right' });

  const headers = [
    'S.No',
    'Part ID',
    'Part Name',
    'Category',
    'UOM',
    'Min (A)',
    'Max (B)',
    'Available (C)',
    'Reorder Level',
    'Lead Time',
    'Storage Location',
    'Status',
  ];

  const body = parts.map((part, idx) => [
    String(idx + 1),
    String(part.partId ?? '-'),
    part.partName || '-',
    part.derivedCategory || part.category || '-',
    part.uom || '-',
    String(part.minStockLevel ?? 0),
    String(part.maxStockLevel ?? 0),
    String(part.availableStock ?? 0),
    part.reorderLevel !== null && part.reorderLevel !== undefined
      ? String(part.reorderLevel)
      : '-',
    part.leadTime || '-',
    part.storageLocation || '-',
    part.stockStatus || '-',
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
      0: { halign: 'center', cellWidth: 32 },
      1: { halign: 'center', fontStyle: 'bold' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'center', fontStyle: 'bold' },
      8: { halign: 'center' },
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

  doc.save(`spare-parts-list-${getTodayDateStamp()}.pdf`);
};
