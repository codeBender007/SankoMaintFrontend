import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock as LockIcon,
  Plus,
  Printer,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import loginLogo from '../../../assets/images/login-logo.png';
import Modal from '../../../components/common/Modal';
import { useAuth } from '../../../context/AuthContext';
import { listMoulds } from '../services/mouldsApi';
import { listMouldSpareParts } from '../services/mouldSparePartsApi';
import {
  approveMouldPmInspection,
  createMouldPmSchedule,
  extractMouldApiError,
  getMouldPmInspectionById,
  getMouldPmInspectionsBySchedule,
  getMouldPmScheduleById,
  listMouldPmSchedules,
  listMouldPmTemplates,
  rejectMouldPmInspection,
  saveMouldPmDraft,
  submitMouldPmInspection,
  verifyMouldPmInspection,
} from '../services/mouldPmApi';
import {
  formatLocalIsoDate,
  isDateFutureLocal,
  MOULD_DAILY_CHECKPOINTS,
  MOULD_DAILY_CHECKSHEET_META,
  MOULD_PM_STATUS_BADGE_STYLES,
  normalizeMouldPmStatus,
} from './mouldPmData';

const TECHNICIAN_EDITABLE_STATUSES = [
  'Scheduled',
  'Draft',
  'Rejected by Engineer',
  'Rejected by Admin',
];

const MARK_SEQUENCE = ['', 'OK', 'NG', 'NA'];
const DAY_COLUMNS = Array.from({ length: 31 }, (_, idx) => idx + 1);

const cycleMark = (current) => {
  const idx = MARK_SEQUENCE.indexOf(current || '');
  return MARK_SEQUENCE[(idx + 1) % MARK_SEQUENCE.length];
};

const renderMarkSymbol = (val) => {
  if (val === 'OK') {
    return <span className="font-bold text-[#15803d]">✓</span>;
  }
  if (val === 'NG') {
    return (
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-[#b91c1c] text-[9px] font-bold text-[#b91c1c] leading-none">
        ✕
      </span>
    );
  }
  if (val === 'NA') {
    return <span className="font-bold text-[#475569]">—</span>;
  }
  return null;
};

const getMarkCellClass = (val) => {
  if (val === 'NG') return 'bg-[#fef2f2]';
  return '';
};

const createEmptyObservationRows = () =>
  Array.from({ length: 28 }, (_, i) => ({
    sno: i + 1,
    mouldName: '',
    observation: '',
  }));

const parseStructuredObservations = (rawText) => {
  const fallback = {
    mcNo: '',
    rowRemarks: {},
    obsRows: createEmptyObservationRows(),
    gridFallback: {},
    dayMeta: {},
  };
  if (!rawText || typeof rawText !== 'string') return fallback;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === 'object') {
      const dayMeta =
        parsed.__day_meta__ && typeof parsed.__day_meta__ === 'object'
          ? parsed.__day_meta__
          : {};
      if (parsed.__std_tr_f09__) {
        const obsRows = createEmptyObservationRows().map((base, idx) => {
          const src = Array.isArray(parsed.obsRows) ? parsed.obsRows[idx] : null;
          return src
            ? {
              sno: base.sno,
              mouldName: String(src.mouldName || ''),
              observation: String(src.observation || ''),
            }
            : base;
        });
        return {
          mcNo: String(parsed.mcNo || ''),
          rowRemarks:
            parsed.rowRemarks && typeof parsed.rowRemarks === 'object'
              ? parsed.rowRemarks
              : {},
          obsRows,
          gridFallback:
            parsed.gridMarks && typeof parsed.gridMarks === 'object'
              ? parsed.gridMarks
              : {},
          dayMeta,
        };
      }
      return { ...fallback, dayMeta };
    }
  } catch {
    // Plain text fallback
  }
  return fallback;
};

