import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Plus,
  Lock,
  Edit3,
  ClipboardCheck,
  CalendarClock,
} from 'lucide-react';
import { useMaintenance } from '../../context/MaintenanceContext';
import { useMachines } from '../../context/MachineContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { getUsers } from '../users/userService';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import InspectionScheduleManager from '../machines/InspectionScheduleManager';
import PMScheduleManagerModal from './PMScheduleManagerModal';
import { formatIsoDate } from '../machines/checksheetService';
import {
  TECHNICIAN_OPTIONS,
  ENGINEER_OPTIONS,
  PM_STATUSES,
  CHECKLIST_STATUS_VARIANTS,
  isSamePmTechnician,
} from './pmChecklistData';

const CALENDAR_TECH_STORAGE_KEY = 'pm_calendar_test_technician';

const readSessionValue = (key, fallback) => {
  try {
    return window.sessionStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

const writeSessionValue = (key, value) => {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage access errors
  }
};

const machineCatalog = [
  { id: 'IMM-01', name: 'Toshiba 180T Injection', line: 'Line A - Automotive' },
  { id: 'IMM-02', name: 'Sumitomo 220T High-Speed', line: 'Line A - Automotive' },
  { id: 'IMM-03', name: 'Fanuc Roboshot 150T', line: 'Line A - Automotive' },
  { id: 'IMM-04', name: 'Toshiba 250T Servo', line: 'Line B - Interior Trim' },
  { id: 'IMM-05', name: 'Nissei 350T Precision', line: 'Line B - Interior Trim' },
  { id: 'IMM-06', name: 'JSW 450T Heavy Mold', line: 'Line C - Bumper Line' },
  { id: 'IMM-07', name: 'Engel 300T Duo', line: 'Line C - Bumper Line' },
  { id: 'IMM-08', name: 'Sumitomo 180T Electric', line: 'Line D - Precision Gear' },
  { id: 'IMM-09', name: 'Fanuc Roboshot 100T', line: 'Line D - Precision Gear' },
  { id: 'IMM-10', name: 'Toshiba 350T Hydraulic', line: 'Line D - Precision Gear' },
];

const frequencyOptions = [
  'Quarterly',
  'Half-Yearly',
  'Yearly',
];

const INSPECTION_TAB_FREQUENCIES = ['Daily', 'Weekly', 'Monthly'];
const PM_TAB_FREQUENCIES = ['Quarterly', 'Half-Yearly', 'Yearly'];

const statusBadgeStyle = (status) => {
  switch (status) {
    case 'Completed':
    case 'Closed':
      return 'bg-[#e8f8ef] text-[#15803d]';
    case 'Submitted':
    case 'Submitted for Engineer Review':
      return 'bg-[#e0f2fe] text-[#0369a1]';
    case 'Under Review':
    case 'Pending Admin Approval':
      return 'bg-[#fef3c7] text-[#b45309]';
    case 'Upcoming':
    case 'Draft':
      return 'bg-[#f1f5f9] text-[#475569]';
    case 'Failed / Pending Admin Review':
    case 'Failed':
    case 'Rework Required':
    case 'Overdue':
      return 'bg-[#feeceb] text-[#b91c1c]';
    case 'In Progress':
      return 'bg-[#fff4e5] text-[#c2410c]';
    case 'Scheduled':
    case 'Pending':
    default:
      return 'bg-[#eef4ff] text-[#0b57d0]';
  }
};

const statusDotStyle = (status) => {
  switch (status) {
    case 'Completed':
    case 'Closed':
      return 'bg-[#16a34a]';
    case 'Submitted':
    case 'Submitted for Engineer Review':
      return 'bg-[#0284c7]';
    case 'Under Review':
    case 'Pending Admin Approval':
      return 'bg-[#d97706]';
    case 'Upcoming':
    case 'Draft':
      return 'bg-[#64748b]';
    case 'Failed / Pending Admin Review':
    case 'Failed':
    case 'Rework Required':
    case 'Overdue':
      return 'bg-[#dc2626]';
    case 'In Progress':
      return 'bg-[#ea580c]';
    case 'Scheduled':
    case 'Pending':
    default:
      return 'bg-[#0b57d0]';
  }
};

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const initialFormState = {
  scheduledDate: formatIsoDate(new Date()),
  scheduledTime: '10:00',
  machineId: 'IMM-01',
  frequency: 'Quarterly',
  engineer: '',
  assignedTechnician: 'Suresh Nair',
  notes: '',
};

const PMCalendar = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pmTasks, addPmTask, updatePmTask } = useMaintenance();
  const { machines = [], inspectionSchedules = [], inspectionTasks = [] } = useMachines();
  const { activeRole, user, hasPermission } = useAuth();
  const { notify } = useNotifications();

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isLoggedInEngineer = normalizedRole === 'engineer';
  const isLoggedInTechnician = normalizedRole === 'technician';
  const loggedInEngineerId = user?.userId || user?.id || null;
  const loggedInEngineerCode = String(user?.employeeCode || '').trim();
  const loggedInEngineerName = String(
    user?.fullName || user?.name || loggedInEngineerCode || ''
  ).trim();
  const loggedInTechnicianName = String(
    user?.fullName || user?.name || ''
  ).trim();

  const [selectedTechnician, setSelectedTechnician] = useState(() => {
    if (user?.name) {
      return user.name;
    }
    return readSessionValue(CALENDAR_TECH_STORAGE_KEY, 'Suresh Nair');
  });

  const machineOptions = useMemo(() => {
    const map = new Map();
    for (const m of machines) {
      if (m?.id) {
        map.set(m.id, {
          id: m.id,
          name: m.name || m.id,
          line: m.line || m.equipmentType || 'Production Line',
        });
      }
    }
    for (const m of machineCatalog) {
      if (!map.has(m.id)) {
        map.set(m.id, m);
      }
    }
    return Array.from(map.values());
  }, [machines]);

  const canViewInspection = hasPermission('inspections.view');
  const canViewPm = hasPermission('pm.view_calendar');
  const canManageInspectionSchedules =
    canViewInspection && hasPermission('inspections.manage_schedule');
  const isInspectionTechnicianOnly =
    canViewInspection &&
    hasPermission('inspections.fill_submit') &&
    !canManageInspectionSchedules;

  const isAdminRole =
    canViewPm &&
    hasPermission('pm.review_checklist') &&
    hasPermission('pm.approve_checklist');
  const isEngineer =
    canViewPm &&
    (hasPermission('pm.schedule') ||
      hasPermission('pm.edit_schedule') ||
      isAdminRole);
  const isPmTechnician =
    canViewPm && hasPermission('pm.fill_checklist') && !isEngineer;

  // Default to current month & year
  const [currentYear, setCurrentYear] = useState(() => new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(() => new Date().getMonth());

  // Module tab selection via ?tab=inspection|pm, defaulting to a permitted module
  const rawTabParam = searchParams.get('tab');
  const activeModuleTab =
    rawTabParam === 'pm' && canViewPm
      ? 'pm'
      : rawTabParam === 'inspection' && canViewInspection
        ? 'inspection'
        : canViewInspection
          ? 'inspection'
          : 'pm';

  const setActiveModuleTab = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const isInspectionTab = activeModuleTab === 'inspection';
  const isPmTab = activeModuleTab === 'pm';
  const isTechnician = isInspectionTab ? isInspectionTechnicianOnly : isPmTechnician;
  const isAdmin = isInspectionTab
    ? !canManageInspectionSchedules && !isInspectionTechnicianOnly
    : isAdminRole;

  // Machine Inspection & PM Schedule Manager Modals
  const [isInspectionFormOpen, setIsInspectionFormOpen] = useState(false);
  const [isInspectionListOpen, setIsInspectionListOpen] = useState(false);
  const [isPmListOpen, setIsPmListOpen] = useState(false);

  // Filters
  const [machineFilter, setMachineFilter] = useState('All Machines');
  const [engineerFilter, setEngineerFilter] = useState('All Engineers');
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [statusFilter, setStatusFilter] = useState('All Status');

  // Add PM Modal State (Engineer only)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formData, setFormData] = useState(initialFormState);

  // PM Details / Manage Modal (Admin read-only, Engineer can edit schedule)
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [isEditingSchedule, setIsEditingSchedule] = useState(false);
  const [editScheduleForm, setEditScheduleForm] = useState({
    scheduledDate: '',
    scheduledTime: '',
    frequency: 'Quarterly',
    engineer: '',
    assignedTechnician: 'Suresh Nair',
    notes: '',
  });
  const [scheduleError, setScheduleError] = useState('');

  const [backendEngineers, setBackendEngineers] = useState([]);
  const [backendTechnicians, setBackendTechnicians] = useState([]);
  const [isLoadingEngineers, setIsLoadingEngineers] = useState(false);
  const [engineerLoadNote, setEngineerLoadNote] = useState('');

  useEffect(() => {
    if (!isEngineer) return undefined;
    let isMounted = true;

    const loadStaff = async () => {
      setIsLoadingEngineers(true);
      setEngineerLoadNote('');
      try {
        const [engUsers, techUsers] = await Promise.all([
          getUsers({ role: 'Engineer', status: 'Active' }),
          getUsers({ role: 'Technician', status: 'Active' }).catch(() => []),
        ]);
        if (!isMounted) return;
        const normalizedEng = engUsers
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
              id: u.userId || u.id || null,
              employeeCode: code,
              name,
            };
          });
        setBackendEngineers(normalizedEng);
        if (normalizedEng.length === 0 && !isLoggedInEngineer) {
          setEngineerLoadNote('No active Engineer accounts found in User Management.');
        }

        const normalizedTech = (Array.isArray(techUsers) ? techUsers : [])
          .filter((u) => {
            const roleName = String(u.roleName || u.role || '').trim().toLowerCase();
            const statusVal = String(u.status || '').trim().toLowerCase();
            const isActiveUser = (!statusVal || statusVal === 'active') && u.isActive !== false;
            return (!roleName || roleName === 'technician') && isActiveUser;
          })
          .map((u) => {
            const code = String(u.employeeCode || '').trim();
            const name = String(u.fullName || u.name || code).trim();
            return {
              id: u.userId || u.id || null,
              employeeCode: code,
              name,
            };
          });
        setBackendTechnicians(normalizedTech);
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

    loadStaff();
    return () => {
      isMounted = false;
    };
  }, [isEngineer, isLoggedInEngineer]);

  const technicianOptions = useMemo(() => {
    const map = new Map();
    for (const tech of backendTechnicians) {
      if (tech.name) map.set(tech.name.toLowerCase(), tech);
    }
    for (const name of TECHNICIAN_OPTIONS) {
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { id: null, employeeCode: '', name });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [backendTechnicians]);

  const engineerOptions = useMemo(() => {
    const map = new Map();
    for (const eng of backendEngineers) {
      if (eng.name) map.set(eng.name.toLowerCase(), eng);
    }
    if (
      isLoggedInEngineer &&
      loggedInEngineerName &&
      !map.has(loggedInEngineerName.toLowerCase())
    ) {
      map.set(loggedInEngineerName.toLowerCase(), {
        id: loggedInEngineerId,
        employeeCode: loggedInEngineerCode,
        name: loggedInEngineerName,
      });
    }
    for (const task of pmTasks) {
      const name = String(task.engineer || '').trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), {
          id: task.assignedEngineerId || null,
          employeeCode: '',
          name,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [
    backendEngineers,
    pmTasks,
    isLoggedInEngineer,
    loggedInEngineerName,
    loggedInEngineerId,
    loggedInEngineerCode,
  ]);

  const handleTechnicianChange = (techName) => {
    setSelectedTechnician(techName);
    writeSessionValue(CALENDAR_TECH_STORAGE_KEY, techName);
  };

  const effectiveTechnicianName =
    isLoggedInTechnician && loggedInTechnicianName
      ? loggedInTechnicianName
      : selectedTechnician;

  const engineerFilterOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...ENGINEER_OPTIONS,
          ...engineerOptions.map((e) => e.name),
          ...pmTasks.map((t) => String(t.engineer || '').trim()).filter(Boolean),
        ])
      ).sort(),
    [engineerOptions, pmTasks]
  );

  // Role-based task scoping:
  // - Machine Inspection tabs (Daily / Weekly / Monthly) strictly read ONLY inspectionTasks
  // - PM tabs (Quarterly / Half-Yearly / Yearly) strictly read ONLY pmTasks
  const roleScopedPmTasks = isTechnician
    ? pmTasks.filter((task) =>
      isSamePmTechnician(
        task,
        isLoggedInTechnician ? user : null,
        isLoggedInTechnician ? '' : effectiveTechnicianName
      )
    )
    : pmTasks;

  const roleScopedInspectionTasks = isTechnician
    ? inspectionTasks.filter(
      (task) =>
        String(task.technicianName || '').trim().toLowerCase() ===
        effectiveTechnicianName.trim().toLowerCase() ||
        (user?.employeeCode && task.technicianCode === user.employeeCode)
    )
    : inspectionTasks;

  const activeTabSourceTasks = isInspectionTab
    ? roleScopedInspectionTasks
    : roleScopedPmTasks;

  const availableFrequencyOptions = isInspectionTab
    ? ['All Frequencies', ...INSPECTION_TAB_FREQUENCIES]
    : ['All Frequencies', ...PM_TAB_FREQUENCIES];

  // Machine filter options scoped to active module/tab
  const availableMachineIds = isTechnician
    ? Array.from(
      new Set(activeTabSourceTasks.map((t) => t.machineId).filter(Boolean))
    ).sort()
    : Array.from(
      new Set(
        [
          ...machineOptions.map((m) => m.id),
          ...activeTabSourceTasks.map((t) => t.machineId),
        ].filter(Boolean)
      )
    ).sort();

  const availableStatusOptions = isInspectionTab
    ? [
      'All Status',
      'Upcoming',
      'Pending',
      'In Progress',
      'Rework Required',
      'Overdue',
      'Submitted',
      'Under Review',
      'Completed',
    ]
    : ['All Status', ...PM_STATUSES];

  // Filter tasks strictly within the active tab's module and selected frequency
  const filteredTasks = activeTabSourceTasks.filter((task) => {
    const matchesMachine =
      machineFilter === 'All Machines' || task.machineId === machineFilter;
    const matchesEngineer =
      isInspectionTab ||
      isTechnician ||
      engineerFilter === 'All Engineers' ||
      task.engineer === engineerFilter;
    const matchesFreq =
      frequencyFilter === 'All Frequencies' ||
      task.frequency === frequencyFilter;
    const matchesStatus =
      statusFilter === 'All Status' || task.status === statusFilter;

    return (
      matchesMachine &&
      matchesEngineer &&
      matchesFreq &&
      matchesStatus
    );
  });

  const selectedTask = isPmTab
    ? roleScopedPmTasks.find((t) => t.pmId === selectedTaskId) || null
    : null;

  // Calendar Navigation
  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
  };

  const handleModuleTabChange = (moduleTab) => {
    setActiveModuleTab(moduleTab);
    setSelectedTaskId(null);
    setIsAddModalOpen(false);
    setIsInspectionFormOpen(false);
    setIsInspectionListOpen(false);
    setIsPmListOpen(false);
    setFrequencyFilter('All Frequencies');
    setMachineFilter('All Machines');
    setStatusFilter('All Status');
  };

  const handleResetFilters = () => {
    setMachineFilter('All Machines');
    setEngineerFilter('All Engineers');
    setFrequencyFilter('All Frequencies');
    setStatusFilter('All Status');
  };

  // Build Calendar Grid Cells
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const calendarDays = [];

  for (let i = 0; i < firstDayOfMonth; i++) {
    calendarDays.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    calendarDays.push(d);
  }

  const getTasksForDay = (day) => {
    if (!day) return [];
    const mm = String(currentMonth + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const dateStr = `${currentYear}-${mm}-${dd}`;
    if (isInspectionTab) {
      return filteredTasks.filter((t) => t.scheduledDueDate === dateStr);
    }
    return filteredTasks.filter((t) => t.scheduledDate === dateStr);
  };

  // Clicking a chip:
  // - Inspection tabs (Daily / Weekly / Monthly) -> opens Machine Inspection Checksheet for that task
  // - PM tabs (Quarterly / Half-Yearly / Yearly):
  //   - Technician -> opens PM Checksheet
  //   - Admin / Engineer -> opens PM Details modal (Admin read-only, Engineer can manage)
  const handleChipClick = (task) => {
    if (isInspectionTab) {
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
      return;
    }

    if (isTechnician) {
      navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(task.pmId)}`);
      return;
    }

    setSelectedTaskId(task.pmId);
    setIsEditingSchedule(false);
    setScheduleError('');
    setEditScheduleForm({
      scheduledDate: task.scheduledDate,
      scheduledTime: task.scheduledTime || '10:00',
      frequency: frequencyOptions.includes(task.frequency)
        ? task.frequency
        : frequencyOptions[0],
      engineer: isLoggedInEngineer ? loggedInEngineerName : task.engineer || '',
      assignedTechnician: task.assignedTechnician || 'Suresh Nair',
      notes: task.notes || '',
    });
  };

  const handleAddPmSubmit = (e) => {
    e.preventDefault();
    if (!isPmTab || !isEngineer) return;
    if (!formData.scheduledDate || !formData.machineId || !formData.assignedTechnician) {
      setScheduleError('Please select Scheduled Date, Machine, and Technician.');
      return;
    }
    if (!frequencyOptions.includes(formData.frequency)) {
      setScheduleError('PM frequency must be Quarterly, Half-Yearly, or Yearly.');
      return;
    }

    const selectedMachine =
      machineOptions.find((m) => m.id === formData.machineId) || machineOptions[0];
    const maxNum = pmTasks.reduce((max, t) => {
      const n = Number(String(t.pmId).split('-').pop());
      return Number.isNaN(n) ? max : Math.max(max, n);
    }, 410);
    const nextNumber = maxNum + 1;

    const resolvedEngineerName = isLoggedInEngineer
      ? loggedInEngineerName
      : formData.engineer;
    const resolvedEngineerObj = engineerOptions.find(
      (eng) => eng.name === resolvedEngineerName
    );

    const resolvedTechObj = technicianOptions.find(
      (tech) =>
        tech.name.toLowerCase() ===
        String(formData.assignedTechnician || '').trim().toLowerCase()
    );

    const newTask = {
      pmId: `PM-2026-${nextNumber}`,
      machineId: selectedMachine.id,
      machineName: selectedMachine.name,
      line: selectedMachine.line,
      frequency: formData.frequency,
      scheduledDate: formData.scheduledDate,
      scheduledTime: formData.scheduledTime,
      engineer: resolvedEngineerName,
      engineerId: isLoggedInEngineer
        ? loggedInEngineerId
        : resolvedEngineerObj?.id || null,
      assignedTechnician: formData.assignedTechnician,
      assignedTechnicianId: resolvedTechObj?.id || null,
      assignedTechnicianCode: resolvedTechObj?.employeeCode || '',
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
        route: '/pm/calendar',
      });
      return;
    }
    setScheduleError('');
    notify({
      type: 'success',
      title: 'PM Scheduled',
      message: `${newTask.pmId} (${newTask.machineId} • ${newTask.frequency}) scheduled for ${newTask.scheduledDate}.`,
      roles: ['Engineer', 'Technician'],
      route: '/pm/calendar',
    });

    // Switch to Preventive Maintenance module tab, clear stale filters,
    // and jump calendar view to the newly added PM date's month/year
    setActiveModuleTab('pm');
    setFrequencyFilter('All Frequencies');
    setMachineFilter('All Machines');
    setEngineerFilter('All Engineers');
    setStatusFilter('All Status');

    const [yr, mo] = formData.scheduledDate.split('-').map(Number);
    if (yr && mo) {
      setCurrentYear(yr);
      setCurrentMonth(mo - 1);
    }

    setFormData(initialFormState);
    setIsAddModalOpen(false);
  };

  const handleSaveScheduleEdit = (e) => {
    e.preventDefault();
    if (!isEngineer || !selectedTask) return;
    if (!frequencyOptions.includes(editScheduleForm.frequency)) {
      setScheduleError('PM frequency must be Quarterly, Half-Yearly, or Yearly.');
      return;
    }

    const resolvedEngineerName = isLoggedInEngineer
      ? loggedInEngineerName
      : editScheduleForm.engineer;
    const resolvedEngineerObj = engineerOptions.find(
      (eng) => eng.name === resolvedEngineerName
    );

    const resolvedTechObj = technicianOptions.find(
      (tech) =>
        tech.name.toLowerCase() ===
        String(editScheduleForm.assignedTechnician || '').trim().toLowerCase()
    );

    const result = updatePmTask(selectedTask.pmId, {
      scheduledDate: editScheduleForm.scheduledDate,
      scheduledTime: editScheduleForm.scheduledTime,
      frequency: editScheduleForm.frequency,
      engineer: resolvedEngineerName,
      engineerId: isLoggedInEngineer
        ? loggedInEngineerId
        : resolvedEngineerObj?.id || null,
      assignedTechnician: editScheduleForm.assignedTechnician,
      assignedTechnicianId: resolvedTechObj?.id || null,
      assignedTechnicianCode: resolvedTechObj?.employeeCode || '',
      notes: editScheduleForm.notes.trim(),
    });
    if (result && !result.ok) {
      setScheduleError(result.error || 'Unable to update PM schedule.');
      notify({
        type: 'error',
        title: 'PM Update Failed',
        message: result.error || 'Unable to update PM schedule.',
        route: '/pm/calendar',
      });
      return;
    }
    setScheduleError('');
    setActiveModuleTab('pm');
    setFrequencyFilter('All Frequencies');
    const [yr, mo] = String(editScheduleForm.scheduledDate || '')
      .split('-')
      .map(Number);
    if (yr && mo) {
      setCurrentYear(yr);
      setCurrentMonth(mo - 1);
    }
    notify({
      type: 'success',
      title: 'PM Schedule Updated',
      message: `${selectedTask.pmId} schedule updated for ${editScheduleForm.scheduledDate}.`,
      roles: ['Engineer', 'Technician'],
      route: '/pm/calendar',
    });
    setIsEditingSchedule(false);
  };

  return (
    <div className="space-y-5">
      {/* Two Module Tabs: Machine Inspection & Preventive Maintenance */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-3 sm:p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              canViewInspection && {
                id: 'inspection',
                label: 'Machine Inspection',
                count: roleScopedInspectionTasks.length,
              },
              canViewPm && {
                id: 'pm',
                label: 'Preventive Maintenance',
                count: roleScopedPmTasks.length,
              },
            ]
              .filter(Boolean)
              .map((tab) => {
                const isActive = activeModuleTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleModuleTabChange(tab.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${isActive
                      ? 'bg-[#0b57d0] text-white shadow-[0_4px_12px_rgba(11,87,208,0.22)]'
                      : 'bg-[#f3f6fb] text-[#475569] hover:bg-[#e8effa] hover:text-[#0b57d0]'
                      }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-[#334155]'
                        }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f1f5f9] text-[#475569] text-[11px] font-bold">
                <Lock className="w-3 h-3" />
                Read-only view
              </span>
            )}

            {isTechnician && !isLoggedInTechnician && (
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-bold text-[#64748b] uppercase">
                  Technician:
                </label>
                <select
                  value={selectedTechnician}
                  onChange={(e) => handleTechnicianChange(e.target.value)}
                  className="h-8 px-2.5 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
                >
                  {technicianOptions.map((tech) => (
                    <option key={tech.name} value={tech.name}>
                      {tech.name}
                      {tech.employeeCode ? ` (${tech.employeeCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                isInspectionTab
                  ? 'bg-[#eef4ff] text-[#0b57d0]'
                  : 'bg-[#e8f8ef] text-[#15803d]'
              }`}
            >
              {isInspectionTab
                ? 'Machine Inspection Schedules (Daily / Weekly / Monthly)'
                : 'Preventive Maintenance Schedules (Quarterly / Half-Yearly / Yearly)'}
            </span>
          </div>
        </div>
      </section>

      {/* Filters & Add PM Action Bar */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${isInspectionTab || isTechnician ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
              } gap-3.5 flex-1`}
          >
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Machine
              </label>
              <select
                value={machineFilter}
                onChange={(e) => setMachineFilter(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {['All Machines', ...availableMachineIds].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {!isInspectionTab && !isTechnician && (
              <div>
                <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                  Assigned Engineer
                </label>
                <select
                  value={engineerFilter}
                  onChange={(e) => setEngineerFilter(e.target.value)}
                  className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
                >
                  {['All Engineers', ...engineerFilterOptions].map((eng) => (
                    <option key={eng} value={eng}>
                      {eng}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                {isInspectionTab ? 'Inspection Frequency' : 'PM Frequency'}
              </label>
              <select
                value={frequencyFilter}
                onChange={(e) => setFrequencyFilter(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {availableFrequencyOptions.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                {isInspectionTab ? 'Inspection Status' : 'PM Status'}
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {availableStatusOptions.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0b57d0] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            {isInspectionTab && canManageInspectionSchedules && (
              <>
                <button
                  type="button"
                  onClick={() => setIsInspectionListOpen(true)}
                  className="h-10 px-4 rounded-xl bg-[#eef4ff] hover:bg-[#dbeafe] text-[#0b57d0] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>Manage Schedules ({inspectionSchedules.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsInspectionFormOpen(true)}
                  className="h-10 px-4 rounded-xl bg-[#0b57d0] hover:bg-[#0842a0] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(11,87,208,0.22)] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Inspection</span>
                </button>
              </>
            )}

            {isPmTab && isEngineer && (
              <>
                <button
                  type="button"
                  onClick={() => setIsPmListOpen(true)}
                  className="h-10 px-4 rounded-xl bg-[#eef4ff] hover:bg-[#dbeafe] text-[#0b57d0] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>Manage Schedules ({roleScopedPmTasks.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScheduleError('');
                    setFormData({
                      ...initialFormState,
                      machineId: machineOptions[0]?.id || 'IMM-01',
                      frequency:
                        isPmTab && frequencyOptions.includes(frequencyFilter)
                          ? frequencyFilter
                          : 'Quarterly',
                      engineer: isLoggedInEngineer
                        ? loggedInEngineerName
                        : engineerOptions[0]?.name || '',
                    });
                    setIsAddModalOpen(true);
                  }}
                  className="h-10 px-4 rounded-xl bg-[#0b57d0] hover:bg-[#0842a0] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(11,87,208,0.22)] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add PM</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Monthly Calendar View */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-extrabold text-[#0f172a]">
              {monthNames[currentMonth]} {currentYear}
            </h3>
            <p className="text-xs font-medium text-[#64748b] mt-0.5">
              {isInspectionTab
                ? `Showing ${filteredTasks.length} ${frequencyFilter === 'All Frequencies' ? '' : `${frequencyFilter} `}Machine Inspection task${filteredTasks.length === 1 ? '' : 's'} — click a chip to open its Machine Inspection Checksheet`
                : isTechnician
                  ? `Showing ${filteredTasks.length} ${frequencyFilter === 'All Frequencies' ? '' : `${frequencyFilter} `}PM task${filteredTasks.length === 1 ? '' : 's'} assigned to ${effectiveTechnicianName} — click a chip to open its digital PM Checklist`
                  : isAdmin
                    ? `Read-only view of ${filteredTasks.length} ${frequencyFilter === 'All Frequencies' ? '' : `${frequencyFilter} `}scheduled PM task${filteredTasks.length === 1 ? '' : 's'} — click any chip to view details`
                    : `Showing ${filteredTasks.length} ${frequencyFilter === 'All Frequencies' ? '' : `${frequencyFilter} `}scheduled PM task${filteredTasks.length === 1 ? '' : 's'} — click any chip to view or manage schedule`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden md:flex items-center gap-3 mr-2 text-xs font-semibold text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#0b57d0]" /> Scheduled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#ea580c]" /> In Progress
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#dc2626]" /> Failed / Admin Review
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#16a34a]" /> Completed / Closed
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-2 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] transition-colors cursor-pointer"
                aria-label="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="px-3.5 py-1.5 rounded-xl bg-[#0b57d0] text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-2 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] transition-colors cursor-pointer"
                aria-label="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-7 gap-2 mb-2">
            {weekDays.map((day) => (
              <div
                key={day}
                className="text-center text-[11px] font-bold text-[#64748b] uppercase tracking-wider py-1.5"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((day, idx) => {
              const dayTasks = getTasksForDay(day);
              const today = new Date();
              const isToday =
                currentYear === today.getFullYear() &&
                currentMonth === today.getMonth() &&
                day === today.getDate();

              if (!day) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-24 sm:min-h-28 rounded-xl bg-[#f8fafc]/50 border border-transparent"
                  />
                );
              }

              return (
                <div
                  key={day}
                  className={`min-h-24 sm:min-h-28 rounded-xl p-2 border transition-all flex flex-col justify-between ${isToday
                    ? 'bg-[#f4f8ff] border-[#0b57d0] shadow-[0_2px_10px_rgba(11,87,208,0.08)]'
                    : 'bg-white border-[#edf1f7] hover:border-[#cbd5e1]'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center ${isToday ? 'bg-[#0b57d0] text-white' : 'text-[#334155]'
                        }`}
                    >
                      {day}
                    </span>
                    {isToday && (
                      <span className="text-[10px] font-extrabold text-[#0b57d0] uppercase hidden sm:inline">
                        Today
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 mt-1.5">
                    {dayTasks.map((task) => {
                      const chipKey = isInspectionTab ? task.taskId : task.pmId;
                      const chipTitle = isInspectionTab
                        ? `${task.taskId}: ${task.machineName || task.machineId} • Tech: ${task.technicianName || 'Unassigned'} (${task.frequency} - ${task.status})`
                        : `${task.pmId}: ${task.machineName} • Tech: ${task.assignedTechnician} (${task.frequency} - ${task.status})`;
                      return (
                        <button
                          key={chipKey}
                          type="button"
                          onClick={() => handleChipClick(task)}
                          title={chipTitle}
                          className={`w-full text-left px-2 py-1 rounded-lg text-[10.5px] font-bold truncate flex items-center gap-1.5 transition-transform hover:scale-[1.02] cursor-pointer ${statusBadgeStyle(
                            task.status
                          )}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotStyle(
                              task.status
                            )}`}
                          />
                          <span className="truncate">
                            {task.machineId}
                            {!isInspectionTab && task.scheduledTime
                              ? ` (${task.scheduledTime})`
                              : ''}{' '}
                            • {task.frequency}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Modal 1: Add PM Schedule (Preventive Maintenance tab & Engineer only) */}
      <Modal
        isOpen={isPmTab && isEngineer && isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Schedule New Preventive Maintenance"
        subtitle="Select machine, PM date, frequency, and assign a Technician"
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
                  setFormData((prev) => ({ ...prev, scheduledDate: e.target.value }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]"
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
                  setFormData((prev) => ({ ...prev, scheduledTime: e.target.value }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
          </div>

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
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
            >
              {machineOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.name} ({m.line})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                PM Frequency *
              </label>
              <select
                value={formData.frequency}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, frequency: e.target.value }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {frequencyOptions.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Assign Technician *
              </label>
              <select
                required
                value={formData.assignedTechnician}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    assignedTechnician: e.target.value,
                  }))
                }
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {technicianOptions.map((tech) => (
                  <option key={tech.name} value={tech.name}>
                    {tech.name}
                    {tech.employeeCode ? ` (${tech.employeeCode})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Assign Engineer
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
                  className="w-full h-10 px-3 bg-[#f1f5f9] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#475569] cursor-not-allowed"
                />
                <p className="mt-1 text-[11px] font-medium text-[#64748b]">
                  Auto-assigned to logged-in Engineer.
                </p>
              </>
            ) : (
              <>
                <select
                  value={formData.engineer}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      engineer: e.target.value,
                    }))
                  }
                  disabled={isLoadingEngineers && engineerOptions.length === 0}
                  className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
                >
                  <option value="">
                    {isLoadingEngineers ? 'Loading Engineers...' : 'Select Engineer'}
                  </option>
                  {engineerOptions.map((eng) => (
                    <option key={eng.name} value={eng.name}>
                      {eng.name}
                      {eng.employeeCode ? ` (${eng.employeeCode})` : ''}
                    </option>
                  ))}
                </select>
                {engineerLoadNote && (
                  <p className="mt-1 text-[11px] font-medium text-[#64748b]">
                    {engineerLoadNote}
                  </p>
                )}
              </>
            )}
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
              className="w-full p-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-medium text-[#0f172a] placeholder-[#94a3b8] focus:outline-none focus:border-[#0b57d0] resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#475569] text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-[#0b57d0] hover:bg-[#0842a0] text-white text-xs font-bold shadow-[0_4px_12px_rgba(11,87,208,0.22)] transition-all cursor-pointer"
            >
              Save PM Schedule
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: PM Schedule Details (Admin read-only / Engineer manage) */}
      <Modal
        isOpen={Boolean(selectedTask) && !isTechnician}
        onClose={() => {
          setSelectedTaskId(null);
          setIsEditingSchedule(false);
        }}
        headerContent={
          selectedTask && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0b57d0] text-xs font-extrabold">
                {selectedTask.pmId}
              </span>
              <StatusBadge
                status={selectedTask.status}
                variant={CHECKLIST_STATUS_VARIANTS[selectedTask.status] || 'blue'}
                showDot
              />
              {isAdmin && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f1f5f9] text-[#475569] text-[10.5px] font-bold">
                  <Lock className="w-3 h-3" /> Read-only
                </span>
              )}
            </div>
          )
        }
      >
        {selectedTask &&
          (!isEditingSchedule ? (
            <div className="p-6 space-y-4 text-xs">
              <div>
                <p className="text-[#64748b] font-medium">Machine</p>
                <h4 className="text-base font-extrabold text-[#0f172a] mt-0.5">
                  {selectedTask.machineId} — {selectedTask.machineName}
                </h4>
                <p className="text-[#64748b] mt-0.5">{selectedTask.line}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
                <div>
                  <p className="text-[#64748b]">Scheduled Date &amp; Time</p>
                  <p className="font-bold text-[#0f172a] mt-0.5">
                    {selectedTask.scheduledDate} • {selectedTask.scheduledTime || '10:00'}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748b]">PM Frequency</p>
                  <p className="font-bold text-[#0b57d0] mt-0.5">
                    {selectedTask.frequency}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748b]">Assigned Engineer</p>
                  <p className="font-bold text-[#0f172a] mt-0.5">
                    {selectedTask.engineer}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748b]">Assigned Technician</p>
                  <p className="font-bold text-[#0f172a] mt-0.5">
                    {selectedTask.assignedTechnician}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-[#64748b]">Notes</p>
                  <p className="font-medium text-[#334155] mt-0.5">
                    {selectedTask.notes || 'No notes recorded.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
                {isEngineer &&
                  (selectedTask.status === 'Scheduled' ||
                    selectedTask.status === 'In Progress' ||
                    selectedTask.status === 'Draft') && (
                    <button
                      type="button"
                      onClick={() => setIsEditingSchedule(true)}
                      className="px-4 py-2 rounded-xl bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Manage Schedule</span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => {
                    const id = selectedTask.pmId;
                    setSelectedTaskId(null);
                    navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(id)}`);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>
                    {isAdminRole &&
                      (selectedTask.status === 'Pending Admin Approval' ||
                        selectedTask.status === 'Failed / Pending Admin Review')
                      ? 'Approve & Close PM'
                      : !isAdminRole &&
                        isEngineer &&
                        selectedTask.status === 'Submitted for Engineer Review'
                        ? 'Review PM Checksheet'
                        : 'Open PM Checksheet'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTaskId(null)}
                  className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveScheduleEdit} className="p-6 space-y-4 text-xs">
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
                    value={editScheduleForm.scheduledDate}
                    onChange={(e) =>
                      setEditScheduleForm((prev) => ({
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
                    value={editScheduleForm.scheduledTime}
                    onChange={(e) =>
                      setEditScheduleForm((prev) => ({
                        ...prev,
                        scheduledTime: e.target.value,
                      }))
                    }
                    className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-[#334155] mb-1.5">
                    PM Frequency *
                  </label>
                  <select
                    value={editScheduleForm.frequency}
                    onChange={(e) =>
                      setEditScheduleForm((prev) => ({
                        ...prev,
                        frequency: e.target.value,
                      }))
                    }
                    className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
                  >
                    {frequencyOptions.map((freq) => (
                      <option key={freq} value={freq}>
                        {freq}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1.5">
                    Assigned Technician *
                  </label>
                  <select
                    value={editScheduleForm.assignedTechnician}
                    onChange={(e) =>
                      setEditScheduleForm((prev) => ({
                        ...prev,
                        assignedTechnician: e.target.value,
                      }))
                    }
                    className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
                  >
                    {technicianOptions.map((tech) => (
                      <option key={tech.name} value={tech.name}>
                        {tech.name}
                        {tech.employeeCode ? ` (${tech.employeeCode})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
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
                      className="w-full h-10 px-3 bg-[#f1f5f9] border border-[#d6deeb] rounded-xl font-bold text-[#475569] cursor-not-allowed"
                    />
                    <p className="mt-1 text-[11px] font-medium text-[#64748b]">
                      Auto-assigned to logged-in Engineer.
                    </p>
                  </>
                ) : (
                  <>
                    <select
                      value={editScheduleForm.engineer}
                      onChange={(e) =>
                        setEditScheduleForm((prev) => ({
                          ...prev,
                          engineer: e.target.value,
                        }))
                      }
                      disabled={isLoadingEngineers && engineerOptions.length === 0}
                      className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a]"
                    >
                      <option value="">
                        {isLoadingEngineers ? 'Loading Engineers...' : 'Select Engineer'}
                      </option>
                      {engineerOptions.map((eng) => (
                        <option key={eng.name} value={eng.name}>
                          {eng.name}
                          {eng.employeeCode ? ` (${eng.employeeCode})` : ''}
                        </option>
                      ))}
                    </select>
                    {engineerLoadNote && (
                      <p className="mt-1 text-[11px] font-medium text-[#64748b]">
                        {engineerLoadNote}
                      </p>
                    )}
                  </>
                )}
              </div>

              <div>
                <label className="block font-bold text-[#334155] mb-1.5">Notes</label>
                <textarea
                  rows={2}
                  value={editScheduleForm.notes}
                  onChange={(e) =>
                    setEditScheduleForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  className="w-full p-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
                <button
                  type="button"
                  onClick={() => setIsEditingSchedule(false)}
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
          ))}
      </Modal>

      {isInspectionTab && canViewInspection && (
        <InspectionScheduleManager
          isFormOpen={isInspectionFormOpen}
          onCloseForm={() => setIsInspectionFormOpen(false)}
          isListOpen={isInspectionListOpen}
          onCloseList={() => setIsInspectionListOpen(false)}
          onOpenCreateForm={() => setIsInspectionFormOpen(true)}
          onScheduleSaved={(schedule) => {
            const [yr, mo] = String(schedule?.startDate || '')
              .split('-')
              .map(Number);
            if (yr && mo) {
              setCurrentYear(yr);
              setCurrentMonth(mo - 1);
            }
          }}
        />
      )}

      {isPmTab && canViewPm && (
        <PMScheduleManagerModal
          isOpen={isPmListOpen}
          onClose={() => setIsPmListOpen(false)}
          pmTasks={roleScopedPmTasks}
          canSchedulePm={isEngineer}
          onOpenAddPm={() => {
            setScheduleError('');
            setFormData({
              ...initialFormState,
              machineId: machineOptions[0]?.id || 'IMM-01',
              frequency:
                isPmTab && frequencyOptions.includes(frequencyFilter)
                  ? frequencyFilter
                  : 'Quarterly',
              engineer: isLoggedInEngineer
                ? loggedInEngineerName
                : engineerOptions[0]?.name || '',
            });
            setIsAddModalOpen(true);
          }}
          onEditPmTask={(task) => {
            setSelectedTaskId(task.pmId);
            setIsEditingSchedule(true);
            setScheduleError('');
            setEditScheduleForm({
              scheduledDate: task.scheduledDate,
              scheduledTime: task.scheduledTime || '10:00',
              frequency: frequencyOptions.includes(task.frequency)
                ? task.frequency
                : frequencyOptions[0],
              engineer: isLoggedInEngineer
                ? loggedInEngineerName
                : task.engineer || '',
              assignedTechnician: task.assignedTechnician || 'Suresh Nair',
              notes: task.notes || '',
            });
          }}
          onOpenPmChecksheet={(pmId) =>
            navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(pmId)}`)
          }
        />
      )}
    </div>
  );
};

export default PMCalendar;
