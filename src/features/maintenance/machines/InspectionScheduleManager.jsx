import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  ClipboardCheck,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useMachines } from '../../../context/MachineContext';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  formatIsoDate,
  getMachineChecksheetPermissions,
} from './checksheetService';
import {
  FREQUENCY_BADGE_VARIANTS,
  INSPECTION_FREQUENCIES,
  formatScheduleRuleLabel,
  parseIsoDateLocal,
} from './inspectionScheduleService';

const TECHNICIANS_POOL_LABEL = 'All Technicians';

const inputCls =
  'w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

/**
 * Reusable Machine Inspection Schedule manager providing:
 * 1. Create / Edit Inspection Schedule modal
 * 2. Manage Inspection Schedules modal (list, filter, edit, pause/resume/deactivate)
 */
const InspectionScheduleManager = ({
  inline = false,
  isFormOpen,
  onCloseForm,
  isListOpen,
  onCloseList,
  onOpenCreateForm,
  onScheduleSaved,
  onOpenChecksheet,
}) => {
  const {
    machines,
    inspectionSchedules,
    isInspectionsLoading,
    inspectionsError,
    refreshInspections,
    addInspectionSchedule,
    updateInspectionSchedule,
    deleteInspectionSchedule,
  } = useMachines();
  const { user, activeRole, hasPermission } = useAuth();
  const { notify } = useNotifications();

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const perms = getMachineChecksheetPermissions(hasPermission, normalizedRole);

  // Admin, Engineer, and all Technicians can view pool-assigned schedules
  const roleScopedSchedules = inspectionSchedules;

  // List modal filters
  const [searchQuery, setSearchQuery] = useState('');
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [statusFilter, setStatusFilter] = useState('All');

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roleScopedSchedules.filter((sch) => {
      const matchesFreq =
        frequencyFilter === 'All Frequencies' || sch.frequency === frequencyFilter;
      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Active' ? sch.isActive : !sch.isActive);
      const matchesSearch =
        !q ||
        [
          sch.scheduleId,
          sch.machineId,
          sch.machineName,
          sch.technicianName,
          sch.technicianCode,
          sch.engineerName,
          sch.frequency,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return matchesFreq && matchesStatus && matchesSearch;
    });
  }, [roleScopedSchedules, frequencyFilter, statusFilter, searchQuery]);

  const schedulePagination = usePagination(
    filteredSchedules,
    8,
    `${searchQuery}|${frequencyFilter}|${statusFilter}`
  );

  const buildEmptyForm = () => ({
    machineId: machines[0]?.id || '',
    frequency: 'Daily',
    weeklyDay: 1,
    monthlyDate: 1,
    startDate: formatIsoDate(new Date()),
    endDate: '',
    isActive: true,
  });

  // Create/Edit Modal state
  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState(() => buildEmptyForm());

  const resolvedFormMachineId = formData.machineId || machines[0]?.id || '';

  const handleCloseForm = () => {
    if (isSubmittingRef.current) return;
    setEditingScheduleId(null);
    setFormError('');
    setFormData(buildEmptyForm());
    onCloseForm();
  };

  const handleOpenEditModal = (sch) => {
    setEditingScheduleId(sch.scheduleId);
    setFormData({
      machineId: sch.machineId,
      frequency: sch.frequency,
      weeklyDay: sch.weeklyDay ?? 1,
      monthlyDate: sch.monthlyDate ?? 1,
      startDate: sch.startDate,
      endDate: sch.endDate || '',
      isActive: Boolean(sch.isActive),
    });
    setFormError('');
    if (!isFormOpen && onOpenCreateForm) {
      onOpenCreateForm();
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    if (!perms.canManageSchedules) return;
    setFormError('');

    const selectedMachine = machines.find((m) => m.id === resolvedFormMachineId);
    if (!selectedMachine) {
      setFormError('Please select a valid machine.');
      return;
    }

    if (!formData.startDate) {
      setFormError('Schedule Start Date is required.');
      return;
    }

    if (formData.endDate && formData.endDate < formData.startDate) {
      setFormError('Schedule End Date cannot be earlier than Start Date.');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const startDateObj = parseIsoDateLocal(formData.startDate);
      const payload = {
        machineId: selectedMachine.id,
        machineName: selectedMachine.name,
        assigned_to: null,
        technicianId: null,
        technicianCode: '',
        technicianName: TECHNICIANS_POOL_LABEL,
        engineerId: user?.userId ?? user?.id ?? null,
        engineerCode: user?.employeeCode || '',
        engineerName: user?.fullName || user?.name || '',
        frequency: formData.frequency,
        weeklyDay:
          formData.frequency === 'Weekly'
            ? startDateObj
              ? startDateObj.getDay()
              : null
            : null,
        monthlyDate:
          formData.frequency === 'Monthly'
            ? startDateObj
              ? startDateObj.getDate()
              : null
            : null,
        startDate: formData.startDate,
        endDate: formData.endDate || '',
        isActive: Boolean(formData.isActive),
      };

      const result = editingScheduleId
        ? await updateInspectionSchedule(editingScheduleId, payload)
        : await addInspectionSchedule(payload, user);

      if (!result?.ok) {
        setFormError(result?.error || 'Could not save inspection schedule.');
        return;
      }

      const wasEditing = Boolean(editingScheduleId);
      setEditingScheduleId(null);
      setFormData(buildEmptyForm());
      onCloseForm();

      if (onScheduleSaved && result.schedule) {
        onScheduleSaved(result.schedule);
      }

      notify({
        type: 'success',
        title: wasEditing
          ? 'Inspection Schedule Updated'
          : 'Inspection Schedule Created',
        message:
          result.message ||
          (wasEditing
            ? `Updated inspection schedule ${result.schedule?.scheduleId || ''}.`
            : `Created ${formData.frequency} inspection schedule for ${selectedMachine.id}.`),
        roles: ['Engineer', 'Technician', 'Admin'],
        route: '/pm/calendar?tab=inspection',
      });
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleDeleteSchedule = async (sch) => {
    if (!perms.canManageSchedules || !sch?.scheduleId) return;
    const result = await deleteInspectionSchedule(sch.scheduleId);
    if (!result?.ok) {
      notify({
        type: 'error',
        title: 'Delete Failed',
        message: result?.error || 'Could not delete inspection schedule.',
        route: '/pm/calendar?tab=inspection',
      });
      return;
    }
    notify({
      type: 'info',
      title: 'Inspection Schedule Deleted',
      message: result.message || `Schedule ${sch.scheduleId} deleted.`,
      roles: ['Engineer', 'Admin'],
      route: '/pm/calendar?tab=inspection',
    });
  };

  const listContent = (
    <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
      {inspectionsError && (
        <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {inspectionsError}
          </span>
          <button
            type="button"
            onClick={() => refreshInspections()}
            className="px-2.5 py-1 rounded-lg bg-white border border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Schedule ID, Machine, or Assigned Technician..."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={frequencyFilter}
            onChange={(e) => setFrequencyFilter(e.target.value)}
            className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
          >
            <option value="All Frequencies">All Frequencies</option>
            {INSPECTION_FREQUENCIES.map((freq) => (
              <option key={freq} value={freq}>
                {freq}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFrequencyFilter('All Frequencies');
              setStatusFilter('All');
            }}
            className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            disabled={isInspectionsLoading}
            onClick={() => refreshInspections()}
            className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isInspectionsLoading ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>

          {perms.canManageSchedules && onOpenCreateForm && (
            <button
              type="button"
              onClick={() => {
                setEditingScheduleId(null);
                setFormError('');
                setFormData(buildEmptyForm());
                if (!inline && typeof onCloseList === 'function') onCloseList();
                onOpenCreateForm();
              }}
              className="h-9 px-3.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Inspection</span>
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[#edf1f7] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3 px-4 whitespace-nowrap">Schedule ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Machine</th>
                <th className="py-3 px-4 whitespace-nowrap">Assigned Technician</th>
                <th className="py-3 px-4 whitespace-nowrap">Frequency</th>
                <th className="py-3 px-4 whitespace-nowrap">Schedule Rule</th>
                <th className="py-3 px-4 whitespace-nowrap">Start – End Date</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {schedulePagination.paginatedItems.map((sch) => (
                <tr key={sch.scheduleId} className="hover:bg-[#f8fafc] transition-colors">
                  <td className="py-3 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                    {sch.scheduleId}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-bold text-[#0c1bd6]">{sch.machineId}</p>
                    <p className="text-[11px] text-[#64748b]">{sch.machineName}</p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[#0f172a]">
                      {sch.technicianName && sch.technicianName !== 'Unassigned'
                        ? sch.technicianName
                        : TECHNICIANS_POOL_LABEL}
                    </p>
                    {sch.technicianCode && (
                      <p className="text-[11px] text-[#64748b]">
                        {sch.technicianCode}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusBadge
                      status={sch.frequency}
                      variant={FREQUENCY_BADGE_VARIANTS[sch.frequency] || 'blue'}
                      className="px-2.5 py-0.5 text-xs"
                    />
                  </td>
                  <td className="py-3 px-4 font-medium text-[#334155] whitespace-nowrap">
                    {formatScheduleRuleLabel(sch)}
                  </td>
                  <td className="py-3 px-4 text-[#475569] font-medium whitespace-nowrap">
                    {sch.startDate} {sch.endDate ? `to ${sch.endDate}` : '(Ongoing)'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusBadge
                      status={sch.isActive ? 'Active' : 'Inactive'}
                      variant={sch.isActive ? 'green' : 'slate'}
                      showDot
                      className="px-2.5 py-0.5 text-xs"
                    />
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    {perms.canManageSchedules && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(sch)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSchedule(sch)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </>
                    )}
                    {onOpenChecksheet && (
                      <button
                        type="button"
                        onClick={() => onOpenChecksheet(sch)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Checksheet</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}

              {isInspectionsLoading && filteredSchedules.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#64748b]">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                      Loading inspection schedules from server...
                    </span>
                  </td>
                </tr>
              )}

              {!isInspectionsLoading && filteredSchedules.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-sm text-[#64748b]"
                  >
                    <CalendarClock className="w-7 h-7 mx-auto mb-2 text-[#cbd5e1]" />
                    {roleScopedSchedules.length === 0
                      ? 'No machine inspection schedules configured yet.'
                      : 'No schedules match the current filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredSchedules.length > 0 && (
          <TablePagination
            currentPage={schedulePagination.currentPage}
            totalPages={schedulePagination.totalPages}
            totalItems={schedulePagination.totalItems}
            startItem={schedulePagination.startItem}
            endItem={schedulePagination.endItem}
            onPageChange={schedulePagination.setCurrentPage}
            itemLabel="schedules"
          />
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Manage Recurring Inspection Schedules (Inline or Modal) */}
      {inline ? (
        <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-[#f1f5f9] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#0f172a]">
                Machine Inspection Schedules
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                View, edit, pause, or resume recurring Daily, Weekly, and Monthly inspection schedules
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0b57d0] text-xs font-bold self-start sm:self-auto">
              {filteredSchedules.length} Schedule{filteredSchedules.length === 1 ? '' : 's'}
            </span>
          </div>
          {listContent}
        </section>
      ) : (
        <Modal
          isOpen={isListOpen}
          onClose={onCloseList}
          maxWidth="max-w-5xl"
          title="Machine Inspection Schedules"
          subtitle="View, edit, pause, or resume recurring Daily, Weekly, and Monthly inspection rules"
          scrollable
        >
          {listContent}
        </Modal>
      )}

      {/* Create / Edit Machine Inspection Schedule Modal */}
      <Modal
        isOpen={perms.canManageSchedules && isFormOpen}
        onClose={handleCloseForm}
        maxWidth="max-w-xl"
        title={
          editingScheduleId
            ? `Edit Inspection Schedule — ${editingScheduleId}`
            : 'Create Machine Inspection Schedule'
        }
        subtitle="Select Machine and Daily, Weekly, or Monthly inspection frequency (available to all Technicians)"
        scrollable
      >
        <form
          onSubmit={handleSaveSchedule}
          className="p-6 overflow-y-auto space-y-4 text-xs"
        >
          {formError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Machine *
            </label>
            <select
              required
              value={resolvedFormMachineId}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, machineId: e.target.value }))
              }
              className={inputCls}
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Inspection Frequency *
              </label>
              <select
                value={formData.frequency}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, frequency: e.target.value }))
                }
                className={inputCls}
              >
                {INSPECTION_FREQUENCIES.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Schedule Status
              </label>
              <select
                value={formData.isActive ? 'Active' : 'Inactive'}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    isActive: e.target.value === 'Active',
                  }))
                }
                className={inputCls}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Schedule Start Date *
              </label>
              <input
                type="date"
                required
                value={formData.startDate}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, startDate: e.target.value }))
                }
                className={inputCls}
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Schedule End Date{' '}
                <span className="font-medium text-[#64748b]">(Optional)</span>
              </label>
              <input
                type="date"
                min={formData.startDate || undefined}
                value={formData.endDate}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, endDate: e.target.value }))
                }
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleCloseForm}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSubmitting
                  ? 'Submitting...'
                  : editingScheduleId
                    ? 'Save Changes'
                    : 'Create Schedule'}
              </span>
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};

export default InspectionScheduleManager;
