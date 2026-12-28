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
import sankoLogo from '../../../assets/images/login-logo.png';
import {
  extractMachineApiError,
  machineService,
} from './machineService';
import {
  extractPmApiError,
  pmApiService,
} from '../pm/pmApiService';
import {
  extractInspectionApiError,
  inspectionApiService,
} from './inspectionApiService';
import { formatSparePartsSummary } from './pmSparePartsUtils';
import { useMachines } from '../../../context/MachineContext';
import { useBreakdowns } from '../../../context/BreakdownContext';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';

const MIN_VISIBLE_ROWS = 18;
const HISTORY_PAGE_SIZE_OPTIONS = [10, 20, 50];

const normalizePmFrequencyDisplay = (raw) => {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+(maintenance|inspection|pm)$/i, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (cleaned === 'd' || cleaned === 'daily') return 'Daily';
  if (cleaned === 'w' || cleaned === 'weekly') return 'Weekly';
  if (cleaned === 'm' || cleaned === 'monthly') return 'Monthly';
  if (cleaned === 'q' || cleaned === 'quarterly') return 'Quarterly';
  if (
    cleaned === 'h' ||
    cleaned === 'half-yearly' ||
    cleaned === 'half yearly' ||
    cleaned === 'halfyearly'
  ) {
    return 'Half-Yearly';
  }
  if (cleaned === 'y' || cleaned === 'yearly') return 'Yearly';
  return String(raw).trim();
};

const formatPmStatusLabel = (rawFrequency) => {
  const freq = normalizePmFrequencyDisplay(rawFrequency);
  return freq ? `PM (${freq})` : 'PM';
};

