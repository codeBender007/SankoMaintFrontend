import { useState, useEffect } from 'react';
import {
  Plus,
  Eye,
  Calendar,
  RotateCcw,
  Wrench,
  Loader2,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useAssets } from '../../../context/AssetContext';
import { useNotifications } from '../../../context/NotificationContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  BREAKDOWN_STATUSES,
  BREAKDOWN_STATUS_VARIANTS,
  PRIORITY_VARIANTS,
  ENGINEER_OPTIONS,
  PRIORITY_OPTIONS,
  calculateDowntimeMinutes,
  formatDowntime,
  formatDateTimeDisplay,
} from '../../breakdowns/breakdownData';
import { MOULD_BREAKDOWN_CATEGORIES, PRODUCTION_IMPACT_OPTIONS } from '../assetData';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const MouldBreakdownPage = () => {
  const { user, hasPermission } = useAuth();
  const {
    moulds,
    machines,
    mouldBreakdowns,
    mouldRCAs,
    getNextMouldBreakdownId,
    addMouldBreakdown,
    updateMouldBreakdown,
  } = useAssets();

  // RBAC permission checks (strictly permission-based, no hardcoded role names)
  const canReportBreakdown = hasPermission('breakdowns.report');
  const canAssignEngineer =
    hasPermission('breakdowns.assign_engineer') || hasPermission('breakdowns.close');
  const canUpdateRepair =
    hasPermission('breakdowns.submit_rca') || hasPermission('machines.edit');
  const canCloseBreakdown = hasPermission('breakdowns.close');

  const mouldById = moulds.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {});

  const machineById = machines.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {});

  // Loading & Notification State
  const [isLoading, setIsLoading] = useState(true);
  const { notify } = useNotifications();

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [severityFilter, setSeverityFilter] = useState('All Severities');
  const [engineerFilter, setEngineerFilter] = useState('All Engineers');
  const [selectedDate, setSelectedDate] = useState('');

  // Modals
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [selectedBreakdownId, setSelectedBreakdownId] = useState(null);
  const [repairUpdateId, setRepairUpdateId] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  // Report Form State
  const [reportForm, setReportForm] = useState({
    mouldId: moulds[0]?.id || '',
    breakdownDate: new Date().toISOString().slice(0, 10),
    startTimeOnly: '09:00',
    category: MOULD_BREAKDOWN_CATEGORIES[0],
    failureSymptoms: '',
    severity: 'High',
    productionImpact: PRODUCTION_IMPACT_OPTIONS[0],
    machineId: '',
    problemDescription: '',
    initialRemarks: '',
  });
  const [reportError, setReportError] = useState('');

  // Repair Update Form State (Engineer)
  const [repairForm, setRepairForm] = useState({
    status: 'Under Inspection',
    engineerFindings: '',
    repairActions: '',
    sparePartsUsed: '',
    repairStartTime: '',
    actualRepairCompletionTime: '',
    engineerRemarks: '',
  });
  const [repairError, setRepairError] = useState('');

  // Admin Assignment & Closure State
  const [assignEngineerInput, setAssignEngineerInput] = useState(ENGINEER_OPTIONS[0]);
  const [adminRemarksInput, setAdminRemarksInput] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 180);
    return () => clearTimeout(timer);
  }, []);

  const showFeedback = (type, message) => {
    notify({
      type: type || 'info',
      title: type === 'error' ? 'Mould Breakdown Error' : 'Mould Breakdown Update',
      message,
      roles: ['Admin', 'Engineer'],
      route: '/assets/moulds/breakdowns',
    });
  };

  const selectedBreakdown =
    mouldBreakdowns.find((b) => b.breakdownId === selectedBreakdownId) || null;
  const repairBreakdown =
    mouldBreakdowns.find((b) => b.breakdownId === repairUpdateId) || null;

  // Permission-based record visibility: reporters without engineering/admin privileges see their own reports
  const hasFullVisibility =
    canCloseBreakdown || canUpdateRepair || canAssignEngineer;
  const currentUserName = (user?.name || '').trim().toLowerCase();

  const scopedBreakdowns = mouldBreakdowns.filter((item) => {
    if (hasFullVisibility) return true;
    if (!currentUserName) return true;
    return (item.reportedBy || '').trim().toLowerCase() === currentUserName;
  });

  // Search & Filters
  const filteredBreakdowns = scopedBreakdowns.filter((item) => {
    const linkedMould = mouldById[item.mouldId];
    const resolvedMouldName = item.mouldName || linkedMould?.name || '—';

    const matchesStatus =
      statusFilter === 'All Status' || item.status === statusFilter;
    const matchesSeverity =
      severityFilter === 'All Severities' || item.severity === severityFilter;
    const matchesEngineer =
      engineerFilter === 'All Engineers' ||
      (item.assignedEngineer || 'Unassigned') === engineerFilter;
    const matchesDate = !selectedDate || item.breakdownDate === selectedDate;

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [item.breakdownId, item.mouldId, resolvedMouldName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));

    return (
      matchesStatus &&
      matchesSeverity &&
      matchesEngineer &&
      matchesDate &&
      matchesSearch
    );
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
    `${searchQuery}|${statusFilter}|${severityFilter}|${engineerFilter}|${selectedDate}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All Status');
    setSeverityFilter('All Severities');
    setEngineerFilter('All Engineers');
    setSelectedDate('');
  };

  // Report Breakdown Handlers
  const handleOpenReportModal = () => {
    if (!canReportBreakdown) return;
    setReportError('');
    setReportForm({
      mouldId: moulds[0]?.id || '',
      breakdownDate: new Date().toISOString().slice(0, 10),
      startTimeOnly: new Date().toTimeString().slice(0, 5),
      category: MOULD_BREAKDOWN_CATEGORIES[0],
      failureSymptoms: '',
      severity: 'High',
      productionImpact: PRODUCTION_IMPACT_OPTIONS[0],
      machineId: moulds[0]?.assignedMachineId || '',
      problemDescription: '',
      initialRemarks: '',
    });
    setIsReportOpen(true);
  };

  const handleReportSubmit = (e) => {
    e.preventDefault();
    setReportError('');
    if (!canReportBreakdown) return;

    const selectedMould = mouldById[reportForm.mouldId];
    if (!selectedMould) {
      setReportError('Please select a valid mould from the Mould Master register.');
      return;
    }
    if (!reportForm.problemDescription.trim() || !reportForm.failureSymptoms.trim()) {
      setReportError('Please provide both Breakdown Description and Failure Symptoms.');
      return;
    }

    const machineMeta = reportForm.machineId ? machineById[reportForm.machineId] : null;
    const nextId = getNextMouldBreakdownId();

    addMouldBreakdown({
      breakdownId: nextId,
      mouldId: selectedMould.id,
      mouldName: selectedMould.name,
      machineId: machineMeta ? machineMeta.id : '',
      machineName: machineMeta ? machineMeta.name : '',
      breakdownDate: reportForm.breakdownDate,
      breakdownStartTime: `${reportForm.breakdownDate}T${reportForm.startTimeOnly}`,
      repairStartTime: '',
      actualRepairCompletionTime: '',
      category: reportForm.category,
      failureSymptoms: reportForm.failureSymptoms.trim(),
      severity: reportForm.severity,
      productionImpact: reportForm.productionImpact,
      problemDescription: reportForm.problemDescription.trim(),
      initialRemarks: reportForm.initialRemarks.trim(),
      reportedBy: user?.name || user?.employeeCode || 'Authenticated User',
      assignedEngineer: 'Unassigned',
      status: 'Reported',
      engineerFindings: '',
      repairActions: '',
      sparePartsUsed: '',
      engineerRemarks: '',
      adminRemarks: '',
      closedBy: '',
      closedAt: '',
      rcaId: '',
    });

    setIsReportOpen(false);
    showFeedback(
      'success',
      `Mould breakdown ${nextId} reported for ${selectedMould.id} (${selectedMould.name}).`
    );
  };

  // Details & Admin Actions
  const handleOpenDetails = (item) => {
    setSelectedBreakdownId(item.breakdownId);
    setAssignEngineerInput(
      item.assignedEngineer && item.assignedEngineer !== 'Unassigned'
        ? item.assignedEngineer
        : ENGINEER_OPTIONS[0]
    );
    setAdminRemarksInput(item.adminRemarks || '');
  };

  const executeAssignEngineer = () => {
    if (!selectedBreakdown || !canAssignEngineer || selectedBreakdown.status === 'Closed') {
      return;
    }
    const nextStatus =
      selectedBreakdown.status === 'Reported' ? 'Assigned' : selectedBreakdown.status;

    updateMouldBreakdown(selectedBreakdown.breakdownId, {
      assignedEngineer: assignEngineerInput,
      status: nextStatus,
    });
    setConfirmAction(null);
    showFeedback(
      'success',
      `${selectedBreakdown.breakdownId} assigned to ${assignEngineerInput}.`
    );
  };

  const executeCloseBreakdown = () => {
    if (!selectedBreakdown || !canCloseBreakdown) return;
    const dtMins = calculateDowntimeMinutes(
      selectedBreakdown.breakdownStartTime,
      selectedBreakdown.actualRepairCompletionTime
    );
    const linkedRca = mouldRCAs.find(
      (r) => r.breakdownId === selectedBreakdown.breakdownId
    );
    const rcaPending =
      selectedBreakdown.status === 'RCA Required' ||
      (dtMins !== null && dtMins > 30 && linkedRca?.status !== 'Approved');

    if (rcaPending) {
      setConfirmAction(null);
      showFeedback(
        'error',
        `Cannot close ${selectedBreakdown.breakdownId}: Mandatory RCA (> 30 mins downtime) must be Approved first.`
      );
      return;
    }

    const nowTs = new Date().toISOString().slice(0, 16).replace('T', ' ');
    updateMouldBreakdown(selectedBreakdown.breakdownId, {
      status: 'Closed',
      adminRemarks: adminRemarksInput.trim(),
      closedBy: user?.name || 'Admin',
      closedAt: nowTs,
    });
    setConfirmAction(null);
    setSelectedBreakdownId(null);
    showFeedback('success', `Mould breakdown ${selectedBreakdown.breakdownId} closed.`);
  };

  // Engineer Repair Update Handlers
  const handleOpenRepairModal = (item) => {
    if (!canUpdateRepair) return;
    setRepairError('');
    setRepairUpdateId(item.breakdownId);
    setRepairForm({
      status:
        item.status === 'Reported' || item.status === 'Assigned'
          ? 'Under Inspection'
          : item.status,
      engineerFindings: item.engineerFindings || '',
      repairActions: item.repairActions || '',
      sparePartsUsed: item.sparePartsUsed || '',
      repairStartTime: item.repairStartTime || item.breakdownStartTime || '',
      actualRepairCompletionTime: item.actualRepairCompletionTime || '',
      engineerRemarks: item.engineerRemarks || '',
    });
  };

  const repairPreviewDowntime = repairBreakdown
    ? calculateDowntimeMinutes(
        repairBreakdown.breakdownStartTime,
        repairForm.actualRepairCompletionTime
      )
    : null;

  const executeRepairSubmit = () => {
    if (!repairBreakdown || !canUpdateRepair) return;

    if (
      repairForm.actualRepairCompletionTime &&
      repairPreviewDowntime === null
    ) {
      setRepairError(
        'Actual Repair Completion Time must be after Breakdown Start Time.'
      );
      setConfirmAction(null);
      return;
    }

    let nextStatus = repairForm.status;
    const isCompleting =
      nextStatus === 'Resolved' ||
      nextStatus === 'Pending Admin Approval' ||
      Boolean(repairForm.actualRepairCompletionTime);

    // Enforce existing 30-min RCA threshold when repair completes without a linked RCA
    if (
      isCompleting &&
      repairPreviewDowntime !== null &&
      repairPreviewDowntime > 30 &&
      !repairBreakdown.rcaId
    ) {
      nextStatus = 'RCA Required';
    } else if (
      nextStatus === 'Resolved' &&
      repairForm.actualRepairCompletionTime
    ) {
      nextStatus = 'Pending Admin Approval';
    }

    updateMouldBreakdown(repairBreakdown.breakdownId, {
      status: nextStatus,
      engineerFindings: repairForm.engineerFindings.trim(),
      repairActions: repairForm.repairActions.trim(),
      sparePartsUsed: repairForm.sparePartsUsed.trim(),
      repairStartTime: repairForm.repairStartTime,
      actualRepairCompletionTime: repairForm.actualRepairCompletionTime,
      engineerRemarks: repairForm.engineerRemarks.trim(),
    });

    setConfirmAction(null);
    setRepairUpdateId(null);
    showFeedback(
      'success',
      nextStatus === 'RCA Required'
        ? `${repairBreakdown.breakdownId} updated — Downtime > 30 mins, flagged as RCA Required.`
        : `${repairBreakdown.breakdownId} repair details updated (${nextStatus}).`
    );
  };

  return (
    <div className="space-y-5">
      {/* Breakdown Records Table Card */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Breakdown Records
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Downtime is calculated from Breakdown Start Time to Actual Repair Completion Time (RCA required if &gt; 30 mins)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 ml-auto shrink-0">
              {canReportBreakdown && (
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

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search Breakdown ID, Mould ID, Mould Name..."
                className="w-full sm:w-72"
              />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                {BREAKDOWN_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                {['All Severities', ...PRIORITY_OPTIONS].map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>

              <select
                value={engineerFilter}
                onChange={(e) => setEngineerFilter(e.target.value)}
                className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                <option value="All Engineers">All Engineers</option>
                <option value="Unassigned">Unassigned</option>
                {ENGINEER_OPTIONS.map((eng) => (
                  <option key={eng} value={eng}>
                    {eng}
                  </option>
                ))}
              </select>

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

              {(searchQuery ||
                statusFilter !== 'All Status' ||
                severityFilter !== 'All Severities' ||
                engineerFilter !== 'All Engineers' ||
                selectedDate) && (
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
          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#64748b]">
              <Loader2 className="w-5 h-5 animate-spin text-[#0c1bd6]" />
              <span>Loading mould breakdown records...</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-4 whitespace-nowrap">Breakdown ID</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Mould ID</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Mould Name</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Breakdown Date &amp; Time</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Reported By</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Breakdown Description</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Severity</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Assigned Engineer</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Downtime</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Repair Status</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">RCA Required</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {paginatedBreakdowns.map((item) => {
                  const linkedMould = mouldById[item.mouldId];
                  const mouldName = item.mouldName || linkedMould?.name || '—';
                  const downtimeMins = calculateDowntimeMinutes(
                    item.breakdownStartTime,
                    item.actualRepairCompletionTime
                  );
                  const isRcaRequired =
                    item.status === 'RCA Required' ||
                    (downtimeMins !== null && downtimeMins > 30);

                  return (
                    <tr
                      key={item.breakdownId}
                      className="hover:bg-[#f8fafc] transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                        {item.breakdownId}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                        {item.mouldId}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                        {mouldName}
                      </td>
                      <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">
                        {formatDateTimeDisplay(item.breakdownStartTime)}
                      </td>
                      <td className="py-3.5 px-4 text-[#334155] font-medium whitespace-nowrap">
                        {item.reportedBy}
                      </td>
                      <td className="py-3.5 px-4 text-[#475569] max-w-xs truncate">
                        {item.problemDescription}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge
                          status={item.severity}
                          variant={PRIORITY_VARIANTS[item.severity] || 'blue'}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-[#334155] font-semibold whitespace-nowrap">
                        {item.assignedEngineer || 'Unassigned'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            downtimeMins !== null && downtimeMins > 30
                              ? 'text-[#b91c1c]'
                              : 'text-[#0f172a]'
                          }`}
                        >
                          {formatDowntime(downtimeMins)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge
                          status={item.status}
                          variant={BREAKDOWN_STATUS_VARIANTS[item.status] || 'blue'}
                          showDot
                        />
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isRcaRequired ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#feeceb] text-[#b91c1c] text-xs font-bold">
                            Yes (&gt; 30m)
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#64748b] text-xs font-bold">
                            No
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                        {canUpdateRepair && item.status !== 'Closed' && (
                          <button
                            type="button"
                            onClick={() => handleOpenRepairModal(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fff4e5] hover:bg-orange-200/70 text-[#c2410c] text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>Update Repair</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenDetails(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredBreakdowns.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-10 text-center text-sm text-[#64748b]">
                      No mould breakdown records match your current search or filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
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

      {/* Report Mould Breakdown Modal */}
      <Modal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        title="Report Mould Breakdown"
        subtitle="Log a mould breakdown incident referencing a Mould Master record"
        maxWidth="max-w-2xl"
        scrollable
      >
        <form onSubmit={handleReportSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
          {reportError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] font-semibold">
              {reportError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Mould (from Mould Master) *
              </label>
              <select
                value={reportForm.mouldId}
                onChange={(e) => {
                  const m = mouldById[e.target.value];
                  setReportForm((prev) => ({
                    ...prev,
                    mouldId: e.target.value,
                    machineId: m?.assignedMachineId || prev.machineId,
                  }));
                }}
                className={inputCls}
                required
              >
                {moulds.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Reported By (Authenticated User)
              </label>
              <input
                type="text"
                value={user?.name || user?.employeeCode || 'Authenticated User'}
                disabled
                className={`${inputCls} opacity-75 cursor-not-allowed`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Breakdown Date *
              </label>
              <input
                type="date"
                value={reportForm.breakdownDate}
                onChange={(e) =>
                  setReportForm({ ...reportForm, breakdownDate: e.target.value })
                }
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Start Time *</label>
              <input
                type="time"
                value={reportForm.startTimeOnly}
                onChange={(e) =>
                  setReportForm({ ...reportForm, startTimeOnly: e.target.value })
                }
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Severity *</label>
              <select
                value={reportForm.severity}
                onChange={(e) => setReportForm({ ...reportForm, severity: e.target.value })}
                className={inputCls}
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Issue Category
              </label>
              <select
                value={reportForm.category}
                onChange={(e) => setReportForm({ ...reportForm, category: e.target.value })}
                className={inputCls}
              >
                {MOULD_BREAKDOWN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Production Impact *
              </label>
              <select
                value={reportForm.productionImpact}
                onChange={(e) =>
                  setReportForm({ ...reportForm, productionImpact: e.target.value })
                }
                className={inputCls}
              >
                {PRODUCTION_IMPACT_OPTIONS.map((imp) => (
                  <option key={imp} value={imp}>
                    {imp}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Machine Used (If Applicable)
              </label>
              <select
                value={reportForm.machineId}
                onChange={(e) =>
                  setReportForm({ ...reportForm, machineId: e.target.value })
                }
                className={inputCls}
              >
                <option value="">None / In Tool Room</option>
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Failure Symptoms *
            </label>
            <input
              type="text"
              value={reportForm.failureSymptoms}
              onChange={(e) =>
                setReportForm({ ...reportForm, failureSymptoms: e.target.value })
              }
              placeholder="e.g. Heavy flash on parting line, ejector plate binding..."
              className={inputCls}
              required
            />
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Breakdown Description *
            </label>
            <textarea
              rows={2}
              value={reportForm.problemDescription}
              onChange={(e) =>
                setReportForm({ ...reportForm, problemDescription: e.target.value })
              }
              placeholder="Describe the mould breakdown incident..."
              className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Initial Remarks
            </label>
            <input
              type="text"
              value={reportForm.initialRemarks}
              onChange={(e) =>
                setReportForm({ ...reportForm, initialRemarks: e.target.value })
              }
              placeholder="Optional immediate containment or observation notes..."
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsReportOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
            >
              Submit Breakdown
            </button>
          </div>
        </form>
      </Modal>

      {/* View Details & Admin Assignment / Closure Modal */}
      <Modal
        isOpen={Boolean(selectedBreakdown)}
        onClose={() => setSelectedBreakdownId(null)}
        title={
          selectedBreakdown
            ? `${selectedBreakdown.breakdownId} — ${selectedBreakdown.mouldId}`
            : ''
        }
        subtitle={
          selectedBreakdown
            ? `${selectedBreakdown.mouldName} · Reported by ${selectedBreakdown.reportedBy}`
            : ''
        }
        maxWidth="max-w-2xl"
        scrollable
      >
        {selectedBreakdown && (
          <div className="p-6 space-y-4 text-xs overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                ['Mould ID', selectedBreakdown.mouldId],
                ['Mould Name', selectedBreakdown.mouldName],
                ['Machine Used', selectedBreakdown.machineId || 'Tool Room / N/A'],
                ['Start Time', formatDateTimeDisplay(selectedBreakdown.breakdownStartTime)],
                [
                  'Completion Time',
                  selectedBreakdown.actualRepairCompletionTime
                    ? formatDateTimeDisplay(selectedBreakdown.actualRepairCompletionTime)
                    : 'Pending',
                ],
                [
                  'Total Downtime',
                  formatDowntime(
                    calculateDowntimeMinutes(
                      selectedBreakdown.breakdownStartTime,
                      selectedBreakdown.actualRepairCompletionTime
                    )
                  ),
                ],
                ['Severity', selectedBreakdown.severity],
                ['Production Impact', selectedBreakdown.productionImpact || '—'],
                ['Status', selectedBreakdown.status],
              ].map(([label, val]) => (
                <div key={label} className="p-3 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
                  <p className="text-[11px] font-semibold text-[#64748b]">{label}</p>
                  <p className="font-bold text-[#0f172a] mt-0.5">{val}</p>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#edf1f7] space-y-1.5">
              <p>
                <strong className="text-[#334155]">Failure Symptoms: </strong>
                {selectedBreakdown.failureSymptoms || '—'}
              </p>
              <p>
                <strong className="text-[#334155]">Description: </strong>
                {selectedBreakdown.problemDescription}
              </p>
              {selectedBreakdown.initialRemarks && (
                <p>
                  <strong className="text-[#334155]">Initial Remarks: </strong>
                  {selectedBreakdown.initialRemarks}
                </p>
              )}
            </div>

            {(selectedBreakdown.engineerFindings ||
              selectedBreakdown.repairActions ||
              selectedBreakdown.engineerRemarks) && (
              <div className="p-3.5 rounded-xl bg-[#eef4ff]/60 border border-[#0c1bd6]/20 space-y-1.5">
                <p className="font-extrabold text-[#0c1bd6]">Engineer Inspection &amp; Repair</p>
                <p>
                  <strong>Findings: </strong>
                  {selectedBreakdown.engineerFindings || '—'}
                </p>
                <p>
                  <strong>Repair Actions: </strong>
                  {selectedBreakdown.repairActions || '—'}
                </p>
                <p>
                  <strong>Spare Parts: </strong>
                  {selectedBreakdown.sparePartsUsed || '—'}
                </p>
                <p>
                  <strong>Engineer Remarks: </strong>
                  {selectedBreakdown.engineerRemarks || '—'}
                </p>
              </div>
            )}

            {/* Admin / Authorized Engineer Assignment */}
            {canAssignEngineer && selectedBreakdown.status !== 'Closed' && (
              <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#d6deeb] space-y-2.5">
                <p className="font-extrabold text-[#0f172a] flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#0c1bd6]" />
                  <span>Assign / Reassign Engineer</span>
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <select
                    value={assignEngineerInput}
                    onChange={(e) => setAssignEngineerInput(e.target.value)}
                    className={inputCls}
                  >
                    {ENGINEER_OPTIONS.map((eng) => (
                      <option key={eng} value={eng}>
                        {eng}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'assign' })}
                    className="px-4 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold whitespace-nowrap cursor-pointer"
                  >
                    Assign Engineer
                  </button>
                </div>
              </div>
            )}

            {/* Admin Review & Close */}
            {canCloseBreakdown && selectedBreakdown.status !== 'Closed' && (
              <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#d6deeb] space-y-2.5">
                <p className="font-extrabold text-[#0f172a] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#15803d]" />
                  <span>Admin Review &amp; Breakdown Closure</span>
                </p>
                {selectedBreakdown.status === 'RCA Required' && (
                  <p className="text-[#b91c1c] font-semibold">
                    Closure blocked: Downtime exceeded 30 minutes and RCA is still pending.
                  </p>
                )}
                <input
                  type="text"
                  value={adminRemarksInput}
                  onChange={(e) => setAdminRemarksInput(e.target.value)}
                  placeholder="Admin closure remarks..."
                  className={inputCls}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={selectedBreakdown.status === 'RCA Required'}
                    onClick={() => setConfirmAction({ type: 'close' })}
                    className="px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold cursor-pointer"
                  >
                    Close Breakdown
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setSelectedBreakdownId(null)}
                className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
              >
                Close Window
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Engineer Update Repair Modal */}
      <Modal
        isOpen={Boolean(repairBreakdown)}
        onClose={() => setRepairUpdateId(null)}
        title={
          repairBreakdown
            ? `Update Repair — ${repairBreakdown.breakdownId}`
            : ''
        }
        subtitle={
          repairBreakdown
            ? `${repairBreakdown.mouldId} — ${repairBreakdown.mouldName}`
            : ''
        }
        maxWidth="max-w-xl"
        scrollable
      >
        {repairBreakdown && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAction({ type: 'repair' });
            }}
            className="p-6 space-y-4 text-xs overflow-y-auto"
          >
            {repairError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] font-semibold">
                {repairError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Repair Status
                </label>
                <select
                  value={repairForm.status}
                  onChange={(e) => setRepairForm({ ...repairForm, status: e.target.value })}
                  className={inputCls}
                >
                  <option value="Under Inspection">Under Inspection</option>
                  <option value="Under Repair">Under Repair</option>
                  <option value="Pending Admin Approval">Pending Admin Approval</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Spare Parts Used
                </label>
                <input
                  type="text"
                  value={repairForm.sparePartsUsed}
                  onChange={(e) =>
                    setRepairForm({ ...repairForm, sparePartsUsed: e.target.value })
                  }
                  placeholder="e.g. Viton O-ring, Ejector Pin"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Repair Start Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={repairForm.repairStartTime}
                  onChange={(e) =>
                    setRepairForm({ ...repairForm, repairStartTime: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Actual Repair Completion Time
                </label>
                <input
                  type="datetime-local"
                  value={repairForm.actualRepairCompletionTime}
                  onChange={(e) =>
                    setRepairForm({
                      ...repairForm,
                      actualRepairCompletionTime: e.target.value,
                    })
                  }
                  className={inputCls}
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center justify-between">
              <span className="font-bold text-[#475569]">Calculated Total Downtime:</span>
              <span
                className={`font-extrabold ${
                  repairPreviewDowntime !== null && repairPreviewDowntime > 30
                    ? 'text-[#b91c1c]'
                    : 'text-[#0c1bd6]'
                }`}
              >
                {formatDowntime(repairPreviewDowntime)}
                {repairPreviewDowntime !== null && repairPreviewDowntime > 30
                  ? ' (RCA Required)'
                  : ''}
              </span>
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Inspection Findings
              </label>
              <textarea
                rows={2}
                value={repairForm.engineerFindings}
                onChange={(e) =>
                  setRepairForm({ ...repairForm, engineerFindings: e.target.value })
                }
                placeholder="Root observations during mould inspection..."
                className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Repair Actions Taken
              </label>
              <textarea
                rows={2}
                value={repairForm.repairActions}
                onChange={(e) =>
                  setRepairForm({ ...repairForm, repairActions: e.target.value })
                }
                placeholder="Describe repair steps completed..."
                className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Engineer Remarks
              </label>
              <input
                type="text"
                value={repairForm.engineerRemarks}
                onChange={(e) =>
                  setRepairForm({ ...repairForm, engineerRemarks: e.target.value })
                }
                className={inputCls}
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setRepairUpdateId(null)}
                className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#0c1bd6] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
              >
                Save Repair Update
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Action Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title="Confirm Action"
        subtitle="Please confirm this breakdown workflow update"
        maxWidth="max-w-sm"
      >
        {confirmAction && (
          <div className="p-6 space-y-4 text-xs">
            <p className="text-[#334155] leading-relaxed">
              {confirmAction.type === 'assign' &&
                `Assign ${selectedBreakdown?.breakdownId} to ${assignEngineerInput}?`}
              {confirmAction.type === 'close' &&
                `Close ${selectedBreakdown?.breakdownId} and move it to closed history?`}
              {confirmAction.type === 'repair' &&
                `Save repair update for ${repairBreakdown?.breakdownId}?`}
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.type === 'assign') executeAssignEngineer();
                  if (confirmAction.type === 'close') executeCloseBreakdown();
                  if (confirmAction.type === 'repair') executeRepairSubmit();
                }}
                className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default MouldBreakdownPage;
