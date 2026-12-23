import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Loader2, Table2 } from 'lucide-react';
import { useMaintenance } from '../../context/MaintenanceContext';
import { useMachines } from '../../context/MachineContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import PMScheduleManagerModal from './PMScheduleManagerModal';
import PMCalendarView from './PMCalendarView';
import { formatIsoDate } from '../machines/checksheetService';
import { CHECKLIST_STATUS_VARIANTS } from './pmChecklistData';

const INSPECTION_FREQUENCY_OPTIONS = ['Daily', 'Weekly', 'Monthly'];
const PM_ONLY_FREQUENCY_OPTIONS = ['Quarterly', 'Half-Yearly', 'Yearly'];
const PM_FREQUENCY_OPTIONS = [
  ...INSPECTION_FREQUENCY_OPTIONS,
  ...PM_ONLY_FREQUENCY_OPTIONS,
];
const isInspectionFrequency = (freq) =>
  INSPECTION_FREQUENCY_OPTIONS.includes(String(freq || '').trim());
const TECHNICIANS_POOL_LABEL = 'All Technicians';

const buildInitialPmForm = (defaultMachineId = '') => ({
  scheduledDate: formatIsoDate(new Date()),
  scheduledTime: '10:00',
  machineId: defaultMachineId,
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

    const normalizedInspections = (inspectionSchedules || []).map((sched) => {
      const linkedTask = (inspectionTasks || []).find(
        (t) =>
          t.scheduleId === sched.scheduleId ||
          (sched.recordId && t.checksheetRecordId === sched.recordId)
      );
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
        line: sched.line || 'Production Line',
        frequency: sched.frequency || 'Daily',
        scheduledDate:
          linkedTask?.scheduledDueDate ||
          sched.scheduledDueDate ||
          sched.startDate ||
          sched.monthYear ||
          '',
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

  // Active view tab: 'table' (default) | 'calendar'
  const [activeViewTab, setActiveViewTab] = useState('table');

  // Modals for Create / Edit forms only (list is rendered inline)
  const [isAddPmOpen, setIsAddPmOpen] = useState(false);
  const [editingPmTask, setEditingPmTask] = useState(null);
  const [isSubmittingPm, setIsSubmittingPm] = useState(false);
  const isSubmittingPmRef = useRef(false);
  const [scheduleError, setScheduleError] = useState('');
  const [formData, setFormData] = useState(() => buildInitialPmForm());
  const [editFormData, setEditFormData] = useState({
    scheduledDate: '',
    scheduledTime: '10:00',
    frequency: 'Quarterly',
    notes: '',
  });

  const handleOpenAddPm = () => {
    if (!canManagePmSchedules) return;
    setScheduleError('');
    setFormData(buildInitialPmForm(machineOptions[0]?.id || ''));
    setIsAddPmOpen(true);
  };

  const handleOpenEditPm = (task) => {
    if (!canManagePmSchedules || !task) return;
    setScheduleError('');
    setEditingPmTask(task);
    setEditFormData({
      scheduledDate: task.scheduledDate || formatIsoDate(new Date()),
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
    if (!formData.scheduledDate || !formData.machineId) {
      setScheduleError('Please select Scheduled Date and Machine.');
      return;
    }
    if (!PM_FREQUENCY_OPTIONS.includes(formData.frequency)) {
      setScheduleError(
        'PM frequency must be Daily, Weekly, Monthly, Quarterly, Half-Yearly, or Yearly.'
      );
      return;
    }

    const selectedMachine =
      machineOptions.find((m) => String(m.id) === String(formData.machineId)) ||
      machineOptions[0];
    if (!selectedMachine) {
      setScheduleError('No machine available from server.');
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
        setFormData(buildInitialPmForm(machineOptions[0]?.id || ''));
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

      const newTask = {
        machineId: selectedMachine.id,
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
      setFormData(buildInitialPmForm(machineOptions[0]?.id || ''));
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

    isSubmittingPmRef.current = true;
    setIsSubmittingPm(true);
    setScheduleError('');

    try {
      const isEditingInspection = editingPmTask.source === 'inspection';
      const result = isEditingInspection
        ? await updateInspectionSchedule(editingPmTask.pmId, {
          machineId: editingPmTask.machineId,
          startDate: editFormData.scheduledDate,
          monthYear: String(editFormData.scheduledDate).slice(0, 7),
          frequency: editFormData.frequency,
          assigned_to: null,
          technicianId: null,
        })
        : await updatePmTask(editingPmTask.pmId, {
          scheduledDate: editFormData.scheduledDate,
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
      const linkedTask = task._inspectionTask || {};
      const params = new URLSearchParams();
      params.set('id', task.machineId || schedule.machineId || '');
      if (linkedTask.taskId || schedule.recordId) {
        params.set('taskId', linkedTask.taskId || schedule.recordId);
      }
      if (schedule.scheduleId || task.pmId) {
        params.set('scheduleId', schedule.scheduleId || task.pmId);
      }
      if (task.frequency) params.set('frequency', task.frequency);
      if (task.scheduledDate) params.set('dueDate', task.scheduledDate);
      if (linkedTask.checksheetRecordId || schedule.recordId) {
        params.set(
          'recordId',
          linkedTask.checksheetRecordId || schedule.recordId
        );
      }
      navigate(`/machines/checksheet?${params.toString()}`);
      return;
    }

    const pmId = typeof taskOrId === 'string' ? taskOrId : task?.pmId;
    if (pmId) {
      navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(pmId)}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Table View / Calendar View Tab Switcher */}
      {canViewPm && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center bg-white border border-[#edf1f7] p-1 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.03)] gap-1">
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
          </div>
        </div>
      )}

      {/* Tab 1: Table View (existing PM Schedule table unchanged) */}
      {canViewPm && activeViewTab === 'table' && (
        <PMScheduleManagerModal
          inline
          pmTasks={roleScopedPmTasks}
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

      {/* Tab 2: Calendar View */}
      {canViewPm && activeViewTab === 'calendar' && (
        <PMCalendarView
          pmTasks={roleScopedPmTasks}
          canSchedulePm={canManagePmSchedules}
          onOpenAddPm={handleOpenAddPm}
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
                Scheduled Date *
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Machine *
              </label>
              <select
                required
                value={formData.machineId}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, machineId: e.target.value }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                {machineOptions.length === 0 && (
                  <option value="">No machines loaded from server</option>
                )}
                {machineOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name} ({m.line})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                PM Frequency *
              </label>
              <select
                value={formData.frequency}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, frequency: e.target.value }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                {PM_FREQUENCY_OPTIONS.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Maintenance Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="Enter inspection scope, mold prep, or special instructions..."
              className="w-full p-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-medium text-[#0f172a] placeholder-[#94a3b8] focus:outline-none focus:border-[#0c1bd6] resize-none"
            />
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Scheduled Date *
                </label>
                <input
                  type="date"
                  required
                  value={editFormData.scheduledDate}
                  onChange={(e) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      scheduledDate: e.target.value,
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
