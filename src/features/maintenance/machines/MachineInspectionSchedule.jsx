import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Plus,
  Edit3,
  Power,
  RotateCcw,
  ClipboardCheck,
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  History,
} from 'lucide-react';
import { useMachines } from '../../../context/MachineContext';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { getUsers } from '../users/userService';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import MachineInspectionHistory from './MachineInspectionHistory';
import {
  formatIsoDate,
  getMachineChecksheetPermissions,
} from './checksheetService';
import {
  INSPECTION_FREQUENCIES,
  WEEKDAY_OPTIONS,
  TASK_STATUS_VARIANTS,
  FREQUENCY_BADGE_VARIANTS,
  formatScheduleRuleLabel,
  isSameTechnician,
} from './inspectionScheduleService';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const buildInitialForm = (
  machines = [],
  technicians = [],
  engineers = [],
  defaultEngineerKey = ''
) => ({
  machineId: machines?.[0]?.id || '',
  technicianKey: technicians?.[0]?.key || '',
  manualTechnicianName: '',
  manualTechnicianCode: '',
  engineerKey: defaultEngineerKey || engineers?.[0]?.key || '',
  frequency: 'Daily',
  weeklyDay: 1,
  monthlyDate: 1,
  startDate: formatIsoDate(),
  endDate: '',
  isActive: true,
});

