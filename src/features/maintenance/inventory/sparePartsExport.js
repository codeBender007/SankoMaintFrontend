import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import sankoLogo from '../../../assets/images/login-logo.png';

const SPARE_PARTS_DOC_META = {
  companyName: 'SANKO GOSEI TECHNOLOGY INDIA PVT LTD',
  title: 'SPARE PARTS LIST',
  docNo: 'Doc. No.- STD/MNT/F02',
  revNo: 'Rev. No.- 00',
  revDate: 'Rev. Date - 18.11.2018',
};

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

const dataUrlToUint8Array = (dataUrl) => {
  const commaIdx = String(dataUrl || '').indexOf(',');
  if (commaIdx === -1) return null;
  const base64 = dataUrl.slice(commaIdx + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const loadLogoAsset = async (src) => {
  // Primary path: render via Image + Canvas so we always get clean PNG data URL,
  // raw PNG bytes, and exact natural pixel dimensions regardless of asset format.
  const fromCanvas = await new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width || 120;
        const height = img.naturalHeight || img.height || 80;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        const bytes = dataUrlToUint8Array(dataUrl);
        resolve({ dataUrl, bytes, width, height });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

  if (fromCanvas?.dataUrl && fromCanvas?.bytes) {
    return fromCanvas;
  }

  // Fallback path: fetch raw bytes directly (works even if canvas is unavailable)
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return {
      dataUrl: `data:image/png;base64,${btoa(binary)}`,
      bytes,
      width: 120,
      height: 80,
    };
  } catch {
    return null;
  }
};

const injectLogoIntoXlsx = (xlsxBytes, logoAsset) => {
  if (!logoAsset?.bytes || logoAsset.bytes.length === 0) {
    return xlsxBytes;
  }

  const files = unzipSync(xlsxBytes);
  const sheetPath = 'xl/worksheets/sheet1.xml';
  const contentTypesPath = '[Content_Types].xml';
  if (!files[sheetPath] || !files[contentTypesPath]) {
    return xlsxBytes;
  }

  // Target display height ~52 px inside header rows 1-3 (rows total ~66 pt ≈ 88 px)
  const targetPxH = 54;
  const aspect =
    logoAsset.height > 0 ? logoAsset.width / logoAsset.height : 1.4;
  const targetPxW = Math.min(Math.round(targetPxH * aspect), 118);
  const EMU_PER_PX = 9525;
  const cx = targetPxW * EMU_PER_PX;
  const cy = targetPxH * EMU_PER_PX;

  // 1. Add PNG media file
  files['xl/media/image1.png'] = logoAsset.bytes;

  // 2. Add drawing XML anchored at top-left (col 0, row 0) with slight padding
  const drawingXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '  <xdr:oneCellAnchor>',
    '    <xdr:from>',
    '      <xdr:col>0</xdr:col>',
    '      <xdr:colOff>57150</xdr:colOff>',
    '      <xdr:row>0</xdr:row>',
    '      <xdr:rowOff>47625</xdr:rowOff>',
    '    </xdr:from>',
    `    <xdr:ext cx="${cx}" cy="${cy}"/>`,
    '    <xdr:pic>',
    '      <xdr:nvPicPr>',
    '        <xdr:cNvPr id="2" name="Sanko Gosei Logo"/>',
    '        <xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>',
    '      </xdr:nvPicPr>',
    '      <xdr:blipFill>',
    '        <a:blip r:embed="rId1"/>',
    '        <a:stretch><a:fillRect/></a:stretch>',
    '      </xdr:blipFill>',
    '      <xdr:spPr>',
    '        <a:xfrm><a:off x="0" y="0"/>' + `<a:ext cx="${cx}" cy="${cy}"/>` + '</a:xfrm>',
    '        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>',
    '      </xdr:spPr>',
    '    </xdr:pic>',
    '    <xdr:clientData/>',
    '  </xdr:oneCellAnchor>',
    '</xdr:wsDr>',
  ].join('\n');
  files['xl/drawings/drawing1.xml'] = strToU8(drawingXml);

  // 3. Add drawing relationships -> image1.png
  const drawingRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>',
    '</Relationships>',
  ].join('\n');
  files['xl/drawings/_rels/drawing1.xml.rels'] = strToU8(drawingRelsXml);

  // 4. Add/update sheet1 relationships -> drawing1.xml
  const sheetRelsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
  let drawingRelId = 'rId1';
  if (files[sheetRelsPath]) {
    let existingRels = strFromU8(files[sheetRelsPath]);
    const matches = Array.from(existingRels.matchAll(/Id="rId(\d+)"/g));
    const maxId = matches.reduce(
      (max, m) => Math.max(max, Number(m[1]) || 0),
      0
    );
    drawingRelId = `rId${maxId + 1}`;
    const relTag = `<Relationship Id="${drawingRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>`;
    existingRels = existingRels.replace(
      '</Relationships>',
      `${relTag}</Relationships>`
    );
    files[sheetRelsPath] = strToU8(existingRels);
  } else {
    const sheetRelsXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>',
      '</Relationships>',
    ].join('\n');
    files[sheetRelsPath] = strToU8(sheetRelsXml);
  }

  // 5. Reference drawing inside sheet1.xml
  let sheetXml = strFromU8(files[sheetPath]);
  if (!sheetXml.includes('xmlns:r=')) {
    sheetXml = sheetXml.replace(
      '<worksheet ',
      '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    );
  }
  if (!sheetXml.includes('<drawing ')) {
    sheetXml = sheetXml.replace(
      '</worksheet>',
      `<drawing r:id="${drawingRelId}"/></worksheet>`
    );
  }
  files[sheetPath] = strToU8(sheetXml);

  // 6. Register PNG content type & drawing override in [Content_Types].xml
  let contentTypesXml = strFromU8(files[contentTypesPath]);
  if (!/Extension="png"/i.test(contentTypesXml)) {
    contentTypesXml = contentTypesXml.replace(
      '</Types>',
      '<Default Extension="png" ContentType="image/png"/></Types>'
    );
  }
  if (!contentTypesXml.includes('/xl/drawings/drawing1.xml')) {
    contentTypesXml = contentTypesXml.replace(
      '</Types>',
      '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>'
    );
  }
  files[contentTypesPath] = strToU8(contentTypesXml);

  return zipSync(files, { level: 6 });
};

