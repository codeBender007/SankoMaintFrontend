import { useEffect, useRef, useState } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { Calendar, CheckCircle2, Lock as LockIcon, XCircle } from 'lucide-react';
import loginLogo from '../../../assets/images/login-logo.png';
import { useMachines } from '../../../context/MachineContext';
import { useInventory } from '../../../context/InventoryContext';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import PmSparePartsRow from './PmSparePartsRow';
import {
  aggregateSparePartsByDay,
  validateAndComputeSparePartsDelta,
} from './pmSparePartsUtils';
import {
  extractInspectionApiError,
  getInitials,
} from './inspectionApiService';
import MaintenanceChecksheetHeader from './MaintenanceChecksheetHeader';
import {
  CHECKSHEET_META,
  MTC_CHECKSHEET_META,
  TWIN_LOADER_CHECKSHEET_META,
  HOPPER_DRYER_CHECKSHEET_META,
  OBSERVATION_ROW_NUMBERS,
  CHECKSHEET_DAYS,
  resolveAuxiliaryChecksheetTemplate,
  getChecksheetDataForFrequency,
  getChecksheetTitleForFrequency,
} from './checksheetData';
import {
  CHECKSHEET_STATUS_VARIANTS,
  getMachineChecksheetPermissions,
  createEmptyChecksheetDraft,
  summarizeChecksheetMarks,
} from './checksheetService';
import { isSameTechnician } from './inspectionScheduleService';
import { buildChecksheetIdentityKey } from '../pm/pmScheduleRecurrence';

const MARK_SEQUENCE = ['', 'OK', 'NG', 'NA'];
const DATA_VALUE_SNO_SET = new Set([5, 6, 10, 11, 12]);
const HOPPER_DRYER_DATA_VALUE_SNO_SET = new Set([2, 7, 8, 9]);
const MTC_DATA_VALUE_SNO_SET = new Set([2, 7, 8, 9]);
const TWIN_LOADER_DATA_VALUE_SNO_SET = new Set([5, 7]);

const isDataValueRowForTemplate = (sNo, template) => {
  const num = Number(sNo);
  if (template === 'imm') return DATA_VALUE_SNO_SET.has(num);
  if (template === 'hopper_dryer') return HOPPER_DRYER_DATA_VALUE_SNO_SET.has(num);
  if (template === 'mtc') return MTC_DATA_VALUE_SNO_SET.has(num);
  if (template === 'twin_loader') return TWIN_LOADER_DATA_VALUE_SNO_SET.has(num);
  return false;
};

const IconOnlyDateCell = ({ value, disabled, readOnly, onChange, ariaLabel }) => {
  const inputRef = useRef(null);
  const isInteractive = !disabled && !readOnly;
  const trimmedVal = String(value || '').trim();
  const dmyMatch = trimmedVal.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  const isoValue = /^\d{4}-\d{2}-\d{2}$/.test(trimmedVal)
    ? trimmedVal
    : dmyMatch
      ? `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`
      : '';

  const handleOpenPicker = () => {
    if (!isInteractive || !inputRef.current) return;
    try {
      if (typeof inputRef.current.showPicker === 'function') {
        inputRef.current.showPicker();
      } else {
        inputRef.current.focus();
      }
    } catch {
      inputRef.current.focus();
    }
  };

  return (
    <div
      onClick={handleOpenPicker}
      title={value || (isInteractive ? 'Select date' : '')}
      className={`relative min-w-[38px] h-7 px-1.5 flex items-center justify-center gap-1 whitespace-nowrap select-none ${disabled
        ? 'bg-[#f8fafc] text-[#94a3b8] cursor-not-allowed'
        : isInteractive
          ? 'bg-transparent hover:bg-[#eef4ff] text-[#0f172a] cursor-pointer'
          : 'bg-transparent text-[#0f172a]'
        }`}
    >
      <Calendar
        className={`w-3.5 h-3.5 shrink-0 ${disabled ? 'text-[#94a3b8]' : 'text-[#475569]'
          }`}
      />
      {value && (
        <span className="text-[10.5px] font-semibold tabular-nums">
          {value}
        </span>
      )}
      <input
        ref={inputRef}
        type="date"
        disabled={disabled}
        readOnly={readOnly}
        value={isoValue}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={`absolute inset-0 w-full h-full opacity-0 ${isInteractive ? 'cursor-pointer' : 'pointer-events-none'
          }`}
      />
    </div>
  );
};
const PLACEHOLDER_PERSON_NAMES = new Set([
  'all technicians',
  'unassigned',
  'technician',
  'engineer',
  'n/a',
  '-',
  '—',
]);

