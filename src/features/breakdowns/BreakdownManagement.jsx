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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useBreakdowns } from '../../context/BreakdownContext';
import { useMachines } from '../../context/MachineContext';
import { useNotifications } from '../../context/NotificationContext';
import { getUsers } from '../users/userService';
import BreakdownCallSlip from './BreakdownCallSlip';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import SearchInput from '../../components/common/SearchInput';
import TablePagination from '../../components/common/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import {
  BREAKDOWN_STATUSES,
  BREAKDOWN_STATUS_VARIANTS,
  MACHINE_CATALOG,
  ENGINEER_OPTIONS,
  PRIORITY_OPTIONS,
  calculateDowntimeMinutes,
  formatDowntime,
  formatDateTimeDisplay,
  getEffectiveBreakdownCategory,
} from './breakdownData';
import { RCA_STATUS_VARIANTS } from './rcaData';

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
    addBreakdown,
    updateBreakdown,
    deleteBreakdown,
    getRcaByBreakdownId,
    getNextBreakdownId,
  } = useBreakdowns();
  const { machines } = useMachines();
  const { activeRole, user, hasPermission } = useAuth();
  const { notify } = useNotifications();

  // Shared machine catalog from MachineContext (falls back to static MACHINE_CATALOG if empty)
  const machineCatalog = machines.length > 0 ? machines : MACHINE_CATALOG;
  const machineById = machineCatalog.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {});

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [priorityFilter, setPriorityFilter] = useState('All Priorities');
  const [selectedDate, setSelectedDate] = useState('');

  // Modals State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [callSlipMode, setCallSlipMode] = useState('create');
  const [editingBreakdownId, setEditingBreakdownId] = useState(null);
  const [deletingBreakdown, setDeletingBreakdown] = useState(null);
  const [selectedBreakdownId, setSelectedBreakdownId] = useState(null);

  // Breakdown Call Slip Form State
  const [reportForm, setReportForm] = useState(() => {
    const { breakdownDate, startTimeOnly } = getCurrentDateTimeInputs();
    const first = MACHINE_CATALOG[0];
    return {
      id: '',
      machineId: first.id,
      machineName: first.name,
      machineNameNo: `${first.id} — ${first.name}`,
      date: breakdownDate,
      time: startTimeOnly,
      problemDescription: '',
      correctiveAction: '',
      handoverDateTime: '',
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
    if (!canCreateBreakdown) return undefined;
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
  }, [canCreateBreakdown]);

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
    const matchesStatus =
      statusFilter === 'All Status' || item.status === statusFilter;
    const matchesPriority =
      priorityFilter === 'All Priorities' || item.priority === priorityFilter;
    const matchesDate = !selectedDate || item.breakdownDate === selectedDate;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [
        item.breakdownId,
        item.machineId,
        machineMeta?.name || item.machineName,
        machineMeta?.model,
        machineMeta?.serialNo,
        item.category,
        item.problemDescription,
        item.reportedBy,
        item.assignedEngineer,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return matchesStatus && matchesPriority && matchesDate && matchesSearch;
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
    `${activeRole}|${searchQuery}|${statusFilter}|${priorityFilter}|${selectedDate}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All Status');
    setPriorityFilter('All Priorities');
    setSelectedDate('');
  };

  const buildFormFromBreakdown = (item, overrides = {}) => {
    const startParts = String(
      item.startTime || item.breakdownStartTime || ''
    ).split('T');
    const { breakdownDate, startTimeOnly } = getCurrentDateTimeInputs();
    const resolvedMachineId =
      item.machineId || machineCatalog[0]?.id || MACHINE_CATALOG[0].id;
    const resolvedMachineName =
      item.machineName ||
      machineById[resolvedMachineId]?.name ||
      MACHINE_CATALOG[0].name;

    return {
      id: item.id || item.breakdownId,
      machineId: resolvedMachineId,
      machineName: resolvedMachineName,
      machineNameNo:
        item.machineNameNo || `${resolvedMachineId} — ${resolvedMachineName}`,
      date: item.date || item.breakdownDate || startParts[0] || breakdownDate,
      time: item.time || startParts[1]?.slice(0, 5) || startTimeOnly,
      problemDescription: item.problemDescription || '',
      correctiveAction: item.correctiveAction || '',
      handoverDateTime: item.handoverDateTime || '',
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
    const firstMachine = machineCatalog[0] || MACHINE_CATALOG[0];
    const srSuffix = firstMachine.machineSrNo
      ? ` (SR No: ${firstMachine.machineSrNo})`
      : '';
    const defaultComplainBy =
      user?.fullName || user?.name || activeRole || '';
    setCallSlipMode('create');
    setEditingBreakdownId(null);
    setReportForm({
      id: getNextBreakdownId(),
      machineId: firstMachine.id,
      machineName: firstMachine.name,
      machineNameNo: `${firstMachine.id} — ${firstMachine.name}${srSuffix}`,
      date: breakdownDate,
      time: startTimeOnly,
      problemDescription: '',
      correctiveAction: '',
      handoverDateTime: '',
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
    setCallSlipMode('engineer_update');
    setEditingBreakdownId(item.breakdownId);
    setReportForm(
      buildFormFromBreakdown(item, {
        handoverDateTime:
          item.handoverDateTime || `${breakdownDate}T${startTimeOnly}`,
        maintenanceInchargeSig:
          item.maintenanceInchargeSig || currentUserName,
      })
    );
    setIsReportModalOpen(true);
  };

  // Step 3: Production Engineer (or Admin) opens Breakdown Call Slip for final sign-off
  const handleOpenProdSignoff = (item) => {
    if (!isProductionEngineerRole && !isAdmin) return;
    const currentUserName = user?.fullName || user?.name || '';
    setCallSlipMode('prod_signoff');
    setEditingBreakdownId(item.breakdownId);
    setReportForm(
      buildFormFromBreakdown(item, {
        productionInchargeSig:
          item.productionInchargeSig || currentUserName,
      })
    );
    setIsReportModalOpen(true);
  };

  // Admin: Open Edit Breakdown Call Slip Modal
  const handleOpenEditBreakdown = (item) => {
    if (!isAdmin) return;
    setCallSlipMode('edit');
    setEditingBreakdownId(item.breakdownId);
    setReportForm(buildFormFromBreakdown(item));
    setIsReportModalOpen(true);
  };

  const handleCloseCallSlipModal = () => {
    setIsReportModalOpen(false);
    setEditingBreakdownId(null);
    setCallSlipMode('create');
  };

  const handleConfirmDeleteBreakdown = () => {
    if (!isAdmin || !deletingBreakdown) return;
    const removedId = deletingBreakdown.breakdownId;
    deleteBreakdown(removedId);
    setDeletingBreakdown(null);
    notify({
      type: 'info',
      title: 'Breakdown Deleted',
      message: `Breakdown ${removedId} has been removed.`,
      roles: ['Admin'],
      route: '/breakdowns',
    });
  };

  const handleReportSubmit = (e) => {
    e.preventDefault();
    const currentUserName = user?.fullName || user?.name || activeRole || 'User';

    // Step 2 Submit: Engineer Repair / Corrective Action Update
    if (callSlipMode === 'engineer_update' && editingBreakdownId) {
      if (!isEngineerRole) return;
      const targetItem = breakdowns.find(
        (b) => b.breakdownId === editingBreakdownId
      );
      if (!targetItem) return;
      const normalizedHandover = reportForm.handoverDateTime
        ? String(reportForm.handoverDateTime).trim().replace('T', ' ')
        : '';
      const startIso =
        targetItem.startTime || targetItem.breakdownStartTime || '';
      const liveMins = calculateDowntimeMinutes(startIso, null, nowMs);
      const nextCategory =
        liveMins !== null && liveMins > 30 ? 'Major' : targetItem.category;
      const resolvedAttendedBy =
        targetItem.attendedBy || currentUserName;

      updateBreakdown(editingBreakdownId, {
        correctiveAction: (reportForm.correctiveAction || '').trim(),
        handoverDateTime: normalizedHandover,
        maintenanceInchargeSig: (
          reportForm.maintenanceInchargeSig || ''
        ).trim(),
        attendedBy: resolvedAttendedBy,
        assignedEngineer: resolvedAttendedBy,
        category: nextCategory === 'Major' ? 'Major' : 'Minor',
        status: 'Pending Prod Eng Sign-off',
      });
      handleCloseCallSlipModal();
      notify({
        type: 'success',
        title: 'Engineer Update Submitted',
        message: `${editingBreakdownId} sent for Production Engineer sign-off.`,
        roles: ['Production Engineer', 'Admin'],
        route: '/breakdowns',
      });
      return;
    }

    // Step 3 Submit: Production Engineer Final Sign-Off
    if (callSlipMode === 'prod_signoff' && editingBreakdownId) {
      if (!isProductionEngineerRole && !isAdmin) return;
      const targetItem = breakdowns.find(
        (b) => b.breakdownId === editingBreakdownId
      );
      if (!targetItem) return;
      const { breakdownDate, startTimeOnly } = getCurrentDateTimeInputs();
      const signoffTs = `${breakdownDate} ${startTimeOnly}`;
      const finalHandover = targetItem.handoverDateTime || signoffTs;
      const startIso =
        targetItem.startTime || targetItem.breakdownStartTime || '';
      const liveElapsedMins = calculateDowntimeMinutes(startIso, null, nowMs);
      const handoverMins = calculateDowntimeMinutes(startIso, finalHandover);
      const effectiveMins = Math.max(
        liveElapsedMins ?? 0,
        handoverMins ?? 0
      );
      const isMajor = effectiveMins > 30;
      const linkedRca = getRcaByBreakdownId(editingBreakdownId);
      const nextStatus = isMajor
        ? linkedRca
          ? 'Pending Admin Approval'
          : 'Pending RCA'
        : 'Resolved';
      const resolvedEndTs = isMajor ? finalHandover : signoffTs;

      updateBreakdown(editingBreakdownId, {
        productionInchargeSig: (
          reportForm.productionInchargeSig || ''
        ).trim(),
        handoverDateTime: targetItem.handoverDateTime || resolvedEndTs,
        actualRepairCompletionTime: isMajor ? '' : resolvedEndTs,
        category: isMajor ? 'Major' : 'Minor',
        status: nextStatus,
      });
      handleCloseCallSlipModal();
      notify({
        type: 'success',
        title: isMajor
          ? 'Production Sign-Off Saved (RCA Required)'
          : 'Breakdown Resolved',
        message: isMajor
          ? `${editingBreakdownId} signed off (> 30 mins). Pending Engineer RCA & Admin approval.`
          : `${editingBreakdownId} signed off and resolved within 30 minutes.`,
        roles: ['Engineer', 'Admin', 'Production Engineer'],
        route: '/breakdowns',
      });
      return;
    }

    if (!canCreateBreakdown && !(isAdmin && editingBreakdownId)) return;
    const machineObj =
      machineById[reportForm.machineId] ||
      machineCatalog[0] ||
      MACHINE_CATALOG[0];
    const slipDate = reportForm.date || getCurrentDateTimeInputs().breakdownDate;
    const slipTime = reportForm.time || getCurrentDateTimeInputs().startTimeOnly;
    const startIso = `${slipDate}T${slipTime}`;
    const attendedEngineer = String(reportForm.attendedBy || '').trim();
    const assignedEngineer = attendedEngineer || 'Unassigned';
    const machineNameNo =
      reportForm.machineNameNo || `${machineObj.id} — ${machineObj.name}`;

    // Admin Full Edit Submit
    if (callSlipMode === 'edit' && editingBreakdownId && isAdmin) {
      const normalizedHandover = reportForm.handoverDateTime
        ? String(reportForm.handoverDateTime).trim().replace('T', ' ')
        : '';
      const durationMins = calculateDowntimeMinutes(
        startIso,
        normalizedHandover || '',
        normalizedHandover ? null : nowMs
      );
      const computedCategory =
        durationMins !== null && durationMins > 30 ? 'Major' : 'Minor';

      updateBreakdown(editingBreakdownId, {
        machineId: machineObj.id,
        machineName: machineObj.name,
        machineNameNo,
        date: slipDate,
        time: slipTime,
        startTime: startIso,
        breakdownDate: slipDate,
        breakdownStartTime: startIso,
        actualRepairCompletionTime: normalizedHandover,
        handoverDateTime: normalizedHandover,
        category: computedCategory,
        problemDescription: (reportForm.problemDescription || '').trim(),
        correctiveAction: (reportForm.correctiveAction || '').trim(),
        complainBy: (reportForm.complainBy || '').trim(),
        attendedBy: attendedEngineer,
        productionInchargeSig: (reportForm.productionInchargeSig || '').trim(),
        maintenanceInchargeSig: (reportForm.maintenanceInchargeSig || '').trim(),
        assignedEngineer,
      });
      handleCloseCallSlipModal();
      notify({
        type: 'success',
        title: 'Breakdown Call Slip Updated',
        message: `${editingBreakdownId} has been updated.`,
        roles: ['Admin', 'Engineer'],
        route: '/breakdowns',
      });
      return;
    }

    // Step 1 Submit: Create New Breakdown Call Slip (Production Engineer & Admin)
    const initialElapsed = calculateDowntimeMinutes(startIso, '', nowMs);
    const computedCategory =
      initialElapsed !== null && initialElapsed > 30 ? 'Major' : 'Minor';
    const defaultReporter =
      (reportForm.complainBy || '').trim() || currentUserName;

    const nextId = reportForm.id || getNextBreakdownId();
    const newRecord = {
      id: nextId,
      breakdownId: nextId,
      machineId: machineObj.id,
      machineName: machineObj.name,
      machineNameNo,
      date: slipDate,
      time: slipTime,
      startTime: startIso,
      breakdownDate: slipDate,
      breakdownStartTime: startIso,
      actualRepairCompletionTime: '',
      category: computedCategory,
      problemDescription: (reportForm.problemDescription || '').trim(),
      complainBy: defaultReporter,
      attendedBy: attendedEngineer,
      correctiveAction: '',
      handoverDateTime: '',
      productionInchargeSig: '',
      maintenanceInchargeSig: '',
      assignedEngineer,
      status: 'Pending Engineer Update',
      rca: null,
      adminRemarks: '',
      closedBy: '',
      closedAt: '',
    };

    addBreakdown(newRecord);
    handleCloseCallSlipModal();
    notify({
      type: 'warning',
      title: 'Breakdown Call Slip Created',
      message: `${newRecord.breakdownId} created for ${newRecord.machineId} (${newRecord.category}).`,
      roles: ['Admin', 'Engineer', 'Production Engineer'],
      route: '/breakdowns',
    });
  };

  // Open Details Modal
  const handleOpenDetails = (item) => {
    setSelectedBreakdownId(item.breakdownId);
  };

  return (
    <div className="space-y-5">
      {/* Role Selector Bar */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-4 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#0f172a]">
            Breakdown Management Workflow
          </h2>
        </div>
      </section>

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
              {canAccessRca && (
                <button
                  type="button"
                  onClick={() => navigate('/breakdowns/rca')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white text-xs font-bold transition-all cursor-pointer"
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
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Report Breakdown</span>
                </button>
              )}
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search ID, machine, category, engineer..."
                className="w-full sm:w-64"
              />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {BREAKDOWN_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {['All Priorities', ...PRIORITY_OPTIONS].map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-[#0b57d0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  title="Filter by Breakdown Date"
                  className="h-9 pl-8 pr-3 bg-[#f3f6fb] hover:bg-[#edf2f9] focus:bg-white border border-[#d6deeb] focus:border-[#0b57d0] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none cursor-pointer"
                />
              </div>

              {(searchQuery ||
                statusFilter !== 'All Status' ||
                priorityFilter !== 'All Priorities' ||
                selectedDate) && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0b57d0] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                )}
            </div>

            <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0b57d0] text-xs font-bold">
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
                <th className="py-3.5 px-4 whitespace-nowrap">Assigned Engineer</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Downtime</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {paginatedBreakdowns.map((item) => {
                const machineMeta = machineById[item.machineId];
                const isFrozen =
                  item.status === 'Closed' || item.status === 'Resolved';
                const isLiveDowntime = !isFrozen;
                const frozenEnd =
                  item.status === 'Resolved'
                    ? item.actualRepairCompletionTime || item.handoverDateTime
                    : item.closedAt ||
                      item.handoverDateTime ||
                      item.actualRepairCompletionTime;
                const downtimeMins = calculateDowntimeMinutes(
                  item.startTime || item.breakdownStartTime,
                  isLiveDowntime ? null : frozenEnd,
                  isLiveDowntime ? nowMs : null
                );
                const effectiveCategory = getEffectiveBreakdownCategory(
                  item,
                  downtimeMins
                );
                const exceeds30 = downtimeMins !== null && downtimeMins > 30;
                const linkedRca = getRcaByBreakdownId(item.breakdownId);
                const isAwaitingEngineer =
                  item.status === 'Pending Engineer Update' ||
                  item.status === 'Reported' ||
                  item.status === 'Assigned' ||
                  item.status === 'Under Repair';
                const isAwaitingProdSignoff =
                  item.status === 'Pending Prod Eng Sign-off';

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
                    <td className="py-3.5 px-4 font-bold text-[#0b57d0] whitespace-nowrap">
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
                      {item.attendedBy || item.assignedEngineer || 'Unassigned'}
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
                          className={`text-[10.5px] font-bold ${
                            effectiveCategory === 'Major'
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
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={item.status}
                        variant={BREAKDOWN_STATUS_VARIANTS[item.status] || 'blue'}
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
                        isAwaitingProdSignoff && (
                          <button
                            type="button"
                            onClick={() => handleOpenProdSignoff(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fef3c7] hover:bg-[#d97706] text-[#b45309] hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Sign Off Slip</span>
                          </button>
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
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white text-xs font-bold transition-all cursor-pointer"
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

              {filteredBreakdowns.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#64748b]">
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
        maxWidth="max-w-5xl"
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
            ? 'Step 2 • Fill Corrective Action / Root Cause, Hand Over Date/Time & Maintenance Signature'
            : callSlipMode === 'prod_signoff'
              ? 'Step 3 • Verify repair details and confirm Production Incharge Signature'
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
            mode={callSlipMode}
            role={activeRole || ''}
          />

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9] print:hidden">
            <button
              type="button"
              onClick={handleCloseCallSlipModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] cursor-pointer"
            >
              {callSlipMode === 'engineer_update'
                ? 'Submit Repair Update'
                : callSlipMode === 'prod_signoff'
                  ? 'Confirm Production Sign-Off'
                  : callSlipMode === 'edit'
                    ? 'Save Call Slip Changes'
                    : 'Submit Breakdown Call Slip'}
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
            className="px-5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold cursor-pointer"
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
                ? selectedBreakdown.handoverDateTime ||
                  selectedBreakdown.actualRepairCompletionTime
                : selectedBreakdown.closedAt ||
                  selectedBreakdown.handoverDateTime ||
                  selectedBreakdown.actualRepairCompletionTime;
            const downtimeMins = calculateDowntimeMinutes(
              selectedBreakdown.startTime || selectedBreakdown.breakdownStartTime,
              isLiveDetail ? null : frozenDetailEnd,
              isLiveDetail ? nowMs : null
            );
            const effectiveDetailCategory = getEffectiveBreakdownCategory(
              selectedBreakdown,
              downtimeMins
            );
            const exceeds30 = downtimeMins !== null && downtimeMins > 30;
            const linkedRca = getRcaByBreakdownId(selectedBreakdown.breakdownId);
            const selectedMachineMeta = machineById[selectedBreakdown.machineId];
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
                {/* 1. Breakdown Summary (Single Source) */}
                <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] space-y-3.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                    <div>
                      <p className="text-[#64748b]">Breakdown ID</p>
                      <p className="font-bold text-[#0b57d0] mt-0.5">
                        {selectedBreakdown.breakdownId}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748b]">Machine Name / ID</p>
                      <p className="font-bold text-[#0f172a] mt-0.5">
                        {selectedBreakdown.machineId} — {selectedBreakdown.machineName}
                        {selectedMachineMeta?.machineSrNo
                          ? ` (SR No: ${selectedMachineMeta.machineSrNo})`
                          : ''}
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
                        className={`text-sm font-extrabold mt-0.5 ${
                          exceeds30 ? 'text-[#dc2626]' : 'text-[#0b57d0]'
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
                  className={`p-4 rounded-xl border space-y-3 ${
                    hasCallSlipUpdate
                      ? 'bg-[#f0fdf4] border-[#bbf7d0]'
                      : 'bg-[#f8fafc] border-[#edf1f7]'
                  }`}
                >
                  <h4
                    className={`font-extrabold flex items-center gap-1.5 ${
                      hasCallSlipUpdate ? 'text-[#15803d]' : 'text-[#0f172a]'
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
                      <div className="sm:col-span-3">
                        <p className="font-bold text-[#334155]">
                          Corrective Action / Root Cause
                        </p>
                        <p className="text-[#0f172a] mt-0.5 leading-relaxed">
                          {selectedBreakdown.correctiveAction || '—'}
                        </p>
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
                        <FileText className="w-4 h-4 text-[#0b57d0]" />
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold transition-colors cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold transition-colors cursor-pointer"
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
        onClose={() => setDeletingBreakdown(null)}
        title="Delete Breakdown Record"
        subtitle={deletingBreakdown ? `Breakdown: ${deletingBreakdown.breakdownId}` : ''}
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          <p className="text-[#334155] font-medium leading-relaxed">
            Are you sure you want to delete breakdown{' '}
            <strong className="text-[#0f172a]">{deletingBreakdown?.breakdownId}</strong>{' '}
            for <strong className="text-[#0b57d0]">{deletingBreakdown?.machineId}</strong>? Any linked RCA draft/report will also be removed.
          </p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setDeletingBreakdown(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteBreakdown}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Breakdown</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default BreakdownManagement;
