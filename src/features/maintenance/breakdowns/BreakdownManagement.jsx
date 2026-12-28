import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Eye,
  Calendar,
  RotateCcw,
  AlertTriangle,
  FileText,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  Edit3,
  Trash2,
  Wrench,
  RefreshCw,
  Loader2,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useBreakdowns } from '../../../context/BreakdownContext';
import { useInventory } from '../../../context/InventoryContext';
import { useMachines } from '../../../context/MachineContext';
import { useNotifications } from '../../../context/NotificationContext';
import { getUsers } from '../users/userService';
import { extractBreakdownApiError } from './breakdownService';
import BreakdownCallSlip from './BreakdownCallSlip';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  BREAKDOWN_STATUS_VARIANTS,
  ENGINEER_OPTIONS,
  calculateDowntimeMinutes,
  formatDowntime,
  formatDateTimeDisplay,
  getEffectiveBreakdownCategory,
} from './breakdownData';
import { RCA_STATUS_VARIANTS } from './rcaData';

const formatMachineStartTimeDisplay = (val) => {
  if (!val) return '—';
  const text = String(val).trim();
  if (!text) return '—';
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(text)) {
    return text.slice(0, 5);
  }
  return formatDateTimeDisplay(text);
};

const toStartMachineIso = (rawVal, fallbackDate) => {
  const text = String(rawVal || '').trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text)) {
    return text.replace(' ', 'T').slice(0, 16);
  }
  if (/^\d{2}:\d{2}/.test(text)) {
    const baseDate =
      (fallbackDate && String(fallbackDate).trim().slice(0, 10)) ||
      getCurrentDateTimeInputs().breakdownDate;
    return `${baseDate}T${text.slice(0, 5)}`;
  }
  return text;
};

const getCurrentDateTimeInputs = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return {
    breakdownDate: `${yyyy}-${mm}-${dd}`,
    startTimeOnly: `${hh}:${min}`,
  };
};

