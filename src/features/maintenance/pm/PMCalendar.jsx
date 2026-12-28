import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Loader2, RotateCcw, Table2 } from 'lucide-react';
import { useMaintenance } from '../../../context/MaintenanceContext';
import { useMachines } from '../../../context/MachineContext';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import PMScheduleManagerModal from './PMScheduleManagerModal';
import PMCalendarView from './PMCalendarView';
import { formatIsoDate } from '../machines/checksheetService';
import {
  useMachineCascadeFilters,
  getMachineSrNo,
} from '../machines/useMachineCascadeFilters';
import {
  buildChecksheetIdentityKey,
  findDuplicatePmSchedule,
  getNextCycleDate,
} from './pmScheduleRecurrence';
import { getPmChecksheetRowsForFrequency } from '../machines/pmChecksheetData';
import { getSupportedFrequenciesForAuxiliary } from '../machines/checksheetData';
import { CHECKLIST_STATUS_VARIANTS } from './pmChecklistData';

const INSPECTION_FREQUENCY_OPTIONS = ['Daily', 'Weekly', 'Monthly'];
const PM_ONLY_FREQUENCY_OPTIONS = ['Quarterly', 'Half-Yearly', 'Yearly'];
const PM_FREQUENCY_OPTIONS = [
  ...INSPECTION_FREQUENCY_OPTIONS,
  ...PM_ONLY_FREQUENCY_OPTIONS,
];
const isInspectionFrequency = (freq) =>
  INSPECTION_FREQUENCY_OPTIONS.includes(String(freq || '').trim());

const buildAuxiliaryOptionsWithHrtc = (
  baseList,
  isImmSelected,
  selectedMachine
) => {
  const base = Array.isArray(baseList) ? baseList : [];
  if (!isImmSelected || !selectedMachine) return base;
  const hasHrtc = base.some((item) =>
    /\bhrtc\b|hot runner/i.test(`${item?.name || ''} ${item?.subCategory || ''}`)
  );
  if (hasHrtc) return base;
  return [
    ...base,
    {
      filterKey: 'aux-virtual-hrtc',
      name: 'HRTC',
      subCategory: 'Hot Runner Temp Controller',
      isVirtualHrtc: true,
    },
  ];
};
const TECHNICIANS_POOL_LABEL = 'All Technicians';

const buildInitialPmForm = (defaultMachineId = '') => ({
  scheduledDate: formatIsoDate(new Date()),
  scheduledTime: '10:00',
  machineId: defaultMachineId,
  subMachineId: null,
  frequency: 'Quarterly',
  notes: '',
});