const MouldDailyChecksheet = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeRole, user, hasPermission } = useAuth();

  const scheduleIdParam =
    searchParams.get('scheduleId') || searchParams.get('pmId');
  const inspectionIdParam = searchParams.get('inspectionId');
  const mouldIdParam = searchParams.get('mouldId');
  const dateParam = searchParams.get('date') || '';
  const pmCodeParam = searchParams.get('pmCode') || '';

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isAdmin = normalizedRole === 'admin';
  const isEngineer =
    normalizedRole === 'engineer' ||
    normalizedRole === 'maintenance engineer' ||
    normalizedRole === 'mould engineer';
  const isTechnician = normalizedRole === 'technician';
  const isProductionEngineer = normalizedRole === 'production engineer';

  const canViewPm =
    !isProductionEngineer &&
    (isAdmin ||
      isEngineer ||
      isTechnician ||
      hasPermission('pm.view_calendar') ||
      hasPermission('inspections.view'));

  const [schedule, setSchedule] = useState(null);
  const [monthlyDailySchedules, setMonthlyDailySchedules] = useState([]);
  const [monthlyDayStatuses, setMonthlyDayStatuses] = useState({});
  const [monthlyInspectionsByDay, setMonthlyInspectionsByDay] = useState({});
  const [selectedDay, setSelectedDay] = useState(() => {
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam.slice(0, 10))) {
      const d = Number(dateParam.slice(8, 10));
      return d >= 1 && d <= 31 ? d : null;
    }
    return null;
  });
  const [inspection, setInspection] = useState(null);
  const [backendTemplates, setBackendTemplates] = useState([]);
  const [mouldInfo, setMouldInfo] = useState(null);
  const [mouldSpareParts, setMouldSpareParts] = useState([]);
  const [sparePartsByDay, setSparePartsByDay] = useState({});

  // STD/TR/F09 Interactive Sheet State
  const [mcNo, setMcNo] = useState('');
  const [gridMarks, setGridMarks] = useState({});
  const [rowRemarks, setRowRemarks] = useState({});
  const [obsRows, setObsRows] = useState(createEmptyObservationRows);

  const [isLoading, setIsLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [banner, setBanner] = useState(null);

  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [rejectError, setRejectError] = useState('');

  useEffect(() => {
    if (!canViewPm) return undefined;
    const controller = new AbortController();
    let isMounted = true;

    (async () => {
      setIsLoading(true);
      const periodKey = String(dateParam || '').slice(0, 7);
      const [schedRes, inspRes, tmplRes, mouldsRes, spareRes] =
        await Promise.allSettled([
          scheduleIdParam
            ? getMouldPmScheduleById(scheduleIdParam, {
              signal: controller.signal,
            })
            : Promise.resolve(null),
          inspectionIdParam
            ? getMouldPmInspectionById(inspectionIdParam, {
              signal: controller.signal,
            })
            : scheduleIdParam
              ? getMouldPmInspectionsBySchedule(scheduleIdParam, {
                periodKey,
                signal: controller.signal,
              })
              : Promise.resolve([]),
          listMouldPmTemplates('Daily', { signal: controller.signal }),
          listMoulds({ page: 1, pageSize: 500, signal: controller.signal }),
          listMouldSpareParts({
            page: 1,
            pageSize: 500,
            signal: controller.signal,
          }),
        ]);
      if (!isMounted || controller.signal.aborted) return;

      const loadedSchedule =
        schedRes.status === 'fulfilled' ? schedRes.value : null;
      setSchedule(loadedSchedule);

      let loadedInspection = null;
      let allMonthInspections = [];
      if (inspRes.status === 'fulfilled') {
        if (Array.isArray(inspRes.value)) {
          allMonthInspections = inspRes.value.filter(Boolean);
          const targetSchedNum = Number(
            loadedSchedule?.scheduleId ?? scheduleIdParam ?? 0
          );
          loadedInspection =
            (targetSchedNum
              ? allMonthInspections.find(
                (i) => Number(i.scheduleId) === targetSchedNum
              )
              : null) || null;
        } else if (inspRes.value) {
          loadedInspection = inspRes.value;
          allMonthInspections = [inspRes.value];
          if (loadedInspection.scheduleId) {
            try {
              const sibPeriod =
                loadedInspection.periodKey ||
                String(
                  loadedInspection.inspectionDate ||
                  loadedInspection.scheduledDate ||
                  dateParam ||
                  ''
                ).slice(0, 7);
              const sibList = await getMouldPmInspectionsBySchedule(
                loadedInspection.scheduleId,
                { periodKey: sibPeriod, signal: controller.signal }
              );
              if (
                isMounted &&
                !controller.signal.aborted &&
                Array.isArray(sibList) &&
                sibList.length > 0
              ) {
                allMonthInspections = sibList;
              }
            } catch {
              // Keep single inspection fallback
            }
          }
        }
      }
      setInspection(loadedInspection);

      const loadedTemplates =
        tmplRes.status === 'fulfilled' && Array.isArray(tmplRes.value)
          ? tmplRes.value
          : [];
      setBackendTemplates(loadedTemplates);

      const allMoulds =
        mouldsRes.status === 'fulfilled' ? mouldsRes.value.items || [] : [];
      const targetMouldId =
        loadedInspection?.mouldId ??
        loadedSchedule?.mouldId ??
        (mouldIdParam ? Number(mouldIdParam) : null);
      const matched =
        allMoulds.find((m) => Number(m.id) === Number(targetMouldId)) || null;
      setMouldInfo(matched);

      // Always prioritize clicked URL dateParam over schedule/inspection date
      const resolvedDateStr =
        dateParam ||
        loadedInspection?.inspectionDate ||
        loadedSchedule?.scheduledDate ||
        formatLocalIsoDate(new Date());
      const resolvedPeriodKey = String(resolvedDateStr).slice(0, 7);
      const [yrStr, moStr] = resolvedPeriodKey.split('-');
      const yrNum = Number(yrStr);
      const moNum = Number(moStr);

      let monthItems = [];
      if (targetMouldId && yrNum && moNum) {
        try {
          const monthSchedRes = await listMouldPmSchedules({
            mouldId: targetMouldId,
            frequency: 'Daily',
            year: yrNum,
            month: moNum,
            page: 1,
            pageSize: 100,
            signal: controller.signal,
          });
          if (isMounted && !controller.signal.aborted) {
            monthItems = monthSchedRes.items || [];
            setMonthlyDailySchedules(monthItems);
          }
        } catch {
          if (isMounted && !controller.signal.aborted) {
            setMonthlyDailySchedules([]);
          }
        }
      } else {
        setMonthlyDailySchedules([]);
      }

      // If opened via a projected date (no scheduleIdParam), still fetch sibling
      // monthly inspections via any existing Daily schedule in the same month so
      // earlier days (e.g., Days 1, 2, 3) display their saved marks read-only.
      if (allMonthInspections.length === 0 && monthItems.length > 0) {
        try {
          const sibList = await getMouldPmInspectionsBySchedule(
            monthItems[0].scheduleId,
            { periodKey: resolvedPeriodKey, signal: controller.signal }
          );
          if (
            isMounted &&
            !controller.signal.aborted &&
            Array.isArray(sibList) &&
            sibList.length > 0
          ) {
            allMonthInspections = sibList.filter(Boolean);
          }
        } catch {
          // Non-fatal fallback
        }
      }

      // Hydrate structured STD/TR/F09 state across ALL Daily inspections in the
      // same month (oldest -> newest, with current schedule's own inspection last)
      // so previously completed/approved days remain visible (read-only).
      const orderedMonthInspections = [...allMonthInspections].sort(
        (a, b) => Number(a.inspectionId || 0) - Number(b.inspectionId || 0)
      );
      if (loadedInspection) {
        const ownIdx = orderedMonthInspections.findIndex(
          (i) => Number(i.inspectionId) === Number(loadedInspection.inspectionId)
        );
        if (ownIdx >= 0) {
          orderedMonthInspections.push(
            orderedMonthInspections.splice(ownIdx, 1)[0]
          );
        }
      }

      let mergedMcNo = '';
      const mergedRowRemarks = {};
      const mergedObsRows = createEmptyObservationRows();
      const hydratedMarks = {};
      const hydratedDayStatuses = {};
      const hydratedInspectionsByDay = {};
      const hydratedSparePartsByDay = {};

      orderedMonthInspections.forEach((insp) => {
        const parsedObs = parseStructuredObservations(insp?.observations);
        if (parsedObs.mcNo) mergedMcNo = parsedObs.mcNo;
        Object.entries(parsedObs.rowRemarks || {}).forEach(([k, v]) => {
          if (v) mergedRowRemarks[k] = v;
        });
        (parsedObs.obsRows || []).forEach((row, idx) => {
          if (row.mouldName || row.observation) {
            mergedObsRows[idx] = {
              sno: mergedObsRows[idx].sno,
              mouldName: row.mouldName || mergedObsRows[idx].mouldName,
              observation: row.observation || mergedObsRows[idx].observation,
            };
          }
        });
        Object.entries(parsedObs.gridFallback || {}).forEach(([k, v]) => {
          if (!v) return;
          const [srPart, dayPart] = String(k).split('-');
          const srNum = Number(srPart);
          const dayNum = Number(dayPart);
          if (srNum >= 1 && dayNum >= 1 && dayNum <= 31) {
            hydratedMarks[`${srNum}-${dayNum}`] = v;
          }
        });

        (insp?.responses || []).forEach((resp) => {
          const dayNum = Number(resp.day_number);
          const matchedTmpl = loadedTemplates.find(
            (t) => Number(t.template_id) === Number(resp.template_id)
          );
          const srNo = matchedTmpl?.sr_no ?? Number(resp.sr_no || 0);
          if (srNo && dayNum >= 1 && dayNum <= 31 && resp.judge) {
            hydratedMarks[`${srNo}-${dayNum}`] = resp.judge;
          }
        });

        Object.entries(insp?.dayStatuses || {}).forEach(([dayKey, st]) => {
          const dNum = Number(dayKey);
          if (dNum >= 1 && dNum <= 31 && st) {
            hydratedDayStatuses[dNum] = normalizeMouldPmStatus(st);
            hydratedInspectionsByDay[dNum] = insp;
          }
        });
        Object.entries(parsedObs.dayMeta || {}).forEach(([dayKey, entry]) => {
          const dNum = Number(dayKey);
          if (dNum >= 1 && dNum <= 31 && entry?.status) {
            hydratedDayStatuses[dNum] = normalizeMouldPmStatus(entry.status);
            hydratedInspectionsByDay[dNum] = insp;
          }
        });
        const inspDateStr = String(
          insp?.inspectionDate || insp?.scheduledDate || ''
        ).slice(0, 10);
        const inspDayNum =
          inspDateStr &&
          (!resolvedPeriodKey || inspDateStr.startsWith(resolvedPeriodKey))
            ? Number(inspDateStr.slice(8, 10))
            : null;
        if (inspDayNum >= 1 && inspDayNum <= 31) {
          if (insp?.status && !hydratedDayStatuses[inspDayNum]) {
            hydratedDayStatuses[inspDayNum] = normalizeMouldPmStatus(insp.status);
          }
          hydratedInspectionsByDay[inspDayNum] = insp;
        }

        if (Array.isArray(insp?.spareParts) && insp.spareParts.length > 0) {
          const grouped = {};
          insp.spareParts.forEach((sp) => {
            const spDay = Number(sp.day_number || inspDayNum || 0);
            if (spDay >= 1 && spDay <= 31) {
              if (!grouped[spDay]) grouped[spDay] = [];
              grouped[spDay].push({
                part_id: String(sp.part_id ?? ''),
                quantity_used: String(sp.quantity_used ?? 1),
              });
            }
          });
          Object.entries(grouped).forEach(([dKey, rows]) => {
            hydratedSparePartsByDay[Number(dKey)] = rows;
          });
        }
      });

      setMcNo(mergedMcNo);
      setRowRemarks(mergedRowRemarks);
      setObsRows(mergedObsRows);
      setGridMarks(hydratedMarks);
      setMonthlyDayStatuses(hydratedDayStatuses);
      setMonthlyInspectionsByDay(hydratedInspectionsByDay);
      setSparePartsByDay(hydratedSparePartsByDay);

      // Strictly preserve clicked URL dateParam -> selectedDay (never override back to an earlier day)
      const navDay = Number(String(resolvedDateStr).slice(8, 10));
      setSelectedDay(navDay >= 1 && navDay <= 31 ? navDay : null);

      if (spareRes.status === 'fulfilled') {
        setMouldSpareParts(spareRes.value.items || []);
      }

      setIsLoading(false);
    })();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [canViewPm, scheduleIdParam, inspectionIdParam, mouldIdParam, dateParam]);

  const todayIso = formatLocalIsoDate(new Date());
  // Prioritize clicked URL dateParam over schedule/inspection dates so 4th Dec never reverts to 3rd Dec
  const baseDate =
    dateParam ||
    inspection?.inspectionDate ||
    schedule?.scheduledDate ||
    todayIso;
  const effectiveYearMonth = String(baseDate).slice(0, 7);
  const todayYearMonth = todayIso.slice(0, 7);
  const todayDayNum = Number(todayIso.slice(8, 10));
  const defaultDayNum = Number(String(baseDate).slice(8, 10));
  const activeDayNum =
    selectedDay && selectedDay >= 1 && selectedDay <= 31
      ? selectedDay
      : defaultDayNum;
  const effectiveDate =
    activeDayNum >= 1 && activeDayNum <= 31
      ? `${effectiveYearMonth}-${String(activeDayNum).padStart(2, '0')}`
      : baseDate;
  const isFutureDate = isDateFutureLocal(effectiveDate);

  const scheduleByDay = useMemo(() => {
    const map = {};
    monthlyDailySchedules.forEach((s) => {
      const iso = String(s.scheduledDate || '').slice(0, 10);
      if (!iso.startsWith(effectiveYearMonth)) return;
      const d = Number(iso.slice(8, 10));
      if (d >= 1 && d <= 31) {
        map[d] = s;
      }
    });
    return map;
  }, [monthlyDailySchedules, effectiveYearMonth]);

  const activeSchedule =
    scheduleByDay[activeDayNum] ||
    (schedule &&
    Number(String(schedule.scheduledDate || '').slice(8, 10)) === activeDayNum
      ? schedule
      : null);
  const activeInspection =
    monthlyInspectionsByDay[activeDayNum] ||
    (activeSchedule &&
    inspection &&
    Number(inspection.scheduleId) === Number(activeSchedule.scheduleId)
      ? inspection
      : null);

  const effectiveScheduleId =
    activeInspection?.scheduleId ??
    activeSchedule?.scheduleId ??
    (activeDayNum === defaultDayNum && scheduleIdParam
      ? Number(scheduleIdParam)
      : null);
  const effectiveStatus =
    monthlyDayStatuses[activeDayNum] ||
    activeInspection?.status ||
    activeSchedule?.status ||
    'Scheduled';

  const sparePartsRows = sparePartsByDay[activeDayNum] || [];
  const setSparePartsRows = (updater) => {
    if (!activeDayNum) return;
    setSparePartsByDay((prev) => ({
      ...prev,
      [activeDayNum]:
        typeof updater === 'function'
          ? updater(prev[activeDayNum] || [])
          : updater,
    }));
  };

  const scheduledDays = useMemo(() => {
    const days = new Set();
    monthlyDailySchedules.forEach((s) => {
      const iso = String(s.scheduledDate || '').slice(0, 10);
      if (iso.startsWith(effectiveYearMonth)) {
        const d = Number(iso.slice(8, 10));
        if (d >= 1 && d <= 31) days.add(d);
      }
    });
    const currentSchedIso = String(schedule?.scheduledDate || '').slice(0, 10);
    if (currentSchedIso.startsWith(effectiveYearMonth)) {
      const d = Number(currentSchedIso.slice(8, 10));
      if (d >= 1 && d <= 31) days.add(d);
    }
    // Always include the explicitly navigated/clicked dateParam day in the active month
    if (dateParam && String(dateParam).startsWith(effectiveYearMonth)) {
      const clickedDay = Number(String(dateParam).slice(8, 10));
      if (clickedDay >= 1 && clickedDay <= 31) days.add(clickedDay);
    }
    if (days.size === 0 && activeDayNum >= 1 && activeDayNum <= 31) {
      const fallbackIso = String(effectiveDate || '').slice(0, 10);
      if (fallbackIso.startsWith(effectiveYearMonth)) {
        days.add(activeDayNum);
      }
    }
    return days;
  }, [
    monthlyDailySchedules,
    schedule,
    dateParam,
    effectiveYearMonth,
    activeDayNum,
    effectiveDate,
  ]);

  const scheduleStatusByDay = useMemo(() => {
    const map = {};
    monthlyDailySchedules.forEach((s) => {
      const iso = String(s.scheduledDate || '').slice(0, 10);
      if (!iso.startsWith(effectiveYearMonth)) return;
      const d = Number(iso.slice(8, 10));
      if (d >= 1 && d <= 31 && s.status) {
        map[d] = normalizeMouldPmStatus(s.status);
      }
    });
    return map;
  }, [monthlyDailySchedules, effectiveYearMonth]);

  const inspectionDayMeta = useMemo(
    () =>
      parseStructuredObservations(activeInspection?.observations).dayMeta || {},
    [activeInspection?.observations]
  );

  const dayColumns = DAY_COLUMNS;

  const checkpoints = useMemo(() => {
    if (backendTemplates.length > 0) {
      return backendTemplates.map((t, idx) => ({
        srNo: t.sr_no ?? idx + 1,
        templateId: t.template_id,
        checkPoint: t.check_point,
      }));
    }
    return MOULD_DAILY_CHECKPOINTS.map((cp) => ({
      srNo: cp.srNo,
      templateId: null,
      checkPoint: cp.checkPoint,
    }));
  }, [backendTemplates]);

  if (!canViewPm) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center max-w-xl mx-auto mt-6">
        <ShieldAlert className="w-8 h-8 text-[#b91c1c] mx-auto mb-3" />
        <h3 className="text-lg font-extrabold text-[#0f172a]">
          Access Restricted
        </h3>
        <p className="text-xs text-[#64748b] mt-1">
          Only Admin, Engineer, and Technician roles can view Mould PM
          checksheets.
        </p>
      </div>
    );
  }

  const canTechnicianEdit =
    isTechnician &&
    scheduledDays.has(activeDayNum) &&
    !isFutureDate &&
    TECHNICIAN_EDITABLE_STATUSES.includes(effectiveStatus);
  const canEngineerReview =
    isEngineer &&
    effectiveStatus === 'Submitted for Engineer Review' &&
    Boolean(activeInspection?.inspectionId);
  const canAdminApprove =
    isAdmin &&
    effectiveStatus === 'Pending Admin Approval' &&
    Boolean(activeInspection?.inspectionId);

  const displayMouldName =
    activeInspection?.mouldName ||
    activeSchedule?.mouldName ||
    schedule?.mouldName ||
    mouldInfo?.mouldName ||
    'Select Mould';
  const displayPartNo =
    activeInspection?.partNo ||
    activeSchedule?.partNo ||
    schedule?.partNo ||
    mouldInfo?.partNo ||
    (mouldIdParam ? `Mould #${mouldIdParam}` : '—');
  const displayPmCode =
    activeInspection?.pmCode ||
    activeSchedule?.pmCode ||
    pmCodeParam ||
    'Daily PM';

  const activeDayDetail =
    activeInspection?.dayDetails?.[String(activeDayNum)] ||
    inspectionDayMeta?.[String(activeDayNum)] ||
    null;
  const displayPerformedBy =
    activeDayDetail?.performed_by_name || activeInspection?.performedBy || '';
  const displayVerifiedBy =
    activeDayDetail?.verified_by_name ||
    activeInspection?.dayVerifiedBy?.[String(activeDayNum)] ||
    activeInspection?.verifiedBy ||
    '';
  const displayApprovedBy =
    activeDayDetail?.approved_by_name ||
    activeInspection?.dayApprovedBy?.[String(activeDayNum)] ||
    activeInspection?.approvedBy ||
    '';
  const activeDayRejectionRemarks =
    activeDayDetail?.rejection_remarks ||
    activeInspection?.dayRejectionRemarks?.[String(activeDayNum)] ||
    activeInspection?.rejectionRemarks ||
    '';

  const isDayColumnFuture = (dayNum) => {
    if (effectiveYearMonth > todayYearMonth) return true;
    if (effectiveYearMonth < todayYearMonth) return false;
    return dayNum > todayDayNum;
  };

  // Per-day column editability (ZERO sheet-level or sibling-day locking):
  const getDayColumnState = (dayNum) => {
    const isScheduled = scheduledDays.has(dayNum);
    const isFuture = isDayColumnFuture(dayNum);
    const dayInsp = monthlyInspectionsByDay[dayNum];
    const dayInspMeta =
      parseStructuredObservations(dayInsp?.observations).dayMeta || {};
    const metaStatusRaw =
      dayInsp?.dayStatuses?.[String(dayNum)] ||
      dayInspMeta?.[String(dayNum)]?.status ||
      (dayNum === activeDayNum
        ? inspectionDayMeta?.[String(dayNum)]?.status
        : '');
    const dayStatus = metaStatusRaw
      ? normalizeMouldPmStatus(metaStatusRaw)
      : monthlyDayStatuses[dayNum] || scheduleStatusByDay[dayNum] || '';
    const isDayLocked = Boolean(
      dayStatus && !TECHNICIAN_EDITABLE_STATUSES.includes(dayStatus)
    );
    const isEditable =
      isTechnician && isScheduled && !isFuture && !isDayLocked;
    return { isScheduled, isFuture, dayStatus, isDayLocked, isEditable };
  };

  const handleToggleCell = (srNo, dayNum) => {
    if (!getDayColumnState(dayNum).isEditable) return;
    if (dayNum !== activeDayNum) {
      setSelectedDay(dayNum);
    }
    const key = `${srNo}-${dayNum}`;
    setGridMarks((prev) => ({
      ...prev,
      [key]: cycleMark(prev[key]),
    }));
  };

  const handleObsRowChange = (index, field, val) => {
    if (!canTechnicianEdit) return;
    setObsRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: val } : row))
    );
  };

  const buildDraftPayload = () => {
    const templateBySr = new Map();
    checkpoints.forEach((cp) => {
      if (cp.templateId) templateBySr.set(cp.srNo, cp.templateId);
    });

    const responses = [];
    const scopedGridMarks = {};
    Object.entries(gridMarks).forEach(([key, judge]) => {
      if (!judge) return;
      const [srStr, dayStr] = key.split('-');
      const srNo = Number(srStr);
      const dayNumber = Number(dayStr);
      if (!srNo || !dayNumber) return;
      // Only persist the active day's marks so sibling completed days (e.g., Day 1)
      // are never overwritten or duplicated into Day 2's inspection record.
      if (activeDayNum && dayNumber !== activeDayNum) return;
      scopedGridMarks[key] = judge;
      responses.push({
        template_id: templateBySr.get(srNo) || null,
        day_number: dayNumber,
        judge,
        observation: rowRemarks[srNo] || null,
      });
    });

    const structuredObservations = JSON.stringify({
      __std_tr_f09__: true,
      mcNo: mcNo.trim(),
      rowRemarks,
      gridMarks: scopedGridMarks,
      obsRows,
    });

    return {
      ...(activeInspection?.inspectionId
        ? { inspection_id: activeInspection.inspectionId }
        : {}),
      schedule_id: effectiveScheduleId,
      period_key: effectiveYearMonth,
      day_number: activeDayNum || null,
      inspection_date: effectiveDate,
      observations: structuredObservations,
      responses,
      spare_parts: sparePartsRows
        .filter((r) => Number(r.part_id) > 0 && Number(r.quantity_used) > 0)
        .map((r) => ({
          part_id: Number(r.part_id),
          quantity_used: Number(r.quantity_used),
          day_number: activeDayNum || null,
        })),
    };
  };

  const syncUpdatedDayInspection = (updatedInsp) => {
    if (!updatedInsp) return;
    setInspection(updatedInsp);
    if (activeDayNum >= 1 && activeDayNum <= 31) {
      setMonthlyInspectionsByDay((prev) => ({
        ...prev,
        [activeDayNum]: updatedInsp,
      }));
      const updatedDaySt =
        updatedInsp.dayStatuses?.[String(activeDayNum)] || updatedInsp.status;
      if (updatedDaySt) {
        setMonthlyDayStatuses((prev) => ({
          ...prev,
          [activeDayNum]: normalizeMouldPmStatus(updatedDaySt),
        }));
      }
      if (Array.isArray(updatedInsp.spareParts)) {
        const dayParts = updatedInsp.spareParts
          .filter(
            (sp) =>
              sp.day_number == null || Number(sp.day_number) === activeDayNum
          )
          .map((sp) => ({
            part_id: String(sp.part_id ?? ''),
            quantity_used: String(sp.quantity_used ?? 1),
          }));
        setSparePartsByDay((prev) => ({
          ...prev,
          [activeDayNum]: dayParts,
        }));
      }
    }
  };

  const resolveOrEnsureScheduleId = async () => {
    if (effectiveScheduleId) return effectiveScheduleId;
    const targetMouldId =
      activeInspection?.mouldId ??
      activeSchedule?.mouldId ??
      schedule?.mouldId ??
      mouldInfo?.id ??
      (mouldIdParam ? Number(mouldIdParam) : null);
    if (!targetMouldId || !effectiveDate) return null;
    try {
      const created = await createMouldPmSchedule({
        mould_id: targetMouldId,
        frequency: 'Daily',
        scheduled_date: effectiveDate,
      });
      if (created?.schedule?.scheduleId) {
        setMonthlyDailySchedules((prev) => [...prev, created.schedule]);
        return created.schedule.scheduleId;
      }
    } catch {
      // Fallback: if Technician lacks schedule-create permission, surface error below
    }
    return null;
  };

  const handleSaveDraft = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    setBanner(null);
    try {
      const schedId = await resolveOrEnsureScheduleId();
      if (!schedId) {
        throw new Error(
          `No persisted schedule exists for ${effectiveDate}. Please schedule this date first.`
        );
      }
      const res = await saveMouldPmDraft({
        ...buildDraftPayload(),
        schedule_id: schedId,
      });
      syncUpdatedDayInspection(res.inspection);
      setBanner({
        type: 'success',
        message:
          res.message || `Daily Mould PM draft saved (Day ${activeDayNum}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(err, 'Failed to save Daily PM draft.'),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (actionBusy) return;
    setIsSubmitConfirmOpen(false);
    setActionBusy(true);
    setBanner(null);
    try {
      const schedId = await resolveOrEnsureScheduleId();
      if (!schedId) {
        throw new Error(
          `No persisted schedule exists for ${effectiveDate}. Please schedule this date first.`
        );
      }
      const draftPayload = {
        ...buildDraftPayload(),
        schedule_id: schedId,
      };
      const draftRes = await saveMouldPmDraft(draftPayload);
      const targetId =
        draftRes.inspection?.inspectionId ?? activeInspection?.inspectionId;
      if (!targetId) {
        throw new Error('Could not initialize Mould PM inspection record.');
      }
      const submitRes = await submitMouldPmInspection(targetId, {
        dayNumber: activeDayNum || null,
        spareParts: draftPayload.spare_parts,
      });
      syncUpdatedDayInspection(submitRes.inspection);
      setBanner({
        type: 'success',
        message:
          submitRes.message ||
          `Daily Mould PM checksheet (Day ${activeDayNum}) submitted for Engineer review.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          'Failed to submit Daily Mould PM checksheet.'
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleEngineerVerify = async () => {
    if (!activeInspection?.inspectionId || actionBusy) return;
    setActionBusy(true);
    setBanner(null);
    try {
      const res = await verifyMouldPmInspection(activeInspection.inspectionId, {
        dayNumber: activeDayNum || null,
      });
      syncUpdatedDayInspection(res.inspection);
      setBanner({
        type: 'success',
        message:
          res.message ||
          `Daily Mould PM checksheet (Day ${activeDayNum}) verified and sent for Admin approval.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          'Failed to verify Daily Mould PM checksheet.'
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleAdminApprove = async () => {
    if (!activeInspection?.inspectionId || actionBusy) return;
    setActionBusy(true);
    setBanner(null);
    try {
      const res = await approveMouldPmInspection(
        activeInspection.inspectionId,
        { dayNumber: activeDayNum || null }
      );
      syncUpdatedDayInspection(res.inspection);
      setBanner({
        type: 'success',
        message:
          res.message ||
          `Daily Mould PM checksheet (Day ${activeDayNum}) approved & closed.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          'Failed to approve Daily Mould PM checksheet.'
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!activeInspection?.inspectionId || actionBusy) return;
    if (!rejectRemarks.trim()) {
      setRejectError('Please enter rejection remarks.');
      return;
    }
    setIsRejectModalOpen(false);
    setActionBusy(true);
    setBanner(null);
    try {
      const res = await rejectMouldPmInspection(
        activeInspection.inspectionId,
        rejectRemarks.trim(),
        { dayNumber: activeDayNum || null }
      );
      syncUpdatedDayInspection(res.inspection);
      setRejectRemarks('');
      setBanner({
        type: 'success',
        message:
          res.message ||
          `Daily Mould PM checksheet (Day ${activeDayNum}) rejected and returned to Technician.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          'Failed to reject Daily Mould PM checksheet.'
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Toolbar */}
      <div className="print:hidden bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/moulds/pm/calendar')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>PM Schedule</span>
          </button>

          <span className="px-2.5 py-1 rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] text-gray-900 text-xs font-extrabold">
            {displayPmCode}
          </span>

          <span
            className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${MOULD_PM_STATUS_BADGE_STYLES[effectiveStatus] ||
              'bg-[#f8fafc] border-[#cbd5e1] text-[#475569]'
              }`}
          >
            {effectiveStatus}
          </span>

          <span className="text-xs font-bold text-[#0f172a]">
            {displayPartNo} — {displayMouldName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFutureDate && (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#f1f5f9] text-[#64748b] text-xs font-bold">
              <LockIcon className="w-3.5 h-3.5" />
              <span>Future Date Locked</span>
            </span>
          )}

          {canTechnicianEdit && (
            <>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setIsSubmitConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Checksheet</span>
              </button>
            </>
          )}

          {canEngineerReview && (
            <>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  setRejectRemarks('');
                  setRejectError('');
                  setIsRejectModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] text-[#b91c1c] text-xs font-bold cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Checksheet</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleEngineerVerify}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Submit to Admin</span>
              </button>
            </>
          )}

          {canAdminApprove && (
            <>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  setRejectRemarks('');
                  setRejectError('');
                  setIsRejectModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] text-[#b91c1c] text-xs font-bold cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Checksheet</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleAdminApprove}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve &amp; Close</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {activeDayRejectionRemarks &&
        (effectiveStatus === 'Rejected by Engineer' ||
          effectiveStatus === 'Rejected by Admin') && (
          <div className="print:hidden rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Day {activeDayNum} Rejection Remarks:</strong>{' '}
              {activeDayRejectionRemarks}
            </span>
          </div>
        )}

      {banner && (
        <div
          className={`print:hidden rounded-2xl border px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${banner.type === 'error'
            ? 'bg-[#feeceb] border-red-200 text-[#b91c1c]'
            : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
            }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ==================== OFFICIAL STD/TR/F09 CHECKSHEET ==================== */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-3 sm:p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-x-auto print:border-0 print:shadow-none print:p-0">
        {isLoading ? (
          <div className="py-16 text-center text-xs font-semibold text-[#64748b] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
            <span>Loading STD/TR/F09 Daily Checksheet...</span>
          </div>
        ) : (
          <div className="min-w-[1280px] border-2 border-black bg-white text-black font-sans">
            {/* 1. Top Header Bar */}
            <div className="grid grid-cols-12 border-b border-black">
              <div className="col-span-1 border-r border-black p-2 flex items-center justify-center">
                <img
                  src={loginLogo}
                  alt="Sanko Gosei Logo"
                  className="max-h-11 w-auto object-contain"
                />
              </div>
              <div className="col-span-7 border-r border-black flex items-center justify-center px-3 py-2 text-center">
                <h2 className="text-base sm:text-lg font-extrabold tracking-wide uppercase text-black">
                  {MOULD_DAILY_CHECKSHEET_META.title}
                </h2>
              </div>
              <div className="col-span-2 border-r border-black px-2.5 py-2 flex items-center gap-1.5 text-xs font-bold">
                <span className="shrink-0">Date:-</span>
                <span className="font-extrabold text-black truncate">
                  {effectiveDate}
                </span>
              </div>
              <div className="col-span-2 flex flex-col justify-between text-[11px] font-bold">
                <div className="px-2 py-0.5 border-b border-black">
                  {MOULD_DAILY_CHECKSHEET_META.docNo}
                </div>
                <div className="px-2 py-0.5 border-b border-black">
                  {MOULD_DAILY_CHECKSHEET_META.revNo}
                </div>
                <div className="px-2 py-0.5">
                  {MOULD_DAILY_CHECKSHEET_META.revDate}
                </div>
              </div>
            </div>

            {/* 2. Main 16-Checkpoint Grid (M/C No. + S.NO + Check points + Days 1..28/31 + REMARKS) */}
            <table className="w-full border-collapse text-[11px]">
              <thead>
                {/* Row 1: M/C No. + Day Numbers + REMARKS */}
                <tr className="border-b border-black bg-[#f8fafc] print:bg-white">
                  <th
                    colSpan={2}
                    className="border-r border-black px-2 py-1 text-left font-bold"
                  >
                    <div className="flex items-center gap-2">
                      <span className="shrink-0">M/C No.</span>
                      <input
                        type="text"
                        disabled={!canTechnicianEdit}
                        value={mcNo}
                        onChange={(e) => setMcNo(e.target.value)}
                        placeholder={
                          canTechnicianEdit ? 'Enter M/C No...' : '—'
                        }
                        className="flex-1 h-6 px-1.5 bg-white border border-[#cbd5e1] rounded text-[11px] font-bold text-black focus:outline-none focus:border-[#059669] disabled:bg-transparent disabled:border-transparent"
                      />
                    </div>
                  </th>
                  {dayColumns.map((day) => {
                    const isCurrentDay = day === activeDayNum;
                    const { isScheduled, isFuture, dayStatus, isDayLocked } =
                      getDayColumnState(day);
                    const isRejectedDay =
                      dayStatus === 'Rejected by Engineer' ||
                      dayStatus === 'Rejected by Admin';
                    const isClosedDay = dayStatus === 'Closed';
                    const isPendingDay =
                      dayStatus === 'Submitted for Engineer Review' ||
                      dayStatus === 'Pending Admin Approval';
                    const isEnabledScheduled =
                      isScheduled && !isFuture && !isDayLocked;
                    const hdrTint = isRejectedDay
                      ? 'bg-[#fef2f2] text-[#b91c1c]'
                      : isClosedDay
                        ? 'bg-[#d1fae5] text-[#065f46]'
                        : isPendingDay
                          ? 'bg-[#fef3c7] text-[#b45309]'
                          : isEnabledScheduled && isCurrentDay
                            ? 'bg-blue-100 text-blue-800'
                            : isEnabledScheduled
                              ? 'bg-blue-50 text-blue-700'
                              : !isScheduled
                                ? 'bg-[#f1f5f9] text-[#94a3b8]'
                                : isFuture
                                  ? 'bg-[#f8fafc] text-[#94a3b8]'
                                  : 'bg-[#f8fafc] text-[#475569]';
                    return (
                      <th
                        key={`day-hdr-${day}`}
                        onClick={() => {
                          if (isScheduled) setSelectedDay(day);
                        }}
                        title={
                          !isScheduled
                            ? 'Not scheduled for this date'
                            : isFuture
                              ? `Day ${day} is a future date (locked)`
                              : dayStatus
                                ? `Day ${day}: ${dayStatus} (click to select)`
                                : `Day ${day} (Scheduled Daily PM — click to select)`
                        }
                        className={`w-[26px] border-r border-black py-1 text-center text-[10px] font-extrabold ${
                          isScheduled ? 'cursor-pointer' : ''
                        } ${hdrTint} ${
                          isCurrentDay && isScheduled
                            ? 'ring-2 ring-inset ring-[#0f172a]'
                            : ''
                        }`}
                      >
                        {day}
                      </th>
                    );
                  })}
                  <th className="w-[120px] px-2 py-1 text-center font-extrabold uppercase">
                    REMARKS
                  </th>
                </tr>

                {/* Row 2: S.NO | Check points | Day sub-row | Remarks sub-row */}
                <tr className="border-b border-black bg-[#f8fafc] print:bg-white">
                  <th className="w-[42px] border-r border-black py-1.5 text-center font-extrabold">
                    S.NO
                  </th>
                  <th className="w-[290px] border-r border-black px-2 py-1.5 text-center font-extrabold">
                    Check points
                  </th>
                  {dayColumns.map((day) => {
                    const { isScheduled, isFuture, isDayLocked } =
                      getDayColumnState(day);
                    const isEnabledScheduled =
                      isScheduled && !isFuture && !isDayLocked;
                    return (
                      <th
                        key={`day-sub-${day}`}
                        className={`border-r border-black py-1 ${isEnabledScheduled
                          ? 'bg-[#ecfdf5]/70'
                          : !isScheduled
                            ? 'bg-[#f1f5f9]'
                            : ''
                          }`}
                      />
                    );
                  })}
                  <th className="px-2 py-1" />
                </tr>
              </thead>
              <tbody>
                {checkpoints.map((cp) => (
                  <tr
                    key={`cp-${cp.srNo}`}
                    className="border-b border-black hover:bg-[#ecfdf5]/25"
                  >
                    <td className="border-r border-black py-1.5 text-center font-bold">
                      {cp.srNo}
                    </td>
                    <td className="border-r border-black px-2 py-1.5 font-semibold leading-snug text-black">
                      {cp.checkPoint}
                    </td>
                    {dayColumns.map((day) => {
                      const val = gridMarks[`${cp.srNo}-${day}`] || '';
                      const {
                        isScheduled,
                        isFuture,
                        dayStatus,
                        isDayLocked,
                        isEditable,
                      } = getDayColumnState(day);
                      const cellTooltip = !isScheduled
                        ? 'Not scheduled for this date'
                        : isFuture
                          ? `Day ${day} is a future date (locked)`
                          : isDayLocked
                            ? `Day ${day} is ${dayStatus} (locked)`
                            : isEditable
                              ? `Day ${day}: click to cycle ✓ / ✕ / — / blank`
                              : `Day ${day}: ${val || 'Not marked'}`;
                      return (
                        <td
                          key={`cell-${cp.srNo}-${day}`}
                          className={`border-r border-black p-0 text-center align-middle select-none h-7 ${!isScheduled
                            ? 'bg-[#f1f5f9]'
                            : isFuture
                              ? 'bg-[#f1f5f9]/70'
                              : day === activeDayNum && !val && isEditable
                                ? 'bg-[#ecfdf5]/50'
                                : isEditable && !val
                                  ? 'bg-[#ecfdf5]/25'
                                  : ''
                            }`}
                        >
                          <button
                            type="button"
                            disabled={!isEditable}
                            onClick={() => handleToggleCell(cp.srNo, day)}
                            title={cellTooltip}
                            className={`w-full h-7 flex items-center justify-center text-xs transition-colors ${getMarkCellClass(val)} ${isEditable
                              ? 'cursor-pointer hover:bg-[#d1fae5]/70'
                              : !isScheduled
                                ? 'cursor-not-allowed opacity-75'
                                : 'cursor-not-allowed'
                              }`}
                          >
                            {renderMarkSymbol(val)}
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-1 py-0.5 align-middle">
                      <input
                        type="text"
                        disabled={!canTechnicianEdit}
                        value={rowRemarks[cp.srNo] || ''}
                        onChange={(e) =>
                          setRowRemarks((prev) => ({
                            ...prev,
                            [cp.srNo]: e.target.value,
                          }))
                        }
                        placeholder={canTechnicianEdit ? 'Remark...' : ''}
                        className="w-full h-6 px-1 bg-transparent text-[10.5px] font-medium text-black focus:outline-none focus:bg-[#ecfdf5]/60 disabled:cursor-default"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Symbol Legend Row (matching Maintenance DailyChecksheet.jsx) */}
            <div className="px-4 py-1.5 border-b border-black bg-white flex flex-wrap items-center justify-between gap-3 text-[11px] font-medium text-[#0f172a]">
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-4 h-4 border border-[#1e293b] text-[11px] font-bold text-[#15803d]">
                    ✓
                  </span>
                  <span>Checked- OK</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-[#b91c1c] text-[10px] font-bold text-[#b91c1c]">
                    ✕
                  </span>
                  <span>Checked- not OK</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-4 h-4 border border-[#1e293b] text-[11px] font-bold text-[#475569]">
                    —
                  </span>
                  <span>Not Applicable</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-block w-4 h-2.5 border border-[#1e293b]" />
                  <span>Not checked</span>
                </div>
              </div>
              <span className="print:hidden text-[#047857] font-semibold">
                Mould: {displayPartNo} — {displayMouldName}
              </span>
            </div>

            {/* 3. OBSERVATIONS Section (Two-Column Split: 1..14 Left, 15..28 Right) */}
            <div className="border-b border-black py-1 text-center text-sm font-extrabold uppercase tracking-wider bg-white">
              OBSERVATIONS
            </div>
            <table className="w-full border-collapse table-fixed text-[11px]">
              <colgroup>
                <col className="w-[42px]" />
                <col className="w-[22%]" />
                <col className="w-[24%]" />
                <col className="w-[42px]" />
                <col className="w-[22%]" />
                <col className="w-[24%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-black bg-[#f8fafc] print:bg-white font-extrabold text-center">
                  <th className="border-r border-black py-1.5">S.NO</th>
                  <th className="border-r border-black py-1.5">Mould Name</th>
                  <th className="border-r border-black py-1.5">Observation</th>
                  <th className="border-r border-black py-1.5">S.NO</th>
                  <th className="border-r border-black py-1.5">Mould Name</th>
                  <th className="py-1.5">Observation</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 14 }, (_, rowIdx) => {
                  const leftIdx = rowIdx;
                  const rightIdx = rowIdx + 14;
                  const leftRow = obsRows[leftIdx];
                  const rightRow = obsRows[rightIdx];
                  return (
                    <tr key={`obs-pair-${rowIdx}`} className="border-b border-black">
                      <td className="border-r border-black py-1 text-center font-bold">
                        {leftRow.sno}
                      </td>
                      <td className="border-r border-black px-1 py-0.5">
                        <input
                          type="text"
                          disabled={!canTechnicianEdit}
                          value={leftRow.mouldName}
                          onChange={(e) =>
                            handleObsRowChange(
                              leftIdx,
                              'mouldName',
                              e.target.value
                            )
                          }
                          className="w-full h-6 px-1 bg-transparent text-[11px] font-medium text-black focus:outline-none focus:bg-[#ecfdf5]/60 disabled:cursor-default"
                        />
                      </td>
                      <td className="border-r border-black px-1 py-0.5">
                        <input
                          type="text"
                          disabled={!canTechnicianEdit}
                          value={leftRow.observation}
                          onChange={(e) =>
                            handleObsRowChange(
                              leftIdx,
                              'observation',
                              e.target.value
                            )
                          }
                          className="w-full h-6 px-1 bg-transparent text-[11px] font-medium text-black focus:outline-none focus:bg-[#ecfdf5]/60 disabled:cursor-default"
                        />
                      </td>
                      <td className="border-r border-black py-1 text-center font-bold">
                        {rightRow.sno}
                      </td>
                      <td className="border-r border-black px-1 py-0.5">
                        <input
                          type="text"
                          disabled={!canTechnicianEdit}
                          value={rightRow.mouldName}
                          onChange={(e) =>
                            handleObsRowChange(
                              rightIdx,
                              'mouldName',
                              e.target.value
                            )
                          }
                          className="w-full h-6 px-1 bg-transparent text-[11px] font-medium text-black focus:outline-none focus:bg-[#ecfdf5]/60 disabled:cursor-default"
                        />
                      </td>
                      <td className="px-1 py-0.5">
                        <input
                          type="text"
                          disabled={!canTechnicianEdit}
                          value={rightRow.observation}
                          onChange={(e) =>
                            handleObsRowChange(
                              rightIdx,
                              'observation',
                              e.target.value
                            )
                          }
                          className="w-full h-6 px-1 bg-transparent text-[11px] font-medium text-black focus:outline-none focus:bg-[#ecfdf5]/60 disabled:cursor-default"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* 4. Mould Spare Parts Used Row (Live Inventory Picker) */}
            <div className="flex flex-col sm:flex-row border-b border-black text-xs">
              <div className="px-3 py-2 sm:w-[22%] sm:border-r border-black bg-[#f8fafc] print:bg-white font-extrabold uppercase tracking-wide flex items-center">
                MOULD SPARE PARTS USED :
              </div>
              <div className="flex-1 px-3 py-2 space-y-2">
                {canTechnicianEdit ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Optional Mould Spare Parts consumed during Daily PM:
                      </span>
                      <button
                        type="button"
                        disabled={mouldSpareParts.length === 0}
                        onClick={() =>
                          setSparePartsRows((prev) => [
                            ...prev,
                            { part_id: '', quantity_used: '1' },
                          ])
                        }
                        className="print:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ecfdf5] hover:bg-[#d1fae5] disabled:opacity-50 text-[#047857] text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Part</span>
                      </button>
                    </div>
                    {sparePartsRows.length === 0 ? (
                      <p className="text-[11px] text-[#64748b] italic">
                        No spare parts added.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {sparePartsRows.map((row, idx) => (
                          <div
                            key={`daily-sp-${idx}`}
                            className="flex items-center gap-2"
                          >
                            <select
                              value={row.part_id}
                              onChange={(e) =>
                                setSparePartsRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, part_id: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="flex-1 h-8 px-2 rounded-lg border border-[#cbd5e1] bg-white text-xs font-semibold"
                            >
                              <option value="">
                                Select Mould Spare Part...
                              </option>
                              {mouldSpareParts.map((sp) => (
                                <option key={sp.part_id} value={sp.part_id}>
                                  {sp.partCode} — {sp.partName} (Avail:{' '}
                                  {sp.availableStock})
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="1"
                              value={row.quantity_used}
                              onChange={(e) =>
                                setSparePartsRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, quantity_used: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-20 h-8 px-2 rounded-lg border border-[#cbd5e1] bg-white text-xs font-bold text-center"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setSparePartsRows((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="print:hidden h-8 px-2 rounded-lg border border-[#fecaca] text-[#b91c1c] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-[#475569] font-medium">
                    {sparePartsRows.length > 0
                      ? sparePartsRows
                          .map((sp) => {
                            const matchedPart = mouldSpareParts.find(
                              (p) => Number(p.part_id) === Number(sp.part_id)
                            );
                            const label =
                              matchedPart?.partName || `Part #${sp.part_id}`;
                            return `${label} × ${sp.quantity_used}`;
                          })
                          .join(', ')
                      : activeInspection?.spareParts?.length > 0
                        ? activeInspection.spareParts
                            .filter(
                              (sp) =>
                                sp.day_number == null ||
                                Number(sp.day_number) === activeDayNum
                            )
                            .map(
                              (sp) =>
                                `${sp.part_name || `Part #${sp.part_id}`} × ${sp.quantity_used}`
                            )
                            .join(', ') || 'None'
                        : 'None'}
                  </span>
                )}
              </div>
            </div>

            {/* 5. Revision Block (Exact STD/TR/F09) */}
            <table className="w-full border-collapse text-[11px] border-b border-black">
              <tbody>
                <tr className="border-b border-black">
                  <td className="w-[220px] border-r border-black px-2.5 py-1 font-bold">
                    Revision Detail
                  </td>
                  <td className="px-2.5 py-1 font-bold uppercase">
                    {MOULD_DAILY_CHECKSHEET_META.revisionDetail}
                  </td>
                </tr>
                <tr className="border-b border-black">
                  <td className="border-r border-black px-2.5 py-1 font-bold">
                    Revision Date
                  </td>
                  <td className="px-2.5 py-1 font-semibold">
                    {MOULD_DAILY_CHECKSHEET_META.revisionDate}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-black px-2.5 py-1 font-bold">
                    Revision No.
                  </td>
                  <td className="px-2.5 py-1 font-semibold">
                    {MOULD_DAILY_CHECKSHEET_META.revisionNo}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* 6. Sign-off Footer (PREPARED BY - / CHECKED BY - / APPROVED BY -) */}
            <div className="grid grid-cols-3 text-xs font-bold">
              <div className="px-3 py-3 border-r border-black">
                <span>PREPARED BY - </span>
                <span className="font-extrabold text-[#047857]">
                  {displayPerformedBy}
                </span>
              </div>
              <div className="px-3 py-3 border-r border-black">
                <span>CHECKED BY - </span>
                <span className="font-extrabold text-[#047857]">
                  {displayVerifiedBy}
                </span>
              </div>
              <div className="px-3 py-3">
                <span>APPROVED BY - </span>
                <span className="font-extrabold text-[#047857]">
                  {displayApprovedBy}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Confirm Submit Modal */}
      <Modal
        isOpen={isSubmitConfirmOpen}
        onClose={() => !actionBusy && setIsSubmitConfirmOpen(false)}
        title="Confirm PM Checksheet Submission"
        subtitle={`${displayPmCode} • ${displayPartNo} (${effectiveDate})`}
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          <p className="text-[#334155] font-medium leading-relaxed">
            Submit this Daily Mould PM checksheet ({MOULD_DAILY_CHECKSHEET_META.docNo}) for
            Engineer review? Once submitted, it will be locked for editing until
            reviewed.
          </p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsSubmitConfirmOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmSubmit}
              className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold cursor-pointer"
            >
              Confirm Submit
            </button>
          </div>
        </div>
      </Modal>

      {/* Reject Checksheet Modal */}
      <Modal
        isOpen={isRejectModalOpen}
        onClose={() => !actionBusy && setIsRejectModalOpen(false)}
        title="Reject Mould PM Checksheet"
        subtitle="Provide remarks so the Technician can rework and resubmit"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          {rejectError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
              {rejectError}
            </div>
          )}
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Rejection Remarks <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              value={rejectRemarks}
              onChange={(e) => {
                setRejectError('');
                setRejectRemarks(e.target.value);
              }}
              placeholder="Explain what needs to be corrected..."
              className="w-full p-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-medium"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsRejectModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmReject}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold cursor-pointer"
            >
              Confirm Reject
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldDailyChecksheet;