const BreakdownManagement = () => {
  const navigate = useNavigate();
  const {
    breakdowns,
    isBreakdownsLoading,
    breakdownsError,
    refreshBreakdowns,
    refreshRcaReports,
    fetchBreakdownById,
    fetchRcaByBreakdown,
    createBreakdown,
    resolveBreakdown,
    closeBreakdown,
    updateBreakdown,
    deleteBreakdown,
    getRcaByBreakdownId,
  } = useBreakdowns();
  const {
    spareParts,
    deductSparePartsForBreakdown,
    refreshSpareParts,
    refreshTransactions,
  } = useInventory();
  const { machines } = useMachines();
  const { activeRole, user, hasPermission } = useAuth();
  const { notify } = useNotifications();

  // Live machine catalog from MachineContext (backed by /api/machines)
  const machineCatalog = machines;
  const machineById = machineCatalog.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {});

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState('');

  // Modals & Request States
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [callSlipMode, setCallSlipMode] = useState('create');
  const [editingBreakdownId, setEditingBreakdownId] = useState(null);
  const [deletingBreakdown, setDeletingBreakdown] = useState(null);
  const [selectedBreakdownId, setSelectedBreakdownId] = useState(null);
  const [isSubmittingSlip, setIsSubmittingSlip] = useState(false);
  const [slipError, setSlipError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Breakdown Call Slip Form State
  const [reportForm, setReportForm] = useState(() => {
    const { breakdownDate, startTimeOnly } = getCurrentDateTimeInputs();
    return {
      id: '',
      machineId: '',
      machineName: '',
      machineNameNo: '',
      date: breakdownDate,
      time: startTimeOnly,
      problemDescription: '',
      correctiveAction: '',
      rootCause: '',
      preventiveAction: '',
      handoverDateTime: '',
      startMachineTime: '',
      sparePartsUsed: [
        { partCode: '', partName: '', unit: '', quantityUsed: '' },
      ],
      complainBy: '',
      attendedBy: '',
      productionInchargeSig: '',
      maintenanceInchargeSig: '',
    };
  });

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [backendEngineers, setBackendEngineers] = useState([]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const selectedBreakdown =
    breakdowns.find((b) => b.breakdownId === selectedBreakdownId) || null;

  const canReportBreakdown = hasPermission('breakdowns.report');
  const canSubmitRca = hasPermission('breakdowns.submit_rca');
  const canCloseRca = hasPermission('breakdowns.close');
  const canAccessRca = canSubmitRca || canCloseRca;
  const isAdmin =
    hasPermission('admin.manage_users') || hasPermission('admin.manage_roles');
  const normalizedRole = String(activeRole || user?.role || '')
    .trim()
    .toLowerCase();
  const isProductionEngineerRole = normalizedRole === 'production engineer';
  const isEngineerRole = normalizedRole === 'engineer';
  const canCreateBreakdown =
    isAdmin ||
    isProductionEngineerRole ||
    (canReportBreakdown && !isEngineerRole);

  useEffect(() => {
    if (!canCreateBreakdown && !isEngineerRole) return undefined;
    let isMounted = true;
    const loadEngineers = async () => {
      try {
        const users = await getUsers({ role: 'Engineer', status: 'Active' });
        if (!isMounted) return;
        const names = (Array.isArray(users) ? users : [])
          .filter((u) => {
            const roleName = String(u.roleName || u.role || '')
              .trim()
              .toLowerCase();
            const statusVal = String(u.status || '').trim().toLowerCase();
            const isActiveUser =
              (!statusVal || statusVal === 'active') && u.isActive !== false;
            return (!roleName || roleName === 'engineer') && isActiveUser;
          })
          .map((u) => String(u.fullName || u.name || u.employeeCode || '').trim())
          .filter(Boolean);
        setBackendEngineers(names);
      } catch {
        if (isMounted) setBackendEngineers([]);
      }
    };
    loadEngineers();
    return () => {
      isMounted = false;
    };
  }, [canCreateBreakdown, isEngineerRole]);

  const engineerOptions = useMemo(() => {
    const map = new Map();
    for (const name of [...backendEngineers, ...ENGINEER_OPTIONS]) {
      const trimmed = String(name || '').trim();
      if (trimmed && !map.has(trimmed.toLowerCase())) {
        map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [backendEngineers]);

  // All roles (Technicians, Production Engineers, Engineers, Admins) see breakdowns immediately
  const roleScopedBreakdowns = breakdowns;

  // Filtered breakdowns
  const filteredBreakdowns = roleScopedBreakdowns.filter((item) => {
    const machineMeta = machineById[item.machineId];
    const matchesDate = !selectedDate || item.breakdownDate === selectedDate;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [
        item.breakdownId,
        item.machineId,
        machineMeta?.name || item.machineName,
        item.machineNameNo,
        item.machineSrNo || machineMeta?.machineSrNo,
        machineMeta?.model,
        machineMeta?.serialNo,
        item.category,
        item.problemDescription,
        item.complainBy,
        item.attendedBy,
        item.attended_by,
        item.attendedEngineer,
        item.assignedEngineer,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return matchesDate && matchesSearch;
  });

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedBreakdowns,
    setCurrentPage,
  } = usePagination(
    filteredBreakdowns,
    10,
    `${activeRole}|${searchQuery}|${selectedDate}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedDate('');
  };

  const buildFormFromBreakdown = (item, overrides = {}) => {
    const startParts = String(
      item.startTime || item.breakdownStartTime || ''
    ).split('T');
    const { breakdownDate, startTimeOnly } = getCurrentDateTimeInputs();
    const resolvedMachineId =
      item.machineId !== undefined && item.machineId !== null
        ? String(item.machineId)
        : String(machineCatalog[0]?.id || '');
    const resolvedMachineName =
      item.machineName || machineById[resolvedMachineId]?.name || '';

    return {
      id: item.id || item.breakdownId,
      machineId: resolvedMachineId,
      machineName: resolvedMachineName,
      machineNameNo:
        item.machineNameNo ||
        (resolvedMachineId && resolvedMachineName
          ? `${resolvedMachineId} — ${resolvedMachineName}`
          : resolvedMachineName || resolvedMachineId),
      date: item.date || item.breakdownDate || startParts[0] || breakdownDate,
      time: item.time || startParts[1]?.slice(0, 5) || startTimeOnly,
      problemDescription: item.problemDescription || '',
      correctiveAction: item.correctiveAction || '',
      rootCause: item.rootCause || '',
      preventiveAction: item.preventiveAction || item.preventive_action || '',
      handoverDateTime: item.handoverDateTime || '',
      startMachineTime:
        item.startMachineTime ||
        item.machineStartTime ||
        item.machine_start_time ||
        item.start_machine_time ||
        '',
      sparePartsUsed:
        Array.isArray(item.sparePartsUsed) && item.sparePartsUsed.length > 0
          ? item.sparePartsUsed.map((sp) => ({
              partCode: sp.partCode || '',
              partName: sp.partName || sp.name || '',
              unit: sp.unit || 'pcs',
              quantityUsed: String(sp.quantityUsed ?? sp.quantity ?? sp.qty ?? ''),
            }))
          : [{ partCode: '', partName: '', unit: '', quantityUsed: '' }],
      complainBy: item.complainBy || item.reportedBy || '',
      attendedBy:
        item.attendedBy ||
        (item.assignedEngineer && item.assignedEngineer !== 'Unassigned'
          ? item.assignedEngineer
          : ''),
      productionInchargeSig: item.productionInchargeSig || '',
      maintenanceInchargeSig: item.maintenanceInchargeSig || '',
      ...overrides,
    };
  };

  // Step 1: Open Breakdown Call Slip Modal (Create — Production Engineer & Admin)
  const handleOpenReportModal = () => {
    if (!canCreateBreakdown) return;
    const { breakdownDate, startTimeOnly } = getCurrentDateTimeInputs();
    const firstMachine = machineCatalog[0] || null;
    const srSuffix = firstMachine?.machineSrNo
      ? ` (SR No: ${firstMachine.machineSrNo})`
      : '';
    const defaultComplainBy =
      user?.fullName || user?.name || activeRole || '';
    setSlipError('');
    setCallSlipMode('create');
    setEditingBreakdownId(null);
    setReportForm({
      id: '',
      machineId: firstMachine ? String(firstMachine.id) : '',
      machineName: firstMachine?.name || '',
      machineNameNo: firstMachine
        ? `${firstMachine.id} — ${firstMachine.name}${srSuffix}`
        : '',
      date: breakdownDate,
      time: startTimeOnly,
      problemDescription: '',
      correctiveAction: '',
      rootCause: '',
      preventiveAction: '',
      handoverDateTime: '',
      startMachineTime: '',
      sparePartsUsed: [
        { partCode: '', partName: '', unit: '', quantityUsed: '' },
      ],
      complainBy: defaultComplainBy,
      attendedBy: '',
      productionInchargeSig: '',
      maintenanceInchargeSig: '',
    });
    setIsReportModalOpen(true);
  };

  // Step 2: Engineer opens Breakdown Call Slip to fill repair / corrective action
  const handleOpenEngineerUpdate = (item) => {
    if (!isEngineerRole) return;
    const { breakdownDate, startTimeOnly } = getCurrentDateTimeInputs();
    const currentUserName = user?.fullName || user?.name || '';
    setSlipError('');
    setCallSlipMode('engineer_update');
    setEditingBreakdownId(item.breakdownId);
    setReportForm(
      buildFormFromBreakdown(item, {
        attendedBy:
          item.attendedBy ||
          (item.assignedEngineer && item.assignedEngineer !== 'Unassigned'
            ? item.assignedEngineer
            : '') ||
          currentUserName,
        handoverDateTime:
          item.handoverDateTime || `${breakdownDate}T${startTimeOnly}`,
        maintenanceInchargeSig:
          item.maintenanceInchargeSig || currentUserName,
      })
    );
    setIsReportModalOpen(true);
  };

  // Step 5 (Major) / Step 3 (Minor): Production Engineer (or Admin) opens Breakdown Call Slip for final sign-off
  const handleOpenProdSignoff = (item) => {
    if (!isProductionEngineerRole && !isAdmin) return;
    const isItemMajor =
      Boolean(item.requiresRca) || item.category === 'Major';
    const linkedRca = getRcaByBreakdownId(item.breakdownId);
    if (isItemMajor && linkedRca?.status !== 'Closed') {
      return;
    }
    const currentUserName = user?.fullName || user?.name || '';
    const { startTimeOnly } = getCurrentDateTimeInputs();
    setSlipError('');
    setCallSlipMode('prod_signoff');
    setEditingBreakdownId(item.breakdownId);
    setReportForm(
      buildFormFromBreakdown(item, {
        productionInchargeSig:
          item.productionInchargeSig || currentUserName,
        ...(isProductionEngineerRole
          ? {
              startMachineTime:
                item.startMachineTime ||
                item.machineStartTime ||
                item.machine_start_time ||
                item.start_machine_time ||
                startTimeOnly,
            }
          : {}),
      })
    );
    setIsReportModalOpen(true);
  };

  // Admin: Open Edit Breakdown Call Slip Modal
  const handleOpenEditBreakdown = (item) => {
    if (!isAdmin) return;
    setSlipError('');
    setCallSlipMode('edit');
    setEditingBreakdownId(item.breakdownId);
    setReportForm(buildFormFromBreakdown(item));
    setIsReportModalOpen(true);
  };

  const handleCloseCallSlipModal = () => {
    setIsReportModalOpen(false);
    setEditingBreakdownId(null);
    setCallSlipMode('create');
    setSlipError('');
  };

  const handleConfirmDeleteBreakdown = async () => {
    if (!isAdmin || !deletingBreakdown || isDeleting) return;
    const removedId = deletingBreakdown.breakdownId;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteBreakdown(removedId);
      setDeletingBreakdown(null);
      notify({
        type: 'info',
        title: 'Breakdown Deleted',
        message: `Breakdown ${removedId} has been removed.`,
        roles: ['Admin'],
        route: '/breakdowns',
      });
    } catch (err) {
      setDeleteError(
        extractBreakdownApiError(err, 'Failed to delete breakdown record.')
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const validateAndNormalizeSpareParts = (rawRows = [], existingUsed = []) => {
    const validRows = (Array.isArray(rawRows) ? rawRows : []).filter(
      (r) => r && String(r.partCode || '').trim()
    );

    const requestedByCode = new Map();
    const normalized = [];

    for (const row of validRows) {
      const code = String(row.partCode).trim();
      const qty = Number(row.quantityUsed);
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
        return {
          error: `Please enter a valid whole-number quantity (≥ 1) for spare part ${code}.`,
          normalized: [],
          deltaToDeduct: [],
        };
      }
      const partObj = spareParts.find(
        (p) => String(p.partCode) === code || String(p.partId) === code
      );
      requestedByCode.set(code, (requestedByCode.get(code) || 0) + qty);
      normalized.push({
        partId: partObj?.partId ?? (Number.isNaN(Number(code)) ? null : Number(code)),
        partCode: code,
        partName: partObj?.description || row.partName || code,
        unit: partObj?.unit || row.unit || 'pcs',
        quantityUsed: qty,
      });
    }

    const existingByCode = new Map();
    for (const prev of Array.isArray(existingUsed) ? existingUsed : []) {
      if (!prev?.partCode) continue;
      const prevQty = Number(prev.quantityUsed ?? prev.quantity ?? prev.qty ?? 0);
      if (prevQty > 0) {
        existingByCode.set(
          prev.partCode,
          (existingByCode.get(prev.partCode) || 0) + prevQty
        );
      }
    }

    const deltaToDeduct = [];
    for (const [code, totalRequested] of requestedByCode.entries()) {
      const alreadyDeducted = existingByCode.get(code) || 0;
      const additionalNeeded = totalRequested - alreadyDeducted;
      if (additionalNeeded > 0) {
        const partObj = spareParts.find((p) => p.partCode === code);
        if (partObj && additionalNeeded > Number(partObj.availableStock || 0)) {
          return {
            error: `Insufficient stock for ${partObj.partCode} (${partObj.description}). Available: ${partObj.availableStock} ${partObj.unit || 'pcs'}.`,
            normalized: [],
            deltaToDeduct: [],
          };
        }
        deltaToDeduct.push({
          partCode: code,
          partName: partObj?.description || code,
          unit: partObj?.unit || 'pcs',
          quantityUsed: additionalNeeded,
        });
      }
    }

    return { error: '', normalized, deltaToDeduct };
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingSlip) return;
    setSlipError('');
    const currentUserName = user?.fullName || user?.name || activeRole || 'User';

    // Step 2 Submit: Engineer Repair Update -> PATCH /api/breakdowns/{id}/resolve
    if (callSlipMode === 'engineer_update' && editingBreakdownId) {
      if (!isEngineerRole) return;
      const targetItem = breakdowns.find(
        (b) => b.breakdownId === editingBreakdownId
      );
      if (!targetItem) return;
      const handoverIso = reportForm.handoverDateTime
        ? String(reportForm.handoverDateTime).trim().replace(' ', 'T')
        : '';
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(handoverIso)) {
        setSlipError('Please select both Hand Over Date and Time.');
        return;
      }
      const startRef = targetItem.startTime || targetItem.breakdownStartTime;
      if (startRef) {
        const startTs = new Date(startRef).getTime();
        const handoverTs = new Date(handoverIso).getTime();
        if (!Number.isNaN(startTs) && !Number.isNaN(handoverTs) && handoverTs < startTs) {
          setSlipError(
            'Hand Over Date / Time cannot be earlier than Breakdown Start Time.'
          );
          return;
        }
      }

      const {
        error: spareError,
        normalized: normalizedSpareParts,
      } = validateAndNormalizeSpareParts(
        reportForm.sparePartsUsed,
        targetItem.sparePartsUsed
      );
      if (spareError) {
        setSlipError(spareError);
        return;
      }

      const trimmedRootCause = (reportForm.rootCause || '').trim();
      const trimmedPreventiveAction = (
        reportForm.preventiveAction || ''
      ).trim();
      const sparePartsPayload = normalizedSpareParts
        .filter((sp) => sp.partId != null && !Number.isNaN(Number(sp.partId)))
        .map((sp) => ({
          PartId: Number(sp.partId),
          quantity_used: sp.quantityUsed,
        }));

      setIsSubmittingSlip(true);
      try {
        const res = await resolveBreakdown(editingBreakdownId, {
          correctiveAction: (reportForm.correctiveAction || '').trim(),
          rootCause: trimmedRootCause || null,
          root_cause: trimmedRootCause || null,
          preventiveAction: trimmedPreventiveAction || null,
          preventive_action: trimmedPreventiveAction || null,
          handoverDateTime: handoverIso || undefined,
          maintenanceInchargeSig: (
            reportForm.maintenanceInchargeSig || ''
          ).trim(),
          attendedBy:
            (reportForm.attendedBy || targetItem.attendedBy || '').trim() ||
            currentUserName,
          spare_parts_used: sparePartsPayload,
        });
        if (sparePartsPayload.length > 0) {
          await Promise.all([refreshSpareParts(), refreshTransactions()]);
        }
        const requiresRcaFlow = Boolean(res?.breakdown?.requiresRca);
        handleCloseCallSlipModal();
        notify({
          type: 'success',
          title: 'Engineer Update Submitted',
          message: requiresRcaFlow
            ? `${editingBreakdownId} repair saved (> 30 mins — RCA required). Submit RCA and complete Admin RCA closure before Production Engineer sign-off.`
            : res?.message ||
            `${editingBreakdownId} sent for Production Engineer sign-off.`,
          roles: ['Production Engineer', 'Engineer', 'Admin'],
          route: '/breakdowns',
        });
      } catch (err) {
        setSlipError(
          extractBreakdownApiError(err, 'Failed to submit engineer repair update.')
        );
      } finally {
        setIsSubmittingSlip(false);
      }
      return;
    }

    // Final Sign-Off & Breakdown Closure -> PATCH /api/breakdowns/{id}/close
    if (callSlipMode === 'prod_signoff' && editingBreakdownId) {
      if (!isProductionEngineerRole && !isAdmin) return;
      const sigValue = (reportForm.productionInchargeSig || '').trim();
      const targetBd = breakdowns.find(
        (b) => b.breakdownId === editingBreakdownId
      );
      const handoverDateFallback = String(
        reportForm.handoverDateTime ||
          targetBd?.handoverDateTime ||
          reportForm.date ||
          ''
      ).slice(0, 10);
      const startMachineTimeIso = isProductionEngineerRole
        ? toStartMachineIso(reportForm.startMachineTime, handoverDateFallback)
        : null;

      setIsSubmittingSlip(true);
      try {
        const closePayload = {
          productionInchargeSig: sigValue,
        };
        if (isProductionEngineerRole && startMachineTimeIso) {
          closePayload.machineStartTime = startMachineTimeIso;
          closePayload.machine_start_time = startMachineTimeIso;
        }
        const res = await closeBreakdown(editingBreakdownId, closePayload);
        handleCloseCallSlipModal();
        notify({
          type: 'success',
          title: 'Breakdown Closed',
          message:
            res?.message ||
            `${editingBreakdownId} signed off by Production Engineer and closed.`,
          roles: ['Engineer', 'Admin', 'Production Engineer'],
          route: '/breakdowns',
        });
      } catch (err) {
        setSlipError(
          extractBreakdownApiError(
            err,
            'Failed to complete Production Engineer sign-off.'
          )
        );
      } finally {
        setIsSubmittingSlip(false);
      }
      return;
    }

    if (!canCreateBreakdown && !(isAdmin && editingBreakdownId)) return;

    const numericMachineId = parseInt(String(reportForm.machineId || ''), 10);
    if (Number.isNaN(numericMachineId) || numericMachineId < 1) {
      setSlipError('Please select a valid machine from the backend machine register.');
      return;
    }

    const machineObj = machineById[String(numericMachineId)] || null;
    const slipDate = reportForm.date || getCurrentDateTimeInputs().breakdownDate;
    const slipTime = reportForm.time || getCurrentDateTimeInputs().startTimeOnly;
    const startIso = `${slipDate}T${slipTime}`;
    const attendedEngineer = String(reportForm.attendedBy || '').trim();
    const machineNameNo =
      reportForm.machineNameNo ||
      (machineObj ? `${machineObj.id} — ${machineObj.name}` : String(numericMachineId));

    // Admin Full Edit Submit -> PUT /api/breakdowns/{id}
    if (callSlipMode === 'edit' && editingBreakdownId && isAdmin) {
      const rawHandover = reportForm.handoverDateTime
        ? String(reportForm.handoverDateTime).trim().replace(' ', 'T')
        : '';
      if (rawHandover && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(rawHandover)) {
        setSlipError(
          'Please complete both Hand Over Date and Time, or clear both.'
        );
        return;
      }
      const handoverIso = rawHandover || null;

      const existingItem = breakdowns.find(
        (b) => b.breakdownId === editingBreakdownId
      );
      const {
        error: spareError,
        deltaToDeduct,
      } = validateAndNormalizeSpareParts(
        reportForm.sparePartsUsed,
        existingItem?.sparePartsUsed
      );
      if (spareError) {
        setSlipError(spareError);
        return;
      }

      const trimmedRootCause = (reportForm.rootCause || '').trim();
      const trimmedPreventiveAction = (
        reportForm.preventiveAction || ''
      ).trim();

      setIsSubmittingSlip(true);
      try {
        const res = await updateBreakdown(editingBreakdownId, {
          machineId: numericMachineId,
          machineNameNo,
          date: slipDate,
          time: slipTime,
          raisedAt: startIso,
          problemDescription: (reportForm.problemDescription || '').trim(),
          correctiveAction: (reportForm.correctiveAction || '').trim() || null,
          rootCause: trimmedRootCause || null,
          root_cause: trimmedRootCause || null,
          preventiveAction: trimmedPreventiveAction || null,
          preventive_action: trimmedPreventiveAction || null,
          complainBy: (reportForm.complainBy || '').trim(),
          attendedBy: attendedEngineer || null,
          handoverDateTime: handoverIso,
          productionInchargeSig:
            (reportForm.productionInchargeSig || '').trim() || null,
          maintenanceInchargeSig:
            (reportForm.maintenanceInchargeSig || '').trim() || null,
        });
        if (deltaToDeduct.length > 0) {
          await deductSparePartsForBreakdown({
            breakdownId: editingBreakdownId,
            machineId: numericMachineId,
            completionDate: (handoverIso || startIso).replace('T', ' '),
            sparePartsUsed: deltaToDeduct,
          });
        }
        handleCloseCallSlipModal();
        notify({
          type: 'success',
          title: 'Breakdown Call Slip Updated',
          message: res?.message || `${editingBreakdownId} has been updated.`,
          roles: ['Admin', 'Engineer'],
          route: '/breakdowns',
        });
      } catch (err) {
        setSlipError(
          extractBreakdownApiError(err, 'Failed to update breakdown call slip.')
        );
      } finally {
        setIsSubmittingSlip(false);
      }
      return;
    }

    // Step 1 Submit: Create New Breakdown Call Slip -> POST /api/breakdowns
    const defaultReporter =
      (reportForm.complainBy || '').trim() || currentUserName;

    setIsSubmittingSlip(true);
    try {
      const res = await createBreakdown({
        machineId: numericMachineId,
        machineNameNo,
        date: slipDate,
        time: slipTime,
        startTime: startIso,
        problemDescription: (reportForm.problemDescription || '').trim(),
        complainBy: defaultReporter,
      });
      handleCloseCallSlipModal();
      const created = res?.breakdown;
      notify({
        type: 'warning',
        title: 'Breakdown Call Slip Created',
        message:
          res?.message ||
          `${created?.breakdownId || 'Breakdown'} raised successfully.`,
        roles: ['Admin', 'Engineer', 'Production Engineer'],
        route: '/breakdowns',
      });
    } catch (err) {
      setSlipError(
        extractBreakdownApiError(err, 'Failed to create breakdown call slip.')
      );
    } finally {
      setIsSubmittingSlip(false);
    }
  };

  // Open Details Modal and fetch fresh breakdown + linked RCA via API
  const handleOpenDetails = async (item) => {
    setDetailError('');
    setSelectedBreakdownId(item.breakdownId);
    setIsDetailLoading(true);
    try {
      await Promise.all([
        fetchBreakdownById(item.breakdownId),
        fetchRcaByBreakdown(item.breakdownId).catch(() => null),
      ]);
    } catch (err) {
      setDetailError(
        extractBreakdownApiError(err, 'Unable to refresh breakdown details from server.')
      );
    } finally {
      setIsDetailLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Breakdown Records Table Card */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Machine Breakdown Records
              </h3>

              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Downtime is calculated from Breakdown Start Time to Actual Repair Completion Time (highlighted if &gt; 30 mins)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 ml-auto shrink-0">
              <button
                type="button"
                onClick={() => {
                  refreshBreakdowns();
                  refreshRcaReports();
                }}
                disabled={isBreakdownsLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold transition-all cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isBreakdownsLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>

              {canAccessRca && (
                <button
                  type="button"
                  onClick={() => navigate('/breakdowns/rca')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>RCA Management</span>
                </button>
              )}

              {/* Report Breakdown Button — restricted to Admin & Production Engineer */}
              {canCreateBreakdown && (
                <button
                  type="button"
                  onClick={handleOpenReportModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Report Breakdown</span>
                </button>
              )}
            </div>
          </div>

          {breakdownsError && (
            <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center justify-between gap-3">
              <span>{breakdownsError}</span>
              <button
                type="button"
                onClick={() => refreshBreakdowns()}
                className="px-3 py-1 rounded-lg bg-white border border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search ID, machine, category, engineer..."
                className="w-full sm:w-64"
              />

              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-[#0c1bd6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  title="Filter by Breakdown Date"
                  className="h-9 pl-8 pr-3 bg-[#f3f6fb] hover:bg-[#edf2f9] focus:bg-white border border-[#d6deeb] focus:border-[#0c1bd6] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none cursor-pointer"
                />
              </div>

              {(searchQuery || selectedDate) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-bold">
              {filteredBreakdowns.length} Records
            </span>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-4 whitespace-nowrap">Breakdown ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Machine ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Machine Name</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Reported Date &amp; Time</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Attended Engineer</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Downtime</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Handover Time</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Machine Start Time</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {paginatedBreakdowns.map((item) => {
                const machineMeta = machineById[String(item.machineId)];
                const isFrozen =
                  item.status === 'Closed' || item.status === 'Resolved';
                const isLiveDowntime = !isFrozen;
                const frozenEnd =
                  item.status === 'Resolved'
                    ? item.actualRepairCompletionTime || item.handoverDateTime
                    : item.closedAt ||
                    item.actualRepairCompletionTime ||
                    item.handoverDateTime;
                const calculatedMins = calculateDowntimeMinutes(
                  item.startTime || item.breakdownStartTime,
                  isLiveDowntime ? null : frozenEnd,
                  isLiveDowntime ? nowMs : null
                );
                const downtimeMins = isLiveDowntime
                  ? calculatedMins
                  : item.downtimeMinutes ?? calculatedMins;
                const handoverEnd =
                  item.handoverDateTime ||
                  item.handover_at ||
                  item.machineHandoverTime ||
                  item.resolved_at ||
                  null;
                const hasHandoverRecorded = Boolean(handoverEnd);
                const handoverMins = hasHandoverRecorded
                  ? calculateDowntimeMinutes(
                      item.startTime || item.breakdownStartTime,
                      handoverEnd,
                      null
                    )
                  : null;
                const ruleDowntimeMins = hasHandoverRecorded
                  ? handoverMins ?? item.downtimeMinutes ?? downtimeMins
                  : downtimeMins;
                const effectiveCategory = getEffectiveBreakdownCategory(
                  item,
                  ruleDowntimeMins
                );
                const exceeds30 =
                  hasHandoverRecorded &&
                  (handoverMins !== null
                    ? handoverMins > 30
                    : Boolean(item.requiresRca) ||
                      (ruleDowntimeMins !== null && ruleDowntimeMins > 30));
                const linkedRca = getRcaByBreakdownId(item.breakdownId);
                const isAwaitingEngineer =
                  item.status === 'Pending Engineer Update' ||
                  item.status === 'Reported' ||
                  item.status === 'Assigned' ||
                  item.status === 'Under Repair';
                const isAwaitingProdSignoff =
                  item.status === 'Pending Prod Eng Sign-off';
                const isMajorBreakdown =
                  exceeds30 || effectiveCategory === 'Major';
                const isRcaClosed = linkedRca?.status === 'Closed';
                const canProdSignOff =
                  isAwaitingProdSignoff && (!isMajorBreakdown || isRcaClosed);
                const isWaitingForRcaClosure =
                  isMajorBreakdown &&
                  !isRcaClosed &&
                  item.status !== 'Closed' &&
                  item.status !== 'Resolved' &&
                  !isAwaitingEngineer;
                const displayedStatus = item.status;

                return (
                  <tr
                    key={item.breakdownId}
                    className={`transition-colors ${exceeds30
                      ? 'bg-[#feeceb]/35 hover:bg-[#feeceb]/55'
                      : 'hover:bg-[#f8fafc]/80'
                      }`}
                  >
                    <td className="py-3.5 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                      {item.breakdownId}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {item.machineId}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#0f172a] whitespace-nowrap">
                      {machineMeta?.name || item.machineName}
                    </td>
                    <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                      {formatDateTimeDisplay(
                        item.startTime || item.breakdownStartTime
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                      {item.attendedBy ||
                        item.attended_by ||
                        item.attendedEngineer ||
                        (item.assignedEngineer &&
                          item.assignedEngineer !== 'Unassigned'
                          ? item.assignedEngineer
                          : '') ||
                        '—'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <span
                          className={`font-bold ${exceeds30 ? 'text-[#b91c1c]' : 'text-[#0f172a]'
                            }`}
                        >
                          {formatDowntime(downtimeMins)}
                          {isLiveDowntime && downtimeMins !== null ? ' • Live' : ''}
                        </span>
                        <span
                          className={`text-[10.5px] font-bold ${effectiveCategory === 'Major'
                            ? 'text-[#dc2626]'
                            : 'text-[#64748b]'
                            }`}
                        >
                          Category: {effectiveCategory}
                        </span>
                        {exceeds30 && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#dc2626]">
                            <AlertTriangle className="w-3 h-3" />
                            &gt; 30 mins (RCA)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                      {item.handoverDateTime
                        ? formatDateTimeDisplay(item.handoverDateTime)
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                      {formatMachineStartTimeDisplay(
                        item.startMachineTime ||
                          item.machineStartTime ||
                          item.machine_start_time ||
                          item.start_machine_time
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={displayedStatus}
                        variant={
                          BREAKDOWN_STATUS_VARIANTS[displayedStatus] || 'blue'
                        }
                        showDot
                        className="px-2.5 py-0.5 text-xs"
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                      {isEngineerRole && isAwaitingEngineer && (
                        <button
                          type="button"
                          onClick={() => handleOpenEngineerUpdate(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#e8f8ef] hover:bg-[#15803d] text-[#15803d] hover:text-white text-xs font-bold transition-all cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Update Slip</span>
                        </button>
                      )}

                      {(isProductionEngineerRole || isAdmin) &&
                        canProdSignOff && (
                          <button
                            type="button"
                            onClick={() => handleOpenProdSignoff(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fef3c7] hover:bg-[#d97706] text-[#b45309] hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Sign Off Slip</span>
                          </button>
                        )}

                      {(isProductionEngineerRole || isAdmin) &&
                        isWaitingForRcaClosure && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f1f5f9] text-[#64748b] text-[11px] font-bold">
                            <Lock className="w-3 h-3" />
                            <span>Waiting for RCA Closure</span>
                          </span>
                        )}

                      {item.status !== 'Closed' &&
                        item.status !== 'Resolved' &&
                        canSubmitRca &&
                        exceeds30 && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/breakdowns/rca/form?breakdownId=${encodeURIComponent(
                                  item.breakdownId
                                )}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{linkedRca ? 'Open RCA' : 'Fill RCA'}</span>
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => handleOpenDetails(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Details</span>
                      </button>

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditBreakdown(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingBreakdown(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}

              {isBreakdownsLoading && breakdowns.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-[#64748b]">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                      Loading machine breakdowns from server...
                    </span>
                  </td>
                </tr>
              )}

              {!isBreakdownsLoading && filteredBreakdowns.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-[#64748b]">
                    No breakdown records match the current role and filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startItem={startItem}
          endItem={endItem}
          onPageChange={setCurrentPage}
        />
      </section>

      {/* Modal 1: Breakdown Call Slip Sheet */}
      <Modal
        isOpen={
          isReportModalOpen &&
          ((callSlipMode === 'create' && canCreateBreakdown) ||
            (callSlipMode === 'engineer_update' &&
              isEngineerRole &&
              Boolean(editingBreakdownId)) ||
            (callSlipMode === 'prod_signoff' &&
              (isProductionEngineerRole || isAdmin) &&
              Boolean(editingBreakdownId)) ||
            (callSlipMode === 'edit' &&
              isAdmin &&
              Boolean(editingBreakdownId)))
        }
        onClose={handleCloseCallSlipModal}
        maxWidth="max-w-6xl"
        title={
          callSlipMode === 'engineer_update'
            ? `Engineer Repair Update — ${editingBreakdownId}`
            : callSlipMode === 'prod_signoff'
              ? `Production Engineer Final Sign-Off — ${editingBreakdownId}`
              : callSlipMode === 'edit'
                ? `Edit Breakdown Call Slip — ${editingBreakdownId}`
                : 'Breakdown Call Slip'
        }
        subtitle={
          callSlipMode === 'engineer_update'
            ? 'Step 2 • Fill Attended By, Corrective Action, Root Cause, Preventive Action, Spare Parts Used, Hand Over Date/Time & Maintenance Signature'
            : callSlipMode === 'prod_signoff'
              ? 'Step 3 • Verify repair details, enter Start Machine Time (Production Engineer) & confirm Production Incharge Signature'
              : 'DO.NO- STD / TR / F07 • Official Machine / Mould Breakdown Call Slip'
        }
        scrollable
      >
        <form
          onSubmit={handleReportSubmit}
          className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs"
        >
          <BreakdownCallSlip
            value={reportForm}
            onChange={setReportForm}
            machines={machineCatalog}
            engineerOptions={engineerOptions}
            spareParts={spareParts}
            mode={callSlipMode}
            role={activeRole || ''}
          />

          {slipError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold">
              {slipError}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9] print:hidden">
            <button
              type="button"
              disabled={isSubmittingSlip}
              onClick={handleCloseCallSlipModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingSlip}
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSubmittingSlip && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSubmittingSlip
                  ? 'Saving...'
                  : callSlipMode === 'engineer_update'
                    ? 'Submit Repair Update'
                    : callSlipMode === 'prod_signoff'
                      ? 'Confirm Production Sign-Off'
                      : callSlipMode === 'edit'
                        ? 'Save Call Slip Changes'
                        : 'Submit Breakdown Call Slip'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Simplified Breakdown Details */}
      <Modal
        isOpen={Boolean(selectedBreakdown)}
        onClose={() => setSelectedBreakdownId(null)}
        maxWidth="max-w-3xl"
        scrollable
        headerContent={
          selectedBreakdown && (
            <span className="text-base font-extrabold text-[#0f172a]">
              Breakdown Details
            </span>
          )
        }
        footer={
          <button
            type="button"
            onClick={() => setSelectedBreakdownId(null)}
            className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold cursor-pointer"
          >
            Close Details
          </button>
        }
      >
        {selectedBreakdown &&
          (() => {
            const isFrozenDetail =
              selectedBreakdown.status === 'Closed' ||
              selectedBreakdown.status === 'Resolved';
            const isLiveDetail = !isFrozenDetail;
            const frozenDetailEnd =
              selectedBreakdown.status === 'Resolved'
                ? selectedBreakdown.actualRepairCompletionTime ||
                selectedBreakdown.handoverDateTime
                : selectedBreakdown.closedAt ||
                selectedBreakdown.actualRepairCompletionTime ||
                selectedBreakdown.handoverDateTime;
            const calculatedDetailMins = calculateDowntimeMinutes(
              selectedBreakdown.startTime || selectedBreakdown.breakdownStartTime,
              isLiveDetail ? null : frozenDetailEnd,
              isLiveDetail ? nowMs : null
            );
            const downtimeMins = isLiveDetail
              ? calculatedDetailMins
              : selectedBreakdown.downtimeMinutes ?? calculatedDetailMins;
            const detailHandoverEnd =
              selectedBreakdown.handoverDateTime ||
              selectedBreakdown.handover_at ||
              selectedBreakdown.machineHandoverTime ||
              selectedBreakdown.resolved_at ||
              null;
            const hasDetailHandover = Boolean(detailHandoverEnd);
            const detailHandoverMins = hasDetailHandover
              ? calculateDowntimeMinutes(
                  selectedBreakdown.startTime ||
                    selectedBreakdown.breakdownStartTime,
                  detailHandoverEnd,
                  null
                )
              : null;
            const detailRuleMins = hasDetailHandover
              ? detailHandoverMins ??
                selectedBreakdown.downtimeMinutes ??
                downtimeMins
              : downtimeMins;
            const effectiveDetailCategory = getEffectiveBreakdownCategory(
              selectedBreakdown,
              detailRuleMins
            );
            const exceeds30 =
              hasDetailHandover &&
              (detailHandoverMins !== null
                ? detailHandoverMins > 30
                : Boolean(selectedBreakdown.requiresRca) ||
                  (detailRuleMins !== null && detailRuleMins > 30));
            const linkedRca = getRcaByBreakdownId(selectedBreakdown.breakdownId);
            const selectedMachineMeta =
              machineById[String(selectedBreakdown.machineId)];
            const displaySrNo =
              selectedBreakdown.machineSrNo || selectedMachineMeta?.machineSrNo;
            const showRcaSection =
              exceeds30 ||
              effectiveDetailCategory === 'Major' ||
              Boolean(linkedRca);
            const rcaStatusLabel = linkedRca
              ? linkedRca.status
              : exceeds30
                ? 'RCA Required'
                : 'Not Required';
            const hasCallSlipUpdate = Boolean(
              selectedBreakdown.attendedBy ||
              selectedBreakdown.correctiveAction ||
              selectedBreakdown.handoverDateTime
            );

            return (
              <div className="p-6 overflow-y-auto space-y-5 text-xs">
                {isDetailLoading && (
                  <div className="p-2.5 rounded-xl bg-[#eef4ff] text-[#0c1bd6] font-semibold flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Syncing latest breakdown details from server...</span>
                  </div>
                )}

                {detailError && (
                  <div className="p-2.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
                    {detailError}
                  </div>
                )}

                {/* 1. Breakdown Summary (Single Source) */}
                <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] space-y-3.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                    <div>
                      <p className="text-[#64748b]">Breakdown ID</p>
                      <p className="font-bold text-[#0c1bd6] mt-0.5">
                        {selectedBreakdown.breakdownId}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748b]">Machine Name / ID</p>
                      <p className="font-bold text-[#0f172a] mt-0.5">
                        {selectedBreakdown.machineId} — {selectedBreakdown.machineName}
                        {displaySrNo ? ` (SR No: ${displaySrNo})` : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748b]">Category</p>
                      <p className="font-bold text-[#0f172a] mt-0.5">
                        {effectiveDetailCategory}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748b]">Status</p>
                      <div className="mt-1">
                        <StatusBadge
                          status={selectedBreakdown.status}
                          variant={
                            BREAKDOWN_STATUS_VARIANTS[selectedBreakdown.status] ||
                            'blue'
                          }
                          showDot
                          className="px-2.5 py-0.5 text-[11px]"
                        />
                      </div>
                    </div>
                    <div>
                      <p className="text-[#64748b]">Breakdown Start Time</p>
                      <p className="font-semibold text-[#0f172a] mt-0.5">
                        {formatDateTimeDisplay(
                          selectedBreakdown.breakdownStartTime
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748b]">
                        {isLiveDetail ? 'Live Downtime' : 'Final Downtime'}
                      </p>
                      <p
                        className={`text-sm font-extrabold mt-0.5 ${exceeds30 ? 'text-[#dc2626]' : 'text-[#0c1bd6]'
                          }`}
                      >
                        {formatDowntime(downtimeMins)}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#edf1f7]">
                    <p className="text-[#64748b] font-semibold mb-1">
                      Initial Issue / Problem Description
                    </p>
                    <p className="text-[#0f172a] leading-relaxed">
                      {selectedBreakdown.problemDescription || '—'}
                    </p>
                  </div>
                </div>

                {/* 2. Breakdown Call Slip & Handover Details */}
                <div
                  className={`p-4 rounded-xl border space-y-3 ${hasCallSlipUpdate
                    ? 'bg-[#f0fdf4] border-[#bbf7d0]'
                    : 'bg-[#f8fafc] border-[#edf1f7]'
                    }`}
                >
                  <h4
                    className={`font-extrabold flex items-center gap-1.5 ${hasCallSlipUpdate ? 'text-[#15803d]' : 'text-[#0f172a]'
                      }`}
                  >
                    <Wrench className="w-4 h-4" />
                    <span>Call Slip &amp; Handover Details</span>
                  </h4>

                  {hasCallSlipUpdate ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <p className="font-bold text-[#334155]">Complain By</p>
                        <p className="text-[#0f172a] font-semibold mt-0.5">
                          {selectedBreakdown.complainBy || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#334155]">Attended By</p>
                        <p className="text-[#0f172a] font-semibold mt-0.5">
                          {selectedBreakdown.attendedBy || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#334155]">
                          Hand Over Date / Time
                        </p>
                        <p className="text-[#0f172a] mt-0.5">
                          {formatDateTimeDisplay(
                            selectedBreakdown.handoverDateTime
                          )}
                        </p>
                      </div>
                      <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <p className="font-bold text-[#334155]">
                            Corrective Action
                          </p>
                          <p className="text-[#0f172a] mt-0.5 leading-relaxed">
                            {selectedBreakdown.correctiveAction || '—'}
                          </p>
                        </div>
                        <div>
                          <p className="font-bold text-[#334155]">
                            Root Cause
                          </p>
                          <p className="text-[#0f172a] mt-0.5 leading-relaxed">
                            {selectedBreakdown.rootCause ||
                              linkedRca?.finalRootCause ||
                              '—'}
                          </p>
                        </div>
                        <div>
                          <p className="font-bold text-[#334155]">
                            Preventive Action
                          </p>
                          <p className="text-[#0f172a] mt-0.5 leading-relaxed">
                            {selectedBreakdown.preventiveAction ||
                              selectedBreakdown.preventive_action ||
                              linkedRca?.preventionPlan ||
                              '—'}
                          </p>
                        </div>
                      </div>
                      <div>
                        <p className="font-bold text-[#334155]">
                          Machine Start Time
                        </p>
                        <p className="text-[#0f172a] mt-0.5">
                          {formatMachineStartTimeDisplay(
                            selectedBreakdown.startMachineTime ||
                              selectedBreakdown.machineStartTime ||
                              selectedBreakdown.machine_start_time ||
                              selectedBreakdown.start_machine_time
                          )}
                        </p>
                      </div>
                      <div className="sm:col-span-3">
                        <p className="font-bold text-[#334155]">
                          Spare Parts Used
                        </p>
                        {Array.isArray(selectedBreakdown.sparePartsUsed) &&
                        selectedBreakdown.sparePartsUsed.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {selectedBreakdown.sparePartsUsed.map((sp, idx) => (
                              <span
                                key={`${sp.partCode || idx}-${idx}`}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-white border border-[#bbf7d0] text-[#15803d] font-semibold"
                              >
                                {sp.partCode} — {sp.partName || sp.name || sp.partCode} (
                                {sp.quantityUsed ?? sp.quantity ?? sp.qty}{' '}
                                {sp.unit || 'pcs'})
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[#64748b] mt-0.5">None</p>
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-[#334155]">
                          Production Incharge
                        </p>
                        <p className="text-[#0f172a] mt-0.5">
                          {selectedBreakdown.productionInchargeSig || 'Pending'}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#334155]">
                          Maintenance Incharge
                        </p>
                        <p className="text-[#0f172a] mt-0.5">
                          {selectedBreakdown.maintenanceInchargeSig || 'Pending'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[#64748b] italic">
                      Pending engineer call slip update.
                    </p>
                  )}
                </div>

                {/* 3. RCA & Approval (only when > 30 mins / Major or RCA exists) */}
                {showRcaSection && (
                  <div className="p-4 rounded-xl bg-[#eef4ff]/50 border border-[#dce7ff] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <FileText className="w-4 h-4 text-[#0c1bd6]" />
                        <span className="font-extrabold text-[#0f172a]">
                          RCA &amp; Approval:
                        </span>
                        <StatusBadge
                          status={rcaStatusLabel}
                          variant={
                            RCA_STATUS_VARIANTS[rcaStatusLabel] ||
                            (exceeds30 ? 'red' : 'gray')
                          }
                          showDot={rcaStatusLabel !== 'Not Required'}
                          className="px-2.5 py-0.5 text-[11px]"
                        />
                      </div>
                      <p className="text-[#475569]">
                        {linkedRca
                          ? canCloseRca
                            ? `RCA ${linkedRca.rcaId} submitted. Review and approve from RCA Management.`
                            : `RCA ${linkedRca.rcaId} is linked to this breakdown.`
                          : 'Downtime exceeded 30 minutes. Engineer must submit RCA before Admin approval.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canCloseRca && linkedRca && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetRcaId = linkedRca.rcaId;
                            setSelectedBreakdownId(null);
                            navigate(
                              `/breakdowns/rca/report?rcaId=${encodeURIComponent(
                                targetRcaId
                              )}`
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Approve / View RCA</span>
                        </button>
                      )}

                      {canSubmitRca && exceeds30 && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = selectedBreakdown.breakdownId;
                            setSelectedBreakdownId(null);
                            navigate(
                              `/breakdowns/rca/form?breakdownId=${encodeURIComponent(
                                targetId
                              )}`
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>
                            {linkedRca ? 'View RCA Report' : 'Fill RCA'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Closure Info (when Closed via RCA Management) */}
                {selectedBreakdown.status === 'Closed' && (
                  <div className="p-4 rounded-xl bg-[#e8f8ef]/60 border border-[#bbf7d0] space-y-1.5">
                    <h4 className="font-extrabold text-[#15803d] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#16a34a]" />
                      <span>Closure Summary</span>
                    </h4>
                    {selectedBreakdown.adminRemarks && (
                      <p className="text-[#334155]">
                        {selectedBreakdown.adminRemarks}
                      </p>
                    )}
                    {selectedBreakdown.closedBy && (
                      <p className="text-[11px] text-[#475569]">
                        Closed by{' '}
                        <strong className="text-[#0f172a]">
                          {selectedBreakdown.closedBy}
                        </strong>{' '}
                        at <strong>{selectedBreakdown.closedAt}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
      </Modal>
      {/* Modal 4: Admin Delete Breakdown Confirmation */}
      <Modal
        isOpen={isAdmin && Boolean(deletingBreakdown)}
        onClose={() => {
          if (!isDeleting) {
            setDeletingBreakdown(null);
            setDeleteError('');
          }
        }}
        title="Delete Breakdown Record"
        subtitle={deletingBreakdown ? `Breakdown: ${deletingBreakdown.breakdownId}` : ''}
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          <p className="text-[#334155] font-medium leading-relaxed">
            Are you sure you want to delete breakdown{' '}
            <strong className="text-[#0f172a]">{deletingBreakdown?.breakdownId}</strong>{' '}
            for <strong className="text-[#0c1bd6]">{deletingBreakdown?.machineId}</strong>? Any linked RCA draft/report will also be removed.
          </p>
          {deleteError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
              {deleteError}
            </div>
          )}
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => {
                setDeletingBreakdown(null);
                setDeleteError('');
              }}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDeleteBreakdown}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isDeleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>{isDeleting ? 'Deleting...' : 'Delete Breakdown'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default BreakdownManagement;