const parseSortableTimestamp = (raw) => {
  if (!raw) return 0;
  const text = String(raw).trim();
  const dmyMatch = text.match(/^(\d{2})[./-](\d{2})[./-](\d{4})/);
  if (dmyMatch) {
    const dt = new Date(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]) - 1,
      Number(dmyMatch[1])
    );
    return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
  }
  const isoMatch = text.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (isoMatch) {
    const dt = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      isoMatch[3] ? Number(isoMatch[3]) : 1
    );
    return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};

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
  const [pmHistoryRecords, setPmHistoryRecords] = useState([]);
  const [inspectionHistoryRecords, setInspectionHistoryRecords] = useState([]);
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
  const [pageSize, setPageSize] = useState(10);

  const handleRefreshHistory = useCallback(() => {
    setHistoryRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    if (!historyTarget?.machineId) return undefined;

    const controller = new AbortController();

    const run = async () => {
      setIsLoadingHistory(true);
      setHistoryError('');

      const breakdownParams = historyTarget.subMachineId
        ? { sub_machine_id: historyTarget.subMachineId }
        : {};
      const pmFilterParams = {
        machine_id: historyTarget.machineId,
      };

      const [bdRes, pmRes, dailyRes, auxRes] = await Promise.allSettled([
        machineService.fetchMachineHistoryCard(
          historyTarget.machineId,
          breakdownParams
        ),
        pmApiService.fetchPmList(pmFilterParams, { signal: controller.signal }),
        inspectionApiService.fetchInspections(pmFilterParams, {
          signal: controller.signal,
        }),
        inspectionApiService.fetchAuxiliaryPms(pmFilterParams, {
          signal: controller.signal,
        }),
      ]);

      if (!active || controller.signal.aborted) return;

      const errors = [];

      if (bdRes.status === 'fulfilled') {
        setHistoryCard(bdRes.value);
      } else {
        setHistoryCard(null);
        errors.push(
          extractMachineApiError(
            bdRes.reason,
            'Unable to load Breakdown history from server.'
          )
        );
      }

      if (pmRes.status === 'fulfilled') {
        setPmHistoryRecords(
          Array.isArray(pmRes.value?.items) ? pmRes.value.items : []
        );
      } else if (!pmRes.reason?.isAborted && pmRes.reason?.name !== 'AbortError') {
        setPmHistoryRecords([]);
        errors.push(
          extractPmApiError(
            pmRes.reason,
            'Unable to load PM (Q/H/Y) history from server.'
          )
        );
      }

      const mergedInsp = [];
      if (dailyRes.status === 'fulfilled') {
        mergedInsp.push(
          ...(Array.isArray(dailyRes.value?.items) ? dailyRes.value.items : [])
        );
      } else if (
        !dailyRes.reason?.isAborted &&
        dailyRes.reason?.name !== 'AbortError'
      ) {
        errors.push(
          extractInspectionApiError(
            dailyRes.reason,
            'Unable to load Daily/Weekly/Monthly PM history from server.'
          )
        );
      }

      if (auxRes.status === 'fulfilled') {
        mergedInsp.push(
          ...(Array.isArray(auxRes.value?.items) ? auxRes.value.items : [])
        );
      } else if (
        auxRes.reason?.statusCode !== 404 &&
        !auxRes.reason?.isAborted &&
        auxRes.reason?.name !== 'AbortError'
      ) {
        errors.push(
          extractInspectionApiError(
            auxRes.reason,
            'Unable to load Auxiliary PM history from server.'
          )
        );
      }
      setInspectionHistoryRecords(mergedInsp);

      if (errors.length > 0) {
        setHistoryError(errors.join(' • '));
      }

      setIsLoadingHistory(false);
    };

    run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [historyTarget, historyRefreshTick]);

  const historyRows = useMemo(() => {
    const targetMachineId = String(historyTarget?.machineId || '').trim();
    const targetSubId =
      historyTarget?.subMachineId != null
        ? String(historyTarget.subMachineId).trim()
        : '';
    const targetSubNameNorm = String(machine?.name || '')
      .trim()
      .toLowerCase();

    const matchesTargetScope = (rec) => {
      const recMachineId = String(rec?.machineId ?? rec?.machine_id ?? '').trim();
      if (targetMachineId && recMachineId && recMachineId !== targetMachineId) {
        return false;
      }
      if (targetSubId) {
        const recSubId =
          rec?.subMachineId != null
            ? String(rec.subMachineId).trim()
            : rec?.sub_machine_id != null
              ? String(rec.sub_machine_id).trim()
              : '';
        if (recSubId) return recSubId === targetSubId;
        const recSubName = String(
          rec?.subMachineName || rec?.sub_machine_name || rec?.auxiliaryType || ''
        )
          .trim()
          .toLowerCase();
        return Boolean(targetSubNameNorm) && recSubName === targetSubNameNorm;
      }
      return true;
    };

    const nowLocal = new Date();
    const localTodayIso = `${nowLocal.getFullYear()}-${String(
      nowLocal.getMonth() + 1
    ).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;

    const toLocalIsoYmd = (raw) => {
      if (!raw) return '';
      const text = String(raw).trim();
      const isoMatch = text.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
      if (isoMatch) {
        return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3] || '01'}`;
      }
      const dmyMatch = text.match(/^(\d{2})[./-](\d{2})[./-](\d{4})/);
      if (dmyMatch) {
        return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
      }
      return '';
    };

    const isEligiblePmForHistory = (rec, rawDate) => {
      const uiStatusLower = String(rec?.status || '').trim().toLowerCase();
      const rawStatusUpper = String(rec?.rawStatus || '').trim().toUpperCase();
      if (
        uiStatusLower === 'scheduled' ||
        uiStatusLower === 'pending' ||
        uiStatusLower === 'upcoming' ||
        rawStatusUpper === 'OPEN' ||
        rawStatusUpper === 'SCHEDULED' ||
        rawStatusUpper === 'PENDING'
      ) {
        return false;
      }
      const isoYmd = toLocalIsoYmd(rawDate);
      if (isoYmd && isoYmd > localTodayIso) {
        return false;
      }
      return true;
    };

    // 1. Breakdown records from GET /api/machines/{id}/history-card
    const apiItems = Array.isArray(historyCard?.items) ? historyCard.items : [];
    const breakdownRows = apiItems.map((item, idx) => {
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
      const rawDate = item.historyDate || item.date || '';

      return {
        key: `bd-${item.breakdownId ?? item.breakdownCode ?? idx + 1}`,
        entryType: 'breakdown',
        breakdownId: item.breakdownId ?? null,
        breakdownCode: item.breakdownCode || '',
        sortTs: parseSortableTimestamp(rawDate),
        date: formatCardDate(item.date || item.historyDate),
        status: 'Breakdown',
        problem: item.problem || '',
        correctiveAction: item.correctiveAction || '',
        rootCause: item.rootCause || '',
        preventiveAction: preventiveActionValue,
        spareUsed: item.spareUsed || '',
        reportedBy: item.reportedBy || '',
        attendedBy: item.attendedBy || '',
      };
    });

    // 2. Quarterly / Half-Yearly / Yearly PM records from GET /api/pm
    //    (only filled/completed/approved records with date <= today; exclude future/unfilled Scheduled)
    const pmRows = (pmHistoryRecords || [])
      .filter((rec) => {
        if (!matchesTargetScope(rec)) return false;
        const rawDate =
          rec.inspectionDate ||
          rec.startDate ||
          rec.scheduledDate ||
          rec.submissionDate ||
          '';
        return isEligiblePmForHistory(rec, rawDate);
      })
      .map((rec, idx) => {
        const freq = normalizePmFrequencyDisplay(rec.frequency);
        const rawDate =
          rec.inspectionDate ||
          rec.startDate ||
          rec.scheduledDate ||
          rec.submissionDate ||
          '';

        return {
          key: `pm-${rec.pmId || rec.pm_id || idx + 1}`,
          entryType: 'pm',
          pmId: rec.pmId || '',
          machineId: String(rec.machineId || targetMachineId),
          frequency: freq,
          sortTs: parseSortableTimestamp(rawDate) || Number(rec.createdAt || 0),
          date: formatCardDate(rawDate),
          status: formatPmStatusLabel(freq),
          problem: 'PM Due',
          correctiveAction: 'Checkpoints Verified',
          rootCause: '',
          preventiveAction: `${freq ? `${freq} ` : ''}PM Checksheet (${rec.status || 'Scheduled'})`,
          spareUsed: formatSparePartsSummary(rec.sparePartsUsed),
          reportedBy: rec.assignedEngineer || rec.reviewedBy || '',
          attendedBy:
            rec.submittedBy || rec.assignedTechnician || rec.closedBy || '',
        };
      });

    // 3. Daily / Weekly / Monthly (including Auxiliary) PM records from GET /api/pm/daily & /api/pm/auxiliary
    //    Emit a separate history row for EVERY filled/submitted/approved date key present in
    //    dayStatuses / performedBy (e.g., 9 Dec AND 16 Dec), excluding future (> today) and unfilled dates.
    const inspectionRows = (inspectionHistoryRecords || [])
      .filter(matchesTargetScope)
      .flatMap((rec, idx) => {
        const freq = normalizePmFrequencyDisplay(rec.frequency);
        const freqLower = String(freq || '').trim().toLowerCase();
        const isMultiDay = freqLower === 'daily' || freqLower === 'weekly';
        const monthPrefix =
          String(rec.monthYear || rec.startDate || rec.scheduledDueDate || '')
            .trim()
            .slice(0, 7);

        // Collect all performed/filled/approved day numbers for this checksheet
        const dayStatusMap =
          rec.dayStatuses && typeof rec.dayStatuses === 'object'
            ? rec.dayStatuses
            : {};
        const performedDaySet = new Set();

        Object.entries(dayStatusMap).forEach(([dk, st]) => {
          const cleanDay = String(dk).trim();
          const stUpper = String(st || '').trim().toUpperCase();
          if (
            /^\d+$/.test(cleanDay) &&
            stUpper &&
            stUpper !== 'OPEN' &&
            stUpper !== 'SCHEDULED' &&
            stUpper !== 'PENDING'
          ) {
            performedDaySet.add(Number(cleanDay));
          }
        });

        Object.entries(rec.performedBy || {}).forEach(([dk, initVal]) => {
          const cleanDay = String(dk).trim();
          if (/^\d+$/.test(cleanDay) && String(initVal || '').trim()) {
            performedDaySet.add(Number(cleanDay));
          }
        });

        Object.entries(rec.marks || {}).forEach(([key, val]) => {
          const dayPart = String(key).split('-')[1];
          if (dayPart && /^\d+$/.test(dayPart) && String(val || '').trim()) {
            performedDaySet.add(Number(dayPart));
          }
        });

        Object.entries(rec.dataValues || {}).forEach(([key, val]) => {
          const dayPart = String(key).split('-')[1];
          if (dayPart && /^\d+$/.test(dayPart) && String(val || '').trim()) {
            performedDaySet.add(Number(dayPart));
          }
        });

        const validDays = Array.from(performedDaySet)
          .filter((d) => Number.isFinite(d) && d >= 1 && d <= 31)
          .sort((a, b) => b - a);

        if (isMultiDay && /^\d{4}-\d{2}$/.test(monthPrefix) && validDays.length > 0) {
          return validDays
            .map((dayNum) => {
              const occIso = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
              if (occIso > localTodayIso) return null;
              const rawDaySt = String(
                dayStatusMap[String(dayNum)] || dayStatusMap[dayNum] || ''
              )
                .trim()
                .toUpperCase();
              const dayStatusLabel =
                rawDaySt === 'CLOSED'
                  ? 'Closed'
                  : rawDaySt === 'PENDING_ADMIN_APPROVAL'
                    ? 'Engineer Approved'
                    : rawDaySt === 'PENDING_ENGINEER_REVIEW'
                      ? 'Submitted'
                      : rawDaySt === 'REJECTED' ||
                        rawDaySt === 'REJECTED_BY_ENGINEER' ||
                        rawDaySt === 'REJECTED_BY_ADMIN'
                        ? 'Rejected'
                        : rawDaySt === 'IN_PROGRESS' || rawDaySt === 'DRAFT'
                          ? 'In Progress'
                          : rec.status || 'Closed';

              const daySpareMap =
                rec.sparePartsByDay &&
                typeof rec.sparePartsByDay === 'object' &&
                !Array.isArray(rec.sparePartsByDay)
                  ? rec.sparePartsByDay
                  : {};
              const paddedDayKey = String(dayNum).padStart(2, '0');
              // Strictly per-date for non-auxiliary Daily/Weekly (STD/MNT/F04) rows only;
              // never fall back to sheet-level sparePartsUsed. Auxiliary rows remain untouched.
              const daySpareList = rec.isAuxiliaryPm
                ? rec.sparePartsUsed || []
                : daySpareMap[String(dayNum)] ??
                  daySpareMap[paddedDayKey] ??
                  daySpareMap[occIso] ??
                  [];

              return {
                key: `insp-${rec.recordId || rec.inspection_id || rec.aux_pm_id || idx + 1}-d${dayNum}`,
                entryType: 'inspection',
                recordId: rec.recordId || '',
                dueDate: occIso,
                machineId: String(rec.machineId || targetMachineId),
                frequency: freq || 'Daily',
                isAuxiliaryPm: Boolean(rec.isAuxiliaryPm),
                sortTs: parseSortableTimestamp(occIso) || Number(rec.createdAt || 0),
                date: formatCardDate(occIso),
                status: formatPmStatusLabel(freq),
                problem: 'PM Due',
                correctiveAction: 'Checkpoints Verified',
                rootCause: '',
                preventiveAction: `${freq ? `${freq} ` : ''}PM Checksheet (${dayStatusLabel})`,
                spareUsed: formatSparePartsSummary(daySpareList),
                reportedBy: rec.engineerName || rec.reviewedBy || '',
                attendedBy:
                  rec.submittedBy || rec.technicianName || rec.closedBy || '',
              };
            })
            .filter(Boolean);
        }

        const rawDate =
          rec.startDate ||
          rec.scheduledDueDate ||
          rec.inspectionDate ||
          rec.submissionDate ||
          rec.monthYear ||
          '';
        if (!isEligiblePmForHistory(rec, rawDate)) return [];

        return [
          {
            key: `insp-${rec.recordId || rec.inspection_id || rec.aux_pm_id || idx + 1}`,
            entryType: 'inspection',
            recordId: rec.recordId || '',
            dueDate: toLocalIsoYmd(rawDate),
            machineId: String(rec.machineId || targetMachineId),
            frequency: freq || 'Daily',
            isAuxiliaryPm: Boolean(rec.isAuxiliaryPm),
            sortTs: parseSortableTimestamp(rawDate) || Number(rec.createdAt || 0),
            date: formatCardDate(rawDate),
            status: formatPmStatusLabel(freq),
            problem: 'PM Due',
            correctiveAction: 'Checkpoints Verified',
            rootCause: '',
            preventiveAction: `${freq ? `${freq} ` : ''}PM Checksheet (${rec.status || 'Scheduled'})`,
            spareUsed: formatSparePartsSummary(rec.sparePartsUsed),
            reportedBy: rec.engineerName || rec.reviewedBy || '',
            attendedBy:
              rec.submittedBy || rec.technicianName || rec.closedBy || '',
          },
        ];
      });

    const mergedSorted = [...breakdownRows, ...pmRows, ...inspectionRows]
      .sort((a, b) => (b.sortTs || 0) - (a.sortTs || 0))
      .map((row, idx) => ({
        ...row,
        sno: String(idx + 1),
      }));

    return mergedSorted;
  }, [
    historyCard,
    breakdowns,
    pmHistoryRecords,
    inspectionHistoryRecords,
    historyTarget,
    machine,
  ]);

  const paginationResetKey = `${historyTarget?.machineId || ''}|${historyTarget?.subMachineId || ''
    }|${isSubQuery ? 'sub' : 'main'}|${pageSize}`;

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems,
    setCurrentPage,
  } = usePagination(historyRows, pageSize, paginationResetKey);

  const buildEmptyHistoryRow = (idx) => ({
    key: `empty-${idx}`,
    entryType: 'empty',
    sno: '',
    date: '',
    status: '',
    problem: '',
    correctiveAction: '',
    rootCause: '',
    preventiveAction: '',
    spareUsed: '',
    reportedBy: '',
    attendedBy: '',
  });

  // Full padded rows for PDF & Print export (never truncated by pagination)
  const printableHistoryRows = useMemo(() => {
    const padded = [...historyRows];
    while (padded.length < MIN_VISIBLE_ROWS) {
      padded.push(buildEmptyHistoryRow(padded.length));
    }
    return padded;
  }, [historyRows]);

  // Paginated rows for on-screen table (pad blank rows only when empty or on last page)
  const screenHistoryRows = useMemo(() => {
    const rows = [...paginatedItems];
    if (totalItems === 0 || currentPage === totalPages) {
      const targetMin = Math.min(pageSize, MIN_VISIBLE_ROWS);
      while (rows.length < targetMin) {
        rows.push(buildEmptyHistoryRow(`p${currentPage}-${rows.length}`));
      }
    }
    return rows;
  }, [paginatedItems, totalItems, currentPage, totalPages, pageSize]);

  const handleOpenHistoryRow = (row) => {
    if (!row || row.entryType === 'empty') return;
    if (row.entryType === 'pm' && row.pmId) {
      navigate(
        `/machines/pm-checksheet?pmId=${encodeURIComponent(row.pmId)}&from=history`
      );
      return;
    }
    if (row.entryType === 'inspection' && row.recordId) {
      const params = new URLSearchParams();
      if (row.machineId) params.set('id', row.machineId);
      params.set('recordId', row.recordId);
      if (row.frequency) params.set('frequency', row.frequency);
      if (row.dueDate) params.set('dueDate', row.dueDate);
      if (row.isAuxiliaryPm) params.set('aux', '1');
      params.set('from', 'history');
      navigate(`/machines/checksheet?${params.toString()}`);
      return;
    }
    if (row.entryType === 'breakdown') {
      navigate('/breakdowns', {
        state: {
          selectedBreakdownId: row.breakdownCode || row.breakdownId || null,
        },
      });
    }
  };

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

      // Rows 3-5: Left Blank Box + Right Metadata Box (matches 7-col / 3-col split)
      const leftBoxW = 13 + 22 + 28 + 41 + 43 + 33 + 33; // 213mm
      const rightBoxW = totalWidth - leftBoxW; // 68mm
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

      // Row 7 + Table Rows (exports ALL matching rows, never truncated by pagination)
      const tableBody = printableHistoryRows.map((row) => [
        row.sno || '',
        row.date || '',
        row.status || '',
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
            'CATEGORY',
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
          0: { cellWidth: 13, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 22 },
          2: { cellWidth: 28, fontStyle: 'bold' },
          3: { cellWidth: 41 },
          4: { cellWidth: 43 },
          5: { cellWidth: 33 },
          6: { cellWidth: 33 },
          7: { cellWidth: 22 },
          8: { cellWidth: 23 },
          9: { cellWidth: 23 },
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
              <col className="w-[4.5%]" />
              <col className="w-[8.5%]" />
              <col className="w-[10%]" />
              <col className="w-[14.5%]" />
              <col className="w-[15%]" />
              <col className="w-[11.5%]" />
              <col className="w-[12%]" />
              <col className="w-[8%]" />
              <col className="w-[8%]" />
              <col className="w-[8%]" />
            </colgroup>

            <tbody>
              {/* Row 1: Logo + Company Name */}
              <tr className="border-b-2 border-black">
                <td
                  colSpan={10}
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
                  colSpan={10}
                  className="px-3 py-1.5 text-center text-[16px] font-extrabold tracking-wide uppercase"
                >
                  MACHINE HISTORY CARD
                </td>
              </tr>

              {/* Rows 3-5: Left Blank Box + Right Metadata Box */}
              <tr>
                <td
                  colSpan={7}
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
                <td colSpan={10} className="px-2 py-1.5 text-[12px]">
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
                <th className="border-r border-black px-1.5 py-1.5">CATEGORY</th>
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

              {/* Dynamic Data Rows + Empty Bordered Rows (Paginated on screen) */}
              {screenHistoryRows.map((row) => {
                const isClickable = row.entryType && row.entryType !== 'empty';
                return (
                  <tr
                    key={row.key}
                    onClick={isClickable ? () => handleOpenHistoryRow(row) : undefined}
                    title={
                      row.entryType === 'breakdown'
                        ? 'Click to view breakdown'
                        : row.entryType === 'pm' || row.entryType === 'inspection'
                          ? `Click to open ${row.status} checksheet`
                          : undefined
                    }
                    className={`print:hidden border-b border-black text-[11.5px] align-top ${isClickable
                      ? 'hover:bg-[#f8fafc] cursor-pointer transition-colors'
                      : ''
                      }`}
                  >
                    <td className="border-r border-black px-1.5 py-1.5 h-8 text-center font-semibold">
                      {row.sno}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 h-8 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 h-8 font-bold break-words leading-snug">
                      {row.status ? (
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10.5px] font-bold leading-tight print:px-0 print:py-0 print:bg-transparent print:text-black ${row.entryType === 'breakdown'
                            ? 'bg-[#feeceb] text-[#b91c1c]'
                            : 'bg-[#eef4ff] text-[#0c1bd6]'
                            }`}
                        >
                          {row.status}
                        </span>
                      ) : (
                        ''
                      )}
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
                );
              })}

              {/* Full Unpaginated Rows for Browser Print */}
              {printableHistoryRows.map((row) => (
                <tr
                  key={`print-${row.key}`}
                  className="hidden print:table-row border-b border-black text-[11.5px] align-top"
                >
                  <td className="border-r border-black px-1.5 py-1.5 h-8 text-center font-semibold">
                    {row.sno}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 whitespace-nowrap">
                    {row.date}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 font-bold break-words leading-snug">
                    {row.status || ''}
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

        {/* Client-side Pagination Controls (Screen Only) */}
        <div className="print:hidden border-t border-[#e2e8f0] bg-[#fcfdff]">
          <div className="px-5 pt-3 flex items-center justify-end gap-2">
            <label
              htmlFor="machine-history-page-size"
              className="text-xs font-semibold text-[#64748b]"
            >
              Rows per page:
            </label>
            <select
              id="machine-history-page-size"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value) || 10)}
              className="h-8 px-2.5 rounded-lg border border-[#e2e8f0] bg-white text-xs font-bold text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#0c1bd6]/20 focus:border-[#0c1bd6] cursor-pointer"
            >
              {HISTORY_PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            startItem={startItem}
            endItem={endItem}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>
    </div>
  );
};

export default MachineDetails;