const MachineInspectionSchedule = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    machines,
    inspectionSchedules,
    inspectionTasks,
    addInspectionSchedule,
    updateInspectionSchedule,
    toggleInspectionScheduleStatus,
  } = useMachines();
  const { user, activeRole, hasPermission } = useAuth();
  const { notify } = useNotifications();

  const perms = getMachineChecksheetPermissions(hasPermission);
  const isTechnicianOnly = perms.canFillAndSubmit && !perms.canManageSchedules;
  const canAccessScheduleTab = perms.canManageSchedules || perms.canFillAndSubmit;
  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isLoggedInEngineer = normalizedRole === 'engineer';
  const loggedInEngineerId = user?.userId || user?.id || null;
  const loggedInEngineerCode = String(user?.employeeCode || '').trim();
  const loggedInEngineerName = String(
    user?.fullName || user?.name || loggedInEngineerCode || ''
  ).trim();
  const loggedInEngineerKey = loggedInEngineerCode
    ? `code:${loggedInEngineerCode.toLowerCase()}`
    : loggedInEngineerName
      ? `name:${loggedInEngineerName.toLowerCase()}`
      : '';

  // Primary page tabs: 'schedule' (Schedule Machine Inspection) | 'history' (Inspection History)
  const rawTabParam = searchParams.get('tab');
  const activePageTab =
    rawTabParam === 'history'
      ? 'history'
      : rawTabParam === 'schedule' && canAccessScheduleTab
        ? 'schedule'
        : canAccessScheduleTab
          ? 'schedule'
          : 'history';

  const handleSelectPageTab = (tabId) => {
    if (tabId === 'schedule' && !canAccessScheduleTab) return;
    if (tabId === 'history' && !perms.canViewHistory) return;
    setSearchParams({ tab: tabId });
  };

  // Sub-view inside Tab 1: 'schedules' | 'tasks'
  const [activeTab, setActiveTab] = useState(isTechnicianOnly ? 'tasks' : 'schedules');

  // Dynamic Technicians & Engineers from authenticated backend user directory (no hardcoding)
  const [backendTechnicians, setBackendTechnicians] = useState([]);
  const [isLoadingTechnicians, setIsLoadingTechnicians] = useState(false);
  const [technicianLoadNote, setTechnicianLoadNote] = useState('');
  const [backendEngineers, setBackendEngineers] = useState([]);
  const [isLoadingEngineers, setIsLoadingEngineers] = useState(false);
  const [engineerLoadNote, setEngineerLoadNote] = useState('');

  useEffect(() => {
    if (!perms.canManageSchedules) return undefined;
    let isMounted = true;

    const loadTechnicians = async () => {
      setIsLoadingTechnicians(true);
      setTechnicianLoadNote('');
      try {
        const users = await getUsers({ role: 'Technician', status: 'Active' });
        if (!isMounted) return;
        const normalized = users
          .filter((u) => {
            const roleName = String(u.roleName || u.role || '').toLowerCase();
            return !roleName || roleName === 'technician';
          })
          .map((u) => {
            const code = String(u.employeeCode || '').trim();
            const name = String(u.fullName || u.name || code).trim();
            return {
              key: code ? `code:${code.toLowerCase()}` : `name:${name.toLowerCase()}`,
              id: u.userId || u.id || null,
              employeeCode: code,
              name,
            };
          });
        setBackendTechnicians(normalized);
        if (normalized.length === 0) {
          setTechnicianLoadNote(
            'No active Technician accounts found in User Management. Add a Technician user or enter details below.'
          );
        }
      } catch {
        if (!isMounted) return;
        setBackendTechnicians([]);
        setTechnicianLoadNote(
          'Unable to load Technicians from User Management API. You can select previously scheduled Technicians or enter Technician details manually.'
        );
      } finally {
        if (isMounted) setIsLoadingTechnicians(false);
      }
    };

    loadTechnicians();
    return () => {
      isMounted = false;
    };
  }, [perms.canManageSchedules]);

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
            const roleName = String(u.roleName || u.role || '').trim().toLowerCase();
            const statusVal = String(u.status || '').trim().toLowerCase();
            const isActiveUser = (!statusVal || statusVal === 'active') && u.isActive !== false;
            return (!roleName || roleName === 'engineer') && isActiveUser;
          })
          .map((u) => {
            const code = String(u.employeeCode || '').trim();
            const name = String(u.fullName || u.name || code).trim();
            return {
              key: code ? `code:${code.toLowerCase()}` : `name:${name.toLowerCase()}`,
              id: u.userId || u.id || null,
              employeeCode: code,
              name,
            };
          });
        setBackendEngineers(normalized);
        if (normalized.length === 0 && !isLoggedInEngineer) {
          setEngineerLoadNote('No active Engineer accounts found in User Management.');
        }
      } catch {
        if (!isMounted) return;
        setBackendEngineers([]);
        if (!isLoggedInEngineer) {
          setEngineerLoadNote('Unable to load Engineers from User Management API.');
        }
      } finally {
        if (isMounted) setIsLoadingEngineers(false);
      }
    };

    loadEngineers();
    return () => {
      isMounted = false;
    };
  }, [perms.canManageSchedules, isLoggedInEngineer]);

  // Merge backend Engineers with any Engineers already assigned in persisted schedules
  const engineerOptions = useMemo(() => {
    const map = new Map();
    for (const eng of backendEngineers) {
      map.set(eng.key, eng);
    }
    if (isLoggedInEngineer && loggedInEngineerKey && !map.has(loggedInEngineerKey)) {
      map.set(loggedInEngineerKey, {
        key: loggedInEngineerKey,
        id: loggedInEngineerId,
        employeeCode: loggedInEngineerCode,
        name: loggedInEngineerName,
      });
    }
    for (const sch of inspectionSchedules) {
      const code = String(sch.engineerCode || '').trim();
      const name = String(sch.engineerName || '').trim();
      if (!name && !code) continue;
      const key = code
        ? `code:${code.toLowerCase()}`
        : `name:${name.toLowerCase()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: sch.engineerId || null,
          employeeCode: code,
          name: name || code,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [
    backendEngineers,
    inspectionSchedules,
    isLoggedInEngineer,
    loggedInEngineerKey,
    loggedInEngineerId,
    loggedInEngineerCode,
    loggedInEngineerName,
  ]);

  // Merge backend Technicians with any Technicians already assigned in persisted schedules
  const technicianOptions = useMemo(() => {
    const map = new Map();
    for (const tech of backendTechnicians) {
      map.set(tech.key, tech);
    }
    for (const sch of inspectionSchedules) {
      const code = String(sch.technicianCode || '').trim();
      const name = String(sch.technicianName || '').trim();
      if (!name && !code) continue;
      const key = code
        ? `code:${code.toLowerCase()}`
        : `name:${name.toLowerCase()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: sch.technicianId || null,
          employeeCode: code,
          name: name || code,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [backendTechnicians, inspectionSchedules]);

  // Filters (shared across Schedules & Tasks views)
  const [searchQuery, setSearchQuery] = useState('');
  const [machineFilter, setMachineFilter] = useState('All Machines');
  const [technicianFilter, setTechnicianFilter] = useState('All Technicians');
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState('All');
  const [taskStatusFilter, setTaskStatusFilter] = useState('All Status');

  // Create / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [formData, setFormData] = useState(() =>
    buildInitialForm(
      machines,
      technicianOptions,
      engineerOptions,
      isLoggedInEngineer ? loggedInEngineerKey : ''
    )
  );
  const [formError, setFormError] = useState('');

  // Role-scoped schedules & tasks (Technician sees ONLY their own assignments)
  const roleScopedSchedules = useMemo(() => {
    if (isTechnicianOnly) {
      return inspectionSchedules.filter((s) => isSameTechnician(s, user));
    }
    return inspectionSchedules;
  }, [inspectionSchedules, isTechnicianOnly, user]);

  const roleScopedTasks = useMemo(() => {
    if (isTechnicianOnly) {
      return inspectionTasks.filter((t) => isSameTechnician(t, user));
    }
    return inspectionTasks;
  }, [inspectionTasks, isTechnicianOnly, user]);

  // Unique Technician names for filter dropdown
  const filterTechnicianNames = useMemo(() => {
    const names = new Set();
    for (const t of technicianOptions) {
      if (t.name) names.add(t.name);
    }
    for (const s of roleScopedSchedules) {
      if (s.technicianName) names.add(s.technicianName);
    }
    return Array.from(names).sort();
  }, [technicianOptions, roleScopedSchedules]);

  // Filtered Schedules
  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roleScopedSchedules.filter((sch) => {
      const matchesMachine =
        machineFilter === 'All Machines' || sch.machineId === machineFilter;
      const matchesTech =
        isTechnicianOnly ||
        technicianFilter === 'All Technicians' ||
        sch.technicianName === technicianFilter;
      const matchesFreq =
        frequencyFilter === 'All Frequencies' || sch.frequency === frequencyFilter;
      const matchesStatus =
        scheduleStatusFilter === 'All' ||
        (scheduleStatusFilter === 'Active' ? sch.isActive : !sch.isActive);
      const matchesSearch =
        !q ||
        [
          sch.scheduleId,
          sch.machineId,
          sch.machineName,
          sch.technicianName,
          sch.technicianCode,
          sch.frequency,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return (
        matchesMachine &&
        matchesTech &&
        matchesFreq &&
        matchesStatus &&
        matchesSearch
      );
    });
  }, [
    roleScopedSchedules,
    machineFilter,
    technicianFilter,
    frequencyFilter,
    scheduleStatusFilter,
    searchQuery,
    isTechnicianOnly,
  ]);

  // Filtered Tasks
  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roleScopedTasks.filter((task) => {
      const matchesMachine =
        machineFilter === 'All Machines' || task.machineId === machineFilter;
      const matchesTech =
        isTechnicianOnly ||
        technicianFilter === 'All Technicians' ||
        task.technicianName === technicianFilter;
      const matchesFreq =
        frequencyFilter === 'All Frequencies' || task.frequency === frequencyFilter;
      const matchesStatus =
        taskStatusFilter === 'All Status' || task.status === taskStatusFilter;
      const matchesSearch =
        !q ||
        [
          task.scheduleId,
          task.machineId,
          task.machineName,
          task.technicianName,
          task.technicianCode,
          task.frequency,
          task.scheduledDueDate,
          task.status,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return (
        matchesMachine &&
        matchesTech &&
        matchesFreq &&
        matchesStatus &&
        matchesSearch
      );
    });
  }, [
    roleScopedTasks,
    machineFilter,
    technicianFilter,
    frequencyFilter,
    taskStatusFilter,
    searchQuery,
    isTechnicianOnly,
  ]);

  const schedulePagination = usePagination(
    filteredSchedules,
    10,
    `${searchQuery}|${machineFilter}|${technicianFilter}|${frequencyFilter}|${scheduleStatusFilter}`
  );

  const taskPagination = usePagination(
    filteredTasks,
    10,
    `${searchQuery}|${machineFilter}|${technicianFilter}|${frequencyFilter}|${taskStatusFilter}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setMachineFilter('All Machines');
    setTechnicianFilter('All Technicians');
    setFrequencyFilter('All Frequencies');
    setScheduleStatusFilter('All');
    setTaskStatusFilter('All Status');
  };

  const handleOpenCreateModal = () => {
    if (!perms.canManageSchedules) return;
    setEditingScheduleId(null);
    setFormData(
      buildInitialForm(
        machines,
        technicianOptions,
        engineerOptions,
        isLoggedInEngineer ? loggedInEngineerKey : ''
      )
    );
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (sch) => {
    if (!perms.canManageSchedules) return;
    const code = String(sch.technicianCode || '').trim();
    const name = String(sch.technicianName || '').trim();
    const key = code
      ? `code:${code.toLowerCase()}`
      : name
        ? `name:${name.toLowerCase()}`
        : '';

    const engCode = String(sch.engineerCode || '').trim();
    const engName = String(sch.engineerName || '').trim();
    const engKey = isLoggedInEngineer
      ? loggedInEngineerKey
      : engCode
        ? `code:${engCode.toLowerCase()}`
        : engName
          ? `name:${engName.toLowerCase()}`
          : '';

    setEditingScheduleId(sch.scheduleId);
    setFormData({
      machineId: sch.machineId,
      technicianKey: key,
      manualTechnicianName: name,
      manualTechnicianCode: code,
      engineerKey: engKey,
      frequency: sch.frequency,
      weeklyDay: sch.weeklyDay ?? 1,
      monthlyDate: sch.monthlyDate ?? 1,
      startDate: sch.startDate,
      endDate: sch.endDate || '',
      isActive: Boolean(sch.isActive),
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSaveSchedule = (e) => {
    e.preventDefault();
    if (!perms.canManageSchedules) return;
    setFormError('');

    const selectedMachine = machines.find((m) => m.id === formData.machineId);
    if (!selectedMachine) {
      setFormError('Please select a valid machine.');
      return;
    }

    let resolvedTech = technicianOptions.find(
      (t) => t.key === formData.technicianKey
    );
    if (!resolvedTech && formData.manualTechnicianName.trim()) {
      resolvedTech = {
        id: null,
        name: formData.manualTechnicianName.trim(),
        employeeCode: formData.manualTechnicianCode.trim(),
      };
    }

    if (!resolvedTech || !resolvedTech.name) {
      setFormError('Please select or enter an assigned Technician.');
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

    const resolvedEngineer = isLoggedInEngineer
      ? {
          id: loggedInEngineerId,
          employeeCode: loggedInEngineerCode,
          name: loggedInEngineerName,
        }
      : engineerOptions.find((eng) => eng.key === formData.engineerKey) || null;

    const payload = {
      machineId: selectedMachine.id,
      machineName: selectedMachine.name,
      technicianId: resolvedTech.id || null,
      technicianCode: resolvedTech.employeeCode || '',
      technicianName: resolvedTech.name,
      engineerId: resolvedEngineer?.id || null,
      engineerCode: resolvedEngineer?.employeeCode || '',
      engineerName: resolvedEngineer?.name || '',
      frequency: formData.frequency,
      weeklyDay: formData.frequency === 'Weekly' ? Number(formData.weeklyDay) : null,
      monthlyDate:
        formData.frequency === 'Monthly' ? Number(formData.monthlyDate) : null,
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

    setIsModalOpen(false);
    notify({
      type: 'success',
      title: editingScheduleId
        ? 'Inspection Schedule Updated'
        : 'Inspection Schedule Created',
      message: editingScheduleId
        ? `Updated inspection schedule ${result.schedule.scheduleId}.`
        : `Created ${result.schedule.frequency} inspection schedule ${result.schedule.scheduleId} for ${result.schedule.machineId}.`,
      roles: ['Engineer', 'Technician', 'Admin'],
      route: '/machines/inspection-schedule',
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
        route: '/machines/inspection-schedule',
      });
      return;
    }
    notify({
      type: 'info',
      title: 'Inspection Schedule Status Changed',
      message: `Schedule ${sch.scheduleId} is now ${result.schedule.isActive ? 'Active' : 'Inactive'}.`,
      roles: ['Engineer', 'Technician', 'Admin'],
      route: '/machines/inspection-schedule',
    });
  };

  const handleOpenTaskChecksheet = (task) => {
    const params = new URLSearchParams();
    params.set('id', task.machineId);
    params.set('taskId', task.taskId);
    if (task.scheduleId) params.set('scheduleId', task.scheduleId);
    if (task.frequency) params.set('frequency', task.frequency);
    if (task.scheduledDueDate) params.set('dueDate', task.scheduledDueDate);
    if (task.checksheetRecordId) {
      params.set('recordId', task.checksheetRecordId);
    }
    navigate(`/machines/checksheet?${params.toString()}`);
  };

  return (
    <div className="space-y-5">
      {/* Top Page Header & Two Primary Tabs */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] px-5 sm:px-6 pt-5 pb-0 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <CalendarClock className="w-5 h-5 text-[#0c1bd6] shrink-0" />
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0f172a]">
                Machine Inspection
              </h2>
            </div>
          </div>

          {activePageTab === 'schedule' && perms.canManageSchedules && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Create Schedule</span>
            </button>
          )}
        </div>

        {/* Two Role-Based Primary Tabs */}
        <div className="flex items-center gap-1 border-t border-[#f1f5f9] pt-2 -mb-px overflow-x-auto">
          {canAccessScheduleTab && (
            <button
              type="button"
              onClick={() => handleSelectPageTab('schedule')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activePageTab === 'schedule'
                  ? 'border-[#0c1bd6] text-[#0c1bd6]'
                  : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
              }`}
            >
              <CalendarClock className="w-4 h-4" />
              <span>Schedule Machine Inspection</span>
            </button>
          )}

          {perms.canViewHistory && (
            <button
              type="button"
              onClick={() => handleSelectPageTab('history')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activePageTab === 'history'
                  ? 'border-[#0c1bd6] text-[#0c1bd6]'
                  : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Inspection History</span>
            </button>
          )}
        </div>
      </section>

      {/* Tab 2: Inspection History (reuses existing MachineInspectionHistory without duplication) */}
      {activePageTab === 'history' && perms.canViewHistory && (
        <MachineInspectionHistory embedded />
      )}

      {/* Tab 1: Schedule Machine Inspection */}
      {activePageTab === 'schedule' && canAccessScheduleTab && (
        <>
          <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-4">

        {/* View Tabs & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="inline-flex p-1 rounded-xl bg-[#f3f6fb] border border-[#e2e8f0] self-start">
            <button
              type="button"
              onClick={() => setActiveTab('schedules')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'schedules'
                  ? 'bg-white text-[#0c1bd6] shadow-xs'
                  : 'text-[#64748b] hover:text-[#0f172a]'
              }`}
            >
              Schedules ({roleScopedSchedules.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tasks')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'tasks'
                  ? 'bg-white text-[#0c1bd6] shadow-xs'
                  : 'text-[#64748b] hover:text-[#0f172a]'
              }`}
            >
              Inspection Tasks ({roleScopedTasks.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search machine, technician..."
              className="w-full sm:w-56"
            />

            <select
              value={machineFilter}
              onChange={(e) => setMachineFilter(e.target.value)}
              className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              <option value="All Machines">All Machines</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.name}
                </option>
              ))}
            </select>

            {!isTechnicianOnly && (
              <select
                value={technicianFilter}
                onChange={(e) => setTechnicianFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                <option value="All Technicians">All Technicians</option>
                {filterTechnicianNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}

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

            {activeTab === 'schedules' ? (
              <select
                value={scheduleStatusFilter}
                onChange={(e) => setScheduleStatusFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                <option value="All">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            ) : (
              <select
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                {[
                  'All Status',
                  'Pending',
                  'Overdue',
                  'Upcoming',
                  'Submitted',
                  'Under Review',
                  'Completed',
                ].map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleResetFilters}
              title="Reset Filters"
              className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>

      {/* Tab 1: Schedules Table */}
      {activeTab === 'schedules' && (
        <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-4 whitespace-nowrap">Schedule ID</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Machine</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Assigned Technician</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Frequency</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Schedule Rule</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Start – End Date</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                  {perms.canManageSchedules && (
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {schedulePagination.paginatedItems.map((sch) => (
                  <tr key={sch.scheduleId} className="hover:bg-[#f8fafc] transition-colors">
                    <td className="py-3.5 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                      {sch.scheduleId}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-bold text-[#0c1bd6]">{sch.machineId}</p>
                      <p className="text-[11px] text-[#64748b]">{sch.machineName}</p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#0f172a]">{sch.technicianName}</p>
                      {sch.technicianCode && (
                        <p className="text-[11px] text-[#64748b]">{sch.technicianCode}</p>
                      )}
                      {sch.engineerName && (
                        <p className="text-[11px] text-[#475569]">Eng: {sch.engineerName}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={sch.frequency}
                        variant={FREQUENCY_BADGE_VARIANTS[sch.frequency] || 'blue'}
                        className="px-2.5 py-0.5 text-xs"
                      />
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                      {formatScheduleRuleLabel(sch)}
                    </td>
                    <td className="py-3.5 px-4 text-[#475569] font-medium whitespace-nowrap">
                      {sch.startDate} {sch.endDate ? `to ${sch.endDate}` : '(Ongoing)'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={sch.isActive ? 'Active' : 'Inactive'}
                        variant={sch.isActive ? 'green' : 'slate'}
                        showDot
                        className="px-2.5 py-0.5 text-xs"
                      />
                    </td>
                    {perms.canManageSchedules && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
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
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                            sch.isActive
                              ? 'bg-[#f3f6fb] hover:bg-[#feeceb] text-[#475569] hover:text-[#b91c1c]'
                              : 'bg-[#e8f8ef] hover:bg-[#16a34a] text-[#15803d] hover:text-white'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{sch.isActive ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}

                {filteredSchedules.length === 0 && (
                  <tr>
                    <td
                      colSpan={perms.canManageSchedules ? 8 : 7}
                      className="py-12 text-center text-sm text-[#64748b]"
                    >
                      {roleScopedSchedules.length === 0
                        ? perms.canManageSchedules
                          ? 'No machine inspection schedules configured yet. Click "Create Schedule" to assign Daily, Weekly, or Monthly inspections.'
                          : 'No machine inspection schedules are currently assigned.'
                        : 'No schedules match the current filter criteria.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={schedulePagination.currentPage}
            totalPages={schedulePagination.totalPages}
            totalItems={schedulePagination.totalItems}
            startItem={schedulePagination.startItem}
            endItem={schedulePagination.endItem}
            onPageChange={schedulePagination.setCurrentPage}
          />
        </section>
      )}

      {/* Tab 2: Generated Inspection Tasks Table */}
      {activeTab === 'tasks' && (
        <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-5 py-3 bg-[#f8fafc] border-b border-[#f1f5f9] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748b] font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#0c1bd6]" />
              <span>
                Showing generated tasks from the past 14 days through the next 30 days (Daily schedules run every calendar day).
              </span>
            </span>
            <span className="font-bold text-[#0f172a]">
              {filteredTasks.length} Task{filteredTasks.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-4 whitespace-nowrap">Due Date</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Machine</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Frequency</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Assigned Technician</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {taskPagination.paginatedItems.map((task) => (
                  <tr key={task.taskId} className="hover:bg-[#f8fafc] transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-bold text-[#0f172a]">
                        {task.scheduledDueDate}
                      </span>
                      {task.isDueToday && (
                        <span className="ml-2 px-2 py-0.5 rounded-md bg-[#fff4e5] text-[#c2410c] text-[10px] font-extrabold uppercase">
                          Today
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-bold text-[#0c1bd6]">{task.machineId}</p>
                      <p className="text-[11px] text-[#64748b]">{task.machineName}</p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={task.frequency}
                        variant={FREQUENCY_BADGE_VARIANTS[task.frequency] || 'blue'}
                        className="px-2.5 py-0.5 text-xs"
                      />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#0f172a]">{task.technicianName}</p>
                      {task.technicianCode && (
                        <p className="text-[11px] text-[#64748b]">{task.technicianCode}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge
                          status={task.status}
                          variant={TASK_STATUS_VARIANTS[task.status] || 'slate'}
                          showDot
                          className="px-2.5 py-0.5 text-xs"
                        />
                        {task.hasDraft && (
                          <span className="text-[10.5px] font-bold text-[#64748b]">
                            (Draft)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenTaskChecksheet(task)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>
                          {task.checksheetRecordId
                            ? task.status === 'Submitted' && perms.canEngineerReview
                              ? 'Review'
                              : task.status === 'Under Review' && perms.canAdminApprove
                                ? 'Approve & Close'
                                : task.hasDraft && perms.canFillAndSubmit
                                  ? 'Continue Draft'
                                  : 'View Inspection'
                            : perms.canFillAndSubmit
                              ? 'Open Inspection'
                              : 'View Checksheet'}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredTasks.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-[#64748b]">
                      {roleScopedTasks.length === 0
                        ? 'No scheduled inspection tasks yet. Create an active schedule to generate inspection tasks.'
                        : 'No inspection tasks match the current filter criteria.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={taskPagination.currentPage}
            totalPages={taskPagination.totalPages}
            totalItems={taskPagination.totalItems}
            startItem={taskPagination.startItem}
            endItem={taskPagination.endItem}
            onPageChange={taskPagination.setCurrentPage}
          />
        </section>
      )}
        </>
      )}

      {/* Create / Edit Inspection Schedule Modal (Admin & Engineer only) */}
      <Modal
        isOpen={isModalOpen && perms.canManageSchedules}
        onClose={() => setIsModalOpen(false)}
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
              value={formData.machineId}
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
                Assigned Technician *
              </label>
              {technicianOptions.length > 0 ? (
                <select
                  required
                  value={formData.technicianKey}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, technicianKey: e.target.value }))
                  }
                  className={inputCls}
                >
                  <option value="">Select Technician</option>
                  {technicianOptions.map((tech) => (
                    <option key={tech.key} value={tech.key}>
                      {tech.name}
                      {tech.employeeCode ? ` (${tech.employeeCode})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={formData.manualTechnicianName}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        manualTechnicianName: e.target.value,
                      }))
                    }
                    placeholder={
                      isLoadingTechnicians
                        ? 'Loading Technicians...'
                        : 'Technician Full Name'
                    }
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={formData.manualTechnicianCode}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        manualTechnicianCode: e.target.value,
                      }))
                    }
                    placeholder="Employee Code (optional)"
                    className={inputCls}
                  />
                </div>
              )}
              {technicianLoadNote && (
                <p className="mt-1.5 text-[11px] font-medium text-[#64748b]">
                  {technicianLoadNote}
                </p>
              )}
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Assigned Engineer
              </label>
              {isLoggedInEngineer ? (
                <>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={
                      loggedInEngineerCode
                        ? `${loggedInEngineerName} (${loggedInEngineerCode})`
                        : loggedInEngineerName
                    }
                    className="w-full h-10 px-3 bg-[#f1f5f9] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#475569] cursor-not-allowed"
                  />
                  <p className="mt-1.5 text-[11px] font-medium text-[#64748b]">
                    Auto-assigned to logged-in Engineer.
                  </p>
                </>
              ) : (
                <>
                  <select
                    value={formData.engineerKey}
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
                  {engineerLoadNote && (
                    <p className="mt-1.5 text-[11px] font-medium text-[#64748b]">
                      {engineerLoadNote}
                    </p>
                  )}
                </>
              )}
            </div>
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

            {formData.frequency === 'Weekly' && (
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Weekly Day *
                </label>
                <select
                  value={formData.weeklyDay}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      weeklyDay: Number(e.target.value),
                    }))
                  }
                  className={inputCls}
                >
                  {WEEKDAY_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {formData.frequency === 'Monthly' && (
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Monthly Due Date (1–31) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  required
                  value={formData.monthlyDate}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      monthlyDate: Math.min(
                        31,
                        Math.max(1, Number(e.target.value) || 1)
                      ),
                    }))
                  }
                  className={inputCls}
                />
              </div>
            )}

            {formData.frequency === 'Daily' && (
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
            )}
          </div>

          {formData.frequency === 'Monthly' && (
            <p className="text-[11px] font-medium text-[#64748b] -mt-2">
              Note: If a month has fewer days (e.g., Feb 28/29 or Apr 30), the due date automatically adjusts to the last day of that month.
            </p>
          )}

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

          {formData.frequency !== 'Daily' && (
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
          )}

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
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
    </div>
  );
};

export default MachineInspectionSchedule;