const triggerBrowserFileDownload = (bytes, mimeType, fileName) => {
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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

export const exportSparePartsExcel = async ({
  parts = [],
  filters = {},
} = {}) => {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('No spare parts available to export.');
  }

  const rows = buildSparePartsExportRows(parts);
  const headers = Object.keys(rows[0]);
  const metaLine = `Filters: ${buildFiltersSummary(filters)}  |  Records: ${parts.length}  |  Exported: ${getExportDateTimeLabel()}`;

  // Reserve top 3 header rows for Logo (A1:B3) + Company/Title (C1:I3) + Doc Meta (J1:L3)
  // Row 4 is a clean spacer row; table headers start at Row 5 (A5) so logo never overlaps S.No / Part ID / Part Name.
  const headerBannerAoA = [
    ['', '', SPARE_PARTS_DOC_META.companyName, '', '', '', '', '', '', SPARE_PARTS_DOC_META.docNo, '', ''],
    ['', '', SPARE_PARTS_DOC_META.title, '', '', '', '', '', '', SPARE_PARTS_DOC_META.revNo, '', ''],
    ['', '', metaLine, '', '', '', '', '', '', SPARE_PARTS_DOC_META.revDate, '', ''],
    [''],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(headerBannerAoA);
  XLSX.utils.sheet_add_json(worksheet, rows, { origin: 'A5' });

  worksheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 2, c: 1 } }, // Logo box A1:B3
    { s: { r: 0, c: 2 }, e: { r: 0, c: 8 } }, // Company name C1:I1
    { s: { r: 1, c: 2 }, e: { r: 1, c: 8 } }, // Sheet title C2:I2
    { s: { r: 2, c: 2 }, e: { r: 2, c: 8 } }, // Filters / exported meta C3:I3
    { s: { r: 0, c: 9 }, e: { r: 0, c: 11 } }, // Doc No J1:L1
    { s: { r: 1, c: 9 }, e: { r: 1, c: 11 } }, // Rev No J2:L2
    { s: { r: 2, c: 9 }, e: { r: 2, c: 11 } }, // Rev Date J3:L3
  ];

  worksheet['!rows'] = [
    { hpt: 24 },
    { hpt: 22 },
    { hpt: 20 },
    { hpt: 8 },
    { hpt: 22 },
  ];

  worksheet['!cols'] = headers.map((header, colIdx) => {
    const maxCellLen = rows.reduce((max, row) => {
      const len = String(row[header] ?? '').length;
      return len > max ? len : max;
    }, header.length);
    const minW = colIdx <= 1 ? 10 : 10;
    return { wch: Math.min(Math.max(maxCellLen + 3, minW), 38) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Spare Parts List');

  const rawXlsxArray = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  });
  let finalBytes = new Uint8Array(rawXlsxArray);

  try {
    const logoAsset = await loadLogoAsset(sankoLogo);
    if (logoAsset?.bytes) {
      finalBytes = injectLogoIntoXlsx(finalBytes, logoAsset);
    }
  } catch {
    // Safe fallback: export workbook without embedded logo if image injection fails
  }

  triggerBrowserFileDownload(
    finalBytes,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    `spare-parts-list-${getTodayDateStamp()}.xlsx`
  );
};