const resolveActiveTargetDateInfo = (candidates = []) => {
  // Pass 1: Look for an exact YYYY-MM-DD date (no timezone conversion -> zero off-by-one)
  for (const raw of candidates) {
    if (!raw) continue;
    const text = String(raw).trim();
    const ymdMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const monthIndex = Number(ymdMatch[2]) - 1;
      const day = Number(ymdMatch[3]);
      if (
        Number.isFinite(year) &&
        monthIndex >= 0 &&
        monthIndex <= 11 &&
        day >= 1 &&
        day <= 31
      ) {
        return {
          year,
          monthIndex,
          day,
          isoDate: `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`,
        };
      }
    }
  }
  // Pass 2: Fallback to YYYY-MM (day 1) or local today
  for (const raw of candidates) {
    if (!raw) continue;
    const text = String(raw).trim();
    const ymMatch = text.match(/^(\d{4})-(\d{2})$/);
    if (ymMatch) {
      const year = Number(ymMatch[1]);
      const monthIndex = Number(ymMatch[2]) - 1;
      if (Number.isFinite(year) && monthIndex >= 0 && monthIndex <= 11) {
        const now = new Date();
        const fallbackDay =
          now.getFullYear() === year && now.getMonth() === monthIndex
            ? now.getDate()
            : 1;
        return {
          year,
          monthIndex,
          day: fallbackDay,
          isoDate: `${ymMatch[1]}-${ymMatch[2]}-${String(fallbackDay).padStart(2, '0')}`,
        };
      }
    }
  }
  const now = new Date();
  const y = now.getFullYear();
  const mIdx = now.getMonth();
  const d = now.getDate();
  return {
    year: y,
    monthIndex: mIdx,
    day: d,
    isoDate: `${y}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
};

const formatChecksheetMonthLabel = (candidates = []) => {
  for (const raw of candidates) {
    if (!raw) continue;
    const text = String(raw).trim();
    if (!text) continue;
    const ymMatch = text.match(/^(\d{4})-(\d{2})/);
    if (ymMatch) {
      const year = Number(ymMatch[1]);
      const monthIdx = Number(ymMatch[2]) - 1;
      if (monthIdx >= 0 && monthIdx <= 11 && Number.isFinite(year)) {
        return new Date(Date.UTC(year, monthIdx, 1)).toLocaleDateString(
          'en-US',
          { month: 'long', year: 'numeric', timeZone: 'UTC' }
        );
      }
    }
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
    }
  }
  return new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
};

const resolveRealPersonName = (candidates = []) => {
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (PLACEHOLDER_PERSON_NAMES.has(trimmed.toLowerCase())) continue;
    return trimmed;
  }
  return '';
};

const renderMarkSymbol = (mark) => {
  if (mark === 'OK') {
    return <span className="font-bold text-[#15803d]">✓</span>;
  }
  if (mark === 'NG') {
    return (
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-[#b91c1c] text-[9px] font-bold text-[#b91c1c] leading-none">
        ✕
      </span>
    );
  }
  if (mark === 'NA') {
    return <span className="font-bold text-[#475569]">—</span>;
  }
  return null;
};

const DailyChecksheet = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    machines,
    machineChecksheets,
    inspectionTasks,
    fetchInspectionById,
    saveChecksheetDraft,
    submitMachineChecksheet,
    engineerApproveChecksheet,
    adminApproveChecksheet,
    rejectInspectionChecksheet,
  } = useMachines();
  const { spareParts, refreshSpareParts, refreshTransactions } = useInventory();
  const { activeRole, user, hasPermission } = useAuth();

  const perms = getMachineChecksheetPermissions(
    hasPermission,
    activeRole || user?.role || user?.roleName || ''
  );

  const recordIdParam = searchParams.get('recordId') || '';
  const startNewParam = searchParams.get('new') === '1';
  const newCycleParam = searchParams.get('newCycle') === '1';
  const taskIdParam = searchParams.get('taskId') || '';
  const scheduleIdParam = searchParams.get('scheduleId') || '';
  const frequencyParam = searchParams.get('frequency') || '';
  const dueDateParam = searchParams.get('dueDate') || '';
  const subMachineIdParam = searchParams.get('subMachineId') || '';
  const subMachineNameParam = searchParams.get('subMachineName') || '';
  const subCategoryParam = searchParams.get('subCategory') || '';
  const auxTypeParam = searchParams.get('auxType') || '';
  const queryMachineId = searchParams.get('id') || location.state?.machine?.id || '';

  const explicitRecord = recordIdParam
    ? machineChecksheets.find((r) => r.recordId === recordIdParam) || null
    : null;

  // For newCycle=1, only match an existing live API record if it belongs to this EXACT period (YYYY-MM)
  const targetCycleIdentityKey =
    !explicitRecord && newCycleParam && queryMachineId && dueDateParam
      ? buildChecksheetIdentityKey({
        machineId: queryMachineId,
        subMachineId: subMachineIdParam || null,
        auxiliaryType: auxTypeParam || subMachineNameParam || '',
        frequency: frequencyParam || 'Daily',
        date: dueDateParam,
      })
      : '';

  const periodMatchedRecord = targetCycleIdentityKey
    ? machineChecksheets.find((r) => {
      const candKey = buildChecksheetIdentityKey({
        machineId: r.machineId,
        subMachineId: r.subMachineId ?? r.sub_machine_id ?? null,
        auxiliaryType: r.auxiliaryType || r.subMachineName || r.sub_machine_name || '',
        frequency: r.frequency || 'Daily',
        date: r.startDate || r.scheduledDueDate || r.monthYear || '',
      });
      return Boolean(candKey) && candKey === targetCycleIdentityKey;
    }) || null
    : null;

  const taskLinkedRecord =
    !explicitRecord && !periodMatchedRecord && !newCycleParam && taskIdParam
      ? machineChecksheets.find((r) => r.taskId === taskIdParam) || null
      : null;

  const scheduledTask =
    !newCycleParam && taskIdParam
      ? inspectionTasks.find((t) => t.taskId === taskIdParam) || null
      : explicitRecord?.taskId
        ? inspectionTasks.find((t) => t.taskId === explicitRecord.taskId) || null
        : null;

  const resolvedMachineId =
    explicitRecord?.machineId ||
    periodMatchedRecord?.machineId ||
    taskLinkedRecord?.machineId ||
    scheduledTask?.machineId ||
    queryMachineId;
  const selectedMachine =
    machines.find((m) => m.id === resolvedMachineId) ||
    location.state?.machine ||
    (explicitRecord || periodMatchedRecord
      ? {
        id: (explicitRecord || periodMatchedRecord).machineId,
        name: (explicitRecord || periodMatchedRecord).machineName,
        equipmentType: (explicitRecord || periodMatchedRecord).equipmentType,
        line: (explicitRecord || periodMatchedRecord).line,
      }
      : machines[0] || null);

  const machineId = selectedMachine?.id || '';

  const activeMachineRecord =
    !explicitRecord &&
      !periodMatchedRecord &&
      !taskLinkedRecord &&
      !taskIdParam &&
      !startNewParam &&
      !newCycleParam &&
      machineId
      ? machineChecksheets.find((r) => {
        if (r.machineId !== machineId || r.status === 'Closed') return false;
        if (r.status === 'Draft' && !perms.canFillAndSubmit) return false;
        return true;
      }) || null
      : null;

  const latestClosedMachineRecord =
    !explicitRecord &&
      !periodMatchedRecord &&
      !taskLinkedRecord &&
      !taskIdParam &&
      !activeMachineRecord &&
      !startNewParam &&
      !newCycleParam &&
      !perms.canFillAndSubmit &&
      machineId
      ? machineChecksheets.find(
        (r) => r.machineId === machineId && r.status === 'Closed'
      ) || null
      : null;

  const persistedRecord =
    explicitRecord ||
    periodMatchedRecord ||
    taskLinkedRecord ||
    activeMachineRecord ||
    latestClosedMachineRecord;

  const activeScheduleMeta =
    taskIdParam || scheduledTask || persistedRecord?.taskId || newCycleParam
      ? {
        taskId: persistedRecord?.taskId || scheduledTask?.taskId || (newCycleParam ? '' : taskIdParam),
        scheduleId:
          persistedRecord?.scheduleId ||
          scheduledTask?.scheduleId ||
          (newCycleParam ? '' : scheduleIdParam),
        frequency:
          persistedRecord?.frequency ||
          scheduledTask?.frequency ||
          frequencyParam,
        scheduledDueDate:
          persistedRecord?.scheduledDueDate ||
          scheduledTask?.scheduledDueDate ||
          dueDateParam,
        technicianName:
          persistedRecord?.assignedTechnician ||
          scheduledTask?.technicianName ||
          '',
        technicianCode:
          persistedRecord?.assignedTechnicianCode ||
          scheduledTask?.technicianCode ||
          '',
        technicianId:
          persistedRecord?.assignedTechnicianId ||
          scheduledTask?.technicianId ||
          null,
      }
      : null;

  const activeFrequency =
    activeScheduleMeta?.frequency || persistedRecord?.frequency || frequencyParam || '';

  const resolvedSubMachineName =
    persistedRecord?.sub_machine_name ||
    persistedRecord?.subMachineName ||
    scheduledTask?.sub_machine_name ||
    scheduledTask?.subMachineName ||
    subMachineNameParam ||
    '';
  const resolvedSubCategory =
    persistedRecord?.sub_category ||
    persistedRecord?.subCategory ||
    scheduledTask?.sub_category ||
    scheduledTask?.subCategory ||
    subCategoryParam ||
    '';
  const checksheetTemplate = resolveAuxiliaryChecksheetTemplate(
    resolvedSubMachineName,
    resolvedSubCategory,
    auxTypeParam,
    persistedRecord?.machineName,
    persistedRecord?.machine_name,
    selectedMachine?.name,
    selectedMachine?.equipmentType,
    location.state?.machine?.name,
    searchParams.get('equipment')
  );
  const isAuxiliarySheet = checksheetTemplate !== 'imm';
  const activeChecksheetMeta =
    checksheetTemplate === 'mtc'
      ? MTC_CHECKSHEET_META
      : checksheetTemplate === 'twin_loader'
        ? TWIN_LOADER_CHECKSHEET_META
        : checksheetTemplate === 'hopper_dryer'
          ? HOPPER_DRYER_CHECKSHEET_META
          : CHECKSHEET_META;

  const { items: visibleChecksheetItems, trackingGroups: visibleTrackingGroups } =
    getChecksheetDataForFrequency(activeFrequency, { template: checksheetTemplate });

  const { notify } = useNotifications();
  const draftSlotKey =
    persistedRecord?.recordId ||
    (newCycleParam
      ? `cycle-${machineId || 'default'}-${subMachineIdParam || auxTypeParam || 'main'}-${activeFrequency || 'Daily'}-${String(dueDateParam || '').slice(0, 7)}`
      : activeScheduleMeta?.taskId
        ? `task-${activeScheduleMeta.taskId}`
        : `new-${machineId || 'default'}`);
  const [workingEdits, setWorkingEdits] = useState({});
  const [remarksByRecord, setRemarksByRecord] = useState({});
  const [validationError, setValidationError] = useState('');
  const [actionBanner, setActionBanner] = useState(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSubmittingSheet, setIsSubmittingSheet] = useState(false);
  const isSubmittingSheetRef = useRef(false);
  const [submittedDaySlots, setSubmittedDaySlots] = useState({});

  const targetInspectionId = recordIdParam || scheduleIdParam || taskIdParam || '';
  const isAuxiliaryParam = searchParams.get('aux') === '1';
  useEffect(() => {
    if (!targetInspectionId) return undefined;
    let active = true;
    fetchInspectionById(targetInspectionId, {
      isAuxiliaryPm: isAuxiliaryParam,
    }).catch((err) => {
      if (active) {
        setValidationError(
          extractInspectionApiError(
            err,
            'Unable to load inspection checksheet from server.'
          )
        );
      }
    });
    return () => {
      active = false;
    };
  }, [targetInspectionId, isAuxiliaryParam, fetchInspectionById]);

  const baseSheet =
    persistedRecord ||
    {
      ...createEmptyChecksheetDraft(selectedMachine, dueDateParam || undefined, activeScheduleMeta),
      isAuxiliaryPm: Boolean(isAuxiliaryParam || isAuxiliarySheet),
      auxiliaryType: auxTypeParam || '',
      subMachineId: subMachineIdParam || null,
      subMachineName: resolvedSubMachineName,
      subCategory: resolvedSubCategory,
      startDate: dueDateParam || '',
      monthYear: dueDateParam ? String(dueDateParam).slice(0, 7) : '',
    };
  const currentSheet = workingEdits[draftSlotKey]
    ? {
      ...baseSheet,
      ...workingEdits[draftSlotKey],
      machineId: selectedMachine?.id || baseSheet.machineId,
      machineName: selectedMachine?.name || baseSheet.machineName,
    }
    : {
      ...baseSheet,
      frequency: baseSheet.frequency || activeFrequency,
      machineId: selectedMachine?.id || baseSheet.machineId,
      machineName: selectedMachine?.name || baseSheet.machineName,
    };

  const currentStatus = persistedRecord ? persistedRecord.status : 'Scheduled';
  const hasUnsavedChanges = Boolean(workingEdits[draftSlotKey]);
  const assignedLabel = String(activeScheduleMeta?.technicianName || '')
    .trim()
    .toLowerCase();
  const isPoolAssigned =
    !assignedLabel ||
    assignedLabel === 'all engineers' ||
    assignedLabel === 'all technicians' ||
    assignedLabel === 'assigned technician' ||
    assignedLabel === 'unassigned';
  const isAssignedToCurrentTechnician =
    isPoolAssigned || !activeScheduleMeta?.technicianCode
      ? true
      : isSameTechnician(
        {
          technicianName: activeScheduleMeta.technicianName,
          technicianCode: activeScheduleMeta.technicianCode,
        },
        user
      );
  const isRejectedStatus =
    currentStatus === 'Rejected by Engineer' ||
    currentStatus === 'Rejected by Admin' ||
    currentStatus === 'Rejected';

  // Auto-resolve single active target date in local/IST time (zero UTC shift)
  const nowLocal = new Date();
  const localTodayIso = `${nowLocal.getFullYear()}-${String(
    nowLocal.getMonth() + 1
  ).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;

  const scheduleStartCandidates = [
    persistedRecord?.start_date,
    persistedRecord?.startDate,
    persistedRecord?.scheduled_date,
    persistedRecord?.scheduledDate,
    persistedRecord?.date_of_insp,
    persistedRecord?.scheduledDueDate,
    activeScheduleMeta?.scheduledDueDate,
    persistedRecord?.monthYear,
    persistedRecord?.month_year,
    persistedRecord?.created_at,
  ];
  const scheduleStartDateInfo = resolveActiveTargetDateInfo(
    scheduleStartCandidates
  );
  const normalizedFreqLower = String(activeFrequency || '')
    .trim()
    .toLowerCase();
  const isMultiDayRecurringSheet =
    normalizedFreqLower === 'daily' || normalizedFreqLower === 'weekly';

  const rawBackendStatus = String(
    persistedRecord?.rawStatus || persistedRecord?.status || 'OPEN'
  )
    .trim()
    .toUpperCase();
  const isSheetRejected =
    isRejectedStatus ||
    rawBackendStatus === 'REJECTED' ||
    rawBackendStatus === 'REJECTED_BY_ENGINEER' ||
    rawBackendStatus === 'REJECTED_BY_ADMIN';
  const dayStatuses = persistedRecord?.dayStatuses || {};

  // Find any explicitly REJECTED day recorded in dayStatuses (e.g. "24": "REJECTED")
  const rejectedDayKeys = Object.entries(dayStatuses)
    .filter(([, st]) => String(st || '').trim().toUpperCase() === 'REJECTED')
    .map(([d]) => Number(d))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 31)
    .sort((a, b) => b - a);

  const isHistoryView = searchParams.get('from') === 'history';

  const activeTargetDate = (() => {
    const monthPrefix = scheduleStartDateInfo.isoDate.slice(0, 7);
    // If a specific day was rejected (e.g. day 24), always target that rejected day for Technician rework
    if (!isHistoryView && perms.canFillAndSubmit && isMultiDayRecurringSheet && rejectedDayKeys.length > 0) {
      const rejDay = rejectedDayKeys[0];
      const rejIso = `${monthPrefix}-${String(rejDay).padStart(2, '0')}`;
      if (!dueDateParam || dayStatuses[String(resolveActiveTargetDateInfo([dueDateParam]).day)] === 'CLOSED') {
        return resolveActiveTargetDateInfo([rejIso]);
      }
    }
    if (dueDateParam) {
      const fromParam = resolveActiveTargetDateInfo([
        dueDateParam,
        ...scheduleStartCandidates,
      ]);
      const paramDayStatus = String(
        dayStatuses[String(fromParam.day)] || ''
      ).trim().toUpperCase();
      // Only jump from a CLOSED start_date to today when a Technician opens a Daily checksheet
      // from Schedule (never in History/View mode or for non-Technicians or Weekly dates).
      if (
        !isHistoryView &&
        perms.canFillAndSubmit &&
        normalizedFreqLower === 'daily' &&
        paramDayStatus === 'CLOSED' &&
        localTodayIso >= scheduleStartDateInfo.isoDate &&
        localTodayIso.slice(0, 7) === monthPrefix
      ) {
        const todayDayNum = Number(localTodayIso.slice(8, 10));
        if (String(dayStatuses[String(todayDayNum)] || '').toUpperCase() !== 'CLOSED') {
          return resolveActiveTargetDateInfo([localTodayIso]);
        }
      }
      return fromParam;
    }
    if (
      !isHistoryView &&
      perms.canFillAndSubmit &&
      normalizedFreqLower === 'daily' &&
      localTodayIso >= scheduleStartDateInfo.isoDate &&
      localTodayIso.slice(0, 7) === monthPrefix
    ) {
      return resolveActiveTargetDateInfo([localTodayIso]);
    }
    return scheduleStartDateInfo;
  })();

  const activeTargetDay = activeTargetDate.day;
  const resolvedMonthLabel = formatChecksheetMonthLabel([
    activeTargetDate.isoDate,
    ...scheduleStartCandidates,
  ]);

  const isNonAuxDailyWeekly = isMultiDayRecurringSheet && !isAuxiliarySheet;
  const activeDayPadded = String(activeTargetDay).padStart(2, '0');
  const activeDayStatus = String(
    (isNonAuxDailyWeekly
      ? dayStatuses[String(activeTargetDay)] ??
        dayStatuses[activeTargetDay] ??
        dayStatuses[activeDayPadded] ??
        dayStatuses[activeTargetDate.isoDate]
      : dayStatuses[String(activeTargetDay)] ?? dayStatuses[activeTargetDay]) || ''
  )
    .trim()
    .toUpperCase();
  const isActiveDayRejected = isNonAuxDailyWeekly
    ? activeDayStatus === 'REJECTED' ||
      activeDayStatus === 'REJECTED_BY_ENGINEER' ||
      activeDayStatus === 'REJECTED_BY_ADMIN' ||
      (!activeDayStatus && isSheetRejected)
    : activeDayStatus === 'REJECTED' ||
      (isSheetRejected && activeDayStatus !== 'CLOSED');

  // A previously submitted/approved day (e.g., 23) must NOT lock a new or rejected active date column (e.g., 24)
  const isActiveDayAlreadyFilled = Boolean(
    persistedRecord?.performedBy?.[activeTargetDay] ||
    persistedRecord?.performedBy?.[String(activeTargetDay)]
  );
  const isActiveDayClosed = isActiveDayRejected
    ? false
    : isMultiDayRecurringSheet
      ? activeDayStatus === 'CLOSED' ||
      activeDayStatus === 'APPROVED' ||
      (rawBackendStatus === 'CLOSED' &&
        isActiveDayAlreadyFilled &&
        !activeDayStatus)
      : rawBackendStatus === 'CLOSED' || currentStatus === 'Closed';

  // Past & Today (activeTargetDate <= today) are fillable; strictly Future (> today) are locked.
  const isFutureTargetDate = Boolean(
    activeTargetDate?.isoDate && activeTargetDate.isoDate > localTodayIso
  );

  const activeDaySlotKey = `${draftSlotKey}|${activeTargetDay}`;
  const activeIsoSlotKey = `${draftSlotKey}|${activeTargetDate.isoDate}`;
  const isActiveDayPendingReview = isActiveDayRejected
    ? false
    : Boolean(submittedDaySlots[activeDaySlotKey]) ||
    Boolean(submittedDaySlots[activeIsoSlotKey]) ||
    activeDayStatus === 'PENDING_ENGINEER_REVIEW' ||
    activeDayStatus === 'PENDING_ADMIN_APPROVAL' ||
    activeDayStatus === 'SUBMITTED' ||
    activeDayStatus === 'PENDING_REVIEW' ||
    (!isMultiDayRecurringSheet &&
      (currentStatus === 'Submitted' || currentStatus === 'Engineer Approved'));

  const isNewActiveDayReadyForFill =
    isMultiDayRecurringSheet &&
    !isActiveDayClosed &&
    !isActiveDayPendingReview &&
    !isFutureTargetDate &&
    activeTargetDate.isoDate >= scheduleStartDateInfo.isoDate;

  const isTechnicianEditable =
    (!isHistoryView ||
      isActiveDayRejected ||
      (!isNonAuxDailyWeekly && isSheetRejected)) &&
    perms.canFillAndSubmit &&
    isAssignedToCurrentTechnician &&
    !isActiveDayClosed &&
    !isActiveDayPendingReview &&
    !isFutureTargetDate &&
    (currentStatus === 'Scheduled' ||
      currentStatus === 'Draft' ||
      currentStatus === 'In Progress' ||
      currentStatus === 'Rework Required' ||
      (!isNonAuxDailyWeekly && isSheetRejected) ||
      isActiveDayRejected ||
      isNewActiveDayReadyForFill);

  // For Daily/Weekly sheets, allow Technician Stage 1 submission whenever the active day
  // itself is not CLOSED and not already submitted/pending review (and not in the future).
  // For Monthly sheets, sheet-level CLOSED / Submitted locks the cycle while REJECTED unlocks it.
  const isStage1SubmittableStatus =
    !isFutureTargetDate &&
    !isActiveDayPendingReview &&
    (!persistedRecord ||
      isActiveDayRejected ||
      (!isNonAuxDailyWeekly && isSheetRejected) ||
      (isMultiDayRecurringSheet
        ? !isActiveDayClosed
        : rawBackendStatus !== 'CLOSED' && currentStatus !== 'Closed'));
  const canTechnicianSubmitToApi =
    isTechnicianEditable && isStage1SubmittableStatus;
  const isClosedForTechnician =
    perms.canFillAndSubmit &&
    Boolean(persistedRecord) &&
    !isNewActiveDayReadyForFill &&
    !isActiveDayRejected &&
    (isNonAuxDailyWeekly || !isSheetRejected) &&
    !isStage1SubmittableStatus;
  const closedForTechnicianMessage = isActiveDayPendingReview
    ? isMultiDayRecurringSheet
      ? `Day ${activeTargetDay} of checksheet ${persistedRecord?.recordId || currentSheet.recordId || ''} has been submitted and is awaiting Engineer/Admin review.`
      : `Checksheet ${persistedRecord?.recordId || currentSheet.recordId || ''} has been submitted and is awaiting Engineer/Admin review.`
    : isMultiDayRecurringSheet
      ? `Day ${activeTargetDay} of checksheet ${persistedRecord?.recordId || ''} is already approved and closed and cannot be re-submitted by Technician.`
      : `Checksheet ${persistedRecord?.recordId || ''} is already approved and closed and cannot be re-submitted by Technician.`;
  const isActiveDayVerified = Boolean(
    persistedRecord?.verifiedBy?.[activeTargetDay] ||
      persistedRecord?.verifiedBy?.[String(activeTargetDay)]
  );
  const isActiveDayApprovedOrClosed =
    isActiveDayClosed ||
    activeDayStatus === 'CLOSED' ||
    activeDayStatus === 'APPROVED' ||
    activeDayStatus === 'PENDING_ADMIN_APPROVAL';
  const isActiveDayPendingEngineerReview =
    activeDayStatus === 'PENDING_ENGINEER_REVIEW' ||
    activeDayStatus === 'SUBMITTED' ||
    activeDayStatus === 'PENDING_REVIEW' ||
    (!activeDayStatus &&
      currentStatus === 'Submitted' &&
      isActiveDayAlreadyFilled &&
      !isActiveDayVerified);

  const canPerformEngineerReview = isNonAuxDailyWeekly
    ? perms.canEngineerReview &&
      !isActiveDayApprovedOrClosed &&
      !isActiveDayVerified &&
      isActiveDayPendingEngineerReview
    : perms.canEngineerReview && currentStatus === 'Submitted';

  const canPerformAdminApproval = isNonAuxDailyWeekly
    ? perms.canAdminApprove &&
      !isActiveDayClosed &&
      activeDayStatus !== 'APPROVED' &&
      (activeDayStatus
        ? activeDayStatus === 'PENDING_ADMIN_APPROVAL' ||
          (activeDayStatus === 'PENDING_ENGINEER_REVIEW' &&
            currentSheet.rejectedByRole === 'Admin')
        : (currentStatus === 'Engineer Approved' ||
            (currentStatus === 'Submitted' &&
              currentSheet.rejectedByRole === 'Admin')) &&
          isActiveDayAlreadyFilled)
    : perms.canAdminApprove &&
      (currentStatus === 'Engineer Approved' ||
        (currentStatus === 'Submitted' &&
          currentSheet.rejectedByRole === 'Admin'));

  const normalizedRole = String(
    activeRole || user?.role || user?.roleName || ''
  )
    .trim()
    .toLowerCase();
  const isAdminRole = normalizedRole === 'admin';
  const isTechnicianRole = normalizedRole === 'technician';
  const isEngineerRole = normalizedRole === 'engineer';
  const isObservationsDisabled = isAdminRole;
  const canEditObservations =
    !isAdminRole &&
    (isTechnicianRole
      ? isTechnicianEditable
      : isEngineerRole &&
        (isNonAuxDailyWeekly
          ? !isActiveDayApprovedOrClosed &&
            !isActiveDayVerified &&
            canPerformEngineerReview
          : currentStatus !== 'Closed'));

  const loggedInUserName = resolveRealPersonName([
    user?.fullName,
    user?.full_name,
    user?.name,
    user?.username,
    user?.email,
  ]);
  const loggedInInitials = getInitials(loggedInUserName);

  // Fallback per-date initials for legacy records submitted/reviewed prior to per-day initial storage
  const legacyPerformedByName = resolveRealPersonName([
    persistedRecord?.submitted_by_user?.full_name,
    persistedRecord?.performed_by_name,
    persistedRecord?.filled_by,
    persistedRecord?.prepared_by,
    persistedRecord?.preparedBy,
    persistedRecord?.submittedBy,
    persistedRecord?.technician_name,
    persistedRecord?.technicianName,
  ]);
  const legacyVerifiedByName = resolveRealPersonName([
    persistedRecord?.reviewed_by_user?.full_name,
    persistedRecord?.verified_by_name,
    typeof persistedRecord?.verified_by === 'string'
      ? persistedRecord.verified_by
      : '',
    typeof persistedRecord?.verifiedBy === 'string'
      ? persistedRecord.verifiedBy
      : '',
    persistedRecord?.reviewedBy,
    persistedRecord?.reviewed_by,
  ]);

  // Prepared By (Engineer name) — auto-resolved from live API fields or logged-in Engineer
  const preparedByEngineerName =
    resolveRealPersonName([
      persistedRecord?.reviewed_by_user?.full_name,
      persistedRecord?.created_by_user?.full_name,
      persistedRecord?.assigned_engineer_user?.full_name,
      persistedRecord?.engineer_name,
      persistedRecord?.engineerName,
      persistedRecord?.reviewedBy,
      persistedRecord?.reviewed_by,
    ]) || (isEngineerRole ? loggedInUserName : '');

  // Approved By (Admin name) — auto-resolved from live API approval fields or acting Admin on approval/close
  const approvedByAdminName =
    resolveRealPersonName([
      persistedRecord?.approved_by_user?.full_name,
      persistedRecord?.closed_by_user?.full_name,
      persistedRecord?.approved_by,
      persistedRecord?.approvedBy,
      persistedRecord?.closedBy,
      persistedRecord?.closed_by,
    ]) ||
    (canPerformAdminApproval || (isAdminRole && currentStatus === 'Closed')
      ? loggedInUserName
      : '');

  const remarksKey = currentSheet.recordId || draftSlotKey;
  const engineerRemarksInput =
    remarksByRecord[remarksKey]?.engineerRemarks ?? currentSheet.engineerRemarks ?? '';
  const adminRemarksInput =
    remarksByRecord[remarksKey]?.adminRemarks ?? currentSheet.adminRemarks ?? '';

  const setRoleRemark = (field, value) => {
    setValidationError('');
    setRemarksByRecord((prev) => ({
      ...prev,
      [remarksKey]: {
        engineerRemarks: engineerRemarksInput,
        adminRemarks: adminRemarksInput,
        [field]: value,
      },
    }));
  };

  const updateWorkingSheet = (updater) => {
    if (!isTechnicianEditable) return;
    setValidationError('');
    setWorkingEdits((prev) => {
      const latest = prev[draftSlotKey]
        ? { ...baseSheet, ...prev[draftSlotKey] }
        : { ...baseSheet };
      return {
        ...prev,
        [draftSlotKey]: updater(latest),
      };
    });
  };

  const handleToggleCell = (sNo, day) => {
    if (!isTechnicianEditable) return;
    if (Number(day) !== activeTargetDay) return;
    if (isDataValueRowForTemplate(sNo, checksheetTemplate)) return;
    const cellKey = `${sNo}-${day}`;
    updateWorkingSheet((sheet) => {
      const currentVal = sheet.marks[cellKey] || '';
      const nextIndex = (MARK_SEQUENCE.indexOf(currentVal) + 1) % MARK_SEQUENCE.length;
      return {
        ...sheet,
        marks: {
          ...sheet.marks,
          [cellKey]: MARK_SEQUENCE[nextIndex],
        },
        ...(loggedInInitials
          ? {
            performedBy: {
              ...(sheet.performedBy || {}),
              [day]: loggedInInitials,
            },
          }
          : {}),
      };
    });
  };

  const handleDataValueChange = (sNo, day, value) => {
    if (!isTechnicianEditable) return;
    if (Number(day) !== activeTargetDay) return;
    const cellKey = `${sNo}-${day}`;
    updateWorkingSheet((sheet) => ({
      ...sheet,
      dataValues: {
        ...(sheet.dataValues || {}),
        [cellKey]: value,
      },
      ...(loggedInInitials
        ? {
          performedBy: {
            ...(sheet.performedBy || {}),
            [day]: loggedInInitials,
          },
        }
        : {}),
    }));
  };

  const handleObservationChange = (rowNum, colKey, value) => {
    if (isAdminRole || !canEditObservations) return;
    const obsKey = `${rowNum}-${colKey}`;
    setValidationError('');
    setWorkingEdits((prev) => {
      const latest = prev[draftSlotKey]
        ? { ...baseSheet, ...prev[draftSlotKey] }
        : { ...baseSheet };
      return {
        ...prev,
        [draftSlotKey]: {
          ...latest,
          observations: {
            ...latest.observations,
            [obsKey]: value,
          },
        },
      };
    });
  };

  const handleRevisionChange = (rowIndex, field, value) => {
    if (!isAdminRole) return;
    setValidationError('');
    setWorkingEdits((prev) => {
      const latest = prev[draftSlotKey]
        ? { ...baseSheet, ...prev[draftSlotKey] }
        : { ...baseSheet };
      return {
        ...prev,
        [draftSlotKey]: {
          ...latest,
          revisions: latest.revisions.map((rev, idx) =>
            idx === rowIndex ? { ...rev, [field]: value } : rev
          ),
        },
      };
    });
  };

  const buildSheetSearchParams = (nextRecordId) => {
    const nextParams = { id: machineId };
    if (nextRecordId) nextParams.recordId = nextRecordId;
    if (activeScheduleMeta?.taskId) nextParams.taskId = activeScheduleMeta.taskId;
    if (activeScheduleMeta?.scheduleId) {
      nextParams.scheduleId = activeScheduleMeta.scheduleId;
    }
    if (activeFrequency) nextParams.frequency = activeFrequency;
    const effectiveDueDate = isNonAuxDailyWeekly
      ? activeTargetDate?.isoDate || activeScheduleMeta?.scheduledDueDate
      : activeScheduleMeta?.scheduledDueDate;
    if (effectiveDueDate) {
      nextParams.dueDate = effectiveDueDate;
    }
    if (persistedRecord?.isAuxiliaryPm || isAuxiliaryParam) {
      nextParams.aux = '1';
    }
    return nextParams;
  };

  const handleResetSheet = () => {
    if (!isTechnicianEditable) return;
    const fresh = createEmptyChecksheetDraft(
      selectedMachine,
      currentSheet.inspectionDate,
      activeScheduleMeta
    );
    setWorkingEdits((prev) => ({
      ...prev,
      [draftSlotKey]: {
        ...fresh,
        recordId: persistedRecord?.recordId || null,
        status: 'Draft',
      },
    }));
    setValidationError('');
  };

  // Per-day spare parts attribution strictly for non-auxiliary Daily/Weekly (STD/MNT/F04) sheets
  // so Day 2 starts blank instead of inheriting Day 1's spare parts, while still aggregating
  // the sheet-level total for backend stock sync. Auxiliary & Monthly sheets remain untouched.
  const isNonAuxMultiDaySheet = isMultiDayRecurringSheet && !isAuxiliarySheet;
  const activeDayKey = String(activeTargetDay);
  const persistedSparePartsByDay = (() => {
    if (!isNonAuxMultiDaySheet) return {};
    const existingMap = persistedRecord?.sparePartsByDay;
    if (
      existingMap &&
      typeof existingMap === 'object' &&
      !Array.isArray(existingMap) &&
      Object.keys(existingMap).length > 0
    ) {
      return existingMap;
    }
    return {};
  })();

  const committedSpareParts = isNonAuxMultiDaySheet
    ? persistedSparePartsByDay[activeDayKey] || []
    : persistedRecord?.sparePartsUsed || [];
  const currentSparePartsRows = isNonAuxMultiDaySheet
    ? currentSheet.sparePartsByDay?.[activeDayKey] ?? committedSpareParts
    : currentSheet.sparePartsUsed ?? committedSpareParts;

  const handleSparePartsChange = (nextRows) => {
    if (!isTechnicianEditable) return;
    setValidationError('');
    updateWorkingSheet((sheet) => {
      if (isNonAuxMultiDaySheet) {
        return {
          ...sheet,
          sparePartsByDay: {
            ...persistedSparePartsByDay,
            ...(sheet.sparePartsByDay || {}),
            [activeDayKey]: nextRows,
          },
        };
      }
      return {
        ...sheet,
        sparePartsUsed: nextRows,
      };
    });
  };

  const handleSaveDraft = async () => {
    if (!isTechnicianEditable || isSavingDraft) return;
    setValidationError('');
    setActionBanner(null);
    const {
      error: spareError,
      normalized: normalizedSpareParts,
    } = validateAndComputeSparePartsDelta(
      currentSparePartsRows,
      committedSpareParts,
      spareParts
    );
    if (spareError) {
      setValidationError(spareError);
      return;
    }

    setIsSavingDraft(true);
    try {
      const nextSparePartsByDay = isNonAuxMultiDaySheet
        ? {
            ...persistedSparePartsByDay,
            ...(currentSheet.sparePartsByDay || {}),
            [activeDayKey]: normalizedSpareParts,
          }
        : undefined;
      const effectiveSheetSpareParts = isNonAuxMultiDaySheet
        ? aggregateSparePartsByDay(nextSparePartsByDay)
        : normalizedSpareParts;
      const payloadWithInitials = {
        ...currentSheet,
        ...(isNonAuxMultiDaySheet
          ? { sparePartsByDay: nextSparePartsByDay }
          : {}),
        sparePartsUsed: effectiveSheetSpareParts,
        activeDay: activeTargetDay,
        dayStatuses: {
          ...(currentSheet.dayStatuses || {}),
          [activeDayKey]: 'IN_PROGRESS',
        },
        performedBy: {
          ...(currentSheet.performedBy || {}),
          ...(loggedInInitials ? { [activeTargetDay]: loggedInInitials } : {}),
        },
      };
      const saved = await saveChecksheetDraft(payloadWithInitials, user);
      if (normalizedSpareParts.length > 0 || committedSpareParts.length > 0) {
        await Promise.allSettled([refreshSpareParts(), refreshTransactions()]);
      }
      setWorkingEdits((prev) => {
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      if (saved?.recordId && saved.recordId !== recordIdParam) {
        setSearchParams(buildSheetSearchParams(saved.recordId));
      }
      setActionBanner({
        tone: 'blue',
        title: `Draft Saved (${saved?.recordId || currentSheet.recordId || 'Draft'})`,
        message: `Your checksheet entries for ${currentSheet.machineId || 'Machine'} have been saved to the server.`,
      });
      notify({
        type: 'info',
        title: 'Checksheet Draft Saved',
        message: `Draft saved (${saved?.recordId || 'Draft'}) for ${currentSheet.machineId || 'Machine'}.`,
        route: '/pm/calendar?tab=inspection',
      });
    } catch (err) {
      const rawErr = extractInspectionApiError(
        err,
        'Unable to save inspection draft.'
      );
      const isAuxClosedMultiDayBlock =
        isMultiDayRecurringSheet &&
        Boolean(persistedRecord?.isAuxiliaryPm || isAuxiliaryParam) &&
        /is in 'CLOSED' status|is currently 'CLOSED'/i.test(rawErr);
      setValidationError(
        isAuxClosedMultiDayBlock
          ? `Day ${activeTargetDay} (${activeTargetDate.isoDate}) is open on this ${activeFrequency} Auxiliary checksheet, but backend endpoint PATCH /api/pm/auxiliary/${currentSheet.recordId}/fill currently blocks edits once the sheet-level status is 'CLOSED' from an earlier approved day.`
          : rawErr
      );
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSubmitChecksheet = async () => {
    if (!isTechnicianEditable || isSubmittingSheetRef.current) return;
    if (!canTechnicianSubmitToApi) {
      setValidationError(closedForTechnicianMessage);
      return;
    }
    if (visibleChecksheetItems.length === 0) {
      setValidationError(
        `No checklist points are configured for ${activeFrequency || 'this'} inspection.`
      );
      return;
    }
    const {
      error: spareError,
      normalized: normalizedSpareParts,
    } = validateAndComputeSparePartsDelta(
      currentSparePartsRows,
      committedSpareParts,
      spareParts
    );
    if (spareError) {
      setValidationError(spareError);
      return;
    }

    const visibleSNoSet = new Set(visibleChecksheetItems.map((item) => String(item.sNo)));
    const visibleMarks = Object.fromEntries(
      Object.entries(currentSheet.marks || {}).filter(([key]) =>
        visibleSNoSet.has(key.split('-')[0])
      )
    );
    const filledDataValuesCount = Object.entries(
      currentSheet.dataValues || {}
    ).filter(
      ([key, val]) =>
        visibleSNoSet.has(key.split('-')[0]) &&
        String(val ?? '').trim() !== ''
    ).length;
    const markSummary = summarizeChecksheetMarks(visibleMarks);
    if (markSummary.totalMarked === 0 && filledDataValuesCount === 0) {
      setValidationError(
        'Please mark at least one checkpoint or enter a reading in the checksheet grid before submitting.'
      );
      return;
    }

    isSubmittingSheetRef.current = true;
    setIsSubmittingSheet(true);
    setValidationError('');
    setActionBanner(null);
    try {
      const nextSparePartsByDay = isNonAuxMultiDaySheet
        ? {
            ...persistedSparePartsByDay,
            ...(currentSheet.sparePartsByDay || {}),
            [activeDayKey]: normalizedSpareParts,
          }
        : undefined;
      const effectiveSheetSpareParts = isNonAuxMultiDaySheet
        ? aggregateSparePartsByDay(nextSparePartsByDay)
        : normalizedSpareParts;
      const payloadWithInitials = {
        ...currentSheet,
        ...(isNonAuxMultiDaySheet
          ? { sparePartsByDay: nextSparePartsByDay }
          : {}),
        sparePartsUsed: effectiveSheetSpareParts,
        activeDay: activeTargetDay,
        dayStatuses: {
          ...(currentSheet.dayStatuses || {}),
          [activeDayKey]: 'PENDING_ENGINEER_REVIEW',
        },
        performedBy: {
          ...(currentSheet.performedBy || {}),
          ...(loggedInInitials ? { [activeTargetDay]: loggedInInitials } : {}),
        },
      };
      const submitted = await submitMachineChecksheet(payloadWithInitials, user);
      if (normalizedSpareParts.length > 0 || committedSpareParts.length > 0) {
        await Promise.allSettled([refreshSpareParts(), refreshTransactions()]);
      }
      const nextSlotKey = submitted?.recordId
        ? `${submitted.recordId}|${activeTargetDay}`
        : activeDaySlotKey;
      const nextIsoSlotKey = submitted?.recordId
        ? `${submitted.recordId}|${activeTargetDate.isoDate}`
        : activeIsoSlotKey;
      setSubmittedDaySlots((prev) => ({
        ...prev,
        [activeDaySlotKey]: true,
        [activeIsoSlotKey]: true,
        [nextSlotKey]: true,
        [nextIsoSlotKey]: true,
      }));
      setWorkingEdits((prev) => {
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      if (submitted?.recordId) {
        setSearchParams(buildSheetSearchParams(submitted.recordId));
      }
      setActionBanner({
        tone: 'green',
        title: `Checksheet Submitted (${submitted?.recordId || currentSheet.recordId || ''})`,
        message: `Day ${activeTargetDay} (${activeTargetDate.isoDate}) has been submitted for Engineer review and is now locked.`,
      });
      notify({
        type: 'success',
        title: 'Inspection Checksheet Submitted',
        message: `Checksheet ${submitted?.recordId || ''} submitted for Engineer review.`,
        roles: ['Technician', 'Engineer'],
        route: '/maintenance/history?tab=inspection',
      });
    } catch (err) {
      const rawErr = extractInspectionApiError(
        err,
        'Unable to submit inspection checksheet.'
      );
      const isAuxClosedMultiDayBlock =
        isMultiDayRecurringSheet &&
        Boolean(persistedRecord?.isAuxiliaryPm || isAuxiliaryParam) &&
        /is in 'CLOSED' status|is currently 'CLOSED'/i.test(rawErr);
      setValidationError(
        isAuxClosedMultiDayBlock
          ? `Day ${activeTargetDay} (${activeTargetDate.isoDate}) is open on this ${activeFrequency} Auxiliary checksheet, but backend endpoint PATCH /api/pm/auxiliary/${currentSheet.recordId}/submit currently blocks Stage 1 submission once the sheet-level status is 'CLOSED' from an earlier approved day.`
          : rawErr
      );
    } finally {
      isSubmittingSheetRef.current = false;
      setIsSubmittingSheet(false);
    }
  };

  const handleEngineerApprove = async () => {
    if (!canPerformEngineerReview || !currentSheet.recordId) return;
    setValidationError('');
    try {
      const nextVerifiedBy = {
        ...(currentSheet.verifiedBy || {}),
        ...(loggedInInitials ? { [activeTargetDay]: loggedInInitials } : {}),
      };
      await engineerApproveChecksheet(
        currentSheet.recordId,
        engineerRemarksInput,
        user,
        currentSheet.observations,
        nextVerifiedBy,
        isMultiDayRecurringSheet ? activeTargetDay : null
      );
      setWorkingEdits((prev) => {
        if (!prev[draftSlotKey]) return prev;
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      notify({
        type: 'success',
        title: 'Checksheet Approved by Engineer',
        message: `Checksheet ${currentSheet.recordId} approved by Engineer and sent for Admin final approval.`,
        roles: ['Engineer', 'Admin'],
        route: '/maintenance/history?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(err, 'Unable to complete Engineer review.')
      );
    }
  };

  const handleEngineerReject = async () => {
    if (!canPerformEngineerReview || !currentSheet.recordId) return;
    setValidationError('');
    try {
      await rejectInspectionChecksheet(
        currentSheet.recordId,
        'Engineer',
        engineerRemarksInput,
        user,
        currentSheet.observations,
        null,
        isMultiDayRecurringSheet ? activeTargetDay : null
      );
      setWorkingEdits((prev) => {
        if (!prev[draftSlotKey]) return prev;
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      notify({
        type: 'warning',
        title: 'Inspection Checksheet Rejected by Engineer',
        message: `Checksheet ${currentSheet.recordId} rejected by Engineer and reopened for Technician re-submission.`,
        roles: ['Technician', 'Engineer'],
        route: '/pm/calendar?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(
          err,
          'Unable to reject inspection checksheet.'
        )
      );
    }
  };

  const handleAdminReject = async () => {
    if (!canPerformAdminApproval || !currentSheet.recordId) return;
    setValidationError('');
    try {
      await rejectInspectionChecksheet(
        currentSheet.recordId,
        'Admin',
        adminRemarksInput,
        user,
        currentSheet.observations,
        currentSheet.revisions,
        isMultiDayRecurringSheet ? activeTargetDay : null
      );
      setWorkingEdits((prev) => {
        if (!prev[draftSlotKey]) return prev;
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      notify({
        type: 'warning',
        title: 'Inspection Checksheet Rejected by Admin',
        message: `Checksheet ${currentSheet.recordId} rejected by Admin and reopened for Technician re-submission.`,
        roles: ['Admin', 'Engineer', 'Technician'],
        route: '/pm/calendar?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(
          err,
          'Unable to reject inspection checksheet.'
        )
      );
    }
  };

  const handleAdminApproveClose = async () => {
    if (!canPerformAdminApproval || !currentSheet.recordId) return;
    setValidationError('');
    try {
      await adminApproveChecksheet(
        currentSheet.recordId,
        adminRemarksInput,
        user,
        currentSheet.observations,
        currentSheet.revisions,
        isMultiDayRecurringSheet ? activeTargetDay : null
      );
      setWorkingEdits((prev) => {
        if (!prev[draftSlotKey]) return prev;
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      notify({
        type: 'success',
        title: 'Checksheet Approved & Closed',
        message: `Checksheet ${currentSheet.recordId} approved and closed.`,
        roles: ['Admin', 'Engineer', 'Technician'],
        route: '/maintenance/history?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(
          err,
          'Unable to approve and close inspection checksheet.'
        )
      );
    }
  };

  const machineHeaderText = currentSheet.machineName
    ? currentSheet.machineId
      ? `${currentSheet.machineName} (${currentSheet.machineId})`
      : currentSheet.machineName
    : CHECKSHEET_META.machineType;

  // Derive top status badge strictly from the currently viewed day on multi-day sheets
  const displayHeaderStatus = (() => {
    if (!persistedRecord) return newCycleParam ? 'Scheduled' : '';
    if (!isMultiDayRecurringSheet) return currentStatus;
    if (isActiveDayClosed || activeDayStatus === 'CLOSED') return 'Closed';
    if (activeDayStatus === 'PENDING_ADMIN_APPROVAL') return 'Engineer Approved';
    if (
      activeDayStatus === 'PENDING_ENGINEER_REVIEW' ||
      Boolean(submittedDaySlots[activeDaySlotKey])
    ) {
      return 'Submitted';
    }
    if (activeDayStatus === 'REJECTED') return 'Rejected';
    if (activeDayStatus === 'IN_PROGRESS') return 'In Progress';
    if (activeDayStatus === 'DRAFT') return 'Draft';
    if (isActiveDayAlreadyFilled) return currentStatus;
    return 'Scheduled';
  })();

  return (
    <div className="space-y-4">
      {/* Future-Dated Schedule Lock Banner */}
      {isFutureTargetDate && perms.canFillAndSubmit && (
        <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#cbd5e1] text-xs text-[#334155] flex items-center gap-2.5 print:hidden">
          <LockIcon className="w-4 h-4 text-[#64748b] shrink-0" />
          <p className="font-semibold">
            Future-dated schedule ({activeTargetDate.isoDate}) is read-only and cannot be filled before its scheduled date.
          </p>
        </div>
      )}

      {/* Unified Maintenance Checksheet Header (identical layout across all 6 frequencies) */}
      <MaintenanceChecksheetHeader
        backLabel={
          searchParams.get('from') === 'history' ? 'PM History' : 'PM Schedule'
        }
        onBack={() =>
          navigate(
            searchParams.get('from') === 'history'
              ? '/maintenance/history'
              : '/pm/calendar'
          )
        }
        recordCode={
          currentSheet.recordId ||
          activeScheduleMeta?.scheduleId ||
          (newCycleParam ? 'New Cycle' : '')
        }
        status={displayHeaderStatus}
        statusVariant={CHECKSHEET_STATUS_VARIANTS[displayHeaderStatus] || 'blue'}
        machineId={currentSheet.machineId}
        machineName={
          isAuxiliarySheet && resolvedSubMachineName
            ? `${currentSheet.machineName} — ${resolvedSubMachineName}`
            : currentSheet.machineName
        }
        frequency={activeFrequency}
        scheduledDate={
          isNonAuxDailyWeekly
            ? activeTargetDate?.isoDate || activeScheduleMeta?.scheduledDueDate || ''
            : activeScheduleMeta?.scheduledDueDate || ''
        }
        checkpointCount={visibleChecksheetItems.length}
        assignedTechnician={activeScheduleMeta?.technicianName || ''}
        isEditable={isTechnicianEditable}
        isSavingDraft={isSavingDraft}
        isSubmitting={isSubmittingSheet}
        onClear={handleResetSheet}
        onSaveDraft={handleSaveDraft}
        onSubmit={canTechnicianSubmitToApi ? handleSubmitChecksheet : undefined}
        extraActions={
          isTechnicianEditable && hasUnsavedChanges ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#fff4e5] border border-[#fed7aa] text-[#c2410c] text-[11px] font-bold">
              Unsaved changes
            </span>
          ) : null
        }
      />

      {/* Explicit Save Draft / Action Feedback Banner (matches STD/MNT/F06) */}
      {actionBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-start justify-between gap-3 print:hidden ${actionBanner.tone === 'green'
            ? 'bg-[#e8f8ef] border-[#bbf7d0] text-[#15803d]'
            : 'bg-[#eef4ff] border-[#bfdbfe] text-[#0c1bd6]'
            }`}
        >
          <div>
            <p className="font-extrabold">{actionBanner.title}</p>
            <p className="mt-0.5 font-medium">{actionBanner.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Informational Banner when Checksheet is Closed */}
      {isClosedForTechnician && (
        <div className="bg-[#eef4ff] rounded-2xl border border-[#c7d9ff] px-4 py-3 text-xs font-semibold text-[#1e3a8a] flex items-center justify-between gap-2 print:hidden">
          <span>{closedForTechnicianMessage}</span>
        </div>
      )}

      {/* Review / Approval Summary Strip (shown only when reviewed/approved or read-only warning) */}
      {((perms.canFillAndSubmit && !isAssignedToCurrentTechnician && activeScheduleMeta) ||
        currentSheet.reviewedBy ||
        currentSheet.approvedBy) && (
          <div className="bg-[#f8fafc] rounded-2xl border border-[#edf1f7] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#475569] font-semibold print:hidden">
            <div className="flex flex-wrap items-center gap-4">
              {currentSheet.reviewedBy && (
                <span>
                  Engineer Review:{' '}
                  <strong className="text-[#0f172a]">
                    {currentSheet.reviewedBy}
                  </strong>
                  {currentSheet.reviewedAt ? ` (${currentSheet.reviewedAt})` : ''}
                </span>
              )}
              {currentSheet.approvedBy && (
                <span>
                  Admin Approval:{' '}
                  <strong className="text-[#0f172a]">
                    {currentSheet.approvedBy}
                  </strong>
                  {currentSheet.approvedAt ? ` (${currentSheet.approvedAt})` : ''}
                </span>
              )}
            </div>
            {perms.canFillAndSubmit &&
              !isAssignedToCurrentTechnician &&
              activeScheduleMeta && (
                <span className="text-[11px] font-bold text-[#b91c1c]">
                  Read-only: assigned to {activeScheduleMeta.technicianName}
                </span>
              )}
          </div>
        )}

      {((isMultiDayRecurringSheet ? isActiveDayRejected : currentStatus === 'Rework Required' || isRejectedStatus)) && (
        <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-xs text-[#991b1b] space-y-1 print:hidden">
          <p className="font-extrabold">
            {currentStatus === 'Rejected by Admin'
              ? 'Checksheet Rejected by Admin'
              : currentStatus === 'Rejected by Engineer'
                ? `Checksheet Rejected by ${currentSheet.reviewedBy || 'Engineer'}`
                : 'Checksheet Rejected — Re-fill Required'}
          </p>
          <p className="font-medium">
            {currentSheet.rejectionReason ||
              (currentStatus === 'Rejected by Admin'
                ? currentSheet.adminRemarks ||
                'Please review, re-fill the checksheet, and re-submit.'
                : currentSheet.engineerRemarks ||
                'Please review, re-fill the checksheet, and re-submit.')}
          </p>
        </div>
      )}

      {/* Engineer / Admin Role-Specific Approval Bar (Non-print, shown only when actionable) */}
      {canPerformEngineerReview && (
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center gap-3 text-xs print:hidden">
          <span className="font-bold text-[#334155] shrink-0">
            Engineer Review ({currentSheet.recordId}):
          </span>
          <input
            type="text"
            value={engineerRemarksInput}
            onChange={(e) => setRoleRemark('engineerRemarks', e.target.value)}
            placeholder="Optional Engineer review / rejection remarks..."
            className="flex-1 h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          />
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleEngineerReject}
              className="h-9 px-3.5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reject Checksheet</span>
            </button>
            <button
              type="button"
              onClick={handleEngineerApprove}
              className="h-9 px-4 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Submit to Admin</span>
            </button>
          </div>
        </div>
      )}

      {canPerformAdminApproval && (
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center gap-3 text-xs print:hidden">
          <span className="font-bold text-[#334155] shrink-0">
            Admin Final Approval ({currentSheet.recordId}):
          </span>
          <input
            type="text"
            value={adminRemarksInput}
            onChange={(e) => setRoleRemark('adminRemarks', e.target.value)}
            placeholder="Optional final approval / rejection remarks..."
            className="flex-1 h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          />
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleAdminReject}
              className="h-9 px-3.5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reject Checksheet</span>
            </button>
            <button
              type="button"
              onClick={handleAdminApproveClose}
              className="h-9 px-4 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Approve &amp; Close</span>
            </button>
          </div>
        </div>
      )}

      {validationError && (
        <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fca5a5] text-[#b91c1c] text-xs font-bold flex items-center gap-2 print:hidden">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Exact Original Printable Check Sheet Document */}
      <section className="bg-white rounded-2xl border border-[#e8eef5] shadow-[0_1px_3px_rgba(15,23,42,0.03)] p-4 sm:p-5 overflow-x-auto">
        <div className="min-w-[1180px] text-[#000000] select-none">
          {/* Top Document Banner Table */}
          <table className="w-full border-collapse border border-[#1e293b] text-xs">
            <tbody>
              <tr>
                <td
                  rowSpan={3}
                  className="w-16 border border-[#1e293b] p-1.5 text-center align-middle bg-white"
                >
                  <img
                    src={loginLogo}
                    alt="Sanko Gosei"
                    className="w-10 h-10 object-contain mx-auto mix-blend-multiply"
                  />
                </td>
                <td
                  rowSpan={3}
                  className="border border-[#1e293b] px-4 py-2 text-center align-middle"
                >
                  <h2 className="text-xl font-extrabold tracking-wide text-[#000000]">
                    {getChecksheetTitleForFrequency(activeFrequency)}
                  </h2>
                </td>
                <td className="w-64 border border-[#1e293b] px-2.5 py-0.5 font-medium text-[11px]">
                  Doc. No.- {activeChecksheetMeta.docNo}
                </td>
              </tr>
              <tr>
                <td className="border border-[#1e293b] px-2.5 py-0.5 font-medium text-[11px]">
                  Rev No.- {activeChecksheetMeta.revNo}
                </td>
              </tr>
              <tr>
                <td className="border border-[#1e293b] px-2.5 py-0.5 font-medium text-[11px]">
                  {activeChecksheetMeta.revDateLabel || 'Rev. Date'} -{activeChecksheetMeta.revDate}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Machine Name & Month Row */}
          <table className="w-full border-collapse border-x border-b border-[#1e293b] text-[11.5px]">
            <tbody>
              {isAuxiliarySheet ? (
                <tr>
                  <td className="w-[38%] border-r border-[#1e293b] px-2.5 py-1 font-medium">
                    Equipment name :{' '}
                    <span className="font-bold text-[#0f172a]">
                      {activeChecksheetMeta.equipmentName}
                    </span>
                  </td>
                  <td className="w-[32%] border-r border-[#1e293b] px-2.5 py-1 font-medium">
                    Machine NO-{' '}
                    <span className="font-bold text-[#0f172a]">
                      {resolvedSubMachineName
                        ? `${machineHeaderText} (${resolvedSubMachineName})`
                        : machineHeaderText}
                    </span>
                  </td>
                  <td className="w-[30%] px-2.5 py-1 font-medium">
                    Month:-{' '}
                    <span className="font-bold text-[#0f172a]">
                      {resolvedMonthLabel}
                    </span>
                  </td>
                </tr>
              ) : (
                <tr>
                  <td className="w-1/2 border-r border-[#1e293b] px-2.5 py-1 font-medium">
                    Machine name : {machineHeaderText}
                  </td>
                  <td className="w-1/2 px-2.5 py-1 font-medium">
                    Month:-{' '}
                    <span className="font-bold text-[#0f172a]">
                      {resolvedMonthLabel}
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Table 1: Inspection Standards */}
          <table className="w-full border-collapse border-x border-b border-[#1e293b] text-[11px]">
            <thead>
              <tr className="bg-white font-bold text-center text-[#000000]">
                <th className="w-12 border border-[#1e293b] px-1.5 py-1.5">
                  {isAuxiliarySheet ? '#' : 'S.No.'}
                </th>
                <th className="w-[26%] border border-[#1e293b] px-2 py-1.5">
                  Check points (what)
                </th>
                {isAuxiliarySheet && (
                  <th className="w-9 border border-[#1e293b] px-1 py-1.5">
                    F
                  </th>
                )}
                <th className="w-[27%] border border-[#1e293b] px-2 py-1.5">
                  Where to check/Specification
                </th>
                <th className="w-[21%] border border-[#1e293b] px-2 py-1.5">
                  How to check
                </th>
                <th className="w-[22%] border border-[#1e293b] px-2 py-1.5">
                  Reaction plan
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleChecksheetItems.length === 0 ? (
                <tr className="bg-white">
                  <td
                    colSpan={isAuxiliarySheet ? 6 : 5}
                    className="border border-[#1e293b] px-4 py-6 text-center text-[#64748b] font-semibold"
                  >
                    No checklist points are configured for &ldquo;{activeFrequency}&rdquo; inspection frequency.
                  </td>
                </tr>
              ) : (
                visibleChecksheetItems.map((item) => (
                  <tr
                    key={item.sNo}
                    className={item.highlightRow ? 'bg-[#ffff00]' : 'bg-white'}
                  >
                    <td className="border border-[#1e293b] px-1.5 py-1 text-center font-medium">
                      {item.sNo}
                    </td>
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.checkpoint}
                    </td>
                    {isAuxiliarySheet && (
                      <td className="border border-[#1e293b] px-1 py-1 text-center font-bold">
                        {item.freq || ''}
                      </td>
                    )}
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.specification}
                    </td>
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.howToCheck}
                    </td>
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.reactionPlan}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Table 2: Daily / Weekly / Monthly Check Grid (Days 1 - 31) */}
          <table className="w-full table-auto border-collapse border-x border-b border-[#1e293b] text-[10.5px]">
            <thead>
              <tr className="bg-white text-center font-bold text-[#000000]">
                <th className="w-9 border border-[#1e293b] px-1 py-1" />
                <th className="min-w-[220px] border border-[#1e293b] px-2 py-1">
                  Check points (what)
                </th>
                <th className="w-8 border border-[#1e293b] px-1 py-1">F</th>
                {CHECKSHEET_DAYS.map((day) => {
                  const isActiveDayHeader =
                    isTechnicianEditable && Number(day) === activeTargetDay;
                  return (
                    <th
                      key={day}
                      title={
                        isActiveDayHeader
                          ? `Active checksheet date: ${activeTargetDate.isoDate}`
                          : !isTechnicianEditable
                            ? 'Read-only date column'
                            : `Locked date column (only Day ${activeTargetDay} is active)`
                      }
                      className={`min-w-[28px] border border-[#1e293b] px-1 py-1 tabular-nums whitespace-nowrap ${isActiveDayHeader
                        ? 'bg-[#eef4ff] text-[#0c1bd6] font-extrabold'
                        : 'bg-[#f8fafc] text-[#64748b]'
                        }`}
                    >
                      {day}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleTrackingGroups.length === 0 ? (
                <tr className="bg-white">
                  <td
                    colSpan={34}
                    className="border border-[#1e293b] px-4 py-6 text-center text-[#64748b] font-semibold"
                  >
                    No checklist points are configured for &ldquo;{activeFrequency}&rdquo; inspection frequency.
                  </td>
                </tr>
              ) : (
                visibleTrackingGroups.map((group) =>
                  group.rows.map((item, idx) => {
                    const isLastInGroup = idx === group.rows.length - 1;
                    return (
                      <tr
                        key={item.sNo}
                        className={`bg-white hover:bg-[#f8fafc] ${isLastInGroup ? 'border-b-2 border-b-[#1e293b]' : ''
                          }`}
                      >
                        <td className="border border-[#1e293b] px-1 py-1.5 text-center font-medium">
                          {item.sNo}
                        </td>
                        <td className="border border-[#1e293b] px-2 py-1.5 leading-snug">
                          {item.checkpoint}
                        </td>
                        {idx === 0 && (
                          <td
                            rowSpan={group.rows.length}
                            className="border border-[#1e293b] border-b-2 border-b-[#1e293b] px-0.5 py-1 text-center align-middle font-medium bg-white"
                          >
                            <span
                              className="inline-block [writing-mode:vertical-rl] rotate-180 tracking-wide"
                            >
                              {group.label || group.frequency}
                            </span>
                          </td>
                        )}
                        {CHECKSHEET_DAYS.map((day) => {
                          const isDayAllowed =
                            isTechnicianEditable &&
                            Number(day) === activeTargetDay;
                          const isCellEditable = isDayAllowed;
                          const lockedTitle = isFutureTargetDate
                            ? `Locked — future-dated schedule (${activeTargetDate.isoDate}) cannot be filled yet`
                            : !isTechnicianEditable
                              ? 'Read-only — checksheet is locked'
                              : `Locked — only active date column (Day ${activeTargetDay} • ${activeTargetDate.isoDate}) can be edited`;
                          const isDataValueRow = isDataValueRowForTemplate(
                            item.sNo,
                            checksheetTemplate
                          );
                          if (isDataValueRow) {
                            const dataVal =
                              (currentSheet.dataValues || {})[
                              `${item.sNo}-${day}`
                              ] || '';
                            const charWidth = Math.max(
                              3,
                              String(dataVal || '').length + 2
                            );
                            return (
                              <td
                                key={day}
                                className={`border border-[#1e293b] p-0 text-center align-middle whitespace-nowrap min-w-fit ${!isDayAllowed
                                  ? 'bg-[#f1f5f9]'
                                  : dataVal
                                    ? 'bg-[#f8fbff]'
                                    : 'bg-white'
                                  }`}
                              >
                                <input
                                  type="text"
                                  disabled={!isDayAllowed || !isTechnicianEditable}
                                  readOnly={!isCellEditable}
                                  size={charWidth}
                                  style={{ width: `${charWidth}ch` }}
                                  value={dataVal}
                                  onChange={(e) =>
                                    handleDataValueChange(
                                      item.sNo,
                                      day,
                                      e.target.value
                                    )
                                  }
                                  aria-label={`Row ${item.sNo} Day ${day} reading`}
                                  title={
                                    !isDayAllowed
                                      ? lockedTitle
                                      : dataVal ||
                                      `Enter reading for item ${item.sNo}, day ${day}`
                                  }
                                  className={`min-w-[28px] h-7 px-1 bg-transparent text-center text-[9.5px] font-semibold focus:outline-none ${!isDayAllowed
                                    ? 'text-[#64748b] cursor-not-allowed'
                                    : 'text-[#0f172a] focus:bg-[#eef4ff]'
                                    }`}
                                />
                              </td>
                            );
                          }

                          const mark = currentSheet.marks[`${item.sNo}-${day}`] || '';
                          return (
                            <td
                              key={day}
                              onClick={() =>
                                isCellEditable && handleToggleCell(item.sNo, day)
                              }
                              aria-disabled={!isCellEditable}
                              title={!isDayAllowed ? lockedTitle : undefined}
                              className={`border border-[#1e293b] text-center align-middle transition-colors ${!isDayAllowed
                                ? 'bg-[#f1f5f9] text-[#64748b] cursor-not-allowed'
                                : isCellEditable
                                  ? 'cursor-pointer'
                                  : ''
                                } ${!isDayAllowed
                                  ? ''
                                  : mark === 'OK'
                                    ? 'bg-[#f0fdf4]'
                                    : mark === 'NG'
                                      ? 'bg-[#fef2f2]'
                                      : mark === 'NA'
                                        ? 'bg-[#f8fafc]'
                                        : isCellEditable
                                          ? 'hover:bg-[#eef4ff]'
                                          : ''
                                }`}
                            >
                              {renderMarkSymbol(mark)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )
              )}

              {/* Performed by (initial)- Row (Per-Date-Column Technician Initials) */}
              <tr className="bg-[#bfbfbf]">
                <td className="border border-[#1e293b] px-1 py-2" />
                <td
                  colSpan={2}
                  className="border border-[#1e293b] px-2 py-2 font-medium text-[11px]"
                >
                  Performed by (initial)-
                </td>
                {CHECKSHEET_DAYS.map((day) => {
                  const isActiveDay = Number(day) === activeTargetDay;
                  const storedInitial =
                    currentSheet.performedBy?.[day] ||
                    currentSheet.performedBy?.[String(day)] ||
                    '';
                  const displayInitial =
                    storedInitial ||
                    (isActiveDay && isTechnicianEditable
                      ? loggedInInitials
                      : isActiveDay && currentStatus !== 'Draft' && legacyPerformedByName
                        ? getInitials(legacyPerformedByName)
                        : '');
                  return (
                    <td
                      key={day}
                      title={
                        displayInitial
                          ? `Day ${day} Performed By: ${displayInitial}`
                          : `Day ${day} Performed By`
                      }
                      aria-label={`Performed by day ${day}`}
                      className="border border-[#1e293b] p-0 text-center align-middle w-7 h-7"
                    >
                      <div className="w-full h-7 flex items-center justify-center text-[10.5px] font-extrabold text-[#0f172a] uppercase select-none whitespace-nowrap px-0.5">
                        {displayInitial}
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* Verified by (initial)- Row (Per-Date-Column Engineer Initials) */}
              <tr className="bg-white">
                <td className="border border-[#1e293b] px-1 py-2" />
                <td
                  colSpan={2}
                  className="border border-[#1e293b] px-2 py-2 font-medium text-[11px]"
                >
                  Verified by (initial)-
                </td>
                {CHECKSHEET_DAYS.map((day) => {
                  const isActiveDay = Number(day) === activeTargetDay;
                  const storedInitial =
                    currentSheet.verifiedBy?.[day] ||
                    currentSheet.verifiedBy?.[String(day)] ||
                    '';
                  const displayInitial =
                    storedInitial ||
                    (isActiveDay && canPerformEngineerReview
                      ? loggedInInitials
                      : isActiveDay && legacyVerifiedByName
                        ? getInitials(legacyVerifiedByName)
                        : '');
                  return (
                    <td
                      key={day}
                      title={
                        displayInitial
                          ? `Day ${day} Verified By: ${displayInitial}`
                          : `Day ${day} Verified By`
                      }
                      aria-label={`Verified by day ${day}`}
                      className="border border-[#1e293b] p-0 text-center align-middle w-7 h-7"
                    >
                      <div className="w-full h-7 flex items-center justify-center text-[10.5px] font-extrabold text-[#0f172a] uppercase select-none whitespace-nowrap px-0.5">
                        {displayInitial}
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* Symbol Legend Row */}
              <tr className="bg-white text-[11px]">
                <td colSpan={34} className="border border-[#1e293b] px-6 py-1.5">
                  <div className="grid grid-cols-3 items-center max-w-4xl">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-4 h-4 border border-[#1e293b] text-[11px] font-bold">
                        ✓
                      </span>
                      <span>Checked- OK</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-[#1e293b] text-[10px] font-bold">
                        ✕
                      </span>
                      <span>Checked- not OK</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-4 h-2.5 border border-[#1e293b]" />
                      <span>Not checked</span>
                    </div>
                  </div>
                </td>
              </tr>

              {/* Narrow Blank Grid Spacer Row */}
              <tr className="bg-white h-4">
                <td className="border border-[#1e293b]" />
                <td colSpan={2} className="border border-[#1e293b]" />
                {CHECKSHEET_DAYS.map((day) => (
                  <td key={day} className="border border-[#1e293b]" />
                ))}
              </tr>
            </tbody>
          </table>

          {/* Table 3: Observation & Actions Log (1-10 Left, 11-20 Right — Dynamic Expanding Cells) */}
          <table className="w-full table-auto border-collapse border-x border-b border-[#1e293b] text-[11px]">
            <thead>
              <tr className="bg-white text-center font-medium">
                <th className="border border-[#1e293b] py-1 px-2 whitespace-nowrap">#</th>
                <th className="border border-[#1e293b] py-1 px-2 whitespace-nowrap">Date</th>
                <th className="border border-[#1e293b] py-1 w-6" />
                <th className="border border-[#1e293b] py-1 px-2 whitespace-nowrap">CP No</th>
                <th className="border border-[#1e293b] py-1 px-3 whitespace-nowrap">Observation &amp; actions</th>
                <th className="border border-[#1e293b] py-1 w-6" />
                <th className="border border-[#1e293b] py-1 px-2 whitespace-nowrap">#</th>
                <th className="border border-[#1e293b] py-1 px-2 whitespace-nowrap">Date</th>
                <th className="border border-[#1e293b] py-1 px-2 whitespace-nowrap">CP No</th>
                <th className="border border-[#1e293b] py-1 px-3 whitespace-nowrap">Observation &amp; actions</th>
              </tr>
            </thead>
            <tbody>
              {OBSERVATION_ROW_NUMBERS.map((leftNum) => {
                const rightNum = leftNum + 10;
                const leftDate = currentSheet.observations[`${leftNum}-date`] || '';
                const leftCpNo = currentSheet.observations[`${leftNum}-cpNo`] || '';
                const leftObs = currentSheet.observations[`${leftNum}-obs`] || '';
                const rightDate = currentSheet.observations[`${rightNum}-date`] || '';
                const rightCpNo = currentSheet.observations[`${rightNum}-cpNo`] || '';
                const rightObs = currentSheet.observations[`${rightNum}-obs`] || '';
                const obsCenterInputClass = isObservationsDisabled
                  ? 'min-w-[56px] w-full h-7 px-1.5 bg-[#f8fafc] text-[#334155] text-center text-[10.5px] font-medium cursor-not-allowed'
                  : 'min-w-[56px] w-full h-7 px-1.5 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#eef4ff]';
                const obsTextInputClass = isObservationsDisabled
                  ? 'min-w-[180px] w-full h-7 px-2 bg-[#f8fafc] text-[#334155] text-[10.5px] font-medium cursor-not-allowed'
                  : 'min-w-[180px] w-full h-7 px-2 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#eef4ff]';
                return (
                  <tr key={leftNum} className="bg-white">
                    <td className="border border-[#1e293b] px-2 py-1 text-center font-medium whitespace-nowrap">
                      {leftNum}
                    </td>
                    <td className="border border-[#1e293b] p-0 whitespace-nowrap">
                      <IconOnlyDateCell
                        value={leftDate}
                        disabled={isObservationsDisabled}
                        readOnly={!canEditObservations}
                        onChange={(val) =>
                          handleObservationChange(leftNum, 'date', val)
                        }
                        ariaLabel={`Row ${leftNum} Date`}
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0" />
                    <td className="border border-[#1e293b] p-0 whitespace-nowrap">
                      <input
                        type="text"
                        disabled={isObservationsDisabled}
                        readOnly={!canEditObservations}
                        size={Math.max(6, leftCpNo.length + 2)}
                        value={leftCpNo}
                        onChange={(e) =>
                          handleObservationChange(leftNum, 'cpNo', e.target.value)
                        }
                        aria-label={`Row ${leftNum} CP No`}
                        className={obsCenterInputClass}
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0 whitespace-nowrap">
                      <input
                        type="text"
                        disabled={isObservationsDisabled}
                        readOnly={!canEditObservations}
                        size={Math.max(22, leftObs.length + 2)}
                        value={leftObs}
                        onChange={(e) =>
                          handleObservationChange(leftNum, 'obs', e.target.value)
                        }
                        aria-label={`Row ${leftNum} Observation & actions`}
                        className={obsTextInputClass}
                      />
                    </td>

                    <td className="border border-[#1e293b] p-0" />

                    <td className="border border-[#1e293b] px-2 py-1 text-center font-medium whitespace-nowrap">
                      {rightNum}
                    </td>
                    <td className="border border-[#1e293b] p-0 whitespace-nowrap">
                      <IconOnlyDateCell
                        value={rightDate}
                        disabled={isObservationsDisabled}
                        readOnly={!canEditObservations}
                        onChange={(val) =>
                          handleObservationChange(rightNum, 'date', val)
                        }
                        ariaLabel={`Row ${rightNum} Date`}
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0 whitespace-nowrap">
                      <input
                        type="text"
                        disabled={isObservationsDisabled}
                        readOnly={!canEditObservations}
                        size={Math.max(6, rightCpNo.length + 2)}
                        value={rightCpNo}
                        onChange={(e) =>
                          handleObservationChange(rightNum, 'cpNo', e.target.value)
                        }
                        aria-label={`Row ${rightNum} CP No`}
                        className={obsCenterInputClass}
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0 whitespace-nowrap">
                      <input
                        type="text"
                        disabled={isObservationsDisabled}
                        readOnly={!canEditObservations}
                        size={Math.max(22, rightObs.length + 2)}
                        value={rightObs}
                        onChange={(e) =>
                          handleObservationChange(rightNum, 'obs', e.target.value)
                        }
                        aria-label={`Row ${rightNum} Observation & actions`}
                        className={obsTextInputClass}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Spare Parts Used Row (Technician editable on past/present unapproved cycles) */}
          <PmSparePartsRow
            spareParts={spareParts}
            value={currentSparePartsRows}
            committedValue={committedSpareParts}
            isEditable={isTechnicianEditable}
            isLockedFuture={isFutureTargetDate}
            onChange={handleSparePartsChange}
          />

          {/* Bottom Footer Grid: Revision History (Admin ONLY) + PREPARED BY- + APPROVED BY- */}
          {isAdminRole ? (
            <table className="w-full table-auto border-collapse text-[11px]">
              <colgroup>
                <col className="w-11" />
                <col className="w-60" />
                <col className="w-10" />
                <col className="w-10" />
                <col className="w-8" />
                <col className="w-8" />
                <col className="w-8" />
                {Array.from({ length: 18 }, (_, i) => (
                  <col key={i} />
                ))}
              </colgroup>
              <tbody>
                {/* Row 1: Revision History | PREPARED BY- | APPROVED BY- */}
                <tr className="bg-white">
                  <td
                    colSpan={7}
                    className="border border-[#1e293b] py-1 text-center text-sm font-medium"
                  >
                    Revision History
                  </td>
                  <td
                    colSpan={9}
                    title={preparedByEngineerName || 'Pending Engineer'}
                    className="border border-[#1e293b] px-2.5 py-1.5 align-middle font-medium text-xs"
                  >
                    PREPARED BY-{' '}
                    <span className="font-bold text-[#0f172a]">
                      {preparedByEngineerName}
                    </span>
                  </td>
                  <td
                    colSpan={9}
                    title={approvedByAdminName || 'Pending Admin Approval'}
                    className="border border-[#1e293b] px-2.5 py-1.5 align-middle font-medium text-xs"
                  >
                    APPROVED BY-{' '}
                    <span className="font-bold text-[#0f172a]">
                      {approvedByAdminName}
                    </span>
                  </td>
                </tr>

                {/* Row 2: S.No. | Description | Revision No | Revision Date + bordered grid on right */}
                <tr className="bg-white text-center font-medium">
                  <td className="border border-[#1e293b] px-1 py-0.5">S.No.</td>
                  <td className="border border-[#1e293b] px-2 py-0.5">Description</td>
                  <td colSpan={2} className="border border-[#1e293b] px-1 py-0.5">
                    Revision No
                  </td>
                  <td colSpan={3} className="border border-[#1e293b] px-1 py-0.5">
                    Revision Date
                  </td>
                  {Array.from({ length: 18 }, (_, i) => (
                    <td
                      key={i}
                      className={`border border-[#e2e8f0] ${i === 0 ? 'border-l-[#1e293b]' : ''
                        } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                    />
                  ))}
                </tr>

                {/* Rows 3-6: Editable Revision entries (Admin only) */}
                {currentSheet.revisions.slice(0, 4).map((rev, idx) => (
                  <tr key={idx} className="h-5 bg-white">
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        value={rev.sNo}
                        onChange={(e) =>
                          handleRevisionChange(idx, 'sNo', e.target.value)
                        }
                        aria-label={`Revision row ${idx + 1} S.No.`}
                        className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        value={rev.description}
                        onChange={(e) =>
                          handleRevisionChange(idx, 'description', e.target.value)
                        }
                        aria-label={`Revision row ${idx + 1} Description`}
                        className="w-full h-5 px-2 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                    <td colSpan={2} className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        value={rev.revisionNo}
                        onChange={(e) =>
                          handleRevisionChange(idx, 'revisionNo', e.target.value)
                        }
                        aria-label={`Revision row ${idx + 1} Revision No`}
                        className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                    <td colSpan={3} className="border border-[#1e293b] p-0 whitespace-nowrap">
                      <IconOnlyDateCell
                        value={rev.revisionDate}
                        disabled={!isAdminRole}
                        readOnly={!isAdminRole}
                        onChange={(val) =>
                          handleRevisionChange(idx, 'revisionDate', val)
                        }
                        ariaLabel={`Revision row ${idx + 1} Revision Date`}
                      />
                    </td>
                    {Array.from({ length: 18 }, (_, i) => (
                      <td
                        key={i}
                        className={`border border-[#e2e8f0] ${i === 0 ? 'border-l-[#1e293b]' : ''
                          } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                      />
                    ))}
                  </tr>
                ))}

                {/* Row 7: Bottom divided row */}
                <tr className="h-5 bg-white">
                  <td className="border border-[#1e293b]" />
                  <td className="border border-[#1e293b]" />
                  <td className="border border-[#1e293b]" />
                  <td className="border border-[#1e293b]" />
                  <td className="border border-[#1e293b]" />
                  <td className="border border-[#1e293b]" />
                  <td className="border border-[#1e293b]" />
                  {Array.from({ length: 18 }, (_, i) => (
                    <td
                      key={i}
                      className={`border border-[#e2e8f0] ${i === 0 ? 'border-l-[#1e293b]' : ''
                        } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                    />
                  ))}
                </tr>

                {/* Row 8: Final 4-column editable blank row */}
                <tr className="h-5 bg-white">
                  <td className="border border-[#1e293b] p-0">
                    <input
                      type="text"
                      value={currentSheet.revisions[4]?.sNo || ''}
                      onChange={(e) =>
                        handleRevisionChange(4, 'sNo', e.target.value)
                      }
                      aria-label="Revision row 5 S.No."
                      className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                  <td className="border border-[#1e293b] p-0">
                    <input
                      type="text"
                      value={currentSheet.revisions[4]?.description || ''}
                      onChange={(e) =>
                        handleRevisionChange(4, 'description', e.target.value)
                      }
                      aria-label="Revision row 5 Description"
                      className="w-full h-5 px-2 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                  <td colSpan={2} className="border border-[#1e293b] p-0">
                    <input
                      type="text"
                      value={currentSheet.revisions[4]?.revisionNo || ''}
                      onChange={(e) =>
                        handleRevisionChange(4, 'revisionNo', e.target.value)
                      }
                      aria-label="Revision row 5 Revision No"
                      className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                  <td colSpan={3} className="border border-[#1e293b] p-0 whitespace-nowrap">
                    <IconOnlyDateCell
                      value={currentSheet.revisions[4]?.revisionDate || ''}
                      disabled={!isAdminRole}
                      readOnly={!isAdminRole}
                      onChange={(val) =>
                        handleRevisionChange(4, 'revisionDate', val)
                      }
                      ariaLabel="Revision row 5 Revision Date"
                    />
                  </td>
                  {Array.from({ length: 18 }, (_, i) => (
                    <td
                      key={i}
                      className={`border border-[#e2e8f0] border-b-[#1e293b] ${i === 0 ? 'border-l-[#1e293b]' : ''
                        } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                    />
                  ))}
                </tr>
              </tbody>
            </table>
          ) : (
            <table className="w-full table-fixed border-collapse text-[11px]">
              <tbody>
                <tr className="bg-white">
                  <td
                    title={preparedByEngineerName || 'Pending Engineer'}
                    className="w-1/2 border border-[#1e293b] px-2.5 py-2 font-medium text-xs"
                  >
                    PREPARED BY-{' '}
                    <span className="font-bold text-[#0f172a]">
                      {preparedByEngineerName}
                    </span>
                  </td>
                  <td
                    title={approvedByAdminName || 'Pending Admin Approval'}
                    className="w-1/2 border border-[#1e293b] px-2.5 py-2 font-medium text-xs"
                  >
                    APPROVED BY-{' '}
                    <span className="font-bold text-[#0f172a]">
                      {approvedByAdminName}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};

export default DailyChecksheet;