const PMCalendar = () => {
  const navigate = useNavigate();
  const {
    pmTasks,
    isPmLoading,
    pmError,
    refreshPmChecklists,
    addPmTask,
    updatePmTask,
    deletePmTask,
  } = useMaintenance();
  const {
    machines = [],
    inspectionSchedules = [],
    inspectionTasks = [],
    isInspectionsLoading = false,
    inspectionsError = '',
    refreshInspections,
    addInspectionSchedule,
    updateInspectionSchedule,
    deleteInspectionSchedule,
  } = useMachines();
  const { activeRole, user, hasPermission } = useAuth();
  const { notify } = useNotifications();

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isAdminUser = normalizedRole === 'admin';
  const isProductionEngineerUser = normalizedRole === 'production engineer';
  const isEngineerUser = normalizedRole === 'engineer';
  const isTechnicianUser = normalizedRole === 'technician';

  const canViewPm =
    !isProductionEngineerUser &&
    (isAdminUser ||
      isEngineerUser ||
      isTechnicianUser ||
      hasPermission('pm.view_calendar') ||
      hasPermission('inspections.view'));

  // Step 1: Only Admin & Engineer can create/edit PM schedules (pool-assigned to All Technicians)
  const canManagePmSchedules =
    canViewPm && (isAdminUser || isEngineerUser);

  // Machine options strictly from live MachineContext (API-backed)
  const machineOptions = useMemo(
    () =>
      (machines || [])
        .filter((m) => m && m.id != null)
        .map((m) => ({
          id: String(m.id),
          name: m.name || m.MachineName || String(m.id),
          model: m.model || m.Model || '',
          line: m.line || m.equipmentType || m.category || 'Production Line',
        })),
    [machines]
  );

  // Merge live PM schedules (/api/pm — Quarterly/Half-Yearly/Yearly) and
  // live Inspection schedules (/api/inspections — Daily/Weekly/Monthly) into one unified PM list
  // sorted reverse-chronologically so newly scheduled items always appear at the top.
  const roleScopedPmTasks = useMemo(() => {
    const normalizedPm = (pmTasks || []).map((t) => ({
      ...t,
      source: 'pm',
      checksheetType: t.checksheetType || 'pm',
      createdAt: Number(t.createdAt ?? t.pm_id ?? 0) || 0,
    }));

    const taskByScheduleId = new Map();
    const taskByRecordId = new Map();
    (inspectionTasks || []).forEach((t) => {
      if (t?.scheduleId) taskByScheduleId.set(t.scheduleId, t);
      if (t?.checksheetRecordId) taskByRecordId.set(t.checksheetRecordId, t);
    });

    const normalizedInspections = (inspectionSchedules || []).map((sched) => {
      const linkedTask =
        (sched.scheduleId ? taskByScheduleId.get(sched.scheduleId) : null) ||
        (sched.recordId ? taskByRecordId.get(sched.recordId) : null) ||
        null;
      const scheduleCode =
        sched.scheduleId ||
        sched.recordId ||
        (sched.inspection_id != null ? `PM-${sched.inspection_id}` : '');
      const rawStatus = linkedTask?.status || sched.status || 'Scheduled';
      const normalizedStatus =
        rawStatus === 'Pending' || rawStatus === 'Open'
          ? 'Scheduled'
          : rawStatus;

      return {
        source: 'inspection',
        checksheetType: sched.checksheetType || 'inspection',
        createdAt: Number(sched.createdAt ?? sched.inspection_id ?? 0) || 0,
        pmId: scheduleCode,
        machineId: String(sched.machineId ?? ''),
        machineName: sched.machineName || '',
        mainMachine: sched.main_machine || sched.line || '',
        line: sched.line || 'Production Line',
        subMachineId: sched.sub_machine_id ?? sched.subMachineId ?? null,
        subMachineName: sched.sub_machine_name || sched.subMachineName || '',
        subCategory: sched.sub_category || sched.subCategory || '',
        frequency: sched.frequency || 'Daily',
        scheduledDate:
          sched.startDate ||
          linkedTask?.scheduledDueDate ||
          sched.scheduledDueDate ||
          sched.monthYear ||
          '',
        startDate:
          sched.startDate ||
          linkedTask?.scheduledDueDate ||
          sched.scheduledDueDate ||
          sched.monthYear ||
          '',
        stopDate: sched.stopDate || sched.endDate || '',
        endDate: sched.endDate || sched.stopDate || '',
        scheduledTime: '',
        engineer: sched.engineerName || 'Engineer',
        assignedTechnician:
          sched.technicianName && sched.technicianName !== 'Unassigned'
            ? sched.technicianName
            : TECHNICIANS_POOL_LABEL,
        assignedTechnicianCode: sched.technicianCode || '',
        status: normalizedStatus,
        notes: sched.notes || sched.remarks || '',
        _inspectionSchedule: sched,
        _inspectionTask: linkedTask || null,
      };
    });

    return [...normalizedPm, ...normalizedInspections].sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );
  }, [pmTasks, inspectionSchedules, inspectionTasks]);

  const combinedLoading = isPmLoading || isInspectionsLoading;
  const combinedError = [pmError, inspectionsError].filter(Boolean).join(' • ');

  const handleRefreshAll = () => {
    refreshPmChecklists();
    if (typeof refreshInspections === 'function') {
      refreshInspections();
    }
  };

  // Active view tab: 'calendar' (default first) | 'table'
  const [activeViewTab, setActiveViewTab] = useState('calendar');

  // Modals for Create / Edit forms only (list is rendered inline)
  const [isAddPmOpen, setIsAddPmOpen] = useState(false);
  const [editingPmTask, setEditingPmTask] = useState(null);
  const [isSubmittingPm, setIsSubmittingPm] = useState(false);
  const isSubmittingPmRef = useRef(false);
  const [scheduleError, setScheduleError] = useState('');
  const [formData, setFormData] = useState(() => buildInitialPmForm());
  const [editFormData, setEditFormData] = useState({
    scheduledDate: '',
    stopDate: '',
    scheduledTime: '10:00',
    frequency: 'Quarterly',
    notes: '',
  });

  // Shared 3-level cascading machine selection filters for Add PM modal (lazy-enabled only when modal is open)
  const {
    filter1MainMachine,
    setFilter1MainMachine,
    filter2MachineId,
    setFilter2MachineId,
    filter3SubMachineId,
    setFilter3SubMachineId,
    mainGroupFilterOptions,
    machinesForFilter1,
    matchingAuxiliaryMachines,
    selectedFilter2Machine,
    selectedFilter3Item,
    isImmSelected,
    isFilter1Loading,
    isSubLoading,
  } = useMachineCascadeFilters({ enabled: canManagePmSchedules && isAddPmOpen });

  const handleCascadeFilter1Change = (nextMainMachine) => {
    setFilter1MainMachine(nextMainMachine);
    setFilter2MachineId('');
    setFilter3SubMachineId('');
    setFormData((prev) => ({
      ...prev,
      machineId: '',
      subMachineId: null,
    }));
  };

  const handleCascadeFilter2Change = (nextMachineId) => {
    setFilter2MachineId(nextMachineId);
    setFilter3SubMachineId('');
    setFormData((prev) => ({
      ...prev,
      machineId: nextMachineId,
      subMachineId: null,
    }));
  };

  // Shared 3-level cascading filters for Schedule Maintenance views (Calendar + Table)
  const {
    filter1MainMachine: viewFilter1,
    setFilter1MainMachine: setViewFilter1,
    filter2MachineId: viewFilter2,
    setFilter2MachineId: setViewFilter2,
    filter3SubMachineId: viewFilter3,
    setFilter3SubMachineId: setViewFilter3,
    mainGroupFilterOptions: viewMainGroupOptions,
    machinesForFilter1: viewMachinesForFilter1,
    matchingAuxiliaryMachines: viewMatchingAux,
    selectedFilter2Machine: viewSelectedMachine,
    isImmSelected: isViewImmSelected,
    isFilter1Loading: isViewFilter1Loading,
    isSubLoading: isViewSubLoading,
  } = useMachineCascadeFilters({ enabled: canViewPm });

  const viewAuxiliaryOptions = useMemo(
    () =>
      buildAuxiliaryOptionsWithHrtc(
        viewMatchingAux,
        isViewImmSelected,
        viewSelectedMachine
      ),
    [viewMatchingAux, isViewImmSelected, viewSelectedMachine]
  );

  const selectedViewAuxItem = useMemo(
    () => viewAuxiliaryOptions.find((a) => a.filterKey === viewFilter3) || null,
    [viewAuxiliaryOptions, viewFilter3]
  );

  const handleViewFilter1Change = (nextMain) => {
    setViewFilter1(nextMain);
    setViewFilter2('');
    setViewFilter3('');
  };

  const handleViewFilter2Change = (nextMachineId) => {
    setViewFilter2(nextMachineId);
    setViewFilter3('');
  };

  const handleResetViewFilters = () => {
    setViewFilter1('');
    setViewFilter2('');
    setViewFilter3('');
  };

  const hasActiveViewFilters = Boolean(
    viewFilter1 || viewFilter2 || viewFilter3
  );

  // Apply the 3 cascading toolbar filters identically to BOTH Calendar View and Table View
  const filteredPmTasks = useMemo(() => {
    if (!hasActiveViewFilters) return roleScopedPmTasks;

    const filter1Norm = viewFilter1.trim().toLowerCase();
    const filter1MachineIdSet = new Set(
      viewMachinesForFilter1.map((m) => String(m.id))
    );

    return roleScopedPmTasks.filter((task) => {
      // Level 1: Main Machine
      if (filter1Norm) {
        const taskMainNorm = String(task.mainMachine || task.line || '')
          .trim()
          .toLowerCase();
        const matchesMainText =
          taskMainNorm === filter1Norm ||
          taskMainNorm.includes(filter1Norm) ||
          filter1Norm.includes(taskMainNorm);
        const matchesMainId = filter1MachineIdSet.has(String(task.machineId));
        if (!matchesMainText && !matchesMainId) return false;
      }

      // Level 3 (when a standalone auxiliary machine in MachineList is selected)
      if (
        selectedViewAuxItem &&
        !selectedViewAuxItem.isSubMachine &&
        !selectedViewAuxItem.isVirtualHrtc
      ) {
        return String(task.machineId) === String(selectedViewAuxItem.id);
      }

      // Level 2: Machine Name
      if (viewFilter2) {
        if (String(task.machineId) !== String(viewFilter2)) return false;
      }

      // Level 3: Sub-machine / Virtual HRTC auxiliary
      if (selectedViewAuxItem) {
        if (selectedViewAuxItem.isVirtualHrtc) {
          const isHrtcTask =
            String(task.subMachineId || '') === 'virtual-hrtc' ||
            /\bhrtc\b|hot runner/i.test(
              `${task.subMachineName || ''} ${task.subCategory || ''}`
            );
          if (!isHrtcTask) return false;
        } else {
          const targetSubId = String(
            selectedViewAuxItem.subMachineId ?? selectedViewAuxItem.id ?? ''
          );
          const taskSubId =
            task.subMachineId != null ? String(task.subMachineId) : '';
          const matchesSubId = Boolean(targetSubId) && taskSubId === targetSubId;
          const auxNameNorm = String(selectedViewAuxItem.name || '')
            .trim()
            .toLowerCase();
          const taskSubNameNorm = String(task.subMachineName || '')
            .trim()
            .toLowerCase();
          const matchesSubName =
            Boolean(auxNameNorm) && taskSubNameNorm === auxNameNorm;
          if (!matchesSubId && !matchesSubName) return false;
        }
      }

      return true;
    });
  }, [
    roleScopedPmTasks,
    hasActiveViewFilters,
    viewFilter1,
    viewFilter2,
    viewMachinesForFilter1,
    selectedViewAuxItem,
  ]);

  // Include HRTC as an auxiliary option alongside live sub-machines (MTC, Twin Loader, Hopper Dryer, Robot Arm)
  const addPmAuxiliaryOptions = useMemo(
    () =>
      buildAuxiliaryOptionsWithHrtc(
        matchingAuxiliaryMachines,
        isImmSelected,
        selectedFilter2Machine
      ),
    [matchingAuxiliaryMachines, isImmSelected, selectedFilter2Machine]
  );

  const isVirtualHrtcSelected = filter3SubMachineId === 'aux-virtual-hrtc';

  const selectedAddPmAuxItem = useMemo(
    () =>
      addPmAuxiliaryOptions.find((a) => a.filterKey === filter3SubMachineId) ||
      null,
    [addPmAuxiliaryOptions, filter3SubMachineId]
  );

  const allowedAddPmFrequencies = useMemo(() => {
    if (!selectedAddPmAuxItem) return PM_FREQUENCY_OPTIONS;
    return getSupportedFrequenciesForAuxiliary(
      selectedAddPmAuxItem.name,
      selectedAddPmAuxItem.subCategory,
      selectedAddPmAuxItem.filterKey
    );
  }, [selectedAddPmAuxItem]);

  const handleCascadeFilter3Change = (nextAuxKey) => {
    setFilter3SubMachineId(nextAuxKey);
    const matchedAux = nextAuxKey
      ? addPmAuxiliaryOptions.find((a) => a.filterKey === nextAuxKey) || null
      : null;
    const nextAllowedFreqs = matchedAux
      ? getSupportedFrequenciesForAuxiliary(
        matchedAux.name,
        matchedAux.subCategory,
        matchedAux.filterKey
      )
      : PM_FREQUENCY_OPTIONS;

    if (!nextAuxKey || nextAuxKey === 'aux-virtual-hrtc') {
      setFormData((prev) => ({
        ...prev,
        machineId: selectedFilter2Machine
          ? String(selectedFilter2Machine.id)
          : filter2MachineId,
        subMachineId: null,
        frequency: nextAllowedFreqs.includes(prev.frequency)
          ? prev.frequency
          : nextAllowedFreqs[0],
      }));
      return;
    }

    if (matchedAux) {
      if (matchedAux.isSubMachine) {
        setFormData((prev) => ({
          ...prev,
          machineId: selectedFilter2Machine
            ? String(selectedFilter2Machine.id)
            : filter2MachineId,
          subMachineId: matchedAux.subMachineId ?? matchedAux.id ?? null,
          frequency: nextAllowedFreqs.includes(prev.frequency)
            ? prev.frequency
            : nextAllowedFreqs[0],
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          machineId: String(matchedAux.id),
          subMachineId: null,
          frequency: nextAllowedFreqs.includes(prev.frequency)
            ? prev.frequency
            : nextAllowedFreqs[0],
        }));
      }
    }
  };

  const handleOpenAddPm = () => {
    if (!canManagePmSchedules) return;
    setScheduleError('');
    setFilter1MainMachine('');
    setFilter2MachineId('');
    setFilter3SubMachineId('');
    setFormData(buildInitialPmForm(''));
    setIsAddPmOpen(true);
  };

  const handleOpenEditPm = (task) => {
    if (!canManagePmSchedules || !task) return;
    setScheduleError('');
    setEditingPmTask(task);
    setEditFormData({
      scheduledDate: task.scheduledDate || formatIsoDate(new Date()),
      stopDate: task.stopDate || task.endDate || '',
      scheduledTime: task.scheduledTime || '10:00',
      frequency: PM_FREQUENCY_OPTIONS.includes(task.frequency)
        ? task.frequency
        : 'Quarterly',
      notes: task.notes || '',
    });
  };

  const handleAddPmSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingPmRef.current) return;
    if (!canManagePmSchedules) return;
    if (!formData.scheduledDate) {
      setScheduleError('Please select a Start Date.');
      return;
    }
    if (!filter1MainMachine || !filter2MachineId || !formData.machineId) {
      setScheduleError('Please select Machine Name and the specific Machine.');
      return;
    }
    if (!allowedAddPmFrequencies.includes(formData.frequency)) {
      setScheduleError(
        `${formData.frequency} maintenance is not supported for ${selectedAddPmAuxItem?.name || 'this equipment'}. Available: ${allowedAddPmFrequencies.join(', ')}.`
      );
      return;
    }

    const primaryMachine =
      (selectedFilter3Item && !selectedFilter3Item.isSubMachine
        ? selectedFilter3Item
        : selectedFilter2Machine) ||
      machineOptions.find((m) => String(m.id) === String(formData.machineId));
    if (!primaryMachine) {
      setScheduleError('Selected machine could not be resolved from server.');
      return;
    }

    const selectedMachine = {
      id: String(primaryMachine.id ?? formData.machineId),
      name:
        primaryMachine.name ||
        primaryMachine.MachineName ||
        String(formData.machineId),
      model: primaryMachine.model || primaryMachine.Model || '',
      line:
        primaryMachine.line ||
        primaryMachine.equipmentType ||
        primaryMachine.MainMachine ||
        filter1MainMachine ||
        'Production Line',
      subMachineId: formData.subMachineId ?? null,
    };

    const duplicateCheck = findDuplicatePmSchedule(roleScopedPmTasks, {
      machineId: selectedMachine.id,
      subMachineId: isVirtualHrtcSelected
        ? 'virtual-hrtc'
        : selectedMachine.subMachineId,
      frequency: formData.frequency,
      startDate: formData.scheduledDate,
    });
    if (duplicateCheck.isDuplicate) {
      setScheduleError(
        `This machine is already scheduled for ${formData.frequency} maintenance in this period (${duplicateCheck.periodLabel}).`
      );
      return;
    }

    isSubmittingPmRef.current = true;
    setIsSubmittingPm(true);
    setScheduleError('');

    try {
      const schedulerName = user?.fullName || user?.name || 'Engineer';

      if (isInspectionFrequency(formData.frequency)) {
        const result = await addInspectionSchedule({
          machineId: selectedMachine.id,
          subMachineId: selectedMachine.subMachineId,
          subMachineName: selectedAddPmAuxItem?.name || '',
          subCategory: selectedAddPmAuxItem?.subCategory || '',
          machineName: selectedMachine.name,
          frequency: formData.frequency,
          startDate: formData.scheduledDate,
          monthYear: String(formData.scheduledDate).slice(0, 7),
          assigned_to: null,
          technicianId: null,
          engineerId: user?.userId ?? user?.id ?? null,
          notes: formData.notes.trim(),
        });

        if (!result || !result.ok) {
          setScheduleError(result?.error || 'Unable to schedule PM task.');
          notify({
            type: 'error',
            title: 'PM Scheduling Failed',
            message: result?.error || 'Unable to schedule PM task.',
            route: '/pm/calendar',
          });
          return;
        }

        const createdId =
          result.schedule?.scheduleId ||
          result.schedule?.recordId ||
          'PM Schedule';
        setScheduleError('');
        setFilter1MainMachine('');
        setFilter2MachineId('');
        setFilter3SubMachineId('');
        setFormData(buildInitialPmForm(''));
        setIsAddPmOpen(false);
        notify({
          type: 'success',
          title: 'PM Scheduled',
          message:
            result.message ||
            `${createdId} (${selectedMachine.id} • ${formData.frequency}) scheduled for ${TECHNICIANS_POOL_LABEL}.`,
          roles: ['Admin', 'Engineer', 'Technician'],
          route: '/pm/calendar',
        });
        return;
      }

      const hrtcSeedItems = isVirtualHrtcSelected
        ? getPmChecksheetRowsForFrequency(formData.frequency, {
          areaGroup: 'hrtc',
        }).map((r) => ({
          s_no: String(r.no),
          area: 'HRTC',
          check_point: r.checkpoint,
          procedure_text: r.procedure || null,
          checking_method: r.method || null,
          specification: r.specification || null,
          frequency: r.freq || 'Q',
        }))
        : [];

      const newTask = {
        machineId: selectedMachine.id,
        subMachineId: selectedMachine.subMachineId,
        machineName: selectedMachine.name,
        model: selectedMachine.model || '',
        line: selectedMachine.line,
        frequency: formData.frequency,
        scheduledDate: formData.scheduledDate,
        scheduledTime: formData.scheduledTime || '10:00',
        assigned_to: null,
        engineer: schedulerName,
        engineerId: user?.userId ?? user?.id ?? null,
        assignedTechnician: TECHNICIANS_POOL_LABEL,
        assignedTechnicianId: null,
        assignedTechnicianCode: '',
        status: 'Scheduled',
        notes: formData.notes.trim(),
        ...(hrtcSeedItems.length > 0 ? { items: hrtcSeedItems } : {}),
      };

      const result = await addPmTask(newTask);
      if (!result || !result.ok) {
        setScheduleError(result?.error || 'Unable to schedule PM task.');
        notify({
          type: 'error',
          title: 'PM Scheduling Failed',
          message: result?.error || 'Unable to schedule PM task.',
          route: '/pm/calendar',
        });
        return;
      }

      const createdId = result.checklist?.pmId || 'PM Schedule';
      setScheduleError('');
      setFilter1MainMachine('');
      setFilter2MachineId('');
      setFilter3SubMachineId('');
      setFormData(buildInitialPmForm(''));
      setIsAddPmOpen(false);
      notify({
        type: 'success',
        title: 'PM Scheduled',
        message:
          result.message ||
          `${createdId} (${newTask.machineId} • ${newTask.frequency}) scheduled for ${TECHNICIANS_POOL_LABEL}.`,
        roles: ['Admin', 'Engineer', 'Technician'],
        route: '/pm/calendar',
      });
    } finally {
      isSubmittingPmRef.current = false;
      setIsSubmittingPm(false);
    }
  };

  const handleEditPmSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingPmRef.current) return;
    if (!canManagePmSchedules || !editingPmTask) return;
    if (!PM_FREQUENCY_OPTIONS.includes(editFormData.frequency)) {
      setScheduleError(
        'PM frequency must be Daily, Weekly, Monthly, Quarterly, Half-Yearly, or Yearly.'
      );
      return;
    }
    if (
      editFormData.stopDate &&
      editFormData.scheduledDate &&
      editFormData.stopDate < editFormData.scheduledDate
    ) {
      setScheduleError('Stop Date cannot be earlier than Start Date.');
      return;
    }

    isSubmittingPmRef.current = true;
    setIsSubmittingPm(true);
    setScheduleError('');

    try {
      const isEditingInspection = editingPmTask.source === 'inspection';
      const result = isEditingInspection
        ? await updateInspectionSchedule(editingPmTask.pmId, {
          machineId: editingPmTask.machineId,
          startDate: editFormData.scheduledDate,
          stopDate: editFormData.stopDate || '',
          endDate: editFormData.stopDate || '',
          monthYear: String(editFormData.scheduledDate).slice(0, 7),
          frequency: editFormData.frequency,
          assigned_to: null,
          technicianId: null,
        })
        : await updatePmTask(editingPmTask.pmId, {
          scheduledDate: editFormData.scheduledDate,
          stopDate: editFormData.stopDate || '',
          endDate: editFormData.stopDate || '',
          scheduledTime: editFormData.scheduledTime,
          frequency: editFormData.frequency,
          assigned_to: null,
          assignedTechnician: TECHNICIANS_POOL_LABEL,
          assignedTechnicianId: null,
          assignedTechnicianCode: '',
          notes: editFormData.notes.trim(),
        });

      if (!result || !result.ok) {
        setScheduleError(result?.error || 'Unable to update PM schedule.');
        return;
      }

      setScheduleError('');
      setEditingPmTask(null);
      notify({
        type: 'success',
        title: 'PM Schedule Updated',
        message:
          result.message ||
          `${editingPmTask.pmId} updated (${TECHNICIANS_POOL_LABEL}).`,
        roles: ['Admin', 'Engineer', 'Technician'],
        route: '/pm/calendar',
      });
    } finally {
      isSubmittingPmRef.current = false;
      setIsSubmittingPm(false);
    }
  };

  const handleDeletePmTask = async (task) => {
    if (!canManagePmSchedules || !task?.pmId) return;
    const result =
      task.source === 'inspection'
        ? await deleteInspectionSchedule(task.pmId)
        : await deletePmTask(task.pmId);
    if (!result?.ok) {
      notify({
        type: 'error',
        title: 'Delete Failed',
        message: result?.error || 'Unable to delete PM schedule.',
        route: '/pm/calendar',
      });
      return;
    }
    notify({
      type: 'info',
      title: 'PM Schedule Deleted',
      message: result.message || `${task.pmId} deleted.`,
      roles: ['Admin', 'Engineer'],
      route: '/pm/calendar',
    });
  };

  const handleOpenChecksheet = (taskOrId) => {
    const task =
      typeof taskOrId === 'object' && taskOrId !== null
        ? taskOrId
        : roleScopedPmTasks.find((t) => t.pmId === taskOrId) || null;

    if (
      task &&
      (task.source === 'inspection' || isInspectionFrequency(task.frequency))
    ) {
      const schedule = task._inspectionSchedule || {};
      const actualStartDate = task.startDate || task.scheduledDate || '';
      let effectiveDueDate = task._calendarIsoDate || actualStartDate;
      // When opened from Table View for a Daily schedule, use today's local date if today >= start_date,
      // otherwise use the schedule's actual start_date (never day 1)
      if (
        !task._calendarIsoDate &&
        String(task.frequency || '').trim().toLowerCase() === 'daily' &&
        actualStartDate
      ) {
        const todayIso = formatIsoDate(new Date());
        effectiveDueDate =
          todayIso >= actualStartDate ? todayIso : actualStartDate;
      }

      const targetIdentityKey = buildChecksheetIdentityKey({
        machineId: task.machineId || schedule.machineId,
        subMachineId: task.subMachineId ?? schedule.subMachineId ?? null,
        auxiliaryType:
          schedule.auxiliaryType ||
          task.subMachineName ||
          schedule.subMachineName ||
          '',
        frequency: task.frequency,
        date: effectiveDueDate,
      });

      // Verify whether a live API record exists for this exact period (YYYY-MM)
      const periodMatchedTask = targetIdentityKey
        ? roleScopedPmTasks.find((candidate) => {
            if (candidate.source !== 'inspection' && !isInspectionFrequency(candidate.frequency)) {
              return false;
            }
            const candDate = candidate.startDate || candidate.scheduledDate || '';
            const candKey = buildChecksheetIdentityKey({
              machineId: candidate.machineId,
              subMachineId: candidate.subMachineId ?? candidate._inspectionSchedule?.subMachineId ?? null,
              auxiliaryType:
                candidate._inspectionSchedule?.auxiliaryType ||
                candidate.subMachineName ||
                '',
              frequency: candidate.frequency,
              date: candDate,
            });
            return Boolean(candKey) && candKey === targetIdentityKey;
          }) || null
        : null;

      const isNewPeriodCycle = Boolean(task._isNewCycle) || (Boolean(targetIdentityKey) && !periodMatchedTask);
      const resolvedTask = periodMatchedTask || task;
      const resolvedSchedule = resolvedTask._inspectionSchedule || {};
      const resolvedLinked = resolvedTask._inspectionTask || {};

      const params = new URLSearchParams();
      params.set('id', resolvedTask.machineId || resolvedSchedule.machineId || '');
      if (resolvedTask.frequency) params.set('frequency', resolvedTask.frequency);
      if (effectiveDueDate) params.set('dueDate', effectiveDueDate);

      if (isNewPeriodCycle) {
        // Fresh blank checksheet for the new period — never pass previous period's recordId/scheduleId/taskId
        params.set('newCycle', '1');
        if (schedule.isAuxiliaryPm || resolvedSchedule.isAuxiliaryPm) {
          params.set('aux', '1');
        }
        const subId = task.subMachineId ?? schedule.subMachineId ?? '';
        const subName = task.subMachineName || schedule.subMachineName || '';
        const subCat = task.subCategory || schedule.subCategory || '';
        const auxType = schedule.auxiliaryType || '';
        if (subId !== '' && subId != null) params.set('subMachineId', String(subId));
        if (subName) params.set('subMachineName', subName);
        if (subCat) params.set('subCategory', subCat);
        if (auxType) params.set('auxType', auxType);
      } else {
        if (resolvedLinked.taskId || resolvedSchedule.recordId) {
          params.set('taskId', resolvedLinked.taskId || resolvedSchedule.recordId);
        }
        if (resolvedSchedule.scheduleId || resolvedTask.pmId) {
          params.set('scheduleId', resolvedSchedule.scheduleId || resolvedTask.pmId);
        }
        if (resolvedLinked.checksheetRecordId || resolvedSchedule.recordId) {
          params.set(
            'recordId',
            resolvedLinked.checksheetRecordId || resolvedSchedule.recordId
          );
        }
        if (resolvedSchedule.isAuxiliaryPm) {
          params.set('aux', '1');
        }
      }
      navigate(`/machines/checksheet?${params.toString()}`);
      return;
    }

    // Quarterly / Half-Yearly / Yearly (STD/MNT/F06)
    if (task && task._isNewCycle) {
      const effectiveDueDate = task._calendarIsoDate || task.startDate || task.scheduledDate || '';
      const targetIdentityKey = buildChecksheetIdentityKey({
        machineId: task.machineId,
        subMachineId: task.subMachineId ?? null,
        auxiliaryType: task.subMachineName || '',
        frequency: task.frequency,
        date: effectiveDueDate,
      });

      const periodMatchedPm = targetIdentityKey
        ? roleScopedPmTasks.find((candidate) => {
            if (candidate.source !== 'pm') return false;
            const candKey = buildChecksheetIdentityKey({
              machineId: candidate.machineId,
              subMachineId: candidate.subMachineId ?? null,
              auxiliaryType: candidate.subMachineName || '',
              frequency: candidate.frequency,
              date: candidate.startDate || candidate.scheduledDate || '',
            });
            return Boolean(candKey) && candKey === targetIdentityKey;
          }) || null
        : null;

      if (periodMatchedPm?.pmId) {
        navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(periodMatchedPm.pmId)}`);
        return;
      }

      const params = new URLSearchParams();
      params.set('newCycle', '1');
      if (task.machineId) params.set('machineId', String(task.machineId));
      if (task.frequency) params.set('frequency', task.frequency);
      if (effectiveDueDate) params.set('dueDate', effectiveDueDate);
      if (task.scheduledTime) params.set('scheduledTime', task.scheduledTime);
      if (task.subMachineId != null && String(task.subMachineId).trim() !== '') {
        params.set('subMachineId', String(task.subMachineId));
      }
      if (task.subMachineName) params.set('subMachineName', task.subMachineName);
      if (task.subCategory) params.set('subCategory', task.subCategory);
      navigate(`/machines/pm-checksheet?${params.toString()}`);
      return;
    }

    const pmId = typeof taskOrId === 'string' ? taskOrId : task?.pmId;
    if (pmId) {
      navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(pmId)}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Calendar View / Table View Tab Switcher (Calendar first, then Table) */}
      {canViewPm && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center bg-white border border-[#edf1f7] p-1 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.03)] gap-1">
              <button
                type="button"
                onClick={() => setActiveViewTab('calendar')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${activeViewTab === 'calendar'
                  ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                  : 'text-[#475569] hover:text-[#0c1bd6] hover:bg-[#f3f6fb]'
                  }`}
              >
                <CalendarDays className="w-4 h-4" />
                <span>Calendar View</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveViewTab('table')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${activeViewTab === 'table'
                  ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                  : 'text-[#475569] hover:text-[#0c1bd6] hover:bg-[#f3f6fb]'
                  }`}
              >
                <Table2 className="w-4 h-4" />
                <span>Table View</span>
              </button>
            </div>
          </div>

          {/* Shared 3-Level Machine Hierarchy Filters (applies to BOTH Calendar & Table Views) */}
          <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_10px_rgba(15,23,42,0.03)] px-4 py-3">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                {/* 1st Filter: Select Machine Name (Main Machine group) */}
                <select
                  aria-label="Filter by Main Machine"
                  value={viewFilter1}
                  onChange={(e) => handleViewFilter1Change(e.target.value)}
                  className="w-full h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                >
                  <option value="">All Machine Names</option>
                  {viewMainGroupOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>

                {/* 2nd Filter: Machine within selected Main Machine */}
                <select
                  aria-label="Filter by Machine"
                  value={viewFilter2}
                  onChange={(e) => handleViewFilter2Change(e.target.value)}
                  disabled={!viewFilter1 || isViewFilter1Loading}
                  className="w-full h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {!viewFilter1 ? (
                    <option value="">Select Machine Name First</option>
                  ) : isViewFilter1Loading ? (
                    <option value="">Loading machines...</option>
                  ) : (
                    <>
                      <option value="">
                        All {viewFilter1} ({viewMachinesForFilter1.length})
                      </option>
                      {viewMachinesForFilter1.map((m) => {
                        const srNo = getMachineSrNo(m);
                        return (
                          <option key={m.id} value={String(m.id)}>
                            {m.name}
                            {srNo ? ` (SR No: ${srNo})` : ''}
                          </option>
                        );
                      })}
                    </>
                  )}
                </select>

                {/* 3rd Filter: Auxiliary Machine matching SR No (Injection Moulding only) */}
                <select
                  aria-label="Filter by Auxiliary Machine"
                  value={viewFilter3}
                  onChange={(e) => setViewFilter3(e.target.value)}
                  disabled={
                    !isViewImmSelected ||
                    !viewSelectedMachine ||
                    isViewSubLoading ||
                    viewAuxiliaryOptions.length === 0
                  }
                  className="w-full h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {viewFilter1 && !isViewImmSelected ? (
                    <option value="">Not Applicable</option>
                  ) : !isViewImmSelected || !viewSelectedMachine ? (
                    <option value="">All Auxiliary Machines</option>
                  ) : isViewSubLoading ? (
                    <option value="">Loading auxiliary machines...</option>
                  ) : viewAuxiliaryOptions.length === 0 ? (
                    <option value="">No matching auxiliary machines</option>
                  ) : (
                    <>
                      <option value="">
                        All Auxiliary Machines ({viewAuxiliaryOptions.length})
                      </option>
                      {viewAuxiliaryOptions.map((item) => (
                        <option key={item.filterKey} value={item.filterKey}>
                          {item.name}
                          {item.subCategory ? ` — ${item.subCategory}` : ''}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              {hasActiveViewFilters && (
                <button
                  type="button"
                  onClick={handleResetViewFilters}
                  className="h-9 px-3.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 1: Calendar View */}
      {canViewPm && activeViewTab === 'calendar' && (
        <PMCalendarView
          pmTasks={filteredPmTasks}
          isLoading={combinedLoading}
          canSchedulePm={canManagePmSchedules}
          onOpenAddPm={handleOpenAddPm}
          onOpenPmChecksheet={handleOpenChecksheet}
        />
      )}

      {/* Tab 2: Table View */}
      {canViewPm && activeViewTab === 'table' && (
        <PMScheduleManagerModal
          inline
          pmTasks={filteredPmTasks}
          isLoading={combinedLoading}
          errorMessage={combinedError}
          onRefresh={handleRefreshAll}
          canSchedulePm={canManagePmSchedules}
          onOpenAddPm={handleOpenAddPm}
          onEditPmTask={handleOpenEditPm}
          onDeletePmTask={handleDeletePmTask}
          onOpenPmChecksheet={handleOpenChecksheet}
        />
      )}

      {/* Modal: Add PM Schedule (Admin & Engineer only — assigned to All Technicians pool) */}
      <Modal
        isOpen={canManagePmSchedules && isAddPmOpen}
        onClose={() => {
          if (!isSubmittingPmRef.current) setIsAddPmOpen(false);
        }}
        title="Schedule New Preventive Maintenance"
        subtitle="Select machine, PM date, and frequency (available to all Technicians)"
      >
        <form onSubmit={handleAddPmSubmit} className="p-6 space-y-4">
          {scheduleError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] text-xs font-bold">
              {scheduleError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={formData.scheduledDate}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    scheduledDate: e.target.value,
                  }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Scheduled Time *
              </label>
              <input
                type="time"
                required
                value={formData.scheduledTime}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    scheduledTime: e.target.value,
                  }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>
          </div>

          {/* 3 Cascading Machine Selection Filters (matching Machine Status) */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
              Machine Selection *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* 1st Filter: Select Machine Name (Main Machine group) */}
              <select
                required
                aria-label="Select Machine Name"
                value={filter1MainMachine}
                onChange={(e) => handleCascadeFilter1Change(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                <option value="">Select Machine Name</option>
                {mainGroupFilterOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              {/* 2nd Filter: Machine within selected Main Machine */}
              <select
                required
                aria-label="Select Machine"
                value={filter2MachineId}
                onChange={(e) => handleCascadeFilter2Change(e.target.value)}
                disabled={!filter1MainMachine || isFilter1Loading}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {!filter1MainMachine ? (
                  <option value="">Select Machine Name First</option>
                ) : isFilter1Loading ? (
                  <option value="">Loading machines...</option>
                ) : (
                  <>
                    <option value="">
                      Select {filter1MainMachine} ({machinesForFilter1.length})
                    </option>
                    {machinesForFilter1.map((m) => {
                      const srNo = getMachineSrNo(m);
                      return (
                        <option key={m.id} value={String(m.id)}>
                          {m.name}
                          {srNo ? ` (SR No: ${srNo})` : ''}
                        </option>
                      );
                    })}
                  </>
                )}
              </select>

              {/* 3rd Filter: Auxiliary Machine matching SR No (Injection Moulding only) */}
              <select
                aria-label="Auxiliary Machine"
                value={filter3SubMachineId}
                onChange={(e) => handleCascadeFilter3Change(e.target.value)}
                disabled={
                  !isImmSelected ||
                  !selectedFilter2Machine ||
                  isSubLoading ||
                  addPmAuxiliaryOptions.length === 0
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {filter1MainMachine && !isImmSelected ? (
                  <option value="">Not Applicable</option>
                ) : !isImmSelected || !selectedFilter2Machine ? (
                  <option value="">Auxiliary Machine</option>
                ) : isSubLoading ? (
                  <option value="">Loading auxiliary machines...</option>
                ) : addPmAuxiliaryOptions.length === 0 ? (
                  <option value="">No matching auxiliary machines</option>
                ) : (
                  <>
                    <option value="">
                      Select Auxiliary Machine ({addPmAuxiliaryOptions.length}{' '}
                      matching SR No: {getMachineSrNo(selectedFilter2Machine)})
                    </option>
                    {addPmAuxiliaryOptions.map((item) => (
                      <option key={item.filterKey} value={item.filterKey}>
                        {item.name}
                        {item.subCategory ? ` — ${item.subCategory}` : ''}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              PM Frequency *
            </label>
            <select
              value={
                allowedAddPmFrequencies.includes(formData.frequency)
                  ? formData.frequency
                  : allowedAddPmFrequencies[0]
              }
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, frequency: e.target.value }))
              }
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              {allowedAddPmFrequencies.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </select>
            {selectedAddPmAuxItem &&
              allowedAddPmFrequencies.length < PM_FREQUENCY_OPTIONS.length && (
                <p className="mt-1 text-[11px] font-semibold text-[#475569]">
                  Available for {selectedAddPmAuxItem.name}:{' '}
                  <span className="text-[#0c1bd6]">
                    {allowedAddPmFrequencies.join(', ')}
                  </span>
                </p>
              )}
            {formData.scheduledDate && (
              <p className="mt-1.5 text-[11px] font-semibold text-[#64748b]">
                Next cycle projection:{' '}
                <span className="text-[#0c1bd6] font-bold">
                  {getNextCycleDate(formData.scheduledDate, formData.frequency) || '-'}
                </span>
              </p>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSubmittingPm}
              onClick={() => setIsAddPmOpen(false)}
              className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#475569] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingPm}
              className="h-10 px-5 rounded-xl bg-[#0c1bd6] hover:bg-[#07118c] text-white text-xs font-bold shadow-[0_4px_12px_rgba(12,27,214,0.22)] inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmittingPm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSubmittingPm ? 'Submitting...' : 'Save PM Schedule'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit PM Schedule (Admin & Engineer only) */}
      <Modal
        isOpen={Boolean(editingPmTask) && canManagePmSchedules}
        onClose={() => {
          if (!isSubmittingPmRef.current) setEditingPmTask(null);
        }}
        headerContent={
          editingPmTask && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold">
                {editingPmTask.pmId}
              </span>
              <StatusBadge
                status={editingPmTask.status}
                variant={
                  CHECKLIST_STATUS_VARIANTS[editingPmTask.status] || 'blue'
                }
                showDot
              />
            </div>
          )
        }
      >
        {editingPmTask && (
          <form onSubmit={handleEditPmSubmit} className="p-6 space-y-4 text-xs">
            {scheduleError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] text-xs font-bold">
                {scheduleError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Start Date *
                </label>
                <input
                  type="date"
                  required
                  value={editFormData.scheduledDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setEditFormData((prev) => ({
                      ...prev,
                      scheduledDate: nextStart,
                      stopDate:
                        prev.stopDate && nextStart && prev.stopDate < nextStart
                          ? ''
                          : prev.stopDate,
                    }));
                  }}
                  className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Stop Date (Optional)
                </label>
                <input
                  type="date"
                  min={editFormData.scheduledDate || undefined}
                  value={editFormData.stopDate}
                  onChange={(e) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      stopDate: e.target.value,
                    }))
                  }
                  className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Scheduled Time *
                </label>
                <input
                  type="time"
                  required
                  value={editFormData.scheduledTime}
                  onChange={(e) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      scheduledTime: e.target.value,
                    }))
                  }
                  className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                PM Frequency *
              </label>
              <select
                value={editFormData.frequency}
                onChange={(e) =>
                  setEditFormData((prev) => ({
                    ...prev,
                    frequency: e.target.value,
                  }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
              >
                {(editingPmTask.source === 'inspection'
                  ? INSPECTION_FREQUENCY_OPTIONS
                  : PM_ONLY_FREQUENCY_OPTIONS
                ).map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Maintenance Notes
              </label>
              <textarea
                rows={2}
                value={editFormData.notes}
                onChange={(e) =>
                  setEditFormData((prev) => ({ ...prev, notes: e.target.value }))
                }
                className="w-full p-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-medium text-[#0f172a] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
              <button
                type="button"
                disabled={isSubmittingPm}
                onClick={() => setEditingPmTask(null)}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingPm}
                className="px-5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmittingPm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmittingPm ? 'Saving...' : 'Save Schedule Changes'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default PMCalendar;
