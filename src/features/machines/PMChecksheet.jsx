import { Fragment, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Printer,
  RotateCcw,
  Lock as LockIcon,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import loginLogo from '../../assets/images/login-logo.png';
import { useMaintenance } from '../../context/MaintenanceContext';
import { useMachines } from '../../context/MachineContext';
import { useInventory } from '../../context/InventoryContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import PmSparePartsRow from './PmSparePartsRow';
import { validateAndComputeSparePartsDelta } from './pmSparePartsUtils';
import { extractPmApiError } from '../maintenance/pmApiService';
import { machineService } from './machineService';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import MaintenanceChecksheetHeader from './MaintenanceChecksheetHeader';
import {
  buildChecksheetIdentityKey,
  getFillableDateWindow,
  isIsoDateInFillWindow,
} from '../maintenance/pmScheduleRecurrence';
import { CHECKLIST_STATUS_VARIANTS } from '../maintenance/pmChecklistData';
import {
  isMtcEquipment,
  isHopperDryerEquipment,
  isTwinLoaderEquipment,
  isHrtcEquipment,
  isRobotEquipment,
} from './checksheetData';
import {
  PM_CHECKSHEET_META,
  PM_MONTHS_TOP,
  PM_MONTHS_BOTTOM,
  PM_HEATER_SSR_LEFT,
  PM_HEATER_SSR_RIGHT,
  PM_AREA_LABELS,
  PM_CHECKSHEET_ROWS,
  getPmChecksheetRowsForFrequency,
} from './pmChecksheetData';

const TECHNICIAN_EDITABLE_STATUSES = [
  'Scheduled',
  'In Progress',
  'Draft',
  'Rework Required',
  'Rejected by Engineer',
  'Rejected by Admin',
  'Rejected',
];
const MONTH_CODES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

const getMonthCodeFromDate = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  const monthIdx = Number(parts[1]) - 1;
  return MONTH_CODES[monthIdx] || '';
};

const isNgCellValue = (value) => {
  const normalized = String(value || '')
    .trim()
    .toUpperCase();
  return (
    normalized === 'X' ||
    normalized === '✗' ||
    normalized === '✕' ||
    normalized === 'NG' ||
    normalized === 'FAIL' ||
    normalized === 'FAILED' ||
    normalized === 'NOT OK' ||
    normalized === 'NOTOK' ||
    normalized === 'NOT_OK'
  );
};

const normalizeTickCrossValue = (val) => {
  const text = String(val || '').trim();
  if (!text) return '';
  const upper = text.toUpperCase();
  if (upper === '✓' || upper === 'OK' || upper === 'PASS') return '✓';
  if (
    upper === '✗' ||
    upper === '✕' ||
    upper === 'X' ||
    upper === 'NG' ||
    upper === 'FAIL' ||
    upper === 'NOT_OK' ||
    upper === 'NOT OK'
  ) {
    return '✗';
  }
  return '';
};

