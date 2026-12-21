import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Edit3,
  Plus,
  Power,
  RotateCcw,
} from 'lucide-react';
import { useMachines } from '../../context/MachineContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { getUsers } from '../users/userService';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import SearchInput from '../../components/common/SearchInput';
import TablePagination from '../../components/common/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import {
  formatIsoDate,
  getMachineChecksheetPermissions,
} from './checksheetService';
import {
  FREQUENCY_BADGE_VARIANTS,
  INSPECTION_FREQUENCIES,
  formatScheduleRuleLabel,
  isSameTechnician,
  parseIsoDateLocal,
} from './inspectionScheduleService';

const inputCls =
  'w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

/**
 * Reusable Machine Inspection Schedule manager providing:
 * 1. Create / Edit Inspection Schedule modal
 * 2. Manage Inspection Schedules modal (list, filter, edit, pause/resume/deactivate)
 */
const InspectionScheduleManager = ({
  isFormOpen,
  onCloseForm,
  isListOpen,
  onCloseList,
  onOpenCreateForm,
  onScheduleSaved,
}) => {
  const {
    machines,
    inspectionSchedules,
    addInspectionSchedule,
    updateInspectionSchedule,
    toggleInspectionScheduleStatus,
  } = useMachines();
  const { user, activeRole, hasPermission } = useAuth();
  const { notify } = useNotifications();

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const perms = getMachineChecksheetPermissions(hasPermission, normalizedRole);
  const isEngineerAssigneeOnly = perms.canFillAndSubmit && !perms.canManageSchedules;

  const [backendEngineers, setBackendEngineers] = useState([]);
  const [isLoadingEngineers, setIsLoadingEngineers] = useState(false);
  const [engineerLoadNote, setEngineerLoadNote] = useState('');

  useEffect(() => {
    if (!perms.canManageSchedules) return undefined;
    let isMounted = true;

    const loadEngineers = async () => {
      setIsLoadingEngineers(true);
      setEngineerLoadNote('');
      try {
        const users = await getUsers({ role: 'Engineer', status: 'Active' });
        if (!isMounted) return;
        const normalized = users
          .filter((u) => {
            const roleName = String(u.roleName || u.role || '')
              .trim()
              .toLowerCase();
            const statusVal = String(u.status || '').trim().toLowerCase();
            const isActiveUser =
              (!statusVal || statusVal === 'active') && u.isActive !== false;
            return (!roleName || roleName === 'engineer') && isActiveUser;
          })
          .map((u) => {
            const code = String(u.employeeCode || '').trim();
            const name = String(u.fullName || u.name || code).trim();
            const key = code
              ? `code:${code.toLowerCase()}`
              : `name:${name.toLowerCase()}`;
            return {
              key,
              id: u.userId || u.id || null,
              employeeCode: code,
              name,
            };
          });
        setBackendEngineers(normalized);
        if (normalized.length === 0) {
          setEngineerLoadNote(
            'No active Engineer accounts found in User Management. You can still enter an Engineer name below.'
          );
        }
      } catch {
        if (!isMounted) return;
        setBackendEngineers([]);
        setEngineerLoadNote(
          'Unable to load Engineers from User Management API. Enter Engineer details manually.'
        );
      } finally {
        if (isMounted) setIsLoadingEngineers(false);
      }
    };

    loadEngineers();
    return () => {
      isMounted = false;
    };
  }, [perms.canManageSchedules]);

  const engineerOptions = useMemo(() => {
    const map = new Map();
    for (const eng of backendEngineers) {
      if (!eng.key) continue;
      map.set(eng.key, eng);
    }
    for (const sch of inspectionSchedules) {
      const code = String(sch.engineerCode || '').trim();
      const name = String(sch.engineerName || '').trim();
      const key = code
        ? `code:${code.toLowerCase()}`
        : name
          ? `name:${name.toLowerCase()}`
          : '';
      if (!key || map.has(key)) continue;
      map.set(key, {
        key,
        id: sch.engineerId || null,
        employeeCode: code,
        name: name || code,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [backendEngineers, inspectionSchedules]);

  const roleScopedSchedules = useMemo(() => {
    if (!isEngineerAssigneeOnly) return inspectionSchedules;
    return inspectionSchedules.filter((s) => isSameTechnician(s, user));
  }, [inspectionSchedules, isEngineerAssigneeOnly, user]);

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
    engineerKey: engineerOptions[0]?.key || '',
    manualEngineerName: '',
    manualEngineerCode: '',
    frequency: 'Daily',
    weeklyDay: 1,
    monthlyDate: 1,
    startDate: formatIsoDate(new Date()),
    endDate: '',
    isActive: true,
  });

  // Create/Edit Modal state
  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState(() => buildEmptyForm());

  const resolvedFormMachineId = formData.machineId || machines[0]?.id || '';
  const resolvedFormEngineerKey =
    formData.engineerKey || engineerOptions[0]?.key || '';

  const handleCloseForm = () => {
    setEditingScheduleId(null);
    setFormError('');
    setFormData(buildEmptyForm());
    onCloseForm();
  };

  const handleOpenEditModal = (sch) => {
    const engCode = String(sch.engineerCode || sch.technicianCode || '').trim();
    const engName = String(sch.engineerName || sch.technicianName || '').trim();
    const engKey = engCode
      ? `code:${engCode.toLowerCase()}`
      : engName
        ? `name:${engName.toLowerCase()}`
        : '';

    setEditingScheduleId(sch.scheduleId);
    setFormData({
      machineId: sch.machineId,
      engineerKey: engKey,
      manualEngineerName: engName,
      manualEngineerCode: engCode,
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

  const handleSaveSchedule = (e) => {
    e.preventDefault();
    if (!perms.canManageSchedules) return;
    setFormError('');

    const selectedMachine = machines.find((m) => m.id === resolvedFormMachineId);
    if (!selectedMachine) {
      setFormError('Please select a valid machine.');
      return;
    }

    let resolvedEngineer = engineerOptions.find(
      (eng) => eng.key === resolvedFormEngineerKey
    );
    if (!resolvedEngineer && formData.manualEngineerName.trim()) {
      resolvedEngineer = {
        id: null,
        name: formData.manualEngineerName.trim(),
        employeeCode: formData.manualEngineerCode.trim(),
      };
    }

    if (!resolvedEngineer || !resolvedEngineer.name) {
      setFormError('Please select or enter an assigned Engineer.');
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

    const startDateObj = parseIsoDateLocal(formData.startDate);
    const payload = {
      machineId: selectedMachine.id,
      machineName: selectedMachine.name,
      technicianId: resolvedEngineer.id || null,
      technicianCode: resolvedEngineer.employeeCode || '',
      technicianName: resolvedEngineer.name,
      engineerId: resolvedEngineer.id || null,
      engineerCode: resolvedEngineer.employeeCode || '',
      engineerName: resolvedEngineer.name,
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
      ? updateInspectionSchedule(editingScheduleId, payload)
      : addInspectionSchedule(payload, user);

    if (!result.ok) {
      setFormError(result.error || 'Could not save inspection schedule.');
      return;
    }

    const wasEditing = Boolean(editingScheduleId);
    setEditingScheduleId(null);
    onCloseForm();

    if (onScheduleSaved) {
      onScheduleSaved(result.schedule);
    }

    notify({
      type: 'success',
      title: wasEditing
        ? 'Inspection Schedule Updated'
        : 'Inspection Schedule Created',
      message: wasEditing
        ? `Updated inspection schedule ${result.schedule.scheduleId}.`
        : `Created ${result.schedule.frequency} inspection schedule ${result.schedule.scheduleId} for ${result.schedule.machineId}.`,
      roles: ['Engineer', 'Technician', 'Admin'],
      route: '/pm/calendar?tab=inspection',
    });
  };

  const handleToggleActive = (sch) => {
    if (!perms.canManageSchedules) return;
    const result = toggleInspectionScheduleStatus(sch.scheduleId);
    if (!result.ok) {
      notify({
        type: 'error',
        title: 'Schedule Update Failed',
        message: result.error || 'Could not update schedule status.',
        route: '/pm/calendar?tab=inspection',
      });
      return;
    }
    notify({
      type: 'info',
      title: 'Inspection Schedule Status Changed',
      message: `Schedule ${sch.scheduleId} is now ${result.schedule.isActive ? 'Active' : 'Inactive'}.`,
      roles: ['Engineer', 'Technician', 'Admin'],
      route: '/pm/calendar?tab=inspection',
    });
  };

  return (
    <>
      {/* Manage Recurring Inspection Schedules Modal */}
      <Modal
        isOpen={isListOpen}
        onClose={onCloseList}
        maxWidth="max-w-5xl"
        title="Machine Inspection Schedules"
        subtitle="View, edit, pause, or resume recurring Daily, Weekly, and Monthly inspection rules"
        scrollable
      >
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <SearchInput
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Schedule ID, Machine, or Technician..."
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

              {perms.canManageSchedules && onOpenCreateForm && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingScheduleId(null);
                    setFormError('');
                    setFormData(buildEmptyForm());
                    onCloseList();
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
                    <th className="py-3 px-4 whitespace-nowrap">Assigned Engineer</th>
                    <th className="py-3 px-4 whitespace-nowrap">Frequency</th>
                    <th className="py-3 px-4 whitespace-nowrap">Schedule Rule</th>
                    <th className="py-3 px-4 whitespace-nowrap">Start – End Date</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    {perms.canManageSchedules && (
                      <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                    )}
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
                        <p className="font-semibold text-[#0f172a]">{sch.technicianName}</p>
                        {sch.technicianCode && (
                          <p className="text-[11px] text-[#64748b]">{sch.technicianCode}</p>
                        )}
                        {sch.engineerName && (
                          <p className="text-[11px] text-[#475569]">Eng: {sch.engineerName}</p>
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
                      {perms.canManageSchedules && (
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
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
                            onClick={() => handleToggleActive(sch)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${sch.isActive
                              ? 'bg-[#f3f6fb] hover:bg-[#feeceb] text-[#475569] hover:text-[#b91c1c]'
                              : 'bg-[#e8f8ef] hover:bg-[#16a34a] text-[#15803d] hover:text-white'
                              }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{sch.isActive ? 'Pause' : 'Resume'}</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}

                  {filteredSchedules.length === 0 && (
                    <tr>
                      <td
                        colSpan={perms.canManageSchedules ? 8 : 7}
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
      </Modal>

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
        subtitle="Assign a Machine and Technician with Daily, Weekly, or Monthly inspection frequency"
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

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Assign To (Engineer) *
            </label>
            {engineerOptions.length > 0 ? (
              <select
                required
                value={resolvedFormEngineerKey}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, engineerKey: e.target.value }))
                }
                disabled={isLoadingEngineers && engineerOptions.length === 0}
                className={inputCls}
              >
                <option value="">
                  {isLoadingEngineers ? 'Loading Engineers...' : 'Select Engineer'}
                </option>
                {engineerOptions.map((eng) => (
                  <option key={eng.key} value={eng.key}>
                    {eng.name}
                    {eng.employeeCode ? ` (${eng.employeeCode})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={formData.manualEngineerName}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      manualEngineerName: e.target.value,
                    }))
                  }
                  placeholder={
                    isLoadingEngineers
                      ? 'Loading Engineers...'
                      : 'Engineer Full Name'
                  }
                  className={inputCls}
                />
                <input
                  type="text"
                  value={formData.manualEngineerCode}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      manualEngineerCode: e.target.value,
                    }))
                  }
                  placeholder="Employee Code (optional)"
                  className={inputCls}
                />
              </div>
            )}
            {engineerLoadNote && (
              <p className="mt-1.5 text-[11px] font-medium text-[#64748b]">
                {engineerLoadNote}
              </p>
            )}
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
              onClick={handleCloseForm}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
            >
              {editingScheduleId ? 'Save Changes' : 'Create Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};

export default InspectionScheduleManager;
