import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useSearchParams,
  useParams,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import sankoLogo from '../../assets/images/login-logo.png';
import {
  extractMachineApiError,
  machineService,
} from './machineService';
import { useMachines } from '../../context/MachineContext';
import { useBreakdowns } from '../../context/BreakdownContext';

const MIN_VISIBLE_ROWS = 18;

const formatCardDate = (raw) => {
  if (!raw) return '';
  const text = String(raw).trim();
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(text)) return text;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const [yyyy, mm, dd] = text.slice(0, 10).split('-');
    return `${dd}.${mm}.${yyyy}`;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

const loadImageAsDataUrl = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

const MachineDetails = () => {
  const [searchParams] = useSearchParams();
  const { machineId: routeMachineId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { machines, isMachinesLoading } = useMachines();
  const { breakdowns } = useBreakdowns();

  const isSubQuery =
    searchParams.get('type') === 'sub' ||
    Boolean(location.state?.machine?.isSubMachine);
  const queryId = String(
    routeMachineId ||
      searchParams.get('id') ||
      location.state?.machine?.id ||
      machines[0]?.id ||
      ''
  ).trim();

  const [fetchedMachine, setFetchedMachine] = useState(null);
  const [isLoadingSingle, setIsLoadingSingle] = useState(false);
  const [machineError, setMachineError] = useState('');

  const [historyCard, setHistoryCard] = useState(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    let active = true;
    if (!queryId) return undefined;

    const loadSingle = async () => {
      setIsLoadingSingle(true);
      setMachineError('');
      try {
        const res = isSubQuery
          ? await machineService.fetchSubMachineById(queryId)
          : await machineService.fetchMachineById(queryId);
        if (active && res) {
          setFetchedMachine(
            isSubQuery
              ? {
                  ...res,
                  isSubMachine: true,
                  equipmentType: res.subCategory || 'Sub-Machine',
                }
              : res
          );
        }
      } catch (err) {
        if (active) {
          setMachineError(
            extractMachineApiError(
              err,
              'Unable to load machine details from the server.'
            )
          );
        }
      } finally {
        if (active) setIsLoadingSingle(false);
      }
    };

    loadSingle();
    return () => {
      active = false;
    };
  }, [queryId, isSubQuery]);

  const machine = useMemo(() => {
    if (fetchedMachine && String(fetchedMachine.id) === queryId) {
      return fetchedMachine;
    }
    if (
      location.state?.machine &&
      String(location.state.machine.id) === queryId
    ) {
      return location.state.machine;
    }
    const fromList = machines.find((m) => String(m.id) === queryId);
    if (fromList) return fromList;
    return machines[0] || null;
  }, [fetchedMachine, location.state, machines, queryId]);

  const historyTarget = useMemo(() => {
    if (isSubQuery) {
      const parentId =
        machine?.machineId ??
        location.state?.machine?.machineId ??
        '';
      if (!parentId) return null;
      return {
        machineId: String(parentId),
        subMachineId: Number(queryId) || queryId,
      };
    }
    const targetId = String(machine?.id || queryId || '').trim();
    if (!targetId) return null;
    return {
      machineId: targetId,
      subMachineId: null,
    };
  }, [isSubQuery, machine, location.state, queryId]);

  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);

  const handleRefreshHistory = useCallback(() => {
    setHistoryRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    if (!historyTarget?.machineId) return undefined;

    const run = async () => {
      setIsLoadingHistory(true);
      setHistoryError('');
      try {
        const params = historyTarget.subMachineId
          ? { sub_machine_id: historyTarget.subMachineId }
          : {};
        const data = await machineService.fetchMachineHistoryCard(
          historyTarget.machineId,
          params
        );
        if (active) {
          setHistoryCard(data);
        }
      } catch (err) {
        if (active) {
          setHistoryCard(null);
          setHistoryError(
            extractMachineApiError(
              err,
              'Unable to load Machine History Card from the server.'
            )
          );
        }
      } finally {
        if (active) setIsLoadingHistory(false);
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [historyTarget, historyRefreshTick]);

  const historyRows = useMemo(() => {
    const apiItems = Array.isArray(historyCard?.items) ? historyCard.items : [];
    const mapped = apiItems.map((item, idx) => {
      const matchedBreakdown = (breakdowns || []).find(
        (b) =>
          (item.breakdownCode && b.breakdownId === item.breakdownCode) ||
          (item.breakdownId != null &&
            String(b.breakdown_id) === String(item.breakdownId))
      );
      const preventiveActionValue =
        item.preventiveAction ||
        matchedBreakdown?.preventiveAction ||
        matchedBreakdown?.preventive_action ||
        '';

      return {
        key: item.breakdownId ?? item.breakdownCode ?? `row-${idx + 1}`,
        sno: String(item.sNo ?? idx + 1),
        date: formatCardDate(item.date || item.historyDate),
        problem: item.problem || '',
        correctiveAction: item.correctiveAction || '',
        rootCause: item.rootCause || '',
        preventiveAction: preventiveActionValue,
        spareUsed: item.spareUsed || '',
        reportedBy: item.reportedBy || '',
        attendedBy: item.attendedBy || '',
      };
    });

    const padded = [...mapped];
    while (padded.length < MIN_VISIBLE_ROWS) {
      padded.push({
        key: `empty-${padded.length}`,
        sno: '',
        date: '',
        problem: '',
        correctiveAction: '',
        rootCause: '',
        preventiveAction: '',
        spareUsed: '',
        reportedBy: '',
        attendedBy: '',
      });
    }
    return padded;
  }, [historyCard, breakdowns]);

  if ((isMachinesLoading || isLoadingSingle) && !machine && !historyCard) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-12 flex flex-col items-center justify-center gap-3 text-xs font-semibold text-[#64748b]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0c1bd6]" />
        <span>Loading Machine History Card...</span>
      </div>
    );
  }

  if (!machine && !historyCard) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center space-y-4">
        <p className="text-sm font-bold text-[#0f172a]">
          {machineError || 'Machine record not found.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/machines')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Machine Status</span>
        </button>
      </div>
    );
  }

  const displayId = machine?.isSubMachine
    ? `SUB-${machine.id}`
    : String(machine?.id ?? historyCard?.machineId ?? queryId);
  const machineName =
    historyCard?.machineName || machine?.name || machine?.MachineName || '';
  const machineNoPart = machine?.serialNo
    ? ` / ${machine.serialNo}`
    : machine?.machineSrNo
      ? ` / SR No: ${machine.machineSrNo}`
      : ` / ${displayId}`;
  const machineNameNoDisplay =
    (machine?.isSubMachine
      ? `${machine?.name || ''}${machineNoPart}`
      : historyCard?.machineNameNo) || `${machineName}${machineNoPart}`;

  const formatNoLabel = `FORMATE NO-${historyCard?.formatNo || 'STD/MNT/F07'}`;
  const revisionNoLabel = `REVISION NO -${historyCard?.revisionNo || '00'}`;
  const revisionDateLabel = `REVISION DATE-${formatCardDate(historyCard?.revisionDate || '2018-11-18')}`;

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const margin = 8;
      const totalWidth = 297 - margin * 2; // 281mm
      let y = margin;

      doc.setDrawColor(0, 0, 0);
      doc.setTextColor(0, 0, 0);

      // Row 1: Logo + Company Name
      const row1H = 13;
      doc.setLineWidth(0.5);
      doc.rect(margin, y, totalWidth, row1H);

      const logoImg = await loadImageAsDataUrl(sankoLogo);
      if (logoImg?.dataUrl) {
        const logoH = 9.5;
        const logoW =
          logoImg.height > 0 ? (logoImg.width / logoImg.height) * logoH : 12;
        doc.addImage(
          logoImg.dataUrl,
          'PNG',
          margin + 2.5,
          y + (row1H - logoH) / 2,
          logoW,
          logoH
        );
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(
        'SANKO GOSEI TECHNOLOGY INDIA LTD',
        margin + totalWidth / 2,
        y + 8.5,
        { align: 'center' }
      );
      y += row1H;

      // Row 2: Sheet Subtitle
      const row2H = 9;
      doc.setLineWidth(0.5);
      doc.rect(margin, y, totalWidth, row2H);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.text('MACHINE HISTORY CARD', margin + totalWidth / 2, y + 6.2, {
        align: 'center',
      });
      y += row2H;

      // Rows 3-5: Left Blank Box + Right Metadata Box (matches 6-col / 3-col split)
      const leftBoxW = 15 + 24 + 45 + 48 + 37 + 37; // 206mm
      const rightBoxW = totalWidth - leftBoxW; // 75mm
      const metaRowH = 6;
      const metaTotalH = metaRowH * 3;

      doc.setLineWidth(0.5);
      doc.rect(margin, y, leftBoxW, metaTotalH);
      doc.rect(margin + leftBoxW, y, rightBoxW, metaTotalH);

      const metaLines = [formatNoLabel, revisionNoLabel, revisionDateLabel];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      metaLines.forEach((line, idx) => {
        const rowTop = y + idx * metaRowH;
        if (idx > 0) {
          doc.setLineWidth(0.25);
          doc.line(margin + leftBoxW, rowTop, margin + totalWidth, rowTop);
        }
        doc.text(line, margin + leftBoxW + 2, rowTop + 4.2);
      });
      y += metaTotalH;

      // Row 6: MACHINE NAME/NO
      const row6H = 8;
      doc.setLineWidth(0.4);
      doc.rect(margin, y, totalWidth, row6H);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('MACHINE NAME/NO', margin + 2, y + 5.4);
      doc.setFont('helvetica', 'normal');
      doc.text(machineNameNoDisplay, margin + 40, y + 5.4);
      y += row6H;

      // Row 7 + Table Rows (connected cleanly to Row 6)
      const tableBody = historyRows.map((row) => [
        row.sno || '',
        row.date || '',
        row.problem || '',
        row.correctiveAction || '',
        row.rootCause || '',
        row.preventiveAction || '',
        row.spareUsed || '',
        row.reportedBy || '',
        row.attendedBy || '',
      ]);

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: margin },
        tableWidth: totalWidth,
        theme: 'grid',
        head: [
          [
            'S.NO.',
            'DATE',
            'PROBLEM',
            'CORRECTIVE ACTION',
            'ROOT CAUSE',
            'PREVENTIVE ACTION',
            'SPARE USED',
            'REPORTED BY',
            'ATTENDED BY',
          ],
        ],
        body: tableBody,
        styles: {
          font: 'helvetica',
          fontSize: 7.5,
          textColor: [0, 0, 0],
          lineColor: [0, 0, 0],
          lineWidth: 0.25,
          cellPadding: { top: 1.5, right: 1.5, bottom: 1.5, left: 1.5 },
          valign: 'top',
          minCellHeight: 6.8,
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          fontStyle: 'bold',
          fontSize: 7.5,
          halign: 'left',
          valign: 'middle',
          lineColor: [0, 0, 0],
          lineWidth: 0.35,
        },
        columnStyles: {
          0: { cellWidth: 15, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 24 },
          2: { cellWidth: 45 },
          3: { cellWidth: 48 },
          4: { cellWidth: 37 },
          5: { cellWidth: 37 },
          6: { cellWidth: 25 },
          7: { cellWidth: 25 },
          8: { cellWidth: 25 },
        },
      });

      const safeFileName = (machineName || displayId || 'machine')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
      doc.save(`Machine_History_Card_${safeFileName || 'STD_MNT_F07'}.pdf`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar (excluded from PDF export and print) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/machines')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0c1bd6] hover:text-[#0915ad] cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Machine Status</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isLoadingHistory}
            onClick={handleRefreshHistory}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white hover:bg-[#f8fafc] border border-[#e2e8f0] disabled:opacity-60 text-[#0f172a] text-xs font-bold transition-all cursor-pointer disabled:cursor-wait"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={isExportingPdf || isLoadingHistory}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold transition-all cursor-pointer disabled:cursor-wait"
          >
            {isExportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* API Error Banner */}
      {historyError && (
        <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-semibold">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{historyError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#fff5f5] border border-[#fca5a5] text-[#991b1b] text-xs font-bold cursor-pointer w-fit"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading Indicator */}
      {isLoadingHistory && (
        <div className="print:hidden flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#eff6ff] border border-[#bfdbfe] text-[#1d4ed8] text-xs font-semibold">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Fetching live machine history records...</span>
        </div>
      )}

      {/* Exact MACHINE HISTORY CARD Sheet */}
      <div className="bg-white border border-[#cbd5e1] shadow-xs overflow-x-auto print:border-0 print:shadow-none print:overflow-visible">
        <div className="min-w-[1100px] bg-white text-black font-sans print:min-w-0">
          <table className="w-full border-collapse table-fixed border-2 border-black text-black">
            <colgroup>
              <col className="w-[5.5%]" />
              <col className="w-[10%]" />
              <col className="w-[15.5%]" />
              <col className="w-[16.5%]" />
              <col className="w-[13%]" />
              <col className="w-[13%]" />
              <col className="w-[9%]" />
              <col className="w-[8.75%]" />
              <col className="w-[8.75%]" />
            </colgroup>

            <tbody>
              {/* Row 1: Logo + Company Name */}
              <tr className="border-b-2 border-black">
                <td
                  colSpan={9}
                  className="relative px-3 py-2 text-center align-middle"
                >
                  <img
                    src={sankoLogo}
                    alt="Sanko Gosei Logo"
                    className="h-9 w-auto object-contain absolute left-2 top-1/2 -translate-y-1/2"
                  />
                  <span className="text-[17px] font-extrabold tracking-wide uppercase">
                    SANKO GOSEI TECHNOLOGY INDIA LTD
                  </span>
                </td>
              </tr>

              {/* Row 2: Sheet Subtitle */}
              <tr className="border-b-2 border-black">
                <td
                  colSpan={9}
                  className="px-3 py-1.5 text-center text-[16px] font-extrabold tracking-wide uppercase"
                >
                  MACHINE HISTORY CARD
                </td>
              </tr>

              {/* Rows 3-5: Left Blank Box + Right Metadata Box */}
              <tr>
                <td
                  colSpan={6}
                  rowSpan={3}
                  className="border-r-2 border-b-2 border-black bg-white"
                />
                <td
                  colSpan={3}
                  className="border-b border-black px-2 py-1 text-[12px] font-medium"
                >
                  {formatNoLabel}
                </td>
              </tr>
              <tr>
                <td
                  colSpan={3}
                  className="border-b border-black px-2 py-1 text-[12px] font-medium"
                >
                  {revisionNoLabel}
                </td>
              </tr>
              <tr>
                <td
                  colSpan={3}
                  className="border-b-2 border-black px-2 py-1 text-[12px] font-medium"
                >
                  {revisionDateLabel}
                </td>
              </tr>

              {/* Row 6: MACHINE NAME/NO Info Row */}
              <tr className="border-b border-black">
                <td colSpan={9} className="px-2 py-1.5 text-[12px]">
                  <span className="font-extrabold uppercase tracking-wide">
                    MACHINE NAME/NO
                  </span>
                  <span className="ml-3 font-bold text-[#0f172a]">
                    {machineNameNoDisplay}
                  </span>
                </td>
              </tr>

              {/* Row 7: History Table Header Row */}
              <tr className="border-b-2 border-black text-[11.5px] font-extrabold uppercase tracking-tight text-left bg-white">
                <th className="border-r border-black px-1.5 py-1.5">S.NO.</th>
                <th className="border-r border-black px-1.5 py-1.5">DATE</th>
                <th className="border-r border-black px-1.5 py-1.5">PROBLEM</th>
                <th className="border-r border-black px-1.5 py-1.5">
                  CORRECTIVE ACTION
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  ROOT CAUSE
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  PREVENTIVE ACTION
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  SPARE USED
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  REPORTED BY
                </th>
                <th className="px-1.5 py-1.5">ATTENDED BY</th>
              </tr>

              {/* Dynamic Data Rows + Empty Bordered Rows */}
              {historyRows.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-black text-[11.5px] align-top"
                >
                  <td className="border-r border-black px-1.5 py-1.5 h-8 text-center font-semibold">
                    {row.sno}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 whitespace-nowrap">
                    {row.date}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.problem}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.correctiveAction}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.rootCause}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.preventiveAction}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.spareUsed}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.reportedBy}
                  </td>
                  <td className="px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.attendedBy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MachineDetails;