const TickCrossCell = ({ value, onChange, disabled, ariaLabel }) => {
  const current = normalizeTickCrossValue(value);

  if (disabled) {
    return (
      <div
        aria-label={ariaLabel}
        className="w-full h-full min-h-[32px] flex items-center justify-center text-[13px] font-extrabold"
      >
        {current === '✓' ? (
          <span className="text-[#15803d]">✓</span>
        ) : current === '✗' ? (
          <span className="text-[#dc2626]">✗</span>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="w-full h-full min-h-[32px] flex items-center justify-center gap-1 px-0.5 py-0.5"
    >
      <button
        type="button"
        onClick={() => onChange(current === '✓' ? '' : '✓')}
        title="Mark OK (✓)"
        className={`w-6 h-6 rounded text-[12px] font-extrabold inline-flex items-center justify-center transition-colors cursor-pointer ${current === '✓'
          ? 'bg-[#15803d] text-white'
          : 'bg-[#f8fafc] text-[#64748b] hover:bg-[#e8f8ef] hover:text-[#15803d] border border-[#cbd5e1]'
          }`}
      >
        ✓
      </button>
      <button
        type="button"
        onClick={() => onChange(current === '✗' ? '' : '✗')}
        title="Mark Not OK (✗)"
        className={`w-6 h-6 rounded text-[12px] font-extrabold inline-flex items-center justify-center transition-colors cursor-pointer ${current === '✗'
          ? 'bg-[#dc2626] text-white'
          : 'bg-[#f8fafc] text-[#64748b] hover:bg-[#feeceb] hover:text-[#dc2626] border border-[#cbd5e1]'
          }`}
      >
        ✗
      </button>
    </div>
  );
};

const EMPTY_PM_SHEET = {
  machineNo: '',
  model: '',
  dateOfInsp: '',
  inspectedBy: '',
  startTime: '',
  endTime: '',
  selectedMonth: '',
  otherAbnormalities: '',
  checkedBy: '',
  verifiedBy: '',
  cells: {},
};

const parseMachineNoParts = (machineNoStr = '') => {
  const cleaned = String(machineNoStr || '').trim();
  if (!cleaned) return { id: '', name: '' };
  const sepMatch = cleaned.match(/^(\d+)\s*[-—–]\s*(.+)$/u);
  if (sepMatch) {
    return { id: sepMatch[1].trim(), name: sepMatch[2].trim() };
  }
  if (/^\d+$/.test(cleaned)) {
    return { id: cleaned, name: '' };
  }
  return { id: '', name: cleaned };
};

const findMatchedMachineRecord = (pmRecord, machinesList = []) => {
  if (!pmRecord || !Array.isArray(machinesList) || machinesList.length === 0) {
    return null;
  }

  const parsedFromNo = parseMachineNoParts(pmRecord.pmSheetData?.machineNo);
  const targetId = String(
    pmRecord.machineId ?? pmRecord.machine_id ?? parsedFromNo.id ?? ''
  ).trim();
  const targetName = String(pmRecord.machineName || parsedFromNo.name || '')
    .trim()
    .toLowerCase();

  const matchesCandidate = (candidate) => {
    if (!candidate) return false;
    const candidateIds = [
      candidate.id,
      candidate.machineId,
      candidate.MachineId,
      candidate.subMachineId,
      candidate.SubMachineId,
      candidate.machineSrNo,
      candidate.MachineSrNo,
    ]
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .map((v) => String(v).trim());

    if (targetId && candidateIds.includes(targetId)) {
      return true;
    }

    if (targetName) {
      const candidateNames = [
        candidate.name,
        candidate.machineName,
        candidate.MachineName,
      ]
        .filter(Boolean)
        .map((n) => String(n).trim().toLowerCase());
      if (candidateNames.includes(targetName)) {
        return true;
      }
    }
    return false;
  };

  // 1. Check top-level machines from Machine Status
  const directMatch = machinesList.find(matchesCandidate);
  if (directMatch) return directMatch;

  // 2. Check nested sub-machines if present
  for (const m of machinesList) {
    if (Array.isArray(m?.subMachines) && m.subMachines.length > 0) {
      const subMatch = m.subMachines.find(matchesCandidate);
      if (subMatch) return subMatch;
    }
  }

  return null;
};

const extractMachineModel = (pmRecord, matchedMachine) =>
  String(
    pmRecord?.pmSheetData?.model ||
    pmRecord?.model ||
    pmRecord?.machine_model ||
    pmRecord?.model_no ||
    pmRecord?.model_name ||
    pmRecord?.machine?.model ||
    pmRecord?.machine?.Model ||
    matchedMachine?.model ||
    matchedMachine?.Model ||
    matchedMachine?.machine_model ||
    matchedMachine?.model_no ||
    matchedMachine?.model_name ||
    ''
  ).trim();

const buildSheetFromPmRecord = (pmRecord, matchedMachine) => {
  const scheduledTime = pmRecord.pmSchedule?.includes('•')
    ? pmRecord.pmSchedule.split('•')[1].trim()
    : '';
  const resolvedModel = extractMachineModel(pmRecord, matchedMachine);
  const base = {
    ...EMPTY_PM_SHEET,
    machineNo: `${pmRecord.machineId}${pmRecord.machineName ? ` - ${pmRecord.machineName}` : ''}`,
    model: resolvedModel,
    dateOfInsp: pmRecord.inspectionDate || pmRecord.scheduledDate || '',
    inspectedBy: pmRecord.assignedTechnician || '',
    startTime: scheduledTime,
    endTime: '',
    selectedMonth: getMonthCodeFromDate(pmRecord.scheduledDate),
    otherAbnormalities: pmRecord.finalRemarks || '',
    checkedBy: pmRecord.assignedTechnician || '',
    verifiedBy: pmRecord.closedBy || '',
    cells: {},
  };

  if (!pmRecord.pmSheetData) return base;

  return {
    ...base,
    ...pmRecord.pmSheetData,
    machineNo: pmRecord.pmSheetData.machineNo || base.machineNo,
    model: resolvedModel,
    cells: {
      ...base.cells,
      ...(pmRecord.pmSheetData.cells || {}),
    },
  };
};

const detectNgRowsFromSheet = (sheet, rowsToCheck = PM_CHECKSHEET_ROWS) => {
  const cells = sheet.cells || {};
  const ngRows = [];

  rowsToCheck.forEach((row) => {
    if (row.isHeaterRow) {
      if (isNgCellValue(cells['8-top-juge']) || isNgCellValue(cells['8-top-decision'])) {
        ngRows.push({
          id: 'pm-row-8-top',
          task: `${row.no}. ${row.checkpoint} (Tightness & Contact)`,
          result: 'Fail',
          paramLabel: 'Observation / Judgement',
          paramValue: cells['8-top-obs'] || cells['8-top-juge'] || 'X (Not OK)',
          remarks:
            cells['8-top-action'] ||
            sheet.otherAbnormalities ||
            'Marked Not OK (X) on PM Checksheet.',
        });
      }
      if (isNgCellValue(cells['8-bot-juge']) || isNgCellValue(cells['8-bot-decision'])) {
        ngRows.push({
          id: 'pm-row-8-bot',
          task: `${row.no}. ${row.checkpoint} (Heater Current SSR)`,
          result: 'Fail',
          paramLabel: 'Observation / Judgement',
          paramValue: cells['8-bot-obs'] || cells['8-bot-juge'] || 'X (Not OK)',
          remarks:
            cells['8-bot-action'] ||
            sheet.otherAbnormalities ||
            'Marked Not OK (X) on PM Checksheet.',
        });
      }
      return;
    }

    const juge = cells[`${row.no}-juge`];
    const decision = cells[`${row.no}-decision`];
    if (isNgCellValue(juge) || isNgCellValue(decision)) {
      const obs =
        row.observationType === 'voltage3Phase'
          ? [
            cells['3-rs'] ? `RS=${cells['3-rs']}` : '',
            cells['3-st'] ? `ST=${cells['3-st']}` : '',
            cells['3-rt'] ? `RT=${cells['3-rt']}` : '',
          ]
            .filter(Boolean)
            .join(', ')
          : row.observationType === 'voltageNE'
            ? cells['4-ne']
              ? `N-E=${cells['4-ne']}`
              : ''
            : cells[`${row.no}-obs`] || '';
      ngRows.push({
        id: `pm-row-${row.no}`,
        task: `${row.no}. ${row.checkpoint}`,
        result: 'Fail',
        paramLabel: 'Observation / Judgement',
        paramValue: obs || juge || decision || 'X (Not OK)',
        remarks:
          cells[`${row.no}-action`] ||
          sheet.otherAbnormalities ||
          'Marked Not OK (X) on PM Checksheet.',
      });
    }
  });

  return ngRows;
};

const buildAreaStartsByRow = (rows) => {
  const starts = {};
  const seen = new Set();
  rows.forEach((row) => {
    if (!row.areaGroup || seen.has(row.areaGroup)) return;
    seen.add(row.areaGroup);
    const count = rows
      .filter((r) => r.areaGroup === row.areaGroup)
      .reduce((acc, r) => acc + (r.isHeaterRow ? 2 : 1), 0);
    // hrtc visually spans its rows plus the Other abnormalities row
    starts[row.no] = {
      key: row.areaGroup,
      span: row.areaGroup === 'hrtc' ? count + 1 : count,
    };
  });
  return starts;
};

const normalizeRevDateToIso = (val) => {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = trimmed.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return '';
};

const IconOnlyRevDateCell = ({ value, onChange, ariaLabel }) => {
  const inputRef = useRef(null);
  const isoValue = normalizeRevDateToIso(value);

  const handleOpenPicker = () => {
    if (!inputRef.current) return;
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
      title={value || 'Select revision date'}
      className="relative w-full h-8 px-2 flex items-center justify-center gap-1.5 whitespace-nowrap select-none bg-transparent hover:bg-[#eef4ff] text-[#0f172a] cursor-pointer"
    >
      <Calendar className="w-3.5 h-3.5 text-[#475569] shrink-0" />
      {value && (
        <span className="text-[11px] font-medium tabular-nums">{value}</span>
      )}
      <input
        ref={inputRef}
        type="date"
        value={isoValue}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};

const PMChecksheet = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const pmIdParam = searchParams.get('pmId');
  const newCycleParam = searchParams.get('newCycle') === '1';
  const cycleMachineIdParam = searchParams.get('machineId') || '';
  const cycleFrequencyParam = searchParams.get('frequency') || '';
  const cycleDueDateParam = searchParams.get('dueDate') || '';
  const cycleScheduledTimeParam = searchParams.get('scheduledTime') || '10:00';
  const cycleSubMachineIdParam = searchParams.get('subMachineId') || '';
  const cycleSubMachineNameParam = searchParams.get('subMachineName') || '';
  const cycleSubCategoryParam = searchParams.get('subCategory') || '';

  const {
    pmChecklists,
    fetchPmById,
    refreshPmChecklists,
    addPmTask,
    savePmDraft,
    updatePmChecklist,
    submitPmChecklist,
    engineerReviewPmChecklist,
    adminApproveClosePmChecklist,
    rejectPmChecklist,
  } = useMaintenance();
  const { machines } = useMachines();
  const { spareParts, refreshSpareParts, refreshTransactions } = useInventory();
  const { activeRole, user, hasPermission } = useAuth();

  // Scope standalone/new-cycle sheet state by cycleSlotKey so switching between cycles
  // (e.g. Dec 2026 -> Mar 2027) always starts with a fresh blank sheet and that cycle's exact date/month.
  const cycleSlotKey = newCycleParam
    ? `cycle|${cycleMachineIdParam}|${cycleSubMachineIdParam || cycleSubMachineNameParam}|${cycleFrequencyParam}|${cycleDueDateParam}`
    : 'standalone';
  const [standaloneSheetsBySlot, setStandaloneSheetsBySlot] = useState({});
  const standaloneSheet = standaloneSheetsBySlot[cycleSlotKey] || {
    ...EMPTY_PM_SHEET,
    dateOfInsp: cycleDueDateParam || '',
    startTime: cycleScheduledTimeParam || '',
    month: getMonthCodeFromDate(cycleDueDateParam),
  };
  const setStandaloneSheet = (updater) => {
    setStandaloneSheetsBySlot((prev) => {
      const current = prev[cycleSlotKey] || {
        ...EMPTY_PM_SHEET,
        dateOfInsp: cycleDueDateParam || '',
        startTime: cycleScheduledTimeParam || '',
        month: getMonthCodeFromDate(cycleDueDateParam),
      };
      const nextVal = typeof updater === 'function' ? updater(current) : updater;
      return {
        ...prev,
        [cycleSlotKey]: nextVal,
      };
    });
  };
  const [actionBanner, setActionBanner] = useState(null);
  const [validationError, setValidationError] = useState('');
  const [endTimeError, setEndTimeError] = useState(false);
  const endTimeInputRef = useRef(null);
  const [revisionEditsByPm, setRevisionEditsByPm] = useState({});
  const [sparePartsEditsByKey, setSparePartsEditsByKey] = useState({});
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const [isSubmittingPm, setIsSubmittingPm] = useState(false);
  const isSubmittingPmRef = useRef(false);
  const [submittedCycleSlots, setSubmittedCycleSlots] = useState({});
  const [isAdminCloseConfirmOpen, setIsAdminCloseConfirmOpen] = useState(false);
  const [engineerRemarksByPm, setEngineerRemarksByPm] = useState({});
  const [fetchedMachinesByKey, setFetchedMachinesByKey] = useState({});

  useEffect(() => {
    if (!pmIdParam) return undefined;
    let active = true;
    fetchPmById(pmIdParam).catch((err) => {
      if (active) {
        setValidationError(
          extractPmApiError(err, 'Unable to load PM checksheet from server.')
        );
      }
    });
    return () => {
      active = false;
    };
  }, [pmIdParam, fetchPmById]);
  const [adminRemarksByPm, setAdminRemarksByPm] = useState({});

  // Match existing record by pmId, OR for newCycle=1 check if a live record already exists for this exact period
  const targetCycleIdentityKey =
    !pmIdParam && newCycleParam && cycleMachineIdParam && cycleDueDateParam
      ? buildChecksheetIdentityKey({
          machineId: cycleMachineIdParam,
          subMachineId: cycleSubMachineIdParam || null,
          auxiliaryType: cycleSubMachineNameParam || '',
          frequency: cycleFrequencyParam || 'Quarterly',
          date: cycleDueDateParam,
        })
      : '';

  const pmRecord = pmIdParam
    ? pmChecklists.find((c) => c.pmId === pmIdParam) || null
    : targetCycleIdentityKey
      ? pmChecklists.find((c) => {
          const candKey = buildChecksheetIdentityKey({
            machineId: c.machineId,
            subMachineId: c.sub_machine_id ?? c.subMachineId ?? null,
            auxiliaryType: c.sub_machine_name || c.subMachineName || '',
            frequency: c.frequency,
            date: c.startDate || c.scheduledDate || c.inspectionDate || '',
          });
          return Boolean(candKey) && candKey === targetCycleIdentityKey;
        }) || null
      : null;
  const isNewCyclePm = Boolean(!pmRecord && newCycleParam && cycleMachineIdParam);
  const isScheduledPm = Boolean(pmRecord);

  const parsedFromNo = parseMachineNoParts(pmRecord?.pmSheetData?.machineNo);
  const resolvedMachineId = String(
    pmRecord?.machineId ??
      pmRecord?.machine_id ??
      (isNewCyclePm ? cycleMachineIdParam : '') ??
      parsedFromNo.id ??
      ''
  ).trim();
  const resolvedMachineName = String(
    pmRecord?.machineName || parsedFromNo.name || ''
  ).trim();
  const machineLookupKey = resolvedMachineId || resolvedMachineName;

  const matchedFromContext = findMatchedMachineRecord(
    pmRecord || (isNewCyclePm ? { machineId: cycleMachineIdParam } : null),
    machines
  );
  const matchedMachine =
    matchedFromContext ||
    (machineLookupKey ? fetchedMachinesByKey[machineLookupKey] || null : null);

  // Live API fallback: if Model isn't yet present on pmRecord or in MachineContext list,
  // fetch the exact machine directly via GET /api/machines/{id} (or search /api/machines)
  useEffect(() => {
    if (!isScheduledPm || !machineLookupKey) return undefined;
    const alreadyHasModel = Boolean(
      extractMachineModel(pmRecord, matchedMachine)
    );
    if (alreadyHasModel) return undefined;

    let active = true;
    const resolveMachineFromApi = async () => {
      try {
        let found = null;
        if (resolvedMachineId) {
          try {
            found = await machineService.fetchMachineById(resolvedMachineId);
          } catch {
            // Fall through to search lookup
          }
        }
        if (!found && (resolvedMachineName || resolvedMachineId)) {
          const { machines: searchResults } = await machineService.fetchMachines(
            {
              search: resolvedMachineName || resolvedMachineId,
              page_size: 50,
            }
          );
          found = findMatchedMachineRecord(pmRecord, searchResults);
        }
        if (active && found) {
          setFetchedMachinesByKey((prev) => ({
            ...prev,
            [machineLookupKey]: found,
          }));
        }
      } catch {
        // Ignore if user role lacks machines.view_status permission
      }
    };

    resolveMachineFromApi();
    return () => {
      active = false;
    };
  }, [
    isScheduledPm,
    machineLookupKey,
    resolvedMachineId,
    resolvedMachineName,
    pmRecord,
    matchedMachine,
  ]);

  const normRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  // Step 2: Assigned Technician fills & submits PM checksheet
  const isTechnician = normRole === 'technician';
  // Step 4: Admin performs final approval & closure
  const isAdmin =
    normRole === 'admin' ||
    (hasPermission('pm.review_checklist') && hasPermission('pm.approve_checklist'));
  // Step 3: Engineer reviews submitted PM checksheet (Pass / Fail)
  const isEngineer = normRole === 'engineer';

  const activeFrequency = isScheduledPm
    ? pmRecord.frequency || ''
    : isNewCyclePm
      ? cycleFrequencyParam || 'Quarterly'
      : '';

  // Active fillable date window from scheduled/start date across Quarterly / Half-Yearly / Yearly
  const pmFillWindow = getFillableDateWindow(
    pmRecord || (isNewCyclePm ? { startDate: cycleDueDateParam, scheduledDate: cycleDueDateParam } : null),
    activeFrequency
  );
  const todayIso = (() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  })();
  const isWithinFillWindow = isIsoDateInFillWindow(todayIso, pmFillWindow);

  // Past & Today (scheduledDate <= today) are fillable; strictly Future (scheduledDate > today) are locked.
  const isFutureScheduledPm =
    (isScheduledPm || isNewCyclePm) &&
    pmFillWindow.hasWindow &&
    !isWithinFillWindow;

  const isOptimisticallySubmitted = Boolean(
    submittedCycleSlots[pmRecord?.pmId || cycleSlotKey]
  );

  const isTechnicianEditable =
    !isOptimisticallySubmitted &&
    ((isScheduledPm &&
      isTechnician &&
      TECHNICIAN_EDITABLE_STATUSES.includes(pmRecord.status)) ||
      (isNewCyclePm && isTechnician)) &&
    isWithinFillWindow;

  const isEditable =
    isScheduledPm || isNewCyclePm ? isTechnicianEditable : isTechnician;

  const sheet = isScheduledPm
    ? buildSheetFromPmRecord(pmRecord, matchedMachine)
    : isNewCyclePm
      ? {
          ...standaloneSheet,
          machineNo:
            standaloneSheet.machineNo ||
            (matchedMachine
              ? `${matchedMachine.id}${matchedMachine.name ? ` (${matchedMachine.name})` : ''}`
              : cycleMachineIdParam),
          model: standaloneSheet.model || extractMachineModel(null, matchedMachine),
          dateOfInsp: standaloneSheet.dateOfInsp || cycleDueDateParam || '',
          startTime: standaloneSheet.startTime || cycleScheduledTimeParam || '',
          month: standaloneSheet.month || getMonthCodeFromDate(cycleDueDateParam),
        }
      : standaloneSheet;

  const resolvedSubMachineName =
    pmRecord?.sub_machine_name ||
    pmRecord?.subMachineName ||
    (isNewCyclePm ? cycleSubMachineNameParam : '') ||
    '';
  const resolvedSubCategory =
    pmRecord?.sub_category ||
    pmRecord?.subCategory ||
    (isNewCyclePm ? cycleSubCategoryParam : '') ||
    '';
  const isHrtcItemsOnly =
    !resolvedSubMachineName &&
    Array.isArray(pmRecord?.items) &&
    pmRecord.items.length > 0 &&
    pmRecord.items.every(
      (it) => String(it?.area || '').trim().toUpperCase() === 'HRTC'
    );
  const auxiliaryAreaGroup =
    isMtcEquipment(
      resolvedSubMachineName,
      resolvedSubCategory,
      pmRecord?.machineName,
      pmRecord?.machine_name
    )
      ? 'mtc'
      : isHrtcEquipment(
            resolvedSubMachineName,
            resolvedSubCategory,
            pmRecord?.machineName,
            pmRecord?.machine_name
          ) || isHrtcItemsOnly
        ? 'hrtc'
        : isRobotEquipment(
              resolvedSubMachineName,
              resolvedSubCategory,
              pmRecord?.machineName,
              pmRecord?.machine_name
            )
          ? 'robot'
          : isHopperDryerEquipment(
                resolvedSubMachineName,
                resolvedSubCategory,
                pmRecord?.machineName,
                pmRecord?.machine_name
              ) ||
              isTwinLoaderEquipment(
                resolvedSubMachineName,
                resolvedSubCategory,
                pmRecord?.machineName,
                pmRecord?.machine_name
              )
            ? 'matl'
            : null;
  const displayedAuxName =
    resolvedSubMachineName || (isHrtcItemsOnly ? 'HRTC' : '');

  const isAuxiliaryChecksheet = Boolean(
    auxiliaryAreaGroup || resolvedSubMachineName || isHrtcItemsOnly
  );
  const visibleRows = getPmChecksheetRowsForFrequency(activeFrequency, {
    areaGroup: auxiliaryAreaGroup,
    immOnly: !isAuxiliaryChecksheet,
  });
  const areaStartsByRow = buildAreaStartsByRow(visibleRows);
  const hasHrtcRows = visibleRows.some((r) => r.areaGroup === 'hrtc');

  const detectedNgRows =
    isScheduledPm || isNewCyclePm ? detectNgRowsFromSheet(sheet, visibleRows) : [];
  const effectiveIsFail = detectedNgRows.length > 0;

  const existingFailedItems = pmRecord
    ? pmRecord.checklistItems.filter((i) => i.result === 'Fail')
    : [];

  const canEngineerReview =
    isScheduledPm &&
    isEngineer &&
    pmRecord.status === 'Submitted for Engineer Review';

  // Auto-populate Checked By & Verified By from live API record or acting session user
  const displayedCheckedBy =
    sheet.checkedBy ||
    pmRecord?.checked_by ||
    pmRecord?.submitted_by_user?.full_name ||
    (pmRecord?.submittedBy && pmRecord.submittedBy !== 'All Technicians'
      ? pmRecord.submittedBy
      : '') ||
    (isTechnicianEditable
      ? user?.fullName || user?.full_name || user?.name || user?.username || ''
      : '');

  const displayedVerifiedBy =
    sheet.verifiedBy ||
    pmRecord?.verified_by ||
    pmRecord?.reviewed_by_user?.full_name ||
    pmRecord?.reviewedBy ||
    pmRecord?.approved_by_user?.full_name ||
    pmRecord?.closedBy ||
    (canEngineerReview || (isAdmin && pmRecord?.status === 'Pending Admin Approval')
      ? user?.fullName || user?.full_name || user?.name || user?.username || ''
      : '');

  // Hydrate Revision Details from live API response if provided, otherwise baseline STD/MNT/F06 rows
  const apiRevisionRows = (() => {
    const rawRevs =
      pmRecord?.revisionDetails?.length > 0
        ? pmRecord.revisionDetails
        : pmRecord?.revision_details ||
        pmRecord?.revision_history ||
        pmRecord?.revisions ||
        pmRecord?.revision_rows;
    if (Array.isArray(rawRevs) && rawRevs.length > 0) {
      const normalized = rawRevs
        .map((r, idx) => ({
          revNo: String(r?.rev_no ?? r?.revNo ?? r?.s_no ?? idx + 1),
          detail: String(
            r?.revision_detail ?? r?.detail ?? r?.description ?? ''
          ),
          revDate: String(
            r?.rev_date ?? r?.revDate ?? r?.revision_date ?? ''
          ),
        }))
        .filter((r) => r.revNo || r.detail || r.revDate);
      if (normalized.length > 0) return normalized;
    }
    return [
      { revNo: '', detail: '', revDate: '' },
      { revNo: '', detail: '', revDate: '' },
      { revNo: '', detail: '', revDate: '' },
    ];
  })();

  const revSlotKey = pmRecord?.pmId || 'standalone';
  const currentRevisionRows = revisionEditsByPm[revSlotKey] || apiRevisionRows;

  const updateRevisionRows = (updater) => {
    setRevisionEditsByPm((prev) => {
      const base = prev[revSlotKey] || apiRevisionRows;
      return {
        ...prev,
        [revSlotKey]: updater(base),
      };
    });
  };

  const handleRevisionFieldChange = (rowIdx, field, value) => {
    updateRevisionRows((rows) =>
      rows.map((r, idx) => (idx === rowIdx ? { ...r, [field]: value } : r))
    );
  };

  const handleAddRevisionRow = () => {
    updateRevisionRows((rows) => [
      ...rows,
      {
        revNo: String(rows.length + 1),
        detail: '',
        revDate: '',
      },
    ]);
  };

  const handleRemoveRevisionRow = (rowIdx) => {
    updateRevisionRows((rows) => rows.filter((_, idx) => idx !== rowIdx));
  };

  const clearLocalRevisionEdits = () => {
    setRevisionEditsByPm((prev) => {
      if (!prev[revSlotKey]) return prev;
      const next = { ...prev };
      delete next[revSlotKey];
      return next;
    });
  };

  const displayedInspectedBy = canEngineerReview
    ? user?.fullName || user?.name || sheet.inspectedBy || ''
    : pmRecord?.reviewedBy || pmRecord?.verified_by || sheet.inspectedBy || '';

  const canAdminClose =
    isScheduledPm &&
    isAdmin &&
    (pmRecord.status === 'Pending Admin Approval' ||
      pmRecord.status === 'Failed / Pending Admin Review' ||
      (pmRecord.status === 'Submitted for Engineer Review' &&
        pmRecord.rejectedByRole === 'Admin'));

  const showAdminReviewSection =
    isScheduledPm &&
    (isAdmin || isEngineer || isTechnician) &&
    (pmRecord.status === 'Pending Admin Approval' ||
      pmRecord.status === 'Failed / Pending Admin Review' ||
      pmRecord.status === 'Rejected by Admin' ||
      (pmRecord.status === 'Submitted for Engineer Review' &&
        pmRecord.rejectedByRole === 'Admin') ||
      pmRecord.status === 'Closed');

  const currentEngineerRemarks = pmRecord
    ? engineerRemarksByPm[pmRecord.pmId] ?? pmRecord.engineerRemarks ?? ''
    : '';

  const currentAdminRemarks = pmRecord
    ? adminRemarksByPm[pmRecord.pmId] ?? pmRecord.adminRemarks ?? ''
    : '';

  const persistScheduledSheet = (updater) => {
    if (!pmRecord || !isTechnicianEditable) return;
    setValidationError('');
    updatePmChecklist(pmRecord.pmId, (c) => {
      const current = buildSheetFromPmRecord(c, matchedMachine);
      const nextSheet = updater(current);
      return {
        ...c,
        status: c.status === 'Scheduled' ? 'In Progress' : c.status,
        inspectionDate: nextSheet.dateOfInsp || c.inspectionDate,
        finalRemarks: nextSheet.otherAbnormalities,
        pmSheetData: nextSheet,
      };
    });
  };

  const setField = (key, value) => {
    if (!isEditable) return;
    if (isScheduledPm) {
      persistScheduledSheet((prev) => ({ ...prev, [key]: value }));
      return;
    }
    setStandaloneSheet((prev) => ({ ...prev, [key]: value }));
  };

  const setCellValue = (cellKey, value) => {
    if (!isEditable) return;
    if (isScheduledPm) {
      persistScheduledSheet((prev) => ({
        ...prev,
        cells: {
          ...prev.cells,
          [cellKey]: value,
        },
      }));
      return;
    }
    setStandaloneSheet((prev) => ({
      ...prev,
      cells: {
        ...prev.cells,
        [cellKey]: value,
      },
    }));
  };

  const handleMtcHeaterChange = (section, field, value) => {
    if (!isEditable) return;
    const applyUpdate = (prev) => {
      const nextCells = {
        ...prev.cells,
        [`41-${section}-${field}`]: value,
      };
      if (field === 'h1' || field === 'h2' || field === 'h3') {
        const raw1 = String(nextCells[`41-${section}-h1`] ?? '').trim();
        const raw2 = String(nextCells[`41-${section}-h2`] ?? '').trim();
        const raw3 = String(nextCells[`41-${section}-h3`] ?? '').trim();
        if (raw1 !== '' && raw2 !== '' && raw3 !== '') {
          const n1 = Number(raw1);
          const n2 = Number(raw2);
          const n3 = Number(raw3);
          if (Number.isFinite(n1) && Number.isFinite(n2) && Number.isFinite(n3)) {
            nextCells[`41-${section}-avg`] = ((n1 + n2 + n3) / 3).toFixed(2);
          }
        }
      }
      return {
        ...prev,
        cells: nextCells,
      };
    };

    if (isScheduledPm) {
      persistScheduledSheet(applyUpdate);
      return;
    }
    setStandaloneSheet(applyUpdate);
  };

  const handleClearSheet = () => {
    if (!isEditable) return;
    if (isScheduledPm) {
      persistScheduledSheet(() =>
        buildSheetFromPmRecord({ ...pmRecord, pmSheetData: null, finalRemarks: '' }, matchedMachine)
      );
      setValidationError('');
      return;
    }
    setStandaloneSheet(EMPTY_PM_SHEET);
  };

  const { notify } = useNotifications();

  const ensureNewCyclePmRecord = async () => {
    if (pmRecord?.pmId) return pmRecord;
    if (!isNewCyclePm) return null;

    // First re-check live backend PM records in case Admin/Engineer already created this cycle
    if (targetCycleIdentityKey && typeof refreshPmChecklists === 'function') {
      const latestList = await refreshPmChecklists().catch(() => []);
      const existingLive = (latestList || []).find((c) => {
        const candKey = buildChecksheetIdentityKey({
          machineId: c.machineId,
          subMachineId: c.sub_machine_id ?? c.subMachineId ?? null,
          auxiliaryType: c.sub_machine_name || c.subMachineName || '',
          frequency: c.frequency,
          date: c.startDate || c.scheduledDate || c.inspectionDate || '',
        });
        return Boolean(candKey) && candKey === targetCycleIdentityKey;
      });
      if (existingLive?.pmId) {
        return existingLive;
      }
    }

    const isVirtualHrtc =
      cycleSubMachineIdParam === 'virtual-hrtc' ||
      /\bhrtc\b|hot runner/i.test(`${cycleSubMachineNameParam} ${cycleSubCategoryParam}`);
    const freq = cycleFrequencyParam || 'Quarterly';
    const createdRes = await addPmTask({
      machineId: cycleMachineIdParam,
      subMachineId:
        !isVirtualHrtc && cycleSubMachineIdParam ? cycleSubMachineIdParam : null,
      model: extractMachineModel(null, matchedMachine) || '',
      scheduledDate: cycleDueDateParam,
      startDate: cycleDueDateParam,
      scheduledTime: sheet.startTime || cycleScheduledTimeParam || '10:00',
      frequency: freq,
      assigned_to: null,
      ...(isVirtualHrtc
        ? {
            items: getPmChecksheetRowsForFrequency(freq, {
              auxiliaryArea: 'hrtc',
            }).map((row) => ({
              s_no: String(row.sNo),
              area: 'HRTC',
              check_point: row.checkPoint || '',
              checking_method: row.checkingMethod || '',
              instrument_used: row.instrument || '',
              standard: row.standard || '',
              frequency: row.frequency || freq,
            })),
          }
        : {}),
    });
    if (!createdRes?.ok || !createdRes?.checklist?.pmId) {
      const rawErr = String(createdRes?.error || '');
      const isCreatorRoleRestriction =
        /only admin or maintenance engineer/i.test(rawErr) ||
        /permission/i.test(rawErr);
      setValidationError(
        isCreatorRoleRestriction
          ? `No server schedule record exists yet for this cycle (${cycleDueDateParam || freq} • ${freq} Maintenance). The backend restricts creating new cycle records (POST /api/pm) to Admin or Maintenance Engineer — please have an Admin/Engineer schedule this cycle or enable Technician cycle creation on the backend.`
          : rawErr || 'Unable to initialize PM checksheet for this cycle.'
      );
      return null;
    }
    return createdRes.checklist;
  };

  const sparePartsKey = pmRecord?.pmId || cycleSlotKey;
  const committedSpareParts =
    pmRecord?.sparePartsUsed || pmRecord?.pmSheetData?.sparePartsUsed || [];
  const currentSparePartsRows =
    sparePartsEditsByKey[sparePartsKey] ?? committedSpareParts;
  const handleSparePartsChange = (nextRows) => {
    setValidationError('');
    setSparePartsEditsByKey((prev) => ({
      ...prev,
      [sparePartsKey]: nextRows,
    }));
  };
  const clearLocalSparePartsEdits = () => {
    setSparePartsEditsByKey((prev) => {
      if (!prev[sparePartsKey]) return prev;
      const next = { ...prev };
      delete next[sparePartsKey];
      return next;
    });
  };

  const handleSaveDraft = async () => {
    if ((!isScheduledPm && !isNewCyclePm) || !isTechnicianEditable) return;
    setValidationError('');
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

    const targetRecord = await ensureNewCyclePmRecord();
    if (!targetRecord?.pmId) return;

    const res = await savePmDraft(
      targetRecord.pmId,
      {
        ...sheet,
        revisionDetails: currentRevisionRows,
        sparePartsUsed: normalizedSpareParts,
      },
      sheet.otherAbnormalities
    );
    if (!res?.ok) {
      setValidationError(res?.error || 'Unable to save PM draft to server.');
      return;
    }
    if (normalizedSpareParts.length > 0 || committedSpareParts.length > 0) {
      await Promise.allSettled([refreshSpareParts(), refreshTransactions()]);
    }
    if (!pmIdParam) {
      setSearchParams({ pmId: targetRecord.pmId }, { replace: true });
    }
    clearLocalRevisionEdits();
    clearLocalSparePartsEdits();
    setActionBanner({
      tone: 'blue',
      title: `Draft Saved (${targetRecord.pmId})`,
      message:
        res.message ||
        'Your PM Maintenance Checksheet entries have been saved to the server.',
    });
    notify({
      type: 'info',
      title: `PM Draft Saved (${targetRecord.pmId})`,
      message:
        res.message ||
        'Your PM Maintenance Checksheet entries have been saved as Draft.',
      route: `/machines/pm-checksheet?pmId=${encodeURIComponent(targetRecord.pmId)}`,
    });
  };

  const handleRequestSubmit = () => {
    if ((!isScheduledPm && !isNewCyclePm) || !isTechnicianEditable) return;
    if (!String(sheet.endTime || '').trim()) {
      setEndTimeError(true);
      setValidationError(
        'Please enter End Time before submitting the checksheet.'
      );
      if (endTimeInputRef.current) {
        endTimeInputRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        endTimeInputRef.current.focus();
      }
      return;
    }
    setEndTimeError(false);
    setValidationError('');
    setIsSubmitConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (
      (!isScheduledPm && !isNewCyclePm) ||
      !isTechnicianEditable ||
      isSubmittingPmRef.current
    ) {
      return;
    }
    if (!String(sheet.endTime || '').trim()) {
      setIsSubmitConfirmOpen(false);
      setEndTimeError(true);
      setValidationError(
        'Please enter End Time before submitting the checksheet.'
      );
      if (endTimeInputRef.current) {
        endTimeInputRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        endTimeInputRef.current.focus();
      }
      return;
    }

    isSubmittingPmRef.current = true;
    setIsSubmittingPm(true);
    setValidationError('');

    const {
      error: spareError,
      normalized: normalizedSpareParts,
    } = validateAndComputeSparePartsDelta(
      currentSparePartsRows,
      committedSpareParts,
      spareParts
    );
    if (spareError) {
      isSubmittingPmRef.current = false;
      setIsSubmittingPm(false);
      setIsSubmitConfirmOpen(false);
      setValidationError(spareError);
      return;
    }

    try {
      const targetRecord = await ensureNewCyclePmRecord();
      if (!targetRecord?.pmId) {
        return;
      }

      let submissionItems = (targetRecord.checklistItems || []).map((item) => ({
        ...item,
        result: 'Pass',
      }));

      if (effectiveIsFail) {
        if (detectedNgRows.length > 0) {
          submissionItems = detectedNgRows;
        } else {
          submissionItems = [
            {
              id: 'pm-sheet-failure',
              task: 'PM Checksheet Abnormality Reported',
              result: 'Fail',
              paramLabel: 'Checksheet Judgement',
              paramValue: 'X (Not OK)',
              remarks:
                sheet.otherAbnormalities.trim() ||
                'Abnormality reported on PM Maintenance Checksheet.',
            },
          ];
        }
      }

      const result = await submitPmChecklist(
        targetRecord.pmId,
        user?.fullName || user?.name,
        {
          hasFailures: effectiveIsFail,
          checklistItems: submissionItems,
          finalRemarks:
            sheet.otherAbnormalities.trim() ||
            (effectiveIsFail
              ? 'PM Checksheet submitted with failed checkpoint(s) for review.'
              : 'All PM Maintenance Checksheet points verified OK.'),
          inspectionDate:
            sheet.dateOfInsp || targetRecord.scheduledDate || cycleDueDateParam,
          pmSheetData: {
            ...sheet,
            revisionDetails: currentRevisionRows,
            sparePartsUsed: normalizedSpareParts,
          },
        }
      );

      if (!result) return;
      if (normalizedSpareParts.length > 0 || committedSpareParts.length > 0) {
        await Promise.allSettled([refreshSpareParts(), refreshTransactions()]);
      }
      setSubmittedCycleSlots((prev) => ({
        ...prev,
        [cycleSlotKey]: true,
        [targetRecord.pmId]: true,
      }));
      if (!pmIdParam) {
        setSearchParams({ pmId: targetRecord.pmId }, { replace: true });
      }
      clearLocalRevisionEdits();
      clearLocalSparePartsEdits();

      setActionBanner({
        tone: result.hasFailures ? 'orange' : 'blue',
        title: `${targetRecord.pmId} Submitted for Engineer Review`,
        message:
          result.message ||
          (result.hasFailures
            ? `${result.failedCount} failed checkpoint${result.failedCount > 1 ? 's' : ''} detected. Routed to Engineer Review before Admin Final Approval.`
            : 'PM Maintenance Checksheet submitted for mandatory Engineer Review before Admin Final Approval.'),
      });
      notify({
        type: result.hasFailures ? 'warning' : 'info',
        title: 'PM Checksheet Submitted for Engineer Review',
        message: `${targetRecord.pmId} (${targetRecord.machineId}) submitted and awaiting Engineer review.`,
        roles: ['Engineer', 'Technician'],
        route: `/machines/pm-checksheet?pmId=${encodeURIComponent(targetRecord.pmId)}`,
      });
    } catch (err) {
      setValidationError(
        extractPmApiError(err, 'Unable to submit PM checksheet to server.')
      );
    } finally {
      isSubmittingPmRef.current = false;
      setIsSubmittingPm(false);
      setIsSubmitConfirmOpen(false);
    }
  };

  const handleEngineerDecision = async (decision) => {
    if (!canEngineerReview || !pmRecord) return;
    if (decision === 'reject') {
      const res = await rejectPmChecklist(
        pmRecord.pmId,
        'Engineer',
        currentEngineerRemarks,
        user?.fullName || user?.name || 'Engineer',
        currentRevisionRows
      );
      if (!res?.ok) {
        setValidationError(res?.error || 'Unable to reject PM checksheet.');
        return;
      }
      clearLocalRevisionEdits();
      setValidationError('');
      setActionBanner({
        tone: 'red',
        title: `${pmRecord.pmId} Rejected by Engineer`,
        message:
          res.message ||
          'Checksheet rejected by Engineer. The Technician can now re-fill and re-submit it for Engineer review.',
      });
      notify({
        type: 'warning',
        title: 'PM Checksheet Rejected by Engineer',
        message: `${pmRecord.pmId} (${pmRecord.machineId}) rejected by Engineer and reopened for Technician re-submission.`,
        roles: ['Technician', 'Engineer'],
        route: `/machines/pm-checksheet?pmId=${encodeURIComponent(pmRecord.pmId)}`,
      });
      return;
    }

    const res = await engineerReviewPmChecklist(
      pmRecord.pmId,
      decision,
      currentEngineerRemarks,
      user?.fullName || user?.name || 'Engineer',
      sheet.model,
      currentRevisionRows
    );
    if (!res?.ok) {
      setValidationError(res?.error || 'Unable to complete Engineer review.');
      return;
    }
    clearLocalRevisionEdits();
    setValidationError('');
    setActionBanner({
      tone: 'blue',
      title: `${pmRecord.pmId} Engineer Reviewed — Pending Admin Approval`,
      message:
        res.message ||
        'Engineer review completed. This PM checksheet is now awaiting Admin final approval and closure.',
    });
    notify({
      type: 'info',
      title: 'PM Ready for Admin Final Approval',
      message: `${pmRecord.pmId} (${pmRecord.machineId}) reviewed by Engineer and pending Admin approval.`,
      roles: ['Admin', 'Engineer'],
      route: `/machines/pm-checksheet?pmId=${encodeURIComponent(pmRecord.pmId)}`,
    });
  };

  const handleAdminReject = async () => {
    if (!canAdminClose || !pmRecord) return;
    const res = await rejectPmChecklist(
      pmRecord.pmId,
      'Admin',
      currentAdminRemarks,
      user?.fullName || user?.name || 'Admin',
      currentRevisionRows
    );
    if (!res?.ok) {
      setValidationError(res?.error || 'Unable to reject PM checksheet.');
      return;
    }
    clearLocalRevisionEdits();
    setValidationError('');
    setActionBanner({
      tone: 'red',
      title: `${pmRecord.pmId} Rejected by Admin`,
      message:
        res.message ||
        'Checksheet rejected by Admin. The Technician can now re-fill and re-submit it for Admin re-review.',
    });
    notify({
      type: 'warning',
      title: 'PM Checksheet Rejected by Admin',
      message: `${pmRecord.pmId} (${pmRecord.machineId}) rejected by Admin and reopened for Technician re-submission.`,
      roles: ['Admin', 'Engineer', 'Technician'],
      route: `/machines/pm-checksheet?pmId=${encodeURIComponent(pmRecord.pmId)}`,
    });
  };

  const handleConfirmAdminClose = async () => {
    if (!canAdminClose || !pmRecord) return;
    const res = await adminApproveClosePmChecklist(
      pmRecord.pmId,
      currentAdminRemarks,
      user?.fullName || user?.name || 'Admin',
      currentRevisionRows
    );
    setIsAdminCloseConfirmOpen(false);
    if (!res?.ok) {
      setValidationError(
        res?.error || 'Unable to approve and close PM checksheet.'
      );
      return;
    }
    clearLocalRevisionEdits();
    setActionBanner({
      tone: 'green',
      title: `${pmRecord.pmId} Approved & Closed by Admin`,
      message:
        res.message ||
        'Admin final approval remarks and closure timestamp have been saved. This PM record is now closed and read-only.',
    });
    notify({
      type: 'success',
      title: 'PM Approved & Closed',
      message: `${pmRecord.pmId} final approval completed and closed by Admin.`,
      roles: ['Admin', 'Engineer', 'Technician'],
      route: '/maintenance/history?tab=pm',
    });
  };

  const renderStackedArea = (groupKey, rowSpan) => {
    const lines = PM_AREA_LABELS[groupKey] || [];
    return (
      <td
        rowSpan={rowSpan}
        className="border border-[#1e293b] px-0.5 py-1.5 text-center align-middle font-semibold text-[10px] leading-[1.15] bg-white"
      >
        <div className="flex flex-col items-center justify-center">
          {lines.map((line, idx) =>
            line === '' ? (
              <div key={idx} className="h-1.5" />
            ) : (
              <span key={idx}>{line}</span>
            )
          )}
        </div>
      </td>
    );
  };

  const renderRowNumber = (row) => {
    if (!row.onlinePoint) {
      return row.no;
    }

    return (
      <span className="inline-flex items-center justify-center w-6 h-5 rounded-full border border-[#3b82f6] text-[#000000]">
        {row.no}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Missing PM Record Guard (when opened with an unknown pmId) */}
      {pmIdParam && !pmRecord && (
        <div className="p-4 rounded-2xl bg-[#fff4e5] border border-[#fed7aa] text-[#9a3412] text-xs font-bold flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#ea580c] shrink-0" />
            <span>
              Scheduled PM record <strong>{pmIdParam}</strong> was not found. Showing blank PM Checksheet.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/pm/calendar')}
            className="px-3 py-1.5 rounded-xl bg-white border border-[#fed7aa] text-[#9a3412] hover:bg-[#ffedd5] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to PM Calendar</span>
          </button>
        </div>
      )}

      {/* Unified Maintenance Checksheet Header (shared across all 6 frequencies) */}
      {isScheduledPm || isNewCyclePm ? (
        <MaintenanceChecksheetHeader
          backLabel={
            searchParams.get('from') === 'history'
              ? 'PM History'
              : 'PM Schedule'
          }
          onBack={() =>
            navigate(
              searchParams.get('from') === 'history'
                ? '/maintenance/history'
                : '/pm/calendar'
            )
          }
          recordCode={pmRecord?.pmId || 'New Cycle'}
          status={pmRecord?.status || 'Scheduled'}
          statusVariant={
            CHECKLIST_STATUS_VARIANTS[pmRecord?.status || 'Scheduled'] || 'blue'
          }
          machineId={pmRecord?.machineId || cycleMachineIdParam}
          machineName={
            displayedAuxName
              ? `${pmRecord?.machineName || matchedMachine?.name || cycleMachineIdParam} — ${displayedAuxName}`
              : pmRecord?.machineName || matchedMachine?.name || cycleMachineIdParam
          }
          frequency={pmRecord?.frequency || activeFrequency}
          scheduledDate={pmRecord?.scheduledDate || cycleDueDateParam}
          checkpointCount={visibleRows.length}
          assignedTechnician={pmRecord?.assignedTechnician || 'All Technicians'}
          isEditable={isTechnicianEditable}
          isSubmitting={isSubmittingPm}
          onClear={handleClearSheet}
          onSaveDraft={handleSaveDraft}
          onSubmit={handleRequestSubmit}
        />
      ) : (
        /* Standalone Action Controls (Machine Management -> PM Checksheet) */
        <div className="flex items-center justify-end gap-2 print:hidden">
          {isEditable ? (
            <button
              type="button"
              onClick={handleClearSheet}
              className="h-9 px-3.5 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Sheet</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f1f5f9] text-[#475569] text-xs font-bold">
              <LockIcon className="w-3.5 h-3.5" />
              <span>Read-Only</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Checksheet</span>
          </button>
        </div>
      )}

      {/* Future-Dated Schedule Lock Banner */}
      {isFutureScheduledPm && isTechnician && (
        <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#cbd5e1] text-xs text-[#334155] flex items-center gap-2.5 print:hidden">
          <LockIcon className="w-4 h-4 text-[#64748b] shrink-0" />
          <p className="font-semibold">
            Future-dated schedule ({pmFillWindow.startIso}) is read-only and cannot be filled before its scheduled date.
          </p>
        </div>
      )}

      {/* Action Feedback & Validation Banners */}
      {isScheduledPm &&
        (pmRecord.status === 'Rejected' ||
          pmRecord.status === 'Rejected by Engineer' ||
          pmRecord.status === 'Rejected by Admin') && (
          <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-xs text-[#991b1b] space-y-1 print:hidden">
            <p className="font-extrabold">
              PM Checksheet Rejected — Re-fill &amp; Re-submit Required
            </p>
            <p className="font-medium">
              {pmRecord.rejectionReason ||
                pmRecord.adminRemarks ||
                pmRecord.engineerRemarks ||
                'Please review, update the checksheet, and re-submit.'}
            </p>
          </div>
        )}

      {actionBanner && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-start gap-3 print:hidden ${actionBanner.tone === 'green'
            ? 'bg-[#e8f8ef] border-[#bbf7d0] text-[#15803d]'
            : actionBanner.tone === 'red'
              ? 'bg-[#feeceb] border-[#fecaca] text-[#b91c1c]'
              : 'bg-[#eef4ff] border-[#bfdbfe] text-[#0c1bd6]'
            }`}
        >
          {actionBanner.tone === 'red' ? (
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-extrabold">{actionBanner.title}</p>
            <p className="mt-0.5 font-medium">{actionBanner.message}</p>
          </div>
        </div>
      )}

      {validationError && (
        <div className="p-4 rounded-2xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center gap-2.5 print:hidden">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Exact Printable PM Checksheet Document (Unified 14-Column Excel Table) */}
      <section className="bg-white rounded-2xl border border-[#e8eef5] shadow-[0_1px_3px_rgba(15,23,42,0.03)] p-4 sm:p-5 overflow-x-auto">
        <div className="inline-block min-w-full align-top">
          <fieldset
            disabled={!isEditable}
            className="w-full min-w-[1328px] text-[#000000] select-none border-0 p-0 m-0"
          >
          {/* Unified Header, Machine Info, Main Checksheet & Footer Table */}
          <table className="w-full min-w-[1328px] table-auto border-collapse border border-[#1e293b] text-[10.5px]">
            <colgroup>
              <col className="w-10" />
              <col className="w-9" />
              <col className="w-44" />
              <col className="w-56" />
              <col className="w-32" />
              <col className="w-44" />
              <col className="w-9" />
              <col className="w-12" />
              <col className="w-12" />
              <col className="w-12" />
              <col className="w-12" />
              <col className="w-12" />
              <col className="w-36" />
              <col className="w-32" />
            </colgroup>
            <thead>
              {/* Row 1: Company Logo, Company Name & Document Control */}
              <tr className="bg-white text-[#000000]">
                <td
                  colSpan={2}
                  className="border border-[#1e293b] p-1.5 text-center align-middle bg-white"
                >
                  <img
                    src={loginLogo}
                    alt="Sanko Gosei"
                    className="w-10 h-10 object-contain mx-auto mix-blend-multiply"
                  />
                </td>
                <td
                  colSpan={10}
                  className="border border-[#1e293b] px-4 py-2 text-center align-middle"
                >
                  <h2 className="text-base font-extrabold tracking-wide text-[#000000]">
                    {PM_CHECKSHEET_META.companyName}
                  </h2>
                </td>
                <td
                  colSpan={2}
                  className="border border-[#1e293b] px-2.5 py-1 text-[10.5px] font-medium leading-snug align-middle"
                >
                  <div>Doc. No.- {PM_CHECKSHEET_META.docNo}</div>
                  <div>Rev. No.-{PM_CHECKSHEET_META.revNo}</div>
                  <div>Rev. Date -{PM_CHECKSHEET_META.revDate}</div>
                </td>
              </tr>

              {/* Row 2: Document Subtitle */}
              <tr className="bg-white text-[#000000]">
                <td
                  colSpan={14}
                  className="border border-[#1e293b] px-2 py-1 text-center text-[11px] font-medium"
                >
                  {PM_CHECKSHEET_META.subtitle}
                </td>
              </tr>

              <tr className="bg-white text-[#000000]">
                <td colSpan={3} className="border border-[#1e293b] p-0">
                  <div className="flex h-7">
                    <div className="w-[116px] shrink-0 border-r border-[#1e293b] px-1.5 flex items-center justify-center font-bold">
                      MACHINE NO
                    </div>
                    <input
                      type="text"
                      readOnly={isScheduledPm}
                      value={sheet.machineNo}
                      onChange={(e) => setField('machineNo', e.target.value)}
                      aria-label="Machine No"
                      className="flex-1 min-w-0 h-full px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </div>
                </td>
                <td className="border border-[#1e293b] p-0">
                  <div className="flex items-center h-7 px-1.5 gap-1">
                    <span className="font-bold whitespace-nowrap">DATE OF INSP :</span>
                    <input
                      type="text"
                      value={sheet.dateOfInsp}
                      onChange={(e) => setField('dateOfInsp', e.target.value)}
                      aria-label="Date of Inspection"
                      className="flex-1 min-w-0 h-full bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </div>
                </td>
                <td className="border border-[#1e293b] px-1.5 py-1 font-bold text-left align-middle">
                  START TIME :
                </td>
                <td className="border border-[#1e293b] p-0">
                  <input
                    type="time"
                    value={sheet.startTime}
                    onChange={(e) => setField('startTime', e.target.value)}
                    aria-label="Start Time"
                    className="w-full h-7 px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                  />
                </td>
                <td
                  rowSpan={2}
                  className="border border-[#1e293b] px-0.5 py-0.5 text-center align-middle text-[8.5px] font-medium leading-[1.1]"
                >
                  <div>FRE</div>
                  <div>QUE</div>
                  <div>NCY</div>
                  <div>OF</div>
                  <div>INSP</div>
                </td>
                {PM_MONTHS_TOP.map((m) => (
                  <td
                    key={m}
                    onClick={() =>
                      setField('selectedMonth', sheet.selectedMonth === m ? '' : m)
                    }
                    className={`border border-[#1e293b] px-1 py-1 text-center align-middle font-medium transition-colors ${isEditable ? 'cursor-pointer' : ''
                      } ${sheet.selectedMonth === m
                        ? 'bg-[#eef4ff] font-bold text-[#0c1bd6]'
                        : isEditable
                          ? 'hover:bg-[#f8fafc]'
                          : ''
                      }`}
                  >
                    {m}
                  </td>
                ))}
                <td className="border border-[#1e293b] px-1 py-1 text-center align-middle font-medium text-[9.5px] whitespace-nowrap">
                  SYMBOL OF JUDGEMENT
                </td>
              </tr>

              <tr className="bg-white text-[#000000]">
                <td colSpan={3} className="border border-[#1e293b] p-0">
                  <div className="flex h-7">
                    <div className="w-[84px] shrink-0 border-r border-[#1e293b] px-1.5 flex items-center justify-center font-bold">
                      MODEL
                    </div>
                    <input
                      type="text"
                      readOnly={isScheduledPm}
                      value={sheet.model}
                      onChange={(e) => setField('model', e.target.value)}
                      aria-label="Model"
                      className="flex-1 min-w-0 h-full px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </div>
                </td>
                <td className="border border-[#1e293b] p-0">
                  <div className="flex items-center h-7 px-1.5 gap-1">
                    <span className="font-bold whitespace-nowrap">INSPECTED BY :</span>
                    <input
                      type="text"
                      readOnly
                      value={displayedInspectedBy}
                      aria-label="Inspected By"
                      placeholder="Auto-filled on Engineer review"
                      className="flex-1 min-w-0 h-full bg-transparent text-[10.5px] font-semibold text-black focus:outline-none"
                    />
                  </div>
                </td>
                <td className="border border-[#1e293b] px-1.5 py-1 font-bold text-left align-middle">
                  END TIME
                  {isTechnicianEditable && (
                    <span className="text-[#dc2626] ml-0.5">*</span>
                  )}
                </td>
                <td
                  className={`border border-[#1e293b] p-0 ${endTimeError ? 'bg-[#fef2f2]' : ''
                    }`}
                >
                  <input
                    ref={endTimeInputRef}
                    type="time"
                    required={isTechnicianEditable}
                    disabled={!isEditable}
                    value={sheet.endTime}
                    onChange={(e) => {
                      setField('endTime', e.target.value);
                      if (e.target.value.trim()) {
                        setEndTimeError(false);
                        setValidationError('');
                      }
                    }}
                    aria-label="End Time"
                    aria-invalid={endTimeError}
                    className={`w-full h-7 px-1.5 text-[10.5px] focus:outline-none ${endTimeError
                      ? 'bg-[#fef2f2] ring-2 ring-inset ring-[#dc2626] text-[#991b1b] font-semibold'
                      : 'bg-transparent focus:bg-[#f8fafc]'
                      }`}
                  />
                </td>
                {PM_MONTHS_BOTTOM.map((m) => (
                  <td
                    key={m}
                    onClick={() =>
                      setField('selectedMonth', sheet.selectedMonth === m ? '' : m)
                    }
                    className={`border border-[#1e293b] px-1 py-1 text-center align-middle font-medium transition-colors ${isEditable ? 'cursor-pointer' : ''
                      } ${sheet.selectedMonth === m
                        ? 'bg-[#eef4ff] font-bold text-[#0c1bd6]'
                        : isEditable
                          ? 'hover:bg-[#f8fafc]'
                          : ''
                      }`}
                  >
                    {m}
                  </td>
                ))}
                <td className="border border-[#1e293b] px-1 py-1 text-center align-middle font-medium text-[9.5px] whitespace-nowrap">
                  ✓ - OK&nbsp;&nbsp;&nbsp;X - Not OK
                </td>
              </tr>

              <tr className="bg-white text-center font-medium text-[#000000]">
                <th className="border border-[#1e293b] px-1 py-1.5">NO</th>
                <th className="border border-[#1e293b] px-0.5 py-1.5 text-[9.5px]">
                  AREA
                </th>
                <th className="border border-[#1e293b] px-1.5 py-1.5">CHECK POINT</th>
                <th className="border border-[#1e293b] px-1.5 py-1.5">PROCEDURE</th>
                <th className="border border-[#1e293b] px-1.5 py-1.5">
                  CHECKING METHOD
                </th>
                <th className="border border-[#1e293b] px-1.5 py-1.5">
                  SPECIFICATION
                </th>
                <th className="border border-[#1e293b] px-1 py-1.5">Freq</th>
                <th colSpan={4} className="border border-[#1e293b] px-1.5 py-1.5">
                  OBSERVATION Before PM
                </th>
                <th className="border border-[#1e293b] px-1 py-1.5">JUGE</th>
                <th className="border border-[#1e293b] px-1.5 py-1.5">
                  ACTION TAKEN (IF NG) &amp; After PM Corrective Value
                </th>
                <th className="border border-[#1e293b] px-1.5 py-1.5">DECISION</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr className="bg-white">
                  <td
                    colSpan={14}
                    className="border border-[#1e293b] px-4 py-6 text-center text-[#64748b] font-semibold"
                  >
                    No PM checklist points are configured for &ldquo;{activeFrequency}&rdquo; frequency.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const areaStart = areaStartsByRow[row.no];

                  // Special Row 8 with nested Heater (SSR NO) tables
                  if (row.isHeaterRow) {
                    return (
                      <Fragment key={row.no}>
                        <tr className="bg-white">
                          <td
                            rowSpan={2}
                            className="border border-[#1e293b] px-1 py-1 text-center align-middle font-medium"
                          >
                            {renderRowNumber(row)}
                          </td>
                          <td className="border border-[#1e293b] px-2 py-1.5 text-center leading-snug align-middle">
                            {row.checkpoint}
                          </td>
                          <td className="border border-[#1e293b] px-2 py-1.5 text-center leading-snug align-middle">
                            <div>{row.procedureTop}</div>
                            <div className="mt-0.5">
                              <span className="font-bold">{row.procedureSpecBold}</span>{' '}
                              {row.procedureSpecText}
                            </div>
                          </td>
                          <td
                            rowSpan={2}
                            className="border border-[#1e293b] px-1.5 py-1 text-center align-middle"
                          >
                            {row.method}
                          </td>
                          <td className="border border-[#1e293b] px-2 py-1.5 text-center leading-snug align-middle">
                            {row.specificationTop}
                          </td>
                          <td className="border border-[#1e293b] px-1 py-1 text-center align-middle font-medium">
                            {row.freq}
                          </td>
                          <td colSpan={4} className="border border-[#1e293b] p-0">
                            <input
                              type="text"
                              value={sheet.cells['8-top-obs'] || ''}
                              onChange={(e) => setCellValue('8-top-obs', e.target.value)}
                              aria-label="Row 8 top observation"
                              className="w-full h-14 px-1.5 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                            />
                          </td>
                          <td className="border border-[#1e293b] p-0 align-middle">
                            <TickCrossCell
                              disabled={!isEditable}
                              value={sheet.cells['8-top-juge'] || ''}
                              onChange={(val) => setCellValue('8-top-juge', val)}
                              ariaLabel="Row 8 top judgement"
                            />
                          </td>
                          <td className="border border-[#1e293b] p-0">
                            <input
                              type="text"
                              value={sheet.cells['8-top-action'] || ''}
                              onChange={(e) => setCellValue('8-top-action', e.target.value)}
                              aria-label="Row 8 top action"
                              className="w-full h-14 px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                            />
                          </td>
                          <td className="border border-[#1e293b] p-0 align-middle">
                            <TickCrossCell
                              disabled={!isEditable}
                              value={sheet.cells['8-top-decision'] || ''}
                              onChange={(val) => setCellValue('8-top-decision', val)}
                              ariaLabel="Row 8 top decision"
                            />
                          </td>
                        </tr>

                        {/* Row 8 Bottom: Heater SSR Sub-tables */}
                        <tr className="bg-white">
                          <td className="border border-[#1e293b] p-0 align-top">
                            <table className="w-full table-fixed border-collapse text-[10px]">
                              <colgroup>
                                <col className="w-12" />
                                <col />
                                <col className="w-9" />
                              </colgroup>
                              <thead>
                                <tr>
                                  <th
                                    colSpan={3}
                                    className="border-b border-[#1e293b] px-1 py-1 text-center font-bold leading-tight"
                                  >
                                    Heater (SSR NO) Specification
                                    <br />
                                    measured&nbsp;&nbsp;&nbsp;&nbsp;Judgement
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {PM_HEATER_SSR_LEFT.map((h, idx) => (
                                  <tr
                                    key={h.ssrNo}
                                    className={`h-5 ${idx < PM_HEATER_SSR_LEFT.length - 1
                                      ? 'border-b border-[#1e293b]'
                                      : ''
                                      }`}
                                  >
                                    <td className="px-1 py-0.5 text-left font-normal">
                                      {h.ssrNo}
                                    </td>
                                    <td
                                      className={`px-1 py-0.5 text-center ${idx < 2 ? 'border-r border-[#1e293b]' : ''
                                        }`}
                                    >
                                      {h.spec}
                                    </td>
                                    <td className="p-0">
                                      <input
                                        type="text"
                                        value={sheet.cells[`ssr-${h.ssrNo}`] || ''}
                                        onChange={(e) =>
                                          setCellValue(`ssr-${h.ssrNo}`, e.target.value)
                                        }
                                        aria-label={`${h.ssrNo} measured`}
                                        className="w-full h-5 px-0.5 bg-transparent text-center text-[10px] focus:outline-none focus:bg-[#f8fafc]"
                                      />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>

                          <td className="border border-[#1e293b] p-0 align-top">
                            <table className="w-full table-fixed border-collapse text-[10px]">
                              <colgroup>
                                <col className="w-12" />
                                <col className="w-24" />
                                <col />
                              </colgroup>
                              <thead>
                                <tr>
                                  <th
                                    colSpan={3}
                                    className="border-b border-[#1e293b] px-1 py-1 text-center font-bold leading-tight"
                                  >
                                    Heater (SSR NO) Specification
                                    <br />
                                    measured&nbsp;&nbsp;&nbsp;&nbsp;Judgement
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {PM_HEATER_SSR_RIGHT.map((h) => (
                                  <tr key={h.ssrNo} className="h-5 border-b border-[#1e293b]">
                                    <td className="px-1 py-0.5 text-left font-normal">
                                      {h.ssrNo}
                                    </td>
                                    <td className="px-1 py-0.5 text-center">{h.spec}</td>
                                    <td className="p-0">
                                      <input
                                        type="text"
                                        value={sheet.cells[`ssr-${h.ssrNo}`] || ''}
                                        onChange={(e) =>
                                          setCellValue(`ssr-${h.ssrNo}`, e.target.value)
                                        }
                                        aria-label={`${h.ssrNo} measured`}
                                        className="w-full h-5 px-1 bg-transparent text-center text-[10px] focus:outline-none focus:bg-[#f8fafc]"
                                      />
                                    </td>
                                  </tr>
                                ))}
                                <tr className="h-5">
                                  <td colSpan={3} className="p-0" />
                                </tr>
                              </tbody>
                            </table>
                          </td>

                          <td className="border border-[#1e293b] px-2 py-1.5 text-center leading-snug align-middle">
                            {row.specificationBottom}
                          </td>
                          <td className="border border-[#1e293b] px-1 py-1 text-center align-middle font-medium">
                            {row.freq}
                          </td>
                          <td colSpan={4} className="border border-[#1e293b] p-0">
                            <input
                              type="text"
                              value={sheet.cells['8-bot-obs'] || ''}
                              onChange={(e) => setCellValue('8-bot-obs', e.target.value)}
                              aria-label="Row 8 bottom observation"
                              className="w-full h-24 px-1.5 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                            />
                          </td>
                          <td className="border border-[#1e293b] p-0 align-middle">
                            <TickCrossCell
                              disabled={!isEditable}
                              value={sheet.cells['8-bot-juge'] || ''}
                              onChange={(val) => setCellValue('8-bot-juge', val)}
                              ariaLabel="Row 8 bottom judgement"
                            />
                          </td>
                          <td className="border border-[#1e293b] p-0">
                            <input
                              type="text"
                              value={sheet.cells['8-bot-action'] || ''}
                              onChange={(e) => setCellValue('8-bot-action', e.target.value)}
                              aria-label="Row 8 bottom action"
                              className="w-full h-24 px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                            />
                          </td>
                          <td className="border border-[#1e293b] p-0 align-middle">
                            <TickCrossCell
                              disabled={!isEditable}
                              value={sheet.cells['8-bot-decision'] || ''}
                              onChange={(val) => setCellValue('8-bot-decision', val)}
                              ariaLabel="Row 8 bottom decision"
                            />
                          </td>
                        </tr>
                      </Fragment>
                    );
                  }

                  // Standard Rows (1.1, 1-7, 9-51)
                  return (
                    <tr key={row.no} className="bg-white">
                      <td
                        className={`border border-[#1e293b] px-1 py-1.5 text-center font-medium ${row.no === '1.1' ? 'text-right align-bottom' : 'align-middle'
                          }`}
                      >
                        {renderRowNumber(row)}
                      </td>

                      {areaStart && renderStackedArea(areaStart.key, areaStart.span)}

                      <td className="border border-[#1e293b] px-2 py-1.5 text-center leading-snug align-middle">
                        {row.checkpoint}
                      </td>
                      <td className="border border-[#1e293b] px-2 py-1.5 text-center leading-snug align-middle whitespace-pre-line">
                        {row.procedure}
                      </td>
                      <td className="border border-[#1e293b] px-1.5 py-1.5 text-center leading-snug align-middle">
                        {row.method}
                      </td>
                      <td className="border border-[#1e293b] px-2 py-1.5 text-center leading-snug align-middle whitespace-pre-line">
                        {row.specification}
                      </td>
                      <td className="border border-[#1e293b] px-1 py-1.5 text-center align-middle font-medium">
                        {row.freq}
                      </td>

                      {row.observationType === 'voltage3Phase' ? (
                        <>
                          {[
                            { key: '3-rs', label: 'RS=' },
                            { key: '3-st', label: 'ST=' },
                            { key: '3-rt', label: 'RT=' },
                          ].map((v) => {
                            const val = sheet.cells[v.key] || '';
                            const charWidth = Math.max(6, String(val).length + 2);
                            return (
                              <td
                                key={v.key}
                                className="border border-[#1e293b] px-1.5 py-1 align-top text-[10px] bg-white whitespace-nowrap min-w-fit"
                              >
                                <div className="flex items-center gap-1 whitespace-nowrap">
                                  <span className="font-medium shrink-0">
                                    {v.label}
                                  </span>
                                  <input
                                    type="text"
                                    size={charWidth}
                                    style={{ width: `${charWidth}ch` }}
                                    value={val}
                                    onChange={(e) =>
                                      setCellValue(v.key, e.target.value)
                                    }
                                    aria-label={`${v.label} voltage`}
                                    className="min-w-[52px] h-5 px-1 bg-transparent border-b border-transparent focus:border-[#0c1bd6] focus:bg-[#eef4ff] text-[10px] font-semibold text-[#0f172a] focus:outline-none"
                                  />
                                </div>
                              </td>
                            );
                          })}
                          <td className="border border-[#1e293b] px-1.5 py-1 align-top text-[10px] leading-tight bg-white whitespace-nowrap min-w-fit">
                            <div className="space-y-0.5">
                              {[
                                { key: '3-re', label: 'RE=' },
                                { key: '3-se', label: 'SE=' },
                                { key: '3-te', label: 'TE=' },
                              ].map((v) => {
                                const val = sheet.cells[v.key] || '';
                                const charWidth = Math.max(6, String(val).length + 2);
                                return (
                                  <div
                                    key={v.key}
                                    className="flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <span className="font-medium shrink-0">
                                      {v.label}
                                    </span>
                                    <input
                                      type="text"
                                      size={charWidth}
                                      style={{ width: `${charWidth}ch` }}
                                      value={val}
                                      onChange={(e) =>
                                        setCellValue(v.key, e.target.value)
                                      }
                                      aria-label={`${v.label} voltage`}
                                      className="min-w-[52px] h-4 px-1 bg-transparent border-b border-transparent focus:border-[#0c1bd6] focus:bg-[#eef4ff] text-[10px] font-semibold text-[#0f172a] focus:outline-none"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </>
                      ) : row.observationType === 'voltageNE' ? (
                        <>
                          {(() => {
                            const neVal = sheet.cells['4-ne'] || '';
                            const neChars = Math.max(6, String(neVal).length + 2);
                            return (
                              <td className="border border-[#1e293b] px-1.5 py-1 align-middle text-[10px] whitespace-nowrap min-w-fit bg-white">
                                <div className="flex items-center gap-1 whitespace-nowrap">
                                  <span className="font-medium shrink-0">N-E =</span>
                                  <input
                                    type="text"
                                    size={neChars}
                                    style={{ width: `${neChars}ch` }}
                                    value={neVal}
                                    onChange={(e) =>
                                      setCellValue('4-ne', e.target.value)
                                    }
                                    aria-label="Neutral Earth voltage"
                                    className="min-w-[52px] h-6 px-1 bg-transparent border-b border-transparent focus:border-[#0c1bd6] focus:bg-[#eef4ff] text-[10px] font-semibold text-[#0f172a] focus:outline-none"
                                  />
                                </div>
                              </td>
                            );
                          })()}
                          {['4-c2', '4-c3', '4-c4'].map((cellKey, cIdx) => {
                            const cellVal = sheet.cells[cellKey] || '';
                            const cellChars = Math.max(6, String(cellVal).length + 2);
                            return (
                              <td
                                key={cellKey}
                                className="border border-[#1e293b] p-0 align-middle bg-white whitespace-nowrap min-w-fit"
                              >
                                <input
                                  type="text"
                                  size={cellChars}
                                  style={{ width: `${cellChars}ch` }}
                                  value={cellVal}
                                  onChange={(e) =>
                                    setCellValue(cellKey, e.target.value)
                                  }
                                  aria-label={`Row 4 column ${cIdx + 2}`}
                                  className="min-w-[56px] w-full h-7 px-1.5 bg-transparent text-center text-[10px] font-semibold text-[#0f172a] focus:outline-none focus:bg-[#eef4ff]"
                                />
                              </td>
                            );
                          })}
                        </>
                      ) : row.observationType === 'mtcHeater' ? (
                        <>
                          {[
                            { key: 'core', title: 'Core MTC :' },
                            { key: 'cavity', title: 'Cavity MTC :' },
                          ].map((mtc) => {
                            const avgVal = sheet.cells[`41-${mtc.key}-avg`] || '';
                            const avgChars = Math.max(7, String(avgVal).length + 2);
                            return (
                              <td
                                key={mtc.key}
                                colSpan={2}
                                className="border border-[#1e293b] px-2 py-1.5 align-top text-[10px] leading-snug bg-white whitespace-nowrap min-w-fit"
                              >
                                <div className="text-center font-semibold mb-1">
                                  <span className="underline">{mtc.title.replace(' :', '')}</span>
                                  <span> :</span>
                                </div>
                                <div className="space-y-0.5">
                                  {['h1', 'h2', 'h3'].map((hKey, hIdx) => {
                                    const hVal =
                                      sheet.cells[`41-${mtc.key}-${hKey}`] || '';
                                    const hChars = Math.max(
                                      7,
                                      String(hVal).length + 2
                                    );
                                    return (
                                      <div
                                        key={hKey}
                                        className="flex items-center justify-between gap-1 whitespace-nowrap"
                                      >
                                        <span className="font-medium shrink-0">
                                          H{hIdx + 1} =
                                        </span>
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          size={hChars}
                                          style={{ width: `${hChars}ch` }}
                                          value={hVal}
                                          onChange={(e) =>
                                            handleMtcHeaterChange(
                                              mtc.key,
                                              hKey,
                                              e.target.value
                                            )
                                          }
                                          aria-label={`${mtc.title} H${hIdx + 1}`}
                                          className="min-w-[56px] flex-1 h-5 px-1 bg-transparent border-b border-[#cbd5e1] text-center text-[10px] font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] focus:bg-[#eef4ff]"
                                        />
                                        <span className="font-medium shrink-0">A</span>
                                      </div>
                                    );
                                  })}
                                  <div className="text-center font-medium pt-0.5 whitespace-nowrap">
                                    (H1+H2+H3) / 3
                                  </div>
                                  <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                                    <span className="font-medium shrink-0">=</span>
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      size={avgChars}
                                      style={{ width: `${avgChars}ch` }}
                                      value={avgVal}
                                      onChange={(e) =>
                                        handleMtcHeaterChange(
                                          mtc.key,
                                          'avg',
                                          e.target.value
                                        )
                                      }
                                      aria-label={`${mtc.title} Average`}
                                      className="min-w-[60px] h-5 px-1 bg-transparent border-b border-[#cbd5e1] text-center text-[10px] font-bold text-[#0c1bd6] focus:outline-none focus:border-[#0c1bd6] focus:bg-[#eef4ff]"
                                    />
                                    <span className="font-medium shrink-0">A</span>
                                  </div>
                                </div>
                              </td>
                            );
                          })}
                        </>
                      ) : (
                        <td colSpan={4} className="border border-[#1e293b] p-0">
                          <input
                            type="text"
                            value={sheet.cells[`${row.no}-obs`] || ''}
                            onChange={(e) =>
                              setCellValue(`${row.no}-obs`, e.target.value)
                            }
                            aria-label={`Row ${row.no} observation`}
                            className="w-full h-8 px-1.5 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                          />
                        </td>
                      )}

                      <td className="border border-[#1e293b] p-0 align-middle">
                        <TickCrossCell
                          disabled={!isEditable}
                          value={sheet.cells[`${row.no}-juge`] || ''}
                          onChange={(val) => setCellValue(`${row.no}-juge`, val)}
                          ariaLabel={`Row ${row.no} judgement`}
                        />
                      </td>
                      <td className="border border-[#1e293b] p-0">
                        <input
                          type="text"
                          value={sheet.cells[`${row.no}-action`] || ''}
                          onChange={(e) =>
                            setCellValue(`${row.no}-action`, e.target.value)
                          }
                          aria-label={`Row ${row.no} action taken`}
                          className="w-full h-8 px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                        />
                      </td>
                      <td className="border border-[#1e293b] p-0 align-middle">
                        <TickCrossCell
                          disabled={!isEditable}
                          value={sheet.cells[`${row.no}-decision`] || ''}
                          onChange={(val) => setCellValue(`${row.no}-decision`, val)}
                          ariaLabel={`Row ${row.no} decision`}
                        />
                      </td>
                    </tr>
                  );
                })
              )}

              {/* Other abnormalities (Remarks if any) Row */}
              <tr className="bg-white">
                <td className="border border-[#1e293b] px-1 py-2" />
                {!hasHrtcRows && (
                  <td className="border border-[#1e293b] px-0.5 py-2" />
                )}
                <td className="border border-[#1e293b] px-2 py-2 text-center leading-snug font-medium">
                  Other abnormalities
                  <br />
                  (Remarks if any)
                </td>
                <td colSpan={11} className="border border-[#1e293b] p-0">
                  <textarea
                    rows={2}
                    value={sheet.otherAbnormalities}
                    onChange={(e) =>
                      setField('otherAbnormalities', e.target.value)
                    }
                    aria-label="Other abnormalities (Remarks if any)"
                    className="w-full h-full px-2 py-1.5 bg-transparent text-[10.5px] resize-none focus:outline-none focus:bg-[#f8fafc]"
                  />
                </td>
              </tr>
              {/* Online PM Legend, Frequency Key & Symbol of Judgement Row */}
              <tr className="bg-white border-t-2 border-t-[#1e293b]">
                <td colSpan={5} className="border border-[#1e293b] px-3 py-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="inline-block w-4 h-5 rounded-full border border-[#3b82f6]" />
                      <span>- It shows Online PM points</span>
                    </div>
                    <div className="text-[10.5px] leading-snug">
                      <div>M - Monthly &nbsp; Q - Quarterly ,Monthly</div>
                      <div>H - Half yearly , Quarterly, Monthly</div>
                    </div>
                  </div>
                </td>
                <td
                  colSpan={2}
                  className="border border-[#1e293b] px-2 py-1.5 text-center font-medium whitespace-nowrap"
                >
                  SYMBOL OF JUDGEMENT
                </td>
                <td
                  colSpan={7}
                  className="border border-[#1e293b] px-3 py-1.5 text-left font-medium"
                >
                  ✓ - OK &nbsp;&nbsp; X - Not OK
                </td>
              </tr>
            </tbody>
          </table>
          </fieldset>

          {/* Revision Details Table (Editable for ALL roles: Technician, Engineer, Admin) + Checked/Verified By */}
          <table className="w-full min-w-[1328px] table-fixed border-collapse border-x border-b border-[#1e293b] text-[11px] text-[#000000]">
            <colgroup>
              <col className="w-[10%]" />
              <col className="w-[58%]" />
              <col className="w-[16%]" />
              <col className="w-[16%]" />
            </colgroup>
            <tbody>
              {/* Revision Header Row */}
              <tr className="bg-white text-center font-bold text-xs">
                <td className="border-r border-b border-[#1e293b] px-1.5 py-2 whitespace-nowrap">
                  Rev. No.
                </td>
                <td className="border-r border-b border-[#1e293b] px-2 py-2">
                  Revision Detail
                </td>
                <td className="border-r border-b border-[#1e293b] px-2 py-2 whitespace-nowrap">
                  Rev. Date
                </td>
                <td className="border-b border-[#1e293b] px-3 py-1.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={handleAddRevisionRow}
                    className="print:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Row</span>
                  </button>
                </td>
              </tr>

              {/* Editable Revision History Rows */}
              {currentRevisionRows.map((rev, idx) => (
                <tr key={`rev-row-${idx}`} className="bg-white">
                  <td className="border-r border-b border-[#1e293b] p-0 text-center">
                    <input
                      type="text"
                      value={rev.revNo}
                      onChange={(e) =>
                        handleRevisionFieldChange(idx, 'revNo', e.target.value)
                      }
                      aria-label={`Revision row ${idx + 1} Rev. No.`}
                      className="w-full h-8 px-1.5 bg-transparent text-center text-[11px] font-medium text-[#0f172a] focus:outline-none focus:bg-[#eef4ff]"
                    />
                  </td>
                  <td className="border-r border-b border-[#1e293b] p-0">
                    <input
                      type="text"
                      value={rev.detail}
                      onChange={(e) =>
                        handleRevisionFieldChange(idx, 'detail', e.target.value)
                      }
                      aria-label={`Revision row ${idx + 1} Revision Detail`}
                      placeholder="Enter revision detail..."
                      className="w-full h-8 px-2.5 bg-transparent text-[11px] text-[#0f172a] focus:outline-none focus:bg-[#eef4ff]"
                    />
                  </td>
                  <td className="border-r border-b border-[#1e293b] p-0 text-center">
                    <IconOnlyRevDateCell
                      value={rev.revDate}
                      onChange={(val) =>
                        handleRevisionFieldChange(idx, 'revDate', val)
                      }
                      ariaLabel={`Revision row ${idx + 1} Rev. Date`}
                    />
                  </td>
                  <td className="border-b border-[#1e293b] px-3 py-1 text-right">
                    {currentRevisionRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRevisionRow(idx)}
                        aria-label={`Remove revision row ${idx + 1}`}
                        title="Remove revision row"
                        className="print:hidden inline-flex items-center justify-center p-1 rounded-lg bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}

              {/* Checked By / Verified By Footer Row */}
              <tr className="bg-white">
                <td colSpan={2} className="border-r border-[#1e293b] px-2.5 py-2">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <span className="shrink-0">Checked By :</span>
                    <input
                      type="text"
                      readOnly={!isEditable}
                      value={displayedCheckedBy}
                      onChange={(e) => setField('checkedBy', e.target.value)}
                      aria-label="Checked By"
                      className="flex-1 bg-transparent text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-[#f8fafc] px-1 py-0.5"
                    />
                  </div>
                </td>
                <td colSpan={2} className="px-2.5 py-2">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <span className="shrink-0">Verified By :</span>
                    <input
                      type="text"
                      readOnly={!isEditable && !canEngineerReview && !canAdminClose}
                      value={displayedVerifiedBy}
                      onChange={(e) => setField('verifiedBy', e.target.value)}
                      aria-label="Verified By"
                      className="flex-1 bg-transparent text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-[#f8fafc] px-1 py-0.5"
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* Spare Parts Used Row (Technician editable on past/present unapproved cycles) */}
          <PmSparePartsRow
            spareParts={spareParts}
            value={currentSparePartsRows}
            committedValue={committedSpareParts}
            isEditable={isEditable}
            isLockedFuture={isFutureScheduledPm}
            onChange={handleSparePartsChange}
          />
        </div>
      </section>

      {/* Engineer Review Section (Mandatory Stage before Admin Final Approval) */}
      {isScheduledPm &&
        (canEngineerReview ||
          pmRecord.reviewedBy ||
          pmRecord.status === 'Rework Required') && (
          <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6 space-y-4 text-xs print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f1f5f9] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0c1bd6]" />
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#0f172a]">
                    Engineer Review
                  </h3>
                  <p className="text-[11px] font-medium text-[#64748b]">
                    Assigned Tech: <strong>{pmRecord.assignedTechnician || '—'}</strong>
                    {pmRecord.reviewedBy && (
                      <>
                        {' '}
                        • Reviewed by <strong>{pmRecord.reviewedBy}</strong>
                        {pmRecord.reviewedAt ? ` (${pmRecord.reviewedAt})` : ''}
                      </>
                    )}
                  </p>
                </div>
              </div>
              <StatusBadge
                status={pmRecord.status}
                variant={
                  pmRecord.status === 'Rework Required'
                    ? 'red'
                    : pmRecord.status === 'Submitted for Engineer Review'
                      ? 'blue'
                      : 'green'
                }
                showDot
              />
            </div>

            {canEngineerReview ? (
              <div className="space-y-4">
                <div>
                  <label className="block font-bold text-[#334155] mb-1.5">
                    Engineer Review Remarks
                  </label>
                  <textarea
                    rows={3}
                    value={currentEngineerRemarks}
                    onChange={(e) =>
                      setEngineerRemarksByPm((prev) => ({
                        ...prev,
                        [pmRecord.pmId]: e.target.value,
                      }))
                    }
                    placeholder="Enter Engineer review notes (required if requesting rework)..."
                    className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleEngineerDecision('reject')}
                    className="h-10 px-4 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject Checksheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEngineerDecision('accept')}
                    className="h-10 px-5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Submit to Admin</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#edf1f7] text-[#334155]">
                <span className="font-bold">Engineer Remarks: </span>
                <span>{pmRecord.engineerRemarks || '—'}</span>
              </div>
            )}
          </section>
        )}

      {/* Separate Admin Final Approval & Closure Section (Admin only for action, read-only summary after closure) */}
      {showAdminReviewSection && (
        <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6 space-y-4 text-xs print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f1f5f9] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0c1bd6]" />
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0f172a]">
                  Admin Final Approval &amp; Closure
                </h3>
                <p className="text-[11px] font-medium text-[#64748b]">
                  Technician PM Checksheet is locked read-only. Review submission and Engineer decision below before final closure.
                </p>
              </div>
            </div>
            <StatusBadge
              status={
                pmRecord.status === 'Closed' ? 'Closed' : 'Pending Admin Approval'
              }
              variant={pmRecord.status === 'Closed' ? 'green' : 'orange'}
              showDot
            />
          </div>

          {existingFailedItems.length > 0 && (
            <div className="p-4 rounded-xl bg-[#feeceb] border border-[#fecaca] space-y-1.5">
              <p className="font-extrabold text-[#991b1b] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#dc2626]" />
                <span>
                  Failed Inspection Points ({existingFailedItems.length})
                </span>
              </p>
              <ul className="space-y-1 text-[#b91c1c]">
                {existingFailedItems.map((fi, idx) => (
                  <li key={fi.id || idx} className="font-semibold">
                    • {fi.task} — <strong>{fi.paramValue}</strong> ({fi.remarks})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pmRecord.status === 'Closed' ? (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#e8f8ef] border border-[#bbf7d0] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[#15803d] font-medium">Closed By</p>
                  <p className="font-extrabold text-[#0f172a] mt-0.5">
                    {pmRecord.closedBy || 'Rajesh Kumar (Admin)'}
                  </p>
                </div>
                <div>
                  <p className="text-[#15803d] font-medium">Closure Date &amp; Time</p>
                  <p className="font-extrabold text-[#0f172a] mt-0.5">
                    {pmRecord.closedAt || '—'}
                  </p>
                </div>
              </div>
              <div>
                <p className="font-bold text-[#334155] mb-1">Admin Review Remarks</p>
                <p className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#edf1f7] text-[#334155] leading-relaxed">
                  {pmRecord.adminRemarks || '—'}
                </p>
              </div>
            </div>
          ) : canAdminClose ? (
            <div className="space-y-4">
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Admin Review Remarks
                </label>
                <textarea
                  rows={3}
                  value={currentAdminRemarks}
                  onChange={(e) =>
                    setAdminRemarksByPm((prev) => ({
                      ...prev,
                      [pmRecord.pmId]: e.target.value,
                    }))
                  }
                  placeholder="Enter corrective action verification, spare replacement notes, or closure remarks..."
                  className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleAdminReject}
                  className="h-10 px-5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Reject Checksheet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAdminCloseConfirmOpen(true)}
                  className="h-10 px-6 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold shadow-[0_6px_16px_rgba(21,128,61,0.22)] inline-flex items-center gap-2 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve &amp; Close PM</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs font-medium text-[#64748b]">
              Awaiting Admin final approval and closure.
            </p>
          )}
        </section>
      )}

      {/* Technician Submit Confirmation Modal */}
      <Modal
        isOpen={isTechnicianEditable && isSubmitConfirmOpen}
        onClose={() => {
          if (!isSubmittingPm) setIsSubmitConfirmOpen(false);
        }}
        title="Confirm PM Checksheet Submission"
        subtitle={
          pmRecord
            ? `${pmRecord.pmId} • ${pmRecord.machineId} (${pmRecord.machineName})`
            : `New Cycle (${cycleDueDateParam || activeFrequency}) • ${cycleMachineIdParam}${matchedMachine?.name ? ` (${matchedMachine.name})` : ''}`
        }
      >
        <div className="p-6 space-y-4 text-xs">
          {effectiveIsFail ? (
            <div className="p-4 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#991b1b] space-y-1.5">
              <p className="font-extrabold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#dc2626]" />
                <span>
                  PM Checksheet Marked Fail — Routing for Engineer &amp; Admin Review
                </span>
              </p>
              <p className="text-[#b91c1c]">
                This checksheet will be submitted with abnormality findings for
                mandatory review. You will not be able to edit it after submission.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#e8f8ef] border border-[#bbf7d0] text-[#15803d] space-y-1.5">
              <p className="font-extrabold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#16a34a]" />
                <span>PM Checksheet Ready — Submit for Engineer Review</span>
              </p>
              <p>
                This checksheet will be saved and submitted for Engineer review,
                recorded in <strong>Maintenance History</strong>, and locked read-only.
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSubmittingPm}
              onClick={() => setIsSubmitConfirmOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmittingPm}
              onClick={handleConfirmSubmit}
              className={`px-5 py-2 rounded-xl text-white font-bold disabled:opacity-60 cursor-pointer disabled:cursor-wait ${effectiveIsFail
                ? 'bg-[#dc2626] hover:bg-[#b91c1c]'
                : 'bg-[#15803d] hover:bg-[#166534]'
                }`}
            >
              {isSubmittingPm
                ? 'Submitting...'
                : effectiveIsFail
                  ? 'Confirm & Submit with Fail'
                  : 'Confirm Submit'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Admin Closure Confirmation Modal */}
      <Modal
        isOpen={canAdminClose && isAdminCloseConfirmOpen}
        onClose={() => setIsAdminCloseConfirmOpen(false)}
        title="Confirm PM Failure Closure"
        subtitle={
          pmRecord
            ? `${pmRecord.pmId} • ${pmRecord.machineId} (${pmRecord.machineName})`
            : ''
        }
      >
        {pmRecord && (
          <div className="p-6 space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-[#fff4e5] border border-[#fed7aa] text-[#9a3412] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#ea580c] shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">
                  Are you sure you want to close this failed PM record?
                </p>
                <p className="mt-1 text-[#c2410c]">
                  The status will change to <strong>Closed</strong>, your review remarks
                  and closure timestamp will be saved, and the record will remain
                  archived in PM History.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setIsAdminCloseConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAdminClose}
                className="px-5 py-2 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white font-bold cursor-pointer"
              >
                Confirm &amp; Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default PMChecksheet;