export const exportSparePartsPdf = async ({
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
  const contentWidth = pageWidth - marginX * 2;
  const headerTop = 22;
  const headerHeight = 54;
  const logoBoxW = 78;
  const metaBoxW = 148;

  // Outer header border (STD/MNT/F02)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.rect(marginX, headerTop, contentWidth, headerHeight);

  // Left logo box divider & right doc-meta box divider
  doc.setLineWidth(0.6);
  doc.line(
    marginX + logoBoxW,
    headerTop,
    marginX + logoBoxW,
    headerTop + headerHeight
  );
  doc.line(
    marginX + contentWidth - metaBoxW,
    headerTop,
    marginX + contentWidth - metaBoxW,
    headerTop + headerHeight
  );

  // Embed Sanko Gosei Logo in top-left header block
  const logoAsset = await loadLogoAsset(sankoLogo);
  if (logoAsset?.dataUrl) {
    const maxLogoW = logoBoxW - 14;
    const maxLogoH = headerHeight - 12;
    const ratio =
      logoAsset.height > 0 ? logoAsset.width / logoAsset.height : 1.4;
    let drawH = maxLogoH;
    let drawW = drawH * ratio;
    if (drawW > maxLogoW) {
      drawW = maxLogoW;
      drawH = drawW / ratio;
    }
    doc.addImage(
      logoAsset.dataUrl,
      'PNG',
      marginX + (logoBoxW - drawW) / 2,
      headerTop + (headerHeight - drawH) / 2,
      drawW,
      drawH
    );
  }

  // Center Company Name + Subtitle
  const centerX =
    marginX + logoBoxW + (contentWidth - logoBoxW - metaBoxW) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(SPARE_PARTS_DOC_META.companyName, centerX, headerTop + 23, {
    align: 'center',
  });

  doc.setLineWidth(0.5);
  doc.line(
    marginX + logoBoxW,
    headerTop + 32,
    marginX + contentWidth - metaBoxW,
    headerTop + 32
  );
  doc.setFontSize(11);
  doc.text(SPARE_PARTS_DOC_META.title, centerX, headerTop + 47, {
    align: 'center',
  });

  // Right Doc Control Metadata (Doc No / Rev No / Rev Date)
  const metaX = marginX + contentWidth - metaBoxW;
  const metaRowH = headerHeight / 3;
  const metaLines = [
    SPARE_PARTS_DOC_META.docNo,
    SPARE_PARTS_DOC_META.revNo,
    SPARE_PARTS_DOC_META.revDate,
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  metaLines.forEach((line, idx) => {
    const rowY = headerTop + idx * metaRowH;
    if (idx > 0) {
      doc.setLineWidth(0.4);
      doc.line(metaX, rowY, marginX + contentWidth, rowY);
    }
    doc.text(line, metaX + 6, rowY + 12.5);
  });

  // Filters & Export timestamp strip below header
  const metaStripY = headerTop + headerHeight + 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const metaLeft = `Filters: ${buildFiltersSummary(filters)}   |   Records: ${parts.length}`;
  const metaRight = `Exported: ${getExportDateTimeLabel()}`;
  doc.text(metaLeft, marginX, metaStripY);
  doc.text(metaRight, pageWidth - marginX, metaStripY, { align: 'right' });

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
    startY: metaStripY + 10,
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
