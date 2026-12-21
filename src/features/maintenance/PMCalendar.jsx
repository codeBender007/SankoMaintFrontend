import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, ShieldCheck } from 'lucide-react';
import { useMaintenance } from '../../context/MaintenanceContext';
import { useMachines } from '../../context/MachineContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import InspectionScheduleManager from '../machines/InspectionScheduleManager';
import PMScheduleManagerModal from './PMScheduleManagerModal';
import { formatIsoDate } from '../machines/checksheetService';
import { CHECKLIST_STATUS_VARIANTS } from './pmChecklistData';

const PM_FREQUENCY_OPTIONS = ['Quarterly', 'Half-Yearly', 'Yearly'];
const ENGINEERS_POOL_LABEL = 'All Engineers';

const buildInitialPmForm = (defaultMachineId = '') => ({
  scheduledDate: formatIsoDate(new Date()),
  scheduledTime: '10:00',
  machineId: defaultMachineId,
  frequency: 'Quarterly',
  notes: '',
});

const PMCalendar = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pmTasks, addPmTask, updatePmTask } = useMaintenance();
  const {
    machines = [],
    inspectionSchedules = [],
    inspectionTasks = [],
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

  const canViewInspection =
    !isTechnicianUser &&
    (isAdminUser ||
      isProductionEngineerUser ||
      isEngineerUser ||
      hasPermission('inspections.view'));
  const canViewPm =
    !isTechnicianUser &&
    (isAdminUser ||
      isProductionEngineerUser ||
      isEngineerUser ||
      hasPermission('pm.view_calendar'));

  // Step 1: Only Admin & Production Engineer can create/edit PM & Inspection schedules
  const canManagePmSchedules =
    canViewPm && (isAdminUser || isProductionEngineerUser);
  const canManageInspectionSchedules =
    canViewInspection && (isAdminUser || isProductionEngineerUser);

  const rawTabParam = searchParams.get('tab');
  const activeModuleTab =
    rawTabParam === 'pm' && canViewPm
      ? 'pm'
      : rawTabParam === 'inspection' && canViewInspection
        ? 'inspection'
        : canViewInspection
          ? 'inspection'
          : 'pm';

  const isInspectionTab = activeModuleTab === 'inspection';
  const isPmTab = activeModuleTab === 'pm';

  const setActiveModuleTab = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  // Machine options strictly from live MachineContext (API-backed)
  const machineOptions = useMemo(
    () =>
      (machines || [])
        .filter((m) => m && m.id != null)
        .map((m) => ({
          id: String(m.id),
          name: m.name || m.MachineName || String(m.id),
          line: m.line || m.equipmentType || m.category || 'Production Line',
        })),
    [machines]
  );

  // All Engineers in the pool can view and fill PM & Inspection schedules
  const roleScopedInspectionSchedules = inspectionSchedules;
  const roleScopedPmTasks = useMemo(
    () =>
      (pmTasks || []).filter((t) => PM_FREQUENCY_OPTIONS.includes(t.frequency)),
    [pmTasks]
  );

  // Modals for Create / Edit forms only (lists are rendered inline)
  const [isInspectionFormOpen, setIsInspectionFormOpen] = useState(false);
  const [isAddPmOpen, setIsAddPmOpen] = useState(false);
  const [editingPmTask, setEditingPmTask] = useState(null);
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

  const handleAddPmSubmit = (e) => {
    e.preventDefault();
    if (!canManagePmSchedules) return;
    if (!formData.scheduledDate || !formData.machineId) {
      setScheduleError('Please select Scheduled Date and Machine.');
      return;
    }
    if (!PM_FREQUENCY_OPTIONS.includes(formData.frequency)) {
      setScheduleError('PM frequency must be Quarterly, Half-Yearly, or Yearly.');
      return;
    }

    const selectedMachine =
      machineOptions.find((m) => String(m.id) === String(formData.machineId)) ||
      machineOptions[0];
    if (!selectedMachine) {
      setScheduleError('No machine available from server.');
      return;
    }

    const maxNum = (pmTasks || []).reduce((max, t) => {
      const n = Number(String(t.pmId).split('-').pop());
      return Number.isNaN(n) ? max : Math.max(max, n);
    }, 410);

    const newTask = {
      pmId: `PM-2026-${maxNum + 1}`,
      machineId: selectedMachine.id,
      machineName: selectedMachine.name,
      line: selectedMachine.line,
      frequency: formData.frequency,
      scheduledDate: formData.scheduledDate,
      scheduledTime: formData.scheduledTime || '10:00',
      assigned_to: null,
      engineer: ENGINEERS_POOL_LABEL,
      engineerId: null,
      assignedTechnician: ENGINEERS_POOL_LABEL,
      assignedTechnicianId: null,
      assignedTechnicianCode: '',
      status: 'Scheduled',
      notes: formData.notes.trim(),
    };

    const result = addPmTask(newTask);
    if (result && !result.ok) {
      setScheduleError(result.error || 'Unable to schedule PM task.');
      notify({
        type: 'error',
        title: 'PM Scheduling Failed',
        message: result.error || 'Unable to schedule PM task.',
        route: '/pm/calendar?tab=pm',
      });
      return;
    }

    setScheduleError('');
    setIsAddPmOpen(false);
    setActiveModuleTab('pm');
    notify({
      type: 'success',
      title: 'PM Scheduled',
      message: `${newTask.pmId} (${newTask.machineId} • ${newTask.frequency}) assigned to ${ENGINEERS_POOL_LABEL}.`,
      roles: ['Admin', 'Production Engineer', 'Engineer'],
      route: '/pm/calendar?tab=pm',
    });
  };

  const handleEditPmSubmit = (e) => {
    e.preventDefault();
    if (!canManagePmSchedules || !editingPmTask) return;
    if (!PM_FREQUENCY_OPTIONS.includes(editFormData.frequency)) {
      setScheduleError('PM frequency must be Quarterly, Half-Yearly, or Yearly.');
      return;
    }

    const result = updatePmTask(editingPmTask.pmId, {
      scheduledDate: editFormData.scheduledDate,
      scheduledTime: editFormData.scheduledTime,
      frequency: editFormData.frequency,
      assigned_to: null,
      engineer: ENGINEERS_POOL_LABEL,
      engineerId: null,
      assignedTechnician: ENGINEERS_POOL_LABEL,
      assignedTechnicianId: null,
      assignedTechnicianCode: '',
      notes: editFormData.notes.trim(),
    });

    if (result && !result.ok) {
      setScheduleError(result.error || 'Unable to update PM schedule.');
      return;
    }

    setScheduleError('');
    setEditingPmTask(null);
    notify({
      type: 'success',
      title: 'PM Schedule Updated',
      message: `${editingPmTask.pmId} updated (${ENGINEERS_POOL_LABEL}).`,
      roles: ['Admin', 'Production Engineer', 'Engineer'],
      route: '/pm/calendar?tab=pm',
    });
  };

  const handleOpenInspectionChecksheet = (schedule) => {
    const linkedTask = (inspectionTasks || []).find(
      (t) => t.scheduleId === schedule.scheduleId
    );
    const params = new URLSearchParams();
    params.set('id', schedule.machineId);
    if (linkedTask?.taskId) params.set('taskId', linkedTask.taskId);
    if (schedule.scheduleId) params.set('scheduleId', schedule.scheduleId);
    if (schedule.frequency) params.set('frequency', schedule.frequency);
    if (linkedTask?.scheduledDueDate || schedule.startDate) {
      params.set('dueDate', linkedTask?.scheduledDueDate || schedule.startDate);
    }
    if (linkedTask?.checksheetRecordId) {
      params.set('recordId', linkedTask.checksheetRecordId);
    }
    navigate(`/machines/checksheet?${params.toString()}`);
  };

  return (
    <div className="space-y-5">
      {/* Module Tabs Bar (matches Inspection & PM History tab UI & colors) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white border border-[#edf1f7] p-1 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.03)] gap-1">
          {[
            canViewInspection && {
              id: 'inspection',
              label: 'Machine Inspection',
              icon: ClipboardCheck,
              count: roleScopedInspectionSchedules.length,
            },
            canViewPm && {
              id: 'pm',
              label: 'Preventive Maintenance',
              icon: ShieldCheck,
              count: roleScopedPmTasks.length,
            },
          ]
            .filter(Boolean)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = activeModuleTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveModuleTab(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                      : 'text-[#475569] hover:text-[#0c1bd6]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#f3f6fb] text-[#475569]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
        </div>

        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
            isInspectionTab
              ? 'bg-[#eef4ff] text-[#0c1bd6]'
              : 'bg-[#e8f8ef] text-[#15803d]'
          }`}
        >
          {isInspectionTab
            ? 'Manage Machine Inspection Schedules (Daily / Weekly / Monthly)'
            : 'Manage Preventive Maintenance Schedules (Quarterly / Half-Yearly / Yearly)'}
        </span>
      </div>

      {/* Inline Manage Schedules View */}
      {isInspectionTab && canViewInspection && (
        <InspectionScheduleManager
          inline
          isFormOpen={canManageInspectionSchedules && isInspectionFormOpen}
          onCloseForm={() => setIsInspectionFormOpen(false)}
          onOpenCreateForm={() => setIsInspectionFormOpen(true)}
          onOpenChecksheet={handleOpenInspectionChecksheet}
        />
      )}

      {isPmTab && canViewPm && (
        <PMScheduleManagerModal
          inline
          pmTasks={roleScopedPmTasks}
          canSchedulePm={canManagePmSchedules}
          onOpenAddPm={handleOpenAddPm}
          onEditPmTask={handleOpenEditPm}
          onOpenPmChecksheet={(pmId) =>
            navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(pmId)}`)
          }
        />
      )}

      {/* Modal: Add PM Schedule (Admin & Production Engineer only — assigned to All Engineers pool) */}
      <Modal
        isOpen={isPmTab && canManagePmSchedules && isAddPmOpen}
        onClose={() => setIsAddPmOpen(false)}
        title="Schedule New Preventive Maintenance"
        subtitle="Select machine, PM date, and frequency (assigned to Engineers pool)"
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
              onClick={() => setIsAddPmOpen(false)}
              className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#475569] text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-[#0c1bd6] hover:bg-[#07118c] text-white text-xs font-bold shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
            >
              Save PM Schedule
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit PM Schedule (Admin & Production Engineer only) */}
      <Modal
        isOpen={Boolean(editingPmTask) && canManagePmSchedules}
        onClose={() => setEditingPmTask(null)}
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
                {PM_FREQUENCY_OPTIONS.map((freq) => (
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
                onClick={() => setEditingPmTask(null)}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white font-bold cursor-pointer"
              >
                Save Schedule Changes
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default PMCalendar;
